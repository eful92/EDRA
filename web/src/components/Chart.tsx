export function KPI({ label, value, color = '#0d9488', note, icon, trend }: { label: string; value: number | string; color?: string; note?: string; icon?: string; trend?: number }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 18 }}>
      {icon !== undefined && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
          <div style={{ width: 42, height: 42, borderRadius: 12, background: color + '18', color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 700 }}>{icon || '●'}</div>
          {trend !== undefined && <span style={{ fontSize: 11, fontWeight: 700, color: trend >= 0 ? '#0d8a60' : '#ef4444' }}>{trend >= 0 ? '▲' : '▼'} {Math.abs(trend)}%</span>}
        </div>
      )}
      <div style={{ fontSize: 12, color: '#64748b', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, marginTop: 4, color: '#1a2847' }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>{note}</div>}
    </div>
  );
}

export function Bars({ items, color = '#0d9488' }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {items.map((it) => (
        <div key={it.label} style={{ display: 'grid', gridTemplateColumns: '60px 1fr 50px', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span style={{ color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.label}</span>
          <div style={{ height: 10, background: '#f1f5f9', borderRadius: 5, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: (it.value / max * 100) + '%', background: color, borderRadius: 5, transition: 'width .3s' }} />
          </div>
          <span style={{ fontWeight: 700, textAlign: 'right', color: '#1a2847' }}>{it.value}</span>
        </div>
      ))}
    </div>
  );
}

export function VBars({ items, color = '#0d9488', height = 140 }: { items: { label: string; value: number }[]; color?: string; height?: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height, padding: '10px 0' }}>
      {items.map((it) => (
        <div key={it.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, height: '100%', justifyContent: 'flex-end' }}>
          <div style={{ width: '100%', background: color, borderRadius: '4px 4px 0 0', height: Math.max(2, (it.value / max) * (height - 30)) + 'px', position: 'relative' }}>
            {it.value > 0 && <span style={{ position: 'absolute', top: -16, left: '50%', transform: 'translateX(-50%)', fontSize: 10, fontWeight: 700, color: '#1a2847' }}>{it.value}</span>}
          </div>
          <span style={{ fontSize: 10, color: '#64748b' }}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Donut({ items, size = 160 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const r = size / 2 - 14; const cx = size / 2; const cy = size / 2;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
      <svg width={size} height={size}>
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth="18" />
        {items.map((it, i) => {
          const dash = (it.value / total) * c;
          const el = <circle key={i} cx={cx} cy={cy} r={r} fill="none" stroke={it.color} strokeWidth="18" strokeDasharray={dash + ' ' + c} strokeDashoffset={-acc} transform={'rotate(-90 ' + cx + ' ' + cy + ')'} />;
          acc += dash;
          return el;
        })}
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="22" fontWeight="800" fill="#1a2847">{total}</text>
        <text x={cx} y={cy + 16} textAnchor="middle" fontSize="10" fill="#64748b">Total</text>
      </svg>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((it) => (
          <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: it.color }} />
            <span style={{ flex: 1, color: '#1a2847' }}>{it.label}</span>
            <span style={{ fontWeight: 700, color: '#1a2847' }}>{it.value}</span>
            <span style={{ color: '#64748b', fontSize: 11, minWidth: 40, textAlign: 'right' }}>({total ? Math.round(it.value / total * 100) : 0}%)</span>
          </div>
        ))}
      </div>
    </div>
  );
}
