/**
 * Draft storage — hybrid IDB + localStorage.
 * IDB primary (survive quota, larger), localStorage fallback.
 * Keep sync API supaya existing code tidak perlu await (idb.set fire-and-forget).
 */
import { idb, hasIDB } from './idb';

const PREFIX = 'draft:';
const useIDB = hasIDB();

// In-memory last-known untuk sync read (loadDraft dipanggil di useEffect init, tidak boleh await)
const memoryCache = new Map<string, unknown>();

// Preload semua draft dari IDB ke memory saat module di-import
if (useIDB) {
  idb.all('drafts').then((entries) => {
    for (const { key, value } of entries) memoryCache.set(key, value);
  }).catch(() => undefined);
}

export function loadDraft<T>(key: string): T | null {
  // Memory cache (populated dari IDB at startup)
  if (memoryCache.has(key)) return memoryCache.get(key) as T;
  // Fallback localStorage lama
  try {
    const s = localStorage.getItem(PREFIX + key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}

export function saveDraft(key: string, value: unknown) {
  memoryCache.set(key, value);
  if (useIDB) {
    idb.set('drafts', key, value).catch(() => undefined);
  }
  // Juga write ke localStorage sebagai belt-and-suspenders (reload cepat sebelum IDB preload selesai)
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { /* quota, ignore */ }
}

export function clearDraft(key: string) {
  memoryCache.delete(key);
  if (useIDB) {
    idb.del('drafts', key).catch(() => undefined);
  }
  try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

export async function listDrafts(): Promise<string[]> {
  if (useIDB) {
    const keys = await idb.keys('drafts');
    if (keys.length) return keys;
  }
  // Fallback scan localStorage
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) out.push(k.slice(PREFIX.length));
    }
  } catch { /* ignore */ }
  return out;
}
