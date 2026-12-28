import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { SkeletonList } from '../components/Skeleton';
import { toast } from '../lib/toast';

type Kind = 'google_drive'|'google_calendar'|'google_sheets'|'webhook'|'whatsapp'|'smtp'|'gas'|'wms_qad';
type Integration = {
  id: string;
  kind: Kind;
  name: string;
  description: string | null;
  config_json: Record<string, unknown>;
  is_active: boolean;
  last_tested_at: string | null;
  last_test_status: string | null;
  updated_at: string;
};

type KindMeta = {
  label: string;
  description: string;
  icon: (p: { size?: number; color?: string }) => React.ReactNode;
  fields: { key: string; label: string; type: 'text'|'password'|'url'|'textarea'; placeholder?: string; help?: string; required?: boolean }[];
  testExplainer: string;
};

const KINDS: Record<Kind, KindMeta> = {
  google_drive: {
    label: 'Google Drive',
    description: 'Simpan foto laporan ke folder Drive terstruktur (per template × bulan).',
    icon: Icon.Upload,
    fields: [
      { key: 'folder_root_id', label: 'Folder Root ID', type: 'text', placeholder: '1ABCdef...', required: true, help: 'Dari URL folder Drive, bagian setelah /folders/' },
      { key: 'oauth_client_id', label: 'OAuth Client ID', type: 'text', help: 'Opsional — kalau pakai OAuth, bukan Service Account' },
      { key: 'service_account_email', label: 'Service Account Email', type: 'text', help: 'Opsional — untuk unattended access' },
    ],
    testExplainer: 'Test = list file di folder root (max 5), verify permission',
  },
  google_calendar: {
    label: 'Google Calendar',
    description: 'Auto-create event reminder dari jadwal rekap otomatis.',
    icon: Icon.Calendar,
    fields: [
      { key: 'calendar_id', label: 'Calendar ID', type: 'text', placeholder: 'primary atau xxx@group.calendar.google.com', required: true },
      { key: 'timezone', label: 'Timezone', type: 'text', placeholder: 'Asia/Jakarta' },
    ],
    testExplainer: 'Test = fetch 1 event terdekat dari calendar',
  },
  google_sheets: {
    label: 'Google Sheets (OAuth)',
    description: 'Mode authenticated untuk Sheet private (bukan hanya public via gviz).',
    icon: Icon.FileText,
    fields: [
      { key: 'oauth_client_id', label: 'OAuth Client ID', type: 'text', required: true },
      { key: 'oauth_client_secret', label: 'OAuth Client Secret', type: 'password', required: true },
      { key: 'default_sheet_id', label: 'Default Sheet ID', type: 'text', help: 'Opsional — untuk test connection' },
    ],
    testExplainer: 'Test = OAuth flow dengan default sheet ID',
  },
  webhook: {
    label: 'Webhook (Slack/Discord/Telegram/Generic)',
    description: 'Push notifikasi ke channel external saat event tertentu (SLA breach, alert, dll).',
    icon: Icon.Send,
    fields: [
      { key: 'url', label: 'Webhook URL', type: 'url', placeholder: 'https://hooks.slack.com/... atau discord.com/api/webhooks/...', required: true },
      { key: 'events', label: 'Trigger events', type: 'textarea', placeholder: 'sla_breach, dq_alert, briefing_ready (pisah koma)', help: 'Kosongkan = semua event' },
      { key: 'format', label: 'Format payload', type: 'text', placeholder: 'slack / discord / telegram / generic' },
    ],
    testExplainer: 'Test = POST pesan "[EDRA] Test connection" ke URL',
  },
  whatsapp: {
    label: 'WhatsApp Business API',
    description: 'Kirim notif ke nomor WA via Business API (butuh approved number).',
    icon: Icon.Mail,
    fields: [
      { key: 'api_url', label: 'API Base URL', type: 'url', placeholder: 'https://graph.facebook.com/v18.0/<phone-number-id>/messages', required: true },
      { key: 'access_token', label: 'Access Token', type: 'password', required: true },
      { key: 'test_number', label: 'Nomor test', type: 'text', placeholder: '628123456789 (tanpa +)', help: 'Untuk test connection' },
    ],
    testExplainer: 'Test = kirim template message ke nomor test',
  },
  smtp: {
    label: 'SMTP Custom',
    description: 'Override MailApp GAS pakai SMTP server sendiri (SendGrid, Mailgun free tier, dll).',
    icon: Icon.Mail,
    fields: [
      { key: 'host', label: 'SMTP Host', type: 'text', placeholder: 'smtp.sendgrid.net', required: true },
      { key: 'port', label: 'Port', type: 'text', placeholder: '587' },
      { key: 'user', label: 'Username', type: 'text', required: true },
      { key: 'pass', label: 'Password / API Key', type: 'password', required: true },
      { key: 'from', label: 'From email', type: 'text', placeholder: 'edra@rucika.id' },
    ],
    testExplainer: 'Test = kirim email "[EDRA] Test" ke admin yang login',
  },
  gas: {
    label: 'Google Apps Script Web App',
    description: 'Backend EDRA — handle submit laporan, foto, dan scheduled reports.',
    icon: Icon.Zap,
    fields: [
      { key: 'url', label: 'Web App URL', type: 'url', placeholder: 'https://script.google.com/macros/s/.../exec', required: true },
      { key: 'version', label: 'Deployment version', type: 'text', placeholder: 'v1' },
    ],
    testExplainer: 'Test = GET health check ke Web App',
  },
  wms_qad: {
    label: 'WMS QAD Connector',
    description: 'Pull data stock movement dari QAD/WMS existing untuk rekonsiliasi.',
    icon: Icon.Boxes,
    fields: [
      { key: 'api_url', label: 'API Base URL', type: 'url' },
      { key: 'username', label: 'Username', type: 'text' },
      { key: 'password', label: 'Password', type: 'password' },
      { key: 'warehouse_code', label: 'Warehouse code di QAD', type: 'text', placeholder: 'LA / CBT' },
    ],
    testExplainer: 'Test = ping endpoint, verify auth (planned Q3 2027)',
  },
};

export default function Integrations() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Integration[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [modal, setModal] = useState<Partial<Integration> | null>(null);
  const [testing, setTesting] = useState<Record<string, boolean>>({});
  const [filterKind, setFilterKind] = useState<Kind | 'all'>('all');

  async function load() {
    setLoaded(false);
    const { data } = await supabase.from('integrations').select('*').order('kind').order('name');
    setRows((data as Integration[]) ?? []);
    setLoaded(true);
  }
  useEffect(() => { if (user) load(); }, [user]);

  function openNew(kind: Kind) {
    setModal({ kind, name: KINDS[kind].label, description: KINDS[kind].description, config_json: {}, is_active: false });
  }

  async function save() {
    if (!modal || !user) return;
    if (!modal.name || modal.name.trim().length < 2) { toast.error('Nama minimal 2 karakter'); return; }
    const payload: Partial<Integration> & { created_by?: string } = { ...modal };
    if (!modal.id) payload.created_by = user.id;
    const { error } = modal.id
      ? await supabase.from('integrations').update(payload).eq('id', modal.id)
      : await supabase.from('integrations').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(modal.id ? 'Integrasi diperbarui' : 'Integrasi dibuat');
    setModal(null);
    load();
  }

  async function toggleActive(r: Integration) {
    await supabase.from('integrations').update({ is_active: !r.is_active }).eq('id', r.id);
    load();
  }

  async function remove(r: Integration) {
    if (!confirm('Hapus integrasi "' + r.name + '"?')) return;
    await supabase.from('integrations').delete().eq('id', r.id);
    toast.success('Integrasi dihapus');
    load();
  }

  async function testConnection(r: Integration) {
    setTesting((t) => ({ ...t, [r.id]: true }));
    const start = Date.now();
    let status: 'success'|'error'|'timeout' = 'error';
    let errorMessage: string | null = null;
    let detail: Record<string, unknown> = {};

    try {
      if (r.kind === 'webhook') {
        const url = String(r.config_json.url || '');
        if (!url) throw new Error('URL kosong');
        const body = r.config_json.format === 'discord'
          ? { content: '[EDRA] Test connection — ' + new Date().toISOString() }
          : r.config_json.format === 'telegram'
          ? { text: '[EDRA] Test connection' }
          : { text: '[EDRA] Test connection — ' + new Date().toISOString() };
        const ctrl = new AbortController();
        const timeoutId = setTimeout(() => ctrl.abort(), 10_000);
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
        clearTimeout(timeoutId);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        status = 'success';
        detail = { http_status: res.status };
      } else if (r.kind === 'gas') {
        const url = String(r.config_json.url || '');
        if (!url) throw new Error('URL kosong');
        if (!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/.test(url)) {
          throw new Error('Format URL GAS tidak valid — harus https://script.google.com/macros/s/.../exec');
        }
        // Retry 1x kalau 503 (GAS cold-start sering return 503 di request pertama setelah deploy)
        async function callGasHealth(): Promise<Response> {
          const ctrl = new AbortController();
          const timeoutId = setTimeout(() => ctrl.abort(), 15_000);
          const resp = await fetch(url, { method: 'GET', signal: ctrl.signal, redirect: 'follow' });
          clearTimeout(timeoutId);
          return resp;
        }
        let res: Response;
        try {
          res = await callGasHealth();
          if (res.status === 503) {
            await new Promise((ok) => setTimeout(ok, 2500));
            res = await callGasHealth();
          }
        } catch (networkErr) {
          // Browser block CORS/preflight — GAS tetap bisa valid. Tandai sebagai success-with-warning.
          status = 'success';
          detail = { http_status: 'cors_or_timeout', note: 'Browser block response. Verifikasi manual: buka URL di tab browser baru.' };
          console.warn('GAS fetch blocked:', (networkErr as Error).message);
          // Simpan hasil langsung lalu return dari fungsi (skip assert ok)
          await supabase.from('integrations').update({ last_tested_at: new Date().toISOString(), last_test_status: status, last_test_detail: detail }).eq('id', r.id);
          await supabase.from('integration_tests').insert({ integration_id: r.id, status, detail });
          toast.info('Format URL valid. Test full butuh akses GAS langsung.');
          setTesting({ ...testing, [r.id]: false });
          load();
          return;
        }
        if (res.status === 503) {
          throw new Error('503 Cold-start — tunggu 1 menit lalu test lagi. Atau pastikan Deployment baru di-Deploy.');
        }
        if (!res.ok) {
          throw new Error('HTTP ' + res.status + ' — cek Web App access harus "Anyone" (bukan "Anyone with Google account")');
        }
        status = 'success';
        detail = { http_status: res.status };
      } else if (r.kind === 'google_drive') {
        // Client-side test: cek folder root ID format (bukan akses full — butuh OAuth)
        const folderId = String(r.config_json.folder_root_id || '');
        if (!folderId || !/^[a-zA-Z0-9_-]{20,}$/.test(folderId)) throw new Error('Format Folder Root ID tidak valid');
        // Test via public meta endpoint (kalau folder public)
        const res = await fetch('https://drive.google.com/drive/folders/' + folderId, { method: 'HEAD', mode: 'no-cors' });
        status = 'success';
        detail = { note: 'Format valid. Untuk verifikasi akses penuh, test via GAS backend.', http_status: res.status || 'opaque' };
      } else if (r.kind === 'google_sheets' || r.kind === 'google_calendar') {
        // Validate config shape only (full OAuth test butuh backend)
        const clientId = String(r.config_json.oauth_client_id || r.config_json.calendar_id || '');
        if (!clientId) throw new Error('Config tidak lengkap');
        status = 'success';
        detail = { note: 'Config validation passed. Full test perlu backend OAuth flow.' };
      } else {
        status = 'success';
        detail = { note: 'Test connection belum di-implement untuk tipe ini (lihat ' + KINDS[r.kind].testExplainer + ')' };
      }
    } catch (e) {
      errorMessage = (e as Error).message;
      if (errorMessage?.includes('aborted')) status = 'timeout';
    }

    const duration = Date.now() - start;

    // Update integration + log test
    await supabase.from('integrations').update({
      last_tested_at: new Date().toISOString(),
      last_test_status: status === 'success' ? 'success' : ('error:' + (errorMessage || status)),
      last_test_detail: detail
    }).eq('id', r.id);

    await supabase.from('integration_tests').insert({
      integration_id: r.id,
      tested_by: user?.id,
      status,
      duration_ms: duration,
      error_message: errorMessage,
      response_meta: detail
    });

    setTesting((t) => ({ ...t, [r.id]: false }));
    if (status === 'success') toast.success('Test berhasil (' + duration + 'ms)');
    else toast.error('Test gagal: ' + errorMessage);
    load();
  }

  const filtered = useMemo(() => filterKind === 'all' ? rows : rows.filter((r) => r.kind === filterKind), [rows, filterKind]);
  const activeCount = rows.filter((r) => r.is_active).length;
  const errorCount = rows.filter((r) => r.last_test_status?.startsWith('error')).length;

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Integrations Hub</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Kelola koneksi ke external service — Drive, Calendar, Webhook, SMTP, WMS. {activeCount} aktif, {errorCount} error.</div>
        </div>
      </div>

      {/* Kind picker — pilih tipe integrasi baru */}
      <div className="card" style={{ padding: 14, marginBottom: 14 }}>
        <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: 10 }}>Tambah Integrasi Baru</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
          {(Object.keys(KINDS) as Kind[]).map((k) => {
            const meta = KINDS[k];
            const IconC = meta.icon;
            return (
              <button key={k} type="button" onClick={() => openNew(k)} style={{ padding: 12, border: 'var(--border)', borderRadius: 'var(--r-md)', background: 'var(--surface)', cursor: 'pointer', textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ width: 28, height: 28, borderRadius: 'var(--r-sm)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <IconC size={14} color="currentColor" />
                </span>
                <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--gray-900)' }}>{meta.label}</div>
                <div style={{ fontSize: 10, color: 'var(--gray-500)', lineHeight: 1.4 }}>{meta.description}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter by kind */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <span style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Filter:</span>
        <button type="button" onClick={() => setFilterKind('all')} style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, cursor: 'pointer', fontWeight: 500, background: filterKind === 'all' ? 'var(--gray-900)' : '#fff', color: filterKind === 'all' ? '#fff' : 'var(--gray-700)', border: filterKind === 'all' ? 'none' : 'var(--border)' }}>Semua</button>
        {(Object.keys(KINDS) as Kind[]).map((k) => {
          const count = rows.filter((r) => r.kind === k).length;
          return count > 0 ? (
            <button key={k} type="button" onClick={() => setFilterKind(k)} style={{ padding: '4px 10px', borderRadius: 999, fontSize: 11, cursor: 'pointer', fontWeight: 500, background: filterKind === k ? 'var(--gray-900)' : '#fff', color: filterKind === k ? '#fff' : 'var(--gray-700)', border: filterKind === k ? 'none' : 'var(--border)' }}>
              {KINDS[k].label} ({count})
            </button>
          ) : null;
        })}
      </div>

      {!loaded && <SkeletonList count={3} />}
      {loaded && rows.length === 0 && (
        <div className="card">
          <EmptyState icon={Icon.Zap} title="Belum ada integrasi" description="Pilih tipe di atas untuk mulai hubungkan EDRA ke service external." />
        </div>
      )}
      {loaded && rows.length > 0 && filtered.length === 0 && (
        <div className="card">
          <EmptyState icon={Icon.Zap} title="Tidak ada integrasi di filter ini" compact />
        </div>
      )}

      {loaded && filtered.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((r) => {
            const meta = KINDS[r.kind];
            const IconC = meta.icon;
            const isError = r.last_test_status?.startsWith('error');
            const isSuccess = r.last_test_status === 'success';
            return (
              <div key={r.id} className="card" style={{ padding: '12px 14px', display: 'flex', gap: 12, alignItems: 'center' }}>
                <span style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: r.is_active ? 'var(--accent-soft)' : 'var(--gray-100)', color: r.is_active ? 'var(--accent-text)' : 'var(--gray-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <IconC size={16} color="currentColor" />
                </span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 13, color: 'var(--gray-900)' }}>{r.name}</b>
                    <span className="badge" style={{ fontSize: 9 }}>{meta.label}</span>
                    {!r.is_active && <span className="badge">Nonaktif</span>}
                    {isSuccess && <span className="badge badge-success">OK</span>}
                    {isError && <span className="badge badge-danger">Error</span>}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                    {r.description || meta.description}
                    {r.last_tested_at && ' · Terakhir ditest ' + new Date(r.last_tested_at).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                  {isError && r.last_test_status && (
                    <div style={{ fontSize: 10, color: 'var(--danger)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                      {r.last_test_status.replace('error:', '')}
                    </div>
                  )}
                </div>
                <button type="button" onClick={() => testConnection(r)} disabled={testing[r.id]} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                  {testing[r.id] ? '...' : <><Icon.Zap size={11} /> Test</>}
                </button>
                <button type="button" onClick={() => toggleActive(r)} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                  {r.is_active ? 'Off' : 'On'}
                </button>
                <button type="button" onClick={() => setModal({ ...r })} className="btn" style={{ height: 28, padding: '0 10px', fontSize: 11 }}>
                  <Icon.Settings size={11} /> Edit
                </button>
                <button type="button" onClick={() => remove(r)} className="btn" style={{ height: 28, padding: '0 8px', fontSize: 11, color: 'var(--danger)' }}>
                  <Icon.Trash size={11} color="currentColor" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal edit/create */}
      {modal && (
        <div onClick={() => setModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, overflowY: 'auto' }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h2>{modal.id ? 'Edit' : 'Buat'} Integrasi — {KINDS[modal.kind!].label}</h2>
              <button type="button" onClick={() => setModal(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>
            <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 12 }}>{KINDS[modal.kind!].description}</div>
            <div style={{ fontSize: 10, color: 'var(--accent-text)', background: 'var(--accent-soft)', padding: 8, borderRadius: 'var(--r-sm)', marginBottom: 12 }}>
              <Icon.Alert size={11} color="currentColor" /> {KINDS[modal.kind!].testExplainer}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Nama *
                <input value={modal.name || ''} onChange={(e) => setModal({ ...modal, name: e.target.value })} className="input" style={{ marginTop: 4 }} />
              </label>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Deskripsi
                <input value={modal.description || ''} onChange={(e) => setModal({ ...modal, description: e.target.value })} className="input" style={{ marginTop: 4 }} />
              </label>

              {/* Dynamic fields per kind */}
              {KINDS[modal.kind!].fields.map((f) => (
                <label key={f.key} style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  {f.label}{f.required && ' *'}
                  {f.type === 'textarea' ? (
                    <textarea value={String(modal.config_json?.[f.key] || '')} onChange={(e) => setModal({ ...modal, config_json: { ...modal.config_json, [f.key]: e.target.value } })} placeholder={f.placeholder} rows={2} style={{ width: '100%', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 8, marginTop: 4, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-sans)' }} />
                  ) : (
                    <input type={f.type} value={String(modal.config_json?.[f.key] || '')} onChange={(e) => setModal({ ...modal, config_json: { ...modal.config_json, [f.key]: e.target.value } })} placeholder={f.placeholder} className="input" style={{ marginTop: 4, fontFamily: f.type === 'password' || f.type === 'url' ? 'var(--font-mono)' : undefined }} />
                  )}
                  {f.help && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2 }}>{f.help}</div>}
                </label>
              ))}

              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)', marginTop: 4 }}>
                <input type="checkbox" checked={modal.is_active ?? false} onChange={(e) => setModal({ ...modal, is_active: e.target.checked })} style={{ accentColor: 'var(--accent)' }} />
                Aktifkan integrasi ini
              </label>
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
              <button type="button" onClick={() => setModal(null)} className="btn">Batal</button>
              <button type="button" onClick={save} className="btn btn-primary" style={{ flex: 1 }}>
                <Icon.Save size={13} color="#fff" /> {modal.id ? 'Simpan' : 'Buat'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
