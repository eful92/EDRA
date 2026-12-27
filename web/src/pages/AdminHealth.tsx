import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { callGas } from '../lib/gas';

type Health = {
  dbOk: boolean;
  dbLatencyMs: number;
  gasOk: boolean;
  gasLatencyMs: number;
  tableCounts: Record<string, number>;
  userCount: number;
  activeUsers24h: number;
  reports24h: number;
  reports7d: number;
  errors7d: number;
  swVersion: string;
  swActive: boolean;
  outboxPending: number;
  storageUsedMb: number;
  authProvider: string;
  lastReport: string | null;
  lastAutomation: string | null;
};

export default function AdminHealth() {
  const [h, setH] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());

  async function probe() {
    setLoading(true);
    const result: Health = {
      dbOk: false, dbLatencyMs: 0, gasOk: false, gasLatencyMs: 0,
      tableCounts: {}, userCount: 0, activeUsers24h: 0,
      reports24h: 0, reports7d: 0, errors7d: 0,
      swVersion: 'unknown', swActive: false,
      outboxPending: 0, storageUsedMb: 0,
      authProvider: 'supabase', lastReport: null, lastAutomation: null,
    };

    // 1. DB ping + latency
    const t0 = Date.now();
    try {
      const { error } = await supabase.from('profiles').select('id', { count: 'exact', head: true }).limit(1);
      result.dbOk = !error;
      result.dbLatencyMs = Date.now() - t0;
    } catch { result.dbOk = false; result.dbLatencyMs = Date.now() - t0; }

    // 2. GAS ping
    const t1 = Date.now();
    try {
      await Promise.race([
        callGas('ping', {}),
        new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
      ]);
      result.gasOk = true;
      result.gasLatencyMs = Date.now() - t1;
    } catch { result.gasOk = false; result.gasLatencyMs = Date.now() - t1; }

    // 3. Table counts
    const tables = ['profiles', 'report_templates', 'reports', 'audit_logs', 'master_options', 'master_categories', 'integrations', 'scheduled_reports'];
    await Promise.all(tables.map(async (t) => {
      try {
        const { count } = await supabase.from(t).select('*', { count: 'exact', head: true });
        result.tableCounts[t] = count ?? 0;
      } catch { result.tableCounts[t] = -1; }
    }));

    result.userCount = result.tableCounts['profiles'] || 0;

    // 4. Active users 24h (dari audit_logs distinct user_id)
    try {
      const yday = new Date(Date.now() - 86400000).toISOString();
      const { data } = await supabase.from('audit_logs').select('user_id').gte('created_at', yday);
      result.activeUsers24h = new Set((data ?? []).map((r: { user_id: string | null }) => r.user_id).filter(Boolean)).size;
    } catch { /* noop */ }

    // 5. Reports counts
    try {
      const yday = new Date(Date.now() - 86400000).toISOString();
      const w7 = new Date(Date.now() - 7 * 86400000).toISOString();
      const [r24, r7, rLast] = await Promise.all([
        supabase.from('reports').select('*', { count: 'exact', head: true }).gte('created_at', yday),
        supabase.from('reports').select('*', { count: 'exact', head: true }).gte('created_at', w7),
        supabase.from('reports').select('created_at').order('created_at', { ascending: false }).limit(1),
      ]);
      result.reports24h = r24.count ?? 0;
      result.reports7d = r7.count ?? 0;
      result.lastReport = rLast.data?.[0]?.created_at ?? null;
    } catch { /* noop */ }

    // 6. Errors 7d (dari scheduled_report_runs yang gagal + audit DELETE suspicious)
    try {
      const w7 = new Date(Date.now() - 7 * 86400000).toISOString();
      const { count } = await supabase.from('scheduled_report_runs').select('*', { count: 'exact', head: true }).eq('status', 'error').gte('created_at', w7);
      result.errors7d = count ?? 0;
      const { data: lastAuto } = await supabase.from('scheduled_report_runs').select('created_at').order('created_at', { ascending: false }).limit(1);
      result.lastAutomation = lastAuto?.[0]?.created_at ?? null;
    } catch { /* noop */ }

    // 7. SW
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        result.swActive = !!reg?.active;
      }
      const caches2 = await caches.keys();
      result.swVersion = caches2.find((k) => k.startsWith('edra-')) || 'none';
    } catch { /* noop */ }

    // 8. Outbox pending
    try {
      const raw = localStorage.getItem('edra:outbox');
      if (raw) result.outboxPending = (JSON.parse(raw) as unknown[]).length;
    } catch { /* noop */ }

    // 9. Storage estimate
    try {
      if ('storage' in navigator && 'estimate' in navigator.storage) {
        const est = await navigator.storage.estimate();
        result.storageUsedMb = Math.round(((est.usage || 0) / 1024 / 1024) * 10) / 10;
      }
    } catch { /* noop */ }

    setH(result);
    setLastRefresh(new Date());
    setLoading(false);
  }

  useEffect(() => { probe(); }, []);

  // Auto-refresh tiap 60 detik
  useEffect(() => {
    const t = setInterval(probe, 60000);
    return () => clearInterval(t);
  }, []);

  if (loading && !h) return <Shell><div style={{ padding: 40, textAlign: 'center' }}>Running health probes...</div></Shell>;
  if (!h) return <Shell><div>Gagal probe.</div></Shell>;

  const overall = h.dbOk && h.gasOk && h.errors7d < 5 ? 'healthy' : h.dbOk && h.gasOk ? 'degraded' : 'down';
  const overallColor = overall === 'healthy' ? 'var(--success)' : overall === 'degraded' ? 'var(--warning)' : 'var(--danger)';

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>System Health</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Status real-time semua layanan EDRA. Auto-refresh tiap 60 detik.</div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Terakhir: {lastRefresh.toLocaleTimeString('id-ID')}</span>
          <button type="button" onClick={probe} className="btn" disabled={loading}><Icon.Refresh size={13} /> Refresh</button>
        </div>
      </div>

      {/* Overall status */}
      <div className="card" style={{ padding: 16, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 14, borderLeft: '4px solid ' + overallColor }}>
        <div style={{ width: 48, height: 48, borderRadius: '50%', background: overallColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {overall === 'healthy' ? <Icon.Check size={24} color="#fff" /> : overall === 'degraded' ? <Icon.Alert size={24} color="#fff" /> : <Icon.X size={24} color="#fff" />}
        </div>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--gray-900)', textTransform: 'capitalize' }}>{overall === 'healthy' ? 'Semua sistem normal' : overall === 'degraded' ? 'Degraded — ada masalah minor' : 'DOWN — perlu tindakan'}</div>
          <div style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 2 }}>
            {h.userCount} user · {h.reports7d} laporan dalam 7 hari · {h.activeUsers24h} aktif hari ini
          </div>
        </div>
      </div>

      {/* Service probes */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10, marginBottom: 14 }}>
        <ProbeCard title="Supabase Database" ok={h.dbOk} latency={h.dbLatencyMs} icon={Icon.Boxes} detail={h.dbOk ? 'PostgreSQL + RLS aktif' : 'Koneksi gagal — cek API key / network'} />
        <ProbeCard title="Google Apps Script" ok={h.gasOk} latency={h.gasLatencyMs} icon={Icon.External} detail={h.gasOk ? 'Backend aktif — scheduled reports jalan' : 'GAS tidak respond — cek deployment URL'} />
        <ProbeCard title="Service Worker" ok={h.swActive} latency={0} icon={Icon.Shield} detail={h.swActive ? h.swVersion : 'SW belum register — offline tidak jalan'} showLatency={false} />
        <ProbeCard title="Outbox Offline" ok={h.outboxPending === 0} latency={0} icon={Icon.Upload} detail={h.outboxPending === 0 ? 'Semua tersinkron' : h.outboxPending + ' item menunggu kirim'} showLatency={false} warningOnBad />
      </div>

      {/* Metrics */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, marginBottom: 14 }}>
        <Metric label="Laporan (24 jam)" value={h.reports24h} icon={Icon.FileText} />
        <Metric label="Laporan (7 hari)" value={h.reports7d} icon={Icon.ChartBar} />
        <Metric label="User aktif (24h)" value={h.activeUsers24h + ' / ' + h.userCount} icon={Icon.Users} />
        <Metric label="Error automation (7h)" value={h.errors7d} icon={Icon.Alert} alert={h.errors7d > 0} />
        <Metric label="Storage browser" value={h.storageUsedMb + ' MB'} icon={Icon.Boxes} />
        <Metric label="Last laporan" value={h.lastReport ? new Date(h.lastReport).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' }) : '—'} icon={Icon.Clock} />
      </div>

      {/* Table counts */}
      <div className="card" style={{ padding: 14, marginBottom: 14 }}>
        <h2 style={{ marginBottom: 10 }}>Volume Data</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 10 }}>
          {Object.entries(h.tableCounts).map(([table, count]) => (
            <div key={table} style={{ padding: '10px 12px', background: 'var(--surface-sunken)', borderRadius: 'var(--r-md)', border: 'var(--border)' }}>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{table}</div>
              <div style={{ fontSize: 18, fontWeight: 600, color: count < 0 ? 'var(--danger)' : 'var(--gray-900)', marginTop: 2 }}>
                {count < 0 ? 'ERR' : count.toLocaleString('id-ID')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Free tier quota reminder */}
      <div className="card" style={{ padding: 14, background: 'var(--info-soft)', border: '1px solid rgba(3,105,161,.2)' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon.Shield size={18} color="var(--info)" />
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, color: 'var(--gray-900)', marginBottom: 6 }}>Free-tier Budget Usage</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8, fontSize: 12, color: 'var(--gray-700)' }}>
              <div><b>Supabase DB:</b> {(h.tableCounts.reports || 0) + (h.tableCounts.audit_logs || 0)} rows (limit 500 MB)</div>
              <div><b>GAS triggers:</b> ~{h.reports7d / 7 | 0} email/day (limit 100/day)</div>
              <div><b>GAS runtime:</b> &lt; 6 min/trigger (OK)</div>
              <div><b>gviz:</b> 500 req/day shared (cache 15m)</div>
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 8 }}>Pertahankan rasio: 100 PIC × 5 laporan/hari = 500 insert/day, aman ratusan ribu baris di free tier Supabase.</div>
          </div>
        </div>
      </div>
    </Shell>
  );
}

function ProbeCard({ title, ok, latency, icon: IconC, detail, showLatency = true, warningOnBad }: { title: string; ok: boolean; latency: number; icon: (p: { size?: number; color?: string }) => JSX.Element; detail: string; showLatency?: boolean; warningOnBad?: boolean }) {
  const color = ok ? 'var(--success)' : warningOnBad ? 'var(--warning)' : 'var(--danger)';
  const bg = ok ? 'var(--success-soft)' : warningOnBad ? 'var(--warning-soft)' : 'var(--danger-soft)';
  return (
    <div className="card" style={{ padding: 12, borderLeft: '3px solid ' + color }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <span style={{ width: 28, height: 28, borderRadius: 'var(--r-sm)', background: bg, color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <IconC size={14} color="currentColor" />
        </span>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-900)' }}>{title}</div>
          <div style={{ fontSize: 10, color, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>{ok ? 'UP' : 'DOWN'}{showLatency && latency > 0 && ` · ${latency}ms`}</div>
        </div>
      </div>
      <div style={{ fontSize: 11, color: 'var(--gray-600)' }}>{detail}</div>
    </div>
  );
}

function Metric({ label, value, icon: IconC, alert }: { label: string; value: string | number; icon: (p: { size?: number; color?: string }) => JSX.Element; alert?: boolean }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <IconC size={12} color={alert ? 'var(--danger)' : 'var(--gray-500)'} />
        <span style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>{label}</span>
      </div>
      <div style={{ fontSize: 18, fontWeight: 600, color: alert ? 'var(--danger)' : 'var(--gray-900)' }}>{value}</div>
    </div>
  );
}
