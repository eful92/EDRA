import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';
import { chartPalette } from '../lib/sheetDashboard';
import EmptyState from '../components/EmptyState';
import { Icon } from '../components/Icon';

type W = { id: string; code: string; name: string };
type Report = { template_code: string; warehouse_id: string; tgl: string; status: string; payload_json: Record<string, unknown> };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function rangeOf(p: 'minggu'|'bulan'|'tahun'): [string, string] {
  const now = new Date(); const to = iso(now); const from = new Date(now);
  if (p === 'minggu') from.setDate(from.getDate() - 7);
  else if (p === 'bulan') from.setDate(1);
  else from.setMonth(0, 1);
  return [iso(from), to];
}

export default function Compare() {
  const [ws, setWs] = useState<W[]>([]);
  const [period, setPeriod] = useState<'minggu'|'bulan'|'tahun'>('bulan');
  const [tplCode, setTplCode] = useState<string>('');
  const [tpls, setTpls] = useState<{ code: string; name: string }[]>([]);
  const [rowsAll, setRowsAll] = useState<Report[]>([]);
  const [from, to] = useMemo(() => rangeOf(period), [period]);

  useEffect(() => {
    supabase.from('warehouses').select('id,code,name').then(({ data }) => setWs((data as W[]) ?? []));
    supabase.from('report_templates').select('code,name').eq('is_active', true).order('name').then(({ data }) => setTpls((data as { code: string; name: string }[]) ?? []));
  }, []);

  useEffect(() => {
    let q = supabase.from('reports').select('template_code,warehouse_id,tgl,status,payload_json').gte('tgl', from).lte('tgl', to).limit(5000);
    if (tplCode) q = q.eq('template_code', tplCode);
    q.then(({ data }) => setRowsAll((data as Report[]) ?? []));
  }, [from, to, tplCode]);

  const byWarehouseTpl = useMemo(() => {
    const r: Record<string, Record<string, number>> = {};
    ws.forEach((w) => { r[w.id] = {}; });
    rowsAll.forEach((row) => { if (r[row.warehouse_id]) r[row.warehouse_id][row.template_code] = (r[row.warehouse_id][row.template_code] || 0) + 1; });
    return r;
  }, [rowsAll, ws]);

  const trendByWarehouse = useMemo(() => {
    const bucket = period === 'minggu' ? 7 : period === 'bulan' ? 5 : 12;
    const labels = period === 'minggu' ? ['Min','Sen','Sel','Rab','Kam','Jum','Sab'] : period === 'bulan' ? ['W1','W2','W3','W4','W5'] : ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const byBucket: Record<string, number[]> = {};
    ws.forEach((w) => { byBucket[w.id] = Array(bucket).fill(0); });
    rowsAll.forEach((row) => {
      if (!byBucket[row.warehouse_id]) return;
      let i = 0;
      if (period === 'minggu') i = new Date(row.tgl).getDay();
      else if (period === 'bulan') i = Math.min(4, Math.floor((Number(row.tgl.slice(-2)) - 1) / 7));
      else i = Number(row.tgl.slice(5, 7)) - 1;
      byBucket[row.warehouse_id][i]++;
    });
    return { labels, byBucket };
  }, [rowsAll, ws, period]);

  const activeTpls = tplCode ? tpls.filter((t) => t.code === tplCode) : tpls;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Compare Gudang</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Volume, tren, dan pemenang per kategori</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <select value={tplCode} onChange={(e) => setTplCode(e.target.value)} className="input" style={{ height: 32, width: 160 }}>
            <option value="">Semua template</option>
            {tpls.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
          <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
            {(['minggu','bulan','tahun'] as const).map((p) => (
              <button key={p} type="button" onClick={() => setPeriod(p)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: period === p ? 'var(--gray-100)' : 'transparent', color: period === p ? 'var(--gray-900)' : 'var(--gray-600)', textTransform: 'capitalize' }}>{p}</button>
            ))}
          </div>
        </div>
      </div>

      {ws.length === 0 ? (
        <div className="card">
          <EmptyState icon={Icon.MapPin} title="Belum ada gudang" description="Tambah warehouse di Admin → Menu & Gudang." />
        </div>
      ) : (
        <>
          {/* KPI per warehouse */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + Math.min(ws.length, 4) + ', 1fr)', gap: 10, marginBottom: 12 }}>
            {ws.map((w, i) => {
              const total = Object.values(byWarehouseTpl[w.id] || {}).reduce((a, b) => a + b, 0);
              const color = chartPalette[i % chartPalette.length];
              return (
                <div key={w.id} className="card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 6 }}>
                    <span style={{ width: 4, height: 24, background: color, borderRadius: 2 }} />
                    <div>
                      <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>{w.code}</div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{w.name}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', color }}>{total}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Total laporan {period}</div>
                </div>
              );
            })}
          </div>

          {/* Trend per warehouse */}
          <div className="card" style={{ padding: 16, marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
              <h2>Tren per {period === 'minggu' ? 'hari' : period === 'bulan' ? 'minggu' : 'bulan'}</h2>
              <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Setiap gudang digambar terpisah</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + Math.min(ws.length, 2) + ', 1fr)', gap: 14 }}>
              {ws.map((w, i) => {
                const color = chartPalette[i % chartPalette.length];
                return (
                  <div key={w.id}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span style={{ width: 8, height: 8, background: color, borderRadius: 2 }} />{w.name}
                    </div>
                    <Bars items={trendByWarehouse.labels.map((l, j) => ({ label: l, value: trendByWarehouse.byBucket[w.id]?.[j] ?? 0 }))} color={color} />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Volume per template table */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '10px 14px', borderBottom: 'var(--border)', fontSize: 13, fontWeight: 600 }}>Volume per Laporan</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>
                    <th style={{ textAlign: 'left', padding: '10px 14px' }}>Laporan</th>
                    {ws.map((w) => <th key={w.id} style={{ textAlign: 'right', padding: '10px 14px' }}>{w.name}</th>)}
                    <th style={{ textAlign: 'right', padding: '10px 14px' }}>Selisih</th>
                    <th style={{ textAlign: 'left', padding: '10px 14px' }}>Pemenang</th>
                  </tr>
                </thead>
                <tbody>
                  {activeTpls.map((t) => {
                    const vals = ws.map((w) => ({ w, n: byWarehouseTpl[w.id]?.[t.code] ?? 0 }));
                    const max = Math.max(...vals.map((v) => v.n));
                    const min = Math.min(...vals.map((v) => v.n));
                    const winner = vals.find((v) => v.n === max)?.w.name;
                    return (
                      <tr key={t.code} style={{ borderTop: 'var(--border)' }}>
                        <td style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500 }}>{t.name}</td>
                        {vals.map((v) => <td key={v.w.id} style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: v.n === max && max > 0 ? 'var(--success)' : 'var(--gray-700)', fontWeight: v.n === max && max > 0 ? 600 : 400 }}>{v.n}</td>)}
                        <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: 'var(--gray-500)' }}>{max - min}</td>
                        <td style={{ padding: '10px 14px' }}>{max > 0 && <span className="badge badge-success">{winner}</span>}</td>
                      </tr>
                    );
                  })}
                  {activeTpls.length === 0 && <tr><td colSpan={ws.length + 3} style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Pilih template untuk melihat perbandingan.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}
