import { Component, type ReactNode, type ErrorInfo } from 'react';

type P = { children: ReactNode };
type S = { err: Error | null };

export default class ErrorBoundary extends Component<P, S> {
  state: S = { err: null };
  static getDerivedStateFromError(err: Error): S { return { err }; }
  componentDidCatch(err: Error, info: ErrorInfo) { console.error('EDRA error:', err, info); }
  render() {
    if (this.state.err) {
      return (
        <div style={{ maxWidth: 560, margin: '40px auto', padding: 24, fontFamily: 'Inter, system-ui, sans-serif', color: 'var(--gray-900)' }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 20, color: 'var(--danger)' }}>Ada yang salah</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-600)', marginBottom: 14 }}>EDRA mengalami error. Coba refresh halaman. Kalau terus muncul, screenshot pesan di bawah dan kirim ke admin.</div>
          <pre style={{ background: 'var(--danger-soft)', border: '1px solid var(--danger-soft)', padding: 12, borderRadius: 8, fontSize: 11, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{this.state.err.message}{this.state.err.stack ? '\n\n' + this.state.err.stack : ''}</pre>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button type="button" onClick={() => location.reload()} style={{ minHeight: 44, padding: '0 20px', background: 'var(--accent)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>⟳ Reload</button>
            <button type="button" onClick={() => { localStorage.clear(); location.href = '/'; }} style={{ minHeight: 44, padding: '0 20px', background: 'var(--surface)', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Reset & kembali ke home</button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
