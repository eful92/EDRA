import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; reject_reason: string | null; payload_json: Record<string, unknown> };
const chip: Record<string, { bg: string; fg: string }> = {
  DRAFT:     { bg: '#eef1f5', fg: '#45566b' },
  SUBMITTED: { bg: '#fff3e7', fg: '#8a4b0c' },
  REVIEWED:  { bg: '#fff3e7', fg: '#8a4b0c' },
  APPROVED:  { bg: '#e9f7f1', fg: '#0f6b48' },
  REJECTED:  { bg: '#fdecec', fg: '#a8292f' }
};
const label: Record<string, string> = { DRAFT: 'Draft', SUBMITTED: 'Menunggu', REVIEWED: 'Direview', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };

export default function PicHistory() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Report[]>([]);

  useEffect(() => {
    if (!user) return;
    supabase.from('reports').select('id,no,template_code,tgl,status,reject_reason,payload_json').eq('created_by', user.id).order('created_at', { ascending: false }).limit(50).then(({ data }) => setRows((data as Report[]) ?? []));
  }, [user]);

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc', paddingBottom: 60 }}>
      <header style={{ background: '#102b46', color: '#fff', padding: '16px 18px', borderRadius: '0 0 22px 22px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#183d5d', color: '#fff', fontSize: 18 }}>←</button>
        <div><h1 style={{ margin: 0, fontSize: 18 }}>Histori saya</h1><div style={{ fontSize: 12, color: '#c5d8ea' }}>Laporan yang pernah dikirim</div></div>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {rows.length === 0 && <div style={{ color: '#5b6b80', fontSize: 13 }}>Belum ada laporan.</div>}
        {rows.map((r) => {
          const c = chip[r.status] || chip.DRAFT;
          return (
            <div key={r.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <b style={{ fontSize: 14 }}>{r.template_code.toUpperCase()}</b>
                <span style={{ background: c.bg, color: c.fg, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{label[r.status] || r.status}</span>
              </div>
              <div style={{ fontSize: 12, color: '#5b6b80' }}>{r.tgl} · {r.no}</div>
              {r.status === 'REJECTED' && r.reject_reason && (
                <div style={{ marginTop: 6, background: '#fdecec', color: '#8f2228', padding: '6px 10px', borderRadius: 6, fontSize: 12 }}>
                  <b>Alasan ditolak:</b> {r.reject_reason}
                </div>
              )}
              {(r.status === 'DRAFT' || r.status === 'REJECTED') && (
                <Link to={'/pic/form/' + r.template_code} style={{ display: 'inline-block', marginTop: 8, padding: '6px 12px', background: '#1769aa', color: '#fff', borderRadius: 6, fontSize: 12, textDecoration: 'none', fontWeight: 700 }}>
                  {r.status === 'REJECTED' ? 'Perbaiki' : 'Lanjutkan draft'}
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
