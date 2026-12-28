import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';
import { getIconComp } from '../components/IconPicker';
import { useDebounced } from '../lib/useDebounced';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; reject_reason: string | null; payload_json: Record<string, unknown>; created_at: string };
const label: Record<string, string> = { DRAFT: 'Draft', SUBMITTED: 'Menunggu', REVIEWED: 'Direview', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };

function statusBadgeClass(s: string) {
  if (s === 'APPROVED') return 'badge badge-success';
  if (s === 'REJECTED') return 'badge badge-danger';
  if (s === 'DRAFT')    return 'badge';
  return 'badge badge-warning';
}

// Fallback mapping untuk template lama
const fallbackIconByCode: Record<string, string> = { muat: 'truck', penyok: 'alert', cuci: 'droplet', meter: 'gauge', lembur: 'timer' };

function dateGroup(t: string): string {
  const d = new Date(t);
  const today = new Date(); const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const ymd = (x: Date) => x.toISOString().slice(0, 10);
  if (ymd(d) === ymd(today)) return 'Hari ini';
  if (ymd(d) === ymd(yest)) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function PicHistory() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Report[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState<'all'|'DRAFT'|'SUBMITTED'|'APPROVED'|'REJECTED'>('all');
  const [tplFilter, setTplFilter] = useState('');
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 200);
  const [sel, setSel] = useState<Report | null>(null);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});
  const [tplIcons, setTplIcons] = useState<Record<string, string | null>>({});

  useEffect(() => {
    supabase.from('report_templates').select('code,name,icon').then(({ data }) => {
      const rows = (data as { code: string; name: string; icon: string | null }[]) ?? [];
      setTplNames(Object.fromEntries(rows.map((t) => [t.code, t.name])));
      setTplIcons(Object.fromEntries(rows.map((t) => [t.code, t.icon])));
    });
  }, []);

  async function load() {
    if (!user) return;
    setLoaded(false);
    const { data } = await supabase.from('reports').select('id,no,template_code,tgl,status,reject_reason,payload_json,created_at').eq('created_by', user.id).order('created_at', { ascending: false }).limit(200);
    setRows((data as Report[]) ?? []);
    setLoaded(true);
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const filtered = useMemo(() => {
    const qLow = qDeb.toLowerCase();
    return rows.filter((r) => {
      if (filter !== 'all' && r.status !== filter) return false;
      if (tplFilter && r.template_code !== tplFilter) return false;
      if (qLow && !((r.no + ' ' + JSON.stringify(r.payload_json)).toLowerCase().includes(qLow))) return false;
      return true;
    });
  }, [rows, filter, tplFilter, qDeb]);

  const grouped = useMemo(() => {
    const m: Record<string, Report[]> = {};
    filtered.forEach((r) => { const g = dateGroup(r.created_at); if (!m[g]) m[g] = []; m[g].push(r); });
    return m;
  }, [filtered]);

  const kpi = {
    all: rows.length, draft: rows.filter((r) => r.status === 'DRAFT').length,
    waiting: rows.filter((r) => r.status === 'SUBMITTED' || r.status === 'REVIEWED').length,
    approved: rows.filter((r) => r.status === 'APPROVED').length,
    rejected: rows.filter((r) => r.status === 'REJECTED').length
  };
  const templates = Array.from(new Set(rows.map((r) => r.template_code)));

  function iconKeyFor(code: string): string { return tplIcons[code] || fallbackIconByCode[code] || 'list'; }

  function shareWA(r: Report) {
    const text = encodeURIComponent('Laporan ' + (tplNames[r.template_code] || r.template_code.toUpperCase()) + '\nNo: ' + r.no + '\nTgl: ' + r.tgl + '\nStatus: ' + (label[r.status] || r.status) + (r.reject_reason ? '\nCatatan: ' + r.reject_reason : ''));
    window.open('https://wa.me/?text=' + text, '_blank');
  }
  function duplicate(r: Report) {
    const KEY = 'edra:draft:' + r.template_code;
    const copy = { ...r.payload_json };
    delete (copy as Record<string, unknown>)._geo;
    localStorage.setItem(KEY, JSON.stringify(copy));
    nav('/pic/form/' + r.template_code);
  }
  function geoLink(payload: Record<string, unknown>): string | null {
    const g = payload._geo as { lat: number; lng: number } | undefined;
    if (!g || typeof g.lat !== 'number' || typeof g.lng !== 'number') return null;
    return 'https://www.google.com/maps?q=' + g.lat + ',' + g.lng;
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f3f5ea', paddingBottom: 96 }}>
      {/* Header */}
      <header style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} className="edra-icon-btn" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-700)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-xs)' }}>
          <Icon.ChevronLeft size={18} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em' }}>Riwayat</h1>
          <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>{kpi.all} laporan total</div>
        </div>
        <button type="button" onClick={load} className="edra-icon-btn" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-700)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-xs)' }}>
          <Icon.Refresh size={15} />
        </button>
      </header>

      {/* KPI row */}
      <div style={{ padding: 16 }}>
        <div className="card" style={{ padding: 0, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' }}>
          {[
            { label: 'Draft', value: kpi.draft, color: undefined },
            { label: 'Tunggu', value: kpi.waiting, color: 'var(--warning)' },
            { label: 'Setuju', value: kpi.approved, color: 'var(--success)' },
            { label: 'Tolak', value: kpi.rejected, color: 'var(--danger)' },
          ].map((k, i) => (
            <div key={k.label} style={{ padding: '12px 8px', textAlign: 'center', borderLeft: i ? 'var(--border)' : 0 }}>
              <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', color: k.value ? (k.color || 'var(--gray-900)') : 'var(--gray-400)' }}>{k.value}</div>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)', display: 'flex' }}><Icon.Search size={14} /></div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor atau isi laporan..." className="input" style={{ paddingLeft: 32 }} />
        </div>
        <div style={{ display: 'flex', gap: 4, overflowX: 'auto', margin: '0 -16px', padding: '0 16px' }}>
          {(['all','DRAFT','SUBMITTED','APPROVED','REJECTED'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} style={{
              padding: '6px 12px', borderRadius: 999, fontSize: 12, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap',
              background: filter === f ? 'var(--accent)' : '#fff',
              color: filter === f ? '#fff' : 'var(--gray-700)',
              border: filter === f ? '1px solid var(--accent)' : 'var(--border)'
            }}>{f === 'all' ? 'Semua' : label[f] || f}</button>
          ))}
        </div>
        {templates.length > 1 && (
          <div style={{ display: 'flex', gap: 4, overflowX: 'auto', margin: '0 -16px', padding: '0 16px' }}>
            <button type="button" onClick={() => setTplFilter('')} style={{
              padding: '6px 12px', borderRadius: 999, fontSize: 11, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap',
              background: !tplFilter ? 'var(--gray-100)' : '#fff',
              color: 'var(--gray-700)',
              border: 'var(--border)'
            }}>Semua jenis</button>
            {templates.map((t) => {
              const IconC = getIconComp(iconKeyFor(t));
              const active = tplFilter === t;
              return (
                <button key={t} type="button" onClick={() => setTplFilter(t)} style={{
                  display: 'flex', alignItems: 'center', gap: 4,
                  padding: '6px 10px', borderRadius: 999, fontSize: 11, fontWeight: 500, cursor: 'pointer', whiteSpace: 'nowrap',
                  background: active ? 'var(--accent-soft)' : '#fff',
                  color: active ? 'var(--accent-text)' : 'var(--gray-700)',
                  border: active ? '1px solid var(--accent)' : 'var(--border)'
                }}>
                  <IconC size={12} color="currentColor" />{tplNames[t] || t.toUpperCase()}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* List */}
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 16 }}>
        {!loaded && <SkeletonList count={5} />}
        {loaded && filtered.length === 0 && (
          <div className="card">
            <EmptyState
              icon={Icon.List}
              title={q || filter !== 'all' || tplFilter ? 'Tidak ada hasil' : 'Belum ada laporan'}
              description={q || filter !== 'all' || tplFilter ? 'Coba ubah atau hapus filter.' : 'Buka Beranda untuk isi form baru.'}
              action={q || filter !== 'all' || tplFilter ? (
                <button type="button" onClick={() => { setQ(''); setFilter('all'); setTplFilter(''); }} className="btn">Reset filter</button>
              ) : undefined}
            />
          </div>
        )}
        {Object.entries(grouped).map(([g, items]) => (
          <section key={g}>
            <h3 style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, padding: '0 4px', marginBottom: 6 }}>{g}</h3>
            <div className="card" style={{ overflow: 'hidden' }}>
              {items.map((r, i) => {
                const IconC = getIconComp(iconKeyFor(r.template_code));
                return (
                  <button key={r.id} type="button" onClick={() => setSel(r)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 12, padding: '10px 14px', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', borderTop: i ? 'var(--border)' : 0 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={16} color="currentColor" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.no} · {r.tgl}</div>
                    </div>
                    <span className={statusBadgeClass(r.status)}>{label[r.status] || r.status}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Detail sheet */}
      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.5)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: '14px 14px 0 0', width: '100%', maxWidth: 560, padding: 16, maxHeight: '88vh', overflowY: 'auto', animation: 'slideUp .2s' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><div style={{ width: 36, height: 4, background: 'var(--gray-200)', borderRadius: 2 }} /></div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <div style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {(() => { const IconC = getIconComp(iconKeyFor(sel.template_code)); return <IconC size={18} color="currentColor" />; })()}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{tplNames[sel.template_code] || sel.template_code}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>{sel.no} · {sel.tgl}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, width: 28, height: 28, borderRadius: 'var(--r-sm)', cursor: 'pointer', color: 'var(--gray-500)' }}><Icon.X size={14} /></button>
            </div>
            <span className={statusBadgeClass(sel.status)} style={{ marginBottom: 12 }}>{label[sel.status] || sel.status}</span>
            {sel.reject_reason && (
              <div style={{ background: 'var(--danger-soft)', color: 'var(--danger)', padding: 12, borderRadius: 'var(--r-md)', fontSize: 12, marginTop: 12, display: 'flex', gap: 8, border: '1px solid rgba(211,47,47,.2)' }}>
                <Icon.Alert size={14} color="currentColor" />
                <div><b>Alasan ditolak:</b><br />{sel.reject_reason}</div>
              </div>
            )}
            <div style={{ background: 'var(--gray-50)', borderRadius: 'var(--r-md)', padding: 12, fontSize: 12, marginTop: 14, border: 'var(--border)' }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (k === '_geo' && typeof v === 'object' && v !== null) {
                  const g = v as { lat: number; lng: number };
                  return <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: 8, background: 'var(--info-soft)', borderRadius: 'var(--r-sm)' }}>
                    <Icon.MapPin size={14} color="var(--info)" />
                    <div style={{ flex: 1, fontSize: 11 }}><b style={{ color: 'var(--info)' }}>Lokasi:</b> {g.lat.toFixed(5)}, {g.lng.toFixed(5)}</div>
                    <a href={'https://www.google.com/maps?q=' + g.lat + ',' + g.lng} target="_blank" rel="noopener" className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>Maps</a>
                  </div>;
                }
                if (typeof v === 'object' && v !== null && 'url' in v) {
                  return <div key={k} style={{ marginBottom: 10 }}>
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>{k}</div>
                    <img src={(v as { url: string }).url} alt={k} loading="lazy" style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 'var(--r-md)', display: 'block' }} />
                  </div>;
                }
                return <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '5px 0', borderBottom: 'var(--border)', fontSize: 12 }}>
                  <span style={{ color: 'var(--gray-600)', textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                  <span style={{ color: 'var(--gray-900)', fontWeight: 500, textAlign: 'right' }}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                </div>;
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => shareWA(sel)} className="btn" style={{ height: 40 }}>
                <Icon.Share size={14} /> WhatsApp
              </button>
              <button type="button" onClick={() => { duplicate(sel); setSel(null); }} className="btn" style={{ height: 40 }}>
                <Icon.Copy size={14} /> Duplikat
              </button>
            </div>
            {geoLink(sel.payload_json) && <a href={geoLink(sel.payload_json)!} target="_blank" rel="noopener" className="btn" style={{ height: 40, width: '100%', marginTop: 8 }}><Icon.MapPin size={14} /> Buka Lokasi di Maps</a>}
            {(sel.status === 'DRAFT' || sel.status === 'REJECTED') && (
              <Link to={'/pic/form/' + sel.template_code} className="btn btn-primary" style={{ width: '100%', marginTop: 8, height: 44, justifyContent: 'space-between', paddingLeft: 14, paddingRight: 14 }}>
                <span>{sel.status === 'REJECTED' ? 'Perbaiki Laporan' : 'Lanjutkan Draft'}</span>
                <Icon.Chevron size={14} color="#fff" />
              </Link>
            )}
          </div>
          <style>{`@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
        </div>
      )}

      <MobileTabBar />
    </div>
  );
}
