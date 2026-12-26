import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { useAuth } from '../lib/auth';

type Report = { id: string; no: string; tgl: string; status: string; payload_json: Record<string, unknown>; created_by: string };

export default function ReportReview() {
  const { code = '' } = useParams();
  const { token } = useAuth();
  const [rows, setRows] = useState<Report[]>([]);
  const [tab, setTab] = useState<'SUBMITTED' | 'APPROVED' | 'REJECTED' | ''>('SUBMITTED');
  const [reason, setReason] = useState('');
  const [sel, setSel] = useState<Report | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const q = supabase.from('reports').select('*').eq('template_code', code).order('tgl', { ascending: false }).limit(100);
    const { data } = tab ? await q.eq('status', tab) : await q;
    setRows((data as Report[]) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code, tab]);

  async function decide(decision: 'APPROVED' | 'REJECTED') {
    if (!sel) return;
    if (decision === 'REJECTED' && !reason.trim()) { setMsg('Alasan wajib diisi'); return; }
    await callGas('reports.review', { id: sel.id, decision, reason }, token ?? undefined);
    setSel(null); setReason(''); setMsg(decision === 'APPROVED' ? 'Disetujui' : 'Ditolak');
    load();
  }

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: 20 }}>
      <h1 style={{ margin: '0 0 12px', fontSize: 22 }}>Review {code}</h1>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {(['SUBMITTED','APPROVED','REJECTED',''] as const).map((t) => (
          <button key={t || 'all'} type="button" onClick={() => setTab(t)} style={{ minHeight: 36, padding: '0 14px', border: 0, borderRadius: 8, background: tab === t ? '#102b46' : '#eef3f8', color: tab === t ? '#fff' : '#45566b', fontWeight: 700 }}>
            {t || 'SEMUA'}
          </button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {rows.length === 0 && <div style={{ padding: 30, textAlign: 'center', color: '#5b6b80' }}>Tidak ada laporan.</div>}
          {rows.map((r) => (
            <button key={r.id} type="button" onClick={() => setSel(r)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 14, border: 0, borderBottom: '1px solid #e3e9f0', background: sel?.id === r.id ? '#eaf3fb' : '#fff' }}>
              <b>{r.no}</b> · {r.tgl} <span style={{ fontSize: 11, color: '#5b6b80' }}>· {r.status}</span>
            </button>
          ))}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          {!sel && <div style={{ color: '#5b6b80' }}>Pilih laporan di kiri.</div>}
          {sel && (
            <>
              <h2 style={{ margin: 0, fontSize: 16 }}>{sel.no}</h2>
              <pre style={{ background: '#f7f9fc', padding: 10, borderRadius: 6, fontSize: 12, overflow: 'auto', margin: '10px 0' }}>{JSON.stringify(sel.payload_json, null, 2)}</pre>
              {sel.status === 'SUBMITTED' && (
                <>
                  <textarea placeholder="Catatan (wajib jika menolak)" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 8, padding: 10, boxSizing: 'border-box' }} />
                  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
                    <button type="button" onClick={() => decide('APPROVED')} style={{ flex: 1, minHeight: 44, border: 0, background: '#0f6b48', color: '#fff', borderRadius: 8, fontWeight: 700 }}>Setujui</button>
                    <button type="button" onClick={() => decide('REJECTED')} style={{ flex: 1, minHeight: 44, border: '1px solid #c43d42', color: '#a8292f', background: '#fff', borderRadius: 8, fontWeight: 700 }}>Tolak</button>
                  </div>
                </>
              )}
              {msg && <div style={{ color: '#0f6b48', fontSize: 13, marginTop: 10 }}>{msg}</div>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
