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
    setMsg(error ? '❌ ' + error.message : '✓ Tersimpan'); load();
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edra_settings_' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
  }

  function importJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const data = JSON.parse(String(r.result));
        const next: Record<string, string> = {};
        defs.forEach(([k]) => { if (typeof data[k] !== 'undefined') next[k] = String(data[k]); });
        setDraft({ ...draft, ...next });
        setMsg('✓ File dimuat. Klik "Simpan pengaturan" untuk apply.');
      } catch { setMsg('❌ File JSON tidak valid'); }
    };
    r.readAsText(file);
    e.target.value = '';
  }

  function resetDefaults() {
    if (!confirm('Reset semua ke nilai default?')) return;
    setDraft({ target_ot_pct: '8', ambang_abnormal_pct: '10', target_afkir_pct: '2', target_akurasi_stok_pct: '98', sla_review_jam: '4', jam_rekap_harian: '16:00', tenggat_abnormal_hari: '7', jam_normal_bulan: '176' });
    setMsg('✓ Reset ke default. Klik "Simpan pengaturan" untuk apply.');
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Pengaturan</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Parameter per gudang · {profile?.warehouse_id ? 'OK' : 'Pilih warehouse di profil dulu'}</div></div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={resetDefaults} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>↺ Reset default</button>
          <label style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}>
            📥 Import JSON
            <input type="file" accept=".json" onChange={importJson} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
          <button type="button" onClick={exportJson} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>⬇ Export JSON</button>
        </div>
      </div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
        {defs.map(([k, label, type]) => (
          <label key={k} style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>{label}
            <input type={type} value={draft[k] ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} />
            <div style={{ fontSize: 10, color: '#5b6b80', marginTop: 2, fontFamily: 'ui-monospace,monospace' }}>{k}</div>
          </label>
        ))}
      </div>
      <div style={{ marginTop: 14, display: 'flex', gap: 10, alignItems: 'center' }}>
        <button type="button" onClick={save} style={{ minHeight: 40, padding: '0 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>💾 Simpan pengaturan</button>
        {msg && <span style={{ color: msg.startsWith('❌') ? '#a8292f' : '#0f6b48', fontSize: 13 }}>{msg}</span>}
      </div>
      <div style={{ marginTop: 14, background: '#eaf3fb', border: '1px solid #b8d4ea', borderRadius: 12, padding: 14, fontSize: 12 }}>
        <b>💡 Tip:</b> Export JSON untuk backup atau duplikasi antar warehouse. Edit file di text editor lalu Import JSON — nilai yang ada akan diisi, yang tidak ada diabaikan.
      </div>
    </Shell>
  );
}
