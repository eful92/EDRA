# EDRA — Enterprise Dynamic Reporting & Analytics

Sistem pelaporan warehouse yang dinamis untuk PT Wahana Duta Jaya Rucika.

> Status: fondasi sedang dibangun. Lihat [Panduan Build](https://claude.ai/artifact/EJuFEuABaKxas7tceCD7bb) untuk roadmap, logika bisnis, skema database, dan definition of done.

## Struktur project (akan diisi bertahap)

```
.
├── web/            React + Vite + TypeScript (PIC HP, SPV desktop, Admin)
├── gas/            Google Apps Script (backend, router, auto-create Spreadsheet)
├── supabase/       Migrasi SQL + seed (config DB, RLS, audit, auth)
├── docs/           Dokumen build, SOP, diagram arsitektur
└── scripts/        Utilitas lokal (dev, deploy, backup)
```

## Peran & akses

| Role | Lihat | Tulis |
| --- | --- | --- |
| PIC | Form input, histori sendiri, aplikasi eksternal yang diizinkan | Submit laporan, draft, kirim ulang |
| SPV | Semua laporan di gudangnya, dashboard, tindak lanjut abnormal | Approve/reject, tindak lanjut, Simpan view |
| ADMIN | Semua di atas + Form Builder, Menu, User & Akses, Master Data, Aplikasi Eksternal, Audit Trail, Pengaturan | Semua config |
| MANAGER | Ringkasan silang gudang (Perbandingan), Dashboard, Data Chat | Review level 2 bila diaktifkan |

## Modul laporan bawaan

- **Kesesuaian Muat** (CHECKER · F-WLA-13)
- **Pipa Penyok** (CHECKER)
- **Cuci Pipa** (PK NCUP · F-WLA-12)
- **Meteran Air** (PK NCUP)
- **Lemburan** (OPERASIONAL · target TJKN ≥ 8%)

Form baru bisa ditambah lewat Form Builder tanpa coding; Spreadsheet, menu PIC, laporan, dan dashboard terbuat otomatis.

## Arsitektur (ringkas)

- **Config DB:** Supabase (PostgreSQL + Auth + RLS)
- **Data laporan:** Google Spreadsheet per template (otomatis dibuat GAS)
- **Foto:** Google Drive (dengan thumbnail)
- **Backend:** Google Apps Script sebagai Web App (router doPost/doGet)
- **Frontend:** React + Vite + TypeScript, deploy ke Vercel/Netlify

## Catatan keamanan

- Jangan commit token, secret, atau `.env`. Pakai `.env.local` (gitignored).
- Service-role Supabase hanya di GAS/server, tidak di frontend.
- RLS wajib untuk setiap tabel baru.

