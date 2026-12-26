import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';

type Row = { id: string; nama: string; kode?: string; value?: string; label?: string; is_active: boolean };

export default function AdminMaster() {
  const [tab, setTab] = useState<'items'|'options'>('items');
  const [cat, setCat] = useState<string>('ekspedisi');
  const [rows, setRows] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');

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
    if (!fresh.length) { setMsg('ℹ Semua sudah ada'); return; }
    if (tab === 'items') {
      const base = rows.length + 1;
      await supabase.from('master_items').insert(fresh.map((nama, i) => ({ kode: 'PP-' + String(base + i).padStart(3, '0'), nama, is_active: true })));
    } else {
      const base = rows.length + 1;
      await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: base + i, is_active: true })));
    }
    setAdd(''); setMsg('✓ ' + fresh.length + ' ditambahkan' + (lines.length - fresh.length ? ', ' + (lines.length - fresh.length) + ' duplikat dilewati' : '')); load();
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
      setMsg('✓ File dimuat ke box di bawah. Klik "Tambahkan" untuk simpan.');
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
  }

  const filtered = rows.filter((r) => ((r.nama || r.label || '') + ' ' + (r.kode || r.value || '')).toLowerCase().includes(q.toLowerCase()));

  return (
    <Shell>
      <h1 style={{ margin: '0 0 4px', fontSize: 22 }}>Master Data</h1>
      <div style={{ fontSize: 13, color: '#5b6b80', marginBottom: 14 }}>Sumber pilihan semua form. Nonaktifkan tanpa menghapus referensi laporan lama.</div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
        {(['items','options'] as const).map((t) => (
          <button key={t} type="button" onClick={() => setTab(t)} style={{ minHeight: 36, padding: '0 14px', border: 0, borderRadius: 8, fontWeight: 700, fontSize: 12, cursor: 'pointer', background: tab === t ? '#102b46' : '#eef3f8', color: tab === t ? '#fff' : '#45566b' }}>
            {t === 'items' ? 'Master Item' : 'Master Options'}
          </button>
        ))}
        {tab === 'options' && (
          <select value={cat} onChange={(e) => setCat(e.target.value)} style={{ minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 8, padding: '0 10px' }}>
            {cats.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: 10 }}>
            <input placeholder="Cari" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', boxSizing: 'border-box' }} />
          </div>
          {filtered.map((r) => (
            <div key={r.id} style={{ display: 'flex', gap: 10, padding: '10px 14px', borderTop: '1px solid #e3e9f0', fontSize: 13, alignItems: 'center' }}>
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.nama || r.label}</span>
              <span style={{ background: r.is_active ? '#e9f7f1' : '#eef1f5', color: r.is_active ? '#0f6b48' : '#45566b', fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20 }}>{r.is_active ? 'Aktif' : 'Nonaktif'}</span>
              <button type="button" onClick={() => toggle(r)} style={{ minHeight: 32, padding: '0 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 12 }}>{r.is_active ? 'Nonaktifkan' : 'Aktifkan'}</button>
            </div>
          ))}
          {filtered.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada data.</div>}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <h3 style={{ margin: 0, fontSize: 14 }}>Tambah {tab === 'items' ? 'item' : 'opsi'}</h3>
            <button type="button" onClick={exportCsv} style={{ padding: '4px 10px', border: '1px solid #cfd9e4', background: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 600 }}>⬇ Export CSV</button>
          </div>
          <div style={{ fontSize: 11, color: '#5b6b80', marginBottom: 6 }}>Satu nama per baris, atau pisah koma/tab</div>
          <textarea value={add} onChange={(e) => setAdd(e.target.value)} rows={7} placeholder={tab === 'items' ? 'Pipa PVC 1/2 inci\nPipa PVC 3/4 inci\n...' : 'SICOA\nKAMADJAJA\nMJI\n...'} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, boxSizing: 'border-box', fontSize: 12, fontFamily: 'ui-monospace,monospace' }} />
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <label style={{ flex: 1, minHeight: 40, border: '1px dashed #cfd9e4', borderRadius: 8, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#5b6b80', background: '#f7f9fc' }}>
              <input type="file" accept=".csv,.tsv,.txt" onChange={importCsv} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
              📥 Import CSV
            </label>
            <button type="button" onClick={addRows} disabled={!add.trim()} style={{ flex: 2, minHeight: 40, background: add.trim() ? '#1769aa' : '#9db5c7', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: add.trim() ? 'pointer' : 'default' }}>Tambahkan</button>
          </div>
          {msg && <div style={{ color: msg.startsWith('ℹ') ? '#5b6b80' : msg.startsWith('✓') ? '#0f6b48' : '#a8292f', fontSize: 12, marginTop: 8, padding: 8, background: msg.startsWith('✓') ? '#e9f7f1' : msg.startsWith('ℹ') ? '#eef1f5' : '#fdecec', borderRadius: 6 }}>{msg}</div>}
        </div>
      </div>
    </Shell>
  );
}
