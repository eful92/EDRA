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
- `DRIVE_FOLDER_ROOT_ID`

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
