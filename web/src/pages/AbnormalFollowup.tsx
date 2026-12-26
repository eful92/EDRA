import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import Shell from '../components/Shell';
import { useAuth } from '../lib/auth';

type Finding = { id: string; report_id: string; pj_user_id: string | null; tenggat: string | null; akar_masalah: string | null; tindakan: string | null; status: 'OPEN'|'PROSES'|'SELESAI' };
type Report = { id: string; no: string; tgl: string; template_code: string };

const chip: Record<string, { bg: string; fg: string }> = {
  OPEN: { bg: '#fdecec', fg: '#a8292f' }, PROSES: { bg: '#fff3e7', fg: '#8a4b0c' }, SELESAI: { bg: '#e9f7f1', fg: '#0f6b48' }
};

export default function AbnormalFollowup() {
  const { user } = useAuth();
  const [rows, setRows] = useState<(Finding & { report: Report | null })[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Finding>>({});
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');

  async function load() {
    const { data: fs } = await supabase.from('report_findings').select('*').order('created_at', { ascending: false }).limit(100);
    const findings = (fs as Finding[]) ?? [];
    const ids = Array.from(new Set(findings.map((f) => f.report_id)));
    const { data: rs } = ids.length ? await supabase.from('reports').select('id,no,tgl,template_code').in('id', ids) : { data: [] };
    const map = new Map((rs as Report[] | null ?? []).map((r) => [r.id, r]));
    setRows(findings.map((f) => ({ ...f, report: map.get(f.report_id) || null })));
  }
  useEffect(() => { load(); }, []);

  const cur = rows.find((r) => r.id === sel);

  async function save() {
    if (!cur || !user) return;
    setErr(''); setMsg('');
    const patch = { ...edit } as Partial<Finding>;
    if (patch.status === 'SELESAI' && (!String(patch.akar_masalah || cur.akar_masalah || '').trim() || !String(patch.tindakan || cur.tindakan || '').trim())) {
      setErr('Akar masalah dan tindakan wajib diisi sebelum Selesai'); return;
    }
    const { error } = await supabase.from('report_findings').update(patch).eq('id', cur.id);
    if (error) { setErr(error.message); return; }
    setMsg('Tersimpan'); setEdit({}); load();
  }

  async function newFromReport() {
    const no = prompt('Masukkan nomor laporan (mis. MUAT-0051) sebagai sumber temuan:');
    if (!no) return;
    const { data: r } = await supabase.from('reports').select('id').eq('no', no).single();
    if (!r) { alert('Laporan tidak ditemukan'); return; }
    await supabase.from('report_findings').insert({ report_id: (r as { id: string }).id, created_by: user?.id, status: 'OPEN' });
    load();
  }

  const kpis = { all: rows.length, open: rows.filter((r) => r.status === 'OPEN').length, proses: rows.filter((r) => r.status === 'PROSES').length, selesai: rows.filter((r) => r.status === 'SELESAI').length };

  return (
    <Shell>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div><h1 style={{ margin: 0, fontSize: 22 }}>Tindak lanjut abnormal</h1><div style={{ fontSize: 13, color: '#5b6b80' }}>Setiap temuan punya penanggung jawab, tenggat, dan tindakan</div></div>
        <button type="button" onClick={newFromReport} style={{ minHeight: 40, padding: '0 14px', background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>+ Tindak lanjut baru</button>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, marginBottom: 14 }}>
        {[['Semua', kpis.all, '#172536'], ['Open', kpis.open, '#a8292f'], ['Proses', kpis.proses, '#8a4b0c'], ['Selesai', kpis.selesai, '#0f6b48']].map(([l, n, c]) => (
          <div key={l as string} style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 12 }}>
            <div style={{ fontSize: 11, color: '#5b6b80' }}>{l}</div>
            <div style={{ fontSize: 26, fontWeight: 800, color: c as string }}>{n as number}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 14 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {rows.length === 0 && <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 20, textAlign: 'center', color: '#5b6b80' }}>Tidak ada temuan.</div>}
          {rows.map((r) => (
            <button key={r.id} type="button" onClick={() => { setSel(r.id); setEdit({}); }} style={{ textAlign: 'left', background: '#fff', border: sel === r.id ? '2px solid #1769aa' : '1px solid #e3e9f0', borderRadius: 12, padding: 14, cursor: 'pointer' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <b>{r.report?.no || '-'}</b>
                <span style={{ background: chip[r.status].bg, color: chip[r.status].fg, fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20 }}>{r.status}</span>
              </div>
              <div style={{ fontSize: 12, color: '#5b6b80', marginTop: 4 }}>Tenggat: {r.tenggat || '-'} · Status: {r.status}</div>
              {r.akar_masalah && <div style={{ fontSize: 12, marginTop: 4 }}><b>Akar:</b> {r.akar_masalah}</div>}
            </button>
          ))}
        </div>
        <div style={{ background: '#fff', border: '1px solid #e3e9f0', borderRadius: 12, padding: 14, position: 'sticky', top: 60, alignSelf: 'start' }}>
          {!cur && <div style={{ color: '#5b6b80', fontSize: 13 }}>Pilih temuan.</div>}
          {cur && (
            <>
              <h2 style={{ margin: 0, fontSize: 15 }}>{cur.report?.no || cur.id.slice(0, 8)}</h2>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Tenggat
                <input type="date" value={(edit.tenggat ?? cur.tenggat) || ''} onChange={(e) => setEdit({ ...edit, tenggat: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Akar masalah
                <textarea rows={3} value={(edit.akar_masalah ?? cur.akar_masalah) || ''} onChange={(e) => setEdit({ ...edit, akar_masalah: e.target.value })} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Tindakan perbaikan
                <textarea rows={3} value={(edit.tindakan ?? cur.tindakan) || ''} onChange={(e) => setEdit({ ...edit, tindakan: e.target.value })} style={{ width: '100%', border: '1px solid #cfd9e4', borderRadius: 6, padding: 8, marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10, fontSize: 12, fontWeight: 600 }}>Status
                <select value={edit.status || cur.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as 'OPEN'|'PROSES'|'SELESAI' })} style={{ width: '100%', minHeight: 40, border: '1px solid #cfd9e4', borderRadius: 6, padding: '0 10px', marginTop: 4, boxSizing: 'border-box' }}>
                  <option>OPEN</option><option>PROSES</option><option>SELESAI</option>
                </select>
              </label>
              {err && <div style={{ color: '#a8292f', fontSize: 12, marginTop: 8 }}>{err}</div>}
              {msg && <div style={{ color: '#0f6b48', fontSize: 12, marginTop: 8 }}>{msg}</div>}
              <button type="button" onClick={save} style={{ marginTop: 10, width: '100%', minHeight: 44, background: '#1769aa', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Simpan</button>
            </>
          )}
        </div>
      </div>
    </Shell>
  );
}
