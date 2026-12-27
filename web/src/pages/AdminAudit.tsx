import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Row = { id: number; user_id: string | null; action: string; entity: string; entity_id: string | null; before_json: unknown; after_json: unknown; created_at: string };
type Profile = { id: string; full_name: string };

export default function AdminAudit() {
  const [rows, setRows] = useState<Row[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  const [ent, setEnt] = useState('');
  const [limit, setLimit] = useState(200);
  const [sel, setSel] = useState<Row | null>(null);

  async function load() {
    let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(limit);
    if (act) query = query.eq('action', act);
    if (ent) query = query.eq('entity', ent);
    const { data } = await query;
    const list = (data as Row[]) ?? [];
    setRows(q ? list.filter((r) => (r.entity + ' ' + (r.entity_id || '') + ' ' + JSON.stringify(r.after_json) + ' ' + JSON.stringify(r.before_json)).toLowerCase().includes(q.toLowerCase())) : list);
    const { data: u } = await supabase.from('profiles').select('id,full_name');
    setUsers((u as Profile[]) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [act, ent, limit]);

  function userName(uid: string | null) { return uid ? (users.find((u) => u.id === uid)?.full_name || uid.slice(0, 8)) : '—'; }

  async function exportCsv() {
    const header = 'waktu,user,action,entity,entity_id,before,after';
    const lines = [header];
    for (const r of rows) {
      lines.push([new Date(r.created_at).toISOString(), userName(r.user_id), r.action, r.entity, r.entity_id || '', JSON.stringify(r.before_json || ''), JSON.stringify(r.after_json || '')].map((v) => JSON.stringify(v)).join(','));
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'audit_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  }

  const entities = Array.from(new Set(rows.map((r) => r.entity))).sort();

  function actionColor(a: string) { return a === 'INSERT' ? '#0f6b48' : a === 'UPDATE' ? '#8a4b0c' : a === 'DELETE' ? '#a8292f' : '#5b6b80'; }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Audit trail</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Catatan tidak bisa diubah atau dihapus. Klik baris untuk lihat diff.</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={load} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>⟳ Refresh</button>
          <button type="button" onClick={exportCsv} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>⬇ Export CSV</button>
        </div>
      </div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: 10, display: 'flex', gap: 8, borderBottom: '1px solid #e3e9f0', flexWrap: 'wrap' }}>
          <input placeholder="Cari entity, id, atau isi JSON" value={q} onChange={(e) => setQ(e.target.value)} onBlur={load} onKeyDown={(e) => { if (e.key === 'Enter') load(); }} style={{ flex: 1, minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', minWidth: 200 }} />
          <select value={act} onChange={(e) => setAct(e.target.value)} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
            <option value="">Semua aksi</option><option>INSERT</option><option>UPDATE</option><option>DELETE</option>
          </select>
          <select value={ent} onChange={(e) => setEnt(e.target.value)} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
            <option value="">Semua entity</option>
            {entities.map((e) => <option key={e}>{e}</option>)}
          </select>
          <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
            <option value={100}>100 terakhir</option>
            <option value={200}>200 terakhir</option>
            <option value={500}>500 terakhir</option>
            <option value={1000}>1000 terakhir</option>
          </select>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead style={{ background: '#f7f9fc', color: '#5b6b80', textTransform: 'uppercase' }}>
            <tr><th style={{ textAlign: 'left', padding: '10px 12px' }}>Waktu</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>User</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>Aksi</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>Entity</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>ID</th><th style={{ textAlign: 'right', padding: '10px 12px' }}>Detail</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: '1px solid #e3e9f0', cursor: 'pointer' }} onClick={() => setSel(r)}>
                <td style={{ padding: '8px 12px' }}>{new Date(r.created_at).toLocaleString('id-ID')}</td>
                <td style={{ padding: '8px 12px' }}>{userName(r.user_id)}</td>
                <td style={{ padding: '8px 12px' }}><span style={{ background: actionColor(r.action) + '20', color: actionColor(r.action), fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10 }}>{r.action}</span></td>
                <td style={{ padding: '8px 12px', fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{r.entity}</td>
                <td style={{ padding: '8px 12px', fontFamily: 'ui-monospace, monospace', fontSize: 11 }}>{r.entity_id?.slice(0, 20) || '-'}</td>
                <td style={{ padding: '8px 12px', textAlign: 'right' }}><span style={{ color: '#1769aa', fontSize: 11 }}>Lihat →</span></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada catatan.</div>}
        <div style={{ padding: 10, textAlign: 'center', fontSize: 11, color: '#5b6b80', borderTop: '1px solid #e3e9f0' }}>Menampilkan {rows.length} dari {limit} terakhir</div>
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 800, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 18 }}>{sel.action} · {sel.entity}</h2>
                <div style={{ fontSize: 12, color: '#5b6b80', marginTop: 4 }}>ID: <code>{sel.entity_id}</code> · Oleh <b>{userName(sel.user_id)}</b> · {new Date(sel.created_at).toLocaleString('id-ID', { dateStyle: 'full', timeStyle: 'medium' })}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: sel.action === 'UPDATE' ? '1fr 1fr' : '1fr', gap: 14 }}>
              {sel.before_json ? (
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 13, color: '#a8292f' }}>❌ Sebelum</h3>
                  <pre style={{ background: '#fdecec', border: '1px solid #fdd4d6', padding: 10, borderRadius: 6, fontSize: 11, overflow: 'auto', maxHeight: 400, margin: 0 }}>{JSON.stringify(sel.before_json, null, 2)}</pre>
                </div>
              ) : sel.action !== 'INSERT' && <div style={{ color: '#5b6b80', fontStyle: 'italic', fontSize: 12 }}>(tidak ada)</div>}
              {sel.after_json ? (
                <div>
                  <h3 style={{ margin: '0 0 6px', fontSize: 13, color: '#0f6b48' }}>✓ Setelah</h3>
                  <pre style={{ background: '#e9f7f1', border: '1px solid #c8e6d4', padding: 10, borderRadius: 6, fontSize: 11, overflow: 'auto', maxHeight: 400, margin: 0 }}>{JSON.stringify(sel.after_json, null, 2)}</pre>
                </div>
              ) : sel.action !== 'DELETE' && <div style={{ color: '#5b6b80', fontStyle: 'italic', fontSize: 12 }}>(tidak ada)</div>}
            </div>
            <div style={{ marginTop: 14, padding: 10, background: '#eef1f5', borderRadius: 6, fontSize: 11, color: '#5b6b80' }}>
              ℹ Audit log tidak bisa diubah atau dihapus. Digunakan untuk forensik perubahan + kepatuhan.
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
