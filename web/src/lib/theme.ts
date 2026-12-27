// Theme: light | dark | auto (follow OS)
export type Theme = 'light' | 'dark' | 'auto';

const KEY = 'edra:theme';

export function getTheme(): Theme {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'light' || v === 'dark' || v === 'auto') return v;
  } catch { /* noop */ }
  return 'auto';
}

export function resolveTheme(t: Theme): 'light' | 'dark' {
  if (t === 'auto') {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'; }
    catch { return 'light'; }
  }
  return t;
}

export function applyTheme(t: Theme) {
  const resolved = resolveTheme(t);
  document.documentElement.setAttribute('data-theme', resolved);
  // Hint for native UI: scrollbar, form controls
  document.documentElement.style.colorScheme = resolved;
}

export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t); } catch { /* noop */ }
  applyTheme(t);
  window.dispatchEvent(new CustomEvent('edra:theme', { detail: t }));
}

export function initTheme() {
  const t = getTheme();
  applyTheme(t);
  // Follow system changes when mode is auto
  try {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => { if (getTheme() === 'auto') applyTheme('auto'); });
  } catch { /* noop */ }
}
