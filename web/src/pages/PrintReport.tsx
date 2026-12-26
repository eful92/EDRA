import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Report = { id: string; no: string; tgl: string; status: string; template_code: string; payload_json: Record<string, unknown> };

export default function PrintReport() {
  const [period, setPeriod] = useState<'minggu'|'bulan'|'tahun'>('bulan');
  const [tpl, setTpl] = useState('muat');
  const [rows, setRows] = useState<Report[]>([]);

  useEffect(() => {
    const now = new Date();
    const from = new Date(now);
    if (period === 'minggu') from.setDate(from.getDate() - 7);
    else if (period === 'bulan') from.setDate(1);
    else from.setMonth(0, 1);
    supabase.from('reports').select('*').eq('template_code', tpl).gte('tgl', from.toISOString().slice(0, 10)).lte('tgl', now.toISOString().slice(0, 10)).order('tgl').then(({ data }) => setRows((data as Report[]) ?? []));
  }, [period, tpl]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Laporan cetak</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Pratinjau A4 · Ctrl+P untuk cetak</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <select value={tpl} onChange={(e) => setTpl(e.target.value)} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 8 }}>
            <option value="muat">Muat</option><option value="penyok">Penyok</option><option value="cuci">Cuci</option><option value="meter">Meter</option><option value="lembur">Lembur</option>
          </select>
          <select value={period} onChange={(e) => setPeriod(e.target.value as 'minggu'|'bulan'|'tahun')} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 8 }}>
            <option value="minggu">Mingguan</option><option value="bulan">Bulanan</option><option value="tahun">Tahunan</option>
          </select>
          <button type="button" onClick={() => window.print()} style={{ minHeight: 36, padding: '0 14px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Cetak</button>
        </div>
      </div>
      <div className="print-area" style={{ background: '#fff', border: '1px solid #e3e9f0', margin: '0 auto', padding: 40, maxWidth: 794, minHeight: 1123, boxShadow: '0 2px 8px rgba(0,0,0,.05)' }}>
        <style>{`@media print { .nav, header, button, aside { display: none !important; } .print-area { border: 0; box-shadow: none; max-width: none; margin: 0; } body { background: #fff; } }`}</style>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
          <div><h1 style={{ margin: 0, fontSize: 24 }}>Laporan {period} Gudang</h1><div style={{ fontSize: 13 }}>PT Wahana Duta Jaya Rucika · Plant LA</div></div>
          <div style={{ textAlign: 'right', fontSize: 13 }}>{new Date().toLocaleDateString('id-ID')}<br />{rows.length} laporan</div>
        </div>
        <h2 style={{ fontSize: 15, borderBottom: '2px solid #172536', paddingBottom: 4 }}>{tpl.toUpperCase()}</h2>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11, marginTop: 10 }}>
          <thead style={{ borderBottom: '1px solid #172536' }}>
            <tr><th style={{ textAlign: 'left', padding: '6px 4px' }}>Nomor</th><th style={{ textAlign: 'left', padding: '6px 4px' }}>Tanggal</th><th style={{ textAlign: 'left', padding: '6px 4px' }}>Status</th><th style={{ textAlign: 'left', padding: '6px 4px' }}>Data</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (<tr key={r.id} style={{ borderBottom: '1px solid #e3e9f0' }}>
              <td style={{ padding: '6px 4px' }}>{r.no}</td><td style={{ padding: '6px 4px' }}>{r.tgl}</td><td style={{ padding: '6px 4px' }}>{r.status}</td><td style={{ padding: '6px 4px', fontSize: 10 }}>{Object.entries(r.payload_json).slice(0, 4).map(([k, v]) => k + '=' + v).join(', ')}</td>
            </tr>))}
          </tbody>
        </table>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 40, marginTop: 60 }}>
          {['Disusun','Diperiksa','Disetujui'].map((s) => (<div key={s} style={{ textAlign: 'center' }}>{s}<div style={{ marginTop: 50, borderTop: '1px solid #172536', paddingTop: 4, fontSize: 11 }}>Nama & tanggal</div></div>))}
        </div>
      </div>
    </Shell>
  );
}
