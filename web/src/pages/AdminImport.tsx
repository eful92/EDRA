import { useState } from 'react';
import Shell from '../components/Shell';

export default function AdminImport() {
  const [step, setStep] = useState(1);
  const [target, setTarget] = useState('muat');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string[][]>([]);
  const [msg, setMsg] = useState('');

  function readFile(f: File) {
    setFile(f);
    const r = new FileReader();
    r.onload = () => {
      const text = String(r.result);
      const rows = text.split(/\r?\n/).filter(Boolean).slice(0, 6).map((l) => l.split(','));
      setPreview(rows);
    };
    r.readAsText(f);
  }

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Impor Data historis</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>CSV → preview → impor. Duplikat dilewati.</div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
          {['Target','Unggah','Review'].map((n, i) => (
            <div key={n} style={{ padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, background: step === i + 1 ? '#102b46' : step > i + 1 ? '#e9f7f1' : '#eef3f8', color: step === i + 1 ? '#fff' : step > i + 1 ? '#0f6b48' : '#5b6b80' }}>{i + 1}. {n}</div>
          ))}
        </div>
        {step === 1 && (
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Target<select value={target} onChange={(e) => setTarget(e.target.value)} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}><option value="muat">Kesesuaian Muat</option><option value="penyok">Pipa Penyok</option><option value="cuci">Cuci Pipa</option><option value="meter">Meteran Air</option><option value="lembur">Lemburan</option></select></label>
            <button type="button" onClick={() => setStep(2)} style={{ marginTop: 14, padding: '10px 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Lanjut →</button>
          </>
        )}
        {step === 2 && (
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>File CSV<input type="file" accept=".csv" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} style={{ display: 'block', marginTop: 6 }} /></label>
            {file && <div style={{ background: '#eaf3fb', padding: 10, borderRadius: 6, marginTop: 10, fontSize: 13 }}>File: {file.name} · {preview.length ? preview.length - 1 : 0} baris (preview 5)</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(1)} style={{ padding: '10px 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, cursor: 'pointer' }}>← Kembali</button>
              <button type="button" onClick={() => setStep(3)} disabled={!file} style={{ padding: '10px 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: file ? 'pointer' : 'default', opacity: file ? 1 : 0.4 }}>Lanjut →</button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ background: '#f7f9fc' }}>{preview[0] && <tr>{preview[0].map((h, i) => <th key={i} style={{ padding: '6px 10px', textAlign: 'left' }}>{h}</th>)}</tr>}</thead>
              <tbody>{preview.slice(1).map((r, i) => <tr key={i} style={{ borderTop: '1px solid #e3e9f0' }}>{r.map((c, j) => <td key={j} style={{ padding: '6px 10px' }}>{c}</td>)}</tr>)}</tbody>
            </table>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} style={{ padding: '10px 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, cursor: 'pointer' }}>← Kembali</button>
              <button type="button" onClick={() => setMsg('Simulasi: ' + (preview.length - 1) + ' baris diimpor ke ' + target + '. (GAS integrasi menyusul)')} style={{ padding: '10px 20px', background: '#0f6b48', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Impor {preview.length ? preview.length - 1 : 0} baris</button>
            </div>
            {msg && <div style={{ marginTop: 10, color: '#0f6b48', fontSize: 13 }}>{msg}</div>}
          </>
        )}
      </div>
    </Shell>
  );
}
