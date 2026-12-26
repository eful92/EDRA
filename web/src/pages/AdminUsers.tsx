import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Profile = { id: string; username: string; full_name: string; role: string; is_active: boolean };
type Template = { code: string; name: string };
type Access = { user_id: string; template_code: string; can_input: boolean; can_view: boolean; can_review: boolean };

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [access, setAccess] = useState<Access[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  async function load() {
    const [a, b] = await Promise.all([
      supabase.from('profiles').select('id,username,full_name,role,is_active').order('full_name'),
      supabase.from('report_templates').select('code,name').eq('is_active', true).order('name')
    ]);
    setUsers((a.data as Profile[]) ?? []);
    setTpls((b.data as Template[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!sel) return;
    supabase.from('form_access').select('*').eq('user_id', sel).then(({ data }) => setAccess((data as Access[]) ?? []));
  }, [sel]);

  async function setAcc(code: string, patch: Partial<Access>) {
    if (!sel) return;
    const existing = access.find((a) => a.template_code === code);
    const next = { user_id: sel, template_code: code, can_input: false, can_view: false, can_review: false, ...existing, ...patch };
    await supabase.from('form_access').upsert(next, { onConflict: 'user_id,template_code' });
    setAccess(access.some((a) => a.template_code === code) ? access.map((a) => a.template_code === code ? { ...a, ...patch } : a) : [...access, next]);
  }

  async function toggleActive(u: Profile) {
    await supabase.from('profiles').update({ is_active: !u.is_active }).eq('id', u.id); load();
  }
  async function changeRole(u: Profile, role: string) {
    await supabase.from('profiles').update({ role }).eq('id', u.id); setMsg('Role ' + u.full_name + ' = ' + role); load();
  }

  const cur = users.find((u) => u.id === sel);

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>User & akses form</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Pilih user, centang form yang boleh tampil untuknya. Ditegakkan server-side via RLS.</div>
      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden' }}>
          {users.map((u) => (
            <button key={u.id} type="button" onClick={() => setSel(u.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: sel === u.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
              <b>{u.full_name}</b>{!u.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}
              <div style={{ fontSize: 11, color: '#5b6b80' }}>{u.username} · {u.role}</div>
            </button>
          ))}
          {users.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Belum ada user.</div>}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          {!cur && <div style={{ color: '#5b6b80' }}>Pilih user di kiri.</div>}
          {cur && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>{cur.full_name}</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <select value={cur.role} onChange={(e) => changeRole(cur, e.target.value)} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 6 }}>
                    <option>PIC</option><option>SPV</option><option>ADMIN</option><option>MANAGER</option>
                  </select>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                    <input type="checkbox" checked={cur.is_active} onChange={() => toggleActive(cur)} />Aktif
                  </label>
                </div>
              </div>
              <div style={{ marginTop: 14, overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead style={{ background: '#f7f9fc', fontSize: 11, color: '#5b6b80', textTransform: 'uppercase' }}>
                    <tr><th style={{ textAlign: 'left', padding: '10px 12px' }}>Form</th><th style={{ padding: '10px 12px' }}>Input</th><th style={{ padding: '10px 12px' }}>Lihat</th><th style={{ padding: '10px 12px' }}>Review</th></tr>
                  </thead>
                  <tbody>
                    {tpls.map((t) => {
                      const a = access.find((x) => x.template_code === t.code);
                      return (
                        <tr key={t.code} style={{ borderTop: '1px solid #e3e9f0' }}>
                          <td style={{ padding: '10px 12px' }}><b>{t.name}</b> <span style={{ fontSize: 10, color: '#5b6b80' }}>{t.code}</span></td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_input} onChange={(e) => setAcc(t.code, { can_input: e.target.checked })} /></td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_view} onChange={(e) => setAcc(t.code, { can_view: e.target.checked })} /></td>
                          <td style={{ padding: '10px 12px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_review} onChange={(e) => setAcc(t.code, { can_review: e.target.checked })} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 8 }}>{msg}</div>}
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
