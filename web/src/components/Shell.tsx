import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

const nav = [
  { group: 'Menu utama', items: [
    { to: '/spv', label: 'Dashboard Utama' },
    { to: '/spv/my', label: 'Dashboard Saya' },
    { to: '/spv/lembur-summary', label: 'Summary Lembur' },
    { to: '/spv/cetak', label: 'Laporan Cetak' },
    { to: '/spv/abnormal', label: 'Tindak Lanjut' },
    { to: '/spv/mobile', label: 'SPV Mobile ↗' },
  ]},
  { group: 'LAPORAN', items: [
    { to: '/spv/review/muat', label: 'Kesesuaian Muat' },
    { to: '/spv/review/penyok', label: 'Pipa Penyok' },
    { to: '/spv/review/cuci', label: 'Cuci Pipa' },
    { to: '/spv/review/meter', label: 'Meteran Air' },
    { to: '/spv/review/lembur', label: 'Lemburan' },
  ]},
  { group: 'Analytics', items: [
    { to: '/spv/chat', label: 'Data Chat' },
    { to: '/spv/compare', label: 'Perbandingan Gudang' },
    { to: '/spv/notifications', label: 'Notifikasi' },
  ]},
  { group: 'Admin', items: [
    { to: '/admin/menu', label: 'Menu, Grup & Gudang' },
    { to: '/admin/builder', label: 'Template & Form' },
    { to: '/admin/users', label: 'User & Akses' },
    { to: '/admin/master', label: 'Master Data' },
    { to: '/admin/apps', label: 'Aplikasi Eksternal' },
    { to: '/admin/audit', label: 'Audit Trail' },
    { to: '/admin/settings', label: 'Pengaturan' },
    { to: '/admin/import', label: 'Impor Data' },
  ]},
  { group: 'Bantuan', items: [
    { to: '/spv/help', label: 'Panduan pengguna' },
  ]}
];

const crumbMap: Record<string, string> = {
  spv: 'Dashboard', my: 'Dashboard Saya', cetak: 'Cetak', abnormal: 'Tindak Lanjut', mobile: 'SPV Mobile', 'lembur-summary': 'Summary Lembur',
  review: 'Review', muat: 'Muat', penyok: 'Penyok', cuci: 'Cuci', meter: 'Meter', lembur: 'Lemburan',
  chat: 'Data Chat', compare: 'Compare Gudang', notifications: 'Notifikasi', help: 'Panduan',
  admin: 'Admin', menu: 'Menu & Grup', builder: 'Template & Form', users: 'User & Akses', master: 'Master Data', apps: 'Aplikasi', audit: 'Audit', settings: 'Pengaturan', import: 'Impor Data',
  pic: 'PIC'
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const { pathname } = useLocation();
  const nv = useNavigate();
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [open, setOpen] = useState(false);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    if (!user) return;
    async function ping() {
      if (!user) return;
      const { count } = await supabase.from('notifications').select('*', { count: 'exact', head: true }).eq('user_id', user.id).is('read_at', null);
      setUnread(count ?? 0);
    }
    ping();
    const h = setInterval(ping, 60_000);
    return () => clearInterval(h);
  }, [user]);

  const parts = pathname.split('/').filter(Boolean);
  const crumbs = parts.map((p, i) => ({ label: crumbMap[p] || p, href: '/' + parts.slice(0, i + 1).join('/') }));

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f7f9fc', fontFamily: 'Inter, system-ui, sans-serif', color: '#172536' }}>
      <div onClick={() => setOpen(false)} className={'edra-overlay ' + (open ? '' : 'hidden')} />
      <aside className={'edra-sidebar ' + (open ? 'open' : '')} style={{ width: 246, background: '#0d223a', color: '#fff', padding: '20px 14px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 4, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 12px 4px' }}>
          <div style={{ fontWeight: 800, fontSize: 15 }}>EDRA</div>
          <button type="button" onClick={() => setOpen(false)} className="edra-hamburger" style={{ display: 'none', background: 'transparent', border: 0, color: '#fff', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ color: '#9fb8d0', fontSize: 12, padding: '0 12px 8px' }}>{profile?.full_name} · {profile?.role}</div>
        {nav.map((g) => (
          <div key={g.group}>
            <div style={{ color: '#9fb8d0', fontSize: 11, fontWeight: 700, padding: '12px 12px 4px' }}>{g.group}</div>
            {g.items.map((i) => (
              <NavLink key={i.to} to={i.to} style={({ isActive }) => ({ display: 'block', padding: '10px 12px', borderRadius: 6, color: isActive ? '#fff' : '#d5e3f0', background: isActive ? 'rgba(255,255,255,.1)' : 'transparent', textDecoration: 'none', fontSize: 13, fontWeight: 500, minHeight: 40 })}>
                {i.label}
              </NavLink>
            ))}
          </div>
        ))}
        <button type="button" onClick={async () => { await signOut(); nv('/login'); }} style={{ marginTop: 'auto', minHeight: 44, border: '1px solid #183d5d', background: 'transparent', color: '#d5e3f0', borderRadius: 6, fontWeight: 600, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header className="edra-header" style={{ background: '#fff', borderBottom: '1px solid #e3e9f0', padding: '10px 28px', display: 'flex', gap: 10, alignItems: 'center', position: 'sticky', top: 0, zIndex: 50 }}>
          <button type="button" onClick={() => setOpen(true)} className="edra-hamburger" style={{ display: 'none', minHeight: 36, minWidth: 36, background: '#eef3f8', border: 0, borderRadius: 6, cursor: 'pointer', fontSize: 16 }}>☰</button>
          <div className="edra-breadcrumb" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#5b6b80', minWidth: 0, overflow: 'hidden' }}>
            {crumbs.length === 0 ? <span>Home</span> : crumbs.map((c, i) => (
              <span key={c.href} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                {i > 0 && <span style={{ color: '#9fb8d0' }}>›</span>}
                {i === crumbs.length - 1 ? <span style={{ fontWeight: 600, color: '#172536' }}>{c.label}</span> : <Link to={c.href} style={{ color: '#5b6b80', textDecoration: 'none' }}>{c.label}</Link>}
              </span>
            ))}
          </div>
          <span className="edra-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', height: 32, background: online ? '#e9f7f1' : '#fdecec', borderRadius: 16, fontSize: 11, color: online ? '#0f6b48' : '#a8292f', fontWeight: 700 }}>● {online ? 'Online' : 'Offline'}</span>
          <Link to="/spv/notifications" title="Notifikasi" style={{ fontSize: 18, color: '#172536', textDecoration: 'none', position: 'relative', padding: 4 }}>
            🔔
            {unread > 0 && <span style={{ position: 'absolute', top: 0, right: 0, background: '#c43d42', color: '#fff', fontSize: 9, fontWeight: 800, minWidth: 14, height: 14, borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{unread > 99 ? '99+' : unread}</span>}
          </Link>
          <Link to="/spv/help" title="Bantuan" className="edra-hide-mobile" style={{ fontSize: 18, color: '#172536', textDecoration: 'none', padding: 4 }}>❓</Link>
          <Link to="/pic" style={{ fontSize: 12, color: '#1769aa', textDecoration: 'none', whiteSpace: 'nowrap' }}>Mode PIC</Link>
        </header>
        <main className="edra-main" style={{ flex: 1, padding: '20px 28px', boxSizing: 'border-box', minWidth: 0 }}>{children}</main>
      </div>
    </div>
  );
}
