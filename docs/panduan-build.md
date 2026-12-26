# Panduan Build (singkat)

Versi lengkap: [Panduan Build claude.ai](https://claude.ai/artifact/EJuFEuABaKxas7tceCD7bb).

## Urutan selesai sejauh ini

- [x] Fondasi: skema Supabase (22 tabel), RLS, RPC, seed, trigger audit + updated_at
- [x] GAS skeleton: router + reports + templates + uploads + metrics
- [x] Web skeleton: router + Auth + 5 halaman inti (Login, PicHome, PicForm, SpvDashboard, ReportReview)
- [x] CI: typecheck + build web pada push ke main
- [ ] Form Penyok, Cuci, Meter, Lembur (field dinamis sudah jalan; tinggal seed `template_fields` + validasi khusus per modul)
- [ ] Upload foto end-to-end (sudah ada di GAS; perlu komponen `<PhotoInput>` di web)
- [ ] Dashboard Saya dengan chart per periode (minggu/bulan/tahun)
- [ ] Tindak Lanjut Abnormal (tabel + RLS sudah; perlu halaman)
- [ ] Laporan Cetak A4 (tabel `report_print_templates` sudah; perlu renderer)
- [ ] Data Intelligence Chat (parser ID + RPC `metrics_*` + rule output)
- [ ] Admin: Form Builder, Menu & Grup, User & Akses, Master Data, Aplikasi Eksternal, Audit Trail, Pengaturan
- [ ] SPV Mobile
- [ ] Impor Data historis
- [ ] Perbandingan antar gudang

## Setup lokal

```bash
git clone https://github.com/eful92/EDRA
cd EDRA

supabase start
supabase db reset

cd gas && clasp push
cd ../web && npm install
cp .env.example .env.local   # isi 3 variabel
npm run dev
```
