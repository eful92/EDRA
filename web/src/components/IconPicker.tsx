import { useState } from 'react';
import { Icon } from './Icon';

type IconDef = { key: string; comp: (p: { size?: number; color?: string }) => React.ReactNode; label: string; cat: 'warehouse' | 'ops' | 'ui' | 'misc' };

/**
 * Daftar icon yang bisa dipilih untuk template form, dikelompokkan per kategori.
 * Sinkron dengan Icon.tsx — kalau tambah icon baru di sana, masukkan juga di sini.
 */
export const pickableIcons: IconDef[] = [
  // Warehouse-specific (Rucika)
  { key: 'truck',     comp: Icon.Truck,     label: 'Truk',       cat: 'warehouse' },
  { key: 'forklift',  comp: Icon.Forklift,  label: 'Forklift',   cat: 'warehouse' },
  { key: 'pallet',    comp: Icon.Pallet,    label: 'Pallet',     cat: 'warehouse' },
  { key: 'box',       comp: Icon.Box,       label: 'Box',        cat: 'warehouse' },
  { key: 'boxes',     comp: Icon.Boxes,     label: 'Stack Box',  cat: 'warehouse' },
  { key: 'package',   comp: Icon.Package,   label: 'Package',    cat: 'warehouse' },
  { key: 'scale',     comp: Icon.Scale,     label: 'Timbangan',  cat: 'warehouse' },
  { key: 'barcode',   comp: Icon.Barcode,   label: 'Barcode',    cat: 'warehouse' },
  { key: 'qr',        comp: Icon.QR,        label: 'QR Code',    cat: 'warehouse' },
  { key: 'factory',   comp: Icon.Factory,   label: 'Pabrik',     cat: 'warehouse' },
  { key: 'tag',       comp: Icon.Tag,       label: 'Label',      cat: 'warehouse' },

  // Operational
  { key: 'droplet',   comp: Icon.Droplet,   label: 'Air / Cuci', cat: 'ops' },
  { key: 'gauge',     comp: Icon.Gauge,     label: 'Meter',      cat: 'ops' },
  { key: 'timer',     comp: Icon.Timer,     label: 'Timer',      cat: 'ops' },
  { key: 'clock',     comp: Icon.Clock,     label: 'Jam',        cat: 'ops' },
  { key: 'calendar',  comp: Icon.Calendar,  label: 'Kalender',   cat: 'ops' },
  { key: 'alert',     comp: Icon.Alert,     label: 'Peringatan', cat: 'ops' },
  { key: 'shield',    comp: Icon.Shield,    label: 'Safety',     cat: 'ops' },
  { key: 'fire',      comp: Icon.Fire,      label: 'Darurat',    cat: 'ops' },
  { key: 'tool',      comp: Icon.Tool,      label: 'Perbaikan',  cat: 'ops' },
  { key: 'zap',       comp: Icon.Zap,       label: 'Listrik',    cat: 'ops' },

  // UI / reports
  { key: 'list',        comp: Icon.List,      label: 'List',       cat: 'ui' },
  { key: 'clipboard',   comp: Icon.Clipboard, label: 'Checklist',  cat: 'ui' },
  { key: 'file-text',   comp: Icon.FileText,  label: 'Dokumen',    cat: 'ui' },
  { key: 'chart-bar',   comp: Icon.ChartBar,  label: 'Bar Chart',  cat: 'ui' },
  { key: 'chart-line',  comp: Icon.ChartLine, label: 'Line Chart', cat: 'ui' },
  { key: 'camera',      comp: Icon.Camera,    label: 'Foto',       cat: 'ui' },
  { key: 'map',         comp: Icon.MapPin,    label: 'Lokasi',     cat: 'ui' },
  { key: 'user',        comp: Icon.User,      label: 'User',       cat: 'ui' },
  { key: 'key',         comp: Icon.Key,       label: 'Kunci',      cat: 'ui' },

  // Misc
  { key: 'bell',      comp: Icon.Bell,     label: 'Notifikasi', cat: 'misc' },
  { key: 'check',     comp: Icon.Check,    label: 'Check',      cat: 'misc' },
  { key: 'home',      comp: Icon.Home,     label: 'Beranda',    cat: 'misc' },
  { key: 'filter',    comp: Icon.Filter,   label: 'Filter',     cat: 'misc' },
  { key: 'sort',      comp: Icon.Sort,     label: 'Sort',       cat: 'misc' },
  { key: 'search',    comp: Icon.Search,   label: 'Cari',       cat: 'misc' },
  { key: 'settings',  comp: Icon.Settings, label: 'Setting',    cat: 'misc' },
  { key: 'save',      comp: Icon.Save,     label: 'Simpan',     cat: 'misc' },
  { key: 'send',      comp: Icon.Send,     label: 'Kirim',      cat: 'misc' },
  { key: 'share',     comp: Icon.Share,    label: 'Bagikan',    cat: 'misc' },
  { key: 'copy',      comp: Icon.Copy,     label: 'Salin',      cat: 'misc' },
  { key: 'trash',     comp: Icon.Trash,    label: 'Hapus',      cat: 'misc' },
  { key: 'mail',      comp: Icon.Mail,     label: 'Email',      cat: 'misc' },
  { key: 'eye',       comp: Icon.Eye,      label: 'Lihat',      cat: 'misc' },
  { key: 'users',     comp: Icon.Users,    label: 'Multi User', cat: 'misc' },
  { key: 'user-plus', comp: Icon.UserPlus, label: 'Tambah User', cat: 'misc' },
  { key: 'edit',      comp: Icon.Edit,     label: 'Edit',       cat: 'misc' },
  { key: 'lock',      comp: Icon.Lock,     label: 'Kunci',      cat: 'misc' },
  { key: 'external',  comp: Icon.External, label: 'Link',       cat: 'misc' },
  { key: 'refresh',   comp: Icon.Refresh,  label: 'Refresh',    cat: 'misc' },
  { key: 'plus',      comp: Icon.Plus,     label: 'Tambah',     cat: 'misc' },
  { key: 'download',  comp: Icon.Download, label: 'Download',   cat: 'misc' },
  { key: 'upload',    comp: Icon.Upload,   label: 'Upload',     cat: 'misc' },
];

const catLabels: Record<IconDef['cat'], string> = {
  warehouse: 'Warehouse',
  ops: 'Operasional',
  ui: 'Dokumen & Data',
  misc: 'Umum'
};

export function getIconComp(key: string | null | undefined) {
  if (!key) return Icon.List;
  const found = pickableIcons.find((i) => i.key === key);
  return found ? found.comp : Icon.List;
}

export function IconPicker({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const CurrIcon = getIconComp(value);
  const currLabel = pickableIcons.find((i) => i.key === value)?.label || 'Default';

  const filtered = q ? pickableIcons.filter((i) => i.label.toLowerCase().includes(q.toLowerCase()) || i.key.includes(q.toLowerCase())) : pickableIcons;
  const groupedByCategory: Record<IconDef['cat'], IconDef[]> = { warehouse: [], ops: [], ui: [], misc: [] };
  filtered.forEach((i) => groupedByCategory[i.cat].push(i));

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn" style={{ width: '100%', justifyContent: 'flex-start', gap: 10, height: 40 }}>
        <span style={{ width: 24, height: 24, borderRadius: 'var(--r-sm)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <CurrIcon size={14} color="currentColor" />
        </span>
        <span style={{ fontSize: 13, flex: 1, textAlign: 'left' }}>{currLabel}</span>
        <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Ganti</span>
      </button>

      {open && (
        <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 16, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2 style={{ fontSize: 15 }}>Pilih Icon Menu</h2>
              <button type="button" onClick={() => setOpen(false)} className="edra-icon-btn" style={{ width: 28, height: 28, background: 'transparent', border: 0, cursor: 'pointer', borderRadius: 'var(--r-sm)', color: 'var(--gray-500)' }}>
                <Icon.X size={16} />
              </button>
            </div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari icon..." className="input" style={{ marginBottom: 10 }} autoFocus />
            <div style={{ overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: 14 }}>
              {(Object.keys(groupedByCategory) as IconDef['cat'][]).map((cat) => {
                const items = groupedByCategory[cat];
                if (items.length === 0) return null;
                return (
                  <div key={cat}>
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>{catLabels[cat]}</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 6 }}>
                      {items.map(({ key, comp: C, label }) => {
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
                              display: 'flex', alignItems: 'center', justifyContent: 'center'
                            }}>
                            <C size={18} color="currentColor" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {filtered.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Tidak ada icon cocok dengan "{q}"</div>}
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 10, textAlign: 'center', borderTop: 'var(--border)', paddingTop: 10 }}>{pickableIcons.length} icon tersedia</div>
          </div>
        </div>
      )}
    </>
  );
}
