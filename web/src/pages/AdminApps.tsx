import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';

type App = { id: string; name: string; url: string; category: string; color: string | null; description: string | null; roles: string[]; is_active: boolean };
const cats = ['CHECKER','PK_NCUP','OPERASIONAL','ADMIN','LAIN'];
const rolesAll = ['PIC','ADMIN','MANAGER','SPV'];

export default function AdminApps() {
  const [rows, setRows] = useState<App[]>([]);
  const [draft, setDraft] = useState<Partial<App>>({ color: 'var(--success)', roles: ['PIC'], category: '' });
  const [editId, setEditId] = useState<string | null>(null);

  async function load() { const { data } = await supabase.from('external_apps').select('*').order('category'); setRows((data as App[]) ?? []); }
  useEffect(() => { load(); }, []);

  async function save() {
    if (!draft.name?.trim()) { toast.error('Nama wajib'); return; }
    if (!draft.url?.trim() || !/^https?:\/\//i.test(draft.url)) { toast.error('URL wajib diawali http:// atau https://'); return; }
    if (!draft.category) { toast.error('Kategori wajib'); return; }
    const payload = { name: draft.name, url: draft.url, category: draft.category, color: draft.color, description: draft.description, roles: draft.roles };
    const { error } = editId
      ? await supabase.from('external_apps').update(payload).eq('id', editId)
      : await supabase.from('external_apps').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(editId ? 'Diperbarui' : 'Ditambahkan');
    setDraft({ color: 'var(--success)', roles: ['PIC'], category: '' }); setEditId(null); load();
  }

  function exportCsv() {
    const header = 'name,url,category,color,description,roles,is_active';
    const lines = [header];
    rows.forEach((a) => lines.push([a.name, a.url, a.category, a.color || '', a.description || '', a.roles.join('|'), a.is_active].map((v) => JSON.stringify(v ?? '')).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edra_apps_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    toast.success(rows.length + ' app di-export');
  }

  async function importCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) { toast.error('File CSV kosong'); return; }
      const head = lines[0].split(/[,;\t]/).map((s) => s.trim().toLowerCase().replace(/^"|"$/g, ''));
      let ok = 0, failed = 0;
      for (const line of lines.slice(1)) {
        const cells = line.match(/(?:[^",]|"[^"]*")+/g)?.map((c) => c.trim().replace(/^"|"$/g, '')) || [];
        const o: Record<string, string> = {}; head.forEach((h, i) => { o[h] = cells[i] || ''; });
        if (!o.name || !o.url || !o.category) { failed++; continue; }
        const payload = { name: o.name, url: o.url, category: o.category, color: o.color || 'var(--success)', description: o.description || '', roles: (o.roles || 'PIC').split('|').map((r) => r.trim()).filter(Boolean), is_active: o.is_active !== 'false' };
        const { error } = await supabase.from('external_apps').insert(payload);
        if (error) failed++; else ok++;
      }
      toast.success(ok + ' diimpor, ' + failed + ' gagal'); load();
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Aplikasi Eksternal</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Daftarkan aplikasi lain supaya muncul di Beranda PIC.</div>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <label className="btn" style={{ position: 'relative', cursor: 'pointer' }}>
            <Icon.Upload size={13} /> Import
            <input type="file" accept=".csv" onChange={importCsv} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
          <button type="button" onClick={exportCsv} className="btn"><Icon.Download size={13} /> Export</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 12, alignItems: 'start' }}>
        {/* List */}
        {rows.length === 0 ? (
          <div className="card"><EmptyState icon={Icon.External} title="Belum ada aplikasi" description="Daftarkan aplikasi warehouse lain supaya PIC bisa buka dari Beranda." /></div>
        ) : (
          <div className="card" style={{ overflow: 'hidden' }}>
            {rows.map((a, i) => (
              <div key={a.id} style={{ display: 'flex', gap: 10, padding: 10, borderTop: i ? 'var(--border)' : 0, alignItems: 'center' }}>
                <span style={{ width: 32, height: 32, background: a.color || 'var(--accent)', color: '#fff', borderRadius: 'var(--r-md)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, fontSize: 13, flexShrink: 0 }}>{a.name[0]}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 13 }}>{a.name}</b>
                    <span className="badge">{a.category}</span>
                    {!a.is_active && <span className="badge badge-danger">Nonaktif</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: 2 }}>{a.url} · {a.roles.join(', ')}</div>
                </div>
                <a href={a.url} target="_blank" rel="noopener" className="btn btn-primary" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>Buka</a>
                <button type="button" onClick={() => { setEditId(a.id); setDraft(a); }} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>Edit</button>
                <button type="button" onClick={async () => { await supabase.from('external_apps').update({ is_active: !a.is_active }).eq('id', a.id); load(); }} className="btn" style={{ height: 28, padding: '0 8px', fontSize: 11 }}>{a.is_active ? 'Off' : 'On'}</button>
              </div>
            ))}
          </div>
        )}

        {/* Form */}
        <div className="card" style={{ padding: 14, position: 'sticky', top: 60 }}>
          <h2 style={{ marginBottom: 12 }}>{editId ? 'Edit Aplikasi' : 'Tambah Aplikasi'}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
              Nama *
              <input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="input" style={{ marginTop: 4 }} />
            </label>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
              URL *
              <input value={draft.url || ''} onChange={(e) => setDraft({ ...draft, url: e.target.value })} placeholder="https://..." className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
            </label>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
              Kategori *
              <select value={draft.category || ''} onChange={(e) => setDraft({ ...draft, category: e.target.value })} className="input" style={{ marginTop: 4 }}>
                <option value="">Pilih</option>
                {cats.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
              Deskripsi
              <input value={draft.description || ''} onChange={(e) => setDraft({ ...draft, description: e.target.value })} className="input" style={{ marginTop: 4 }} />
            </label>
            <div>
              <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 4 }}>Terlihat oleh</div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {rolesAll.map((r) => {
                  const on = draft.roles?.includes(r);
                  return (
                    <label key={r} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '4px 8px', border: on ? '1px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-sm)', fontSize: 11, background: on ? 'var(--accent-soft)' : '#fff', color: on ? 'var(--accent-text)' : 'var(--gray-700)', cursor: 'pointer' }}>
                      <input type="checkbox" checked={on} onChange={() => setDraft({ ...draft, roles: on ? draft.roles!.filter((x) => x !== r) : [...(draft.roles || []), r] })} />
                      {r}
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
            <button type="button" onClick={() => { setDraft({ color: 'var(--success)', roles: ['PIC'], category: '' }); setEditId(null); }} className="btn">Batal</button>
            <button type="button" onClick={save} className="btn btn-primary" style={{ flex: 1 }}>{editId ? 'Simpan' : 'Tambahkan'}</button>
          </div>
        </div>
      </div>
    </Shell>
  );
}
