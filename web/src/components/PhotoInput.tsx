import { useRef, useState } from 'react';
import { callGas } from '../lib/gas';
import { useAuth } from '../lib/auth';
import { toast } from '../lib/toast';
import { Icon } from './Icon';

const MAX = 10 * 1024 * 1024;  // 10MB raw max (compression terus)
const COMPRESS_THRESHOLD = 400_000;  // compress kalau > 400KB
const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.8;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => { const s = String(r.result); resolve(s.slice(s.indexOf(',') + 1)); };
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

type CompressResult = { blob: Blob; savedBytes: number; compressed: boolean };

async function compress(file: File): Promise<CompressResult> {
  if (file.size < COMPRESS_THRESHOLD || !file.type.startsWith('image/')) {
    return { blob: file, savedBytes: 0, compressed: false };
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      // EXIF orientation diabaikan (browser modern auto-correct via createImageBitmap, kalau tersedia)
      const scale = Math.min(1, MAX_DIMENSION / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve({ blob: file, savedBytes: 0, compressed: false }); return; }
      // High-quality scaling
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob((b) => {
        if (!b) { resolve({ blob: file, savedBytes: 0, compressed: false }); return; }
        // Kalau hasil compress malah lebih besar, pakai original
        if (b.size >= file.size) {
          resolve({ blob: file, savedBytes: 0, compressed: false });
        } else {
          resolve({ blob: b, savedBytes: file.size - b.size, compressed: true });
        }
      }, 'image/jpeg', JPEG_QUALITY);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Format foto tidak didukung')); };
    img.src = url;
  });
}

function fmtKB(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

export default function PhotoInput({ value, onChange, reportId, fieldKey }: { value?: { url?: string; name?: string }; onChange: (v: unknown) => void; reportId?: string; fieldKey: string }) {
  const { token } = useAuth();
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState('');

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    setErr(''); setProgress('');
    const file = e.target.files?.[0]; if (!file) return;
    if (file.size > MAX) { setErr('Foto terlalu besar — max 10 MB'); return; }
    setBusy(true);
    try {
      setProgress('Kompres…');
      const { blob, savedBytes, compressed } = await compress(file);
      if (compressed && savedBytes > 50_000) {
        toast.success('Foto dikompres: hemat ' + fmtKB(savedBytes) + ' (' + Math.round(savedBytes / file.size * 100) + '%)', 3000);
      }
      setProgress('Upload…');
      const base64 = await blobToBase64(blob);
      if (reportId && token) {
        const row = await callGas<{ file_url: string }>('uploads.photo', { reportId, fieldKey, base64, mime: blob.type || 'image/jpeg', name: file.name }, token);
        onChange({ url: row.file_url, name: file.name });
      } else {
        onChange({ url: URL.createObjectURL(blob), name: file.name, pendingBase64: base64, mime: blob.type || 'image/jpeg' });
      }
    } catch (x) {
      const msg = (x as Error).message;
      setErr(msg);
      toast.error('Gagal upload foto: ' + msg);
    } finally {
      setBusy(false); setProgress('');
      if (ref.current) ref.current.value = '';
    }
  }

  const hasPhoto = !!value?.url;

  return (
    <div>
      <label style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
        minHeight: 48, padding: '0 14px',
        border: '1px dashed ' + (hasPhoto ? 'var(--success)' : 'var(--gray-300)'),
        borderRadius: 'var(--r-md)',
        cursor: busy ? 'default' : 'pointer',
        fontSize: 13, color: hasPhoto ? 'var(--success)' : 'var(--gray-700)',
        background: hasPhoto ? 'var(--success-soft)' : 'var(--gray-50)',
        position: 'relative'
      }}>
        <input ref={ref} type="file" accept="image/*" capture="environment" onChange={pick} disabled={busy} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
        {busy ? (
          <>
            <div style={{ width: 14, height: 14, border: '2px solid var(--gray-300)', borderTopColor: 'var(--accent)', borderRadius: '50%', animation: 'edra-spin 0.6s linear infinite' }} />
            {progress || 'Memproses…'}
          </>
        ) : hasPhoto ? (
          <>
            <Icon.Check size={14} color="currentColor" />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value.name || 'Foto'} · ganti</span>
          </>
        ) : (
          <>
            <Icon.Camera size={14} color="currentColor" />
            Ambil atau pilih foto
          </>
        )}
      </label>
      {hasPhoto && <img src={value.url} alt="" loading="lazy" style={{ marginTop: 8, maxWidth: 160, maxHeight: 160, borderRadius: 'var(--r-md)', border: 'var(--border)', display: 'block' }} />}
      {err && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 6 }}>{err}</div>}
      <style>{`@keyframes edra-spin{to{transform:rotate(360deg)}}`}</style>
    </div>
  );
}
