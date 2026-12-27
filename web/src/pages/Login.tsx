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
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg,#f8faf9 0%,#d1fae5 100%)', display: 'flex', flexDirection: 'column', fontFamily: 'Inter, system-ui, sans-serif', color: '#0f1e18' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '56px 24px 24px', textAlign: 'center' }}>
        <div style={{ width: 80, height: 80, borderRadius: 24, background: 'linear-gradient(135deg,#0d8a60,#12b981)', margin: '0 auto 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, color: '#fff', fontWeight: 800, boxShadow: '0 16px 40px rgba(13,138,96,.35)' }}>E</div>
        <h1 style={{ margin: 0, fontSize: 32, color: '#0f1e18', fontWeight: 800, letterSpacing: -0.5 }}>EDRA</h1>
        <div style={{ fontSize: 13, color: '#6b7a74', marginTop: 4, fontWeight: 500 }}>Enterprise Dynamic Reporting & Analytics</div>
        <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 2 }}>PT Wahana Duta Jaya Rucika</div>
      </div>

      <div style={{ flex: 1, background: '#fff', borderRadius: '32px 32px 0 0', padding: '36px 24px 32px', boxShadow: '0 -12px 32px rgba(0,0,0,.06)' }}>
        <div style={{ maxWidth: 400, margin: '0 auto' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 24, color: '#0f1e18', fontWeight: 700, letterSpacing: -0.3 }}>Masuk</h2>
          <div style={{ fontSize: 13, color: '#6b7a74', marginBottom: 24 }}>Hubungi admin kalau belum punya akun.</div>

          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon.Mail size={16} color="#6b7a74" /> EMAIL</div>
              <div style={{ position: 'relative' }}>
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@rucika.id" style={{ width: '100%', minHeight: 56, border: '1.5px solid #e5e7eb', borderRadius: 16, padding: '0 18px', fontSize: 16, background: '#f9fafb', boxSizing: 'border-box', transition: 'all .15s' }} onFocus={(e) => { e.target.style.borderColor = '#0d8a60'; e.target.style.background = '#fff'; }} onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.background = '#f9fafb'; }} />
              </div>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12, fontWeight: 700, color: '#374151' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}><Icon.Lock size={16} color="#6b7a74" /> KATA SANDI</div>
              <div style={{ position: 'relative' }}>
                <input type={showPwd ? 'text' : 'password'} value={pass} onChange={(e) => setPass(e.target.value)} required placeholder="••••••" style={{ width: '100%', minHeight: 56, border: '1.5px solid #e5e7eb', borderRadius: 16, padding: '0 56px 0 18px', fontSize: 16, background: '#f9fafb', boxSizing: 'border-box', transition: 'all .15s' }} onFocus={(e) => { e.target.style.borderColor = '#0d8a60'; e.target.style.background = '#fff'; }} onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.background = '#f9fafb'; }} />
                <button type="button" onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 0, color: '#6b7a74', cursor: 'pointer', width: 36, height: 36, borderRadius: 10, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{showPwd ? <Icon.EyeOff size={20} /> : <Icon.Eye size={20} />}</button>
              </div>
            </label>

            {err && <div style={{ display: 'flex', gap: 10, alignItems: 'center', color: '#991b1b', fontSize: 13, padding: 14, background: '#fee2e2', borderRadius: 12, fontWeight: 500 }}><Icon.Alert size={20} color="#991b1b" />{err}</div>}

            <button type="submit" disabled={busy} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 56, border: 0, background: busy ? '#9db5c7' : 'linear-gradient(135deg,#0d8a60,#12b981)', color: '#fff', borderRadius: 16, fontWeight: 700, fontSize: 16, cursor: busy ? 'default' : 'pointer', marginTop: 8, boxShadow: busy ? 'none' : '0 10px 26px rgba(13,138,96,.35)', transition: 'all .15s' }}>
              {busy ? 'Memverifikasi...' : <>Masuk <Icon.Chevron size={20} color="#fff" /></>}
            </button>
          </form>

          <div style={{ marginTop: 24, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 14, background: '#f9fafb', borderRadius: 14, fontSize: 12, color: '#6b7a74' }}>
            <Icon.Lock size={14} color="#6b7a74" />
            Enkripsi end-to-end
          </div>
        </div>
      </div>
    </div>
  );
}
