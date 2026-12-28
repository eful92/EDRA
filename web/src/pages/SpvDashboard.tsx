import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { VBars, Donut, Bars, Sparkline, ProgressBar } from '../components/Chart';
import { Icon } from '../components/Icon';
import { useAuth } from '../lib/auth';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type Counts = Record<string, { total: number; menunggu: number; disetujui: number; ditolak: number }>;
type Report = { id: string; template_code: string; tgl: string; status: string; submitted_at: string | null; created_by: string };
type Finding = { id: string; status: 'OPEN'|'PROSES'|'SELESAI'; tenggat: string | null };
type Activity = { id: string; no: string; template_code: string; status: string; created_at: string };

const toneColor: Record<string, string> = { blue: '#0369a1', orange: '#c57d00', green: '#0d8a60', purple: '#7c3aed', amber: '#b45309', red: '#d32f2f' };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); }

function StatTile({ label, value, note, trend, accent, spark, sparkColor }: { label: string; value: string | number; note?: string; trend?: number | null; accent?: string; spark?: number[]; sparkColor?: string }) {
  const hasTrend = trend !== undefined && trend !== null && !Number.isNaN(trend);
  return (
    <div className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
        {hasTrend && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 2, fontSize: 11, fontWeight: 600, color: trend! >= 0 ? 'var(--success)' : 'var(--danger)', padding: '2px 6px', background: trend! >= 0 ? 'var(--success-soft)' : 'var(--danger-soft)', borderRadius: 999 }}>
            {trend! >= 0 ? '↑' : '↓'} {Math.abs(trend!)}%
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', color: accent || 'var(--gray-900)', lineHeight: 1 }}>{value}</div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={sparkColor || 'var(--accent)'} width={70} height={22} />}
      </div>
      {note && <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>{note}</div>}
    </div>
  );
}

function statusBadge(s: string) {
  if (s === 'APPROVED') return <span className="badge badge-success">Disetujui</span>;
  if (s === 'REJECTED') return <span className="badge badge-danger">Ditolak</span>;
  if (s === 'SUBMITTED') return <span className="badge badge-warning">Menunggu</span>;
  return <span className="badge">{s}</span>;
}

function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10, marginTop: 4 }}>
      <h2 style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6 }}>{children}</h2>
      {aside}
    </div>
  );
}

export default function SpvDashboard() {
  const { profile } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [today, setToday] = useState(0);
  const [yesterday, setYesterday] = useState(0);
  const [slaAtRisk, setSlaAtRisk] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [weekly, setWeekly] = useState<{ label: string; value: number }[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [range, setRange] = useState<'7d'|'30d'|'ytd'>('30d');

  async function loadAll() {
    setRefreshing(true);
    const { data: tplData } = await supabase.from('report_templates').select('code,name,group_name,tone').eq('is_active', true).order('group_name');
    const list = (tplData as Template[]) ?? [];
    setTemplates(list);
    const countsData = await Promise.all(list.map(async (t) => {
      const [a, w, ok, no] = await Promise.all([
        supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code),
        supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'SUBMITTED'),
        supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'APPROVED'),
        supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', t.code).eq('status', 'REJECTED')
      ]);
      return [t.code, { total: a.count ?? 0, menunggu: w.count ?? 0, disetujui: ok.count ?? 0, ditolak: no.count ?? 0 }] as const;
    }));
    setCounts(Object.fromEntries(countsData));
    const t0 = iso(new Date());
    const t1 = daysAgo(1);
    const daysBack = range === '7d' ? 7 : range === '30d' ? 30 : 365;
    const [tc, yc, sc, fd, ra, act] = await Promise.all([
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('tgl', t0),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('tgl', t1),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('status', 'SUBMITTED').lt('submitted_at', new Date(Date.now() - 4 * 3600 * 1000).toISOString()),
      supabase.from('report_findings').select('id,status,tenggat').in('status', ['OPEN','PROSES']).limit(500),
      supabase.from('reports').select('id,template_code,tgl,status,submitted_at,created_by').gte('tgl', daysAgo(daysBack)).lte('tgl', t0).limit(5000),
      supabase.from('reports').select('id,no,template_code,status,created_at').order('created_at', { ascending: false }).limit(10)
    ]);
    setToday(tc.count ?? 0);
    setYesterday(yc.count ?? 0);
    setSlaAtRisk(sc.count ?? 0);
    setFindings((fd.data as Finding[]) ?? []);
    const rowsAll = (ra.data as Report[]) ?? [];
    setActivities((act.data as Activity[]) ?? []);
    const buckets: Record<string, number> = {};
    rowsAll.forEach((r) => { const key = r.tgl.slice(5); buckets[key] = (buckets[key] || 0) + 1; });
    const sortedKeys = Object.keys(buckets).sort().slice(-14);
    setWeekly(sortedKeys.map((k) => ({ label: k.slice(-2), value: buckets[k] })));
    setLastRefresh(new Date());
    setRefreshing(false);
  }
  useEffect(() => { loadAll(); const h = setInterval(loadAll, 2 * 60 * 1000); return () => clearInterval(h); /* eslint-disable-next-line */ }, [range]);

  const total = Object.values(counts).reduce((a, c) => a + c.total, 0);
  const menunggu = Object.values(counts).reduce((a, c) => a + c.menunggu, 0);
  const disetujui = Object.values(counts).reduce((a, c) => a + c.disetujui, 0);
  const ditolak = Object.values(counts).reduce((a, c) => a + c.ditolak, 0);
  const overdueFindings = useMemo(() => findings.filter((f) => f.tenggat && f.tenggat < iso(new Date())).length, [findings]);
  const dayChange = yesterday ? Math.round(((today - yesterday) / yesterday) * 100) : null;
  const okRate = total ? Math.round((disetujui / total) * 100) : 0;
  const rejectRate = total ? Math.round((ditolak / total) * 100) : 0;

  const sparkValues = weekly.map((w) => w.value);
  const donutItems = templates.map((t) => ({ label: t.name, value: counts[t.code]?.total ?? 0, color: toneColor[t.tone || 'blue'] }));

  const greeting = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };

  return (
    <Shell>
      {/* Page header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 12, color: 'var(--gray-500)', fontWeight: 500 }}>{greeting()}, {profile?.full_name?.split(' ')[0] || 'SPV'}</div>
          <h1 style={{ marginTop: 2 }}>Dashboard</h1>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
            {(['7d','30d','ytd'] as const).map((p) => (
              <button key={p} type="button" onClick={() => setRange(p)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: range === p ? 'var(--gray-100)' : 'transparent', color: range === p ? 'var(--gray-900)' : 'var(--gray-600)' }}>
                {p === '7d' ? '7 hari' : p === '30d' ? '30 hari' : 'YTD'}
              </button>
            ))}
          </div>
          <button type="button" onClick={loadAll} disabled={refreshing} className="btn" title={'Diperbarui ' + lastRefresh.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}>
            <Icon.Refresh size={13} /> {refreshing ? 'Memuat' : 'Refresh'}
          </button>
          <Link to="/spv/cetak" className="btn btn-primary">Cetak Laporan</Link>
        </div>
      </div>

      {/* Alert banner — conditional */}
      {slaAtRisk > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--danger-soft)', border: '1px solid rgba(211,47,47,.18)', borderRadius: 'var(--r-lg)', marginBottom: 14 }}>
          <div style={{ width: 28, height: 28, borderRadius: 'var(--r-md)', background: 'var(--danger)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Icon.Alert size={14} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{slaAtRisk} laporan lewat SLA 4 jam</div>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 1 }}>Perlu review segera untuk cegah bottleneck.</div>
          </div>
          <Link to="/spv/review/muat" className="btn">Review sekarang</Link>
        </div>
      )}

      {/* Overview */}
      <SectionTitle>Overview</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        <StatTile
          label="Total Laporan"
          value={total.toLocaleString('id-ID')}
          note={range === '7d' ? '7 hari terakhir' : range === '30d' ? '30 hari terakhir' : 'Year-to-date'}
          spark={sparkValues}
          sparkColor="var(--accent)"
        />
        <StatTile
          label="Hari Ini"
          value={today}
          trend={dayChange}
          note={'vs ' + yesterday + ' kemarin'}
          spark={sparkValues.slice(-7)}
          sparkColor={dayChange !== null && dayChange >= 0 ? 'var(--success)' : 'var(--danger)'}
        />
        <StatTile
          label="Lewat SLA 4j"
          value={slaAtRisk}
          accent={slaAtRisk > 0 ? 'var(--danger)' : undefined}
          note={slaAtRisk > 0 ? 'Perlu review' : 'Semua on-track'}
        />
        <StatTile
          label="Approval Rate"
          value={okRate + '%'}
          note={disetujui + ' dari ' + total}
          accent={okRate >= 80 ? 'var(--success)' : okRate >= 60 ? 'var(--warning)' : 'var(--danger)'}
        />
      </div>

      {/* Approval breakdown — modern progress tiles */}
      <SectionTitle aside={<Link to="/spv/cetak" style={{ fontSize: 11, fontWeight: 500 }}>Lihat semua laporan</Link>}>Approval Breakdown</SectionTitle>
      <div className="card" style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--gray-600)' }}>Disetujui</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--success)' }}>{okRate}%</span>
            </div>
            <ProgressBar value={okRate} color="var(--success)" />
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{disetujui} laporan</div>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--gray-600)' }}>Menunggu</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--warning)' }}>{total ? Math.round(menunggu / total * 100) : 0}%</span>
            </div>
            <ProgressBar value={menunggu} max={total || 1} color="var(--warning)" />
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{menunggu} laporan</div>
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <span style={{ fontSize: 12, color: 'var(--gray-600)' }}>Ditolak</span>
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger)' }}>{rejectRate}%</span>
            </div>
            <ProgressBar value={ditolak} max={total || 1} color="var(--danger)" />
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{ditolak} laporan</div>
          </div>
        </div>
      </div>

      {/* Performance charts */}
      <SectionTitle>Performance</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 20 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 2 }}>
            <h2>Volume Harian</h2>
            <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{range === '7d' ? '7 hari' : range === '30d' ? '14 hari terbaru' : 'YTD'}</span>
          </div>
          <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 2 }}>
            {weekly.reduce((a, b) => a + b.value, 0)}
            <span style={{ fontSize: 12, color: 'var(--gray-500)', fontWeight: 500, marginLeft: 6 }}>laporan</span>
          </div>
          <div style={{ marginTop: 14 }}>
            <VBars items={weekly} color="var(--accent)" height={160} />
          </div>
        </div>

        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
            <h2>Per Jenis Laporan</h2>
            <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{templates.length} template</span>
          </div>
          <Donut items={donutItems} size={150} />
        </div>
      </div>

      {/* Review per template bars + findings */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 20 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2>Review per Template</h2>
            <Link to="/spv/cetak" style={{ fontSize: 11, fontWeight: 500 }}>Semua</Link>
          </div>
          <Bars items={templates.map((t) => ({ label: t.name.split(' ')[0], value: counts[t.code]?.total ?? 0 }))} color="var(--accent)" />
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2>Tindak Lanjut</h2>
            <Link to="/spv/abnormal" style={{ fontSize: 11, fontWeight: 500 }}>Detail</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              { label: 'Open', value: findings.filter((f) => f.status === 'OPEN').length, dot: 'var(--danger)' },
              { label: 'Proses', value: findings.filter((f) => f.status === 'PROSES').length, dot: 'var(--warning)' },
              { label: 'Lewat Tenggat', value: overdueFindings, dot: 'var(--danger)' },
            ].map((f) => (
              <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 'var(--r-md)', background: 'var(--gray-50)', border: 'var(--border)' }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: f.dot, flexShrink: 0 }} />
                <span style={{ flex: 1, fontSize: 13, color: 'var(--gray-800)' }}>{f.label}</span>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{f.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Activity */}
      <SectionTitle aside={<span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{activities.length} aktivitas</span>}>Aktivitas Terbaru</SectionTitle>
      <div className="card" style={{ padding: 0, marginBottom: 20, overflow: 'hidden' }}>
        {activities.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Belum ada aktivitas.</div>
        ) : (
          activities.map((a, i) => (
            <Link key={a.id} to={'/spv/review/' + a.template_code} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', borderTop: i ? 'var(--border)' : 0, color: 'var(--gray-900)', textDecoration: 'none' }}>
              <span style={{ width: 6, height: 6, borderRadius: 999, background: a.status === 'APPROVED' ? 'var(--success)' : a.status === 'REJECTED' ? 'var(--danger)' : 'var(--warning)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.no}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 1 }}>{a.template_code.toUpperCase()} · {new Date(a.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
              </div>
              {statusBadge(a.status)}
              <Icon.Chevron size={14} color="var(--gray-400)" />
            </Link>
          ))
        )}
      </div>

      {/* Per template */}
      <SectionTitle>Review per Laporan</SectionTitle>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {templates.map((t) => {
          const c = counts[t.code] ?? { total: 0, menunggu: 0, disetujui: 0, ditolak: 0 };
          const pctOk = c.total ? Math.round(c.disetujui / c.total * 100) : 0;
          return (
            <Link key={t.code} to={'/spv/review/' + t.code} className="card" style={{ padding: 14, textDecoration: 'none', color: 'var(--gray-900)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{t.name}</div>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 }}>{t.group_name}</div>
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <div style={{ fontSize: 22, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1 }}>{c.total}</div>
                {c.menunggu > 0 && <span style={{ fontSize: 11, color: 'var(--warning)', fontWeight: 500 }}>+{c.menunggu} tunggu</span>}
              </div>
              <div>
                <ProgressBar value={pctOk} color={pctOk >= 80 ? 'var(--success)' : pctOk >= 60 ? 'var(--warning)' : 'var(--danger)'} height={4} />
                <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4, display: 'flex', justifyContent: 'space-between' }}>
                  <span>Approval {pctOk}%</span>
                  {c.ditolak > 0 && <span style={{ color: 'var(--danger)' }}>{c.ditolak} tolak</span>}
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
