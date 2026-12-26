import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';

export default function PicLembur() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [v, setV] = useState<Record<string, string>>(() => loadDraft<Record<string, string>>('lembur') ?? {});
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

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
    const jam = ((mins(v.selesai) - mins(v.mulai) + 1440) % 1440) / 60;
    const no = 'LMB-' + String(Date.now()).slice(-4);
    const { error } = await supabase.from('overtime').insert({ no, user_id: user?.id, tgl: v.tanggal, mulai: v.mulai, selesai: v.selesai, jam, kategori: v.kategori, uraian: v.uraian || '' });
    if (error) { setErr(error.message); return; }
    clearDraft('lembur'); setMsg('Terkirim: ' + no); setTimeout(() => nav('/pic'), 1200);
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc', paddingBottom: 100 }}>
      <header style={{ background: '#102b46', color: '#fff', padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'center', borderRadius: '0 0 22px 22px' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#183d5d', color: '#fff', fontSize: 18 }}>←</button>
        <div><h1 style={{ margin: 0, fontSize: 18 }}>Lemburan</h1><div style={{ fontSize: 12, color: '#c5d8ea' }}>Target TJKN ≥ 8%</div></div>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Tanggal *<input type="date" value={v.tanggal || ''} onChange={(e) => set('tanggal', e.target.value)} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Jam mulai *<input type="time" value={v.mulai || ''} onChange={(e) => set('mulai', e.target.value)} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} /></label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Jam selesai *<input type="time" value={v.selesai || ''} onChange={(e) => set('selesai', e.target.value)} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} /></label>
          {durasi && <div style={{ background: '#eaf3fb', borderRadius: 8, padding: 10, fontSize: 13 }}>Lama: <b>{durasi}</b></div>}
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Kategori *
            <select value={v.kategori || ''} onChange={(e) => set('kategori', e.target.value)} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }}>
              <option value="">Pilih</option><option>Operasional</option><option>Lanjutan Muat</option><option>Perbaikan</option><option>Lainnya</option>
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Uraian pekerjaan<textarea rows={3} value={v.uraian || ''} onChange={(e) => set('uraian', e.target.value)} style={{ border: '1px solid #cfd9e4', borderRadius: 8, padding: 10 }} /></label>
        </div>
        {err && <div style={{ color: '#a8292f', fontSize: 13 }}>{err}</div>}
        {msg && <div style={{ background: '#102b46', color: '#fff', borderRadius: 8, padding: 12, fontSize: 14 }}>{msg}</div>}
        <div style={{ position: 'sticky', bottom: 0, background: '#f7f9fc', borderTop: '1px solid #e3e9f0', margin: '0 -16px -16px', padding: '12px 16px', display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => { clearDraft('lembur'); setV({}); setErr(''); }} style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, background: '#fff', fontWeight: 600 }}>Reset</button>
          <button type="button" onClick={submit} style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 8, background: '#1769aa', color: '#fff', fontWeight: 700 }}>Kirim</button>
        </div>
      </div>
    </div>
  );
}
