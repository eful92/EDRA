# Panduan Build EDRA

**Enterprise Dynamic Reporting & Analytics System** — PT Wahana Duta Jaya Rucika

Live: https://eful92.github.io/EDRA/
Repo: https://github.com/eful92/EDRA
Supabase: project `dmxjqifzzrpnhrwcttxs` (ap-southeast-1)

## Status build

### ✓ Selesai

**Fondasi**
- Skema Supabase: 22 tabel + enums (role_t, status_t, finding_t, ot_status_t)
- RLS policies (helpers: is_admin, is_manager, is_spv, can_input, can_view, can_review)
- RPC: submit_report (idempoten), review_report, activate_template, metrics_muat/cuci/ot
- Seed: 2 warehouse, 5 menu_groups, 5 report_templates, 47 template_fields, 43 master_options, 20 master_items, 8 settings, 4 external_apps
- Trigger: audit log, updated_at, check_cuci_afkir, notify_insert
- Cron (manual run `installSweepsTrigger` di GAS editor): sweep_sla_review, sweep_abnormal_overdue, sweep_pic_belum_lapor

**Backend (Google Apps Script)**
- Router doPost: reports/templates/uploads/metrics/imports
- Fetch Supabase (service_role) + guard userToken
- Upload foto ke Drive, kompres, simpan URL
- Per-template Spreadsheet auto-create + append row

**Web (React 18 + Vite + TS, HashRouter)**
- Auth (Supabase Auth) + Guard per role (PIC/SPV/ADMIN/MANAGER)
- 21 route lengkap
- Code splitting 3 chunk (index 134KB, react 164KB, supabase 233KB)
- PWA manifest + favicon

**Modul PIC (mobile-first)**
- PicHome: menu grup dinamis + aplikasi lain + 5 laporan terbaru + link ke SPV mode
- PicForm: render field dinamis (text/textarea/number/date/time/month/select/radio/checkbox/photo/signature), opsi dari master, draft auto-save, validasi (min/max/custom afkir_lte_qty, keterangan ≠ CUKUP → abnormal wajib)
- PicLembur: kalkulator jam otomatis, kategori OT
- PicHistory: riwayat laporan + status

**Modul SPV**
- SpvDashboard: KPI realtime (hari ini vs kemarin, lewat SLA 4j, abnormal overdue, % disetujui), chart 7 hari, volume per template
- SpvMyDashboard: pilih kartu yang ditampilkan, layout 1/2/3 kolom, chart tren per periode (minggu/bulan/tahun), preferensi disimpan
- SpvMobile: inbox review mobile dengan filter (SLA/per template), bottom-sheet detail, catatan reject, KPI header
- ReportReview: approve/reject per template
- AbnormalFollowup: timeline temuan + PJ + tenggat + status (OPEN/PROSES/SELESAI), guard "SELESAI butuh akar+tindakan"
- PrintReport: kolom dinamis per template, periode kustom, orientasi A4, header/TTD custom, ringkasan statistik, print preview A4

**Analytics**
- DataChat: NLP rule-based ID (parse report/period/plant/metric/action/rankBy), action: count/compare/rank/trend/avg/recommend/analyze
- Compare: KPI per gudang, tabel head-to-head, tren per hari/minggu/bulan per gudang
- Notifications: inbox dengan filter kind + mark read

**Admin**
- AdminBuilder: form builder tanpa coding, field options editor (manual/link ke master), drag reorder ▲▼, pratinjau, validasi field_key, min/max untuk number, aktifkan versi (snapshot)
- AdminUsers: edit role + warehouse + akses form (can_input/can_view/can_review)
- AdminMaster: tabs items + options per kategori, bulk add via textarea, soft-delete via is_active
- AdminMenu: urutkan grup, nonaktifkan item
- AdminApps: CRUD aplikasi eksternal (muncul di PicHome)
- AdminAudit: query audit log filter action + search entity/id
- AdminSettings: parameter per warehouse (target_ot_pct, ambang_abnormal_pct, SLA, dst)
- AdminImport: CSV → preview → impor via GAS (idempoten via import_id + row)

**Deploy**
- GitHub Actions: build + deploy ke GitHub Pages pada push ke main
- Workflow web: typecheck + build
- Env Supabase baked ke .env.production (anon key aman karena RLS)

### ◻ Opsional — belum dikerjakan

- Realtime sinkron (Supabase Realtime → auto refresh dashboard)
- Push notification browser (Service Worker + Notification API)
- Export PDF server-side (saat ini pakai print browser; untuk watermark/batch perlu Puppeteer di GAS atau edge function)
- Tandatangan digital tersertifikasi (saat ini canvas signature)
- Offline queue dengan background sync (saat ini auto-save per form di localStorage)
- Multi-language (saat ini ID only)
- Dashboard drag-drop pakai react-grid-layout (saat ini pilih kartu + layout 1/2/3)

## Arsitektur

```
HP PIC / Laptop SPV
        │
        ▼
https://eful92.github.io/EDRA/   ← React SPA (HashRouter)
        │
        ├─── Supabase (REST + Auth + RLS)
        │        reports, templates, users, notifications, master, ...
        │
        └─── Google Apps Script (Web App)
                 ├─ submit report (idempoten)
                 ├─ review report
                 ├─ upload foto → Drive
                 ├─ activate template version
                 └─ append ke Spreadsheet per template
```

## Setup lokal (pengembang)

```bash
git clone https://github.com/eful92/EDRA
cd EDRA/web
npm install
cp .env.example .env.local   # isi 3 variabel: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GAS_URL
npm run dev
```

Build untuk Pages (otomatis di CI):

```bash
cd web && npm run build
# dist/* otomatis dideploy via .github/workflows/pages.yml
```

## Setup produksi (sudah terpasang)

1. **Supabase:** project ACTIVE_HEALTHY, 5 migrasi + seed sudah applied
2. **Admin user:** `saepulloh1021@gmail.com` role ADMIN di Plant LA
3. **GAS Web App:** deploy sebagai Anyone, set Script Properties SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
4. **GitHub Pages:** Source = GitHub Actions, auto-deploy dari `web/dist`

## Menambah template laporan baru

1. **Supabase SQL:** `insert into report_templates (code,name,group_name,tone) values ('inspeksi','Inspeksi Harian','LAPORAN','green');`
2. **EDRA Admin → Template & Form:** pilih template baru, klik + Tambah field, isi, Save, Aktifkan versi
3. Form langsung muncul di PicHome untuk user dengan akses

## Menambah master opsi

1. **EDRA Admin → Master Data → Options tab → pilih kategori**
2. Paste list di textarea (satu per baris) → Tambahkan
3. Opsi otomatis muncul di semua field select/radio/checkbox yang source-nya kategori tersebut
