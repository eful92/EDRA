// Template Library — koleksi template siap pakai untuk warehouse operation
// Admin bisa import dengan 1 klik, siap edit lebih lanjut

import { useState } from 'react';

type LibField = { field_key: string; label: string; field_type: string; is_required?: boolean; options?: string[]; section?: string };
type LibTemplate = { code: string; name: string; group_name: string; tone: string; icon: string; description: string; category: string; fields: LibField[] };

const LIBRARY: LibTemplate[] = [
  {
    code: 'serah_terima_shift',
    name: 'Serah Terima Shift',
    group_name: 'LAPORAN',
    tone: 'blue',
    icon: 'users',
    category: 'Operasional',
    description: 'Catat serah terima shift: status pekerjaan, pending, catatan khusus',
    fields: [
      { field_key: 'shift_dari', label: 'Shift Dari', field_type: 'select', is_required: true, options: ['Pagi (08-16)','Sore (16-00)','Malam (00-08)'], section: 'Identitas' },
      { field_key: 'shift_ke',   label: 'Shift Ke',   field_type: 'select', is_required: true, options: ['Pagi (08-16)','Sore (16-00)','Malam (00-08)'], section: 'Identitas' },
      { field_key: 'pic_serah',  label: 'PIC Serah',  field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'pic_terima', label: 'PIC Terima', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'pekerjaan_selesai', label: 'Pekerjaan Selesai Shift Ini', field_type: 'textarea', is_required: true, section: 'Progress' },
      { field_key: 'pekerjaan_pending', label: 'Pekerjaan Pending (perlu dilanjut)', field_type: 'textarea', is_required: false, section: 'Progress' },
      { field_key: 'catatan_khusus',    label: 'Catatan Khusus / Issue', field_type: 'textarea', is_required: false, section: 'Progress' },
      { field_key: 'foto_kondisi', label: 'Foto Kondisi Area (opsional)', field_type: 'photo', is_required: false, section: 'Bukti' },
      { field_key: 'tanda_tangan_terima', label: 'Tanda Tangan Penerima', field_type: 'signature', is_required: true, section: 'Bukti' },
    ]
  },
  {
    code: 'audit_5r',
    name: 'Audit 5R Area',
    group_name: 'AUDIT',
    tone: 'green',
    icon: 'check',
    category: 'Quality',
    description: 'Audit 5R (Ringkas, Rapi, Resik, Rawat, Rajin) per area warehouse',
    fields: [
      { field_key: 'area_audit',   label: 'Area yang Diaudit', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'auditor',      label: 'Nama Auditor', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'score_ringkas', label: 'Ringkas (0-100)', field_type: 'number', is_required: true, section: 'Skoring' },
      { field_key: 'score_rapi',    label: 'Rapi (0-100)',    field_type: 'number', is_required: true, section: 'Skoring' },
      { field_key: 'score_resik',   label: 'Resik (0-100)',   field_type: 'number', is_required: true, section: 'Skoring' },
      { field_key: 'score_rawat',   label: 'Rawat (0-100)',   field_type: 'number', is_required: true, section: 'Skoring' },
      { field_key: 'score_rajin',   label: 'Rajin (0-100)',   field_type: 'number', is_required: true, section: 'Skoring' },
      { field_key: 'temuan',        label: 'Temuan & Non-Conformance', field_type: 'textarea', is_required: false, section: 'Temuan' },
      { field_key: 'foto_sebelum',  label: 'Foto Sebelum Perbaikan', field_type: 'photo', is_required: false, section: 'Temuan' },
      { field_key: 'action_plan',   label: 'Action Plan',     field_type: 'textarea', is_required: false, section: 'Temuan' },
    ]
  },
  {
    code: 'pengecekan_forklift',
    name: 'Daily Check Forklift',
    group_name: 'PM',
    tone: 'orange',
    icon: 'truck',
    category: 'Maintenance',
    description: 'Cek harian forklift sebelum dipakai — safety & operational',
    fields: [
      { field_key: 'nomor_forklift', label: 'Nomor Forklift', field_type: 'select', is_required: true, options: ['FL-01','FL-02','FL-03','FL-04','FL-05'], section: 'Identitas' },
      { field_key: 'operator',       label: 'Operator', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'jam_mulai',      label: 'Jam Mulai Pakai', field_type: 'time', is_required: true, section: 'Identitas' },
      { field_key: 'oli_mesin',      label: 'Oli Mesin', field_type: 'radio', options: ['OK','Perlu Isi','Perlu Ganti'], is_required: true, section: 'Cek Mesin' },
      { field_key: 'air_radiator',   label: 'Air Radiator', field_type: 'radio', options: ['OK','Perlu Isi'], is_required: true, section: 'Cek Mesin' },
      { field_key: 'aki_baterai',    label: 'Aki/Baterai', field_type: 'radio', options: ['OK','Lemah','Soak'], is_required: true, section: 'Cek Mesin' },
      { field_key: 'rem_fungsi',     label: 'Rem Berfungsi', field_type: 'radio', options: ['OK','Perlu Service'], is_required: true, section: 'Safety' },
      { field_key: 'klakson_fungsi', label: 'Klakson Berfungsi', field_type: 'radio', options: ['OK','Mati'], is_required: true, section: 'Safety' },
      { field_key: 'alarm_mundur',   label: 'Alarm Mundur Berfungsi', field_type: 'radio', options: ['OK','Mati'], is_required: true, section: 'Safety' },
      { field_key: 'lampu_fungsi',   label: 'Lampu Berfungsi', field_type: 'radio', options: ['OK','Ada yg Mati'], is_required: true, section: 'Safety' },
      { field_key: 'kondisi_ban',    label: 'Kondisi Ban', field_type: 'radio', options: ['OK','Aus','Perlu Ganti'], is_required: true, section: 'Safety' },
      { field_key: 'foto_depan',     label: 'Foto Depan Forklift', field_type: 'photo', is_required: false, section: 'Bukti' },
      { field_key: 'catatan',        label: 'Catatan Tambahan', field_type: 'textarea', is_required: false, section: 'Bukti' },
    ]
  },
  {
    code: 'briefing_pagi',
    name: 'Briefing Pagi',
    group_name: 'LAPORAN',
    tone: 'amber',
    icon: 'alert',
    category: 'Operasional',
    description: 'Catat hasil briefing pagi — target harian, safety message, hadir/tidak',
    fields: [
      { field_key: 'pemimpin_briefing', label: 'Pemimpin Briefing', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'jumlah_hadir',      label: 'Jumlah Hadir', field_type: 'number', is_required: true, section: 'Identitas' },
      { field_key: 'jumlah_tidak_hadir', label: 'Jumlah Tidak Hadir', field_type: 'number', is_required: true, section: 'Identitas' },
      { field_key: 'target_harian',     label: 'Target Harian', field_type: 'textarea', is_required: true, section: 'Target' },
      { field_key: 'safety_message',    label: 'Pesan Safety Hari Ini', field_type: 'textarea', is_required: true, section: 'Safety' },
      { field_key: 'issue_prioritas',   label: 'Issue Prioritas', field_type: 'textarea', is_required: false, section: 'Target' },
      { field_key: 'foto_briefing',     label: 'Foto Dokumentasi Briefing', field_type: 'photo', is_required: false, section: 'Bukti' },
    ]
  },
  {
    code: 'inventory_stok_opname',
    name: 'Stock Opname',
    group_name: 'INVENTORY',
    tone: 'purple',
    icon: 'package',
    category: 'Inventory',
    description: 'Catat hasil stock opname fisik vs sistem per lokasi rak',
    fields: [
      { field_key: 'nomor_so',       label: 'Nomor SO', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'lokasi_rak',     label: 'Lokasi Rak', field_type: 'text', is_required: true, section: 'Identitas' },
      { field_key: 'kode_item',      label: 'Kode SKU / Item', field_type: 'text', is_required: true, section: 'Item' },
      { field_key: 'qty_sistem',     label: 'Qty di Sistem', field_type: 'number', is_required: true, section: 'Item' },
      { field_key: 'qty_fisik',      label: 'Qty Fisik (Hasil Hitung)', field_type: 'number', is_required: true, section: 'Item' },
      { field_key: 'selisih',        label: 'Selisih (otomatis)', field_type: 'number', is_required: false, section: 'Item' },
      { field_key: 'alasan_selisih', label: 'Alasan Selisih', field_type: 'textarea', is_required: false, section: 'Analisa' },
      { field_key: 'foto_bukti',     label: 'Foto Bukti Hitung', field_type: 'photo', is_required: false, section: 'Bukti' },
    ]
  },
  {
    code: 'kecelakaan_kerja',
    name: 'Incident Report — Near Miss / Kecelakaan',
    group_name: 'HSE',
    tone: 'red',
    icon: 'alert',
    category: 'Safety',
    description: 'Laporan kejadian hampir celaka atau kecelakaan kerja — HSE compliance',
    fields: [
      { field_key: 'tanggal_kejadian', label: 'Tanggal Kejadian', field_type: 'date', is_required: true, section: 'Kejadian' },
      { field_key: 'jam_kejadian',     label: 'Jam Kejadian', field_type: 'time', is_required: true, section: 'Kejadian' },
      { field_key: 'lokasi_kejadian',  label: 'Lokasi Kejadian', field_type: 'text', is_required: true, section: 'Kejadian' },
      { field_key: 'tipe',             label: 'Tipe', field_type: 'radio', options: ['Near Miss','Cedera Ringan','Cedera Berat','Fatal'], is_required: true, section: 'Kejadian' },
      { field_key: 'nama_korban',      label: 'Nama Terlibat', field_type: 'text', is_required: false, section: 'Terlibat' },
      { field_key: 'kronologi',        label: 'Kronologi Kejadian', field_type: 'textarea', is_required: true, section: 'Kronologi' },
      { field_key: 'penyebab',         label: 'Penyebab (hipotesis)', field_type: 'textarea', is_required: false, section: 'Kronologi' },
      { field_key: 'tindakan_pertama', label: 'Tindakan Pertama', field_type: 'textarea', is_required: true, section: 'Tindakan' },
      { field_key: 'foto_lokasi',      label: 'Foto Lokasi / Bukti', field_type: 'photo', is_required: false, section: 'Bukti' },
    ]
  },
];

const CATEGORIES = Array.from(new Set(LIBRARY.map((t) => t.category)));

export default function TemplateLibrary({ onImport, onClose }: { onImport: (tpl: LibTemplate) => void; onClose: () => void }) {
  const [cat, setCat] = useState<string | 'all'>('all');
  const [q, setQ] = useState('');
  const filtered = LIBRARY.filter((t) => (cat === 'all' || t.category === cat) && (!q || t.name.toLowerCase().includes(q.toLowerCase()) || t.description.toLowerCase().includes(q.toLowerCase())));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16, backdropFilter: 'blur(3px)' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 920, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'linear-gradient(135deg, #f59e0b, #d97706)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)', letterSpacing: '-0.2px' }}>Template Library</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>{LIBRARY.length} template siap pakai · import dengan 1 klik lalu edit sesuai kebutuhan</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, border: 'none', background: 'var(--gray-100)', borderRadius: 8, cursor: 'pointer', fontSize: 18 }}>×</button>
        </div>

        <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--gray-200)', display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: 320 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari template..." style={{ width: '100%', height: 36, padding: '0 14px 0 36px', border: '1px solid var(--gray-200)', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} />
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--gray-400)" strokeWidth="2.5" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }}><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            <button type="button" onClick={() => setCat('all')} style={{ padding: '7px 12px', border: cat === 'all' ? '1px solid var(--accent)' : '1px solid var(--gray-200)', background: cat === 'all' ? 'var(--accent-soft)' : 'var(--surface)', color: cat === 'all' ? 'var(--accent)' : 'var(--gray-700)', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>Semua</button>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" onClick={() => setCat(c)} style={{ padding: '7px 12px', border: cat === c ? '1px solid var(--accent)' : '1px solid var(--gray-200)', background: cat === c ? 'var(--accent-soft)' : 'var(--surface)', color: cat === c ? 'var(--accent)' : 'var(--gray-700)', borderRadius: 8, fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>{c}</button>
            ))}
          </div>
        </div>

        <div style={{ padding: 16, overflow: 'auto', flex: 1, display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
          {filtered.length === 0 && (
            <div style={{ gridColumn: 'span 2', padding: 40, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>
              Tidak ketemu template "{q}". Coba kata kunci lain.
            </div>
          )}
          {filtered.map((t) => {
            const toneColor = t.tone === 'green' ? '#16a34a' : t.tone === 'red' ? '#dc2626' : t.tone === 'orange' ? '#f59e0b' : t.tone === 'purple' ? '#8b5cf6' : t.tone === 'amber' ? '#d97706' : 'var(--accent)';
            return (
              <div key={t.code} style={{ border: '1px solid var(--gray-200)', borderRadius: 12, padding: 16, background: 'var(--surface)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                  <div style={{ width: 36, height: 36, borderRadius: 9, background: toneColor + '18', color: toneColor, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="20 6 9 17 4 12"/></svg>
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 2 }}>{t.name}</div>
                    <div style={{ fontSize: 10.5, color: 'var(--gray-500)', fontFamily: 'ui-monospace, monospace' }}>{t.code} · {t.group_name}</div>
                  </div>
                  <span style={{ padding: '2px 7px', background: toneColor + '18', color: toneColor, borderRadius: 4, fontSize: 9.5, fontWeight: 700, letterSpacing: 0.5 }}>{t.category.toUpperCase()}</span>
                </div>
                <div style={{ fontSize: 12, color: 'var(--gray-600)', lineHeight: 1.5 }}>{t.description}</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingTop: 2 }}>
                  <span style={{ padding: '2px 7px', background: 'var(--gray-100)', borderRadius: 4, fontSize: 10, color: 'var(--gray-600)', fontWeight: 600 }}>{t.fields.length} field</span>
                  <span style={{ padding: '2px 7px', background: 'var(--gray-100)', borderRadius: 4, fontSize: 10, color: 'var(--gray-600)', fontWeight: 600 }}>{Array.from(new Set(t.fields.map((f) => f.section))).length} section</span>
                  <span style={{ padding: '2px 7px', background: 'var(--gray-100)', borderRadius: 4, fontSize: 10, color: 'var(--gray-600)', fontWeight: 600 }}>{t.fields.filter((f) => f.is_required).length} wajib</span>
                </div>
                <button type="button" onClick={() => { onImport(t); onClose(); }} style={{ marginTop: 4, height: 34, padding: '0 14px', background: toneColor, color: '#fff', border: 0, borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Import Template
                </button>
              </div>
            );
          })}
        </div>

        <div style={{ padding: 14, borderTop: '1px solid var(--gray-200)', fontSize: 11, color: 'var(--gray-500)', textAlign: 'center' }}>
          💡 Template di-import sebagai copy — kamu bebas edit field, rename, hapus, atau tambah sesuai operasional
        </div>
      </div>
    </div>
  );
}
