import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type ExternalApp = { id: string; name: string; url: string; category: string; color: string | null; description: string | null };
type RecentReport = { no: string; tgl: string; status: string; template_code: string };

const toneColor: Record<string, string> = { blue: '#1769aa', orange: '#bd6a17', green: '#16845b', purple: '#7351b5', amber: '#d98a2b' };

export default function PicHome() {
  const { user, profile, signOut } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [apps, setApps] = useState<ExternalApp[]>([]);
  const [recent, setRecent] = useState<RecentReport[]>([]);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name,tone').eq('is_active', true).order('group_name').then(({ data }) => {
      const list = (data as Template[]) ?? [];
      setTemplates(list);
      setTplNames(Object.fromEntries(list.map((t) => [t.code, t.name])));
    });
    supabase.from('external_apps').select('id,name,url,category,color,description').eq('is_active', true).order('category').then(({ data }) => setApps((data as ExternalApp[]) ?? []));
  }, []);

  useEffect(() => {
    if (!user) return;
    supabase.from('reports').select('no,tgl,status,template_code').eq('submitter_id', user.id).order('created_at', { ascending: false }).limit(5).then(({ data }) => setRecent((data as RecentReport[]) ?? []));
  }, [user]);

  const groups = Array.from(new Set(templates.map((t) => t.group_name ?? 'Lainnya')));
  const statusColor = (s: string) => s === 'APPROVED' ? '#0f6b48' : s === 'REJECTED' ? '#a8292f' : '#a85c10';
  const statusLabel = (s: string) => s === 'APPROVED' ? 'Disetujui' : s === 'REJECTED' ? 'Ditolak' : s === 'SUBMITTED' ? 'Menunggu' : s;

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc' }}>
      <header style={{ background: '#102b46', color: '#fff', borderRadius: '0 0 22px 22px', padding: '20px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 12, color: '#c5d8ea', textTransform: 'uppercase', letterSpacing: 0.5 }}>EDRA</div>
          <h1 style={{ margin: '2px 0 0', fontSize: 19 }}>Halo, {profile?.full_name?.split(' ')[0] || 'PIC'}</h1>
          <div style={{ fontSize: 13, color: '#c5d8ea' }}>{profile?.role} · {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        </div>
        <Link to="/pic/history" style={{ padding: '6px 10px', background: '#183d5d', color: '#fff', borderRadius: 16, fontSize: 11, textDecoration: 'none', fontWeight: 600 }}>Riwayat</Link>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {groups.map((g) => (
          <section key={g}>
            <h2 style={{ margin: '4px 0 8px', fontSize: 12, color: '#5b6b80', textTransform: 'uppercase', letterSpacing: 0.5 }}>{g}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {templates.filter((t) => (t.group_name ?? 'Lainnya') === g).map((t) => {
                const c = toneColor[t.tone || 'blue'] || '#1769aa';
                return (
                  <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ background: '#fff', borderRadius: 12, padding: 14, color: '#172536', textDecoration: 'none', border: '1px solid #e3e9f0', display: 'flex', flexDirection: 'column', gap: 10, minHeight: 100 }}>
                    <span style={{ width: 36, height: 36, background: c, color: '#fff', borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{t.name[0]}</span>
                    <div><b style={{ fontSize: 14, display: 'block' }}>{t.name}</b><div style={{ fontSize: 11, color: c, marginTop: 4, fontWeight: 600 }}>Buka form →</div></div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        {recent.length > 0 && (
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '4px 0 8px' }}>
              <h2 style={{ margin: 0, fontSize: 12, color: '#5b6b80', textTransform: 'uppercase', letterSpacing: 0.5 }}>Laporan terbaru saya</h2>
              <Link to="/pic/history" style={{ fontSize: 12, color: '#1769aa', textDecoration: 'none', fontWeight: 600 }}>Lihat semua →</Link>
            </div>
            <div style={{ background: '#fff', borderRadius: 12, border: '1px solid #e3e9f0', overflow: 'hidden' }}>
              {recent.map((r, i) => (
                <div key={r.no} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 12, borderTop: i ? '1px solid #e3e9f0' : 0 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{tplNames[r.template_code] || r.template_code}</div>
                    <div style={{ fontSize: 11, color: '#5b6b80' }}>{r.no} · {r.tgl}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, color: statusColor(r.status), background: statusColor(r.status) + '20', padding: '3px 10px', borderRadius: 10 }}>{statusLabel(r.status)}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {apps.length > 0 && (
          <section>
            <h2 style={{ margin: '4px 0 8px', fontSize: 12, color: '#5b6b80', textTransform: 'uppercase', letterSpacing: 0.5 }}>Aplikasi lain</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {apps.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noopener" style={{ background: '#fff', borderRadius: 12, padding: 14, color: '#172536', textDecoration: 'none', border: '1px solid #e3e9f0', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <span style={{ width: 36, height: 36, borderRadius: 10, background: a.color ?? '#1769aa', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{a.name[0]}</span>
                  <div><b style={{ fontSize: 14 }}>{a.name} <span style={{ fontSize: 10, color: '#5b6b80' }}>↗</span></b><div style={{ fontSize: 11, color: '#45566b', marginTop: 2 }}>{a.description}</div></div>
                </a>
              ))}
            </div>
          </section>
        )}
        {(profile?.role === 'SPV' || profile?.role === 'ADMIN' || profile?.role === 'MANAGER') && (
          <Link to="/spv" style={{ padding: 14, background: '#102b46', color: '#fff', borderRadius: 10, textAlign: 'center', fontWeight: 700, textDecoration: 'none' }}>Buka Mode SPV →</Link>
        )}
        <button type="button" onClick={signOut} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, background: '#fff', fontWeight: 600 }}>Keluar</button>
      </div>
    </div>
  );
}
