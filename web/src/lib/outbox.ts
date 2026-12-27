/**
 * Outbox — antrean submit yang gagal karena offline/error.
 * Simpan di IndexedDB, auto-retry saat online kembali.
 *
 * Item format:
 *   { id, type, payload, created_at, attempts, lastError }
 *   type: 'report:insert' | custom
 */
import { idb } from './idb';
import { toast } from './toast';

export type OutboxItem = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  created_at: number;
  attempts: number;
  lastError?: string;
};

const MAX_ATTEMPTS = 5;

/** Handler registry: type -> async fn yang execute payload. */
const handlers: Record<string, (payload: Record<string, unknown>) => Promise<void>> = {};

export function registerHandler(type: string, fn: (payload: Record<string, unknown>) => Promise<void>) {
  handlers[type] = fn;
}

export async function enqueue(type: string, payload: Record<string, unknown>): Promise<string> {
  const id = String(Date.now()) + '-' + Math.random().toString(36).slice(2, 8);
  const item: OutboxItem = { id, type, payload, created_at: Date.now(), attempts: 0 };
  await idb.set('outbox', id, item);
  return id;
}

export async function listOutbox(): Promise<OutboxItem[]> {
  const entries = await idb.all<OutboxItem>('outbox');
  return entries.map((e) => e.value).sort((a, b) => a.created_at - b.created_at);
}

export async function removeOutbox(id: string) {
  await idb.del('outbox', id);
}

export async function drain(): Promise<{ sent: number; failed: number }> {
  if (!navigator.onLine) return { sent: 0, failed: 0 };
  const items = await listOutbox();
  let sent = 0, failed = 0;
  for (const item of items) {
    const handler = handlers[item.type];
    if (!handler) continue;
    try {
      await handler(item.payload);
      await removeOutbox(item.id);
      sent++;
    } catch (e) {
      const err = (e as Error).message || 'unknown';
      item.attempts++;
      item.lastError = err;
      if (item.attempts >= MAX_ATTEMPTS) {
        toast.error('Gagal upload "' + item.type + '" setelah ' + MAX_ATTEMPTS + ' percobaan: ' + err);
        await removeOutbox(item.id);
      } else {
        await idb.set('outbox', item.id, item);
      }
      failed++;
    }
  }
  if (sent > 0) toast.success(sent + ' laporan dari outbox berhasil dikirim.');
  return { sent, failed };
}

/**
 * Start auto-drain:
 * - Saat 'online' event
 * - Interval 30 detik (recovery dari network glitch)
 */
export function startAutoDrain() {
  let draining = false;
  const run = async () => {
    if (draining || !navigator.onLine) return;
    draining = true;
    try { await drain(); } finally { draining = false; }
  };
  window.addEventListener('online', run);
  setInterval(run, 30_000);
  // Kick once at startup
  if (navigator.onLine) setTimeout(run, 2000);
}

export async function outboxCount(): Promise<number> {
  return (await idb.keys('outbox')).length;
}
