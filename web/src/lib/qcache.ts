/**
 * Query cache in-memory — SWR-style (stale-while-revalidate).
 * Pakai untuk data yang relatif stable (templates, warehouses, profiles).
 *
 * Usage:
 *   const data = await cachedQuery('templates:active', () =>
 *     supabase.from('report_templates').select('*').eq('is_active', true),
 *     { ttl: 60_000 }
 *   );
 *
 * - Return cache langsung kalau masih fresh (< ttl)
 * - Return cache + background refetch kalau stale tapi belum expired (< ttl*3)
 * - Fresh fetch kalau expired
 */

type CacheEntry<T> = { data: T; at: number };
const store = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

export type CacheOpts = { ttl?: number; force?: boolean };

export async function cachedQuery<T>(key: string, fetcher: () => Promise<{ data: T | null; error: unknown }>, opts: CacheOpts = {}): Promise<T | null> {
  const ttl = opts.ttl ?? 30_000;
  const now = Date.now();
  const hit = store.get(key) as CacheEntry<T> | undefined;

  if (opts.force) {
    store.delete(key);
  } else if (hit && now - hit.at < ttl) {
    // Fresh — return immediately
    return hit.data;
  } else if (hit && now - hit.at < ttl * 3) {
    // Stale but usable — return cache, refresh in background
    if (!inflight.has(key)) {
      const p = fetcher().then(({ data, error }) => {
        if (!error && data !== null) store.set(key, { data, at: Date.now() });
        inflight.delete(key);
        return data;
      }).catch(() => {
        inflight.delete(key);
        return null;
      });
      inflight.set(key, p);
    }
    return hit.data;
  }

  // Cold or expired — await fresh
  if (inflight.has(key)) {
    return (await inflight.get(key)) as T | null;
  }
  const p = fetcher().then(({ data, error }) => {
    if (!error && data !== null) store.set(key, { data: data as unknown, at: Date.now() });
    inflight.delete(key);
    return data;
  }).catch(() => {
    inflight.delete(key);
    return null;
  });
  inflight.set(key, p);
  return (await p) as T | null;
}

/**
 * Invalidate cache key (atau semua yang match prefix).
 * Panggil setelah mutation (insert/update/delete) agar next read refetch.
 */
export function invalidate(keyOrPrefix: string) {
  if (keyOrPrefix.endsWith('*')) {
    const prefix = keyOrPrefix.slice(0, -1);
    for (const k of store.keys()) if (k.startsWith(prefix)) store.delete(k);
  } else {
    store.delete(keyOrPrefix);
  }
}

/**
 * Hapus semua cache (dipakai saat logout).
 */
export function clearCache() {
  store.clear();
  inflight.clear();
}

/**
 * Prefetch — fire-and-forget, buat priming cache sebelum user navigate.
 */
export function prefetch<T>(key: string, fetcher: () => Promise<{ data: T | null; error: unknown }>, ttl = 30_000) {
  cachedQuery(key, fetcher, { ttl }).catch(() => undefined);
}
