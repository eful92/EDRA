import { Link, useLocation } from 'react-router-dom';

const tabs = [
  { to: '/pic', label: 'Beranda', icon: '🏠' },
  { to: '/pic/history', label: 'Riwayat', icon: '📋' },
  { to: '/pic/lembur', label: 'Lembur', icon: '⏱' },
  { to: '/spv/notifications', label: 'Notif', icon: '🔔' },
];

export default function MobileTabBar() {
  const { pathname } = useLocation();
  return (
    <nav style={{ position: 'fixed', bottom: 0, left: 0, right: 0, background: '#fff', borderTop: '1px solid #e5ebe8', display: 'flex', zIndex: 50, maxWidth: 560, margin: '0 auto', paddingBottom: 'env(safe-area-inset-bottom, 0)' }}>
      {tabs.map((t) => {
        const active = t.to === '/pic' ? pathname === '/pic' : pathname.startsWith(t.to);
        return (
          <Link key={t.to} to={t.to} style={{ flex: 1, padding: '10px 6px', textDecoration: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, color: active ? '#0d8a60' : '#6b7a74' }}>
            <span style={{ fontSize: 20, lineHeight: 1 }}>{t.icon}</span>
            <span style={{ fontSize: 10, fontWeight: 700 }}>{t.label}</span>
            {active && <span style={{ width: 20, height: 3, background: '#0d8a60', borderRadius: 2, marginTop: 2 }} />}
          </Link>
        );
      })}
    </nav>
  );
}
