// Dropdown picker untuk pilih master data (v2 — dual mode) saat bikin field select/radio
import { useEffect, useMemo, useState } from 'react';
import { listMasterCategories, previewMaster, type MasterCategory, type MasterOption } from '../lib/masterData';

export default function MasterSourcePicker({
  value, // current source string e.g. "master:sku_fitting"
  onChange,
  onClose,
}: {
  value: string | null;
  onChange: (src: string) => void;
  onClose: () => void;
}) {
  const [cats, setCats] = useState<MasterCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [preview, setPreview] = useState<MasterOption[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    listMasterCategories(true).then((list) => {
      setCats(list);
      setLoading(false);
      // Pre-select kalau value sudah ada
      if (value && value.startsWith('master:')) {
        const name = value.slice(7);
        setSelectedName(name);
      }
    });
  }, [value]);

  useEffect(() => {
    if (!selectedName) { setPreview([]); return; }
    setPreviewLoading(true);
    previewMaster(selectedName, 15).then((p) => {
      setPreview(p);
      setPreviewLoading(false);
    });
  }, [selectedName]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return cats;
    return cats.filter((c) => c.label.toLowerCase().includes(q) || c.name.toLowerCase().includes(q) || (c.description || '').toLowerCase().includes(q));
  }, [cats, search]);

  const selected = cats.find((c) => c.name === selectedName);

  function pick(name: string) {
    onChange('master:' + name);
    onClose();
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16 }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, width: '100%', maxWidth: 820, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
        {/* Header */}
        <div style={{ padding: '18px 22px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'linear-gradient(135deg, #3b82f6, #1e40af)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 20 }}>🔗</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)' }}>Hubungkan ke Master Data</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)' }}>Opsi otomatis dari {cats.length} master · Supabase atau Google Sheets</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, border: 'none', background: 'var(--gray-100)', borderRadius: 8, cursor: 'pointer', fontSize: 18 }}>×</button>
        </div>

        {/* Body: 2 panel */}
        <div style={{ display: 'grid', gridTemplateColumns: '320px 1fr', flex: 1, minHeight: 0 }}>
          {/* Panel kiri: list master */}
          <div style={{ borderRight: '1px solid var(--gray-200)', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <div style={{ padding: 12, borderBottom: '1px solid var(--gray-200)' }}>
              <input autoFocus value={search} onChange={(e) => setSearch(e.target.value)} placeholder="🔍 Cari master..." style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--gray-200)', borderRadius: 8, fontSize: 13, boxSizing: 'border-box' }} />
            </div>
            <div style={{ overflowY: 'auto', flex: 1 }}>
              {loading ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>Loading...</div>
              ) : filtered.length === 0 ? (
                <div style={{ padding: 24, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>
                  {cats.length === 0 ? 'Belum ada master. Buat di Admin > Master Data' : 'Tidak ketemu'}
                </div>
              ) : (
                filtered.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => setSelectedName(c.name)}
                    style={{
                      display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px',
                      border: 'none', borderBottom: '1px solid var(--gray-100)',
                      background: selectedName === c.name ? 'var(--accent-soft)' : 'transparent',
                      cursor: 'pointer', fontSize: 13
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
                      <span style={{ fontSize: 16 }}>{c.icon || '📋'}</span>
                      <span style={{ fontWeight: 600, color: 'var(--gray-900)', flex: 1 }}>{c.label}</span>
                      <span style={{
                        fontSize: 9, padding: '2px 6px', borderRadius: 4, fontWeight: 700, letterSpacing: 0.3,
                        background: c.storage_mode === 'spreadsheet' ? '#dcfce7' : '#dbeafe',
                        color: c.storage_mode === 'spreadsheet' ? '#166534' : '#1e40af'
                      }}>{c.storage_mode === 'spreadsheet' ? 'SHEET' : 'DB'}</span>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--gray-500)', fontFamily: 'ui-monospace,monospace' }}>{c.name}</div>
                    {c.description && <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{c.description}</div>}
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Panel kanan: preview */}
          <div style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            {!selected ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-400)', fontSize: 13, padding: 24, textAlign: 'center' }}>
                ← Pilih master di kiri untuk preview opsi
              </div>
            ) : (
              <>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--gray-200)' }}>
                  <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 2 }}>{selected.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>
                    {selected.storage_mode === 'spreadsheet' ? (
                      <>📊 {selected.sheet_tab || 'Sheet1'} / Kolom {selected.sheet_label_col}
                        {selected.sheet_value_col && selected.sheet_value_col !== selected.sheet_label_col && ' · Value: ' + selected.sheet_value_col}
                        <br />Cache: {selected.sheet_cache_minutes} menit
                      </>
                    ) : (
                      <>🗄️ Dari Supabase (master_options category = <code>{selected.name}</code>)</>
                    )}
                  </div>
                </div>
                <div style={{ overflowY: 'auto', flex: 1, padding: 10 }}>
                  {previewLoading ? (
                    <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>Loading preview...</div>
                  ) : preview.length === 0 ? (
                    <div style={{ padding: 20, textAlign: 'center', color: 'var(--red-600, #dc2626)', fontSize: 13 }}>
                      ⚠️ Tidak ada opsi. Cek Admin &gt; Master Data.
                    </div>
                  ) : (
                    <>
                      <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase', padding: '4px 8px', marginBottom: 4 }}>
                        Preview — {preview.length} opsi {preview.length >= 15 ? '(maks 15)' : ''}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {preview.map((o, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: 'var(--gray-50)', borderRadius: 6, fontSize: 12 }}>
                            <span style={{ color: 'var(--gray-400)', fontFamily: 'ui-monospace,monospace', width: 24 }}>{i + 1}.</span>
                            <span style={{ flex: 1, color: 'var(--gray-900)' }}>{o.label}</span>
                            {o.value !== o.label && <span style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'ui-monospace,monospace' }}>{o.value}</span>}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                <div style={{ padding: 12, borderTop: '1px solid var(--gray-200)', display: 'flex', gap: 8 }}>
                  <button onClick={onClose} style={{ flex: 1, padding: '10px 16px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
                  <button onClick={() => pick(selected.name)} disabled={preview.length === 0} style={{ flex: 2, padding: '10px 16px', border: 'none', background: preview.length === 0 ? 'var(--gray-200)' : 'linear-gradient(135deg, #2563eb, #1e40af)', color: '#fff', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: preview.length === 0 ? 'not-allowed' : 'pointer' }}>
                    Pakai Master "{selected.label}" →
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
