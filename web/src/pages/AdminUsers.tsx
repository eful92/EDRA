import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';
import { useDebounced } from '../lib/useDebounced';
import { invalidate } from '../lib/qcache';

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
  const [filter, setFilter] = useState<'all'|'PIC'|'SPV'|'ADMIN'|'MANAGER'>('all');
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 200);
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState({ email: '', password: '', full_name: '', username: '', role: 'PIC', warehouse_id: '' });
  const [newErr, setNewErr] = useState('');
  const [newMsg, setNewMsg] = useState('');
  const [showPwd, setShowPwd] = useState(false);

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
    if (error) { toast.error('Gagal simpan: ' + error.message); return; }
    setAccess(access.some((a) => a.template_code === code) ? access.map((a) => a.template_code === code ? { ...a, ...patch } : a) : [...access, next]);
    // Invalidate sidebar cache user tersebut supaya menu-nya auto-refresh
    invalidate('sidebar:form_access:' + sel);
    invalidate('sidebar:templates:*');
    toast.success('Tersimpan');
  }
  async function bulkAcc(scope: 'input'|'view'|'review', on: boolean) {
    if (!sel) return;
    const next: Access[] = tpls.map((t) => {
      const ex = access.find((a) => a.template_code === t.code) || { user_id: sel, template_code: t.code, can_input: false, can_view: false, can_review: false };
      return { ...ex, [scope === 'input' ? 'can_input' : scope === 'view' ? 'can_view' : 'can_review']: on } as Access;
    });
    const { error } = await supabase.from('form_access').upsert(next, { onConflict: 'user_id,template_code' });
    if (error) { toast.error('Gagal bulk: ' + error.message); return; }
    setAccess(next);
    invalidate('sidebar:form_access:' + sel);
    invalidate('sidebar:templates:*');
    toast.success((on ? 'Aktifkan' : 'Nonaktifkan') + ' ' + scope + ' untuk semua form');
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
    toast.success('Nama diperbarui');
  }

  async function createUser() {
    setNewErr(''); setNewMsg('');
    if (!draft.email.trim() || !/^\S+@\S+\.\S+$/.test(draft.email)) { setNewErr('Email tidak valid'); return; }
    if (draft.password.length < 6) { setNewErr('Password minimal 6 karakter'); return; }
    if (!draft.full_name.trim()) { setNewErr('Nama lengkap wajib'); return; }
    const { data, error } = await supabase.auth.signUp({ email: draft.email, password: draft.password, options: { emailRedirectTo: window.location.origin } });
    if (error) { setNewErr(error.message); return; }
    const uid = data.user?.id;
    if (!uid) { setNewErr('User dibuat di Auth tapi tidak dapat id. Cek Supabase Dashboard.'); return; }
    const username = draft.username.trim() || draft.email.split('@')[0];
    await supabase.from('profiles').upsert({ id: uid, username, full_name: draft.full_name, role: draft.role, warehouse_id: draft.warehouse_id || null, is_active: true });
    setNewMsg('User dibuat. Beri tahu email dan password ke user untuk login.');
    toast.success('User ' + draft.full_name + ' dibuat');
    setDraft({ email: '', password: '', full_name: '', username: '', role: 'PIC', warehouse_id: '' });
    load();
  }

  async function resetPwd(_u: Profile) {
    const email = prompt('Kirim link reset password. Masukkan email user:');
    if (!email || !email.trim()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    if (error) toast.error(error.message); else toast.success('Link reset dikirim ke ' + email);
  }

  const filtered = users.filter((u) => (filter === 'all' || u.role === filter) && (!qDeb || (u.full_name + ' ' + u.username).toLowerCase().includes(qDeb.toLowerCase())));
  const cur = users.find((u) => u.id === sel);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>User & Akses Form</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Undang user baru, atur role/warehouse, dan akses per form.</div>
        </div>
        <button type="button" onClick={() => { setShowNew(true); setNewErr(''); setNewMsg(''); }} className="btn btn-primary"><Icon.UserPlus size={13} color="#fff" /> Tambah User</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 12 }}>
        {/* User list */}
        <div className="card" style={{ overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: 'calc(100vh - 160px)' }}>
          <div style={{ padding: 10, borderBottom: 'var(--border)' }}>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={13} /></span>
              <input placeholder="Cari user..." value={q} onChange={(e) => setQ(e.target.value)} className="input" style={{ paddingLeft: 30, height: 30, fontSize: 12 }} />
            </div>
            <div style={{ display: 'flex', gap: 3, marginTop: 8, flexWrap: 'wrap' }}>
              {(['all','PIC','SPV','ADMIN','MANAGER'] as const).map((r) => (
                <button key={r} type="button" onClick={() => setFilter(r)} style={{ padding: '3px 8px', border: 0, borderRadius: 'var(--r-sm)', fontSize: 10, fontWeight: 500, cursor: 'pointer', background: filter === r ? 'var(--gray-900)' : 'var(--gray-100)', color: filter === r ? '#fff' : 'var(--gray-600)' }}>{r === 'all' ? 'Semua' : r}</button>
              ))}
            </div>
          </div>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0 ? (
              <EmptyState icon={Icon.Users} title="Tidak ada hasil" description={q ? 'Coba filter lain.' : 'Belum ada user.'} compact />
            ) : filtered.map((u, i) => (
              <button key={u.id} type="button" onClick={() => setSel(u.id)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 12px', border: 0, borderTop: i ? 'var(--border)' : 0, background: sel === u.id ? 'var(--accent-soft)' : '#fff', cursor: 'pointer' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{u.full_name}</b>
                  {!u.is_active && <span className="badge badge-danger">Off</span>}
                </div>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{u.username} · {u.role}{u.warehouse_id && ' · ' + (warehouses.find((w) => w.id === u.warehouse_id)?.code || '')}</div>
              </button>
            ))}
          </div>
          <div style={{ padding: '6px 12px', borderTop: 'var(--border)', fontSize: 10, color: 'var(--gray-500)', textAlign: 'center' }}>{filtered.length} dari {users.length} user</div>
        </div>

        {/* Detail */}
        <div className="card" style={{ padding: 14 }}>
          {!cur ? (
            <EmptyState icon={Icon.User} title="Pilih user" description="Pilih user di kiri untuk mengatur role, warehouse, dan akses form." />
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <h2>{cur.full_name}</h2>
                    <button type="button" onClick={() => changeName(cur)} title="Ganti nama" className="edra-icon-btn" style={{ border: 0, background: 'transparent', color: 'var(--accent)', cursor: 'pointer', width: 22, height: 22 }}><Icon.Edit size={12} color="currentColor" /></button>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)', marginTop: 2 }}>{cur.username} · {cur.id.slice(0, 8)}</div>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <select value={cur.role} onChange={(e) => changeRole(cur, e.target.value)} className="input" style={{ height: 30, width: 100, fontSize: 12 }}>
                    <option>PIC</option><option>SPV</option><option>ADMIN</option><option>MANAGER</option>
                  </select>
                  <select value={cur.warehouse_id || ''} onChange={(e) => changeWh(cur, e.target.value)} className="input" style={{ height: 30, width: 140, fontSize: 12 }}>
                    <option value="">(tanpa gudang)</option>
                    {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                  </select>
                  <label style={{ display: 'flex', gap: 4, alignItems: 'center', fontSize: 12, color: 'var(--gray-700)' }}>
                    <input type="checkbox" checked={cur.is_active} onChange={() => toggleActive(cur)} />Aktif
                  </label>
                  <button type="button" onClick={() => resetPwd(cur)} className="btn" style={{ height: 30, padding: '0 10px', fontSize: 11 }}><Icon.Key size={11} /> Reset</button>
                </div>
              </div>

              <div style={{ background: 'var(--gray-50)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 10, marginTop: 14 }}>
                <div style={{ fontSize: 10, fontWeight: 600, color: 'var(--gray-600)', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.4 }}>Bulk akses semua form</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(['input','view','review'] as const).map((s) => (
                    <div key={s} style={{ display: 'flex', gap: 0 }}>
                      <button type="button" onClick={() => bulkAcc(s, true)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11, borderRadius: 'var(--r-sm) 0 0 var(--r-sm)' }}>+ {s}</button>
                      <button type="button" onClick={() => bulkAcc(s, false)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11, borderRadius: '0 var(--r-sm) var(--r-sm) 0', borderLeft: 0, color: 'var(--danger)' }}>− {s}</button>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ marginTop: 14, overflowX: 'auto' }}>
                <table className="edra-access-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: 'var(--gray-50)', fontSize: 10, color: 'var(--gray-600)', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                      <th style={{ textAlign: 'left', padding: '8px 12px', fontWeight: 600 }}>Form</th>
                      <th style={{ padding: '8px 6px', fontWeight: 600 }}>Input</th>
                      <th style={{ padding: '8px 6px', fontWeight: 600 }}>Lihat</th>
                      <th style={{ padding: '8px 6px', fontWeight: 600 }}>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tpls.map((t) => {
                      const a = access.find((x) => x.template_code === t.code);
                      return (
                        <tr key={t.code} style={{ borderTop: 'var(--border)' }}>
                          <td style={{ padding: '8px 12px' }}>
                            <div style={{ fontWeight: 500 }}>{t.name}</div>
                            <div style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)', marginTop: 1 }}>{t.code}</div>
                          </td>
                          <td style={{ padding: '8px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_input} onChange={(e) => setAcc(t.code, { can_input: e.target.checked })} style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--accent)' }} /></td>
                          <td style={{ padding: '8px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_view} onChange={(e) => setAcc(t.code, { can_view: e.target.checked })} style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--accent)' }} /></td>
                          <td style={{ padding: '8px 6px', textAlign: 'center' }}><input type="checkbox" checked={!!a?.can_review} onChange={(e) => setAcc(t.code, { can_review: e.target.checked })} style={{ width: 16, height: 16, cursor: 'pointer', accentColor: 'var(--accent)' }} /></td>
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

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2>Tambah User Baru</h2>
              <button type="button" onClick={() => setShowNew(false)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 12 }}>User dibuat di Supabase Auth + profile. Berikan email & password ke user untuk login.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Email *<input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="user@rucika.id" className="input" style={{ marginTop: 4 }} autoFocus /></label>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Password * (min 6)
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <input type={showPwd ? 'text' : 'password'} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} placeholder="Password awal" className="input" style={{ fontFamily: 'var(--font-mono)', paddingRight: 40 }} autoComplete="new-password" />
                  <button type="button" onClick={() => setShowPwd(!showPwd)} className="edra-icon-btn" aria-label={showPwd ? 'Sembunyikan password' : 'Tampilkan password'} style={{ position: 'absolute', right: 4, top: '50%', transform: 'translateY(-50%)', width: 28, height: 28, background: 'transparent', border: 0, color: 'var(--gray-500)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {showPwd ? <Icon.EyeOff size={14} /> : <Icon.Eye size={14} />}
                  </button>
                </div>
              </label>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Nama lengkap *<input value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} placeholder="Nama tampil" className="input" style={{ marginTop: 4 }} /></label>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Username (opsional)<input value={draft.username} onChange={(e) => setDraft({ ...draft, username: e.target.value })} placeholder="auto dari email" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} /></label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Role<select value={draft.role} onChange={(e) => setDraft({ ...draft, role: e.target.value })} className="input" style={{ marginTop: 4 }}><option>PIC</option><option>SPV</option><option>ADMIN</option><option>MANAGER</option></select></label>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Gudang<select value={draft.warehouse_id} onChange={(e) => setDraft({ ...draft, warehouse_id: e.target.value })} className="input" style={{ marginTop: 4 }}><option value="">(tanpa)</option>{warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
              </div>
              {newErr && <div style={{ color: 'var(--danger)', fontSize: 12, padding: 8, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)' }}>{newErr}</div>}
              {newMsg && <div style={{ color: 'var(--success)', fontSize: 12, padding: 8, background: 'var(--success-soft)', borderRadius: 'var(--r-md)' }}>{newMsg}</div>}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
              <button type="button" onClick={() => setShowNew(false)} className="btn">Tutup</button>
              <button type="button" onClick={createUser} className="btn btn-primary" style={{ flex: 1 }}><Icon.UserPlus size={13} color="#fff" /> Buat User</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
