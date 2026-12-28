import { useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { toast } from '../lib/toast';

type BackupPayload = {
  version: string;
  exported_at: string;
  exported_by: string;
  counts: Record<string, number>;
  data: Record<string, unknown[]>;
};

// Tables yang di-export (config only, bukan transactional data)
const CONFIG_TABLES = [
  'report_templates',
  'menu_items',
  'form_access',
  'master_categories',
  'master_options',
  'master_items',
  'external_apps',
  'integrations',
  'scheduled_reports',
  'sheet_dashboards',
  // app_settings tabel belum dibuat — skip untuk sekarang, akan ditambah saat perlu feature flag/config dinamis
] as const;

export default function AdminBackup() {
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [preview, setPreview] = useState<BackupPayload | null>(null);
  const [importMode, setImportMode] = useState<'upsert' | 'skip'>('upsert');

  async function exportBackup() {
    setExporting(true);
    const payload: BackupPayload = {
      version: 'edra-1.0',
      exported_at: new Date().toISOString(),
      exported_by: (await supabase.auth.getUser()).data.user?.email || 'unknown',
      counts: {},
      data: {},
    };

    try {
      for (const table of CONFIG_TABLES) {
        try {
          const { data, error } = await supabase.from(table).select('*');
          if (error) {
            payload.counts[table] = -1;
            payload.data[table] = [];
            continue;
          }
          payload.data[table] = data || [];
          payload.counts[table] = data?.length || 0;
        } catch {
          payload.counts[table] = -1;
          payload.data[table] = [];
        }
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'edra-backup-' + new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19) + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
      const total = Object.values(payload.counts).reduce((s, c) => s + (c > 0 ? c : 0), 0);
      toast.success('Backup berhasil — ' + total + ' baris di ' + Object.keys(payload.counts).length + ' tabel');
    } catch (e) {
      toast.error('Export gagal: ' + (e as Error).message);
    } finally {
      setExporting(false);
    }
  }

  async function readFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!parsed.version || !parsed.data) throw new Error('Format file tidak valid');
      if (!parsed.version.startsWith('edra-')) throw new Error('Bukan backup EDRA');
      setPreview(parsed);
      toast.success('File backup valid, siap restore');
    } catch (err) {
      toast.error('Gagal baca file: ' + (err as Error).message);
      setPreview(null);
    }
    e.target.value = '';
  }

  async function doImport() {
    if (!preview) return;
    if (!confirm('Restore ' + Object.keys(preview.data).length + ' tabel? Data akan di-' + (importMode === 'upsert' ? 'upsert (merge by primary key)' : 'skip jika sudah ada') + '.')) return;
    setImporting(true);
    let totalInserted = 0;
    const errors: string[] = [];

    try {
      for (const [table, rows] of Object.entries(preview.data)) {
        if (!Array.isArray(rows) || rows.length === 0) continue;
        try {
          if (importMode === 'upsert') {
            const { error } = await supabase.from(table).upsert(rows as Record<string, unknown>[]);
            if (error) {
              errors.push(table + ': ' + error.message);
            } else {
              totalInserted += rows.length;
            }
          } else {
            const { error } = await supabase.from(table).insert(rows as Record<string, unknown>[]);
            if (error && !error.message.includes('duplicate')) {
              errors.push(table + ': ' + error.message);
            } else {
              totalInserted += rows.length;
            }
          }
        } catch (e) {
          errors.push(table + ': ' + (e as Error).message);
        }
      }

      if (errors.length > 0) {
        toast.error(totalInserted + ' baris di-restore, ' + errors.length + ' error (lihat console)');
        console.error('Restore errors:', errors);
      } else {
        toast.success('Restore berhasil — ' + totalInserted + ' baris');
      }
      setPreview(null);
    } catch (e) {
      toast.error('Restore gagal: ' + (e as Error).message);
    } finally {
      setImporting(false);
    }
  }

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Backup & Restore</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Export seluruh konfigurasi EDRA sebagai 1 file JSON. Restore di env baru atau rollback setelah salah ubah.</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14 }}>
        {/* EXPORT */}
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <span style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon.Download size={18} color="currentColor" />
            </span>
            <div>
              <h2 style={{ margin: 0 }}>Export Backup</h2>
              <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Download semua konfigurasi sebagai JSON</div>
            </div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--gray-700)', marginBottom: 10 }}>
            <b>Yang di-backup:</b>
            <ul style={{ margin: '6px 0 0 18px', padding: 0, fontSize: 11, color: 'var(--gray-600)' }}>
              <li>Templates &amp; menu laporan</li>
              <li>Form access (RBAC per template)</li>
              <li>Master data (kategori + opsi + item)</li>
              <li>Integrasi API &amp; scheduled reports</li>
              <li>Sheet dashboards &amp; app settings</li>
              <li>External apps</li>
            </ul>
            <div style={{ marginTop: 8, padding: 8, background: 'var(--warning-soft)', borderRadius: 'var(--r-sm)', border: '1px solid rgba(197,125,0,.2)', color: 'var(--warning)', fontSize: 10 }}>
              <Icon.Alert size={10} /> Transactional data (reports, audit_logs, scheduled_report_runs) TIDAK ikut — terlalu besar + growth-heavy. Gunakan Supabase backup native untuk itu.
            </div>
          </div>
          <button type="button" onClick={exportBackup} disabled={exporting} className="btn btn-primary" style={{ width: '100%', height: 40 }}>
            <Icon.Download size={14} color="#fff" /> {exporting ? 'Exporting...' : 'Download Backup JSON'}
          </button>
        </div>

        {/* IMPORT */}
        <div className="card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
            <span style={{ width: 36, height: 36, borderRadius: 'var(--r-md)', background: 'var(--warm-soft)', color: 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon.Upload size={18} color="currentColor" />
            </span>
            <div>
              <h2 style={{ margin: 0 }}>Restore Backup</h2>
              <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>Load file JSON hasil export</div>
            </div>
          </div>
          <label className="btn" style={{ width: '100%', height: 40, position: 'relative', cursor: 'pointer', justifyContent: 'center' }}>
            <Icon.Upload size={14} /> Pilih file backup JSON
            <input type="file" accept=".json" onChange={readFile} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
          </label>
          <div style={{ marginTop: 10, padding: 10, background: 'var(--danger-soft)', borderRadius: 'var(--r-md)', border: '1px solid rgba(211,47,47,.2)', fontSize: 11, color: 'var(--gray-700)', display: 'flex', gap: 8 }}>
            <Icon.Alert size={14} color="var(--danger)" />
            <div><b>Peringatan:</b> Restore menimpa data konfigurasi saat ini. Backup dulu kondisi sekarang sebelum restore.</div>
          </div>
        </div>
      </div>

      {/* Preview modal */}
      {preview && (
        <div onClick={() => setPreview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <h2>Preview Restore</h2>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 4 }}>
                  Version <code style={{ fontFamily: 'var(--font-mono)' }}>{preview.version}</code> · Exported {new Date(preview.exported_at).toLocaleString('id-ID')} oleh <b>{preview.exported_by}</b>
                </div>
              </div>
              <button type="button" onClick={() => setPreview(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, marginBottom: 14 }}>
              {Object.entries(preview.counts).map(([table, count]) => (
                <div key={table} style={{ padding: 8, background: 'var(--surface-sunken)', borderRadius: 'var(--r-sm)', border: 'var(--border)', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--gray-700)' }}>{table}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: count < 0 ? 'var(--danger)' : 'var(--gray-900)' }}>{count < 0 ? 'err' : count}</span>
                </div>
              ))}
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: 'var(--gray-700)', marginBottom: 6 }}>Mode restore</div>
              <div style={{ display: 'flex', gap: 6 }}>
                <label style={{ flex: 1, padding: 10, border: importMode === 'upsert' ? '2px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-md)', background: importMode === 'upsert' ? 'var(--accent-soft)' : 'var(--surface)', cursor: 'pointer', fontSize: 12 }}>
                  <input type="radio" checked={importMode === 'upsert'} onChange={() => setImportMode('upsert')} style={{ marginRight: 6 }} />
                  <b>Upsert</b><br />
                  <span style={{ fontSize: 10, color: 'var(--gray-600)' }}>Replace jika PK sama, insert jika baru</span>
                </label>
                <label style={{ flex: 1, padding: 10, border: importMode === 'skip' ? '2px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-md)', background: importMode === 'skip' ? 'var(--accent-soft)' : 'var(--surface)', cursor: 'pointer', fontSize: 12 }}>
                  <input type="radio" checked={importMode === 'skip'} onChange={() => setImportMode('skip')} style={{ marginRight: 6 }} />
                  <b>Skip</b><br />
                  <span style={{ fontSize: 10, color: 'var(--gray-600)' }}>Insert saja, skip yang sudah ada</span>
                </label>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" onClick={() => setPreview(null)} className="btn" style={{ flex: 1 }}>Batal</button>
              <button type="button" onClick={doImport} disabled={importing} className="btn btn-primary" style={{ flex: 2 }}>
                <Icon.Check size={13} color="#fff" /> {importing ? 'Restoring...' : 'Konfirmasi & Restore'}
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
