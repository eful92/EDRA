# EDRA — Vision & Direction

**Enterprise Dynamic Report & Analytics** — platform operasional warehouse
yang integrasikan input laporan, review workflow, intelligence insight,
dan automation dalam satu sistem terpadu.

## Mission

Memberi warehouse operator dan manajemen **satu platform** untuk semua
alur operasi harian — dari PIC submit laporan di HP sampai eksekutif
baca briefing otomatis — tanpa biaya infrastruktur dan tanpa vendor
lock-in.

## Vision (3 tahun)

EDRA jadi standar operasi warehouse di PT Rucika dan bisa diadopsi
warehouse lain dengan kebutuhan serupa, mempertahankan prinsip
**free-tier only**, **self-hostable**, dan **spreadsheet-first**
(spreadsheet tetap jadi source of truth untuk continuity jangka
panjang).

### Horizon

**Tahun 1 — 2026-2027 (GO-LIVE)**
- Deploy production untuk Warehouse Pipa LA Plant
- 100% form warehouse (muat, penyok, cuci, meter, lembur, WOLA, 5R, IDP, Safety Tag) ter-digitalisasi
- Semua report harian tercatat, reviewed, dan auto-rekap ke manajemen

**Tahun 2 — 2027-2028 (SCALE)**
- Expand ke Plant Cibitung (665 SKU fitting)
- Multi-warehouse support dengan cross-plant comparison
- Integrasi dengan WMS existing (data pull via API)
- Predictive maintenance dengan histori 1 tahun
- Mobile-first PWA dengan offline-first + sync robust

**Tahun 3 — 2028-2029 (PLATFORM)**
- Multi-tenant (bisa dipakai perusahaan lain yang sejenis)
- Marketplace template form industri warehouse
- Integration ecosystem (ERP connectors, BI tools)
- AI insight (opsional, tetap optional/off by default)

## Core Principles (non-negotiable)

### 1. Free-tier only
Tidak ada komponen berbayar yang di-require. Supabase free, GitHub Pages
free, Google Apps Script free, Drive 15 GB free. Lihat `FREE_TIER.md`
untuk audit per layanan.

Alasan: warehouse operasional tidak boleh tergantung vendor fee yang
bisa naik atau subscription yang bisa hilang.

### 2. Spreadsheet-first
Setiap template form **auto-link ke Google Spreadsheet** sebagai source
of truth. Kalau EDRA mati 10 tahun lagi, data tetap ada di Sheet dan
bisa dibaca dengan tool apapun.

Alasan: hindari lock-in. Sheet = portable, universal, backup-able.

### 3. Workflow-first, bukan report-first
EDRA bukan Google Form (collect saja) atau Looker (visualize saja).
EDRA integrate: collect → review → approve/reject → tindak lanjut →
rekap otomatis → cetak formal → monitor quality → forecast tren.

Alasan: warehouse operation butuh accountability end-to-end, bukan
cuma data terkumpul.

### 4. Mobile-first PWA
PIC lapangan pakai HP, sering offline, sering di bawah matahari.
UI prioritaskan: touch target besar, offline draft, outbox queue,
install-able PWA, battery-friendly polling.

Alasan: desktop web yang dipaksakan ke HP = PIC enggan pakai →
sistem gagal, data kembali ke kertas.

### 5. Role-based + privacy by default
RLS enforcement di database level, bukan client-side check. Hide
sensitive columns (NIK, gaji) di UI tanpa hapus di source. Audit
trail siapa ubah apa.

Alasan: perusahaan pakai sistem = data karyawan terekspos. Privacy
default = trust.

### 6. Intelligence tanpa AI mandatory
Rule-based analytics (linear regression, Pearson, IQR, rules engine)
yang reproducible, interpretable, dan free. AI/LLM boleh ditambah
nanti tapi harus optional dan toggleable off.

Alasan: AI = cost + unpredictable. Operation warehouse butuh
determinisme — angka yang sama harus kasih insight sama.

### 7. Scalable zero-infrastructure
Tambah user, tambah template, tambah dashboard — tidak butuh resize
server, tidak butuh DBA, tidak butuh DevOps. Semua auto-scale di
layer Supabase + GitHub Pages + Drive.

Alasan: warehouse foreman tidak punya tim IT untuk maintenance.

## Non-Goals (yang EDRA tidak akan jadi)

- **Bukan ERP** — tidak handle inventory stock keeping, PO, GR, billing. Tetap di SAP/QAD.
- **Bukan HRIS** — tidak handle payroll, cuti, attendance. Tetap di sistem HR perusahaan.
- **Bukan CRM** — tidak handle customer/vendor. Tetap di sistem sales.
- **Bukan BI platform umum** — fokus warehouse operations, bukan analytics bisnis end-to-end.
- **Bukan chat/collaboration tool** — Slack/WA/email tetap primary channel komunikasi.
- **Bukan real-time dashboard pabrik** — latency menit, bukan detik. OEE monitoring pakai tool khusus.

Scope dijaga ketat biar EDRA stay fokus, reliable, dan maintainable.

## User Persona

### PIC Lapangan (primary user, ~10-20 orang/warehouse)
- Juru muat, checker, juru lokasi, penerimaan
- Device: HP personal (Android mid-range)
- Konteks: sibuk, kadang offline, pakai app saat shift
- Butuh: form cepat, draft offline, submit mudah
- EDRA kasih: Mobile-first form, draft IndexedDB, outbox queue, PWA install

### SPV / Supervisor (secondary user, 2-5 orang/warehouse)
- Review laporan PIC, follow-up abnormal
- Device: laptop di kantor + HP untuk mobile review
- Konteks: seharian multi-tasking, butuh prioritas jelas
- Butuh: SLA tracking, bulk approve, drill-down detail
- EDRA kasih: Review per-template, Mobile Review, Tindak Lanjut, Executive Center

### Manager / Senior Management (periodic user, 1-3 orang)
- Weekly meeting, keputusan strategis
- Device: laptop, screenshot untuk presentasi
- Konteks: butuh high-level insight, tidak mau dig data
- Butuh: trend, forecast, anomali, briefing siap presentasi
- EDRA kasih: Executive Center, Management Briefing, Predictive, email digest

### Admin (1 orang biasanya = user Saepulloh)
- Setup form, atur akses, maintain template
- Device: laptop
- Konteks: expert user, paham spreadsheet, paham admin console
- Butuh: full control, visual builder, import/export
- EDRA kasih: Admin Builder, Konfigurasi Otomatis, Import, Audit, Integrations

## Success Metrics (6 bulan post go-live)

**Adoption:**
- ≥ 80% laporan harian via EDRA (bukan kertas/Sheet manual)
- ≥ 90% PIC install PWA ke HP
- Active user rate ≥ 70% per minggu

**Workflow efficiency:**
- SLA review < 24 jam untuk 90% laporan
- Time-to-insight manajemen: dari weekly manual rekap (2 jam) → auto-email (0 menit)
- Reject rate turun 30% setelah 3 bulan (training triggered by DQ monitoring)

**Data quality:**
- DQ Score rata-rata ≥ 85
- Completeness ≥ 95% (field wajib terisi)
- Timeliness: ≤ 5% laporan telat submit (> 3 hari)

**Cost:**
- Infrastructure cost: **Rp 0/bulan** (free tier)
- Vendor subscription: **Rp 0** (no license)
- Training cost: 1 session 2 jam per warehouse (one-time)

## Roadmap Detail

### Phase 1 — Core Platform ✅ COMPLETED (Des 2026)
- Form builder dinamis dengan 10+ field type
- Submit workflow dengan draft + outbox
- Review workflow dengan reject + reason
- Tindak lanjut abnormal dengan PJ + tenggat
- Dashboard SPV dengan auto-generate widget
- PWA + offline + install
- Role-based access control (RLS)
- Audit trail
- Print formal A4 dengan TTD
- 37 halaman lengkap

### Phase 2 — Intelligence Layer ✅ COMPLETED (Des 2026)
- Executive Command Center
- Automated Management Briefing
- Data Quality Monitoring
- Performance PIC leaderboard
- Predictive Performance (linear forecasting)
- Cross-Report Intelligence (correlation matrix)
- Rekap Otomatis (scheduled email)
- Dashboard dari Google Sheet dengan matrix widget

### Phase 3 — Integration Hub 🚧 IN PROGRESS
- Google Drive OAuth untuk foto (ganti GAS-only)
- Google Calendar untuk event reminder
- Webhook generic (Slack/Discord/Telegram)
- WhatsApp Business API (opsional)
- SMTP custom override
- Public read-only share link per dashboard

### Phase 4 — Multi-Plant (Q2 2027)
- Multi-warehouse selector di Shell
- Cross-plant comparison dashboard
- Plant-specific template inheritance
- Regional roll-up untuk HO

### Phase 5 — WMS Integration (Q3 2027)
- QAD API pull untuk stock movement
- WMS login via Playwright headless
- Reconciliation widget auto-compute selisih
- Alert kalau mismatch > threshold

### Phase 6 — Marketplace (Q1 2028)
- Template form library dari industri serupa
- Community contribution via PR
- 1-click install template ke warehouse user

## Keputusan Teknis yang Sudah Ditetapkan (tidak akan berubah)

| Decision | Alasan |
|---|---|
| React + Vite + TypeScript | Industry standard, longevity tinggi, dokumentasi melimpah |
| Supabase (Postgres + Auth + RLS) | Free tier generous, open-source, portable kalau pindah |
| Google Apps Script backend | Free, auto-scale, integrate native dengan Sheets+Drive+Gmail |
| HashRouter | Compat dengan GitHub Pages SPA tanpa server config |
| Service Worker + PWA | Offline-first, install-able, zero vendor |
| Tabel spreadsheet per-template | Portability + backup + non-developer accessible |

## Keputusan yang Reversible (bisa ganti kalau butuh)

- GitHub Pages → bisa pindah ke Vercel/Netlify free kalau GitHub limit hit
- Supabase → bisa pindah ke self-hosted Postgres + GoTrue + PostgREST (paths sama)
- GAS backend → bisa pindah ke Cloudflare Workers free atau Supabase Edge Functions
- qcache in-memory → bisa upgrade ke SWR library
- Rule-based analytics → bisa tambah AI layer opsional nanti

## Kontribusi & Governance

- **Owner**: Saepulloh (Foreman Warehouse PT Wahana Duta Jaya Rucika)
- **License**: proprietary untuk saat ini, potensi MIT setelah adopsi stabil
- **Issue tracking**: GitHub Issues
- **Changelog**: lihat `WHY_EDRA.md` untuk value prop vs tools lain

## FAQ

**Q: Kenapa tidak pakai AppSheet / Glide / Softr?**
A: Berbayar untuk scale. Lock-in ke platform. Tidak customizable deep.

**Q: Kenapa tidak pakai Microsoft Power Apps?**
A: Rucika pakai Google Workspace, bukan M365. Lock-in ke ekosistem.

**Q: Kenapa tidak native Android/iOS app?**
A: Butuh maintain 2 codebase, butuh Play Store/App Store review. PWA sudah
cukup untuk offline + push + install.

**Q: Bagaimana kalau Supabase shutdown free tier?**
A: Self-host Postgres + GoTrue + PostgREST (semua open-source, same API).
Migration script sudah portable.

**Q: Kapan EDRA bisa di-adopt perusahaan lain?**
A: Setelah Phase 4 (multi-plant) stabil. Saat ini still fokus 1 warehouse.
