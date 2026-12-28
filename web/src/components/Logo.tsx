/**
 * Logo EDRA — official brand (E + bar chart + orbit + star + wordmark + triangle A).
 * Dua variant:
 *   - 'mark'      : icon only (square 256px PNG)
 *   - 'wordmark'  : full logo PNG (bar chart + EDRA + tagline)
 * Untuk consistency, variant mark pakai edra-mark.png (dari icon section logo asli).
 */

type P = {
  size?: number;
  variant?: 'mark' | 'wordmark';
  /** @deprecated color tidak dipakai lagi — logo pakai PNG asli dengan warna fix */
  color?: string;
};

// Base path relative ke base URL (/EDRA/ di prod)
const MARK_SRC  = import.meta.env.BASE_URL + 'edra-mark.png';
const LOGO_SRC  = import.meta.env.BASE_URL + 'edra-logo.png';

export function Logo({ size = 32, variant = 'mark', onDark = false }: P & { onDark?: boolean }) {
  // onDark: invert logo untuk background gelap (hero pane login)
  const filter = onDark ? 'brightness(0) invert(1)' : undefined;
  if (variant === 'wordmark') {
    const h = size;
    const w = Math.round(h * 800 / 536);
    return <img src={LOGO_SRC} alt="EDRA" width={w} height={h} style={{ display: 'block', objectFit: 'contain', filter }} loading="eager" decoding="async" />;
  }
  return <img src={MARK_SRC} alt="EDRA" width={size} height={size} style={{ display: 'block', objectFit: 'contain', filter }} loading="eager" decoding="async" />;
}

/**
 * Logo + wordmark lockup untuk splash / login hero.
 */
export function LogoLockup({ tagline, size = 120 }: { tagline?: string; size?: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
      <Logo size={size} variant="wordmark" />
      {tagline && <div style={{ fontSize: 12, color: 'var(--gray-500)', textAlign: 'center' }}>{tagline}</div>}
    </div>
  );
}
