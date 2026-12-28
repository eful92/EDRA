// EDRA Conversational Analytics — NLP Parser + Query Engine + Insight
// Prioritas: baca dari master spreadsheet (via gviz) karena auto-synced,
// fallback ke Supabase kalau tab tidak ada.

import { supabase } from './supabase';
import { fetchSheetGrid } from './gsheets';

// ============================================================
// TYPES
// ============================================================

export type ChartType = 'pareto' | 'bar' | 'line' | 'table' | 'compare' | 'number';

export type Intent = {
  template?: string;       // e.g. 'penyok'
  dimension?: string;      // field_key atau 'pic_name' / 'warehouse' / 'tanggal'
  metric: 'count' | 'sum' | 'avg' | 'distinct' | 'percent';
  metricField?: string;    // untuk sum/avg
  chartType: ChartType;
  period: { from: string; to: string; label: string };
  comparePeriod?: { from: string; to: string; label: string };
  plantFilter?: string;    // 'LA' / 'CBT'
  statusFilter?: string;   // 'APPROVED' etc
  picFilter?: string;
  limit?: number;
  sort: 'desc' | 'asc';
  rawQuery: string;
};

export type DataPoint = { label: string; value: number; valuePrev?: number };

export type ChartResponse = {
  intent: Intent;
  title: string;
  subtitle: string;
  chartType: ChartType;
  data: DataPoint[];
  totalCurrent: number;
  totalPrev?: number;
  insights: string[];
  suggestions: string[];
  source: 'spreadsheet' | 'supabase';
  rowCount: number;
  thinking: string[];       // chip "✓ Template: Penyok" dll
};

// ============================================================
// TOKENIZER + PATTERN RULES (Indonesian + English)
// ============================================================

const TEMPLATE_KEYWORDS: Record<string, string[]> = {
  penyok:   ['penyok', 'reject', 'rusak', 'kerusakan'],
  muat:     ['muat', 'muatan', 'kesesuaian', 'loading'],
  cuci:     ['cuci', 'washing', 'cleaning'],
  meter:    ['meter', 'meteran', 'pemakaian air', 'water'],
  lembur:   ['lembur', 'overtime', 'ot '],
  inspeksi_visual_bara: ['inspeksi', 'visual', 'inspection'],
  checklist_harian: ['checklist', 'harian daily', 'daily'],
};

const DIM_KEYWORDS: Record<string, string[]> = {
  pic_name:   ['pic', 'orang', 'petugas', 'karyawan', 'staff'],
  warehouse:  ['plant', 'warehouse', 'gudang', 'lokasi plant'],
  _status:    ['status', 'approval'],
  tanggal:    ['tanggal', 'hari', 'date'],
  _weekly:    ['minggu', 'weekly', 'per minggu'],
  _monthly:   ['bulan', 'monthly', 'per bulan'],
  _daily:     ['hari', 'daily', 'per hari'],
};

// Template-specific dimension (field_key yang paling sering digroup)
const TEMPLATE_DEFAULT_DIM: Record<string, string> = {
  penyok:   'lokasi_penyok',
  muat:     'ekspedisi',
  cuci:     'kategori_cuci',
  meter:    'plant',
  lembur:   'pic_name',
  inspeksi_visual_bara: 'hasil',
  checklist_harian: 'area',
};

const DIM_ALIAS_LAPANGAN: Record<string, string[]> = {
  lokasi_penyok: ['lokasi', 'per lokasi', 'tempat', 'area penyok'],
  ekspedisi: ['ekspedisi', 'expedisi'],
  tujuan: ['tujuan', 'kota', 'destinasi'],
  nama_sopir: ['sopir', 'driver'],
  plat_nomor: ['plat', 'kendaraan', 'truck'],
  kategori_cuci: ['kategori', 'jenis cuci'],
  severity: ['severity', 'tingkat', 'parah'],
  hasil: ['hasil'],
  area: ['area'],
};

const METRIC_KEYWORDS: Record<string, string[]> = {
  count:    ['berapa', 'count', 'jumlah kejadian', 'frekuensi'],
  sum:      ['total', 'sum', 'jumlah qty', 'akumulasi'],
  avg:      ['rata-rata', 'average', 'mean', 'avg'],
  distinct: ['unik', 'distinct', 'berapa macam'],
  percent:  ['%', 'persen', 'persentase', 'ratio'],
};

// ============================================================
// DATE PARSER — Indonesian
// ============================================================

const MONTHS_ID = ['januari','februari','maret','april','mei','juni','juli','agustus','september','oktober','november','desember'];

function dIso(d: Date): string { return d.toISOString().slice(0, 10); }

function parsePeriod(q: string): { from: string; to: string; label: string } {
  const now = new Date();
  const t = q.toLowerCase();

  if (/hari ini|today/.test(t))        { const d = dIso(now); return { from: d, to: d, label: 'hari ini' }; }
  if (/kemarin|yesterday/.test(t))     { const d = new Date(now); d.setDate(d.getDate() - 1); const s = dIso(d); return { from: s, to: s, label: 'kemarin' }; }
  if (/minggu lalu|last week/.test(t)) { const f = new Date(now); f.setDate(f.getDate() - 14); const to = new Date(now); to.setDate(to.getDate() - 7); return { from: dIso(f), to: dIso(to), label: 'minggu lalu' }; }
  if (/minggu ini|this week|7 hari/.test(t)) { const f = new Date(now); f.setDate(f.getDate() - 7); return { from: dIso(f), to: dIso(now), label: 'minggu ini (7 hari)' }; }

  // Per month name (dengan atau tanpa tahun)
  for (let i = 0; i < 12; i++) {
    const re = new RegExp('\\b' + MONTHS_ID[i] + '(\\s+(20\\d{2}))?', 'i');
    const m = t.match(re);
    if (m) {
      const year = m[2] ? parseInt(m[2]) : now.getFullYear();
      const f = new Date(year, i, 1);
      const to = new Date(year, i + 1, 0);
      return { from: dIso(f), to: dIso(to), label: MONTHS_ID[i] + ' ' + year };
    }
  }

  if (/bulan lalu|last month/.test(t)) { const f = new Date(now.getFullYear(), now.getMonth() - 1, 1); const to = new Date(now.getFullYear(), now.getMonth(), 0); return { from: dIso(f), to: dIso(to), label: 'bulan lalu' }; }
  if (/bulan ini|this month/.test(t))  { const f = new Date(now.getFullYear(), now.getMonth(), 1); return { from: dIso(f), to: dIso(now), label: 'bulan ini' }; }

  // "3 bulan terakhir" / "6 bulan terakhir"
  const mBulan = t.match(/(\d+)\s*bulan\s*(terakhir|lalu)/);
  if (mBulan) { const n = parseInt(mBulan[1]); const f = new Date(now.getFullYear(), now.getMonth() - n, 1); return { from: dIso(f), to: dIso(now), label: n + ' bulan terakhir' }; }

  // "Q1" / "quarter 2"
  const mQ = t.match(/\bq([1-4])\b|quarter\s*([1-4])/);
  if (mQ) { const q = parseInt(mQ[1] || mQ[2]); const mo = (q - 1) * 3; const f = new Date(now.getFullYear(), mo, 1); const to = new Date(now.getFullYear(), mo + 3, 0); return { from: dIso(f), to: dIso(to), label: 'Q' + q + ' ' + now.getFullYear() }; }

  if (/tahun ini|this year/.test(t))   { const f = new Date(now.getFullYear(), 0, 1); return { from: dIso(f), to: dIso(now), label: 'tahun ini' }; }
  if (/tahun lalu|last year/.test(t))  { const f = new Date(now.getFullYear() - 1, 0, 1); const to = new Date(now.getFullYear() - 1, 11, 31); return { from: dIso(f), to: dIso(to), label: 'tahun lalu' }; }

  // Default: 30 hari terakhir
  const f = new Date(now); f.setDate(f.getDate() - 30);
  return { from: dIso(f), to: dIso(now), label: '30 hari terakhir' };
}

function prevPeriod(p: { from: string; to: string }): { from: string; to: string; label: string } {
  const fromDate = new Date(p.from); const toDate = new Date(p.to);
  const diffDays = Math.round((toDate.getTime() - fromDate.getTime()) / 86400000) + 1;
  const newTo = new Date(fromDate); newTo.setDate(newTo.getDate() - 1);
  const newFrom = new Date(newTo); newFrom.setDate(newFrom.getDate() - diffDays + 1);
  return { from: dIso(newFrom), to: dIso(newTo), label: 'periode sebelumnya' };
}

// ============================================================
// NLP PARSE
// ============================================================

function matchKeyword(t: string, map: Record<string, string[]>): string | undefined {
  for (const key of Object.keys(map)) {
    for (const kw of map[key]) {
      if (t.includes(kw)) return key;
    }
  }
  return undefined;
}

export function parseQuery(query: string): Intent {
  const t = query.toLowerCase();
  const template = matchKeyword(t, TEMPLATE_KEYWORDS);

  // Dimension: cek keyword umum, lalu field-specific untuk template
  let dimension = matchKeyword(t, DIM_KEYWORDS);
  if (!dimension && template) {
    for (const [field, aliases] of Object.entries(DIM_ALIAS_LAPANGAN)) {
      if (aliases.some((a) => t.includes(a))) { dimension = field; break; }
    }
  }
  if (!dimension && template && TEMPLATE_DEFAULT_DIM[template]) {
    dimension = TEMPLATE_DEFAULT_DIM[template];
  }

  // Chart type (urut: compare > pareto > line > table > bar > number)
  let chartType: ChartType = 'bar';
  if (/\bvs\b|bandingkan|dibanding|versus|compare/.test(t)) chartType = 'compare';
  else if (/pareto|80\/20|80 20/.test(t)) chartType = 'pareto';
  else if (/trend|tren|perkembangan|timeline|per minggu|per bulan|per hari/.test(t)) chartType = 'line';
  else if (/tabel|list|drill|breakdown|detail|rincian/.test(t)) chartType = 'table';
  else if (/berapa (total|jumlah)|^total/.test(t)) chartType = 'number';
  else if (/\bchart\b|grafik|visualisasi/.test(t)) chartType = 'bar';

  const metric = (matchKeyword(t, METRIC_KEYWORDS) || 'count') as Intent['metric'];
  const period = parsePeriod(t);
  const comparePeriod = chartType === 'compare' || /\bvs\b|bandingkan|dibanding/.test(t) ? prevPeriod(period) : undefined;

  const plantFilter = /cibitung|\bcbt\b/.test(t) ? 'CBT' : /lemah abang|\bla\b/.test(t) ? 'LA' : undefined;
  const statusFilter = /approved|disetujui/.test(t) ? 'APPROVED' : /pending/.test(t) ? 'PENDING' : /rejected|ditolak/.test(t) ? 'REJECTED' : undefined;

  // Limit (top 5, top 10)
  const mTop = t.match(/top\s*(\d+)|(\d+)\s*teratas/);
  const limit = mTop ? parseInt(mTop[1] || mTop[2]) : undefined;

  const sort: 'desc' | 'asc' = /terkecil|ascending|asc/.test(t) ? 'asc' : 'desc';

  return { template, dimension, metric, chartType, period, comparePeriod, plantFilter, statusFilter, limit, sort, rawQuery: query };
}

// ============================================================
// DATA LOADING — spreadsheet first, supabase fallback
// ============================================================

type RowLike = Record<string, unknown>;

async function loadFromSpreadsheet(code: string): Promise<RowLike[] | null> {
  // Ambil spreadsheet_id dari template
  const { data: tpl } = await supabase.from('report_templates').select('spreadsheet_id,sheet_name').eq('code', code).maybeSingle();
  const tplInfo = tpl as { spreadsheet_id: string | null; sheet_name: string | null } | null;
  if (!tplInfo?.spreadsheet_id) return null;

  try {
    const grid = await fetchSheetGrid(tplInfo.spreadsheet_id, tplInfo.sheet_name || code);
    return grid.rows as RowLike[];
  } catch (e) {
    console.warn('Sheet fetch failed, fallback to Supabase:', e);
    return null;
  }
}

async function loadFromSupabase(intent: Intent): Promise<RowLike[]> {
  let q = supabase.from('reports')
    .select('tgl,status,payload_json,warehouse_id,created_by,submitted_at')
    .eq('template_code', intent.template || '')
    .gte('tgl', intent.period.from).lte('tgl', intent.period.to)
    .limit(5000);
  if (intent.plantFilter) {
    const { data: w } = await supabase.from('warehouses').select('id').eq('code', intent.plantFilter).maybeSingle();
    if (w) q = q.eq('warehouse_id', (w as { id: string }).id);
  }
  if (intent.statusFilter) q = q.eq('status', intent.statusFilter);
  const { data } = await q;
  // Flatten payload_json ke top-level
  return ((data as Array<{ tgl: string; status: string; payload_json: Record<string, unknown>; warehouse_id?: string; created_by?: string; submitted_at?: string }>) || []).map((r) => ({
    _tgl: r.tgl, _status: r.status, _warehouse: r.warehouse_id, _pic: r.created_by, _submitted_at: r.submitted_at,
    ...r.payload_json
  }));
}

// ============================================================
// AGGREGATION
// ============================================================

function filterByPeriod(rows: RowLike[], from: string, to: string): RowLike[] {
  return rows.filter((r) => {
    const d = String(r._tgl ?? r._submitted_at ?? r.tanggal ?? r._created_at ?? '').slice(0, 10);
    return d >= from && d <= to;
  });
}

function aggregate(rows: RowLike[], dim: string, metric: Intent['metric'], metricField?: string): DataPoint[] {
  const groups: Record<string, number[]> = {};
  const dimKey = dim === 'warehouse' ? '_warehouse' : dim === 'pic_name' ? '_pic_name' : dim === '_weekly' ? '_weekly_bucket' : dim === '_monthly' ? '_monthly_bucket' : dim === '_daily' ? '_daily_bucket' : dim;

  for (const r of rows) {
    let k: string;
    if (dim === '_daily')   { k = String(r._tgl ?? r._submitted_at ?? '').slice(0, 10); }
    else if (dim === '_weekly')  { const d = new Date(String(r._tgl ?? r._submitted_at ?? '')); const w = Math.ceil((d.getDate()) / 7); k = 'W' + w + ' · ' + MONTHS_ID[d.getMonth()].slice(0,3); }
    else if (dim === '_monthly') { const d = new Date(String(r._tgl ?? r._submitted_at ?? '')); k = MONTHS_ID[d.getMonth()] + ' ' + d.getFullYear(); }
    else                         { k = String(r[dimKey] ?? r[dim] ?? '-'); }
    if (!k || k === 'null' || k === 'undefined') k = '-';
    if (!groups[k]) groups[k] = [];
    if (metric === 'sum' || metric === 'avg') {
      groups[k].push(Number(r[metricField || 'qty'] || 0));
    } else {
      groups[k].push(1);
    }
  }

  return Object.entries(groups).map(([label, arr]) => {
    let value: number;
    if (metric === 'avg')      value = arr.reduce((a, b) => a + b, 0) / arr.length;
    else if (metric === 'sum') value = arr.reduce((a, b) => a + b, 0);
    else if (metric === 'distinct') value = new Set(arr).size;
    else                        value = arr.length;
    return { label, value: Math.round(value * 100) / 100 };
  });
}

// ============================================================
// INSIGHT ENGINE — statistical rules, no LLM
// ============================================================

function generateInsights(data: DataPoint[], intent: Intent, totalPrev?: number): string[] {
  const insights: string[] = [];
  if (!data.length) return ['Tidak ada data untuk periode ini.'];

  const total = data.reduce((a, d) => a + d.value, 0);
  const sorted = [...data].sort((a, b) => b.value - a.value);

  // 1. Pareto 80/20
  if (sorted.length >= 3) {
    let cum = 0, idx = 0;
    while (cum < total * 0.8 && idx < sorted.length) { cum += sorted[idx].value; idx++; }
    const pct = Math.round((cum / total) * 100);
    if (idx <= sorted.length / 2) {
      insights.push(`**Pareto ${pct}%:** ${idx} ${intent.dimension?.replace('_', ' ') || 'item'} teratas (${sorted.slice(0, idx).map(d => d.label).join(', ')}) sudah cover ${pct}% dari total. Fokus di sini untuk impact maksimal.`);
    }
  }

  // 2. Trend compare dengan periode sebelumnya
  if (totalPrev !== undefined && totalPrev > 0) {
    const change = ((total - totalPrev) / totalPrev) * 100;
    const arrow = change > 0 ? '↑' : '↓';
    const dir = change > 0 ? 'naik' : 'turun';
    insights.push(`**Trend ${arrow} ${Math.abs(Math.round(change))}%:** Periode ini ${total} vs periode sebelumnya ${totalPrev} (${dir}).`);
  }

  // 3. Outlier (nilai > 2× rata-rata)
  if (sorted.length >= 4) {
    const mean = total / sorted.length;
    const top = sorted[0];
    if (top.value > mean * 2) {
      const ratio = (top.value / mean).toFixed(1);
      insights.push(`**Outlier:** ${top.label} punya ${top.value} — ${ratio}× rata-rata (${Math.round(mean)}). Patut deep-dive atau RCFA.`);
    }
  }

  // 4. Konsentrasi di satu item
  if (sorted.length >= 2 && (sorted[0].value / total) > 0.5) {
    const pctTop = Math.round((sorted[0].value / total) * 100);
    insights.push(`**Dominasi:** ${sorted[0].label} alone cover ${pctTop}% dari total. Kalau ini di-fix, impact langsung terasa besar.`);
  }

  if (insights.length === 0) {
    insights.push(`Total ${total} kejadian terdistribusi relatif merata di ${data.length} ${intent.dimension?.replace('_', ' ') || 'item'}.`);
  }
  return insights;
}

function generateSuggestions(intent: Intent, data: DataPoint[]): string[] {
  const sug: string[] = [];
  const topItem = data[0]?.label;

  if (intent.chartType !== 'line')   sug.push(`Trend ${intent.template} 6 bulan terakhir`);
  if (intent.chartType !== 'compare') sug.push(`Bandingkan ${intent.template} vs bulan lalu`);
  if (topItem && intent.dimension !== 'pic_name') sug.push(`Drill "${topItem}" per PIC`);
  if (intent.dimension !== '_daily') sug.push(`${intent.template} per hari dalam seminggu`);
  sug.push(`Share chart ini via WA`);
  return sug.slice(0, 4);
}

// ============================================================
// MAIN ENTRY
// ============================================================

export async function askEdra(query: string): Promise<ChartResponse> {
  const intent = parseQuery(query);
  const thinking: string[] = [];

  if (!intent.template) {
    throw new Error('Saya belum tahu laporan apa yang kamu maksud. Coba sebut: penyok, muat, cuci, meter, lembur, inspeksi, atau checklist.');
  }
  thinking.push(`Template: ${intent.template}`);
  thinking.push(`Periode: ${intent.period.label}`);
  if (intent.dimension) thinking.push(`Group by: ${intent.dimension}`);
  if (intent.plantFilter) thinking.push(`Plant: ${intent.plantFilter}`);
  if (intent.comparePeriod) thinking.push(`Compare: ${intent.comparePeriod.label}`);

  // Try spreadsheet first (realtime, no DB hit)
  let rows = await loadFromSpreadsheet(intent.template);
  let source: 'spreadsheet' | 'supabase' = 'spreadsheet';
  if (!rows || rows.length === 0) {
    rows = await loadFromSupabase(intent);
    source = 'supabase';
  }
  thinking.push(`Source: ${source === 'spreadsheet' ? '📊 Master Sheet' : '🗄️ Supabase'} · ${rows.length} rows`);

  const current = filterByPeriod(rows, intent.period.from, intent.period.to);
  const prev = intent.comparePeriod ? filterByPeriod(rows, intent.comparePeriod.from, intent.comparePeriod.to) : [];

  const dim = intent.dimension || TEMPLATE_DEFAULT_DIM[intent.template] || 'pic_name';
  let data = aggregate(current, dim, intent.metric);

  // Sort + limit
  data.sort((a, b) => intent.sort === 'asc' ? a.value - b.value : b.value - a.value);
  if (intent.limit) data = data.slice(0, intent.limit);
  if (data.length > 15) data = data.slice(0, 15);

  // Attach compare values
  if (prev.length > 0) {
    const prevData = aggregate(prev, dim, intent.metric);
    const prevMap = Object.fromEntries(prevData.map((d) => [d.label, d.value]));
    data = data.map((d) => ({ ...d, valuePrev: prevMap[d.label] || 0 }));
  }

  const totalCurrent = current.length;
  const totalPrev = prev.length || undefined;

  const insights = generateInsights(data, intent, totalPrev);
  const suggestions = generateSuggestions(intent, data);

  const title = buildTitle(intent, data);
  const subtitle = buildSubtitle(intent, totalCurrent);

  return { intent, title, subtitle, chartType: intent.chartType, data, totalCurrent, totalPrev, insights, suggestions, source, rowCount: rows.length, thinking };
}

function buildTitle(i: Intent, _data: DataPoint[]): string {
  const action = i.chartType === 'pareto' ? 'Pareto' : i.chartType === 'line' ? 'Trend' : i.chartType === 'compare' ? 'Compare' : i.chartType === 'table' ? 'Breakdown' : i.chartType === 'number' ? 'Total' : '';
  const tplName = (i.template || '').replace(/_/g, ' ');
  const dim = (i.dimension || '').replace(/_/g, ' ');
  return `${action} ${tplName}${dim ? ' · per ' + dim : ''}`.trim();
}

function buildSubtitle(i: Intent, total: number): string {
  const parts: string[] = [];
  parts.push(i.period.label);
  if (i.plantFilter) parts.push('Plant ' + i.plantFilter);
  if (i.statusFilter) parts.push('Status ' + i.statusFilter);
  parts.push(total + ' kejadian');
  return parts.join(' · ');
}
