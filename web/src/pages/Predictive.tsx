import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { Sparkline, LineChart } from '../components/Chart';
import { detectAtRiskPics, dailyCount, forecast, linearRegression, lastNDays, type RawReport } from '../lib/intelligence';
import { toast } from '../lib/toast';

type Template = { code: string; name: string };
type Profile = { id: string; full_name: string };

const SEV_META = {
  high:   { label: 'Tinggi', color: 'var(--danger)' },
  medium: { label: 'Sedang', color: 'var(--warning)' },
  low:    { label: 'Rendah', color: 'var(--accent)' },
};

export default function Predictive() {
  const [reports, setReports] = useState<RawReport[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const from = lastNDays(60).from;
      const [reps, tpls, profs] = await Promise.all([
        supabase.from('reports').select('id,template_code,tgl,status,created_by,created_at,submitted_at,reject_reason,payload_json').gte('tgl', from).limit(10000),
        supabase.from('report_templates').select('code,name').eq('is_active', true),
        supabase.from('profiles').select('id,full_name'),
      ]);
      if (reps.error) throw reps.error;
      if (tpls.error) throw tpls.error;
      if (profs.error) throw profs.error;
      setReports((reps.data as RawReport[]) ?? []);
      setTemplates((tpls.data as Template[]) ?? []);
      setUsers(new Map(((profs.data as Profile[]) ?? []).map((p) => [p.id, p.full_name])));
    } catch (e) {
      toast.error('Gagal muat data: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); }, []);

  // At-risk PIC
  const atRisk = useMemo(() => detectAtRiskPics(reports, users), [reports, users]);

  // Volume forecast per template (30 hari terakhir → 7 hari forecast)
  const templateForecasts = useMemo(() => {
    return templates.map((t) => {
      const tplReports = reports.filter((r) => r.template_code === t.code);
      const points = dailyCount(tplReports, 30);
      const total30 = points.reduce((a, p) => a + p.value, 0);
      const { slope, r2 } = linearRegression(points);
      const projected = forecast(points, 7);
      const projTotal7 = projected.reduce((a, p) => a + p.value, 0);
      const recent7 = points.slice(-7).reduce((a, p) => a + p.value, 0);
      return { code: t.code, name: t.name, total30, slope, r2, projTotal7, recent7, points, projected };
    }).filter((t) => t.total30 > 0).sort((a, b) => b.total30 - a.total30);
  }, [reports, templates]);

  // Overall projection
  const overall = useMemo(() => {
    const points = dailyCount(reports, 30);
    const projected = forecast(points, 30);
    const totalCurrent = points.reduce((a, p) => a + p.value, 0);
    const totalForecast = projected.reduce((a, p) => a + p.value, 0);
    const combined = [...points, ...projected].map((p) => ({ label: p.date.slice(5), value: p.value }));
    return { current: totalCurrent, forecast: totalForecast, combined, divide: points.length };
  }, [reports]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Predictive Performance</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Forecast 7-30 hari + deteksi PIC at-risk pakai linear regression dari 30 hari terakhir.</div>
        </div>
        <button type="button" onClick={load} className="btn" disabled={loading}>
          <Icon.Refresh size={13} /> Refresh
        </button>
      </div>

      {loading && <SkeletonList count={4} />}

      {!loading && (
        <>
          {/* Overall forecast chart */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <div>
                <h2>Proyeksi Volume Total</h2>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>30 hari aktual + 30 hari forecast linear</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>30 hari ke depan</div>
                <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>~{overall.forecast}</div>
              </div>
            </div>
            <LineChart items={overall.combined} color="var(--accent)" height={160} filled />
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8, fontSize: 11, color: 'var(--gray-500)' }}>
              <span>Aktual 30 hari: <b style={{ color: 'var(--gray-900)' }}>{overall.current}</b></span>
              <span>Forecast 30 hari: <b style={{ color: 'var(--accent)' }}>~{overall.forecast}</b></span>
              <span>Perubahan: <b style={{ color: overall.forecast > overall.current ? 'var(--success)' : 'var(--danger)' }}>{overall.forecast > overall.current ? '+' : ''}{overall.forecast - overall.current}</b></span>
            </div>
          </div>

          {/* At-risk PICs */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
              <div>
                <h2>PIC At-Risk</h2>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Tren menurun, silence lama, atau reject rate melonjak.</div>
              </div>
              <span style={{ fontSize: 15, fontWeight: 600, color: atRisk.length > 0 ? 'var(--warning)' : 'var(--success)', fontVariantNumeric: 'tabular-nums' }}>
                {atRisk.length}
              </span>
            </div>
            {atRisk.length === 0 ? (
              <EmptyState icon={Icon.Check} title="Semua PIC healthy" description="Tidak ada PIC dengan tren mengkhawatirkan." compact />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {atRisk.map((p, i) => {
                  const meta = SEV_META[p.severity];
                  return (
                    <div key={p.userId + '-' + i} style={{ display: 'flex', gap: 10, padding: 10, borderLeft: '3px solid ' + meta.color, background: 'var(--gray-50)', borderRadius: '0 var(--r-md) var(--r-md) 0' }}>
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{p.userName}</span>
                          <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: meta.color, color: '#fff', textTransform: 'uppercase', letterSpacing: 0.4 }}>{meta.label}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--gray-700)', marginTop: 2 }}>{p.reason}</div>
                        <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{p.metric}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Template forecasts */}
          <div className="card" style={{ padding: 14 }}>
            <h2 style={{ marginBottom: 10 }}>Forecast per Template (7 hari)</h2>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: 'var(--gray-50)' }}>
                  <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Template</th>
                  <th style={{ padding: '8px 10px', textAlign: 'center', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Trend 30d</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Total 30d</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Minggu Ini</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Forecast 7d</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Slope/hari</th>
                  <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>R²</th>
                </tr>
              </thead>
              <tbody>
                {templateForecasts.map((t) => (
                  <tr key={t.code} style={{ borderTop: 'var(--border)' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 500 }}>{t.name}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                      <Sparkline values={t.points.map((p) => p.value)} color={t.slope > 0 ? 'var(--success)' : t.slope < 0 ? 'var(--danger)' : 'var(--gray-500)'} width={80} height={20} />
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{t.total30}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{t.recent7}</td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: t.projTotal7 > t.recent7 ? 'var(--success)' : t.projTotal7 < t.recent7 ? 'var(--danger)' : 'var(--gray-900)' }}>
                      ~{t.projTotal7}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: t.slope > 0 ? 'var(--success)' : t.slope < 0 ? 'var(--danger)' : 'var(--gray-500)' }}>
                      {t.slope > 0 ? '+' : ''}{(Math.round(t.slope * 100) / 100).toFixed(2)}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: t.r2 >= 0.5 ? 'var(--gray-900)' : 'var(--gray-500)' }}>
                      {t.r2.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ marginTop: 10, fontSize: 10, color: 'var(--gray-500)', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <span><b style={{ color: 'var(--gray-700)' }}>Slope</b>: perubahan laporan per hari (+ naik, − turun)</span>
              <span><b style={{ color: 'var(--gray-700)' }}>R²</b>: seberapa sesuai pola dengan garis lurus (0-1, &gt; 0.5 = cukup prediktif)</span>
              <span><b style={{ color: 'var(--gray-700)' }}>Forecast</b>: proyeksi 7 hari kalau trend berlanjut</span>
            </div>
          </div>
        </>
      )}
    </Shell>
  );
}
