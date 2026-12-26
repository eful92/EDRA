import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';

type W = { id: string; code: string; name: string };

export default function Compare() {
  const [ws, setWs] = useState<W[]>([]);
  const [period, setPeriod] = useState<'minggu'|'bulan'|'tahun'>('bulan');
  const [counts, setCounts] = useState<Record<string, Record<string, number>>>({});

  useEffect(() => { supabase.from('warehouses').select('*').then(({ data }) => setWs((data as W[]) ?? [])); }, []);

  useEffect(() => {
    if (!ws.length) return;
    const now = new Date();
    const from = new Date(now);
    if (period === 'minggu') from.setDate(from.getDate() - 7);
    else if (period === 'bulan') from.setDate(1);
    else from.setMonth(0, 1);
    const f = from.toISOString().slice(0, 10), t = now.toISOString().slice(0, 10);
    const codes = ['muat','penyok','cuci','meter','lembur'];
    Promise.all(ws.flatMap((w) => codes.map(async (c) => {
      const { count } = await supabase.from('reports').select('*', { count: 'exact', head: true }).eq('warehouse_id', w.id).eq('template_code', c).gte('tgl', f).lte('tgl', t);
      return [w.code, c, count ?? 0] as const;
    }))).then((rows) => {
      const r: Record<string, Record<string, number>> = {};
      rows.forEach(([wc, cc, n]) => { r[wc] = r[wc] || {}; r[wc][cc] = n; });
      setCounts(r);
    });
  }, [ws, period]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Perbandingan antar gudang</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Side by side per metrik</div></div>
        <select value={period} onChange={(e) => setPeriod(e.target.value as 'minggu'|'bulan'|'tahun')} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 8 }}>
          <option value="minggu">7 hari</option><option value="bulan">Bulan ini</option><option value="tahun">Tahun ini</option>
        </select>
      </div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead style={{ background: '#f7f9fc', fontSize: 11, color: '#5b6b80', textTransform: 'uppercase' }}>
            <tr><th style={{ textAlign: 'left', padding: '12px 16px' }}>Laporan</th>{ws.map((w) => <th key={w.id} style={{ textAlign: 'right', padding: '12px 16px' }}>{w.name}</th>)}<th style={{ textAlign: 'left', padding: '12px 16px' }}>Pemenang</th></tr>
          </thead>
          <tbody>
            {['muat','penyok','cuci','meter','lembur'].map((c) => {
              const vals = ws.map((w) => ({ w, n: counts[w.code]?.[c] ?? 0 }));
              const max = Math.max(...vals.map((v) => v.n));
              const winner = vals.find((v) => v.n === max)?.w.name;
              return (
                <tr key={c} style={{ borderTop: '1px solid #e3e9f0' }}>
                  <td style={{ padding: '12px 16px', fontSize: 13 }}><b>{c.toUpperCase()}</b></td>
                  {vals.map((v) => <td key={v.w.id} style={{ padding: '12px 16px', textAlign: 'right' }}>{v.n}</td>)}
                  <td style={{ padding: '12px 16px' }}><span style={{ background: '#e9f7f1', color: '#0f6b48', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{winner}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div style={{ marginTop: 14, background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
        <b>Total laporan per gudang</b>
        <div style={{ marginTop: 10 }}>
          <Bars items={ws.map((w) => ({ label: w.name, value: Object.values(counts[w.code] || {}).reduce((a, b) => a + b, 0) }))} />
        </div>
      </div>
    </Shell>
  );
}
