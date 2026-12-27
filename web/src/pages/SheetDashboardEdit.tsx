import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { fetchSheetGrid, type SheetGrid } from '../lib/gsheets';
import { toast } from '../lib/toast';
import type { Widget, DashboardConfig, ChartType, Aggregation } from '../lib/sheetDashboard';
import { chartPalette, chartTypeLabel } from '../lib/sheetDashboard';
import SheetWidget, { widgetSize } from '../components/SheetWidget';

type Dash = {
  id: string; name: string; description: string | null;
  source_url: string; source_sheet_id: string; source_tab: string;
  config_json: DashboardConfig; sync_minutes: number;
  shared_with_roles: string[];
};

const CHART_TYPES: ChartType[] = ['kpi', 'bar', 'vbar', 'line', 'area', 'pie', 'donut', 'table', 'matrix'];
const AGGS: { value: Aggregation; label: string }[] = [
  { value: 'count', label: 'Count' }, { value: 'sum', label: 'Sum' }, { value: 'avg', label: 'Average' },
  { value: 'min', label: 'Min' }, { value: 'max', label: 'Max' }, { value: 'distinct', label: 'Distinct' },
];
const ALL_ROLES = ['SPV', 'MANAGER', 'ADMIN'] as const;

export default function SheetDashboardEdit() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [dash, setDash] = useState<Dash | null>(null);
  const [grid, setGrid] = useState<SheetGrid | null>(null);
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [name, setName] = useState('');
  const [tab, setTab] = useState('');
  const [sharedRoles, setSharedRoles] = useState<string[]>([]);
  const [syncMinutes, setSyncMinutes] = useState(15);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const { data, error } = await supabase.from('sheet_dashboards').select('*').eq('id', id).single();
      if (error || !data) { toast.error(error?.message || 'Dashboard tidak ditemukan'); setLoading(false); return; }
      const d = data as Dash;
      setDash(d);
      setName(d.name);
      setTab(d.source_tab);
      setSharedRoles(d.shared_with_roles || []);
      setSyncMinutes(d.sync_minutes);
      setWidgets(d.config_json?.widgets || []);
      try {
        const g = await fetchSheetGrid(d.source_sheet_id, d.source_tab, 5000);
        setGrid(g);
      } catch (e) {
        toast.warning('Gagal fetch data preview: ' + (e as Error).message);
      }
      setLoading(false);
    })();
  }, [id]);

  function addWidget() {
    if (!grid) return;
    const firstStr = grid.columns.find((c) => c.type === 'string');
    setWidgets([...widgets, {
      id: 'w-' + Date.now(), type: 'bar', title: 'Widget baru',
      dimension: firstStr?.id, agg: 'count', filters: [],
      w: 4, h: 2, color: chartPalette[widgets.length % chartPalette.length], topN: 10
    }]);
  }
  function updateWidget(wid: string, patch: Partial<Widget>) { setWidgets(widgets.map((w) => w.id === wid ? { ...w, ...patch } : w)); }
  function removeWidget(wid: string) { setWidgets(widgets.filter((w) => w.id !== wid)); }
  function moveWidget(wid: string, dir: -1 | 1) {
    const idx = widgets.findIndex((w) => w.id === wid);
    if (idx < 0) return;
    const next = [...widgets];
    const tgt = idx + dir;
    if (tgt < 0 || tgt >= next.length) return;
    [next[idx], next[tgt]] = [next[tgt], next[idx]];
    setWidgets(next);
  }
  function toggleRole(r: string) { setSharedRoles(sharedRoles.includes(r) ? sharedRoles.filter((x) => x !== r) : [...sharedRoles, r]); }

  async function save() {
    if (!dash) return;
    if (!name.trim() || name.trim().length < 2) { toast.error('Nama min 2 karakter'); return; }
    setSaving(true);
    const { error } = await supabase.from('sheet_dashboards').update({
      name: name.trim(),
      source_tab: tab.trim(),
      shared_with_roles: sharedRoles,
      sync_minutes: Math.max(1, Math.min(1440, syncMinutes)),
      config_json: { version: 1, widgets },
    }).eq('id', dash.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Perubahan tersimpan.');
    nav('/spv/sheets/' + dash.id);
  }

  async function del() {
    if (!dash) return;
    if (!confirm('Hapus dashboard "' + dash.name + '"? Tidak bisa dibatalkan.')) return;
    const { error } = await supabase.from('sheet_dashboards').delete().eq('id', dash.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Dashboard dihapus.');
    nav('/spv/sheets');
  }

  if (loading) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Memuat...</div></Shell>;
  if (!dash) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Dashboard tidak ditemukan.</div></Shell>;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Edit Dashboard</h1>
          <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>{widgets.length} widget · tab <b>{dash.source_tab}</b> · sync {syncMinutes}m</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={() => nav('/spv/sheets/' + dash.id)} className="btn">Batal</button>
          <button type="button" onClick={del} className="btn" style={{ color: 'var(--danger)', borderColor: 'rgba(211,47,47,.3)' }}>
            <Icon.Trash size={12} color="currentColor" /> Hapus
          </button>
          <button type="button" onClick={save} disabled={saving} className="btn btn-primary">
            {saving ? 'Menyimpan...' : <><Icon.Save size={12} color="#fff" /> Simpan</>}
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '360px 1fr', gap: 14 }}>
        {/* Editor panel */}
        <div className="scroll-y" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: '80vh' }}>
          {/* Metadata */}
          <div className="card" style={{ padding: 12 }}>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 }}>Info Dashboard</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ fontSize: 11, color: 'var(--gray-700)' }}>
                Nama
                <input value={name} onChange={(e) => setName(e.target.value)} className="input" style={{ height: 30, fontSize: 12, marginTop: 2 }} />
              </label>
              <label style={{ fontSize: 11, color: 'var(--gray-700)' }}>
                Tab (sheet)
                <input value={tab} onChange={(e) => setTab(e.target.value)} className="input" style={{ height: 30, fontSize: 12, marginTop: 2 }} />
              </label>
              <label style={{ fontSize: 11, color: 'var(--gray-700)' }}>
                Auto-sync tiap (menit)
                <input type="number" min={1} max={1440} value={syncMinutes} onChange={(e) => setSyncMinutes(Number(e.target.value))} className="input" style={{ height: 30, fontSize: 12, marginTop: 2 }} />
              </label>
              <div>
                <div style={{ fontSize: 11, color: 'var(--gray-700)', marginBottom: 4 }}>Share baca ke role (kosong = hanya pembuat)</div>
                <div style={{ display: 'flex', gap: 4 }}>
                  {ALL_ROLES.map((r) => (
                    <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '4px 8px', border: sharedRoles.includes(r) ? '1px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-sm)', fontSize: 11, cursor: 'pointer', background: sharedRoles.includes(r) ? 'var(--accent-soft)' : '#fff', color: sharedRoles.includes(r) ? 'var(--accent-text)' : 'var(--gray-700)' }}>
                      <input type="checkbox" checked={sharedRoles.includes(r)} onChange={() => toggleRole(r)} style={{ margin: 0 }} />{r}
                    </label>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Widget list */}
          <div className="card" style={{ padding: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Widget ({widgets.length})</div>
              <button type="button" onClick={addWidget} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }} disabled={!grid}>
                <Icon.Plus size={10} /> Widget
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {widgets.map((w, i) => (
                <WidgetCard key={w.id} widget={w} columns={grid?.columns || []}
                  onChange={(p) => updateWidget(w.id, p)} onRemove={() => removeWidget(w.id)}
                  onMoveUp={() => moveWidget(w.id, -1)} onMoveDown={() => moveWidget(w.id, 1)}
                  first={i === 0} last={i === widgets.length - 1}
                />
              ))}
              {widgets.length === 0 && <div style={{ padding: 16, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>Belum ada widget.</div>}
            </div>
          </div>
        </div>

        {/* Live preview */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 10, alignContent: 'start' }}>
          {!grid && <div style={{ gridColumn: 'span 12', padding: 40, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Mengambil data sheet untuk preview...</div>}
          {grid && widgets.map((w) => (
            <div key={w.id} style={widgetSize(w)}>
              <SheetWidget widget={w} rows={grid.rows} />
            </div>
          ))}
        </div>
      </div>
    </Shell>
  );
}

function WidgetCard({ widget, columns, onChange, onRemove, onMoveUp, onMoveDown, first, last }: {
  widget: Widget; columns: SheetGrid['columns'];
  onChange: (p: Partial<Widget>) => void; onRemove: () => void;
  onMoveUp: () => void; onMoveDown: () => void;
  first: boolean; last: boolean;
}) {
  const needMetric = widget.agg !== 'count' && widget.agg !== 'distinct';
  const needDim = widget.type !== 'kpi' && widget.type !== 'table';
  return (
    <div style={{ border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, background: 'var(--gray-50)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 8 }}>
        <input value={widget.title} onChange={(e) => onChange({ title: e.target.value })} className="input" style={{ height: 26, fontSize: 11, flex: 1 }} />
        <button type="button" onClick={onMoveUp} disabled={first} className="edra-icon-btn" style={{ width: 22, height: 22, background: 'transparent', border: 0, cursor: first ? 'default' : 'pointer', color: 'var(--gray-500)', opacity: first ? 0.3 : 1 }} title="Naik">↑</button>
        <button type="button" onClick={onMoveDown} disabled={last} className="edra-icon-btn" style={{ width: 22, height: 22, background: 'transparent', border: 0, cursor: last ? 'default' : 'pointer', color: 'var(--gray-500)', opacity: last ? 0.3 : 1 }} title="Turun">↓</button>
        <button type="button" onClick={onRemove} className="edra-icon-btn" style={{ width: 22, height: 22, background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--danger)' }} title="Hapus"><Icon.Trash size={11} color="currentColor" /></button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
        <select value={widget.type} onChange={(e) => onChange({ type: e.target.value as ChartType })} className="input" style={{ height: 26, fontSize: 11 }}>
          {CHART_TYPES.map((t) => <option key={t} value={t}>{chartTypeLabel(t)}</option>)}
        </select>
        <select value={widget.agg} onChange={(e) => onChange({ agg: e.target.value as Aggregation })} className="input" style={{ height: 26, fontSize: 11 }}>
          {AGGS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
        </select>
        {needDim && (
          <select value={widget.dimension || ''} onChange={(e) => onChange({ dimension: e.target.value || undefined })} className="input" style={{ height: 26, fontSize: 11, gridColumn: 'span 2' }}>
            <option value="">(pilih dimensi)</option>
            {columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        )}
        {needMetric && (
          <select value={widget.metric || ''} onChange={(e) => onChange({ metric: e.target.value || undefined })} className="input" style={{ height: 26, fontSize: 11, gridColumn: 'span 2' }}>
            <option value="">(pilih metric)</option>
            {columns.filter((c) => c.type === 'number').map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        )}
        <select value={widget.w} onChange={(e) => onChange({ w: Number(e.target.value) })} className="input" style={{ height: 26, fontSize: 11 }}>
          {[2, 3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>W {n}/12</option>)}
        </select>
        <select value={widget.h} onChange={(e) => onChange({ h: Number(e.target.value) })} className="input" style={{ height: 26, fontSize: 11 }}>
          {[1, 2, 3, 4].map((n) => <option key={n} value={n}>H {n}</option>)}
        </select>
      </div>

      {/* Matrix-specific controls */}
      {widget.type === 'matrix' && (
        <div style={{ marginTop: 8, padding: 8, background: 'var(--warm-soft)', borderRadius: 'var(--r-sm)', border: '1px solid rgba(245,166,35,.25)' }}>
          <div style={{ fontSize: 10, color: 'var(--warm-text)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 6 }}>Pengaturan Matrix</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
            <label style={{ fontSize: 10, color: 'var(--gray-700)', gridColumn: 'span 2' }}>
              Kolom baris (nama karyawan)
              <select value={widget.rowLabel || ''} onChange={(e) => onChange({ rowLabel: e.target.value || undefined })} className="input" style={{ height: 26, fontSize: 11, marginTop: 2 }}>
                <option value="">(auto: kolom pertama)</option>
                {columns.map((c) => <option key={c.id} value={c.label}>{c.label}</option>)}
              </select>
            </label>
            <label style={{ fontSize: 10, color: 'var(--gray-700)' }}>
              Target per cell
              <input type="number" value={widget.target ?? ''} onChange={(e) => onChange({ target: e.target.value === '' ? undefined : Number(e.target.value) })} placeholder="mis. 1" className="input" style={{ height: 26, fontSize: 11, marginTop: 2 }} />
            </label>
            <label style={{ fontSize: 10, color: 'var(--gray-700)' }}>
              Tanpa target → heatmap
              <div style={{ fontSize: 9, color: 'var(--gray-500)', marginTop: 4, lineHeight: 1.3 }}>Kosongkan untuk pakai gradient hijau→kuning→merah berdasarkan nilai max.</div>
            </label>
          </div>
          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 10, color: 'var(--gray-700)', marginBottom: 4 }}>Sembunyikan kolom (privacy — mis. NIK)</div>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {columns.map((c) => {
                const hidden = (widget.hideColumns || []).includes(c.label);
                return (
                  <label key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', border: hidden ? '1px solid var(--warm)' : 'var(--border)', borderRadius: 999, fontSize: 10, background: hidden ? 'var(--warm)' : '#fff', color: hidden ? '#fff' : 'var(--gray-700)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={hidden}
                      onChange={() => {
                        const current = widget.hideColumns || [];
                        const next = hidden ? current.filter((x) => x !== c.label) : [...current, c.label];
                        onChange({ hideColumns: next });
                      }}
                      style={{ width: 10, height: 10, accentColor: '#fff' }}
                    />
                    {hidden && <Icon.EyeOff size={10} color="#fff" />}
                    {c.label}
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
