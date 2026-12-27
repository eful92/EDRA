import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type ExternalApp = { id: string; name: string; url: string; category: string; color: string | null; description: string | null };
type RecentReport = { no: string; tgl: string; status: string; template_code: string };

const toneChip: Record<string, { bg: string; fg: string; icon: string }> = {
  blue: { bg: '#e0edf7', fg: '#1769aa', icon: '🚚' },
  orange: { bg: '#fdeed6', fg: '#bd6a17', icon: '⚠' },
  green: { bg: '#d4f0e3', fg: '#0f6b48', icon: '💧' },
  purple: { bg: '#e7dff5', fg: '#7351b5', icon: '📊' },
  amber: { bg: '#fdeecb', fg: '#a85c10', icon: '⏱' },
  red: { bg: '#fdd4d6', fg: '#a8292f', icon: '🔥' }
};
const iconByCode: Record<string, string> = { muat: '🚚', penyok: '⚠', cuci: '💧', meter: '📊', lembur: '⏱' };

export default function PicHome() {
  const { user, profile, signOut } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [apps, setApps] = useState<ExternalApp[]>([]);
  const [recent, setRecent] = useState<RecentReport[]>([]);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});
  const [kpi, setKpi] = useState({ today: 0, waiting: 0, approved: 0 });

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
    supabase.from('reports').select('no,tgl,status,template_code').eq('created_by', user.id).order('created_at', { ascending: false }).limit(5).then(({ data }) => setRecent((data as RecentReport[]) ?? []));
    const t0 = new Date().toISOString().slice(0, 10);
    Promise.all([
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('tgl', t0),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('status', 'SUBMITTED'),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('status', 'APPROVED')
    ]).then(([a, b, c]) => setKpi({ today: a.count ?? 0, waiting: b.count ?? 0, approved: c.count ?? 0 }));
  }, [user]);

  const statusLabel = (s: string) => s === 'APPROVED' ? 'Disetujui' : s === 'REJECTED' ? 'Ditolak' : s === 'SUBMITTED' ? 'Menunggu' : s;
  const statusColor = (s: string) => s === 'APPROVED' ? '#0d8a60' : s === 'REJECTED' ? '#c43d42' : '#a85c10';
  const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f0f4f2', paddingBottom: 80 }}>
      <header style={{ padding: '18px 18px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 13, color: '#6b7a74' }}>{greeting()},</div>
          <h1 style={{ margin: '2px 0 0', fontSize: 20, color: '#0f1e18' }}>{profile?.full_name?.split(' ')[0] || 'PIC'} 👋</h1>
        </div>
        <div style={{ width: 44, height: 44, borderRadius: 22, background: '#0d8a60', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800 }}>{(profile?.full_name || 'P')[0]}</div>
      </header>

      <div style={{ padding: '0 18px' }}>
        <div style={{ background: 'linear-gradient(135deg, #0d3a2f, #0d8a60)', borderRadius: 22, padding: 20, color: '#fff', position: 'relative', overflow: 'hidden' }}>
          <div style={{ fontSize: 12, opacity: 0.8 }}>Laporan saya hari ini</div>
          <div style={{ fontSize: 38, fontWeight: 800, marginTop: 4 }}>{kpi.today}</div>
          <div style={{ display: 'flex', gap: 16, marginTop: 14, fontSize: 12 }}>
            <div><span style={{ opacity: 0.8 }}>Menunggu: </span><b>{kpi.waiting}</b></div>
            <div><span style={{ opacity: 0.8 }}>Disetujui: </span><b>{kpi.approved}</b></div>
          </div>
          <div style={{ position: 'absolute', right: -20, top: -20, width: 140, height: 140, borderRadius: 70, background: 'rgba(255,255,255,.08)' }} />
          <div style={{ position: 'absolute', right: 20, bottom: -30, width: 80, height: 80, borderRadius: 40, background: 'rgba(255,255,255,.06)' }} />
        </div>
      </div>

      <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: 18 }}>
        <section>
          <h2 style={{ margin: '0 0 10px', fontSize: 14, color: '#0f1e18', fontWeight: 700 }}>Aksi cepat</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
            {templates.slice(0, 4).map((t) => {
              const chip = toneChip[t.tone || 'blue'];
              return (
                <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ background: '#fff', borderRadius: 16, padding: '12px 6px', textAlign: 'center', textDecoration: 'none', color: '#0f1e18' }}>
                  <div style={{ width: 44, height: 44, borderRadius: 12, background: chip.bg, color: chip.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 6px', fontSize: 20 }}>{iconByCode[t.code] || chip.icon}</div>
                  <div style={{ fontSize: 11, fontWeight: 600, lineHeight: 1.3 }}>{t.name.split(' ')[0]}</div>
                </Link>
              );
            })}
          </div>
        </section>

        {templates.length > 4 && (
          <section>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, color: '#0f1e18', fontWeight: 700 }}>Semua laporan</h2>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden' }}>
              {templates.map((t, idx) => {
                const chip = toneChip[t.tone || 'blue'];
                return (
                  <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', textDecoration: 'none', color: '#0f1e18', borderTop: idx ? '1px solid #f0f4f2' : 0 }}>
                    <div style={{ width: 42, height: 42, borderRadius: 12, background: chip.bg, color: chip.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{iconByCode[t.code] || chip.icon}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{t.name}</div>
                      <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2 }}>{t.group_name}</div>
                    </div>
                    <span style={{ color: '#9fb8b0', fontSize: 18 }}>›</span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}

        {recent.length > 0 && (
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ margin: 0, fontSize: 14, color: '#0f1e18', fontWeight: 700 }}>Riwayat terbaru</h2>
              <Link to="/pic/history" style={{ fontSize: 12, color: '#0d8a60', textDecoration: 'none', fontWeight: 600 }}>Lihat semua</Link>
            </div>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden' }}>
              {recent.map((r, idx) => {
                const chip = toneChip[templates.find((t) => t.code === r.template_code)?.tone || 'blue'];
                return (
                  <div key={r.no} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', borderTop: idx ? '1px solid #f0f4f2' : 0 }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: chip.bg, color: chip.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{iconByCode[r.template_code] || chip.icon}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2 }}>{r.tgl} · {r.no}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: statusColor(r.status) }}>{statusLabel(r.status)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {apps.length > 0 && (
          <section>
            <h2 style={{ margin: '0 0 10px', fontSize: 14, color: '#0f1e18', fontWeight: 700 }}>Aplikasi lain</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {apps.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noopener" style={{ background: '#fff', borderRadius: 14, padding: 14, color: '#0f1e18', textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ width: 36, height: 36, borderRadius: 10, background: (a.color || '#0d8a60') + '20', color: a.color || '#0d8a60', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{a.name[0]}</div>
                    <span style={{ fontSize: 14, color: '#9fb8b0' }}>↗</span>
                  </div>
                  <div><b style={{ fontSize: 13 }}>{a.name}</b><div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2 }}>{a.description}</div></div>
                </a>
              ))}
            </div>
          </section>
        )}

        {(profile?.role === 'SPV' || profile?.role === 'ADMIN' || profile?.role === 'MANAGER') && (
          <Link to="/spv" style={{ padding: 16, background: '#0d3a2f', color: '#fff', borderRadius: 16, textAlign: 'center', fontWeight: 700, textDecoration: 'none' }}>Buka Mode SPV →</Link>
        )}
        <button type="button" onClick={signOut} style={{ minHeight: 44, border: '1px solid #e5ebe8', borderRadius: 12, background: '#fff', fontWeight: 600, color: '#6b7a74' }}>Keluar</button>
      </div>

      <MobileTabBar />
    </div>
  );
}
