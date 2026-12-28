import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { ProgressBar } from '../components/Chart';
import { toast } from '../lib/toast';

type Profile = { id: string; full_name: string; username: string; role: string; warehouse_id: string | null; is_active: boolean };
type Report = {
  id: string; template_code: string; tgl: string; status: string;
  created_by: string; created_at: string; submitted_at: string | null;
  reject_reason: string | null;
};
type Warehouse = { id: string; name: string };
type Period = '7d' | '30d' | '90d';

type UserMetrics = {
  user: Profile;
  warehouseName: string;
  total: number;
  approved: number;
  rejected: number;
  submitted: number;
  draft: number;
  approvalRate: number;         // 0-100
  rejectRate: number;
  activeDays: number;           // days dengan min 1 report
  lateSubmissions: number;      // created > 3 days after tgl
  avgPerActiveDay: number;
  score: number;                // 0-100 composite
  streak: number;               // consecutive days submit
};

function daysAgo(n: number) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); }

function computeScore(m: Omit<UserMetrics, 'score'>): number {
  // Weighted composite: approval rate (40%), active days ratio (30%),
  // late penalty (15%), volume relative (15%). Clamped 0-100.
  if (m.total === 0) return 0;
  const approvalScore = m.approvalRate;
  const lateScore = Math.max(0, 100 - (m.lateSubmissions / m.total) * 200);
  // activeDaysScore: 1 report/hari untuk 30 hari = 100
  const activeDaysScore = Math.min(100, (m.activeDays / 30) * 100);
  const volumeScore = Math.min(100, m.total * 3);  // 33+ report → 100
  return Math.round(approvalScore * 0.4 + activeDaysScore * 0.3 + lateScore * 0.15 + volumeScore * 0.15);
}

function computeStreak(reports: Report[]): number {
  if (reports.length === 0) return 0;
  const days = new Set(reports.map((r) => r.tgl));
  let streak = 0;
  let cursor = new Date();
  for (let i = 0; i < 365; i++) {
    const key = cursor.toISOString().slice(0, 10);
    if (days.has(key)) streak++;
    else if (streak > 0) break;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export default function Performance() {
  const [period, setPeriod] = useState<Period>('30d');
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [reports, setReports] = useState<Report[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState<'all'|'PIC'|'SPV'|'ADMIN'|'MANAGER'>('all');
  const [sortBy, setSortBy] = useState<'score'|'total'|'approvalRate'|'streak'|'name'>('score');

  async function load() {
    setLoading(true);
    try {
      const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
      const from = daysAgo(days);
      const [p, r, w] = await Promise.all([
        supabase.from('profiles').select('id,full_name,username,role,warehouse_id,is_active'),
        supabase.from('reports').select('id,template_code,tgl,status,created_by,created_at,submitted_at,reject_reason').gte('tgl', from).limit(10000),
        supabase.from('warehouses').select('id,name'),
      ]);
      if (p.error) throw p.error;
      if (r.error) throw r.error;
      if (w.error) throw w.error;
      setProfiles((p.data as Profile[]) ?? []);
      setReports((r.data as Report[]) ?? []);
      setWarehouses((w.data as Warehouse[]) ?? []);
    } catch (e) {
      toast.error('Gagal muat data: ' + (e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [period]);

  const metrics = useMemo<UserMetrics[]>(() => {
    const whName = Object.fromEntries(warehouses.map((w) => [w.id, w.name]));
    const byUser: Record<string, Report[]> = {};
    for (const r of reports) {
      (byUser[r.created_by] = byUser[r.created_by] || []).push(r);
    }
    const result: UserMetrics[] = [];
    for (const u of profiles) {
      if (!u.is_active) continue;
      const uReports = byUser[u.id] || [];
      const total = uReports.length;
      const approved = uReports.filter((r) => r.status === 'APPROVED').length;
      const rejected = uReports.filter((r) => r.status === 'REJECTED').length;
      const submitted = uReports.filter((r) => r.status === 'SUBMITTED').length;
      const draft = uReports.filter((r) => r.status === 'DRAFT').length;
      const activeDays = new Set(uReports.map((r) => r.tgl)).size;
      const lateSubmissions = uReports.filter((r) => {
        if (!r.created_at || !r.tgl) return false;
        const diff = (new Date(r.created_at).getTime() - new Date(r.tgl + 'T00:00:00').getTime()) / 86400000;
        return diff > 3;
      }).length;
      const approvalRate = total ? Math.round((approved / total) * 100) : 0;
      const rejectRate = total ? Math.round((rejected / total) * 100) : 0;
      const avgPerActiveDay = activeDays ? total / activeDays : 0;
      const streak = computeStreak(uReports);

      const base = { user: u, warehouseName: u.warehouse_id ? (whName[u.warehouse_id] || '-') : '-',
        total, approved, rejected, submitted, draft, approvalRate, rejectRate, activeDays, lateSubmissions,
        avgPerActiveDay, streak };
      result.push({ ...base, score: computeScore(base) });
    }
    // Filter by role & sort
    const filtered = roleFilter === 'all' ? result : result.filter((m) => m.user.role === roleFilter);
    filtered.sort((a, b) => {
      if (sortBy === 'name') return (a.user.full_name || '').localeCompare(b.user.full_name || '');
      const va = (a as unknown as Record<string, number>)[sortBy] || 0;
      const vb = (b as unknown as Record<string, number>)[sortBy] || 0;
      return vb - va;
    });
    return filtered;
  }, [profiles, reports, warehouses, roleFilter, sortBy]);

  const topPerformer = metrics[0];
  const totalReports = reports.length;
  const activeUsers = metrics.filter((m) => m.total > 0).length;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Performance per PIC</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Leaderboard konsistensi dan approval rate per karyawan. Composite score: 40% approval + 30% consistency + 15% timeliness + 15% volume.</div>
        </div>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {(['7d','30d','90d'] as Period[]).map((p) => (
            <button key={p} type="button" onClick={() => setPeriod(p)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: period === p ? 'var(--gray-100)' : 'transparent', color: period === p ? 'var(--gray-900)' : 'var(--gray-600)' }}>
              {p === '7d' ? '7 hari' : p === '30d' ? '30 hari' : '90 hari'}
            </button>
          ))}
        </div>
      </div>

      {loading && <SkeletonList count={5} />}

      {!loading && (
        <>
          {/* Summary cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Top Performer</div>
              <div style={{ fontSize: 15, fontWeight: 600, marginTop: 6, color: 'var(--gray-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {topPerformer?.user.full_name || '—'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                Score {topPerformer?.score || 0}/100
              </div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>User Aktif</div>
              <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{activeUsers}<span style={{ fontSize: 14, color: 'var(--gray-500)' }}>/{metrics.length}</span></div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>yang submit min 1 laporan</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Total Laporan</div>
              <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{totalReports}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>di periode ini</div>
            </div>
            <div className="card" style={{ padding: 14 }}>
              <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Rata-rata/User</div>
              <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{activeUsers ? Math.round(totalReports / activeUsers) : 0}</div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>laporan/user aktif</div>
            </div>
          </div>

          {/* Filters */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Role:</span>
            {(['all','PIC','SPV','ADMIN','MANAGER'] as const).map((r) => (
              <button key={r} type="button" onClick={() => setRoleFilter(r)} style={{
                padding: '4px 10px', borderRadius: 999, fontSize: 11, cursor: 'pointer', fontWeight: 500,
                background: roleFilter === r ? 'var(--gray-900)' : '#fff',
                color: roleFilter === r ? '#fff' : 'var(--gray-700)',
                border: roleFilter === r ? 'none' : 'var(--border)'
              }}>{r === 'all' ? 'Semua' : r}</button>
            ))}
            <span style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginLeft: 12 }}>Urut:</span>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value as typeof sortBy)} className="input" style={{ height: 28, fontSize: 11, padding: '0 8px', width: 140 }}>
              <option value="score">Score tertinggi</option>
              <option value="total">Total laporan</option>
              <option value="approvalRate">Approval rate</option>
              <option value="streak">Streak terpanjang</option>
              <option value="name">Nama A-Z</option>
            </select>
          </div>

          {/* Leaderboard */}
          {metrics.length === 0 ? (
            <div className="card">
              <EmptyState icon={Icon.Users} title="Tidak ada user" description="Belum ada user aktif di role ini." />
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 720 }}>
                <thead style={{ background: 'var(--gray-50)' }}>
                  <tr>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, width: 36 }}>#</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Nama</th>
                    <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Gudang</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Score</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Total</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Approval</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Reject</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Hari Aktif</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Streak</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Telat</th>
                  </tr>
                </thead>
                <tbody>
                  {metrics.map((m, i) => {
                    const rankBg = i === 0 ? 'var(--warm-soft)' : i === 1 ? 'var(--accent-soft)' : i === 2 ? 'var(--warning-soft)' : undefined;
                    const scoreColor = m.score >= 80 ? 'var(--success)' : m.score >= 60 ? 'var(--warning)' : m.score >= 1 ? 'var(--danger)' : 'var(--gray-400)';
                    return (
                      <tr key={m.user.id} style={{ borderTop: 'var(--border)' }}>
                        <td style={{ padding: '10px 12px', fontWeight: 600, fontVariantNumeric: 'tabular-nums', background: rankBg, color: i < 3 ? 'var(--gray-900)' : 'var(--gray-500)' }}>
                          {i + 1}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 500, color: 'var(--gray-900)' }}>{m.user.full_name || '—'}</div>
                          <div style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{m.user.username} · {m.user.role}</div>
                        </td>
                        <td style={{ padding: '10px 12px', color: 'var(--gray-700)', fontSize: 11 }}>{m.warehouseName}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                          <div style={{ fontSize: 15, fontWeight: 600, color: scoreColor, fontVariantNumeric: 'tabular-nums' }}>{m.score}</div>
                          <div style={{ marginTop: 3 }}>
                            <ProgressBar value={m.score} color={scoreColor} height={3} />
                          </div>
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', fontWeight: 500 }}>{m.total}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                          <div style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--success)', fontWeight: 500 }}>{m.approved}</div>
                          <div style={{ fontSize: 9, color: 'var(--gray-500)' }}>{m.approvalRate}%</div>
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                          <div style={{ fontVariantNumeric: 'tabular-nums', color: m.rejected > 0 ? 'var(--danger)' : 'var(--gray-500)' }}>{m.rejected}</div>
                          {m.rejected > 0 && <div style={{ fontSize: 9, color: 'var(--gray-500)' }}>{m.rejectRate}%</div>}
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: 'var(--gray-700)' }}>{m.activeDays}</td>
                        <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                          {m.streak > 0 ? (
                            <span style={{ fontVariantNumeric: 'tabular-nums', color: m.streak >= 7 ? 'var(--success)' : 'var(--gray-700)', fontWeight: m.streak >= 7 ? 600 : 400 }}>
                              {m.streak >= 7 ? '🔥 ' : ''}{m.streak}
                            </span>
                          ) : (
                            <span style={{ color: 'var(--gray-400)' }}>—</span>
                          )}
                        </td>
                        <td style={{ padding: '10px 8px', textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: m.lateSubmissions > 0 ? 'var(--warning)' : 'var(--gray-400)' }}>
                          {m.lateSubmissions || '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Legend */}
          <div style={{ marginTop: 10, fontSize: 10, color: 'var(--gray-500)', display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            <span><b style={{ color: 'var(--gray-700)' }}>Score</b>: 40% approval + 30% active days + 15% timeliness + 15% volume</span>
            <span><b style={{ color: 'var(--gray-700)' }}>Streak</b>: hari berturut-turut submit laporan (sampai hari ini)</span>
            <span><b style={{ color: 'var(--gray-700)' }}>Telat</b>: laporan submit lebih dari 3 hari setelah tanggal kejadian</span>
          </div>
        </>
      )}
    </Shell>
  );
}
