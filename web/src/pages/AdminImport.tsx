import { useState } from 'react';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';

function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  return lines.map((l) => l.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, '')));
}

export default function AdminImport() {
  const { user, token } = useAuth();
  const [step, setStep] = useState(1);
  const [target, setTarget] = useState('muat');
  const [file, setFile] = useState<File | null>(null);
  const [grid, setGrid] = useState<string[][]>([]);
  const [importId, setImportId] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: number; err: number; dup: number; total: number } | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  function readFile(f: File) {
    setFile(f); setResult(null); setMsg('');
    const r = new FileReader();
    r.onload = () => setGrid(parseCsv(String(r.result)));
    r.readAsText(f);
  }

  async function run() {
    if (!user || !grid.length) return;
    setBusy(true); setMsg('');
    try {
      const { data: imp } = await supabase.from('imports').insert({ user_id: user.id, target, status: 'RUN', rows_total: grid.length - 1 }).select().single();
      const id = (imp as { id: string }).id; setImportId(id);
      const head = grid[0], rows = grid.slice(1).map((r, i) => {
        const o: Record<string, string> = { _row: String(i + 1) }; head.forEach((h, j) => { o[h] = r[j] ?? ''; }); return o;
      });
      const res = await callGas<{ ok: number; err: number; dup: number; total: number }>('imports.rows', { importId: id, templateCode: target, rows }, token ?? undefined);
      setResult(res); setMsg(res.ok + ' terimpor, ' + res.dup + ' duplikat, ' + res.err + ' error.');
    } catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Impor Data historis</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>CSV → preview → impor via GAS (idempoten).</div>
      <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 16 }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
          {['Target','Unggah','Review'].map((n, i) => (
            <div key={n} style={{ padding: '8px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, background: step === i + 1 ? '#102b46' : step > i + 1 ? '#e9f7f1' : '#eef3f8', color: step === i + 1 ? '#fff' : step > i + 1 ? '#0f6b48' : '#5b6b80' }}>{i + 1}. {n}</div>
          ))}
        </div>
        {step === 1 && (
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Target<select value={target} onChange={(e) => setTarget(e.target.value)} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}><option value="muat">Kesesuaian Muat</option><option value="penyok">Pipa Penyok</option><option value="cuci">Cuci Pipa</option><option value="meter">Meteran Air</option><option value="lembur">Lemburan</option></select></label>
            <div style={{ fontSize: 12, color: '#5b6b80', marginTop: 10 }}>CSV header pertama harus pakai nama field_key dari template (mis. <code>tanggal, polisi, tujuan, keterangan</code>). Status laporan jadi APPROVED (anggap sudah direview). Duplikat dicek via import_id + nomor baris.</div>
            <button type="button" onClick={() => setStep(2)} style={{ marginTop: 14, padding: '10px 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Lanjut →</button>
          </>
        )}
        {step === 2 && (
          <>
            <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>File CSV<input type="file" accept=".csv,.tsv,.txt" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} style={{ display: 'block', marginTop: 6 }} /></label>
            {file && <div style={{ background: '#eaf3fb', padding: 10, borderRadius: 6, marginTop: 10, fontSize: 13 }}>File: {file.name} · {grid.length ? grid.length - 1 : 0} baris data</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(1)} style={{ padding: '10px 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, cursor: 'pointer' }}>← Kembali</button>
              <button type="button" onClick={() => setStep(3)} disabled={!file} style={{ padding: '10px 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: file ? 'pointer' : 'default', opacity: file ? 1 : 0.4 }}>Lanjut →</button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <div style={{ overflowX: 'auto', border: '1px solid #e3e9f0', borderRadius: 6, maxHeight: 240 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead style={{ background: '#f7f9fc', position: 'sticky', top: 0 }}>{grid[0] && <tr>{grid[0].map((h, i) => <th key={i} style={{ padding: '6px 10px', textAlign: 'left' }}>{h}</th>)}</tr>}</thead>
                <tbody>{grid.slice(1, 11).map((r, i) => <tr key={i} style={{ borderTop: '1px solid #e3e9f0' }}>{r.map((c, j) => <td key={j} style={{ padding: '6px 10px' }}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
            {grid.length > 11 && <div style={{ fontSize: 11, color: '#5b6b80', marginTop: 4 }}>Menampilkan 10 baris pertama dari {grid.length - 1} baris.</div>}
            {result && <div style={{ marginTop: 10, background: '#e9f7f1', color: '#0f6b48', padding: 10, borderRadius: 6, fontSize: 13 }}>✓ {result.ok} baris berhasil, {result.dup} duplikat dilewati, {result.err} error. Import ID: {importId}</div>}
            {msg && !result && <div style={{ marginTop: 10, color: '#a8292f', fontSize: 13 }}>{msg}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} style={{ padding: '10px 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, cursor: 'pointer' }}>← Kembali</button>
              <button type="button" onClick={run} disabled={busy || !grid.length || !!result} style={{ padding: '10px 20px', background: '#0f6b48', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: busy ? 'default' : 'pointer', opacity: (busy || !grid.length || !!result) ? 0.5 : 1 }}>{busy ? 'Mengimpor...' : result ? 'Selesai' : 'Impor ' + (grid.length - 1) + ' baris'}</button>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
