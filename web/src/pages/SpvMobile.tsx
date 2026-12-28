import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import { callGas } from '../lib/gas';
import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; submitted_at: string | null; created_by: string; payload_json: Record<string, unknown> };
type Finding = { id: string; status: string };

export default function SpvMobile() {
  const { profile, token, signOut } = useAuth();
  const [rows, setRows] = useState<Report[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [filter, setFilter] = useState<'all'|'sla'|'muat'|'penyok'|'cuci'|'meter'|'lembur'>('all');
  const [sel, setSel] = useState<Report | null>(null);
  const [reason, setReason] = useState('');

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
      toast.success(r.no + ' ' + (decision === 'APPROVED' ? 'disetujui' : 'ditolak'));
      setSel(null); setReason(''); load();
    } catch (e) { toast.error((e as Error).message); }
  }

  function sla(r: Report) {
    if (!r.submitted_at) return { text: 'Baru', kind: 'default' as const, over: false };
    const h = Math.round((Date.now() - new Date(r.submitted_at).getTime()) / 3600000);
    if (h > 24) return { text: 'SLA +' + (h - 24) + 'j', kind: 'danger' as const, over: true };
    if (h > 4) return { text: h + 'j', kind: 'warning' as const, over: false };
    return { text: h + 'j', kind: 'success' as const, over: false };
  }

  const filtered = rows.filter((r) => {
    if (filter === 'all') return true;
    if (filter === 'sla') return sla(r).over || (r.submitted_at && (Date.now() - new Date(r.submitted_at).getTime()) / 3600000 > 4);
    return r.template_code === filter;
  });
  const slaCount = rows.filter((r) => sla(r).over).length;

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: 'var(--gray-50)', paddingBottom: 60 }}>
      <header style={{ background: 'var(--surface)', color: 'var(--gray-900)', padding: '14px 16px 12px', borderBottom: 'var(--border)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 17, fontWeight: 600, letterSpacing: -0.2 }}>SPV Mobile</h1>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{profile?.full_name} · {profile?.role}</div>
          </div>
          <button type="button" onClick={signOut} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}><Icon.LogOut size={11} /> Keluar</button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
          <div className="card" style={{ padding: '8px 10px' }}>
            <div style={{ fontSize: 9, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>Menunggu</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--gray-900)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{rows.length}</div>
          </div>
          <div className="card" style={{ padding: '8px 10px', background: slaCount > 0 ? 'var(--danger-soft)' : '#fff', borderColor: slaCount > 0 ? 'var(--danger)' : undefined }}>
            <div style={{ fontSize: 9, color: slaCount > 0 ? 'var(--danger)' : 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>Lewat SLA</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: slaCount > 0 ? 'var(--danger)' : 'var(--gray-900)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{slaCount}</div>
          </div>
          <Link to="/spv/abnormal" className="card" style={{ padding: '8px 10px', textDecoration: 'none', color: 'inherit' }}>
            <div style={{ fontSize: 9, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>Abnormal</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--gray-900)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{findings.length}</div>
          </Link>
        </div>
      </header>
      <div style={{ padding: 12, display: 'flex', gap: 4, overflowX: 'auto' }}>
        {[['all','Semua'],['sla','SLA'],['muat','Muat'],['penyok','Penyok'],['cuci','Cuci'],['meter','Meter'],['lembur','OT']].map(([v, l]) => (
          <button key={v} type="button" onClick={() => setFilter(v as typeof filter)} style={{ padding: '4px 12px', borderRadius: 'var(--r-sm)', fontSize: 11, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap', background: filter === v ? 'var(--gray-900)' : '#fff', color: filter === v ? '#fff' : 'var(--gray-700)', border: 'var(--border)' }}>{l}</button>
        ))}
      </div>
      <div style={{ padding: '0 12px 12px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <Link to="/spv" className="card" style={{ padding: 10, background: 'var(--accent-soft)', textDecoration: 'none', color: 'var(--accent)', fontSize: 12, fontWeight: 500, textAlign: 'center', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}><Icon.External size={13} color="currentColor" /> Buka dashboard desktop</Link>
        {filtered.length === 0 ? (
          <div className="card"><EmptyState icon={Icon.Check} title="Semua clear" description="Tidak ada review menunggu di filter ini." compact /></div>
        ) : filtered.map((r) => {
          const s = sla(r);
          const keyFields = Object.entries(r.payload_json).filter(([k]) => ['tanggal','no','polisi','tujuan','jumlah','qty','kategori','angka','mulai','selesai'].includes(k)).slice(0, 3);
          return (
            <div key={r.id} className="card" style={{ padding: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
                <div style={{ minWidth: 0 }}>
                  <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{r.no}</b>
                  <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.template_code.toUpperCase()} · {r.tgl}</span>
                </div>
                <span className={`badge badge-${s.kind === 'default' ? 'info' : s.kind}`}>{s.text}</span>
              </div>
              {keyFields.length > 0 && <div style={{ fontSize: 11, color: 'var(--gray-600)', marginBottom: 10, fontFamily: 'var(--font-mono)' }}>{keyFields.map(([k, v]) => k + ': ' + (typeof v === 'object' ? 'foto' : v)).join(' · ')}</div>}
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" onClick={() => setSel(r)} className="btn" style={{ flex: 1, height: 34, fontSize: 12 }}>Detail</button>
                <button type="button" onClick={() => decide(r, 'APPROVED', '')} className="btn" style={{ flex: 1, height: 34, fontSize: 12, background: 'var(--success)', color: '#fff', border: 0 }}><Icon.Check size={12} color="#fff" /> Setujui</button>
                <button type="button" onClick={() => setSel(r)} className="btn" style={{ flex: 1, height: 34, fontSize: 12, color: 'var(--danger)' }}><Icon.X size={12} color="currentColor" /> Tolak</button>
              </div>
            </div>
          );
        })}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.5)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 'var(--r-lg) var(--r-lg) 0 0', width: '100%', maxWidth: 560, padding: 16, maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6, alignItems: 'center' }}>
              <h2>{sel.no}</h2>
              <button type="button" onClick={() => setSel(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10, fontFamily: 'var(--font-mono)' }}>{sel.template_code.toUpperCase()} · {sel.tgl}</div>
            <div style={{ background: 'var(--gray-50)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, maxHeight: 200, overflowY: 'auto', fontSize: 12 }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (typeof v === 'object' && v !== null && 'url' in v) return <div key={k} style={{ marginBottom: 6 }}><b>{k}</b>: <a href={(v as { url: string }).url} target="_blank" rel="noopener" style={{ color: 'var(--accent)' }}>foto</a></div>;
                return <div key={k} style={{ marginBottom: 4, display: 'flex', gap: 6 }}><b style={{ minWidth: 80, color: 'var(--gray-700)' }}>{k}</b><span style={{ color: 'var(--gray-900)' }}>{String(v)}</span></div>;
              })}
            </div>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Catatan review (wajib jika menolak)" rows={2} style={{ width: '100%', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, marginTop: 10, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-sans)' }} />
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <button type="button" onClick={() => { if (!reason.trim()) { toast.warning('Catatan wajib untuk menolak'); return; } decide(sel, 'REJECTED', reason.trim()); }} className="btn" style={{ flex: 1, height: 40, color: 'var(--danger)' }}><Icon.X size={13} color="currentColor" /> Tolak</button>
              <button type="button" onClick={() => decide(sel, 'APPROVED', reason)} className="btn" style={{ flex: 1, height: 40, background: 'var(--success)', color: '#fff', border: 0 }}><Icon.Check size={13} color="#fff" /> Setujui</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
