import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchSheetsOptions } from '../lib/gsheets';
import { resolveMasterOptions } from '../lib/masterData';
import { evalFormula } from '../lib/formula';
import PhotoInput from './PhotoInput';
import SignaturePad from './SignaturePad';

export type Field = {
  field_key: string;
  label: string;
  field_type: string;
  is_required: boolean;
  options_json: { source?: string; options?: string[] } | null;
  validation_json?: Record<string, unknown> | null;
  section?: string | null;
};

type Option = { value: string; label: string };

async function resolveOptions(f: Field): Promise<Option[]> {
  const src = f.options_json?.source;
  if (!src) return (f.options_json?.options ?? []).map((v: string) => ({ value: v, label: v }));
  // ✨ Master v2 (dual mode Supabase/Spreadsheet) — e.g. "master:sku_fitting"
  if (src.startsWith('master:')) {
    const name = src.slice(7);
    return await resolveMasterOptions(name);
  }
  if (src.startsWith('master_options:')) {
    const cat = src.split(':')[1];
    const { data } = await supabase.from('master_options').select('value,label').eq('category', cat).eq('is_active', true).order('order_index');
    return (data as Option[]) ?? [];
  }
  if (src === 'master_items') {
    const { data } = await supabase.from('master_items').select('kode,nama').eq('is_active', true).order('nama').limit(200);
    return ((data as { kode: string; nama: string }[]) ?? []).map((r) => ({ value: r.kode, label: r.nama }));
  }
  if (src.startsWith('gsheets:')) {
    const list = await fetchSheetsOptions(src);
    return list.map((v) => ({ value: v, label: v }));
  }
  return [];
}

export default function FieldInput({ field, value, onChange, reportId, allValues }: { field: Field; value: unknown; onChange: (v: unknown) => void; reportId?: string; allValues?: Record<string, unknown> }) {
  const [opts, setOpts] = useState<Option[]>([]);
  useEffect(() => { if (['select','radio','checkbox'].includes(field.field_type)) resolveOptions(field).then(setOpts); }, [field.field_key, field.field_type]);

  const base: React.CSSProperties = { minHeight: 44, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', width: '100%', boxSizing: 'border-box', fontSize: 14 };
  const t = field.field_type;

  // Formula support: computed read-only field (zero-touch backend — nilai di-push ke parent via onChange)
  const formula = (field.validation_json as { formula?: string } | null)?.formula;
  useEffect(() => {
    if (!formula || !allValues) return;
    const computed = evalFormula(formula, allValues);
    const cur = Number(value);
    const same = (computed == null && (value == null || value === '')) || computed === cur;
    if (!same) onChange(computed ?? '');
  }, [formula, allValues, value, onChange]);

  if (formula) {
    const computed = allValues ? evalFormula(formula, allValues) : null;
    return (
      <div style={{ ...base, display: 'flex', alignItems: 'center', gap: 10, background: 'var(--gray-50)', color: 'var(--gray-700)', fontWeight: 600 }}>
        <span style={{ fontSize: 11, color: 'var(--gray-600)', fontWeight: 700, background: 'var(--gray-200)', padding: '2px 8px', borderRadius: 6 }}>Ƒ</span>
        <span style={{ flex: 1, fontSize: 15, color: computed == null ? 'var(--gray-400)' : 'var(--gray-900)' }}>{computed == null ? '—' : computed.toLocaleString('id-ID')}</span>
        <span style={{ fontSize: 10, color: 'var(--gray-400)', fontFamily: 'ui-monospace,monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }} title={formula}>{formula}</span>
      </div>
    );
  }

  if (t === 'textarea') return <textarea rows={3} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={{ ...base, minHeight: 90, padding: 10 }} />;
  if (t === 'number') return <input type="number" min={0} value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base} />;
  if (t === 'date') return <input type="date" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base} />;
  if (t === 'time') return <input type="time" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base} />;
  if (t === 'month') return <input type="month" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base} />;
  if (t === 'select') return (
    <select value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base}>
      <option value="">Pilih</option>
      {opts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
  if (t === 'radio') return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {opts.map((o) => (
        <label key={o.value} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 44, padding: '0 10px', border: '1px solid var(--gray-300)', borderRadius: 8, fontSize: 13, background: value === o.value ? 'var(--accent-soft)' : '#fff' }}>
          <input type="radio" checked={value === o.value} onChange={() => onChange(o.value)} />{o.label}
        </label>
      ))}
    </div>
  );
  if (t === 'checkbox') {
    const arr = Array.isArray(value) ? value as string[] : [];
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {opts.map((o) => {
          const on = arr.includes(o.value);
          return (
            <label key={o.value} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 44, padding: '0 10px', border: '1px solid var(--gray-300)', borderRadius: 8, fontSize: 13, background: on ? 'var(--accent-soft)' : '#fff' }}>
              <input type="checkbox" checked={on} onChange={() => onChange(on ? arr.filter((x) => x !== o.value) : [...arr, o.value])} />{o.label}
            </label>
          );
        })}
      </div>
    );
  }
  if (t === 'photo') return <PhotoInput value={value as { url?: string; name?: string } | undefined} onChange={onChange} reportId={reportId} fieldKey={field.field_key} />;
  if (t === 'signature') return <SignaturePad value={value as string | undefined} onChange={onChange} />;
  return <input type="text" value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} style={base} />;
}
