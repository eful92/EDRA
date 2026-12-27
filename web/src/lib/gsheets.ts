// Fetch opsi dari Google Sheets public URL via gviz JSON endpoint (tanpa API key)
// Format URL yang di-support: https://docs.google.com/spreadsheets/d/{ID}/...
// Format "kelengkapan" gsheets: gsheets:{ID}:{sheet}:{col}  -> sheet default 'Sheet1', col default A
// Contoh: gsheets:1abcDEFxyz:Sheet1:A -> ambil kolom A dari Sheet1
// Opsi: skipHeader default true (skip baris 1)

export function parseSheetsSource(src: string): { id: string; sheet: string; col: string } | null {
  const m = src.match(/^gsheets:([A-Za-z0-9_-]+)(?::([^:]+))?(?::([A-Z]+))?$/);
  if (!m) return null;
  return { id: m[1], sheet: m[2] || 'Sheet1', col: m[3] || 'A' };
}

export function extractSheetsIdFromUrl(url: string): string | null {
  const m = url.match(/\/spreadsheets\/d\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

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
