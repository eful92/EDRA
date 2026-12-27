import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Icon } from '../components/Icon';
import EmptyState from '../components/EmptyState';
import { toast } from '../lib/toast';
import { useDebounced } from '../lib/useDebounced';

type Row = { id: string; nama: string; kode?: string; value?: string; label?: string; is_active: boolean };

export default function AdminMaster() {
  const [tab, setTab] = useState<'items'|'options'>('items');
  const [cat, setCat] = useState<string>('ekspedisi');
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const qDeb = useDebounced(q, 200);
  const [add, setAdd] = useState('');

  const cats = ['ekspedisi','plant','kendaraan','keterangan','severity','lokasi_penyok','kategori_cuci','kotor','hasil_cuci','ot_kategori','checker'];

  async function load() {
    if (tab === 'items') {
      const { data } = await supabase.from('master_items').select('*').order('nama').limit(500);
      setRows((data as Row[]) ?? []);
    } else {
      const { data } = await supabase.from('master_options').select('*').eq('category', cat).order('order_index').limit(500);
      setRows((data as Row[]) ?? []);
    }
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [tab, cat]);

  async function toggle(r: Row) {
    const t = tab === 'items' ? 'master_items' : 'master_options';
    await supabase.from(t).update({ is_active: !r.is_active }).eq('id', r.id); load();
  }

  async function addRows() {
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
      else lines.push([(r as Row & { category: string; order_index: number }).category || cat, r.value, r.label, (r as Row & { order_index: number }).order_index, r.is_active].map((v) => JSON.stringify(v ?? '')).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'master_' + (tab === 'items' ? 'items' : 'options_' + cat) + '.csv'; a.click();
    toast.success(rows.length + ' baris di-export');
  }

  const filtered = rows.filter((r) => ((r.nama || r.label || '') + ' ' + (r.kode || r.value || '')).toLowerCase().includes(qDeb.toLowerCase()));

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Master Data</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Sumber pilihan semua form. Nonaktifkan tanpa menghapus referensi laporan lama.</div>
      </div>

      {/* Tab + category selector */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 12, alignItems: 'center' }}>
        <div style={{ display: 'inline-flex', background: '#fff', border: 'var(--border)', borderRadius: 'var(--r-md)', padding: 2 }}>
          {(['items','options'] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTab(t)} style={{ height: 28, padding: '0 12px', border: 0, borderRadius: 'var(--r-sm)', cursor: 'pointer', fontWeight: 500, fontSize: 12, background: tab === t ? 'var(--gray-100)' : 'transparent', color: tab === t ? 'var(--gray-900)' : 'var(--gray-600)' }}>
              {t === 'items' ? 'Master Item' : 'Master Options'}
            </button>
          ))}
        </div>
        {tab === 'options' && (
          <select value={cat} onChange={(e) => setCat(e.target.value)} className="input" style={{ height: 32, width: 160 }}>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 12 }}>
        {/* List */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: 10, borderBottom: 'var(--border)' }}>
            <div style={{ position: 'relative' }}>
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--gray-400)' }}><Icon.Search size={14} /></span>
              <input placeholder="Cari..." value={q} onChange={(e) => setQ(e.target.value)} className="input" style={{ paddingLeft: 32, height: 32 }} />
            </div>
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon={Icon.List} title={q ? 'Tidak ada hasil' : 'Belum ada data'} description={q ? 'Coba kata kunci lain.' : 'Tambah di panel kanan.'} compact />
          ) : (
            filtered.map((r, i) => (
              <div key={r.id} style={{ display: 'flex', gap: 10, padding: '8px 14px', borderTop: i ? 'var(--border)' : 0, fontSize: 13, alignItems: 'center' }}>
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {r.nama || r.label}
                  {r.kode && <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.kode}</span>}
                  {r.value && !r.kode && <span style={{ fontSize: 10, color: 'var(--gray-500)', marginLeft: 6, fontFamily: 'var(--font-mono)' }}>{r.value}</span>}
                </span>
                <span className={r.is_active ? 'badge badge-success' : 'badge'}>{r.is_active ? 'Aktif' : 'Nonaktif'}</span>
                <button type="button" onClick={() => toggle(r)} className="btn" style={{ height: 26, padding: '0 10px', fontSize: 11 }}>{r.is_active ? 'Off' : 'On'}</button>
              </div>
            ))
          )}
          <div style={{ padding: '8px 14px', borderTop: 'var(--border)', fontSize: 11, color: 'var(--gray-500)', textAlign: 'center' }}>{filtered.length} dari {rows.length} baris</div>
        </div>

        {/* Add panel */}
        <div className="card" style={{ padding: 14, position: 'sticky', top: 60, alignSelf: 'start' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <h2>Tambah {tab === 'items' ? 'item' : 'opsi'}</h2>
            <button type="button" onClick={exportCsv} className="btn" style={{ height: 26, padding: '0 8px', fontSize: 11 }}>
              <Icon.Download size={11} /> CSV
            </button>
          </div>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', marginBottom: 6 }}>Satu nama per baris, atau pisah koma/tab.</div>
          <textarea value={add} onChange={(e) => setAdd(e.target.value)} rows={8} placeholder={tab === 'items' ? 'Pipa PVC 1/2 inci\nPipa PVC 3/4 inci\n...' : 'SICOA\nKAMADJAJA\nMJI\n...'} style={{ width: '100%', border: '1px solid var(--gray-300)', borderRadius: 'var(--r-md)', padding: 10, boxSizing: 'border-box', fontSize: 12, fontFamily: 'var(--font-mono)', resize: 'vertical' }} />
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
      </div>
    </Shell>
  );
}
