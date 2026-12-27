import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Profile = { id: string; username: string; full_name: string; role: string; warehouse_id: string | null; is_active: boolean };
type Template = { code: string; name: string };
type Access = { user_id: string; template_code: string; can_input: boolean; can_view: boolean; can_review: boolean };
type W = { id: string; code: string; name: string };

export default function AdminUsers() {
  const [users, setUsers] = useState<Profile[]>([]);
  const [tpls, setTpls] = useState<Template[]>([]);
  const [warehouses, setWarehouses] = useState<W[]>([]);
  const [access, setAccess] = useState<Access[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<'all'|'PIC'|'SPV'|'ADMIN'|'MANAGER'>('all');
  const [q, setQ] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState({ email: '', password: '', full_name: '', username: '', role: 'PIC', warehouse_id: '' });
  const [newErr, setNewErr] = useState('');
  const [newMsg, setNewMsg] = useState('');

  async function load() {
    const [a, b, w] = await Promise.all([
      supabase.from('profiles').select('id,username,full_name,role,warehouse_id,is_active').order('full_name'),
      supabase.from('report_templates').select('code,name').eq('is_active', true).order('name'),
      supabase.from('warehouses').select('id,code,name').eq('is_active', true).order('name')
    ]);
    setUsers((a.data as Profile[]) ?? []);
    setTpls((b.data as Template[]) ?? []);
    setWarehouses((w.data as W[]) ?? []);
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
    const { error } = await supabase.from('form_access').upsert(next, { onConflict: 'user_id,template_code' });
    if (error) { setMsg('❌ Gagal simpan: ' + error.message); return; }
    setAccess(access.some((a) => a.template_code === code) ? access.map((a) => a.template_code === code ? { ...a, ...patch } : a) : [...access, next]);
    setMsg('✓ Tersimpan otomatis — ' + new Date().toLocaleTimeString('id-ID'));
    setTimeout(() => setMsg(''), 2500);
  }
  async function bulkAcc(scope: 'input'|'view'|'review', on: boolean) {
    if (!sel) return;
    const next: Access[] = tpls.map((t) => {
      const ex = access.find((a) => a.template_code === t.code) || { user_id: sel, template_code: t.code, can_input: false, can_view: false, can_review: false };
      return { ...ex, [scope === 'input' ? 'can_input' : scope === 'view' ? 'can_view' : 'can_review']: on } as Access;
    });
    const { error } = await supabase.from('form_access').upsert(next, { onConflict: 'user_id,template_code' });
    if (error) { setMsg('❌ Gagal bulk: ' + error.message); return; }
    setAccess(next);
    setMsg('✓ Bulk ' + (on ? 'aktifkan' : 'nonaktifkan') + ' ' + scope + ' untuk semua form');
    setTimeout(() => setMsg(''), 3000);
  }

  async function toggleActive(u: Profile) {
    await supabase.from('profiles').update({ is_active: !u.is_active }).eq('id', u.id); load();
  }
  async function changeRole(u: Profile, role: string) {
    await supabase.from('profiles').update({ role }).eq('id', u.id); load();
  }
  async function changeWh(u: Profile, warehouse_id: string) {
    await supabase.from('profiles').update({ warehouse_id: warehouse_id || null }).eq('id', u.id); load();
  }
  async function changeName(u: Profile) {
    const n = prompt('Nama baru:', u.full_name); if (!n || !n.trim()) return;
    await supabase.from('profiles').update({ full_name: n.trim() }).eq('id', u.id); load();
  }

  async function createUser() {
    setNewErr(''); setNewMsg('');
    if (!draft.email.trim() || !/^\S+@\S+\.\S+$/.test(draft.email)) { setNewErr('Email tidak valid'); return; }
    if (draft.password.length < 6) { setNewErr('Password minimal 6 karakter'); return; }
    if (!draft.full_name.trim()) { setNewErr('Nama lengkap wajib'); return; }
    const { data, error } = await supabase.auth.signUp({ email: draft.email, password: draft.password, options: { emailRedirectTo: window.location.origin } });
    if (error) { setNewErr(error.message); return; }
    const uid = data.user?.id;
    if (!uid) { setNewErr('User dibuat di Auth tapi tidak dapat id. Coba lihat di Supabase Dashboard.'); return; }
    const username = draft.username.trim() || draft.email.split('@')[0];
    await supabase.from('profiles').upsert({ id: uid, username, full_name: draft.full_name, role: draft.role, warehouse_id: draft.warehouse_id || null, is_active: true });
    setNewMsg('✓ User dibuat. Beri tahu user email dan password untuk login.');
    setDraft({ email: '', password: '', full_name: '', username: '', role: 'PIC', warehouse_id: '' });
    load();
  }

  async function resetPwd(_u: Profile) {
    const email = prompt('Kirim link reset password ke email user ini. Masukkan email:');
    if (!email || !email.trim()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    setMsg(error ? '❌ ' + error.message : '✓ Link reset dikirim ke ' + email);
  }

  const filtered = users.filter((u) => (filter === 'all' || u.role === filter) && (!q || (u.full_name + ' ' + u.username).toLowerCase().includes(q.toLowerCase())));
  const cur = users.find((u) => u.id === sel);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>User & akses form</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Undang user baru, atur role/warehouse, dan akses per form</div></div>
        <button type="button" onClick={() => { setShowNew(true); setNewErr(''); setNewMsg(''); }} style={{ minHeight: 40, padding: '0 16px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Tambah User</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '300px 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 160px)' }}>
          <div style={{ padding: 10, borderBottom: '1px solid #e3e9f0' }}>
            <input placeholder="Cari user..." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', minHeight: 34, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', boxSizing: 'border-box', fontSize: 12 }} />
            <div style={{ display: 'flex', gap: 4, marginTop: 8, flexWrap: 'wrap' }}>
              {(['all','PIC','SPV','ADMIN','MANAGER'] as const).map((r) => (
                <button key={r} type="button" onClick={() => setFilter(r)} style={{ padding: '4px 10px', border: 0, borderRadius: 12, fontSize: 11, fontWeight: 700, cursor: 'pointer', background: filter === r ? '#102b46' : '#eef3f8', color: filter === r ? '#fff' : '#45566b' }}>{r === 'all' ? 'Semua' : r}</button>
              ))}
            </div>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.map((u) => (
              <button key={u.id} type="button" onClick={() => setSel(u.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: sel === u.id ? '#eaf3fb' : '#fff', cursor: 'pointer' }}>
                <b>{u.full_name}</b>{!u.is_active && <span style={{ fontSize: 11, color: '#a8292f' }}> · Nonaktif</span>}
                <div style={{ fontSize: 11, color: '#5b6b80' }}>{u.username} · {u.role}{u.warehouse_id && ' · ' + (warehouses.find((w) => w.id === u.warehouse_id)?.code || '')}</div>
              </button>
            ))}
            {filtered.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 12 }}>Tidak ada user cocok filter.</div>}
          </div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          {!cur && <div style={{ color: '#5b6b80', padding: 20, textAlign: 'center' }}>Pilih user di kiri.</div>}
          {cur && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: 16 }}>{cur.full_name} <button type="button" onClick={() => changeName(cur)} title="Ganti nama" style={{ marginLeft: 6, border: 0, background: 'transparent', color: '#1769aa', cursor: 'pointer', fontSize: 12 }}>✏</button></h2>
                  <div style={{ fontSize: 11, color: '#5b6b80' }}>{cur.username} · id: {cur.id.slice(0, 8)}</div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <select value={cur.role} onChange={(e) => changeRole(cur, e.target.value)} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 6 }}>
                    <option>PIC</option><option>SPV</option><option>ADMIN</option><option>MANAGER</option>
                  </select>
                  <select value={cur.warehouse_id || ''} onChange={(e) => changeWh(cur, e.target.value)} style={{ minHeight: 36, padding: '0 10px', border: '1px solid #cfd9e4', borderRadius: 6 }}>
                    <option value="">(tanpa gudang)</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}>
                    <input type="checkbox" checked={cur.is_active} onChange={() => toggleActive(cur)} />Aktif
                  </label>
                  <button type="button" onClick={() => resetPwd(cur)} style={{ padding: '6px 12px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>🔑 Reset password</button>
                </div>
              </div>
              <div style={{ background: '#f7f9fc', borderRadius: 8, padding: 10, marginTop: 14 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#5b6b80', marginBottom: 6 }}>Bulk akses semua form</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['input','view','review'] as const).map((s) => (
                    <div key={s} style={{ display: 'flex', gap: 2 }}>
                      <button type="button" onClick={() => bulkAcc(s, true)} style={{ padding: '6px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: '6px 0 0 6px', cursor: 'pointer', fontSize: 11 }}>Centang {s}</button>
                      <button type="button" onClick={() => bulkAcc(s, false)} style={{ padding: '6px 10px', border: '1px solid #cfd9e4', borderLeft: 0, background: '#fff', borderRadius: '0 6px 6px 0', cursor: 'pointer', fontSize: 11 }}>Hapus {s}</button>
                    </div>
                  ))}
                </div>
              </div>
              <div style={{ marginTop: 14, overflowX: 'auto' }}>
                <table className="edra-access-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead style={{ background: '#f7f9fc', fontSize: 11, color: '#5b6b80', textTransform: 'uppercase' }}>
                    <tr><th style={{ textAlign: 'left', padding: '10px 12px' }}>Form</th><th style={{ padding: '10px 6px' }}>Input</th><th style={{ padding: '10px 6px' }}>Lihat</th><th style={{ padding: '10px 6px' }}>Review</th></tr>
                  </thead>
                  <tbody>
                    {tpls.map((t) => {
                      const a = access.find((x) => x.template_code === t.code);
                      return (
                        <tr key={t.code} style={{ borderTop: '1px solid #e3e9f0' }}>
                          <td style={{ padding: '10px 12px' }}><b>{t.name}</b> <span className="edra-code-badge" style={{ fontSize: 10, color: '#5b6b80' }}>{t.code}</span></td>
                          <td style={{ padding: '10px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_input} onChange={(e) => setAcc(t.code, { can_input: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} /></td>
                          <td style={{ padding: '10px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_view} onChange={(e) => setAcc(t.code, { can_view: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} /></td>
                          <td style={{ padding: '10px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_review} onChange={(e) => setAcc(t.code, { can_review: e.target.checked })} style={{ width: 20, height: 20, cursor: 'pointer' }} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {msg && <div style={{ position: 'fixed', bottom: 20, right: 20, background: msg.startsWith('❌') ? '#fdd4d6' : '#d4f0e3', color: msg.startsWith('❌') ? '#a8292f' : '#0d8a60', padding: '12px 20px', borderRadius: 10, fontSize: 13, fontWeight: 700, boxShadow: '0 8px 24px rgba(0,0,0,.12)', zIndex: 200 }}>{msg}</div>}

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Tambah User Baru</h2>
              <button type="button" onClick={() => setShowNew(false)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 14 }}>User akan dibuat di Supabase Auth + profile. Email + password harus diberikan ke user untuk login.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Email *<input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="user@rucika.id" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} autoFocus /></label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Password * (min 6 karakter)<input type="text" value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} placeholder="Password awal" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} /></label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Nama lengkap *<input value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} placeholder="Nama di display EDRA" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} /></label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Username (opsional)<input value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} placeholder="auto dari email" style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Role<select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }}><option>PIC</option><option>SPV</option><option>ADMIN</option><option>MANAGER</option></select></label>
                <label style={{ fontSize: 12, fontWeight: 600 }}>Gudang<select value={draft.warehouse_id} onChange={(e) => setDraft({ ...draft, warehouse_id: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }}><option value="">(tanpa)</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
              </div>
              {newErr && <div style={{ color: '#a8292f', fontSize: 12 }}>{newErr}</div>}
              {newMsg && <div style={{ color: '#0f6b48', fontSize: 12, padding: 10, background: '#e9f7f1', borderRadius: 6 }}>{newMsg}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              <button type="button" onClick={() => setShowNew(false)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Tutup</button>
              <button type="button" onClick={createUser} style={{ flex: 1, minHeight: 44, background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Buat User</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
