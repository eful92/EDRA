import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';

type N = { id: string; kind: string; title: string; body: string | null; href: string | null; read_at: string | null; created_at: string };

export default function Notifications() {
  const { user } = useAuth();
  const [rows, setRows] = useState<N[]>([]);
  const [filter, setFilter] = useState('');

  async function load() {
    if (!user) return;
    const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
    setRows((data as N[]) ?? []);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  async function markRead(id: string) {
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id); load();
  }
  async function markAll() {
    if (!user) return;
    await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', user.id).is('read_at', null); load();
  }

  const filtered = filter ? rows.filter((r) => r.kind === filter) : rows;
  const kinds = Array.from(new Set(['', ...rows.map((r) => r.kind)]));

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Pusat notifikasi</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Peringatan SLA, abnormal, OT, reminder, sistem.</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        {kinds.map((k) => (
          <button key={k || 'all'} type="button" onClick={() => setFilter(k)} style={{ minHeight: 36, padding: '0 14px', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', background: filter === k ? '#102b46' : '#eef3f8', color: filter === k ? '#fff' : '#45566b' }}>
            {k || 'Semua'}
          </button>
        ))}
        <button type="button" onClick={markAll} style={{ marginLeft: 'auto', minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Tandai semua dibaca</button>
      </div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        {filtered.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada notifikasi.</div>}
        {filtered.map((n) => (
          <div key={n.id} style={{ display: 'flex', gap: 12, padding: 14, borderTop: '1px solid #e3e9f0', background: n.read_at ? '#fff' : '#eef5fb' }}>
            <span style={{ width: 8, height: 8, borderRadius: 4, background: n.read_at ? '#cfd9e4' : '#1769aa', marginTop: 6 }} />
            <div style={{ flex: 1 }}>
              <div><b>{n.title}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>· {new Date(n.created_at).toLocaleString('id-ID')}</span></div>
              {n.body && <div style={{ fontSize: 13, color: '#45566b', marginTop: 2 }}>{n.body}</div>}
            </div>
            {n.href && <a href={n.href} style={{ padding: '6px 12px', background: '#1769aa', color: '#fff', borderRadius: 6, fontSize: 12, textDecoration: 'none', fontWeight: 700, alignSelf: 'center' }}>Buka</a>}
            {!n.read_at && <button type="button" onClick={() => markRead(n.id)} style={{ padding: '6px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11, alignSelf: 'center' }}>Dibaca</button>}
          </div>
        ))}
      </div>
    </Shell>
  );
}
