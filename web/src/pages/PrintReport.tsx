import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';

type Report = { id: string; no: string; tgl: string; status: string; template_code: string; payload_json: Record<string, unknown>; submitter_id: string };
type Field = { field_key: string; label: string; field_type: string; order_index: number };
type Template = { id: string; code: string; name: string };

function fmtVal(v: unknown): string {
  if (v == null || v === '') return '-';
  if (typeof v === 'object') {
    const o = v as { url?: string; name?: string };
    if (o.url) return o.name || 'foto';
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

function rangeOf(period: 'minggu'|'bulan'|'tahun'|'custom', from?: string, to?: string): [string, string] {
  if (period === 'custom') return [from || '', to || ''];
  const now = new Date();
  const t = now.toISOString().slice(0, 10);
  const f = new Date(now);
  if (period === 'minggu') f.setDate(f.getDate() - 7);
  else if (period === 'bulan') f.setDate(1);
  else f.setMonth(0, 1);
  return [f.toISOString().slice(0, 10), t];
}

export default function PrintReport() {
  const { profile } = useAuth();
  const [period, setPeriod] = useState<'minggu'|'bulan'|'tahun'|'custom'>('bulan');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [tpls, setTpls] = useState<Template[]>([]);
  const [tplCode, setTplCode] = useState('muat');
  const [fields, setFields] = useState<Field[]>([]);
  const [selCols, setSelCols] = useState<string[]>([]);
  const [rows, setRows] = useState<Report[]>([]);
  const [status, setStatus] = useState<string>('');
  const [orientation, setOrientation] = useState<'portrait'|'landscape'>('portrait');
  const [header, setHeader] = useState('PT Wahana Duta Jaya Rucika');
  const [subtitle, setSubtitle] = useState('Warehouse FG Pipa — Plant LA');
  const [signer1, setSigner1] = useState('Disusun oleh');
  const [signer2, setSigner2] = useState('Diperiksa oleh');
  const [signer3, setSigner3] = useState('Disetujui oleh');
  const [showSummary, setShowSummary] = useState(true);

  useEffect(() => { supabase.from('report_templates').select('id,code,name').eq('is_active', true).order('name').then(({ data }) => setTpls((data as Template[]) ?? [])); }, []);

  useEffect(() => {
    const t = tpls.find((x) => x.code === tplCode); if (!t) return;
    supabase.from('template_fields').select('field_key,label,field_type,order_index').eq('template_id', t.id).order('order_index').then(({ data }) => {
      const f = (data as Field[]) ?? [];
      setFields(f);
      const saved = localStorage.getItem('print:cols:' + tplCode);
      setSelCols(saved ? JSON.parse(saved) : f.filter((x) => !['photo','signature','textarea'].includes(x.field_type)).slice(0, 6).map((x) => x.field_key));
    });
  }, [tplCode, tpls]);

  useEffect(() => { if (selCols.length) localStorage.setItem('print:cols:' + tplCode, JSON.stringify(selCols)); }, [selCols, tplCode]);

  const [from, to] = useMemo(() => rangeOf(period, customFrom, customTo), [period, customFrom, customTo]);

  useEffect(() => {
    if (!from || !to) return;
    let q = supabase.from('reports').select('id,no,tgl,status,template_code,payload_json,submitter_id').eq('template_code', tplCode).gte('tgl', from).lte('tgl', to).order('tgl').limit(1000);
    if (status) q = q.eq('status', status);
    q.then(({ data }) => setRows((data as Report[]) ?? []));
  }, [tplCode, from, to, status]);

  const stats = useMemo(() => ({
    total: rows.length,
    APPROVED: rows.filter((r) => r.status === 'APPROVED').length,
    SUBMITTED: rows.filter((r) => r.status === 'SUBMITTED').length,
    REJECTED: rows.filter((r) => r.status === 'REJECTED').length
  }), [rows]);

  function toggleCol(k: string) { setSelCols(selCols.includes(k) ? selCols.filter((x) => x !== k) : [...selCols, k]); }

  const tpl = tpls.find((t) => t.code === tplCode);

  return (
    <Shell>
      <style>{`@media print { .no-print { display: none !important; } .print-area { border: 0 !important; box-shadow: none !important; max-width: none !important; margin: 0 !important; padding: 20mm !important; } body, main, aside, header { background: #fff !important; } table { page-break-inside: auto; } tr { page-break-inside: avoid; } @page { size: ${orientation === 'landscape' ? 'A4 landscape' : 'A4 portrait'}; margin: 10mm; } }`}</style>
      <div className="no-print">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div><h1 style={{ margin: 0, fontSize: 22 }}>Laporan cetak</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Pilih periode, kolom, dan format · Ctrl+P untuk cetak</div></div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => {
              const text = encodeURIComponent('Laporan ' + (tpl?.name || tplCode) + '\nPeriode: ' + from + ' s/d ' + to + '\nTotal: ' + stats.total + ' (' + stats.APPROVED + ' disetujui, ' + stats.SUBMITTED + ' menunggu, ' + stats.REJECTED + ' ditolak)');
              window.open('https://wa.me/?text=' + text, '_blank');
            }} style={{ minHeight: 40, padding: '0 16px', background: '#25D366', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>📱 Share WA</button>
            <button type="button" onClick={() => window.print()} style={{ minHeight: 40, padding: '0 20px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>🖨 Cetak</button>
          </div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, marginBottom: 14, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Template<select value={tplCode} onChange={(e) => setTplCode(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }}>{tpls.map((t) => <option key={t.code} value={t.code}>{t.name}</option>)}</select></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Periode<select value={period} onChange={(e) => setPeriod(e.target.value as 'minggu'|'bulan'|'tahun'|'custom')} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }}><option value="minggu">7 hari terakhir</option><option value="bulan">Bulan ini</option><option value="tahun">Tahun ini</option><option value="custom">Rentang kustom</option></select></label>
          {period === 'custom' && <>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Dari<input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
            <label style={{ fontSize: 12, fontWeight: 600 }}>Sampai<input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
          </>}
          <label style={{ fontSize: 12, fontWeight: 600 }}>Status<select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }}><option value="">Semua</option><option value="APPROVED">Disetujui</option><option value="SUBMITTED">Menunggu</option><option value="REJECTED">Ditolak</option></select></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Orientasi<select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait'|'landscape')} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }}><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Header<input value={header} onChange={(e) => setHeader(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>Subtitle<input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
          <label style={{ fontSize: 12, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}><input type="checkbox" checked={showSummary} onChange={(e) => setShowSummary(e.target.checked)} /> Tampilkan ringkasan</label>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, marginBottom: 14 }}>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#5b6b80', marginBottom: 8 }}>Kolom yang dicetak (klik untuk toggle)</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['no','tgl','status'].map((k) => (
              <label key={k} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '6px 10px', border: '1px solid #cfd9e4', borderRadius: 6, fontSize: 12, background: selCols.includes(k) ? '#eaf3fb' : '#fff' }}>
                <input type="checkbox" checked={selCols.includes(k)} onChange={() => toggleCol(k)} />{k}
              </label>
            ))}
            {fields.map((f) => (
              <label key={f.field_key} style={{ display: 'flex', gap: 4, alignItems: 'center', padding: '6px 10px', border: '1px solid #cfd9e4', borderRadius: 6, fontSize: 12, background: selCols.includes(f.field_key) ? '#eaf3fb' : '#fff' }}>
                <input type="checkbox" checked={selCols.includes(f.field_key)} onChange={() => toggleCol(f.field_key)} />{f.label}
              </label>
            ))}
          </div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, marginBottom: 14, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
          <label style={{ fontSize: 12, fontWeight: 600 }}>TTD 1<input value={signer1} onChange={(e) => setSigner1(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>TTD 2<input value={signer2} onChange={(e) => setSigner2(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
          <label style={{ fontSize: 12, fontWeight: 600 }}>TTD 3<input value={signer3} onChange={(e) => setSigner3(e.target.value)} style={{ width: '100%', minHeight: 36, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4 }} /></label>
        </div>
      </div>
      <div className="print-area" style={{ background: '#fff', border: '1px solid #e3e9f0', margin: '0 auto', padding: 40, maxWidth: orientation === 'landscape' ? 1123 : 794, minHeight: orientation === 'landscape' ? 794 : 1123, boxShadow: '0 2px 8px rgba(0,0,0,.05)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #172536', paddingBottom: 12, marginBottom: 16 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 20 }}>{header}</h1>
            <div style={{ fontSize: 12, color: '#45566b' }}>{subtitle}</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: 11 }}>
            <div>Dicetak: {new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'long', year: 'numeric' })}</div>
            <div>Oleh: {profile?.full_name || '—'}</div>
          </div>
        </div>
        <h2 style={{ margin: '4px 0 2px', fontSize: 16 }}>Laporan {tpl?.name || tplCode}</h2>
        <div style={{ fontSize: 12, color: '#45566b', marginBottom: 12 }}>Periode {from} s/d {to}{status && ' · Status: ' + status}</div>
        {showSummary && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 14, fontSize: 11 }}>
            {[['Total', stats.total, '#172536'], ['Disetujui', stats.APPROVED, '#0f6b48'], ['Menunggu', stats.SUBMITTED, '#a85c10'], ['Ditolak', stats.REJECTED, '#a8292f']].map(([l, v, c]) => (
              <div key={l as string} style={{ border: '1px solid #e3e9f0', borderRadius: 6, padding: 8 }}><div style={{ color: '#5b6b80' }}>{l as string}</div><div style={{ fontSize: 20, fontWeight: 800, color: c as string }}>{v as number}</div></div>
            ))}
          </div>
        )}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 10, marginTop: 4 }}>
          <thead>
            <tr style={{ background: '#f7f9fc', borderBottom: '2px solid #172536' }}>
              <th style={{ padding: '6px 8px', textAlign: 'left', width: 30 }}>#</th>
              {selCols.map((k) => {
                const f = fields.find((x) => x.field_key === k);
                const label = f?.label || k.toUpperCase();
                return <th key={k} style={{ padding: '6px 8px', textAlign: 'left' }}>{label}</th>;
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.id} style={{ borderBottom: '1px solid #e3e9f0' }}>
                <td style={{ padding: '5px 8px' }}>{i + 1}</td>
                {selCols.map((k) => {
                  let val: unknown;
                  if (k === 'no') val = r.no;
                  else if (k === 'tgl') val = r.tgl;
                  else if (k === 'status') val = r.status;
                  else val = r.payload_json[k];
                  return <td key={k} style={{ padding: '5px 8px' }}>{fmtVal(val)}</td>;
                })}
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={selCols.length + 1} style={{ padding: 16, textAlign: 'center', color: '#5b6b80' }}>Tidak ada data pada periode ini.</td></tr>}
          </tbody>
        </table>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 40, marginTop: 60, fontSize: 11 }}>
          {[signer1, signer2, signer3].map((s, i) => (
            <div key={i} style={{ textAlign: 'center' }}>{s}<div style={{ marginTop: 60, borderTop: '1px solid #172536', paddingTop: 4 }}>(Nama & tanda tangan)</div></div>
          ))}
        </div>
      </div>
    </Shell>
  );
}
