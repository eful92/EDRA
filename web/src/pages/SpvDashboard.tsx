import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Template = { code: string; name: string; group_name: string | null };
type Counts = Record<string, { total: number; menunggu: number }>;

export default function SpvDashboard() {
  const { profile, signOut } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [counts, setCounts] = useState<Counts>({});

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name').eq('is_active', true).then(({ data }) => {
      const list = (data as Template[]) ?? [];
      setTemplates(list);
      Promise.all(list.map(async (t) => {
        const [{ count: total }, { count: menunggu }] = await Promise.all([
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code),
          supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'SUBMITTED')
        ]);
        return [t.code, { total: total ?? 0, menunggu: menunggu ?? 0 }] as const;
      })).then((rows) => setCounts(Object.fromEntries(rows)));
    });
  }, []);

  return (
    <div style={{ maxWidth: 1200, margin: '0 auto', padding: 20 }}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Dashboard SPV</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>{profile?.full_name} · {profile?.role}</div></div>
        <button type="button" onClick={signOut} style={{ minHeight: 40, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600 }}>Keluar</button>
      </header>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 14 }}>
        {templates.map((t) => (
          <Link key={t.code} to={'/spv/review/' + t.code} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, textDecoration: 'none', color: '#172536' }}>
            <div style={{ fontSize: 12, color: '#5b6b80' }}>{t.group_name}</div>
            <b style={{ fontSize: 16 }}>{t.name}</b>
            <div style={{ display: 'flex', gap: 16, marginTop: 10 }}>
              <div><div style={{ fontSize: 11, color: '#5b6b80' }}>Total</div><div style={{ fontSize: 24, fontWeight: 800 }}>{counts[t.code]?.total ?? '-'}</div></div>
              <div><div style={{ fontSize: 11, color: '#5b6b80' }}>Menunggu</div><div style={{ fontSize: 24, fontWeight: 800, color: '#a85c10' }}>{counts[t.code]?.menunggu ?? '-'}</div></div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
