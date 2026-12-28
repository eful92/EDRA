/**
 * Toast notification — lightweight pub/sub.
 * Pakai: toast.success('...'), toast.error('...'), toast.info('...')
 */
export type ToastType = 'success' | 'error' | 'warning' | 'info';
export type ToastItem = { id: number; type: ToastType; msg: string; duration: number };

type Listener = (toasts: ToastItem[]) => void;

let current: ToastItem[] = [];
const listeners = new Set<Listener>();
let nextId = 1;

function notify() {
  listeners.forEach((l) => l([...current]));
}

function add(type: ToastType, msg: string, duration?: number) {
  // Auto-duration berdasarkan panjang pesan: ~50ms per karakter, min 3s max 10s
  // Error toasts dapat tambahan 1.5s karena biasanya butuh dibaca cermat
  const auto = Math.max(3000, Math.min(10000, msg.length * 50 + (type === 'error' ? 1500 : 0)));
  const dur = typeof duration === 'number' ? duration : auto;
  const id = nextId++;
  current.push({ id, type, msg, duration: dur });
  notify();
  if (dur > 0) {
    setTimeout(() => remove(id), dur);
  }
  return id;
}

function remove(id: number) {
  current = current.filter((t) => t.id !== id);
  notify();
}

export function subscribe(listener: Listener) {
  listeners.add(listener);
  listener([...current]);
  return () => { listeners.delete(listener); };
}

export const toast = {
  success: (msg: string, duration?: number) => add('success', msg, duration),
  error:   (msg: string, duration?: number) => add('error',   msg, duration ?? 6000),
  warning: (msg: string, duration?: number) => add('warning', msg, duration),
  info:    (msg: string, duration?: number) => add('info',    msg, duration),
  remove,
};
