import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';

type Finding = { id: string; report_id: string; pj_user_id: string | null; tenggat: string | null; akar_masalah: string | null; tindakan: string | null; status: 'OPEN'|'PROSES'|'SELESAI'; created_at: string };
type Report = { id: string; no: string; tgl: string; template_code: string };
type Profile = { id: string; full_name: string; role: string };

const chip: Record<string, { bg: string; fg: string }> = {
  OPEN: { bg: '#fdecec', fg: '#a8292f' }, PROSES: { bg: '#fff3e7', fg: '#8a4b0c' }, SELESAI: { bg: '#e9f7f1', fg: '#0f6b48' }
};

export default function AbnormalFollowup() {
  const { user } = useAuth();
  const [rows, setRows] = useState<(Finding & { report: Report | null; pj?: Profile | null })[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Finding>>({});
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [filter, setFilter] = useState<'all'|'OPEN'|'PROSES'|'SELESAI'>('all');
  const [showNew, setShowNew] = useState(false);
  const [newQ, setNewQ] = useState('');
  const [reports, setReports] = useState<Report[]>([]);
  const [newErr, setNewErr] = useState('');

  async function load() {
    const [a, b] = await Promise.all([
      supabase.from('report_findings').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('profiles').select('id,full_name,role').eq('is_active', true).order('full_name')
    ]);
    const findings = (a.data as Finding[]) ?? [];
    const userMap = new Map(((b.data as Profile[]) ?? []).map((u) => [u.id, u]));
    setUsers((b.data as Profile[]) ?? []);
    const ids = Array.from(new Set(findings.map((f) => f.report_id)));
    const { data: rs } = ids.length ? await supabase.from('reports').select('id,no,tgl,template_code').in('id', ids) : { data: [] };
    const rMap = new Map((rs as Report[] | null ?? []).map((r) => [r.id, r]));
    setRows(findings.map((f) => ({ ...f, report: rMap.get(f.report_id) || null, pj: f.pj_user_id ? userMap.get(f.pj_user_id) : null })));
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!newQ.trim() || newQ.length < 2) { setReports([]); return; }
    supabase.from('reports').select('id,no,tgl,template_code').ilike('no', '%' + newQ.toUpperCase() + '%').order('tgl', { ascending: false }).limit(10).then(({ data }) => setReports((data as Report[]) ?? []));
  }, [newQ]);

  const cur = rows.find((r) => r.id === sel);

  async function save() {
    if (!cur || !user) return;
    setErr(''); setMsg('');
    const patch = { ...edit } as Partial<Finding>;
    if (patch.status === 'SELESAI' && (!String(patch.akar_masalah || cur.akar_masalah || '').trim() || !String(patch.tindakan || cur.tindakan || '').trim())) {
      setErr('Akar masalah dan tindakan wajib diisi sebelum Selesai'); return;
    }
    const { error } = await supabase.from('report_findings').update(patch).eq('id', cur.id);
    if (error) { setErr(error.message); return; }
    setMsg('✓ Tersimpan'); setEdit({}); load();
  }

  async function deleteFinding() {
    if (!cur) return;
    if (!confirm('Hapus temuan ini?')) return;
    await supabase.from('report_findings').delete().eq('id', cur.id);
    setSel(null); setMsg('✓ Dihapus'); load();
  }

  async function createFromReport(r: Report) {
    setNewErr('');
    const { data, error } = await supabase.from('report_findings').insert({ report_id: r.id, created_by: user?.id, status: 'OPEN' }).select().single();
    if (error) { setNewErr(error.message); return; }
    setShowNew(false); setNewQ(''); setReports([]); setMsg('✓ Tindak lanjut dibuat');
    await load();
    setSel((data as Finding).id);
  }

  const filtered = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  const kpis = { all: rows.length, open: rows.filter((r) => r.status === 'OPEN').length, proses: rows.filter((r) => r.status === 'PROSES').length, selesai: rows.filter((r) => r.status === 'SELESAI').length };
  const overdue = useMemo(() => rows.filter((r) => r.tenggat && r.tenggat < new Date().toISOString().slice(0, 10) && r.status !== 'SELESAI').length, [rows]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Tindak lanjut abnormal</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Setiap temuan punya PJ, tenggat, akar masalah, dan tindakan</div></div>
        <button type="button" onClick={() => { setShowNew(true); setNewErr(''); setNewQ(''); setReports([]); }} style={{ minHeight: 40, padding: '0 16px', background: '#16845b', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Tindak lanjut baru</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 14 }}>
        {[['Semua', kpis.all, '#172536'], ['Open', kpis.open, '#a8292f'], ['Proses', kpis.proses, '#8a4b0c'], ['Selesai', kpis.selesai, '#0f6b48'], ['Lewat tenggat', overdue, overdue > 0 ? '#c43d42' : '#172536']].map(([l, n, c]) => (
          <div key={l as string} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 12 }}>
            <div style={{ fontSize: 11, color: '#5b6b80' }}>{l}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: c as string }}>{n as number}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        {(['all','OPEN','PROSES','SELESAI'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} style={{ minHeight: 34, padding: '0 14px', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', background: filter === f ? '#102b46' : '#eef3f8', color: filter === f ? '#fff' : '#45566b' }}>{f === 'all' ? 'Semua' : f}</button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.length === 0 && <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada temuan.</div>}
          {filtered.map((r) => {
            const isOverdue = r.tenggat && r.tenggat < new Date().toISOString().slice(0, 10) && r.status !== 'SELESAI';
            return (
              <button key={r.id} type="button" onClick={() => { setSel(r.id); setEdit({}); setMsg(''); setErr(''); }} style={{ textAlign: 'left', background: '#fff', border: sel === r.id ? '2px solid #1769aa' : '1px solid #e3e9f0', borderRadius: 12, padding: 14, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b>{r.report?.no || '(laporan hilang)'}</b>
                    {r.report && <span style={{ fontSize: 11, color: '#5b6b80', marginLeft: 6 }}>{r.report.template_code.toUpperCase()} · {r.report.tgl}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {isOverdue && <span style={{ background: '#fdecec', color: '#a8292f', fontSize: 10, fontWeight: 700, padding: '2px 6px', borderRadius: 4 }}>LEWAT TENGGAT</span>}
                    <span style={{ background: chip[r.status].bg, color: chip[r.status].fg, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{r.status}</span>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: '#5b6b80', marginTop: 4 }}>PJ: {r.pj?.full_name || '-'} · Tenggat: {r.tenggat || '-'}</div>
                {r.akar_masalah && <div style={{ fontSize: 12, marginTop: 4 }}><b>Akar:</b> {r.akar_masalah.slice(0, 100)}{r.akar_masalah.length > 100 && '...'}</div>}
              </button>
            );
          })}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, position: 'sticky', top: 60, alignSelf: 'start', maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {!cur && <div style={{ color: '#5b6b80', fontSize: 13 }}>Pilih temuan di kiri.</div>}
          {cur && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h2 style={{ margin: 0, fontSize: 15 }}>{cur.report?.no || 'Temuan ' + cur.id.slice(0, 8)}</h2>
                <button type="button" onClick={deleteFinding} title="Hapus" style={{ padding: '4px 8px', border: '1px solid #c43d42', background: '#fff', color: '#a8292f', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>🗑</button>
              </div>
              {cur.report && <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 8 }}>Dari laporan {cur.report.template_code.toUpperCase()} tanggal {cur.report.tgl}</div>}
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>PJ (penanggung jawab)
                <select value={(edit.pj_user_id ?? cur.pj_user_id) || ''} onChange={(e) => setEdit({ ...edit, pj_user_id: e.target.value || null })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}>
                  <option value="">(belum ditentukan)</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
                </select>
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Tenggat
                <input type="date" value={(edit.tenggat ?? cur.tenggat) || ''} onChange={(e) => setEdit({ ...edit, tenggat: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Akar masalah
                <textarea rows={3} value={(edit.akar_masalah ?? cur.akar_masalah) || ''} onChange={(e) => setEdit({ ...edit, akar_masalah: e.target.value })} placeholder="5 why / fishbone" style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Tindakan perbaikan
                <textarea rows={3} value={(edit.tindakan ?? cur.tindakan) || ''} onChange={(e) => setEdit({ ...edit, tindakan: e.target.value })} placeholder="Apa yang dilakukan + siapa + kapan" style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Status
                <select value={edit.status || cur.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as 'OPEN'|'PROSES'|'SELESAI' })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}>
                  <option>OPEN</option><option>PROSES</option><option>SELESAI</option>
                </select>
              </label>
              {err && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 8 }}>{err}</div>}
              {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 8 }}>{msg}</div>}
              <button type="button" onClick={save} style={{ marginTop: 10, width: '100%', minHeight: 44, background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Simpan</button>
            </>
          )}
        </div>
      </div>

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#fff', borderRadius: 14, padding: 24, width: '100%', maxWidth: 520 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Tindak Lanjut dari Laporan</h2>
              <button type="button" onClick={() => setShowNew(false)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: '#5b6b80' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: '#5b6b80', marginBottom: 10 }}>Cari laporan sumber temuan abnormal (mis. laporan yang statusnya ditolak atau butuh perbaikan).</div>
            <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Cari nomor laporan (mis. MUAT atau 0051)" style={{ width: '100%', minHeight: 44, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 12px', boxSizing: 'border-box' }} autoFocus />
            <div style={{ marginTop: 10, maxHeight: 320, overflowY: 'auto', border: '1px solid #e3e9f0', borderRadius: 8 }}>
              {reports.length === 0 && newQ.length < 2 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 12 }}>Ketik minimal 2 karakter nomor laporan.</div>}
              {reports.length === 0 && newQ.length >= 2 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80', fontSize: 12 }}>Tidak ada laporan cocok.</div>}
              {reports.map((r) => (
                <button key={r.id} type="button" onClick={() => createFromReport(r)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 12, border: 0, borderBottom: '1px solid #e3e9f0', background: '#fff', cursor: 'pointer' }}>
                  <b>{r.no}</b> <span style={{ fontSize: 11, color: '#5b6b80' }}>{r.template_code.toUpperCase()} · {r.tgl}</span>
                </button>
              ))}
            </div>
            {newErr && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 8 }}>{newErr}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setShowNew(false)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
