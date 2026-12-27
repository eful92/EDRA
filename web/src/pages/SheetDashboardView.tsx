import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { fetchSheetGrid, type SheetGrid } from '../lib/gsheets';
import type { DashboardConfig, Widget } from '../lib/sheetDashboard';
import SheetWidget, { widgetSize } from '../components/SheetWidget';
import { toast } from '../lib/toast';

type Dash = {
  id: string;
  name: string;
  description: string | null;
  source_url: string;
  source_sheet_id: string;
  source_tab: string;
  config_json: DashboardConfig;
  sync_minutes: number;
  last_synced_at: string | null;
};

export default function SheetDashboardView() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [dash, setDash] = useState<Dash | null>(null);
  const [grid, setGrid] = useState<SheetGrid | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastSync, setLastSync] = useState<Date | null>(null);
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
      // Update timestamp (silent — tidak throw ke user)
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
    // Auto-sync tiap sync_minutes
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => sync(dash), dash.sync_minutes * 60 * 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
    // eslint-disable-next-line
  }, [dash?.id]);

  if (loading) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Memuat dashboard...</div></Shell>;
  if (!dash) return <Shell><div style={{ padding: 20, color: 'var(--gray-500)' }}>Dashboard tidak ditemukan.</div></Shell>;

  const config = dash.config_json || { version: 1, widgets: [] };
  const widgets: Widget[] = config.widgets || [];

  return (
    <Shell>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16, gap: 12, flexWrap: 'wrap' }}>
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
              {grid && <><span>·</span><span>{grid.rowCount} baris</span></>}
              {lastSync && <><span>·</span><span>sync {lastSync.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span></>}
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={() => dash && sync(dash)} disabled={syncing} className="btn" title={'Auto-sync tiap ' + dash.sync_minutes + ' menit'}>
            <Icon.Refresh size={13} /> {syncing ? 'Sync...' : 'Sync'}
          </button>
          <a href={dash.source_url} target="_blank" rel="noopener" className="btn">
            <Icon.External size={13} /> Sheet
          </a>
          <Link to={'/spv/sheets/' + dash.id + '/edit'} className="btn">
            <Icon.Settings size={13} /> Edit
          </Link>
        </div>
      </div>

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
              <SheetWidget widget={w} rows={grid.rows} />
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}
