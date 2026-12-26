# Supabase

Config DB untuk EDRA. Data laporan tetap di Google Spreadsheet (lihat `../gas/`).

## Jalankan migrasi lokal

```bash
supabase start
supabase db reset
```

`db reset` menjalankan semua file di `migrations/` berurutan, lalu `seed/seed.sql`.

## Urutan migrasi

| File | Isi |
| --- | --- |
| `0001_init.sql` | Tabel, index, enum, trigger `updated_at` + audit |
| `0002_rls.sql` | Helper `is_admin/is_manager/is_spv/can_*` + policy RLS |
| `0003_rpc.sql` | RPC: `submit_report`, `review_report`, `activate_template`, `metrics_*` |

## Catatan RLS

- Admin bypass semua tabel.
- PIC melihat laporan miliknya atau yang `can_view(template)` di `form_access`.
- Review wajib `can_review(template)`; `REJECTED` wajib `reject_reason`.
- `report_findings` status `SELESAI` ditolak trigger kalau `akar_masalah`/`tindakan` kosong.
- `notifications` unik per `(user_id, dedupe_key)` supaya tidak dobel.

## Idempoten submit

`submit_report` cek `client_submission_id` dulu. Kirim ulang dari HP tidak membuat laporan ganda.
