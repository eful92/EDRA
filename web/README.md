# Web (React + Vite + TS)

Frontend untuk PIC HP, SPV desktop, dan Admin.

## Setup

```bash
cd web && npm install
cp .env.example .env.local
# isi VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, VITE_GAS_URL
npm run dev
```

## Scripts

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Vite dev server (port 5173) |
| `npm run build` | Production build ke `dist/` |
| `npm run typecheck` | Cek TypeScript tanpa build |

## Alur

- `main.tsx` — router + Auth guard per role
- `lib/auth.tsx` — Supabase Auth, profile loader
- `lib/supabase.ts` — klien Supabase (anon key)
- `lib/gas.ts` — klien Google Apps Script (`callGas(action, body, token)`)
- `lib/draft.ts` — simpan draft form di `localStorage`
- `pages/Login.tsx` — email + password
- `pages/PicHome.tsx` — daftar laporan + Aplikasi Eksternal per kategori
- `pages/PicForm.tsx` — form dinamis dari `template_fields`, draft otomatis, submit idempoten (client_submission_id)
- `pages/SpvDashboard.tsx` — kartu per template dengan jumlah total + menunggu
- `pages/ReportReview.tsx` — tab status + detail + Setujui/Tolak

## Catatan

- Submit laporan lewat GAS (bukan langsung Supabase) supaya Spreadsheet ikut terisi dan RPC `submit_report` tetap idempoten.
- Read dashboard dan list laporan langsung dari Supabase (lebih cepat, RLS tetap berlaku).
