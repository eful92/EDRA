import { useState } from 'react';
import { Icon } from './Icon';

/**
 * Daftar icon yang bisa dipilih untuk template form.
 * Sinkron dengan Icon.tsx — kalau tambah icon baru di sana, masukkan juga di sini.
 */
export const pickableIcons: { key: string; comp: (p: { size?: number; color?: string }) => React.ReactNode; label: string }[] = [
  { key: 'list',      comp: Icon.List,     label: 'List' },
  { key: 'truck',     comp: Icon.Truck,    label: 'Truck' },
  { key: 'alert',     comp: Icon.Alert,    label: 'Peringatan' },
  { key: 'droplet',   comp: Icon.Droplet,  label: 'Air / Cuci' },
  { key: 'gauge',     comp: Icon.Gauge,    label: 'Meter' },
  { key: 'timer',     comp: Icon.Timer,    label: 'Waktu' },
  { key: 'clock',     comp: Icon.Clock,    label: 'Jam' },
  { key: 'calendar',  comp: Icon.Calendar, label: 'Kalender' },
  { key: 'camera',    comp: Icon.Camera,   label: 'Foto' },
  { key: 'user',      comp: Icon.User,     label: 'User' },
  { key: 'map',       comp: Icon.MapPin,   label: 'Lokasi' },
  { key: 'bell',      comp: Icon.Bell,     label: 'Notifikasi' },
  { key: 'check',     comp: Icon.Check,    label: 'Check' },
  { key: 'home',      comp: Icon.Home,     label: 'Beranda' },
  { key: 'filter',    comp: Icon.Filter,   label: 'Filter' },
  { key: 'sort',      comp: Icon.Sort,     label: 'Sort' },
  { key: 'search',    comp: Icon.Search,   label: 'Cari' },
  { key: 'settings',  comp: Icon.Settings, label: 'Pengaturan' },
  { key: 'save',      comp: Icon.Save,     label: 'Simpan' },
  { key: 'send',      comp: Icon.Send,     label: 'Kirim' },
  { key: 'share',     comp: Icon.Share,    label: 'Bagikan' },
  { key: 'copy',      comp: Icon.Copy,     label: 'Salin' },
  { key: 'trash',     comp: Icon.Trash,    label: 'Hapus' },
  { key: 'mail',      comp: Icon.Mail,     label: 'Email' },
  { key: 'lock',      comp: Icon.Lock,     label: 'Kunci' },
  { key: 'external',  comp: Icon.External, label: 'Link' },
  { key: 'refresh',   comp: Icon.Refresh,  label: 'Refresh' },
  { key: 'plus',      comp: Icon.Plus,     label: 'Tambah' },
];

export function getIconComp(key: string | null | undefined) {
  if (!key) return Icon.List;
  const found = pickableIcons.find((i) => i.key === key);
  return found ? found.comp : Icon.List;
}

export function IconPicker({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const CurrIcon = getIconComp(value);
  const currLabel = pickableIcons.find((i) => i.key === value)?.label || 'Default';
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn" style={{ width: '100%', justifyContent: 'flex-start', gap: 10, height: 40 }}>
        <span style={{ width: 24, height: 24, borderRadius: 'var(--r-sm)', background: 'var(--gray-100)', color: 'var(--gray-700)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CurrIcon size={14} color="currentColor" />
        </span>
        <span style={{ fontSize: 13, flex: 1, textAlign: 'left' }}>{currLabel}</span>
        <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Ganti</span>
      </button>

      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 16, width: '100%', maxWidth: 420, maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: 15 }}>Pilih Icon Menu</h2>
              <button type="button" onClick={() => setOpen(false)} className="edra-icon-btn" style={{ width: 28, height: 28, background: 'transparent', border: 0, cursor: 'pointer', borderRadius: 'var(--r-sm)', color: 'var(--gray-500)' }}>
                <Icon.X size={16} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
              {pickableIcons.map(({ key, comp: C, label }) => {
                const active = key === value;
                return (
                  <button key={key} type="button" onClick={() => { onChange(key); setOpen(false); }} title={label}
                    style={{
                      aspectRatio: '1', padding: 0,
                      border: active ? '2px solid var(--accent)' : '1px solid var(--gray-200)',
                      borderRadius: 'var(--r-md)',
                      background: active ? 'var(--accent-soft)' : '#fff',
                      color: active ? 'var(--accent-text)' : 'var(--gray-700)',
                      cursor: 'pointer',
                      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                      gap: 2
                    }}>
                    <C size={18} color="currentColor" />
                  </button>
                );
              })}
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 10, textAlign: 'center' }}>Icon akan tampil di sidebar, Beranda PIC, dan kartu laporan.</div>
          </div>
        </div>
      )}
    </>
  );
}
