import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { toast } from '../lib/toast';
import { invalidate } from '../lib/qcache';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { IconPicker, getIconComp } from '../components/IconPicker';

type FieldPreset = {
  field_key: string;
  label: string;
  field_type: string;
  is_required: boolean;
  section?: string;
  options_json?: { options?: string[] } | null;
  validation_json?: { min?: number; max?: number } | null;
  placeholder?: string;
};

type TemplatePreset = {
  key: string;
  name: string;
  group: string;
  icon: string;
  tone: string;
  description: string;
  fields: FieldPreset[];
};

/**
 * Preset template siap pakai untuk warehouse Rucika.
 * User tinggal pilih + ganti nama kalau perlu → auto-create everything.
 */
const PRESETS: TemplatePreset[] = [
  {
    key: 'daily_checklist',
    name: 'Checklist Harian',
    group: 'CHECKER',
    icon: 'clipboard',
    tone: 'blue',
    description: 'Checklist aktivitas harian — 5R, safety, kebersihan area kerja',
    fields: [
      { field_key: 'area', label: 'Area kerja', field_type: 'text', is_required: true, placeholder: 'mis. Loading Dock 1' },
      { field_key: 'shift', label: 'Shift', field_type: 'radio', is_required: true, options_json: { options: ['Pagi', 'Siang', 'Malam'] } },
      { field_key: 'keadaan_5r', label: 'Kondisi 5R', field_type: 'radio', is_required: true, options_json: { options: ['BAIK', 'PERLU PERBAIKAN', 'KURANG'] } },
      { field_key: 'safety_ok', label: 'Safety peralatan OK?', field_type: 'checkbox', is_required: false, options_json: { options: ['APAR siap', 'Jalur evakuasi bersih', 'Lampu berfungsi', 'P3K lengkap'] } },
      { field_key: 'catatan', label: 'Catatan', field_type: 'textarea', is_required: false, placeholder: 'Temuan atau yang perlu di-escalate' },
      { field_key: 'foto', label: 'Foto bukti', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'incident_report',
    name: 'Laporan Insiden',
    group: 'OPERASIONAL',
    icon: 'alert',
    tone: 'red',
    description: 'Catat insiden/near-miss di area warehouse — lokasi, severity, kronologi',
    fields: [
      { field_key: 'tgl_insiden', label: 'Tanggal & jam insiden', field_type: 'date', is_required: true },
      { field_key: 'lokasi', label: 'Lokasi', field_type: 'text', is_required: true, placeholder: 'Blok / rak / area' },
      { field_key: 'severity', label: 'Tingkat keparahan', field_type: 'radio', is_required: true, options_json: { options: ['RINGAN', 'SEDANG', 'BERAT', 'FATAL'] } },
      { field_key: 'kategori', label: 'Kategori', field_type: 'select', is_required: true, options_json: { options: ['Kecelakaan kerja', 'Near-miss', 'Kerusakan alat', 'Property damage', 'Lainnya'] } },
      { field_key: 'kronologi', label: 'Kronologi singkat', field_type: 'textarea', is_required: true, placeholder: 'Apa yang terjadi, siapa yang terlibat' },
      { field_key: 'tindakan', label: 'Tindakan awal', field_type: 'textarea', is_required: false },
      { field_key: 'foto', label: 'Foto lokasi', field_type: 'photo', is_required: true },
    ],
  },
  {
    key: 'visual_inspection',
    name: 'Inspeksi Visual Barang',
    group: 'CHECKER',
    icon: 'camera',
    tone: 'orange',
    description: 'Inspeksi fisik stock — penyok, cacat, kemasan rusak',
    fields: [
      { field_key: 'sku', label: 'Kode SKU', field_type: 'text', is_required: true, placeholder: 'mis. PA.P-0050' },
      { field_key: 'nama_item', label: 'Nama barang', field_type: 'text', is_required: true },
      { field_key: 'qty_diperiksa', label: 'Qty diperiksa', field_type: 'number', is_required: true, validation_json: { min: 1 } },
      { field_key: 'qty_cacat', label: 'Qty cacat', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'jenis_cacat', label: 'Jenis cacat', field_type: 'checkbox', is_required: false, options_json: { options: ['Penyok', 'Pecah', 'Kotor', 'Label rusak', 'Lainnya'] } },
      { field_key: 'foto', label: 'Foto cacat', field_type: 'photo', is_required: false },
      { field_key: 'tindakan', label: 'Tindakan', field_type: 'select', is_required: true, options_json: { options: ['Reject', 'Rework', 'Lolos', 'Konsultasi QC'] } },
    ],
  },
  {
    key: 'equipment_check',
    name: 'Cek Peralatan',
    group: 'OPERASIONAL',
    icon: 'tool',
    tone: 'purple',
    description: 'Pre-use check forklift, hand pallet, tangga — sebelum shift dimulai',
    fields: [
      { field_key: 'jenis_alat', label: 'Jenis alat', field_type: 'select', is_required: true, options_json: { options: ['Forklift', 'Hand pallet', 'Tangga', 'Lori', 'Trolley', 'Lainnya'] } },
      { field_key: 'no_alat', label: 'Nomor alat / unit', field_type: 'text', is_required: true },
      { field_key: 'kondisi_rem', label: 'Rem berfungsi', field_type: 'radio', is_required: true, options_json: { options: ['BAIK', 'PERLU PERBAIKAN'] } },
      { field_key: 'kondisi_ban', label: 'Ban/roda', field_type: 'radio', is_required: true, options_json: { options: ['BAIK', 'PERLU PERBAIKAN'] } },
      { field_key: 'kondisi_hidrolis', label: 'Sistem hidrolis / angkat', field_type: 'radio', is_required: false, options_json: { options: ['BAIK', 'PERLU PERBAIKAN', 'N/A'] } },
      { field_key: 'catatan', label: 'Catatan', field_type: 'textarea', is_required: false },
      { field_key: 'foto', label: 'Foto kondisi', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'housekeeping',
    name: 'Audit Kebersihan',
    group: 'CHECKER',
    icon: 'droplet',
    tone: 'green',
    description: '5R area (Ringkas, Rapi, Resik, Rawat, Rajin)',
    fields: [
      { field_key: 'area', label: 'Area audit', field_type: 'text', is_required: true },
      { field_key: 'ringkas', label: 'Ringkas (barang tidak perlu)', field_type: 'number', is_required: true, validation_json: { min: 0, max: 10 } },
      { field_key: 'rapi', label: 'Rapi (penataan)', field_type: 'number', is_required: true, validation_json: { min: 0, max: 10 } },
      { field_key: 'resik', label: 'Resik (bersih)', field_type: 'number', is_required: true, validation_json: { min: 0, max: 10 } },
      { field_key: 'rawat', label: 'Rawat (pemeliharaan)', field_type: 'number', is_required: true, validation_json: { min: 0, max: 10 } },
      { field_key: 'rajin', label: 'Rajin (disiplin)', field_type: 'number', is_required: true, validation_json: { min: 0, max: 10 } },
      { field_key: 'temuan', label: 'Temuan / catatan', field_type: 'textarea', is_required: false },
      { field_key: 'foto_before', label: 'Foto kondisi', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'barang_masuk',
    name: 'Barang Masuk',
    group: 'GUDANG',
    icon: 'download',
    tone: 'green',
    description: 'Catat penerimaan barang masuk — SKU, qty, PO, kondisi',
    fields: [
      { field_key: 'no_po', label: 'Nomor PO / DO', field_type: 'text', is_required: true, placeholder: 'mis. PO-2026-0145' },
      { field_key: 'supplier', label: 'Supplier / vendor', field_type: 'text', is_required: true },
      { field_key: 'sku', label: 'Kode SKU', field_type: 'text', is_required: true },
      { field_key: 'nama_item', label: 'Nama barang', field_type: 'text', is_required: true },
      { field_key: 'qty_do', label: 'Qty di DO', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'qty_terima', label: 'Qty diterima', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'kondisi', label: 'Kondisi fisik', field_type: 'radio', is_required: true, options_json: { options: ['BAIK', 'PENYOK', 'BOCOR', 'LAINNYA'] } },
      { field_key: 'catatan', label: 'Catatan', field_type: 'textarea', is_required: false },
      { field_key: 'foto_do', label: 'Foto DO / surat jalan', field_type: 'photo', is_required: false },
      { field_key: 'foto_barang', label: 'Foto barang', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'barang_keluar',
    name: 'Barang Keluar',
    group: 'GUDANG',
    icon: 'upload',
    tone: 'orange',
    description: 'Catat pengeluaran barang — SO, qty, kendaraan, driver',
    fields: [
      { field_key: 'no_so', label: 'Nomor SO / Picking', field_type: 'text', is_required: true },
      { field_key: 'tujuan', label: 'Tujuan / customer', field_type: 'text', is_required: true },
      { field_key: 'sku', label: 'Kode SKU', field_type: 'text', is_required: true },
      { field_key: 'qty_pick', label: 'Qty di-pick', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'qty_muat', label: 'Qty dimuat', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'nopol', label: 'Nomor polisi kendaraan', field_type: 'text', is_required: true },
      { field_key: 'driver', label: 'Nama driver', field_type: 'text', is_required: true },
      { field_key: 'jam_keluar', label: 'Jam keluar', field_type: 'time', is_required: true },
      { field_key: 'foto_muat', label: 'Foto muatan', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'cycle_count',
    name: 'Cycle Count / Stock Opname',
    group: 'GUDANG',
    icon: 'package',
    tone: 'purple',
    description: 'Hitung fisik stock aktual vs sistem — selisih tracking',
    fields: [
      { field_key: 'lokasi', label: 'Lokasi / rak', field_type: 'text', is_required: true, placeholder: 'mis. A-01-03' },
      { field_key: 'sku', label: 'Kode SKU', field_type: 'text', is_required: true },
      { field_key: 'nama_item', label: 'Nama barang', field_type: 'text', is_required: true },
      { field_key: 'satuan', label: 'Satuan', field_type: 'select', is_required: true, options_json: { options: ['PCS', 'DUS', 'PALLET', 'BATANG', 'ROLL'] } },
      { field_key: 'qty_sistem', label: 'Qty di sistem (WMS/QAD)', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'qty_fisik', label: 'Qty fisik aktual', field_type: 'number', is_required: true, validation_json: { min: 0 } },
      { field_key: 'selisih_catatan', label: 'Catatan selisih', field_type: 'textarea', is_required: false, placeholder: 'Isi kalau ada selisih — kenapa?' },
      { field_key: 'foto', label: 'Foto rak', field_type: 'photo', is_required: false },
    ],
  },
  {
    key: 'blank',
    name: 'Kosong (buat dari nol)',
    group: 'LAPORAN',
    icon: 'list',
    tone: 'blue',
    description: 'Mulai dengan form kosong — tambah field sendiri di builder',
    fields: [],
  },
];

const tones = ['blue','green','orange','purple','amber','red'];
const toneHex: Record<string, string> = { blue: '#0369a1', green: '#0d8a60', orange: '#c57d00', purple: '#7c3aed', amber: '#b45309', red: '#d32f2f' };

export default function AdminSetup() {
  const nav = useNavigate();
  const [step, setStep] = useState<1 | 2>(1);
  const [existingCodes, setExistingCodes] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<TemplatePreset | null>(null);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [group, setGroup] = useState('LAPORAN');
  const [tone, setTone] = useState('blue');
  const [icon, setIcon] = useState('list');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');

  useEffect(() => {
    supabase.from('report_templates').select('code').then(({ data }) => {
      setExistingCodes(new Set(((data as { code: string }[]) ?? []).map((r) => r.code)));
    });
  }, []);

  function choose(p: TemplatePreset) {
    setSel(p);
    setName(p.name);
    setCode(deriveCode(p.name, existingCodes));
    setGroup(p.group);
    setTone(p.tone);
    setIcon(p.icon);
    setStep(2);
  }

  function deriveCode(nm: string, used: Set<string>): string {
    const slug = nm.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 20);
    let base = slug || 'form';
    if (!used.has(base)) return base;
    let n = 2;
    while (used.has(base + '_' + n)) n++;
    return base + '_' + n;
  }

  async function create() {
    if (!sel) return;
    if (!name.trim() || name.trim().length < 3) { toast.error('Nama minimal 3 karakter'); return; }
    if (!code.trim() || code.trim().length < 3) { toast.error('Kode minimal 3 karakter'); return; }
    if (!/^[a-z0-9_]+$/.test(code)) { toast.error('Kode hanya huruf kecil, angka, underscore'); return; }
    if (existingCodes.has(code)) { toast.error('Kode "' + code + '" sudah dipakai'); return; }

    setBusy(true);
    try {
      setProgress('Membuat template...');
      const { data: newTpl, error: insErr } = await supabase.from('report_templates').insert({
        code, name, group_name: group, tone, icon,
        is_active: true, current_version: 1
      }).select('id').single();
      if (insErr) throw new Error(insErr.message);
      const tplId = (newTpl as { id: string }).id;

      // Insert fields kalau preset punya
      if (sel.fields.length > 0) {
        setProgress('Menambah ' + sel.fields.length + ' field...');
        const fieldsInsert = sel.fields.map((f, i) => ({
          template_id: tplId,
          field_key: f.field_key,
          label: f.label,
          field_type: f.field_type,
          is_required: f.is_required,
          order_index: i + 1,
          section: f.section || 'Umum',
          options_json: f.options_json ?? null,
          validation_json: f.validation_json ?? null,
          placeholder: f.placeholder ?? null,
        }));
        const { error: fErr } = await supabase.from('template_fields').insert(fieldsInsert);
        if (fErr) throw new Error('Insert fields gagal: ' + fErr.message);

        // Activate (snapshot v1 + publish)
        setProgress('Publishing versi 1...');
        const { error: aErr } = await supabase.rpc('activate_template', {
          p_template_code: code,
          p_snapshot: { fields: sel.fields }
        });
        if (aErr) throw new Error('Publish gagal: ' + aErr.message);
      }

      // Auto-provision spreadsheet backend via GAS
      setProgress('Mem-provision spreadsheet backend...');
      try {
        const sess = await supabase.auth.getSession();
        await callGas<{ spreadsheet_url?: string; url?: string }>('activate_template', {
          code,
          templateCode: code,
          fieldKeys: sel.fields.map((f) => f.field_key),
          snapshot: { fields: sel.fields }
        }, sess.data.session?.access_token);
      } catch (e) {
        // Non-fatal — user bisa activate ulang nanti
        const msg = (e as Error).message;
        if (msg && msg.includes('Script Properties')) {
          toast.warning('GAS backend versi lama terdeteksi. Template dibuat di DB. Untuk auto-create spreadsheet: deploy Code.gs v7 di Apps Script (Deploy > Manage > New version).', 10000);
        } else {
          toast.warning('Template dibuat, tapi spreadsheet belum dibuat: ' + msg + '. Publish ulang dari builder untuk coba lagi.', 7000);
        }
      }

      invalidate('sidebar:*');
      toast.success('Form "' + name + '" siap dipakai PIC.');
      nav('/admin/builder');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false); setProgress('');
    }
  }

  return (
    <Shell>
      <div style={{ maxWidth: 820, margin: '0 auto' }}>
        <div style={{ marginBottom: 16 }}>
          <h1>Konfigurasi Otomatis</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>
            Pilih preset form warehouse → EDRA otomatis buat template, field, dan spreadsheet backend sekaligus.
          </div>
        </div>

        {/* Steps indicator */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 20, height: 20, borderRadius: 999, background: step >= 1 ? 'var(--accent)' : 'var(--gray-200)', color: '#fff', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>1</span>
            <span style={{ fontSize: 12, fontWeight: step === 1 ? 600 : 400, color: step >= 1 ? 'var(--gray-900)' : 'var(--gray-500)' }}>Pilih preset</span>
          </div>
          <div style={{ flex: 1, height: 1, background: 'var(--gray-200)' }} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 20, height: 20, borderRadius: 999, background: step >= 2 ? 'var(--accent)' : 'var(--gray-200)', color: '#fff', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>2</span>
            <span style={{ fontSize: 12, fontWeight: step === 2 ? 600 : 400, color: step >= 2 ? 'var(--gray-900)' : 'var(--gray-500)' }}>Konfigurasi</span>
          </div>
        </div>

        {step === 1 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
            {PRESETS.map((p) => {
              const IconC = getIconComp(p.icon);
              return (
                <button key={p.key} type="button" onClick={() => choose(p)} className="card" style={{ border: 'var(--border)', cursor: 'pointer', padding: 14, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--surface)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: toneHex[p.tone] + '18', color: toneHex[p.tone], display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <IconC size={18} color="currentColor" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{p.group}</div>
                    </div>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--gray-600)', lineHeight: 1.4, minHeight: 32 }}>{p.description}</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: 'var(--border)' }}>
                    <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>{p.fields.length === 0 ? 'Mulai kosong' : p.fields.length + ' field siap pakai'}</span>
                    <Icon.Chevron size={12} color="var(--gray-400)" />
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {step === 2 && sel && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            {/* Form */}
            <div className="card" style={{ padding: 16 }}>
              <h2 style={{ marginBottom: 12 }}>Konfigurasi</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Nama form *</span>
                  <input className="input" value={name} onChange={(e) => { setName(e.target.value); setCode(deriveCode(e.target.value, existingCodes)); }} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Kode unik *</span>
                  <input className="input" value={code} onChange={(e) => setCode(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))} style={{ fontFamily: 'var(--font-mono)' }} />
                  <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Hanya huruf kecil, angka, underscore. Otomatis dari nama.</span>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Grup menu PIC</span>
                  <input className="input" value={group} onChange={(e) => setGroup(e.target.value)} />
                  <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>mis. CHECKER, OPERASIONAL, QC</span>
                </label>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 6 }}>Icon menu</div>
                  <IconPicker value={icon} onChange={setIcon} />
                </div>
                <div>
                  <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 6 }}>Warna tema</div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {tones.map((t) => (
                      <button key={t} type="button" onClick={() => setTone(t)} title={t}
                        style={{ width: 28, height: 28, borderRadius: 'var(--r-md)', background: toneHex[t], border: tone === t ? '2px solid var(--gray-900)' : '2px solid transparent', cursor: 'pointer', padding: 0 }}
                      />
                    ))}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 20, paddingTop: 16, borderTop: 'var(--border)' }}>
                <button type="button" onClick={() => setStep(1)} className="btn" disabled={busy}>Kembali</button>
                <button type="button" onClick={create} className="btn btn-primary" disabled={busy} style={{ flex: 1 }}>
                  {busy ? progress || 'Memproses...' : 'Buat & Provision'}
                </button>
              </div>
            </div>

            {/* Preview */}
            <div className="card" style={{ padding: 16 }}>
              <h2 style={{ marginBottom: 12 }}>Preview</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: 12, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)' }}>
                {(() => { const IconC = getIconComp(icon); return (
                  <div style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: toneHex[tone] + '18', color: toneHex[tone], display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <IconC size={18} color="currentColor" />
                  </div>
                ); })()}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{name || '(nama)'}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{group || 'LAPORAN'} · {code || '(code)'}</div>
                </div>
              </div>

              <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 14, marginBottom: 8 }}>
                Field yang akan dibuat ({sel.fields.length})
              </div>
              {sel.fields.length === 0 ? (
                <div style={{ padding: 16, textAlign: 'center', color: 'var(--gray-500)', fontSize: 12, border: '1px dashed var(--gray-300)', borderRadius: 'var(--r-md)' }}>
                  Tidak ada field — tambahkan sendiri di builder setelah dibuat.
                </div>
              ) : (
                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  {sel.fields.map((f, i) => (
                    <div key={f.field_key} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderTop: i ? 'var(--border)' : 0, fontSize: 12 }}>
                      <span style={{ width: 20, color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', fontSize: 11 }}>{i + 1}</span>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 500 }}>{f.label}</div>
                        <div style={{ fontSize: 10, color: 'var(--gray-500)' }}>{f.field_key} · {f.field_type}{f.is_required ? ' · wajib' : ''}</div>
                      </div>
                      {f.options_json?.options && (
                        <span style={{ fontSize: 10, color: 'var(--gray-500)' }}>{f.options_json.options.length} opsi</span>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div style={{ background: 'var(--info-soft)', border: '1px solid rgba(3,105,161,.15)', borderRadius: 'var(--r-md)', padding: 12, marginTop: 14 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
                  <Icon.Zap size={14} color="var(--info)" />
                  <div style={{ fontSize: 11, color: 'var(--gray-700)', lineHeight: 1.4 }}>
                    <b style={{ color: 'var(--info)' }}>Otomatis dilakukan:</b> template dibuat → {sel.fields.length} field di-insert → versi 1 published → spreadsheet backend provisioned via Google Apps Script → tampil di sidebar PIC.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </Shell>
  );
}
