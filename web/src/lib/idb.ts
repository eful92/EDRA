/**
 * Tiny IndexedDB wrapper — promise-based.
 * Satu DB 'edra' dengan beberapa object store.
 * Lebih robust dari localStorage: tidak kena quota limit kecil, survive browser cleanup lebih lama.
 */

const DB_NAME = 'edra';
const DB_VERSION = 1;

/** Stores yang di-register. */
const STORES = ['drafts', 'outbox', 'blobs'] as const;
export type StoreName = typeof STORES[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const name of STORES) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name);
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function tx(storeName: StoreName, mode: IDBTransactionMode) {
  return openDB().then((db) => {
    const t = db.transaction(storeName, mode);
    return t.objectStore(storeName);
  });
}

export const idb = {
  async get<T = unknown>(store: StoreName, key: string): Promise<T | null> {
    try {
      const s = await tx(store, 'readonly');
      return await new Promise<T | null>((resolve, reject) => {
        const req = s.get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  },
  async set(store: StoreName, key: string, value: unknown): Promise<void> {
    try {
      const s = await tx(store, 'readwrite');
      await new Promise<void>((resolve, reject) => {
        const req = s.put(value, key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      /* silent */
    }
  },
  async del(store: StoreName, key: string): Promise<void> {
    try {
      const s = await tx(store, 'readwrite');
      await new Promise<void>((resolve, reject) => {
        const req = s.delete(key);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      /* silent */
    }
  },
  async keys(store: StoreName): Promise<string[]> {
    try {
      const s = await tx(store, 'readonly');
      return await new Promise<string[]>((resolve, reject) => {
        const req = s.getAllKeys();
        req.onsuccess = () => resolve((req.result as IDBValidKey[]).map(String));
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  },
  async all<T = unknown>(store: StoreName): Promise<{ key: string; value: T }[]> {
    try {
      const s = await tx(store, 'readonly');
      const keys = await new Promise<IDBValidKey[]>((resolve, reject) => {
        const req = s.getAllKeys();
        req.onsuccess = () => resolve(req.result as IDBValidKey[]);
        req.onerror = () => reject(req.error);
      });
      const values = await new Promise<T[]>((resolve, reject) => {
        const req = s.getAll();
        req.onsuccess = () => resolve(req.result as T[]);
        req.onerror = () => reject(req.error);
      });
      return keys.map((k, i) => ({ key: String(k), value: values[i] }));
    } catch {
      return [];
    }
  },
  async clear(store: StoreName): Promise<void> {
    try {
      const s = await tx(store, 'readwrite');
      await new Promise<void>((resolve, reject) => {
        const req = s.clear();
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    } catch {
      /* silent */
    }
  }
};

/**
 * Check IDB tersedia (private browsing kadang block).
 */
export function hasIDB(): boolean {
  try { return typeof indexedDB !== 'undefined'; } catch { return false; }
}
