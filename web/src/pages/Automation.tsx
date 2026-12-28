import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { toast } from '../lib/toast';

type Template = { code: string; name: string };
type Sched = {
  id: string;
  name: string;
  description: string | null;
  template_codes: string[];
  period: 'daily' | 'weekly' | 'monthly';
  cron_hour: number;
  cron_minute: number;
  cron_dow: number | null;
  cron_dom: number | null;
  recipients: string[];
  format: 'html' | 'csv' | 'both';
  include_charts: boolean;
  include_photos: boolean;
  is_active: boolean;
  last_run_at: string | null;
  last_run_status: string | null;
  next_run_at: string | null;
};
type Run = {
  id: string; schedule_id: string; run_at: string; status: string;
  message: string | null; rows_counted: number | null; duration_ms: number | null;
};

const DOW_LABELS = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];

function describeSchedule(s: Sched): string {
  const time = String(s.cron_hour).padStart(2, '0') + ':' + String(s.cron_minute).padStart(2, '0');
  if (s.period === 'daily') return 'Setiap hari jam ' + time;
  if (s.period === 'weekly') return 'Setiap ' + DOW_LABELS[s.cron_dow ?? 1] + ' jam ' + time;
  return 'Tanggal ' + (s.cron_dom ?? 1) + ' tiap bulan, jam ' + time;
}

function emptyDraft(ownerId: string): Partial<Sched> & { owner_id: string } {
  return {
    owner_id: ownerId, name: '', description: '', template_codes: [],
    period: 'weekly', cron_hour: 8, cron_minute: 0, cron_dow: 1, cron_dom: 1,
    recipients: [], format: 'html', include_charts: false, include_photos: false,
    is_active: true
  };
}

export default function Automation() {
  const { user } = useAuth();
  const [tpls, setTpls] = useState<Template[]>([]);
  const [rows, setRows] = useState<Sched[]>([]);
  const [runs, setRuns] = useState<Record<string, Run[]>>({});
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState<Partial<Sched> | null>(null);
  const [recipientInput, setRecipientInput] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoaded(false);
    const [t, s] = await Promise.all([
      supabase.from('report_templates').select('code,name').eq('is_active', true).order('name'),
      supabase.from('scheduled_reports').select('*').order('updated_at', { ascending: false })
    ]);
    setTpls((t.data as Template[]) ?? []);
    setRows((s.data as Sched[]) ?? []);
    setLoaded(true);
    // Last 3 runs per schedule (optional UI)
    const schIds = ((s.data as Sched[]) ?? []).map((x) => x.id);
    if (schIds.length) {
      const { data: rn } = await supabase.from('scheduled_report_runs').select('*').in('schedule_id', schIds).order('run_at', { ascending: false }).limit(100);
      const byId: Record<string, Run[]> = {};
      for (const r of (rn as Run[] ?? [])) (byId[r.schedule_id] = byId[r.schedule_id] || []).push(r);
      setRuns(byId);
    }
  }
  useEffect(() => { if (user) load(); }, [user]);

  function openNew() {
    if (!user) return;
    setModal(emptyDraft(user.id));
    setRecipientInput('');
  }
  function openEdit(s: Sched) {
    setModal({ ...s });
    setRecipientInput('');
  }

  async function save() {
    if (!modal || !user) return;
    if (!modal.name || modal.name.trim().length < 2) { toast.error('Nama minimal 2 karakter'); return; }
    if (!modal.recipients?.length) { toast.error('Tambah minimal 1 email penerima'); return; }
    setBusy(true);
    const payload: Partial<Sched> & { owner_id?: string } = {
      ...modal,
      owner_id: (modal as { owner_id?: string }).owner_id || user.id,
    };
    const { error } = modal.id
      ? await supabase.from('scheduled_reports').update(payload).eq('id', modal.id)
      : await supabase.from('scheduled_reports').insert(payload);
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    toast.success(modal.id ? 'Jadwal diperbarui' : 'Jadwal dibuat');
    setModal(null);
    load();
  }

  async function toggle(s: Sched) {
    await supabase.from('scheduled_reports').update({ is_active: !s.is_active }).eq('id', s.id);
    toast.success(s.is_active ? 'Jadwal dimatikan' : 'Jadwal diaktifkan');
    load();
  }

  async function remove(s: Sched) {
    if (!confirm('Hapus jadwal "' + s.name + '"? Log history ikut terhapus.')) return;
    await supabase.from('scheduled_reports').delete().eq('id', s.id);
    toast.success('Jadwal dihapus');
    load();
  }

  function addRecipient() {
    const email = recipientInput.trim();
    if (!email) return;
    if (!/^\S+@\S+\.\S+$/.test(email)) { toast.error('Email tidak valid'); return; }
    if (modal?.recipients?.includes(email)) { toast.info('Email sudah ada'); return; }
    setModal({ ...modal, recipients: [...(modal?.recipients || []), email] });
    setRecipientInput('');
  }
  function removeRecipient(email: string) {
    setModal({ ...modal, recipients: (modal?.recipients || []).filter((e) => e !== email) });
  }
  function toggleTemplate(code: string) {
    const curr = modal?.template_codes || [];
    setModal({ ...modal, template_codes: curr.includes(code) ? curr.filter((c) => c !== code) : [...curr, code] });
  }

  const activeCount = useMemo(() => rows.filter((r) => r.is_active).length, [rows]);

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Automated Reporting</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Rekap otomatis dikirim ke email sesuai jadwal. {activeCount} aktif dari {rows.length} jadwal.</div>
        </div>
        <button type="button" onClick={openNew} className="btn btn-primary">
          <Icon.Plus size={13} color="#fff" /> Jadwal Baru
        </button>
      </div>

      {/* Setup banner — supaya user tahu butuh setup GAS trigger */}
      <div className="card" style={{ padding: '10px 14px', marginBottom: 14, background: 'var(--accent-soft)', border: '1px solid rgba(13,138,96,.2)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <Icon.Alert size={14} color="var(--accent-text)" />
        <div style={{ flex: 1, fontSize: 12, color: 'var(--accent-text)', lineHeight: 1.5 }}>
          <b>Setup satu kali:</b> Pastikan GAS backend sudah punya trigger harian yang panggil <code style={{ background: 'var(--surface)', padding: '1px 4px', borderRadius: 3 }}>runScheduledReports()</code>. Script baca jadwal di sini, generate HTML, kirim via <code style={{ background: 'var(--surface)', padding: '1px 4px', borderRadius: 3 }}>MailApp.sendEmail()</code>. Lihat <a href={'https://github.com/eful92/edra/blob/main/WHY_EDRA.md'} target="_blank" rel="noopener" style={{ color: 'var(--accent)' }}>docs →</a>
        </div>
      </div>

      {!loaded && <SkeletonList count={3} />}
      {loaded && rows.length === 0 && (
        <div className="card">
          <EmptyState
            icon={Icon.Mail}
            title="Belum ada jadwal rekap"
            description="Buat jadwal pertama — misal: rekap muat & penyok tiap Senin pagi ke manajer."
            action={<button type="button" onClick={openNew} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Jadwal Baru</button>}
          />
        </div>
      )}

      {loaded && rows.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.map((s) => {
            const recentRuns = (runs[s.id] || []).slice(0, 3);
            return (
              <div key={s.id} className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ padding: '12px 14px', borderBottom: 'var(--border)', display: 'flex', gap: 10, alignItems: 'center' }}>
                  <span style={{ width: 32, height: 32, borderRadius: 'var(--r-md)', background: s.is_active ? 'var(--accent-soft)' : 'var(--gray-100)', color: s.is_active ? 'var(--accent-text)' : 'var(--gray-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon.Mail size={15} color="currentColor" />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{s.name}</b>
                      {!s.is_active && <span className="badge">Nonaktif</span>}
                      {s.last_run_status === 'success' && <span className="badge badge-success">Sukses</span>}
                      {s.last_run_status?.startsWith('error') && <span className="badge badge-danger">Error</span>}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                      {describeSchedule(s)} · {s.recipients.length} penerima · {s.template_codes.length || 'semua'} template
                    </div>
                  </div>
                  <button type="button" onClick={() => toggle(s)} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                    {s.is_active ? 'Matikan' : 'Aktifkan'}
                  </button>
                  <button type="button" onClick={() => openEdit(s)} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                    <Icon.Settings size={11} /> Edit
                  </button>
                  <button type="button" onClick={() => remove(s)} className="btn" style={{ height: 28, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}>
                    <Icon.Trash size={11} color="currentColor" />
                  </button>
                </div>
                {/* Run history inline */}
                {recentRuns.length > 0 && (
                  <div style={{ padding: '8px 14px', background: 'var(--gray-50)', fontSize: 10, color: 'var(--gray-600)', display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Riwayat:</span>
                    {recentRuns.map((r) => (
                      <span key={r.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span style={{ width: 6, height: 6, borderRadius: 999, background: r.status === 'success' ? 'var(--success)' : r.status === 'error' ? 'var(--danger)' : 'var(--gray-400)' }} />
                        {new Date(r.run_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                        {r.rows_counted != null && ' · ' + r.rows_counted + ' baris'}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal CRUD */}
      {modal && (
        <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, overflowY: 'auto' }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2>{modal.id ? 'Edit Jadwal' : 'Jadwal Baru'}</h2>
              <button type="button" onClick={() => setModal(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Nama jadwal *
                <input value={modal.name || ''} onChange={(e) => setModal({ ...modal, name: e.target.value })} placeholder="mis. Rekap Muat Mingguan ke Manajer" className="input" style={{ marginTop: 4 }} autoFocus />
              </label>

              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Periode rekap
                <select value={modal.period || 'weekly'} onChange={(e) => setModal({ ...modal, period: e.target.value as 'daily'|'weekly'|'monthly' })} className="input" style={{ marginTop: 4 }}>
                  <option value="daily">Harian (rekap kemarin)</option>
                  <option value="weekly">Mingguan (rekap minggu lalu)</option>
                  <option value="monthly">Bulanan (rekap bulan lalu)</option>
                </select>
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Jam
                  <input type="number" min={0} max={23} value={modal.cron_hour ?? 8} onChange={(e) => setModal({ ...modal, cron_hour: Number(e.target.value) })} className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                </label>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Menit
                  <input type="number" min={0} max={59} value={modal.cron_minute ?? 0} onChange={(e) => setModal({ ...modal, cron_minute: Number(e.target.value) })} className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                </label>
                {modal.period === 'weekly' && (
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Hari
                    <select value={modal.cron_dow ?? 1} onChange={(e) => setModal({ ...modal, cron_dow: Number(e.target.value) })} className="input" style={{ marginTop: 4 }}>
                      {DOW_LABELS.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  </label>
                )}
                {modal.period === 'monthly' && (
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Tanggal
                    <input type="number" min={1} max={28} value={modal.cron_dom ?? 1} onChange={(e) => setModal({ ...modal, cron_dom: Number(e.target.value) })} className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                  </label>
                )}
              </div>

              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 4 }}>Template yang di-rekap (kosong = semua)</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {tpls.map((t) => {
                    const on = modal.template_codes?.includes(t.code);
                    return (
                      <button key={t.code} type="button" onClick={() => toggleTemplate(t.code)} style={{ padding: '4px 10px', border: on ? '1px solid var(--accent)' : 'var(--border)', borderRadius: 999, fontSize: 11, cursor: 'pointer', background: on ? 'var(--accent-soft)' : '#fff', color: on ? 'var(--accent-text)' : 'var(--gray-700)' }}>
                        {t.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 4 }}>Kirim ke email *</div>
                <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                  <input value={recipientInput} onChange={(e) => setRecipientInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRecipient(); } }} placeholder="manajer@rucika.id" className="input" style={{ flex: 1 }} type="email" />
                  <button type="button" onClick={addRecipient} className="btn"><Icon.Plus size={12} /> Tambah</button>
                </div>
                {modal.recipients && modal.recipients.length > 0 && (
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    {modal.recipients.map((email) => (
                      <span key={email} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', background: 'var(--gray-100)', borderRadius: 999, fontSize: 11 }}>
                        {email}
                        <button type="button" onClick={() => removeRecipient(email)} className="edra-icon-btn" style={{ width: 16, height: 16, background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', padding: 0 }}><Icon.X size={10} /></button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Format email
                <select value={modal.format || 'html'} onChange={(e) => setModal({ ...modal, format: e.target.value as 'html'|'csv'|'both' })} className="input" style={{ marginTop: 4 }}>
                  <option value="html">HTML (inline, langsung baca di email)</option>
                  <option value="csv">CSV (lampiran, buka di Excel)</option>
                  <option value="both">Keduanya — body HTML + lampiran CSV</option>
                </select>
              </label>

              <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingTop: 4 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)' }}>
                  <input type="checkbox" checked={modal.include_charts || false} onChange={(e) => setModal({ ...modal, include_charts: e.target.checked })} style={{ accentColor: 'var(--accent)' }} />
                  Sertakan chart (PNG)
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)' }}>
                  <input type="checkbox" checked={modal.include_photos || false} onChange={(e) => setModal({ ...modal, include_photos: e.target.checked })} style={{ accentColor: 'var(--accent)' }} />
                  Sertakan thumbnail foto
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)' }}>
                  <input type="checkbox" checked={modal.is_active ?? true} onChange={(e) => setModal({ ...modal, is_active: e.target.checked })} style={{ accentColor: 'var(--accent)' }} />
                  Aktif
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
              <button type="button" onClick={() => setModal(null)} className="btn">Batal</button>
              <button type="button" onClick={save} disabled={busy} className="btn btn-primary" style={{ flex: 1 }}>
                {busy ? 'Menyimpan...' : <><Icon.Save size={13} color="#fff" /> {modal.id ? 'Simpan Perubahan' : 'Buat Jadwal'}</>}
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
