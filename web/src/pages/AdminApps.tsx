import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type App = { id: string; name: string; url: string; category: string; color: string | null; description: string | null; roles: string[]; is_active: boolean };
const cats = ['CHECKER','PK_NCUP','OPERASIONAL','ADMIN','LAIN'];
const rolesAll = ['PIC','ADMIN','MANAGER','SPV'];

export default function AdminApps() {
  const [rows, setRows] = useState<App[]>([]);
  const [draft, setDraft] = useState<Partial<App>>({ color: '#1769aa', roles: ['PIC'], category: '' });
  const [editId, setEditId] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() { const { data } = await supabase.from('external_apps').select('*').order('category'); setRows((data as App[]) ?? []); }
  useEffect(() => { load(); }, []);

  async function save() {
    setErr(''); setMsg('');
    if (!draft.name?.trim()) { setErr('Nama wajib'); return; }
    if (!draft.url?.trim() || !/^https?:\/\//i.test(draft.url)) { setErr('URL wajib diawali http:// atau https://'); return; }
    if (!draft.category) { setErr('Kategori wajib'); return; }
    const payload = { name: draft.name, url: draft.url, category: draft.category, color: draft.color, description: draft.description, roles: draft.roles };
    const { error } = editId
      ? await supabase.from('external_apps').update(payload).eq('id', editId)
      : await supabase.from('external_apps').insert(payload);
    if (error) { setErr(error.message); return; }
    setMsg(editId ? '✓ Diperbarui' : '✓ Ditambahkan'); setDraft({ color: '#1769aa', roles: ['PIC'], category: '' }); setEditId(null); load();
  }

  function exportCsv() {
    const header = 'name,url,category,color,description,roles,is_active';
    const lines = [header];
    rows.forEach((a) => lines.push([a.name, a.url, a.category, a.color || '', a.description || '', a.roles.join('|'), a.is_active].map((v) => JSON.stringify(v ?? '')).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edra_apps_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  }

  async function importCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) { setErr('File CSV kosong atau tidak ada data'); return; }
      const head = lines[0].split(/[,;\t]/).map((s) => s.trim().toLowerCase().replace(/^"|"$/g, ''));
      let ok = 0, failed = 0;
      for (const line of lines.slice(1)) {
        const cells = line.match(/(?:[^",]|"[^"]*")+/g)?.map((c) => c.trim().replace(/^"|"$/g, '')) || [];
        const o: Record<string, string> = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; });
        if (!o.name || !o.url || !o.category) { failed++; continue; }
        const payload = { name: o.name, url: o.url, category: o.category, color: o.color || '#1769aa', description: o.description || '', roles: (o.roles || 'PIC').split('|').map((r) => r.trim()).filter(Boolean), is_active: o.is_active !== 'false' };
        const { error } = await supabase.from('external_apps').insert(payload);
        if (error) failed++; else ok++;
      }
      setMsg('✓ ' + ok + ' diimpor, ' + failed + ' gagal'); load();
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Aplikasi eksternal</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Daftarkan aplikasi lain supaya muncul di Beranda PIC sesuai kategori</div></div>
        <div style={{ display: 'flex', gap: 6 }}>
          <label style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12, display: 'inline-flex', alignItems: 'center' }}>
            📥 Import CSV
            <input type="file" accept=".csv" onChange={importCsv} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
          <button type="button" onClick={exportCsv} style={{ minHeight: 36, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>⬇ Export CSV</button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 14, alignItems: 'start' }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {rows.map((a) => (
            <div key={a.id} style={{ display: 'flex', gap: 10, padding: 12, borderTop: '1px solid #e3e9f0', alignItems: 'center' }}>
              <span style={{ width: 36, height: 36, background: a.color || '#1769aa', color: '#fff', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{a.name[0]}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div><b>{a.name}</b> <span style={{ fontSize: 11, background: '#eef3f8', padding: '2px 6px', borderRadius: 4 }}>{a.category}</span> {!a.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}>· Nonaktif</span>}</div>
                <div style={{ fontSize: 11, color: '#5b6b80', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.url} · {a.roles.join(', ')}</div>
              </div>
              <a href={a.url} target="_blank" rel="noopener" style={{ padding: '6px 12px', background: '#1769aa', color: '#fff', borderRadius: 6, fontSize: 12, textDecoration: 'none', fontWeight: 700 }}>Buka</a>
              <button type="button" onClick={() => { setEditId(a.id); setDraft(a); }} style={{ padding: '6px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>Ubah</button>
              <button type="button" onClick={async () => { await supabase.from('external_apps').update({ is_active: !a.is_active }).eq('id', a.id); load(); }} style={{ padding: '6px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{a.is_active ? 'Off' : 'On'}</button>
            </div>
          ))}
          {rows.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Belum ada aplikasi.</div>}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, position: 'sticky', top: 60 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 14 }}>{editId ? 'Ubah aplikasi' : 'Tambah aplikasi'}</h3>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600 }}>Nama *<input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} /></label>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginTop: 8 }}>URL *<input value={draft.url || ''} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://..." style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} /></label>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginTop: 8 }}>Kategori *<select value={draft.category || ''} onChange={(e) => setDraft({ ...draft, category: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}><option value="">Pilih</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginTop: 8 }}>Deskripsi<input value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} /></label>
          <div style={{ fontSize: 12, fontWeight: 600, marginTop: 8 }}>Terlihat oleh</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
            {rolesAll.map((r) => {
              const on = draft.roles?.includes(r);
              return (
                <label key={r} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '6px 10px', border: '1px solid #cfd9e4', borderRadius: 6, fontSize: 12, background: on ? '#eaf3fb' : '#fff' }}>
                  <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, roles: on ? draft.roles!.filter((x) => x !== r) : [...(draft.roles || []), r] })} />{r}
                </label>
              );
            })}
          </div>
          {err && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 8 }}>{err}</div>}
          {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 8 }}>{msg}</div>}
          <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
            <button type="button" onClick={() => { setDraft({ color: '#1769aa', roles: ['PIC'], category: '' }); setEditId(null); setErr(''); setMsg(''); }} style={{ minHeight: 40, padding: '0 14px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, cursor: 'pointer' }}>Batal</button>
            <button type="button" onClick={save} style={{ flex: 1, minHeight: 40, background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>{editId ? 'Simpan' : 'Tambahkan'}</button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
