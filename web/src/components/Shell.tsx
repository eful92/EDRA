import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';

type Item = { to: string; label: string; icon: string };
type NavGroup = { group: string; items: Item[] };

const staticNav: NavGroup[] = [
  { group: '', items: [
    { to: '/spv', label: 'Dashboard', icon: '▦' },
    { to: '/spv/my', label: 'Dashboard Saya', icon: '◱' },
    { to: '/spv/lembur-summary', label: 'Lembur', icon: '⏱' },
    { to: '/spv/cetak', label: 'Laporan Cetak', icon: '⎙' },
    { to: '/spv/abnormal', label: 'Tindak Lanjut', icon: '⚑' },
    { to: '/spv/mobile', label: 'Mobile Review', icon: '◰' },
  ]},
];
const analyticsAdminNav: NavGroup[] = [
  { group: 'ANALYTICS', items: [
    { to: '/spv/explorer', label: 'Data Explorer', icon: '◎' },
    { to: '/spv/chat', label: 'Data Chat', icon: '◍' },
    { to: '/spv/compare', label: 'Compare Gudang', icon: '⇄' },
    { to: '/spv/notifications', label: 'Notifikasi', icon: '◉' },
  ]},
  { group: 'ADMIN', items: [
    { to: '/admin/menu', label: 'Menu & Gudang', icon: '≡' },
    { to: '/admin/builder', label: 'Template & Form', icon: '◫' },
    { to: '/admin/users', label: 'User & Akses', icon: '⚇' },
    { to: '/admin/master', label: 'Master Data', icon: '◈' },
    { to: '/admin/apps', label: 'Aplikasi', icon: '◰' },
    { to: '/admin/audit', label: 'Audit Trail', icon: '⌕' },
    { to: '/admin/settings', label: 'Pengaturan', icon: '⚙' },
    { to: '/admin/import', label: 'Impor Data', icon: '⇪' },
  ]},
  { group: 'BANTUAN', items: [
    { to: '/spv/help', label: 'Panduan', icon: '?' },
  ]}
];

const crumbMap: Record<string, string> = {
  spv: 'Dashboard', my: 'Dashboard Saya', cetak: 'Cetak', abnormal: 'Tindak Lanjut', mobile: 'SPV Mobile', 'lembur-summary': 'Summary Lembur',
  review: 'Review', muat: 'Muat', penyok: 'Penyok', cuci: 'Cuci', meter: 'Meter', lembur: 'Lemburan',
  chat: 'Data Chat', compare: 'Compare Gudang', notifications: 'Notifikasi', help: 'Panduan', explorer: 'Data Explorer',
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
  const [dynGroups, setDynGroups] = useState<{ group: string; items: Item[] }[]>([]);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    // Dynamic LAPORAN menu dari report_templates — admin/spv lihat semua active, pic filter via form_access
    async function loadTemplates() {
      if (!user) return;
      const role = profile?.role;
      let codes: string[] | null = null;
      if (role === 'PIC') {
        const { data: fa } = await supabase.from('form_access').select('template_id').eq('user_id', user.id).eq('can_view', true);
        if (!fa || fa.length === 0) { setDynGroups([]); return; }
        const ids = (fa as { template_id: string }[]).map((x) => x.template_id);
        const { data: tpl } = await supabase.from('report_templates').select('code').in('id', ids);
        codes = (tpl as { code: string }[] | null)?.map((t) => t.code) ?? [];
        if (codes.length === 0) { setDynGroups([]); return; }
      }
      let q = supabase.from('report_templates').select('code,name,group_name,icon').eq('is_active', true);
      if (codes) q = q.in('code', codes);
      const { data } = await q.order('group_name', { nullsFirst: false }).order('name');
      const rows = (data as { code: string; name: string; group_name: string | null; icon: string | null }[] | null) ?? [];
      const groups = new Map<string, Item[]>();
      for (const r of rows) {
        const g = (r.group_name || 'LAPORAN').toUpperCase();
        const to = role === 'PIC' ? '/pic/form/' + r.code : '/spv/review/' + r.code;
        const list = groups.get(g) ?? [];
        list.push({ to, label: r.name, icon: r.icon || '●' });
        groups.set(g, list);
      }
      setDynGroups(Array.from(groups.entries()).map(([group, items]) => ({ group, items })));
    }
    loadTemplates();
  }, [user, profile?.role]);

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
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f5f7fa', fontFamily: 'Inter, system-ui, sans-serif', color: '#1a2847' }}>
      <div onClick={() => setOpen(false)} className={'edra-overlay ' + (open ? '' : 'hidden')} />
      <aside className={'edra-sidebar ' + (open ? 'open' : '')} style={{ width: 240, background: '#1a2847', color: '#d1dae8', padding: '20px 0', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 0, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 20px 20px' }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <div style={{ width: 32, height: 32, borderRadius: 8, background: '#0d9488', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 900, fontSize: 15 }}>E</div>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>EDRA</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="edra-hamburger" style={{ display: 'none', background: 'transparent', border: 0, color: '#fff', fontSize: 20, cursor: 'pointer' }}>×</button>
        </div>
        <div style={{ padding: '0 20px 14px', borderBottom: '1px solid #2a3b5e' }}>
          <div style={{ color: '#fff', fontSize: 13, fontWeight: 600 }}>{profile?.full_name}</div>
          <div style={{ color: '#6b7a95', fontSize: 11, marginTop: 2 }}>{profile?.role}</div>
        </div>
        {[...staticNav, ...dynGroups, ...analyticsAdminNav].map((g, gi) => (
          <div key={gi} style={{ padding: '6px 12px' }}>
            {g.group && <div style={{ color: '#6b7a95', fontSize: 10, fontWeight: 800, padding: '10px 12px 4px', letterSpacing: 1 }}>{g.group}</div>}
            {g.items.map((i) => (
              <NavLink key={i.to} to={i.to} end={i.to === '/spv'} style={({ isActive }) => ({
                display: 'flex', gap: 10, alignItems: 'center', padding: '10px 12px', borderRadius: 8, color: isActive ? '#fff' : '#d1dae8',
                background: isActive ? 'rgba(13,148,136,.2)' : 'transparent', textDecoration: 'none', fontSize: 13, fontWeight: 500, minHeight: 40, position: 'relative'
              })}>
                {({ isActive }) => <>
                  {isActive && <span style={{ position: 'absolute', left: -12, top: 8, bottom: 8, width: 3, background: '#0d9488', borderRadius: 2 }} />}
                  <span style={{ width: 20, fontSize: 14, textAlign: 'center', color: isActive ? '#14b8a6' : '#6b7a95' }}>{i.icon}</span>
                  <span>{i.label}</span>
                </>}
              </NavLink>
            ))}
          </div>
        ))}
        <div style={{ marginTop: 'auto', padding: 16 }}>
          <div style={{ background: 'linear-gradient(135deg, #0d9488, #14b8a6)', borderRadius: 12, padding: 14, color: '#fff' }}>
            <div style={{ fontSize: 12, fontWeight: 700 }}>💡 Butuh bantuan?</div>
            <div style={{ fontSize: 11, opacity: 0.9, marginTop: 4 }}>Cek panduan lengkap EDRA</div>
            <Link to="/spv/help" style={{ display: 'block', marginTop: 8, padding: '6px 10px', background: 'rgba(255,255,255,.2)', borderRadius: 6, color: '#fff', textDecoration: 'none', fontSize: 11, fontWeight: 700, textAlign: 'center' }}>Buka Panduan</Link>
          </div>
          <button type="button" onClick={async () => { await signOut(); nv('/login'); }} style={{ marginTop: 10, width: '100%', minHeight: 40, border: '1px solid #2a3b5e', background: 'transparent', color: '#d1dae8', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>Keluar</button>
        </div>
      </aside>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header className="edra-header" style={{ background: '#fff', borderBottom: '1px solid #e5eaf0', padding: '12px 24px', display: 'flex', gap: 14, alignItems: 'center', position: 'sticky', top: 0, zIndex: 50 }}>
          <button type="button" onClick={() => setOpen(true)} className="edra-hamburger" style={{ display: 'none', minHeight: 36, minWidth: 36, background: '#f5f7fa', border: 0, borderRadius: 8, cursor: 'pointer', fontSize: 16 }}>☰</button>
          <div className="edra-hide-mobile" style={{ flex: 1, position: 'relative', maxWidth: 420 }}>
            <input placeholder="🔍 Cari laporan, user, template..." style={{ width: '100%', minHeight: 40, border: 0, borderRadius: 10, padding: '0 14px', background: '#f5f7fa', fontSize: 13, boxSizing: 'border-box' }} />
          </div>
          <div className="edra-breadcrumb" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: '#64748b', minWidth: 0, overflow: 'hidden' }}>
            {crumbs.length === 0 ? <span>Home</span> : crumbs.map((c, i) => (
              <span key={c.href} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                {i > 0 && <span style={{ color: '#cbd5e0' }}>›</span>}
                {i === crumbs.length - 1 ? <span style={{ fontWeight: 600, color: '#1a2847' }}>{c.label}</span> : <Link to={c.href} style={{ color: '#64748b', textDecoration: 'none' }}>{c.label}</Link>}
              </span>
            ))}
          </div>
          <span className="edra-hide-mobile" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', height: 28, background: online ? '#d4f0e3' : '#fdd4d6', borderRadius: 14, fontSize: 11, color: online ? '#0d8a60' : '#a8292f', fontWeight: 700 }}>● {online ? 'Online' : 'Offline'}</span>
          <Link to="/spv/notifications" title="Notifikasi" style={{ width: 38, height: 38, borderRadius: 10, background: '#f5f7fa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: '#1a2847', textDecoration: 'none', position: 'relative' }}>
            🔔
            {unread > 0 && <span style={{ position: 'absolute', top: 4, right: 4, background: '#ef4444', color: '#fff', fontSize: 9, fontWeight: 800, minWidth: 16, height: 16, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{unread > 99 ? '99+' : unread}</span>}
          </Link>
          <Link to="/spv/help" title="Bantuan" className="edra-hide-mobile" style={{ width: 38, height: 38, borderRadius: 10, background: '#f5f7fa', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, color: '#1a2847', textDecoration: 'none' }}>❓</Link>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, paddingLeft: 10, borderLeft: '1px solid #e5eaf0' }}>
            <div style={{ width: 36, height: 36, borderRadius: 18, background: '#0d9488', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 800 }}>{(profile?.full_name || 'P')[0]}</div>
            <div className="edra-hide-mobile" style={{ lineHeight: 1.2 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#1a2847' }}>{profile?.full_name?.split(' ').slice(0, 2).join(' ')}</div>
              <div style={{ fontSize: 10, color: '#64748b' }}>{profile?.role}</div>
            </div>
          </div>
        </header>
        <main className="edra-main" style={{ flex: 1, padding: '24px', boxSizing: 'border-box', minWidth: 0 }}>{children}</main>
      </div>
    </div>
  );
}
