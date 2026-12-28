import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { SkeletonStat } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';

type Template = { id: string; code: string; name: string };
type Field = { template_id: string; field_key: string; label: string; field_type: string; is_required: boolean; validation_json: unknown };
type Report = {
  id: string; no: string; template_code: string; tgl: string; status: string;
  payload_json: Record<string, unknown>; created_by: string; created_at: string;
  submitted_at: string | null; reject_reason: string | null;
};
type Issue = {
  id: string;             // report_id + rule_key
  reportId: string;
  reportNo: string;
  templateCode: string;
  severity: 'low' | 'medium' | 'high';
  dimension: 'completeness' | 'consistency' | 'timeliness' | 'accuracy' | 'uniqueness' | 'validity';
  rule: string;
  description: string;
  tgl: string;
};
type Period = '7d' | '30d' | '90d';

function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }

function iqrOutliers(nums: number[]): { low: number; high: number } {
  if (nums.length < 4) return { low: -Infinity, high: Infinity };
  const sorted = [...nums].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length / 4)];
  const q3 = sorted[Math.floor(sorted.length * 3 / 4)];
  const iqr = q3 - q1;
  return { low: q1 - 1.5 * iqr, high: q3 + 1.5 * iqr };
}

function detectIssues(reports: Report[], fieldsByTemplate: Record<string, Field[]>): Issue[] {
  const issues: Issue[] = [];
  // Numeric field distribution per template+field untuk outlier detection
  const numericDist = new Map<string, number[]>();
  for (const r of reports) {
    const fields = fieldsByTemplate[r.template_code] || [];
    for (const f of fields) {
      if (f.field_type !== 'number') continue;
      const v = Number(r.payload_json[f.field_key]);
      if (Number.isFinite(v)) {
        const key = r.template_code + ':' + f.field_key;
        const arr = numericDist.get(key) ?? [];
        arr.push(v);
        numericDist.set(key, arr);
      }
    }
  }
  const bounds = new Map<string, { low: number; high: number }>();
  for (const [k, arr] of numericDist.entries()) bounds.set(k, iqrOutliers(arr));

  // Duplicate detection: PIC + tgl + template unique
  const seen = new Map<string, string[]>();
  for (const r of reports) {
    if (r.status === 'DRAFT') continue;
    const k = r.created_by + '|' + r.tgl + '|' + r.template_code;
    const arr = seen.get(k) ?? [];
    arr.push(r.id);
    seen.set(k, arr);
  }

  for (const r of reports) {
    if (r.status === 'DRAFT') continue;   // draft belum di-submit, skip
    const fields = fieldsByTemplate[r.template_code] || [];

    // COMPLETENESS: field wajib kosong (walau RLS seharusnya validate, kadang legacy data)
    for (const f of fields) {
      if (!f.is_required) continue;
      const v = r.payload_json[f.field_key];
      const empty = v === null || v === undefined || v === '' || (Array.isArray(v) && v.length === 0);
      if (empty) {
        issues.push({
          id: r.id + ':req:' + f.field_key, reportId: r.id, reportNo: r.no, templateCode: r.template_code,
          severity: 'high', dimension: 'completeness',
          rule: 'required-missing', description: 'Field wajib "' + f.label + '" kosong',
          tgl: r.tgl,
        });
      }
    }

    // ACCURACY: outlier numeric (IQR)
    for (const f of fields) {
      if (f.field_type !== 'number') continue;
      const v = Number(r.payload_json[f.field_key]);
      if (!Number.isFinite(v)) continue;
      const b = bounds.get(r.template_code + ':' + f.field_key);
      if (!b) continue;
      if (v < b.low || v > b.high) {
        issues.push({
          id: r.id + ':iqr:' + f.field_key, reportId: r.id, reportNo: r.no, templateCode: r.template_code,
          severity: 'medium', dimension: 'accuracy',
          rule: 'outlier-iqr', description: '"' + f.label + '" = ' + v + ' di luar rentang wajar (' + b.low.toFixed(0) + '…' + b.high.toFixed(0) + ')',
          tgl: r.tgl,
        });
      }
    }

    // CONSISTENCY: afkir > qty (hardcoded rule untuk cuci)
    const qty = Number(r.payload_json.qty);
    const afkir = Number(r.payload_json.afkir);
    if (Number.isFinite(qty) && Number.isFinite(afkir) && afkir > qty) {
      issues.push({
        id: r.id + ':afkir', reportId: r.id, reportNo: r.no, templateCode: r.template_code,
        severity: 'high', dimension: 'consistency',
        rule: 'afkir-exceeds-qty', description: 'afkir (' + afkir + ') > qty (' + qty + ')',
        tgl: r.tgl,
      });
    }

    // CONSISTENCY: muat abnormal tanpa uraian
    if (r.template_code === 'muat' && r.payload_json.keterangan && r.payload_json.keterangan !== 'CUKUP' && !String(r.payload_json.abnormal || '').trim()) {
      issues.push({
        id: r.id + ':abnormal-no-note', reportId: r.id, reportNo: r.no, templateCode: r.template_code,
        severity: 'high', dimension: 'consistency',
        rule: 'abnormal-no-note', description: 'Muat abnormal (keterangan: ' + r.payload_json.keterangan + ') tapi uraian kosong',
        tgl: r.tgl,
      });
    }

    // TIMELINESS: SLA review > 24 jam
    if (r.status === 'SUBMITTED' && r.submitted_at) {
      const hours = (Date.now() - new Date(r.submitted_at).getTime()) / 3600000;
      if (hours > 24) {
        issues.push({
          id: r.id + ':sla', reportId: r.id, reportNo: r.no, templateCode: r.template_code,
          severity: hours > 48 ? 'high' : 'medium', dimension: 'timeliness',
          rule: 'sla-overdue', description: 'Menunggu review ' + Math.round(hours) + ' jam (target < 24j)',
          tgl: r.tgl,
        });
      }
    }

    // TIMELINESS: laporan tgl jauh dari created_at (submitted mundur > 3 hari)
    if (r.created_at && r.tgl) {
      const tglDate = new Date(r.tgl + 'T00:00:00').getTime();
      const createdDate = new Date(r.created_at).getTime();
      const dayDiff = (createdDate - tglDate) / 86400000;
      if (dayDiff > 3) {
        issues.push({
          id: r.id + ':late-submit', reportId: r.id, reportNo: r.no, templateCode: r.template_code,
          severity: 'low', dimension: 'timeliness',
          rule: 'late-submission', description: 'Dilaporkan ' + Math.round(dayDiff) + ' hari setelah tanggal kejadian',
          tgl: r.tgl,
        });
      }
    }

    // UNIQUENESS: duplicate
    const k = r.created_by + '|' + r.tgl + '|' + r.template_code;
    const dupGroup = seen.get(k) ?? [];
    if (dupGroup.length > 1 && dupGroup[0] !== r.id) {   // tag hanya yg kedua+ supaya tidak double-count
      issues.push({
        id: r.id + ':dup', reportId: r.id, reportNo: r.no, templateCode: r.template_code,
        severity: 'medium', dimension: 'uniqueness',
        rule: 'duplicate', description: 'Duplikat: PIC yang sama submit laporan ' + r.template_code + ' untuk tanggal ' + r.tgl,
        tgl: r.tgl,
      });
    }
  }
  return issues;
}

const DIMENSION_META: Record<Issue['dimension'], { label: string; icon: (p: { size?: number; color?: string }) => React.ReactNode; color: string }> = {
  completeness: { label: 'Completeness',  icon: Icon.Clipboard, color: 'var(--danger)' },
  consistency:  { label: 'Consistency',   icon: Icon.Alert,     color: 'var(--warning)' },
  timeliness:   { label: 'Timeliness',    icon: Icon.Clock,     color: 'var(--accent)' },
  accuracy:     { label: 'Accuracy',      icon: Icon.ChartBar,  color: 'var(--info)' },
  uniqueness:   { label: 'Uniqueness',    icon: Icon.Copy,      color: 'var(--warning)' },
  validity:     { label: 'Validity',      icon: Icon.Check,     color: 'var(--accent)' },
};

const SEV_LABEL: Record<Issue['severity'], string> = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' };
const SEV_BADGE: Record<Issue['severity'], string> = { low: 'badge', medium: 'badge badge-warning', high: 'badge badge-danger' };
const SEV_WEIGHT: Record<Issue['severity'], number> = { low: 1, medium: 3, high: 5 };

export default function DataQuality() {
  const [period, setPeriod] = useState<Period>('30d');
  const [reports, setReports] = useState<Report[]>([]);
  const [fieldsByTemplate, setFieldsByTemplate] = useState<Record<string, Field[]>>({});
  const [loading, setLoading] = useState(true);
  const [dimFilter, setDimFilter] = useState<Issue['dimension'] | 'all'>('all');
  const [sevFilter, setSevFilter] = useState<Issue['severity'] | 'all'>('all');

  async function load() {
    setLoading(true);
    try {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      const from = daysAgo(days);
      const [tpls, reps] = await Promise.all([
        supabase.from('report_templates').select('id,code,name').eq('is_active', true),
        supabase.from('reports').select('id,no,template_code,tgl,status,payload_json,created_by,created_at,submitted_at,reject_reason').gte('tgl', from).limit(5000),
      ]);
      if (tpls.error) throw tpls.error;
      if (reps.error) throw reps.error;
      const tplList = (tpls.data as Template[]) ?? [];
      const tplIds = tplList.map((t) => t.id);
      const { data: fieldsData, error: fErr } = tplIds.length
        ? await supabase.from('template_fields').select('template_id,field_key,label,field_type,is_required,validation_json').in('template_id', tplIds)
        : { data: [], error: null };
      if (fErr) throw fErr;
      const idToCode = Object.fromEntries(tplList.map((t) => [t.id, t.code]));
      const byTpl: Record<string, Field[]> = {};
      for (const f of (fieldsData as Field[]) ?? []) {
        const code = idToCode[f.template_id];
        if (code) (byTpl[code] = byTpl[code] || []).push(f);
      }
      setFieldsByTemplate(byTpl);
      setReports((reps.data as Report[]) ?? []);
    } catch (e) {
      toast.error('Gagal muat data: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period]);

  const issues = useMemo(() => detectIssues(reports, fieldsByTemplate), [reports, fieldsByTemplate]);

  const filtered = issues.filter((i) => {
    if (dimFilter !== 'all' && i.dimension !== dimFilter) return false;
    if (sevFilter !== 'all' && i.severity !== sevFilter) return false;
    return true;
  });

  // DQ score: 100 - (weighted penalty / total possible). Clamped 0..100.
  const nonDraftReports = reports.filter((r) => r.status !== 'DRAFT').length;
  const weightedPenalty = issues.reduce((a, i) => a + SEV_WEIGHT[i.severity], 0);
  const maxPenalty = Math.max(1, nonDraftReports * SEV_WEIGHT.high);
  const dqScore = Math.max(0, Math.round(100 - (weightedPenalty / maxPenalty) * 100));

  const byDim = useMemo(() => {
    const m: Record<Issue['dimension'], number> = { completeness: 0, consistency: 0, timeliness: 0, accuracy: 0, uniqueness: 0, validity: 0 };
    for (const i of issues) m[i.dimension]++;
    return m;
  }, [issues]);

  const bySev = useMemo(() => {
    const m: Record<Issue['severity'], number> = { low: 0, medium: 0, high: 0 };
    for (const i of issues) m[i.severity]++;
    return m;
  }, [issues]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Data Quality Monitoring</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Audit otomatis kualitas laporan: completeness, consistency, timeliness, accuracy, uniqueness.</div>
        </div>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {(['7d','30d','90d'] as Period[]).map((p) => (
            <button key={p} type="button" onClick={() => setPeriod(p)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: period === p ? 'var(--gray-100)' : 'transparent', color: period === p ? 'var(--gray-900)' : 'var(--gray-600)' }}>
              {p === '7d' ? '7 hari' : p === '30d' ? '30 hari' : '90 hari'}
            </button>
          ))}
        </div>
      </div>

      {loading && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
          {Array.from({ length: 4 }, (_, i) => <SkeletonStat key={i} />)}
        </div>
      )}

      {!loading && (
        <>
          {/* Score cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>DQ Score</div>
              <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.03em', marginTop: 4, color: dqScore >= 90 ? 'var(--success)' : dqScore >= 70 ? 'var(--warning)' : 'var(--danger)' }}>
                {dqScore}<span style={{ fontSize: 16, color: 'var(--gray-500)' }}>/100</span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>
                {dqScore >= 90 ? 'Sangat baik' : dqScore >= 70 ? 'Perlu perhatian' : 'Buruk — perlu audit'}
              </div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Total Issue</div>
              <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.03em', marginTop: 4, color: 'var(--gray-900)', fontVariantNumeric: 'tabular-nums' }}>{issues.length}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>dari {nonDraftReports} laporan</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Severity Tinggi</div>
              <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.03em', marginTop: 4, color: bySev.high > 0 ? 'var(--danger)' : 'var(--gray-900)', fontVariantNumeric: 'tabular-nums' }}>{bySev.high}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>wajib segera di-fix</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Issue Rate</div>
              <div style={{ fontSize: 32, fontWeight: 600, letterSpacing: '-0.03em', marginTop: 4, color: 'var(--gray-900)', fontVariantNumeric: 'tabular-nums' }}>
                {nonDraftReports ? Math.round(issues.length / nonDraftReports * 100) : 0}%
              </div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>issue per laporan</div>
            </div>
          </div>

          {/* Dimension breakdown */}
          <div className="card" style={{ padding: 14, marginBottom: 14 }}>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 }}>Per Dimensi</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: 8 }}>
              {(Object.keys(DIMENSION_META) as Issue['dimension'][]).map((d) => {
                const meta = DIMENSION_META[d];
                const IconC = meta.icon;
                const n = byDim[d];
                const active = dimFilter === d;
                return (
                  <button key={d} type="button" onClick={() => setDimFilter(active ? 'all' : d)} style={{ padding: 10, border: active ? '1px solid ' + meta.color : 'var(--border)', background: active ? meta.color + '12' : '#fff', borderRadius: 'var(--r-md)', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                    <span style={{ color: n > 0 ? meta.color : 'var(--gray-400)' }}><IconC size={16} color="currentColor" /></span>
                    <span style={{ fontSize: 10, color: 'var(--gray-700)', fontWeight: 500 }}>{meta.label}</span>
                    <span style={{ fontSize: 15, fontWeight: 600, color: n > 0 ? meta.color : 'var(--gray-400)', fontVariantNumeric: 'tabular-nums' }}>{n}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Severity filter */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Severity:</span>
            {(['all','high','medium','low'] as const).map((s) => (
              <button key={s} type="button" onClick={() => setSevFilter(s)} style={{
                padding: '4px 10px', borderRadius: 999, fontSize: 11, cursor: 'pointer', fontWeight: 500,
                background: sevFilter === s ? 'var(--gray-900)' : '#fff',
                color: sevFilter === s ? '#fff' : 'var(--gray-700)',
                border: sevFilter === s ? 'none' : 'var(--border)'
              }}>
                {s === 'all' ? 'Semua' : SEV_LABEL[s]} {s !== 'all' && <span style={{ opacity: 0.7 }}>({bySev[s as Issue['severity']]})</span>}
              </button>
            ))}
            {(dimFilter !== 'all' || sevFilter !== 'all') && (
              <button type="button" onClick={() => { setDimFilter('all'); setSevFilter('all'); }} className="btn" style={{ height: 24, padding: '0 10px', fontSize: 11, marginLeft: 'auto' }}>
                <Icon.X size={10} /> Reset filter
              </button>
            )}
          </div>

          {/* Issues list */}
          {filtered.length === 0 ? (
            <div className="card">
              <EmptyState
                icon={Icon.Check}
                title={issues.length === 0 ? 'Semua clear!' : 'Tidak ada issue di filter ini'}
                description={issues.length === 0 ? 'Tidak ada masalah kualitas data di periode ini.' : 'Hapus filter untuk lihat semua ' + issues.length + ' issue.'}
              />
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              {filtered.slice(0, 200).map((i, idx) => {
                const meta = DIMENSION_META[i.dimension];
                const IconC = meta.icon;
                return (
                  <div key={i.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '10px 14px', borderTop: idx ? 'var(--border)' : 0 }}>
                    <span style={{ width: 28, height: 28, borderRadius: 'var(--r-md)', background: meta.color + '14', color: meta.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={14} color="currentColor" />
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Link to={'/spv/review/' + i.templateCode} style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)', textDecoration: 'none' }}>{i.reportNo}</Link>
                        <span style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{i.templateCode.toUpperCase()} · {i.tgl}</span>
                        <span className={SEV_BADGE[i.severity]}>{SEV_LABEL[i.severity]}</span>
                        <span className="badge" style={{ background: meta.color + '14', color: meta.color }}>{meta.label}</span>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--gray-700)', marginTop: 4 }}>{i.description}</div>
                      <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>rule: {i.rule}</div>
                    </div>
                  </div>
                );
              })}
              {filtered.length > 200 && (
                <div style={{ padding: 10, textAlign: 'center', fontSize: 11, color: 'var(--gray-500)', borderTop: 'var(--border)' }}>
                  Menampilkan 200 dari {filtered.length} issue · gunakan filter untuk persempit
                </div>
              )}
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
