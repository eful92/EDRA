// Realtime Multi-User Presence — tunjukin siapa yang lagi edit template sama
// Pakai Supabase Realtime Presence API

import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type PresenceUser = { user_id: string; full_name: string; initial: string; color: string; last_seen: number };

const AVATAR_COLORS = ['#ef4444','#f59e0b','#22c55e','#3b82f6','#8b5cf6','#ec4899','#06b6d4','#f97316'];

function pickColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash << 5) - hash + id.charCodeAt(i);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export default function PresenceIndicator({ templateId }: { templateId: string }) {
  const { user, profile } = useAuth();
  const [others, setOthers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!user || !templateId) return;
    const channel = supabase.channel('edit-template-' + templateId, {
      config: { presence: { key: user.id } }
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const list: PresenceUser[] = [];
        Object.entries(state).forEach(([uid, metas]) => {
          if (uid === user.id) return;
          const meta = (metas as Array<{ full_name?: string; joined_at?: number }>)[0];
          const name = meta?.full_name || 'User';
          list.push({
            user_id: uid,
            full_name: name,
            initial: name.split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase(),
            color: pickColor(uid),
            last_seen: meta?.joined_at || Date.now()
          });
        });
        setOthers(list);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ full_name: profile?.full_name || 'User', joined_at: Date.now() });
        }
      });

    return () => { channel.unsubscribe(); };
  }, [templateId, user, profile]);

  if (others.length === 0) return null;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '4px 10px 4px 4px', background: 'linear-gradient(90deg, rgba(34,197,94,.08), rgba(34,197,94,.02))', border: '1px solid rgba(34,197,94,.2)', borderRadius: 20 }} title={others.map((o) => o.full_name).join(', ') + ' lagi edit'}>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {others.slice(0, 3).map((o, i) => (
          <div key={o.user_id} style={{
            width: 24, height: 24, borderRadius: '50%',
            background: o.color, color: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 10, fontWeight: 700,
            border: '2px solid #fff',
            marginLeft: i === 0 ? 0 : -8,
            zIndex: 10 - i,
            position: 'relative'
          }} title={o.full_name}>
            {o.initial}
          </div>
        ))}
        {others.length > 3 && (
          <div style={{ width: 24, height: 24, borderRadius: '50%', background: 'var(--gray-500)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 9, fontWeight: 700, border: '2px solid #fff', marginLeft: -8, position: 'relative' }}>+{others.length - 3}</div>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 0 2px rgba(34,197,94,.3)', animation: 'edra-pulse 2s infinite' }} />
        <span style={{ fontSize: 11, fontWeight: 600, color: '#15803d' }}>{others.length} lagi edit</span>
      </div>
      <style>{`@keyframes edra-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </div>
  );
}
