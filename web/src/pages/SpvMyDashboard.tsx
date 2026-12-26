import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { KPI, Bars } from '../components/Chart';

type Report = { template_code: string; tgl: string; status: string; payload_json: Record<string, unknown> };
type Period = 'minggu' | 'bulan' | 'tahun';

function range(p: Period): [string, string] {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now);
  if (p === 'minggu') from.setDate(from.getDate() - 7);
  else if (p === 'bulan') from.setDate(1);
  else from.setMonth(0, 1);
  return [from.toISOString().slice(0, 10), to];
}

function weekBuckets(rows: Report[]) {
  const b: Record<string, number> = { W1: 0, W2: 0, W3: 0, W4: 0, W5: 0 };
  rows.forEach((r) => { const d = Number(r.tgl.slice(-2)); b['W' + Math.min(5, Math.floor((d - 1) / 7) + 1)]++; });
  return Object.entries(b).map(([label, value]) => ({ label, value }));
}
function dayBuckets(rows: Report[]) {
  const names = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
  const b: Record<string, number> = Object.fromEntries(names.map((n) => [n, 0]));
  rows.forEach((r) => { b[names[new Date(r.tgl).getDay()]]++; });
  return names.map((n) => ({ label: n, value: b[n] }));
}
function monthBuckets(rows: Report[]) {
  const names = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
  const b = names.map(() => 0);
  rows.forEach((r) => { const m = Number(r.tgl.slice(5, 7)) - 1; if (m >= 0 && m < 12) b[m]++; });
  return names.map((n, i) => ({ label: n, value: b[i] }));
}

const palette: Record<string, string> = { muat: '#1769aa', penyok: '#bd6a17', cuci: '#16845b', meter: '#7351b5', lembur: '#d98a2b' };

export default function SpvMyDashboard() {
  const [period, setPeriod] = useState<Period>(() => (localStorage.getItem('my:period') as Period) || 'bulan');
  const [tpls, setTpls] = useState<{ code: string; name: string; group_name: string | null }[]>([]);
  const [byCode, setByCode] = useState<Record<string, Report[]>>({});
  const [visible, setVisible] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('my:visible') || '{}'); } catch { return {}; }
  });
  const [layout, setLayout] = useState<1|2|3>(() => (Number(localStorage.getItem('my:layout')) as 1|2|3) || 2);
  const [showPicker, setShowPicker] = useState(false);
  const [from, to] = useMemo(() => range(period), [period]);

  function setP(p: Period) { localStorage.setItem('my:period', p); setPeriod(p); }
  function setL(l: 1|2|3) { localStorage.setItem('my:layout', String(l)); setLayout(l); }
  function toggle(code: string) { const next = { ...visible, [code]: visible[code] === false ? true : false }; setVisible(next); localStorage.setItem('my:visible', JSON.stringify(next)); }
  const isVisible = (code: string) => visible[code] !== false;

  useEffect(() => {
    supabase.from('report_templates').select('code,name,group_name').eq('is_active', true).order('group_name').then(({ data }) => setTpls((data as { code: string; name: string; group_name: string | null }[]) ?? []));
  }, []);

  useEffect(() => {
    if (!tpls.length) return;
    Promise.all(tpls.map(async (t) => {
      const { data } = await supabase.from('reports').select('template_code,tgl,status,payload_json').eq('template_code', t.code).gte('tgl', from).lte('tgl', to).limit(500);
      return [t.code, (data as Report[]) ?? []] as const;
    })).then((rows) => setByCode(Object.fromEntries(rows)));
  }, [tpls, from, to]);

  const shown = tpls.filter((t) => isVisible(t.code));

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Dashboard Saya</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Pilih kartu yang ditampilkan dan atur tata letak</div></div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ display: 'inline-flex', background: '#eef3f8', borderRadius: 10, padding: 4, gap: 2 }}>
            {(['minggu','bulan','tahun'] as Period[]).map((p) => (
              <button key={p} type="button" onClick={() => setP(p)} style={{ minHeight: 32, padding: '0 14px', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, background: period === p ? '#fff' : 'transparent', color: period === p ? '#102b46' : '#45566b', textTransform: 'capitalize' }}>{p}</button>
            ))}
          </div>
          <div style={{ display: 'inline-flex', background: '#eef3f8', borderRadius: 10, padding: 4, gap: 2 }}>
            {([1,2,3] as const).map((l) => (
              <button key={l} type="button" onClick={() => setL(l)} title={l + ' kolom'} style={{ minHeight: 32, padding: '0 12px', border: 0, borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontSize: 12, background: layout === l ? '#fff' : 'transparent', color: layout === l ? '#102b46' : '#45566b' }}>{l}×</button>
            ))}
          </div>
          <button type="button" onClick={() => setShowPicker(!showPicker)} style={{ minHeight: 36, padding: '0 14px', background: showPicker ? '#102b46' : '#fff', color: showPicker ? '#fff' : '#172536', border: '1px solid #cfd9e4', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>⚙ Atur Kartu</button>
        </div>
      </div>

      {showPicker && (
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#5b6b80', marginBottom: 8 }}>Tampilkan kartu</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {tpls.map((t) => (
              <label key={t.code} style={{ display: 'flex', gap: 6, alignItems: 'center', padding: '6px 10px', border: '1px solid #cfd9e4', borderRadius: 6, fontSize: 12, background: isVisible(t.code) ? '#eaf3fb' : '#fff' }}>
                <input type="checkbox" checked={isVisible(t.code)} onChange={() => toggle(t.code)} />{t.name}
              </label>
            ))}
          </div>
        </div>
      )}

      {shown.length === 0 && (
        <div style={{ background: '#fff', border: '1px dashed #cfd9e4', borderRadius: 12, padding: 40, textAlign: 'center', color: '#5b6b80' }}>
          Semua kartu disembunyikan. Klik <b>⚙ Atur Kartu</b> untuk menampilkan kembali.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(' + layout + ', 1fr)', gap: 14 }}>
        {shown.map((t) => {
          const rows = byCode[t.code] || [];
          const total = rows.length;
          const approved = rows.filter((r) => r.status === 'APPROVED').length;
          const rejected = rows.filter((r) => r.status === 'REJECTED').length;
          const waiting = rows.filter((r) => r.status === 'SUBMITTED').length;
          const buckets = period === 'minggu' ? dayBuckets(rows) : period === 'bulan' ? weekBuckets(rows) : monthBuckets(rows);
          const color = palette[t.code] || '#1769aa';
          return (
            <div key={t.code} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 14, overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid #e3e9f0', display: 'flex', gap: 10, alignItems: 'center' }}>
                <span style={{ width: 32, height: 32, background: color, color: '#fff', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{t.name[0]}</span>
                <div style={{ flex: 1 }}><b>{t.name}</b><div style={{ fontSize: 11, color: '#5b6b80' }}>{t.group_name}</div></div>
                <button type="button" onClick={() => toggle(t.code)} title="Sembunyikan" style={{ width: 24, height: 24, border: 0, background: 'transparent', color: '#a8292f', cursor: 'pointer', fontSize: 14 }}>×</button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10, padding: 16 }}>
                <KPI label="Total" value={total} color={color} />
                <KPI label="Menunggu" value={waiting} color="#a85c10" note={rejected + ' ditolak · ' + approved + ' disetujui'} />
              </div>
              <div style={{ padding: '0 16px 16px' }}>
                <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 6 }}>Tren per {period === 'minggu' ? 'hari' : period === 'bulan' ? 'minggu' : 'bulan'}</div>
                <Bars items={buckets} color={color} />
              </div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
}
