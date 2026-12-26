import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type ExternalApp = { id: string; name: string; url: string; category: string; color: string | null; description: string | null };

export default function PicHome() {
  const { profile, signOut } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [apps, setApps] = useState<ExternalApp[]>([]);

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name,tone').eq('is_active', true).order('group_name').then(({ data }) => setTemplates((data as Template[]) ?? []));
    supabase.from('external_apps').select('id,name,url,category,color,description').eq('is_active', true).order('category').then(({ data }) => setApps((data as ExternalApp[]) ?? []));
  }, []);

  const groups = Array.from(new Set(templates.map((t) => t.group_name ?? 'Lainnya')));

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc' }}>
      <header style={{ background: '#102b46', color: '#fff', borderRadius: '0 0 22px 22px', padding: '20px 18px' }}>
        <h1 style={{ margin: 0, fontSize: 19 }}>Halo, {profile?.full_name || 'PIC'}</h1>
        <div style={{ fontSize: 13, color: '#c5d8ea' }}>Pilih jenis laporan</div>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {groups.map((g) => (
          <section key={g}>
            <h2 style={{ margin: '4px 0 8px', fontSize: 13, color: '#5b6b80' }}>{g}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {templates.filter((t) => (t.group_name ?? 'Lainnya') === g).map((t) => (
                <Link key={t.code} to={'/pic/form/' + t.code} style={{ background: '#eaf3fb', borderRadius: 12, padding: 14, color: '#172536', textDecoration: 'none' }}>
                  <b style={{ fontSize: 15 }}>{t.name}</b>
                  <div style={{ fontSize: 12, color: '#12598f', marginTop: 8 }}>Buka form →</div>
                </Link>
              ))}
            </div>
          </section>
        ))}
        {apps.length > 0 && (
          <section>
            <h2 style={{ margin: '4px 0 8px', fontSize: 13, color: '#5b6b80' }}>APLIKASI LAIN</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {apps.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noopener" style={{ background: '#fff', borderRadius: 12, padding: 14, color: '#172536', textDecoration: 'none', border: '1px solid #e3e9f0' }}>
                  <span style={{ width: 40, height: 40, borderRadius: 10, background: a.color ?? '#1769aa', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{a.name[0]}</span>
                  <b style={{ fontSize: 15, display: 'block', marginTop: 8 }}>{a.name} <span style={{ fontSize: 10, color: '#5b6b80' }}>↗</span></b>
                  <div style={{ fontSize: 12, color: '#45566b' }}>{a.description}</div>
                </a>
              ))}
            </div>
          </section>
        )}
        <button type="button" onClick={signOut} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, background: '#fff', fontWeight: 600 }}>Keluar</button>
      </div>
    </div>
  );
}
