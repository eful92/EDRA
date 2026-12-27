import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';

type N = { id: string; kind: string; title: string; body: string | null; href: string | null; read_at: string | null; created_at: string };

const kindIcon: Record<string, (p: { size?: number; color?: string }) => React.ReactNode> = {
  sla: Icon.Clock, abnormal: Icon.Alert, ot: Icon.Timer, reminder: Icon.Bell, sistem: Icon.Settings,
  default: Icon.Bell,
};

function formatTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffSec = Math.round((now.getTime() - d.getTime()) / 1000);
  if (diffSec < 60) return 'baru saja';
  if (diffSec < 3600) return Math.floor(diffSec / 60) + 'm';
  if (diffSec < 86400) return Math.floor(diffSec / 3600) + 'j';
  if (diffSec < 7 * 86400) return Math.floor(diffSec / 86400) + 'h';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

export default function Notifications() {
  const { user } = useAuth();
  const [rows, setRows] = useState<N[]>([]);
  const [filter, setFilter] = useState('');
  const [loaded, setLoaded] = useState(false);

  async function load() {
    if (!user) return;
    setLoaded(false);
    const { data } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(200);
    setRows((data as N[]) ?? []);
    setLoaded(true);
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
  const kinds = Array.from(new Set(rows.map((r) => r.kind)));
  const unread = rows.filter((r) => !r.read_at).length;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Pusat Notifikasi</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
            {unread > 0 ? unread + ' belum dibaca · ' : 'Semua dibaca · '}{rows.length} total
          </div>
        </div>
        {unread > 0 && (
          <button type="button" onClick={markAll} className="btn">
            <Icon.Check size={13} /> Tandai semua dibaca
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 12, overflowX: 'auto' }}>
          <button type="button" onClick={() => setFilter('')} style={{
            padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap',
            background: filter === '' ? 'var(--accent)' : '#fff',
            color: filter === '' ? '#fff' : 'var(--gray-700)',
            border: filter === '' ? '1px solid var(--accent)' : 'var(--border)'
          }}>Semua</button>
          {kinds.map((k) => (
            <button key={k} type="button" onClick={() => setFilter(k)} style={{
              padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap',
              background: filter === k ? 'var(--accent)' : '#fff',
              color: filter === k ? '#fff' : 'var(--gray-700)',
              border: filter === k ? '1px solid var(--accent)' : 'var(--border)',
              textTransform: 'capitalize'
            }}>{k}</button>
          ))}
        </div>
      )}

      {!loaded && <SkeletonList count={5} />}
      {loaded && filtered.length === 0 && (
        <div className="card">
          <EmptyState icon={Icon.Bell} title={filter ? 'Tidak ada notifikasi untuk "' + filter + '"' : 'Tidak ada notifikasi'} description="Peringatan SLA, abnormal, lembur, reminder akan muncul di sini." />
        </div>
      )}
      {loaded && filtered.length > 0 && (
        <div className="card" style={{ overflow: 'hidden' }}>
          {filtered.map((n, i) => {
            const IconC = kindIcon[n.kind] || kindIcon.default;
            return (
              <div key={n.id} style={{ display: 'flex', gap: 12, padding: '12px 14px', borderTop: i ? 'var(--border)' : 0, background: n.read_at ? '#fff' : 'var(--accent-soft)', alignItems: 'center' }}>
                <div style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: n.read_at ? 'var(--gray-100)' : '#fff', color: n.read_at ? 'var(--gray-500)' : 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <IconC size={14} color="currentColor" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: n.read_at ? 400 : 600, color: 'var(--gray-900)' }}>{n.title}</div>
                  {n.body && <div style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 2 }}>{n.body}</div>}
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{formatTime(n.created_at)} · <span style={{ textTransform: 'capitalize' }}>{n.kind}</span></div>
                </div>
                {n.href && <a href={n.href} className="btn btn-primary" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>Buka</a>}
                {!n.read_at && <button type="button" onClick={() => markRead(n.id)} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>Dibaca</button>}
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
