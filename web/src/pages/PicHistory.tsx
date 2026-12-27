import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import MobileTabBar from '../components/MobileTabBar';
import { Icon } from '../components/Icon';

type Report = { id: string; no: string; template_code: string; tgl: string; status: string; reject_reason: string | null; payload_json: Record<string, unknown>; created_at: string };
const label: Record<string, string> = { DRAFT: 'Draft', SUBMITTED: 'Menunggu', REVIEWED: 'Direview', APPROVED: 'Disetujui', REJECTED: 'Ditolak' };
const statusColor = (s: string) => s === 'APPROVED' ? '#047857' : s === 'REJECTED' ? '#b91c1c' : s === 'DRAFT' ? '#6b7280' : '#b45309';
const statusBg = (s: string) => s === 'APPROVED' ? '#d1fae5' : s === 'REJECTED' ? '#fee2e2' : s === 'DRAFT' ? '#f3f4f6' : '#fef3c7';

const iconByCode: Record<string, (p: { size?: number; color?: string }) => React.ReactNode> = {
  muat: Icon.Truck, penyok: Icon.Alert, cuci: Icon.Droplet, meter: Icon.Gauge, lembur: Icon.Timer
};
const chipColor: Record<string, { bg: string; fg: string }> = {
  muat: { bg: '#dbeafe', fg: '#1d4ed8' }, penyok: { bg: '#fed7aa', fg: '#c2410c' },
  cuci: { bg: '#d1fae5', fg: '#047857' }, meter: { bg: '#e9d5ff', fg: '#7e22ce' },
  lembur: { bg: '#fef3c7', fg: '#b45309' }
};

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
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f8faf9', paddingBottom: 100 }}>
      <header style={{ padding: '22px 20px 10px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: '#fff', color: '#0f1e18', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <Icon.ChevronLeft size={20} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 22, color: '#0f1e18', fontWeight: 700, letterSpacing: -0.3 }}>Riwayat</h1>
          <div style={{ fontSize: 12, color: '#6b7a74' }}>{kpi.all} laporan total</div>
        </div>
        <button type="button" onClick={load} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: '#fff', color: '#0d8a60', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <Icon.Refresh size={18} />
        </button>
      </header>

      <div style={{ padding: '0 20px', display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
        {[['Draft', kpi.draft, '#6b7280', '#f3f4f6'], ['Menunggu', kpi.waiting, '#b45309', '#fef3c7'], ['OK', kpi.approved, '#047857', '#d1fae5'], ['Tolak', kpi.rejected, '#b91c1c', '#fee2e2']].map(([l, n, c, bg]) => (
          <div key={l as string} style={{ background: bg as string, borderRadius: 16, padding: 12, textAlign: 'center' }}>
            <div style={{ fontSize: 10, color: c as string, fontWeight: 700, letterSpacing: 0.3 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: c as string, marginTop: 2 }}>{n as number}</div>
          </div>
        ))}
      </div>

      <div style={{ padding: '18px 20px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ position: 'relative' }}>
          <div style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af', display: 'flex' }}><Icon.Search size={18} /></div>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor atau isi laporan..." style={{ width: '100%', minHeight: 48, border: 0, borderRadius: 14, padding: '0 16px 0 44px', background: '#fff', fontSize: 14, boxShadow: '0 2px 8px rgba(0,0,0,.04)', boxSizing: 'border-box' }} />
        </div>
        <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
          {(['all','DRAFT','SUBMITTED','APPROVED','REJECTED'] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFilter(f)} style={{ padding: '8px 16px', borderRadius: 20, fontSize: 12, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: filter === f ? '#0d8a60' : '#fff', color: filter === f ? '#fff' : '#6b7a74', border: 0, boxShadow: filter === f ? '0 4px 12px rgba(13,138,96,.3)' : '0 1px 2px rgba(0,0,0,.04)' }}>{f === 'all' ? 'Semua' : label[f] || f}</button>
          ))}
        </div>
        {templates.length > 1 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto', margin: '0 -20px', padding: '0 20px' }}>
            <button type="button" onClick={() => setTplFilter('')} style={{ padding: '6px 12px', borderRadius: 16, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: !tplFilter ? '#d1fae5' : '#fff', color: '#047857', border: 0 }}>Semua jenis</button>
            {templates.map((t) => {
              const IconC = iconByCode[t] || Icon.List;
              return (
                <button key={t} type="button" onClick={() => setTplFilter(t)} style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '6px 12px', borderRadius: 16, fontSize: 11, fontWeight: 700, cursor: 'pointer', whiteSpace: 'nowrap', background: tplFilter === t ? '#d1fae5' : '#fff', color: '#047857', border: 0 }}>
                  <IconC size={12} color="#047857" />{tplNames[t] || t.toUpperCase()}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: 50, color: '#6b7a74', fontSize: 14, background: '#fff', borderRadius: 20, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
            <div style={{ width: 56, height: 56, borderRadius: 28, background: '#f3f4f6', margin: '0 auto 14px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon.List size={28} color="#9ca3af" /></div>
            <div style={{ fontWeight: 600, color: '#374151' }}>Tidak ada laporan</div>
            <div style={{ fontSize: 12, marginTop: 4 }}>Coba ubah filter atau isi laporan baru</div>
          </div>
        )}
        {Object.entries(grouped).map(([g, items]) => (
          <section key={g}>
            <h3 style={{ margin: '0 0 10px', fontSize: 12, color: '#6b7a74', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, padding: '0 4px' }}>{g}</h3>
            <div style={{ background: '#fff', borderRadius: 20, overflow: 'hidden', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
              {items.map((r, i) => {
                const c = chipColor[r.template_code] || { bg: '#f3f4f6', fg: '#6b7a74' };
                const IconC = iconByCode[r.template_code] || Icon.List;
                return (
                  <button key={r.id} type="button" onClick={() => setSel(r)} style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 14, padding: '14px 18px', border: 0, background: 'transparent', cursor: 'pointer', textAlign: 'left', borderTop: i ? '1px solid #f3f4f6' : 0 }}>
                    <div style={{ width: 44, height: 44, borderRadius: 14, background: c.bg, color: c.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <IconC size={22} color={c.fg} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 14, fontWeight: 600, color: '#0f1e18' }}>{tplNames[r.template_code] || r.template_code}</div>
                      <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.no} · {r.tgl}</div>
                    </div>
                    <span style={{ fontSize: 10, fontWeight: 700, color: statusColor(r.status), background: statusBg(r.status), padding: '4px 10px', borderRadius: 20 }}>{label[r.status] || r.status}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {sel && (
        <div onClick={() => setSel(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', backdropFilter: 'blur(4px)', zIndex: 10, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: '28px 28px 0 0', width: '100%', maxWidth: 560, padding: 22, maxHeight: '88vh', overflowY: 'auto', animation: 'slideUp .2s' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><div style={{ width: 40, height: 4, background: '#e5e7eb', borderRadius: 2 }} /></div>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 14 }}>
              <div style={{ width: 52, height: 52, borderRadius: 16, background: (chipColor[sel.template_code] || { bg: '#f3f4f6', fg: '#6b7a74' }).bg, color: (chipColor[sel.template_code] || { bg: '#f3f4f6', fg: '#6b7a74' }).fg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {(() => { const IconC = iconByCode[sel.template_code] || Icon.List; return <IconC size={26} color={(chipColor[sel.template_code] || { bg: '#f3f4f6', fg: '#6b7a74' }).fg} />; })()}
              </div>
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>{tplNames[sel.template_code] || sel.template_code}</h3>
                <div style={{ fontSize: 12, color: '#6b7a74', marginTop: 2 }}>{sel.no} · {sel.tgl}</div>
              </div>
              <button type="button" onClick={() => setSel(null)} style={{ background: '#f3f4f6', border: 0, width: 36, height: 36, borderRadius: 18, cursor: 'pointer', color: '#6b7a74', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon.X size={18} /></button>
            </div>
            <span style={{ display: 'inline-block', background: statusBg(sel.status), color: statusColor(sel.status), fontWeight: 700, padding: '5px 14px', borderRadius: 20, fontSize: 12 }}>{label[sel.status] || sel.status}</span>
            {sel.reject_reason && <div style={{ background: '#fee2e2', color: '#991b1b', padding: 14, borderRadius: 14, fontSize: 13, marginTop: 14, display: 'flex', gap: 10 }}><Icon.Alert size={20} color="#991b1b" /><div><b>Alasan ditolak:</b><br />{sel.reject_reason}</div></div>}
            <div style={{ background: '#f8faf9', borderRadius: 16, padding: 16, fontSize: 13, marginTop: 16 }}>
              {Object.entries(sel.payload_json).map(([k, v]) => {
                if (k === '_geo' && typeof v === 'object' && v !== null) {
                  const g = v as { lat: number; lng: number };
                  return <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, padding: 10, background: '#dbeafe', borderRadius: 10 }}>
                    <Icon.MapPin size={18} color="#1d4ed8" />
                    <div style={{ flex: 1 }}><b style={{ color: '#1d4ed8' }}>Lokasi:</b> {g.lat.toFixed(5)}, {g.lng.toFixed(5)}</div>
                    <a href={'https://www.google.com/maps?q=' + g.lat + ',' + g.lng} target="_blank" rel="noopener" style={{ padding: '4px 12px', background: '#1d4ed8', color: '#fff', borderRadius: 8, fontSize: 11, textDecoration: 'none', fontWeight: 700 }}>Maps</a>
                  </div>;
                }
                if (typeof v === 'object' && v !== null && 'url' in v) {
                  return <div key={k} style={{ marginBottom: 12 }}>
                    <div style={{ fontSize: 11, color: '#6b7a74', fontWeight: 600, marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.3 }}>{k}</div>
                    <img src={(v as { url: string }).url} alt={k} style={{ maxWidth: '100%', maxHeight: 280, borderRadius: 12, display: 'block' }} />
                  </div>;
                }
                return <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '6px 0', borderBottom: '1px solid #f3f4f6', fontSize: 13 }}>
                  <span style={{ color: '#6b7a74', textTransform: 'capitalize' }}>{k.replace(/_/g, ' ')}</span>
                  <span style={{ color: '#0f1e18', fontWeight: 600, textAlign: 'right' }}>{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
                </div>;
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: (sel.status === 'DRAFT' || sel.status === 'REJECTED') ? '1fr 1fr' : '1fr 1fr', gap: 10, marginTop: 16 }}>
              <button type="button" onClick={() => shareWA(sel)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, background: '#25D366', color: '#fff', border: 0, borderRadius: 14, fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
                <Icon.Share size={18} color="#fff" /> WhatsApp
              </button>
              <button type="button" onClick={() => { duplicate(sel); setSel(null); }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 50, background: '#f3f4f6', color: '#0f1e18', border: 0, borderRadius: 14, fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
                <Icon.Copy size={18} /> Duplikat
              </button>
            </div>
            {geoLink(sel.payload_json) && <a href={geoLink(sel.payload_json)!} target="_blank" rel="noopener" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, background: '#dbeafe', color: '#1d4ed8', border: 0, borderRadius: 14, fontWeight: 700, textDecoration: 'none', marginTop: 10 }}><Icon.MapPin size={18} color="#1d4ed8" /> Buka Lokasi di Maps</a>}
            {(sel.status === 'DRAFT' || sel.status === 'REJECTED') && (
              <Link to={'/pic/form/' + sel.template_code} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 10, minHeight: 52, background: 'linear-gradient(135deg,#0d8a60,#12b981)', color: '#fff', borderRadius: 14, fontWeight: 700, textDecoration: 'none', fontSize: 15, boxShadow: '0 6px 20px rgba(13,138,96,.3)' }}>
                {sel.status === 'REJECTED' ? 'Perbaiki Laporan' : 'Lanjutkan Draft'} <Icon.Chevron size={18} color="#fff" />
              </Link>
            )}
          </div>
          <style>{`@keyframes slideUp{from{transform:translateY(100%)}to{transform:translateY(0)}}`}</style>
        </div>
      )}

      <MobileTabBar />
    </div>
  );
}
