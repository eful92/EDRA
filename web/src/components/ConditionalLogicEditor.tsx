// Conditional Logic Editor — if field X satisfies condition, show/hide/require field Y
// Disimpan di template.rules_json (sudah ada infrastructure Rule engine)
// Action baru: 'show' dan 'hide' selain 'error', 'warn', 'require'

import { useState } from 'react';
import type { Rule } from '../lib/rules';

type Field = { field_key: string; label: string; field_type: string };

const OPERATORS = [
  { op: '==', label: 'sama dengan', hint: 'Teks dalam quote: "YA"' },
  { op: '!=', label: 'tidak sama dengan', hint: 'Teks dalam quote: "TIDAK"' },
  { op: '>',  label: 'lebih besar dari', hint: 'Angka: 10' },
  { op: '<',  label: 'lebih kecil dari', hint: 'Angka: 10' },
  { op: '>=', label: 'lebih besar sama dengan', hint: 'Angka: 10' },
  { op: '<=', label: 'lebih kecil sama dengan', hint: 'Angka: 10' },
];

const ACTIONS = [
  { k: 'show',    label: 'Tampilkan', desc: 'Field target muncul', color: '#16a34a', icon: '👁' },
  { k: 'hide',    label: 'Sembunyikan', desc: 'Field target disembunyikan', color: '#6b7280', icon: '🙈' },
  { k: 'require', label: 'Wajibkan', desc: 'Field target jadi wajib', color: '#f59e0b', icon: '⚡' },
  { k: 'warn',    label: 'Peringatan', desc: 'Tampilkan notif saat submit', color: '#ea580c', icon: '⚠' },
  { k: 'error',   label: 'Blok submit', desc: 'Error — tidak bisa submit', color: '#dc2626', icon: '❌' },
];

export default function ConditionalLogicEditor({
  rules, fields, onChange, onClose,
}: {
  rules: Rule[];
  fields: Field[];
  onChange: (rules: Rule[]) => void;
  onClose: () => void;
}) {
  const [localRules, setLocalRules] = useState<Rule[]>(rules);

  function updRule(i: number, patch: Partial<Rule>) {
    const next = localRules.map((r, j) => j === i ? { ...r, ...patch } : r);
    setLocalRules(next);
  }
  function updThen(i: number, patch: Partial<Rule['then']>) {
    const next = localRules.map((r, j) => j === i ? { ...r, then: { ...r.then, ...patch } } : r);
    setLocalRules(next);
  }
  function addRule() {
    const defaultField = fields[0]?.field_key || 'field_1';
    setLocalRules([...localRules, { when: defaultField + ' == "YA"', then: { action: 'show', field: fields[1]?.field_key || '', message: '' } }]);
  }
  function removeRule(i: number) {
    setLocalRules(localRules.filter((_, j) => j !== i));
  }

  // Simple parser untuk UI (field op value)
  function parseWhen(when: string): { field: string; op: string; value: string } {
    const m = when.match(/^(\S+)\s*(==|!=|>=|<=|>|<)\s*(.+)$/);
    if (!m) return { field: '', op: '==', value: '' };
    return { field: m[1], op: m[2], value: m[3].trim().replace(/^["']|["']$/g, '') };
  }
  function buildWhen(field: string, op: string, value: string): string {
    const needsQuote = isNaN(Number(value)) && value !== 'true' && value !== 'false';
    return field + ' ' + op + ' ' + (needsQuote ? '"' + value + '"' : value);
  }

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16, backdropFilter: 'blur(3px)' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 780, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)', letterSpacing: '-0.2px' }}>Logic &amp; Rules</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>{localRules.length} rule aktif · kondisional visibility, validasi lintas-field, warning</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, border: 'none', background: 'var(--gray-100)', borderRadius: 8, cursor: 'pointer', fontSize: 18 }}>×</button>
        </div>

        <div style={{ padding: 20, overflow: 'auto', flex: 1 }}>
          {localRules.length === 0 && (
            <div style={{ padding: '40px 20px', textAlign: 'center', border: '1.5px dashed var(--gray-300)', borderRadius: 12, background: 'var(--gray-50)' }}>
              <div style={{ fontSize: 36, marginBottom: 10 }}>🔗</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 4 }}>Belum ada logic</div>
              <div style={{ fontSize: 12, color: 'var(--gray-500)', marginBottom: 16, maxWidth: 400, marginLeft: 'auto', marginRight: 'auto' }}>
                Contoh: <b>KALAU</b> "Keterangan" = "LEBIH" <b>MAKA</b> wajibkan field "Uraian Abnormal"
              </div>
              <button type="button" onClick={addRule} style={{ height: 36, padding: '0 16px', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>+ Tambah Rule Pertama</button>
            </div>
          )}

          {localRules.map((r, i) => {
            const { field: whenField, op, value } = parseWhen(r.when);
            const action = ACTIONS.find((a) => a.k === r.then.action) || ACTIONS[0];
            return (
              <div key={i} style={{ border: '1.5px solid #e9d5ff', background: 'linear-gradient(180deg, #faf5ff, #fff)', borderRadius: 11, padding: 14, marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: '#7e22ce', letterSpacing: 1.5 }}>RULE #{i + 1}</div>
                  <button type="button" onClick={() => removeRule(i)} style={{ padding: '4px 8px', background: 'transparent', border: 0, color: 'var(--danger)', cursor: 'pointer', fontSize: 11 }}>Hapus</button>
                </div>

                {/* IF — Condition */}
                <div style={{ display: 'grid', gridTemplateColumns: '50px 1fr 90px 1fr', gap: 8, alignItems: 'center', marginBottom: 10 }}>
                  <span style={{ background: '#8b5cf6', color: '#fff', padding: '4px 0', borderRadius: 6, fontSize: 10, fontWeight: 700, textAlign: 'center' }}>JIKA</span>
                  <select value={whenField} onChange={(e) => updRule(i, { when: buildWhen(e.target.value, op, value) })} style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, background: '#fff' }}>
                    <option value="">(pilih field)</option>
                    {fields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
                  </select>
                  <select value={op} onChange={(e) => updRule(i, { when: buildWhen(whenField, e.target.value, value) })} style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 6px', fontSize: 11, background: '#fff' }}>
                    {OPERATORS.map((o) => <option key={o.op} value={o.op} title={o.hint}>{o.op}</option>)}
                  </select>
                  <input value={value} onChange={(e) => updRule(i, { when: buildWhen(whenField, op, e.target.value) })} placeholder="nilai (angka atau teks)" style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, background: '#fff' }} />
                </div>

                {/* THEN — Action */}
                <div style={{ display: 'grid', gridTemplateColumns: '50px 150px 1fr', gap: 8, alignItems: 'center' }}>
                  <span style={{ background: 'var(--success)', color: '#fff', padding: '4px 0', borderRadius: 6, fontSize: 10, fontWeight: 700, textAlign: 'center' }}>MAKA</span>
                  <select value={r.then.action} onChange={(e) => updThen(i, { action: e.target.value as Rule['then']['action'] })} style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 8px', fontSize: 11, background: '#fff' }}>
                    {ACTIONS.map((a) => <option key={a.k} value={a.k}>{a.icon} {a.label}</option>)}
                  </select>
                  {(r.then.action === 'show' || r.then.action === 'hide' || r.then.action === 'require') ? (
                    <select value={r.then.field || ''} onChange={(e) => updThen(i, { field: e.target.value })} style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, background: '#fff' }}>
                      <option value="">(pilih field target)</option>
                      {fields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label}</option>)}
                    </select>
                  ) : (
                    <input value={r.then.message || ''} onChange={(e) => updThen(i, { message: e.target.value })} placeholder="Pesan untuk PIC" style={{ height: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, background: '#fff' }} />
                  )}
                </div>

                {/* Preview */}
                <div style={{ marginTop: 10, padding: 10, background: 'rgba(139,92,246,.07)', borderRadius: 7, fontSize: 11, color: 'var(--gray-700)', lineHeight: 1.55 }}>
                  <b style={{ color: action.color }}>{action.icon} {action.label}:</b> saat <code style={{ background: '#fff', padding: '1px 5px', borderRadius: 3 }}>{whenField || '?'}</code> {op} <code style={{ background: '#fff', padding: '1px 5px', borderRadius: 3 }}>{value || '?'}</code>
                  {r.then.field && <> → field <code style={{ background: '#fff', padding: '1px 5px', borderRadius: 3 }}>{r.then.field}</code></>}
                </div>
              </div>
            );
          })}

          {localRules.length > 0 && (
            <button type="button" onClick={addRule} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', minHeight: 42, border: '1.5px dashed #c4b5fd', background: '#faf5ff', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#7e22ce' }}>+ Tambah Rule</button>
          )}
        </div>

        <div style={{ padding: 14, borderTop: '1px solid var(--gray-200)', display: 'flex', gap: 8, justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)' }}>💡 Rules berjalan saat PIC submit laporan</div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={onClose} style={{ padding: '8px 16px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
            <button type="button" onClick={() => { onChange(localRules); onClose(); }} style={{ padding: '8px 20px', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', border: 0, borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>Simpan {localRules.length} Rule</button>
          </div>
        </div>
      </div>
    </div>
  );
}
