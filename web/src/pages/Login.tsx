import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';
import { useDebounced } from '../lib/useDebounced';

type LoginProfile = { id: string; full_name: string };
type Mode = 'nama' | 'email';

const MODE_KEY = 'edra:login:mode';

export default function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();

  const [mode, setMode] = useState<Mode>(() => {
    try { const v = localStorage.getItem(MODE_KEY); return v === 'email' ? 'email' : 'nama'; }
    catch { return 'nama'; }
  });

  // --- Mode "Nama" state ---
  const [names, setNames] = useState<LoginProfile[]>([]);
  const [namesLoading, setNamesLoading] = useState(false);
  const [selectedName, setSelectedName] = useState('');
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 150);
  const [listOpen, setListOpen] = useState(false);

  // --- Shared ---
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  // Fetch nama list sekali
  useEffect(() => {
    if (mode !== 'nama' || names.length > 0) return;
    setNamesLoading(true);
    supabase.from('v_login_profiles').select('*').then(({ data, error }) => {
      if (error) {
        console.error('Load login profiles:', error);
      } else {
        setNames((data as LoginProfile[]) ?? []);
      }
      setNamesLoading(false);
    });
  }, [mode, names.length]);

  // Persist mode
  useEffect(() => {
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* noop */ }
  }, [mode]);

  const filteredNames = useMemo(() => {
    if (!qDeb) return names.slice(0, 50);
    const needle = qDeb.toLowerCase();
    return names
      .filter((n) => n.full_name.toLowerCase().includes(needle))
      .slice(0, 50);
  }, [names, qDeb]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try {
      let effectiveEmail: string;
      if (mode === 'nama') {
        // Fallback: kalau belum klik item tapi ketik nama yang unik-match di list, auto-pakai
        let name = selectedName;
        if (!name && qDeb) {
          const exact = names.find((n) => n.full_name.toLowerCase() === qDeb.toLowerCase().trim());
          if (exact) name = exact.full_name;
          else if (filteredNames.length === 1) name = filteredNames[0].full_name;
        }
        if (!name) throw new Error('Pilih nama kamu dari daftar dulu');
        // Resolve nama → email via RPC
        const { data: resolvedEmail, error } = await supabase.rpc('resolve_login_email', { p_name: name });
        if (error) throw new Error('Gagal resolve nama: ' + error.message);
        if (!resolvedEmail) throw new Error('Nama "' + name + '" tidak terdaftar. Hubungi admin untuk didaftarkan.');
        effectiveEmail = resolvedEmail;
      } else {
        if (!email) throw new Error('Isi email dulu');
        effectiveEmail = email;
      }
      await signIn(effectiveEmail, pass);
      nav('/', { replace: true });
    } catch (x) {
      const m = (x as Error).message;
      // Translate common Supabase errors ke bahasa friendly
      if (m.includes('Invalid login credentials')) {
        setErr(mode === 'nama' ? 'PIN/kata sandi salah. Cek lagi atau hubungi admin kalau lupa.' : 'Email atau kata sandi salah.');
      } else if (m.includes('Email not confirmed')) {
        setErr('Email belum dikonfirmasi. Minta admin untuk verifikasi.');
      } else {
        setErr(m || 'Gagal masuk');
      }
    } finally { setBusy(false); }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)', display: 'grid' }} className="edra-login-root">
      {/* HERO PANE — desktop/tablet only */}
      <div className="edra-login-hero" style={{ display: 'none', padding: 48, flexDirection: 'column', justifyContent: 'space-between', background: 'linear-gradient(135deg, #0d8a60 0%, #0a714f 50%, #084a35 100%)', color: '#fff', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', top: -80, right: -80, width: 300, height: 300, borderRadius: '50%', background: 'rgba(255,255,255,.06)' }} />
        <div style={{ position: 'absolute', bottom: -60, left: -60, width: 220, height: 220, borderRadius: '50%', background: 'rgba(255,255,255,.04)' }} />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <Logo variant="wordmark" size={100} onDark />
        </div>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div data-hero-headline style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.25, letterSpacing: '-0.02em', marginBottom: 14, maxWidth: 420 }}>
            Satu platform untuk semua laporan warehouse.
          </div>
          <div style={{ fontSize: 14, opacity: 0.88, lineHeight: 1.6, maxWidth: 420 }}>
            Realtime dashboard, otomasi email, predictive insights, offline-first — tanpa biaya bulanan, tanpa server.
          </div>
          <div style={{ display: 'flex', gap: 18, marginTop: 28, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, opacity: 0.85 }}>
              <Icon.Check size={14} color="#fff" /> Enterprise-grade
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, opacity: 0.85 }}>
              <Icon.Check size={14} color="#fff" /> Offline PWA
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, opacity: 0.85 }}>
              <Icon.Check size={14} color="#fff" /> Zero-cost
            </div>
          </div>
        </div>
        <div style={{ position: 'relative', zIndex: 1, fontSize: 11, opacity: 0.6 }}>
          PT Wahana Duta Jaya Rucika · Warehouse FG Pipa Plant Lemah Abang
        </div>
      </div>

      {/* FORM PANE */}
      <div className="edra-login-form-pane" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 400 }}>
        {/* Logo brand penuh — hide di desktop karena hero sudah ada logo */}
        <div className="edra-login-mobile-logo" style={{ textAlign: 'center', marginBottom: 24 }}>
          <div style={{ display: 'inline-flex', marginBottom: 8 }}>
            <Logo variant="wordmark" size={80} />
          </div>
          <div style={{ fontSize: 13, color: 'var(--gray-500)' }}>Masuk untuk melanjutkan</div>
        </div>

        {/* Mode switcher */}
        <div style={{ display: 'flex', gap: 4, padding: 4, background: 'var(--gray-100)', borderRadius: 'var(--r-md)', marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => { setMode('nama'); setErr(''); setEmail(''); }}
            style={{ flex: 1, height: 34, border: 0, borderRadius: 'var(--r-sm)', background: mode === 'nama' ? 'var(--surface)' : 'transparent', color: mode === 'nama' ? 'var(--gray-900)' : 'var(--gray-600)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: mode === 'nama' ? 'var(--shadow-xs)' : 'none' }}
          >
            <Icon.Users size={13} color="currentColor" /> Pilih Nama
          </button>
          <button
            type="button"
            onClick={() => { setMode('email'); setErr(''); setSelectedName(''); setQ(''); }}
            style={{ flex: 1, height: 34, border: 0, borderRadius: 'var(--r-sm)', background: mode === 'email' ? 'var(--surface)' : 'transparent', color: mode === 'email' ? 'var(--gray-900)' : 'var(--gray-600)', fontSize: 12, fontWeight: 600, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6, boxShadow: mode === 'email' ? 'var(--shadow-xs)' : 'none' }}
          >
            <Icon.External size={13} color="currentColor" /> Email
          </button>
        </div>

        {/* Form card */}
        <div className="card" style={{ padding: 20 }}>
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {mode === 'nama' ? (
              <>
                {/* Nama picker — searchable combobox */}
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Nama Kamu</span>
                  <div style={{ position: 'relative' }}>
                    <input
                      type="text"
                      value={selectedName || q}
                      onChange={(e) => { setQ(e.target.value); setSelectedName(''); setListOpen(true); }}
                      onFocus={() => setListOpen(true)}
                      onBlur={() => setTimeout(() => setListOpen(false), 180)}
                      placeholder={namesLoading ? 'Memuat daftar...' : 'Ketik atau pilih nama kamu'}
                      className="input"
                      style={{ height: 40, paddingRight: 36 }}
                      autoComplete="off"
                      autoFocus
                    />
                    <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)', pointerEvents: 'none' }}>
                      {selectedName ? <Icon.Check size={16} color="var(--success)" /> : <Icon.Chevron size={14} />}
                    </span>
                    {/* Dropdown list */}
                    {listOpen && !selectedName && filteredNames.length > 0 && (
                      <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', boxShadow: 'var(--shadow-dropdown)', maxHeight: 260, overflowY: 'auto', zIndex: 10 }}>
                        {filteredNames.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); setSelectedName(n.full_name); setQ(''); setListOpen(false); }}
                            style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', padding: '10px 14px', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', fontSize: 13, color: 'var(--gray-800)' }}
                            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--accent-soft)')}
                            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                          >
                            <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600 }}>{n.full_name[0].toUpperCase()}</span>
                            <span style={{ flex: 1 }}>{n.full_name}</span>
                          </button>
                        ))}
                      </div>
                    )}
                    {listOpen && !selectedName && qDeb && filteredNames.length === 0 && !namesLoading && (
                      <div style={{ position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 14, fontSize: 12, color: 'var(--gray-500)', textAlign: 'center', zIndex: 10 }}>
                        Nama "{qDeb}" tidak ditemukan
                      </div>
                    )}
                  </div>
                  {names.length > 0 && !namesLoading && (
                    <span style={{ fontSize: 10, color: 'var(--gray-500)' }}>{names.length} nama terdaftar · ketik untuk cari</span>
                  )}
                </label>
              </>
            ) : (
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Email</span>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@rucika.id" className="input" style={{ height: 40 }} autoComplete="email" autoFocus />
              </label>
            )}

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>{mode === 'nama' ? 'PIN / Kata Sandi' : 'Kata Sandi'}</span>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPwd ? 'text' : 'password'}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  required
                  placeholder={mode === 'nama' ? '••••••' : '••••••••'}
                  className="input"
                  style={{ height: 40, paddingRight: 40, letterSpacing: showPwd ? 'normal' : 4 }}
                  autoComplete="current-password"
                  inputMode={mode === 'nama' ? 'numeric' : 'text'}
                />
                <button type="button" onClick={() => setShowPwd(!showPwd)} className="edra-icon-btn" style={{ position: 'absolute', right: 4, top: 4, height: 32, width: 32, background: 'transparent', border: 0, color: 'var(--gray-500)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }} tabIndex={-1}>
                  {showPwd ? <Icon.EyeOff size={16} /> : <Icon.Eye size={16} />}
                </button>
              </div>
            </label>

            {err && (
              <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start', color: 'var(--danger)', fontSize: 12, padding: 10, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)', border: '1px solid rgba(211,47,47,.2)' }}>
                <Icon.Alert size={14} color="var(--danger)" />
                <span>{err}</span>
              </div>
            )}

            <button type="submit" disabled={busy || (mode === 'nama' && !selectedName)} className="btn btn-primary btn-lg" style={{ marginTop: 4, height: 44 }}>
              {busy ? 'Masuk...' : (<><Icon.ArrowRight size={14} color="#fff" /> Masuk</>)}
            </button>

            <div style={{ fontSize: 10, color: 'var(--gray-500)', textAlign: 'center', marginTop: 4 }}>
              Lupa PIN? Hubungi admin untuk reset.
            </div>
          </form>
        </div>

        {/* Mode hint */}
        <div style={{ textAlign: 'center', marginTop: 12, fontSize: 11, color: 'var(--gray-500)' }}>
          {mode === 'nama' ? (
            <>Tidak nemu nama kamu? <button type="button" onClick={() => setMode('email')} style={{ color: 'var(--accent)', background: 'none', border: 0, cursor: 'pointer', fontSize: 11, textDecoration: 'underline' }}>Login dengan email</button></>
          ) : (
            <>Mau pilih nama saja? <button type="button" onClick={() => setMode('nama')} style={{ color: 'var(--accent)', background: 'none', border: 0, cursor: 'pointer', fontSize: 11, textDecoration: 'underline' }}>Login dengan nama</button></>
          )}
        </div>
      </div>
      </div>
    </div>
  );
}
