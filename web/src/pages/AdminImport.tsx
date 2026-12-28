import { useEffect, useState } from 'react';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { callGas } from '../lib/gas';
import { Icon } from '../components/Icon';
import { toast } from '../lib/toast';

type Tpl = { code: string; name: string };
type Field = { field_key: string; label: string; field_type: string; is_required: boolean; options_json: string[] | null; order_index: number };

// Parse CSV manual untuk fallback
function parseCsv(text: string): string[][] {
  const lines = text.split(/\r?\n/).filter(Boolean);
  return lines.map((l) => l.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, '')));
}

// Parse file via SheetJS (xlsx, xls, csv, tsv) — lazy load xlsx
async function parseFile(f: File): Promise<string[][]> {
  const XLSX = await import('xlsx');
  const buf = await f.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  if (!ws) return [];
  const data = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1, raw: false, defval: '' });
  return data.map((row) => (Array.isArray(row) ? row.map((c) => String(c ?? '').trim()) : []));
}

export default function AdminImport() {
  const { user, token } = useAuth();
  const [step, setStep] = useState(1);
  const [tpls, setTpls] = useState<Tpl[]>([]);
  const [target, setTarget] = useState('muat');
  const [fields, setFields] = useState<Field[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [grid, setGrid] = useState<string[][]>([]);
  const [importId, setImportId] = useState<string | null>(null);
  const [result, setResult] = useState<{ ok: number; err: number; dup: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.from('report_templates').select('code,name').eq('is_active', true).order('name').then(({ data }) => setTpls((data as Tpl[]) ?? []));
  }, []);

  // Load fields saat template berubah (untuk header template download)
  useEffect(() => {
    if (!target) return;
    supabase.from('report_templates').select('id').eq('code', target).maybeSingle().then(async ({ data }) => {
      if (!data) return;
      const { data: fs, error } = await supabase.from('template_fields').select('field_key,label,field_type,is_required,options_json,order_index').eq('template_id', (data as { id: string }).id).order('order_index');
      if (error) { console.error('Load fields:', error); toast.error('Gagal load field: ' + error.message); return; }
      setFields((fs as Field[]) ?? []);
    });
  }, [target]);

  async function readFile(f: File) {
    setFile(f); setResult(null);
    try {
      let data: string[][];
      // Detect format by extension
      const ext = f.name.toLowerCase().split('.').pop() || '';
      if (ext === 'xlsx' || ext === 'xls' || ext === 'xlsm' || ext === 'ods') {
        data = await parseFile(f);
      } else {
        // CSV/TSV/TXT: baca sebagai text
        const text = await f.text();
        data = parseCsv(text);
      }
      setGrid(data);
      if (data.length > 1) {
        toast.success(`${data.length - 1} baris data terbaca dari ${f.name}`);
      } else {
        toast.error('File kosong atau hanya berisi header');
      }
    } catch (e) {
      toast.error('Gagal baca file: ' + (e as Error).message);
    }
  }

  // Download template Excel sesuai struktur field template (lazy load xlsx)
  async function downloadTemplate() {
    if (!fields.length) {
      toast.error('Template belum punya field. Buat dulu di Admin → Builder');
      return;
    }
    const XLSX = await import('xlsx');

    const wb = XLSX.utils.book_new();

    // Sheet 1: Data (header + 2 baris contoh kosong)
    const headers = fields.map((f) => f.field_key);
    const exampleRow = fields.map((f) => {
      if (f.field_type === 'date') return new Date().toISOString().slice(0, 10);
      if (f.field_type === 'number') return 10;
      if (f.field_type === 'radio' || f.field_type === 'select') {
        return (f.options_json && f.options_json.length > 0) ? f.options_json[0] : 'opsi1';
      }
      if (f.field_type === 'checkbox') return 'ya';
      return `contoh ${f.label.toLowerCase()}`;
    });
    const dataAoa = [headers, exampleRow, exampleRow.map(() => '')];
    const wsData = XLSX.utils.aoa_to_sheet(dataAoa);
    // Set column widths
    (wsData as unknown as Record<string, unknown>)['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 2, 15) }));
    XLSX.utils.book_append_sheet(wb, wsData, 'Data');

    // Sheet 2: Petunjuk (info field types + required)
    const infoAoa = [
      ['PETUNJUK IMPORT - Template ' + target.toUpperCase()],
      [''],
      ['1. Isi data mulai baris ke-2 di sheet "Data"'],
      ['2. Baris pertama HARUS pakai header yang sudah disediakan — jangan diubah'],
      ['3. Hapus baris contoh sebelum import'],
      ['4. Field dengan tanda * wajib diisi'],
      ['5. Tanggal format YYYY-MM-DD (contoh: ' + new Date().toISOString().slice(0, 10) + ')'],
      ['6. Simpan sebagai .xlsx lalu upload di EDRA'],
      [''],
      ['DAFTAR FIELD:'],
      ['field_key', 'Label', 'Tipe', 'Wajib', 'Opsi Pilihan'],
      ...fields.map((f) => [
        f.field_key,
        f.label,
        f.field_type,
        f.is_required ? 'YA' : '-',
        (f.options_json && f.options_json.length > 0) ? f.options_json.join(' | ') : '-',
      ]),
    ];
    const wsInfo = XLSX.utils.aoa_to_sheet(infoAoa);
    (wsInfo as unknown as Record<string, unknown>)['!cols'] = [{ wch: 20 }, { wch: 25 }, { wch: 12 }, { wch: 8 }, { wch: 50 }];
    XLSX.utils.book_append_sheet(wb, wsInfo, 'Petunjuk');

    XLSX.writeFile(wb, `template-${target}-${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success(`Template Excel didownload — ${fields.length} field`);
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
    setBusy(false);
  }

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Impor Data Historis</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Excel/CSV → preview → impor via GAS. Duplikat otomatis dilewati.</div>
      </div>

      {/* Stepper */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14 }}>
        {['Target + Template', 'Upload File', 'Review & Impor'].map((n, i) => (
          <div key={n} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ width: 24, height: 24, borderRadius: 999, background: step >= i + 1 ? 'var(--accent)' : 'var(--gray-200)', color: '#fff', fontSize: 11, fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{step > i + 1 ? '✓' : i + 1}</span>
            <span style={{ fontSize: 12, fontWeight: step === i + 1 ? 600 : 400, color: step >= i + 1 ? 'var(--gray-900)' : 'var(--gray-500)' }}>{n}</span>
            {i < 2 && <div style={{ width: 24, height: 1, background: step > i + 1 ? 'var(--accent)' : 'var(--gray-200)', marginLeft: 2 }} />}
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: 16, maxWidth: 720 }}>
        {/* STEP 1: Pilih template + download template Excel */}
        {step === 1 && (
          <>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>
              Target template
              <select value={target} onChange={(e) => setTarget(e.target.value)} className="input">
                {tpls.map((t) => <option key={t.code} value={t.code}>{t.name} — {t.code}</option>)}
              </select>
            </label>

            {/* Download template Excel */}
            <div style={{ marginTop: 14, padding: 14, background: 'var(--accent-soft)', border: '1px solid rgba(13,138,96,.2)', borderRadius: 'var(--r-md)', display: 'flex', gap: 12, alignItems: 'flex-start' }}>
              <span style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--surface)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon.Download size={18} color="currentColor" />
              </span>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>Download Template Excel</div>
                <div style={{ fontSize: 11, color: 'var(--gray-700)', marginTop: 4 }}>
                  Format Excel (.xlsx) dengan 2 sheet: <b>Data</b> (header + contoh) + <b>Petunjuk</b> (daftar field, tipe, wajib/opsional, opsi pilihan). Isi di Excel, simpan, upload di step berikutnya.
                </div>
                {fields.length > 0 && (
                  <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 6 }}>
                    {fields.length} field · {fields.filter((f) => f.is_required).length} wajib · {fields.filter((f) => f.field_type === 'date').length} tanggal · {fields.filter((f) => f.field_type === 'number').length} angka
                  </div>
                )}
                <button type="button" onClick={downloadTemplate} disabled={!fields.length} className="btn btn-primary" style={{ marginTop: 10, height: 36 }}>
                  <Icon.Download size={13} color="#fff" /> Download template-{target}.xlsx
                </button>
              </div>
            </div>

            <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 10, padding: 10, background: 'var(--gray-50)', borderRadius: 'var(--r-md)', border: 'var(--border)' }}>
              💡 <b>Tip:</b> Kalau data historis sudah ada di spreadsheet lain, pastikan header kolomnya sama persis dengan <code style={{ fontFamily: 'var(--font-mono)' }}>field_key</code> di template ini. Download template dulu untuk lihat nama kolom yang benar.
            </div>

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} className="btn btn-primary">
                Lanjut Upload <Icon.ArrowRight size={13} color="#fff" />
              </button>
            </div>
          </>
        )}

        {/* STEP 2: Upload file (Excel atau CSV) */}
        {step === 2 && (
          <>
            <div style={{ fontSize: 12, color: 'var(--gray-700)', marginBottom: 10 }}>
              Upload file <b>Excel (.xlsx)</b> atau CSV/TSV. Baris pertama = header dengan <code>field_key</code> sesuai template <b>{target}</b>.
            </div>

            <label style={{ display: 'block', padding: 24, border: '2px dashed var(--gray-300)', borderRadius: 'var(--r-md)', background: 'var(--gray-50)', textAlign: 'center', cursor: 'pointer', transition: 'border-color .15s, background .15s' }}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.background = 'var(--accent-soft)'; }}
              onDragLeave={(e) => { e.currentTarget.style.borderColor = 'var(--gray-300)'; e.currentTarget.style.background = 'var(--gray-50)'; }}
              onDrop={(e) => { e.preventDefault(); e.currentTarget.style.borderColor = 'var(--gray-300)'; e.currentTarget.style.background = 'var(--gray-50)'; if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); }}
            >
              <Icon.Upload size={32} color="var(--gray-500)" />
              <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-700)', marginTop: 8 }}>
                {file ? file.name : 'Drag file ke sini, atau klik untuk pilih'}
              </div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>Mendukung .xlsx, .xls, .csv, .tsv, .txt</div>
              <input type="file" accept=".xlsx,.xls,.xlsm,.ods,.csv,.tsv,.txt" onChange={(e) => e.target.files?.[0] && readFile(e.target.files[0])} style={{ position: 'absolute', opacity: 0, width: 0, height: 0 }} />
            </label>

            {file && grid.length > 0 && (
              <div style={{ background: 'var(--success-soft)', color: 'var(--success)', padding: 10, borderRadius: 'var(--r-md)', marginTop: 10, fontSize: 12, display: 'flex', gap: 8, alignItems: 'center', border: '1px solid rgba(13,138,96,.2)' }}>
                <Icon.Check size={14} color="currentColor" />
                <span><b>{file.name}</b> — {grid.length - 1} baris data, {grid[0]?.length || 0} kolom</span>
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(1)} className="btn">Kembali</button>
              <button type="button" onClick={() => setStep(3)} disabled={!file || grid.length < 2} className="btn btn-primary">
                Lanjut Review <Icon.ArrowRight size={13} color="#fff" />
              </button>
            </div>
          </>
        )}

        {/* STEP 3: Review + Import */}
        {step === 3 && (
          <>
            <div style={{ fontSize: 11, color: 'var(--gray-600)', marginBottom: 8 }}>
              Preview <b>10 baris pertama</b> dari {grid.length - 1} baris total. Pastikan header dan isi sesuai sebelum impor.
            </div>
            <div style={{ overflowX: 'auto', border: 'var(--border)', borderRadius: 'var(--r-md)', maxHeight: 320 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead style={{ background: 'var(--gray-50)', position: 'sticky', top: 0 }}>
                  {grid[0] && <tr>{grid[0].map((h, i) => <th key={i} style={{ padding: '8px 10px', textAlign: 'left', fontWeight: 600, color: 'var(--gray-700)', textTransform: 'uppercase', letterSpacing: 0.4, fontSize: 10, fontFamily: 'var(--font-mono)' }}>{h}</th>)}</tr>}
                </thead>
                <tbody>
                  {grid.slice(1, 11).map((r, i) => (
                    <tr key={i} style={{ borderTop: 'var(--border)' }}>
                      {r.map((c, j) => <td key={j} style={{ padding: '6px 10px' }}>{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {grid.length > 11 && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>Menampilkan 10 dari {grid.length - 1} baris. Semua akan diimpor.</div>}

            {result && (
              <div style={{ marginTop: 14, background: result.err > 0 ? 'var(--warning-soft)' : 'var(--success-soft)', color: result.err > 0 ? 'var(--warning)' : 'var(--success)', padding: 12, borderRadius: 'var(--r-md)', fontSize: 12, border: '1px solid ' + (result.err > 0 ? 'rgba(197,125,0,.2)' : 'rgba(13,138,96,.2)') }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 6 }}>
                  <Icon.Check size={16} />
                  <b style={{ fontSize: 13 }}>Import selesai</b>
                </div>
                <div>✓ <b>{result.ok}</b> baris berhasil masuk</div>
                <div>⊝ <b>{result.dup}</b> duplikat dilewati</div>
                {result.err > 0 && <div>⚠ <b>{result.err}</b> error (cek Admin → Audit untuk detail)</div>}
                {importId && <div style={{ fontSize: 10, color: 'var(--gray-600)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>Import ID: {importId}</div>}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setStep(2)} className="btn">Kembali</button>
              <button type="button" onClick={run} disabled={busy || !grid.length || !!result} className="btn btn-primary" style={{ flex: 1 }}>
                {busy ? 'Mengimpor...' : result ? 'Selesai' : `Impor ${grid.length - 1} baris ke ${target}`}
              </button>
              {result && (
                <button type="button" onClick={() => { setStep(1); setFile(null); setGrid([]); setResult(null); setImportId(null); }} className="btn">
                  Import Lagi
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
