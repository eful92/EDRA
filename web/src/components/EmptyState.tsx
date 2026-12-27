import { Icon } from './Icon';

type IconFn = (p: { size?: number; color?: string }) => React.ReactNode;

/**
 * Empty state konsisten di seluruh app.
 * Contoh: belum ada laporan, tidak ada hasil search, tidak ada data.
 *
 *   <EmptyState icon={Icon.List} title="Tidak ada laporan" description="Coba ubah filter." action={<button>Reset</button>} />
 */
export default function EmptyState({ icon: IconC = Icon.List, title, description, action, compact = false }: {
  icon?: IconFn;
  title: string;
  description?: string;
  action?: React.ReactNode;
  compact?: boolean;
}) {
  return (
    <div style={{
      textAlign: 'center',
      padding: compact ? '20px 16px' : '40px 20px',
      color: 'var(--gray-500)'
    }}>
      <div style={{
        width: compact ? 36 : 48,
        height: compact ? 36 : 48,
        borderRadius: 'var(--r-lg)',
        background: 'var(--gray-100)',
        color: 'var(--gray-400)',
        margin: '0 auto',
        marginBottom: compact ? 10 : 14,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        <IconC size={compact ? 18 : 24} color="currentColor" />
      </div>
      <div style={{ fontSize: compact ? 13 : 14, fontWeight: 500, color: 'var(--gray-800)' }}>{title}</div>
      {description && <div style={{ fontSize: 12, marginTop: 4, maxWidth: 360, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.4 }}>{description}</div>}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}
