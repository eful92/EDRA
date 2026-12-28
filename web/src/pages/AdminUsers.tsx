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
  const [pinTarget, setPinTarget] = useState<Profile | null>(null);
  const [pinValue, setPinValue] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinSaving, setPinSaving] = useState(false);
  const [pinSaved, setPinSaved] = useState<{ name: string; pin: string } | null>(null);
  const [pinShow, setPinShow] = useState(false);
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
    const email = draft.email.trim();
    const pwd = draft.password;
    const nama = draft.full_name.trim();
    const uname = draft.username.trim();

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) { setNewErr('Email tidak valid'); return; }
    if (pwd.length < 3) { setNewErr('PIN/password minimal 3 karakter'); return; }
    if (nama.length < 2) { setNewErr('Nama lengkap minimal 2 karakter'); return; }

    // Pakai RPC admin_create_user — tidak ganti session admin, tidak butuh email verify
    const { data: uid, error } = await supabase.rpc('admin_create_user', {
      p_email: email,
      p_password: pwd,
      p_full_name: nama,
      p_username: uname,
      p_role: draft.role,
      p_warehouse_id: draft.warehouse_id || null,
    });
    if (error) { setNewErr(error.message); return; }
    if (!uid) { setNewErr('User gagal dibuat — tidak ada ID yang dikembalikan'); return; }

    setNewMsg('User "' + nama + '" dibuat. Login: Pilih Nama "' + nama + '" + PIN "' + pwd + '"');
    toast.success('User ' + nama + ' dibuat — kasih PIN ke user');
    setDraft({ email: '', password: '', full_name: '', username: '', role: 'PIC', warehouse_id: '' });
    load();
  }

  async function resetPwd(_u: Profile) {
    const email = prompt('Kirim link reset password. Masukkan email user:');
    if (!email || !email.trim()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
    if (error) toast.error(error.message); else toast.success('Link reset dikirim ke ' + email);
  }

  function openPinModal(u: Profile) {
    setPinTarget(u);
    setPinValue('');
    setPinConfirm('');
    setPinShow(false);
    setPinSaved(null);
  }

  function closePinModal() {
    setPinTarget(null);
    setPinValue('');
    setPinConfirm('');
    setPinSaved(null);
  }

  function suggestPin(): string {
    // Suggest: 3-digit random dari current timestamp — simple tapi beda tiap buka
    const n = (Date.now() % 900) + 100;  // 100-999
    return String(n);
  }

  async function savePin() {
    if (!pinTarget) return;
    const v = pinValue.trim();
    if (v.length < 3) { toast.error('PIN minimal 3 karakter'); return; }
    if (v !== pinConfirm.trim()) { toast.error('PIN & konfirmasi tidak sama'); return; }
    setPinSaving(true);
    const { error } = await supabase.rpc('admin_set_user_pin', { p_user_id: pinTarget.id, p_new_pin: v });
    setPinSaving(false);
    if (error) { toast.error(error.message); return; }
    // Simpan PIN ke state saved untuk tampilkan ringkasan copy-ready (bukan di DB)
    setPinSaved({ name: pinTarget.full_name, pin: v });
    setPinValue(''); setPinConfirm('');
    toast.success('PIN tersimpan');
  }

  async function copyInstruction() {
    if (!pinSaved) return;
    const msg = 'Halo ' + pinSaved.name + ', login EDRA kamu sudah siap:\n\n1. Buka ' + window.location.origin + window.location.pathname + '\n2. Pilih tab "Pilih Nama"\n3. Pilih nama kamu: ' + pinSaved.name + '\n4. Masukkan PIN: ' + pinSaved.pin + '\n5. Masuk\n\nSimpan PIN ini. Kalau lupa, hubungi admin.';
    try {
      await navigator.clipboard.writeText(msg);
      toast.success('Instruksi disalin — paste ke WA');
    } catch {
      toast.error('Clipboard tidak support — copy manual');
    }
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
                  <button type="button" onClick={() => openPinModal(cur)} className="btn btn-primary" style={{ height: 30, padding: '0 10px', fontSize: 11 }}><Icon.Key size={11} color="#fff" /> Set PIN</button>
                  <button type="button" onClick={() => resetPwd(cur)} className="btn" style={{ height: 30, padding: '0 10px', fontSize: 11 }}>Email Reset</button>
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
                PIN / Password * (min 3 — kasih ke user untuk login)
                <div style={{ position: 'relative', marginTop: 4 }}>
                  <input type={showPwd ? 'text' : 'password'} value={draft.password} onChange={(e) => setDraft({ ...draft, password: e.target.value })} placeholder="PIN (misal 123)" className="input" style={{ fontFamily: 'var(--font-mono)', paddingRight: 40 }} autoComplete="new-password" inputMode="numeric" />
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

      {/* PIN Modal — presisi per user */}
      {pinTarget && (
        <div onClick={() => !pinSaving && closePinModal()} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, backdropFilter: 'blur(3px)' }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 20, width: '100%', maxWidth: 440 }}>
            {/* Header dengan avatar user */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, paddingBottom: 14, borderBottom: 'var(--border)' }}>
              <span style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, fontWeight: 700, flexShrink: 0 }}>
                {pinTarget.full_name[0]?.toUpperCase()}
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--gray-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pinTarget.full_name}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                  <span className="badge" style={{ fontSize: 9 }}>{pinTarget.role}</span>
                  {pinTarget.username && <span style={{ marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{pinTarget.username}</span>}
                </div>
              </div>
              <button type="button" onClick={closePinModal} disabled={pinSaving} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>

            {!pinSaved ? (
              <>
                <div style={{ marginBottom: 12, fontSize: 12, color: 'var(--gray-700)', lineHeight: 1.5 }}>
                  Set <b>PIN baru</b> untuk login. PIC cukup pilih nama lalu masukkan PIN ini di halaman Login. <br />
                  <span style={{ fontSize: 11, color: 'var(--gray-500)' }}>Minimal 3 karakter. Contoh: <code style={{ background: 'var(--gray-100)', padding: '1px 5px', borderRadius: 3, fontFamily: 'var(--font-mono)' }}>123</code> atau <code style={{ background: 'var(--gray-100)', padding: '1px 5px', borderRadius: 3, fontFamily: 'var(--font-mono)' }}>1234</code></span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>PIN Baru</span>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={pinShow ? 'text' : 'password'}
                        value={pinValue}
                        onChange={(e) => setPinValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter' && pinValue.length >= 3) { e.preventDefault(); document.querySelector<HTMLInputElement>('input[placeholder*="Ketik ulang"]')?.focus(); } }}
                        placeholder="Ketik PIN..."
                        className="input"
                        style={{ height: 40, paddingRight: 72, fontFamily: 'var(--font-mono)', fontSize: 15, letterSpacing: pinShow ? 'normal' : 4 }}
                        inputMode="numeric"
                        autoFocus
                      />
                      <div style={{ position: 'absolute', right: 4, top: 4, display: 'flex', gap: 2 }}>
                        <button type="button" onClick={() => { const p = suggestPin(); setPinValue(p); setPinConfirm(p); setPinShow(true); }} title="Generate PIN acak 3 digit" className="edra-icon-btn" style={{ height: 32, padding: '0 8px', background: 'transparent', border: 0, color: 'var(--accent)', cursor: 'pointer', borderRadius: 4, fontSize: 10, fontWeight: 600 }}>
                          Acak
                        </button>
                        <button type="button" onClick={() => setPinShow(!pinShow)} className="edra-icon-btn" style={{ height: 32, width: 32, background: 'transparent', border: 0, color: 'var(--gray-500)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }} tabIndex={-1}>
                          {pinShow ? <Icon.EyeOff size={14} /> : <Icon.Eye size={14} />}
                        </button>
                      </div>
                    </div>
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Konfirmasi PIN</span>
                    <input
                      type={pinShow ? 'text' : 'password'}
                      value={pinConfirm}
                      onChange={(e) => setPinConfirm(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && pinValue.length >= 3 && pinValue === pinConfirm) { e.preventDefault(); savePin(); } }}
                      placeholder="Ketik ulang PIN yang sama"
                      className="input"
                      style={{ height: 40, fontFamily: 'var(--font-mono)', fontSize: 15, letterSpacing: pinShow ? 'normal' : 4, borderColor: pinConfirm && pinConfirm !== pinValue ? 'var(--danger)' : undefined }}
                      inputMode="numeric"
                    />
                    {pinConfirm && pinConfirm !== pinValue && (
                      <span style={{ fontSize: 10, color: 'var(--danger)' }}><Icon.Alert size={10} color="currentColor" /> PIN tidak sama</span>
                    )}
                    {pinValue && pinConfirm === pinValue && pinValue.length >= 3 && (
                      <span style={{ fontSize: 10, color: 'var(--success)' }}><Icon.Check size={10} color="currentColor" /> PIN cocok</span>
                    )}
                  </label>
                </div>

                <div style={{ display: 'flex', gap: 6, marginTop: 16 }}>
                  <button type="button" onClick={closePinModal} disabled={pinSaving} className="btn" style={{ flex: 1 }}>Batal</button>
                  <button type="button" onClick={savePin} disabled={pinSaving || pinValue.length < 3 || pinValue !== pinConfirm} className="btn btn-primary" style={{ flex: 2 }}>
                    <Icon.Key size={13} color="#fff" /> {pinSaving ? 'Menyimpan...' : 'Simpan PIN'}
                  </button>
                </div>
              </>
            ) : (
              <>
                {/* Success state — copy-ready card */}
                <div style={{ padding: 14, background: 'var(--success-soft)', border: '1px solid rgba(13,138,96,.25)', borderRadius: 'var(--r-md)', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, color: 'var(--success)' }}>
                    <Icon.Check size={16} color="currentColor" />
                    <b style={{ fontSize: 13 }}>PIN berhasil di-set</b>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gray-600)', marginBottom: 10 }}>Beritahu PIC caranya login:</div>
                  <div style={{ padding: 10, background: 'var(--surface)', borderRadius: 'var(--r-sm)', border: 'var(--border)', fontSize: 12, color: 'var(--gray-800)', lineHeight: 1.7 }}>
                    <div style={{ marginBottom: 4 }}>1. Buka EDRA</div>
                    <div style={{ marginBottom: 4 }}>2. Tab <b>"Pilih Nama"</b></div>
                    <div style={{ marginBottom: 4 }}>3. Pilih nama: <b>{pinSaved.name}</b></div>
                    <div>4. PIN: <code style={{ background: 'var(--accent-soft)', color: 'var(--accent-text)', padding: '2px 8px', borderRadius: 4, fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: 14 }}>{pinSaved.pin}</code></div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" onClick={copyInstruction} className="btn btn-primary" style={{ flex: 2 }}>
                    <Icon.Download size={13} color="#fff" /> Salin Pesan ke WA
                  </button>
                  <button type="button" onClick={closePinModal} className="btn" style={{ flex: 1 }}>Tutup</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </Shell>
  );
}
