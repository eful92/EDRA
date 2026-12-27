import { useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { Bars } from '../components/Chart';
import { Icon } from '../components/Icon';

type Report = { template_code: string; tgl: string; status: string; payload_json: Record<string, unknown>; warehouse_id?: string | null };
type Intent = { report?: string; period?: string; plant?: string; metric?: string; action?: string; rankBy?: string };
type Msg = { role: 'user' | 'bot'; text?: string; bars?: { label: string; value: number }[]; chartTitle?: string; table?: { head: string[]; rows: (string|number)[][] }; sources?: { label: string; href?: string }[]; sql?: string; insight?: string };

function parse(q: string): Intent {
  const t = q.toLowerCase();
  const i: Intent = {};
  if (/\bmuat(an)?\b|kesesuaian/.test(t)) i.report = 'muat';
  else if (/penyok|rusak/.test(t)) i.report = 'penyok';
  else if (/cuci/.test(t)) i.report = 'cuci';
  else if (/meter|pemakaian air/.test(t)) i.report = 'meter';
  else if (/lembur|\bot\b/.test(t)) i.report = 'lembur';

  if (/hari ini|today/.test(t)) i.period = 'today';
  else if (/kemarin/.test(t)) i.period = 'yesterday';
  else if (/minggu ini|7 hari|seminggu/.test(t)) i.period = 'week';
  else if (/bulan lalu/.test(t)) i.period = 'prevmonth';
  else if (/tahun ini|setahun/.test(t)) i.period = 'year';
  else i.period = 'month';

  if (/cibitung/.test(t)) i.plant = 'CBT';
  else if (/lemah abang|\bla\b/.test(t)) i.plant = 'LA';

  if (/abnormal|kurang|lebih|selisih/.test(t)) i.metric = 'abnormal';
  else if (/afkir/.test(t)) i.metric = 'afkir';
  else if (/batang|rusak/.test(t)) i.metric = 'batang';
  else if (/jam/.test(t)) i.metric = 'jam';
  else if (/%|persen/.test(t)) i.metric = 'percent';

  if (/bandingkan|\bvs\b|versus|dibanding/.test(t)) i.action = 'compare';
  else if (/tren|trend|perkembangan/.test(t)) i.action = 'trend';
  else if (/siapa|paling|terbanyak|top/.test(t)) i.action = 'rank';
  else if (/mengapa|kenapa|analisa/.test(t)) i.action = 'analyze';
  else if (/rekomendasi|saran/.test(t)) i.action = 'recommend';
  else if (/rata-rata|average/.test(t)) i.action = 'avg';
  else i.action = 'count';

  if (/checker/.test(t)) i.rankBy = 'checker';
  else if (/pic|orang|petugas/.test(t)) i.rankBy = 'pic';
  else if (/tujuan|kota/.test(t)) i.rankBy = 'tujuan';
  else if (/produk|sku|item/.test(t)) i.rankBy = 'produk';
  return i;
}

function rangeFor(p: string): [string, string] {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const from = new Date(now);
  if (p === 'today') { /* same day */ }
  else if (p === 'yesterday') { from.setDate(from.getDate() - 1); return [from.toISOString().slice(0, 10), from.toISOString().slice(0, 10)]; }
  else if (p === 'week') from.setDate(from.getDate() - 7);
  else if (p === 'month') from.setDate(1);
  else if (p === 'prevmonth') { from.setMonth(from.getMonth() - 1, 1); const end = new Date(from); end.setMonth(end.getMonth() + 1); end.setDate(0); return [from.toISOString().slice(0, 10), end.toISOString().slice(0, 10)]; }
  else from.setMonth(0, 1);
  return [from.toISOString().slice(0, 10), to];
}

async function execute(i: Intent): Promise<Msg> {
  if (!i.report) return { role: 'bot', text: 'Sebutkan jenis laporan: muat, penyok, cuci, meter, atau lembur.' };
  const [from, to] = rangeFor(i.period || 'month');
  let q = supabase.from('reports').select('*').eq('template_code', i.report).gte('tgl', from).lte('tgl', to).limit(500);
  if (i.plant) {
    const { data: w } = await supabase.from('warehouses').select('id').eq('code', i.plant).single();
    if (w) q = q.eq('warehouse_id', (w as { id: string }).id);
  }
  const { data } = await q;
  const rows = (data as Report[]) ?? [];
  const sql = "SELECT * FROM reports WHERE template_code='" + i.report + "' AND tgl BETWEEN '" + from + "' AND '" + to + "'" + (i.plant ? " AND warehouse = '" + i.plant + "'" : '') + ' LIMIT 500;';
  const sources = [{ label: i.report.toUpperCase() + ' · ' + rows.length + ' baris (' + from + '..' + to + ')' }];

  if (i.action === 'compare') {
    const { data: ws } = await supabase.from('warehouses').select('id,code,name');
    const list = (ws as { id: string; code: string; name: string }[]) ?? [];
    const counts = await Promise.all(list.map(async (w) => {
      const { count } = await supabase.from('reports').select('*', { count: 'exact', head: true }).eq('template_code', i.report).eq('warehouse_id', w.id).gte('tgl', from).lte('tgl', to);
      return { label: w.name, value: count ?? 0 };
    }));
    return { role: 'bot', text: 'Perbandingan ' + i.report + ' ' + from + '..' + to + ':', bars: counts, chartTitle: 'Per gudang', sources, sql };
  }

  if (i.action === 'rank') {
    const key = i.rankBy === 'tujuan' ? 'tujuan' : i.rankBy === 'produk' ? 'produk' : i.rankBy === 'pic' ? 'created_by' : 'checker';
    const agg: Record<string, number> = {};
    rows.forEach((r) => {
      const k = String((r.payload_json as Record<string, unknown>)[key] ?? '-');
      const add = i.report === 'penyok' ? Number((r.payload_json as Record<string, unknown>).jumlah || 0) : i.report === 'cuci' && i.metric === 'afkir' ? Number((r.payload_json as Record<string, unknown>).afkir || 0) : 1;
      agg[k] = (agg[k] || 0) + add;
    });
    const sorted = Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 7);
    return { role: 'bot', text: 'Top ' + key + ': ' + (sorted[0]?.[0] || '-') + ' = ' + (sorted[0]?.[1] || 0), bars: sorted.map(([label, value]) => ({ label, value })), chartTitle: 'Peringkat', sources, sql };
  }

  if (i.action === 'trend') {
    const b: Record<string, number> = { 'W1': 0, 'W2': 0, 'W3': 0, 'W4': 0, 'W5': 0 };
    rows.forEach((r) => { const d = Number(r.tgl.slice(-2)); b['W' + Math.min(5, Math.floor((d - 1) / 7) + 1)]++; });
    const items = Object.entries(b).map(([label, value]) => ({ label, value }));
    const first = items[0].value, last = items[items.length - 1].value;
    return { role: 'bot', text: 'Tren ' + i.report + ': ' + (last > first ? 'naik' : 'turun') + ' dari ' + first + ' ke ' + last + '.', bars: items, chartTitle: 'Per minggu', sources, sql };
  }

  if (i.action === 'avg' && i.report === 'cuci') {
    const qty = rows.reduce((a, r) => a + Number((r.payload_json as Record<string, unknown>).qty || 0), 0);
    const afkir = rows.reduce((a, r) => a + Number((r.payload_json as Record<string, unknown>).afkir || 0), 0);
    const pct = qty ? (afkir / qty * 100).toFixed(2) : '0';
    return { role: 'bot', text: '% afkir cuci: ' + pct + '% (afkir ' + afkir + ' / qty ' + qty + '). Target < 5%.', insight: Number(pct) > 5 ? 'Di atas target, pertimbangkan cek jadwal cuci berkala.' : 'Masih di target.', sources, sql };
  }

  if (i.action === 'recommend') {
    const abn = rows.filter((r) => String((r.payload_json as Record<string, unknown>).keterangan) !== 'CUKUP').length;
    const recs = i.report === 'muat'
      ? ['Abnormal ' + (rows.length ? (abn/rows.length*100).toFixed(1) : 0) + '%: ' + (abn > rows.length * 0.1 ? 'lakukan briefing checker + cek silang dua orang.' : 'pertahankan dengan audit mingguan.'), 'Pasang timbangan tambahan di area loading.']
      : i.report === 'penyok' ? ['Gunakan bantalan khusus untuk produk yang sering rusak.', 'Audit 5R area penyusunan setiap minggu.']
      : i.report === 'cuci' ? ['Tambah penutup rak outdoor untuk kurangi kotoran burung & getah daun.']
      : i.report === 'lembur' ? ['Redistribusi lembur ke orang dengan OT di bawah target 8%.']
      : [];
    return { role: 'bot', text: 'Rekomendasi (' + rows.length + ' laporan dianalisis):', insight: recs.map((r) => '• ' + r).join('\n'), sources, sql };
  }

  if (i.action === 'analyze' && i.report === 'muat') {
    const abn = rows.filter((r) => String((r.payload_json as Record<string, unknown>).keterangan) !== 'CUKUP');
    const byChk: Record<string, number> = {};
    abn.forEach((r) => { const k = String((r.payload_json as Record<string, unknown>).checker || '-'); byChk[k] = (byChk[k] || 0) + 1; });
    const top = Object.entries(byChk).sort((a, b) => b[1] - a[1])[0];
    return { role: 'bot', text: 'Analisa muat abnormal:', insight: abn.length + ' dari ' + rows.length + ' muat abnormal' + (top ? '. Checker ' + top[0] + ' menyumbang ' + top[1] + ' kasus.' : '.'), sources, sql };
  }

  if (i.metric === 'abnormal' && i.report === 'muat') {
    const abn = rows.filter((r) => String((r.payload_json as Record<string, unknown>).keterangan) !== 'CUKUP').length;
    return { role: 'bot', text: 'Muatan abnormal: ' + abn + ' dari ' + rows.length + ' (' + (rows.length ? (abn/rows.length*100).toFixed(1) : 0) + '%).', sources, sql };
  }
  if (i.metric === 'batang' && i.report === 'penyok') {
    const total = rows.reduce((a, r) => a + Number((r.payload_json as Record<string, unknown>).jumlah || 0), 0);
    return { role: 'bot', text: 'Total batang penyok: ' + total + ' batang dari ' + rows.length + ' laporan.', sources, sql };
  }
  if (i.metric === 'afkir' && i.report === 'cuci') {
    const af = rows.reduce((a, r) => a + Number((r.payload_json as Record<string, unknown>).afkir || 0), 0);
    return { role: 'bot', text: 'Total afkir cuci: ' + af + ' batang dari ' + rows.length + ' laporan.', sources, sql };
  }
  return { role: 'bot', text: 'Total ' + i.report + ': ' + rows.length + ' laporan (' + from + '..' + to + ').', sources, sql };
}

export default function DataChat() {
  const [msgs, setMsgs] = useState<Msg[]>([{ role: 'bot', text: 'Halo! Saya terhubung ke database laporan. Tanyakan dalam bahasa Indonesia. Tanpa AI, tanpa karang.' }]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);

  async function ask(q: string) {
    setMsgs((m) => [...m, { role: 'user', text: q }]);
    setBusy(true);
    try { const ans = await execute(parse(q)); setMsgs((m) => [...m, ans]); }
    catch (e) { setMsgs((m) => [...m, { role: 'bot', text: 'Error: ' + (e as Error).message }]); }
    finally { setBusy(false); setTimeout(() => logRef.current?.scrollTo(0, logRef.current.scrollHeight), 50); }
  }

  const examples = ['Berapa laporan muat bulan ini?', 'Berapa muatan abnormal bulan ini?', 'Siapa checker paling banyak laporan muat?', 'Bandingkan Cibitung vs Lemah Abang', 'Tren pipa penyok bulan ini', 'Berapa % afkir cuci pipa bulan ini?', 'Siapa PIC paling banyak lembur?', 'Analisa muat abnormal', 'Rekomendasi untuk pipa penyok'];

  return (
    <Shell>
      <div style={{ marginBottom: 14 }}>
        <h1>Data Intelligence Chat</h1>
        <div style={{ fontSize: 13, color: 'var(--gray-500)', marginTop: 4 }}>Berbasis aturan, bukan AI. Query SQL ke database aktual.</div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 12, alignItems: 'start' }}>
        <div className="card" style={{ padding: 0, display: 'flex', flexDirection: 'column', height: 600, overflow: 'hidden' }}>
          <div ref={logRef} style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10, background: 'var(--gray-50)' }}>
            {msgs.map((m, i) => m.role === 'user' ? (
              <div key={i} style={{ background: 'var(--gray-900)', color: '#fff', padding: '8px 12px', borderRadius: 'var(--r-md)', maxWidth: '70%', alignSelf: 'flex-end', fontSize: 13 }}>{m.text}</div>
            ) : (
              <div key={i} className="card" style={{ padding: '10px 12px', maxWidth: '85%', alignSelf: 'flex-start', fontSize: 13 }}>
                {m.text && <div style={{ whiteSpace: 'pre-wrap', color: 'var(--gray-900)' }}>{m.text}</div>}
                {m.bars && <div style={{ marginTop: 8 }}><div style={{ fontSize: 10, color: 'var(--gray-500)', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4, fontWeight: 600 }}>{m.chartTitle}</div><Bars items={m.bars} /></div>}
                {m.table && (
                  <div style={{ overflowX: 'auto', marginTop: 8 }}>
                    <table style={{ borderCollapse: 'collapse', fontSize: 11 }}><thead style={{ background: 'var(--gray-50)' }}><tr>{m.table.head.map((h) => <th key={h} style={{ padding: '4px 8px', textAlign: 'left', color: 'var(--gray-600)', fontWeight: 600 }}>{h}</th>)}</tr></thead>
                    <tbody>{m.table.rows.map((r, j) => <tr key={j} style={{ borderTop: 'var(--border)' }}>{r.map((c, k) => <td key={k} style={{ padding: '4px 8px' }}>{c}</td>)}</tr>)}</tbody></table>
                  </div>
                )}
                {m.insight && <div style={{ marginTop: 8, background: 'var(--accent-soft)', borderLeft: '3px solid var(--accent)', padding: '8px 10px', borderRadius: 'var(--r-sm)', fontSize: 12, whiteSpace: 'pre-wrap', color: 'var(--gray-800)' }}>{m.insight}</div>}
                {m.sources && <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8, borderTop: 'var(--border)', paddingTop: 6 }}><span style={{ fontSize: 10, color: 'var(--gray-500)' }}>Sumber:</span>{m.sources.map((s, j) => <span key={j} className="badge">{s.label}</span>)}</div>}
                {m.sql && <details style={{ marginTop: 4 }}><summary style={{ fontSize: 10, color: 'var(--gray-500)', cursor: 'pointer', fontFamily: 'var(--font-mono)' }}>Lihat SQL</summary><pre style={{ background: 'var(--gray-50)', padding: 8, borderRadius: 'var(--r-sm)', fontSize: 10, marginTop: 4, overflowX: 'auto', fontFamily: 'var(--font-mono)' }}>{m.sql}</pre></details>}
              </div>
            ))}
          </div>
          <div style={{ padding: 10, borderTop: 'var(--border)', display: 'flex', gap: 6 }}>
            <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { const q = draft; setDraft(''); ask(q); } }} placeholder="Tanya tentang data laporan..." className="input" style={{ flex: 1, height: 36 }} />
            <button type="button" onClick={() => { if (draft.trim()) { const q = draft; setDraft(''); ask(q); } }} disabled={busy || !draft.trim()} className="btn btn-primary" style={{ height: 36, padding: '0 14px' }}><Icon.Send size={13} color="#fff" /> Kirim</button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="card" style={{ padding: 12 }}>
            <div style={{ fontSize: 10, color: 'var(--gray-600)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 }}>Contoh pertanyaan</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {examples.map((q) => <button key={q} type="button" onClick={() => ask(q)} className="btn" style={{ textAlign: 'left', justifyContent: 'flex-start', padding: '8px 10px', fontSize: 11, lineHeight: 1.4, whiteSpace: 'normal', height: 'auto' }}>{q}</button>)}
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
