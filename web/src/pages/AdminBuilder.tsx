import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type T = { id: string; code: string; name: string; group_name: string | null; current_version: number; is_active: boolean; tone: string | null };
type OJ = { source?: string; options?: string[] } | null;
type VJ = { min?: number; max?: number; custom?: string } | null;
type F = { id?: string; template_id?: string; field_key: string; label: string; field_type: string; is_required: boolean; order_index: number; section: string | null; options_json: OJ; validation_json: VJ };
type G = { id: string; code: string; name: string };

const types = ['text','textarea','number','date','time','month','select','radio','checkbox','photo','signature'];
const tones = ['blue','green','orange','purple','amber','red'];
const masterCats = ['ekspedisi','plant','kendaraan','keterangan','severity','lokasi_penyok','kategori_cuci','kotor','hasil_cuci','ot_kategori','checker'];

type MasterOpt = { value: string; label: string; category: string };
type MasterItem = { kode: string; nama: string };

export default function AdminBuilder() {
  const [tpls, setTpls] = useState<T[]>([]);
  const [groups, setGroups] = useState<G[]>([]);
  const [sel, setSel] = useState<T | null>(null);
  const [fields, setFields] = useState<F[]>([]);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState<{ code: string; name: string; group_name: string; tone: string }>({ code: '', name: '', group_name: 'LAPORAN', tone: 'blue' });
  const [newErr, setNewErr] = useState('');
  const [importIdx, setImportIdx] = useState<number | null>(null);
  const [importText, setImportText] = useState('');
  const [importSaveMaster, setImportSaveMaster] = useState(false);
  const [importSaveCat, setImportSaveCat] = useState('ekspedisi');
  const [importMsg, setImportMsg] = useState('');
  const [masterPreview, setMasterPreview] = useState<{ src: string; items: string[] } | null>(null);

  async function load() {
    const [a, b] = await Promise.all([
      supabase.from('report_templates').select('*').order('name'),
      supabase.from('menu_groups').select('id,code,name').order('order_index')
    ]);
    setTpls((a.data as T[]) ?? []);
    setGroups((b.data as G[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!sel) { setFields([]); return; }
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
      if (!/^[a-z0-9_]+$/.test(f.field_key)) { setMsg('❌ field_key harus huruf kecil/angka/underscore: ' + f.field_key); return; }
    }
    await supabase.from('template_fields').delete().eq('template_id', sel.id);
    if (fields.length) {
      const insert = fields.map((f, i) => ({
        template_id: sel.id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required,
        order_index: i + 1, section: f.section || 'Umum', options_json: f.options_json, validation_json: f.validation_json
      }));
      const { error } = await supabase.from('template_fields').insert(insert);
      if (error) { setMsg('❌ ' + error.message); return; }
    }
    setMsg('✓ Form tersimpan. PIC langsung lihat perubahan.');
  }

  async function activate() {
    if (!sel) return;
    const { data, error } = await supabase.rpc('activate_template', { p_template_code: sel.code, p_snapshot: { fields } });
    setMsg(error ? '❌ ' + error.message : '✓ Diaktifkan sebagai v' + ((data as { current_version: number } | null)?.current_version ?? '?'));
    load();
  }

  async function createTpl() {
    setNewErr('');
    if (!draft.code.trim() || !/^[a-z0-9_]+$/.test(draft.code)) { setNewErr('Kode wajib huruf kecil/angka/underscore (mis. inspeksi)'); return; }
    if (!draft.name.trim()) { setNewErr('Nama wajib'); return; }
    if (tpls.some((t) => t.code === draft.code)) { setNewErr('Kode sudah dipakai'); return; }
    const { data, error } = await supabase.from('report_templates').insert({ code: draft.code, name: draft.name, group_name: draft.group_name, tone: draft.tone, is_active: true, current_version: 1 }).select().single();
    if (error) { setNewErr(error.message); return; }
    setShowNew(false); setDraft({ code: '', name: '', group_name: 'LAPORAN', tone: 'blue' });
    await load();
    const newTpl = data as T;
    setSel(newTpl);
    setMsg('✓ Template ' + newTpl.name + ' dibuat. Tambahkan field lalu Aktifkan versi.');
  }

  async function duplicateTpl() {
    if (!sel) return;
    const baseCode = sel.code + '_copy';
    let copyCode = baseCode, n = 1;
    while (tpls.some((t) => t.code === copyCode)) { copyCode = baseCode + n; n++; }
    const { data: newT, error } = await supabase.from('report_templates').insert({ code: copyCode, name: sel.name + ' (Copy)', group_name: sel.group_name, tone: sel.tone, is_active: true, current_version: 1 }).select().single();
    if (error) { setMsg('❌ ' + error.message); return; }
    if (fields.length) {
      await supabase.from('template_fields').insert(fields.map((f, i) => ({ template_id: (newT as T).id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required, order_index: i + 1, section: f.section || 'Umum', options_json: f.options_json, validation_json: f.validation_json })));
    }
    await load(); setSel(newT as T); setMsg('✓ Diduplikasi sebagai ' + copyCode);
  }

  async function toggleActive() {
    if (!sel) return;
    await supabase.from('report_templates').update({ is_active: !sel.is_active }).eq('id', sel.id);
    setMsg('✓ Template ' + (sel.is_active ? 'dinonaktifkan' : 'diaktifkan')); load(); setSel({ ...sel, is_active: !sel.is_active });
  }

  async function deleteTpl() {
    if (!sel) return;
    if (!confirm('HAPUS template "' + sel.name + '" dan SEMUA laporannya? Aksi ini TIDAK bisa dibatalkan.\n\nKetik OK untuk lanjut.')) return;
    const { error } = await supabase.from('report_templates').delete().eq('id', sel.id);
    if (error) { setMsg('❌ ' + error.message + ' (Catatan: kalau ada laporan aktif, nonaktifkan saja template.)'); return; }
    setSel(null); setFields([]); setMsg('✓ Template dihapus'); load();
  }

  function parseOpts(text: string): string[] { return text.split(/\n|,|;|\t/).map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean); }
  function optsText(f: F): string { return (f.options_json?.options || []).join('\n'); }

  async function previewMaster(src: string) {
    if (src === 'master_items') {
      const { data } = await supabase.from('master_items').select('kode,nama').eq('is_active', true).order('nama').limit(500);
      setMasterPreview({ src, items: ((data as MasterItem[]) ?? []).map((r) => r.kode + ' — ' + r.nama) });
    } else if (src.startsWith('master_options:')) {
      const cat = src.split(':')[1];
      const { data } = await supabase.from('master_options').select('value,label').eq('category', cat).eq('is_active', true).order('order_index').limit(500);
      setMasterPreview({ src, items: ((data as MasterOpt[]) ?? []).map((r) => r.label) });
    }
  }

  async function runImport() {
    if (importIdx == null) return;
    setImportMsg('');
    const opts = parseOpts(importText);
    if (!opts.length) { setImportMsg('❌ Tidak ada opsi terdeteksi. Pisahkan dengan baris baru, koma, titik koma, atau tab.'); return; }
    updF(importIdx, { options_json: { options: opts } });
    if (importSaveMaster) {
      const cat = importSaveCat;
      const { data: ex } = await supabase.from('master_options').select('label').eq('category', cat);
      const existing = new Set(((ex as { label: string }[]) ?? []).map((r) => r.label.toLowerCase()));
      const fresh = opts.filter((o) => !existing.has(o.toLowerCase()));
      if (fresh.length) {
        const start = (ex?.length ?? 0) + 1;
        await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: start + i, is_active: true })));
      }
      setImportMsg('✓ ' + opts.length + ' opsi diset. ' + fresh.length + ' juga ditambah ke Master: ' + cat + '.');
    } else {
      setImportMsg('✓ ' + opts.length + ' opsi diset.');
    }
    setTimeout(() => { setImportIdx(null); setImportText(''); setImportMsg(''); setImportSaveMaster(false); }, 1200);
  }

  async function saveOptsToMaster(opts: string[], cat: string) {
    const { data: ex } = await supabase.from('master_options').select('label').eq('category', cat);
    const existing = new Set(((ex as { label: string }[]) ?? []).map((r) => r.label.toLowerCase()));
    const fresh = opts.filter((o) => !existing.has(o.toLowerCase()));
    if (!fresh.length) { setMsg('ℹ Semua opsi sudah ada di Master: ' + cat); return; }
    const start = (ex?.length ?? 0) + 1;
    const { error } = await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: start + i, is_active: true })));
    setMsg(error ? '❌ ' + error.message : '✓ ' + fresh.length + ' opsi ditambah ke Master: ' + cat);
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length > 1 && /[,;\t]/.test(lines[0])) {
        const firstCol = lines.slice(1).map((l) => l.split(/[,;\t]/)[0].trim().replace(/^"|"$/g, '')).filter(Boolean);
        setImportText(firstCol.join('\n'));
      } else {
        setImportText(text);
      }
    };
    reader.readAsText(file);
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Template & Form</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Buat form baru tanpa coding. Dukung opsi manual atau tarik dari Master Data.</div></div>
        <div style={{ display: 'flex', gap: 8 }}>
          {sel && <button type="button" onClick={() => setPreview(!preview)} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: preview ? '#102b46' : '#fff', color: preview ? '#fff' : '#172536', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>{preview ? '← Kembali edit' : 'Pratinjau →'}</button>}
          <button type="button" onClick={() => setShowNew(true)} style={{ minHeight: 36, padding: '0 16px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Buat Form Baru</button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '240px 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {tpls.map((t) => (
            <button key={t.id} type="button" onClick={() => { setSel(t); setPreview(false); setMsg(''); }} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: sel?.id === t.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
              <b>{t.name}</b><div style={{ fontSize: 11, color: '#5b6b80' }}>{t.code} · v{t.current_version}{!t.is_active && ' · Nonaktif'}</div>
            </button>
          ))}
          {tpls.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 13 }}>Belum ada template. Klik "+ Buat Form Baru".</div>}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          {!sel && <div style={{ color: '#5b6b80', padding: 20, textAlign: 'center' }}>Pilih template di kiri atau klik "+ Buat Form Baru" untuk membuat form baru.</div>}
          {sel && !preview && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8, flexWrap: 'wrap' }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>{sel.name} <span style={{ fontSize: 12, color: '#5b6b80' }}>v{sel.current_version} · {fields.length} field</span></h2>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" onClick={duplicateTpl} title="Duplikasi template" style={{ minHeight: 36, padding: '0 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>⧉ Duplikasi</button>
                  <button type="button" onClick={toggleActive} style={{ minHeight: 36, padding: '0 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>{sel.is_active ? 'Nonaktifkan' : 'Aktifkan template'}</button>
                  <button type="button" onClick={deleteTpl} style={{ minHeight: 36, padding: '0 12px', border: '1px solid #c43d42', background: '#fff', color: '#a8292f', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>🗑 Hapus</button>
                  <button type="button" onClick={save} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Simpan field</button>
                  <button type="button" onClick={activate} style={{ minHeight: 36, padding: '0 14px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Aktifkan versi baru</button>
                </div>
              </div>
              {fields.length === 0 && (
                <div style={{ padding: 30, textAlign: 'center', color: '#5b6b80', border: '1px dashed #cfd9e4', borderRadius: 10, marginBottom: 10 }}>
                  Belum ada field. Klik "+ Tambah field" di bawah untuk mulai.
                </div>
              )}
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
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
                          <div style={{ fontSize: 11, fontWeight: 700, color: '#5b6b80' }}>Opsi pilihan {f.options_json?.options?.length ? '(' + f.options_json.options.length + ')' : ''}</div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button type="button" onClick={() => { setImportIdx(i); setImportText(optsText(f)); setImportMsg(''); setImportSaveMaster(false); }} style={{ padding: '4px 10px', border: '1px solid #16845b', background: '#fff', color: '#0f6b48', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>📥 Import Opsi</button>
                            {(!src || src === '') && f.options_json?.options?.length ? (
                              <button type="button" onClick={async () => {
                                const cat = prompt('Simpan ke Master kategori (pilih atau ketik baru):\n' + masterCats.join(', '), masterCats[0]);
                                if (cat && cat.trim()) await saveOptsToMaster(f.options_json!.options!, cat.trim().toLowerCase());
                              }} style={{ padding: '4px 10px', border: '1px solid #1769aa', background: '#fff', color: '#1769aa', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>⬆ Simpan ke Master</button>
                            ) : null}
                            {src && (
                              <button type="button" onClick={() => previewMaster(src)} style={{ padding: '4px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>👁 Preview</button>
                            )}
                          </div>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '220px 1fr', gap: 8 }}>
                          <select value={src.startsWith('master_options:') ? src : src === 'master_items' ? 'master_items' : 'manual'} onChange={(e) => {
                            const val = e.target.value;
                            if (val === 'manual') updF(i, { options_json: { options: f.options_json?.options || [] } });
                            else if (val === 'master_items') updF(i, { options_json: { source: 'master_items' } });
                            else updF(i, { options_json: { source: val } });
                          }} style={{ minHeight: 34, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                            <option value="manual">Manual (ketik / import)</option>
                            <option value="master_items">📦 Master Item (pipa)</option>
                            {masterCats.map((c) => <option key={c} value={'master_options:' + c}>🏷 Master: {c}</option>)}
                          </select>
                          {(!src || src === '') ? (
                            <textarea value={optsText(f)} onChange={(e) => updF(i, { options_json: { options: parseOpts(e.target.value) } })} placeholder="Satu opsi per baris (atau tekan 📥 Import)" rows={3} style={{ border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, fontSize: 12 }} />
                          ) : (
                            <div style={{ padding: 10, color: '#5b6b80', fontSize: 12, fontStyle: 'italic', background: '#eaf3fb', borderRadius: 6 }}>
                              Opsi terhubung ke <b>{src}</b>. Sinkron otomatis saat Master Data berubah. Kelola di <b>Admin → Master Data</b>.
                            </div>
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
                {fields.length === 0 && <div style={{ textAlign: 'center', padding: 20, color: '#5b6b80' }}>Belum ada field untuk dipratinjau.</div>}
              </div>
            </div>
          )}
        </div>
      </div>

      {importIdx != null && (
        <div onClick={() => setImportIdx(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>📥 Import Opsi Field</h2>
              <button type="button" onClick={() => setImportIdx(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 10 }}>
              Field: <b>{fields[importIdx]?.label}</b>. Paste atau upload file CSV/TXT. Pemisah bisa baris baru, koma, titik koma, atau tab. Kalau ada header (koma/tab di baris pertama), hanya kolom pertama diambil.
            </div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Upload file
              <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileImport} style={{ display: 'block', marginTop: 4, fontSize: 12 }} />
            </label>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginTop: 10 }}>Atau paste di sini
              <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={10} placeholder={'Contoh:\nSICOA\nKAMADJAJA\nMJI\nATAU: sicoa,kamadjaja,mji'} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 10, marginTop: 4, boxSizing: 'border-box', fontSize: 12, fontFamily: 'ui-monospace,monospace' }} autoFocus />
            </label>
            {importText && (
              <div style={{ marginTop: 8, padding: 8, background: '#eaf3fb', borderRadius: 6, fontSize: 11, color: '#1769aa' }}>
                📋 Terdeteksi <b>{parseOpts(importText).length}</b> opsi: {parseOpts(importText).slice(0, 5).join(', ')}{parseOpts(importText).length > 5 && '...'}
              </div>
            )}
            <div style={{ marginTop: 12, padding: 10, background: '#f7f9fc', borderRadius: 6 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, fontWeight: 600 }}>
                <input type="checkbox" checked={importSaveMaster} onChange={(e) => setImportSaveMaster(e.target.checked)} />
                Juga simpan ke Master Data (reusable di form lain)
              </label>
              {importSaveMaster && (
                <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: '#5b6b80' }}>Kategori:</span>
                  <select value={importSaveCat} onChange={(e) => setImportSaveCat(e.target.value)} style={{ flex: 1, minHeight: 34, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px' }}>
                    {masterCats.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input value={importSaveCat} onChange={(e) => setImportSaveCat(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} placeholder="atau kategori baru" style={{ flex: 1, minHeight: 34, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', fontFamily: 'ui-monospace,monospace', fontSize: 11 }} />
                </div>
              )}
            </div>
            {importMsg && <div style={{ color: importMsg.startsWith('❌') ? '#a8292f' : '#0f6b48', fontSize: 12, marginTop: 10, padding: 8, background: importMsg.startsWith('❌') ? '#fdecec' : '#e9f7f1', borderRadius: 6 }}>{importMsg}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setImportIdx(null)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={runImport} disabled={!importText.trim()} style={{ flex: 1, minHeight: 44, background: importText.trim() ? '#16845b' : '#9db5c7', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: importText.trim() ? 'pointer' : 'default' }}>Import {parseOpts(importText).length} opsi</button>
            </div>
          </div>
        </div>
      )}

      {masterPreview && (
        <div onClick={() => setMasterPreview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 20, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👁 Preview: {masterPreview.src}</h3>
              <button type="button" onClick={() => setMasterPreview(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 8 }}>{masterPreview.items.length} opsi aktif. Yang PIC akan lihat di form:</div>
            <div style={{ overflowY: 'auto', border: '1px solid #e3e9f0', borderRadius: 8 }}>
              {masterPreview.items.map((o, i) => <div key={i} style={{ padding: '8px 12px', borderTop: i ? '1px solid #e3e9f0' : 0, fontSize: 13 }}>{o}</div>)}
              {masterPreview.items.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 13 }}>Master kosong. Tambah data di Admin → Master Data dulu.</div>}
            </div>
          </div>
        </div>
      )}

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Buat Form Baru</h2>
              <button type="button" onClick={() => setShowNew(false)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 14 }}>Form baru akan muncul di menu PIC dan dashboard SPV otomatis. Kode harus unik dan hanya huruf kecil/angka/underscore.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Kode unik *
                <input value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} placeholder="mis. inspeksi, audit_5r, komplain" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} autoFocus />
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Nama tampilan *
                <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Inspeksi Harian, Audit 5R" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Grup menu
                <select value={draft.group_name} onChange={(e) => setDraft({ ...draft, group_name: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }}>
                  {Array.from(new Set(['LAPORAN', 'OPERASIONAL', 'QC', 'UTILITY', ...groups.map((g) => g.name)])).map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Warna tema
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {tones.map((t) => {
                    const colorMap: Record<string, string> = { blue: '#1769aa', green: '#16845b', orange: '#bd6a17', purple: '#7351b5', amber: '#d98a2b', red: '#c43d42' };
                    return (
                      <button key={t} type="button" onClick={() => setDraft({ ...draft, tone: t })} style={{ width: 40, height: 40, border: draft.tone === t ? '3px solid #102b46' : '1px solid #cfd9e4', background: colorMap[t], borderRadius: 8, cursor: 'pointer' }} title={t} />
                    );
                  })}
                </div>
              </label>
              {newErr && <div style={{ color: '#a8292f', fontSize: 12 }}>{newErr}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              <button type="button" onClick={() => setShowNew(false)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={createTpl} style={{ flex: 1, minHeight: 44, background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Buat & Mulai Edit Field</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
