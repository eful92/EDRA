import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';
import { getIconComp } from '../components/IconPicker';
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

// Subtitle per template code (fallback kalau tidak di-set admin)
const subtitleByCode: Record<string, string> = {
  muat: 'Catat kesesuaian muatan',
  penyok: 'Laporkan pipa penyok',
  cuci: 'Catat cuci pipa',
  meter: 'Pembacaan meter',
  lembur: 'Catat jam lembur',
};

function greetingFor(h: number) {
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

function Avatar({ name }: { name: string }) {
  const initial = (name || 'U').trim().split(/\s+/).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
  return (
    <div style={{
      width: 44, height: 44, borderRadius: 999, background: 'var(--warm-soft)',
      color: 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontWeight: 600, fontSize: 15, flexShrink: 0, border: '2px solid #fff', boxShadow: 'var(--shadow-sm)'
    }}>{initial}</div>
  );
}

export default function PicHome() {
  const { user, profile, signOut } = useAuth();
  const nav = useNavigate();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loadedTpl, setLoadedTpl] = useState(false);
  const [apps, setApps] = useState<ExternalApp[]>([]);
  const [recent, setRecent] = useState<RecentReport[]>([]);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});
  const [kpi, setKpi] = useState({ today: 0, waiting: 0, approved: 0 });
  const [q, setQ] = useState('');
  const [time, setTime] = useState(new Date());

  const greeting = useMemo(() => greetingFor(time.getHours()), [time]);

  useEffect(() => { const h = setInterval(() => setTime(new Date()), 60_000); return () => clearInterval(h); }, []);

  async function loadTemplates() {
    if (!user) { setLoadedTpl(true); return; }
    const role = profile?.role;
    let codes: string[] | null = null;
    if (role === 'PIC') {
      const { data: fa } = await supabase.from('form_access').select('template_code').eq('user_id', user.id).eq('can_input', true);
      const list = (fa as { template_code: string }[] | null) ?? [];
      codes = list.map((x) => x.template_code);
      if (codes.length === 0) { setTemplates([]); setTplNames({}); setLoadedTpl(true); return; }
    }
    let q2 = supabase.from('report_templates').select('code,name,group_name,tone,icon').eq('is_active', true);
    if (codes) q2 = q2.in('code', codes);
    const { data } = await q2.order('group_name');
    const tplList = (data as Template[]) ?? [];
    setTemplates(tplList);
    setTplNames(Object.fromEntries(tplList.map((t) => [t.code, t.name])));
    setLoadedTpl(true);
  }

  useEffect(() => {
    loadTemplates();
    supabase.from('external_apps').select('id,name,url,category,color,description').eq('is_active', true).order('category').then(({ data }) => setApps((data as ExternalApp[]) ?? []));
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

  const filteredTemplates = useMemo(() => {
    if (!q.trim()) return templates;
    const lw = q.toLowerCase();
    return templates.filter((t) => (t.name + ' ' + (t.group_name || '')).toLowerCase().includes(lw));
  }, [templates, q]);

  // Group templates: pertama (featured 4) + sisanya di grup
  const featured = filteredTemplates.slice(0, 4);
  const restGroups = useMemo(() => {
    const rest = filteredTemplates.slice(4);
    const map = new Map<string, Template[]>();
    for (const t of rest) {
      const g = t.group_name || 'Lainnya';
      const arr = map.get(g) ?? [];
      arr.push(t); map.set(g, arr);
    }
    return Array.from(map.entries());
  }, [filteredTemplates]);

  // Tile variants — warm highlight pada tile index 1 (top-right)
  const tileVariants = [
    { bg: '#fff', fg: 'var(--gray-900)', iconBg: 'var(--warm-soft)', iconFg: 'var(--warm-text)', sub: 'var(--gray-500)' },
    { bg: 'var(--warm)', fg: '#fff', iconBg: 'rgba(255,255,255,.22)', iconFg: '#fff', sub: 'rgba(255,255,255,.88)' },
    { bg: '#fff', fg: 'var(--gray-900)', iconBg: 'var(--warm-soft)', iconFg: 'var(--warm-text)', sub: 'var(--gray-500)' },
    { bg: '#fff', fg: 'var(--gray-900)', iconBg: 'var(--warm-soft)', iconFg: 'var(--warm-text)', sub: 'var(--gray-500)' },
  ];

  // Primary FAB target: template paling-sering dibuat (fallback: 'muat', atau first template)
  const fabTarget = featured[0]?.code || 'muat';
  const FabIcon = getIconComp('camera');

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f3f5ea', paddingBottom: 100 }}>
      {/* Status strip — angka personal (menggantikan weather) */}
      <div style={{ padding: '14px 20px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 38, fontWeight: 600, letterSpacing: '-0.03em', lineHeight: 1, color: 'var(--gray-900)', fontVariantNumeric: 'tabular-nums' }}>{kpi.today}</div>
          <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--success)', display: 'inline-block' }} />
              {kpi.approved} disetujui
            </span>
            <span style={{ color: 'var(--gray-400)' }}>·</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: 'var(--warning)', display: 'inline-block' }} />
              {kpi.waiting} menunggu
            </span>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)', padding: '6px 10px', background: 'var(--surface)', borderRadius: 999, boxShadow: 'var(--shadow-xs)' }}>
          <span style={{ width: 20, height: 20, borderRadius: 999, background: 'var(--warm-soft)', color: 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon.Clock size={11} color="currentColor" />
          </span>
          <span style={{ fontVariantNumeric: 'tabular-nums' }}>{time.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>

      {/* Greeting dengan avatar — seperti Plantum */}
      <div style={{ padding: '6px 20px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <Avatar name={profile?.full_name || 'U'} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--gray-900)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {greeting}, {profile?.full_name?.split(' ')[0] || 'PIC'}!
          </div>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 1 }}>Ketuk kartu untuk mulai isi laporan</div>
        </div>
        <Link to="/spv/notifications" style={{ width: 40, height: 40, borderRadius: 999, background: 'var(--surface)', color: 'var(--gray-700)', display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none', boxShadow: 'var(--shadow-xs)', position: 'relative' }}>
          <Icon.Bell size={16} />
          {kpi.waiting > 0 && <span style={{ position: 'absolute', top: 8, right: 10, width: 8, height: 8, borderRadius: 999, background: 'var(--warm)', border: '2px solid #fff' }} />}
        </Link>
      </div>

      {/* Search bar — pill style */}
      <div style={{ padding: '0 20px 18px' }}>
        <div style={{ position: 'relative', background: 'var(--surface)', borderRadius: 999, boxShadow: 'var(--shadow-xs)', display: 'flex', alignItems: 'center', height: 50 }}>
          <span style={{ paddingLeft: 18, paddingRight: 10, color: 'var(--gray-400)' }}><Icon.Search size={16} /></span>
          <input
            type="text"
            placeholder="Cari form laporan..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            style={{ flex: 1, border: 0, background: 'transparent', outline: 'none', fontSize: 14, color: 'var(--gray-900)' }}
          />
          {q && (
            <button type="button" onClick={() => setQ('')} className="edra-icon-btn" style={{ marginRight: 10, background: 'transparent', border: 0, color: 'var(--gray-400)', width: 28, height: 28, borderRadius: 999, cursor: 'pointer' }}>
              <Icon.X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Section title */}
      <div style={{ padding: '0 20px 14px', display: 'flex', alignItems: 'baseline', justifyContent: 'space-between' }}>
        <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em', color: 'var(--gray-900)' }}>Form Harian</h2>
        <Link to="/pic/history" style={{ fontSize: 12, color: 'var(--gray-500)', textDecoration: 'none', fontWeight: 500 }}>Riwayat →</Link>
      </div>

      {/* Loading skeleton */}
      {!loadedTpl && (
        <div style={{ padding: '0 20px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 20, height: 150 }}>
              <Skeleton width={44} height={44} radius={12} />
              <div style={{ marginTop: 20 }}><Skeleton width="70%" height={14} /></div>
              <div style={{ marginTop: 6 }}><Skeleton width="50%" height={11} /></div>
            </div>
          ))}
        </div>
      )}

      {/* Empty state */}
      {loadedTpl && templates.length === 0 && (
        <div style={{ padding: '0 20px 20px' }}>
          <div className="card" style={{ borderRadius: 'var(--r-mobile)' }}>
            <EmptyState
              icon={Icon.List}
              title="Belum ada form aktif"
              description="Hubungi admin untuk minta akses form."
              compact
            />
          </div>
        </div>
      )}

      {/* Featured grid 2x2 — Plantum style tiles */}
      {loadedTpl && featured.length > 0 && (
        <div style={{ padding: '0 20px 20px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {featured.map((t, i) => {
            const v = tileVariants[i % tileVariants.length];
            const IconC = getIconComp(iconFor(t));
            const to = t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code;
            const sub = subtitleByCode[t.code] || (t.group_name || 'Form laporan');
            return (
              <Link key={t.code} to={to} style={{
                background: v.bg, color: v.fg, borderRadius: 'var(--r-mobile)', padding: '18px 16px 16px',
                textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 14,
                boxShadow: v.bg === '#fff' ? 'var(--shadow-xs)' : '0 4px 16px rgba(245,166,35,.25)',
                minHeight: 150, position: 'relative', overflow: 'hidden'
              }}>
                {/* Decorative leaf / shape di pojok (subtle) */}
                <div aria-hidden style={{
                  position: 'absolute', right: -16, bottom: -12, width: 110, height: 110, borderRadius: '50% 50% 50% 50% / 40% 60% 40% 60%',
                  background: v.bg === '#fff' ? 'var(--warm-soft)' : 'rgba(255,255,255,.14)', opacity: 0.55, pointerEvents: 'none'
                }} />
                <div style={{
                  width: 44, height: 44, borderRadius: 'var(--r-mobile-sm)', background: v.iconBg, color: v.iconFg,
                  display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative'
                }}>
                  <IconC size={22} color="currentColor" />
                </div>
                <div style={{ position: 'relative' }}>
                  <div style={{ fontSize: 15, fontWeight: 600, letterSpacing: '-0.01em', lineHeight: 1.2 }}>{t.name}</div>
                  <div style={{ fontSize: 11, color: v.sub, marginTop: 4, lineHeight: 1.3 }}>{sub}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Sisa templates per group — compact list */}
      {loadedTpl && restGroups.length > 0 && (
        <>
          <div style={{ padding: '4px 20px 12px' }}>
            <h2 style={{ fontSize: 20, fontWeight: 600, letterSpacing: '-0.02em', color: 'var(--gray-900)' }}>Form Lainnya</h2>
          </div>
          <div style={{ padding: '0 20px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            {restGroups.map(([g, items]) => (
              <section key={g}>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, padding: '0 4px 6px' }}>{g}</div>
                <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile-sm)', overflow: 'hidden', boxShadow: 'var(--shadow-xs)' }}>
                  {items.map((t, i) => {
                    const IconC = getIconComp(iconFor(t));
                    const to = t.code === 'lembur' ? '/pic/lembur' : '/pic/form/' + t.code;
                    return (
                      <Link key={t.code} to={to} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px', textDecoration: 'none', color: 'var(--gray-900)', borderTop: i ? 'var(--border)' : 0 }}>
                        <div style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--warm-soft)', color: 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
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
          </div>
        </>
      )}

      {/* Recent reports */}
      {recent.length > 0 && (
        <div style={{ padding: '4px 20px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 10 }}>
            <h2 style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--gray-900)' }}>Riwayat Terbaru</h2>
            <Link to="/pic/history" style={{ fontSize: 11, color: 'var(--gray-500)', textDecoration: 'none' }}>Semua →</Link>
          </div>
          <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile-sm)', overflow: 'hidden', boxShadow: 'var(--shadow-xs)' }}>
            {recent.map((r, i) => {
              const b = statusBadge(r.status);
              return (
                <div key={r.no} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: i ? 'var(--border)' : 0 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13, fontWeight: 500 }}>{tplNames[r.template_code] || r.template_code}</div>
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{r.no} · {r.tgl}</div>
                  </div>
                  <span className={'badge ' + b.cls}>{b.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* External apps */}
      {apps.length > 0 && (
        <div style={{ padding: '4px 20px 20px' }}>
          <h2 style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--gray-900)', marginBottom: 10 }}>Aplikasi Lain</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {apps.map((a) => (
              <a key={a.id} href={a.url} target="_blank" rel="noopener" style={{ padding: 12, textDecoration: 'none', color: 'var(--gray-900)', display: 'flex', flexDirection: 'column', gap: 6, background: 'var(--surface)', borderRadius: 'var(--r-mobile-sm)', boxShadow: 'var(--shadow-xs)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ width: 28, height: 28, borderRadius: 'var(--r-sm)', background: 'var(--warm-soft)', color: 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 12 }}>{a.name[0]}</div>
                  <Icon.External size={12} color="var(--gray-400)" />
                </div>
                <div style={{ fontSize: 12, fontWeight: 500 }}>{a.name}</div>
                {a.description && <div style={{ fontSize: 10, color: 'var(--gray-500)', display: '-webkit-box', WebkitLineClamp: 1, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.description}</div>}
              </a>
            ))}
          </div>
        </div>
      )}

      {/* SPV/Admin shortcut + Logout */}
      {(profile?.role === 'SPV' || profile?.role === 'ADMIN' || profile?.role === 'MANAGER') && (
        <div style={{ padding: '0 20px 10px' }}>
          <Link to="/spv" style={{ width: '100%', height: 46, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', background: 'var(--surface)', borderRadius: 'var(--r-mobile-sm)', textDecoration: 'none', color: 'var(--gray-900)', fontSize: 13, fontWeight: 500, boxShadow: 'var(--shadow-xs)' }}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ width: 28, height: 28, borderRadius: 'var(--r-sm)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon.ChartBar size={14} color="currentColor" /></span>
              Mode SPV / Admin
            </span>
            <Icon.Chevron size={14} color="var(--gray-400)" />
          </Link>
        </div>
      )}
      <div style={{ padding: '0 20px 20px' }}>
        <button type="button" onClick={signOut} style={{ width: '100%', height: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, background: 'transparent', border: 0, color: 'var(--gray-500)', fontSize: 12, cursor: 'pointer' }}>
          <Icon.LogOut size={13} /> Keluar
        </button>
      </div>

      {/* FAB center (Plantum camera style) — buka form paling sering, nempel di tab bar tengah */}
      {loadedTpl && templates.length > 0 && (
        <button
          type="button"
          onClick={() => nav(fabTarget === 'lembur' ? '/pic/lembur' : '/pic/form/' + fabTarget)}
          aria-label="Buat laporan cepat"
          style={{
            position: 'fixed', bottom: 'calc(24px + env(safe-area-inset-bottom))', left: '50%', transform: 'translateX(-50%)',
            width: 58, height: 58, borderRadius: 999, background: 'var(--warm)', color: '#fff',
            border: '4px solid #fff', boxShadow: '0 6px 20px rgba(245,166,35,.42)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 60,
            padding: 0
          }}
        >
          <FabIcon size={22} color="#fff" />
        </button>
      )}

      <MobileTabBar />
    </div>
  );
}
