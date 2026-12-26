import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';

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
  const color = pct >= 100 ? '#0f6b48' : pct >= 70 ? '#a85c10' : '#c43d42';
  return (
    <div style={{ textAlign: 'center' }}>
      <svg viewBox="0 0 200 110" style={{ width: '100%', maxWidth: 220 }}>
        <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke="#e3e9f0" strokeWidth="18" strokeLinecap="round" />
        <path d="M 10 100 A 90 90 0 0 1 190 100" fill="none" stroke={color} strokeWidth="18" strokeLinecap="round" strokeDasharray={fill * 2.83 + ' 283'} />
        <text x="100" y="80" textAnchor="middle" fontSize="28" fontWeight="800" fill={color}>{value.toFixed(1)}%</text>
        <text x="100" y="98" textAnchor="middle" fontSize="9" fill="#5b6b80">Target {target}%</text>
      </svg>
      <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>{label}</div>
    </div>
  );
}

export default function SpvLemburSummary() {
  const [rowsCur, setRowsCur] = useState<OT[]>([]);
  const [rowsPrev, setRowsPrev] = useState<OT[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [targetPct, setTargetPct] = useState(8);
  const [jamNormal, setJamNormal] = useState(176);

  useEffect(() => {
    const [fC, tC] = monthRange(0);
    const [fP, tP] = monthRange(-1);
    supabase.from('overtime').select('id,user_id,tgl,jam,kategori').gte('tgl', fC).lte('tgl', tC).then(({ data }) => setRowsCur((data as OT[]) ?? []));
    supabase.from('overtime').select('id,user_id,tgl,jam,kategori').gte('tgl', fP).lte('tgl', tP).then(({ data }) => setRowsPrev((data as OT[]) ?? []));
    supabase.from('profiles').select('id,full_name,role').eq('is_active', true).then(({ data }) => setUsers((data as Profile[]) ?? []));
    supabase.from('settings').select('key,value').in('key', ['target_ot_pct','jam_normal_bulan']).then(({ data }) => {
      ((data as { key: string; value: string }[]) ?? []).forEach((r) => {
        if (r.key === 'target_ot_pct' && r.value) setTargetPct(Number(r.value));
        if (r.key === 'jam_normal_bulan' && r.value) setJamNormal(Number(r.value));
      });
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
        <h1 style={{ margin: 0, fontSize: 22 }}>Summary Lembur TJKN</h1>
        <div style={{ fontSize: 13, color: '#5b6b80' }}>Target {targetPct}% · Jam normal {jamNormal}j/orang/bulan · {new Date().toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14, marginBottom: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <Gauge value={otPctGlobal} target={targetPct} label={'OT% vs semua user (' + users.length + ')'} />
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <Gauge value={otPctActive} target={targetPct} label={'OT% vs yang lembur (' + activeUsers + ')'} />
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>Total jam</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#102b46' }}>{totalJam.toFixed(1)}j</div>
          <div style={{ fontSize: 11, color: change == null ? '#5b6b80' : change >= 0 ? '#a8292f' : '#0f6b48' }}>
            {change != null ? (change >= 0 ? '▲ ' : '▼ ') + Math.abs(change).toFixed(1) + '% vs bulan lalu (' + totalJamPrev.toFixed(1) + 'j)' : 'Belum ada data bulan lalu'}
          </div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <div style={{ fontSize: 11, color: '#5b6b80', textTransform: 'uppercase', fontWeight: 700 }}>User lembur</div>
          <div style={{ fontSize: 32, fontWeight: 800, color: '#102b46' }}>{activeUsers}</div>
          <div style={{ fontSize: 11, color: '#5b6b80' }}>dari {users.length} user aktif ({users.length ? Math.round((activeUsers / users.length) * 100) : 0}%)</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14, marginBottom: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <b style={{ fontSize: 14 }}>Jam lembur per tanggal</b>
          <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 8 }}>{byDay.length} hari aktif bulan ini</div>
          {byDay.length > 0 ? <Bars items={byDay} color="#d98a2b" /> : <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 13 }}>Belum ada lembur bulan ini</div>}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
          <b style={{ fontSize: 14 }}>Per kategori</b>
          <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 8 }}>Distribusi OT</div>
          {byCategory.length > 0 ? <Bars items={byCategory} color="#7351b5" /> : <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 13 }}>-</div>}
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: '12px 16px', borderBottom: '1px solid #e3e9f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <b style={{ fontSize: 14 }}>Peringkat OT per orang bulan ini</b>
          <span style={{ fontSize: 11, color: '#5b6b80' }}>{byUser.length} dari {users.length} user</span>
        </div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead style={{ background: '#f7f9fc', fontSize: 11, color: '#5b6b80', textTransform: 'uppercase' }}>
            <tr><th style={{ padding: '10px 14px', textAlign: 'left', width: 30 }}>#</th><th style={{ padding: '10px 14px', textAlign: 'left' }}>Nama</th><th style={{ padding: '10px 14px', textAlign: 'right' }}>Jam</th><th style={{ padding: '10px 14px', textAlign: 'right' }}>OT%</th><th style={{ padding: '10px 14px', textAlign: 'left' }}>Status</th></tr>
          </thead>
          <tbody>
            {byUser.map((u, i) => {
              const status = u.pct >= targetPct ? { label: '✓ Target', color: '#0f6b48' } : u.pct >= targetPct * 0.5 ? { label: 'Di bawah', color: '#a85c10' } : { label: 'Jauh target', color: '#c43d42' };
              return (
                <tr key={i} style={{ borderTop: '1px solid #e3e9f0' }}>
                  <td style={{ padding: '10px 14px' }}>{i + 1}</td>
                  <td style={{ padding: '10px 14px' }}>{u.user?.full_name || '(tidak ditemukan)'}<div style={{ fontSize: 10, color: '#5b6b80' }}>{u.user?.role}</div></td>
                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{u.jam.toFixed(1)}j</td>
                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: 700, color: status.color }}>{u.pct.toFixed(1)}%</td>
                  <td style={{ padding: '10px 14px' }}><span style={{ background: status.color + '20', color: status.color, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{status.label}</span></td>
                </tr>
              );
            })}
            {byUser.length === 0 && <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Belum ada data lembur bulan ini.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: 14, background: '#eaf3fb', border: '1px solid #b8d4ea', borderRadius: 12, padding: 14, fontSize: 12, color: '#172536' }}>
        <b>💡 Catatan:</b> Target OT {targetPct}% artinya jam lembur dibagi jam normal ({jamNormal}j/bulan) × 100%. OT di <b>atas</b> target TJKN = bagus (produktif). Di bawah target = kurang produktif atau kurang kesempatan. Edit target di <b>Admin → Pengaturan</b>.
      </div>
    </Shell>
  );
}
