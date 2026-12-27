import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { extractSheetsIdFromUrl, validateSpreadsheet, fetchSheetGrid, type SheetGrid } from '../lib/gsheets';
import { toast } from '../lib/toast';
import type { Widget, ChartType, Aggregation } from '../lib/sheetDashboard';
import { chartPalette, chartTypeLabel } from '../lib/sheetDashboard';
import SheetWidget, { widgetSize } from '../components/SheetWidget';

type Step = 1 | 2 | 3;

const CHART_TYPES: ChartType[] = ['kpi', 'bar', 'vbar', 'line', 'area', 'pie', 'donut', 'table', 'matrix'];
const AGGS: { value: Aggregation; label: string }[] = [
  { value: 'count', label: 'Count' },
  { value: 'sum', label: 'Sum' },
  { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Min' },
  { value: 'max', label: 'Max' },
  { value: 'distinct', label: 'Distinct' },
];

export default function SheetDashboardNew() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState<Step>(1);

  // Step 1: source
  const [url, setUrl] = useState('');
  const [tab, setTab] = useState('Sheet1');
  const [name, setName] = useState('');
  const [validating, setValidating] = useState(false);
  const [sheetId, setSheetId] = useState('');

  // Step 2: data loaded
  const [grid, setGrid] = useState<SheetGrid | null>(null);
  const [loadingGrid, setLoadingGrid] = useState(false);

  // Step 3: widgets
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [saving, setSaving] = useState(false);

  async function validateAndNext() {
    const id = extractSheetsIdFromUrl(url);
    if (!id) { toast.error('URL Google Sheets tidak valid'); return; }
    if (!name.trim() || name.trim().length < 2) { toast.error('Beri nama dashboard (min 2 karakter)'); return; }
    setValidating(true);
    const r = await validateSpreadsheet(id, tab);
    setValidating(false);
    if (!r.ok) { toast.error('Validasi gagal: ' + r.error); return; }
    toast.success(r.rowCount + ' baris × ' + r.columnCount + ' kolom ditemukan.');
    setSheetId(id);
    setStep(2);
  }

  async function loadGrid() {
    setLoadingGrid(true);
    try {
      const g = await fetchSheetGrid(sheetId, tab, 5000);
      setGrid(g);
      // Auto-suggest 1 KPI (count all) + 1 bar grouped by first string column
      if (widgets.length === 0 && g.columns.length) {
        const firstStr = g.columns.find((c) => c.type === 'string');
        const firstNum = g.columns.find((c) => c.type === 'number');
        const w1: Widget = { id: 'w1', type: 'kpi', title: 'Total Baris', agg: 'count', filters: [], w: 3, h: 1, color: chartPalette[0] };
        setWidgets(firstStr ? [
          w1,
          { id: 'w2', type: 'bar', title: 'Distribusi ' + firstStr.label, dimension: firstStr.id, agg: firstNum ? 'sum' : 'count', metric: firstNum?.id, filters: [], w: 6, h: 2, color: chartPalette[1], topN: 10 }
        ] : [w1]);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoadingGrid(false);
    }
  }

  function addWidget() {
    if (!grid) return;
    const firstStr = grid.columns.find((c) => c.type === 'string');
    const next: Widget = {
      id: 'w' + (widgets.length + 1) + '-' + Date.now(),
      type: 'bar',
      title: 'Widget baru',
      dimension: firstStr?.id,
      agg: 'count',
      filters: [],
      w: 4, h: 2,
      color: chartPalette[widgets.length % chartPalette.length],
      topN: 10
    };
    setWidgets([...widgets, next]);
  }

  /**
   * Preset: Monitoring Karyawan × Bulan (seperti Individual Improvement / Safety Tag)
   * Deteksi: kolom nama + kolom bulan (JAN..DES) + opsional kolom bagian/regu.
   * Generate: 1 Matrix heatmap + 3 KPI (grand total, rata-rata per karyawan, top month).
   */
  function presetMonitoringKaryawan() {
    if (!grid) return;
    const monthNames = ['JANUARI','FEBRUARI','MARET','APRIL','MEI','JUNI','JULI','AGUSTUS','SEPTEMBER','OKTOBER','NOVEMBER','DESEMBER'];
    const nameCol = grid.columns.find((c) => /nama|name/i.test(c.label))?.label || grid.columns.find((c) => c.type === 'string')?.label || 'Nama';
    const nikCol = grid.columns.find((c) => /^nik$/i.test(c.label))?.label;
    const hidden: string[] = nikCol ? [nikCol] : [];
    const totalCol = grid.columns.find((c) => /^total$/i.test(c.label))?.label;
    if (totalCol) hidden.push(totalCol);
    const matrixWidget: Widget = {
      id: 'matrix-' + Date.now(),
      type: 'matrix',
      title: 'Monitoring per karyawan × bulan',
      rowLabel: nameCol,
      agg: 'sum',
      filters: [],
      w: 12, h: 4,
      hideColumns: hidden,
      target: 1,
      color: chartPalette[0],
    };
    // KPI: total semua bulan (sum)
    const anyMonth = grid.columns.find((c) => monthNames.includes(c.label.toUpperCase()));
    const kpis: Widget[] = anyMonth ? [
      { id: 'k1-' + Date.now(), type: 'kpi', title: 'Grand total', agg: 'sum', metric: anyMonth.label, filters: [], w: 3, h: 1, color: chartPalette[0] },
      { id: 'k2-' + Date.now()+1, type: 'kpi', title: 'Rata-rata/karyawan', agg: 'avg', metric: anyMonth.label, filters: [], w: 3, h: 1, color: chartPalette[1] },
      { id: 'k3-' + Date.now()+2, type: 'kpi', title: 'Jumlah karyawan', agg: 'count', metric: nameCol, filters: [], w: 3, h: 1, color: chartPalette[2] },
      { id: 'k4-' + Date.now()+3, type: 'kpi', title: 'Nilai tertinggi', agg: 'max', metric: anyMonth.label, filters: [], w: 3, h: 1, color: chartPalette[3] },
    ] : [];
    setWidgets([...kpis, matrixWidget]);
    toast.success('Preset Monitoring Karyawan diterapkan. NIK otomatis disembunyikan.');
  }

  function updateWidget(id: string, patch: Partial<Widget>) {
    setWidgets(widgets.map((w) => w.id === id ? { ...w, ...patch } : w));
  }
  function removeWidget(id: string) {
    setWidgets(widgets.filter((w) => w.id !== id));
  }

  async function save() {
    if (!user) return;
    if (widgets.length === 0) { toast.error('Tambahkan minimal 1 widget'); return; }
    setSaving(true);
    const { data, error } = await supabase.from('sheet_dashboards').insert({
      owner_id: user.id,
      name: name.trim(),
      source_url: url,
      source_sheet_id: sheetId,
      source_tab: tab,
      config_json: { version: 1, widgets },
      sync_minutes: 15,
      last_synced_at: new Date().toISOString(),
    }).select('id').single();
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Dashboard tersimpan.');
    nav('/spv/sheets/' + (data as { id: string }).id);
  }

  return (
    <Shell>
      <div style={{ maxWidth: step === 3 ? 1200 : 820, margin: '0 auto' }}>
        <div style={{ marginBottom: 16 }}>
          <h1>Dashboard Baru</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Dari Google Sheets → dashboard interaktif dalam 3 langkah.</div>
        </div>

        {/* Steps */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
          {[1, 2, 3].map((n, i) => (
            <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 6, flex: i < 2 ? 0 : 'none' }}>
              <span style={{ width: 20, height: 20, borderRadius: 999, background: step >= (n as Step) ? 'var(--accent)' : 'var(--gray-200)', color: '#fff', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{n}</span>
              <span style={{ fontSize: 12, fontWeight: step === n ? 600 : 400, color: step >= n ? 'var(--gray-900)' : 'var(--gray-500)' }}>
                {n === 1 ? 'Sumber data' : n === 2 ? 'Pilih data' : 'Widget & layout'}
              </span>
              {i < 2 && <div style={{ width: 24, height: 1, background: 'var(--gray-200)', marginLeft: 6 }} />}
            </div>
          ))}
        </div>

        {step === 1 && (
          <div className="card" style={{ padding: 20, maxWidth: 560, margin: '0 auto' }}>
            <h2 style={{ marginBottom: 12 }}>Hubungkan Google Sheets</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Nama dashboard *</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="mis. Monitoring Solar Bulanan" />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>URL Google Sheets *</span>
                <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/..." style={{ fontFamily: 'var(--font-mono)' }} />
                <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Sheet harus di-share sebagai <b>Anyone with the link → Viewer</b>.</span>
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Nama tab (sheet)</span>
                <input className="input" value={tab} onChange={(e) => setTab(e.target.value)} placeholder="Sheet1  atau  Sheet1!A3:Q15" style={{ fontFamily: 'var(--font-mono)' }} />
                <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Cek di bawah layar Google Sheets. Bisa juga <b>nama!range</b> seperti <code style={{ background: 'var(--gray-100)', padding: '1px 4px', borderRadius: 3, fontFamily: 'var(--font-mono)' }}>Sheet1!A3:Q15</code> untuk ambil area tertentu.</span>
              </label>

              {/* Hint untuk multi-section sheet */}
              <div style={{ padding: 10, background: 'var(--warm-soft)', border: '1px solid rgba(245,166,35,.25)', borderRadius: 'var(--r-md)', fontSize: 11, color: 'var(--gray-700)', display: 'flex', gap: 8 }}>
                <Icon.Alert size={14} color="var(--warm-text)" />
                <div style={{ flex: 1, lineHeight: 1.5 }}>
                  <b style={{ color: 'var(--warm-text)' }}>Sheet-mu punya banyak section?</b> (mis. INDIVIDUAL IMPROVEMENT + SAFETY TAG di satu tab) → buat 1 dashboard per section, pakai <b>range</b> untuk pisah:
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: 10, marginTop: 4, color: 'var(--gray-600)' }}>
                    • Section 1: <b>Sheet1!A2:Q16</b><br />
                    • Section 2: <b>Sheet1!A18:Q32</b><br />
                    • Section 3: <b>Sheet1!A34:Q48</b>
                  </div>
                </div>
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
              <button type="button" onClick={() => nav('/spv/sheets')} className="btn">Batal</button>
              <button type="button" onClick={validateAndNext} disabled={validating} className="btn btn-primary" style={{ flex: 1 }}>
                {validating ? 'Memvalidasi...' : 'Lanjut'}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="card" style={{ padding: 20, maxWidth: 820, margin: '0 auto' }}>
            <h2 style={{ marginBottom: 12 }}>Ambil & lihat data</h2>
            <div style={{ fontSize: 13, color: 'var(--gray-600)', marginBottom: 14 }}>
              Sheet divalidasi. Klik "Ambil Data" untuk fetch isi dan auto-suggest widget awal.
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', padding: 12, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)', fontSize: 12 }}>
              <Icon.Check size={14} color="var(--success)" />
              <div style={{ flex: 1 }}><b>{name}</b> · tab <b>{tab}</b></div>
              <a href={url} target="_blank" rel="noopener" className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }}>Buka</a>
            </div>
            {grid && (
              <div style={{ marginTop: 14 }}>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 6 }}>Kolom ditemukan ({grid.columns.length})</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {grid.columns.map((c) => (
                    <span key={c.id} className="badge" style={{ height: 24, padding: '0 10px' }}>
                      {c.label} <span style={{ color: 'var(--gray-500)', marginLeft: 4 }}>{c.type}</span>
                    </span>
                  ))}
                </div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 10 }}>{grid.rowCount} baris · {widgets.length} widget auto-dibuat</div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 18 }}>
              <button type="button" onClick={() => setStep(1)} className="btn">Kembali</button>
              {!grid ? (
                <button type="button" onClick={loadGrid} disabled={loadingGrid} className="btn btn-primary" style={{ flex: 1 }}>
                  {loadingGrid ? 'Mengambil data...' : 'Ambil Data'}
                </button>
              ) : (
                <button type="button" onClick={() => setStep(3)} className="btn btn-primary" style={{ flex: 1 }}>
                  Lanjut ke widget
                </button>
              )}
            </div>
          </div>
        )}

        {step === 3 && grid && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2>Widget & Live Preview</h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setStep(2)} className="btn">Kembali</button>
                <button type="button" onClick={presetMonitoringKaryawan} className="btn" title="Buat matrix karyawan × 12 bulan + KPI ringkas, NIK auto-hidden" style={{ background: 'var(--warm-soft)', color: 'var(--warm-text)', borderColor: 'var(--warm)' }}>
                  <Icon.Users size={12} color="currentColor" /> Preset Monitoring Karyawan
                </button>
                <button type="button" onClick={addWidget} className="btn"><Icon.Plus size={12} /> Widget</button>
                <button type="button" onClick={save} disabled={saving} className="btn btn-primary">
                  {saving ? 'Menyimpan...' : <><Icon.Save size={12} color="#fff" /> Simpan Dashboard</>}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 14 }}>
              {/* Editor panel */}
              <div className="card scroll-y" style={{ padding: 12, maxHeight: '75vh' }}>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 }}>Widget ({widgets.length})</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {widgets.map((w) => <WidgetEditor key={w.id} widget={w} columns={grid.columns} onChange={(p) => updateWidget(w.id, p)} onRemove={() => removeWidget(w.id)} />)}
                  {widgets.length === 0 && (
                    <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>
                      Belum ada widget. Klik <b>+ Widget</b>.
                    </div>
                  )}
                </div>
              </div>

              {/* Live preview grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 10, alignContent: 'start' }}>
                {widgets.map((w) => (
                  <div key={w.id} style={widgetSize(w)}>
                    <SheetWidget widget={w} rows={grid.rows} />
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}

function WidgetEditor({ widget, columns, onChange, onRemove }: {
  widget: Widget;
  columns: SheetGrid['columns'];
  onChange: (patch: Partial<Widget>) => void;
  onRemove: () => void;
}) {
  return (
    <div style={{ border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, background: 'var(--gray-50)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 8 }}>
        <input value={widget.title} onChange={(e) => onChange({ title: e.target.value })} className="input" style={{ height: 28, fontSize: 12, flex: 1 }} placeholder="Judul widget" />
        <button type="button" onClick={onRemove} className="edra-icon-btn" style={{ width: 24, height: 24, background: 'transparent', border: 0, color: 'var(--danger)', cursor: 'pointer' }} title="Hapus">
          <Icon.Trash size={12} color="currentColor" />
        </button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <label style={{ fontSize: 11, color: 'var(--gray-600)' }}>
          Tipe
          <select value={widget.type} onChange={(e) => onChange({ type: e.target.value as ChartType })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
            {CHART_TYPES.map((t) => <option key={t} value={t}>{chartTypeLabel(t)}</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11, color: 'var(--gray-600)' }}>
          Agregasi
          <select value={widget.agg} onChange={(e) => onChange({ agg: e.target.value as Aggregation })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
            {AGGS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
        </label>
        {widget.type !== 'kpi' && widget.type !== 'table' && (
          <label style={{ fontSize: 11, color: 'var(--gray-600)', gridColumn: 'span 2' }}>
            Dimensi (group by)
            <select value={widget.dimension || ''} onChange={(e) => onChange({ dimension: e.target.value || undefined })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
              <option value="">(pilih kolom)</option>
              {columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        )}
        {widget.agg !== 'count' && widget.agg !== 'distinct' && (
          <label style={{ fontSize: 11, color: 'var(--gray-600)', gridColumn: 'span 2' }}>
            Metric (kolom nilai)
            <select value={widget.metric || ''} onChange={(e) => onChange({ metric: e.target.value || undefined })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
              <option value="">(pilih kolom)</option>
              {columns.filter((c) => c.type === 'number').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </label>
        )}
        <label style={{ fontSize: 11, color: 'var(--gray-600)' }}>
          Width
          <select value={widget.w} onChange={(e) => onChange({ w: Number(e.target.value) })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
            {[2, 3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n}/12</option>)}
          </select>
        </label>
        <label style={{ fontSize: 11, color: 'var(--gray-600)' }}>
          Height
          <select value={widget.h} onChange={(e) => onChange({ h: Number(e.target.value) })} className="input" style={{ height: 28, fontSize: 12, marginTop: 2 }}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} baris</option>)}
          </select>
        </label>
      </div>
    </div>
  );
}
