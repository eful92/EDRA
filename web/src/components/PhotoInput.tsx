import { useRef, useState } from 'react';
import { callGas } from '../lib/gas';
import { useAuth } from '../lib/auth';

const MAX = 5 * 1024 * 1024;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); resolve(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

async function compress(file: File): Promise<Blob> {
  if (file.size < 800_000 || !file.type.startsWith('image/')) return file;
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d'); if (!ctx) return reject(new Error('canvas 2d'));
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((b) => b ? resolve(b) : reject(new Error('toBlob')), 'image/jpeg', 0.82);
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

export default function PhotoInput({ value, onChange, reportId, fieldKey }: { value?: { url?: string; name?: string }; onChange: (v: unknown) => void; reportId?: string; fieldKey: string }) {
  const { token } = useAuth();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    setErr('');
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > MAX) { setErr('Foto > 5MB'); return; }
    setBusy(true);
    try {
      const blob = await compress(file);
      const base64 = await blobToBase64(blob);
      if (reportId && token) {
        const row = await callGas<{ file_url: string }>('uploads.photo', { reportId, fieldKey, base64, mime: blob.type || 'image/jpeg', name: file.name }, token);
        onChange({ url: row.file_url, name: file.name });
      } else {
        onChange({ url: URL.createObjectURL(blob), name: file.name, pendingBase64: base64, mime: blob.type || 'image/jpeg' });
      }
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); if (ref.current) ref.current.value = ''; }
  }

  return (
    <div>
      <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 56, padding: '0 14px', border: '2px dashed #cfd9e4', borderRadius: 10, cursor: busy ? 'default' : 'pointer', fontSize: 13, color: '#5b6b80' }}>
        <input ref={ref} type="file" accept="image/*" capture="environment" onChange={pick} disabled={busy} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
        {busy ? 'Mengunggah...' : value?.url ? ('✓ ' + (value.name || 'Foto') + ' (ketuk untuk ganti)') : 'Ambil atau pilih foto'}
      </label>
      {value?.url && <img src={value.url} alt="" style={{ marginTop: 6, maxWidth: 160, maxHeight: 160, borderRadius: 6, border: '1px solid #e3e9f0' }} />}
      {err && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 4 }}>{err}</div>}
    </div>
  );
}
