import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';

type S = { warehouse_id: string; key: string; value: string | null };

export default function AdminSettings() {
  const { profile } = useAuth();
  const [, setRows] = useState<S[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  async function load() {
    if (!profile?.warehouse_id) return;
    const { data } = await supabase.from('settings').select('*').eq('warehouse_id', profile.warehouse_id);
    setRows((data as S[]) ?? []);
    setDraft(Object.fromEntries((data as S[] ?? []).map((r) => [r.key, r.value ?? ''])));
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [profile?.warehouse_id]);

  const defs = [
    ['target_ot_pct', 'Target OT (%) TJKN', 'number'],
    ['ambang_abnormal_pct', 'Ambang abnormal (%)', 'number'],
    ['target_afkir_pct', 'Target afkir cuci (%)', 'number'],
    ['target_akurasi_stok_pct', 'Target akurasi stok (%)', 'number'],
    ['sla_review_jam', 'SLA review (jam)', 'number'],
    ['jam_rekap_harian', 'Jam rekap harian', 'time'],
    ['tenggat_abnormal_hari', 'Tenggat bawaan abnormal (hari)', 'number'],
    ['jam_normal_bulan', 'Jam normal/orang/bulan', 'number']
  ] as const;

  async function save() {
    if (!profile?.warehouse_id) return;
    const upsert = defs.map(([k]) => ({ warehouse_id: profile.warehouse_id, key: k, value: draft[k] ?? '' }));
    const { error } = await supabase.from('settings').upsert(upsert, { onConflict: 'warehouse_id,key' });
    setMsg(error ? error.message : 'Tersimpan'); load();
  }

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Pengaturan</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Parameter per gudang.</div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
        {defs.map(([k, label, type]) => (
          <label key={k} style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>{label}
            <input type={type} value={draft[k] ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} />
          </label>
        ))}
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
        <button type="button" onClick={save} style={{ minHeight: 40, padding: '0 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Simpan pengaturan</button>
        {msg && <span style={{ color: '#0f6b48', fontSize: 13 }}>{msg}</span>}
      </div>
    </Shell>
  );
}
