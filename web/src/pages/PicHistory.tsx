import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; reject_reason: string | null; payload_json: Record<string, unknown>; created_at: string };
const label: Record<string, string> = { DRAFT: 'Draft', SUBMITTED: 'Menunggu', REVIEWED: 'Direview', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };
const statusColor = (s: string) => s === 'APPROVED' ? '#0d8a60' : s === 'REJECTED' ? '#c43d42' : s === 'DRAFT' ? '#6b7a74' : '#a85c10';
const iconByCode: Record<string, string> = { muat: '🚚', penyok: '⚠', cuci: '💧', meter: '📊', lembur: '⏱' };
const chipColor: Record<string, { bg: string; fg: string }> = { muat: { bg: '#e0edf7', fg: '#1769aa' }, penyok: { bg: '#fdeed6', fg: '#bd6a17' }, cuci: { bg: '#d4f0e3', fg: '#0f6b48' }, meter: { bg: '#e7dff5', fg: '#7351b5' }, lembur: { bg: '#fdeecb', fg: '#a85c10' } };

function dateGroup(t: string): string {
  const d = new Date(t);
  const today = new Date(); const yest = new Date(); yest.setDate(yest.getDate() - 1);
  const ymd = (x: Date) => x.toISOString().slice(0, 10);
  if (ymd(d) === ymd(today)) return 'Hari ini';
  if (ymd(d) === ymd(yest)) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export default function PicHistory() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [rows, setRows] = useState<Report[]>([]);
  const [filter, setFilter] = useState<'all'|'DRAFT'|'SUBMITTED'|'APPROVED'|'REJECTED'>('all');
  const [tplFilter, setTplFilter] = useState('');
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Report | null>(null);
  const [tplNames, setTplNames] = useState<Record<string, string>>({});

  useEffect(() => {
    supabase.from('report_templates').select('code,name').then(({ data }) => {
      setTplNames(Object.fromEntries(((data as { code: string; name: string }[]) ?? []).map((t) => [t.code, t.name])));
    });
  }, []);

  async function load() {
    if (!user) return;
    supabase.from('reports').select('id,no,template_code,tgl,status,reject_reason,payload_json,created_at').eq('created_by', user.id).order('created_at', { ascending: false }).limit(200).then(({ data }) => setRows((data as Report[]) ?? []));
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [user]);

  const filtered = useMemo(() => rows.filter((r) => {
    if (filter !== 'all' && r.status !== filter) return false;
    if (tplFilter && r.template_code !== tplFilter) return false;
    if (q && !((r.no + ' ' + JSON.stringify(r.payload_json)).toLowerCase().includes(q.toLowerCase()))) return false;
    return true;
  }), [rows, filter, tplFilter, q]);

  const grouped = useMemo(() => {
    const m: Record<string, Report[]> = {};
    filtered.forEach((r) => { const g = dateGroup(r.created_at); if (!m[g]) m[g] = []; m[g].push(r); });
    return m;
  }, [filtered]);

  const kpi = {
    all: rows.length, draft: rows.filter((r) => r.status === 'DRAFT').length,
    waiting: rows.filter((r) => r.status === 'SUBMITTED' || r.status === 'REVIEWED').length,
    approved: rows.filter((r) => r.status === 'APPROVED').length,
    rejected: rows.filter((r) => r.status === 'REJECTED').length
  };

  const templates = Array.from(new Set(rows.map((r) => r.template_code)));

  function shareWA(r: Report) {
    const text = encodeURIComponent('Laporan ' + (tplNames[r.template_code] || r.template_code.toUpperCase()) + '\nNo: ' + r.no + '\nTgl: ' + r.tgl + '\nStatus: ' + (label[r.status] || r.status) + (r.reject_reason ? '\nCatatan: ' + r.reject_reason : ''));
    window.open('https://wa.me/?text=' + text, '_blank');
  }
  function duplicate(r: Report) {
    const KEY = 'edra:draft:' + r.template_code;
    const copy = { ...r.payload_json };
    delete (copy as Record<string, unknown>)._geo;
    localStorage.setItem(KEY, JSON.stringify(copy));
    nav('/pic/form/' + r.template_code);
  }
  function geoLink(payload: Record<string, unknown>): string | null {
    const g = payload._geo as { lat: number; lng: number } | undefined;
    if (!g || typeof g.lat !== 'number' || typeof g.lng !== 'number') return null;
    return 'https://www.google.com/maps?q=' + g.lat + ',' + g.lng;
  }

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f0f4f2', paddingBottom: 80 }}>
      <header style={{ padding: '18px 18px 10px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#fff', color: '#0f1e18', fontSize: 18, cursor: 'pointer' }}>←</button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 20, color: '#0f1e18' }}>Riwayat</h1>
          <div style={{ fontSize: 12, color: '#6b7a74' }}>{kpi.all} laporan</div>
        </div>
        <button type="button" onClick={load} title="Refresh" style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#fff', color: '#0d8a60', fontSize: 16, cursor: 'pointer' }}>⟳</button>
      </header>

      <div style={{ padding: '0 18px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {[['Draft', kpi.draft, '#6b7a74', '#f0f4f2'], ['Menunggu', kpi.waiting, '#a85c10', '#fdeecb'], ['OK', kpi.approved, '#0d8a60', '#d4f0e3'], ['Tolak', kpi.rejected, '#c43d42', '#fdd4d6']].map(([l, n, c, bg]) => (
          <div key={l as string} style={{ background: bg as string, borderRadius: 14, padding: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: c as string, fontWeight: 700 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: c as string }}>{n as number}</div>
          </div>
        ))}
      </div>

      <div style={{ padding: '14px 18px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Cari nomor atau isi..." style={{ minHeight: 44, border: 0, borderRadius: 12, padding: '0 16px', background: '#fff' }} />
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
          {(['all','DRAFT','SUBMITTED','APPROVED','REJECTED'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} style={{ padding: '8px 16px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: filter === f ? '#0d8a60' : '#fff', color: filter === f ? '#fff' : '#6b7a74', border: 0 }}>{f === 'all' ? 'Semua' : label[f] || f}</button>
          ))}
        </div>
        {templates.length > 1 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
            <button type="button" onClick={() => setTplFilter('')} style={{ padding: '6px 12px', borderRadius: 16, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: !tplFilter ? '#d4f0e3' : '#fff', color: '#0d8a60', border: 0 }}>Semua jenis</button>
            {templates.map((t) => (
              <button key={t} type="button" onClick={() => setTplFilter(t)} style={{ padding: '6px 12px', borderRadius: 16, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: tplFilter === t ? '#d4f0e3' : '#fff', color: '#0d8a60', border: 0 }}>{iconByCode[t] || '📄'} {tplNames[t] || t.toUpperCase()}</button>
            ))}
          </div>
        )}
      </div>

      <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {filtered.length === 0 && <div style={{ textAlign: 'center', padding: 40, color: '#6b7a74', fontSize: 13, background: '#fff', borderRadius: 18 }}>📭 Tidak ada laporan di filter ini.</div>}
        {Object.entries(grouped).map(([g, items]) => (
          <section key={g}>
            <h3 style={{ margin: '0 0 8px', fontSize: 12, color: '#6b7a74', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, padding: '0 4px' }}>{g}</h3>
            <div style={{ background: '#fff', borderRadius: 18, overflow: 'hidden' }}>
              {items.map((r, i) => {
                const c = chipColor[r.template_code] || { bg: '#f0f4f2', fg: '#6b7a74' };
                return (
                  <button key={r.id} type="button" onClick={() => setSel(r)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 12, padding: '14px 16px', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', borderTop: i ? '1px solid #f0f4f2' : 0 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 12, background: c.bg, color: c.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{iconByCode[r.template_code] || '📄'}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f1e18' }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.no} · {r.tgl}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, color: statusColor(r.status), textAlign: 'right' }}>{label[r.status] || r.status}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '24px 24px 0 0', width: '100%', maxWidth: 560, padding: 20, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}><div style={{ width: 40, height: 4, background: '#e5ebe8', borderRadius: 2 }} /></div>
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 14 }}>
              <div style={{ width: 48, height: 48, borderRadius: 14, background: (chipColor[sel.template_code] || { bg: '#f0f4f2', fg: '#6b7a74' }).bg, color: (chipColor[sel.template_code] || { bg: '#f0f4f2', fg: '#6b7a74' }).fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 }}>{iconByCode[sel.template_code] || '📄'}</div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: 16 }}>{tplNames[sel.template_code] || sel.template_code}</h3>
                <div style={{ fontSize: 12, color: '#6b7a74' }}>{sel.no} · {sel.tgl}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} style={{ background: '#f0f4f2', border: 0, width: 32, height: 32, borderRadius: 16, cursor: 'pointer', color: '#6b7a74', fontSize: 16 }}>×</button>
            </div>
            <span style={{ display: 'inline-block', background: statusColor(sel.status) + '20', color: statusColor(sel.status), fontWeight: 700, padding: '4px 12px', borderRadius: 20, fontSize: 12 }}>{label[sel.status] || sel.status}</span>
            {sel.reject_reason && <div style={{ background: '#fdd4d6', color: '#8f2228', padding: 12, borderRadius: 12, fontSize: 13, marginTop: 12 }}><b>Alasan ditolak:</b><br />{sel.reject_reason}</div>}
            <div style={{ background: '#f0f4f2', borderRadius: 14, padding: 14, fontSize: 13, marginTop: 14 }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (k === '_geo' && typeof v === 'object' && v !== null) {
                  const g = v as { lat: number; lng: number };
                  return <div key={k} style={{ marginBottom: 8 }}><b>📍 Lokasi:</b> {g.lat.toFixed(5)}, {g.lng.toFixed(5)} <a href={'https://www.google.com/maps?q=' + g.lat + ',' + g.lng} target="_blank" rel="noopener" style={{ color: '#0d8a60', marginLeft: 6 }}>Maps ↗</a></div>;
                }
                if (typeof v === 'object' && v !== null && 'url' in v) {
                  return <div key={k} style={{ marginBottom: 10 }}><b>{k}:</b><br /><img src={(v as { url: string }).url} alt={k} style={{ maxWidth: '100%', maxHeight: 240, borderRadius: 10, marginTop: 4 }} /></div>;
                }
                return <div key={k} style={{ marginBottom: 6 }}><b>{k}:</b> {typeof v === 'object' ? JSON.stringify(v) : String(v)}</div>;
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => shareWA(sel)} style={{ flex: 1, minHeight: 48, background: '#25D366', color: '#fff', border: 0, borderRadius: 14, fontWeight: 700, cursor: 'pointer' }}>📱 WhatsApp</button>
              <button type="button" onClick={() => { duplicate(sel); setSel(null); }} style={{ flex: 1, minHeight: 48, background: '#f0f4f2', color: '#0d8a60', border: 0, borderRadius: 14, fontWeight: 700, cursor: 'pointer' }}>⧉ Duplikat</button>
              {geoLink(sel.payload_json) && <a href={geoLink(sel.payload_json)!} target="_blank" rel="noopener" style={{ minHeight: 48, padding: '0 16px', background: '#e0edf7', color: '#1769aa', border: 0, borderRadius: 14, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center' }}>📍</a>}
              {(sel.status === 'DRAFT' || sel.status === 'REJECTED') && (
                <Link to={'/pic/form/' + sel.template_code} style={{ width: '100%', minHeight: 48, background: '#0d8a60', color: '#fff', borderRadius: 14, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {sel.status === 'REJECTED' ? 'Perbaiki Laporan' : 'Lanjutkan Draft'}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      <MobileTabBar />
    </div>
  );
}
