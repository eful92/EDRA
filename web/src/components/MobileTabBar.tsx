import { Link, useLocation } from 'react-router-dom';
import { Icon } from './Icon';

type Tab = { to: string; label: string; icon: (p: { size?: number; color?: string }) => React.ReactNode };

const tabs: Tab[] = [
  { to: '/pic', label: 'Beranda', icon: Icon.Home },
  { to: '/pic/history', label: 'Riwayat', icon: Icon.List },
  { to: '/pic/lembur', label: 'Lembur', icon: Icon.Timer },
  { to: '/spv/notifications', label: 'Notif', icon: Icon.Bell },
];

export default function MobileTabBar() {
  const { pathname } = useLocation();
  return (
    <nav style={{
      position: 'fixed', bottom: 0, left: 0, right: 0,
      background: '#fff',
      borderTop: 'var(--border)',
      display: 'flex', zIndex: 50,
      maxWidth: 560, margin: '0 auto',
      paddingBottom: 'env(safe-area-inset-bottom, 0)'
    }}>
      {tabs.map((t) => {
        const active = t.to === '/pic' ? pathname === '/pic' : pathname.startsWith(t.to);
        const IconC = t.icon;
        return (
          <Link key={t.to} to={t.to} style={{
            flex: 1, padding: '8px 4px 10px',
            textDecoration: 'none', display: 'flex', flexDirection: 'column',
            alignItems: 'center', gap: 2,
            color: active ? 'var(--accent)' : 'var(--gray-500)',
            position: 'relative'
          }}>
            {active && <div style={{ position: 'absolute', top: 0, left: '25%', right: '25%', height: 2, background: 'var(--accent)', borderRadius: '0 0 2px 2px' }} />}
            <IconC size={18} color="currentColor" />
            <span style={{ fontSize: 10, fontWeight: active ? 600 : 500 }}>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
