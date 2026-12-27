import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { KPI, Bars } from '../components/Chart';

type Template = { code: string; name: string; group_name: string | null; tone: string | null };
type Counts = Record<string, { total: number; menunggu: number; disetujui: number; ditolak: number }>;
type Report = { id: string; template_code: string; tgl: string; status: string; submitted_at: string | null };
type Finding = { id: string; status: 'OPEN'|'PROSES'|'SELESAI'; tenggat: string | null };
type Activity = { id: string; no: string; template_code: string; status: string; created_at: string };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return iso(d); }

const toneColor: Record<string, string> = { blue: '#1769aa', orange: '#bd6a17', green: '#16845b', purple: '#7351b5', amber: '#d98a2b' };

export default function SpvDashboard() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [counts, setCounts] = useState<Counts>({});
  const [today, setToday] = useState(0);
  const [yesterday, setYesterday] = useState(0);
  const [slaAtRisk, setSlaAtRisk] = useState(0);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [weekly, setWeekly] = useState<{ label: string; value: number }[]>([]);
  const [rowsAll, setRowsAll] = useState<Report[]>([]);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [refreshing, setRefreshing] = useState(false);
  const [activities, setActivities] = useState<Activity[]>([]);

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
    const [tc, yc, sc, fd, ra, act] = await Promise.all([
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('tgl', t0),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('tgl', t1),
      supabase.from('reports').select('*', { count: 'exact', head: true }).eq('status', 'SUBMITTED').lt('submitted_at', new Date(Date.now() - 4 * 3600 * 1000).toISOString()),
      supabase.from('report_findings').select('id,status,tenggat').in('status', ['OPEN','PROSES']).limit(500),
      supabase.from('reports').select('id,template_code,tgl,status,submitted_at').gte('tgl', daysAgo(7)).lte('tgl', t0).limit(2000),
      supabase.from('reports').select('id,no,template_code,status,created_at').order('created_at', { ascending: false }).limit(10)
    ]);
    setActivities((act.data as Activity[]) ?? []);
    setToday(tc.count ?? 0);
    setYesterday(yc.count ?? 0);
    setSlaAtRisk(sc.count ?? 0);
    setFindings((fd.data as Finding[]) ?? []);
    setRowsAll((ra.data as Report[]) ?? []);
    setLastRefresh(new Date());
    setRefreshing(false);
  }

  useEffect(() => {
    loadAll();
    const h = setInterval(loadAll, 2 * 60 * 1000);
    return () => clearInterval(h);
  }, []);

  useEffect(() => {
    const names = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
    const b: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));
    rowsAll.forEach((r) => { b[names[new Date(r.tgl).getDay()]]++; });
    setWeekly(names.map((n) => ({ label: n, value: b[n] })));
  }, [rowsAll]);

  const total = Object.values(counts).reduce((a, c) => a + c.total, 0);
  const menunggu = Object.values(counts).reduce((a, c) => a + c.menunggu, 0);
  const disetujui = Object.values(counts).reduce((a, c) => a + c.disetujui, 0);
  const ditolak = Object.values(counts).reduce((a, c) => a + c.ditolak, 0);

  const overdueFindings = useMemo(() => findings.filter((f) => f.tenggat && f.tenggat < iso(new Date())).length, [findings]);
  const dayChange = yesterday ? Math.round(((today - yesterday) / yesterday) * 100) : null;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 22 }}>Dashboard Utama</h1>
          <div style={{ fontSize: 13, color: '#5b6b80' }}>Ringkasan semua laporan · {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#5b6b80' }}>Update: {lastRefresh.toLocaleTimeString('id-ID')}</span>
          <button type="button" onClick={loadAll} disabled={refreshing} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: refreshing ? 'default' : 'pointer', fontSize: 12 }}>{refreshing ? '⟳ Memuat...' : '⟳ Refresh'}</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, marginBottom: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>Hari ini</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#102b46' }}>{today}</div>
          <div style={{ fontSize: 11, color: dayChange != null && dayChange >= 0 ? '#0f6b48' : '#a8292f' }}>
            {dayChange != null ? (dayChange >= 0 ? '▲ ' : '▼ ') + Math.abs(dayChange) + '% vs kemarin (' + yesterday + ')' : 'Belum ada data kemarin'}
          </div>
        </div>
        <Link to="/spv/review/muat" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div style={{ background: '#fff', border: '1px solid ' + (slaAtRisk > 0 ? '#fdd4d6' : '#e3e9f0'), borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>Lewat SLA 4j</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: slaAtRisk > 0 ? '#c43d42' : '#0f6b48' }}>{slaAtRisk}</div>
            <div style={{ fontSize: 11, color: '#5b6b80' }}>Review perlu segera</div>
          </div>
        </Link>
        <Link to="/spv/abnormal" style={{ textDecoration: 'none', color: 'inherit' }}>
          <div style={{ background: '#fff', border: '1px solid ' + (overdueFindings > 0 ? '#fdd4d6' : '#e3e9f0'), borderRadius: 12, padding: 14 }}>
            <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>Abnormal open</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: overdueFindings > 0 ? '#c43d42' : '#a85c10' }}>{findings.length}</div>
            <div style={{ fontSize: 11, color: '#5b6b80' }}>{overdueFindings} lewat tenggat</div>
          </div>
        </Link>
        <KPI label="Menunggu review" value={menunggu} color="#a85c10" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
        <KPI label="Total laporan" value={total} color="#102b46" />
        <KPI label="Disetujui" value={disetujui} color="#16845b" />
        <KPI label="Ditolak" value={ditolak} color="#c43d42" />
        <KPI label="% disetujui" value={total ? Math.round((disetujui / total) * 100) + '%' : '—'} color="#16845b" />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 3fr', gap: 14, marginBottom: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <b style={{ fontSize: 14 }}>Volume 7 hari terakhir</b>
          <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 8 }}>Semua template dijumlahkan per hari</div>
          <Bars items={weekly} color="#1769aa" />
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <b style={{ fontSize: 14 }}>Volume per laporan (total)</b>
          <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 8 }}>Sejak awal pencatatan</div>
          <Bars items={templates.map((t) => ({ label: t.name, value: counts[t.code]?.total ?? 0 }))} />
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, marginBottom: 14, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #e3e9f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: 14 }}>📡 Aktivitas terbaru</b>
          <span style={{ fontSize: 11, color: '#5b6b80' }}>{activities.length} laporan terakhir</span>
        </div>
        <div style={{ maxHeight: 220, overflowY: 'auto' }}>
          {activities.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 13 }}>Belum ada aktivitas.</div>}
          {activities.map((a) => {
            const color = a.status === 'APPROVED' ? '#0f6b48' : a.status === 'REJECTED' ? '#a8292f' : '#a85c10';
            return (
              <Link key={a.id} to={'/spv/review/' + a.template_code} style={{ display: 'flex', gap: 10, padding: '10px 16px', borderTop: '1px solid #e3e9f0', fontSize: 12, textDecoration: 'none', color: '#172536', alignItems: 'center' }}>
                <span style={{ width: 8, height: 8, borderRadius: 4, background: color }}></span>
                <b style={{ minWidth: 100 }}>{a.no}</b>
                <span style={{ color: '#5b6b80', flex: 1 }}>{a.template_code.toUpperCase()}</span>
                <span style={{ background: color + '20', color, fontSize: 10, fontWeight: 700, padding: '2px 8px', borderRadius: 10 }}>{a.status}</span>
                <span style={{ fontSize: 10, color: '#5b6b80', minWidth: 110, textAlign: 'right' }}>{new Date(a.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span>
              </Link>
            );
          })}
        </div>
      </div>

      <div style={{ marginBottom: 8, fontSize: 13, color: '#5b6b80', fontWeight: 700 }}>Buka review per laporan</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
        {templates.map((t) => {
          const c = counts[t.code] ?? { total: 0, menunggu: 0, disetujui: 0, ditolak: 0 };
          const color = toneColor[t.tone || 'blue'];
          return (
            <Link key={t.code} to={'/spv/review/' + t.code} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, textDecoration: 'none', color: '#172536' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
                <span style={{ width: 28, height: 28, background: color, color: '#fff', borderRadius: 7, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13 }}>{t.name[0]}</span>
                <div style={{ flex: 1 }}><b style={{ fontSize: 14 }}>{t.name}</b><div style={{ fontSize: 10, color: '#5b6b80' }}>{t.group_name}</div></div>
              </div>
              <div style={{ display: 'flex', gap: 10 }}>
                <div style={{ flex: 1 }}><div style={{ fontSize: 10, color: '#5b6b80' }}>Total</div><div style={{ fontSize: 20, fontWeight: 800 }}>{c.total}</div></div>
                <div style={{ flex: 1 }}><div style={{ fontSize: 10, color: '#5b6b80' }}>Menunggu</div><div style={{ fontSize: 20, fontWeight: 800, color: c.menunggu > 0 ? '#a85c10' : '#172536' }}>{c.menunggu}</div></div>
                <div style={{ flex: 1 }}><div style={{ fontSize: 10, color: '#5b6b80' }}>Ditolak</div><div style={{ fontSize: 20, fontWeight: 800, color: c.ditolak > 0 ? '#c43d42' : '#172536' }}>{c.ditolak}</div></div>
              </div>
            </Link>
          );
        })}
      </div>
    </Shell>
  );
}
