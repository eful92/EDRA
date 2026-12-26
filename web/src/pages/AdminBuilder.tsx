import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type T = { id: string; code: string; name: string; group_name: string | null; current_version: number; is_active: boolean };
type F = { id?: string; template_id?: string; field_key: string; label: string; field_type: string; is_required: boolean; order_index: number; section: string | null; options_json: unknown; validation_json: unknown };

const types = ['text','textarea','number','date','time','month','select','radio','checkbox','photo','signature'];

export default function AdminBuilder() {
  const [tpls, setTpls] = useState<T[]>([]);
  const [sel, setSel] = useState<T | null>(null);
  const [fields, setFields] = useState<F[]>([]);
  const [msg, setMsg] = useState('');

  async function load() { const { data } = await supabase.from('report_templates').select('*').order('name'); setTpls((data as T[]) ?? []); }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!sel) return;
    supabase.from('template_fields').select('*').eq('template_id', sel.id).order('order_index').then(({ data }) => setFields((data as F[]) ?? []));
  }, [sel]);

  function updF(i: number, patch: Partial<F>) { setFields(fields.map((f, j) => j === i ? { ...f, ...patch } : f)); }
  function addField() { setFields([...fields, { field_key: 'field_' + (fields.length + 1), label: 'Pertanyaan baru', field_type: 'text', is_required: false, order_index: fields.length + 1, section: 'Umum', options_json: null, validation_json: null }]); }
  function removeField(i: number) { setFields(fields.filter((_, j) => j !== i)); }

  async function save() {
    if (!sel) return;
    await supabase.from('template_fields').delete().eq('template_id', sel.id);
    const insert = fields.map((f, i) => ({
      template_id: sel.id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required,
      order_index: i + 1, section: f.section, options_json: f.options_json, validation_json: f.validation_json
    }));
    const { error } = await supabase.from('template_fields').insert(insert);
    setMsg(error ? error.message : 'Form tersimpan. PIC langsung lihat perubahan.');
  }

  async function activate() {
    if (!sel) return;
    const { data, error } = await supabase.rpc('activate_template', { p_template_code: sel.code, p_snapshot: { fields } });
    setMsg(error ? error.message : 'Diaktifkan sebagai v' + ((data as { current_version: number } | null)?.current_version ?? '?'));
    load();
  }

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Template & Form</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Edit field tanpa coding. Aktifkan form untuk snapshot versi.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {tpls.map((t) => (
            <button key={t.id} type="button" onClick={() => setSel(t)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: sel?.id === t.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
              <b>{t.name}</b><div style={{ fontSize: 11, color: '#5b6b80' }}>{t.code} · v{t.current_version}</div>
            </button>
          ))}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          {!sel && <div style={{ color: '#5b6b80' }}>Pilih template.</div>}
          {sel && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>{sel.name} <span style={{ fontSize: 12, color: '#5b6b80' }}>v{sel.current_version}</span></h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={save} style={{ minHeight: 40, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Simpan field</button>
                  <button type="button" onClick={activate} style={{ minHeight: 40, padding: '0 14px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Aktifkan versi baru</button>
                </div>
              </div>
              {fields.map((f, i) => (
                <div key={i} style={{ border: '1px solid #e3e9f0', borderRadius: 8, padding: 12, marginBottom: 10, display: 'grid', gridTemplateColumns: '1fr 160px 120px auto auto', gap: 8, alignItems: 'center' }}>
                  <div>
                    <input value={f.label} onChange={(e) => updF(i, { label: e.target.value })} placeholder="Label" style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', fontWeight: 600, boxSizing: 'border-box' }} />
                    <input value={f.field_key} onChange={(e) => updF(i, { field_key: e.target.value })} placeholder="field_key" style={{ width: '100%', minHeight: 32, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 11, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} />
                  </div>
                  <select value={f.field_type} onChange={(e) => updF(i, { field_type: e.target.value })} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
                    {types.map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <input value={f.section || ''} onChange={(e) => updF(i, { section: e.target.value })} placeholder="Section" style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }} />
                  <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12 }}><input type="checkbox" checked={f.is_required} onChange={(e) => updF(i, { is_required: e.target.checked })} />Wajib</label>
                  <button type="button" onClick={() => removeField(i)} style={{ padding: '6px 10px', background: 'transparent', border: 0, color: '#a8292f', cursor: 'pointer', fontSize: 12 }}>Hapus</button>
                </div>
              ))}
              <button type="button" onClick={addField} style={{ width: '100%', minHeight: 44, border: '1px dashed #cfd9e4', background: '#f7f9fc', borderRadius: 8, cursor: 'pointer' }}>+ Tambah field</button>
              {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 10 }}>{msg}</div>}
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
