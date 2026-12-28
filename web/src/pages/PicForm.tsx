import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { callGas, clientSubmissionId } from '../lib/gas';
import { useAuth } from '../lib/auth';
import { loadDraft, saveDraft, clearDraft } from '../lib/draft';
import FieldInput, { type Field } from '../components/FieldInput';
import { Icon } from '../components/Icon';
import { type Rule, runRules, getHiddenFields } from '../lib/rules';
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
    // Critical: hitung hidden fields saat validate — skip biar tidak error di field yg disembunyikan rule
    const hidden = template?.rules_json ? getHiddenFields(template.rules_json, values) : new Set<string>();
    for (const f of fields) {
      if (hidden.has(f.field_key)) continue;  // skip field yang hidden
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
  // Runtime conditional logic: field yang harus disembunyikan berdasarkan values sekarang
  const hiddenFields = template?.rules_json ? getHiddenFields(template.rules_json, values) : new Set<string>();

  return (
    <div className="pic-form" style={{ maxWidth: 560, margin: '0 auto', minHeight: '100vh', background: '#f3f5ea', paddingBottom: 100 }}>
      <header style={{ padding: '14px 18px 14px', display: 'flex', gap: 10, alignItems: 'center' }}>
        <button type="button" onClick={() => nav('/pic')} className="edra-icon-btn" style={{ width: 40, height: 40, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-700)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-xs)' }}>
          <Icon.ChevronLeft size={18} />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ margin: 0, fontSize: 18, color: 'var(--gray-900)', fontWeight: 600, letterSpacing: -0.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{template?.name || code}</h1>
          {template?.form_code && <div style={{ fontSize: 10, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{template.form_code}</div>}
        </div>
      </header>
      <div style={{ padding: '4px 16px 0', display: 'flex', flexDirection: 'column', gap: 12 }}>
        {sections.map((s) => (
          <div key={s} style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 16, display: 'flex', flexDirection: 'column', gap: 14, boxShadow: 'var(--shadow-xs)' }}>
            <h2 style={{ margin: 0, fontSize: 11, color: 'var(--warm-text)', textTransform: 'uppercase', letterSpacing: 0.6, fontWeight: 600 }}>{s}</h2>
            {fields.filter((f) => (f.section || 'Umum') === s && !hiddenFields.has(f.field_key)).map((f) => (
              <label key={f.field_key} style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: 12, fontWeight: 500, color: 'var(--gray-800)' }}>
                <span>{f.label}{f.is_required && <span style={{ color: 'var(--danger)' }}> *</span>}</span>
                <FieldInput field={f} value={values[f.field_key]} onChange={(v) => set(f.field_key, v)} allValues={values} />
                {errs[f.field_key] && <span style={{ color: 'var(--danger)', fontSize: 11, padding: 6, background: 'var(--danger-soft)', borderRadius: 'var(--r-sm)', display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon.Alert size={11} color="currentColor" /> {errs[f.field_key]}</span>}
              </label>
            ))}
          </div>
        ))}
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--r-mobile)', padding: 14, boxShadow: 'var(--shadow-xs)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
              <div style={{ width: 44, height: 44, borderRadius: 'var(--r-mobile-sm)', background: geo ? 'var(--success-soft)' : 'var(--warm-soft)', color: geo ? 'var(--success)' : 'var(--warm-text)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon.MapPin size={20} color="currentColor" />
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>Lokasi GPS <span style={{ color: 'var(--gray-400)', fontWeight: 400, fontSize: 10 }}>(opsional)</span></div>
                <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>{geo ? geo.lat.toFixed(5) + ', ' + geo.lng.toFixed(5) : 'Belum di-capture'}</div>
                {geoErr && <div style={{ color: 'var(--danger)', fontSize: 10, marginTop: 2 }}>{geoErr}</div>}
              </div>
            </div>
            <button type="button" onClick={captureGeo} style={{ height: 36, padding: '0 14px', fontSize: 12, fontWeight: 500, border: 0, borderRadius: 999, background: 'var(--warm-soft)', color: 'var(--warm-text)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              {geo ? <><Icon.Refresh size={12} /> Update</> : <><Icon.MapPin size={12} /> Capture</>}
            </button>
          </div>
        </div>
        {msg && <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'var(--success-soft)', color: 'var(--success)', borderRadius: 'var(--r-md)', padding: 12, fontSize: 13, fontWeight: 500, border: '1px solid rgba(16,185,129,.2)' }}><Icon.Check size={18} color="currentColor" />{msg}</div>}
        <div style={{ fontSize: 11, color: 'var(--gray-500)', textAlign: 'center', display: 'inline-flex', alignItems: 'center', gap: 4, justifyContent: 'center' }}><Icon.Save size={10} color="currentColor" /> Isian tersimpan otomatis di HP ini</div>
      </div>
      <div style={{ position: 'sticky', bottom: 0, background: 'rgba(243,245,234,.95)', backdropFilter: 'blur(12px)', padding: '12px 16px 16px', display: 'flex', gap: 8 }}>
        <button type="button" onClick={() => { clearDraft(code); setValues({}); setErrs({}); setMsg(''); }} style={{ minHeight: 50, width: 50, borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-700)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-xs)' }} title="Reset"><Icon.Refresh size={16} /></button>
        <button type="button" onClick={() => submit(true)} disabled={busy} style={{ minHeight: 50, padding: '0 20px', borderRadius: 999, border: 0, background: 'var(--surface)', color: 'var(--gray-900)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 500, fontSize: 13, boxShadow: 'var(--shadow-xs)' }}><Icon.Save size={14} color="currentColor" /> Draft</button>
        <button type="button" onClick={() => submit(false)} disabled={busy} style={{ flex: 1, minHeight: 50, borderRadius: 999, border: 0, background: busy ? 'var(--gray-400)' : 'var(--warm)', color: '#fff', cursor: busy ? 'default' : 'pointer', fontWeight: 600, fontSize: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8, boxShadow: busy ? 'none' : '0 6px 20px rgba(245,166,35,.4)' }}>{busy ? 'Mengirim...' : <><Icon.Send size={16} color="#fff" /> Kirim Laporan</>}</button>
      </div>
    </div>
  );
}
