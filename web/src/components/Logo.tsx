/**
 * Logo EDRA — premium wordmark + icon abstrak.
 * Konsep: stacked squares (warehouse/box) dengan E negative-space kiri atas.
 * Flat vector, 2 variant: icon-only (square) + horizontal (icon + wordmark).
 */

type P = { size?: number; color?: string; variant?: 'mark' | 'wordmark' };

export function Logo({ size = 32, color = '#0d8a60', variant = 'mark' }: P) {
  if (variant === 'wordmark') {
    const h = size;
    const iconW = h;
    const wordW = h * 2.5;
    return (
      <svg width={iconW + wordW + 6} height={h} viewBox={'0 0 ' + (iconW + wordW + 6) + ' ' + h} xmlns="http://www.w3.org/2000/svg" aria-label="EDRA">
        {/* Icon */}
        <LogoMarkRaw x={0} y={0} size={h} color={color} />
        {/* Wordmark EDRA */}
        <text x={iconW + 6} y={h * 0.74} fontFamily="-apple-system, Inter, system-ui, sans-serif" fontSize={h * 0.58} fontWeight="700" fill={color} letterSpacing={-h * 0.012}>EDRA</text>
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" xmlns="http://www.w3.org/2000/svg" aria-label="EDRA">
      <LogoMarkRaw x={0} y={0} size={32} color={color} />
    </svg>
  );
}

/**
 * Icon raw tanpa svg wrapper — dipakai internal oleh wordmark variant.
 * Stacked squares bentuk huruf E (abstrak).
 */
function LogoMarkRaw({ x, y, size, color }: { x: number; y: number; size: number; color: string }) {
  const u = size / 32;
  const g = (v: number) => v * u;
  return (
    <g transform={'translate(' + x + ',' + y + ')'}>
      {/* Background square rounded */}
      <rect x={g(0)} y={g(0)} width={g(32)} height={g(32)} rx={g(7)} fill={color} />
      {/* E — 3 stripes negative space */}
      <rect x={g(8)}  y={g(7)}  width={g(16)} height={g(3.2)} rx={g(1)} fill="#fff" />
      <rect x={g(8)}  y={g(14.4)} width={g(12)} height={g(3.2)} rx={g(1)} fill="#fff" />
      <rect x={g(8)}  y={g(21.8)} width={g(16)} height={g(3.2)} rx={g(1)} fill="#fff" />
    </g>
  );
}

/**
 * Logo + brand lockup (Logo + "EDRA" wordmark + tagline opsional)
 * Dipakai di Login screen, splash, dll.
 */
export function LogoLockup({ tagline, size = 48, color = '#0d8a60' }: { tagline?: string; size?: number; color?: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <Logo size={size} color={color} variant="mark" />
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em', color: 'var(--gray-900)' }}>EDRA</div>
        {tagline && <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>{tagline}</div>}
      </div>
    </div>
  );
}
