# Arsitektur EDRA

```
┌──────────────┐    Supabase Auth     ┌──────────────┐
│  Web (React) │ ───────────────────▶ │   Supabase   │
│  Vite + TS   │ ◀─── Config + Query  │  PostgreSQL  │
└──────┬───────┘                      │  RLS + RPC   │
       │                              └──────┬───────┘
       │  POST + userToken                   │
       ▼                                     │
┌──────────────┐    call RPC + REST          │
│ Apps Script  │ ◀───────────────────────────┘
│ (doPost/Get) │                             
│  web app     │ ───▶ Spreadsheet per template (auto-create)
└──────────────┘ ───▶ Drive (foto)
```

## Alur Muat (end-to-end)

1. PIC buka `/pic/form/muat` → `template_fields` dimuat dari Supabase.
2. PIC isi; `draft` tersimpan di `localStorage` otomatis.
3. PIC tekan Kirim → `web/lib/gas.ts::callGas('reports.submit', ...)` dengan `clientSubmissionId` (UUID).
4. GAS `reports.submit` → `rpc('submit_report')` di Supabase.
   - RPC cek `can_input`, `client_submission_id` (idempoten), buat nomor `MUAT-NNNN`, insert ke `reports` status SUBMITTED.
5. GAS `appendToSpreadsheet` → tambah baris di Spreadsheet template.
6. GAS `savePhotos` (jika ada) → upload foto ke Drive + insert `report_photos`.
7. SPV buka `/spv/review/muat` → list dari `reports` (RLS via `can_view`).
8. SPV Setujui/Tolak → `callGas('reports.review', ...)` → `rpc('review_report')`.

## Idempoten dan offline

- `clientSubmissionId` UUID per percobaan kirim.
- Kirim ulang dari HP (sinyal jelek) tidak bikin baris ganda karena `client_submission_id` unique di `reports`.
- Draft di `localStorage` bertahan reload; isi berikutnya overwrite draft lama.

## Role dan hak akses

- Semua akses laporan lewat RLS + `form_access(user_id, template_code, can_input, can_view, can_review)`.
- Admin bypass semua.
- SPV/MANAGER bisa review dan lihat tanpa entry di `form_access` (via `is_spv()`/`is_manager()`).

## Form baru tanpa coding

1. Admin buat Template di Supabase lewat UI builder (atau SQL langsung).
2. Admin tekan "Aktifkan form" → `callGas('templates.activate')` → GAS:
   - Buat Spreadsheet baru EDRA_<CODE>_<YEAR>.
   - Catat `spreadsheet_id` di `report_templates`.
   - `rpc('activate_template')` catat snapshot di `template_versions`.
3. `PicHome` dan `SpvDashboard` otomatis menampilkan karena query `report_templates WHERE is_active`.
