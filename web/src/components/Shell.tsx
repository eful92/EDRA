import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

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

export default function Shell({ children }: { children: React.ReactNode }) {
  const { profile, signOut } = useAuth();
  const { pathname } = useLocation();
  const nv = useNavigate();
  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#f7f9fc', fontFamily: 'Inter, system-ui, sans-serif', color: '#172536' }}>
      <aside style={{ width: 246, background: '#0d223a', color: '#fff', padding: '20px 14px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 4, position: 'sticky', top: 0, height: '100vh', overflowY: 'auto' }}>
        <div style={{ fontWeight: 800, fontSize: 15, padding: '0 12px 4px' }}>EDRA</div>
        <div style={{ color: '#9fb8d0', fontSize: 12, padding: '0 12px 8px' }}>{profile?.full_name} · {profile?.role}</div>
        {nav.map((g) => (
          <div key={g.group}>
            <div style={{ color: '#9fb8d0', fontSize: 11, fontWeight: 700, padding: '12px 12px 4px' }}>{g.group}</div>
            {g.items.map((i) => (
              <NavLink key={i.to} to={i.to} style={({ isActive }) => ({ display: 'block', padding: '8px 12px', borderRadius: 6, color: isActive ? '#fff' : '#d5e3f0', background: isActive ? 'rgba(255,255,255,.1)' : 'transparent', textDecoration: 'none', fontSize: 13, fontWeight: 500, minHeight: 36 })}>
                {i.label}
              </NavLink>
            ))}
          </div>
        ))}
        <button type="button" onClick={async () => { await signOut(); nv('/login'); }} style={{ marginTop: 'auto', minHeight: 40, border: '1px solid #183d5d', background: 'transparent', color: '#d5e3f0', borderRadius: 6, fontWeight: 600, cursor: 'pointer' }}>Keluar</button>
      </aside>
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header style={{ background: '#fff', borderBottom: '1px solid #e3e9f0', padding: '10px 28px', display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 12, color: '#5b6b80' }}>{pathname}</span>
          </div>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '0 10px', height: 32, background: '#e9f7f1', borderRadius: 16, fontSize: 11, color: '#0f6b48', fontWeight: 700 }}>● Sistem sehat</span>
          <Link to="/spv/notifications" title="Notifikasi" style={{ fontSize: 16, color: '#172536', textDecoration: 'none' }}>🔔</Link>
          <Link to="/spv/help" title="Bantuan" style={{ fontSize: 16, color: '#172536', textDecoration: 'none' }}>❓</Link>
          <Link to="/pic" style={{ fontSize: 12, color: '#1769aa', textDecoration: 'none' }}>Mode PIC</Link>
        </header>
        <main style={{ flex: 1, padding: '20px 28px', boxSizing: 'border-box' }}>{children}</main>
      </div>
    </div>
  );
}
