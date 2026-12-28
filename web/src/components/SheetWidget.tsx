import { useEffect, useState } from 'react';
import { computeWidget, formatNumber, chartPalette, type Widget, type Row } from '../lib/sheetDashboard';
import { Bars, VBars, Donut, LineChart, PieChart } from './Chart';
import { Icon } from './Icon';

function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth < breakpoint);
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [breakpoint]);
  return isMobile;
}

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

        {result.kind === 'matrix' && <MatrixRender result={result} title={widget.title} />}
      </div>
    </div>
  );
}

function MatrixRender({ result, title }: { result: Extract<ReturnType<typeof computeWidget>, { kind: 'matrix' }>; title?: string }) {
  const metaKeys = Object.keys(result.rows[0]?.meta || {}).filter((k) => k !== result.rowLabelKey && !result.valueKeys.includes(k) && k.toLowerCase() !== 'total');
  const target = result.target;
  const isMobile = useIsMobile(640);
  function cellColor(v: number | null): { bg: string; fg: string } {
    if (v === null) return { bg: '#fff', fg: 'var(--gray-400)' };
    if (v === 0) return { bg: '#fdecec', fg: '#991b1b' };
    if (target !== undefined) {
      if (v >= target) return { bg: '#dcfce7', fg: '#166534' };
      if (v >= target * 0.5) return { bg: '#fef3c7', fg: '#92400e' };
      return { bg: '#fee2e2', fg: '#991b1b' };
    }
    const ratio = v / Math.max(1, result.max);
    if (ratio >= 0.75) return { bg: '#86efac', fg: '#14532d' };
    if (ratio >= 0.5)  return { bg: '#bbf7d0', fg: '#166534' };
    if (ratio >= 0.25) return { bg: '#fde68a', fg: '#92400e' };
    return { bg: '#fecaca', fg: '#991b1b' };
  }

  function exportCsv() {
    const esc = (s: string | number | null) => s === null || s === undefined ? '' : /[,"\n]/.test(String(s)) ? '"' + String(s).replace(/"/g, '""') + '"' : String(s);
    const header = [result.rowLabelKey, ...metaKeys, ...result.valueKeys, 'TOTAL'];
    const lines = [header.map(esc).join(',')];
    result.rows.forEach((r) => {
      const row = [r.label, ...metaKeys.map((k) => r.meta[k] ?? ''), ...r.values.map((v) => v ?? 0), r.total];
      lines.push(row.map(esc).join(','));
    });
    const totalRow = ['TOTAL', ...metaKeys.map(() => ''), ...result.columnTotals, result.grandTotal];
    lines.push(totalRow.map(esc).join(','));
    const blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (title || 'matrix') + '-' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  }

  // Mobile fallback: card list per karyawan (bulan dalam grid 4×3)
  if (isMobile) {
    return (
      <div style={{ overflow: 'auto', fontSize: 11, position: 'relative' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div style={{ fontSize: 10, color: 'var(--gray-500)' }}>{result.rows.length} karyawan · total <b style={{ color: 'var(--warm-text)' }}>{result.grandTotal}</b></div>
          <button type="button" onClick={exportCsv} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>
            <Icon.Download size={10} /> CSV
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {result.rows.map((r, i) => (
            <div key={i} style={{ border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, background: 'var(--surface)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{r.label}</div>
                  {metaKeys.length > 0 && (
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 1 }}>
                      {metaKeys.map((k) => r.meta[k]).filter(Boolean).join(' · ')}
                    </div>
                  )}
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--warm-text)', fontVariantNumeric: 'tabular-nums', paddingLeft: 10 }}>{r.total}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 3 }}>
                {r.values.map((v, j) => {
                  const c = cellColor(v);
                  return (
                    <div key={j} style={{ background: c.bg, color: c.fg, borderRadius: 3, padding: '4px 2px', textAlign: 'center', fontSize: 10, fontVariantNumeric: 'tabular-nums' }}>
                      <div style={{ fontSize: 8, opacity: 0.7, textTransform: 'uppercase' }}>{result.valueKeys[j].slice(0, 3)}</div>
                      <div style={{ fontWeight: 600, marginTop: 1 }}>{v === null ? '—' : v}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {target !== undefined && (
          <div style={{ display: 'flex', gap: 8, marginTop: 10, fontSize: 9, color: 'var(--gray-500)', flexWrap: 'wrap' }}>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#dcfce7', borderRadius: 2, marginRight: 3 }} />≥ {target}</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#fef3c7', borderRadius: 2, marginRight: 3 }} />½ target</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#fee2e2', borderRadius: 2, marginRight: 3 }} />&lt; ½</span>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, background: '#fdecec', borderRadius: 2, marginRight: 3 }} />0</span>
          </div>
        )}
      </div>
    );
  }

  // Desktop: table full matrix dengan sticky column
  return (
    <div style={{ overflow: 'auto', fontSize: 11, position: 'relative' }}>
      <button
        type="button"
        onClick={exportCsv}
        className="btn"
        title="Export ke CSV (bisa dibuka di Excel)"
        style={{ position: 'absolute', top: 0, right: 0, height: 22, padding: '0 8px', fontSize: 10, zIndex: 2, background: 'var(--surface)' }}
      >
        <Icon.Download size={10} /> CSV
      </button>
      <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: Math.max(600, 120 + metaKeys.length * 60 + result.valueKeys.length * 42 + 60) }}>
        <thead>
          <tr style={{ background: 'var(--gray-900)', color: '#fff' }}>
            <th style={{ padding: '6px 10px', textAlign: 'left', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, position: 'sticky', left: 0, background: 'var(--gray-900)', zIndex: 1, minWidth: 120 }}>{result.rowLabelKey}</th>
            {metaKeys.map((k) => (
              <th key={k} style={{ padding: '6px 8px', textAlign: 'left', fontSize: 10, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k}</th>
            ))}
            {result.valueKeys.map((k) => (
              <th key={k} style={{ padding: '6px 4px', textAlign: 'center', fontSize: 10, fontWeight: 600, letterSpacing: 0.4, minWidth: 38 }}>{k.slice(0, 3).toUpperCase()}</th>
            ))}
            <th style={{ padding: '6px 8px', textAlign: 'center', fontSize: 10, fontWeight: 600, letterSpacing: 0.4, background: 'var(--warm)' }}>TOTAL</th>
          </tr>
        </thead>
        <tbody>
          {result.rows.map((r, i) => (
            <tr key={i} style={{ borderBottom: 'var(--border)' }}>
              <td style={{ padding: '5px 10px', fontWeight: 500, color: 'var(--gray-900)', position: 'sticky', left: 0, background: 'var(--surface)', zIndex: 1 }}>{r.label}</td>
              {metaKeys.map((k) => (
                <td key={k} style={{ padding: '5px 8px', color: 'var(--gray-700)', whiteSpace: 'nowrap' }}>{r.meta[k] === null ? '' : String(r.meta[k])}</td>
              ))}
              {r.values.map((v, j) => {
                const c = cellColor(v);
                return <td key={j} style={{ padding: '5px 4px', textAlign: 'center', background: c.bg, color: c.fg, fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>{v === null ? '' : v}</td>;
              })}
              <td style={{ padding: '5px 8px', textAlign: 'center', background: 'var(--warm-soft)', color: 'var(--warm-text)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{r.total}</td>
            </tr>
          ))}
          <tr style={{ background: 'var(--gray-50)', borderTop: '2px solid var(--gray-300)', fontWeight: 600 }}>
            <td style={{ padding: '6px 10px', color: 'var(--gray-600)', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.4, position: 'sticky', left: 0, background: 'var(--gray-50)', zIndex: 1 }}>Total</td>
            {metaKeys.map((k) => <td key={k} />)}
            {result.columnTotals.map((t, j) => <td key={j} style={{ padding: '6px 4px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{t}</td>)}
            <td style={{ padding: '6px 8px', textAlign: 'center', background: 'var(--warm)', color: '#fff', fontVariantNumeric: 'tabular-nums' }}>{result.grandTotal}</td>
          </tr>
        </tbody>
      </table>
      {target !== undefined && (
        <div style={{ display: 'flex', gap: 12, marginTop: 8, fontSize: 10, color: 'var(--gray-500)', flexWrap: 'wrap' }}>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#dcfce7', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />≥ target ({target})</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fef3c7', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />½-target</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fee2e2', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />&lt; ½-target</span>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fdecec', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />0</span>
        </div>
      )}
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
