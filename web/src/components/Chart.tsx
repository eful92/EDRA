export function Bars({ items, color = '#1769aa' }: { items: { label: string; value: number }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {items.map((i) => (
        <div key={i.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
          <span style={{ width: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.label}</span>
          <div style={{ flex: 1, background: '#eef3f8', borderRadius: 4 }}>
            <div style={{ height: 14, borderRadius: 4, background: color, width: Math.round(i.value / max * 100) + '%', minWidth: 2 }} />
          </div>
          <b style={{ width: 50, textAlign: 'right' }}>{i.value}</b>
        </div>
      ))}
    </div>
  );
}

export function VBars({ items, color = '#1769aa', height = 120 }: { items: { label: string; value: number }[]; color?: string; height?: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height, borderBottom: '1px solid #e3e9f0', paddingBottom: 4 }}>
        {items.map((i) => (
          <div key={i.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, minWidth: 0 }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: '#45566b' }}>{i.value}</div>
            <div style={{ width: '100%', background: color, borderRadius: '4px 4px 0 0', minHeight: 2, height: Math.round(i.value / max * 100) + '%' }} />
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
        {items.map((i) => (
          <div key={i.label} style={{ flex: 1, textAlign: 'center', fontSize: 10, color: '#5b6b80', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{i.label}</div>
        ))}
      </div>
    </div>
  );
}

export function Donut({ items, size = 110 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  let off = 0;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <svg viewBox="0 0 42 42" width={size} height={size} style={{ flex: 'none' }}>
        <circle cx="21" cy="21" r="15.9" fill="none" stroke="#eef3f8" strokeWidth="6" />
        {items.map((it) => {
          const pct = total ? it.value / total * 100 : 0;
          const dash = pct + ' ' + (100 - pct);
          const soff = (100 - off) % 100 || 0;
          off += pct;
          return <circle key={it.label} cx="21" cy="21" r="15.9" fill="none" stroke={it.color} strokeWidth="6" strokeDasharray={dash} strokeDashoffset={soff} transform="rotate(-90 21 21)" />;
        })}
        <text x="21" y="22" textAnchor="middle" fontSize="7" fontWeight="800" fill="#172536">{total}</text>
      </svg>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {items.map((i) => (
          <div key={i.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 10, height: 10, borderRadius: 5, background: i.color }} />{i.label}
            </span>
            <b>{i.value} · {total ? Math.round(i.value / total * 100) : 0}%</b>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KPI({ label, value, color = '#1769aa', note }: { label: string; value: string | number; color?: string; note?: string }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
      <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color, lineHeight: 1, marginTop: 4 }}>{value}</div>
      {note && <div style={{ fontSize: 11, color: '#5b6b80', marginTop: 2 }}>{note}</div>}
    </div>
  );
}
