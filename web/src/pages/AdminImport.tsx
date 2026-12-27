import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { Icon } from '../components/Icon';
import { toast } from '../lib/toast';

function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  return lines.map((l) => l.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, '')));
}

type Tpl = { code: string; name: string };

export default function AdminImport() {
  const { user, token } = useAuth();
  const [step, setStep] = useState(1);
  const [tpls, setTpls] = useState<Tpl[]>([]);
  const [target, setTarget] = useState('muat');
  const [file, setFile] = useState<File | null>(null);
  const [grid, setGrid] = useState<string[][]>([]);
  const [importId, setImportId] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: number; err: number; dup: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('report_templates').select('code,name').eq('is_active', true).order('name').then(({ data }) => setTpls((data as Tpl[]) ?? []));
  }, []);

  function readFile(f: File) {
    setFile(f); setResult(null);
    const r = new FileReader();
    r.onload = () => setGrid(parseCsv(String(r.result)));
    r.readAsText(f);
  }

  async function run() {
    if (!user || !grid.length) return;
    setBusy(true);
    try {
      const { data: imp } = await supabase.from('imports').insert({ user_id: user.id, target, status: 'RUN', rows_total: grid.length - 1 }).select().single();
      const id = (imp as { id: string }).id; setImportId(id);
      const head = grid[0], rows = grid.slice(1).map((r, i) => {
        const o: Record<string, string> = { _row: String(i + 1) }; head.forEach((h, j) => { o[h] = r[j] ?? ''; }); return o;
      });
      const res = await callGas<{ ok: number; err: number; dup: number; total: number }>('imports.rows', { importId: id, templateCode: target, rows }, token ?? undefined);
      setResult(res);
      toast.success(res.ok + ' terimpor, ' + res.dup + ' duplikat, ' + res.err + ' error.');
    } catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Impor Data Historis</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>CSV → preview → impor via GAS. Idempoten (duplikat otomatis dilewati).</div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        {['Target','Unggah','Review'].map((n, i) => (
          <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 20, height: 20, borderRadius: 999, background: step >= i + 1 ? 'var(--accent)' : 'var(--gray-200)', color: '#fff', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{i + 1}</span>
            <span style={{ fontSize: 12, fontWeight: step === i + 1 ? 600 : 400, color: step >= i + 1 ? 'var(--gray-900)' : 'var(--gray-500)' }}>{n}</span>
            {i < 2 && <div style={{ width: 20, height: 1, background: 'var(--gray-200)', marginLeft: 2 }} />}
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 16, maxWidth: 680 }}>
        {step === 1 && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>
              Target template
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="input">
                {tpls.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
              </select>
            </label>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 10, padding: 10, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)' }}>
              CSV header pertama harus pakai nama <code style={{ fontFamily: 'var(--font-mono)' }}>field_key</code> dari template (mis. <code style={{ fontFamily: 'var(--font-mono)' }}>tanggal, polisi, tujuan, keterangan</code>). Status laporan jadi APPROVED. Duplikat dicek via import_id + nomor baris.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} className="btn btn-primary">Lanjut</button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>
              File CSV
              <input type="file" accept=".csv,.tsv,.txt" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} style={{ marginTop: 4 }} />
            </label>
            {file && (
              <div style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)', padding: 10, borderRadius: 'var(--r-md)', marginTop: 10, fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                <Icon.Check size={14} color="currentColor" />
                <b>{file.name}</b> — {grid.length ? grid.length - 1 : 0} baris data
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(1)} className="btn">Kembali</button>
              <button type="button" onClick={() => setStep(3)} disabled={!file} className="btn btn-primary">Lanjut</button>
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <div style={{ overflowX: 'auto', border: 'var(--border)', borderRadius: 'var(--r-md)', maxHeight: 280 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead style={{ background: 'var(--gray-50)', position: 'sticky', top: 0 }}>
                  {grid[0] && <tr>{grid[0].map((h, i) => <th key={i} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--gray-700)', textTransform: 'uppercase', letterSpacing: 0.4, fontSize: 10 }}>{h}</th>)}</tr>}
                </thead>
                <tbody>{grid.slice(1, 11).map((r, i) => <tr key={i} style={{ borderTop: 'var(--border)' }}>{r.map((c, j) => <td key={j} style={{ padding: '6px 10px' }}>{c}</td>)}</tr>)}</tbody>
              </table>
            </div>
            {grid.length > 11 && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>Menampilkan 10 dari {grid.length - 1} baris.</div>}
            {result && (
              <div style={{ marginTop: 10, background: 'var(--success-soft)', color: 'var(--success)', padding: 10, borderRadius: 'var(--r-md)', fontSize: 12, border: '1px solid rgba(13,138,96,.2)' }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Icon.Check size={14} /> <b>{result.ok} berhasil</b>, {result.dup} duplikat, {result.err} error</div>
                <div style={{ fontSize: 10, color: 'var(--gray-600)', marginTop: 4 }}>Import ID: {importId}</div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} className="btn">Kembali</button>
              <button type="button" onClick={run} disabled={busy || !grid.length || !!result} className="btn btn-primary">
                {busy ? 'Mengimpor...' : result ? 'Selesai' : 'Impor ' + (grid.length - 1) + ' baris'}
              </button>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
