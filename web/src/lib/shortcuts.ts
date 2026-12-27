import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

export function useShortcuts(handlers?: Record<string, () => void>) {
  const nav = useNavigate();
  useEffect(() => {
    let pending = ''; let timer: ReturnType<typeof setTimeout> | null = null;
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable || t.tagName === 'SELECT')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' && handlers?.esc) { handlers.esc(); return; }
      if (handlers?.[k]) { handlers[k](); return; }
      if (pending === 'g') {
        if (timer) clearTimeout(timer);
        pending = '';
        const routes: Record<string, string> = { d: '/spv', y: '/spv/my', m: '/spv/review/muat', p: '/spv/review/penyok', c: '/spv/review/cuci', t: '/spv/cetak', a: '/spv/abnormal', h: '/spv/help', n: '/spv/notifications', l: '/spv/lembur-summary' };
        if (routes[k]) nav(routes[k]);
      } else if (k === 'g') {
        pending = 'g';
        timer = setTimeout(() => { pending = ''; }, 1200);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); if (timer) clearTimeout(timer); };
  }, [nav, handlers]);
}
