import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas, clientSubmissionId } from '../lib/gas';
import { useAuth } from '../lib/auth';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import FieldInput, { type Field } from '../components/FieldInput';

export default function PicForm() {
  const { code = '' } = useParams();
  const { token } = useAuth();
  const nav = useNavigate();
  const [template, setTemplate] = useState<{ id: string; name: string; form_code?: string | null } | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>(() => loadDraft<Record<string, unknown>>(code) ?? {});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number; ts: string } | null>(() => (loadDraft<Record<string, unknown>>(code) as { _geo?: { lat: number; lng: number; ts: string } })?._geo ?? null);
  const [geoErr, setGeoErr] = useState('');
  const cid = useMemo(() => clientSubmissionId(), []);

  useEffect(() => {
    supabase.from('report_templates').select('id,name,form_code').eq('code', code).single().then(({ data }) => {
      if (!data) return;
      setTemplate(data as { id: string; name: string; form_code?: string | null });
      supabase.from('template_fields').select('*').eq('template_id', (data as { id: string }).id).order('order_index').then(({ data: f }) => setFields((f as Field[]) ?? []));
    });
  }, [code]);

  function set(k: string, v: unknown) {
    const next = { ...values, [k]: v };
    setValues(next); saveDraft(code, next);
    if (errs[k]) setErrs({ ...errs, [k]: '' });
  }

  function captureGeo() {
    setGeoErr('');
    if (!navigator.geolocation) { setGeoErr('Browser tidak dukung GPS'); return; }
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const g = { lat: Math.round(p.coords.latitude * 1e6) / 1e6, lng: Math.round(p.coords.longitude * 1e6) / 1e6, ts: new Date().toISOString() };
        setGeo(g);
        const next = { ...values, _geo: g };
        setValues(next); saveDraft(code, next);
      },
      (err) => setGeoErr(err.message || 'Gagal ambil lokasi'),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function validate() {
    const e: Record<string, string> = {};
    for (const f of fields) {
      const v = values[f.field_key];
      const empty = v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !(v as { url?: string }).url && !(v as { pendingBase64?: string }).pendingBase64);
      if (f.is_required && empty) e[f.field_key] = 'Wajib diisi';
      if (f.field_type === 'number' && v !== '' && v != null) {
        const n = Number(v);
        const min = (f.validation_json as { min?: number } | null)?.min;
        if (min !== undefined && n < min) e[f.field_key] = 'Minimal ' + min;
      }
      if ((f.validation_json as { custom?: string } | null)?.custom === 'afkir_lte_qty') {
        if (Number(values.afkir || 0) > Number(values.qty || 0)) e.afkir = 'Afkir tidak boleh melebihi qty';
      }
    }
    if (code === 'muat' && values.keterangan && values.keterangan !== 'CUKUP' && !String(values.abnormal || '').trim()) e.abnormal = 'Uraian abnormal wajib diisi';
    return e;
  }

  async function submit(asDraft: boolean) {
    setMsg(''); setErrs({});
    if (!asDraft) {
      const e = validate();
      if (Object.keys(e).length) { setErrs(e); setMsg('Periksa isian yang ditandai merah.'); return; }
    }
    setBusy(true);
    try {
      const action = asDraft ? 'reports.draft' : 'reports.submit';
      const row = await callGas<{ no: string }>(action, {
        templateCode: code, payload: values, clientSubmissionId: cid, tgl: (values.tanggal as string) || new Date().toISOString().slice(0, 10)
      }, token ?? undefined);
      if (!asDraft) clearDraft(code);
      setMsg((asDraft ? 'Draft tersimpan: ' : 'Terkirim: ') + row.no);
      if (!asDraft) setTimeout(() => nav('/pic'), 1200);
    } catch (x) { setMsg((x as Error).message); }
    finally { setBusy(false); }
  }

  const sections = Array.from(new Set(fields.map((f) => f.section || 'Umum')));

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f0f4f2', paddingBottom: 100 }}>
      <header style={{ padding: '18px 18px 10px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 40, height: 40, borderRadius: 20, border: 0, background: '#fff', color: '#0f1e18', fontSize: 18, cursor: 'pointer' }}>←</button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 20, color: '#0f1e18' }}>{template?.name || code}</h1>
          {template?.form_code && <div style={{ fontSize: 12, color: '#6b7a74' }}>{template.form_code}</div>}
        </div>
      </header>
      <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {sections.map((s) => (
          <div key={s} style={{ background: '#fff', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 13, color: '#6b7a74', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s}</h2>
            {fields.filter((f) => (f.section || 'Umum') === s).map((f) => (
              <label key={f.field_key} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: '#0f1e18' }}>
                <span>{f.label}{f.is_required && <span style={{ color: '#c43d42' }}> *</span>}</span>
                <FieldInput field={f} value={values[f.field_key]} onChange={(v) => set(f.field_key, v)} />
                {errs[f.field_key] && <span style={{ color: '#a8292f', fontSize: 12, padding: 6, background: '#fdd4d6', borderRadius: 6 }}>⚠ {errs[f.field_key]}</span>}
              </label>
            ))}
          </div>
        ))}
        <div style={{ background: '#fff', borderRadius: 18, padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1e18' }}>📍 Lokasi GPS <span style={{ color: '#6b7a74', fontWeight: 400 }}>(opsional)</span></div>
              <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 4 }}>{geo ? geo.lat.toFixed(5) + ', ' + geo.lng.toFixed(5) + ' · ' + new Date(geo.ts).toLocaleTimeString('id-ID') : 'Belum di-capture'}</div>
              {geoErr && <div style={{ color: '#a8292f', fontSize: 11, marginTop: 2 }}>{geoErr}</div>}
            </div>
            <button type="button" onClick={captureGeo} style={{ padding: '10px 16px', border: 0, background: geo ? '#d4f0e3' : '#0d8a60', color: geo ? '#0d8a60' : '#fff', borderRadius: 12, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>{geo ? '🔄 Update' : '📍 Capture'}</button>
          </div>
        </div>
        {msg && <div style={{ background: '#0d3a2f', color: '#fff', borderRadius: 14, padding: 14, fontSize: 14, textAlign: 'center' }}>{msg}</div>}
        <div style={{ fontSize: 11, color: '#6b7a74', textAlign: 'center' }}>Isian tersimpan otomatis di HP ini.</div>
      </div>
      <div style={{ position: 'sticky', bottom: 0, background: '#f0f4f2', padding: '12px 18px 16px', display: 'flex', gap: 8, boxShadow: '0 -4px 12px rgba(0,0,0,.04)' }}>
        <button type="button" onClick={() => { clearDraft(code); setValues({}); setErrs({}); setMsg(''); }} style={{ minHeight: 48, padding: '0 14px', border: '1px solid #e5ebe8', borderRadius: 14, background: '#fff', fontWeight: 600, color: '#6b7a74', cursor: 'pointer' }}>Reset</button>
        <button type="button" onClick={() => submit(true)} disabled={busy} style={{ minHeight: 48, padding: '0 14px', border: '1px solid #e5ebe8', borderRadius: 14, background: '#fff', fontWeight: 600, color: '#0d8a60', cursor: 'pointer' }}>Draft</button>
        <button type="button" onClick={() => submit(false)} disabled={busy} style={{ flex: 1, minHeight: 48, border: 0, borderRadius: 14, background: busy ? '#9db5c7' : '#0d8a60', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer' }}>{busy ? 'Memproses...' : '✓ Kirim Laporan'}</button>
      </div>
    </div>
  );
}
