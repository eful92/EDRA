import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { cachedQuery } from '../lib/qcache';
import { prefetchRoute, routeKeyFromPath } from '../lib/prefetch';
import { Icon } from './Icon';
import { getIconComp } from './IconPicker';
import { Logo } from './Logo';
import { getTheme, setTheme, resolveTheme } from '../lib/theme';

type Item = { to: string; label: string; iconKey?: string | null };
type NavGroup = { group: string; items: Item[]; collapsible?: boolean; defaultOpen?: boolean; allowedRoles?: string[] };

// Sidebar reorganized 6 group logical (dari 4 flat sebelumnya) + icon per item.
// Rationale:
// - OPERASIONAL = daily core, selalu open
// - LAPORAN = dinamis per template, selalu open (bagian dari staticNav + dynGroups)
// - INTELLIGENCE = analytics strategis (default open)
// - DATA = raw/exploratory access (collapsible, default close)
// - OTOMASI = scheduled + notif (collapsible, default close)
// - ADMIN = admin-only (collapsible, default close)
// - BANTUAN = help
const staticNav: NavGroup[] = [
  { group: 'OPERASIONAL', items: [
    { to: '/spv/executive',       label: 'Executive Center', iconKey: 'home' },
    { to: '/spv',                 label: 'Dashboard',        iconKey: 'chart-bar' },
    { to: '/spv/my',              label: 'Dashboard Operasional',   iconKey: 'gauge' },
    { to: '/spv/mobile',          label: 'Mobile Review',    iconKey: 'eye' },
    { to: '/spv/abnormal',        label: 'Tindak Lanjut',    iconKey: 'alert' },
    { to: '/spv/lembur-summary',  label: 'Lembur',           iconKey: 'timer' },
    { to: '/spv/cetak',           label: 'Laporan Cetak',    iconKey: 'file-text' },
  ], defaultOpen: true },
];

const analyticsAdminNav: NavGroup[] = [
  { group: 'INTELLIGENCE', items: [
    { to: '/spv/briefing',        label: 'Management Briefing', iconKey: 'clipboard' },
    { to: '/spv/quality',         label: 'Data Quality',         iconKey: 'shield' },
    { to: '/spv/performance',     label: 'Performance PIC',      iconKey: 'users' },
    { to: '/spv/predictive',      label: 'Predictive',           iconKey: 'chart-line' },
    { to: '/spv/cross',           label: 'Cross-Report Intel',   iconKey: 'share' },
  ], collapsible: true, defaultOpen: true },

  { group: 'DATA & EKSPLORASI', items: [
    { to: '/spv/explorer',        label: 'Data Explorer',    iconKey: 'search' },
    { to: '/spv/sheets',          label: 'Sheet Dashboard',  iconKey: 'external' },
    { to: '/spv/compare',         label: 'Compare Gudang',   iconKey: 'scale' },
    { to: '/spv/chat',            label: 'Data Chat',        iconKey: 'send' },
  ], collapsible: true, defaultOpen: false },

  { group: 'OTOMASI & NOTIF', items: [
    { to: '/spv/automation',      label: 'Rekap Otomatis',   iconKey: 'mail' },
    { to: '/spv/notifications',   label: 'Notifikasi',       iconKey: 'bell' },
  ], collapsible: true, defaultOpen: false },

  // Konfigurasi SPV — subset admin tools yang relevan untuk foreman/SPV warehouse
  // Scope: lihat/edit master data, set PIN user tim, template read-only
  { group: 'KONFIGURASI SPV', items: [
    { to: '/admin/master',        label: 'Master Data',         iconKey: 'box' },
    { to: '/admin/users',         label: 'User Tim',            iconKey: 'user-plus' },
    { to: '/admin/menu',          label: 'Template Laporan',    iconKey: 'edit' },
    { to: '/admin/apps',          label: 'Aplikasi Eksternal',  iconKey: 'external' },
  ], collapsible: true, defaultOpen: true, allowedRoles: ['SPV', 'MANAGER', 'ADMIN'] },

  { group: 'ADMIN', items: [
    { to: '/admin/setup',         label: 'Konfigurasi Otomatis', iconKey: 'zap' },
    { to: '/admin/menu',          label: 'Menu & Gudang',        iconKey: 'list' },
    { to: '/admin/builder',       label: 'Template & Form',      iconKey: 'edit' },
    { to: '/admin/users',         label: 'User & Akses',         iconKey: 'user-plus' },
    { to: '/admin/master',        label: 'Master Data',          iconKey: 'box' },
    { to: '/admin/apps',          label: 'Aplikasi',             iconKey: 'external' },
    { to: '/admin/audit',         label: 'Audit Trail',          iconKey: 'lock' },
    { to: '/admin/health',        label: 'System Health',        iconKey: 'shield' },
    { to: '/admin/backup',        label: 'Backup & Restore',     iconKey: 'download' },
    { to: '/admin/settings',      label: 'Pengaturan',           iconKey: 'settings' },
    { to: '/admin/import',        label: 'Impor Data',           iconKey: 'upload' },
    { to: '/admin/integrations',  label: 'Integrasi API',        iconKey: 'zap' },
  ], collapsible: true, defaultOpen: false, allowedRoles: ['ADMIN'] },

  { group: 'BANTUAN', items: [
    { to: '/spv/help',            label: 'Panduan',          iconKey: 'alert' },
  ], collapsible: true, defaultOpen: false },
];

const crumbMap: Record<string, string> = {
  spv: 'Dashboard', my: 'Dashboard Operasional', cetak: 'Cetak', abnormal: 'Tindak Lanjut', mobile: 'SPV Mobile', 'lembur-summary': 'Lembur',
  review: 'Review', muat: 'Muat', penyok: 'Penyok', cuci: 'Cuci', meter: 'Meter', lembur: 'Lemburan',
  chat: 'Data Chat', compare: 'Compare', notifications: 'Notifikasi', help: 'Panduan', explorer: 'Explorer', sheets: 'Sheet Dashboard', automation: 'Rekap Otomatis', quality: 'Data Quality', performance: 'Performance PIC', executive: 'Executive Center', briefing: 'Briefing', cross: 'Cross-Report', predictive: 'Predictive',
history: 'Riwayat', form: 'Form', edit: 'Edit', new: 'Baru', login: 'Masuk', integrations: 'Integrasi API',
  admin: 'Admin', setup: 'Konfigurasi', menu: 'Menu', builder: 'Template', users: 'User', master: 'Master', apps: 'Aplikasi', audit: 'Audit', settings: 'Pengaturan', import: 'Impor', health: 'Health', backup: 'Backup',
  pic: 'PIC'
};

export default function Shell({ children }: { children: React.ReactNode }) {
  const { user, profile, signOut } = useAuth();
  const [theme, setThemeState] = useState(getTheme());
  useEffect(() => {
    const h = (e: Event) => setThemeState((e as CustomEvent).detail);
    window.addEventListener('edra:theme', h);
    return () => window.removeEventListener('edra:theme', h);
  }, []);
  function cycleTheme() {
    const cur = getTheme();
    const next = cur === 'light' ? 'dark' : cur === 'dark' ? 'auto' : 'light';
    setTheme(next);
  }
  const resolvedTheme = resolveTheme(theme);
  const { pathname } = useLocation();
  const nv = useNavigate();
  const [unread, setUnread] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  const [open, setOpen] = useState(false);
  const [dynGroups, setDynGroups] = useState<NavGroup[]>([]);

  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    const on = () => setOnline(true); const off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    async function loadTemplates() {
      if (!user) return;
      const role = profile?.role;
      let codes: string[] | null = null;
      if (role === 'PIC') {
        const faKey = 'sidebar:form_access:' + user.id;
        const fa = await cachedQuery<{ template_code: string }[]>(faKey, async () => {
          return await supabase.from('form_access').select('template_code').eq('user_id', user.id).eq('can_view', true);
        }, { ttl: 5 * 60_000 });   // 5 menit — form_access jarang berubah; invalidate manual saat admin ubah akses
        if (!fa || fa.length === 0) { setDynGroups([]); return; }
        codes = fa.map((x) => x.template_code);
        if (codes.length === 0) { setDynGroups([]); return; }
      }
      const tplKey = 'sidebar:templates:' + (codes ? codes.sort().join(',') : 'all');
      const rows = (await cachedQuery<{ code: string; name: string; group_name: string | null; icon: string | null }[]>(tplKey, async () => {
        let q = supabase.from('report_templates').select('code,name,group_name,icon').eq('is_active', true);
        if (codes) q = q.in('code', codes);
        return await q.order('group_name', { nullsFirst: false }).order('name');
      }, { ttl: 10 * 60_000 })) ?? [];   // 10 menit — report_templates nyaris never berubah saat user active
      const groups = new Map<string, Item[]>();
      for (const r of rows) {
        const g = (r.group_name || 'LAPORAN').toUpperCase();
        const to = role === 'PIC' ? '/pic/form/' + r.code : '/spv/review/' + r.code;
        const list = groups.get(g) ?? [];
        list.push({ to, label: r.name, iconKey: r.icon });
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

  // Filter group berdasarkan role user
  const currentRole = profile?.role || 'PIC';
  const allGroups = [...staticNav, ...dynGroups, ...analyticsAdminNav];
  const groups = allGroups.filter((g) => !g.allowedRoles || g.allowedRoles.includes(currentRole));

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: 'var(--gray-50)' }}>
      <div onClick={() => setOpen(false)} className={'edra-overlay ' + (open ? '' : 'hidden')} />
      <aside className={'edra-sidebar ' + (open ? 'open' : '')} style={{ width: 232, background: 'var(--surface)', borderRight: 'var(--border)', padding: '0', display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto', flexShrink: 0 }}>
        {/* Brand */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: 'var(--border)', minHeight: 56 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Logo size={24} variant="mark" />
            <div style={{ fontWeight: 700, fontSize: 14, letterSpacing: '-0.01em', color: 'var(--gray-900)' }}>EDRA</div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="edra-hamburger edra-icon-btn" style={{ display: 'none', background: 'transparent', border: 0, color: 'var(--gray-600)', cursor: 'pointer', width: 28, height: 28, borderRadius: 'var(--r-sm)' }}>
            <Icon.X size={16} />
          </button>
        </div>

        {/* User chip */}
        <div style={{ padding: '10px 16px', borderBottom: 'var(--border)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600 }}>{(profile?.full_name || 'U')[0].toUpperCase()}</div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-800)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{profile?.full_name}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>{profile?.role}</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '6px 0', overflowY: 'auto' }}>
          {groups.map((g, gi) => (
            <NavGroupSection key={gi} group={g} pathname={pathname} />
          ))}
        </nav>

        {/* Signout */}
        <div style={{ padding: 12, borderTop: 'var(--border)' }}>
          <button type="button" onClick={async () => { await signOut(); nv('/login'); }} className="btn" style={{ width: '100%', justifyContent: 'flex-start', gap: 8 }}>
            <Icon.LogOut size={14} /> Keluar
          </button>
        </div>
      </aside>

      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header className="edra-header" style={{ background: 'var(--surface)', borderBottom: 'var(--border)', padding: '10px 20px', display: 'flex', gap: 12, alignItems: 'center', position: 'sticky', top: 0, zIndex: 50, minHeight: 52 }}>
          <button type="button" onClick={() => setOpen(true)} className="edra-hamburger edra-icon-btn" style={{ display: 'none', width: 32, height: 32, background: 'transparent', border: 0, borderRadius: 'var(--r-md)', cursor: 'pointer', color: 'var(--gray-700)' }}>
            <Icon.List size={18} />
          </button>
          <div className="edra-breadcrumb" style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-500)', minWidth: 0, overflow: 'hidden' }}>
            {crumbs.length === 0 ? <span>Home</span> : crumbs.map((c, i) => (
              <span key={c.href} style={{ display: 'flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                {i > 0 && <span style={{ color: 'var(--gray-300)' }}>/</span>}
                {i === crumbs.length - 1 ? <span style={{ fontWeight: 500, color: 'var(--gray-800)' }}>{c.label}</span> : <Link to={c.href} style={{ color: 'var(--gray-500)' }}>{c.label}</Link>}
              </span>
            ))}
          </div>
          <span className="edra-hide-mobile" title={online ? 'Online' : 'Offline'} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--gray-500)' }}>
            <span style={{ width: 6, height: 6, borderRadius: 999, background: online ? 'var(--success)' : 'var(--danger)' }} />
            {online ? 'Online' : 'Offline'}
          </span>
          <button type="button" onClick={() => window.dispatchEvent(new CustomEvent('edra:cmdk'))} title="Command Palette (Ctrl+K)" className="edra-icon-btn edra-hide-mobile" style={{ height: 28, padding: '0 10px', background: 'var(--gray-100)', border: 'var(--border)', borderRadius: 'var(--r-md)', cursor: 'pointer', color: 'var(--gray-600)', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11 }}>
            <Icon.Search size={12} /> Cari… <kbd style={{ fontSize: 9, padding: '1px 5px', background: 'var(--surface)', border: 'var(--border)', borderRadius: 3, fontFamily: 'var(--font-mono)', color: 'var(--gray-500)' }}>⌘K</kbd>
          </button>
          <button type="button" onClick={cycleTheme} title={'Tema: ' + theme + ' (klik untuk ganti)'} className="edra-icon-btn" style={{ width: 32, height: 32, background: 'transparent', border: 0, borderRadius: 'var(--r-md)', cursor: 'pointer', color: 'var(--gray-600)' }}>
            {theme === 'auto' ? <Icon.Monitor size={15} /> : resolvedTheme === 'dark' ? <Icon.Moon size={15} /> : <Icon.Sun size={15} />}
          </button>
          <Link to="/spv/notifications" title="Notifikasi" className="edra-icon-btn" style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-700)', position: 'relative' }}>
            <Icon.Bell size={16} />
            {unread > 0 && <span style={{ position: 'absolute', top: 4, right: 4, background: 'var(--danger)', color: '#fff', fontSize: 9, fontWeight: 600, minWidth: 14, height: 14, borderRadius: 999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 3px' }}>{unread > 99 ? '99+' : unread}</span>}
          </Link>
        </header>
        <main className="edra-main" style={{ flex: 1, padding: '20px 24px', minWidth: 0 }}>{children}</main>
      </div>
    </div>
  );
}

function NavGroupSection({ group, pathname }: { group: NavGroup; pathname: string }) {
  const storageKey = 'edra:sidebar:open:' + group.group;
  const hasActiveInGroup = group.items.some((i) => i.to === '/spv' ? pathname === '/spv' : pathname.startsWith(i.to));

  // Collapsible: load initial dari localStorage, default dari defaultOpen prop,
  // auto-open kalau ada child yang aktif
  const [open, setOpen] = useState(() => {
    if (!group.collapsible) return true;
    if (hasActiveInGroup) return true;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved !== null) return saved === '1';
    } catch { /* ignore quota or privacy mode */ }
    return group.defaultOpen !== false;
  });

  // Force-open kalau user navigate ke child aktif
  useEffect(() => { if (hasActiveInGroup && !open) setOpen(true); /* eslint-disable-next-line */ }, [pathname]);

  function toggle() {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(storageKey, next ? '1' : '0'); } catch { /* ignore */ }
  }

  return (
    <div style={{ padding: '4px 8px' }}>
      {group.group && (
        group.collapsible ? (
          <button
            type="button"
            onClick={toggle}
            aria-expanded={open}
            style={{
              width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              color: 'var(--gray-500)', fontSize: 10, fontWeight: 600, padding: '8px 8px 4px', letterSpacing: 0.6,
              textTransform: 'uppercase', background: 'transparent', border: 0, cursor: 'pointer'
            }}>
            <span>{group.group}</span>
            <span style={{ display: 'inline-flex', transform: open ? 'rotate(0deg)' : 'rotate(-90deg)', transition: 'transform .15s' }}>
              <Icon.ChevronDown size={11} color="currentColor" />
            </span>
          </button>
        ) : (
          <div style={{ color: 'var(--gray-500)', fontSize: 10, fontWeight: 600, padding: '8px 8px 4px', letterSpacing: 0.6, textTransform: 'uppercase' }}>{group.group}</div>
        )
      )}
      {open && group.items.map((i) => {
        const IconC = i.iconKey !== undefined ? getIconComp(i.iconKey) : null;
        const prefetchKey = routeKeyFromPath(i.to);
        return (
          <NavLink key={i.to} to={i.to} end={i.to === '/spv'}
            onMouseEnter={prefetchKey ? () => prefetchRoute(prefetchKey) : undefined}
            onTouchStart={prefetchKey ? () => prefetchRoute(prefetchKey) : undefined}
            style={({ isActive }) => ({
              display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderRadius: 'var(--r-md)',
              color: isActive ? 'var(--accent-text)' : 'var(--gray-700)',
              background: isActive ? 'var(--accent-soft)' : 'transparent',
              textDecoration: 'none', fontSize: 13, fontWeight: isActive ? 500 : 400, minHeight: 30
            })}>
            {IconC && <IconC size={14} color="currentColor" />}
            <span>{i.label}</span>
          </NavLink>
        );
      })}
    </div>
  );
}
