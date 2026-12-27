import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { Icon } from '../components/Icon';

export default function Login() {
  const { signIn } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await signIn(email, pass); nav('/', { replace: true }); }
    catch (x) { setErr((x as Error).message || 'Gagal masuk'); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ minHeight: '100vh', background: 'var(--gray-50)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 380 }}>
        {/* Logo + brand */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: 'var(--accent)', margin: '0 auto 16px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, color: '#fff', fontWeight: 700 }}>E</div>
          <h1 style={{ fontSize: 22, letterSpacing: '-0.02em', margin: 0 }}>Masuk ke EDRA</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Enterprise Dynamic Reporting & Analytics</div>
        </div>

        {/* Form card */}
        <div className="card" style={{ padding: 24 }}>
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@rucika.id" className="input" style={{ height: 38 }} autoComplete="email" />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--gray-700)' }}>Kata sandi</span>
              <div style={{ position: 'relative' }}>
                <input type={showPwd ? 'text' : 'password'} value={pass} onChange={(e) => setPass(e.target.value)} required placeholder="••••••••" className="input" style={{ height: 38, paddingRight: 40 }} autoComplete="current-password" />
                <button type="button" onClick={() => setShowPwd(!showPwd)} className="edra-icon-btn" style={{ position: 'absolute', right: 4, top: 4, height: 30, width: 30, background: 'transparent', border: 0, color: 'var(--gray-500)', cursor: 'pointer', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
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

            <button type="submit" disabled={busy} className="btn btn-primary btn-lg" style={{ marginTop: 4 }}>
              {busy ? 'Memverifikasi…' : 'Masuk'}
            </button>
          </form>
        </div>

        <div style={{ textAlign: 'center', marginTop: 20, fontSize: 12, color: 'var(--gray-500)' }}>
          Belum punya akun? Hubungi administrator.
        </div>
      </div>
    </div>
  );
}
