# Kenapa EDRA, bukan Google Form + Looker Studio saja?

Pertanyaan yang jujur. Google Form + Looker Studio juga gratis, sudah
jadi, dipakai jutaan orang. Kalau EDRA cuma "input + chart", itu
reinvent the wheel. Jadi value EDRA harus jelas.

Jawab singkat: **EDRA bukan form + chart. EDRA adalah sistem workflow
warehouse yang integrasikan collect → review → approve → tindak-lanjut
→ rekap → cetak.** Form + Looker berhenti di "collect & visualize".
EDRA lanjut sampai "apa yang dilakukan setelah data terkumpul".

## 20 hal yang EDRA bisa, Google Form + Looker tidak

| # | Kebutuhan warehouse | Google Form + Looker | EDRA |
|---|---|---|---|
| 1 | **Workflow approve / reject** dengan alasan | ❌ Tidak ada, harus bikin Apps Script manual | ✅ Built-in, SPV approve/reject + catatan |
| 2 | **Akses per-user per-form** | ❌ Siapa punya link bisa submit | ✅ `form_access` table, PIC hanya lihat form yang di-grant |
| 3 | **Draft autosave per-form** di HP user | ❌ Session hilang kalau tab close | ✅ IndexedDB per form code |
| 4 | **Submit offline** dengan outbox queue | ❌ Butuh koneksi real-time | ✅ Antrean lokal, auto-drain saat online |
| 5 | **Tindak lanjut abnormal** (PJ, tenggat, akar masalah, tindakan) | ❌ Tidak ada struktur, pakai sheet bebas | ✅ `report_findings` tabel, status OPEN → PROSES → SELESAI, SLA tracking |
| 6 | **SLA tracking** 4 jam untuk review | ❌ Hitung manual di sheet | ✅ Chip merah otomatis lewat SLA |
| 7 | **Cetak laporan A4** dengan logo, TTD, ringkasan | ❌ Form tidak punya; Looker export PDF jelek | ✅ PrintReport custom: orientasi, kolom, TTD, header |
| 8 | **PWA install-able** ke home screen HP | ❌ Form bukan PWA | ✅ Manifest + SW, install-able iOS/Android |
| 9 | **Push dari admin ke PIC** (notifikasi) | ❌ Harus pakai email trigger GAS sendiri | ✅ `notifications` table + widget bell |
| 10 | **Role hierarchy** (PIC/SPV/ADMIN/MANAGER) | ❌ Flat, semua sama | ✅ 4 role, Guard di 30 route |
| 11 | **Signature pad** jari di laporan | ❌ Tidak bisa | ✅ Native canvas signature |
| 12 | **GPS auto-capture** lokasi laporan | 🟡 Perlu widget pihak ketiga | ✅ Built-in, satu tap |
| 13 | **Audit trail** siapa ubah apa | ❌ Tidak ada | ✅ `audit_logs` table |
| 14 | **Reject + fix flow** (user perbaiki & resubmit) | ❌ Tidak ada state | ✅ status REJECTED + edit → SUBMITTED lagi |
| 15 | **Rules engine** per-field (afkir ≤ qty dll) | 🟡 Script Apps manual | ✅ JSON Rules Engine, admin set di UI |
| 16 | **Template versioning** form berubah tanpa break laporan lama | ❌ Harus duplicate form | ✅ `template_versions` |
| 17 | **Form builder visual** tanpa coding | ✅ Google Form bisa | ✅ EDRA Admin Builder, plus dashboard hint |
| 18 | **Matrix widget karyawan × bulan** dengan hide NIK | 🟡 Pivot di Looker tapi ribet tiap ganti | ✅ Satu klik "Preset Monitoring Karyawan" |
| 19 | **Rekap otomatis via email** scheduled | 🟡 Apps Script manual bikin | ✅ `/spv/automation` CRUD UI + trigger GAS |
| 20 | **Satu hub semua dashboard** (template + Google Sheet) | ❌ Looker per-dashboard page | ✅ Dashboard Saya, toggle on/off per card |

## Yang EDRA bagi dengan Form + Looker (jadi tidak diklaim sebagai keunggulan)

- Input dengan jenis field: text, select, number, date, photo, dll
- Dashboard chart dari data terkumpul
- Export CSV dari data
- Share link dashboard (dengan role/public control)
- Free tier cukup untuk warehouse scale

## Kapan **pakai Google Form saja** cukup

Kalau kebutuhan:
- One-off survey (sekali kumpul, tidak ada follow-up)
- Tidak ada reviewer, cuma collect
- Tidak ada SLA, tidak ada approve/reject
- Dashboard cuma untuk dilihat, tidak dicetak formal
- Tidak butuh offline, tidak butuh install-able
- Tidak ada struktur role

Google Form lebih cepat. Pakai Form.

## Kapan **pakai Looker Studio saja** cukup

Kalau:
- Data sudah di Google Sheet / BigQuery
- Yang butuh cuma chart kompleks dengan drill-down
- Tidak ada input form (data sudah ada)
- User semua teknikal, tidak masalah belajar Looker

Looker Studio lebih kuat untuk analisa data. Pakai Looker.

## Kapan **pakai EDRA**

Kalau butuh **semua** yang di tabel atas, dalam satu sistem terintegrasi:
- Input laporan harian dari banyak PIC di lapangan (sering offline, sering di HP)
- Review berjenjang dengan SLA
- Tindak lanjut abnormal dengan accountability
- Cetak formal untuk approval manajemen
- Dashboard yang dicustom per user
- Rekap otomatis ke email stakeholder

Itu scope warehouse operations. Form + Looker tidak cover semua, dan
menyatukan mereka = bikin frankenstein dengan Apps Script yang maintain-
nya lebih berat daripada EDRA itu sendiri.

## Nilai nyata EDRA untuk PT Rucika (konteks user)

Dari apa yang sudah ter-identify di memory:

- **13 karyawan di warehouse** dengan 5 jenis laporan (muat, penyok, cuci, meter, lembur) × harian
- **Monitoring Individual Improvement + Safety Tag** (3 section per sheet) — dulu dicetak manual ke Excel, sekarang auto dari Google Sheet
- **WOLA & evidence PM lori/tangga** — perlu photo + accountability
- **Audit 5R internal** — perlu form terstruktur + cetak PDF per area
- **Request Barang + ERO** — perlu workflow SPV approve
- **Kontrol muat WMS vs QAD** — perlu rekonsiliasi harian

Semua ini dulu tersebar di Sheet + AppSheet + Form terpisah. EDRA
satukan di satu UI dengan role Foreman (user) sebagai ADMIN, PIC bagian
sebagai user, SPV + manager sebagai reviewer.

## Kesimpulan

**Form + Looker: tools.** EDRA: **sistem warehouse.** Tools bisa saling
subtitute (Looker vs Metabase vs Tableau). Sistem tidak — karena nilainya
di workflow yang diencode, bukan di fitur-nya sendiri.

Kalau user datang dan tanya "apa bedanya EDRA vs Form + Looker?",
jawaban paling jujur: *"Kalau cuma collect + lihat, sama. Kalau butuh
yang terjadi di antara 'collect' dan 'lihat' — review, SLA, tindak
lanjut, akses, offline, cetak, rekap otomatis — itu EDRA. Form + Looker
berhenti di dua ujung."*
