import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';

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
    <div style={{ minHeight: '100vh', background: 'linear-gradient(180deg, #f0f4f2 0%, #d4f0e3 100%)', display: 'flex', flexDirection: 'column', fontFamily: 'Inter, system-ui, sans-serif' }}>
      <div style={{ maxWidth: 480, margin: '0 auto', padding: '40px 24px 20px', textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, borderRadius: 22, background: '#0d8a60', margin: '0 auto 18px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 32, color: '#fff', fontWeight: 800, boxShadow: '0 10px 30px rgba(13,138,96,.3)' }}>E</div>
        <h1 style={{ margin: 0, fontSize: 28, color: '#0f1e18', fontWeight: 800 }}>EDRA</h1>
        <div style={{ fontSize: 13, color: '#6b7a74', marginTop: 4 }}>Enterprise Dynamic Reporting & Analytics</div>
        <div style={{ fontSize: 12, color: '#6b7a74', marginTop: 2 }}>PT Wahana Duta Jaya Rucika</div>
      </div>

      <div style={{ flex: 1, background: '#fff', borderRadius: '28px 28px 0 0', padding: '32px 24px', boxShadow: '0 -8px 24px rgba(0,0,0,.05)' }}>
        <div style={{ maxWidth: 400, margin: '0 auto' }}>
          <h2 style={{ margin: '0 0 6px', fontSize: 22, color: '#0f1e18' }}>Masuk</h2>
          <div style={{ fontSize: 13, color: '#6b7a74', marginBottom: 22 }}>Kontak admin kalau belum punya akun.</div>

          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
              📧 Email
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="nama@rucika.id" style={{ minHeight: 50, border: '1px solid #e5ebe8', borderRadius: 14, padding: '0 16px', fontSize: 15, background: '#f0f4f2', boxSizing: 'border-box' }} />
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, fontWeight: 700, color: '#0f1e18' }}>
              🔒 Kata sandi
              <div style={{ position: 'relative' }}>
                <input type={showPwd ? 'text' : 'password'} value={pass} onChange={(e) => setPass(e.target.value)} required placeholder="••••••" style={{ width: '100%', minHeight: 50, border: '1px solid #e5ebe8', borderRadius: 14, padding: '0 50px 0 16px', fontSize: 15, background: '#f0f4f2', boxSizing: 'border-box' }} />
                <button type="button" onClick={() => setShowPwd(!showPwd)} style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 0, color: '#6b7a74', cursor: 'pointer', fontSize: 14 }}>{showPwd ? '🙈' : '👁'}</button>
              </div>
            </label>

            {err && <div style={{ color: '#a8292f', fontSize: 13, padding: 12, background: '#fdd4d6', borderRadius: 10, display: 'flex', gap: 8, alignItems: 'center' }}>⚠ {err}</div>}

            <button type="submit" disabled={busy} style={{ minHeight: 54, border: 0, background: busy ? '#9db5c7' : '#0d8a60', color: '#fff', borderRadius: 14, fontWeight: 700, fontSize: 16, cursor: busy ? 'default' : 'pointer', marginTop: 8, boxShadow: busy ? 'none' : '0 6px 20px rgba(13,138,96,.3)' }}>
              {busy ? '⏳ Memverifikasi...' : 'Masuk →'}
            </button>
          </form>

          <div style={{ marginTop: 20, padding: 14, background: '#f0f4f2', borderRadius: 12, fontSize: 12, color: '#6b7a74', textAlign: 'center' }}>
            🔒 Semua data di-enkripsi end-to-end
          </div>
        </div>
      </div>
    </div>
  );
}
