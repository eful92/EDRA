import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';
import { Icon } from '../components/Icon';
import { toast } from '../lib/toast';

type S = { warehouse_id: string; key: string; value: string | null };

export default function AdminSettings() {
  const { profile } = useAuth();
  const [, setRows] = useState<S[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});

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
    if (error) toast.error(error.message);
    else { toast.success('Pengaturan tersimpan'); load(); }
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edra_settings_' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
    toast.success('File di-export');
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
        toast.success('File dimuat. Klik Simpan untuk apply.');
      } catch { toast.error('File JSON tidak valid'); }
    };
    r.readAsText(file);
    e.target.value = '';
  }

  function resetDefaults() {
    if (!confirm('Reset semua ke nilai default?')) return;
    setDraft({ target_ot_pct: '8', ambang_abnormal_pct: '10', target_afkir_pct: '2', target_akurasi_stok_pct: '98', sla_review_jam: '4', jam_rekap_harian: '16:00', tenggat_abnormal_hari: '7', jam_normal_bulan: '176' });
    toast.success('Reset ke default. Klik Simpan untuk apply.');
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Pengaturan</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
            Parameter per gudang {profile?.warehouse_id ? '· aktif' : '· pilih warehouse di profil dulu'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button type="button" onClick={resetDefaults} className="btn">
            <Icon.Refresh size={13} /> Reset default
          </button>
          <label className="btn" style={{ position: 'relative', cursor: 'pointer' }}>
            <Icon.Upload size={13} /> Import JSON
            <input type="file" accept=".json" onChange={importJson} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
          <button type="button" onClick={exportJson} className="btn">
            <Icon.Download size={13} /> Export JSON
          </button>
          <button type="button" onClick={save} className="btn btn-primary">
            <Icon.Save size={13} color="#fff" /> Simpan
          </button>
        </div>
      </div>

      <div className="card" style={{ padding: 16, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 14 }}>
        {defs.map(([k, label, type]) => (
          <label key={k} style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>
            {label}
            <input type={type} value={draft[k] ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} className="input" style={{ marginTop: 4 }} />
            <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>{k}</div>
          </label>
        ))}
      </div>

      <div className="card" style={{ marginTop: 14, padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div style={{ color: 'var(--info)', marginTop: 2 }}><Icon.Alert size={14} /></div>
        <div style={{ fontSize: 12, color: 'var(--gray-700)', lineHeight: 1.5 }}>
          <b>Tip:</b> Export JSON untuk backup atau duplikasi antar warehouse. Edit file di text editor lalu Import JSON — nilai yang ada akan diisi, yang tidak ada diabaikan.
        </div>
      </div>
    </Shell>
  );
}
