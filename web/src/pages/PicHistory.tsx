import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; reject_reason: string | null; payload_json: Record<string, unknown>; created_at: string };
const chip: Record<string, { bg: string; fg: string }> = {
  DRAFT:     { bg: '#eef1f5', fg: '#45566b' },
  SUBMITTED: { bg: '#fff3e7', fg: '#8a4b0c' },
  REVIEWED:  { bg: '#fff3e7', fg: '#8a4b0c' },
  APPROVED:  { bg: '#e9f7f1', fg: '#0f6b48' },
  REJECTED:  { bg: '#fdecec', fg: '#a8292f' }
};
const label: Record<string, string> = { DRAFT: 'Draft', SUBMITTED: 'Menunggu', REVIEWED: 'Direview', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };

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

  const kpi = {
    all: rows.length,
    draft: rows.filter((r) => r.status === 'DRAFT').length,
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
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f7f9fc', paddingBottom: 60 }}>
      <header style={{ background: '#102b46', color: '#fff', padding: '16px 18px', borderRadius: '0 0 22px 22px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#183d5d', color: '#fff', fontSize: 18 }}>←</button>
        <div style={{ flex: 1 }}><h1 style={{ margin: 0, fontSize: 18 }}>Histori saya</h1><div style={{ fontSize: 12, color: '#c5d8ea' }}>{kpi.all} laporan</div></div>
        <button type="button" onClick={load} title="Refresh" style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#183d5d', color: '#fff', fontSize: 16 }}>⟳</button>
      </header>
      <div style={{ padding: 14, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
        {[['Draft', kpi.draft, '#45566b'], ['Menunggu', kpi.waiting, '#8a4b0c'], ['Disetujui', kpi.approved, '#0f6b48'], ['Ditolak', kpi.rejected, '#a8292f']].map(([l, n, c]) => (
          <div key={l as string} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 10, padding: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: '#5b6b80' }}>{l}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: c as string }}>{n as number}</div>
          </div>
        ))}
      </div>
      <div style={{ padding: '0 14px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor atau isi laporan..." style={{ minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px' }} />
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
          {(['all','DRAFT','SUBMITTED','APPROVED','REJECTED'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} style={{ padding: '6px 14px', borderRadius: 16, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: filter === f ? '#102b46' : '#fff', color: filter === f ? '#fff' : '#45566b', border: '1px solid ' + (filter === f ? '#102b46' : '#cfd9e4') }}>{f === 'all' ? 'Semua' : label[f] || f}</button>
          ))}
        </div>
        {templates.length > 1 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
            <button type="button" onClick={() => setTplFilter('')} style={{ padding: '6px 14px', borderRadius: 16, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: !tplFilter ? '#eaf3fb' : '#fff', color: '#1769aa', border: '1px solid ' + (!tplFilter ? '#1769aa' : '#cfd9e4') }}>Semua tipe</button>
            {templates.map((t) => (
              <button key={t} type="button" onClick={() => setTplFilter(t)} style={{ padding: '6px 14px', borderRadius: 16, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: tplFilter === t ? '#eaf3fb' : '#fff', color: '#1769aa', border: '1px solid ' + (tplFilter === t ? '#1769aa' : '#cfd9e4') }}>{tplNames[t] || t.toUpperCase()}</button>
            ))}
          </div>
        )}
      </div>
      <div style={{ padding: '0 14px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {filtered.length === 0 && <div style={{ textAlign: 'center', padding: 30, color: '#5b6b80', fontSize: 13 }}>Tidak ada laporan di filter ini.</div>}
        {filtered.map((r) => {
          const c = chip[r.status] || chip.DRAFT;
          return (
            <div key={r.id} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
                <b style={{ fontSize: 14 }}>{tplNames[r.template_code] || r.template_code.toUpperCase()}</b>
                <span style={{ background: c.bg, color: c.fg, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{label[r.status] || r.status}</span>
              </div>
              <div style={{ fontSize: 12, color: '#5b6b80' }}>{r.tgl} · {r.no}</div>
              {r.status === 'REJECTED' && r.reject_reason && (
                <div style={{ marginTop: 6, background: '#fdecec', color: '#8f2228', padding: '6px 10px', borderRadius: 6, fontSize: 12 }}>
                  <b>Alasan ditolak:</b> {r.reject_reason}
                </div>
              )}
              <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setSel(r)} style={{ flex: 1, minHeight: 36, background: '#eaf3fb', color: '#1769aa', border: '1px solid #b8d4ea', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>Detail</button>
                <button type="button" onClick={() => shareWA(r)} style={{ minHeight: 36, padding: '0 14px', background: '#25D366', color: '#fff', border: 0, borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>WA</button>
                <button type="button" onClick={() => duplicate(r)} title="Buat laporan baru dengan data yang sama" style={{ minHeight: 36, padding: '0 12px', background: '#fff', color: '#7351b5', border: '1px solid #cfd9e4', borderRadius: 6, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>⧉ Duplikat</button>
                {(r.status === 'DRAFT' || r.status === 'REJECTED') && (
                  <Link to={'/pic/form/' + r.template_code} style={{ padding: '0 14px', minHeight: 36, background: '#1769aa', color: '#fff', borderRadius: 6, fontSize: 12, textDecoration: 'none', fontWeight: 700, display: 'flex', alignItems: 'center' }}>
                    {r.status === 'REJECTED' ? 'Perbaiki' : 'Lanjutkan'}
                  </Link>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.6)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '20px 20px 0 0', width: '100%', maxWidth: 560, padding: 18, maxHeight: '85vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <div><h3 style={{ margin: 0, fontSize: 16 }}>{sel.no}</h3><div style={{ fontSize: 12, color: '#5b6b80' }}>{tplNames[sel.template_code] || sel.template_code.toUpperCase()} · {sel.tgl}</div></div>
              <button type="button" onClick={() => setSel(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ fontSize: 12, marginBottom: 10 }}><span style={{ background: (chip[sel.status] || chip.DRAFT).bg, color: (chip[sel.status] || chip.DRAFT).fg, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{label[sel.status] || sel.status}</span></div>
            {sel.reject_reason && <div style={{ background: '#fdecec', color: '#8f2228', padding: 10, borderRadius: 6, fontSize: 13, marginBottom: 10 }}><b>Alasan ditolak:</b> {sel.reject_reason}</div>}
            <div style={{ background: '#f7f9fc', borderRadius: 8, padding: 12, fontSize: 13 }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (k === '_geo' && typeof v === 'object' && v !== null) {
                  const g = v as { lat: number; lng: number; ts?: string };
                  return (
                    <div key={k} style={{ marginBottom: 10 }}>
                      <b>📍 Lokasi</b>: {g.lat.toFixed(5)}, {g.lng.toFixed(5)}
                      <a href={'https://www.google.com/maps?q=' + g.lat + ',' + g.lng} target="_blank" rel="noopener" style={{ marginLeft: 8, padding: '2px 8px', background: '#1769aa', color: '#fff', borderRadius: 4, fontSize: 11, textDecoration: 'none' }}>Buka Maps ↗</a>
                    </div>
                  );
                }
                if (typeof v === 'object' && v !== null && 'url' in v) {
                  return (
                    <div key={k} style={{ marginBottom: 10 }}>
                      <b>{k}</b>:<br />
                      <img src={(v as { url: string }).url} alt={k} style={{ maxWidth: 200, maxHeight: 200, borderRadius: 6, marginTop: 4 }} />
                    </div>
                  );
                }
                return <div key={k} style={{ marginBottom: 6 }}><b>{k}</b>: {typeof v === 'object' ? JSON.stringify(v) : String(v)}</div>;
              })}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => shareWA(sel)} style={{ flex: 1, minHeight: 44, background: '#25D366', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Share WhatsApp</button>
              <button type="button" onClick={() => { duplicate(sel); setSel(null); }} style={{ flex: 1, minHeight: 44, background: '#fff', color: '#7351b5', border: '1px solid #7351b5', borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>⧉ Duplikat jadi baru</button>
              {geoLink(sel.payload_json) && <a href={geoLink(sel.payload_json)!} target="_blank" rel="noopener" style={{ minHeight: 44, padding: '0 14px', background: '#fff', color: '#1769aa', border: '1px solid #cfd9e4', borderRadius: 8, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center' }}>📍 Maps</a>}
              {(sel.status === 'DRAFT' || sel.status === 'REJECTED') && (
                <Link to={'/pic/form/' + sel.template_code} style={{ flex: 1, minHeight: 44, background: '#1769aa', color: '#fff', borderRadius: 8, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {sel.status === 'REJECTED' ? 'Perbaiki' : 'Lanjutkan Draft'}
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
