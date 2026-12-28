import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import { getIconComp } from '../components/IconPicker';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';
import { useDebounced } from '../lib/useDebounced';
import { fetchSheetGrid, extractSheetsIdFromUrl } from '../lib/gsheets';
import { previewMaster, testSheetConnection, invalidateMasterCache, type MasterOption } from '../lib/masterData';

type Row = { id: string; nama?: string; kode?: string; value?: string; label?: string; is_active?: boolean; category?: string; order_index?: number };
type Category = {
  id: string;
  name: string;              // slug
  label: string;             // display
  description: string | null;
  storage_mode: 'supabase' | 'spreadsheet';
  sheet_url: string | null;
  sheet_tab: string | null;
  sheet_label_col: string | null;
  sheet_value_col: string | null;
  sheet_cache_minutes: number;
  is_active: boolean;
  icon: string | null;
};

type Tab = 'categories' | 'items' | 'options';

function emptyCategoryDraft(): Partial<Category> {
  return {
    name: '', label: '', description: '',
    storage_mode: 'supabase',
    sheet_url: '', sheet_tab: 'Sheet1',
    sheet_label_col: 'label', sheet_value_col: 'value',
    sheet_cache_minutes: 15,
    is_active: true,
    icon: 'list',
  };
}

export default function AdminMaster() {
  const [tab, setTab] = useState<Tab>('categories');
  const [cat, setCat] = useState<string>('');
  const [rows, setRows] = useState<Row[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 200);
  const [add, setAdd] = useState('');
  const [catModal, setCatModal] = useState<Partial<Category> | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  // 🆕 Preview modal + test connection
  const [previewCat, setPreviewCat] = useState<Category | null>(null);
  const [previewData, setPreviewData] = useState<MasterOption[]>([]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; count?: number; sample?: string[]; error?: string } | null>(null);
  const [testBusy, setTestBusy] = useState(false);

  async function loadCategories() {
    const { data, error } = await supabase.from('master_categories').select('*').order('label');
    if (error) { toast.error('Gagal muat kategori: ' + error.message); return; }
    const list = (data as Category[]) ?? [];
    setCategories(list);
    // Default pilih kategori pertama saat tab options
    if (tab === 'options' && !cat && list.length > 0) setCat(list[0].name);
  }
  useEffect(() => { loadCategories(); /* eslint-disable-next-line */ }, []);

  async function load() {
    if (tab === 'categories') { setRows([]); return; }
    try {
      if (tab === 'items') {
        const { data, error } = await supabase.from('master_items').select('*').order('nama').limit(500);
        if (error) throw error;
        setRows((data as Row[]) ?? []);
      } else if (tab === 'options' && cat) {
        const catObj = categories.find((c) => c.name === cat);
        if (!catObj) { setRows([]); return; }
        if (catObj.storage_mode === 'spreadsheet' && catObj.sheet_url) {
          // Fetch from Google Sheet via gviz
          setSheetLoading(true);
          const sheetId = extractSheetsIdFromUrl(catObj.sheet_url);
          if (!sheetId) throw new Error('URL Sheet tidak valid');
          const grid = await fetchSheetGrid(sheetId, catObj.sheet_tab || 'Sheet1', 1000);
          const labelCol = catObj.sheet_label_col || 'label';
          const valueCol = catObj.sheet_value_col || 'value';
          const sheetRows: Row[] = grid.rows.map((r, i) => ({
            id: 'sheet-' + i,
            label: String(r[labelCol] ?? r[valueCol] ?? ''),
            value: String(r[valueCol] ?? r[labelCol] ?? ''),
            is_active: true,
            order_index: i,
          })).filter((r) => r.label);
          setRows(sheetRows);
          setSheetLoading(false);
        } else {
          // Supabase mode
          const { data, error } = await supabase.from('master_options').select('*').eq('category', cat).order('order_index').limit(500);
          if (error) throw error;
          setRows((data as Row[]) ?? []);
        }
      }
    } catch (e) {
      toast.error('Gagal muat data: ' + (e as Error).message);
      setRows([]);
      setSheetLoading(false);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tab, cat, categories]);

  const activeCategory = useMemo(() => categories.find((c) => c.name === cat), [categories, cat]);
  const isReadOnly = activeCategory?.storage_mode === 'spreadsheet';

  async function toggle(r: Row) {
    if (isReadOnly) { toast.info('Mode spreadsheet — edit di Sheet asli, bukan di sini'); return; }
    const t = tab === 'items' ? 'master_items' : 'master_options';
    await supabase.from(t).update({ is_active: !r.is_active }).eq('id', r.id); load();
  }

  async function addRows() {
    if (isReadOnly) { toast.info('Mode spreadsheet — tambah baris di Sheet asli'); return; }
    const lines = add.split(/\r?\n|,|;|\t/).map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean);
    if (!lines.length) return;
    const existing = new Set(rows.map((r) => (r.nama || r.label || '').toLowerCase()));
    const fresh = lines.filter((n) => !existing.has(n.toLowerCase()));
    if (!fresh.length) { toast.info('Semua sudah ada'); return; }
    if (tab === 'items') {
      const base = rows.length + 1;
      await supabase.from('master_items').insert(fresh.map((nama, i) => ({ kode: 'PP-' + String(base + i).padStart(3, '0'), nama, is_active: true })));
    } else {
      const base = rows.length + 1;
      await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: base + i, is_active: true })));
    }
    setAdd('');
    toast.success(fresh.length + ' ditambahkan' + (lines.length - fresh.length ? ', ' + (lines.length - fresh.length) + ' duplikat dilewati' : ''));
    load();
  }

  function importCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length > 1 && /[,;\t]/.test(lines[0])) {
        const firstCol = lines.slice(1).map((l) => l.split(/[,;\t]/)[0].trim().replace(/^"|"$/g, '')).filter(Boolean);
        setAdd(firstCol.join('\n'));
      } else {
        setAdd(text);
      }
      toast.success('File dimuat. Klik Tambahkan untuk simpan.');
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function exportCsv() {
    const header = tab === 'items' ? 'kode,nama,is_active' : 'category,value,label,order_index,is_active';
    const lines = [header];
    rows.forEach((r) => {
      if (tab === 'items') lines.push([r.kode, r.nama, r.is_active].map((v) => JSON.stringify(v ?? '')).join(','));
      else lines.push([r.category || cat, r.value, r.label, r.order_index, r.is_active].map((v) => JSON.stringify(v ?? '')).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'master_' + (tab === 'items' ? 'items' : 'options_' + cat) + '.csv'; a.click();
    toast.success(rows.length + ' baris di-export');
  }

  // ========== Category CRUD ==========
  async function saveCategory() {
    if (!catModal) return;
    const name = (catModal.name || '').trim();
    const label = (catModal.label || '').trim();
    if (!/^[a-z][a-z0-9_]{1,30}$/.test(name)) { toast.error('Nama (slug) harus lowercase, snake_case, mulai huruf, 2-31 karakter'); return; }
    if (label.length < 2) { toast.error('Label minimal 2 karakter'); return; }
    if (catModal.storage_mode === 'spreadsheet' && !catModal.sheet_url) { toast.error('URL Sheet wajib untuk mode spreadsheet'); return; }

    const payload: Partial<Category> = { ...catModal, name, label };
    const { error } = catModal.id
      ? await supabase.from('master_categories').update(payload).eq('id', catModal.id)
      : await supabase.from('master_categories').insert(payload);
    if (error) { toast.error(error.message); return; }
    toast.success(catModal.id ? 'Kategori diperbarui' : 'Kategori "' + label + '" dibuat');
    invalidateMasterCache();
    setCatModal(null); setTestResult(null);
    loadCategories();
  }

  async function toggleCategory(c: Category) {
    await supabase.from('master_categories').update({ is_active: !c.is_active }).eq('id', c.id);
    loadCategories();
  }

  async function deleteCategory(c: Category) {
    if (!confirm('Hapus kategori "' + c.label + '"?\n\nData master_options dengan category="' + c.name + '" TIDAK ikut terhapus. Pindahkan dulu kalau perlu.')) return;
    const { error } = await supabase.from('master_categories').delete().eq('id', c.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Kategori dihapus');
    loadCategories();
  }

  const filtered = rows.filter((r) => ((r.nama || r.label || '') + ' ' + (r.kode || r.value || '')).toLowerCase().includes(qDeb.toLowerCase()));

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14, gap: 10, flexWrap: 'wrap' }}>
        <div>
          <h1>Master Data</h1>
          <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Kelola kategori + opsi master. Dua mode storage: Supabase (native CRUD) atau Google Sheet (auto-sync, zero maintenance).</div>
        </div>
        {tab === 'categories' && (
          <button type="button" onClick={() => setCatModal(emptyCategoryDraft())} className="btn btn-primary">
            <Icon.Plus size={13} color="#fff" /> Kategori Baru
          </button>
        )}
      </div>

      {/* Tab switcher */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ display: 'inline-flex', background: 'var(--surface)', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {(['categories','items','options'] as Tab[]).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: tab === t ? 'var(--gray-100)' : 'transparent', color: tab === t ? 'var(--gray-900)' : 'var(--gray-600)' }}>
              {t === 'categories' ? 'Kategori Master' : t === 'items' ? 'Master Item (SKU)' : 'Opsi Kategori'}
            </button>
          ))}
        </div>
        {tab === 'options' && categories.length > 0 && (
          <>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="input" style={{ height: 32, width: 180 }}>
              <option value="">— Pilih Kategori —</option>
              {categories.filter((c) => c.is_active).map((c) => <option key={c.name} value={c.name}>{c.label}</option>)}
            </select>
            {activeCategory && (
              <span className={activeCategory.storage_mode === 'spreadsheet' ? 'badge badge-warning' : 'badge'} style={{ fontSize: 10 }}>
                {activeCategory.storage_mode === 'spreadsheet' ? 'Google Sheet (read-only)' : 'Supabase (editable)'}
              </span>
            )}
          </>
        )}
      </div>

      {/* TAB 1: CATEGORIES */}
      {tab === 'categories' && (
        <div className="card" style={{ overflow: 'hidden' }}>
          {categories.length === 0 ? (
            <EmptyState icon={Icon.List} title="Belum ada kategori" description="Klik 'Kategori Baru' untuk tambah kategori pertama." action={<button type="button" onClick={() => setCatModal(emptyCategoryDraft())} className="btn btn-primary"><Icon.Plus size={13} color="#fff" /> Kategori Baru</button>} />
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead style={{ background: 'var(--gray-50)' }}>
                <tr>
                  <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Kategori</th>
                  <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Slug</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Storage</th>
                  <th style={{ padding: '10px 12px', textAlign: 'left', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Sumber</th>
                  <th style={{ padding: '10px 12px', textAlign: 'center', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Status</th>
                  <th style={{ padding: '10px 12px', textAlign: 'right', fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4 }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => {
                  const IconC = c.icon ? getIconComp(c.icon) : getIconComp('list');
                  return (
                    <tr key={c.id} style={{ borderTop: 'var(--border)' }}>
                      <td style={{ padding: '8px 12px' }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                          <span style={{ width: 24, height: 24, borderRadius: 'var(--r-sm)', background: 'var(--accent-soft)', color: 'var(--accent-text)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <IconC size={12} color="currentColor" />
                          </span>
                          <div>
                            <div style={{ fontWeight: 500, color: 'var(--gray-900)' }}>{c.label}</div>
                            {c.description && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 1 }}>{c.description}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '8px 12px', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-600)' }}>{c.name}</td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <span className={c.storage_mode === 'spreadsheet' ? 'badge badge-warning' : 'badge badge-success'} style={{ fontSize: 9 }}>
                          {c.storage_mode === 'spreadsheet' ? 'Google Sheet' : 'Supabase'}
                        </span>
                      </td>
                      <td style={{ padding: '8px 12px', fontSize: 10, color: 'var(--gray-600)' }}>
                        {c.storage_mode === 'spreadsheet' && c.sheet_url ? (
                          <a href={c.sheet_url} target="_blank" rel="noopener" style={{ color: 'var(--accent)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Icon.External size={10} /> {c.sheet_tab || 'Sheet1'} <span style={{ color: 'var(--gray-500)', marginLeft: 4 }}>(cache {c.sheet_cache_minutes}m)</span>
                          </a>
                        ) : (
                          <span style={{ color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>master_options.category={c.name}</span>
                        )}
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                        <span className={c.is_active ? 'badge badge-success' : 'badge'}>{c.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </td>
                      <td style={{ padding: '8px 12px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: 4 }}>
                          <button type="button" onClick={async () => {
                            setPreviewCat(c); setPreviewData([]); setPreviewBusy(true);
                            invalidateMasterCache(c.name);
                            const data = await previewMaster(c.name, 50);
                            setPreviewData(data); setPreviewBusy(false);
                          }} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10, background: '#dbeafe', color: '#1e40af', borderColor: '#bfdbfe' }} title="Preview data">
                            👁 Preview
                          </button>
                          <button type="button" onClick={() => { setTab('options'); setCat(c.name); }} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }} title="Buka opsi (Supabase)">
                            <Icon.Eye size={10} /> Edit Opsi
                          </button>
                          <button type="button" onClick={() => setCatModal({ ...c })} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>
                            <Icon.Edit size={10} /> Edit
                          </button>
                          <button type="button" onClick={() => toggleCategory(c)} className="btn" style={{ height: 24, padding: '0 8px', fontSize: 10 }}>{c.is_active ? 'Off' : 'On'}</button>
                          <button type="button" onClick={() => deleteCategory(c)} className="btn" style={{ height: 24, padding: '0 6px', fontSize: 10, color: 'var(--danger)' }}>
                            <Icon.Trash size={10} color="currentColor" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <div style={{ padding: '10px 14px', borderTop: 'var(--border)', fontSize: 11, color: 'var(--gray-500)', textAlign: 'center' }}>
            {categories.length} kategori · {categories.filter((c) => c.storage_mode === 'spreadsheet').length} pakai Google Sheet · {categories.filter((c) => c.storage_mode === 'supabase').length} pakai Supabase
          </div>
        </div>
      )}

      {/* TAB 2 & 3: ITEMS / OPTIONS */}
      {tab !== 'categories' && (
        <div style={{ display: 'grid', gridTemplateColumns: isReadOnly ? '1fr' : '2fr 1fr', gap: 12 }}>
          {/* List */}
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: 10, borderBottom: 'var(--border)', display: 'flex', gap: 6, alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={14} /></span>
                <input placeholder="Cari..." value={q} onChange={(e) => setQ(e.target.value)} className="input" style={{ paddingLeft: 32, height: 32 }} />
              </div>
              {tab === 'options' && isReadOnly && (
                <button type="button" onClick={load} className="btn" style={{ height: 32, padding: '0 10px', fontSize: 11 }}>
                  <Icon.Refresh size={11} /> Sync Sheet
                </button>
              )}
              <button type="button" onClick={exportCsv} className="btn" style={{ height: 32, padding: '0 10px', fontSize: 11 }}>
                <Icon.Download size={11} /> CSV
              </button>
            </div>
            {tab === 'options' && !cat ? (
              <EmptyState icon={Icon.List} title="Pilih kategori" description="Pilih kategori di atas untuk lihat opsinya." compact />
            ) : sheetLoading ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-500)', fontSize: 13 }}>
                <Icon.Refresh size={16} /> Memuat dari Google Sheet...
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState icon={Icon.List} title={q ? 'Tidak ada hasil' : 'Belum ada data'} description={q ? 'Coba kata kunci lain.' : (isReadOnly ? 'Tambah baris di Sheet asli.' : 'Tambah di panel kanan.')} compact />
            ) : (
              filtered.map((r, i) => (
                <div key={r.id} style={{ display: 'flex', gap: 10, padding: '8px 14px', borderTop: i ? 'var(--border)' : 0, fontSize: 13, alignItems: 'center' }}>
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {r.nama || r.label}
                    {r.kode && <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.kode}</span>}
                    {r.value && !r.kode && <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.value}</span>}
                  </span>
                  <span className={r.is_active ? 'badge badge-success' : 'badge'}>{r.is_active ? 'Aktif' : 'Nonaktif'}</span>
                  {!isReadOnly && <button type="button" onClick={() => toggle(r)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11 }}>{r.is_active ? 'Off' : 'On'}</button>}
                </div>
              ))
            )}
            <div style={{ padding: '8px 14px', borderTop: 'var(--border)', fontSize: 11, color: 'var(--gray-500)', textAlign: 'center' }}>{filtered.length} dari {rows.length} baris</div>
          </div>

          {/* Add panel — hidden kalau read-only Sheet */}
          {!isReadOnly && (
            <div className="card" style={{ padding: 14, position: 'sticky', top: 60, alignSelf: 'start' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <h2>Tambah {tab === 'items' ? 'item' : 'opsi'}</h2>
              </div>
              <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 6 }}>Satu nama per baris, atau pisah koma/tab.</div>
              <textarea value={add} onChange={(e) => setAdd(e.target.value)} rows={8} placeholder={tab === 'items' ? 'Pipa PVC 1/2 inci\n...' : 'SICOA\nKAMADJAJA\n...'} style={{ width: '100%', border: '1px solid var(--gray-300)', borderRadius: 'var(--r-md)', padding: 10, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-mono)', resize: 'vertical' }} />
              <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                <label className="btn" style={{ flex: 1, position: 'relative', cursor: 'pointer', height: 36, justifyContent: 'center' }}>
                  <Icon.Upload size={13} /> Import
                  <input type="file" accept=".csv,.tsv,.txt" onChange={importCsv} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
                </label>
                <button type="button" onClick={addRows} disabled={!add.trim()} className="btn btn-primary" style={{ flex: 2, height: 36 }}>
                  <Icon.Plus size={13} color="#fff" /> Tambahkan
                </button>
              </div>
            </div>
          )}

          {/* Read-only banner untuk Sheet mode */}
          {isReadOnly && activeCategory && (
            <div style={{ display: 'none' }} /> /* Replaced by inline banner below */
          )}
        </div>
      )}

      {/* Read-only sheet banner */}
      {tab === 'options' && isReadOnly && activeCategory && (
        <div className="card" style={{ padding: 14, marginTop: 12, background: 'var(--warning-soft)', border: '1px solid rgba(197,125,0,.25)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon.Alert size={16} color="var(--warning)" />
          <div style={{ flex: 1, fontSize: 12, color: 'var(--gray-800)' }}>
            <b>Mode Google Sheet</b> — data read-only di EDRA. Edit langsung di spreadsheet: <a href={activeCategory.sheet_url!} target="_blank" rel="noopener" style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)' }}>buka Sheet →</a>
            <div style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 4 }}>
              Kolom yang dibaca: <code style={{ background: 'var(--surface)', padding: '1px 4px', borderRadius: 3 }}>{activeCategory.sheet_label_col}</code> (label) + <code style={{ background: 'var(--surface)', padding: '1px 4px', borderRadius: 3 }}>{activeCategory.sheet_value_col}</code> (value). Pastikan ini nama header kolom di Sheet.
            </div>
          </div>
        </div>
      )}

      {/* Modal CRUD kategori */}
      {catModal && (
        <div onClick={() => setCatModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(15,20,26,.4)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20, overflowY: 'auto' }}>
          <div onClick={(e) => e.stopPropagation()} className="card" style={{ padding: 18, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2>{catModal.id ? 'Edit' : 'Buat'} Kategori Master</h2>
              <button type="button" onClick={() => setCatModal(null)} className="edra-icon-btn" style={{ background: 'transparent', border: 0, cursor: 'pointer', color: 'var(--gray-500)', width: 28, height: 28 }}><Icon.X size={16} /></button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 8 }}>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Label (yang tampil di form) *
                  <input value={catModal.label || ''} onChange={(e) => setCatModal({ ...catModal, label: e.target.value })} placeholder="mis. Jenis Kendaraan" className="input" style={{ marginTop: 4 }} autoFocus />
                </label>
                <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                  Slug (teknis) *
                  <input value={catModal.name || ''} onChange={(e) => setCatModal({ ...catModal, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} placeholder="jenis_kendaraan" disabled={!!catModal.id} className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                </label>
              </div>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Deskripsi
                <input value={catModal.description || ''} onChange={(e) => setCatModal({ ...catModal, description: e.target.value })} placeholder="Opsional" className="input" style={{ marginTop: 4 }} />
              </label>
              <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                Icon (opsional — dari IconPicker)
                <input value={catModal.icon || ''} onChange={(e) => setCatModal({ ...catModal, icon: e.target.value })} placeholder="list / truck / droplet / dll" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
              </label>

              {/* Storage mode toggle */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)', marginBottom: 6 }}>Mode penyimpanan *</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <button type="button" onClick={() => setCatModal({ ...catModal, storage_mode: 'supabase' })} style={{ padding: 12, border: catModal.storage_mode === 'supabase' ? '2px solid var(--accent)' : 'var(--border)', borderRadius: 'var(--r-md)', background: catModal.storage_mode === 'supabase' ? 'var(--accent-soft)' : '#fff', textAlign: 'left', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon.Boxes size={14} color={catModal.storage_mode === 'supabase' ? 'var(--accent-text)' : 'var(--gray-700)'} />
                      <b style={{ fontSize: 12, color: 'var(--gray-900)' }}>Supabase</b>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--gray-600)', marginTop: 4, lineHeight: 1.4 }}>CRUD di EDRA. Data tersimpan di master_options. Cocok untuk opsi yang ditambah/ubah sering.</div>
                  </button>
                  <button type="button" onClick={() => setCatModal({ ...catModal, storage_mode: 'spreadsheet' })} style={{ padding: 12, border: catModal.storage_mode === 'spreadsheet' ? '2px solid var(--warning)' : 'var(--border)', borderRadius: 'var(--r-md)', background: catModal.storage_mode === 'spreadsheet' ? 'var(--warning-soft)' : '#fff', textAlign: 'left', cursor: 'pointer' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Icon.External size={14} color={catModal.storage_mode === 'spreadsheet' ? 'var(--warning)' : 'var(--gray-700)'} />
                      <b style={{ fontSize: 12, color: 'var(--gray-900)' }}>Google Sheet</b>
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--gray-600)', marginTop: 4, lineHeight: 1.4 }}>Baca dari spreadsheet. Edit di Sheet asli. Cocok untuk daftar yang di-maintain bareng tim lain atau data lama.</div>
                  </button>
                </div>
              </div>

              {/* Spreadsheet config kalau mode sheet */}
              {catModal.storage_mode === 'spreadsheet' && (
                <div style={{ padding: 10, background: 'var(--warning-soft)', borderRadius: 'var(--r-md)', border: '1px solid rgba(197,125,0,.2)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    URL Google Sheet *
                    <input value={catModal.sheet_url || ''} onChange={(e) => setCatModal({ ...catModal, sheet_url: e.target.value })} placeholder="https://docs.google.com/spreadsheets/d/..." className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2 }}>Share sheet sebagai <b>Anyone with the link → Viewer</b>.</div>
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                    <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                      Tab
                      <input value={catModal.sheet_tab || 'Sheet1'} onChange={(e) => setCatModal({ ...catModal, sheet_tab: e.target.value })} placeholder="Sheet1" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                    </label>
                    <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                      Kolom label
                      <input value={catModal.sheet_label_col || 'label'} onChange={(e) => setCatModal({ ...catModal, sheet_label_col: e.target.value })} placeholder="label" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                    </label>
                    <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                      Kolom value
                      <input value={catModal.sheet_value_col || 'value'} onChange={(e) => setCatModal({ ...catModal, sheet_value_col: e.target.value })} placeholder="value" className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                    </label>
                  </div>
                  <label style={{ fontSize: 11, fontWeight: 500, color: 'var(--gray-700)' }}>
                    Cache (menit)
                    <input type="number" min={1} max={1440} value={catModal.sheet_cache_minutes ?? 15} onChange={(e) => setCatModal({ ...catModal, sheet_cache_minutes: Number(e.target.value) })} className="input" style={{ marginTop: 4, fontFamily: 'var(--font-mono)' }} />
                    <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2 }}>Setelah expired, fetch ulang ke Sheet. Default 15 menit untuk hemat quota gviz.</div>
                  </label>

                  {/* 🧪 Test Connection */}
                  <div style={{ marginTop: 8, padding: 10, background: '#fff', border: '1px dashed var(--gray-300)', borderRadius: 'var(--r-md)' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: testResult ? 8 : 0 }}>
                      <button type="button" onClick={async () => {
                        if (!catModal.sheet_url) { toast.error('Isi URL dulu'); return; }
                        if (!catModal.sheet_label_col) { toast.error('Isi kolom label dulu'); return; }
                        setTestBusy(true); setTestResult(null);
                        const r = await testSheetConnection(catModal.sheet_url, catModal.sheet_tab || null, catModal.sheet_label_col);
                        setTestResult(r); setTestBusy(false);
                      }} disabled={testBusy} className="btn" style={{ padding: '6px 14px', background: testBusy ? 'var(--gray-100)' : '#1e40af', color: '#fff', border: 'none', fontSize: 11, fontWeight: 700, cursor: testBusy ? 'wait' : 'pointer' }}>
                        {testBusy ? '⏳ Testing...' : '🧪 Test Koneksi'}
                      </button>
                      <span style={{ fontSize: 10, color: 'var(--gray-500)' }}>Cek apakah EDRA bisa baca sheet ini</span>
                    </div>
                    {testResult && (
                      <div style={{
                        padding: 8, borderRadius: 6, fontSize: 11,
                        background: testResult.ok ? '#dcfce7' : '#fee2e2',
                        color: testResult.ok ? '#166534' : '#991b1b',
                        border: '1px solid ' + (testResult.ok ? '#86efac' : '#fca5a5')
                      }}>
                        {testResult.ok ? (
                          <>
                            <div style={{ fontWeight: 700 }}>✅ Sukses — {testResult.count} baris terdeteksi</div>
                            {testResult.sample && testResult.sample.length > 0 && (
                              <div style={{ marginTop: 4, fontSize: 10, fontFamily: 'var(--font-mono)' }}>
                                Contoh: {testResult.sample.slice(0, 3).join(' · ')}{testResult.sample.length > 3 ? ' · ...' : ''}
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            <div style={{ fontWeight: 700 }}>❌ Gagal</div>
                            <div style={{ marginTop: 4, fontSize: 10 }}>{testResult.error}</div>
                            <div style={{ marginTop: 4, fontSize: 10, color: '#7f1d1d' }}>
                              Cek: (1) URL benar, (2) Sheet di-share "Anyone with link → Viewer", (3) Nama tab benar, (4) Kolom label benar
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: 'var(--gray-700)' }}>
                <input type="checkbox" checked={catModal.is_active ?? true} onChange={(e) => setCatModal({ ...catModal, is_active: e.target.checked })} style={{ accentColor: 'var(--accent)' }} />
                Aktif — tampil di pilihan form
              </label>
            </div>

            <div style={{ display: 'flex', gap: 6, marginTop: 14 }}>
              <button type="button" onClick={() => setCatModal(null)} className="btn">Batal</button>
              <button type="button" onClick={saveCategory} className="btn btn-primary" style={{ flex: 1 }}>
                <Icon.Save size={13} color="#fff" /> {catModal.id ? 'Simpan Perubahan' : 'Buat Kategori'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 🆕 PREVIEW MODAL */}
      {previewCat && (
        <div onClick={() => setPreviewCat(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, width: '100%', maxWidth: 560, maxHeight: '85vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 36, height: 36, borderRadius: 9, background: 'linear-gradient(135deg, #3b82f6, #1e40af)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>{previewCat.icon || '📋'}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-900)' }}>{previewCat.label}</div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>
                  <span className={previewCat.storage_mode === 'spreadsheet' ? 'badge badge-warning' : 'badge badge-success'} style={{ fontSize: 9, marginRight: 6 }}>{previewCat.storage_mode === 'spreadsheet' ? 'SHEET' : 'DB'}</span>
                  <code>{previewCat.name}</code>
                </div>
              </div>
              <button type="button" onClick={() => setPreviewCat(null)} style={{ width: 30, height: 30, border: 'none', background: 'var(--gray-100)', borderRadius: 7, cursor: 'pointer', fontSize: 16 }}>×</button>
            </div>
            <div style={{ overflowY: 'auto', flex: 1, padding: 12 }}>
              {previewBusy ? (
                <div style={{ padding: 40, textAlign: 'center', color: 'var(--gray-400)', fontSize: 13 }}>⏳ Loading preview...</div>
              ) : previewData.length === 0 ? (
                <div style={{ padding: 30, textAlign: 'center', color: 'var(--danger)', fontSize: 13 }}>
                  ⚠️ Tidak ada opsi yang bisa ditampilkan.
                  <div style={{ marginTop: 8, fontSize: 11, color: 'var(--gray-500)' }}>
                    Cek sumber data — kalau spreadsheet: pastikan di-share "Anyone with link → Viewer" dan kolom label benar.
                  </div>
                </div>
              ) : (
                <>
                  <div style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 700, letterSpacing: 0.5, textTransform: 'uppercase', padding: '4px 8px', marginBottom: 6 }}>
                    {previewData.length} opsi {previewData.length >= 50 ? '(preview 50 pertama)' : ''}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                    {previewData.map((o, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 10px', background: 'var(--gray-50)', borderRadius: 6, fontSize: 12 }}>
                        <span style={{ color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', width: 28, textAlign: 'right' }}>{i + 1}.</span>
                        <span style={{ flex: 1, color: 'var(--gray-900)' }}>{o.label}</span>
                        {o.value !== o.label && <span style={{ fontSize: 10, color: 'var(--gray-500)', fontFamily: 'var(--font-mono)' }}>{o.value}</span>}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
            <div style={{ padding: 12, borderTop: '1px solid var(--gray-200)', display: 'flex', gap: 8 }}>
              <button type="button" onClick={async () => {
                setPreviewBusy(true); invalidateMasterCache(previewCat.name);
                const data = await previewMaster(previewCat.name, 50);
                setPreviewData(data); setPreviewBusy(false);
              }} className="btn">🔄 Refresh (clear cache)</button>
              <button type="button" onClick={() => setPreviewCat(null)} className="btn btn-primary" style={{ flex: 1 }}>Tutup</button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  );
}
