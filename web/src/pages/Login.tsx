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

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(''); setBusy(true);
    try { await signIn(email, pass); nav('/', { replace: true }); }
    catch (x) { setErr((x as Error).message || 'Gagal masuk'); }
    finally { setBusy(false); }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#102b46', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <form onSubmit={submit} style={{ background: '#fff', color: '#172536', borderRadius: 18, padding: 20, width: '100%', maxWidth: 360, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 20 }}>EDRA</h1>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600 }}>Kata sandi
          <input type="password" value={pass} onChange={(e) => setPass(e.target.value)} required style={{ minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} />
        </label>
        {err && <div style={{ color: '#a8292f', fontSize: 13 }}>{err}</div>}
        <button type="submit" disabled={busy} style={{ minHeight: 44, border: 0, background: '#1769aa', color: '#fff', borderRadius: 8, fontWeight: 700, fontSize: 14 }}>
          {busy ? 'Masuk...' : 'Masuk'}
        </button>
      </form>
    </div>
  );
}
