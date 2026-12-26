import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';

type W = { id: string; code: string; name: string };
type Report = { template_code: string; warehouse_id: string; tgl: string; status: string; payload_json: Record<string, unknown> };

const colors = ['#1769aa', '#bd6a17', '#16845b', '#7351b5', '#d98a2b'];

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Perbandingan antar gudang</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Volume, tren, dan pemenang per kategori</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={tplCode} onChange={(e) => setTplCode(e.target.value)} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 10px' }}>
            <option value="">Semua template</option>
            {tpls.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
          </select>
          <div style={{ display: 'inline-flex', background: '#eef3f8', borderRadius: 10, padding: 4, gap: 2 }}>
            {(['minggu','bulan','tahun'] as const).map((p) => (
              <button key={p} type="button" onClick={() => setPeriod(p)} style={{ minHeight: 32, padding: '0 14px', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, background: period === p ? '#fff' : 'transparent', color: period === p ? '#102b46' : '#45566b', textTransform: 'capitalize' }}>{p}</button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + Math.min(ws.length, 4) + ', 1fr)', gap: 12, marginBottom: 14 }}>
        {ws.map((w, i) => {
          const total = Object.values(byWarehouseTpl[w.id] || {}).reduce((a, b) => a + b, 0);
          return (
            <div key={w.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, borderTop: '4px solid ' + colors[i % colors.length] }}>
              <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>{w.code}</div>
              <div style={{ fontSize: 15, fontWeight: 700 }}>{w.name}</div>
              <div style={{ fontSize: 32, fontWeight: 800, color: colors[i % colors.length], marginTop: 6 }}>{total}</div>
              <div style={{ fontSize: 11, color: '#5b6b80' }}>Total laporan {period}</div>
            </div>
          );
        })}
      </div>

      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, marginBottom: 14 }}>
        <b style={{ fontSize: 14 }}>Tren per {period === 'minggu' ? 'hari' : period === 'bulan' ? 'minggu' : 'bulan'}</b>
        <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 10 }}>Setiap gudang digambar terpisah</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + Math.min(ws.length, 2) + ', 1fr)', gap: 14 }}>
          {ws.map((w, i) => (
            <div key={w.id}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}><span style={{ display: 'inline-block', width: 10, height: 10, background: colors[i % colors.length], borderRadius: 2, marginRight: 6 }} />{w.name}</div>
              <Bars items={trendByWarehouse.labels.map((l, j) => ({ label: l, value: trendByWarehouse.byBucket[w.id]?.[j] ?? 0 }))} color={colors[i % colors.length]} />
            </div>
          ))}
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', background: '#f7f9fc', fontSize: 13, fontWeight: 700 }}>Volume per laporan</div>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ background: '#fff', fontSize: 11, color: '#5b6b80', textTransform: 'uppercase' }}>
            <tr>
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
                <tr key={t.code} style={{ borderTop: '1px solid #e3e9f0' }}>
                  <td style={{ padding: '10px 14px', fontSize: 13 }}><b>{t.name}</b></td>
                  {vals.map((v) => <td key={v.w.id} style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: v.n === max ? '#0f6b48' : '#172536', fontWeight: v.n === max ? 700 : 400 }}>{v.n}</td>)}
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontSize: 13, color: '#5b6b80' }}>{max - min}</td>
                  <td style={{ padding: '10px 14px' }}><span style={{ background: '#e9f7f1', color: '#0f6b48', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{winner}</span></td>
                </tr>
              );
            })}
            {activeTpls.length === 0 && <tr><td colSpan={ws.length + 3} style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Pilih template untuk melihat perbandingan.</td></tr>}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}
