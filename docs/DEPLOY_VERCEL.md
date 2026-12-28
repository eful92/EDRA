# Deploy EDRA ke Vercel

Vercel punya CDN edge global, custom domain gratis, dan preview per-commit. GitHub Pages tetap berjalan paralel (tidak dimatikan).

## Pilihan A — Import dari Dashboard (Paling cepat, recommended)

### 1. Login Vercel

Buka https://vercel.com dan login pakai akun **GitHub `eful92`**. Kalau belum punya Vercel account, sign-up free gratis.

### 2. Import repo

- Klik tombol **"Add New…" → "Project"**
- Di daftar GitHub repositories, cari `eful92/EDRA` → klik **"Import"**
- Kalau tidak muncul, klik **"Adjust GitHub App Permissions"** → authorize Vercel akses repo EDRA

### 3. Configure Project

Vercel otomatis deteksi Vite framework. Verifikasi:

| Field | Value |
|---|---|
| **Framework Preset** | Vite |
| **Root Directory** | `web` ← PENTING, bukan root repo |
| **Build Command** | `npm run build` (default) |
| **Output Directory** | `dist` (default) |
| **Install Command** | `npm ci` |

### 4. Environment Variables

Tambah dari `.env.example`. Minimal yang perlu:

```
VITE_SUPABASE_URL = https://dmxjqifzzrpnhrwcttxs.supabase.co
VITE_SUPABASE_ANON_KEY = <publishable key dari Supabase dashboard>
VITE_GAS_URL = <URL GAS web app jika pakai automation>
```

Ambil publishable key di https://supabase.com/dashboard/project/dmxjqifzzrpnhrwcttxs/settings/api-keys

**JANGAN taruh service_role key**. Hanya anon/publishable.

### 5. Deploy

Klik **"Deploy"**. Build pertama 1-2 menit. Setelah selesai, Vercel kasih URL:

```
https://edra-<random>.vercel.app
```

### 6. (Opsional) Custom Domain

Kalau mau `edra.rucika.com` atau subdomain lain:
- Vercel Project → **Settings → Domains** → Add
- Ikuti instruksi DNS record

## Pilihan B — Via CLI

Kalau kamu familiar terminal:

```bash
cd web
npx vercel login       # buka browser untuk auth
npx vercel link        # link folder ini ke project Vercel
npx vercel --prod      # deploy production
```

## Auto-deploy per Git push

Begitu Vercel terhubung ke repo, **tiap push ke `main` auto-deploy** production. Pull request → preview deployment otomatis dengan URL unik.

GitHub Actions `pages.yml` tetap jalan untuk GitHub Pages. Dua platform live sekaligus (redundansi).

## Troubleshooting

### Build failed "Cannot find module"
Pastikan **Root Directory = `web`** di Vercel settings. Default Vercel pakai repo root.

### Deployed site blank / 404
Cek env var `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` tersisi. Deployment yang build-nya sukses tapi runtime blank biasanya karena env var kosong.

### Service Worker tidak jalan
`web/public/sw.js` sudah dynamic scope, tidak hardcode `/EDRA/`. Harusnya jalan di semua domain.

### CORS error ke Supabase
Supabase whitelist domain di dashboard: **Project → Authentication → URL Configuration → Site URL + Redirect URLs**. Tambah URL Vercel kamu (`https://edra-xxx.vercel.app`) sebagai allowed.

## Rollback

Vercel simpan semua deployment. Rollback cepat:
- **Deployments** tab → cari versi sebelumnya → **"Promote to Production"**

## Cost

Vercel Hobby plan (gratis): 100 GB bandwidth/bulan, unlimited deploys. EDRA ukuran kecil dengan 50 PIC — jauh di bawah limit free tier.
