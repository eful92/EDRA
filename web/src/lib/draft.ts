export function loadDraft<T>(key: string): T | null {
  try { const s = localStorage.getItem('draft:' + key); return s ? JSON.parse(s) : null; } catch { return null; }
}
export function saveDraft(key: string, value: unknown) {
  try { localStorage.setItem('draft:' + key, JSON.stringify(value)); } catch {}
}
export function clearDraft(key: string) {
  try { localStorage.removeItem('draft:' + key); } catch {}
}
