import { computeWidget, formatNumber, chartPalette, type Widget, type Row } from '../lib/sheetDashboard';
import { Bars, VBars, Donut, LineChart, PieChart } from './Chart';

/**
 * Render satu widget berdasarkan config + rows mentah dari spreadsheet.
 * Pure — tidak fetch apa-apa sendiri.
 */
export default function SheetWidget({ widget, rows }: { widget: Widget; rows: Row[] }) {
  const result = computeWidget(widget, rows);
  const color = widget.color || chartPalette[0];

  return (
    <div className="card" style={{ padding: 14, height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 8 }}>
        <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-700)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{widget.title}</div>
        <span style={{ fontSize: 10, color: 'var(--gray-400)', textTransform: 'uppercase', letterSpacing: 0.4, flexShrink: 0 }}>{widget.type}</span>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {result.kind === 'kpi' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.02em', color }}>{result.formatted}</div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>
              {widget.agg}{widget.metric ? ' · ' + widget.metric : ''}
            </div>
          </div>
        )}

        {result.kind === 'series' && result.items.length === 0 && (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-400)', fontSize: 12 }}>
            Belum ada data
          </div>
        )}

        {result.kind === 'series' && result.items.length > 0 && widget.type === 'bar' && (
          <Bars items={result.items.map((i) => ({ label: i.label, value: i.value }))} color={color} />
        )}
        {result.kind === 'series' && result.items.length > 0 && widget.type === 'vbar' && (
          <VBars items={result.items} color={color} height={180} />
        )}
        {result.kind === 'series' && result.items.length > 0 && widget.type === 'line' && (
          <LineChart items={result.items} color={color} height={180} />
        )}
        {result.kind === 'series' && result.items.length > 0 && widget.type === 'area' && (
          <LineChart items={result.items} color={color} height={180} filled />
        )}
        {result.kind === 'series' && result.items.length > 0 && widget.type === 'pie' && (
          <PieChart items={result.items.map((it, i) => ({ ...it, color: chartPalette[i % chartPalette.length] }))} size={160} />
        )}
        {result.kind === 'series' && result.items.length > 0 && widget.type === 'donut' && (
          <Donut items={result.items.map((it, i) => ({ ...it, color: chartPalette[i % chartPalette.length] }))} size={160} />
        )}

        {result.kind === 'table' && (
          <div style={{ overflow: 'auto', fontSize: 11 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {result.columns.map((c) => (
                    <th key={c} style={{ padding: '6px 8px', textAlign: 'left', borderBottom: 'var(--border)', fontWeight: 600, color: 'var(--gray-600)' }}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r, i) => (
                  <tr key={i}>
                    {result.columns.map((c) => (
                      <td key={c} style={{ padding: '4px 8px', borderBottom: 'var(--border)' }}>{r[c] === null ? '' : String(r[c])}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {result.rows.length === 50 && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 6, textAlign: 'center' }}>Menampilkan 50 baris pertama</div>}
          </div>
        )}
      </div>
    </div>
  );
}

export function widgetSize(w: Widget): { gridColumn: string; minHeight: number } {
  return {
    gridColumn: 'span ' + Math.max(1, Math.min(12, w.w || 4)),
    minHeight: Math.max(1, w.h || 2) * 110
  };
}

export { formatNumber };
