import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';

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
    if (error) toast.error(error.message); else { toast.success('Grup dihapus'); load(); }
  }
  async function deleteItem(it: I) {
    if (!confirm('Hapus menu item "' + it.label + '"?')) return;
    const { error } = await supabase.from('menu_items').delete().eq('id', it.id);
    if (error) toast.error(error.message); else { toast.success('Item dihapus'); load(); }
  }
  async function deleteWh(w: W) {
    if (!confirm('HAPUS gudang "' + w.name + '"? Bisa gagal jika sudah ada laporan terhubung. Lebih aman: Nonaktifkan.')) return;
    const { error } = await supabase.from('warehouses').delete().eq('id', w.id);
    if (error) toast.error(error.message + ' (pakai Nonaktifkan saja)'); else { toast.success('Gudang dihapus'); load(); }
  }

  async function saveModal() {
    setErr('');
    if (!modal) return;
    if (modal.kind === 'group') {
      const name = draft.name.trim();
      if (!name) { setErr('Nama wajib'); return; }
      const code = (draft.code || name).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      if (!code) { setErr('Kode tidak valid'); return; }
      if (groups.some((g) => g.code === code && g.id !== modal.data?.id)) { setErr('Kode sudah dipakai'); return; }
      if (modal.data) {
        const { error } = await supabase.from('menu_groups').update({ name, code }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        toast.success('Grup diperbarui');
      } else {
        const { error } = await supabase.from('menu_groups').insert({ code, name, order_index: groups.length + 1, is_active: true });
        if (error) { setErr(error.message); return; }
        toast.success('Grup ' + name + ' dibuat');
      }
    } else if (modal.kind === 'item') {
      const label = draft.label.trim();
      if (!label) { setErr('Label wajib'); return; }
      const code = (draft.code || label).toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      if (items.some((i) => i.code === code && i.id !== modal.data?.id)) { setErr('Kode sudah dipakai'); return; }
      const template_code = draft.template_code || null;
      if (modal.data) {
        const { error } = await supabase.from('menu_items').update({ label, code, template_code }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        toast.success('Item diperbarui');
      } else {
        const inGroup = items.filter((i) => i.group_id === modal.group_id).length;
        const { error } = await supabase.from('menu_items').insert({ group_id: modal.group_id, code, label, template_code, order_index: inGroup + 1, is_active: true });
        if (error) { setErr(error.message); return; }
        toast.success('Item ' + label + ' dibuat');
      }
    } else if (modal.kind === 'warehouse') {
      const code = draft.code.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
      const name = draft.name.trim();
      if (!code) { setErr('Kode wajib'); return; }
      if (!name) { setErr('Nama wajib'); return; }
      if (warehouses.some((w) => w.code === code && w.id !== modal.data?.id)) { setErr('Kode sudah dipakai'); return; }
      if (modal.data) {
        const { error } = await supabase.from('warehouses').update({ code, name }).eq('id', modal.data.id);
        if (error) { setErr(error.message); return; }
        toast.success('Gudang diperbarui');
      } else {
        const { error } = await supabase.from('warehouses').insert({ code, name, is_active: true });
        if (error) { setErr(error.message); return; }
        toast.success('Gudang ' + name + ' dibuat');
      }
    }
    setModal(null); setDraft({}); load();
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 12, flexWrap: 'wrap' }}>
        <div>
          <h1>Menu, Grup & Gudang</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Atur navigasi PIC, kelompokkan form, dan daftar warehouse.</div>
        </div>
        {tab === 'menu' && <button type="button" onClick={openNewGroup} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Grup Baru</button>}
        {tab === 'warehouse' && <button type="button" onClick={openNewWh} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Gudang Baru</button>}
      </div>

      <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2, marginBottom: 14 }}>
        {(['menu','warehouse'] as const).map((v) => (
          <button key={v} type="button" onClick={() => setTab(v)} style={{ height: 28, padding: '0 14px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: tab === v ? 'var(--gray-100)' : 'transparent', color: tab === v ? 'var(--gray-900)' : 'var(--gray-600)' }}>{v === 'menu' ? 'Menu & Grup' : 'Warehouse'}</button>
        ))}
      </div>

      {tab === 'menu' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {groups.map((g) => (
            <div key={g.id} className="card" style={{ overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderBottom: 'var(--border)', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 13 }}>{g.name}</b>
                    <span style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{g.code}</span>
                    {!g.is_active && <span className="badge badge-danger">Nonaktif</span>}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" onClick={() => moveGroup(g, -1)} title="Naik" className="edra-icon-btn" style={{ width: 26, height: 26, border: 'var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: 11, color: 'var(--gray-600)' }}>↑</button>
                  <button type="button" onClick={() => moveGroup(g, 1)} title="Turun" className="edra-icon-btn" style={{ width: 26, height: 26, border: 'var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: 11, color: 'var(--gray-600)' }}>↓</button>
                  <button type="button" onClick={() => openNewItem(g.id)} className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }}><Icon.Plus size={10} /> Item</button>
                  <button type="button" onClick={() => openEditGroup(g)} className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }}>Edit</button>
                  <button type="button" onClick={() => toggleGroup(g)} className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }}>{g.is_active ? 'Off' : 'On'}</button>
                  <button type="button" onClick={() => deleteGroup(g)} title="Hapus" className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}><Icon.Trash size={11} color="currentColor" /></button>
                </div>
              </div>
              {items.filter((i) => i.group_id === g.id).map((it) => (
                <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 14px', borderTop: 'var(--border)', fontSize: 13, alignItems: 'center', gap: 6 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 500 }}>{it.label}</span>
                      <span style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{it.code}{it.template_code ? ' · tpl:' + it.template_code : ''}</span>
                      {!it.is_active && <span className="badge badge-danger">Nonaktif</span>}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 3 }}>
                    <button type="button" onClick={() => moveItem(it, -1)} title="Naik" className="edra-icon-btn" style={{ width: 24, height: 24, border: 'var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: 10, color: 'var(--gray-600)' }}>↑</button>
                    <button type="button" onClick={() => moveItem(it, 1)} title="Turun" className="edra-icon-btn" style={{ width: 24, height: 24, border: 'var(--border)', background: 'var(--surface)', borderRadius: 'var(--r-sm)', cursor: 'pointer', fontSize: 10, color: 'var(--gray-600)' }}>↓</button>
                    <button type="button" onClick={() => openEditItem(it)} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>Edit</button>
                    <button type="button" onClick={() => toggleItem(it)} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>{it.is_active ? 'Off' : 'On'}</button>
                    <button type="button" onClick={() => deleteItem(it)} className="btn" style={{ height: 24, padding: '0 6px', fontSize: 10, color: 'var(--danger)' }}><Icon.Trash size={10} color="currentColor" /></button>
                  </div>
                </div>
              ))}
              {items.filter((i) => i.group_id === g.id).length === 0 && <div style={{ padding: 14, textAlign: 'center', color: 'var(--gray-500)', fontSize: 11 }}>Belum ada item. Klik + Item.</div>}
            </div>
          ))}
          {groups.length === 0 && <div className="card"><EmptyState icon={Icon.List} title="Belum ada grup menu" description="Klik Grup Baru untuk mulai." action={<button type="button" onClick={openNewGroup} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Grup Baru</button>} /></div>}
        </div>
      )}

      {tab === 'warehouse' && (
        warehouses.length === 0 ? (
          <div className="card"><EmptyState icon={Icon.MapPin} title="Belum ada gudang" action={<button type="button" onClick={openNewWh} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Gudang Baru</button>} /></div>
        ) : (
          <div className="card" style={{ overflow: 'hidden' }}>
            {warehouses.map((w, i) => (
              <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', borderTop: i ? 'var(--border)' : 0, alignItems: 'center', gap: 8 }}>
                <div>
                  <b style={{ fontSize: 13 }}>{w.name}</b>
                  <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{w.code}</span>
                  {!w.is_active && <span className="badge badge-danger" style={{ marginLeft: 6 }}>Nonaktif</span>}
                </div>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button type="button" onClick={() => openEditWh(w)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11 }}>Edit</button>
                  <button type="button" onClick={() => toggleWh(w)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11 }}>{w.is_active ? 'Off' : 'On'}</button>
                  <button type="button" onClick={() => deleteWh(w)} className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}><Icon.Trash size={11} color="currentColor" /></button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {modal && (
        <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 420 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2>
                {modal.kind === 'group' && (modal.data ? 'Edit Grup' : 'Grup Baru')}
                {modal.kind === 'item' && (modal.data ? 'Edit Menu Item' : 'Menu Item Baru')}
                {modal.kind === 'warehouse' && (modal.data ? 'Edit Gudang' : 'Gudang Baru')}
              </h2>
              <button type="button" onClick={() => setModal(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>

            {modal.kind === 'group' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Nama grup *
                  <input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Quality Control" className="input" style={{ marginTop: 4 }} autoFocus />
                </label>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Kode (opsional)
                  <input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="QC" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                </label>
              </div>
            )}

            {modal.kind === 'item' && (
              <>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10 }}>Di grup: <b>{groups.find((g) => g.id === modal.group_id)?.name}</b></div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Label *
                    <input value={draft.label || ''} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="mis. Inspeksi Harian" className="input" style={{ marginTop: 4 }} autoFocus />
                  </label>
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Link ke template
                    <select value={draft.template_code || ''} onChange={(e) => setDraft({ ...draft, template_code: e.target.value })} className="input" style={{ marginTop: 4 }}>
                      <option value="">(tidak link)</option>
                      {templates.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}
                    </select>
                  </label>
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Kode (opsional)
                    <input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="auto dari label" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                  </label>
                </div>
              </>
            )}

            {modal.kind === 'warehouse' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Kode *
                  <input value={draft.code || ''} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '') })} placeholder="mis. BGR, SBY, JKT" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} autoFocus />
                </label>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Nama lengkap *
                  <input value={draft.name || ''} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Plant Bogor" className="input" style={{ marginTop: 4 }} />
                </label>
              </div>
            )}

            {err && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 10, padding: 8, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)' }}>{err}</div>}
            <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
              <button type="button" onClick={() => setModal(null)} className="btn">Batal</button>
              <button type="button" onClick={saveModal} className="btn btn-primary" style={{ flex: 1 }}>{modal.data ? 'Simpan' : 'Buat'}</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
