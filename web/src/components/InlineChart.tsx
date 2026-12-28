// Reusable chart renderer — Pareto, Bar, Line, Table, Compare, Number
// Zero chart library dep — pure SVG for smol footprint

import type { DataPoint, ChartType } from '../lib/edraChat';

export default function InlineChart({ type, data, height = 240 }: { type: ChartType; data: DataPoint[]; height?: number }) {
  if (data.length === 0) return <div style={{ padding: 30, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>Tidak ada data.</div>;
  if (type === 'table')   return <TableChart data={data} />;
  if (type === 'number')  return <NumberChart data={data} />;
  if (type === 'line')    return <LineChart data={data} height={height} />;
  if (type === 'pareto')  return <ParetoChart data={data} height={height} />;
  if (type === 'compare') return <CompareChart data={data} height={height} />;
  return <BarChart data={data} height={height} />;
}

const PALETTE_PRIMARY = ['#dc2626', '#ef4444', '#f59e0b', '#d97706', '#9ca3af'];
const PALETTE_SECONDARY = '#d1d5db';

function TableChart({ data }: { data: DataPoint[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const hasCompare = data.some((d) => d.valuePrev !== undefined);
  return (
    <div style={{ background: 'var(--surface)', borderRadius: 10, padding: 10, overflow: 'auto' }}>
      <table style={{ width: '100%', fontSize: 12.5, borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--gray-200)' }}>
            <th style={{ padding: 8, textAlign: 'left', color: 'var(--gray-600)', fontWeight: 600, fontSize: 10.5, letterSpacing: 1 }}>#</th>
            <th style={{ padding: 8, textAlign: 'left', color: 'var(--gray-600)', fontWeight: 600, fontSize: 10.5, letterSpacing: 1 }}>LABEL</th>
            <th style={{ padding: 8, textAlign: 'right', color: 'var(--gray-600)', fontWeight: 600, fontSize: 10.5, letterSpacing: 1 }}>NILAI</th>
            <th style={{ padding: 8, textAlign: 'right', color: 'var(--gray-600)', fontWeight: 600, fontSize: 10.5, letterSpacing: 1 }}>%</th>
            {hasCompare && <th style={{ padding: 8, textAlign: 'right', color: 'var(--gray-600)', fontWeight: 600, fontSize: 10.5, letterSpacing: 1 }}>VS PREV</th>}
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => {
            const pct = total > 0 ? ((d.value / total) * 100).toFixed(1) : '0';
            const change = d.valuePrev !== undefined && d.valuePrev > 0 ? Math.round(((d.value - d.valuePrev) / d.valuePrev) * 100) : null;
            return (
              <tr key={d.label} style={{ borderBottom: '1px solid var(--gray-100)', background: i === 0 ? 'rgba(220,38,38,.04)' : undefined }}>
                <td style={{ padding: '10px 8px', color: 'var(--gray-500)', fontFamily: 'var(--font-mono)', width: 32 }}>{i + 1}</td>
                <td style={{ padding: '10px 8px', fontWeight: 600, color: 'var(--gray-900)' }}>{d.label}</td>
                <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: i === 0 ? '#dc2626' : 'var(--gray-900)' }}>{d.value.toLocaleString('id-ID')}</td>
                <td style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--gray-600)' }}>{pct}%</td>
                {hasCompare && (
                  <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: change === null ? 'var(--gray-400)' : change > 0 ? '#dc2626' : '#15803d' }}>
                    {change === null ? '-' : (change > 0 ? '↑ +' : '↓ ') + Math.abs(change) + '%'}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function NumberChart({ data }: { data: DataPoint[] }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div style={{ padding: '36px 24px', textAlign: 'center' }}>
      <div style={{ fontSize: 52, fontWeight: 800, color: 'var(--gray-900)', letterSpacing: -2, lineHeight: 1 }}>{total.toLocaleString('id-ID')}</div>
      <div style={{ fontSize: 12, color: 'var(--gray-500)', letterSpacing: 1.5, marginTop: 8, textTransform: 'uppercase', fontWeight: 600 }}>Total</div>
    </div>
  );
}

function BarChart({ data, height }: { data: DataPoint[]; height: number }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const w = 900;
  const padL = 50, padR = 30, padT = 20, padB = 50;
  const chartH = height - padT - padB;
  const bw = (w - padL - padR) / data.length - 10;

  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" style={{ overflow: 'visible' }}>
      <line x1={padL} y1={padT} x2={padL} y2={padT + chartH} stroke="#e5e7eb" />
      <line x1={padL} y1={padT + chartH} x2={w - padR} y2={padT + chartH} stroke="#e5e7eb" />
      {data.map((d, i) => {
        const h = (d.value / max) * chartH;
        const x = padL + 10 + i * ((w - padL - padR) / data.length);
        const y = padT + chartH - h;
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={h} fill="url(#bg1)" rx={3} />
            <text x={x + bw / 2} y={y - 6} fontSize="11" fill="#111" fontWeight="700" textAnchor="middle">{d.value}</text>
            <text x={x + bw / 2} y={padT + chartH + 18} fontSize="10" fill="#4b5563" textAnchor="middle">{truncate(d.label, 14)}</text>
          </g>
        );
      })}
      <defs><linearGradient id="bg1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b82f6"/><stop offset="1" stopColor="#1e40af"/></linearGradient></defs>
    </svg>
  );
}

function LineChart({ data, height }: { data: DataPoint[]; height: number }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  const min = Math.min(...data.map((d) => d.value), 0);
  const w = 900;
  const padL = 50, padR = 30, padT = 20, padB = 50;
  const chartH = height - padT - padB;
  const chartW = w - padL - padR;
  const stepX = data.length > 1 ? chartW / (data.length - 1) : chartW;

  const pts = data.map((d, i) => {
    const x = padL + i * stepX;
    const y = padT + chartH - ((d.value - min) / (max - min || 1)) * chartH;
    return `${x},${y}`;
  }).join(' ');

  // Area fill
  const areaPath = `M ${padL},${padT + chartH} L ${pts.replace(/,/g, ' ').replace(/ /g, ' L ').replace(/ L$/, '')} L ${padL + (data.length - 1) * stepX},${padT + chartH} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" style={{ overflow: 'visible' }}>
      <line x1={padL} y1={padT} x2={padL} y2={padT + chartH} stroke="#e5e7eb" />
      <line x1={padL} y1={padT + chartH} x2={w - padR} y2={padT + chartH} stroke="#e5e7eb" />
      <path d={areaPath} fill="url(#la1)" />
      <polyline points={pts} fill="none" stroke="#3b82f6" strokeWidth="2.5" />
      {data.map((d, i) => {
        const x = padL + i * stepX;
        const y = padT + chartH - ((d.value - min) / (max - min || 1)) * chartH;
        return (
          <g key={i}>
            <circle cx={x} cy={y} r="4" fill="#3b82f6" />
            <text x={x} y={y - 10} fontSize="10.5" fill="#111" fontWeight="700" textAnchor="middle">{d.value}</text>
            <text x={x} y={padT + chartH + 18} fontSize="10" fill="#4b5563" textAnchor="middle">{truncate(d.label, 10)}</text>
          </g>
        );
      })}
      <defs><linearGradient id="la1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3b82f6" stopOpacity="0.3"/><stop offset="1" stopColor="#3b82f6" stopOpacity="0"/></linearGradient></defs>
    </svg>
  );
}

function ParetoChart({ data, height }: { data: DataPoint[]; height: number }) {
  // Pareto = bars (descending) + cumulative line
  const total = data.reduce((a, d) => a + d.value, 0);
  const max = Math.max(...data.map((d) => d.value), 1);
  const w = 900;
  const padL = 50, padR = 50, padT = 24, padB = 50;
  const chartH = height - padT - padB;
  const chartW = w - padL - padR;
  const bw = chartW / data.length - 10;

  let cum = 0;
  const cumPoints: { x: number; y: number; pct: number }[] = data.map((d, i) => {
    cum += d.value;
    const pct = total > 0 ? cum / total : 0;
    const x = padL + 10 + i * (chartW / data.length) + bw / 2;
    const y = padT + chartH - pct * chartH;
    return { x, y, pct };
  });

  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" style={{ overflow: 'visible' }}>
      {/* Grid */}
      <line x1={padL} y1={padT + chartH * 0.2} x2={w - padR} y2={padT + chartH * 0.2} stroke="#f3f4f6" strokeDasharray="3,3" />
      <line x1={padL} y1={padT + chartH * 0.5} x2={w - padR} y2={padT + chartH * 0.5} stroke="#f3f4f6" strokeDasharray="3,3" />
      <line x1={padL} y1={padT + chartH * 0.8} x2={w - padR} y2={padT + chartH * 0.8} stroke="#f3f4f6" strokeDasharray="3,3" />
      {/* 80% reference */}
      <line x1={padL} y1={padT + chartH * 0.2} x2={w - padR} y2={padT + chartH * 0.2} stroke="#f59e0b" strokeDasharray="6,4" strokeWidth="1.5" opacity="0.7" />
      <text x={w - padR + 4} y={padT + chartH * 0.2 + 4} fontSize="10" fill="#b45309" fontWeight="700">80%</text>
      {/* Axes */}
      <line x1={padL} y1={padT} x2={padL} y2={padT + chartH} stroke="#e5e7eb" />
      <line x1={w - padR} y1={padT} x2={w - padR} y2={padT + chartH} stroke="#e5e7eb" />
      <line x1={padL} y1={padT + chartH} x2={w - padR} y2={padT + chartH} stroke="#e5e7eb" />
      {/* Y-left labels */}
      <text x={padL - 8} y={padT + 4} fontSize="9" fill="#9ca3af" textAnchor="end">{Math.ceil(max)}</text>
      <text x={padL - 8} y={padT + chartH / 2 + 4} fontSize="9" fill="#9ca3af" textAnchor="end">{Math.ceil(max / 2)}</text>
      <text x={padL - 8} y={padT + chartH + 4} fontSize="9" fill="#9ca3af" textAnchor="end">0</text>
      {/* Y-right % */}
      <text x={w - padR + 8} y={padT + 4} fontSize="9" fill="#9ca3af">100%</text>
      <text x={w - padR + 8} y={padT + chartH / 2 + 4} fontSize="9" fill="#9ca3af">50%</text>
      <text x={w - padR + 8} y={padT + chartH + 4} fontSize="9" fill="#9ca3af">0%</text>

      {/* Bars */}
      {data.map((d, i) => {
        const h = (d.value / max) * chartH;
        const x = padL + 10 + i * (chartW / data.length);
        const y = padT + chartH - h;
        const color = i < 3 ? PALETTE_PRIMARY[0] : i < 5 ? PALETTE_PRIMARY[2] : PALETTE_PRIMARY[4];
        return (
          <g key={i}>
            <rect x={x} y={y} width={bw} height={h} fill={color} rx={3} />
            <text x={x + bw / 2} y={y - 5} fontSize="11" fill="#111" fontWeight="700" textAnchor="middle">{d.value}</text>
            <text x={x + bw / 2} y={padT + chartH + 18} fontSize="10" fill="#4b5563" textAnchor="middle">{truncate(d.label, 12)}</text>
          </g>
        );
      })}
      {/* Cumulative line */}
      <polyline points={cumPoints.map((p) => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#dc2626" strokeWidth="2.5" />
      {cumPoints.map((p, i) => (
        <g key={'c' + i}>
          <circle cx={p.x} cy={p.y} r="4" fill="#dc2626" />
          <text x={p.x} y={p.y - 10} fontSize="10" fill="#dc2626" fontWeight="700" textAnchor="middle">{Math.round(p.pct * 100)}%</text>
        </g>
      ))}
    </svg>
  );
}

function CompareChart({ data, height }: { data: DataPoint[]; height: number }) {
  // Side-by-side: current (color) vs previous (gray)
  const max = Math.max(...data.flatMap((d) => [d.value, d.valuePrev || 0]), 1);
  const w = 900;
  const padL = 50, padR = 30, padT = 24, padB = 50;
  const chartH = height - padT - padB;
  const slot = (w - padL - padR) / data.length;
  const bw = slot / 2 - 4;

  return (
    <svg viewBox={`0 0 ${w} ${height}`} width="100%" style={{ overflow: 'visible' }}>
      <line x1={padL} y1={padT} x2={padL} y2={padT + chartH} stroke="#e5e7eb" />
      <line x1={padL} y1={padT + chartH} x2={w - padR} y2={padT + chartH} stroke="#e5e7eb" />
      {/* Legend */}
      <rect x={padL} y={6} width={10} height={10} fill="#dc2626" />
      <text x={padL + 16} y={15} fontSize="10" fill="#4b5563">Sekarang</text>
      <rect x={padL + 90} y={6} width={10} height={10} fill={PALETTE_SECONDARY} />
      <text x={padL + 106} y={15} fontSize="10" fill="#4b5563">Sebelumnya</text>

      {data.map((d, i) => {
        const h1 = (d.value / max) * chartH;
        const h2 = ((d.valuePrev || 0) / max) * chartH;
        const x = padL + i * slot + 4;
        return (
          <g key={i}>
            <rect x={x} y={padT + chartH - h1} width={bw} height={h1} fill="#dc2626" rx={3} />
            <text x={x + bw / 2} y={padT + chartH - h1 - 5} fontSize="10" fill="#111" fontWeight="700" textAnchor="middle">{d.value}</text>
            <rect x={x + bw + 4} y={padT + chartH - h2} width={bw} height={h2} fill={PALETTE_SECONDARY} rx={3} />
            <text x={x + bw * 1.5 + 4} y={padT + chartH - h2 - 5} fontSize="10" fill="#6b7280" fontWeight="600" textAnchor="middle">{d.valuePrev || 0}</text>
            <text x={x + bw + 2} y={padT + chartH + 18} fontSize="10" fill="#4b5563" textAnchor="middle">{truncate(d.label, 12)}</text>
          </g>
        );
      })}
    </svg>
  );
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}
