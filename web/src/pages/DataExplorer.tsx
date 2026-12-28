import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars, VBars, Donut, LineChart, PieChart } from '../components/Chart';
import { chartPalette } from '../lib/sheetDashboard';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { Icon } from '../components/Icon';
import { useDebounced } from '../lib/useDebounced';

type Template = { id: string; code: string; name: string; group_name: string | null; tone: string | null };
type Field = { field_key: string; label: string; field_type: string };
type Report = { id: string; no: string; template_code: string; tgl: string; status: string; payload_json: Record<string, unknown>; warehouse_id: string | null; created_by: string; created_at: string };
type W = { id: string; code: string; name: string };
type Profile = { id: string; full_name: string };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function rangeOf(p: '7d'|'30d'|'90d'|'ytd'|'all'|'custom', from?: string, to?: string): [string, string] {
  if (p === 'custom') return [from || '', to || ''];
  const now = new Date(); const t = iso(now);
  if (p === 'all') return ['2020-01-01', t];
  const f = new Date(now);
  if (p === '7d') f.setDate(f.getDate() - 7);
  else if (p === '30d') f.setDate(f.getDate() - 30);
  else if (p === '90d') f.setDate(f.getDate() - 90);
  else f.setMonth(0, 1);
  return [iso(f), t];
}

type ChartKind = 'bar' | 'vbar' | 'line' | 'donut' | 'pie';

export default function DataExplorer() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [fields, setFields] = useState<Field[]>([]);
  const [warehouses, setWarehouses] = useState<W[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [rows, setRows] = useState<Report[]>([]);
  const [busy, setBusy] = useState(false);

  // Filters
  const [tplCode, setTplCode] = useState<string>('muat');
  const [period, setPeriod] = useState<'7d'|'30d'|'90d'|'ytd'|'all'|'custom'>('30d');
  const [cFrom, setCFrom] = useState(''); const [cTo, setCTo] = useState('');
  const [status, setStatus] = useState<string>('');
  const [whId, setWhId] = useState<string>('');
  const [colFilters, setColFilters] = useState<Record<string, string>>({});
  const colFiltersDeb = useDebounced(colFilters, 200);

  // View
  const [view, setView] = useState<'table'|'pivot'|'chart'>('table');
  const [pivotCol, setPivotCol] = useState<string>('status');
  const [pivotAgg, setPivotAgg] = useState<'count'|'sum'|'avg'>('count');
  const [pivotField, setPivotField] = useState<string>('');
  const [chartType, setChartType] = useState<ChartKind>('bar');
  const [sortCol, setSortCol] = useState<string>('tgl');
  const [sortDesc, setSortDesc] = useState(true);
  const [visibleCols, setVisibleCols] = useState<Set<string>>(new Set());
  const [showColsPicker, setShowColsPicker] = useState(false);

  useEffect(() => {
    supabase.from('report_templates').select('id,code,name,group_name,tone').eq('is_active', true).order('name').then(({ data }) => setTemplates((data as Template[]) ?? []));
    supabase.from('warehouses').select('id,code,name').then(({ data }) => setWarehouses((data as W[]) ?? []));
    supabase.from('profiles').select('id,full_name').then(({ data }) => setProfiles((data as Profile[]) ?? []));
  }, []);

  useEffect(() => {
    const t = templates.find((x) => x.code === tplCode); if (!t) return;
    supabase.from('template_fields').select('field_key,label,field_type').eq('template_id', t.id).order('order_index').then(({ data }) => {
      const f = (data as Field[]) ?? [];
      setFields(f);
      const savedVis = localStorage.getItem('explorer:cols:' + tplCode);
      setVisibleCols(savedVis ? new Set(JSON.parse(savedVis)) : new Set(['no','tgl','status','created_by', ...f.filter((x) => !['photo','signature','textarea'].includes(x.field_type)).slice(0, 5).map((x) => x.field_key)]));
      setPivotField(f.find((x) => x.field_type === 'number')?.field_key || '');
    });
  }, [tplCode, templates]);

  const [from, to] = useMemo(() => rangeOf(period, cFrom, cTo), [period, cFrom, cTo]);

  async function load() {
    if (!from || !to) return;
    setBusy(true);
    let q = supabase.from('reports').select('id,no,template_code,tgl,status,payload_json,warehouse_id,created_by,created_at').eq('template_code', tplCode).gte('tgl', from).lte('tgl', to).limit(5000);
    if (status) q = q.eq('status', status);
    if (whId) q = q.eq('warehouse_id', whId);
    const { data } = await q;
    setRows((data as Report[]) ?? []);
    setBusy(false);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tplCode, from, to, status, whId]);

  useEffect(() => { if (visibleCols.size) localStorage.setItem('explorer:cols:' + tplCode, JSON.stringify([...visibleCols])); }, [visibleCols, tplCode]);

  const whName = (id: string | null) => warehouses.find((w) => w.id === id)?.name || '-';
  const userName = (id: string) => profiles.find((p) => p.id === id)?.full_name || id.slice(0, 8);

  const getCell = (r: Report, col: string): unknown => {
    if (col === 'no') return r.no;
    if (col === 'tgl') return r.tgl;
    if (col === 'status') return r.status;
    if (col === 'warehouse') return whName(r.warehouse_id);
    if (col === 'created_by') return userName(r.created_by);
    const v = r.payload_json[col];
    if (typeof v === 'object' && v && 'url' in (v as object)) return 'foto';
    if (Array.isArray(v)) return v.join(', ');
    return v ?? '';
  };

  const filtered = useMemo(() => {
    let out = rows;
    for (const [col, val] of Object.entries(colFiltersDeb)) {
      if (!val) continue;
      out = out.filter((r) => String(getCell(r, col)).toLowerCase().includes(val.toLowerCase()));
    }
    return out;
  }, [rows, colFiltersDeb, warehouses, profiles]);

  const sorted = useMemo(() => {
    const arr = [...filtered];
    arr.sort((a, b) => {
      const av = getCell(a, sortCol); const bv = getCell(b, sortCol);
      if (av == null || av === '') return 1; if (bv == null || bv === '') return -1;
      const an = Number(av); const bn = Number(bv);
      if (!isNaN(an) && !isNaN(bn)) return sortDesc ? bn - an : an - bn;
      return sortDesc ? String(bv).localeCompare(String(av)) : String(av).localeCompare(String(bv));
    });
    return arr;
  }, [filtered, sortCol, sortDesc]);

  const pivot = useMemo(() => {
    if (view !== 'pivot' && view !== 'chart') return [];
    const m: Record<string, { count: number; sum: number }> = {};
    filtered.forEach((r) => {
      const key = String(getCell(r, pivotCol) || '-');
      if (!m[key]) m[key] = { count: 0, sum: 0 };
      m[key].count++;
      if (pivotField) {
        const v = r.payload_json[pivotField]; const n = Number(v);
        if (!isNaN(n)) m[key].sum += n;
      }
    });
    return Object.entries(m).map(([label, s]) => ({ label, value: pivotAgg === 'count' ? s.count : pivotAgg === 'sum' ? s.sum : (s.count ? s.sum / s.count : 0) })).sort((a, b) => b.value - a.value);
  }, [filtered, pivotCol, pivotAgg, pivotField, view]);

  const allCols: { key: string; label: string; type?: string }[] = [
    { key: 'no', label: 'No. Laporan' },
    { key: 'tgl', label: 'Tanggal' },
    { key: 'status', label: 'Status' },
    { key: 'warehouse', label: 'Gudang' },
    { key: 'created_by', label: 'PIC' },
    ...fields.map((f) => ({ key: f.field_key, label: f.label, type: f.field_type }))
  ];
  const activeCols = allCols.filter((c) => visibleCols.has(c.key));

  function toggleCol(k: string) { const n = new Set(visibleCols); if (n.has(k)) n.delete(k); else n.add(k); setVisibleCols(n); }
  function exportCsv() {
    const header = activeCols.map((c) => c.label);
    const lines = [header.join(',')];
    sorted.forEach((r) => lines.push(activeCols.map((c) => JSON.stringify(getCell(r, c.key) ?? '')).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'explorer_' + tplCode + '_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  }
  function clearFilters() { setColFilters({}); }

  function statusBadgeClass(s: string) {
    if (s === 'APPROVED') return 'badge badge-success';
    if (s === 'REJECTED') return 'badge badge-danger';
    if (s === 'SUBMITTED') return 'badge badge-warning';
    return 'badge';
  }

  const stats = {
    total: filtered.length,
    approved: filtered.filter((r) => r.status === 'APPROVED').length,
    waiting: filtered.filter((r) => r.status === 'SUBMITTED').length,
    rejected: filtered.filter((r) => r.status === 'REJECTED').length,
  };
  const numericFields = fields.filter((f) => f.field_type === 'number');
  const hasColFilter = Object.values(colFilters).some(Boolean);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Data Explorer</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Filter, sort, pivot, chart, dan export data laporan.</div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" onClick={load} disabled={busy} className="btn">
            <Icon.Refresh size={13} /> {busy ? 'Memuat...' : 'Refresh'}
          </button>
          <button type="button" onClick={exportCsv} className="btn btn-primary">
            <Icon.Download size={13} color="#fff" /> CSV ({sorted.length})
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="card" style={{ padding: 12, marginBottom: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
        <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Laporan
          <select value={tplCode} onChange={(e) => setTplCode(e.target.value)} className="input" style={{ marginTop: 4 }}>
            {templates.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Periode
          <select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} className="input" style={{ marginTop: 4 }}>
            <option value="7d">7 hari terakhir</option>
            <option value="30d">30 hari terakhir</option>
            <option value="90d">90 hari terakhir</option>
            <option value="ytd">Tahun ini</option>
            <option value="all">Semua</option>
            <option value="custom">Kustom...</option>
          </select>
        </label>
        {period === 'custom' && <>
          <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Dari<input type="date" value={cFrom} onChange={(e) => setCFrom(e.target.value)} className="input" style={{ marginTop: 4 }} /></label>
          <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Sampai<input type="date" value={cTo} onChange={(e) => setCTo(e.target.value)} className="input" style={{ marginTop: 4 }} /></label>
        </>}
        <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Status
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="input" style={{ marginTop: 4 }}>
            <option value="">Semua</option><option value="SUBMITTED">Menunggu</option><option value="APPROVED">Disetujui</option><option value="REJECTED">Ditolak</option><option value="DRAFT">Draft</option>
          </select>
        </label>
        <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Gudang
          <select value={whId} onChange={(e) => setWhId(e.target.value)} className="input" style={{ marginTop: 4 }}>
            <option value="">Semua gudang</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      </div>

      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 12 }}>
        {[
          { l: 'Total', v: stats.total, c: undefined },
          { l: 'Menunggu', v: stats.waiting, c: 'var(--warning)' },
          { l: 'Disetujui', v: stats.approved, c: 'var(--success)' },
          { l: 'Ditolak', v: stats.rejected, c: 'var(--danger)' }
        ].map((k) => (
          <div key={k.l} className="card" style={{ padding: 12 }}>
            <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k.l}</div>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: k.v > 0 ? (k.c || 'var(--gray-900)') : 'var(--gray-400)' }}>{k.v.toLocaleString('id-ID')}</div>
          </div>
        ))}
      </div>

      {/* View toggle + context controls */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {(['table','pivot','chart'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: view === v ? 'var(--gray-100)' : 'transparent', color: view === v ? 'var(--gray-900)' : 'var(--gray-600)', textTransform: 'capitalize' }}>
              {v === 'table' ? 'Tabel' : v === 'pivot' ? 'Pivot' : 'Chart'}
            </button>
          ))}
        </div>
        {view === 'table' && (
          <>
            {hasColFilter && <button type="button" onClick={clearFilters} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11, color: 'var(--danger)' }}><Icon.X size={12} color="currentColor" /> Clear</button>}
            <div style={{ position: 'relative', marginLeft: 'auto' }}>
              <button type="button" onClick={() => setShowColsPicker(!showColsPicker)} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                <Icon.Filter size={12} /> Kolom ({activeCols.length}/{allCols.length})
              </button>
              {showColsPicker && (
                <>
                  <div onClick={() => setShowColsPicker(false)} style={{ position: 'fixed', inset: 0, zIndex: 20 }} />
                  <div className="card" style={{ position: 'absolute', zIndex: 21, right: 0, top: 'calc(100% + 4px)', padding: 10, maxHeight: 320, overflowY: 'auto', minWidth: 220, boxShadow: 'var(--shadow-dropdown)' }}>
                    {allCols.map((c) => (
                      <label key={c.key} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 4px', fontSize: 12, cursor: 'pointer' }}>
                        <input type="checkbox" checked={visibleCols.has(c.key)} onChange={() => toggleCol(c.key)} />
                        {c.label}
                      </label>
                    ))}
                  </div>
                </>
              )}
            </div>
          </>
        )}
        {(view === 'pivot' || view === 'chart') && (
          <>
            <label style={{ fontSize: 11, color: 'var(--gray-600)', display: 'flex', alignItems: 'center', gap: 6 }}>Group by
              <select value={pivotCol} onChange={(e) => setPivotCol(e.target.value)} className="input" style={{ height: 28, fontSize: 12, padding: '0 6px', width: 'auto' }}>
                <option value="status">Status</option>
                <option value="warehouse">Gudang</option>
                <option value="created_by">PIC</option>
                <option value="tgl">Tanggal</option>
                {fields.filter((f) => !['photo','signature','textarea'].includes(f.field_type)).map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
              </select>
            </label>
            <label style={{ fontSize: 11, color: 'var(--gray-600)', display: 'flex', alignItems: 'center', gap: 6 }}>Agg
              <select value={pivotAgg} onChange={(e) => setPivotAgg(e.target.value as typeof pivotAgg)} className="input" style={{ height: 28, fontSize: 12, padding: '0 6px', width: 'auto' }}>
                <option value="count">Count</option>
                {numericFields.length > 0 && <option value="sum">Sum</option>}
                {numericFields.length > 0 && <option value="avg">Avg</option>}
              </select>
            </label>
            {pivotAgg !== 'count' && numericFields.length > 0 && (
              <label style={{ fontSize: 11, color: 'var(--gray-600)', display: 'flex', alignItems: 'center', gap: 6 }}>Field
                <select value={pivotField} onChange={(e) => setPivotField(e.target.value)} className="input" style={{ height: 28, fontSize: 12, padding: '0 6px', width: 'auto' }}>
                  {numericFields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
                </select>
              </label>
            )}
            {view === 'chart' && (
              <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2, marginLeft: 'auto' }}>
                {(['bar','vbar','line','donut','pie'] as const).map((c) => (
                  <button key={c} type="button" onClick={() => setChartType(c)} style={{ height: 26, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 11, background: chartType === c ? 'var(--gray-100)' : 'transparent', color: chartType === c ? 'var(--gray-900)' : 'var(--gray-600)', textTransform: 'capitalize' }}>{c}</button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Content */}
      {view === 'table' && (
        busy ? <SkeletonList count={5} /> : (
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--gray-50)' }}>
                    {activeCols.map((c) => (
                      <th key={c.key} style={{ textAlign: 'left', padding: '8px 12px', borderBottom: 'var(--border)', color: 'var(--gray-700)', fontWeight: 600, fontSize: 11, whiteSpace: 'nowrap', cursor: 'pointer', textTransform: 'uppercase', letterSpacing: 0.4 }} onClick={() => { if (sortCol === c.key) setSortDesc(!sortDesc); else { setSortCol(c.key); setSortDesc(false); } }}>
                        {c.label}{sortCol === c.key && (sortDesc ? ' ↓' : ' ↑')}
                      </th>
                    ))}
                  </tr>
                  <tr>
                    {activeCols.map((c) => (
                      <th key={c.key} style={{ padding: '6px 8px', borderBottom: 'var(--border)' }}>
                        <input value={colFilters[c.key] || ''} onChange={(e) => setColFilters({ ...colFilters, [c.key]: e.target.value })} placeholder="filter..." className="input" style={{ height: 24, padding: '0 6px', fontSize: 11 }} />
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((r) => (
                    <tr key={r.id} style={{ borderBottom: 'var(--border)' }}>
                      {activeCols.map((c) => {
                        const val = getCell(r, c.key);
                        if (c.key === 'status') return <td key={c.key} style={{ padding: '8px 12px' }}><span className={statusBadgeClass(String(val))}>{String(val)}</span></td>;
                        return <td key={c.key} style={{ padding: '8px 12px', color: 'var(--gray-800)' }}>{String(val) || <span style={{ color: 'var(--gray-300)' }}>—</span>}</td>;
                      })}
                    </tr>
                  ))}
                  {sorted.length === 0 && (
                    <tr><td colSpan={activeCols.length} style={{ padding: 0 }}>
                      <EmptyState icon={Icon.Filter} title="Tidak ada data" description={hasColFilter ? 'Coba hapus filter kolom atau ubah periode.' : 'Belum ada laporan untuk filter ini.'} compact />
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div style={{ padding: '8px 14px', borderTop: 'var(--border)', background: 'var(--gray-50)', fontSize: 11, color: 'var(--gray-500)', display: 'flex', justifyContent: 'space-between' }}>
              <span>{sorted.length} baris · {activeCols.length} kolom · klik header untuk sort</span>
              <span>{from} — {to}</span>
            </div>
          </div>
        )
      )}

      {view === 'pivot' && (
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '10px 14px', borderBottom: 'var(--border)' }}>
            <h2>Pivot: {pivotAgg === 'count' ? 'Count' : pivotAgg === 'sum' ? 'Sum ' + pivotField : 'Avg ' + pivotField} per {pivotCol}</h2>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{pivot.length} grup · total {filtered.length} laporan</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>
                <th style={{ textAlign: 'left', padding: '10px 14px', width: 40 }}>#</th>
                <th style={{ textAlign: 'left', padding: '10px 14px' }}>{pivotCol}</th>
                <th style={{ textAlign: 'right', padding: '10px 14px' }}>Nilai</th>
                <th style={{ textAlign: 'left', padding: '10px 14px', width: '40%' }}>Distribusi</th>
                <th style={{ textAlign: 'right', padding: '10px 14px', width: 60 }}>%</th>
              </tr>
            </thead>
            <tbody>
              {pivot.map((p, i) => {
                const total = pivot.reduce((a, b) => a + b.value, 0) || 1;
                const pct = (p.value / total) * 100;
                return (
                  <tr key={p.label} style={{ borderTop: 'var(--border)' }}>
                    <td style={{ padding: '8px 14px', color: 'var(--gray-500)' }}>{i + 1}</td>
                    <td style={{ padding: '8px 14px', fontWeight: 500 }}>{p.label}</td>
                    <td style={{ padding: '8px 14px', textAlign: 'right', fontWeight: 600, color: 'var(--accent)' }}>{Math.round(p.value * 100) / 100}</td>
                    <td style={{ padding: '8px 14px' }}><div style={{ height: 6, background: 'var(--gray-100)', borderRadius: 999, overflow: 'hidden' }}><div style={{ height: '100%', width: pct + '%', background: chartPalette[i % chartPalette.length], borderRadius: 999 }} /></div></td>
                    <td style={{ padding: '8px 14px', textAlign: 'right', color: 'var(--gray-500)' }}>{pct.toFixed(1)}%</td>
                  </tr>
                );
              })}
              {pivot.length === 0 && <tr><td colSpan={5} style={{ padding: 0 }}><EmptyState icon={Icon.ChartBar} title="Tidak ada data" compact /></td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {view === 'chart' && (
        <div className="card" style={{ padding: 16 }}>
          <div style={{ marginBottom: 14 }}>
            <h2>{pivotAgg === 'count' ? 'Count' : pivotAgg === 'sum' ? 'Sum ' + pivotField : 'Avg ' + pivotField} per {pivotCol}</h2>
          </div>
          {pivot.length === 0 && <EmptyState icon={Icon.ChartBar} title="Tidak ada data untuk chart" compact />}
          {pivot.length > 0 && chartType === 'bar' && <Bars items={pivot} color="var(--accent)" />}
          {pivot.length > 0 && chartType === 'vbar' && <VBars items={pivot} color="var(--accent)" height={280} />}
          {pivot.length > 0 && chartType === 'line' && <LineChart items={pivot} color="var(--accent)" height={240} filled />}
          {pivot.length > 0 && chartType === 'donut' && <Donut items={pivot.slice(0, 10).map((p, i) => ({ label: p.label, value: p.value, color: chartPalette[i % chartPalette.length] }))} size={240} />}
          {pivot.length > 0 && chartType === 'pie' && <PieChart items={pivot.slice(0, 10).map((p, i) => ({ label: p.label, value: p.value, color: chartPalette[i % chartPalette.length] }))} size={240} />}
        </div>
      )}
    </Shell>
  );
}
