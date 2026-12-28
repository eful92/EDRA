import { useEffect, useRef, useState } from 'react';

export default function SignaturePad({ value, onChange }: { value?: string; onChange: (v: string | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [drawing, setDrawing] = useState(false);
  const [empty, setEmpty] = useState(!value);

  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr; c.height = h * dpr; ctx.scale(dpr, dpr);
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.strokeStyle = 'var(--gray-900)';
    if (value) { const img = new Image(); img.onload = () => ctx.drawImage(img, 0, 0, w, h); img.src = value; setEmpty(false); }
  }, [value]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const c = ref.current!; const r = c.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }
  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    e.preventDefault();
    const ctx = ref.current!.getContext('2d')!;
    const p = pos(e);
    ctx.beginPath(); ctx.moveTo(p.x, p.y);
    setDrawing(true); setEmpty(false);
    (e.target as Element).setPointerCapture(e.pointerId);
  }
  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing) return;
    const ctx = ref.current!.getContext('2d')!;
    const p = pos(e);
    ctx.lineTo(p.x, p.y); ctx.stroke();
  }
  function up() {
    if (!drawing) return;
    setDrawing(false);
    const c = ref.current!;
    const png = c.toDataURL('image/png');
    onChange(png);
  }
  function clear() {
    const c = ref.current!; const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    setEmpty(true); onChange(null);
  }

  return (
    <div>
      <div style={{ position: 'relative', border: '2px dashed var(--gray-300)', borderRadius: 10, background: 'var(--surface)', height: 140, overflow: 'hidden' }}>
        <canvas ref={ref} style={{ width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up} />
        {empty && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-600)', fontSize: 13, pointerEvents: 'none' }}>Tanda tangan di sini</div>}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
        <span style={{ fontSize: 11, color: 'var(--gray-600)' }}>Gunakan jari atau stylus</span>
        <button type="button" onClick={clear} style={{ padding: '4px 10px', background: 'transparent', border: 0, color: 'var(--danger)', cursor: 'pointer', fontSize: 11 }}>Hapus</button>
      </div>
    </div>
  );
}
