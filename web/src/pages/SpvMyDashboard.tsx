import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { getIconComp } from '../components/IconPicker';
import SheetWidget, { widgetSize } from '../components/SheetWidget';
import EmptyState from '../components/EmptyState';
import { SkeletonStat } from '../components/Skeleton';
import { toast } from '../lib/toast';
import type { Widget, ChartType, Aggregation, Row, DashboardConfig } from '../lib/sheetDashboard';
import { chartPalette, chartTypeLabel } from '../lib/sheetDashboard';
import { fetchSheetGrid, extractSheetsIdFromUrl } from '../lib/gsheets';
import { cachedQuery, invalidate } from '../lib/qcache';

type Template = { code: string; name: string; group_name: string | null; tone: string | null; icon: string | null };
type TemplateField = { template_id: string; field_key: string; label: string; field_type: string; dashboard_widget: string | null };
type Report = { template_code: string; tgl: string; status: string; payload_json: Record<string, unknown>; created_at: string };
type Period = 'minggu' | 'bulan' | 'tahun';
type SheetDash = { id: string; name: string; description: string | null; source_url: string; source_tab: string | null; config_json: DashboardConfig | null; last_synced_at: string | null };

const CHART_TYPES: ChartType[] = ['kpi', 'bar', 'vbar', 'line', 'area', 'donut'];
const AGGS: { value: Aggregation; label: string }[] = [
  { value: 'count', label: 'Count' },
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Min' },
  { value: 'max', label: 'Max' },
  { value: 'distinct', label: 'Distinct' },
];

function range(p: Period): [string, string] {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now);
  if (p === 'minggu') from.setDate(from.getDate() - 7);
  else if (p === 'bulan') from.setDate(1);
  else from.setMonth(0, 1);
  return [from.toISOString().slice(0, 10), to];
}

/**
 * Convert reports + template fields jadi grid rows siap konsumsi widget engine.
 * Setiap row punya: tgl, status, created_at + flattened payload_json fields.
 */
function reportsToRows(reports: Report[]): Row[] {
  return reports.map((r) => {
    const flat: Row = { tgl: r.tgl, status: r.status, _week: weekOf(r.tgl), _bulan: r.tgl.slice(0, 7), _hari: dayName(r.tgl) };
    for (const [k, v] of Object.entries(r.payload_json || {})) {
      if (v === null || v === undefined) { flat[k] = null; continue; }
      if (typeof v === 'object') continue;  // skip nested (photo, geo)
      if (typeof v === 'boolean') flat[k] = v ? 1 : 0;
      else flat[k] = v as string | number;
    }
    return flat;
  });
}

function weekOf(d: string): string {
  const day = Number(d.slice(-2));
  return 'W' + Math.min(5, Math.floor((day - 1) / 7) + 1);
}
function dayName(d: string): string {
  const names = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  return names[new Date(d).getDay()] || '?';
}

/**
 * Smart auto-suggest widget untuk template.
 * Priority:
 *   1. Baca `template_fields.dashboard_widget` hint yang di-set admin di AdminBuilder
 *      → generate widget persis sesuai hint (kpi-sum/trend-avg/dist-donut/dll)
 *   2. Kalau tidak ada hint sama sekali, fallback heuristik default:
 *      - KPI Total Laporan (count)
 *      - Trend first number field by period
 *
 * Admin cukup set hint per field sekali → semua SPV langsung dapat dashboard yang masuk akal.
 * User tetap bisa override per-session via editor (localStorage priority).
 */
function suggestWidgets(templateCode: string, fields: TemplateField[], period: Period): Widget[] {
  const color = chartPalette[hash(templateCode) % chartPalette.length];
  const trendDim = period === 'minggu' ? '_hari' : period === 'bulan' ? '_week' : '_bulan';
  const trendLabel = period === 'minggu' ? 'hari' : period === 'bulan' ? 'minggu' : 'bulan';

  // Cek apakah ADA hint admin
  const withHint = fields.filter((f) => f.dashboard_widget && f.dashboard_widget !== 'hidden');
  if (withHint.length > 0) {
    const widgets: Widget[] = [];
    // Selalu KPI pertama: total laporan (count) — supaya dashboard kontekstual
    widgets.push({ id: 'total', type: 'kpi', title: 'Total Laporan', agg: 'count', filters: [], w: 6, h: 1, color });
    for (const f of withHint) {
      const w = widgetFromHint(f, period, trendDim, trendLabel, color, widgets.length);
      if (w) widgets.push(w);
    }
    // Compact: kalau ada banyak KPI, pakai w=3 supaya muat 4-up
    const kpiCount = widgets.filter((w) => w.type === 'kpi').length;
    if (kpiCount >= 3) widgets.forEach((w) => { if (w.type === 'kpi') w.w = 3; });
    return widgets;
  }

  // Fallback heuristik (tidak ada hint)
  const numField = fields.find((f) => f.field_type === 'number');
  const w1: Widget = { id: 'kpi', type: 'kpi', title: 'Total Laporan', agg: 'count', filters: [], w: 6, h: 1, color };
  const w2: Widget = numField
    ? { id: 'trend', type: 'vbar', title: 'Sum ' + numField.label + ' per ' + trendLabel, dimension: trendDim, metric: numField.field_key, agg: 'sum', filters: [], w: 12, h: 2, color, topN: 20 }
    : { id: 'trend', type: 'vbar', title: 'Jumlah laporan per ' + trendLabel, dimension: trendDim, agg: 'count', filters: [], w: 12, h: 2, color, topN: 20 };
  return [w1, w2];
}

/** Translate hint admin ke config Widget. */
function widgetFromHint(f: TemplateField, _period: Period, trendDim: string, trendLabel: string, color: string, idx: number): Widget | null {
  const hint = f.dashboard_widget;
  if (!hint || hint === 'hidden') return null;
  const baseId = 'h' + idx + '-' + f.field_key;

  if (hint.startsWith('kpi-')) {
    const agg = hint.replace('kpi-', '') as 'count' | 'sum' | 'avg' | 'min' | 'max';
    const title = agg === 'count' ? f.label : (agg === 'sum' ? 'Total' : agg === 'avg' ? 'Rata-rata' : agg === 'min' ? 'Minimum' : 'Maksimum') + ' ' + f.label;
    return { id: baseId, type: 'kpi', title, agg, metric: agg === 'count' ? undefined : f.field_key, filters: [], w: 6, h: 1, color };
  }
  if (hint.startsWith('trend-')) {
    const agg = hint.replace('trend-', '') as 'count' | 'sum' | 'avg';
    const title = (agg === 'count' ? 'Jumlah ' : agg === 'sum' ? 'Total ' : 'Rata-rata ') + f.label + ' per ' + trendLabel;
    return { id: baseId, type: 'line', title, dimension: trendDim, metric: agg === 'count' ? undefined : f.field_key, agg, filters: [], w: 12, h: 2, color, topN: 30 };
  }
  if (hint === 'dist-donut') {
    return { id: baseId, type: 'donut', title: 'Distribusi ' + f.label, dimension: f.field_key, agg: 'count', filters: [], w: 6, h: 2, color, topN: 8 };
  }
  if (hint === 'dist-bar') {
    return { id: baseId, type: 'bar', title: 'Distribusi ' + f.label, dimension: f.field_key, agg: 'count', filters: [], w: 6, h: 2, color, topN: 10 };
  }
  return null;
}

function hash(s: string): number {
  let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const STORAGE_KEY = 'edra:my-dashboard:v1';
type StoredConfig = { visible: Record<string, boolean>; period: Period; layout: 1|2|3; widgetsByCode: Record<string, Widget[]> };

function loadConfig(): StoredConfig {
  try { const s = localStorage.getItem(STORAGE_KEY); if (s) return JSON.parse(s); } catch { /* ignore */ }
  return { visible: {}, period: 'bulan', layout: 2, widgetsByCode: {} };
}
function saveConfig(c: StoredConfig) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)); } catch { /* ignore */ } }

export default function SpvMyDashboard() {
  const [cfg, setCfg] = useState<StoredConfig>(loadConfig);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [fieldsByCode, setFieldsByCode] = useState<Record<string, TemplateField[]>>({});
  const [reportsByCode, setReportsByCode] = useState<Record<string, Report[]>>({});
  const [loading, setLoading] = useState(true);
  const [showPicker, setShowPicker] = useState(false);
  const [editingTpl, setEditingTpl] = useState<string | null>(null);
  // Sheet dashboards: list dari table sheet_dashboards + row per dashboard
  const [sheetDashes, setSheetDashes] = useState<SheetDash[]>([]);
  const [sheetData, setSheetData] = useState<Record<string, Row[]>>({});
  const [sheetErr, setSheetErr] = useState<Record<string, string>>({});
  const [sheetLoading, setSheetLoading] = useState<Record<string, boolean>>({});

  const { period, layout, visible, widgetsByCode } = cfg;
  const [from, to] = useMemo(() => range(period), [period]);

  function update(p: Partial<StoredConfig>) { const n = { ...cfg, ...p }; setCfg(n); saveConfig(n); }
  function setPeriod(p: Period) { update({ period: p }); }
  function setLayout(l: 1|2|3) { update({ layout: l }); }
  function toggle(code: string) { update({ visible: { ...visible, [code]: visible[code] === false ? true : false } }); }
  function updateWidgets(code: string, widgets: Widget[]) { update({ widgetsByCode: { ...widgetsByCode, [code]: widgets } }); }
  function resetWidgets(code: string) { const next = { ...widgetsByCode }; delete next[code]; update({ widgetsByCode: next }); }
  const isVisible = (code: string) => visible[code] !== false;

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name,tone,icon').eq('is_active', true).order('group_name').then(({ data }) => {
      setTpls((data as Template[]) ?? []);
    });
    // Load sheet dashboards milik user ini
    supabase.from('sheet_dashboards').select('id,name,description,source_url,source_tab,config_json,last_synced_at').order('updated_at', { ascending: false }).then(({ data }) => {
      setSheetDashes((data as SheetDash[]) ?? []);
    });
  }, []);

  // Lazy fetch per-dashboard: dipanggil saat card masuk viewport (observer di bawah)
  // qcache 5 menit — re-visit halaman dalam window itu pakai cache
  async function fetchSheetRows(d: SheetDash) {
    if (sheetData[d.id] || sheetLoading[d.id] || sheetErr[d.id]) return;
    const id = extractSheetsIdFromUrl(d.source_url);
    if (!id) { setSheetErr((e) => ({ ...e, [d.id]: 'URL tidak valid' })); return; }
    setSheetLoading((l) => ({ ...l, [d.id]: true }));
    try {
      const cacheKey = 'sheet:rows:' + d.id;
      const grid = await cachedQuery(cacheKey, async () => {
        const g = await fetchSheetGrid(id, d.source_tab || 'Sheet1', 2000);
        return { data: g, error: null };
      }, { ttl: 5 * 60_000 });
      if (grid) setSheetData((s) => ({ ...s, [d.id]: grid.rows as Row[] }));
    } catch (e) {
      setSheetErr((er) => ({ ...er, [d.id]: (e as Error).message || 'Gagal fetch' }));
    } finally {
      setSheetLoading((l) => ({ ...l, [d.id]: false }));
    }
  }

  const visibleSheet = (id: string) => visible['sheet:' + id] !== false;
  function toggleSheet(id: string) { update({ visible: { ...visible, ['sheet:' + id]: visible['sheet:' + id] === false ? true : false } }); }
  async function refreshSheet(d: SheetDash) {
    const id = extractSheetsIdFromUrl(d.source_url);
    if (!id) return;
    // Bust cache + reset state biar fetch fresh
    invalidate('sheet:rows:' + d.id);
    setSheetData((s) => { const n = { ...s }; delete n[d.id]; return n; });
    setSheetErr((e) => { const n = { ...e }; delete n[d.id]; return n; });
    setSheetLoading((l) => ({ ...l, [d.id]: true }));
    try {
      const grid = await fetchSheetGrid(id, d.source_tab || 'Sheet1', 2000);
      setSheetData((s) => ({ ...s, [d.id]: grid.rows as Row[] }));
      await supabase.from('sheet_dashboards').update({ last_synced_at: new Date().toISOString() }).eq('id', d.id);
      toast.success('Disinkronkan: ' + d.name);
    } catch (e) {
      setSheetErr((er) => ({ ...er, [d.id]: (e as Error).message }));
      toast.error('Gagal sync: ' + (e as Error).message);
    } finally {
      setSheetLoading((l) => ({ ...l, [d.id]: false }));
    }
  }

  useEffect(() => {
    if (!tpls.length) return;
    const ids = tpls.map((t) => t.code);
    // Fetch all fields + reports in parallel
    Promise.all([
      supabase.from('report_templates').select('id,code').in('code', ids),
      supabase.from('reports').select('template_code,tgl,status,payload_json,created_at').in('template_code', ids).gte('tgl', from).lte('tgl', to).limit(5000),
    ]).then(async ([tplIds, reps]) => {
      const idMap = Object.fromEntries(((tplIds.data as { id: string; code: string }[]) ?? []).map((r) => [r.id, r.code]));
      const tplUuids = Object.keys(idMap);
      const { data: fieldsData } = tplUuids.length
        ? await supabase.from('template_fields').select('template_id,field_key,label,field_type,dashboard_widget').in('template_id', tplUuids)
        : { data: [] };
      const fields = (fieldsData as TemplateField[]) ?? [];
      const byTpl: Record<string, TemplateField[]> = {};
      for (const f of fields) {
        const code = idMap[f.template_id];
        if (!code) continue;
        (byTpl[code] = byTpl[code] || []).push(f);
      }
      setFieldsByCode(byTpl);
      const repByCode: Record<string, Report[]> = {};
      for (const r of (reps.data as Report[]) ?? []) {
        (repByCode[r.template_code] = repByCode[r.template_code] || []).push(r);
      }
      setReportsByCode(repByCode);
      setLoading(false);
    });
  }, [tpls, from, to]);

  const shown = tpls.filter((t) => isVisible(t.code));

  // Global summary across semua template yang tampil
  const globalStats = useMemo(() => {
    let total = 0, approved = 0, pending = 0, rejected = 0;
    const picUniverse = new Set<string>();
    const dailyBuckets = new Map<string, number>();
    let lastActivity = 0;
    const alerts: Array<{ kind: 'warn'|'bad'; msg: string; tpl?: string }> = [];

    for (const t of shown) {
      const reports = reportsByCode[t.code] || [];
      total += reports.length;
      for (const r of reports) {
        if (r.status === 'APPROVED' || r.status === 'APPROVED_MINOR') approved++;
        else if (r.status === 'SUBMITTED' || r.status === 'DRAFT') pending++;
        else if (r.status === 'REJECTED') rejected++;
        const pic = (r.payload_json?.pic as string) || (r.payload_json?.PIC as string) || (r.payload_json?.checker as string);
        if (pic) picUniverse.add(String(pic));
        dailyBuckets.set(r.tgl, (dailyBuckets.get(r.tgl) || 0) + 1);
        const ts = new Date(r.created_at).getTime();
        if (ts > lastActivity) lastActivity = ts;
      }
      // Alert per template
      const tplRejected = reports.filter((r) => r.status === 'REJECTED').length;
      const tplPending = reports.filter((r) => r.status === 'SUBMITTED' || r.status === 'DRAFT').length;
      if (tplRejected > 0 && reports.length > 0 && (tplRejected / reports.length) > 0.15) {
        alerts.push({ kind: 'bad', msg: `${t.name}: reject rate ${Math.round(tplRejected / reports.length * 100)}%`, tpl: t.code });
      }
      if (tplPending >= 5) {
        alerts.push({ kind: 'warn', msg: `${t.name}: ${tplPending} pending review`, tpl: t.code });
      }
      // Silent template
      if (reports.length === 0 && shown.length < 10) {
        alerts.push({ kind: 'warn', msg: `${t.name}: tidak ada data periode ini`, tpl: t.code });
      }
    }

    // 7-day daily sparkline untuk global
    const spark: number[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      spark.push(dailyBuckets.get(d.toISOString().slice(0, 10)) || 0);
    }
    const sparkMax = Math.max(1, ...spark);

    // Peak day
    let peakDay = '';
    let peakCount = 0;
    for (const [d, c] of dailyBuckets.entries()) {
      if (c > peakCount) { peakCount = c; peakDay = d; }
    }

    return {
      total, approved, pending, rejected,
      picActive: picUniverse.size,
      activeTemplates: shown.filter((t) => (reportsByCode[t.code] || []).length > 0).length,
      lastActivity: lastActivity ? new Date(lastActivity) : null,
      alerts: alerts.slice(0, 5),
      spark, sparkMax,
      peakDay, peakCount,
    };
  }, [shown, reportsByCode]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 28, height: 28, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
            </span>
            Dashboard Operasional
          </h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Intelligence real-time semua aktivitas operasional — widget bisa di-custom per kartu.</div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
            {(['minggu','bulan','tahun'] as Period[]).map((p) => (
              <button key={p} type="button" onClick={() => setPeriod(p)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: period === p ? 'var(--gray-100)' : 'transparent', color: period === p ? 'var(--gray-900)' : 'var(--gray-600)', textTransform: 'capitalize' }}>{p}</button>
            ))}
          </div>
          <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
            {([1,2,3] as const).map((l) => (
              <button key={l} type="button" onClick={() => setLayout(l)} title={l + ' kolom'} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: layout === l ? 'var(--gray-100)' : 'transparent', color: layout === l ? 'var(--gray-900)' : 'var(--gray-600)' }}>{l}×</button>
            ))}
          </div>
          <button type="button" onClick={() => setShowPicker(!showPicker)} className="btn">
            <Icon.Settings size={13} /> {showPicker ? 'Tutup' : 'Atur Kartu'}
          </button>
        </div>
      </div>

      {/* === GLOBAL EXECUTIVE SUMMARY === Overview semua template */}
      {!loading && shown.length > 0 && globalStats.total > 0 && (
        <div className="card" style={{ padding: 0, marginBottom: 14, overflow: 'hidden', borderTop: '3px solid var(--accent)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', background: 'linear-gradient(180deg, var(--accent-soft) 0%, transparent 100%)' }}>
            {/* Total global + sparkline */}
            <div style={{ padding: '14px 16px', borderRight: 'var(--border)' }}>
              <div style={{ fontSize: 9, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Total Laporan · {period}</div>
              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                <span style={{ fontSize: 28, fontWeight: 700, color: 'var(--gray-900)', lineHeight: 1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.025em' }}>{globalStats.total}</span>
                <svg width="60" height="30" viewBox="0 0 60 30" style={{ flexShrink: 0 }}>
                  <defs>
                    <linearGradient id="global-spark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <polyline
                    points={globalStats.spark.map((v: number, i: number) => `${(i / (globalStats.spark.length - 1)) * 60},${30 - (v / globalStats.sparkMax) * 24}`).join(' ')}
                    fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round"
                  />
                  <polygon
                    points={`0,30 ${globalStats.spark.map((v: number, i: number) => `${(i / (globalStats.spark.length - 1)) * 60},${30 - (v / globalStats.sparkMax) * 24}`).join(' ')} 60,30`}
                    fill="url(#global-spark)"
                  />
                </svg>
              </div>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4 }}>7 hari terakhir</div>
            </div>

            {/* Status breakdown dengan donut mini */}
            <div style={{ padding: '14px 16px', borderRight: 'var(--border)' }}>
              <div style={{ fontSize: 9, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Status Global</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {/* Mini donut SVG */}
                {(() => {
                  const r = 14, c = 2 * Math.PI * r;
                  const okPct = globalStats.approved / globalStats.total;
                  const pendPct = globalStats.pending / globalStats.total;
                  const rejPct = globalStats.rejected / globalStats.total;
                  return (
                    <svg width="36" height="36" viewBox="0 0 36 36" style={{ flexShrink: 0 }}>
                      <circle cx="18" cy="18" r="14" fill="none" stroke="var(--gray-200)" strokeWidth="4" />
                      {okPct > 0 && (
                        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--success)" strokeWidth="4"
                          strokeDasharray={`${okPct * c} ${c}`} strokeDashoffset="0" transform="rotate(-90 18 18)" />
                      )}
                      {pendPct > 0 && (
                        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--warning)" strokeWidth="4"
                          strokeDasharray={`${pendPct * c} ${c}`} strokeDashoffset={`${-okPct * c}`} transform="rotate(-90 18 18)" />
                      )}
                      {rejPct > 0 && (
                        <circle cx="18" cy="18" r="14" fill="none" stroke="var(--danger)" strokeWidth="4"
                          strokeDasharray={`${rejPct * c} ${c}`} strokeDashoffset={`${-(okPct + pendPct) * c}`} transform="rotate(-90 18 18)" />
                      )}
                    </svg>
                  );
                })()}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gray-700)' }}><span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--success)' }} /> {globalStats.approved} ok</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gray-700)' }}><span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--warning)' }} /> {globalStats.pending} pending</span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--gray-700)' }}><span style={{ width: 6, height: 6, borderRadius: 2, background: 'var(--danger)' }} /> {globalStats.rejected} tolak</span>
                </div>
              </div>
            </div>

            {/* PIC coverage */}
            <div style={{ padding: '14px 16px', borderRight: 'var(--border)' }}>
              <div style={{ fontSize: 9, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Coverage Tim</div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ fontSize: 24, fontWeight: 700, color: 'var(--gray-900)', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{globalStats.picActive}</span>
                <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>PIC aktif</span>
              </div>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4 }}>
                di {globalStats.activeTemplates} jenis laporan
              </div>
            </div>

            {/* Peak day & activity */}
            <div style={{ padding: '14px 16px' }}>
              <div style={{ fontSize: 9, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6 }}>Hari Tersibuk</div>
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>
                {globalStats.peakDay ? new Date(globalStats.peakDay).toLocaleDateString('id-ID', { weekday: 'short', day: '2-digit', month: 'short' }) : '—'}
              </div>
              {globalStats.peakCount > 0 && (
                <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2 }}>{globalStats.peakCount} laporan</div>
              )}
            </div>
          </div>

          {/* Alert banner — tampil kalau ada issue yang perlu attention */}
          {globalStats.alerts.length > 0 && (
            <div style={{ borderTop: 'var(--border)', padding: '10px 16px', background: 'var(--surface)', display: 'flex', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 600, color: 'var(--danger)', textTransform: 'uppercase', letterSpacing: 0.5, flexShrink: 0 }}>
                <Icon.Alert size={12} color="currentColor" /> Perlu tindak lanjut
              </span>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', flex: 1 }}>
                {globalStats.alerts.map((a, i) => (
                  <span key={i} style={{ fontSize: 11, padding: '3px 8px', borderRadius: 999, background: a.kind === 'bad' ? 'var(--danger-soft)' : 'var(--warning-soft)', color: a.kind === 'bad' ? 'var(--danger)' : 'var(--warning)', fontWeight: 500 }}>
                    {a.msg}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {showPicker && (
        <div className="card" style={{ padding: 14, marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6 }}>Pilih yang ditampilkan ({sheetDashes.length + tpls.length} kartu)</div>
            <Link to="/spv/sheets" style={{ fontSize: 11, color: 'var(--accent)', textDecoration: 'none' }}>Kelola sheet dashboard →</Link>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {/* Sheet dashboards dulu, lalu EDRA templates — satu list, icon prefix untuk kategori */}
            {sheetDashes.map((d) => {
              const on = visibleSheet(d.id);
              return (
                <label key={'s-' + d.id} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 10px', border: on ? '1px solid var(--warm)' : 'var(--border)', borderRadius: 'var(--r-md)', fontSize: 12, background: on ? 'var(--warm-soft)' : '#fff', color: on ? 'var(--warm-text)' : 'var(--gray-700)', cursor: 'pointer' }} title="Dari Google Sheet">
                  <input type="checkbox" checked={on} onChange={() => toggleSheet(d.id)} />
                  <Icon.ChartBar size={11} color="currentColor" />{d.name}
                </label>
              );
            })}
            {tpls.map((t) => {
              const on = isVisible(t.code);
              return (
                <label key={'t-' + t.code} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 10px', border: on ? '1px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-md)', fontSize: 12, background: on ? 'var(--accent-soft)' : '#fff', color: on ? 'var(--accent-text)' : 'var(--gray-700)', cursor: 'pointer' }} title="Laporan EDRA">
                  <input type="checkbox" checked={on} onChange={() => toggle(t.code)} />
                  <Icon.Clipboard size={11} color="currentColor" />{t.name}
                </label>
              );
            })}
          </div>
          <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 10, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon.ChartBar size={10} /> Google Sheet</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon.Clipboard size={10} /> Laporan EDRA</span>
          </div>
        </div>
      )}

      {/* Section: Google Sheet Dashboards */}
      {sheetDashes.filter((d) => visibleSheet(d.id)).length > 0 && (
        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <div>
              <h2 style={{ fontSize: 15, fontWeight: 600 }}>Dashboard dari Google Sheet</h2>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Monitoring karyawan, safety, improvement — auto-sync dari spreadsheet</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <Link to="/spv/sheets" className="btn" style={{ height: 30, padding: '0 12px', fontSize: 11 }} title="Buat, edit, hapus sheet dashboard">
                <Icon.Settings size={11} /> Kelola
              </Link>
              <Link to="/spv/sheets/new" className="btn btn-primary" style={{ height: 30, padding: '0 12px', fontSize: 11 }}>
                <Icon.Plus size={11} color="#fff" /> Hubungkan
              </Link>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {sheetDashes.filter((d) => visibleSheet(d.id)).map((d) => (
              <SheetDashCard
                key={d.id}
                d={d}
                rows={sheetData[d.id]}
                err={sheetErr[d.id]}
                busy={sheetLoading[d.id]}
                onVisible={() => fetchSheetRows(d)}
                onRefresh={() => refreshSheet(d)}
                onHide={() => toggleSheet(d.id)}
              />
            ))}
          </div>
        </div>
      )}

      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + layout + ', 1fr)', gap: 12 }}>
          {Array.from({ length: layout }, (_, i) => <SkeletonStat key={i} />)}
        </div>
      )}

      {!loading && shown.length === 0 && (
        <div className="card">
          <EmptyState icon={Icon.List} title="Semua kartu disembunyikan" description="Klik Atur Kartu untuk menampilkan kembali." />
        </div>
      )}

      {!loading && shown.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + layout + ', 1fr)', gap: 12 }}>
          {shown.map((t) => {
            const reports = reportsByCode[t.code] || [];
            const fields = fieldsByCode[t.code] || [];
            const widgets = widgetsByCode[t.code] || suggestWidgets(t.code, fields, period);
            const rows = reportsToRows(reports);
            const IconC = getIconComp(t.icon || null);
            const color = chartPalette[hash(t.code) % chartPalette.length];
            return (
              <div key={t.code} className="card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', borderTop: '3px solid ' + color }}>
                <div style={{ padding: '12px 14px', borderBottom: 'var(--border)', display: 'flex', gap: 10, alignItems: 'center', background: 'linear-gradient(135deg, ' + color + '0a 0%, transparent 60%)' }}>
                  <span style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: color + '1f', color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, boxShadow: 'inset 0 0 0 1px ' + color + '22' }}>
                    <IconC size={16} color="currentColor" />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 600, letterSpacing: '-0.005em' }}>{t.name}</div>
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, marginTop: 1 }}>{t.group_name} · {reports.length} laporan</div>
                  </div>
                  <button type="button" onClick={() => setEditingTpl(editingTpl === t.code ? null : t.code)} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }}>
                    <Icon.Settings size={10} /> Atur
                  </button>
                  <button type="button" onClick={() => toggle(t.code)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, color: 'var(--gray-400)', cursor: 'pointer', padding: 4 }} title="Sembunyikan">
                    <Icon.X size={14} />
                  </button>
                </div>
                {reports.length === 0 ? (
                  <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>Belum ada data periode ini.</div>
                ) : (
                  <>
                    <TemplateOpsSummary reports={reports} color={color} />
                    <div style={{ padding: 10, display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 8 }}>
                      {widgets.map((w) => (
                        <div key={w.id} style={widgetSize(w)}>
                          <SheetWidget widget={w} rows={rows} />
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {editingTpl === t.code && (
                  <WidgetsEditor
                    widgets={widgets}
                    fields={fields}
                    period={period}
                    onChange={(ws) => updateWidgets(t.code, ws)}
                    onReset={() => { resetWidgets(t.code); toast.success('Reset ke default'); }}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

// ============================================================
// Inline widgets editor
// ============================================================

// ============================================================
// Per-template Operational Summary — premium SaaS style
// 4 KPI + sparkline inline + status pill + hover micro-interaction
// ============================================================
function TemplateOpsSummary({ reports, color }: { reports: Report[]; color: string }) {
  const total = reports.length;
  const approved = reports.filter((r) => r.status === 'APPROVED' || r.status === 'APPROVED_MINOR').length;
  const pending = reports.filter((r) => r.status === 'SUBMITTED' || r.status === 'DRAFT').length;
  const rejected = reports.filter((r) => r.status === 'REJECTED').length;
  const picSet = new Set<string>();
  let lastTs = 0;
  for (const r of reports) {
    const pic = (r.payload_json?.pic as string) || (r.payload_json?.PIC as string) || (r.payload_json?.checker as string);
    if (pic) picSet.add(String(pic));
    const t = new Date(r.created_at).getTime();
    if (t > lastTs) lastTs = t;
  }
  const uniquePic = picSet.size;
  const lastEntry = lastTs ? new Date(lastTs) : null;

  // Sparkline data — 7 bucket harian terakhir
  const spark = useMemo(() => {
    const buckets = new Map<string, number>();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      buckets.set(d.toISOString().slice(0, 10), 0);
    }
    for (const r of reports) {
      if (buckets.has(r.tgl)) buckets.set(r.tgl, (buckets.get(r.tgl) || 0) + 1);
    }
    return Array.from(buckets.values());
  }, [reports]);
  const sparkMax = Math.max(1, ...spark);

  // Trend momentum
  const sorted = [...reports].sort((a, b) => a.tgl.localeCompare(b.tgl));
  const mid = Math.floor(sorted.length / 2);
  const firstHalf = sorted.slice(0, mid).length;
  const secondHalf = sorted.slice(mid).length;
  const trendPct = firstHalf > 0 ? Math.round(((secondHalf - firstHalf) / firstHalf) * 100) : 0;
  const trendUp = secondHalf > firstHalf;

  // Status operasional
  const statusKind = rejected > 0 ? 'bad' : pending > 0 ? 'warn' : 'good';
  const statusColor = statusKind === 'bad' ? 'var(--danger)' : statusKind === 'warn' ? 'var(--warning)' : 'var(--success)';
  const statusSoft = statusKind === 'bad' ? 'var(--danger-soft)' : statusKind === 'warn' ? 'var(--warning-soft)' : 'var(--success-soft)';
  const statusLabel = rejected > 0 ? `${rejected} ditolak` : pending > 0 ? `${pending} pending` : 'Semua OK';

  function timeAgo(d: Date | null): string {
    if (!d) return '—';
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return Math.floor(diff / 60) + 'm lalu';
    if (diff < 86400) return Math.floor(diff / 3600) + 'j lalu';
    return Math.floor(diff / 86400) + 'h lalu';
  }

  const kpiCellStyle: React.CSSProperties = {
    position: 'relative', padding: '12px 14px',
    transition: 'background .15s ease',
    cursor: 'default',
  };
  const labelStyle: React.CSSProperties = {
    fontSize: 9, color: 'var(--gray-500)', fontWeight: 600,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 6,
  };

  return (
    <div style={{
      background: 'linear-gradient(180deg, var(--surface-sunken, var(--gray-50)) 0%, transparent 100%)',
      borderBottom: 'var(--border)',
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
      gap: 0,
    }}>
      {/* KPI 1: Total dengan sparkline inline */}
      <div style={{ ...kpiCellStyle, borderRight: 'var(--border)' }}>
        <div style={labelStyle}>Total</div>
        <div style={{ display: 'flex', alignItems: 'flex-end', gap: 8, justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--gray-900)', lineHeight: 1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{total}</span>
            {total >= 2 && Math.abs(trendPct) >= 5 && (
              <span style={{ fontSize: 10, fontWeight: 600, color: trendUp ? 'var(--success)' : 'var(--danger)', background: trendUp ? 'var(--success-soft)' : 'var(--danger-soft)', padding: '1px 6px', borderRadius: 999, display: 'inline-flex', alignItems: 'center', gap: 2, width: 'fit-content' }}>
                {trendUp ? '↑' : '↓'} {Math.abs(trendPct)}%
              </span>
            )}
          </div>
          {/* Sparkline SVG inline */}
          {total > 0 && (
            <svg width="50" height="24" viewBox="0 0 50 24" style={{ flexShrink: 0 }}>
              <defs>
                <linearGradient id={'spark-' + color.replace(/[^a-z0-9]/gi, '')} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={color} stopOpacity="0.3" />
                  <stop offset="100%" stopColor={color} stopOpacity="0" />
                </linearGradient>
              </defs>
              <polyline
                points={spark.map((v, i) => `${(i / (spark.length - 1)) * 50},${24 - (v / sparkMax) * 20}`).join(' ')}
                fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"
              />
              <polygon
                points={`0,24 ${spark.map((v, i) => `${(i / (spark.length - 1)) * 50},${24 - (v / sparkMax) * 20}`).join(' ')} 50,24`}
                fill={'url(#spark-' + color.replace(/[^a-z0-9]/gi, '') + ')'}
              />
            </svg>
          )}
        </div>
      </div>

      {/* KPI 2: Status operasional dengan pill premium */}
      <div style={{ ...kpiCellStyle, borderRight: 'var(--border)' }}>
        <div style={labelStyle}>Status</div>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px 3px 6px', borderRadius: 999, background: statusSoft, color: statusColor, fontSize: 11, fontWeight: 600 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: statusColor, boxShadow: '0 0 0 2px ' + statusSoft }} />
          {statusLabel}
        </div>
        {total > 0 && (
          <div style={{ display: 'flex', height: 4, borderRadius: 2, overflow: 'hidden', background: 'var(--gray-200)', marginTop: 8 }}>
            {approved > 0 && <div style={{ width: (approved / total * 100) + '%', background: 'var(--success)' }} title={approved + ' approved'} />}
            {pending > 0 && <div style={{ width: (pending / total * 100) + '%', background: 'var(--warning)' }} title={pending + ' pending'} />}
            {rejected > 0 && <div style={{ width: (rejected / total * 100) + '%', background: 'var(--danger)' }} title={rejected + ' rejected'} />}
          </div>
        )}
      </div>

      {/* KPI 3: PIC aktif dengan avatar stack hint */}
      <div style={{ ...kpiCellStyle, borderRight: 'var(--border)' }}>
        <div style={labelStyle}>PIC Aktif</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 22, fontWeight: 700, color: 'var(--gray-900)', lineHeight: 1, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{uniquePic || '—'}</span>
          {uniquePic > 0 && (
            <div style={{ display: 'flex', alignItems: 'center' }}>
              {Array.from({ length: Math.min(uniquePic, 3) }).map((_, i) => (
                <span key={i} style={{ width: 16, height: 16, borderRadius: 999, background: color + '30', border: '1.5px solid var(--surface, #fff)', marginLeft: i === 0 ? 0 : -6 }} />
              ))}
              {uniquePic > 3 && <span style={{ fontSize: 9, color: 'var(--gray-500)', marginLeft: 3 }}>+{uniquePic - 3}</span>}
            </div>
          )}
        </div>
        {uniquePic > 0 && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4 }}>orang submit periode ini</div>}
      </div>

      {/* KPI 4: Laporan terakhir dengan pulse dot kalau baru */}
      <div style={kpiCellStyle}>
        <div style={labelStyle}>Entry Terakhir</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {lastEntry && (Date.now() - lastEntry.getTime()) < 3600000 && (
            <span style={{ width: 8, height: 8, borderRadius: 999, background: 'var(--success)', boxShadow: '0 0 0 3px var(--success-soft)', animation: 'pulse-dot 2s ease-in-out infinite' }} />
          )}
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{timeAgo(lastEntry)}</span>
        </div>
        {lastEntry && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>{lastEntry.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</div>}
      </div>
    </div>
  );
}

function WidgetsEditor({ widgets, fields, period, onChange, onReset }: {
  widgets: Widget[]; fields: TemplateField[]; period: Period;
  onChange: (ws: Widget[]) => void; onReset: () => void;
}) {
  const metaFields: TemplateField[] = [
    { template_id: '', field_key: 'status', label: 'Status', field_type: 'text', dashboard_widget: null },
    { template_id: '', field_key: 'tgl', label: 'Tanggal', field_type: 'date', dashboard_widget: null },
    { template_id: '', field_key: '_hari', label: 'Hari (Sen-Min)', field_type: 'text', dashboard_widget: null },
    { template_id: '', field_key: '_week', label: 'Minggu (W1-W5)', field_type: 'text', dashboard_widget: null },
    { template_id: '', field_key: '_bulan', label: 'Bulan (YYYY-MM)', field_type: 'text', dashboard_widget: null },
  ];
  const allFields = [...metaFields, ...fields];
  const numFields = allFields.filter((f) => f.field_type === 'number');

  function updateOne(id: string, patch: Partial<Widget>) {
    onChange(widgets.map((w) => w.id === id ? { ...w, ...patch } : w));
  }
  function addWidget() {
    const numField = numFields[0];
    const trendDim = period === 'minggu' ? '_hari' : period === 'bulan' ? '_week' : '_bulan';
    const w: Widget = {
      id: 'w' + Date.now(),
      type: 'bar',
      title: 'Widget baru',
      dimension: trendDim,
      metric: numField?.field_key,
      agg: 'count',
      filters: [],
      w: 6, h: 2,
      color: chartPalette[widgets.length % chartPalette.length]
    };
    onChange([...widgets, w]);
  }
  function removeWidget(id: string) {
    onChange(widgets.filter((w) => w.id !== id));
  }

  return (
    <div style={{ borderTop: 'var(--border)', padding: 12, background: 'var(--gray-50)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gray-700)', textTransform: 'uppercase', letterSpacing: 0.4 }}>Editor Widget ({widgets.length})</div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" onClick={onReset} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }}>Reset default</button>
          <button type="button" onClick={addWidget} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }}><Icon.Plus size={10} /> Widget</button>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {widgets.map((w) => (
          <div key={w.id} style={{ border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 8, background: 'var(--surface)', display: 'grid', gridTemplateColumns: '1fr 1fr 1fr auto', gap: 6 }}>
            <input value={w.title} onChange={(e) => updateOne(w.id, { title: e.target.value })} className="input" style={{ height: 26, fontSize: 11, gridColumn: 'span 4' }} placeholder="Judul" />
            <select value={w.type} onChange={(e) => updateOne(w.id, { type: e.target.value as ChartType })} className="input" style={{ height: 26, fontSize: 11 }}>
              {CHART_TYPES.map((t) => <option key={t} value={t}>{chartTypeLabel(t)}</option>)}
            </select>
            <select value={w.agg} onChange={(e) => updateOne(w.id, { agg: e.target.value as Aggregation })} className="input" style={{ height: 26, fontSize: 11 }}>
              {AGGS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
            </select>
            {w.type !== 'kpi' ? (
              <select value={w.dimension || ''} onChange={(e) => updateOne(w.id, { dimension: e.target.value || undefined })} className="input" style={{ height: 26, fontSize: 11 }}>
                <option value="">(dimensi)</option>
                {allFields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
              </select>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => removeWidget(w.id)} className="edra-icon-btn" style={{ width: 26, height: 26, background: 'transparent', border: 0, color: 'var(--danger)', cursor: 'pointer' }} title="Hapus"><Icon.Trash size={12} color="currentColor" /></button>
            {w.agg !== 'count' && w.agg !== 'distinct' && (
              <select value={w.metric || ''} onChange={(e) => updateOne(w.id, { metric: e.target.value || undefined })} className="input" style={{ height: 26, fontSize: 11, gridColumn: 'span 2' }}>
                <option value="">(metric kolom number)</option>
                {numFields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
              </select>
            )}
            <select value={w.w} onChange={(e) => updateOne(w.id, { w: Number(e.target.value) })} className="input" style={{ height: 26, fontSize: 11 }}>
              {[3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>W {n}/12</option>)}
            </select>
            <select value={w.h} onChange={(e) => updateOne(w.id, { h: Number(e.target.value) })} className="input" style={{ height: 26, fontSize: 11 }}>
              {[1, 2, 3].map((n) => <option key={n} value={n}>H {n}</option>)}
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

// ============================================================
// SheetDashCard — lazy-fetch via IntersectionObserver
// Hanya trigger fetchSheetRows saat card masuk viewport
// ============================================================
function SheetDashCard({ d, rows, err, busy, onVisible, onRefresh, onHide }: {
  d: SheetDash;
  rows?: Row[];
  err?: string;
  busy?: boolean;
  onVisible: () => void;
  onRefresh: () => void;
  onHide: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const triggered = useRef(false);
  useEffect(() => {
    if (!ref.current || triggered.current) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && !triggered.current) {
        triggered.current = true;
        onVisible();
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [onVisible]);

  const widgets = d.config_json?.widgets || [];
  const data = rows || [];
  return (
    <div ref={ref} className="card" style={{ padding: 0, overflow: "hidden" }}>
      <div style={{ padding: "10px 14px", borderBottom: "var(--border)", display: "flex", gap: 10, alignItems: "center", background: "var(--warm-soft)" }}>
        <span style={{ width: 28, height: 28, borderRadius: "var(--r-md)", background: "var(--warm)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
          <Icon.ChartBar size={13} color="#fff" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--gray-900)" }}>{d.name}</div>
          <div style={{ fontSize: 10, color: "var(--gray-600)", marginTop: 1 }}>
            {data.length ? data.length + " baris" : (busy ? "Memuat..." : (triggered.current ? "Belum ter-sync" : "Scroll untuk memuat"))}
            {d.last_synced_at && " · " + new Date(d.last_synced_at).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}
          </div>
        </div>
        <button type="button" onClick={onRefresh} disabled={busy} className="btn" style={{ height: 26, padding: "0 8px", fontSize: 11 }}>
          <Icon.Refresh size={11} /> {busy ? "..." : "Sync"}
        </button>
        <Link to={"/spv/sheets/" + d.id + "/edit"} className="btn" style={{ height: 26, padding: "0 8px", fontSize: 11 }}>
          <Icon.Settings size={11} /> Atur
        </Link>
        <button type="button" onClick={onHide} className="edra-icon-btn" style={{ background: "transparent", border: 0, color: "var(--gray-500)", cursor: "pointer", padding: 4 }} title="Sembunyikan">
          <Icon.X size={13} />
        </button>
      </div>
      {err && (
        <div style={{ padding: 14, background: "var(--danger-soft)", color: "var(--danger)", fontSize: 12, display: "flex", gap: 8, alignItems: "center" }}>
          <Icon.Alert size={14} color="currentColor" />
          <div style={{ flex: 1 }}>Gagal fetch: {err}. Pastikan sheet di-share &quot;Anyone with the link can view&quot;.</div>
        </div>
      )}
      {!err && widgets.length === 0 && (
        <div style={{ padding: 20, textAlign: "center" }}>
          <div style={{ fontSize: 12, color: "var(--gray-500)" }}>Belum ada widget di-config. <Link to={"/spv/sheets/" + d.id + "/edit"} style={{ color: "var(--accent)" }}>Atur widget →</Link></div>
        </div>
      )}
      {!err && widgets.length > 0 && busy && !data.length && (
        <div style={{ padding: 40, textAlign: "center", color: "var(--gray-500)", fontSize: 12 }}>
          <Icon.Refresh size={14} /> Memuat data...
        </div>
      )}
      {!err && widgets.length > 0 && data.length > 0 && (
        <div style={{ padding: 12, display: "grid", gridTemplateColumns: "repeat(12, 1fr)", gap: 10 }}>
          {widgets.map((w) => (
            <div key={w.id} style={widgetSize(w)}>
              <SheetWidget widget={w} rows={data} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

