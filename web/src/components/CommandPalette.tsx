import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Icon } from './Icon';
import { setTheme } from '../lib/theme';

type Cmd = {
  id: string;
  label: string;
  hint?: string;
  group: string;
  icon: (p: { size?: number; color?: string }) => JSX.Element;
  role?: 'PIC' | 'SPV' | 'ADMIN' | 'any';
  run: (nv: (p: string) => void) => void | Promise<void>;
  keywords?: string;
};

function buildCommands(): Cmd[] {
  return [
    // --- Navigasi PIC ---
    { id: 'pic-home',    label: 'Buka Beranda PIC',      group: 'Navigasi', icon: Icon.List,       role: 'PIC', run: (nv) => nv('/pic'),         keywords: 'home beranda pic utama' },
    { id: 'pic-history', label: 'Riwayat Laporan Saya',  group: 'Navigasi', icon: Icon.FileText,   role: 'PIC', run: (nv) => nv('/pic/history'), keywords: 'riwayat history log saya' },
    { id: 'pic-ot',      label: 'Catat Lemburan',        group: 'Navigasi', icon: Icon.Fire,       role: 'PIC', run: (nv) => nv('/pic/lembur'),  keywords: 'ot overtime lembur' },

    // --- Navigasi SPV ---
    { id: 'spv-dash',    label: 'Dashboard SPV',          group: 'Navigasi', icon: Icon.ChartBar,  role: 'SPV', run: (nv) => nv('/spv'),             keywords: 'dashboard spv' },
    { id: 'spv-my',      label: 'Dashboard Operasional',         group: 'Navigasi', icon: Icon.ChartBar,  role: 'SPV', run: (nv) => nv('/spv/my'),          keywords: 'dashboard saya my' },
    { id: 'spv-exec',    label: 'Executive Command Center',group: 'Navigasi',icon: Icon.ChartLine, role: 'SPV', run: (nv) => nv('/spv/executive'),   keywords: 'eksekutif executive command center' },
    { id: 'spv-brief',   label: 'Briefing Harian',        group: 'Navigasi', icon: Icon.FileText,  role: 'SPV', run: (nv) => nv('/spv/briefing'),    keywords: 'briefing harian meeting pagi' },
    { id: 'spv-cross',   label: 'Cross-Report Intelligence',group: 'Navigasi',icon: Icon.ChartLine,role: 'SPV', run: (nv) => nv('/spv/cross'),       keywords: 'cross correlation korelasi' },
    { id: 'spv-pred',    label: 'Predictive Performance', group: 'Navigasi', icon: Icon.ChartLine, role: 'SPV', run: (nv) => nv('/spv/predictive'),  keywords: 'predictive forecast prediksi' },
    { id: 'spv-perf',    label: 'Performance PIC',        group: 'Navigasi', icon: Icon.ChartBar,  role: 'SPV', run: (nv) => nv('/spv/performance'),  keywords: 'performance leaderboard pic ranking' },
    { id: 'spv-dq',      label: 'Data Quality Monitoring',group: 'Navigasi', icon: Icon.Shield,    role: 'SPV', run: (nv) => nv('/spv/quality'),     keywords: 'dq quality issue kualitas' },
    { id: 'spv-auto',    label: 'Automation / Scheduled Reports',group: 'Navigasi', icon: Icon.Timer, role: 'SPV', run: (nv) => nv('/spv/automation'), keywords: 'automation scheduled rekap email otomatis' },
    { id: 'spv-explore', label: 'Data Explorer',          group: 'Navigasi', icon: Icon.Search,    role: 'SPV', run: (nv) => nv('/spv/explore'),     keywords: 'explore data query sql cari' },
    { id: 'spv-chat',    label: 'Data Intelligence Chat', group: 'Navigasi', icon: Icon.FileText,  role: 'SPV', run: (nv) => nv('/spv/chat'),        keywords: 'chat ai nlp tanya' },
    { id: 'spv-sheets',  label: 'Sheet Dashboards',       group: 'Navigasi', icon: Icon.ChartBar,  role: 'SPV', run: (nv) => nv('/spv/sheets'),      keywords: 'sheet google dashboard eksternal' },
    { id: 'spv-compare', label: 'Compare Plant/Area',     group: 'Navigasi', icon: Icon.ChartBar,  role: 'SPV', run: (nv) => nv('/spv/compare'),     keywords: 'compare perbandingan plant area' },
    { id: 'spv-abn',     label: 'Tindak Lanjut Abnormal', group: 'Navigasi', icon: Icon.Alert,     role: 'SPV', run: (nv) => nv('/spv/abnormal'),    keywords: 'abnormal followup abnormality' },

    // --- Navigasi ADMIN ---
    { id: 'adm-menu',    label: 'Template & Menu Laporan',group: 'Admin',    icon: Icon.List,      role: 'ADMIN',run: (nv) => nv('/admin/menu'),      keywords: 'template menu form builder laporan' },
    { id: 'adm-users',   label: 'Users & Roles',          group: 'Admin',    icon: Icon.Users,     role: 'ADMIN',run: (nv) => nv('/admin/users'),     keywords: 'user role pic spv admin akses' },
    { id: 'adm-master',  label: 'Master Data',            group: 'Admin',    icon: Icon.Boxes,     role: 'ADMIN',run: (nv) => nv('/admin/master'),    keywords: 'master item sku options kategori' },
    { id: 'adm-apps',    label: 'Daftar Aplikasi Eksternal',group: 'Admin',  icon: Icon.External,  role: 'ADMIN',run: (nv) => nv('/admin/apps'),      keywords: 'app aplikasi eksternal daftar' },
    { id: 'adm-int',     label: 'Integrasi API',          group: 'Admin',    icon: Icon.Zap,       role: 'ADMIN',run: (nv) => nv('/admin/integrations'),keywords: 'integrasi api gas drive webhook' },
    { id: 'adm-audit',   label: 'Audit Log',              group: 'Admin',    icon: Icon.FileText,  role: 'ADMIN',run: (nv) => nv('/admin/audit'),     keywords: 'audit log aktivitas history' },
    { id: 'adm-health',  label: 'System Health',          group: 'Admin',    icon: Icon.Shield,    role: 'ADMIN',run: (nv) => nv('/admin/health'),    keywords: 'health monitoring uptime status latency error' },
    { id: 'adm-backup',  label: 'Backup & Restore Config',group: 'Admin',    icon: Icon.Download,  role: 'ADMIN',run: (nv) => nv('/admin/backup'),    keywords: 'backup restore export import config json' },
    { id: 'adm-settings',label: 'Pengaturan Sistem',      group: 'Admin',    icon: Icon.Tool,      role: 'ADMIN',run: (nv) => nv('/admin/settings'),  keywords: 'settings pengaturan konfigurasi' },

    // --- Quick action ---
    { id: 'act-theme-light', label: 'Ganti ke Tema Terang',    group: 'Aksi', icon: Icon.Sun,     role: 'any', run: () => setTheme('light'), keywords: 'light terang theme mode' },
    { id: 'act-theme-dark',  label: 'Ganti ke Tema Gelap',     group: 'Aksi', icon: Icon.Moon,    role: 'any', run: () => setTheme('dark'),  keywords: 'dark gelap theme mode malam shift' },
    { id: 'act-theme-auto',  label: 'Tema Otomatis (ikuti OS)',group: 'Aksi', icon: Icon.Monitor, role: 'any', run: () => setTheme('auto'),  keywords: 'auto otomatis system theme' },
    { id: 'act-notif',       label: 'Buka Notifikasi',         group: 'Aksi', icon: Icon.Bell,    role: 'any', run: (nv) => nv('/spv/notifications'), keywords: 'notif bell notifikasi' },
    { id: 'act-help',        label: 'Buka Bantuan / Help',     group: 'Aksi', icon: Icon.FileText,role: 'any', run: (nv) => nv('/spv/help'), keywords: 'help bantuan panduan' },
    { id: 'act-reload',      label: 'Reload halaman (hard)',   group: 'Aksi', icon: Icon.Refresh, role: 'any', run: () => { location.reload(); }, keywords: 'reload refresh muat ulang' },
    { id: 'act-tour',        label: 'Tour onboarding ulang',   group: 'Aksi', icon: Icon.Zap,     role: 'any', run: () => { try { localStorage.removeItem('edra:tour:done'); location.reload(); } catch { /* noop */ } }, keywords: 'tour onboarding ulang ajarin tutorial panduan' },
    { id: 'act-clear-cache', label: 'Bersihkan cache & reload',group: 'Aksi', icon: Icon.Trash,   role: 'any', run: async () => {
      try { const keys = await caches.keys(); await Promise.all(keys.map((k) => caches.delete(k))); } catch { /* noop */ }
      try { if ('serviceWorker' in navigator) { const regs = await navigator.serviceWorker.getRegistrations(); await Promise.all(regs.map((r) => r.unregister())); } } catch { /* noop */ }
      location.reload();
    }, keywords: 'cache sw clear bersih reload' },
  ];
}

// Fuzzy score (substring + prefix + word-start weight) — zero deps
function score(q: string, text: string): number {
  if (!q) return 1;
  const t = text.toLowerCase(); const needle = q.toLowerCase();
  if (t.includes(needle)) return t.startsWith(needle) ? 1000 : 500 + (100 - t.indexOf(needle));
  // char-order (fuzzy)
  let ti = 0, s = 0, lastHit = -1;
  for (let i = 0; i < needle.length; i++) {
    const idx = t.indexOf(needle[i], ti);
    if (idx === -1) return 0;
    s += idx - lastHit === 1 ? 10 : 2;  // consecutive chars = bonus
    ti = idx + 1; lastHit = idx;
  }
  return s;
}

export default function CommandPalette() {
  const { profile } = useAuth();
  const nv = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [recentReports, setRecentReports] = useState<Array<{ id: string; template_code: string; created_at: string }>>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Build commands per role
  const commands = useMemo(() => {
    const role = profile?.role;
    const all = buildCommands();
    return all.filter((c) => !c.role || c.role === 'any' || c.role === role || role === 'ADMIN');
  }, [profile?.role]);

  // Keyboard hotkey Cmd/Ctrl+K
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen(true);
      } else if (e.key === 'Escape' && open) {
        setOpen(false);
      }
    }
    function onOpen() { setOpen(true); }
    window.addEventListener('keydown', onKey);
    window.addEventListener('edra:cmdk', onOpen);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('edra:cmdk', onOpen); };
  }, [open]);

  // Auto-focus input + reset state on open
  useEffect(() => {
    if (open) {
      setQ(''); setSel(0);
      setTimeout(() => inputRef.current?.focus(), 30);
      // Fetch 5 recent reports untuk quick jump
      supabase.from('reports').select('id,template_code,created_at').order('created_at', { ascending: false }).limit(5)
        .then(({ data }) => setRecentReports(data ?? []));
    }
  }, [open]);

  // Scoring + sort
  const results = useMemo(() => {
    if (!q) return commands.slice(0, 20);
    return commands
      .map((c) => ({ c, s: Math.max(score(q, c.label), score(q, c.keywords || '') * 0.7, score(q, c.group) * 0.5) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, 12)
      .map((r) => r.c);
  }, [q, commands]);

  // Group results
  const grouped = useMemo(() => {
    const map = new Map<string, Cmd[]>();
    results.forEach((c) => { if (!map.has(c.group)) map.set(c.group, []); map.get(c.group)!.push(c); });
    return Array.from(map.entries());
  }, [results]);

  function onEnter() {
    const cmd = results[sel];
    if (!cmd) return;
    setOpen(false);
    Promise.resolve(cmd.run(nv)).catch((e) => console.error(e));
  }

  if (!open) return null;

  return (
    <div onClick={() => setOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.55)', zIndex: 1000, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: '10vh', backdropFilter: 'blur(4px)' }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 560, background: 'var(--surface)', borderRadius: 'var(--r-lg)', border: 'var(--border)', boxShadow: 'var(--shadow-dropdown)', overflow: 'hidden', margin: '0 16px' }}>
        {/* Search input */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '12px 16px', borderBottom: 'var(--border)' }}>
          <Icon.Search size={16} color="var(--gray-400)" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => { setQ(e.target.value); setSel(0); }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, Math.max(0, results.length - 1))); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
              else if (e.key === 'Enter') { e.preventDefault(); onEnter(); }
            }}
            placeholder="Ketik perintah atau cari halaman… (Esc untuk tutup)"
            style={{ flex: 1, border: 0, background: 'transparent', fontSize: 14, color: 'var(--gray-900)', outline: 'none', padding: 0 }}
          />
          <kbd style={{ fontSize: 10, padding: '2px 6px', background: 'var(--gray-100)', border: 'var(--border)', borderRadius: 3, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>ESC</kbd>
        </div>

        {/* Results */}
        <div style={{ maxHeight: '55vh', overflowY: 'auto' }}>
          {results.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>
              Tidak ada hasil untuk "{q}"
            </div>
          ) : grouped.map(([group, items], gi) => (
            <div key={group}>
              <div style={{ padding: '8px 16px 4px', fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>{group}</div>
              {items.map((c) => {
                const idx = results.indexOf(c);
                const active = idx === sel;
                const IconComp = c.icon;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onMouseEnter={() => setSel(idx)}
                    onClick={() => { setOpen(false); Promise.resolve(c.run(nv)).catch(console.error); }}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 16px', border: 0, background: active ? 'var(--accent-soft)' : 'transparent', color: active ? 'var(--accent-text)' : 'var(--gray-800)', cursor: 'pointer', textAlign: 'left', fontSize: 13 }}
                  >
                    <span style={{ width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center', color: active ? 'var(--accent)' : 'var(--gray-500)' }}>
                      <IconComp size={14} color="currentColor" />
                    </span>
                    <span style={{ flex: 1 }}>{c.label}</span>
                    {active && <Icon.Corner size={12} color="currentColor" />}
                  </button>
                );
              })}
              {gi < grouped.length - 1 && <div style={{ height: 6 }} />}
            </div>
          ))}

          {/* Recent reports section when no query */}
          {!q && recentReports.length > 0 && (
            <div>
              <div style={{ padding: '8px 16px 4px', fontSize: 10, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>Laporan Terbaru</div>
              {recentReports.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => { setOpen(false); nv('/spv/report/' + r.id); }}
                  style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '8px 16px', border: 0, background: 'transparent', color: 'var(--gray-800)', cursor: 'pointer', textAlign: 'left', fontSize: 13 }}
                >
                  <Icon.FileText size={14} color="var(--gray-500)" />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)' }}>{r.template_code}</span>
                    <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--gray-500)' }}>{new Date(r.created_at).toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' })}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Footer hint */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 16px', borderTop: 'var(--border)', fontSize: 10, color: 'var(--gray-500)', background: 'var(--surface-sunken)' }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <span><kbd style={{ fontSize: 9, padding: '1px 5px', background: 'var(--surface)', border: 'var(--border)', borderRadius: 3, fontFamily: 'var(--font-mono)' }}>↑↓</kbd> navigasi</span>
            <span><kbd style={{ fontSize: 9, padding: '1px 5px', background: 'var(--surface)', border: 'var(--border)', borderRadius: 3, fontFamily: 'var(--font-mono)' }}>↵</kbd> pilih</span>
          </div>
          <span>EDRA · {results.length} hasil</span>
        </div>
      </div>
    </div>
  );
}
