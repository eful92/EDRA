import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';
import EmptyState from '../components/EmptyState';
import { Icon } from '../components/Icon';

type OT = { id: string; user_id: string; tgl: string; jam: number; kategori: string | null };
type Profile = { id: string; full_name: string; role: string };

function iso(d: Date) { return d.toISOString().slice(0, 10); }
function monthRange(off = 0): [string, string] {
  const d = new Date();
  d.setMonth(d.getMonth() + off, 1);
  const from = iso(d);
  d.setMonth(d.getMonth() + 1, 0);
  return [from, iso(d)];
}

function Gauge({ value, target, label }: { value: number; target: number; label: string }) {
  const pct = Math.min(200, (value / Math.max(1, target)) * 100);
  const fill = Math.min(100, pct);
  const color = pct >= 100 ? 'var(--success)' : pct >= 70 ? 'var(--warning)' : 'var(--danger)';
  return (
    <div style={{ textAlign: 'center' }}>
      <svg viewBox="0 0 200 110" style={{ width: '100%', maxWidth: 200 }}>
        <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke="var(--gray-100)" strokeWidth="14" strokeLinecap="round" />
        <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke={color} strokeWidth="14" strokeLinecap="round" strokeDasharray={fill * 2.83 + ' 283'} />
        <text x="100" y="80" textAnchor="middle" fontSize="24" fontWeight="600" fill={color} style={{ letterSpacing: '-0.02em' }}>{value.toFixed(1)}%</text>
        <text x="100" y="98" textAnchor="middle" fontSize="9" fill="var(--gray-500)">Target {target}%</text>
      </svg>
      <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{label}</div>
    </div>
  );
}

export default function SpvLemburSummary() {
  const [rowsCur, setRowsCur] = useState<OT[]>([]);
  const [rowsPrev, setRowsPrev] = useState<OT[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [targetPct, setTargetPct] = useState(8);
  const [jamNormal, setJamNormal] = useState(176);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const [fC, tC] = monthRange(0);
    const [fP, tP] = monthRange(-1);
    Promise.all([
      supabase.from('overtime').select('id,user_id,tgl,jam,kategori').gte('tgl', fC).lte('tgl', tC),
      supabase.from('overtime').select('id,user_id,tgl,jam,kategori').gte('tgl', fP).lte('tgl', tP),
      supabase.from('profiles').select('id,full_name,role').eq('is_active', true),
      supabase.from('settings').select('key,value').in('key', ['target_ot_pct','jam_normal_bulan']),
    ]).then(([c, p, u, s]) => {
      setRowsCur((c.data as OT[]) ?? []);
      setRowsPrev((p.data as OT[]) ?? []);
      setUsers((u.data as Profile[]) ?? []);
      ((s.data as { key: string; value: string }[]) ?? []).forEach((r) => {
        if (r.key === 'target_ot_pct' && r.value) setTargetPct(Number(r.value));
        if (r.key === 'jam_normal_bulan' && r.value) setJamNormal(Number(r.value));
      });
      setLoading(false);
    });
  }, []);

  const totalJam = useMemo(() => rowsCur.reduce((a, r) => a + Number(r.jam || 0), 0), [rowsCur]);
  const totalJamPrev = useMemo(() => rowsPrev.reduce((a, r) => a + Number(r.jam || 0), 0), [rowsPrev]);
  const activeUsers = useMemo(() => Array.from(new Set(rowsCur.map((r) => r.user_id))).length, [rowsCur]);
  const otPctGlobal = useMemo(() => {
    const normalTotal = users.length * jamNormal;
    return normalTotal ? (totalJam / normalTotal) * 100 : 0;
  }, [totalJam, users.length, jamNormal]);
  const otPctActive = useMemo(() => {
    const normalTotal = activeUsers * jamNormal;
    return normalTotal ? (totalJam / normalTotal) * 100 : 0;
  }, [totalJam, activeUsers, jamNormal]);

  const byUser = useMemo(() => {
    const m: Record<string, number> = {};
    rowsCur.forEach((r) => { m[r.user_id] = (m[r.user_id] || 0) + Number(r.jam || 0); });
    return Object.entries(m).map(([uid, jam]) => ({ user: users.find((u) => u.id === uid), jam, pct: (jam / jamNormal) * 100 })).sort((a, b) => b.jam - a.jam);
  }, [rowsCur, users, jamNormal]);

  const byDay = useMemo(() => {
    const m: Record<string, number> = {};
    rowsCur.forEach((r) => { m[r.tgl] = (m[r.tgl] || 0) + Number(r.jam || 0); });
    return Object.entries(m).sort(([a], [b]) => a.localeCompare(b)).map(([tgl, jam]) => ({ label: tgl.slice(-2), value: Math.round(jam * 10) / 10 }));
  }, [rowsCur]);

  const byCategory = useMemo(() => {
    const m: Record<string, number> = {};
    rowsCur.forEach((r) => { const k = r.kategori || 'Lainnya'; m[k] = (m[k] || 0) + Number(r.jam || 0); });
    return Object.entries(m).map(([label, value]) => ({ label, value: Math.round(value * 10) / 10 })).sort((a, b) => b.value - a.value);
  }, [rowsCur]);

  const change = totalJamPrev > 0 ? ((totalJam - totalJamPrev) / totalJamPrev) * 100 : null;

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Summary Lembur TJKN</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
          Target {targetPct}% · Jam normal {jamNormal}j/orang/bulan · {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}
        </div>
      </div>

      {/* KPI row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 14 }}>
        <div className="card" style={{ padding: 14 }}>
          <Gauge value={otPctGlobal} target={targetPct} label={'OT% vs semua user (' + users.length + ')'} />
        </div>
        <div className="card" style={{ padding: 14 }}>
          <Gauge value={otPctActive} target={targetPct} label={'OT% vs yang lembur (' + activeUsers + ')'} />
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>Total Jam</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 6 }}>
            <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em' }}>{totalJam.toFixed(1)}</div>
            <span style={{ fontSize: 13, color: 'var(--gray-500)' }}>jam</span>
          </div>
          <div style={{ fontSize: 11, color: change == null ? 'var(--gray-500)' : change >= 0 ? 'var(--danger)' : 'var(--success)', marginTop: 4, fontWeight: 500 }}>
            {change != null
              ? (change >= 0 ? '↑ ' : '↓ ') + Math.abs(change).toFixed(1) + '% vs bulan lalu (' + totalJamPrev.toFixed(1) + 'j)'
              : 'Belum ada data bulan lalu'}
          </div>
        </div>
        <div className="card" style={{ padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>User Lembur</div>
          <div style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', marginTop: 6 }}>{activeUsers}</div>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>
            dari {users.length} user aktif ({users.length ? Math.round((activeUsers / users.length) * 100) : 0}%)
          </div>
        </div>
      </div>

      {/* Charts */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12, marginBottom: 14 }}>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <h2>Jam lembur per tanggal</h2>
            <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{byDay.length} hari aktif</span>
          </div>
          {byDay.length > 0 ? <Bars items={byDay} color="var(--warning)" /> : <div style={{ padding: 30, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>Belum ada lembur bulan ini</div>}
        </div>
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
            <h2>Per kategori</h2>
          </div>
          {byCategory.length > 0 ? <Bars items={byCategory} color="var(--accent)" /> : <div style={{ padding: 30, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>—</div>}
        </div>
      </div>

      {/* Leaderboard */}
      <div className="card" style={{ overflow: 'hidden' }}>
        <div style={{ padding: '10px 14px', borderBottom: 'var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Peringkat OT per orang</h2>
          <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{byUser.length} dari {users.length} user</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', fontWeight: 600, letterSpacing: 0.4 }}>
                <th style={{ padding: '10px 14px', textAlign: 'left', width: 40 }}>#</th>
                <th style={{ padding: '10px 14px', textAlign: 'left' }}>Nama</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>Jam</th>
                <th style={{ padding: '10px 14px', textAlign: 'right' }}>OT%</th>
                <th style={{ padding: '10px 14px', textAlign: 'left' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} style={{ padding: 30, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12 }}>Memuat...</td></tr>
              ) : byUser.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: 0 }}><EmptyState icon={Icon.Timer} title="Belum ada lembur bulan ini" description="Data akan muncul begitu PIC mulai catat lembur." compact /></td></tr>
              ) : byUser.map((u, i) => {
                const status = u.pct >= targetPct
                  ? { label: 'Target', cls: 'badge badge-success' }
                  : u.pct >= targetPct * 0.5
                    ? { label: 'Di bawah', cls: 'badge badge-warning' }
                    : { label: 'Jauh target', cls: 'badge badge-danger' };
                return (
                  <tr key={i} style={{ borderTop: 'var(--border)' }}>
                    <td style={{ padding: '10px 14px', color: 'var(--gray-500)' }}>{i + 1}</td>
                    <td style={{ padding: '10px 14px' }}>
                      <div style={{ fontWeight: 500 }}>{u.user?.full_name || '(tidak ditemukan)'}</div>
                      <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{u.user?.role}</div>
                    </td>
                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>{u.jam.toFixed(1)}</td>
                    <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 600 }}>{u.pct.toFixed(1)}%</td>
                    <td style={{ padding: '10px 14px' }}><span className={status.cls}>{status.label}</span></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ marginTop: 14, padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ color: 'var(--info)', marginTop: 2 }}><Icon.Alert size={14} /></div>
        <div style={{ fontSize: 12, color: 'var(--gray-700)', lineHeight: 1.5 }}>
          <b>Catatan:</b> Target OT {targetPct}% artinya jam lembur dibagi jam normal ({jamNormal}j/bulan) × 100%. OT di atas target TJKN = produktif. Di bawah target = kurang produktif atau kurang kesempatan. Edit target di <b>Admin → Pengaturan</b>.
        </div>
      </div>
    </Shell>
  );
}
