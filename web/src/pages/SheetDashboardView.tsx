import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { fetchSheetGrid, type SheetGrid } from '../lib/gsheets';
import type { DashboardConfig, Widget, WidgetFilter, Row } from '../lib/sheetDashboard';
import SheetWidget, { widgetSize } from '../components/SheetWidget';
import { toast } from '../lib/toast';
import { useDebounced } from '../lib/useDebounced';

type Dash = {
  id: string; name: string; description: string | null;
  source_url: string; source_sheet_id: string; source_tab: string;
  config_json: DashboardConfig; sync_minutes: number;
  last_synced_at: string | null;
  shared_with_roles: string[];
};

/**
 * Apply runtime filter ke rows — dipakai sebelum widget compute.
 * Filter global: affects SEMUA widget di dashboard.
 */
function applyRuntimeFilters(rows: Row[], filters: WidgetFilter[]): Row[] {
  if (!filters.length) return rows;
  return rows.filter((r) => filters.every((f) => {
    const v = r[f.column];
    if (v === null || v === undefined) return false;
    switch (f.op) {
      case 'eq':  return String(v) === String(f.value);
      case 'neq': return String(v) !== String(f.value);
      case 'contains': return String(v).toLowerCase().includes(String(f.value).toLowerCase());
      case 'gt':  return Number(v) >  Number(f.value);
      case 'gte': return Number(v) >= Number(f.value);
      case 'lt':  return Number(v) <  Number(f.value);
      case 'lte': return Number(v) <= Number(f.value);
      default: return true;
    }
  }));
}

export default function SheetDashboardView() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [dash, setDash] = useState<Dash | null>(null);
  const [grid, setGrid] = useState<SheetGrid | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
  const [showShare, setShowShare] = useState(false);
  // Runtime filter state
  const [search, setSearch] = useState('');
  const searchDeb = useDebounced(search, 250);
  const [runtimeFilters, setRuntimeFilters] = useState<WidgetFilter[]>([]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function loadDash() {
    if (!id) return;
    setLoading(true);
    const { data, error } = await supabase.from('sheet_dashboards').select('*').eq('id', id).single();
    if (error || !data) { toast.error(error?.message || 'Dashboard tidak ditemukan'); setLoading(false); return; }
    setDash(data as Dash);
    setLoading(false);
  }

  async function sync(d: Dash) {
    setSyncing(true);
    try {
      const g = await fetchSheetGrid(d.source_sheet_id, d.source_tab, 5000);
      setGrid(g);
      setLastSync(new Date());
      await supabase.from('sheet_dashboards').update({ last_synced_at: new Date().toISOString() }).eq('id', d.id);
    } catch (e) {
      toast.error('Sync gagal: ' + (e as Error).message);
    } finally {
      setSyncing(false);
    }
  }

  useEffect(() => { loadDash(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    if (!dash) return;
    sync(dash);
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => sync(dash), dash.sync_minutes * 60 * 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line
  }, [dash?.id]);

  // Compute filtered rows: search (contains across all string columns) + runtimeFilters
  const filteredRows = useMemo<Row[]>(() => {
    if (!grid) return [];
    let rows = grid.rows;
    if (searchDeb) {
      const q = searchDeb.toLowerCase();
      rows = rows.filter((r) => Object.values(r).some((v) => v !== null && String(v).toLowerCase().includes(q)));
    }
    if (runtimeFilters.length) rows = applyRuntimeFilters(rows, runtimeFilters);
    return rows;
  }, [grid, searchDeb, runtimeFilters]);

  if (loading) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Memuat dashboard...</div></Shell>;
  if (!dash) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Dashboard tidak ditemukan.</div></Shell>;

  const config = dash.config_json || { version: 1, widgets: [] };
  const widgets: Widget[] = config.widgets || [];

  function addFilter() {
    if (!grid) return;
    setRuntimeFilters([...runtimeFilters, { column: grid.columns[0]?.id || '', op: 'eq', value: '' }]);
  }
  function updateFilter(i: number, patch: Partial<WidgetFilter>) {
    setRuntimeFilters(runtimeFilters.map((f, j) => j === i ? { ...f, ...patch } : f));
  }
  function removeFilter(i: number) { setRuntimeFilters(runtimeFilters.filter((_, j) => j !== i)); }
  function clearFilters() { setRuntimeFilters([]); setSearch(''); }

  const hasFilters = runtimeFilters.length > 0 || !!searchDeb;

  return (
    <Shell>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button type="button" onClick={() => nav('/spv/sheets')} className="btn" style={{ padding: '0 10px' }}>
            <Icon.ChevronLeft size={14} /> Semua
          </button>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dash.name}</h1>
            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span>{widgets.length} widget</span>
              <span>·</span>
              <span>tab <b>{dash.source_tab}</b></span>
              {grid && <><span>·</span><span>{filteredRows.length}{hasFilters && grid.rows.length > filteredRows.length ? ' / ' + grid.rows.length : ''} baris</span></>}
              {lastSync && <><span>·</span><span>sync {lastSync.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></>}
              {dash.shared_with_roles.length > 0 && <><span>·</span><span>share: {dash.shared_with_roles.join(', ')}</span></>}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setShowShare(true)} className="btn" title="Share dashboard">
            <Icon.Share size={13} /> Share
          </button>
          <button type="button" onClick={() => dash && sync(dash)} disabled={syncing} className="btn" title={'Auto-sync tiap ' + dash.sync_minutes + ' menit'}>
            <Icon.Refresh size={13} /> {syncing ? 'Sync...' : 'Sync'}
          </button>
          <a href={dash.source_url} target="_blank" rel="noopener" className="btn">
            <Icon.External size={13} /> Sheet
          </a>
          <Link to={'/spv/sheets/' + dash.id + '/edit'} className="btn btn-primary">
            <Icon.Settings size={13} color="#fff" /> Edit
          </Link>
        </div>
      </div>

      {/* Filter toolbar */}
      {grid && (
        <div className="card" style={{ padding: 10, marginBottom: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={14} /></span>
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari di semua kolom..." className="input" style={{ paddingLeft: 32, height: 32 }} />
            </div>
            <button type="button" onClick={addFilter} className="btn" style={{ height: 32 }}>
              <Icon.Filter size={13} /> Filter
            </button>
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="btn" style={{ height: 32, color: 'var(--danger)' }}>
                <Icon.X size={13} color="currentColor" /> Clear
              </button>
            )}
          </div>
          {runtimeFilters.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {runtimeFilters.map((f, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 1fr auto', gap: 6 }}>
                  <select value={f.column} onChange={(e) => updateFilter(i, { column: e.target.value })} className="input" style={{ height: 28, fontSize: 12 }}>
                    {grid.columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </select>
                  <select value={f.op} onChange={(e) => updateFilter(i, { op: e.target.value as WidgetFilter['op'] })} className="input" style={{ height: 28, fontSize: 12 }}>
                    <option value="eq">= sama dengan</option>
                    <option value="neq">≠ tidak sama</option>
                    <option value="contains">berisi</option>
                    <option value="gt">&gt; lebih dari</option>
                    <option value="gte">≥ min</option>
                    <option value="lt">&lt; kurang dari</option>
                    <option value="lte">≤ max</option>
                  </select>
                  <input value={String(f.value)} onChange={(e) => updateFilter(i, { value: e.target.value })} className="input" style={{ height: 28, fontSize: 12 }} placeholder="nilai..." />
                  <button type="button" onClick={() => removeFilter(i)} className="edra-icon-btn" style={{ width: 28, height: 28, background: 'transparent', border: 'var(--border)', cursor: 'pointer', color: 'var(--gray-500)', borderRadius: 'var(--r-sm)' }}>
                    <Icon.X size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grid */}
      {!grid && syncing && <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Mengambil data spreadsheet...</div>}
      {grid && widgets.length === 0 && (
        <div className="card" style={{ padding: 30, textAlign: 'center', color: 'var(--gray-500)' }}>
          Belum ada widget. Klik Edit untuk menambah.
        </div>
      )}
      {grid && widgets.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 10, alignContent: 'start' }}>
          {widgets.map((w) => (
            <div key={w.id} style={widgetSize(w)}>
              <SheetWidget widget={w} rows={filteredRows} />
            </div>
          ))}
        </div>
      )}

      {/* Share modal */}
      {showShare && (
        <ShareModal dash={dash} onClose={() => setShowShare(false)} onUpdate={(roles) => setDash({ ...dash, shared_with_roles: roles })} />
      )}
    </Shell>
  );
}

const ROLES = ['SPV', 'MANAGER', 'ADMIN'] as const;
function ShareModal({ dash, onClose, onUpdate }: { dash: Dash; onClose: () => void; onUpdate: (roles: string[]) => void }) {
  const [roles, setRoles] = useState<string[]>(dash.shared_with_roles || []);
  const [saving, setSaving] = useState(false);
  const url = window.location.origin + window.location.pathname + '#/spv/sheets/' + dash.id;

  function toggle(r: string) { setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]); }
  function copyLink() { navigator.clipboard.writeText(url).then(() => toast.success('Link disalin')).catch(() => toast.error('Gagal copy')); }
  async function save() {
    setSaving(true);
    const { error } = await supabase.from('sheet_dashboards').update({ shared_with_roles: roles }).eq('id', dash.id);
    setSaving(false);
    if (error) { toast.error(error.message); return; }
    toast.success('Share diperbarui');
    onUpdate(roles);
    onClose();
  }

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 440 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2>Share Dashboard</h2>
          <button type="button" onClick={onClose} className="edra-icon-btn" style={{ width: 28, height: 28, background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)' }}>
            <Icon.X size={16} />
          </button>
        </div>
        <div style={{ fontSize: 12, color: 'var(--gray-600)', marginBottom: 14 }}>
          Pilih role yang boleh membaca dashboard ini. Pembuat selalu dapat akses penuh.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
          {ROLES.map((r) => (
            <label key={r} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', border: roles.includes(r) ? '1px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-md)', cursor: 'pointer', background: roles.includes(r) ? 'var(--accent-soft)' : '#fff' }}>
              <input type="checkbox" checked={roles.includes(r)} onChange={() => toggle(r)} />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: roles.includes(r) ? 'var(--accent-text)' : 'var(--gray-800)' }}>{r}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>
                  {r === 'SPV' ? 'Supervisor warehouse — bisa baca semua laporan' : r === 'MANAGER' ? 'Manager — akses lintas plant' : 'Admin EDRA — full akses'}
                </div>
              </div>
            </label>
          ))}
        </div>
        <div style={{ padding: 10, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)', marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 4 }}>Link dashboard</div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input value={url} readOnly className="input" style={{ height: 30, fontSize: 11, fontFamily: 'var(--font-mono)' }} />
            <button type="button" onClick={copyLink} className="btn" style={{ height: 30, padding: '0 10px', fontSize: 12 }}><Icon.Copy size={12} /></button>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" onClick={onClose} className="btn">Batal</button>
          <button type="button" onClick={save} disabled={saving} className="btn btn-primary" style={{ flex: 1 }}>{saving ? 'Menyimpan...' : 'Simpan'}</button>
        </div>
      </div>
    </div>
  );
}
