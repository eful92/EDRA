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

/** Fetch full grid: kolom + semua baris data dari satu sheet tab. */
export async function fetchSheetGrid(spreadsheetId: string, tab: string, maxRows = 5000): Promise<SheetGrid> {
  const url = 'https://docs.google.com/spreadsheets/d/' + spreadsheetId + '/gviz/tq?tqx=out:json&sheet=' + encodeURIComponent(tab);
  const res = await fetch(url);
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
      if (!cell || cell.v === null || cell.v === undefined) { obj[col.id] = null; return; }
      if (col.type === 'number') obj[col.id] = typeof cell.v === 'number' ? cell.v : Number(cell.v);
      else if (col.type === 'date') obj[col.id] = typeof cell.v === 'string' ? cell.v : (cell.f || String(cell.v));
      else obj[col.id] = String(cell.v);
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
