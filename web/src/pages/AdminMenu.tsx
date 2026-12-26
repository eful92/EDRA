import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type G = { id: string; code: string; name: string; order_index: number; is_active: boolean };
type I = { id: string; group_id: string; code: string; label: string; order_index: number; is_active: boolean; template_code: string | null };

export default function AdminMenu() {
  const [groups, setGroups] = useState<G[]>([]);
  const [items, setItems] = useState<I[]>([]);
  const [msg, setMsg] = useState('');

  async function load() {
    const [g, i] = await Promise.all([
      supabase.from('menu_groups').select('*').order('order_index'),
      supabase.from('menu_items').select('*').order('order_index')
    ]);
    setGroups((g.data as G[]) ?? []); setItems((i.data as I[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  async function toggleItem(it: I) { await supabase.from('menu_items').update({ is_active: !it.is_active }).eq('id', it.id); load(); }
  async function toggleGroup(g: G) { await supabase.from('menu_groups').update({ is_active: !g.is_active }).eq('id', g.id); load(); }
  async function addGroup() {
    const name = prompt('Nama grup baru (misal: QC):'); if (!name) return;
    const code = name.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
    await supabase.from('menu_groups').insert({ code, name, order_index: groups.length + 1 });
    setMsg('Grup ' + name + ' dibuat'); load();
  }

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Menu & Grup</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Atur grup menu PIC, urutan, hak akses</div></div>
        <button type="button" onClick={addGroup} style={{ minHeight: 40, padding: '0 14px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Grup baru</button>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {groups.map((g) => (
          <div key={g.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #e3e9f0' }}>
              <div><b>{g.name}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{g.code} · urutan {g.order_index}</span></div>
              <button type="button" onClick={() => toggleGroup(g)} style={{ padding: '6px 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{g.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
            </div>
            {items.filter((i) => i.group_id === g.id).map((it) => (
              <div key={it.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 16px', borderTop: '1px solid #e3e9f0', fontSize: 13 }}>
                <div><b>{it.label}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{it.code} · {it.template_code}</span>{!it.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}</div>
                <button type="button" onClick={() => toggleItem(it)} style={{ padding: '4px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>{it.is_active ? 'Off' : 'On'}</button>
              </div>
            ))}
          </div>
        ))}
      </div>
      {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 10 }}>{msg}</div>}
    </Shell>
  );
}
