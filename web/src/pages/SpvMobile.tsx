import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { callGas } from '../lib/gas';
import { Link } from 'react-router-dom';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; submitted_at: string | null; created_by: string };

export default function SpvMobile() {
  const { profile, token, signOut } = useAuth();
  const [rows, setRows] = useState<Report[]>([]);
  const [toast, setToast] = useState('');

  async function load() {
    const { data } = await supabase.from('reports').select('*').eq('status', 'SUBMITTED').order('submitted_at').limit(20);
    setRows((data as Report[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function decide(r: Report, decision: 'APPROVED'|'REJECTED', reason: string) {
    try { await callGas('reports.review', { id: r.id, decision, reason }, token ?? undefined); setToast(r.no + ' ' + (decision === 'APPROVED' ? 'disetujui' : 'ditolak')); load(); setTimeout(() => setToast(''), 2000); }
    catch (e) { setToast((e as Error).message); }
  }

  function sla(r: Report) {
    if (!r.submitted_at) return { text: 'Baru', over: false };
    const h = Math.round((Date.now() - new Date(r.submitted_at).getTime()) / 3600000);
    return { text: h > 24 ? ('Lewat SLA ' + (h - 24) + 'j') : (h + 'j'), over: h > 24 };
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc', paddingBottom: 60 }}>
      <header style={{ background: 'linear-gradient(135deg,#102b46,#1769aa)', color: '#fff', padding: '18px 18px 20px', borderRadius: '0 0 22px 22px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div><h1 style={{ margin: 0, fontSize: 18 }}>SPV Mobile</h1><div style={{ fontSize: 12, color: '#c5d8ea' }}>{profile?.full_name}</div></div>
        <button type="button" onClick={signOut} style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 0, borderRadius: 20, padding: '4px 10px', fontSize: 11, fontWeight: 700 }}>Keluar</button>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <Link to="/spv" style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, textDecoration: 'none', color: '#172536' }}>
          <div style={{ fontSize: 12, color: '#5b6b80' }}>Menunggu review</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#a85c10' }}>{rows.length}</div>
          <div style={{ fontSize: 11, color: '#5b6b80' }}>Buka dashboard lengkap →</div>
        </Link>
        {rows.map((r) => {
          const s = sla(r);
          return (
            <div key={r.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b style={{ fontSize: 14 }}>{r.no}</b>
                <span style={{ background: s.over ? '#fdecec' : '#fff3e7', color: s.over ? '#a8292f' : '#8a4b0c', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{s.text}</span>
              </div>
              <div style={{ fontSize: 12, color: '#5b6b80' }}>{r.template_code.toUpperCase()} · {r.tgl}</div>
              <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                <button type="button" onClick={() => decide(r, 'APPROVED', '')} style={{ flex: 1, minHeight: 40, background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>✓ Setujui</button>
                <button type="button" onClick={() => { const re = prompt('Alasan menolak:'); if (re && re.trim()) decide(r, 'REJECTED', re.trim()); }} style={{ flex: 1, minHeight: 40, color: '#a8292f', border: '1px solid #c43d42', background: '#fff', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>✕ Tolak</button>
              </div>
            </div>
          );
        })}
        {rows.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada review menunggu.</div>}
      </div>
      {toast && <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: '#102b46', color: '#fff', padding: '10px 18px', borderRadius: 20, fontSize: 13 }}>{toast}</div>}
    </div>
  );
}
