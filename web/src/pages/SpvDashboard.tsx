import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { VBars, Donut, Bars } from '../components/Chart';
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

function Stat({ label, value, note, trend, accent }: { label: string; value: string | number; note?: string; trend?: number; accent?: string }) {
  return (
    <div className="card" style={{ padding: 16 }}>
      <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
        <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', color: accent || 'var(--gray-900)' }}>{value}</div>
        {trend !== undefined && trend !== null && (
          <span style={{ fontSize: 11, fontWeight: 500, color: trend >= 0 ? 'var(--success)' : 'var(--danger)' }}>
            {trend >= 0 ? '+' : ''}{trend}%
          </span>
        )}
      </div>
      {note && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{note}</div>}
    </div>
  );
}

function statusBadge(s: string) {
  if (s === 'APPROVED') return <span className="badge badge-success">Disetujui</span>;
  if (s === 'REJECTED') return <span className="badge badge-danger">Ditolak</span>;
  if (s === 'SUBMITTED') return <span className="badge badge-warning">Menunggu</span>;
  return <span className="badge">{s}</span>;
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

  const donutItems = templates.map((t) => ({ label: t.name, value: counts[t.code]?.total ?? 0, color: toneColor[t.tone || 'blue'] }));

  return (
    <Shell>
      {/* Page header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Dashboard</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
            {profile?.full_name?.split(' ')[0]} · diperbarui {lastRefresh.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: '#fff', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
            {(['7d','30d','ytd'] as const).map((p) => (
              <button key={p} type="button" onClick={() => setRange(p)} style={{ height: 28, padding: '0 10px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: range === p ? 'var(--gray-100)' : 'transparent', color: range === p ? 'var(--gray-900)' : 'var(--gray-600)' }}>
                {p === '7d' ? '7 hari' : p === '30d' ? '30 hari' : 'YTD'}
              </button>
            ))}
          </div>
          <button type="button" onClick={loadAll} disabled={refreshing} className="btn">
            <Icon.Refresh size={13} /> {refreshing ? 'Memuat' : 'Refresh'}
          </button>
          <Link to="/spv/cetak" className="btn btn-primary">Cetak Laporan</Link>
        </div>
      </div>

      {/* Stat tiles */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 20 }}>
        <Stat label="Total Laporan" value={total.toLocaleString('id-ID')} note={range === '7d' ? '7 hari' : range === '30d' ? '30 hari' : 'YTD'} />
        <Stat label="Hari Ini" value={today} trend={dayChange ?? undefined} note={'vs ' + yesterday + ' kemarin'} />
        <Stat label="Lewat SLA 4j" value={slaAtRisk} accent={slaAtRisk > 0 ? 'var(--danger)' : undefined} note="Perlu review" />
        <Stat label="Approval Rate" value={okRate + '%'} note={disetujui + ' dari ' + total} accent={okRate >= 80 ? 'var(--success)' : undefined} />
      </div>

      {/* Row 2 — chart + donut */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 20 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2>Status Laporan</h2>
          </div>
          {/* Flat distribusi 4 status */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 20 }}>
            {[
              { label: 'Menunggu', value: menunggu, color: 'var(--warning)' },
              { label: 'Disetujui', value: disetujui, color: 'var(--success)' },
              { label: 'Ditolak', value: ditolak, color: 'var(--danger)' },
              { label: 'Total', value: total, color: 'var(--gray-700)' },
            ].map((s) => (
              <div key={s.label} style={{ padding: 10, borderRadius: 'var(--r-md)', background: 'var(--gray-50)', border: 'var(--border)' }}>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.4 }}>{s.label}</div>
                <div style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4, color: s.color }}>{s.value}</div>
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 8, fontWeight: 500 }}>Volume Harian · {range === '7d' ? '7 hari' : range === '30d' ? '30 hari' : 'YTD'}</div>
          <VBars items={weekly} color="var(--accent)" height={150} />
        </div>

        <div className="card" style={{ padding: 16 }}>
          <h2 style={{ marginBottom: 12 }}>Per Jenis Laporan</h2>
          <Donut items={donutItems} size={160} />
        </div>
      </div>

      {/* Row 3 — review bars + findings */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 20 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2>Review per Template</h2>
            <Link to="/spv/cetak" style={{ fontSize: 12 }}>Lihat semua</Link>
          </div>
          <Bars items={templates.map((t) => ({ label: t.name.split(' ')[0], value: counts[t.code]?.total ?? 0 }))} color="var(--accent)" />
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <h2>Tindak Lanjut</h2>
            <Link to="/spv/abnormal" style={{ fontSize: 12 }}>Detail</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {[
              { label: 'Open', value: findings.filter((f) => f.status === 'OPEN').length, dot: 'var(--danger)' },
              { label: 'Proses', value: findings.filter((f) => f.status === 'PROSES').length, dot: 'var(--warning)' },
              { label: 'Lewat Tenggat', value: overdueFindings, dot: 'var(--danger)' },
            ].map((f) => (
              <div key={f.label} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', borderRadius: 'var(--r-md)', border: 'var(--border)' }}>
                <span style={{ width: 8, height: 8, borderRadius: 999, background: f.dot }} />
                <span style={{ flex: 1, fontSize: 13 }}>{f.label}</span>
                <span style={{ fontSize: 14, fontWeight: 600 }}>{f.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Activity */}
      <div className="card" style={{ padding: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h2>Aktivitas Terbaru</h2>
          <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{activities.length} laporan</span>
        </div>
        {activities.length === 0 ? (
          <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>Belum ada aktivitas.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            {activities.map((a, i) => (
              <Link key={a.id} to={'/spv/review/' + a.template_code} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 2px', borderTop: i ? 'var(--border)' : 0, color: 'var(--gray-900)' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500 }}>{a.no}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{a.template_code.toUpperCase()} · {new Date(a.created_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
                </div>
                {statusBadge(a.status)}
                <Icon.Chevron size={14} color="var(--gray-400)" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Per template grid */}
      <div style={{ marginBottom: 12 }}>
        <h2>Review per Laporan</h2>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
        {templates.map((t) => {
          const c = counts[t.code] ?? { total: 0, menunggu: 0, disetujui: 0, ditolak: 0 };
          return (
            <Link key={t.code} to={'/spv/review/' + t.code} className="card" style={{ padding: 14, textDecoration: 'none', color: 'var(--gray-900)', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 500 }}>{t.name}</div>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 }}>{t.group_name}</div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                <div>
                  <div style={{ fontSize: 9, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 500 }}>Total</div>
                  <div style={{ fontSize: 15, fontWeight: 600 }}>{c.total}</div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 500 }}>Tunggu</div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: c.menunggu > 0 ? 'var(--warning)' : undefined }}>{c.menunggu}</div>
                </div>
                <div>
                  <div style={{ fontSize: 9, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 500 }}>Tolak</div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: c.ditolak > 0 ? 'var(--danger)' : undefined }}>{c.ditolak}</div>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
