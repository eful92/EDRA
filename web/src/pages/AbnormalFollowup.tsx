import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';

type Finding = { id: string; report_id: string; pj_user_id: string | null; tenggat: string | null; akar_masalah: string | null; tindakan: string | null; status: 'OPEN'|'PROSES'|'SELESAI'; created_at: string };
type Report = { id: string; no: string; tgl: string; template_code: string };
type Profile = { id: string; full_name: string; role: string };

const chipClass: Record<string, string> = {
  OPEN: 'badge badge-danger', PROSES: 'badge badge-warning', SELESAI: 'badge badge-success'
};

export default function AbnormalFollowup() {
  const { user } = useAuth();
  const [rows, setRows] = useState<(Finding & { report: Report | null; pj?: Profile | null })[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Finding>>({});
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState<'all'|'OPEN'|'PROSES'|'SELESAI'>('all');
  const [showNew, setShowNew] = useState(false);
  const [newQ, setNewQ] = useState('');
  const [reports, setReports] = useState<Report[]>([]);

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
    setErr('');
    const patch = { ...edit } as Partial<Finding>;
    if (patch.status === 'SELESAI' && (!String(patch.akar_masalah || cur.akar_masalah || '').trim() || !String(patch.tindakan || cur.tindakan || '').trim())) {
      setErr('Akar masalah dan tindakan wajib diisi sebelum Selesai'); return;
    }
    const { error } = await supabase.from('report_findings').update(patch).eq('id', cur.id);
    if (error) { setErr(error.message); return; }
    toast.success('Tersimpan'); setEdit({}); load();
  }

  async function deleteFinding() {
    if (!cur) return;
    if (!confirm('Hapus temuan ini?')) return;
    await supabase.from('report_findings').delete().eq('id', cur.id);
    setSel(null); toast.success('Dihapus'); load();
  }

  async function createFromReport(r: Report) {
    const { data, error } = await supabase.from('report_findings').insert({ report_id: r.id, created_by: user?.id, status: 'OPEN' }).select().single();
    if (error) { toast.error(error.message); return; }
    setShowNew(false); setNewQ(''); setReports([]); toast.success('Tindak lanjut dibuat');
    await load();
    setSel((data as Finding).id);
  }

  const filtered = filter === 'all' ? rows : rows.filter((r) => r.status === filter);
  const kpis = { all: rows.length, open: rows.filter((r) => r.status === 'OPEN').length, proses: rows.filter((r) => r.status === 'PROSES').length, selesai: rows.filter((r) => r.status === 'SELESAI').length };
  const overdue = useMemo(() => rows.filter((r) => r.tenggat && r.tenggat < new Date().toISOString().slice(0, 10) && r.status !== 'SELESAI').length, [rows]);

  const kpiCards = [
    { label: 'Semua', n: kpis.all, color: 'var(--gray-900)' },
    { label: 'Open', n: kpis.open, color: 'var(--danger)' },
    { label: 'Proses', n: kpis.proses, color: 'var(--warning)' },
    { label: 'Selesai', n: kpis.selesai, color: 'var(--success)' },
    { label: 'Lewat tenggat', n: overdue, color: overdue > 0 ? 'var(--danger)' : 'var(--gray-900)' }
  ];

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Tindak Lanjut Abnormal</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Setiap temuan punya PJ, tenggat, akar masalah, dan tindakan.</div>
        </div>
        <button type="button" onClick={() => { setShowNew(true); setNewQ(''); setReports([]); }} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Tindak Lanjut Baru</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 14 }}>
        {kpiCards.map((k) => (
          <div key={k.label} className="card" style={{ padding: '10px 12px' }}>
            <div style={{ fontSize: 10, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>{k.label}</div>
            <div style={{ fontSize: 22, fontWeight: 600, color: k.color, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{k.n}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2, marginBottom: 10 }}>
        {(['all','OPEN','PROSES','SELESAI'] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 11, background: filter === f ? 'var(--gray-100)' : 'transparent', color: filter === f ? 'var(--gray-900)' : 'var(--gray-600)' }}>{f === 'all' ? 'Semua' : f}</button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.length === 0 ? (
            <div className="card"><EmptyState icon={Icon.Alert} title="Tidak ada temuan" description="Belum ada tindak lanjut di filter ini." compact /></div>
          ) : filtered.map((r) => {
            const isOverdue = r.tenggat && r.tenggat < new Date().toISOString().slice(0, 10) && r.status !== 'SELESAI';
            return (
              <button key={r.id} type="button" onClick={() => { setSel(r.id); setEdit({}); setErr(''); }} className="card" style={{ textAlign: 'left', border: sel === r.id ? '1px solid var(--accent)' : 'var(--border)', padding: 12, cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <div style={{ minWidth: 0 }}>
                    <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{r.report?.no || '(laporan hilang)'}</b>
                    {r.report && <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.report.template_code.toUpperCase()} · {r.report.tgl}</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    {isOverdue && <span className="badge badge-danger">Lewat tenggat</span>}
                    <span className={chipClass[r.status]}>{r.status}</span>
                  </div>
                </div>
                <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 4 }}>PJ: <b>{r.pj?.full_name || '—'}</b> · Tenggat: <b>{r.tenggat || '—'}</b></div>
                {r.akar_masalah && <div style={{ fontSize: 11, marginTop: 4, color: 'var(--gray-700)' }}><b>Akar:</b> {r.akar_masalah.slice(0, 100)}{r.akar_masalah.length > 100 && '…'}</div>}
              </button>
            );
          })}
        </div>

        <div className="card" style={{ padding: 14, position: 'sticky', top: 60, alignSelf: 'start', maxHeight: 'calc(100vh - 100px)', overflowY: 'auto' }}>
          {!cur ? (
            <EmptyState icon={Icon.Clipboard} title="Pilih temuan" description="Pilih di kiri untuk edit PJ, tenggat, akar masalah, dan tindakan." compact />
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <h2>{cur.report?.no || 'Temuan ' + cur.id.slice(0, 8)}</h2>
                <button type="button" onClick={deleteFinding} title="Hapus" className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}><Icon.Trash size={11} color="currentColor" /></button>
              </div>
              {cur.report && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10, fontFamily: 'var(--font-mono)' }}>Dari {cur.report.template_code.toUpperCase()} · {cur.report.tgl}</div>}
              <label style={{ display: 'block', marginTop: 8, fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>PJ (penanggung jawab)
                <select value={(edit.pj_user_id ?? cur.pj_user_id) || ''} onChange={(e) => setEdit({ ...edit, pj_user_id: e.target.value || null })} className="input" style={{ marginTop: 4 }}>
                  <option value="">(belum ditentukan)</option>
                  {users.map((u) => <option key={u.id} value={u.id}>{u.full_name} ({u.role})</option>)}
                </select>
              </label>
              <label style={{ display: 'block', marginTop: 8, fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Tenggat
                <input type="date" value={(edit.tenggat ?? cur.tenggat) || ''} onChange={(e) => setEdit({ ...edit, tenggat: e.target.value })} className="input" style={{ marginTop: 4 }} />
              </label>
              <label style={{ display: 'block', marginTop: 8, fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Akar masalah
                <textarea rows={3} value={(edit.akar_masalah ?? cur.akar_masalah) || ''} onChange={(e) => setEdit({ ...edit, akar_masalah: e.target.value })} placeholder="5 why / fishbone" style={{ width: '100%', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 8, marginTop: 4, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-sans)' }} />
              </label>
              <label style={{ display: 'block', marginTop: 8, fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Tindakan perbaikan
                <textarea rows={3} value={(edit.tindakan ?? cur.tindakan) || ''} onChange={(e) => setEdit({ ...edit, tindakan: e.target.value })} placeholder="Apa yang dilakukan + siapa + kapan" style={{ width: '100%', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 8, marginTop: 4, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-sans)' }} />
              </label>
              <label style={{ display: 'block', marginTop: 8, fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>Status
                <select value={edit.status || cur.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as 'OPEN'|'PROSES'|'SELESAI' })} className="input" style={{ marginTop: 4 }}>
                  <option>OPEN</option><option>PROSES</option><option>SELESAI</option>
                </select>
              </label>
              {err && <div style={{ color: 'var(--danger)', fontSize: 11, marginTop: 8, padding: 8, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)' }}>{err}</div>}
              <button type="button" onClick={save} className="btn btn-primary" style={{ marginTop: 10, width: '100%', height: 36 }}>Simpan</button>
            </>
          )}
        </div>
      </div>

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2>Tindak Lanjut dari Laporan</h2>
              <button type="button" onClick={() => setShowNew(false)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 10 }}>Cari laporan sumber temuan abnormal (mis. laporan yang statusnya ditolak atau butuh perbaikan).</div>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={13} /></span>
              <input value={newQ} onChange={(e) => setNewQ(e.target.value)} placeholder="Cari nomor laporan (mis. MUAT atau 0051)" className="input" style={{ paddingLeft: 30, height: 38 }} autoFocus />
            </div>
            <div className="card" style={{ marginTop: 8, maxHeight: 280, overflowY: 'auto', padding: 0 }}>
              {reports.length === 0 && newQ.length < 2 && <EmptyState icon={Icon.Search} title="Ketik 2+ karakter" description="Masukkan nomor laporan untuk cari." compact />}
              {reports.length === 0 && newQ.length >= 2 && <EmptyState icon={Icon.Clipboard} title="Tidak ada laporan cocok" compact />}
              {reports.map((r, i) => (
                <button key={r.id} type="button" onClick={() => createFromReport(r)} style={{ display: 'block', width: '100%', textAlign: 'left', padding: 10, border: 0, borderTop: i ? 'var(--border)' : 0, background: 'var(--surface)', cursor: 'pointer' }}>
                  <b style={{ fontSize: 12 }}>{r.no}</b>
                  <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.template_code.toUpperCase()} · {r.tgl}</span>
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <button type="button" onClick={() => setShowNew(false)} className="btn">Tutup</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
