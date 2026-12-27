import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import MobileTabBar from '../components/MobileTabBar';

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

  async function submit() {
    setErr(''); setMsg('');
    if (!v.tanggal || !v.mulai || !v.selesai || !v.kategori) { setErr('Lengkapi tanggal, jam mulai, jam selesai, dan kategori'); return; }
    setBusy(true);
    const jam = ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
    const no = 'LMB-' + String(Date.now()).slice(-4);
    const { error } = await supabase.from('overtime').insert({ no, user_id: user?.id, tgl: v.tanggal, mulai: v.mulai, selesai: v.selesai, jam, kategori: v.kategori, uraian: v.uraian || '' });
    setBusy(false);
    if (error) { setErr(error.message); return; }
    clearDraft('lembur'); setMsg('✓ Lembur tercatat: ' + no); setTimeout(() => nav('/pic'), 1500);
  }

  const kategoris = [
    { v: 'Operasional', icon: '🏭', color: '#1769aa' },
    { v: 'Lanjutan Muat', icon: '🚚', color: '#bd6a17' },
    { v: 'Perbaikan', icon: '🔧', color: '#a85c10' },
    { v: 'Lainnya', icon: '📌', color: '#6b7a74' }
  ];

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f0f4f2', paddingBottom: 100 }}>
      <header style={{ padding: '18px 18px 10px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#fff', color: '#0f1e18', fontSize: 18, cursor: 'pointer' }}>←</button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 20, color: '#0f1e18' }}>Catat Lembur</h1>
          <div style={{ fontSize: 12, color: '#6b7a74' }}>Target TJKN ≥ 8%</div>
        </div>
      </header>

      <div style={{ padding: '0 18px 14px' }}>
        <div style={{ background: 'linear-gradient(135deg, #a85c10, #d98a2b)', borderRadius: 22, padding: 20, color: '#fff', position: 'relative', overflow: 'hidden' }}>
          <div style={{ fontSize: 12, opacity: 0.9 }}>Durasi lembur</div>
          <div style={{ fontSize: 36, fontWeight: 800, marginTop: 4 }}>{durasi || '—'}</div>
          <div style={{ fontSize: 11, opacity: 0.85, marginTop: 4 }}>{v.mulai && v.selesai ? v.mulai + ' – ' + v.selesai : 'Isi jam mulai dan selesai'}</div>
          <div style={{ position: 'absolute', right: -10, top: -10, fontSize: 80, opacity: 0.15 }}>⏱</div>
        </div>
      </div>

      <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <section style={{ background: '#fff', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
            📅 Tanggal
            <input type="date" value={v.tanggal || ''} onChange={(e) => set('tanggal', e.target.value)} style={{ minHeight: 48, border: '1px solid #e5ebe8', borderRadius: 12, padding: '0 14px', fontSize: 15 }} />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
              🕒 Mulai
              <input type="time" value={v.mulai || ''} onChange={(e) => set('mulai', e.target.value)} style={{ minHeight: 48, border: '1px solid #e5ebe8', borderRadius: 12, padding: '0 14px', fontSize: 15 }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
              🕒 Selesai
              <input type="time" value={v.selesai || ''} onChange={(e) => set('selesai', e.target.value)} style={{ minHeight: 48, border: '1px solid #e5ebe8', borderRadius: 12, padding: '0 14px', fontSize: 15 }} />
            </label>
          </div>
        </section>

        <section style={{ background: '#fff', borderRadius: 18, padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#0f1e18', marginBottom: 10 }}>📋 Kategori lembur</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
            {kategoris.map((k) => {
              const active = v.kategori === k.v;
              return (
                <button key={k.v} type="button" onClick={() => set('kategori', k.v)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px', border: active ? '2px solid ' + k.color : '1px solid #e5ebe8', background: active ? k.color + '15' : '#fff', borderRadius: 14, cursor: 'pointer', textAlign: 'left' }}>
                  <span style={{ width: 36, height: 36, borderRadius: 10, background: k.color + '25', color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>{k.icon}</span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: '#0f1e18' }}>{k.v}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section style={{ background: '#fff', borderRadius: 18, padding: 16 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
            ✏ Uraian pekerjaan (opsional)
            <textarea rows={3} value={v.uraian || ''} onChange={(e) => set('uraian', e.target.value)} placeholder="Apa yang dikerjakan selama lembur?" style={{ border: '1px solid #e5ebe8', borderRadius: 12, padding: 12, fontSize: 14, resize: 'vertical' }} />
          </label>
        </section>

        {err && <div style={{ color: '#a8292f', fontSize: 13, padding: 12, background: '#fdd4d6', borderRadius: 12 }}>⚠ {err}</div>}
        {msg && <div style={{ background: '#0d3a2f', color: '#fff', borderRadius: 14, padding: 14, fontSize: 14, textAlign: 'center' }}>{msg}</div>}

        <div style={{ display: 'flex', gap: 10, marginBottom: 20 }}>
          <button type="button" onClick={() => { clearDraft('lembur'); setV({}); setErr(''); setMsg(''); }} style={{ minHeight: 52, padding: '0 20px', border: '1px solid #e5ebe8', borderRadius: 14, background: '#fff', fontWeight: 600, color: '#6b7a74', cursor: 'pointer' }}>Reset</button>
          <button type="button" onClick={submit} disabled={busy} style={{ flex: 1, minHeight: 52, border: 0, borderRadius: 14, background: busy ? '#9db5c7' : '#0d8a60', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer' }}>{busy ? 'Menyimpan...' : 'Catat Lembur'}</button>
        </div>
      </div>

      <MobileTabBar />
    </div>
  );
}
