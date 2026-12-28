import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { SkeletonList } from '../components/Skeleton';
import { toast } from '../lib/toast';
import { generateInsights, lastNDays, reportsInPeriod, type RawReport, type Insight } from '../lib/intelligence';

type Template = { code: string; name: string };
type Profile = { id: string; full_name: string };

const CAT_LABEL: Record<Insight['category'], string> = {
  volume: 'Volume', quality: 'Kualitas', timing: 'Timing', pic: 'PIC', anomaly: 'Anomali'
};
const SEV_META = {
  alert: { label: 'Kritis', color: 'var(--danger)', bg: 'var(--danger-soft)' },
  warn:  { label: 'Perhatian', color: 'var(--warning)', bg: 'var(--warning-soft)' },
  info:  { label: 'Info', color: 'var(--accent)', bg: 'var(--accent-soft)' },
};

export default function Briefing() {
  const [reports, setReports] = useState<RawReport[]>([]);
  const [tplNames, setTplNames] = useState<Map<string, string>>(new Map());
  const [users, setUsers] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const from = lastNDays(14).from;
      const [reps, tpls, profs] = await Promise.all([
        supabase.from('reports').select('id,template_code,tgl,status,created_by,created_at,submitted_at,reject_reason,payload_json').gte('tgl', from).limit(5000),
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
  const curr = useMemo(() => reportsInPeriod(reports, lastNDays(7)), [reports]);

  const grouped = useMemo(() => {
    const m: Record<Insight['category'], Insight[]> = { volume: [], quality: [], timing: [], pic: [], anomaly: [] };
    for (const i of insights) m[i.category].push(i);
    return m;
  }, [insights]);

  function copyMarkdown() {
    const lines: string[] = [
      '# EDRA Briefing — ' + new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
      '',
      '## Ringkasan',
      '- Total laporan 7 hari: ' + curr.length,
      '- Approved: ' + curr.filter((r) => r.status === 'APPROVED').length,
      '- Rejected: ' + curr.filter((r) => r.status === 'REJECTED').length,
      '- Menunggu review: ' + curr.filter((r) => r.status === 'SUBMITTED').length,
      '- Total insight: ' + insights.length + ' (alert: ' + insights.filter((i) => i.severity === 'alert').length + ', peringatan: ' + insights.filter((i) => i.severity === 'warn').length + ')',
      '',
    ];
    for (const cat of Object.keys(grouped) as Insight['category'][]) {
      if (grouped[cat].length === 0) continue;
      lines.push('## ' + CAT_LABEL[cat]);
      for (const i of grouped[cat]) {
        lines.push('- **' + i.headline + '** — ' + i.detail);
        if (i.actionHint) lines.push('  _Saran: ' + i.actionHint + '_');
      }
      lines.push('');
    }
    navigator.clipboard.writeText(lines.join('\n')).then(() => toast.success('Briefing disalin ke clipboard'));
  }

  function shareWA() {
    const topInsights = insights.slice(0, 5).map((i) => '• ' + i.headline).join('\n');
    const text = 'EDRA Briefing ' + new Date().toLocaleDateString('id-ID') + '\n\n' +
      curr.length + ' laporan 7 hari terakhir\n\n' +
      'Top insight:\n' + topInsights;
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Management Briefing</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Insight narrative otomatis dari data 7 hari terakhir. Siap dibawa ke rapat.</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={copyMarkdown} className="btn" disabled={loading}><Icon.Copy size={13} /> Copy Markdown</button>
          <button type="button" onClick={shareWA} className="btn" disabled={loading} style={{ background: '#25D366', color: '#fff', border: 0 }}><Icon.Share size={13} color="#fff" /> Share WA</button>
          <button type="button" onClick={() => window.print()} className="btn btn-primary" disabled={loading}><Icon.FileText size={13} color="#fff" /> Cetak</button>
        </div>
      </div>

      {/* Print area */}
      <style>{`@media print { .no-print { display: none !important; } @page { size: A4; margin: 12mm; } body { background: #fff !important; } }`}</style>

      {loading && <SkeletonList count={5} />}

      {!loading && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--gray-200)', borderRadius: 'var(--r-md)', padding: 24, maxWidth: 820, margin: '0 auto' }}>
          <div style={{ borderBottom: '2px solid var(--gray-900)', paddingBottom: 12, marginBottom: 20 }}>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 600 }}>EDRA · Management Briefing</div>
            <h1 style={{ marginTop: 4, fontSize: 24 }}>Executive Summary — Minggu Ini</h1>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 4 }}>{new Date().toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })} · Periode: {lastNDays(7).from} s/d {lastNDays(7).to}</div>
          </div>

          {/* Section 1: Ringkasan */}
          <section style={{ marginBottom: 24 }}>
            <h2 style={{ fontSize: 15, marginBottom: 10 }}>1. Ringkasan</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              <StatBox label="Total Laporan" value={curr.length} color="var(--gray-900)" />
              <StatBox label="Disetujui" value={curr.filter((r) => r.status === 'APPROVED').length} color="var(--success)" />
              <StatBox label="Ditolak" value={curr.filter((r) => r.status === 'REJECTED').length} color="var(--danger)" />
              <StatBox label="Menunggu" value={curr.filter((r) => r.status === 'SUBMITTED').length} color="var(--warning)" />
            </div>
          </section>

          {/* Section 2: Insight per kategori */}
          {insights.length === 0 ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--gray-500)' }}>
              <Icon.Check size={32} color="var(--success)" />
              <div style={{ marginTop: 8, fontSize: 14, fontWeight: 600 }}>Semua indikator normal</div>
              <div style={{ fontSize: 12, marginTop: 4 }}>Tidak ada anomali atau trend yang perlu di-escalate minggu ini.</div>
            </div>
          ) : (
            (['anomaly','quality','timing','volume','pic'] as Insight['category'][]).map((cat) => (
              grouped[cat].length > 0 && (
                <section key={cat} style={{ marginBottom: 20 }}>
                  <h2 style={{ fontSize: 15, marginBottom: 10 }}>{CAT_LABEL[cat]} ({grouped[cat].length})</h2>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {grouped[cat].map((i) => {
                      const meta = SEV_META[i.severity];
                      return (
                        <div key={i.id} style={{ borderLeft: '3px solid ' + meta.color, paddingLeft: 12, paddingTop: 4, paddingBottom: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                            <span style={{ fontSize: 10, fontWeight: 600, color: meta.color, textTransform: 'uppercase', letterSpacing: 0.4 }}>{meta.label}</span>
                            <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{i.headline}</span>
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--gray-700)' }}>{i.detail}</div>
                          {i.actionHint && <div style={{ fontSize: 11, color: meta.color, marginTop: 4, fontStyle: 'italic' }}>Rekomendasi: {i.actionHint}</div>}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )
            ))
          )}

          {/* Footer */}
          <div style={{ marginTop: 32, paddingTop: 16, borderTop: '1px solid var(--gray-200)', fontSize: 11, color: 'var(--gray-500)', textAlign: 'center' }}>
            Dibuat otomatis oleh EDRA · <a href="https://eful92.github.io/EDRA/" style={{ color: 'var(--accent)' }}>eful92.github.io/EDRA</a>
          </div>
        </div>
      )}
    </Shell>
  );
}

function StatBox({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div style={{ border: '1px solid var(--gray-200)', borderRadius: 'var(--r-sm)', padding: 10 }}>
      <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 600, color, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{value}</div>
    </div>
  );
}
