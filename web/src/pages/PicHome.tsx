import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type ExternalApp = { id: string; name: string; url: string; category: string; color: string | null; description: string | null };
type RecentReport = { no: string; tgl: string; status: string; template_code: string };

const tonePalette: Record<string, { bg: string; fg: string }> = {
  blue:   { bg: '#dbeafe', fg: '#1d4ed8' },
  orange: { bg: '#fed7aa', fg: '#c2410c' },
  green:  { bg: '#d1fae5', fg: '#047857' },
  purple: { bg: '#e9d5ff', fg: '#7e22ce' },
  amber:  { bg: '#fef3c7', fg: '#b45309' },
  red:    { bg: '#fee2e2', fg: '#b91c1c' }
};

const iconByCode: Record<string, (p: { size?: number; color?: string }) => React.ReactNode> = {
  muat: Icon.Truck, penyok: Icon.Alert, cuci: Icon.Droplet, meter: Icon.Gauge, lembur: Icon.Timer
};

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
  const statusColor = (s: string) => s === 'APPROVED' ? '#047857' : s === 'REJECTED' ? '#b91c1c' : '#b45309';
  const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };
  const groups = Array.from(new Set(templates.map((t) => t.group_name ?? 'Lainnya')));

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f8faf9', paddingBottom: 100 }}>
      {/* Status bar space + Header */}
      <header style={{ padding: '22px 20px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 13, color: '#6b7a74', letterSpacing: 0.2 }}>{greeting()}</div>
          <h1 style={{ margin: '2px 0 0', fontSize: 22, color: '#0f1e18', fontWeight: 700, letterSpacing: -0.3 }}>{profile?.full_name?.split(' ')[0] || 'PIC'}</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Link to="/spv/notifications" style={{ width: 44, height: 44, borderRadius: 14, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0f1e18', textDecoration: 'none', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
            <Icon.Bell size={20} />
          </Link>
          <div style={{ width: 44, height: 44, borderRadius: 22, background: 'linear-gradient(135deg,#0d8a60,#12b981)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 700, boxShadow: '0 4px 12px rgba(13,138,96,.3)' }}>{(profile?.full_name || 'P')[0]}</div>
        </div>
      </header>

      {/* Hero balance-style card */}
      <div style={{ padding: '0 20px' }}>
        <div style={{ background: 'linear-gradient(135deg,#0d3a2f 0%,#0d8a60 100%)', borderRadius: 28, padding: 24, color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: '0 12px 32px rgba(13,138,96,.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 12, opacity: 0.85, fontWeight: 500 }}>Laporan hari ini</div>
              <div style={{ fontSize: 44, fontWeight: 800, marginTop: 4, letterSpacing: -1 }}>{kpi.today}</div>
            </div>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: 'rgba(255,255,255,.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon.List size={26} color="#fff" />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 20, paddingTop: 16, borderTop: '1px solid rgba(255,255,255,.15)' }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, opacity: 0.8 }}>Menunggu</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{kpi.waiting}</div>
            </div>
            <div style={{ flex: 1, borderLeft: '1px solid rgba(255,255,255,.15)', paddingLeft: 12 }}>
              <div style={{ fontSize: 11, opacity: 0.8 }}>Disetujui</div>
              <div style={{ fontSize: 18, fontWeight: 700, marginTop: 2 }}>{kpi.approved}</div>
            </div>
            <Link to="/pic/history" style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '8px 14px', background: 'rgba(255,255,255,.2)', borderRadius: 20, textDecoration: 'none', color: '#fff', fontSize: 11, fontWeight: 700, alignSelf: 'center' }}>
              Riwayat <Icon.Chevron size={14} color="#fff" />
            </Link>
          </div>
          <div style={{ position: 'absolute', right: -40, top: -40, width: 180, height: 180, borderRadius: 90, background: 'rgba(255,255,255,.06)' }} />
          <div style={{ position: 'absolute', right: 30, bottom: -60, width: 120, height: 120, borderRadius: 60, background: 'rgba(255,255,255,.04)' }} />
        </div>
      </div>

      <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }}>
        {/* Groups of forms */}
        {groups.map((g) => (
          <section key={g}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 13, color: '#374151', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>{g}</h2>
              <span style={{ fontSize: 11, color: '#9ca3af' }}>{templates.filter((t) => (t.group_name ?? 'Lainnya') === g).length} form</span>
            </div>
            <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
              {templates.filter((t) => (t.group_name ?? 'Lainnya') === g).map((t, idx) => {
                const chip = tonePalette[t.tone || 'blue'];
                const IconC = iconByCode[t.code] || Icon.List;
                return (
                  <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px', textDecoration: 'none', color: '#0f1e18', borderTop: idx ? '1px solid #f3f4f6' : 0 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 14, background: chip.bg, color: chip.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={22} color={chip.fg} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: '#0f1e18' }}>{t.name}</div>
                      <div style={{ fontSize: 12, color: '#6b7a74', marginTop: 2 }}>Isi form baru</div>
                    </div>
                    <div style={{ color: '#d1d5db' }}><Icon.Chevron size={18} color="#d1d5db" /></div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        {/* Recent reports */}
        {recent.length > 0 && (
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 13, color: '#374151', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>Riwayat Terbaru</h2>
              <Link to="/pic/history" style={{ fontSize: 12, color: '#0d8a60', textDecoration: 'none', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 2 }}>Semua <Icon.Chevron size={14} color="#0d8a60" /></Link>
            </div>
            <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
              {recent.map((r, i) => {
                const tone = templates.find((t) => t.code === r.template_code)?.tone || 'blue';
                const chip = tonePalette[tone];
                const IconC = iconByCode[r.template_code] || Icon.List;
                return (
                  <div key={r.no} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 18px', borderTop: i ? '1px solid #f3f4f6' : 0 }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: chip.bg, color: chip.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={20} color={chip.fg} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f1e18' }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2 }}>{r.no} · {r.tgl}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: statusColor(r.status), background: statusColor(r.status) + '15', padding: '4px 10px', borderRadius: 20 }}>{statusLabel(r.status)}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* External apps */}
        {apps.length > 0 && (
          <section>
            <h2 style={{ margin: '0 0 12px', fontSize: 13, color: '#374151', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8 }}>Aplikasi Lain</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
              {apps.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noopener" style={{ background: '#fff', borderRadius: 18, padding: 16, color: '#0f1e18', textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 10, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ width: 40, height: 40, borderRadius: 12, background: (a.color || '#0d8a60') + '20', color: a.color || '#0d8a60', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16 }}>{a.name[0]}</div>
                    <Icon.External size={16} color="#9ca3af" />
                  </div>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{a.name}</div>
                    {a.description && <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.description}</div>}
                  </div>
                </a>
              ))}
            </div>
          </section>
        )}

        {(profile?.role === 'SPV' || profile?.role === 'ADMIN' || profile?.role === 'MANAGER') && (
          <Link to="/spv" style={{ padding: 16, background: '#0f1e18', color: '#fff', borderRadius: 16, textAlign: 'center', fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            Mode SPV <Icon.Chevron size={18} color="#fff" />
          </Link>
        )}
        <button type="button" onClick={signOut} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, border: 0, borderRadius: 14, background: '#fff', fontWeight: 600, color: '#6b7a74', cursor: 'pointer', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <Icon.LogOut size={18} color="#6b7a74" /> Keluar
        </button>
      </div>

      <MobileTabBar />
    </div>
  );
}
