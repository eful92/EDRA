import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';

type Report = { id: string; no: string; tgl: string; status: string; payload_json: Record<string, unknown>; created_by: string; reject_reason: string | null };
type Comment = { id: string; user_id: string; body: string; created_at: string };
type Photo = { id: string; field_key: string; file_url: string | null; thumb_url: string | null };

const statuses = ['SUBMITTED','APPROVED','REJECTED',''] as const;
const chip: Record<string, { bg: string; fg: string }> = {
  SUBMITTED: { bg: '#fff3e7', fg: '#8a4b0c' }, APPROVED: { bg: '#e9f7f1', fg: '#0f6b48' }, REJECTED: { bg: '#fdecec', fg: '#a8292f' }, DRAFT: { bg: '#eef1f5', fg: '#45566b' }, REVIEWED: { bg: '#fff3e7', fg: '#8a4b0c' }
};

export default function ReportReview() {
  const { code = '' } = useParams();
  const { token, user } = useAuth();
  const [rows, setRows] = useState<Report[]>([]);
  const [tab, setTab] = useState<typeof statuses[number]>('SUBMITTED');
  const [reason, setReason] = useState('');
  const [sel, setSel] = useState<Report | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [msg, setMsg] = useState('');
  const [zoom, setZoom] = useState<string | null>(null);
  const [q, setQ] = useState('');

  async function load() {
    let query = supabase.from('reports').select('*').eq('template_code', code).order('tgl', { ascending: false }).limit(200);
    if (tab) query = query.eq('status', tab);
    const { data } = await query;
    let list = (data as Report[]) ?? [];
    if (q) list = list.filter((r) => (r.no + ' ' + JSON.stringify(r.payload_json)).toLowerCase().includes(q.toLowerCase()));
    setRows(list);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [code, tab]);

  useEffect(() => {
    if (!sel) { setPhotos([]); setComments([]); return; }
    supabase.from('report_photos').select('*').eq('report_id', sel.id).then(({ data }) => setPhotos((data as Photo[]) ?? []));
    supabase.from('report_comments').select('*').eq('report_id', sel.id).order('created_at').then(({ data }) => setComments((data as Comment[]) ?? []));
  }, [sel]);

  async function decide(decision: 'APPROVED' | 'REJECTED') {
    if (!sel) return;
    if (decision === 'REJECTED' && !reason.trim()) { setMsg('Alasan wajib diisi'); return; }
    try { await callGas('reports.review', { id: sel.id, decision, reason }, token ?? undefined); setSel(null); setReason(''); setMsg(decision === 'APPROVED' ? 'Disetujui' : 'Ditolak'); load(); }
    catch (e) { setMsg((e as Error).message); }
  }

  async function addComment() {
    if (!sel || !user || !newComment.trim()) return;
    const { error } = await supabase.from('report_comments').insert({ report_id: sel.id, user_id: user.id, body: newComment.trim() });
    if (error) { setMsg(error.message); return; }
    setNewComment('');
    supabase.from('report_comments').select('*').eq('report_id', sel.id).order('created_at').then(({ data }) => setComments((data as Comment[]) ?? []));
  }

  async function exportCsv() {
    const header = ['no','tgl','status','created_by', ...Object.keys(rows[0]?.payload_json || {})];
    const lines = [header.join(',')];
    for (const r of rows) {
      const flat: Record<string, unknown> = { no: r.no, tgl: r.tgl, status: r.status, created_by: r.created_by, ...r.payload_json };
      lines.push(header.map((h) => JSON.stringify(flat[h] ?? '')).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'laporan_' + code + '.csv'; a.click();
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Review {code.toUpperCase()}</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>{rows.length} laporan</div></div>
        <button type="button" onClick={exportCsv} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Export CSV</button>
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {statuses.map((t) => (
          <button key={t || 'all'} type="button" onClick={() => setTab(t)} style={{ minHeight: 36, padding: '0 14px', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', background: tab === t ? '#102b46' : '#eef3f8', color: tab === t ? '#fff' : '#45566b' }}>{t || 'SEMUA'}</button>
        ))}
        <input value={q} onChange={(e) => setQ(e.target.value)} onBlur={load} placeholder="Cari..." style={{ marginLeft: 'auto', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 10px', minWidth: 200 }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {rows.length === 0 && <div style={{ padding: 30, textAlign: 'center', color: '#5b6b80' }}>Tidak ada laporan.</div>}
          {rows.map((r) => (
            <button key={r.id} type="button" onClick={() => setSel(r)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 14, border: 0, borderBottom: '1px solid #e3e9f0', background: sel?.id === r.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>{r.no}</b>
                <span style={{ background: chip[r.status]?.bg, color: chip[r.status]?.fg, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{r.status}</span>
              </div>
              <div style={{ fontSize: 12, color: '#5b6b80', marginTop: 4 }}>{r.tgl}</div>
            </button>
          ))}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, position: 'sticky', top: 60, alignSelf: 'start', maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {!sel && <div style={{ color: '#5b6b80' }}>Pilih laporan.</div>}
          {sel && (
            <>
              <h2 style={{ margin: 0, fontSize: 16 }}>{sel.no}</h2>
              <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 10 }}>{sel.tgl} · {sel.status}</div>
              {sel.reject_reason && <div style={{ background: '#fdecec', color: '#8f2228', padding: 8, borderRadius: 6, fontSize: 12, marginBottom: 10 }}>Alasan ditolak: {sel.reject_reason}</div>}
              <details open><summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>Data</summary>
                <pre style={{ background: '#f7f9fc', padding: 10, borderRadius: 6, fontSize: 11, overflow: 'auto', marginTop: 6 }}>{JSON.stringify(sel.payload_json, null, 2)}</pre>
              </details>
              {photos.length > 0 && (
                <div style={{ marginTop: 10 }}><h3 style={{ margin: '0 0 6px', fontSize: 13 }}>Foto ({photos.length})</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {photos.map((p) => <button key={p.id} type="button" onClick={() => setZoom(p.file_url)} style={{ aspectRatio: '1', border: '1px solid #cfd9e4', borderRadius: 6, background: '#eaf3fb', cursor: 'pointer', padding: 0, overflow: 'hidden' }}>{p.thumb_url || p.file_url ? <img src={p.thumb_url || p.file_url!} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 10, color: '#5b6b80' }}>{p.field_key}</span>}</button>)}
                  </div>
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 13 }}>Diskusi ({comments.length})</h3>
                <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                  {comments.map((c) => (
                    <div key={c.id} style={{ background: '#f7f9fc', borderRadius: 6, padding: '6px 10px', fontSize: 12 }}>
                      <div style={{ color: '#5b6b80', fontSize: 11 }}>{c.user_id.slice(0, 8)} · {new Date(c.created_at).toLocaleString('id-ID')}</div>
                      {c.body}
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input value={newComment} onChange={(e) => setNewComment(e.target.value)} placeholder="Tulis komentar..." style={{ flex: 1, minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }} />
                  <button type="button" onClick={addComment} style={{ padding: '0 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer' }}>Kirim</button>
                </div>
              </div>
              {sel.status === 'SUBMITTED' && (
                <div style={{ marginTop: 14, borderTop: '1px solid #e3e9f0', paddingTop: 10 }}>
                  <textarea placeholder="Catatan (wajib jika menolak)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, boxSizing: 'border-box', fontSize: 13 }} />
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <button type="button" onClick={() => decide('APPROVED')} style={{ flex: 1, minHeight: 40, border: 0, background: '#0f6b48', color: '#fff', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Setujui</button>
                    <button type="button" onClick={() => decide('REJECTED')} style={{ flex: 1, minHeight: 40, border: '1px solid #c43d42', color: '#a8292f', background: '#fff', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Tolak</button>
                  </div>
                </div>
              )}
              {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 10 }}>{msg}</div>}
            </>
          )}
        </div>
      </div>
      {zoom && (
        <div onClick={() => setZoom(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.85)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, cursor: 'pointer' }}>
          <img src={zoom} alt="" style={{ maxWidth: '90%', maxHeight: '90%' }} />
        </div>
      )}
    </Shell>
  );
}
