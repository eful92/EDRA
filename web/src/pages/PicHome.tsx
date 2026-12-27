import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';
import { getIconComp } from '../components/IconPicker';
import { Logo } from '../components/Logo';
import { Skeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';

type Template = { code: string; name: string; group_name: string | null; tone: string | null; icon: string | null };
type ExternalApp = { id: string; name: string; url: string; category: string; color: string | null; description: string | null };
type RecentReport = { no: string; tgl: string; status: string; template_code: string };

// Fallback mapping untuk template lama yang belum di-set iconnya
const fallbackIconByCode: Record<string, string> = {
  muat: 'truck', penyok: 'alert', cuci: 'droplet', meter: 'gauge', lembur: 'timer'
};
function iconFor(t: { code: string; icon?: string | null }): string {
  return t.icon || fallbackIconByCode[t.code] || 'list';
}

export default function PicHome() {
  const { user, profile, signOut } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loadedTpl, setLoadedTpl] = useState(false);
  const [apps, setApps] = useState<ExternalApp[]>([]);
  const [recent, setRecent] = useState<RecentReport[]>([]);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});
  const [kpi, setKpi] = useState({ today: 0, waiting: 0, approved: 0 });

  async function loadTemplates() {
    if (!user) { setLoadedTpl(true); return; }
    const role = profile?.role;
    let codes: string[] | null = null;
    // PIC hanya lihat form yang di-grant can_input via form_access.
    // ADMIN/SPV/MANAGER lihat semua form aktif (testing & review).
    if (role === 'PIC') {
      const { data: fa } = await supabase.from('form_access').select('template_code').eq('user_id', user.id).eq('can_input', true);
      const list = (fa as { template_code: string }[] | null) ?? [];
      codes = list.map((x) => x.template_code);
      if (codes.length === 0) { setTemplates([]); setTplNames({}); setLoadedTpl(true); return; }
    }
    let q = supabase.from('report_templates').select('code,name,group_name,tone,icon').eq('is_active', true);
    if (codes) q = q.in('code', codes);
    const { data } = await q.order('group_name');
    const tplList = (data as Template[]) ?? [];
    setTemplates(tplList);
    setTplNames(Object.fromEntries(tplList.map((t) => [t.code, t.name])));
    setLoadedTpl(true);
  }

  useEffect(() => {
    loadTemplates();
    supabase.from('external_apps').select('id,name,url,category,color,description').eq('is_active', true).order('category').then(({ data }) => setApps((data as ExternalApp[]) ?? []));
    // Refresh templates saat page kembali visible (admin mungkin ganti akses saat PIC away)
    function onVis() { if (document.visibilityState === 'visible') loadTemplates(); }
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile?.role]);

  useEffect(() => {
    if (!user) return;
    supabase.from('reports').select('no,tgl,status,template_code').eq('created_by', user.id).order('created_at', { ascending: false }).limit(5).then(({ data }) => setRecent((data as RecentReport[]) ?? []));
    const t0 = new Date().toISOString().slice(0, 10);
    Promise.all([
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('tgl', t0),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('status', 'SUBMITTED'),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('created_by', user.id).eq('status', 'APPROVED')
    ]).then(([a, b, c]) => setKpi({ today: a.count ?? 0, waiting: b.count ?? 0, approved: c.count ?? 0 }));
  }, [user]);

  const statusBadge = (s: string) => {
    if (s === 'APPROVED') return { cls: 'badge-success', text: 'Disetujui' };
    if (s === 'REJECTED') return { cls: 'badge-danger',  text: 'Ditolak' };
    if (s === 'SUBMITTED') return { cls: 'badge-warning', text: 'Menunggu' };
    return { cls: '', text: s };
  };
  const groups = Array.from(new Set(templates.map((t) => t.group_name ?? 'Lainnya')));

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: 'var(--gray-50)', paddingBottom: 96 }}>
      {/* Header */}
      <header style={{ padding: '14px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: 'var(--border)', background: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Logo size={32} variant="mark" />
          <div>
            <div style={{ fontSize: 14, fontWeight: 600, letterSpacing: '-0.01em' }}>{profile?.full_name?.split(' ')[0] || 'PIC'}</div>
            <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4 }}>EDRA · {profile?.role || 'PIC'}</div>
          </div>
        </div>
        <Link to="/spv/notifications" className="edra-icon-btn" style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', border: 'var(--border)', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-700)' }}>
          <Icon.Bell size={16} />
        </Link>
      </header>

      {/* Stat row — flat, no gradient */}
      <div style={{ padding: 16 }}>
        <div className="card" style={{ padding: 0, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <div style={{ padding: '14px 12px', textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em' }}>{kpi.today}</div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Hari ini</div>
          </div>
          <div style={{ padding: '14px 12px', textAlign: 'center', borderLeft: 'var(--border)' }}>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: kpi.waiting ? 'var(--warning)' : undefined }}>{kpi.waiting}</div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Menunggu</div>
          </div>
          <div style={{ padding: '14px 12px', textAlign: 'center', borderLeft: 'var(--border)' }}>
            <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', color: kpi.approved ? 'var(--success)' : undefined }}>{kpi.approved}</div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Disetujui</div>
          </div>
        </div>
      </div>

      {/* Loading skeleton Quick Launch */}
      {!loadedTpl && (
        <div style={{ padding: '0 16px', marginBottom: 20 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, padding: '0 4px 8px' }}>Buka Cepat</div>
          <div className="card" style={{ padding: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} style={{ padding: '10px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <Skeleton width={44} height={44} radius={8} />
                  <Skeleton width={40} height={10} />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      {loadedTpl && templates.length === 0 && (
        <div style={{ padding: '0 16px', marginBottom: 20 }}>
          <div className="card">
            <EmptyState
              icon={Icon.List}
              title="Belum ada form aktif"
              description="Hubungi admin untuk minta akses form."
              compact
            />
          </div>
        </div>
      )}

      {/* Quick Launch — grid icon besar seperti app launcher home screen */}
      {loadedTpl && templates.length > 0 && (
        <div style={{ padding: '0 16px', marginBottom: 20 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, padding: '0 4px 8px' }}>Buka Cepat</div>
          <div className="card" style={{ padding: 10 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {templates.slice(0, 8).map((t) => {
                const IconC = getIconComp(iconFor(t));
                return (
                  <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ textDecoration: 'none', color: 'var(--gray-800)', padding: '10px 6px', borderRadius: 'var(--r-md)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, textAlign: 'center' }}>
                    <span style={{ width: 44, height: 44, borderRadius: 'var(--r-lg)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <IconC size={20} color="currentColor" />
                    </span>
                    <span style={{ fontSize: 11, lineHeight: 1.2, fontWeight: 500, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{t.name}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Forms per group */}
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {groups.map((g) => (
          <section key={g}>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, padding: '0 4px' }}>
              <h2 style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6 }}>{g}</h2>
              <span style={{ fontSize: 11, color: 'var(--gray-400)' }}>{templates.filter((t) => (t.group_name ?? 'Lainnya') === g).length}</span>
            </div>
            <div className="card" style={{ overflow: 'hidden' }}>
              {templates.filter((t) => (t.group_name ?? 'Lainnya') === g).map((t, idx) => {
                const IconC = getIconComp(iconFor(t));
                return (
                  <Link key={t.code} to={t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', textDecoration: 'none', color: 'var(--gray-900)', borderTop: idx ? 'var(--border)' : 0 }}>
                    <div style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={16} color="currentColor" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500 }}>{t.name}</div>
                    <Icon.Chevron size={14} color="var(--gray-400)" />
                  </Link>
                );
              })}
            </div>
          </section>
        ))}

        {/* Recent */}
        {recent.length > 0 && (
          <section>
            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8, padding: '0 4px' }}>
              <h2 style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6 }}>Riwayat Terbaru</h2>
              <Link to="/pic/history" style={{ fontSize: 11, fontWeight: 500 }}>Semua</Link>
            </div>
            <div className="card" style={{ overflow: 'hidden' }}>
              {recent.map((r, i) => {
                const b = statusBadge(r.status);
                return (
                  <div key={r.no} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: i ? 'var(--border)' : 0 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{r.no} · {r.tgl}</div>
                    </div>
                    <span className={'badge ' + b.cls}>{b.text}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* External apps */}
        {apps.length > 0 && (
          <section>
            <h2 style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 8, padding: '0 4px' }}>Aplikasi Lain</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
              {apps.map((a) => (
                <a key={a.id} href={a.url} target="_blank" rel="noopener" className="card" style={{ padding: 12, textDecoration: 'none', color: 'var(--gray-900)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div style={{ width: 26, height: 26, borderRadius: 'var(--r-sm)', background: 'var(--gray-100)', color: 'var(--gray-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12 }}>{a.name[0]}</div>
                    <Icon.External size={12} color="var(--gray-400)" />
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 500 }}>{a.name}</div>
                  {a.description && <div style={{ fontSize: 11, color: 'var(--gray-500)', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.description}</div>}
                </a>
              ))}
            </div>
          </section>
        )}

        {(profile?.role === 'SPV' || profile?.role === 'ADMIN' || profile?.role === 'MANAGER') && (
          <Link to="/spv" className="btn" style={{ width: '100%', height: 40, justifyContent: 'space-between', paddingLeft: 14, paddingRight: 14 }}>
            <span>Mode SPV / Admin</span>
            <Icon.Chevron size={14} />
          </Link>
        )}
        <button type="button" onClick={signOut} className="btn" style={{ width: '100%', height: 40 }}>
          <Icon.LogOut size={14} /> Keluar
        </button>
      </div>

      <MobileTabBar />
    </div>
  );
}
