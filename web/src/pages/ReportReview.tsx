import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { useShortcuts } from '../lib/shortcuts';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';
import { useDebounced } from '../lib/useDebounced';

type Report = { id: string; no: string; tgl: string; status: string; payload_json: Record<string, unknown>; created_by: string; reject_reason: string | null; submitted_at: string | null };
type Comment = { id: string; user_id: string; body: string; created_at: string };
type Photo = { id: string; field_key: string; file_url: string | null; thumb_url: string | null };

const statuses = ['SUBMITTED','APPROVED','REJECTED',''] as const;
const chipClass: Record<string, string> = {
  SUBMITTED: 'badge badge-warning', APPROVED: 'badge badge-success', REJECTED: 'badge badge-danger', DRAFT: 'badge', REVIEWED: 'badge badge-warning'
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
  const [zoom, setZoom] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 200);
  const [bulkIds, setBulkIds] = useState<Set<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkReason, setBulkReason] = useState('');

  async function load() {
    let query = supabase.from('reports').select('*').eq('template_code', code).order('tgl', { ascending: false }).limit(200);
    if (tab) query = query.eq('status', tab);
    const { data } = await query;
    const list = (data as Report[]) ?? [];
    setRows(list);
    setBulkIds(new Set());
  }
  useEffect(() => { load(); setSel(null); /* eslint-disable-next-line */ }, [code, tab]);

  const filtered = useMemo(() => qDeb ? rows.filter((r) => (r.no + ' ' + JSON.stringify(r.payload_json)).toLowerCase().includes(qDeb.toLowerCase())) : rows, [rows, qDeb]);

  useEffect(() => {
    if (!sel) { setPhotos([]); setComments([]); return; }
    supabase.from('report_photos').select('*').eq('report_id', sel.id).then(({ data }) => setPhotos((data as Photo[]) ?? []));
    supabase.from('report_comments').select('*').eq('report_id', sel.id).order('created_at').then(({ data }) => setComments((data as Comment[]) ?? []));
  }, [sel]);

  async function decide(decision: 'APPROVED' | 'REJECTED') {
    if (!sel) return;
    if (decision === 'REJECTED' && !reason.trim()) { toast.warning('Alasan wajib diisi'); return; }
    try { await callGas('reports.review', { id: sel.id, decision, reason }, token ?? undefined); setSel(null); setReason(''); toast.success(decision === 'APPROVED' ? 'Disetujui' : 'Ditolak'); load(); }
    catch (e) { toast.error((e as Error).message); }
  }

  async function bulkDecide(decision: 'APPROVED' | 'REJECTED') {
    if (!bulkIds.size) return;
    if (decision === 'REJECTED' && !bulkReason.trim()) { toast.warning('Alasan wajib untuk bulk reject'); return; }
    if (!confirm((decision === 'APPROVED' ? 'Setujui' : 'Tolak') + ' ' + bulkIds.size + ' laporan sekaligus?')) return;
    setBulkBusy(true);
    let ok = 0, err = 0;
    for (const id of bulkIds) {
      try { await callGas('reports.review', { id, decision, reason: bulkReason }, token ?? undefined); ok++; } catch { err++; }
    }
    setBulkBusy(false);
    if (err) toast.error(ok + ' sukses, ' + err + ' gagal'); else toast.success(ok + ' laporan ' + (decision === 'APPROVED' ? 'disetujui' : 'ditolak'));
    setBulkIds(new Set()); setBulkReason(''); load();
  }

  async function addComment() {
    if (!sel || !user || !newComment.trim()) return;
    const { error } = await supabase.from('report_comments').insert({ report_id: sel.id, user_id: user.id, body: newComment.trim() });
    if (error) { toast.error(error.message); return; }
    setNewComment('');
    supabase.from('report_comments').select('*').eq('report_id', sel.id).order('created_at').then(({ data }) => setComments((data as Comment[]) ?? []));
  }

  async function exportCsv() {
    const header = ['no','tgl','status','created_by', ...Object.keys(rows[0]?.payload_json || {})];
    const lines = [header.join(',')];
    for (const r of rows) {
      const flat: Record<string, unknown> = { no: r.no, tgl: r.tgl, status: r.status, created_by: r.created_by, ...r.payload_json };
      lines.push(header.map((h) => JSON.stringify(typeof flat[h] === 'object' ? JSON.stringify(flat[h]) : flat[h] ?? '')).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'laporan_' + code + '_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    toast.success(rows.length + ' baris di-export');
  }

  function toggleBulk(id: string) {
    const next = new Set(bulkIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setBulkIds(next);
  }
  function toggleBulkAll() {
    if (bulkIds.size === filtered.length) setBulkIds(new Set());
    else setBulkIds(new Set(filtered.map((r) => r.id)));
  }

  function sla(r: Report) {
    if (!r.submitted_at) return { text: 'Baru', kind: 'default' as const };
    const h = Math.round((Date.now() - new Date(r.submitted_at).getTime()) / 3600000);
    if (h > 24) return { text: 'SLA +' + (h - 24) + 'j', kind: 'danger' as const };
    if (h > 4) return { text: h + 'j', kind: 'warning' as const };
    return { text: h + 'j', kind: 'success' as const };
  }

  useShortcuts({
    a: () => { if (sel && sel.status === 'SUBMITTED') decide('APPROVED'); },
    r: () => { if (sel && sel.status === 'SUBMITTED') decide('REJECTED'); },
    esc: () => { setSel(null); setZoom(null); setReason(''); }
  });

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Review {code.toUpperCase()}</h1>
          <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 4 }}>{filtered.length} laporan · Shortcut: A=Setujui, R=Tolak, Esc=Tutup</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={load} title="Refresh" className="btn" style={{ height: 32, padding: '0 10px' }}><Icon.Refresh size={13} /></button>
          <button type="button" onClick={exportCsv} className="btn" style={{ height: 32, padding: '0 12px' }}><Icon.Download size={13} /> CSV</button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {statuses.map((t) => (
            <button key={t || 'all'} type="button" onClick={() => setTab(t)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 11, background: tab === t ? 'var(--gray-100)' : 'transparent', color: tab === t ? 'var(--gray-900)' : 'var(--gray-600)' }}>{t || 'Semua'}</button>
          ))}
        </div>
        <div style={{ position: 'relative', marginLeft: 'auto' }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={13} /></span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari..." className="input" style={{ paddingLeft: 30, minWidth: 200, height: 32 }} />
        </div>
      </div>

      {bulkIds.size > 0 && tab === 'SUBMITTED' && (
        <div className="card" style={{ background: 'var(--gray-900)', color: '#fff', padding: 10, marginBottom: 10, display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderColor: 'var(--gray-900)' }}>
          <b style={{ fontSize: 12 }}>{bulkIds.size} dipilih</b>
          <input value={bulkReason} onChange={(e) => setBulkReason(e.target.value)} placeholder="Alasan (wajib kalau tolak)" style={{ flex: 1, height: 30, border: 0, borderRadius: 'var(--r-sm)', padding: '0 10px', fontSize: 12 }} />
          <button type="button" onClick={() => bulkDecide('APPROVED')} disabled={bulkBusy} className="btn" style={{ height: 30, background: 'var(--success)', color: '#fff', border: 0, fontSize: 12 }}>{bulkBusy ? '...' : <><Icon.Check size={12} color="#fff" /> Setujui {bulkIds.size}</>}</button>
          <button type="button" onClick={() => bulkDecide('REJECTED')} disabled={bulkBusy} className="btn" style={{ height: 30, background: 'var(--danger)', color: '#fff', border: 0, fontSize: 12 }}>{bulkBusy ? '...' : <><Icon.X size={12} color="#fff" /> Tolak {bulkIds.size}</>}</button>
          <button type="button" onClick={() => setBulkIds(new Set())} className="btn" style={{ height: 30, background: 'transparent', color: '#fff', borderColor: 'rgba(255,255,255,.3)', fontSize: 12 }}>Batal</button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
        <div className="card" style={{ overflow: 'hidden' }}>
          {tab === 'SUBMITTED' && filtered.length > 0 && (
            <div style={{ padding: '8px 14px', borderBottom: 'var(--border)', background: 'var(--gray-50)', fontSize: 12 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 500, cursor: 'pointer', color: 'var(--gray-700)' }}>
                <input type="checkbox" checked={bulkIds.size === filtered.length && filtered.length > 0} onChange={toggleBulkAll} style={{ accentColor: 'var(--accent)' }} />
                Pilih semua ({filtered.length}) untuk bulk
              </label>
            </div>
          )}
          {filtered.length === 0 ? (
            <EmptyState icon={Icon.Clipboard} title="Tidak ada laporan" description={q ? 'Coba kata kunci lain.' : 'Belum ada laporan di tab ini.'} compact />
          ) : filtered.map((r, i) => {
            const s = sla(r);
            return (
              <div key={r.id} style={{ display: 'flex', borderTop: i ? 'var(--border)' : 0, background: sel?.id === r.id ? 'var(--accent-soft)' : '#fff' }}>
                {tab === 'SUBMITTED' && (
                  <div style={{ padding: '12px 10px', display: 'flex', alignItems: 'center' }}>
                    <input type="checkbox" checked={bulkIds.has(r.id)} onChange={() => toggleBulk(r.id)} onClick={(e) => e.stopPropagation()} style={{ accentColor: 'var(--accent)' }} />
                  </div>
                )}
                <button type="button" onClick={() => setSel(r)} style={{ flex: 1, display: 'block', textAlign: 'left', padding: 12, border: 0, background: 'transparent', cursor: 'pointer' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{r.no}</b>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      {r.status === 'SUBMITTED' && <span className={`badge badge-${s.kind === 'default' ? 'info' : s.kind}`}>{s.text}</span>}
                      <span className={chipClass[r.status] || 'badge'}>{r.status}</span>
                    </div>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>{r.tgl}</div>
                </button>
              </div>
            );
          })}
        </div>

        <div className="card" style={{ padding: 14, position: 'sticky', top: 60, alignSelf: 'start', maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {!sel ? (
            <EmptyState icon={Icon.Eye} title="Pilih laporan" description="Pilih di kiri untuk lihat detail, foto, dan diskusi." compact />
          ) : (
            <>
              <h2>{sel.no}</h2>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10, fontFamily: 'var(--font-mono)' }}>{sel.tgl} · {sel.status}</div>
              {sel.reject_reason && <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: 8, borderRadius: 'var(--r-md)', fontSize: 11, marginBottom: 10 }}>Alasan ditolak: {sel.reject_reason}</div>}
              <details open>
                <summary style={{ cursor: 'pointer', fontSize: 12, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>Data isian</summary>
                <div style={{ background: 'var(--gray-50)', padding: 10, borderRadius: 'var(--r-md)', fontSize: 11 }}>
                  {Object.entries(sel.payload_json).filter(([, v]) => !(typeof v === 'object' && v && 'url' in (v as object))).map(([k, v]) => {
                    if (k === '_geo' && typeof v === 'object' && v !== null) {
                      const g = v as { lat: number; lng: number; ts?: string };
                      return <div key={k} style={{ marginBottom: 4, display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon.MapPin size={11} color="var(--gray-600)" /><b>Lokasi:</b> {g.lat.toFixed(5)}, {g.lng.toFixed(5)} <a href={'https://www.google.com/maps?q=' + g.lat + ',' + g.lng} target="_blank" rel="noopener" style={{ color: 'var(--accent)', marginLeft: 4 }}>Maps</a></div>;
                    }
                    return <div key={k} style={{ marginBottom: 4, display: 'flex', gap: 6 }}><b style={{ minWidth: 70, color: 'var(--gray-700)' }}>{k}:</b> <span style={{ color: 'var(--gray-900)' }}>{Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}</span></div>;
                  })}
                </div>
              </details>
              {photos.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>Foto ({photos.length})</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                    {photos.map((p) => <button key={p.id} type="button" onClick={() => setZoom(p.file_url)} style={{ aspectRatio: '1', border: 'var(--border)', borderRadius: 'var(--r-sm)', background: 'var(--gray-100)', cursor: 'pointer', padding: 0, overflow: 'hidden' }}>{p.thumb_url || p.file_url ? <img src={p.thumb_url || p.file_url!} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 10, color: 'var(--gray-500)' }}>{p.field_key}</span>}</button>)}
                  </div>
                </div>
              )}
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>Diskusi ({comments.length})</div>
                <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 6 }}>
                  {comments.length === 0 ? <div style={{ fontSize: 10, color: 'var(--gray-500)', fontStyle: 'italic', textAlign: 'center', padding: 10 }}>Belum ada diskusi.</div> : comments.map((c) => (
                    <div key={c.id} style={{ background: 'var(--gray-50)', borderRadius: 'var(--r-sm)', padding: '6px 10px', fontSize: 11 }}>
                      <div style={{ color: 'var(--gray-500)', fontSize: 9, fontFamily: 'var(--font-mono)', marginBottom: 2 }}>{c.user_id.slice(0, 8)} · {new Date(c.created_at).toLocaleString('id-ID')}</div>
                      <div style={{ color: 'var(--gray-900)' }}>{c.body}</div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <input value={newComment} onChange={(e) => setNewComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addComment(); }} placeholder="Tulis komentar..." className="input" style={{ flex: 1, height: 30, fontSize: 12 }} />
                  <button type="button" onClick={addComment} className="btn" style={{ height: 30, padding: '0 10px', fontSize: 11 }}><Icon.Send size={12} /></button>
                </div>
              </div>
              {sel.status === 'SUBMITTED' && (
                <div style={{ marginTop: 14, borderTop: 'var(--border)', paddingTop: 10 }}>
                  <textarea placeholder="Catatan (wajib jika menolak)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} style={{ width: '100%', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 8, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-sans)' }} />
                  <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                    <button type="button" onClick={() => decide('APPROVED')} className="btn" style={{ flex: 1, height: 36, border: 0, background: 'var(--success)', color: '#fff' }} title="Shortcut: A"><Icon.Check size={13} color="#fff" /> Setujui (A)</button>
                    <button type="button" onClick={() => decide('REJECTED')} className="btn" style={{ flex: 1, height: 36, color: 'var(--danger)' }} title="Shortcut: R"><Icon.X size={13} color="currentColor" /> Tolak (R)</button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
      {zoom && (
        <div onClick={() => setZoom(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, cursor: 'pointer' }}>
          <img src={zoom} alt="" style={{ maxWidth: '90%', maxHeight: '90%', borderRadius: 'var(--r-md)' }} />
        </div>
      )}
    </Shell>
  );
}
