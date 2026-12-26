import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas, clientSubmissionId } from '../lib/gas';
import { useAuth } from '../lib/auth';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';

type Field = { field_key: string; label: string; field_type: string; is_required: boolean; options_json: unknown; order_index: number };

export default function PicForm() {
  const { code = '' } = useParams();
  const { token } = useAuth();
  const nav = useNavigate();
  const [fields, setFields] = useState<Field[]>([]);
  const [values, setValues] = useState<Record<string, string>>(() => loadDraft<Record<string, string>>(code) ?? {});
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const cid = useMemo(() => clientSubmissionId(), []);

  useEffect(() => {
    supabase.from('template_fields').select('*').eq('template_id', '00000000-0000-0000-0000-000000000000').order('order_index');
    supabase.from('report_templates').select('id').eq('code', code).single().then(({ data }) => {
      if (!data) return;
      supabase.from('template_fields').select('*').eq('template_id', (data as { id: string }).id).order('order_index').then(({ data: f }) => setFields((f as Field[]) ?? []));
    });
  }, [code]);

  function setValue(k: string, v: string) {
    const next = { ...values, [k]: v };
    setValues(next); saveDraft(code, next);
  }

  async function submit() {
    setErr(''); setMsg('');
    const missing = fields.filter((f) => f.is_required && !String(values[f.field_key] ?? '').trim());
    if (missing.length) { setErr('Wajib diisi: ' + missing.map((f) => f.label).join(', ')); return; }
    setBusy(true);
    try {
      const row = await callGas<{ no: string }>('reports.submit', {
        templateCode: code, payload: values, clientSubmissionId: cid, tgl: values.tanggal || new Date().toISOString().slice(0, 10)
      }, token ?? undefined);
      clearDraft(code);
      setMsg('Terkirim: ' + row.no);
      setTimeout(() => nav('/pic'), 1200);
    } catch (x) { setErr((x as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc' }}>
      <header style={{ background: '#102b46', color: '#fff', padding: '16px 18px', display: 'flex', gap: 12, alignItems: 'center', borderRadius: '0 0 22px 22px' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#183d5d', color: '#fff' }}>←</button>
        <h1 style={{ margin: 0, fontSize: 18 }}>{code}</h1>
      </header>
      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {fields.length === 0 && <div style={{ color: '#5b6b80', fontSize: 13 }}>Form belum punya field. Tambahkan lewat Form Builder.</div>}
        {fields.map((f) => (
          <label key={f.field_key} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>
            {f.label}{f.is_required && ' *'}
            <input type={f.field_type === 'number' ? 'number' : f.field_type === 'date' ? 'date' : 'text'}
              value={values[f.field_key] ?? ''}
              onChange={(e) => setValue(f.field_key, e.target.value)}
              style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} />
          </label>
        ))}
        {err && <div style={{ color: '#a8292f', fontSize: 13 }}>{err}</div>}
        {msg && <div style={{ color: '#0f6b48', fontSize: 13 }}>{msg}</div>}
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" onClick={() => { clearDraft(code); setValues({}); }} style={{ minHeight: 44, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600 }}>Reset</button>
          <button type="button" onClick={submit} disabled={busy} style={{ minHeight: 44, border: 0, background: '#1769aa', color: '#fff', borderRadius: 8, fontWeight: 700, flex: 1 }}>{busy ? 'Mengirim...' : 'Kirim'}</button>
        </div>
      </div>
    </div>
  );
}
