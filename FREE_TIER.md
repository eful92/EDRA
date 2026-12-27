# EDRA — Free Tier Plan

Semua komponen EDRA bisa jalan **gratis selamanya** dengan free tier. Dokumen
ini explicit tentang batas layanan, perkiraan pemakaian warehouse, dan
workaround kalau hit limit. Tidak ada komponen berbayar yang di-require.

## Arsitektur (semua free)

```
[User browser]
   │
   ├─→ [GitHub Pages]              hosting static → gratis unlimited (public repo)
   │   https://eful92.github.io/EDRA/
   │
   ├─→ [Supabase free tier]        database + auth + RLS
   │   dmxjqifzzrpnhrwcttxs.supabase.co
   │
   ├─→ [Google Apps Script]        backend untuk GAS Web App (submit, review)
   │   script.google.com/macros/s/.../exec
   │
   ├─→ [Google Drive via GAS]      storage foto laporan
   │
   └─→ [Google Sheets via gviz]    sumber dashboard spreadsheet
       docs.google.com/spreadsheets/d/.../gviz/tq
```

## Batas per layanan vs. perkiraan pemakaian warehouse

### 1. GitHub Pages
| Limit | Pemakaian EDRA |
|---|---|
| Repo public | ✅ EDRA repo public |
| 100 GB bandwidth / bulan | Static assets ~500 KB gzipped, 100 user × 100 visit × 500 KB = **5 GB/bulan** → **5% dari limit** |
| 1 GB repo size | Current ~3 MB |
| 10 build / jam | Hanya saat push (jarang) |

**Verdict: aman seumur hidup untuk 100+ user warehouse.**

### 2. Supabase Free Tier
| Limit | Pemakaian EDRA |
|---|---|
| **500 MB database** | 1800 report/bulan × 2 KB = 3.6 MB → cukup untuk **~10 tahun data** |
| **5 GB bandwidth egress / bulan** | Dashboard view 10 SPV × 50 refresh × 100 KB (dengan qcache 5-10min) = **~50 MB/bulan** → **1% dari limit** |
| **50,000 MAU** | 100 user warehouse → **0.2% dari limit** |
| **500 MB file storage** | **0 — EDRA tidak pakai Supabase Storage.** Foto di Google Drive via GAS. |
| **Project pause setelah 7 hari no-activity** | Auto-restore saat first request. Set weekly wakeup kalau mau selalu ready: cron tiap Senin pagi → ping endpoint |
| **200 concurrent realtime** | Realtime belum di-enable, pakai polling 30s |
| **500K edge function invocation** | Edge Functions tidak dipakai |

**Verdict: free tier Supabase lebih dari cukup. Risk utama: project pause.**

### 3. Google Apps Script
| Limit | Pemakaian EDRA |
|---|---|
| **90 menit execution / hari** | Submit laporan ~500ms per call × 60/hari = **30 detik/hari** → **0.5% dari limit** |
| **20,000 URL fetch / hari** | ~200 call/hari → **1% dari limit** |
| **30 concurrent execution** | Max parallel 5-10 saat shift change |
| **50 MB response size** | Response EDRA < 100 KB |
| **Trigger: 20 total / project** | EDRA pakai 3 (sync, daily report, cleanup) |

**Verdict: aman. GAS di Rucika akun single-owner → consumer limit cukup.**

### 4. Google Sheets (gviz unauth)
| Limit | Pemakaian EDRA |
|---|---|
| **500 request / hari / project** (gviz) | 5 sheet dashboard × 10 SPV × 5 view/hari = 250 req/hari, dengan qcache 5min reduce ke **~60 req/hari** → **12% dari limit** |

**Verdict: aman. Qcache sudah 5 menit jadi 10 user share cache.**

### 5. Google Drive (untuk foto via GAS)
| Limit | Pemakaian EDRA |
|---|---|
| **15 GB free personal account** | 60 report/hari × 2 foto × ~100 KB (compressed 1280px JPEG 0.8) = **360 MB/bulan** → cukup **~40 bulan** |

**Verdict: aman 3+ tahun. Setelah itu arsip foto lama ke folder dan compress ulang.**

### 6. Browser / Client
| Resource | Budget |
|---|---|
| IndexedDB (drafts + outbox) | Unlimited practically; EDRA pakai < 10 MB |
| localStorage | 5-10 MB; EDRA pakai < 100 KB (preferences, dashboard config) |
| Service Worker cache | Unlimited practically; EDRA pakai ~5 MB total |

## Optimasi yang sudah di-apply untuk free tier

1. **qcache TTL agresif**:
   - `report_templates`: 10 menit (dari 60 detik)
   - `form_access`: 5 menit (dari 60 detik)
   - `sheet dashboard rows`: 5 menit
2. **IntersectionObserver lazy fetch** sheet dashboards — hanya fetch saat scroll
3. **Debounced search** 200ms di semua page dengan filter
4. **StatusBar polling** 30 detik + event-driven (dari 5 detik)
5. **Image lazy loading** di gallery foto
6. **Code splitting** per route via React.lazy — initial bundle 6.89 KB gz
7. **Image compression** sebelum upload: max 1280px, JPEG 0.8
8. **Service Worker** cache-first untuk app shell, stale-while-revalidate untuk API
9. **Offline outbox** — submit saat tanpa sinyal, auto-drain saat online

## Workaround kalau hit limit (worst case)

### Kalau Supabase pause (7 hari inactive)
- First request lambat (~5s), auto-restore.
- **Cegah**: setup cron harian via GAS yang ping Supabase REST endpoint.

### Kalau Supabase bandwidth hit limit
- Extend qcache TTL ke 30 menit untuk templates.
- Enable Supabase realtime subscribe (gratis in 200 concurrent limit) → reduce polling.
- Pindah foto thumbnail ke Google Drive (sudah di sana), expose public link dari GAS.

### Kalau Google Drive 15 GB penuh
- Resize existing photos: GAS script batch resize ke 800px JPEG 0.6.
- Archive foto > 1 tahun ke folder terpisah + compress ulang.
- Upgrade ke Google One 100 GB — Rp 26.900/bulan (opsional, tetap jauh di bawah hosting pro).

### Kalau GAS 90 menit execution hit
- Batch processing: alih-alih submit real-time, kumpulkan queue di client lalu bulk submit.
- Upgrade ke Workspace account → 6 jam/hari (Rp 85K/user/bulan, tapi tetap optional).

### Kalau gviz 500 req/hari hit
- Extend sheet dashboard qcache ke 15 menit.
- Pakai Google Sheets API dengan OAuth (unlimited untuk authed, lebih setup).

## Alternatif gratis untuk fitur "nice-to-have"

| Fitur | Opsi berbayar | Alternatif FREE |
|---|---|---|
| Error monitoring | Sentry (free 5K events/bulan) | Console log + webhook ke Discord/Slack channel (gratis) |
| Push notifications | Firebase Cloud Messaging ($$ di scale) | Web Push API native (gratis unlimited) |
| Analytics | Google Analytics 4 (free) | Plausible self-hosted di Hugging Face Spaces (gratis) |
| Form submit backup | Formspree ($$) | Pakai GAS yang ada, backup ke sheet mirror |
| File sharing | Dropbox Business ($$) | Google Drive via GAS sudah di-use |
| Email transactional | SendGrid, Mailgun ($$) | GAS `MailApp.sendEmail()` (100 recipients/day consumer, 1500 workspace) |

## Status komponen EDRA saat ini

- ✅ **Backend database**: Supabase free (project ID `dmxjqifzzrpnhrwcttxs`)
- ✅ **Hosting**: GitHub Pages (`eful92/EDRA`)
- ✅ **Backend GAS**: Google Apps Script Web App
- ✅ **Storage foto**: Google Drive via GAS
- ✅ **Dashboard source**: Google Sheets via gviz
- ✅ **Memory**: `qcache` in-memory (zero infra)
- ✅ **Offline queue**: IndexedDB native (zero infra)

**Nothing paid required. Full free tier siap jalan.**

## Monitoring free-tier usage

Supabase Dashboard → Settings → Billing → Usage: cek bandwidth/database/MAU.
GAS → Execution dashboard: cek runtime harian.
Google Drive → Storage: cek sisa 15 GB.

Set reminder bulanan untuk cek ketiganya. Kalau trending ke 60% limit, apply
workaround sebelum hit.
