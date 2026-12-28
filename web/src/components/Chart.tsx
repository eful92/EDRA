export function KPI({ label, value, color = '#0d8a60', note, icon, trend }: { label: string; value: number | string; color?: string; note?: string; icon?: string; trend?: number }) {
  return (
    <div style={{ background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-lg)', padding: 16 }}>
      {icon !== undefined && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
          <div style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: color + '18', color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>{icon || '●'}</div>
          {trend !== undefined && <span style={{ fontSize: 11, fontWeight: 600, color: trend >= 0 ? 'var(--success)' : 'var(--danger)' }}>{trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}%</span>}
        </div>
      )}
      <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, marginTop: 4, letterSpacing: '-0.02em' }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{note}</div>}
    </div>
  );
}

export function Bars({ items, color = '#0d8a60' }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((it) => (
        <div key={it.label} style={{ display: 'grid', gridTemplateColumns: '70px 1fr 40px', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span style={{ color: 'var(--gray-600)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
          <div style={{ height: 6, background: 'var(--gray-100)', borderRadius: 999, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: (it.value / max * 100) + '%', background: color, borderRadius: 999, transition: 'width .3s' }} />
          </div>
          <span style={{ fontWeight: 600, textAlign: 'right' }}>{it.value}</span>
        </div>
      ))}
    </div>
  );
}

export function VBars({ items, color = '#0d8a60', height = 140 }: { items: { label: string; value: number }[]; color?: string; height?: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height, padding: '14px 0 0' }}>
      {items.map((it) => (
        <div key={it.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          <div style={{ width: '100%', background: color, borderRadius: '3px 3px 0 0', height: Math.max(2, (it.value / max) * (height - 30)) + 'px', position: 'relative', opacity: it.value > 0 ? 1 : 0.15 }}>
            {it.value > 0 && <span style={{ position: 'absolute', top: -14, left: '50%', transform: 'translateX(-50%)', fontSize: 9, fontWeight: 600, color: 'var(--gray-700)' }}>{it.value}</span>}
          </div>
          <span style={{ fontSize: 10, color: 'var(--gray-500)' }}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ items, size = 160 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const r = size / 2 - 12; const cx = size / 2; const cy = size / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg width={size} height={size} style={{ flexShrink: 0 }}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="var(--gray-100)" strokeWidth="14" />
        {items.map((it, i) => {
          const dash = (it.value / total) * c;
          const el = <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={it.color} strokeWidth="14" strokeDasharray={dash + ' ' + c} strokeDashoffset={-acc} transform={'rotate(-90 ' + cx + ' ' + cy + ')'} strokeLinecap="butt" />;
          acc += dash;
          return el;
        })}
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="20" fontWeight="600" fill="var(--gray-900)" style={{ letterSpacing: '-0.02em' }}>{total}</text>
        <text x={cx} y={cy + 14} textAnchor="middle" fontSize="10" fill="var(--gray-500)">Total</text>
      </svg>
      <div style={{ flex: 1, minWidth: 140, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it) => (
          <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: it.color, flexShrink: 0 }} />
            <span style={{ flex: 1, color: 'var(--gray-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
            <span style={{ fontWeight: 600 }}>{it.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Sparkline — mini inline line chart tanpa axis.
 * Dipakai di stat tiles untuk trend terbaru.
 */
export function Sparkline({ values, color = '#0d8a60', width = 80, height = 24, fill = true }: { values: number[]; color?: string; width?: number; height?: number; fill?: boolean }) {
  if (!values || values.length === 0) return <svg width={width} height={height} />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const step = width / Math.max(1, values.length - 1);
  const points = values.map((v, i) => [i * step, height - ((v - min) / range) * (height - 4) - 2]);
  const linePath = 'M ' + points.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L ');
  const fillPath = fill ? linePath + ' L ' + width + ',' + height + ' L 0,' + height + ' Z' : '';
  const id = 'spark-' + color.replace(/[^a-z0-9]/gi, '');
  return (
    <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
      {fill && (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.18" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={fillPath} fill={'url(#' + id + ')'} />
        </>
      )}
      <path d={linePath} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="2" fill={color} />
    </svg>
  );
}

/**
 * Progress bar horizontal — untuk approval rate, completion, dll.
 */
export function ProgressBar({ value, max = 100, color = '#0d8a60', height = 6 }: { value: number; max?: number; color?: string; height?: number }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div style={{ height, background: 'var(--gray-100)', borderRadius: 999, overflow: 'hidden' }}>
      <div style={{ height: '100%', width: pct + '%', background: color, borderRadius: 999, transition: 'width .4s cubic-bezier(.4,0,.2,1)' }} />
    </div>
  );
}

/**
 * Line chart dengan axis sederhana. Data point hover label.
 */
export function LineChart({ items, color = '#0d8a60', height = 180, filled = false }: { items: { label: string; value: number }[]; color?: string; height?: number; filled?: boolean }) {
  if (items.length === 0) return <div style={{ height, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-400)', fontSize: 12 }}>Belum ada data</div>;
  const padL = 36, padR = 8, padT = 16, padB = 28;
  const w = 600, h = height;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const values = items.map((i) => i.value);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const range = Math.max(1, max - min);
  const step = items.length > 1 ? innerW / (items.length - 1) : 0;
  const points = items.map((it, i) => [padL + i * step, padT + innerH - ((it.value - min) / range) * innerH] as [number, number]);
  const linePath = 'M ' + points.map((p) => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' L ');
  const fillPath = filled ? linePath + ' L ' + points[points.length - 1][0] + ',' + (padT + innerH) + ' L ' + points[0][0] + ',' + (padT + innerH) + ' Z' : '';
  // Y ticks: 4
  const ticks = Array.from({ length: 5 }, (_, i) => ({
    y: padT + innerH - (i / 4) * innerH,
    val: min + (i / 4) * range
  }));
  const id = 'ln-' + color.replace(/[^a-z0-9]/gi, '');
  return (
    <svg viewBox={'0 0 ' + w + ' ' + h} style={{ width: '100%', height, display: 'block' }} preserveAspectRatio="none">
      {filled && (
        <>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={fillPath} fill={'url(#' + id + ')'} />
        </>
      )}
      {/* Grid lines */}
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={padL} y1={t.y} x2={w - padR} y2={t.y} stroke="var(--gray-100)" strokeWidth="1" />
          <text x={padL - 4} y={t.y + 3} fontSize="9" fill="var(--gray-400)" textAnchor="end">{formatAxis(t.val)}</text>
        </g>
      ))}
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3" fill="#fff" stroke={color} strokeWidth="1.5">
          <title>{items[i].label}: {items[i].value}</title>
        </circle>
      ))}
      {/* X labels — show subset kalau banyak */}
      {items.map((it, i) => {
        const skip = Math.ceil(items.length / 8);
        if (i % skip !== 0 && i !== items.length - 1) return null;
        return <text key={i} x={points[i][0]} y={h - 8} fontSize="9" fill="var(--gray-500)" textAnchor="middle">{String(it.label).slice(0, 10)}</text>;
      })}
    </svg>
  );
}

function formatAxis(n: number): string {
  if (Math.abs(n) >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (Math.abs(n) >= 1e3) return (n / 1e3).toFixed(0) + 'k';
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(1);
}

/**
 * Pie chart (tanpa hole, full fill). Legend di samping.
 */
export function PieChart({ items, size = 160 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const r = size / 2 - 4;
  const cx = size / 2, cy = size / 2;
  let acc = 0;
  const arcs = items.map((it) => {
    const start = acc / total;
    acc += it.value;
    const end = acc / total;
    const a1 = 2 * Math.PI * start - Math.PI / 2;
    const a2 = 2 * Math.PI * end - Math.PI / 2;
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2), y2 = cy + r * Math.sin(a2);
    const large = end - start > 0.5 ? 1 : 0;
    const d = ['M', cx, cy, 'L', x1.toFixed(2), y1.toFixed(2), 'A', r, r, 0, large, 1, x2.toFixed(2), y2.toFixed(2), 'Z'].join(' ');
    return { d, color: it.color, label: it.label, value: it.value };
  });
  return (
    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg width={size} height={size} style={{ flexShrink: 0 }}>
        {arcs.map((a, i) => <path key={i} d={a.d} fill={a.color} stroke="#fff" strokeWidth="1"><title>{a.label}: {a.value}</title></path>)}
      </svg>
      <div style={{ flex: 1, minWidth: 140, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it) => (
          <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: it.color, flexShrink: 0 }} />
            <span style={{ flex: 1, color: 'var(--gray-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
            <span style={{ fontWeight: 600 }}>{it.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
