import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { correlationMatrix, detectMultiTemplatePics, lastNDays, type RawReport } from '../lib/intelligence';
import { toast } from '../lib/toast';

type Template = { code: string; name: string };
type Profile = { id: string; full_name: string };
type Period = 14 | 30 | 60 | 90;

const STRENGTH_META = {
  'strong-positive':   { label: 'Sangat +', color: '#166534', bg: '#dcfce7' },
  'moderate-positive': { label: 'Sedang +', color: '#166534', bg: '#ecfdf5' },
  'weak':              { label: 'Lemah',    color: '#6b7680', bg: '#f3f5f7' },
  'moderate-negative': { label: 'Sedang −', color: '#991b1b', bg: '#fef3c7' },
  'strong-negative':   { label: 'Sangat −', color: '#991b1b', bg: '#fee2e2' },
};

export default function CrossReport() {
  const [reports, setReports] = useState<RawReport[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState<Period>(30);

  async function load() {
    setLoading(true);
    try {
      const from = lastNDays(period).from;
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
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period]);

  const tplCodes = useMemo(() => templates.map((t) => t.code), [templates]);
  const tplName = useMemo(() => Object.fromEntries(templates.map((t) => [t.code, t.name])), [templates]);
  const correlations = useMemo(() => correlationMatrix(reports, tplCodes, period), [reports, tplCodes, period]);
  const multiPics = useMemo(() => detectMultiTemplatePics(reports, users), [reports, users]);

  // Matrix view: tabel kolom + baris semua template
  const matrix = useMemo(() => {
    const m: Record<string, Record<string, number>> = {};
    for (const code of tplCodes) m[code] = {};
    for (const c of correlations) {
      m[c.codeA][c.codeB] = c.r;
      m[c.codeB][c.codeA] = c.r;
    }
    return m;
  }, [correlations, tplCodes]);

  // Volume per template per day — untuk sanity check correlation
  const volumeSummary = useMemo(() => {
    return tplCodes.map((code) => {
      const total = reports.filter((r) => r.template_code === code).length;
      const activeDays = new Set(reports.filter((r) => r.template_code === code).map((r) => r.tgl)).size;
      return { code, total, activeDays, avgPerDay: activeDays ? Math.round(total / activeDays * 10) / 10 : 0 };
    }).sort((a, b) => b.total - a.total);
  }, [reports, tplCodes]);

  function cellColor(r: number): { bg: string; fg: string } {
    if (r >= 0.7) return { bg: '#dcfce7', fg: '#166534' };
    if (r >= 0.4) return { bg: '#ecfdf5', fg: '#166534' };
    if (r <= -0.7) return { bg: '#fee2e2', fg: '#991b1b' };
    if (r <= -0.4) return { bg: '#fef3c7', fg: '#92400e' };
    return { bg: '#fff', fg: 'var(--gray-500)' };
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Cross-Report Intelligence</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Korelasi antar laporan, PIC yang handle multi-template, pola lintas-form.</div>
        </div>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {([14, 30, 60, 90] as Period[]).map((p) => (
            <button key={p} type="button" onClick={() => setPeriod(p)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: period === p ? 'var(--gray-100)' : 'transparent', color: period === p ? 'var(--gray-900)' : 'var(--gray-600)' }}>
              {p} hari
            </button>
          ))}
        </div>
      </div>

      {loading && <SkeletonList count={4} />}

      {!loading && (
        <>
          {/* Volume baseline */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <h2 style={{ marginBottom: 10 }}>Volume per Template ({period} hari)</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
              {volumeSummary.map((v) => (
                <div key={v.code} style={{ padding: 10, border: 'var(--border)', borderRadius: 'var(--r-md)', background: v.total === 0 ? 'var(--gray-50)' : '#fff' }}>
                  <div style={{ fontSize: 11, color: 'var(--gray-700)', fontWeight: 600 }}>{tplName[v.code] || v.code}</div>
                  <div style={{ fontSize: 18, fontWeight: 600, marginTop: 2, color: v.total === 0 ? 'var(--gray-400)' : 'var(--gray-900)', fontVariantNumeric: 'tabular-nums' }}>{v.total}</div>
                  <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2 }}>{v.activeDays} hari · {v.avgPerDay}/hari</div>
                </div>
              ))}
            </div>
          </div>

          {/* Correlation matrix */}
          <div className="card" style={{ padding: 14, marginBottom: 14, overflow: 'auto' }}>
            <h2 style={{ marginBottom: 6 }}>Matrix Korelasi</h2>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10 }}>
              Pearson coefficient (r) antara volume harian 2 template. Nilai -1 sampai +1. Semakin dekat ke ±1 = semakin kuat hubungan.
            </div>
            {tplCodes.length < 2 ? (
              <EmptyState icon={Icon.ChartBar} title="Butuh min 2 template" description="Harus ada minimal 2 template aktif untuk hitung korelasi." compact />
            ) : (
              <table style={{ borderCollapse: 'collapse', fontSize: 11, minWidth: 'auto' }}>
                <thead>
                  <tr>
                    <th style={{ padding: '6px 10px' }} />
                    {tplCodes.map((code) => (
                      <th key={code} style={{ padding: '6px 10px', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'center', minWidth: 60 }}>
                        {(tplName[code] || code).slice(0, 8)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tplCodes.map((rowCode) => (
                    <tr key={rowCode}>
                      <th style={{ padding: '6px 10px', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, textAlign: 'left' }}>
                        {(tplName[rowCode] || rowCode).slice(0, 10)}
                      </th>
                      {tplCodes.map((colCode) => {
                        if (rowCode === colCode) return <td key={colCode} style={{ padding: '6px 10px', textAlign: 'center', background: 'var(--gray-100)', color: 'var(--gray-400)' }}>—</td>;
                        const r = matrix[rowCode]?.[colCode];
                        const c = r === undefined ? { bg: '#fff', fg: 'var(--gray-400)' } : cellColor(r);
                        return <td key={colCode} style={{ padding: '6px 10px', textAlign: 'center', background: c.bg, color: c.fg, fontWeight: 500, fontVariantNumeric: 'tabular-nums', border: '1px solid var(--gray-100)' }}>{r === undefined ? '—' : r.toFixed(2)}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {/* Legend */}
            <div style={{ display: 'flex', gap: 10, marginTop: 10, fontSize: 10, color: 'var(--gray-500)', flexWrap: 'wrap' }}>
              <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#dcfce7', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />Positif kuat (r ≥ 0.7)</span>
              <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#ecfdf5', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />Positif sedang (0.4-0.7)</span>
              <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fef3c7', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />Negatif sedang</span>
              <span><span style={{ display: 'inline-block', width: 10, height: 10, background: '#fee2e2', borderRadius: 2, marginRight: 4, verticalAlign: 'middle' }} />Negatif kuat</span>
            </div>
          </div>

          {/* Top correlations with interpretation */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <h2 style={{ marginBottom: 10 }}>Interpretasi Pola</h2>
            {correlations.filter((c) => Math.abs(c.r) >= 0.3).length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--gray-500)', padding: 14, textAlign: 'center' }}>
                Belum ada pola kuat. Template-template berjalan independen (tidak saling pengaruh signifikan).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {correlations.filter((c) => Math.abs(c.r) >= 0.3).slice(0, 10).map((c) => {
                  const meta = STRENGTH_META[c.strength];
                  return (
                    <div key={c.codeA + '-' + c.codeB} style={{ display: 'flex', gap: 10, padding: 10, border: 'var(--border)', borderRadius: 'var(--r-md)', alignItems: 'flex-start' }}>
                      <span style={{ fontSize: 10, fontWeight: 600, padding: '3px 8px', borderRadius: 999, background: meta.bg, color: meta.color, textTransform: 'uppercase', letterSpacing: 0.4, flexShrink: 0 }}>r {c.r >= 0 ? '+' : ''}{c.r}</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--gray-900)' }}>
                          {tplName[c.codeA] || c.codeA} ↔ {tplName[c.codeB] || c.codeB}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 2 }}>{c.interpretation}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Multi-template PICs */}
          <div className="card" style={{ padding: 14 }}>
            <h2 style={{ marginBottom: 6 }}>PIC dengan Multi-Template</h2>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10 }}>
              PIC yang submit untuk lebih dari 1 jenis laporan. Indikator beban kerja atau cross-training.
            </div>
            {multiPics.length === 0 ? (
              <EmptyState icon={Icon.Users} title="Tidak ada PIC multi-template" description="Setiap PIC fokus di 1 template saja." compact />
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: 'var(--gray-50)' }}>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>PIC</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Jml Template</th>
                    <th style={{ padding: '8px 10px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Template</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Total Laporan</th>
                  </tr>
                </thead>
                <tbody>
                  {multiPics.map((m) => (
                    <tr key={m.userId} style={{ borderTop: 'var(--border)' }}>
                      <td style={{ padding: '8px 10px', fontWeight: 500 }}>{m.userName}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', fontVariantNumeric: 'tabular-nums', fontWeight: 600, color: m.templateCodes.length >= 3 ? 'var(--warning)' : 'var(--gray-900)' }}>
                        {m.templateCodes.length}
                      </td>
                      <td style={{ padding: '8px 10px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {m.templateCodes.map((c) => <span key={c} className="badge">{tplName[c] || c}</span>)}
                        </div>
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{m.totalReports}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </Shell>
  );
}
