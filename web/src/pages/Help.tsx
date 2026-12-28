import { useState } from 'react';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';

type Section = { title: string; icon: (p: { size?: number; color?: string }) => React.ReactNode; items: { q: string; a: string | string[] }[] };

const sections: Section[] = [
  {
    title: 'Mulai cepat',
    icon: Icon.Zap,
    items: [
      { q: 'Login pertama kali', a: ['Buka URL EDRA di browser HP atau PC', 'Masukkan email + password yang diberikan admin', 'Jika password lupa, hubungi admin untuk reset dari Supabase Auth'] },
      { q: 'Peran saya apa (PIC/SPV/ADMIN)?', a: 'Peran tercetak di header halaman. ADMIN bisa semuanya. MANAGER + SPV akses dashboard & review. PIC hanya input laporan.' },
      { q: 'Beda Mode PIC vs Mode SPV', a: 'PIC untuk input laporan dari HP (layar kecil, besar sentuh). SPV untuk review, dashboard, cetak di desktop. Switch kapan saja via menu kanan atas.' }
    ]
  },
  {
    title: 'PIC – Mengisi laporan',
    icon: Icon.FileText,
    items: [
      { q: 'Cara mengisi laporan', a: ['Pilih jenis laporan di Beranda (muat, penyok, dll)', 'Isi field — yang berbintang merah wajib', 'Ambil foto jika diminta — pakai kamera belakang HP', 'Tap "Kirim" — tunggu "Terkirim: " + nomor laporan'] },
      { q: 'Draft otomatis tersimpan', a: 'Jika koneksi putus atau HP mati di tengah pengisian, form auto-save per ketikan. Kembali ke form yang sama → isian sebelumnya muncul lagi.' },
      { q: 'Laporan ditolak, apa yang harus saya lakukan?', a: ['Buka Riwayat → cari laporan ditolak', 'Baca catatan SPV di detail', 'Buat laporan baru dengan data yang diperbaiki (tidak bisa edit laporan lama — audit trail)'] },
      { q: 'Offline — form submit saat tidak ada sinyal', a: 'Submit form saat offline otomatis masuk antrean (outbox). Saat ketemu sinyal lagi, laporan auto-dikirim tanpa perlu ulang.' },
      { q: 'Field "Afkir" di laporan cuci', a: 'Afkir TIDAK BOLEH melebihi qty — server akan reject. Pastikan data real.' }
    ]
  },
  {
    title: 'SPV – Review laporan',
    icon: Icon.Check,
    items: [
      { q: 'Cara review laporan masuk', a: ['Menu samping → pilih "Review [jenis laporan]"', 'Tab "Menunggu" → klik salah satu', 'Baca data + foto + diskusi', 'Isi catatan (WAJIB jika menolak)', 'Klik "Setujui" (hijau) atau "Tolak" (merah)'] },
      { q: 'SLA review berapa jam?', a: 'Default 4 jam setelah PIC submit. Ubah di Admin → Pengaturan → SLA review (jam). Lewat SLA → notifikasi otomatis ke SPV.' },
      { q: 'Keyboard shortcut', a: ['A = Setujui (approve)', 'R = Tolak (reject)', 'Esc = Tutup panel', 'G lalu D = Dashboard Utama', 'G lalu M = Review Muat'] }
    ]
  },
  {
    title: 'Admin – Form Builder',
    icon: Icon.Settings,
    items: [
      { q: 'Konfigurasi Otomatis — buat form 1 menit', a: ['Admin → Konfigurasi Otomatis', 'Pilih 1 dari 9 preset warehouse (Checklist Harian, Barang Masuk, Cycle Count, dll)', 'Rename + pilih icon + warna', 'Buat & Provision → template + fields + spreadsheet backend auto-dibuat'] },
      { q: 'Menambah field baru ke form', a: ['Admin → Template & Form', 'Pilih template di kiri', 'Klik "+ Tambah field" di bawah', 'Isi label, tipe, opsi sumber (manual/Master Data)', 'Pilih hint "Dashboard" (auto/KPI/Trend/Distribusi) supaya field tampil di Dashboard Operasional', 'Simpan → Aktifkan versi baru'] },
      { q: 'Auto Dashboard — 1 klik untuk semua field', a: 'Tombol "⚡ Auto Dashboard" di header template → scan semua field tanpa hint, auto-set berdasarkan tipe + nama (qty/jumlah → KPI Sum, radio/select → Donut, dll). Simpan → Dashboard Operasional langsung smart.' },
      { q: 'Field_key harus apa?', a: 'Huruf kecil, angka, dan underscore saja (misal: tanggal_muat, qty_pcs). Jangan pakai spasi/huruf besar/karakter spesial — akan di-reject saat save.' },
      { q: 'Bedanya Simpan vs Aktifkan versi baru', a: 'Simpan = ubah struktur field live. Aktifkan = snapshot versi + naik version number. Dipakai untuk audit (laporan lama tetap pakai schema versi saat itu).' }
    ]
  },
  {
    title: 'Admin – User & Akses',
    icon: Icon.User,
    items: [
      { q: 'Menambah user baru', a: ['Supabase Dashboard → Auth → Users → Add user → masukan email+password', 'EDRA → Admin → User & Akses → user baru muncul', 'Edit role, warehouse, dan centang form mana saja yang boleh input/review/view'] },
      { q: 'Bedanya ROLE vs AKSES', a: 'ROLE (PIC/SPV/ADMIN/MANAGER) menentukan menu utama. AKSES per form menentukan form mana yang boleh diinput/dilihat/direview oleh user itu.' }
    ]
  },
  {
    title: 'Dashboard & Analytics',
    icon: Icon.ChartBar,
    items: [
      { q: 'Dashboard Operasional vs Dashboard Utama', a: 'Utama = overview semua laporan + KPI global. Saya = per template dengan widget customizable (metric/dimensi/chart pilih sendiri per card).' },
      { q: 'Spreadsheet-to-Dashboard', a: ['Analytics → Sheet Dashboard → Dashboard Baru', 'Masukkan URL Google Sheets (share "Anyone with link → Viewer")', 'Pilih tab + validate', 'Auto-generate widget awal → customize chart/metric/dimensi/filter', 'Simpan → auto-sync tiap 15 menit'] },
      { q: 'Cetak laporan PDF', a: ['Laporan Cetak', 'Pilih template + periode + status', 'Centang kolom yang mau dicetak', 'Atur header, subtitle, orientasi, TTD', 'Ctrl+P → Save as PDF'] },
      { q: 'Data Chat (tanya data pakai bahasa)', a: 'Ketik pertanyaan seperti "berapa laporan muat bulan ini", "top 5 pipa paling penyok". Pakai NLP rule-based (bukan AI) — tanpa biaya API.' }
    ]
  },
  {
    title: 'Notifikasi & Tindak Lanjut',
    icon: Icon.Bell,
    items: [
      { q: 'Jenis notifikasi', a: ['SLA_REVIEW = review belum dilakukan dalam X jam', 'ABNORMAL_OVERDUE = tindak lanjut lewat tenggat', 'PIC_BELUM_LAPOR = PIC belum submit laporan harian', 'OT_HIGH = total OT melewati target TJKN'] },
      { q: 'Tindak lanjut abnormal', a: ['Buka Tindak Lanjut', 'Klik "Tindak lanjut baru" → nomor laporan', 'Isi PIC pemilik, tenggat, akar masalah, tindakan', 'Status "Selesai" DITOLAK server jika akar masalah atau tindakan kosong'] }
    ]
  },
  {
    title: 'Install PWA + Offline',
    icon: Icon.Download,
    items: [
      { q: 'Install EDRA ke home screen HP', a: ['Android Chrome: menu ⋮ → Install app / Add to Home Screen', 'iPhone Safari: share → Add to Home Screen', 'Buka dari icon → fullscreen tanpa browser UI'] },
      { q: 'Shortcut saat long-press icon (Android)', a: 'Beranda, Riwayat, Lembur, Dashboard — langsung buka halaman spesifik tanpa buka home dulu.' },
      { q: 'Offline — apa yang tetap jalan?', a: 'App shell (HTML/CSS/JS/logo) tetap load. Data terakhir dari cache tampil dengan label "offline". Form submit masuk outbox queue — auto-kirim saat online.' }
    ]
  },
  {
    title: 'Pengaturan sistem',
    icon: Icon.Tool,
    items: [
      { q: 'Parameter yang bisa diatur', a: ['Target OT (%) TJKN — default 8%', 'Ambang abnormal (%)', 'Target afkir cuci (%)', 'Target akurasi stok (%)', 'SLA review (jam)', 'Jam rekap harian', 'Tenggat bawaan abnormal (hari)'] },
      { q: 'Audit Trail', a: 'Semua perubahan tercatat permanen (INSERT/UPDATE/DELETE) + siapa + kapan. Tidak bisa dihapus.' }
    ]
  }
];

const keys = [['Buka Dashboard Utama', 'G lalu D'], ['Buka Dashboard Operasional', 'G lalu Y'], ['Buka Laporan Muat', 'G lalu M'], ['Setujui laporan', 'A'], ['Tolak laporan', 'R'], ['Tutup panel', 'Esc'], ['Simpan form', 'Ctrl+S'], ['Cetak', 'Ctrl+P']];

export default function Help() {
  const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(sections.map((s) => [s.title, true])));
  const [q, setQ] = useState('');

  const match = (s: Section) => !q || s.items.some((i) => (i.q + ' ' + (Array.isArray(i.a) ? i.a.join(' ') : i.a)).toLowerCase().includes(q.toLowerCase()));
  const visibleSections = sections.filter(match);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Panduan EDRA</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Enterprise Dynamic Report & Analytics</div>
        </div>
        <div style={{ position: 'relative', minWidth: 240 }}>
          <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={14} /></span>
          <input placeholder="Cari di panduan..." value={q} onChange={(e) => setQ(e.target.value)} className="input" style={{ paddingLeft: 32 }} />
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 14 }}>
        {/* Nav */}
        <nav className="card" style={{ padding: 6, position: 'sticky', top: 60, maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {visibleSections.map((s) => {
            const IconC = s.icon;
            return (
              <a key={s.title} href={'#' + s.title} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 10px', fontSize: 12, color: 'var(--gray-700)', textDecoration: 'none', borderRadius: 'var(--r-sm)' }}>
                <IconC size={13} color="currentColor" /> {s.title}
              </a>
            );
          })}
          <a href="#shortcut" style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '8px 10px', fontSize: 12, color: 'var(--gray-700)', textDecoration: 'none', borderRadius: 'var(--r-sm)' }}>
            <Icon.Key size={13} color="currentColor" /> Keyboard shortcut
          </a>
        </nav>

        {/* Content */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {visibleSections.length === 0 && (
            <div className="card">
              <EmptyState icon={Icon.Search} title={'Tidak ada hasil untuk "' + q + '"'} description="Coba kata kunci lain." />
            </div>
          )}
          {visibleSections.map((s) => {
            const items = q ? s.items.filter((i) => (i.q + ' ' + (Array.isArray(i.a) ? i.a.join(' ') : i.a)).toLowerCase().includes(q.toLowerCase())) : s.items;
            const IconC = s.icon;
            return (
              <section key={s.title} id={s.title} className="card" style={{ overflow: 'hidden', scrollMarginTop: 60 }}>
                <button type="button" onClick={() => setOpen({ ...open, [s.title]: !open[s.title] })} style={{ display: 'flex', width: '100%', padding: '12px 14px', alignItems: 'center', gap: 10, background: 'transparent', border: 0, borderBottom: open[s.title] ? 'var(--border)' : 0, cursor: 'pointer', textAlign: 'left' }}>
                  <div style={{ width: 28, height: 28, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <IconC size={14} color="currentColor" />
                  </div>
                  <h2 style={{ flex: 1 }}>{s.title}</h2>
                  <Icon.ChevronDown size={14} color="var(--gray-400)" />
                </button>
                {open[s.title] && (
                  <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 14 }}>
                    {items.map((it, i) => (
                      <div key={i}>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{it.q}</div>
                        {Array.isArray(it.a) ? (
                          <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.7, color: 'var(--gray-700)' }}>{it.a.map((s, j) => <li key={j}>{s}</li>)}</ol>
                        ) : (
                          <div style={{ fontSize: 12, lineHeight: 1.6, color: 'var(--gray-700)' }}>{it.a}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}

          <section id="shortcut" className="card" style={{ padding: 14, scrollMarginTop: 60 }}>
            <h2 style={{ marginBottom: 10 }}>Keyboard shortcut</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 6, fontSize: 12 }}>
              {keys.map(([d, k]) => (
                <div key={d} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', background: 'var(--gray-50)', borderRadius: 'var(--r-sm)', border: 'var(--border)' }}>
                  <span>{d}</span>
                  <kbd style={{ background: 'var(--gray-800)', color: '#fff', padding: '2px 8px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontSize: 11 }}>{k}</kbd>
                </div>
              ))}
            </div>
          </section>

          <div className="card" style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <div style={{ color: 'var(--info)', marginTop: 2 }}><Icon.Mail size={14} /></div>
            <div style={{ fontSize: 12, color: 'var(--gray-700)' }}>
              <b>Butuh bantuan lebih?</b> Tanya langsung ke admin warehouse, atau cek dokumentasi teknis di repo GitHub.
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
