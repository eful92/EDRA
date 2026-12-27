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

function add(type: ToastType, msg: string, duration = 4000) {
  const id = nextId++;
  current.push({ id, type, msg, duration });
  notify();
  if (duration > 0) {
    setTimeout(() => remove(id), duration);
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
