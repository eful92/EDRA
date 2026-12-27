/**
 * Register service worker + handle update prompt.
 * SW di-hostbase scope: /EDRA/sw.js (lihat vite base './')
 */
import { toast } from './toast';

export function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) return; // skip di dev mode

  // SW lives at /EDRA/sw.js — register with scope /EDRA/
  const swUrl = new URL('sw.js', document.baseURI).toString();

  window.addEventListener('load', () => {
    navigator.serviceWorker.register(swUrl, { scope: './' })
      .then((reg) => {
        // Cek update tiap 1 jam
        setInterval(() => reg.update().catch(() => undefined), 60 * 60 * 1000);

        // Deteksi update: SW baru terinstall
        reg.addEventListener('updatefound', () => {
          const newSW = reg.installing;
          if (!newSW) return;
          newSW.addEventListener('statechange', () => {
            if (newSW.state === 'installed' && navigator.serviceWorker.controller) {
              // Ada versi baru siap pakai
              toast.info('Versi baru tersedia. Buka ulang untuk update.', 10000);
            }
          });
        });
      })
      .catch((err) => {
        // Silent — SW tidak kritis
        console.warn('SW registration failed:', err);
      });

    // Reload saat controller berubah (user tutup semua tab, buka lagi)
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
    });
  });
}

/**
 * Clear semua cache SW (dipakai di Settings jika user ingin reset).
 */
export async function clearSWCache() {
  if (!('caches' in self)) return;
  const keys = await caches.keys();
  await Promise.all(keys.map((k) => caches.delete(k)));
  if (navigator.serviceWorker.controller) {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(regs.map((r) => r.unregister()));
  }
}
