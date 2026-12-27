// Fetch data dari Google Sheets public URL via gviz JSON endpoint (tanpa API key)
// Spreadsheet harus di-share "Anyone with the link" sebagai Viewer.

export function parseSheetsSource(src: string): { id: string; sheet: string; col: string } | null {
  const m = src.match(/^gsheets:([A-Za-z0-9_-]+)(?::([^:]+))?(?::([A-Z]+))?$/);
  if (!m) return null;
  return { id: m[1], sheet: m[2] || 'Sheet1', col: m[3] || 'A' };
}

export function extractSheetsIdFromUrl(url: string): string | null {
  const m = url.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

/** Legacy helper — fetch satu kolom untuk opsi dropdown. */
export async function fetchSheetsOptions(src: string, skipHeader = true): Promise<string[]> {
  const parsed = parseSheetsSource(src);
  if (!parsed) return [];
  const url = 'https://docs.google.com/spreadsheets/d/' + parsed.id + '/gviz/tq?tqx=out:json&sheet=' + encodeURIComponent(parsed.sheet) + '&range=' + parsed.col + ':' + parsed.col;
  try {
    const res = await fetch(url);
    const text = await res.text();
    const json = text.match(/\{.*\}/s)?.[0];
    if (!json) return [];
    const data = JSON.parse(json) as { table?: { rows?: { c: ({ v: string | number } | null)[] }[] } };
    const rows = data.table?.rows || [];
    const start = skipHeader ? 1 : 0;
    return rows.slice(start).map((r) => String(r.c[0]?.v ?? '').trim()).filter(Boolean);
  } catch { return []; }
}

export type SheetColumn = { id: string; label: string; type: 'string' | 'number' | 'date' | 'boolean' };
export type SheetGrid = {
  columns: SheetColumn[];
  rows: Record<string, string | number | null>[];
  rowCount: number;
};

type GvizCol = { id?: string; label?: string; type?: string };
type GvizCell = { v?: string | number | boolean | null; f?: string } | null;
type GvizTable = { cols?: GvizCol[]; rows?: { c: GvizCell[] }[] };

/**
 * Fetch full grid: kolom + semua baris data dari satu sheet tab.
 *
 * `tab` mendukung dua format:
 *   - Nama tab saja: "Sheet1" → fetch seluruh tab
 *   - Nama tab + range: "Sheet1!A3:Q15" → fetch area tertentu
 *     (berguna untuk multi-section sheet dengan header di baris
 *      bukan-1, atau untuk parse 1 section dari sheet yang berisi
 *      banyak section terpisah)
 *
 * Row keys dipakai label kolom (dari header), bukan col.id (A/B/C).
 * Ini bikin widget config bisa reference kolom pakai nama yang user
 * kenal: "JANUARI", "Nama Karyawan", dll.
 */
export async function fetchSheetGrid(spreadsheetId: string, tab: string, maxRows = 5000): Promise<SheetGrid> {
  // Split "Sheet1!A3:Q15" → sheet="Sheet1", range="A3:Q15"
  const bangIdx = tab.indexOf('!');
  const sheetName = bangIdx >= 0 ? tab.slice(0, bangIdx) : tab;
  const range = bangIdx >= 0 ? tab.slice(bangIdx + 1).trim() : '';
  let url = 'https://docs.google.com/spreadsheets/d/' + spreadsheetId + '/gviz/tq?tqx=out:json&sheet=' + encodeURIComponent(sheetName);
  if (range) {
    // gviz query: SELECT * tidak perlu, tapi range harus via tq param
    url += '&range=' + encodeURIComponent(range);
    // Kalau range dimulai bukan dari A1, header kemungkinan di baris pertama range
    url += '&headers=1';
  }
  // Timeout 15 detik — gviz kadang hang kalau sheet besar atau network lambat
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15_000);
  let res: Response;
  try {
    res = await fetch(url, { signal: controller.signal });
  } catch (e) {
    clearTimeout(timeoutId);
    if ((e as Error).name === 'AbortError') throw new Error('Timeout 15s — spreadsheet terlalu besar atau network lambat. Coba pakai range (Sheet1!A1:Z100) untuk ambil area lebih kecil.');
    throw e;
  }
  clearTimeout(timeoutId);
  if (!res.ok) throw new Error('Spreadsheet tidak dapat diakses (' + res.status + '). Pastikan sheet di-share "Anyone with the link".');
  const text = await res.text();
  const match = text.match(/\{.*\}/s);
  if (!match) throw new Error('Format respons tidak dikenali');
  const parsed = JSON.parse(match[0]) as { table?: GvizTable; status?: string; errors?: { message: string }[] };
  if (parsed.status === 'error') throw new Error(parsed.errors?.[0]?.message || 'Spreadsheet error');
  const table = parsed.table || {};
  const cols = (table.cols || []).map((c, i): SheetColumn => ({
    id: c.id || String.fromCharCode(65 + i),
    label: (c.label && c.label.trim()) || c.id || String.fromCharCode(65 + i),
    type: mapType(c.type)
  }));
  const rows = (table.rows || []).slice(0, maxRows).map((r) => {
    const obj: Record<string, string | number | null> = {};
    cols.forEach((col, i) => {
      const cell = r.c[i];
      // Row keys: pakai label kolom (header), DAN col.id (A/B/C) sebagai fallback
      // Biar widget config lama (yang reference col.id) tetap jalan,
      // widget baru bisa reference label ("JANUARI")
      const val: string | number | null = !cell || cell.v === null || cell.v === undefined ? null
        : col.type === 'number' ? (typeof cell.v === 'number' ? cell.v : Number(cell.v))
        : col.type === 'date' ? (typeof cell.v === 'string' ? cell.v : (cell.f || String(cell.v)))
        : String(cell.v);
      obj[col.label] = val;
      if (col.id !== col.label) obj[col.id] = val;  // dual-key untuk backward compat
    });
    return obj;
  });
  return { columns: cols, rows, rowCount: rows.length };
}

function mapType(t: string | undefined): SheetColumn['type'] {
  if (t === 'number') return 'number';
  if (t === 'date' || t === 'datetime') return 'date';
  if (t === 'boolean') return 'boolean';
  return 'string';
}

/**
 * List semua tab di spreadsheet via gviz.
 * gviz tidak expose langsung — trick: fetch Sheet1, kalau gagal fetch "" (default), kalau masih gagal list via error message.
 * Lebih reliable: fetch URL tanpa sheet param → return daftar error-included tabs.
 * Untuk MVP: user input manual nama tab setelah validate ID dengan sampel fetch.
 */
export async function validateSpreadsheet(spreadsheetId: string, tab: string): Promise<{ ok: true; rowCount: number; columnCount: number } | { ok: false; error: string }> {
  try {
    const grid = await fetchSheetGrid(spreadsheetId, tab, 100);
    return { ok: true, rowCount: grid.rowCount, columnCount: grid.columns.length };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}
