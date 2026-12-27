import { useEffect, useState } from 'react';
import { outboxCount, drain } from '../lib/outbox';
import { Icon } from './Icon';

/**
 * Status bar global — hanya tampil kalau offline atau ada outbox pending.
 * Compact top-of-page banner.
 */
export default function StatusBar() {
  const [online, setOnline] = useState(navigator.onLine);
  const [pending, setPending] = useState(0);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissInstall, setDismissInstall] = useState(() => {
    try { return localStorage.getItem('edra:install-dismissed') === '1'; } catch { return false; }
  });

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    let mounted = true;
    const refresh = async () => {
      const n = await outboxCount();
      if (mounted) setPending(n);
    };
    refresh();
    // Polling 30s (sebelumnya 5s) — reduce load. Event-based triggers (online, visibility,
    // manual outbox mutation) handle sisa case realtime.
    const h = setInterval(refresh, 30_000);
    const onFocus = () => refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      mounted = false; clearInterval(h);
      window.removeEventListener('online', refresh);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  // PWA install prompt capture
  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    const installed = () => setInstallPrompt(null);
    window.addEventListener('appinstalled', installed);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      window.removeEventListener('appinstalled', installed);
    };
  }, []);

  const doInstall = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    setInstallPrompt(null);
  };
  const dismissInstallPrompt = () => {
    setDismissInstall(true);
    try { localStorage.setItem('edra:install-dismissed', '1'); } catch { /* ignore */ }
  };

  const items: { type: string; text: string; icon: React.ReactNode; action?: React.ReactNode }[] = [];

  if (!online) {
    items.push({
      type: 'offline',
      text: 'Offline — data terakhir dari cache. Perubahan akan tersimpan lokal.',
      icon: <Icon.Alert size={14} />,
    });
  }
  if (pending > 0 && online) {
    items.push({
      type: 'outbox',
      text: pending + ' laporan menunggu dikirim ulang.',
      icon: <Icon.Refresh size={14} />,
      action: <button type="button" onClick={() => drain()} className="btn" style={{ height: 24, padding: '0 10px', fontSize: 11 }}>Kirim sekarang</button>,
    });
  }
  if (installPrompt && !dismissInstall) {
    items.push({
      type: 'install',
      text: 'Install EDRA ke home screen untuk akses lebih cepat.',
      icon: <Icon.Download size={14} />,
      action: (
        <div style={{ display: 'flex', gap: 4 }}>
          <button type="button" onClick={doInstall} className="btn btn-primary" style={{ height: 24, padding: '0 10px', fontSize: 11 }}>Install</button>
          <button type="button" onClick={dismissInstallPrompt} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 11 }}>Nanti</button>
        </div>
      ),
    });
  }

  if (items.length === 0) return null;

  const bg = (t: string) => t === 'offline' ? 'var(--danger-soft)' : t === 'outbox' ? 'var(--warning-soft)' : 'var(--info-soft)';
  const fg = (t: string) => t === 'offline' ? 'var(--danger)' : t === 'outbox' ? 'var(--warning)' : 'var(--info)';

  return (
    <div style={{ position: 'sticky', top: 0, zIndex: 60, display: 'flex', flexDirection: 'column' }}>
      {items.map((it) => (
        <div key={it.type} style={{
          display: 'flex', alignItems: 'center', gap: 10,
          padding: '6px 14px',
          background: bg(it.type),
          borderBottom: '1px solid rgba(0,0,0,0.06)',
          fontSize: 12,
          color: fg(it.type)
        }}>
          <span style={{ display: 'flex', alignItems: 'center' }}>{it.icon}</span>
          <span style={{ flex: 1, color: 'var(--gray-800)' }}>{it.text}</span>
          {it.action}
        </div>
      ))}
    </div>
  );
}

// Type helper untuk beforeinstallprompt
type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
