import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { callGas } from '../lib/gas';
import { Link } from 'react-router-dom';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; submitted_at: string | null; created_by: string; payload_json: Record<string, unknown> };
type Finding = { id: string; status: string };

export default function SpvMobile() {
  const { profile, token, signOut } = useAuth();
  const [rows, setRows] = useState<Report[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [filter, setFilter] = useState<'all'|'sla'|'muat'|'penyok'|'cuci'|'meter'|'lembur'>('all');
  const [sel, setSel] = useState<Report | null>(null);
  const [reason, setReason] = useState('');
  const [toast, setToast] = useState('');

  async function load() {
    const { data } = await supabase.from('reports').select('*').eq('status', 'SUBMITTED').order('submitted_at').limit(30);
    setRows((data as Report[]) ?? []);
    const { data: f } = await supabase.from('report_findings').select('id,status').in('status', ['OPEN','PROSES']).limit(100);
    setFindings((f as Finding[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function decide(r: Report, decision: 'APPROVED'|'REJECTED', why: string) {
    try {
      await callGas('reports.review', { id: r.id, decision, reason: why }, token ?? undefined);
      setToast('✓ ' + r.no + ' ' + (decision === 'APPROVED' ? 'disetujui' : 'ditolak'));
      setSel(null); setReason(''); load();
      setTimeout(() => setToast(''), 2500);
    } catch (e) { setToast('✗ ' + (e as Error).message); setTimeout(() => setToast(''), 3000); }
  }

  function sla(r: Report) {
    if (!r.submitted_at) return { text: 'Baru', color: '#5b6b80', over: false };
    const h = Math.round((Date.now() - new Date(r.submitted_at).getTime()) / 3600000);
    if (h > 24) return { text: 'Lewat SLA ' + (h - 24) + 'j', color: '#c43d42', over: true };
    if (h > 4) return { text: h + 'j tunggu', color: '#a85c10', over: false };
    return { text: h + 'j baru', color: '#0f6b48', over: false };
  }

  const filtered = rows.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'sla') return sla(r).over || (r.submitted_at && (Date.now() - new Date(r.submitted_at).getTime()) / 3600000 > 4);
    return r.template_code === filter;
  });
  const slaCount = rows.filter((r) => sla(r).over).length;

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc', paddingBottom: 60 }}>
      <header style={{ background: 'linear-gradient(135deg,#102b46,#1769aa)', color: '#fff', padding: '18px 18px 20px', borderRadius: '0 0 22px 22px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div><h1 style={{ margin: 0, fontSize: 18 }}>SPV Mobile</h1><div style={{ fontSize: 12, color: '#c5d8ea' }}>{profile?.full_name} · {profile?.role}</div></div>
          <button type="button" onClick={signOut} style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 0, borderRadius: 20, padding: '4px 10px', fontSize: 11, fontWeight: 700 }}>Keluar</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 14 }}>
          <div style={{ background: 'rgba(255,255,255,.1)', padding: '10px 12px', borderRadius: 10 }}><div style={{ fontSize: 10, color: '#c5d8ea', textTransform: 'uppercase' }}>Menunggu</div><div style={{ fontSize: 22, fontWeight: 800 }}>{rows.length}</div></div>
          <div style={{ background: slaCount > 0 ? 'rgba(196,61,66,.3)' : 'rgba(255,255,255,.1)', padding: '10px 12px', borderRadius: 10 }}><div style={{ fontSize: 10, color: '#c5d8ea', textTransform: 'uppercase' }}>Lewat SLA</div><div style={{ fontSize: 22, fontWeight: 800 }}>{slaCount}</div></div>
          <Link to="/spv/abnormal" style={{ background: 'rgba(255,255,255,.1)', padding: '10px 12px', borderRadius: 10, textDecoration: 'none', color: '#fff' }}><div style={{ fontSize: 10, color: '#c5d8ea', textTransform: 'uppercase' }}>Abnormal</div><div style={{ fontSize: 22, fontWeight: 800 }}>{findings.length}</div></Link>
        </div>
      </header>
      <div style={{ padding: 14, display: 'flex', gap: 6, overflowX: 'auto' }}>
        {[['all','Semua'],['sla','SLA'],['muat','Muat'],['penyok','Penyok'],['cuci','Cuci'],['meter','Meter'],['lembur','OT']].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setFilter(v as typeof filter)} style={{ padding: '6px 14px', borderRadius: 16, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: filter === v ? '#102b46' : '#fff', color: filter === v ? '#fff' : '#45566b', border: '1px solid ' + (filter === v ? '#102b46' : '#cfd9e4') }}>{l}</button>
        ))}
      </div>
      <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Link to="/spv" style={{ padding: 10, background: '#eaf3fb', border: '1px dashed #b8d4ea', borderRadius: 10, textDecoration: 'none', color: '#1769aa', fontSize: 12, fontWeight: 600, textAlign: 'center' }}>↗ Buka dashboard lengkap desktop</Link>
        {filtered.map((r) => {
          const s = sla(r);
          const keyFields = Object.entries(r.payload_json).filter(([k]) => ['tanggal','no','polisi','tujuan','jumlah','qty','kategori','angka','mulai','selesai'].includes(k)).slice(0, 3);
          return (
            <div key={r.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <div><b style={{ fontSize: 14 }}>{r.no}</b><span style={{ fontSize: 11, color: '#5b6b80', marginLeft: 6 }}>{r.template_code.toUpperCase()} · {r.tgl}</span></div>
                <span style={{ background: s.color + '20', color: s.color, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{s.text}</span>
              </div>
              {keyFields.length > 0 && <div style={{ fontSize: 12, color: '#45566b', marginBottom: 10 }}>{keyFields.map(([k, v]) => k + ': ' + (typeof v === 'object' ? 'foto' : v)).join(' · ')}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" onClick={() => setSel(r)} style={{ flex: 1, minHeight: 40, background: '#eaf3fb', color: '#1769aa', border: '1px solid #b8d4ea', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>Detail</button>
                <button type="button" onClick={() => decide(r, 'APPROVED', '')} style={{ flex: 1, minHeight: 40, background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>✓ Setujui</button>
                <button type="button" onClick={() => setSel(r)} style={{ flex: 1, minHeight: 40, color: '#a8292f', border: '1px solid #c43d42', background: '#fff', borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>✕ Tolak</button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 && <div style={{ padding: 30, textAlign: 'center', color: '#5b6b80' }}>Tidak ada review menunggu di filter ini. 🎉</div>}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '20px 20px 0 0', width: '100%', maxWidth: 560, padding: 18, maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>{sel.no}</h3>
              <button type="button" onClick={() => setSel(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 10 }}>{sel.template_code.toUpperCase()} · {sel.tgl}</div>
            <div style={{ background: '#f7f9fc', borderRadius: 8, padding: 10, maxHeight: 200, overflowY: 'auto', fontSize: 12 }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (typeof v === 'object' && v !== null && 'url' in v) return <div key={k} style={{ marginBottom: 6 }}><b>{k}</b>: <a href={(v as { url: string }).url} target="_blank" rel="noopener" style={{ color: '#1769aa' }}>foto</a></div>;
                return <div key={k} style={{ marginBottom: 4 }}><b>{k}</b>: {String(v)}</div>;
              })}
            </div>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Catatan review (wajib jika menolak)" rows={2} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 8, padding: 10, marginTop: 10, boxSizing: 'border-box', fontSize: 13 }} />
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button type="button" onClick={() => { if (!reason.trim()) { setToast('Catatan wajib untuk menolak'); return; } decide(sel, 'REJECTED', reason.trim()); }} style={{ flex: 1, minHeight: 44, color: '#a8292f', border: '1px solid #c43d42', background: '#fff', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>✕ Tolak</button>
              <button type="button" onClick={() => decide(sel, 'APPROVED', reason)} style={{ flex: 1, minHeight: 44, background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>✓ Setujui</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', background: '#102b46', color: '#fff', padding: '10px 18px', borderRadius: 20, fontSize: 13, zIndex: 20 }}>{toast}</div>}
    </div>
  );
}
