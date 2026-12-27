/**
 * Core types + aggregation engine untuk Dynamic Spreadsheet-to-Dashboard.
 * Pure functions, no network. Input: rows + widget config, output: data ready to render.
 */

export type ChartType = 'kpi' | 'bar' | 'vbar' | 'line' | 'area' | 'pie' | 'donut' | 'table' | 'matrix';
export type Aggregation = 'count' | 'sum' | 'avg' | 'min' | 'max' | 'distinct';

export type WidgetFilter = {
  column: string;
  op: 'eq' | 'neq' | 'contains' | 'gt' | 'gte' | 'lt' | 'lte';
  value: string | number;
};

export type Widget = {
  id: string;
  type: ChartType;
  title: string;
  /** Kolom yang dijadikan nilai (KPI/pie/bar). Tidak dipakai untuk 'count'. */
  metric?: string;
  /** Kolom yang jadi kategori / sumbu X. */
  dimension?: string;
  /** Agregasi untuk metric. */
  agg: Aggregation;
  filters: WidgetFilter[];
  /** Grid layout — col span 1..12, row height 1 unit = ~120px. */
  w: number;
  h: number;
  /** Warna aksen. */
  color?: string;
  /** Max N kategori (pie/bar). */
  topN?: number;
  /** Format angka: 'number' | 'currency' | 'percent'. */
  format?: 'number' | 'currency' | 'percent';
  /** Matrix: label kolom row (default: 'Nama'). */
  rowLabel?: string;
  /** Matrix: target per cell untuk color-coding (hijau = capai, merah = tidak). */
  target?: number;
  /** Matrix/table: kolom yang disembunyikan di view (privacy, mis. 'NIK'). */
  hideColumns?: string[];
};

export type DashboardConfig = {
  version: 1;
  widgets: Widget[];
};

export type Row = Record<string, string | number | null>;

// ============================================================
// Filter application
// ============================================================

function applyFilter(row: Row, f: WidgetFilter): boolean {
  const v = row[f.column];
  if (v === null || v === undefined) return false;
  const target = f.value;
  switch (f.op) {
    case 'eq':  return String(v) === String(target);
    case 'neq': return String(v) !== String(target);
    case 'contains': return String(v).toLowerCase().includes(String(target).toLowerCase());
    case 'gt':  return Number(v) >  Number(target);
    case 'gte': return Number(v) >= Number(target);
    case 'lt':  return Number(v) <  Number(target);
    case 'lte': return Number(v) <= Number(target);
    default: return true;
  }
}

function applyFilters(rows: Row[], filters: WidgetFilter[]): Row[] {
  if (!filters.length) return rows;
  return rows.filter((r) => filters.every((f) => applyFilter(r, f)));
}

// ============================================================
// Aggregation
// ============================================================

function aggregate(values: (string | number | null)[], agg: Aggregation): number {
  const nums = values.map((v) => Number(v)).filter((n) => !Number.isNaN(n) && Number.isFinite(n));
  if (agg === 'count') return values.filter((v) => v !== null && v !== '').length;
  if (agg === 'distinct') return new Set(values.map((v) => String(v))).size;
  if (nums.length === 0) return 0;
  if (agg === 'sum') return nums.reduce((a, b) => a + b, 0);
  if (agg === 'avg') return nums.reduce((a, b) => a + b, 0) / nums.length;
  if (agg === 'min') return Math.min(...nums);
  if (agg === 'max') return Math.max(...nums);
  return 0;
}

// ============================================================
// Compute widget result
// ============================================================

export type KPIResult = { kind: 'kpi'; value: number; formatted: string };
export type SeriesResult = { kind: 'series'; items: { label: string; value: number }[] };
export type TableResult = { kind: 'table'; columns: string[]; rows: Row[] };
export type MatrixResult = {
  kind: 'matrix';
  rowLabelKey: string;
  valueKeys: string[];               // kolom bulan (misal: JANUARI..DESEMBER)
  rows: { label: string; meta: Row; values: (number | null)[]; total: number }[];
  columnTotals: number[];
  grandTotal: number;
  max: number;
  target?: number;
};
export type WidgetResult = KPIResult | SeriesResult | TableResult | MatrixResult;

export function computeWidget(widget: Widget, rows: Row[]): WidgetResult {
  const filtered = applyFilters(rows, widget.filters);

  if (widget.type === 'kpi') {
    const col = widget.metric || widget.dimension || '';
    const values = col ? filtered.map((r) => r[col]) : filtered.map(() => 1);
    const value = aggregate(values, widget.agg);
    return { kind: 'kpi', value, formatted: formatNumber(value, widget.format) };
  }

  if (widget.type === 'table') {
    const hide = new Set(widget.hideColumns ?? []);
    const cols = Object.keys(filtered[0] || {}).filter((c) => !hide.has(c));
    return { kind: 'table', columns: cols, rows: filtered.slice(0, 50) };
  }

  // Matrix: baris = karyawan (rowLabel), kolom = bulan (dimension list auto-detect)
  // Nilai cell = widget.metric kalau ada, atau count per row
  if (widget.type === 'matrix') {
    const rowKey = widget.rowLabel || widget.dimension || 'Nama';
    const hide = new Set(widget.hideColumns ?? []);
    // Deteksi kolom bulan otomatis dari header pertama row, exclude rowKey & hide & kolom non-numerik total
    const firstRow = filtered[0] || {};
    const monthNames = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
    const allKeys = Object.keys(firstRow);
    // Prioritaskan nama bulan kalau ada, else semua kolom numerik di luar rowKey
    let valueKeys = allKeys.filter((k) => monthNames.some((m) => k.toUpperCase().includes(m)));
    if (valueKeys.length === 0) {
      valueKeys = allKeys.filter((k) => k !== rowKey && !hide.has(k) && filtered.some((r) => {
        const v = r[k]; return v !== null && v !== '' && !Number.isNaN(Number(v));
      }));
    }
    valueKeys = valueKeys.filter((k) => !hide.has(k));
    const mrows = filtered.map((r) => {
      const values = valueKeys.map((k) => {
        const v = r[k];
        if (v === null || v === '' || v === undefined) return null;
        const n = Number(v); return Number.isNaN(n) ? null : n;
      });
      const total = values.reduce((a: number, b) => a + (b ?? 0), 0);
      // Build meta tanpa kolom yang dihide
      const meta: Row = {};
      for (const k of allKeys) if (!hide.has(k)) meta[k] = r[k];
      return { label: String(r[rowKey] ?? '—'), meta, values, total };
    });
    const columnTotals = valueKeys.map((_, i) => mrows.reduce((a, r) => a + (r.values[i] ?? 0), 0));
    const grandTotal = mrows.reduce((a, r) => a + r.total, 0);
    const max = Math.max(1, ...mrows.flatMap((r) => r.values.map((v) => v ?? 0)));
    return { kind: 'matrix', rowLabelKey: rowKey, valueKeys, rows: mrows, columnTotals, grandTotal, max, target: widget.target };
  }

  // Group by dimension
  const dim = widget.dimension;
  if (!dim) return { kind: 'series', items: [] };
  const groups = new Map<string, (string | number | null)[]>();
  for (const r of filtered) {
    const key = String(r[dim] ?? '(kosong)');
    const list = groups.get(key) ?? [];
    list.push(widget.metric ? r[widget.metric] : 1);
    groups.set(key, list);
  }
  const items = Array.from(groups.entries())
    .map(([label, values]) => ({ label, value: aggregate(values, widget.agg) }))
    .sort((a, b) => b.value - a.value);
  const topN = widget.topN ?? 10;
  const sliced = items.slice(0, topN);
  // Kalau ada lebih, grouping sisanya sebagai 'Lainnya' untuk pie/donut
  if ((widget.type === 'pie' || widget.type === 'donut') && items.length > topN) {
    const rest = items.slice(topN).reduce((a, x) => a + x.value, 0);
    if (rest > 0) sliced.push({ label: 'Lainnya', value: rest });
  }
  return { kind: 'series', items: sliced };
}

export function formatNumber(n: number, fmt?: Widget['format']): string {
  if (!Number.isFinite(n)) return '-';
  if (fmt === 'percent') return (n * 100).toFixed(1) + '%';
  if (fmt === 'currency') return 'Rp ' + Math.round(n).toLocaleString('id-ID');
  if (Math.abs(n) >= 1000) return Math.round(n).toLocaleString('id-ID');
  return (Math.round(n * 100) / 100).toLocaleString('id-ID');
}

// ============================================================
// Suggested chart palette
// ============================================================

export const chartPalette = [
  '#0d8a60', '#0369a1', '#7c3aed', '#c57d00', '#d32f2f',
  '#059669', '#0891b2', '#9333ea', '#ea580c', '#b91c1c'
];

export function chartTypeLabel(t: ChartType): string {
  return {
    kpi: 'KPI', bar: 'Bar (horizontal)', vbar: 'Bar (vertikal)',
    line: 'Line', area: 'Area', pie: 'Pie', donut: 'Donut', table: 'Tabel',
    matrix: 'Matrix bulanan (karyawan × 12 bulan)'
  }[t];
}
