import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { useDebounced } from '../lib/useDebounced';
import { toast } from '../lib/toast';

type Row = { id: number; user_id: string | null; action: string; entity: string; entity_id: string | null; before_json: unknown; after_json: unknown; created_at: string };
type Profile = { id: string; full_name: string };

export default function AdminAudit() {
  const [rows, setRows] = useState<Row[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 300);
  const [act, setAct] = useState('');
  const [ent, setEnt] = useState('');
  const [limit, setLimit] = useState(200);
  const [sel, setSel] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (act) query = query.eq('action', act);
    if (ent) query = query.eq('entity', ent);
    const { data } = await query;
    const list = (data as Row[]) ?? [];
    const filtered = qDeb ? list.filter((r) => (r.entity + ' ' + (r.entity_id || '') + ' ' + JSON.stringify(r.after_json) + ' ' + JSON.stringify(r.before_json)).toLowerCase().includes(qDeb.toLowerCase())) : list;
    setRows(filtered);
    const { data: u } = await supabase.from('profiles').select('id,full_name');
    setUsers((u as Profile[]) ?? []);
    setLoading(false);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [act, ent, limit, qDeb]);

  function userName(uid: string | null) { return uid ? (users.find((u) => u.id === uid)?.full_name || uid.slice(0, 8)) : '—'; }

  async function exportCsv() {
    const header = 'waktu,user,action,entity,entity_id,before,after';
    const lines = [header];
    for (const r of rows) {
      lines.push([new Date(r.created_at).toISOString(), userName(r.user_id), r.action, r.entity, r.entity_id || '', JSON.stringify(r.before_json || ''), JSON.stringify(r.after_json || '')].map((v) => JSON.stringify(v)).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'audit_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    toast.success(rows.length + ' baris di-export');
  }

  const entities = Array.from(new Set(rows.map((r) => r.entity))).sort();

  function actionBadgeClass(a: string) {
    if (a === 'INSERT') return 'badge badge-success';
    if (a === 'UPDATE') return 'badge badge-warning';
    if (a === 'DELETE') return 'badge badge-danger';
    return 'badge';
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Audit Trail</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Catatan tidak bisa diubah atau dihapus. Klik baris untuk lihat diff.</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={load} className="btn"><Icon.Refresh size={13} /> Refresh</button>
          <button type="button" onClick={exportCsv} className="btn"><Icon.Download size={13} /> CSV</button>
        </div>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: 10, display: 'flex', gap: 6, borderBottom: 'var(--border)', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 180 }}>
            <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={14} /></span>
            <input placeholder="Cari entity, id, isi JSON..." value={q} onChange={(e) => setQ(e.target.value)} className="input" style={{ paddingLeft: 32, height: 32 }} />
          </div>
          <select value={act} onChange={(e) => setAct(e.target.value)} className="input" style={{ height: 32, width: 130 }}>
            <option value="">Semua aksi</option><option>INSERT</option><option>UPDATE</option><option>DELETE</option>
          </select>
          <select value={ent} onChange={(e) => setEnt(e.target.value)} className="input" style={{ height: 32, width: 140 }}>
            <option value="">Semua entity</option>
            {entities.map((e) => <option key={e}>{e}</option>)}
          </select>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="input" style={{ height: 32, width: 120 }}>
            <option value={100}>100 terakhir</option>
            <option value={200}>200 terakhir</option>
            <option value={500}>500 terakhir</option>
            <option value={1000}>1000 terakhir</option>
          </select>
        </div>

        {loading ? <SkeletonList count={6} /> : rows.length === 0 ? (
          <EmptyState icon={Icon.Clock} title="Tidak ada catatan audit" description={q || act || ent ? 'Ubah filter atau hapus kata kunci.' : 'Audit akan muncul setelah ada aktivitas.'} />
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table className="edra-mobile-stack" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>
                  <th style={{ textAlign: 'left', padding: '10px 12px' }}>Waktu</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px' }}>User</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px' }}>Aksi</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px' }}>Entity</th>
                  <th style={{ textAlign: 'left', padding: '10px 12px' }}>ID</th>
                  <th style={{ width: 40 }}></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-clickable style={{ borderTop: 'var(--border)', cursor: 'pointer' }} onClick={() => setSel(r)}>
                    <td data-label="Waktu" style={{ padding: '8px 12px', color: 'var(--gray-700)', whiteSpace: 'nowrap' }}>{new Date(r.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                    <td data-label="User" style={{ padding: '8px 12px' }}>{userName(r.user_id)}</td>
                    <td data-label="Aksi" style={{ padding: '8px 12px' }}><span className={actionBadgeClass(r.action)}>{r.action}</span></td>
                    <td data-label="Entity" style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-800)' }}>{r.entity}</td>
                    <td data-label="ID" style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)' }}>{r.entity_id?.slice(0, 16) || '-'}</td>
                    <td style={{ padding: '8px 12px' }}><Icon.Chevron size={12} color="var(--gray-400)" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ padding: '8px 12px', textAlign: 'center', fontSize: 11, color: 'var(--gray-500)', borderTop: 'var(--border)' }}>Menampilkan {rows.length} dari {limit} terakhir</div>
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 800, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <h2>{sel.action} · {sel.entity}</h2>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>
                  ID: <code style={{ fontFamily: 'var(--font-mono)' }}>{sel.entity_id}</code> · Oleh <b>{userName(sel.user_id)}</b> · {new Date(sel.created_at).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' })}
                </div>
              </div>
              <button type="button" onClick={() => setSel(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sel.action === 'UPDATE' ? '1fr 1fr' : '1fr', gap: 12 }}>
              {sel.before_json ? (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--danger)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>Sebelum</div>
                  <pre style={{ background: 'var(--danger-soft)', border: '1px solid rgba(211,47,47,.2)', padding: 10, borderRadius: 'var(--r-md)', fontSize: 11, overflow: 'auto', maxHeight: 400, margin: 0, fontFamily: 'var(--font-mono)' }}>{JSON.stringify(sel.before_json, null, 2)}</pre>
                </div>
              ) : sel.action !== 'INSERT' && <div style={{ color: 'var(--gray-500)', fontStyle: 'italic', fontSize: 12 }}>(tidak ada)</div>}
              {sel.after_json ? (
                <div>
                  <div style={{ fontSize: 11, color: 'var(--success)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>Setelah</div>
                  <pre style={{ background: 'var(--success-soft)', border: '1px solid rgba(13,138,96,.2)', padding: 10, borderRadius: 'var(--r-md)', fontSize: 11, overflow: 'auto', maxHeight: 400, margin: 0, fontFamily: 'var(--font-mono)' }}>{JSON.stringify(sel.after_json, null, 2)}</pre>
                </div>
              ) : sel.action !== 'DELETE' && <div style={{ color: 'var(--gray-500)', fontStyle: 'italic', fontSize: 12 }}>(tidak ada)</div>}
            </div>
            <div style={{ marginTop: 14, padding: 10, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)', fontSize: 11, color: 'var(--gray-600)', display: 'flex', gap: 8, alignItems: 'center' }}>
              <Icon.Lock size={12} color="currentColor" /> Audit log tidak bisa diubah atau dihapus. Digunakan untuk forensik + kepatuhan.
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
