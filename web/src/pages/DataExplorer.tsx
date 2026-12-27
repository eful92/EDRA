import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars, VBars, Donut } from '../components/Chart';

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

const palette = ['#0d9488','#1a73e8','#f59e0b','#8b5cf6','#ef4444','#10b981','#0ea5e9','#f97316','#14b8a6','#a855f7'];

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

  // View
  const [view, setView] = useState<'table'|'pivot'|'chart'>('table');
  const [pivotCol, setPivotCol] = useState<string>('status');
  const [pivotAgg, setPivotAgg] = useState<'count'|'sum'|'avg'>('count');
  const [pivotField, setPivotField] = useState<string>('');
  const [chartType, setChartType] = useState<'bar'|'vbar'|'donut'>('bar');
  const [sortCol, setSortCol] = useState<string>('tgl');
  const [sortDesc, setSortDesc] = useState(true);
  const [visibleCols, setVisibleCols] = useState<Set<string>>(new Set());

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
    for (const [col, val] of Object.entries(colFilters)) {
      if (!val) continue;
      out = out.filter((r) => String(getCell(r, col)).toLowerCase().includes(val.toLowerCase()));
    }
    return out;
  }, [rows, colFilters]);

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

  function statusColor(s: string) { return s === 'APPROVED' ? '#0d8a60' : s === 'REJECTED' ? '#a8292f' : s === 'SUBMITTED' ? '#a85c10' : '#64748b'; }

  const stats = {
    total: filtered.length,
    approved: filtered.filter((r) => r.status === 'APPROVED').length,
    waiting: filtered.filter((r) => r.status === 'SUBMITTED').length,
    rejected: filtered.filter((r) => r.status === 'REJECTED').length,
  };
  const numericFields = fields.filter((f) => f.field_type === 'number');

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, color: '#1a2847', fontWeight: 800 }}>🔎 Data Explorer</h1>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>Klik-klik aja — filter, sort, pivot, chart, export semua data laporan</div>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={load} disabled={busy} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #e5eaf0', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: busy ? 'default' : 'pointer', fontSize: 12 }}>{busy ? '⟳ Memuat...' : '⟳ Refresh'}</button>
          <button type="button" onClick={exportCsv} style={{ minHeight: 36, padding: '0 14px', background: '#0d9488', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>⬇ Export CSV ({sorted.length})</button>
        </div>
      </div>

      {/* Filter bar */}
      <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 12, padding: 14, marginBottom: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
        <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>LAPORAN
          <select value={tplCode} onChange={(e) => setTplCode(e.target.value)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }}>
            {templates.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>PERIODE
          <select value={period} onChange={(e) => setPeriod(e.target.value as typeof period)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }}>
            <option value="7d">7 hari terakhir</option>
            <option value="30d">30 hari terakhir</option>
            <option value="90d">90 hari terakhir</option>
            <option value="ytd">Tahun ini</option>
            <option value="all">Semua</option>
            <option value="custom">Kustom...</option>
          </select>
        </label>
        {period === 'custom' && <>
          <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>DARI<input type="date" value={cFrom} onChange={(e) => setCFrom(e.target.value)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }} /></label>
          <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>SAMPAI<input type="date" value={cTo} onChange={(e) => setCTo(e.target.value)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }} /></label>
        </>}
        <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>STATUS
          <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }}>
            <option value="">Semua</option><option value="SUBMITTED">Menunggu</option><option value="APPROVED">Disetujui</option><option value="REJECTED">Ditolak</option><option value="DRAFT">Draft</option>
          </select>
        </label>
        <label style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>GUDANG
          <select value={whId} onChange={(e) => setWhId(e.target.value)} style={{ width: '100%', minHeight: 38, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 13 }}>
            <option value="">Semua gudang</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </label>
      </div>

      {/* KPI Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 14 }}>
        {[['Total', stats.total, '#1a2847'], ['Menunggu', stats.waiting, '#a85c10'], ['Disetujui', stats.approved, '#0d8a60'], ['Ditolak', stats.rejected, '#a8292f']].map(([l, v, c]) => (
          <div key={l as string} style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 10, padding: 12 }}>
            <div style={{ fontSize: 10, color: '#64748b', fontWeight: 700, textTransform: 'uppercase' }}>{l}</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: c as string }}>{(v as number).toLocaleString('id-ID')}</div>
          </div>
        ))}
      </div>

      {/* View toggle */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: '#fff', border: '1px solid #e5eaf0', borderRadius: 10, padding: 3 }}>
          {(['table','pivot','chart'] as const).map((v) => (
            <button key={v} type="button" onClick={() => setView(v)} style={{ minHeight: 32, padding: '0 14px', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, background: view === v ? '#0d9488' : 'transparent', color: view === v ? '#fff' : '#64748b' }}>
              {v === 'table' ? '📋 Tabel' : v === 'pivot' ? '📊 Pivot' : '📈 Chart'}
            </button>
          ))}
        </div>
        {view === 'table' && (
          <>
            <button type="button" onClick={clearFilters} disabled={!Object.values(colFilters).some(Boolean)} style={{ minHeight: 32, padding: '0 12px', border: '1px solid #e5eaf0', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>✕ Clear filter kolom</button>
            <details style={{ marginLeft: 'auto' }}>
              <summary style={{ cursor: 'pointer', fontSize: 12, color: '#64748b', padding: '6px 12px', background: '#fff', border: '1px solid #e5eaf0', borderRadius: 8 }}>⚙ Pilih kolom ({activeCols.length}/{allCols.length})</summary>
              <div style={{ position: 'absolute', zIndex: 20, marginTop: 6, background: '#fff', border: '1px solid #e5eaf0', borderRadius: 8, padding: 12, boxShadow: '0 4px 12px rgba(0,0,0,.1)', maxHeight: 300, overflowY: 'auto' }}>
                {allCols.map((c) => (
                  <label key={c.key} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '4px 0', fontSize: 12 }}>
                    <input type="checkbox" checked={visibleCols.has(c.key)} onChange={() => toggleCol(c.key)} />
                    {c.label}
                  </label>
                ))}
              </div>
            </details>
          </>
        )}
        {(view === 'pivot' || view === 'chart') && (
          <>
            <label style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>Group by:
              <select value={pivotCol} onChange={(e) => setPivotCol(e.target.value)} style={{ marginLeft: 6, minHeight: 32, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                <option value="status">Status</option>
                <option value="warehouse">Gudang</option>
                <option value="created_by">PIC</option>
                <option value="tgl">Tanggal</option>
                {fields.filter((f) => !['photo','signature','textarea'].includes(f.field_type)).map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
              </select>
            </label>
            <label style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>Agregasi:
              <select value={pivotAgg} onChange={(e) => setPivotAgg(e.target.value as typeof pivotAgg)} style={{ marginLeft: 6, minHeight: 32, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                <option value="count">Jumlah laporan</option>
                {numericFields.length > 0 && <option value="sum">Total (sum)</option>}
                {numericFields.length > 0 && <option value="avg">Rata-rata (avg)</option>}
              </select>
            </label>
            {pivotAgg !== 'count' && numericFields.length > 0 && (
              <label style={{ fontSize: 11, color: '#64748b', fontWeight: 700 }}>Field numerik:
                <select value={pivotField} onChange={(e) => setPivotField(e.target.value)} style={{ marginLeft: 6, minHeight: 32, border: '1px solid #e5eaf0', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                  {numericFields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
                </select>
              </label>
            )}
            {view === 'chart' && (
              <div style={{ display: 'inline-flex', background: '#fff', border: '1px solid #e5eaf0', borderRadius: 8, padding: 2 }}>
                {(['bar','vbar','donut'] as const).map((c) => (
                  <button key={c} type="button" onClick={() => setChartType(c)} style={{ minHeight: 28, padding: '0 10px', border: 0, borderRadius: 6, cursor: 'pointer', fontWeight: 700, fontSize: 11, background: chartType === c ? '#f1f5f9' : 'transparent' }}>{c === 'bar' ? '📊 Horizontal' : c === 'vbar' ? '📈 Vertikal' : '🍩 Donut'}</button>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Content */}
      {view === 'table' && (
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ background: '#f5f7fa' }}>
                <tr>
                  {activeCols.map((c) => (
                    <th key={c.key} style={{ textAlign: 'left', padding: '10px 14px', borderBottom: '1px solid #e5eaf0', color: '#1a2847', fontWeight: 700, whiteSpace: 'nowrap', cursor: 'pointer' }} onClick={() => { if (sortCol === c.key) setSortDesc(!sortDesc); else { setSortCol(c.key); setSortDesc(false); } }}>
                      {c.label}{sortCol === c.key && (sortDesc ? ' ▼' : ' ▲')}
                    </th>
                  ))}
                </tr>
                <tr style={{ background: '#fafbfc' }}>
                  {activeCols.map((c) => (
                    <th key={c.key} style={{ padding: '6px 10px', borderBottom: '1px solid #e5eaf0' }}>
                      <input value={colFilters[c.key] || ''} onChange={(e) => setColFilters({ ...colFilters, [c.key]: e.target.value })} placeholder="🔍" style={{ width: '100%', minHeight: 26, border: '1px solid #e5eaf0', borderRadius: 4, padding: '0 6px', fontSize: 11, boxSizing: 'border-box' }} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {sorted.map((r) => (
                  <tr key={r.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    {activeCols.map((c) => {
                      const val = getCell(r, c.key);
                      if (c.key === 'status') return <td key={c.key} style={{ padding: '8px 14px' }}><span style={{ fontSize: 10, fontWeight: 700, color: statusColor(String(val)), background: statusColor(String(val)) + '20', padding: '2px 8px', borderRadius: 10 }}>{String(val)}</span></td>;
                      return <td key={c.key} style={{ padding: '8px 14px', color: '#1a2847' }}>{String(val) || <span style={{ color: '#cbd5e0' }}>—</span>}</td>;
                    })}
                  </tr>
                ))}
                {sorted.length === 0 && <tr><td colSpan={activeCols.length} style={{ padding: 30, textAlign: 'center', color: '#64748b' }}>Tidak ada data yang cocok filter.</td></tr>}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '10px 14px', borderTop: '1px solid #e5eaf0', background: '#fafbfc', fontSize: 11, color: '#64748b', display: 'flex', justifyContent: 'space-between' }}>
            <span>{sorted.length} baris · {activeCols.length} kolom · klik header untuk sort, kolom filter untuk cari</span>
            <span>Periode: {from} — {to}</span>
          </div>
        </div>
      )}

      {view === 'pivot' && (
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 12, overflow: 'hidden' }}>
          <div style={{ padding: '14px 18px', borderBottom: '1px solid #e5eaf0', background: '#f5f7fa' }}>
            <b style={{ fontSize: 14, color: '#1a2847' }}>Pivot: {pivotAgg === 'count' ? 'Jumlah laporan' : pivotAgg === 'sum' ? 'Total ' + pivotField : 'Rata-rata ' + pivotField} per {pivotCol}</b>
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{pivot.length} grup · total {filtered.length} laporan</div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead style={{ background: '#fafbfc' }}>
              <tr>
                <th style={{ textAlign: 'left', padding: '10px 14px', borderBottom: '1px solid #e5eaf0', width: 40 }}>#</th>
                <th style={{ textAlign: 'left', padding: '10px 14px', borderBottom: '1px solid #e5eaf0' }}>{pivotCol}</th>
                <th style={{ textAlign: 'right', padding: '10px 14px', borderBottom: '1px solid #e5eaf0' }}>Nilai</th>
                <th style={{ textAlign: 'left', padding: '10px 14px', borderBottom: '1px solid #e5eaf0', width: '40%' }}>Distribusi</th>
                <th style={{ textAlign: 'right', padding: '10px 14px', borderBottom: '1px solid #e5eaf0', width: 60 }}>%</th>
              </tr>
            </thead>
            <tbody>
              {pivot.map((p, i) => {
                const total = pivot.reduce((a, b) => a + b.value, 0) || 1;
                const pct = (p.value / total) * 100;
                return (
                  <tr key={p.label} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '8px 14px', color: '#64748b' }}>{i + 1}</td>
                    <td style={{ padding: '8px 14px', color: '#1a2847', fontWeight: 600 }}>{p.label}</td>
                    <td style={{ padding: '8px 14px', textAlign: 'right', fontWeight: 700, color: '#0d9488' }}>{Math.round(p.value * 100) / 100}</td>
                    <td style={{ padding: '8px 14px' }}><div style={{ height: 8, background: '#f1f5f9', borderRadius: 4, overflow: 'hidden' }}><div style={{ height: '100%', width: pct + '%', background: palette[i % palette.length] }} /></div></td>
                    <td style={{ padding: '8px 14px', textAlign: 'right', color: '#64748b', fontSize: 11 }}>{pct.toFixed(1)}%</td>
                  </tr>
                );
              })}
              {pivot.length === 0 && <tr><td colSpan={5} style={{ padding: 30, textAlign: 'center', color: '#64748b' }}>Tidak ada data.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {view === 'chart' && (
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 12, padding: 20 }}>
          <div style={{ marginBottom: 16 }}>
            <b style={{ fontSize: 14, color: '#1a2847' }}>Chart: {pivotAgg === 'count' ? 'Jumlah laporan' : pivotAgg === 'sum' ? 'Total ' + pivotField : 'Rata-rata ' + pivotField} per {pivotCol}</b>
          </div>
          {pivot.length === 0 && <div style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>Tidak ada data untuk chart.</div>}
          {pivot.length > 0 && chartType === 'bar' && <Bars items={pivot} color="#0d9488" />}
          {pivot.length > 0 && chartType === 'vbar' && <VBars items={pivot} color="#0d9488" height={300} />}
          {pivot.length > 0 && chartType === 'donut' && <Donut items={pivot.slice(0, 10).map((p, i) => ({ label: p.label, value: p.value, color: palette[i % palette.length] }))} size={280} />}
        </div>
      )}
    </Shell>
  );
}
