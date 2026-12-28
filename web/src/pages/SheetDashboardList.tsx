import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { toast } from '../lib/toast';

type Dash = { id: string; name: string; description: string | null; source_url: string; source_tab: string; last_synced_at: string | null; sync_minutes: number; updated_at: string };

export default function SheetDashboardList() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Dash[]>([]);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    if (!user) return;
    setLoaded(false);
    const { data, error } = await supabase.from('sheet_dashboards').select('id,name,description,source_url,source_tab,last_synced_at,sync_minutes,updated_at').order('updated_at', { ascending: false });
    if (error) { toast.error(error.message); setLoaded(true); return; }
    setRows((data as Dash[]) ?? []);
    setLoaded(true);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  async function remove(d: Dash) {
    if (!confirm('Hapus dashboard "' + d.name + '"?')) return;
    const { error } = await supabase.from('sheet_dashboards').delete().eq('id', d.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Dashboard dihapus');
    load();
  }

  return (
    <Shell>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1>Kelola Sheet Dashboard</h1>
            <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Hubungkan, atur widget, hapus. Untuk melihat hasil, buka Dashboard Operasional.</div>
          </div>
          <Link to="/spv/sheets/new" className="btn btn-primary">
            <Icon.Plus size={14} color="#fff" /> Dashboard Baru
          </Link>
        </div>
        {/* Info banner: tegaskan pemisahan role antar halaman */}
        <div className="card" style={{ padding: '10px 14px', marginBottom: 14, background: 'var(--accent-soft)', border: '1px solid rgba(13,138,96,.2)', display: 'flex', gap: 10, alignItems: 'center' }}>
          <Icon.Eye size={14} color="var(--accent-text)" />
          <div style={{ flex: 1, fontSize: 12, color: 'var(--accent-text)' }}>
            Halaman ini untuk <b>mengelola</b> (buat/edit/hapus). Untuk <b>melihat</b> dashboard hasilnya dalam satu tampilan, buka <Link to="/spv/my" style={{ color: 'var(--accent)', fontWeight: 600 }}>Dashboard Operasional →</Link>
          </div>
        </div>

        {!loaded && <SkeletonList count={3} />}
        {loaded && rows.length === 0 && (
          <div className="card">
            <EmptyState
              icon={Icon.ChartBar}
              title="Belum ada dashboard"
              description="Buat dashboard pertamamu — connect Google Sheets, pilih kolom + metric, selesai."
              action={<Link to="/spv/sheets/new" className="btn btn-primary"><Icon.Plus size={14} color="#fff" /> Dashboard Baru</Link>}
            />
          </div>
        )}
        {loaded && rows.length > 0 && (
          <div className="card" style={{ overflow: 'hidden' }}>
            {rows.map((d, i) => (
              <div key={d.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', borderTop: i ? 'var(--border)' : 0 }}>
                <div style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon.ChartBar size={16} color="currentColor" />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <button type="button" onClick={() => nav('/spv/sheets/' + d.id)} style={{ background: 'transparent', border: 0, padding: 0, cursor: 'pointer', textAlign: 'left', width: '100%' }}>
                    <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{d.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {d.source_tab} · sync tiap {d.sync_minutes}m · update {new Date(d.updated_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </button>
                </div>
                <a href={d.source_url} target="_blank" rel="noopener" className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }} title="Buka Spreadsheet asli">
                  <Icon.External size={12} /> Sheet
                </a>
                <button type="button" onClick={() => remove(d)} className="btn" style={{ height: 28, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }} title="Hapus">
                  <Icon.Trash size={12} color="currentColor" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </Shell>
  );
}
