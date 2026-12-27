import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { SkeletonStat } from '../components/Skeleton';
import { Sparkline } from '../components/Chart';
import { generateInsights, lastNDays, prevNDays, reportsInPeriod, dailyCount, pop, type RawReport, type Insight } from '../lib/intelligence';
import { toast } from '../lib/toast';

type Template = { code: string; name: string };
type Profile = { id: string; full_name: string };

const SEV_META: Record<Insight['severity'], { bg: string; fg: string; icon: 'alert' | 'warn' | 'info' }> = {
  alert: { bg: 'var(--danger-soft)', fg: 'var(--danger)', icon: 'alert' },
  warn:  { bg: 'var(--warning-soft)', fg: 'var(--warning)', icon: 'warn' },
  info:  { bg: 'var(--accent-soft)',  fg: 'var(--accent-text)', icon: 'info' },
};

export default function ExecutiveCenter() {
  const [reports, setReports] = useState<RawReport[]>([]);
  const [tplNames, setTplNames] = useState<Map<string, string>>(new Map());
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const from = lastNDays(60).from;
      const [reps, tpls, profs] = await Promise.all([
        supabase.from('reports').select('id,template_code,tgl,status,created_by,created_at,submitted_at,reject_reason,payload_json').gte('tgl', from).limit(10000),
        supabase.from('report_templates').select('code,name'),
        supabase.from('profiles').select('id,full_name'),
      ]);
      if (reps.error) throw reps.error;
      if (tpls.error) throw tpls.error;
      if (profs.error) throw profs.error;
      setReports((reps.data as RawReport[]) ?? []);
      setTplNames(new Map(((tpls.data as Template[]) ?? []).map((t) => [t.code, t.name])));
      setUsers(new Map(((profs.data as Profile[]) ?? []).map((p) => [p.id, p.full_name])));
    } catch (e) {
      toast.error('Gagal muat data: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  const insights = useMemo(() => generateInsights(reports, users, tplNames), [reports, users, tplNames]);

  const metrics = useMemo(() => {
    const p7 = lastNDays(7);
    const pp7 = prevNDays(7);
    const curr = reportsInPeriod(reports, p7);
    const prev = reportsInPeriod(reports, pp7);

    const total = pop(curr.length, prev.length);
    const approved = curr.filter((r) => r.status === 'APPROVED').length;
    const rejected = curr.filter((r) => r.status === 'REJECTED').length;
    const submitted = curr.filter((r) => r.status === 'SUBMITTED').length;
    const approvedPrev = prev.filter((r) => r.status === 'APPROVED').length;
    const approvalRate = curr.length ? Math.round(approved / curr.length * 100) : 0;
    const approvalRatePrev = prev.length ? Math.round(approvedPrev / prev.length * 100) : 0;
    const activeUsers = new Set(curr.map((r) => r.created_by)).size;
    const slaBreach = reports.filter((r) => r.status === 'SUBMITTED' && r.submitted_at && (Date.now() - new Date(r.submitted_at).getTime()) / 3600000 > 24).length;

    return {
      total, approved, rejected, submitted,
      approvalRate: pop(approvalRate, approvalRatePrev),
      activeUsers, slaBreach,
      trend30: dailyCount(reports, 30).map((p) => p.value),
    };
  }, [reports]);

  const alerts = insights.filter((i) => i.severity === 'alert');
  const warnings = insights.filter((i) => i.severity === 'warn');

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Executive Command Center</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Satu layar untuk eksekutif — KPI, insight, alert, dan trend dalam satu tempat.</div>
        </div>
        <button type="button" onClick={load} className="btn" disabled={loading}>
          <Icon.Refresh size={13} /> {loading ? 'Memuat...' : 'Refresh'}
        </button>
      </div>

      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {Array.from({ length: 4 }, (_, i) => <SkeletonStat key={i} />)}
        </div>
      )}

      {!loading && (
        <>
          {/* Alert zone — kalau ada */}
          {alerts.length > 0 && (
            <div className="card" style={{ padding: '12px 14px', marginBottom: 14, background: 'var(--danger-soft)', border: '1px solid rgba(211,47,47,.25)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <Icon.Alert size={16} color="var(--danger)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--danger)' }}>{alerts.length} alert butuh perhatian segera</div>
                <ul style={{ margin: '4px 0 0 20px', padding: 0, fontSize: 12, color: 'var(--gray-800)' }}>
                  {alerts.slice(0, 3).map((a) => <li key={a.id}>{a.headline}</li>)}
                </ul>
              </div>
            </div>
          )}

          {/* KPI Row — 4 kolom */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
            <KpiCard label="Laporan 7 Hari" value={metrics.total.curr} delta={metrics.total.pct} spark={metrics.trend30.slice(-14)} sparkColor="var(--accent)" />
            <KpiCard label="Approval Rate" value={metrics.approvalRate.curr + '%'} delta={metrics.approvalRate.delta} accent={metrics.approvalRate.curr >= 80 ? 'var(--success)' : metrics.approvalRate.curr >= 60 ? 'var(--warning)' : 'var(--danger)'} />
            <KpiCard label="User Aktif 7 Hari" value={metrics.activeUsers} note="unique PIC yang submit" />
            <KpiCard label="SLA Breach Aktif" value={metrics.slaBreach} accent={metrics.slaBreach > 0 ? 'var(--danger)' : undefined} note={metrics.slaBreach > 0 ? 'wajib review segera' : 'semua on-track'} />
          </div>

          {/* 30-day trend */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 6 }}>
              <h2>Trend 30 Hari</h2>
              <Link to="/spv/predictive" style={{ fontSize: 11, color: 'var(--accent)', textDecoration: 'none' }}>Lihat prediksi →</Link>
            </div>
            <Sparkline values={metrics.trend30} color="var(--accent)" width={720} height={60} />
            <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 11, color: 'var(--gray-500)' }}>
              <span>Total 30 hari: <b style={{ color: 'var(--gray-900)' }}>{metrics.trend30.reduce((a, b) => a + b, 0)}</b></span>
              <span>Rata-rata: <b style={{ color: 'var(--gray-900)' }}>{Math.round(metrics.trend30.reduce((a, b) => a + b, 0) / 30)}/hari</b></span>
              <span>Puncak: <b style={{ color: 'var(--gray-900)' }}>{Math.max(...metrics.trend30)}</b></span>
            </div>
          </div>

          {/* Insights (warnings + info) */}
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
                <h2>Insight Otomatis</h2>
                <Link to="/spv/briefing" style={{ fontSize: 11, color: 'var(--accent)', textDecoration: 'none' }}>Lihat briefing lengkap →</Link>
              </div>
              {insights.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--gray-500)', padding: 20, textAlign: 'center' }}>
                  <Icon.Check size={20} color="var(--success)" />
                  <div style={{ marginTop: 6 }}>Semua indikator normal, tidak ada anomali yang perlu di-escalate.</div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {insights.slice(0, 8).map((i) => {
                    const meta = SEV_META[i.severity];
                    const IconC = i.severity === 'alert' ? Icon.Alert : i.severity === 'warn' ? Icon.Alert : Icon.Check;
                    return (
                      <div key={i.id} style={{ display: 'flex', gap: 10, padding: 10, background: meta.bg, borderRadius: 'var(--r-md)', border: '1px solid ' + meta.fg + '30' }}>
                        <IconC size={14} color={meta.fg} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-900)' }}>{i.headline}</div>
                          <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 2 }}>{i.detail}</div>
                          {i.actionHint && <div style={{ fontSize: 10, color: meta.fg, marginTop: 3, fontStyle: 'italic' }}>→ {i.actionHint}</div>}
                        </div>
                      </div>
                    );
                  })}
                  {insights.length > 8 && <div style={{ fontSize: 10, color: 'var(--gray-500)', textAlign: 'center' }}>+{insights.length - 8} insight lainnya di briefing</div>}
                </div>
              )}
            </div>

            {/* Quick Links */}
            <div className="card" style={{ padding: 14 }}>
              <h2 style={{ marginBottom: 10 }}>Quick Actions</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <Link to="/spv/review/muat" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.Clipboard size={13} /> Review Antrian</Link>
                <Link to="/spv/mobile" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.Clock size={13} /> Mobile Review (SLA)</Link>
                <Link to="/spv/quality" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.ChartBar size={13} /> Data Quality</Link>
                <Link to="/spv/performance" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.Users size={13} /> Performance PIC</Link>
                <Link to="/spv/cross" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.Settings size={13} /> Cross-Report Intel</Link>
                <Link to="/spv/predictive" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.ChartLine size={13} /> Predictive</Link>
                <Link to="/spv/automation" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.Mail size={13} /> Rekap Otomatis</Link>
                <Link to="/spv/cetak" className="btn" style={{ justifyContent: 'flex-start' }}><Icon.FileText size={13} /> Cetak Laporan</Link>
              </div>
              <div style={{ marginTop: 14, padding: 10, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', fontSize: 11, color: 'var(--gray-600)' }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>Ringkasan</div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Alert</span><b style={{ color: alerts.length > 0 ? 'var(--danger)' : 'var(--gray-500)' }}>{alerts.length}</b></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Peringatan</span><b style={{ color: warnings.length > 0 ? 'var(--warning)' : 'var(--gray-500)' }}>{warnings.length}</b></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Info</span><b>{insights.length - alerts.length - warnings.length}</b></div>
              </div>
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}

function KpiCard({ label, value, delta, accent, note, spark, sparkColor }: {
  label: string; value: string | number; delta?: number | null; accent?: string; note?: string; spark?: number[]; sparkColor?: string;
}) {
  const hasDelta = delta !== undefined && delta !== null && !Number.isNaN(delta);
  return (
    <div className="card" style={{ padding: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
        {hasDelta && (
          <span style={{ fontSize: 11, fontWeight: 600, color: delta! >= 0 ? 'var(--success)' : 'var(--danger)', padding: '2px 6px', background: delta! >= 0 ? 'var(--success-soft)' : 'var(--danger-soft)', borderRadius: 999 }}>
            {delta! >= 0 ? '↑' : '↓'} {Math.abs(delta!)}{typeof value === 'string' && value.endsWith('%') ? 'pp' : ''}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4 }}>
        <div style={{ fontSize: 28, fontWeight: 600, letterSpacing: '-0.02em', color: accent || 'var(--gray-900)', lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
        {spark && spark.length > 1 && <Sparkline values={spark} color={sparkColor || 'var(--accent)'} width={80} height={24} />}
      </div>
      {note && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>{note}</div>}
    </div>
  );
}
