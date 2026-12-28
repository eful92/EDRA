import { Link, useLocation } from 'react-router-dom';
import { Icon } from './Icon';

type Tab = { to: string; label: string; icon: (p: { size?: number; color?: string }) => React.ReactNode; badge?: boolean };

// 4 tabs dengan slot kosong di tengah untuk FAB
const tabsLeft: Tab[] = [
  { to: '/pic', label: 'Beranda', icon: Icon.Home },
  { to: '/pic/history', label: 'Riwayat', icon: Icon.List },
];
const tabsRight: Tab[] = [
  { to: '/pic/lembur', label: 'Lembur', icon: Icon.Timer },
  { to: '/spv/notifications', label: 'Notif', icon: Icon.Bell, badge: true },
];

function TabLink({ t, active }: { t: Tab; active: boolean }) {
  const IconC = t.icon;
  return (
    <Link to={t.to} style={{
      flex: 1, padding: '8px 4px 10px',
      textDecoration: 'none', display: 'flex', flexDirection: 'column',
      alignItems: 'center', gap: 3,
      color: active ? 'var(--warm-text)' : 'var(--gray-500)',
      position: 'relative'
    }}>
      <div style={{ position: 'relative', width: 24, height: 24, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <IconC size={20} color="currentColor" />
        {t.badge && <span style={{ position: 'absolute', top: -2, right: -2, width: 8, height: 8, borderRadius: 999, background: 'var(--warm)', border: '2px solid #fff' }} />}
      </div>
      <span style={{ fontSize: 10, fontWeight: active ? 600 : 500 }}>{t.label}</span>
    </Link>
  );
}

export default function MobileTabBar() {
  const { pathname } = useLocation();
  const isActive = (to: string) => to === '/pic' ? pathname === '/pic' : pathname.startsWith(to);
  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      background: 'var(--surface)',
      borderTop: 'var(--border)',
      display: 'flex', zIndex: 50,
      maxWidth: 560, margin: '0 auto',
      paddingBottom: 'env(safe-area-inset-bottom, 0)'
    }}>
      {tabsLeft.map((t) => <TabLink key={t.to} t={t} active={isActive(t.to)} />)}
      {/* Center slot — kosong untuk FAB yang di-render parent */}
      <div style={{ flex: 1 }} aria-hidden />
      {tabsRight.map((t) => <TabLink key={t.to} t={t} active={isActive(t.to)} />)}
    </nav>
  );
}
