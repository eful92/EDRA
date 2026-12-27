import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchSheetsOptions } from '../lib/gsheets';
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

export default function FieldInput({ field, value, onChange, reportId }: { field: Field; value: unknown; onChange: (v: unknown) => void; reportId?: string }) {
  const [opts, setOpts] = useState<Option[]>([]);
  useEffect(() => { if (['select','radio','checkbox'].includes(field.field_type)) resolveOptions(field).then(setOpts); }, [field.field_key, field.field_type]);

  const base: React.CSSProperties = { minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', width: '100%', boxSizing: 'border-box', fontSize: 14 };
  const t = field.field_type;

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
        <label key={o.value} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 44, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 8, fontSize: 13, background: value === o.value ? '#eaf3fb' : '#fff' }}>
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
            <label key={o.value} style={{ display: 'flex', gap: 6, alignItems: 'center', minHeight: 44, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 8, fontSize: 13, background: on ? '#eaf3fb' : '#fff' }}>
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
