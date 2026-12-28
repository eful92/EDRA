// Version Diff Viewer — bandingkan 2 version template, lihat apa yang berubah
// Pakai template_versions table yang sudah ada (snapshot_json)

import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';

type FieldSnap = { field_key: string; label: string; field_type: string; is_required?: boolean; options_json?: unknown; section?: string | null; order_index?: number };
type Version = { id: string; version: number; created_at: string; created_by: string | null; snapshot_json: { fields?: FieldSnap[] } };

type Diff = {
  added: FieldSnap[];
  removed: FieldSnap[];
  changed: Array<{ key: string; label: string; before: FieldSnap; after: FieldSnap; changes: string[] }>;
};

function computeDiff(before: FieldSnap[], after: FieldSnap[]): Diff {
  const beforeMap = Object.fromEntries(before.map((f) => [f.field_key, f]));
  const afterMap = Object.fromEntries(after.map((f) => [f.field_key, f]));
  const added = after.filter((f) => !beforeMap[f.field_key]);
  const removed = before.filter((f) => !afterMap[f.field_key]);
  const changed: Diff['changed'] = [];
  after.forEach((a) => {
    const b = beforeMap[a.field_key]; if (!b) return;
    const changes: string[] = [];
    if (a.label !== b.label) changes.push('label: "' + b.label + '" → "' + a.label + '"');
    if (a.field_type !== b.field_type) changes.push('type: ' + b.field_type + ' → ' + a.field_type);
    if (a.is_required !== b.is_required) changes.push(a.is_required ? 'jadi WAJIB' : 'jadi opsional');
    if ((a.section || 'Umum') !== (b.section || 'Umum')) changes.push('section: ' + (b.section || 'Umum') + ' → ' + (a.section || 'Umum'));
    if (JSON.stringify(a.options_json) !== JSON.stringify(b.options_json)) changes.push('opsi berubah');
    if (changes.length) changed.push({ key: a.field_key, label: a.label, before: b, after: a, changes });
  });
  return { added, removed, changed };
}

export default function VersionDiffViewer({ templateId, onClose }: { templateId: string; onClose: () => void }) {
  const [versions, setVersions] = useState<Version[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromId, setFromId] = useState<string>('');
  const [toId, setToId] = useState<string>('');

  useEffect(() => {
    supabase.from('template_versions').select('id,version,created_at,created_by,snapshot_json').eq('template_id', templateId).order('version', { ascending: false }).then(({ data }) => {
      const v = (data as Version[]) ?? [];
      setVersions(v); setLoading(false);
      if (v.length >= 2) { setToId(v[0].id); setFromId(v[1].id); }
      else if (v.length === 1) { setToId(v[0].id); }
    });
  }, [templateId]);

  const diff = useMemo<Diff | null>(() => {
    if (!fromId || !toId) return null;
    const vFrom = versions.find((v) => v.id === fromId);
    const vTo = versions.find((v) => v.id === toId);
    if (!vFrom || !vTo) return null;
    return computeDiff(vFrom.snapshot_json.fields || [], vTo.snapshot_json.fields || []);
  }, [fromId, toId, versions]);

  const vFrom = versions.find((v) => v.id === fromId);
  const vTo = versions.find((v) => v.id === toId);
  const hasChanges = diff && (diff.added.length + diff.removed.length + diff.changed.length) > 0;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16, backdropFilter: 'blur(3px)' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 820, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'linear-gradient(135deg, #22c55e, #15803d)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="12 8 7 3 2 8"/><line x1="7" y1="3" x2="7" y2="21"/><polyline points="12 16 17 21 22 16"/><line x1="17" y1="21" x2="17" y2="3"/></svg>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)', letterSpacing: '-0.2px' }}>Version Diff</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>{versions.length} versi tersimpan · bandingkan untuk lihat apa yang berubah</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, border: 'none', background: 'var(--gray-100)', borderRadius: 8, cursor: 'pointer', fontSize: 18 }}>×</button>
        </div>

        <div style={{ padding: 16, borderBottom: '1px solid var(--gray-200)', display: 'grid', gridTemplateColumns: '1fr 32px 1fr', gap: 12, alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--gray-500)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 6 }}>DARI VERSI</div>
            <select value={fromId} onChange={(e) => setFromId(e.target.value)} style={{ width: '100%', height: 38, border: '1.5px solid #fecaca', background: '#fef2f2', borderRadius: 8, padding: '0 12px', fontSize: 13, color: '#991b1b', fontWeight: 600 }}>
              <option value="">-</option>
              {versions.map((v) => <option key={v.id} value={v.id}>v{v.version} · {new Date(v.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' })}</option>)}
            </select>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-400)', paddingTop: 20 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
          </div>
          <div>
            <div style={{ fontSize: 10.5, color: 'var(--gray-500)', fontWeight: 700, letterSpacing: 1.5, marginBottom: 6 }}>KE VERSI</div>
            <select value={toId} onChange={(e) => setToId(e.target.value)} style={{ width: '100%', height: 38, border: '1.5px solid #86efac', background: '#f0fdf4', borderRadius: 8, padding: '0 12px', fontSize: 13, color: '#15803d', fontWeight: 600 }}>
              <option value="">-</option>
              {versions.map((v) => <option key={v.id} value={v.id}>v{v.version} · {new Date(v.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: '2-digit' })}</option>)}
            </select>
          </div>
        </div>

        <div style={{ padding: 20, overflow: 'auto', flex: 1 }}>
          {loading && <div style={{ padding: 30, textAlign: 'center', color: 'var(--gray-400)' }}>Loading versions...</div>}

          {!loading && versions.length < 2 && (
            <div style={{ padding: 40, textAlign: 'center', border: '1.5px dashed var(--gray-300)', borderRadius: 11, background: 'var(--gray-50)' }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>📝</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 4 }}>Baru {versions.length} versi</div>
              <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>Aktifkan versi baru beberapa kali untuk mulai lihat diff</div>
            </div>
          )}

          {!loading && diff && !hasChanges && vFrom && vTo && (
            <div style={{ padding: 30, textAlign: 'center', background: 'var(--success-soft)', borderRadius: 11 }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>✨</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--success)', marginBottom: 4 }}>Tidak ada perubahan field</div>
              <div style={{ fontSize: 12, color: 'var(--gray-600)' }}>v{vFrom.version} dan v{vTo.version} struktur field-nya identik</div>
            </div>
          )}

          {!loading && diff && hasChanges && (
            <>
              {/* Summary */}
              <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                <div style={{ padding: '8px 14px', background: '#dcfce7', border: '1px solid #86efac', borderRadius: 8, fontSize: 12, color: '#15803d', fontWeight: 700 }}>+{diff.added.length} ditambah</div>
                <div style={{ padding: '8px 14px', background: '#fef3c7', border: '1px solid #fde68a', borderRadius: 8, fontSize: 12, color: '#b45309', fontWeight: 700 }}>~{diff.changed.length} diubah</div>
                <div style={{ padding: '8px 14px', background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 8, fontSize: 12, color: '#991b1b', fontWeight: 700 }}>−{diff.removed.length} dihapus</div>
              </div>

              {/* Added */}
              {diff.added.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#15803d', letterSpacing: 1.5, marginBottom: 8 }}>+ DITAMBAH ({diff.added.length})</div>
                  {diff.added.map((f) => (
                    <div key={f.field_key} style={{ padding: '10px 14px', background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 22, height: 22, borderRadius: 11, background: '#22c55e', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>+</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{f.label}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--gray-600)', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>{f.field_key} · {f.field_type}{f.is_required ? ' · wajib' : ''}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Changed */}
              {diff.changed.length > 0 && (
                <div style={{ marginBottom: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#b45309', letterSpacing: 1.5, marginBottom: 8 }}>~ DIUBAH ({diff.changed.length})</div>
                  {diff.changed.map((c) => (
                    <div key={c.key} style={{ padding: '10px 14px', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                        <span style={{ width: 22, height: 22, borderRadius: 11, background: '#f59e0b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800 }}>~</span>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>{c.label}</div>
                          <div style={{ fontSize: 10.5, color: 'var(--gray-600)', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>{c.key}</div>
                        </div>
                      </div>
                      <ul style={{ listStyle: 'none', padding: '0 0 0 32px', margin: 0 }}>
                        {c.changes.map((ch, i) => (
                          <li key={i} style={{ fontSize: 11.5, color: 'var(--gray-700)', marginBottom: 2, display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                            <span style={{ color: '#f59e0b' }}>▸</span> {ch}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              )}

              {/* Removed */}
              {diff.removed.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#991b1b', letterSpacing: 1.5, marginBottom: 8 }}>− DIHAPUS ({diff.removed.length})</div>
                  {diff.removed.map((f) => (
                    <div key={f.field_key} style={{ padding: '10px 14px', background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 22, height: 22, borderRadius: 11, background: '#dc2626', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 15, fontWeight: 700 }}>−</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)', textDecoration: 'line-through', opacity: 0.6 }}>{f.label}</div>
                        <div style={{ fontSize: 10.5, color: 'var(--gray-600)', marginTop: 2, fontFamily: 'ui-monospace, monospace' }}>{f.field_key} · {f.field_type}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
