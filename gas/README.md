# Google Apps Script (GAS)

Backend ringan untuk EDRA. Tugas utama:

1. Terima submit laporan dari web (`doPost`), tulis ke Google Spreadsheet milik template.
2. Auto-create Spreadsheet saat template diaktifkan.
3. Upload foto base64 ke Drive, simpan URL.
4. Baca balik untuk dashboard (`doGet` + aksi `list`, `summary`, `metrics`).

## Setup

```bash
npm i -g @google/clasp
clasp login
cd gas && clasp create --title "EDRA Backend" --type standalone --rootDir .
clasp push
```

Isi Script Properties di Apps Script:
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (hanya di sini, tidak di frontend)
- `SUPABASE_SERVICE_KEY` (alias untuk scheduled_reports.gs — isi nilai sama dengan SERVICE_ROLE_KEY)
- `DRIVE_FOLDER_ROOT_ID`

## Scheduled Reports (Automated Reporting)

`scheduled_reports.gs` berisi `runScheduledReports()` yang mengeksekusi
jadwal email rekap yang dibuat user via UI `/spv/automation`.

**Setup trigger satu kali:**

1. Buka GAS editor → Triggers (icon jam di kiri)
2. Add Trigger:
   - Function: `runScheduledReports`
   - Deployment: Head
   - Event source: Time-driven
   - Type: Minutes timer → Every 5 minutes
3. Save → authorize sekali (butuh scope `MailApp.sendEmail` + `UrlFetchApp`)

Setelah itu setiap 5 menit script poll Supabase, lihat jadwal mana yang
match hour+minute+hari/tanggal, generate HTML + kirim via MailApp.

**Test manual tanpa tunggu trigger:**
- `runScheduledReports()` — process semua yang due sekarang
- `runScheduledReport('<schedule-uuid>')` — force run 1 jadwal spesifik

**Batas free tier yang relevan:**
- MailApp: 100 recipients/day (consumer), 1500/day (Workspace)
- GAS execution: 90 min/day (consumer), 6 jam (Workspace)

Log eksekusi tersimpan di table `scheduled_report_runs` + ditampilkan
inline per card di UI Automation.

## Deploy

```bash
clasp deploy --description "v1"
```

URL Web App masuk ke `web/.env.local` sebagai `VITE_GAS_URL`.

## Struktur

| File | Isi |
| --- | --- |
| `Code.gs` | Router `doPost`/`doGet` |
| `reports.gs` | `createDraft`, `submit`, `list`, `get`, `review` |
| `templates.gs` | `activate` (buat Spreadsheet, catat ID di Supabase) |
| `uploads.gs` | Upload foto base64 ke Drive |
| `config.gs` | Supabase REST client (fetchSupabase) |
| `util.gs` | Util: toCamel, chunk, log |
