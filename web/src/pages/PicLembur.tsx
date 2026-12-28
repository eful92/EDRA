import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';
import { toast } from '../lib/toast';

export default function PicLembur() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [v, setV] = useState<Record<string, string>>(() => loadDraft<Record<string, string>>('lembur') ?? {});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  function set(k: string, val: string) { const n = { ...v, [k]: val }; setV(n); saveDraft('lembur', n); }
  function mins(t: string) { return Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5)); }
  const durasi = useMemo(() => {
    if (!v.mulai || !v.selesai) return '';
    const d = (mins(v.selesai) - mins(v.mulai) + 1440) % 1440;
    return (d >= 60 ? Math.floor(d / 60) + 'j ' : '') + (d % 60) + 'm';
  }, [v.mulai, v.selesai]);
  const durasiJam = useMemo(() => {
    if (!v.mulai || !v.selesai) return 0;
    return ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
  }, [v.mulai, v.selesai]);
  const tjknPct = durasiJam > 0 ? (durasiJam / 176 * 100) : 0;

  async function submit() {
    setErr('');
    if (!v.tanggal || !v.mulai || !v.selesai || !v.kategori) { setErr('Lengkapi tanggal, jam mulai, jam selesai, dan kategori'); return; }
    setBusy(true);
    const jam = ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
    const no = 'LMB-' + String(Date.now()).slice(-4);
    const { error } = await supabase.from('overtime').insert({ no, user_id: user?.id, tgl: v.tanggal, mulai: v.mulai, selesai: v.selesai, jam, kategori: v.kategori, uraian: v.uraian || '' });
    setBusy(false);
    if (error) { setErr(error.message); toast.error(error.message); return; }
    clearDraft('lembur');
    toast.success('Lembur tercatat: ' + no);
    setTimeout(() => nav('/pic'), 1200);
  }

  const kategoris = [
    { v: 'Operasional', icon: Icon.Truck },
    { v: 'Lanjutan Muat', icon: Icon.Package },
    { v: 'Perbaikan', icon: Icon.Tool },
    { v: 'Lainnya', icon: Icon.More }
  ];

  return (
    <div className="pic-form" style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f3f5ea', paddingBottom: 96 }}>
      {/* Header */}
      <header style={{ padding: '14px 18px', display: 'flex', gap: 10, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} className="edra-icon-btn" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-700)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-xs)' }}>
          <Icon.ChevronLeft size={18} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ fontSize: 18, fontWeight: 600, letterSpacing: '-0.02em' }}>Catat Lembur</h1>
          <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Target TJKN ≥ 8% (176 jam/bulan)</div>
        </div>
      </header>

      {/* Durasi preview — warm tile */}
      <div style={{ padding: '4px 16px 16px' }}>
        <div style={{ background: durasi ? 'var(--warm)' : '#fff', color: durasi ? '#fff' : 'var(--gray-900)', borderRadius: 'var(--r-mobile)', padding: 18, display: 'flex', alignItems: 'center', gap: 14, boxShadow: durasi ? '0 4px 16px rgba(245,166,35,.28)' : 'var(--shadow-xs)', position: 'relative', overflow: 'hidden' }}>
          <div aria-hidden style={{ position: 'absolute', right: -16, bottom: -12, width: 110, height: 110, borderRadius: '50%', background: durasi ? 'rgba(255,255,255,.14)' : 'var(--warm-soft)', opacity: 0.6, pointerEvents: 'none' }} />
          <div style={{ width: 48, height: 48, borderRadius: 'var(--r-mobile-sm)', background: durasi ? 'rgba(255,255,255,.22)' : 'var(--warm-soft)', color: durasi ? '#fff' : 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, position: 'relative' }}>
            <Icon.Timer size={24} color="currentColor" />
          </div>
          <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
            <div style={{ fontSize: 11, color: durasi ? 'rgba(255,255,255,.85)' : 'var(--gray-500)', fontWeight: 500, textTransform: 'uppercase', letterSpacing: 0.4 }}>Durasi Lembur</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
              <span style={{ fontSize: 30, fontWeight: 600, letterSpacing: '-0.03em', color: 'inherit' }}>{durasi || '—'}</span>
              {tjknPct > 0 && <span style={{ fontSize: 12, fontWeight: 500, color: durasi ? 'rgba(255,255,255,.95)' : (tjknPct >= 8 ? 'var(--success)' : 'var(--warning)') }}>{tjknPct.toFixed(1)}% TJKN</span>}
            </div>
            {v.mulai && v.selesai && <div style={{ fontSize: 11, color: durasi ? 'rgba(255,255,255,.85)' : 'var(--gray-500)', marginTop: 2 }}>{v.mulai} – {v.selesai}</div>}
          </div>
        </div>
      </div>

      {/* Form */}
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Tanggal + Jam */}
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 16, boxShadow: 'var(--shadow-xs)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Tanggal</span>
            <input type="date" value={v.tanggal || ''} onChange={(e) => set('tanggal', e.target.value)} className="input" />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Jam mulai</span>
              <input type="time" value={v.mulai || ''} onChange={(e) => set('mulai', e.target.value)} className="input" />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Jam selesai</span>
              <input type="time" value={v.selesai || ''} onChange={(e) => set('selesai', e.target.value)} className="input" />
            </label>
          </div>
        </div>

        {/* Kategori */}
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 16, boxShadow: 'var(--shadow-xs)' }}>
          <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 8 }}>Kategori lembur</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6 }}>
            {kategoris.map((k) => {
              const active = v.kategori === k.v;
              const IconC = k.icon;
              return (
                <button key={k.v} type="button" onClick={() => set('kategori', k.v)} style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px',
                  border: active ? '1px solid var(--accent)' : 'var(--border)',
                  background: active ? 'var(--accent-soft)' : '#fff',
                  color: active ? 'var(--accent-text)' : 'var(--gray-800)',
                  borderRadius: 'var(--r-md)', cursor: 'pointer', textAlign: 'left',
                  fontSize: 13, fontWeight: active ? 500 : 400,
                  minHeight: 44
                }}>
                  <IconC size={16} color="currentColor" />
                  <span>{k.v}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Uraian */}
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 16, boxShadow: 'var(--shadow-xs)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Uraian pekerjaan <span style={{ color: 'var(--gray-400)' }}>(opsional)</span></span>
            <textarea rows={3} value={v.uraian || ''} onChange={(e) => set('uraian', e.target.value)} placeholder="Apa yang dikerjakan selama lembur?" style={{ border: '1px solid var(--gray-300)', borderRadius: 'var(--r-md)', padding: 10, fontSize: 13, fontFamily: 'inherit', resize: 'vertical' }} />
          </label>
        </div>

        {err && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', color: 'var(--danger)', fontSize: 12, padding: 10, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)', border: '1px solid rgba(211,47,47,.2)' }}>
            <Icon.Alert size={14} color="currentColor" />{err}
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          <button type="button" onClick={() => { clearDraft('lembur'); setV({}); setErr(''); }} style={{ height: 50, padding: '0 18px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-900)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, fontSize: 13, boxShadow: 'var(--shadow-xs)' }}>
            <Icon.Refresh size={14} /> Reset
          </button>
          <button type="button" onClick={submit} disabled={busy} style={{ flex: 1, height: 50, borderRadius: 999, border: 0, background: busy ? 'var(--gray-400)' : 'var(--warm)', color: '#fff', cursor: busy ? 'default' : 'pointer', fontWeight: 600, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: busy ? 'none' : '0 6px 20px rgba(245,166,35,.4)' }}>
            {busy ? 'Menyimpan...' : <><Icon.Save size={16} color="#fff" /> Catat Lembur</>}
          </button>
        </div>
      </div>

      <MobileTabBar />
    </div>
  );
}
