import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas, clientSubmissionId } from '../lib/gas';
import { useAuth } from '../lib/auth';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import FieldInput, { type Field } from '../components/FieldInput';
import { Icon } from '../components/Icon';
import { type Rule, runRules } from '../lib/rules';
import { enqueue, registerHandler } from '../lib/outbox';
import { toast } from '../lib/toast';

// Register handler untuk retry drain — call GAS submit dengan payload yang sama
registerHandler('report:submit', async (payload) => {
  const { action, body, token } = payload as { action: string; body: Record<string, unknown>; token?: string };
  await callGas(action, body, token);
});

export default function PicForm() {
  const { code = '' } = useParams();
  const { token } = useAuth();
  const nav = useNavigate();
  const [template, setTemplate] = useState<{ id: string; name: string; form_code?: string | null; rules_json?: Rule[] } | null>(null);
  const [fields, setFields] = useState<Field[]>([]);
  const [values, setValues] = useState<Record<string, unknown>>(() => loadDraft<Record<string, unknown>>(code) ?? {});
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number; ts: string } | null>(() => (loadDraft<Record<string, unknown>>(code) as { _geo?: { lat: number; lng: number; ts: string } })?._geo ?? null);
  const [geoErr, setGeoErr] = useState('');
  const cid = useMemo(() => clientSubmissionId(), []);

  useEffect(() => {
    supabase.from('report_templates').select('id,name,form_code,rules_json').eq('code', code).single().then(({ data }) => {
      if (!data) return;
      setTemplate(data as { id: string; name: string; form_code?: string | null; rules_json?: Rule[] });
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
    // JSON Rules Engine — data-driven validations (menambah hardcoded di atas, tidak menggantikan)
    const rules = template?.rules_json;
    if (rules && rules.length) {
      const results = runRules(rules, values);
      for (const r of results) {
        if (r.level === 'error' && !e[r.field]) e[r.field] = r.message;
      }
    }
    return e;
  }

  async function submit(asDraft: boolean) {
    setMsg(''); setErrs({});
    if (!asDraft) {
      const e = validate();
      if (Object.keys(e).length) { setErrs(e); setMsg('Periksa isian yang ditandai merah.'); return; }
    }
    setBusy(true);
    const action = asDraft ? 'reports.draft' : 'reports.submit';
    const body = {
      templateCode: code, payload: values, clientSubmissionId: cid, tgl: (values.tanggal as string) || new Date().toISOString().slice(0, 10)
    };
    try {
      // Offline-aware: kalau browser tahu offline, langsung enqueue tanpa coba network
      if (!navigator.onLine) throw new Error('offline');
      const row = await callGas<{ no: string }>(action, body, token ?? undefined);
      if (!asDraft) clearDraft(code);
      setMsg((asDraft ? 'Draft tersimpan: ' : 'Terkirim: ') + row.no);
      toast.success((asDraft ? 'Draft tersimpan: ' : 'Terkirim: ') + row.no);
      if (!asDraft) setTimeout(() => nav('/pic'), 1200);
    } catch (x) {
      const err = (x as Error).message;
      // Kalau submit (bukan draft) gagal karena offline/network → enqueue ke outbox
      if (!asDraft && (err === 'offline' || /network|fetch|failed|timeout/i.test(err))) {
        try {
          await enqueue('report:submit', { action, body, token: token ?? undefined });
          clearDraft(code);  // dipindah ke outbox, bukan draft lagi
          toast.warning('Tidak ada sinyal — laporan disimpan di antrean. Akan auto-kirim saat online.', 6000);
          setMsg('Masuk antrean outbox');
          setTimeout(() => nav('/pic'), 1500);
        } catch (qe) {
          setMsg('Gagal simpan ke antrean: ' + (qe as Error).message);
          toast.error('Gagal simpan ke antrean: ' + (qe as Error).message);
        }
      } else {
        setMsg(err);
        toast.error(err);
      }
    }
    finally { setBusy(false); }
  }

  const sections = Array.from(new Set(fields.map((f) => f.section || 'Umum')));

  return (
    <div style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f8faf9', paddingBottom: 100 }}>
      <header style={{ padding: '22px 20px 14px', display: 'flex', gap: 12, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} style={{ width: 44, height: 44, borderRadius: 14, border: 0, background: '#fff', color: '#0f1e18', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <Icon.ChevronLeft size={20} />
        </button>
        <div style={{ flex: 1 }}>
          <h1 style={{ margin: 0, fontSize: 20, color: '#0f1e18', fontWeight: 700, letterSpacing: -0.2 }}>{template?.name || code}</h1>
          {template?.form_code && <div style={{ fontSize: 12, color: '#6b7a74', marginTop: 2 }}>{template.form_code}</div>}
        </div>
      </header>
      <div style={{ padding: '0 18px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {sections.map((s) => (
          <div key={s} style={{ background: '#fff', borderRadius: 18, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 13, color: '#6b7a74', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s}</h2>
            {fields.filter((f) => (f.section || 'Umum') === s).map((f) => (
              <label key={f.field_key} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: '#0f1e18' }}>
                <span>{f.label}{f.is_required && <span style={{ color: '#c43d42' }}> *</span>}</span>
                <FieldInput field={f} value={values[f.field_key]} onChange={(v) => set(f.field_key, v)} allValues={values} />
                {errs[f.field_key] && <span style={{ color: '#a8292f', fontSize: 12, padding: 6, background: '#fdd4d6', borderRadius: 6 }}>⚠ {errs[f.field_key]}</span>}
              </label>
            ))}
          </div>
        ))}
        <div style={{ background: '#fff', borderRadius: 20, padding: 16, boxShadow: '0 2px 8px rgba(0,0,0,.04)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 14, background: geo ? '#d1fae5' : '#f3f4f6', color: geo ? '#047857' : '#6b7a74', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon.MapPin size={22} color={geo ? '#047857' : '#6b7a74'} />
              </div>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700, color: '#0f1e18' }}>Lokasi GPS <span style={{ color: '#9ca3af', fontWeight: 400, fontSize: 11 }}>(opsional)</span></div>
                <div style={{ fontSize: 11, color: '#6b7a74', marginTop: 2 }}>{geo ? geo.lat.toFixed(5) + ', ' + geo.lng.toFixed(5) : 'Belum di-capture'}</div>
                {geoErr && <div style={{ color: '#b91c1c', fontSize: 11, marginTop: 2 }}>{geoErr}</div>}
              </div>
            </div>
            <button type="button" onClick={captureGeo} style={{ padding: '10px 16px', border: 0, background: geo ? '#d1fae5' : '#0d8a60', color: geo ? '#047857' : '#fff', borderRadius: 12, fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
              {geo ? <><Icon.Refresh size={14} color="#047857" /> Update</> : <><Icon.MapPin size={14} color="#fff" /> Capture</>}
            </button>
          </div>
        </div>
        {msg && <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'linear-gradient(135deg,#0d3a2f,#0d8a60)', color: '#fff', borderRadius: 16, padding: 16, fontSize: 14, fontWeight: 600 }}><Icon.Check size={22} color="#fff" />{msg}</div>}
        <div style={{ fontSize: 11, color: '#9ca3af', textAlign: 'center' }}>💾 Isian tersimpan otomatis di HP ini</div>
      </div>
      <div style={{ position: 'sticky', bottom: 0, background: 'rgba(248,250,249,.95)', backdropFilter: 'blur(12px)', padding: '14px 20px 18px', display: 'flex', gap: 8, borderTop: '1px solid rgba(0,0,0,.05)' }}>
        <button type="button" onClick={() => { clearDraft(code); setValues({}); setErrs({}); setMsg(''); }} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 52, padding: '0 16px', border: 0, borderRadius: 14, background: '#f3f4f6', fontWeight: 600, color: '#6b7a74', cursor: 'pointer' }}><Icon.Refresh size={16} color="#6b7a74" /></button>
        <button type="button" onClick={() => submit(true)} disabled={busy} style={{ display: 'flex', alignItems: 'center', gap: 6, minHeight: 52, padding: '0 16px', borderRadius: 14, background: '#fff', fontWeight: 600, color: '#0d8a60', cursor: 'pointer', border: '1.5px solid #d1fae5' }}><Icon.Save size={16} color="#0d8a60" /> Draft</button>
        <button type="button" onClick={() => submit(false)} disabled={busy} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, border: 0, borderRadius: 14, background: busy ? '#9db5c7' : 'linear-gradient(135deg,#0d8a60,#12b981)', color: '#fff', fontWeight: 700, fontSize: 15, cursor: busy ? 'default' : 'pointer', boxShadow: busy ? 'none' : '0 6px 18px rgba(13,138,96,.3)' }}>{busy ? 'Memproses...' : <><Icon.Send size={18} color="#fff" /> Kirim Laporan</>}</button>
      </div>
    </div>
  );
}
