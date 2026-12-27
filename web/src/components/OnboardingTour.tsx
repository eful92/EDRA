import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Icon } from './Icon';

type Step = { title: string; body: string; cta?: { label: string; go: string }; icon: (p: { size?: number; color?: string }) => JSX.Element };

const TOURS: Record<string, Step[]> = {
  PIC: [
    { icon: Icon.List,     title: 'Selamat datang di EDRA!',           body: 'Tempat satu-satunya kamu input semua laporan harian. Tidak perlu lagi WA grup atau Excel bercabang.' },
    { icon: Icon.Plus,     title: 'Ketuk "Isi Laporan" di beranda',    body: 'Semua template laporan muncul di beranda. Ketuk salah satu untuk mulai isi — tidak perlu login ulang.' },
    { icon: Icon.FileText, title: 'Riwayat tersimpan otomatis',         body: 'Semua laporan kamu tercatat di menu Riwayat. Status approve/reject + revisi dari SPV muncul di sana.',       cta: { label: 'Lihat Riwayat', go: '/pic/history' } },
    { icon: Icon.Zap,      title: 'Offline tetap jalan',                body: 'Kalau sinyal mati, laporan tetap bisa diisi. Begitu online, otomatis terkirim. Tidak ada data hilang.' },
    { icon: Icon.Search,   title: 'Tekan Ctrl+K kapan saja',            body: 'Shortcut cepat untuk cari menu atau jump ke halaman mana pun. Power user hack!' },
  ],
  SPV: [
    { icon: Icon.ChartBar,   title: 'Dashboard SPV',                    body: 'KPI real-time dari semua laporan masuk. Filter per template, PIC, periode.',                          cta: { label: 'Buka Dashboard', go: '/spv' } },
    { icon: Icon.ChartLine,  title: 'Executive Command Center',         body: 'Top-level view untuk manager: alert zone, PoP delta, insights 8 teratas, quick actions.',             cta: { label: 'Lihat Executive', go: '/spv/executive' } },
    { icon: Icon.FileText,   title: 'Briefing Harian otomatis',         body: 'Siap A4-print untuk meeting pagi. Copy Markdown atau share WA 1 klik.',                                cta: { label: 'Buka Briefing', go: '/spv/briefing' } },
    { icon: Icon.ChartLine,  title: 'Predictive Performance',           body: 'Forecast volume + list PIC at-risk pakai regresi linier + R². Tanpa AI/LLM.',                           cta: { label: 'Prediksi', go: '/spv/predictive' } },
    { icon: Icon.Timer,      title: 'Automation: rekap otomatis email', body: 'Set jadwal rekap harian/mingguan/bulanan, kirim ke manager tanpa buka EDRA.',                           cta: { label: 'Set Automation', go: '/spv/automation' } },
    { icon: Icon.Search,     title: 'Ctrl+K shortcut',                  body: 'Jump cepat ke halaman apa pun, ganti tema, cari laporan terbaru.' },
  ],
  ADMIN: [
    { icon: Icon.List,       title: 'Builder: form baru dalam menit',   body: 'Drag-drop field builder ala Google Form. Template auto-generate dashboard + sheet + menu PIC.',        cta: { label: 'Buka Builder', go: '/admin/menu' } },
    { icon: Icon.Users,      title: 'User & Access',                    body: 'Atur siapa bisa lihat/isi template mana. Role: PIC / SPV / ADMIN. RBAC per template.',                  cta: { label: 'Kelola User', go: '/admin/users' } },
    { icon: Icon.Boxes,      title: 'Master Data: 2 mode storage',      body: 'Opsi dropdown bisa dari Supabase (CRUD di EDRA) atau Google Sheet (auto-sync, zero maintenance).',     cta: { label: 'Buka Master', go: '/admin/master' } },
    { icon: Icon.Zap,        title: 'Integrasi API',                    body: 'Hubungkan Google Drive, Calendar, Webhook, WhatsApp. 8 kind integrasi preset.',                       cta: { label: 'Integrasi', go: '/admin/integrations' } },
    { icon: Icon.Shield,     title: 'Health Dashboard',                 body: 'Monitor DB latency, GAS uptime, error rate, free-tier quota real-time.',                               cta: { label: 'System Health', go: '/admin/health' } },
    { icon: Icon.Download,   title: 'Backup & Restore config',          body: 'Export seluruh konfigurasi EDRA jadi 1 JSON. Restore ke env baru atau rollback cepat.',                cta: { label: 'Backup', go: '/admin/backup' } },
    { icon: Icon.FileText,   title: 'Audit Log',                        body: 'Compliance ready — siapa edit apa kapan, immutable. Export CSV untuk ISO/GMP audit.',                  cta: { label: 'Audit Log', go: '/admin/audit' } },
  ],
};

const KEY = 'edra:tour:done';

export default function OnboardingTour() {
  const { profile } = useAuth();
  const nv = useNavigate();
  const [step, setStep] = useState(0);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!profile?.role) return;
    try {
      const done = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (!done[profile.role]) {
        // Delay 800ms biar page settle dulu
        setTimeout(() => setShow(true), 800);
      }
    } catch { /* noop */ }
  }, [profile?.role]);

  if (!show || !profile?.role) return null;
  const steps = TOURS[profile.role] || TOURS.PIC;
  const total = steps.length;
  const cur = steps[step];
  const Icn = cur.icon;

  function finish() {
    try {
      const done = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (profile?.role) done[profile.role] = new Date().toISOString();
      localStorage.setItem(KEY, JSON.stringify(done));
    } catch { /* noop */ }
    setShow(false);
  }

  function next() {
    if (step < total - 1) setStep(step + 1);
    else finish();
  }

  function act() {
    if (cur.cta) {
      finish();
      nv(cur.cta.go);
    } else {
      next();
    }
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.6)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, backdropFilter: 'blur(4px)' }}>
      <div style={{ width: '100%', maxWidth: 440, background: 'var(--surface)', borderRadius: 'var(--r-lg)', border: 'var(--border)', boxShadow: 'var(--shadow-dropdown)', overflow: 'hidden' }}>
        {/* Progress bar */}
        <div style={{ height: 3, background: 'var(--gray-100)' }}>
          <div style={{ height: '100%', background: 'var(--accent)', width: ((step + 1) / total * 100) + '%', transition: 'width .3s ease' }} />
        </div>

        {/* Body */}
        <div style={{ padding: '24px 24px 20px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <span style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              Tour {step + 1} dari {total} · {profile.role}
            </span>
            <button type="button" onClick={finish} style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', fontSize: 11, textDecoration: 'underline' }}>
              Skip
            </button>
          </div>

          <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start', marginBottom: 14 }}>
            <span style={{ width: 44, height: 44, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <Icn size={22} color="currentColor" />
            </span>
            <div>
              <h2 style={{ margin: 0, fontSize: 18, color: 'var(--gray-900)' }}>{cur.title}</h2>
              <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--gray-700)', lineHeight: 1.5 }}>{cur.body}</p>
            </div>
          </div>

          {/* Step dots */}
          <div style={{ display: 'flex', justifyContent: 'center', gap: 4, marginBottom: 16 }}>
            {steps.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setStep(i)}
                style={{ width: i === step ? 20 : 6, height: 6, borderRadius: 999, background: i === step ? 'var(--accent)' : i < step ? 'var(--accent-soft)' : 'var(--gray-200)', border: 0, cursor: 'pointer', transition: 'all .2s' }}
                aria-label={'Step ' + (i + 1)}
              />
            ))}
          </div>

          {/* Actions */}
          <div style={{ display: 'flex', gap: 6 }}>
            {step > 0 && <button type="button" onClick={() => setStep(step - 1)} className="btn" style={{ height: 36 }}>Kembali</button>}
            {cur.cta && (
              <button type="button" onClick={next} className="btn" style={{ height: 36, flex: 1 }}>
                Lewati
              </button>
            )}
            <button type="button" onClick={act} className="btn btn-primary" style={{ height: 36, flex: cur.cta ? 2 : 1 }}>
              {cur.cta ? <>{cur.cta.label} <Icon.ArrowRight size={13} color="#fff" /></> : step === total - 1 ? 'Selesai' : <>Lanjut <Icon.ArrowRight size={13} color="#fff" /></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
