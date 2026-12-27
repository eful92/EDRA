import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';

export default function PicLembur() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [v, setV] = useState<Record<string, string>>(() => loadDraft<Record<string, string>>('lembur') ?? {});
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k: string, val: string) { const n = { ...v, [k]: val }; setV(n); saveDraft('lembur', n); }
  function mins(t: string) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); }
  const durasi = useMemo(() => {
    if (!v.mulai || !v.selesai) return '';
    const d = (mins(v.selesai) - mins(v.mulai) + 1440) % 1440;
    return (d >= 60 ? Math.floor(d / 60) + ' jam ' : '') + (d % 60) + ' menit';
  }, [v.mulai, v.selesai]);
  const durasiJam = useMemo(() => {
    if (!v.mulai || !v.selesai) return 0;
    return ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
  }, [v.mulai, v.selesai]);

  async function submit() {
    setErr(''); setMsg('');
    if (!v.tanggal || !v.mulai || !v.selesai || !v.kategori) { setErr('Lengkapi tanggal, jam mulai, jam selesai, dan kategori'); return; }
    setBusy(true);
    const jam = ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
    const no = 'LMB-' + String(Date.now()).slice(-4);
    const { error } = await supabase.from('overtime').insert({ no, user_id: user?.id, tgl: v.tanggal, mulai: v.mulai, selesai: v.selesai, jam, kategori: v.kategori, uraian: v.uraian || '' });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    clearDraft('lembur'); setMsg('Tercatat: ' + no); setTimeout(() => nav('/pic'), 1500);
  }

  const kategoris = [
    { v: 'Operasional', icon: Icon.Truck, bg: '#dbeafe', fg: '#1d4ed8' },
    { v: 'Lanjutan Muat', icon: Icon.Truck, bg: '#fed7aa', fg: '#c2410c' },
    { v: 'Perbaikan', icon: Icon.Settings, bg: '#fef3c7', fg: '#b45309' },
    { v: 'Lainnya', icon: Icon.More, bg: '#f3f4f6', fg: '#6b7280' }
  ];

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f8faf9', paddingBottom: 100 }}>
      <header style={{ padding: '22px 20px 10px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: '#fff', color: '#0f1e18', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <Icon.ChevronLeft size={20} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 22, color: '#0f1e18', fontWeight: 700, letterSpacing: -0.3 }}>Catat Lembur</h1>
          <div style={{ fontSize: 12, color: '#6b7a74' }}>Target TJKN ≥ 8%</div>
        </div>
      </header>

      <div style={{ padding: '0 20px 16px' }}>
        <div style={{ background: 'linear-gradient(135deg,#b45309 0%,#f59e0b 100%)', borderRadius: 24, padding: 22, color: '#fff', position: 'relative', overflow: 'hidden', boxShadow: '0 12px 32px rgba(180,83,9,.25)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>Durasi lembur</div>
              <div style={{ fontSize: 40, fontWeight: 800, marginTop: 4, letterSpacing: -1 }}>{durasi || '—'}</div>
              <div style={{ fontSize: 11, opacity: 0.85, marginTop: 2 }}>{v.mulai && v.selesai ? v.mulai + ' – ' + v.selesai : 'Isi jam mulai dan selesai'}</div>
            </div>
            <div style={{ width: 52, height: 52, borderRadius: 16, background: 'rgba(255,255,255,.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon.Timer size={26} color="#fff" />
            </div>
          </div>
          {durasiJam > 0 && (
            <div style={{ marginTop: 14, padding: '10px 14px', background: 'rgba(255,255,255,.15)', borderRadius: 12, fontSize: 12 }}>
              💡 Setara <b>{(durasiJam / 176 * 100).toFixed(1)}%</b> dari target TJKN bulanan (176j)
            </div>
          )}
          <div style={{ position: 'absolute', right: -40, top: -40, width: 160, height: 160, borderRadius: 80, background: 'rgba(255,255,255,.06)' }} />
        </div>
      </div>

      <div style={{ padding: '0 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section style={{ background: '#fff', borderRadius: 20, padding: 18, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon.Calendar size={16} color="#6b7a74" /> TANGGAL</div>
            <input type="date" value={v.tanggal || ''} onChange={(e) => set('tanggal', e.target.value)} style={{ minHeight: 52, border: '1.5px solid #e5e7eb', borderRadius: 12, padding: '0 16px', fontSize: 16, fontFamily: 'inherit' }} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon.Clock size={16} color="#6b7a74" /> MULAI</div>
              <input type="time" value={v.mulai || ''} onChange={(e) => set('mulai', e.target.value)} style={{ minHeight: 52, border: '1.5px solid #e5e7eb', borderRadius: 12, padding: '0 16px', fontSize: 16, fontFamily: 'inherit' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon.Clock size={16} color="#6b7a74" /> SELESAI</div>
              <input type="time" value={v.selesai || ''} onChange={(e) => set('selesai', e.target.value)} style={{ minHeight: 52, border: '1.5px solid #e5e7eb', borderRadius: 12, padding: '0 16px', fontSize: 16, fontFamily: 'inherit' }} />
            </label>
          </div>
        </section>

        <section style={{ background: '#fff', borderRadius: 20, padding: 18, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 12 }}>
            <Icon.List size={16} color="#6b7a74" /> KATEGORI LEMBUR
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {kategoris.map((k) => {
              const active = v.kategori === k.v;
              const IconC = k.icon;
              return (
                <button key={k.v} type="button" onClick={() => set('kategori', k.v)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 12px', border: active ? '2px solid ' + k.fg : '1.5px solid #e5e7eb', background: active ? k.bg : '#fff', borderRadius: 14, cursor: 'pointer', textAlign: 'left', transition: 'all .15s' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: k.bg, color: k.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <IconC size={18} color={k.fg} />
                  </div>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#0f1e18' }}>{k.v}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section style={{ background: '#fff', borderRadius: 20, padding: 18, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
            <div>URAIAN PEKERJAAN <span style={{ color: '#9ca3af', fontWeight: 500 }}>(opsional)</span></div>
            <textarea rows={3} value={v.uraian || ''} onChange={(e) => set('uraian', e.target.value)} placeholder="Apa yang dikerjakan selama lembur?" style={{ border: '1.5px solid #e5e7eb', borderRadius: 12, padding: 14, fontSize: 14, fontFamily: 'inherit', resize: 'vertical' }} />
          </label>
        </section>

        {err && <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: '#991b1b', fontSize: 13, padding: 14, background: '#fee2e2', borderRadius: 14, fontWeight: 600 }}><Icon.Alert size={20} color="#991b1b" />{err}</div>}
        {msg && <div style={{ display: 'flex', gap: 10, alignItems: 'center', background: 'linear-gradient(135deg,#0d3a2f,#0d8a60)', color: '#fff', borderRadius: 16, padding: 16, fontSize: 14, fontWeight: 600 }}><Icon.Check size={22} color="#fff" />{msg}</div>}

        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <button type="button" onClick={() => { clearDraft('lembur'); setV({}); setErr(''); setMsg(''); }} style={{ minHeight: 56, padding: '0 20px', border: 0, borderRadius: 16, background: '#f3f4f6', fontWeight: 600, color: '#6b7a74', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon.Refresh size={16} color="#6b7a74" /> Reset
          </button>
          <button type="button" onClick={submit} disabled={busy} style={{ flex: 1, minHeight: 56, border: 0, borderRadius: 16, background: busy ? '#9db5c7' : 'linear-gradient(135deg,#0d8a60,#12b981)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer', boxShadow: busy ? 'none' : '0 8px 20px rgba(13,138,96,.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            {busy ? 'Menyimpan...' : <><Icon.Save size={20} color="#fff" /> Catat Lembur</>}
          </button>
        </div>
      </div>

      <MobileTabBar />
    </div>
  );
}
