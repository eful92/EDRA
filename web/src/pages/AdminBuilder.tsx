import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type T = { id: string; code: string; name: string; group_name: string | null; current_version: number; is_active: boolean };
type OJ = { source?: string; options?: string[] } | null;
type VJ = { min?: number; max?: number; custom?: string } | null;
type F = { id?: string; template_id?: string; field_key: string; label: string; field_type: string; is_required: boolean; order_index: number; section: string | null; options_json: OJ; validation_json: VJ };

const types = ['text','textarea','number','date','time','month','select','radio','checkbox','photo','signature'];
const masterCats = ['ekspedisi','plant','kendaraan','keterangan','severity','lokasi_penyok','kategori_cuci','kotor','hasil_cuci','ot_kategori','checker'];

export default function AdminBuilder() {
  const [tpls, setTpls] = useState<T[]>([]);
  const [sel, setSel] = useState<T | null>(null);
  const [fields, setFields] = useState<F[]>([]);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(false);

  async function load() { const { data } = await supabase.from('report_templates').select('*').order('name'); setTpls((data as T[]) ?? []); }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!sel) return;
    supabase.from('template_fields').select('*').eq('template_id', sel.id).order('order_index').then(({ data }) => setFields((data as F[]) ?? []));
  }, [sel]);

  function updF(i: number, patch: Partial<F>) { setFields(fields.map((f, j) => j === i ? { ...f, ...patch } : f)); }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir; if (j < 0 || j >= fields.length) return;
    const next = [...fields]; [next[i], next[j]] = [next[j], next[i]]; setFields(next);
  }
  function addField() { setFields([...fields, { field_key: 'field_' + (fields.length + 1), label: 'Pertanyaan baru', field_type: 'text', is_required: false, order_index: fields.length + 1, section: 'Umum', options_json: null, validation_json: null }]); }
  function removeField(i: number) { if (!confirm('Hapus field ini?')) return; setFields(fields.filter((_, j) => j !== i)); }

  async function save() {
    if (!sel) return;
    for (const f of fields) {
      if (!/^[a-z0-9_]+$/.test(f.field_key)) { setMsg('field_key harus huruf kecil/angka/underscore: ' + f.field_key); return; }
    }
    await supabase.from('template_fields').delete().eq('template_id', sel.id);
    const insert = fields.map((f, i) => ({
      template_id: sel.id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required,
      order_index: i + 1, section: f.section || 'Umum', options_json: f.options_json, validation_json: f.validation_json
    }));
    const { error } = await supabase.from('template_fields').insert(insert);
    setMsg(error ? '❌ ' + error.message : '✓ Form tersimpan. PIC langsung lihat perubahan.');
  }

  async function activate() {
    if (!sel) return;
    const { data, error } = await supabase.rpc('activate_template', { p_template_code: sel.code, p_snapshot: { fields } });
    setMsg(error ? '❌ ' + error.message : '✓ Diaktifkan sebagai v' + ((data as { current_version: number } | null)?.current_version ?? '?'));
    load();
  }

  function parseOpts(text: string): string[] { return text.split(/\n|,/).map((s) => s.trim()).filter(Boolean); }
  function optsText(f: F): string { return (f.options_json?.options || []).join('\n'); }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Template & Form</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Edit field tanpa coding · Dukung opsi manual atau tarik dari Master Data</div></div>
        {sel && <button type="button" onClick={() => setPreview(!preview)} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: preview ? '#102b46' : '#fff', color: preview ? '#fff' : '#172536', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>{preview ? '← Kembali edit' : 'Pratinjau →'}</button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {tpls.map((t) => (
            <button key={t.id} type="button" onClick={() => { setSel(t); setPreview(false); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: sel?.id === t.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
              <b>{t.name}</b><div style={{ fontSize: 11, color: '#5b6b80' }}>{t.code} · v{t.current_version}{!t.is_active && ' · Nonaktif'}</div>
            </button>
          ))}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          {!sel && <div style={{ color: '#5b6b80', padding: 20, textAlign: 'center' }}>Pilih template di kiri untuk mulai edit.</div>}
          {sel && !preview && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>{sel.name} <span style={{ fontSize: 12, color: '#5b6b80' }}>v{sel.current_version} · {fields.length} field</span></h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={save} style={{ minHeight: 40, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Simpan field</button>
                  <button type="button" onClick={activate} style={{ minHeight: 40, padding: '0 14px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Aktifkan versi baru</button>
                </div>
              </div>
              {fields.map((f, i) => {
                const needsOpts = ['select','radio','checkbox'].includes(f.field_type);
                const src = f.options_json?.source || '';
                return (
                  <div key={i} style={{ border: '1px solid #e3e9f0', borderRadius: 10, padding: 12, marginBottom: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr 140px 120px auto', gap: 8, alignItems: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <button type="button" onClick={() => move(i, -1)} style={{ height: 18, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 3, fontSize: 10, cursor: 'pointer' }}>▲</button>
                        <button type="button" onClick={() => move(i, 1)} style={{ height: 18, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 3, fontSize: 10, cursor: 'pointer' }}>▼</button>
                      </div>
                      <div>
                        <input value={f.label} onChange={(e) => updF(i, { label: e.target.value })} placeholder="Label" style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', fontWeight: 600, boxSizing: 'border-box' }} />
                        <input value={f.field_key} onChange={(e) => updF(i, { field_key: e.target.value })} placeholder="field_key" style={{ width: '100%', minHeight: 30, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 11, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} />
                      </div>
                      <select value={f.field_type} onChange={(e) => updF(i, { field_type: e.target.value, options_json: ['select','radio','checkbox'].includes(e.target.value) ? (f.options_json || { options: [] }) : null })} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
                        {types.map((t) => <option key={t}>{t}</option>)}
                      </select>
                      <input value={f.section || ''} onChange={(e) => updF(i, { section: e.target.value })} placeholder="Section" style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }} />
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12 }}><input type="checkbox" checked={f.is_required} onChange={(e) => updF(i, { is_required: e.target.checked })} />Wajib</label>
                        <button type="button" onClick={() => removeField(i)} style={{ padding: '6px 10px', background: 'transparent', border: 0, color: '#a8292f', cursor: 'pointer', fontSize: 12 }}>Hapus</button>
                      </div>
                    </div>
                    {needsOpts && (
                      <div style={{ marginTop: 8, padding: 10, background: '#f7f9fc', borderRadius: 6 }}>
                        <div style={{ fontSize: 11, fontWeight: 700, color: '#5b6b80', marginBottom: 6 }}>Opsi pilihan</div>
                        <div style={{ display: 'grid', gridTemplateColumns: '180px 1fr', gap: 8 }}>
                          <select value={src.startsWith('master_options:') ? src : src === 'master_items' ? 'master_items' : 'manual'} onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'manual') updF(i, { options_json: { options: f.options_json?.options || [] } });
                            else if (val === 'master_items') updF(i, { options_json: { source: 'master_items' } });
                            else updF(i, { options_json: { source: val } });
                          }} style={{ minHeight: 34, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                            <option value="manual">Manual (ketik di bawah)</option>
                            <option value="master_items">Dari Master Item (pipa)</option>
                            {masterCats.map((c) => <option key={c} value={'master_options:' + c}>Master: {c}</option>)}
                          </select>
                          {(!src || src === '') ? (
                            <textarea value={optsText(f)} onChange={(e) => updF(i, { options_json: { options: parseOpts(e.target.value) } })} placeholder="Satu opsi per baris" rows={3} style={{ border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, fontSize: 12 }} />
                          ) : (
                            <div style={{ padding: 10, color: '#5b6b80', fontSize: 12, fontStyle: 'italic' }}>Opsi diambil otomatis dari {src}. Edit di menu Master Data.</div>
                          )}
                        </div>
                      </div>
                    )}
                    {f.field_type === 'number' && (
                      <div style={{ marginTop: 8, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#5b6b80' }}>Minimal<input type="number" value={String(f.validation_json?.min ?? '')} onChange={(e) => updF(i, { validation_json: { ...(f.validation_json || {}), min: e.target.value === '' ? undefined : Number(e.target.value) } })} style={{ width: '100%', minHeight: 32, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 2, boxSizing: 'border-box' }} /></label>
                        <label style={{ fontSize: 11, fontWeight: 700, color: '#5b6b80' }}>Maksimal<input type="number" value={String(f.validation_json?.max ?? '')} onChange={(e) => updF(i, { validation_json: { ...(f.validation_json || {}), max: e.target.value === '' ? undefined : Number(e.target.value) } })} style={{ width: '100%', minHeight: 32, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 2, boxSizing: 'border-box' }} /></label>
                      </div>
                    )}
                  </div>
                );
              })}
              <button type="button" onClick={addField} style={{ width: '100%', minHeight: 44, border: '1px dashed #cfd9e4', background: '#f7f9fc', borderRadius: 8, cursor: 'pointer', fontWeight: 600 }}>+ Tambah field</button>
              {msg && <div style={{ color: msg.startsWith('❌') ? '#a8292f' : '#0f6b48', fontSize: 13, marginTop: 10 }}>{msg}</div>}
            </>
          )}
          {sel && preview && (
            <div>
              <h2 style={{ margin: '0 0 14px', fontSize: 16 }}>Pratinjau: {sel.name}</h2>
              <div style={{ maxWidth: 480, margin: '0 auto', background: '#f7f9fc', borderRadius: 12, padding: 14 }}>
                {Array.from(new Set(fields.map((f) => f.section || 'Umum'))).map((s) => (
                  <div key={s} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 10, padding: 12, marginBottom: 10 }}>
                    <h3 style={{ margin: '0 0 10px', fontSize: 13 }}>{s}</h3>
                    {fields.filter((f) => (f.section || 'Umum') === s).map((f) => (
                      <div key={f.field_key} style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{f.label}{f.is_required && ' *'}</div>
                        <div style={{ fontSize: 11, color: '#5b6b80', fontStyle: 'italic' }}>{f.field_type}{f.options_json?.source ? ' · ' + f.options_json.source : ''}{f.options_json?.options?.length ? ' · ' + f.options_json.options.length + ' opsi' : ''}</div>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}
