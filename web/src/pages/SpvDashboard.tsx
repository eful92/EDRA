import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { KPI, VBars, Donut, Bars } from '../components/Chart';
import { useAuth } from '../lib/auth';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type Counts = Record<string, { total: number; menunggu: number; disetujui: number; ditolak: number }>;
type Report = { id: string; template_code: string; tgl: string; status: string; submitted_at: string | null; created_by: string };
type Finding = { id: string; status: 'OPEN'|'PROSES'|'SELESAI'; tenggat: string | null };
type Activity = { id: string; no: string; template_code: string; status: string; created_at: string };

const toneColor: Record<string, string> = { blue: '#0d9488', orange: '#f59e0b', green: '#10b981', purple: '#8b5cf6', amber: '#f97316', red: '#ef4444' };
const toneIcon: Record<string, string> = { muat: '🚚', penyok: '⚠', cuci: '💧', meter: '📊', lembur: '⏱' };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); }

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

  const pipelineStages = [
    { label: 'DRAFT', count: 0, color: '#64748b' },
    { label: 'SUBMITTED', count: menunggu, color: '#f59e0b' },
    { label: 'REVIEWED', count: 0, color: '#06b6d4' },
    { label: 'APPROVED', count: disetujui, color: '#0d9488' },
    { label: 'REJECTED', count: ditolak, color: '#ef4444' },
  ];
  const pipelineTotal = pipelineStages.reduce((a, s) => a + s.count, 0) || 1;

  const donutItems = templates.map((t) => ({ label: t.name, value: counts[t.code]?.total ?? 0, color: toneColor[t.tone || 'blue'] }));
  const statusColor = (s: string) => s === 'APPROVED' ? '#0d8a60' : s === 'REJECTED' ? '#ef4444' : '#f59e0b';

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20, gap: 14, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, color: '#1a2847', fontWeight: 800 }}>Selamat datang, {profile?.full_name?.split(' ')[0] || 'SPV'}! 👋</h1>
          <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>Ringkasan operasional warehouse hari ini.</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: '#fff', border: '1px solid #e5eaf0', borderRadius: 10, padding: 3 }}>
            {(['7d','30d','ytd'] as const).map((p) => (
              <button key={p} type="button" onClick={() => setRange(p)} style={{ minHeight: 32, padding: '0 14px', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, background: range === p ? '#0d9488' : 'transparent', color: range === p ? '#fff' : '#64748b' }}>{p === '7d' ? '7 Hari' : p === '30d' ? '30 Hari' : 'YTD'}</button>
            ))}
          </div>
          <button type="button" onClick={loadAll} disabled={refreshing} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #e5eaf0', background: '#fff', borderRadius: 10, fontWeight: 600, cursor: refreshing ? 'default' : 'pointer', fontSize: 12, color: '#1a2847' }}>{refreshing ? '⟳ Memuat...' : '⟳ Refresh'}</button>
          <Link to="/spv/cetak" style={{ minHeight: 36, padding: '0 14px', background: '#0d9488', color: '#fff', border: 0, borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: 12, textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }}>🖨 Cetak Laporan</Link>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 20 }}>
        <KPI label="Total Laporan" value={total.toLocaleString('id-ID')} color="#0d9488" icon="▦" note={lastRefresh.toLocaleTimeString('id-ID')} trend={dayChange ?? undefined} />
        <KPI label="Hari Ini" value={today} color="#1a2847" icon="☀" note={yesterday + ' kemarin'} />
        <KPI label="Lewat SLA 4j" value={slaAtRisk} color={slaAtRisk > 0 ? '#ef4444' : '#0d8a60'} icon="⏱" note="Perlu review segera" />
        <KPI label="Tingkat Setujui" value={okRate + '%'} color="#10b981" icon="✓" note={disetujui + ' dari ' + total} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 20 }}>
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div><h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Pipeline Status Laporan</h2><div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Distribusi status aktif</div></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 0 }}>
            {pipelineStages.map((s, i) => (
              <div key={s.label} style={{ position: 'relative' }}>
                <div style={{ background: s.color + '15', borderLeft: '4px solid ' + s.color, padding: '14px 12px', position: 'relative', clipPath: i === pipelineStages.length - 1 ? 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 10px 50%)' : i === 0 ? 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)' : 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%, 10px 50%)' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: s.color, letterSpacing: 0.5 }}>{s.label}</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: '#1a2847', marginTop: 4 }}>{s.count}</div>
                  <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{pipelineTotal ? Math.round(s.count / pipelineTotal * 100) : 0}%</div>
                </div>
              </div>
            ))}
          </div>

          <div style={{ marginTop: 20, paddingTop: 20, borderTop: '1px solid #f1f5f9' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 13, color: '#1a2847', fontWeight: 700 }}>Volume Harian · {range === '7d' ? '7 hari' : range === '30d' ? '30 hari' : 'Year to date'}</h3>
            </div>
            <VBars items={weekly} color="#0d9488" height={160} />
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div><h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Distribusi per Jenis</h2><div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>Total laporan masuk</div></div>
          </div>
          <Donut items={donutItems} size={180} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 20 }}>
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Review per Template</h2>
            <Link to="/spv/cetak" style={{ fontSize: 12, color: '#0d9488', textDecoration: 'none', fontWeight: 700 }}>Lihat Semua →</Link>
          </div>
          <Bars items={templates.map((t) => ({ label: t.name.split(' ')[0], value: counts[t.code]?.total ?? 0 }))} color="#0d9488" />
        </div>
        <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Tindak Lanjut</h2>
            <Link to="/spv/abnormal" style={{ fontSize: 12, color: '#0d9488', textDecoration: 'none', fontWeight: 700 }}>View →</Link>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ background: '#fdd4d6', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#ef4444', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{findings.filter((f) => f.status === 'OPEN').length}</div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 700, color: '#1a2847' }}>OPEN</div><div style={{ fontSize: 11, color: '#64748b' }}>Belum ditangani</div></div>
            </div>
            <div style={{ background: '#fef3c7', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#f59e0b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{findings.filter((f) => f.status === 'PROSES').length}</div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 700, color: '#1a2847' }}>PROSES</div><div style={{ fontSize: 11, color: '#64748b' }}>Sedang ditangani</div></div>
            </div>
            <div style={{ background: '#fdd4d6', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 10, background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{overdueFindings}</div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 700, color: '#1a2847' }}>Lewat Tenggat</div><div style={{ fontSize: 11, color: '#64748b' }}>Butuh perhatian</div></div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 20, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div><h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Timeline Aktivitas</h2><div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>10 laporan terbaru</div></div>
          <Link to="/spv/review/muat" style={{ fontSize: 12, color: '#0d9488', textDecoration: 'none', fontWeight: 700 }}>Lihat Semua →</Link>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14 }}>
          {activities.slice(0, 5).map((a) => (
            <Link key={a.id} to={'/spv/review/' + a.template_code} style={{ textDecoration: 'none', color: '#1a2847', background: '#f5f7fa', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: statusColor(a.status), color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{toneIcon[a.template_code] || '📄'}</div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{a.no}</div>
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{a.template_code.toUpperCase()}</div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                <span style={{ fontSize: 9, color: statusColor(a.status), fontWeight: 700 }}>{a.status}</span>
                <span style={{ fontSize: 10, color: '#64748b' }}>{new Date(a.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short' })}</span>
              </div>
            </Link>
          ))}
          {activities.length === 0 && <div style={{ gridColumn: 'span 5', padding: 20, textAlign: 'center', color: '#64748b', fontSize: 13 }}>Belum ada aktivitas.</div>}
        </div>
      </div>

      <div style={{ marginBottom: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 style={{ margin: 0, fontSize: 15, color: '#1a2847' }}>Buka Review per Laporan</h2>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 14 }}>
        {templates.map((t) => {
          const c = counts[t.code] ?? { total: 0, menunggu: 0, disetujui: 0, ditolak: 0 };
          const color = toneColor[t.tone || 'blue'];
          return (
            <Link key={t.code} to={'/spv/review/' + t.code} style={{ background: '#fff', border: '1px solid #e5eaf0', borderRadius: 14, padding: 16, textDecoration: 'none', color: '#1a2847', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div style={{ width: 40, height: 40, borderRadius: 10, background: color + '20', color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800 }}>{toneIcon[t.code] || '●'}</div>
                <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 13, display: 'block' }}>{t.name}</b><div style={{ fontSize: 10, color: '#64748b', marginTop: 2 }}>{t.group_name}</div></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                <div><div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Total</div><div style={{ fontSize: 18, fontWeight: 800 }}>{c.total}</div></div>
                <div><div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Tunggu</div><div style={{ fontSize: 18, fontWeight: 800, color: c.menunggu > 0 ? '#f59e0b' : '#1a2847' }}>{c.menunggu}</div></div>
                <div><div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>Tolak</div><div style={{ fontSize: 18, fontWeight: 800, color: c.ditolak > 0 ? '#ef4444' : '#1a2847' }}>{c.ditolak}</div></div>
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
