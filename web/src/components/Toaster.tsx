import { useEffect, useState } from 'react';
import { subscribe, toast, type ToastItem } from '../lib/toast';
import { Icon } from './Icon';

const typeStyle = {
  success: { bg: 'var(--success-soft)', fg: 'var(--success)', border: 'rgba(13,138,96,.2)', Icon: Icon.Check },
  error:   { bg: 'var(--danger-soft)',  fg: 'var(--danger)',  border: 'rgba(211,47,47,.2)',  Icon: Icon.Alert },
  warning: { bg: 'var(--warning-soft)', fg: 'var(--warning)', border: 'rgba(197,125,0,.2)',  Icon: Icon.Alert },
  info:    { bg: 'var(--info-soft)',    fg: 'var(--info)',    border: 'rgba(3,105,161,.2)',  Icon: Icon.Bell }
};

export default function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => subscribe(setItems), []);
  if (items.length === 0) return null;
  return (
    <div style={{
      position: 'fixed',
      bottom: 'calc(env(safe-area-inset-bottom, 0) + 16px)',
      right: 16, left: 16,
      zIndex: 300,
      display: 'flex', flexDirection: 'column', gap: 8,
      alignItems: 'flex-end',
      pointerEvents: 'none'
    }}>
      {items.map((t) => {
        const s = typeStyle[t.type];
        const IconC = s.Icon;
        return (
          <div key={t.id} role="status" style={{
            pointerEvents: 'auto',
            background: 'var(--surface)',
            border: '1px solid ' + s.border,
            borderLeft: '3px solid ' + s.fg,
            borderRadius: 'var(--r-md)',
            padding: '10px 12px',
            boxShadow: 'var(--shadow-md)',
            maxWidth: 420,
            width: '100%',
            display: 'flex', alignItems: 'flex-start', gap: 10,
            animation: 'edra-toast-in .2s ease'
          }}>
            <span style={{ color: s.fg, flexShrink: 0, marginTop: 1 }}>
              <IconC size={16} color="currentColor" />
            </span>
            <span style={{ flex: 1, fontSize: 13, color: 'var(--gray-800)', lineHeight: 1.4 }}>{t.msg}</span>
            <button type="button" onClick={() => toast.remove(t.id)} style={{ background: 'transparent', border: 0, color: 'var(--gray-400)', cursor: 'pointer', padding: 0, lineHeight: 0, flexShrink: 0 }}>
              <Icon.X size={14} />
            </button>
          </div>
        );
      })}
      <style>{`@keyframes edra-toast-in { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }`}</style>
    </div>
  );
}
