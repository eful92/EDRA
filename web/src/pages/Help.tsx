import { useState } from 'react';
import Shell from '../components/Shell';

type Section = { title: string; items: { q: string; a: string | string[] }[] };

const sections: Section[] = [
  {
    title: '🚀 Mulai cepat',
    items: [
      { q: 'Login pertama kali', a: ['Buka URL EDRA di browser HP atau PC', 'Masukkan email + password yang diberikan admin', 'Jika password lupa, hubungi admin untuk reset dari Supabase Auth'] },
      { q: 'Peran saya apa (PIC/SPV/ADMIN)?', a: 'Peran tercetak di header halaman. ADMIN bisa semuanya. MANAGER + SPV akses dashboard & review. PIC hanya input laporan.' },
      { q: 'Beda Mode PIC vs Mode SPV', a: 'PIC untuk input laporan dari HP (layar kecil, besar sentuh). SPV untuk review, dashboard, cetak di desktop. Switch kapan saja via menu kanan atas.' }
    ]
  },
  {
    title: '📝 PIC – Mengisi laporan',
    items: [
      { q: 'Cara mengisi laporan', a: ['Pilih jenis laporan di Beranda (muat, penyok, dll)', 'Isi field — yang berbintang merah wajib', 'Ambil foto jika diminta — pakai kamera belakang HP', 'Tap "Kirim" — tunggu "Terkirim: " + nomor laporan'] },
      { q: 'Draft otomatis tersimpan', a: 'Jika koneksi putus atau HP mati di tengah pengisian, form auto-save per ketikan. Kembali ke form yang sama → isian sebelumnya muncul lagi.' },
      { q: 'Laporan ditolak, apa yang harus saya lakukan?', a: ['Buka Riwayat → cari laporan ditolak', 'Baca catatan SPV di detail', 'Buat laporan baru dengan data yang diperbaiki (tidak bisa edit laporan lama — audit trail)'] },
      { q: 'Field "Keterangan" vs "Abnormal"', a: 'Jika keterangan = CUKUP, abnormal boleh kosong. Jika keterangan selain CUKUP (KURANG/LEBIH/RUSAK), abnormal WAJIB diisi dengan uraian masalah.' },
      { q: 'Field "Afkir" di laporan cuci', a: 'Afkir TIDAK BOLEH melebihi qty — server akan reject. Pastikan data real.' }
    ]
  },
  {
    title: '👀 SPV – Review laporan',
    items: [
      { q: 'Cara review laporan masuk', a: ['Menu samping → pilih "Review [jenis laporan]"', 'Tab "Menunggu" → klik salah satu', 'Baca data + foto + diskusi', 'Isi catatan (WAJIB jika menolak)', 'Klik "Setujui" (hijau) atau "Tolak" (merah)'] },
      { q: 'SLA review berapa jam?', a: 'Default 4 jam setelah PIC submit. Ubah di Admin → Pengaturan → SLA review (jam). Lewat SLA → notifikasi otomatis ke SPV.' },
      { q: 'Keyboard shortcut', a: ['A = Setujui (approve)', 'R = Tolak (reject)', 'Esc = Tutup panel', 'G lalu D = Dashboard Utama', 'G lalu M = Review Muat'] }
    ]
  },
  {
    title: '🛠 Admin – Form Builder',
    items: [
      { q: 'Menambah field baru ke form', a: ['Admin → Template & Form', 'Pilih template (muat/penyok/dll) di kiri', 'Klik "+ Tambah field" di bawah', 'Isi label, pilih tipe (text/number/select/foto/dll)', 'Jika tipe select/radio/checkbox → pilih sumber opsi (manual atau Master Data)', 'Klik "Simpan field"', 'Klik "Aktifkan versi baru" supaya PIC lihat perubahan'] },
      { q: 'Memakai Master Data sebagai opsi select', a: ['Buka Master Data → tambah item/options', 'Kembali ke Template & Form → edit field tipe select', 'Di dropdown "Sumber opsi" pilih "Master: [kategori]"', 'Opsi otomatis sinkron, tidak perlu entry ulang per form'] },
      { q: 'Field_key harus apa?', a: 'Huruf kecil, angka, dan underscore saja (misal: tanggal_muat, qty_pcs). Jangan pakai spasi/huruf besar/karakter spesial — akan di-reject saat save.' },
      { q: 'Bedanya Simpan vs Aktifkan versi baru', a: 'Simpan = ubah struktur field live. Aktifkan = snapshot versi + naik version number. Dipakai untuk audit (laporan lama tetap pakai schema versi saat itu).' }
    ]
  },
  {
    title: '👥 Admin – User & Akses',
    items: [
      { q: 'Menambah user baru', a: ['Supabase Dashboard → Auth → Users → Add user → masukan email+password', 'EDRA → Admin → User & Akses → user baru muncul', 'Edit role, warehouse, dan centang form mana saja yang boleh input/review/view'] },
      { q: 'Bedanya ROLE vs AKSES', a: 'ROLE (PIC/SPV/ADMIN/MANAGER) menentukan menu utama. AKSES per form menentukan form mana yang boleh diinput/dilihat/direview oleh user itu.' }
    ]
  },
  {
    title: '📊 Dashboard & Cetak',
    items: [
      { q: 'Dashboard Saya vs Dashboard Utama', a: 'Utama = overview semua laporan + KPI global. Saya = per template dengan chart tren, bisa pilih kartu mana yang ditampilkan dan atur layout 1/2/3 kolom.' },
      { q: 'Cetak laporan PDF', a: ['Buka Laporan Cetak', 'Pilih template + periode (minggu/bulan/tahun/custom) + status', 'Centang kolom yang mau dicetak', 'Atur header, subtitle, orientasi, TTD', 'Tekan Ctrl+P → pilih "Save as PDF" atau printer'] },
      { q: 'Data Chat (tanya data pakai bahasa Indonesia)', a: 'Ketik pertanyaan seperti "berapa laporan muat bulan ini", "top 5 pipa paling penyok", "rata-rata OT minggu ini". Pakai NLP rule-based (bukan AI) — tanpa API bulanan.' }
    ]
  },
  {
    title: '🔔 Notifikasi & Tindak Lanjut',
    items: [
      { q: 'Jenis notifikasi', a: ['SLA_REVIEW = review belum dilakukan dalam X jam', 'ABNORMAL_OVERDUE = tindak lanjut lewat tenggat', 'PIC_BELUM_LAPOR = PIC belum submit laporan harian', 'OT_HIGH = total OT melewati target TJKN'] },
      { q: 'Tindak lanjut abnormal', a: ['Buka Tindak Lanjut di menu', 'Klik "Tindak lanjut baru" → masukkan nomor laporan', 'Isi PIC pemilik, tenggat, akar masalah, tindakan', 'Status "Selesai" DITOLAK server jika akar masalah atau tindakan kosong'] }
    ]
  },
  {
    title: '🔌 Integrasi & Impor',
    items: [
      { q: 'Impor data historis dari spreadsheet', a: ['Admin → Impor Data', 'Pilih target template', 'Upload CSV (header = field_key, 1 baris = 1 laporan)', 'Preview → Impor', 'Baris duplikat (sudah pernah diimpor) otomatis dilewati'] },
      { q: 'Daftarkan aplikasi warehouse lain', a: ['Admin → Aplikasi Eksternal', 'Isi nama, URL, kategori, warna, deskripsi', 'Pilih role yang boleh lihat', 'App muncul di beranda PIC di kartu "Aplikasi Lain"'] }
    ]
  },
  {
    title: '⚙️ Pengaturan sistem',
    items: [
      { q: 'Parameter yang bisa diatur', a: ['Target OT (%) TJKN — default 8%', 'Ambang abnormal (%) — trigger alert', 'Target afkir cuci (%)', 'Target akurasi stok (%)', 'SLA review (jam)', 'Jam rekap harian', 'Tenggat bawaan abnormal (hari)', 'Jam normal/orang/bulan'] },
      { q: 'Audit Trail', a: 'Semua perubahan tercatat permanen (INSERT/UPDATE/DELETE) + siapa + kapan. Tidak bisa dihapus. Filter by action atau search entity/id.' }
    ]
  }
];

const keys = [['Buka Dashboard Utama', 'G lalu D'], ['Buka Dashboard Saya', 'G lalu Y'], ['Buka Laporan Muat', 'G lalu M'], ['Setujui laporan', 'A'], ['Tolak laporan', 'R'], ['Tutup panel', 'Esc'], ['Simpan form', 'Ctrl+S'], ['Cetak', 'Ctrl+P']];

export default function Help() {
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(sections.map((s) => [s.title, true])));
  const [q, setQ] = useState('');

  const match = (s: Section) => !q || s.items.some((i) => (i.q + ' ' + (Array.isArray(i.a) ? i.a.join(' ') : i.a)).toLowerCase().includes(q.toLowerCase()));

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Panduan pengguna EDRA</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Enterprise Dynamic Reporting & Analytics — PT Wahana Duta Jaya Rucika</div></div>
        <input placeholder="Cari di panduan..." value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 260, minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 14 }}>
        <nav style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 10, position: 'sticky', top: 60, maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {sections.filter(match).map((s) => (
            <a key={s.title} href={'#' + s.title} style={{ display: 'block', padding: '8px 10px', fontSize: 13, color: '#172536', textDecoration: 'none', borderRadius: 6 }}>{s.title}</a>
          ))}
          <a href="#shortcut" style={{ display: 'block', padding: '8px 10px', fontSize: 13, color: '#172536', textDecoration: 'none', borderRadius: 6 }}>⌨ Keyboard shortcut</a>
        </nav>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {sections.filter(match).map((s) => {
            const items = q ? s.items.filter((i) => (i.q + ' ' + (Array.isArray(i.a) ? i.a.join(' ') : i.a)).toLowerCase().includes(q.toLowerCase())) : s.items;
            return (
              <section key={s.title} id={s.title} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden', scrollMarginTop: 60 }}>
                <button type="button" onClick={() => setOpen({ ...open, [s.title]: !open[s.title] })} style={{ display: 'flex', width: '100%', padding: '14px 16px', alignItems: 'center', justifyContent: 'space-between', background: '#f7f9fc', border: 0, borderBottom: open[s.title] ? '1px solid #e3e9f0' : 0, cursor: 'pointer' }}>
                  <h2 style={{ margin: 0, fontSize: 15 }}>{s.title}</h2>
                  <span style={{ fontSize: 14, color: '#5b6b80' }}>{open[s.title] ? '−' : '+'}</span>
                </button>
                {open[s.title] && (
                  <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {items.map((it, i) => (
                      <div key={i}>
                        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>{it.q}</div>
                        {Array.isArray(it.a) ? (
                          <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13, lineHeight: 1.7, color: '#172536' }}>{it.a.map((s, j) => <li key={j}>{s}</li>)}</ol>
                        ) : (
                          <div style={{ fontSize: 13, lineHeight: 1.6, color: '#172536' }}>{it.a}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          <section id="shortcut" style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16, scrollMarginTop: 60 }}>
            <h2 style={{ margin: '0 0 10px', fontSize: 15 }}>⌨ Keyboard shortcut</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10, fontSize: 13 }}>
              {keys.map(([d, k]) => (
                <div key={d} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 12px', background: '#f7f9fc', borderRadius: 6 }}><span>{d}</span><kbd style={{ background: '#172536', color: '#fff', padding: '2px 8px', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 11 }}>{k}</kbd></div>
              ))}
            </div>
          </section>
          <div style={{ background: '#eaf3fb', border: '1px solid #b8d4ea', borderRadius: 12, padding: 14, fontSize: 13 }}>
            <b>Butuh bantuan lebih?</b> Tanya langsung ke admin warehouse atau cek dokumentasi teknis di repo GitHub.
          </div>
        </div>
      </div>
    </Shell>
  );
}
