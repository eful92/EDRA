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
    <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: 'rgba(255,255,255,.92)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)', borderTop: '1px solid rgba(0,0,0,.06)', display: 'flex', zIndex: 50, maxWidth: 560, margin: '0 auto', paddingBottom: 'env(safe-area-inset-bottom, 0)', boxShadow: '0 -4px 20px rgba(0,0,0,.04)' }}>
      {tabs.map((t) => {
        const active = t.to === '/pic' ? pathname === '/pic' : pathname.startsWith(t.to);
        const IconC = t.icon;
        return (
          <Link key={t.to} to={t.to} style={{ flex: 1, padding: '8px 6px 6px', textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, color: active ? '#0d8a60' : '#6b7a74', position: 'relative' }}>
            <div style={{ width: 56, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', background: active ? '#d4f0e3' : 'transparent', borderRadius: 16, transition: 'background .2s' }}>
              <IconC size={22} color={active ? '#0d8a60' : '#6b7a74'} />
            </div>
            <span style={{ fontSize: 11, fontWeight: active ? 700 : 500 }}>{t.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
