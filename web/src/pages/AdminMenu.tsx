import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type G = { id: string; code: string; name: string; order_index: number; is_active: boolean };
type I = { id: string; group_id: string; code: string; label: string; order_index: number; is_active: boolean; template_code: string | null };
type T = { code: string; name: string };
type W = { id: string; code: string; name: string; is_active: boolean };
type Mode = { kind: 'group'; data?: G } | { kind: 'item'; group_id: string; data?: I } | { kind: 'warehouse'; data?: W } | null;

export default function AdminMenu() {
  const [groups, setGroups] = useState<G[]>([]);
  const [items, setItems] = useState<I[]>([]);
  const [templates, setTemplates] = useState<T[]>([]);
  const [warehouses, setWarehouses] = useState<W[]>([]);
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<'menu'|'warehouse'>('menu');
  const [modal, setModal] = useState<Mode>(null);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [err, setErr] = useState('');

  async function load() {
    const [g, i, t, w] = await Promise.all([
      supabase.from('menu_groups').select('*').order('order_index'),
      supabase.from('menu_items').select('*').order('order_index'),
      supabase.from('report_templates').select('code,name').eq('is_active', true).order('name'),
      supabase.from('warehouses').select('*').order('name')
    ]);
    setGroups((g.data as G[]) ?? []);
    setItems((i.data as I[]) ?? []);
    setTemplates((t.data as T[]) ?? []);
    setWarehouses((w.data as W[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  function openNewGroup() { setModal({ kind: 'group' }); setDraft({ name: '', code: '' }); setErr(''); }
  function openEditGroup(g: G) { setModal({ kind: 'group', data: g }); setDraft({ name: g.name, code: g.code }); setErr(''); }
  function openNewItem(group_id: string) { setModal({ kind: 'item', group_id }); setDraft({ label: '', code: '', template_code: '' }); setErr(''); }
  function openEditItem(it: I) { setModal({ kind: 'item', group_id: it.group_id, data: it }); setDraft({ label: it.label, code: it.code, template_code: it.template_code || '' }); setErr(''); }
  function openNewWh() { setModal({ kind: 'warehouse' }); setDraft({ code: '', name: '' }); setErr(''); }
  function openEditWh(w: W) { setModal({ kind: 'warehouse', data: w }); setDraft({ code: w.code, name: w.name }); setErr(''); }

  async function toggleItem(it: I) { await supabase.from('menu_items').update({ is_active: !it.is_active }).eq('id', it.id); load(); }
  async function toggleGroup(g: G) { await supabase.from('menu_groups').update({ is_active: !g.is_active }).eq('id', g.id); load(); }
  async function toggleWh(w: W) { await supabase.from('warehouses').update({ is_active: !w.is_active }).eq('id', w.id); load(); }

  async function moveGroup(g: G, dir: -1 | 1) {
    const sorted = [...groups].sort((a, b) => a.order_index - b.order_index);
    const i = sorted.findIndex((x) => x.id === g.id);
    const j = i + dir; if (j < 0 || j >= sorted.length) return;
    await Promise.all([
      supabase.from('menu_groups').update({ order_index: sorted[j].order_index }).eq('id', g.id),
      supabase.from('menu_groups').update({ order_index: sorted[i].order_index }).eq('id', sorted[j].id)
    ]);
    load();
  }
  async function moveItem(it: I, dir: -1 | 1) {
    const sorted = items.filter((x) => x.group_id === it.group_id).sort((a, b) => a.order_index - b.order_index);
    const i = sorted.findIndex((x) => x.id === it.id);
    const j = i + dir; if (j < 0 || j >= sorted.length) return;
    await Promise.all([
      supabase.from('menu_items').update({ order_index: sorted[j].order_index }).eq('id', it.id),
      supabase.from('menu_items').update({ order_index: sorted[i].order_index }).eq('id', sorted[j].id)
    ]);
    load();
  }
  async function deleteGroup(g: G) {
    if (!confirm('Hapus grup "' + g.name + '"? Item di dalamnya akan jadi tanpa grup.')) return;
    const { error } = await supabase.from('menu_groups').delete().eq('id', g.id);
    setMsg(error ? '❌ ' + error.message : '✓ Grup dihapus'); load();
  }
  async function deleteItem(it: I) {
    if (!confirm('Hapus menu item "' + it.label + '"?')) return;
    const { error } = await supabase.from('menu_items').delete().eq('id', it.id);
    setMsg(error ? '❌ ' + error.message : '✓ Item dihapus'); load();
  }
  async function deleteWh(w: W) {
    if (!confirm('HAPUS gudang "' + w.name + '"? Aksi ini bisa gagal jika sudah ada laporan terhubung. Lebih aman: Nonaktifkan.\n\nKetik OK untuk lanjut.')) return;
    const { error } = await supabase.from('warehouses').delete().eq('id', w.id);
    setMsg(error ? '❌ ' + error.message + ' (gunakan Nonaktifkan saja)' : '✓ Gudang dihapus'); load();
  }

  async function saveModal() {
    setErr('');
    if (!modal) return;
    if (modal.kind === 'group') {
      const name = draft.name.trim();
      if (!name) { setErr('Nama wajib'); return; }
      const code = (draft.code || name).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      if (!code) { setErr('Kode tidak valid'); return; }
      if (groups.some((g) => g.code === code && g.id !== modal.data?.id)) { setErr('Kode sudah dipakai grup lain'); return; }
      if (modal.data) {
        const { error } = await supabase.from('menu_groups').update({ name, code }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        setMsg('✓ Grup diupdate');
      } else {
        const { error } = await supabase.from('menu_groups').insert({ code, name, order_index: groups.length + 1, is_active: true });
        if (error) { setErr(error.message); return; }
        setMsg('✓ Grup ' + name + ' dibuat');
      }
    } else if (modal.kind === 'item') {
      const label = draft.label.trim();
      if (!label) { setErr('Label wajib'); return; }
      const code = (draft.code || label).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      if (items.some((i) => i.code === code && i.id !== modal.data?.id)) { setErr('Kode sudah dipakai item lain'); return; }
      const template_code = draft.template_code || null;
      if (modal.data) {
        const { error } = await supabase.from('menu_items').update({ label, code, template_code }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        setMsg('✓ Item diupdate');
      } else {
        const inGroup = items.filter((i) => i.group_id === modal.group_id).length;
        const { error } = await supabase.from('menu_items').insert({ group_id: modal.group_id, code, label, template_code, order_index: inGroup + 1, is_active: true });
        if (error) { setErr(error.message); return; }
        setMsg('✓ Item ' + label + ' dibuat');
      }
    } else if (modal.kind === 'warehouse') {
      const code = draft.code.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      const name = draft.name.trim();
      if (!code) { setErr('Kode wajib'); return; }
      if (!name) { setErr('Nama wajib'); return; }
      if (warehouses.some((w) => w.code === code && w.id !== modal.data?.id)) { setErr('Kode sudah dipakai warehouse lain'); return; }
      if (modal.data) {
        const { error } = await supabase.from('warehouses').update({ code, name }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        setMsg('✓ Gudang diupdate');
      } else {
        const { error } = await supabase.from('warehouses').insert({ code, name, is_active: true });
        if (error) { setErr(error.message); return; }
        setMsg('✓ Gudang ' + name + ' dibuat');
      }
    }
    setModal(null); setDraft({}); load();
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Menu, Grup & Gudang</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Atur navigasi PIC, kelompokkan form, dan daftar warehouse</div></div>
        {tab === 'menu' && <button type="button" onClick={openNewGroup} style={{ minHeight: 40, padding: '0 16px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Grup Baru</button>}
        {tab === 'warehouse' && <button type="button" onClick={openNewWh} style={{ minHeight: 40, padding: '0 16px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Gudang Baru</button>}
      </div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
        {(['menu','warehouse'] as const).map((v) => (
          <button key={v} type="button" onClick={() => setTab(v)} style={{ minHeight: 36, padding: '0 16px', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', background: tab === v ? '#102b46' : '#eef3f8', color: tab === v ? '#fff' : '#45566b' }}>{v === 'menu' ? 'Menu & Grup' : 'Warehouse'}</button>
        ))}
      </div>

      {tab === 'menu' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {groups.map((g) => (
            <div key={g.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #e3e9f0', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <div><b>{g.name}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{g.code} · urutan {g.order_index}</span>{!g.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}</div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={() => moveGroup(g, -1)} title="Naik" style={{ width: 30, height: 30, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer' }}>▲</button>
                  <button type="button" onClick={() => moveGroup(g, 1)} title="Turun" style={{ width: 30, height: 30, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer' }}>▼</button>
                  <button type="button" onClick={() => openNewItem(g.id)} style={{ padding: '6px 12px', border: '1px solid #16845b', background: '#fff', color: '#0f6b48', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>+ Item</button>
                  <button type="button" onClick={() => openEditGroup(g)} title="Edit nama/kode" style={{ padding: '6px 12px', border: '1px solid #1769aa', background: '#fff', color: '#1769aa', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>✏ Edit</button>
                  <button type="button" onClick={() => toggleGroup(g)} style={{ padding: '6px 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{g.is_active ? 'Off' : 'On'}</button>
                  <button type="button" onClick={() => deleteGroup(g)} title="Hapus grup" style={{ padding: '6px 12px', border: '1px solid #c43d42', background: '#fff', color: '#a8292f', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>🗑</button>
                </div>
              </div>
              {items.filter((i) => i.group_id === g.id).map((it) => (
                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderTop: '1px solid #e3e9f0', fontSize: 13, alignItems: 'center', gap: 8 }}>
                  <div style={{ flex: 1 }}><b>{it.label}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{it.code}{it.template_code ? ' · tpl:' + it.template_code : ''}</span>{!it.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}</div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" onClick={() => moveItem(it, -1)} title="Naik" style={{ width: 26, height: 26, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 4, cursor: 'pointer', fontSize: 10 }}>▲</button>
                    <button type="button" onClick={() => moveItem(it, 1)} title="Turun" style={{ width: 26, height: 26, border: '1px solid #cfd9e4', background: '#fff', borderRadius: 4, cursor: 'pointer', fontSize: 10 }}>▼</button>
                    <button type="button" onClick={() => openEditItem(it)} title="Edit" style={{ padding: '4px 10px', border: '1px solid #1769aa', background: '#fff', color: '#1769aa', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>✏ Edit</button>
                    <button type="button" onClick={() => toggleItem(it)} style={{ padding: '4px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{it.is_active ? 'Off' : 'On'}</button>
                    <button type="button" onClick={() => deleteItem(it)} title="Hapus item" style={{ padding: '4px 10px', border: '1px solid #c43d42', background: '#fff', color: '#a8292f', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>🗑</button>
                  </div>
                </div>
              ))}
              {items.filter((i) => i.group_id === g.id).length === 0 && <div style={{ padding: 14, textAlign: 'center', color: '#5b6b80', fontSize: 12 }}>Belum ada item. Klik "+ Item" di atas.</div>}
            </div>
          ))}
          {groups.length === 0 && <div style={{ background: '#fff', border: '1px dashed #cfd9e4', borderRadius: 12, padding: 40, textAlign: 'center', color: '#5b6b80' }}>Belum ada grup. Klik "+ Grup Baru".</div>}
        </div>
      )}

      {tab === 'warehouse' && (
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {warehouses.map((w) => (
            <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid #e3e9f0', alignItems: 'center', gap: 8 }}>
              <div><b>{w.name}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{w.code}</span>{!w.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" onClick={() => openEditWh(w)} title="Edit nama/kode" style={{ padding: '6px 12px', border: '1px solid #1769aa', background: '#fff', color: '#1769aa', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 700 }}>✏ Edit</button>
                <button type="button" onClick={() => toggleWh(w)} style={{ padding: '6px 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{w.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
                <button type="button" onClick={() => deleteWh(w)} title="Hapus gudang (bisa gagal jika ada laporan)" style={{ padding: '6px 12px', border: '1px solid #c43d42', background: '#fff', color: '#a8292f', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>🗑</button>
              </div>
            </div>
          ))}
          {warehouses.length === 0 && <div style={{ padding: 40, textAlign: 'center', color: '#5b6b80' }}>Belum ada gudang. Klik "+ Gudang Baru".</div>}
        </div>
      )}

      {msg && <div style={{ color: msg.startsWith('❌') ? '#a8292f' : '#0f6b48', fontSize: 13, marginTop: 14, padding: '8px 12px', background: msg.startsWith('❌') ? '#fdecec' : '#e9f7f1', borderRadius: 6 }}>{msg}</div>}

      {modal && (
        <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>
                {modal.kind === 'group' && (modal.data ? '✏ Edit Grup' : '+ Grup Baru')}
                {modal.kind === 'item' && (modal.data ? '✏ Edit Menu Item' : '+ Menu Item Baru')}
                {modal.kind === 'warehouse' && (modal.data ? '✏ Edit Gudang' : '+ Gudang Baru')}
              </h2>
              <button type="button" onClick={() => setModal(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>

            {modal.kind === 'group' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama grup *<input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Quality Control" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} autoFocus /></label>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Kode (opsional, auto dari nama)<input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="QC" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} /></label>
              </div>
            )}

            {modal.kind === 'item' && (
              <>
                <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 10 }}>Di grup: <b>{groups.find((g) => g.id === modal.group_id)?.name}</b></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Label *<input value={draft.label || ''} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="mis. Inspeksi Harian" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} autoFocus /></label>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Link ke template<select value={draft.template_code || ''} onChange={(e) => setDraft({ ...draft, template_code: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }}><option value="">(tidak link)</option>{templates.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></label>
                  <label style={{ fontSize: 12, fontWeight: 600 }}>Kode (opsional)<input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="auto dari label" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} /></label>
                </div>
              </>
            )}

            {modal.kind === 'warehouse' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Kode *<input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="mis. BGR, SBY, JKT" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} autoFocus /></label>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Nama lengkap *<input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Plant Bogor" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} /></label>
              </div>
            )}

            {err && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 10 }}>{err}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              <button type="button" onClick={() => setModal(null)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={saveModal} style={{ flex: 1, minHeight: 44, background: modal.data ? '#1769aa' : '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>{modal.data ? 'Simpan Perubahan' : 'Buat'}</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
