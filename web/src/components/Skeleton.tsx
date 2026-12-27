/**
 * Skeleton placeholder — tampil saat data loading.
 * Pakai width/height atau line variant.
 */
export function Skeleton({ width, height = 14, radius = 4 }: { width?: number | string; height?: number; radius?: number }) {
  return (
    <>
      <span style={{
        display: 'inline-block',
        width: width ?? '100%',
        height,
        borderRadius: radius,
        background: 'linear-gradient(90deg, var(--gray-100) 0%, var(--gray-200) 50%, var(--gray-100) 100%)',
        backgroundSize: '200% 100%',
        animation: 'edra-skel 1.3s ease infinite'
      }} />
      <style>{`@keyframes edra-skel{0%{background-position:200% 0}100%{background-position:-200% 0}}`}</style>
    </>
  );
}

/**
 * Baris skeleton — label + value seperti list item.
 */
export function SkeletonRow() {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}>
      <Skeleton width={32} height={32} radius={6} />
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
        <Skeleton width="60%" height={12} />
        <Skeleton width="40%" height={10} />
      </div>
      <Skeleton width={60} height={20} radius={999} />
    </div>
  );
}

/**
 * List of N skeleton rows in a card.
 */
export function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="card" style={{ overflow: 'hidden' }}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} style={{ borderTop: i ? 'var(--border)' : 0 }}>
          <SkeletonRow />
        </div>
      ))}
    </div>
  );
}

/**
 * Card skeleton untuk stat/dashboard tile.
 */
export function SkeletonStat() {
  return (
    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Skeleton width={80} height={10} />
      <Skeleton width={60} height={24} />
      <Skeleton width={120} height={10} />
    </div>
  );
}
