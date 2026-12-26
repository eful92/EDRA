import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Row = { id: number; user_id: string | null; action: string; entity: string; entity_id: string | null; before_json: unknown; after_json: unknown; created_at: string };

export default function AdminAudit() {
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [act, setAct] = useState('');
  async function load() {
    let query = supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200);
    if (act) query = query.eq('action', act);
    const { data } = await query;
    const list = (data as Row[]) ?? [];
    setRows(q ? list.filter((r) => (r.entity + ' ' + (r.entity_id || '')).toLowerCase().includes(q.toLowerCase())) : list);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [act]);
  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Audit trail</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Catatan tidak bisa diubah atau dihapus.</div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: 10, display: 'flex', gap: 8 }}>
          <input placeholder="Cari entity atau id" value={q} onChange={(e) => setQ(e.target.value)} onBlur={load} style={{ flex: 1, minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }} />
          <select value={act} onChange={(e) => setAct(e.target.value)} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
            <option value="">Semua aksi</option><option>INSERT</option><option>UPDATE</option><option>DELETE</option>
          </select>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead style={{ background: '#f7f9fc', color: '#5b6b80', textTransform: 'uppercase' }}>
            <tr><th style={{ textAlign: 'left', padding: '10px 12px' }}>Waktu</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>User</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>Aksi</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>Entity</th><th style={{ textAlign: 'left', padding: '10px 12px' }}>ID</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: '1px solid #e3e9f0' }}>
                <td style={{ padding: '8px 12px' }}>{new Date(r.created_at).toLocaleString('id-ID')}</td>
                <td style={{ padding: '8px 12px' }}>{r.user_id?.slice(0, 8) || '-'}</td>
                <td style={{ padding: '8px 12px' }}>{r.action}</td>
                <td style={{ padding: '8px 12px' }}>{r.entity}</td>
                <td style={{ padding: '8px 12px' }}>{r.entity_id?.slice(0, 20) || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada catatan.</div>}
      </div>
    </Shell>
  );
}
