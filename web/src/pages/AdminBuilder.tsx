import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { extractSheetsIdFromUrl, fetchSheetsOptions } from '../lib/gsheets';
import { callGas } from '../lib/gas';
import { type Rule, runRules } from '../lib/rules';
import Shell from '../components/Shell';
import FieldInput, { type Field as PicField } from '../components/FieldInput';
import { IconPicker, getIconComp } from '../components/IconPicker';
import MasterSourcePicker from '../components/MasterSourcePicker';
import FieldTypePicker from '../components/FieldTypePicker';
import ConditionalLogicEditor from '../components/ConditionalLogicEditor';
import TemplateLibrary from '../components/TemplateLibrary';
import PresenceIndicator from '../components/PresenceIndicator';
import VersionDiffViewer from '../components/VersionDiffViewer';
import { toast } from '../lib/toast';
import { invalidate } from '../lib/qcache';

type T = { id: string; code: string; name: string; group_name: string | null; current_version: number; is_active: boolean; tone: string | null; icon: string | null; rules_json?: Rule[] };
type OJ = { source?: string; options?: string[] } | null;
type VJ = { min?: number; max?: number; custom?: string; formula?: string } | null;
type F = { id?: string; template_id?: string; field_key: string; label: string; field_type: string; is_required: boolean; order_index: number; section: string | null; options_json: OJ; validation_json: VJ; dashboard_widget?: string | null };
type G = { id: string; code: string; name: string };

// Field types: dipilih via FieldTypePicker modal. List dulu ada di const 'types', sekarang di FieldTypePicker.
const tones = ['blue','green','orange','purple','amber','red'];
const masterCats = ['ekspedisi','plant','kendaraan','keterangan','severity','lokasi_penyok','kategori_cuci','kotor','hasil_cuci','ot_kategori','checker'];

const typeMeta: Record<string, { icon: string; label: string }> = {
  text:      { icon: 'Tt', label: 'Jawaban singkat' },
  textarea:  { icon: '¶',  label: 'Paragraf' },
  number:    { icon: '#',  label: 'Angka' },
  date:      { icon: '📅', label: 'Tanggal' },
  time:      { icon: '🕐', label: 'Waktu' },
  month:     { icon: '📆', label: 'Bulan' },
  select:    { icon: '▼',  label: 'Dropdown' },
  radio:     { icon: '○',  label: 'Pilihan ganda' },
  checkbox:  { icon: '☐',  label: 'Kotak centang' },
  photo:     { icon: '📷', label: 'Unggah foto' },
  signature: { icon: '✍',  label: 'Tanda tangan' }
};
const toneColors: Record<string, string> = { blue: 'var(--accent)', green: 'var(--success)', orange: 'var(--warning)', purple: '#9334e6', amber: 'var(--warning)', red: 'var(--danger)' };

type MasterOpt = { value: string; label: string; category: string };
type MasterItem = { kode: string; nama: string };

export default function AdminBuilder() {
  const [tpls, setTpls] = useState<T[]>([]);
  const [groups, setGroups] = useState<G[]>([]);
  const [sel, setSel] = useState<T | null>(null);
  const [fields, setFields] = useState<F[]>([]);
  const [msg, setMsg] = useState('');
  const [preview, setPreview] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [draft, setDraft] = useState<{ code: string; name: string; group_name: string; tone: string; icon: string }>({ code: '', name: '', group_name: 'LAPORAN', tone: 'blue', icon: 'list' });
  const [newErr, setNewErr] = useState('');
  const [importIdx, setImportIdx] = useState<number | null>(null);
  const [importText, setImportText] = useState('');
  const [importSaveMaster, setImportSaveMaster] = useState(false);
  const [importSaveCat, setImportSaveCat] = useState('ekspedisi');
  const [importMsg, setImportMsg] = useState('');
  const [masterPreview, setMasterPreview] = useState<{ src: string; items: string[] } | null>(null);
  const [showSchemaIO, setShowSchemaIO] = useState(false);
  const [schemaMsg, setSchemaMsg] = useState('');
  const [sheetsModal, setSheetsModal] = useState<number | null>(null);
  const [sheetsUrl, setSheetsUrl] = useState('');
  const [sheetsSheet, setSheetsSheet] = useState('Sheet1');
  const [sheetsCol, setSheetsCol] = useState('A');
  const [sheetsPreview, setSheetsPreview] = useState<string[]>([]);
  const [sheetsBusy, setSheetsBusy] = useState(false);
  const [sheetsErr, setSheetsErr] = useState('');
  const [activeIdx, setActiveIdx] = useState<number>(-1);
  const [previewValues, setPreviewValues] = useState<Record<string, unknown>>({});
  const [previewErrs, setPreviewErrs] = useState<Record<string, string>>({});
  const [previewDevice, setPreviewDevice] = useState<'mobile'|'tablet'|'desktop'>('mobile');
  const [rules, setRules] = useState<Rule[]>([]);
  const [showRules, setShowRules] = useState(false);
  const [masterPickerIdx, setMasterPickerIdx] = useState<number | null>(null);
  const [typePickerIdx, setTypePickerIdx] = useState<number | null>(null);
  const [showLogicEditor, setShowLogicEditor] = useState(false);
  const [showLibrary, setShowLibrary] = useState(false);
  const [showVersionDiff, setShowVersionDiff] = useState(false);
  // Phase 4: drag-drop + section collapse
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(new Set());

  function toggleSection(s: string) {
    const next = new Set(collapsedSections);
    if (next.has(s)) next.delete(s); else next.add(s);
    setCollapsedSections(next);
  }

  // Phase 4: AI-assisted field type suggestion (rule-based)
  function suggestFieldType(label: string): string | null {
    const l = label.toLowerCase();
    if (/foto|gambar|image|dokumentasi|bukti/.test(l)) return 'photo';
    if (/tanda tangan|signature|ttd/.test(l)) return 'signature';
    if (/tanggal|date|tgl|hari\b/.test(l)) return 'date';
    if (/jam|waktu|time/.test(l)) return 'time';
    if (/bulan|month/.test(l)) return 'month';
    if (/jumlah|qty|banyak|total|angka|berapa|nominal|harga|liter|kg|m3|batang|unit/.test(l)) return 'number';
    if (/catatan|keterangan tambahan|deskripsi|uraian|penjelasan|alasan|komentar/.test(l)) return 'textarea';
    if (/ya\/tidak|setuju|ok|pilih satu|kondisi/.test(l)) return 'radio';
    if (/ceklist|checklist|cek/.test(l)) return 'checkbox';
    if (/jenis|kategori|tipe|pilih|metode|cara|status/.test(l)) return 'select';
    return null;
  }

  function dropReorder(from: number, to: number) {
    if (from === to) return;
    const next = [...fields];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    // Inherit section dari neighbor saat cross-section drag
    const neighbor = next[to - 1] || next[to + 1];
    if (neighbor && (neighbor.section || 'Umum') !== (item.section || 'Umum')) {
      item.section = neighbor.section || 'Umum';
      next[to] = item;
    }
    setFields(next.map((f, i) => ({ ...f, order_index: i + 1 })));
    if (activeIdx === from) setActiveIdx(to);
  }

  async function load() {
    const [a, b] = await Promise.all([
      supabase.from('report_templates').select('*').order('name'),
      supabase.from('menu_groups').select('id,code,name').order('order_index')
    ]);
    setTpls((a.data as T[]) ?? []);
    setGroups((b.data as G[]) ?? []);
  }
  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!sel) { setFields([]); setRules([]); return; }
    supabase.from('template_fields').select('*').eq('template_id', sel.id).order('order_index').then(({ data }) => setFields((data as F[]) ?? []));
    setRules((sel.rules_json as Rule[]) || []);
    // Reset state yang spesifik per template biar tidak leak antar template
    setCollapsedSections(new Set());
    setDragIdx(null);
    setDragOverIdx(null);
    setMasterPickerIdx(null);
    setTypePickerIdx(null);
  }, [sel]);

  // Keyboard shortcuts — Ctrl+Shift+N (add field), Ctrl+D (duplicate), Delete (remove active), Ctrl+S (save)
  useEffect(() => {
    if (!sel) return;
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); addField(); toast.success('Pertanyaan ditambah (Ctrl+Shift+N)'); }
      else if (mod && e.key.toLowerCase() === 'd' && activeIdx >= 0 && !inField) {
        e.preventDefault();
        const f = fields[activeIdx]; if (!f) return;
        const dup: F = { ...f, id: undefined, field_key: f.field_key + '_copy', label: f.label + ' (salinan)', order_index: fields.length + 1 };
        setFields([...fields.slice(0, activeIdx + 1), dup, ...fields.slice(activeIdx + 1)]);
        setActiveIdx(activeIdx + 1); toast.success('Pertanyaan diduplikasi');
      }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); toast.success('Disimpan'); }
      else if (e.key === 'Escape' && activeIdx >= 0 && !inField) { setActiveIdx(-1); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && mod && activeIdx >= 0 && !inField) {
        e.preventDefault();
        if (confirm('Hapus pertanyaan ini?')) { setFields(fields.filter((_, j) => j !== activeIdx)); setActiveIdx(-1); }
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel, fields, activeIdx]);

  function updF(i: number, patch: Partial<F>) { setFields(fields.map((f, j) => j === i ? { ...f, ...patch } : f)); }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir; if (j < 0 || j >= fields.length) return;
    const next = [...fields]; [next[i], next[j]] = [next[j], next[i]]; setFields(next);
  }
  function addField() {
    const next = [...fields, { field_key: 'field_' + (fields.length + 1), label: 'Pertanyaan baru', field_type: 'text', is_required: false, order_index: fields.length + 1, section: 'Umum', options_json: null, validation_json: null }];
    setFields(next);
    setActiveIdx(next.length - 1);
  }
  function removeField(i: number) { if (!confirm('Hapus field ini?')) return; setFields(fields.filter((_, j) => j !== i)); }

  async function save() {
    if (!sel) return;
    for (const f of fields) {
      if (!/^[a-z0-9_]+$/.test(f.field_key)) { setMsg('❌ field_key harus huruf kecil/angka/underscore: ' + f.field_key); return; }
    }
    // Save rules to report_templates
    const { error: rErr } = await supabase.from('report_templates').update({ rules_json: rules }).eq('id', sel.id);
    if (rErr) { setMsg('❌ Rules: ' + rErr.message); return; }
    // Save fields
    await supabase.from('template_fields').delete().eq('template_id', sel.id);
    if (fields.length) {
      const insert = fields.map((f, i) => ({
        template_id: sel.id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required,
        order_index: i + 1, section: f.section || 'Umum', options_json: f.options_json, validation_json: f.validation_json,
        dashboard_widget: f.dashboard_widget ?? null
      }));
      const { error } = await supabase.from('template_fields').insert(insert);
      if (error) { setMsg('❌ ' + error.message); return; }
    }
    setMsg('✓ Tersimpan ' + fields.length + ' field' + (rules.length ? ' + ' + rules.length + ' rules' : '') + '. PIC langsung lihat perubahan di menu "' + (sel.group_name || 'Lainnya') + '" → ' + sel.name + '.');
  }

  function addRule() { setRules([...rules, { when: '', then: { action: 'error', message: '' } }]); }
  function updRule(i: number, patch: Partial<Rule>) { setRules(rules.map((r, j) => j === i ? { ...r, ...patch } : r)); }
  function updRuleThen(i: number, patch: Partial<Rule['then']>) { setRules(rules.map((r, j) => j === i ? { ...r, then: { ...r.then, ...patch } } : r)); }
  function removeRule(i: number) { if (!confirm('Hapus rule ini?')) return; setRules(rules.filter((_, j) => j !== i)); }

  async function activate() {
    if (!sel) return;
    if (fields.length === 0) { setMsg('❌ Belum ada field. Tambah minimal 1 field dulu sebelum publish.'); return; }
    const { data, error } = await supabase.rpc('activate_template', { p_template_code: sel.code, p_snapshot: { fields } });
    if (error) { setMsg('❌ ' + error.message); return; }
    const v = (data as { current_version: number } | null)?.current_version ?? '?';
    // Auto-create spreadsheet via GAS kalau belum ada — satu backend terintegrasi, zero config
    const { data: freshTpl } = await supabase.from('report_templates').select('spreadsheet_id,spreadsheet_url').eq('id', sel.id).single();
    let sheetMsg = '';
    if (!freshTpl?.spreadsheet_id) {
      try {
        const sess = await supabase.auth.getSession();
        await callGas<{ spreadsheet_url?: string; url?: string }>('activate_template', {
          code: sel.code,
          templateCode: sel.code,
          fieldKeys: fields.map((f) => f.field_key),
          snapshot: { fields }
        }, sess.data.session?.access_token);
        sheetMsg = ' + tab spreadsheet otomatis dibuat di master sheet';
      } catch (e) {
        const msg = (e as Error).message;
        if (msg && msg.includes('Script Properties')) {
          sheetMsg = ' ⚠ GAS versi lama — template tersimpan. Deploy Code.gs v7 di Apps Script untuk auto-create tab.';
        } else {
          sheetMsg = ' ⚠ Spreadsheet tab gagal dibuat: ' + msg;
        }
      }
    } else {
      sheetMsg = ' (spreadsheet lama tetap dipakai)';
    }
    // Invalidate sidebar cache supaya template baru/update tampil langsung di semua session
    invalidate('sidebar:*');
    setMsg('✓ PUBLISHED v' + v + sheetMsg + '. Form live di PIC Beranda → "' + (sel.group_name || 'Lainnya') + '".');
    load();
  }

  async function createTpl() {
    setNewErr('');
    const code = draft.code.trim();
    const name = draft.name.trim();
    if (!code || !/^[a-z0-9_]+$/.test(code)) { setNewErr('Kode wajib huruf kecil/angka/underscore (mis. inspeksi)'); return; }
    if (code.length < 3) { setNewErr('Kode minimal 3 karakter (mis. "muat", "penyok")'); return; }
    if (!name) { setNewErr('Nama wajib'); return; }
    if (name.length < 3) { setNewErr('Nama minimal 3 karakter — jangan singkatan tak jelas (contoh baik: "Audit Harian", "Serah Terima")'); return; }
    if (tpls.some((t) => t.code === code)) { setNewErr('Kode sudah dipakai'); return; }
    if (tpls.some((t) => t.name.trim().toLowerCase() === name.toLowerCase())) { setNewErr('Nama sudah dipakai template lain'); return; }
    const { data, error } = await supabase.from('report_templates').insert({ code, name, group_name: draft.group_name, tone: draft.tone, icon: draft.icon, is_active: true, current_version: 1 }).select().single();
    if (error) { setNewErr(error.message); return; }
    const newTpl = data as T;
    setShowNew(false); setDraft({ code: '', name: '', group_name: 'LAPORAN', tone: 'blue', icon: 'list' });
    await load();
    setSel(newTpl);
    setActiveIdx(-1);
    setMsg('✓ Template "' + newTpl.name + '" dibuat & LANGSUNG MUNCUL di menu PIC kategori "' + newTpl.group_name + '". Tambahkan field agar PIC bisa mulai isi.');
  }

  async function importFromLibrary(tpl: { code: string; name: string; group_name: string; tone: string; icon: string; fields: Array<{ field_key: string; label: string; field_type: string; is_required?: boolean; options?: string[]; section?: string }> }) {
    // Generate unique code kalau clash
    let code = tpl.code; let n = 1;
    while (tpls.some((t) => t.code === code)) { code = tpl.code + '_' + n; n++; }
    const { data: newT, error } = await supabase.from('report_templates').insert({ code, name: tpl.name + (n > 1 ? ' (' + n + ')' : ''), group_name: tpl.group_name, tone: tpl.tone, icon: tpl.icon, is_active: true, current_version: 1 }).select().single();
    if (error) { toast.error('Gagal import: ' + error.message); return; }
    const insertFields = tpl.fields.map((f, i) => ({
      template_id: (newT as T).id, field_key: f.field_key, label: f.label, field_type: f.field_type,
      is_required: f.is_required || false, order_index: i + 1, section: f.section || 'Umum',
      options_json: f.options ? { options: f.options } : null, validation_json: null
    }));
    if (insertFields.length) await supabase.from('template_fields').insert(insertFields);
    toast.success('✓ Template "' + tpl.name + '" di-import dengan ' + insertFields.length + ' field. Edit sesuai kebutuhan.');
    await load();
    setSel(newT as T);
    setActiveIdx(-1);
  }

  async function duplicateTpl() {
    if (!sel) return;
    const baseCode = sel.code + '_copy';
    let copyCode = baseCode, n = 1;
    while (tpls.some((t) => t.code === copyCode)) { copyCode = baseCode + n; n++; }
    const { data: newT, error } = await supabase.from('report_templates').insert({ code: copyCode, name: sel.name + ' (Copy)', group_name: sel.group_name, tone: sel.tone, icon: sel.icon, is_active: true, current_version: 1 }).select().single();
    if (error) { setMsg('❌ ' + error.message); return; }
    if (fields.length) {
      await supabase.from('template_fields').insert(fields.map((f, i) => ({ template_id: (newT as T).id, field_key: f.field_key, label: f.label, field_type: f.field_type, is_required: f.is_required, order_index: i + 1, section: f.section || 'Umum', options_json: f.options_json, validation_json: f.validation_json })));
    }
    await load(); setSel(newT as T); setMsg('✓ Diduplikasi sebagai ' + copyCode);
  }

  async function toggleActive() {
    if (!sel) return;
    await supabase.from('report_templates').update({ is_active: !sel.is_active }).eq('id', sel.id);
    setMsg('✓ Template ' + (sel.is_active ? 'dinonaktifkan' : 'diaktifkan')); load(); setSel({ ...sel, is_active: !sel.is_active });
  }

  async function deleteTpl() {
    if (!sel) return;
    if (!confirm('HAPUS template "' + sel.name + '" dan SEMUA laporannya? Aksi ini TIDAK bisa dibatalkan.\n\nKetik OK untuk lanjut.')) return;
    const { error } = await supabase.from('report_templates').delete().eq('id', sel.id);
    if (error) { setMsg('❌ ' + error.message + ' (Catatan: kalau ada laporan aktif, nonaktifkan saja template.)'); return; }
    setSel(null); setFields([]); setMsg('✓ Template dihapus'); load();
  }

  function parseOpts(text: string): string[] { return text.split(/\n|,|;|\t/).map((s) => s.trim().replace(/^"|"$/g, '')).filter(Boolean); }
  function optsText(f: F): string { return (f.options_json?.options || []).join('\n'); }

  async function previewMaster(src: string) {
    if (src === 'master_items') {
      const { data } = await supabase.from('master_items').select('kode,nama').eq('is_active', true).order('nama').limit(500);
      setMasterPreview({ src, items: ((data as MasterItem[]) ?? []).map((r) => r.kode + ' — ' + r.nama) });
    } else if (src.startsWith('master_options:')) {
      const cat = src.split(':')[1];
      const { data } = await supabase.from('master_options').select('value,label').eq('category', cat).eq('is_active', true).order('order_index').limit(500);
      setMasterPreview({ src, items: ((data as MasterOpt[]) ?? []).map((r) => r.label) });
    }
  }

  async function runImport() {
    if (importIdx == null) return;
    setImportMsg('');
    const opts = parseOpts(importText);
    if (!opts.length) { setImportMsg('❌ Tidak ada opsi terdeteksi. Pisahkan dengan baris baru, koma, titik koma, atau tab.'); return; }
    updF(importIdx, { options_json: { options: opts } });
    if (importSaveMaster) {
      const cat = importSaveCat;
      const { data: ex } = await supabase.from('master_options').select('label').eq('category', cat);
      const existing = new Set(((ex as { label: string }[]) ?? []).map((r) => r.label.toLowerCase()));
      const fresh = opts.filter((o) => !existing.has(o.toLowerCase()));
      if (fresh.length) {
        const start = (ex?.length ?? 0) + 1;
        await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: start + i, is_active: true })));
      }
      setImportMsg('✓ ' + opts.length + ' opsi diset. ' + fresh.length + ' juga ditambah ke Master: ' + cat + '.');
    } else {
      setImportMsg('✓ ' + opts.length + ' opsi diset.');
    }
    setTimeout(() => { setImportIdx(null); setImportText(''); setImportMsg(''); setImportSaveMaster(false); }, 1200);
  }

  async function saveOptsToMaster(opts: string[], cat: string) {
    const { data: ex } = await supabase.from('master_options').select('label').eq('category', cat);
    const existing = new Set(((ex as { label: string }[]) ?? []).map((r) => r.label.toLowerCase()));
    const fresh = opts.filter((o) => !existing.has(o.toLowerCase()));
    if (!fresh.length) { setMsg('ℹ Semua opsi sudah ada di Master: ' + cat); return; }
    const start = (ex?.length ?? 0) + 1;
    const { error } = await supabase.from('master_options').insert(fresh.map((label, i) => ({ category: cat, value: label.toUpperCase().replace(/[^A-Z0-9]+/g, '_').slice(0, 30), label, order_index: start + i, is_active: true })));
    setMsg(error ? '❌ ' + error.message : '✓ ' + fresh.length + ' opsi ditambah ke Master: ' + cat);
  }

  // === Template Schema CSV Export/Import ===
  async function exportSchemaCsv() {
    const { data: tdata } = await supabase.from('report_templates').select('id,code,name,group_name,tone').order('name');
    const tpls2 = (tdata as T[]) ?? [];
    const { data: fdata } = await supabase.from('template_fields').select('*').order('template_id, order_index');
    const flist = (fdata as (F & { template_id: string })[]) ?? [];
    const tMap = new Map(tpls2.map((t) => [t.id, t]));
    const header = ['template_code','template_name','group_name','tone','section','field_key','label','field_type','required','options_source','options_manual','validation_min','validation_max','order_index'];
    const lines = [header.join(',')];
    flist.forEach((f) => {
      const t = tMap.get(f.template_id); if (!t) return;
      const row = [
        t.code, t.name, t.group_name || '', t.tone || '',
        f.section || 'Umum', f.field_key, f.label, f.field_type,
        f.is_required ? 'true' : 'false',
        f.options_json?.source || '',
        (f.options_json?.options || []).join('|'),
        String((f.validation_json as { min?: number } | null)?.min ?? ''),
        String((f.validation_json as { max?: number } | null)?.max ?? ''),
        String(f.order_index)
      ];
      lines.push(row.map((v) => JSON.stringify(v)).join(','));
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'edra_template_schema_' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
    setSchemaMsg('✓ Export ' + flist.length + ' field dari ' + tpls2.length + ' template');
  }

  function parseCsvLine(line: string): string[] {
    const out: string[] = []; let cur = ''; let inQ = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') { inQ = !inQ; }
      else if (c === ',' && !inQ) { out.push(cur); cur = ''; }
      else cur += c;
    }
    out.push(cur);
    return out;
  }

  async function importSchemaCsv(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setSchemaMsg('');
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) { setSchemaMsg('❌ CSV kosong'); return; }
      const header = parseCsvLine(lines[0]).map((h) => h.trim());
      const rows = lines.slice(1).map((l) => {
        const cells = parseCsvLine(l);
        const o: Record<string, string> = {}; header.forEach((h, i) => { o[h] = (cells[i] || '').trim(); });
        return o;
      });

      const byTpl: Record<string, { meta: { code: string; name: string; group_name: string; tone: string }; fields: typeof rows }> = {};
      rows.forEach((r) => {
        const code = r.template_code; if (!code) return;
        if (!byTpl[code]) byTpl[code] = { meta: { code, name: r.template_name || code, group_name: r.group_name || 'LAPORAN', tone: r.tone || 'blue' }, fields: [] };
        byTpl[code].fields.push(r);
      });

      let tplCreated = 0, tplUpdated = 0, fieldTotal = 0, failed = 0;
      for (const code in byTpl) {
        const { meta, fields: frows } = byTpl[code];
        const ex = tpls.find((t) => t.code === code);
        let tid: string;
        if (ex) {
          await supabase.from('report_templates').update({ name: meta.name, group_name: meta.group_name, tone: meta.tone }).eq('id', ex.id);
          tid = ex.id; tplUpdated++;
        } else {
          const { data, error } = await supabase.from('report_templates').insert({ code: meta.code, name: meta.name, group_name: meta.group_name, tone: meta.tone, is_active: true, current_version: 1 }).select().single();
          if (error || !data) { failed++; continue; }
          tid = (data as T).id; tplCreated++;
        }
        await supabase.from('template_fields').delete().eq('template_id', tid);
        if (frows.length) {
          const insert = frows.map((r, i) => {
            const opts_source = r.options_source || '';
            const opts_manual = r.options_manual ? r.options_manual.split('|').map((s) => s.trim()).filter(Boolean) : [];
            const options_json = opts_source ? { source: opts_source } : opts_manual.length ? { options: opts_manual } : null;
            const min = r.validation_min !== '' && !isNaN(Number(r.validation_min)) ? Number(r.validation_min) : undefined;
            const max = r.validation_max !== '' && !isNaN(Number(r.validation_max)) ? Number(r.validation_max) : undefined;
            const validation_json = (min !== undefined || max !== undefined) ? { min, max } : null;
            return {
              template_id: tid, field_key: r.field_key, label: r.label, field_type: r.field_type || 'text',
              is_required: r.required === 'true' || r.required === 'TRUE' || r.required === '1',
              order_index: Number(r.order_index) || i + 1, section: r.section || 'Umum',
              options_json, validation_json
            };
          });
          const { error } = await supabase.from('template_fields').insert(insert);
          if (!error) fieldTotal += insert.length;
        }
      }
      setSchemaMsg('✓ Import selesai: ' + tplCreated + ' template baru, ' + tplUpdated + ' update, ' + fieldTotal + ' field' + (failed ? ', ' + failed + ' gagal' : ''));
      load();
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  // === Google Sheets option source ===
  function openSheetsPicker(i: number) {
    setSheetsModal(i);
    const cur = fields[i].options_json?.source || '';
    const m = cur.match(/^gsheets:([A-Za-z0-9_-]+)(?::([^:]+))?(?::([A-Z]+))?$/);
    if (m) {
      setSheetsUrl('https://docs.google.com/spreadsheets/d/' + m[1] + '/');
      setSheetsSheet(m[2] || 'Sheet1');
      setSheetsCol(m[3] || 'A');
    } else { setSheetsUrl(''); setSheetsSheet('Sheet1'); setSheetsCol('A'); }
    setSheetsPreview([]); setSheetsErr('');
  }

  async function testSheets() {
    setSheetsBusy(true); setSheetsErr(''); setSheetsPreview([]);
    const id = extractSheetsIdFromUrl(sheetsUrl); if (!id) { setSheetsErr('URL tidak valid. Harus URL Google Sheets'); setSheetsBusy(false); return; }
    const src = 'gsheets:' + id + ':' + sheetsSheet + ':' + sheetsCol;
    const items = await fetchSheetsOptions(src);
    if (!items.length) { setSheetsErr('Tidak ada data. Pastikan Sheets di-share "Anyone with link" dan ada data di kolom tersebut (header di baris 1).'); }
    setSheetsPreview(items.slice(0, 20));
    setSheetsBusy(false);
  }

  function saveSheetsSource() {
    if (sheetsModal == null) return;
    const id = extractSheetsIdFromUrl(sheetsUrl); if (!id) return;
    const src = 'gsheets:' + id + ':' + sheetsSheet + ':' + sheetsCol;
    updF(sheetsModal, { options_json: { source: src } });
    setSheetsModal(null);
  }

  function handleFileImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result);
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length > 1 && /[,;\t]/.test(lines[0])) {
        const firstCol = lines.slice(1).map((l) => l.split(/[,;\t]/)[0].trim().replace(/^"|"$/g, '')).filter(Boolean);
        setImportText(firstCol.join('\n'));
      } else {
        setImportText(text);
      }
    };
    reader.readAsText(file);
  }

  return (
    <Shell>
      {/* ENTERPRISE HEADER — hero with context */}
      <div style={{ padding: '24px 0 20px', borderBottom: '1px solid var(--gray-200)', marginBottom: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase', marginBottom: 6 }}>ADMIN · KONFIGURASI</div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: '-0.5px', color: 'var(--gray-900)' }}>Template &amp; Form</h1>
          <div style={{ fontSize: 13.5, color: 'var(--gray-500)', marginTop: 6, maxWidth: 680, lineHeight: 1.55 }}>
            Konfigurasi form dinamis gaya Google Forms. Setiap template otomatis sinkron ke spreadsheet dan dashboard. Dukung Master Data dual mode dan Google Sheets live-sync.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button type="button" onClick={() => setShowLibrary(true)} title="Pilih dari koleksi template siap pakai" style={{ height: 38, padding: '0 14px', border: '1px solid rgba(245,158,11,.3)', background: 'linear-gradient(180deg, #fffbeb, #fef3c7)', color: '#b45309', borderRadius: 9, fontWeight: 600, cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19.5A2.5 2.5 0 016.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"/></svg>
            Library
          </button>
          <button type="button" onClick={() => setShowSchemaIO(!showSchemaIO)} title="Export/Import semua template via CSV" style={{ height: 38, padding: '0 14px', border: '1px solid var(--gray-200)', background: showSchemaIO ? 'var(--accent-soft)' : 'var(--surface)', color: showSchemaIO ? 'var(--accent)' : 'var(--gray-700)', borderRadius: 9, fontWeight: 600, cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            Import / Export
          </button>
          {sel && (
            <button type="button" onClick={() => setPreview(!preview)} title="Lihat tampilan form dari sisi PIC" style={{ height: 38, padding: '0 14px', border: '1px solid var(--gray-200)', background: preview ? 'var(--gray-900)' : 'var(--surface)', color: preview ? '#fff' : 'var(--gray-700)', borderRadius: 9, fontWeight: 600, cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              {preview ? 'Kembali edit' : 'Pratinjau'}
            </button>
          )}
          <button type="button" onClick={() => setShowNew(true)} style={{ height: 38, padding: '0 16px', background: 'linear-gradient(180deg, var(--accent), var(--accent))', color: '#fff', border: 0, borderRadius: 9, fontWeight: 700, cursor: 'pointer', fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, boxShadow: '0 1px 2px rgba(0,0,0,.08), 0 4px 12px rgba(37,99,235,.2)' }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
            Buat Form Baru
          </button>
        </div>
      </div>
      {showSchemaIO && (
        <div style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-soft)', borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: 14, color: 'var(--gray-900)' }}>📊 Spreadsheet Template Schema I/O</h3>
              <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 4, maxWidth: 700 }}>
                Export seluruh template + field sebagai CSV, edit di Google Sheets / Excel, lalu import kembali. Satu baris CSV = satu field. Kolom <code>template_code</code> yang sama otomatis di-grup jadi satu template.
                <br />Kolom: <code>template_code, template_name, group_name, tone, section, field_key, label, field_type, required, options_source, options_manual, validation_min, validation_max, order_index</code>
                <br />Options: isi <code>options_source</code> (contoh: <code>master_options:ekspedisi</code>, <code>master_items</code>, <code>gsheets:ID:Sheet1:A</code>) ATAU <code>options_manual</code> (pisah |).
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={exportSchemaCsv} style={{ minHeight: 36, padding: '0 14px', background: 'var(--surface)', border: '1px solid var(--accent-soft)', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer' }}>⬇ Export Semua Template</button>
              <label style={{ minHeight: 36, padding: '0 14px', background: 'var(--accent)', color: '#fff', borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center' }}>
                📥 Import Template
                <input type="file" accept=".csv" onChange={importSchemaCsv} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
              </label>
            </div>
          </div>
          {schemaMsg && <div style={{ marginTop: 10, fontSize: 13, color: schemaMsg.startsWith('❌') ? 'var(--danger)' : 'var(--success)', fontWeight: 600, padding: 8, background: schemaMsg.startsWith('❌') ? 'var(--danger-soft)' : 'var(--success-soft)', borderRadius: 6 }}>{schemaMsg}</div>}
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 24 }}>
        {/* LEFT RAIL — Premium template list */}
        <aside style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 4px 10px' }}>
            <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 1.5 }}>TEMPLATE AKTIF</div>
            <div style={{ fontSize: 10.5, fontWeight: 600, color: 'var(--gray-500)', background: 'var(--gray-100)', padding: '2px 8px', borderRadius: 10 }}>{tpls.filter((t) => t.is_active).length}</div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {tpls.map((t) => {
              const active = sel?.id === t.id;
              const color = toneColors[t.tone || 'blue'] || 'var(--accent)';
              const IconC = getIconComp(t.icon || 'list');
              return (
                <button key={t.id} type="button" onClick={() => { setSel(t); setPreview(false); setMsg(''); setActiveIdx(-1); }} style={{
                  display: 'flex', gap: 11, alignItems: 'center', padding: '12px 14px',
                  border: active ? '1px solid rgba(37,99,235,.18)' : '1px solid transparent',
                  borderRadius: 11,
                  background: active ? 'var(--accent-soft)' : 'transparent',
                  cursor: 'pointer', textAlign: 'left',
                  position: 'relative', transition: 'all 0.12s'
                }}
                  onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = 'var(--gray-50)'; }}
                  onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}
                >
                  {active && <span style={{ position: 'absolute', left: 0, top: 10, bottom: 10, width: 3, background: color, borderRadius: '0 3px 3px 0' }} />}
                  <div style={{ width: 36, height: 36, borderRadius: 9, background: color + '18', color: color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <IconC size={18} color="currentColor" />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                      <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--gray-900)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{t.name}</div>
                      {!t.is_active && <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--gray-400)' }} title="Nonaktif" />}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--gray-500)', display: 'flex', alignItems: 'center', gap: 6, fontFamily: 'ui-monospace,monospace' }}>
                      <span>{t.code}</span>
                      <span style={{ color: 'var(--gray-300)' }}>·</span>
                      <span>v{t.current_version}</span>
                    </div>
                  </div>
                </button>
              );
            })}
            <button type="button" onClick={() => setShowNew(true)} style={{
              display: 'flex', gap: 11, alignItems: 'center', padding: '12px 14px',
              border: '1px dashed var(--gray-300)', borderRadius: 11, background: 'transparent',
              cursor: 'pointer', textAlign: 'left', color: 'var(--gray-500)', marginTop: 4, transition: 'all 0.12s'
            }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent)'; e.currentTarget.style.color = 'var(--accent)'; e.currentTarget.style.background = 'var(--accent-soft)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--gray-300)'; e.currentTarget.style.color = 'var(--gray-500)'; e.currentTarget.style.background = 'transparent'; }}
            >
              <div style={{ width: 36, height: 36, borderRadius: 9, background: 'var(--gray-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              </div>
              <div style={{ fontWeight: 600, fontSize: 12.5 }}>Buat Form Baru</div>
            </button>
          </div>
          {tpls.length === 0 && (
            <div style={{ padding: '30px 20px', textAlign: 'center', color: 'var(--gray-500)', fontSize: 12.5, border: '1px dashed var(--gray-200)', borderRadius: 11, marginTop: 10 }}>
              <div style={{ fontSize: 32, marginBottom: 8 }}>📋</div>
              Belum ada template.<br />Klik <b>+ Buat Form Baru</b> untuk mulai.
            </div>
          )}
        </aside>

        {/* CENTER — Form editor (Google Forms style) */}
        <section>
          {!sel && (
            <div style={{ padding: '80px 40px', textAlign: 'center', background: 'linear-gradient(180deg, var(--surface), var(--gray-50))', border: '1px solid var(--gray-200)', borderRadius: 16 }}>
              <div style={{ width: 80, height: 80, margin: '0 auto 20px', background: 'linear-gradient(135deg, var(--accent-soft), #fff)', borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 20px rgba(37,99,235,.08)' }}>
                <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/>
                  <polyline points="14 2 14 8 20 8"/>
                  <line x1="9" y1="13" x2="15" y2="13"/>
                  <line x1="9" y1="17" x2="13" y2="17"/>
                </svg>
              </div>
              <h2 style={{ fontSize: 20, fontWeight: 700, color: 'var(--gray-900)', margin: '0 0 8px', letterSpacing: '-0.3px' }}>Pilih template untuk mulai edit</h2>
              <p style={{ fontSize: 14, color: 'var(--gray-500)', margin: '0 0 24px', lineHeight: 1.55, maxWidth: 420, marginLeft: 'auto', marginRight: 'auto' }}>
                Pilih salah satu template di panel kiri untuk mengatur pertanyaan, master data, rules, dan dashboard. Atau buat form baru dari nol.
              </p>
              <div style={{ display: 'inline-flex', gap: 10 }}>
                <button type="button" onClick={() => setShowNew(true)} style={{ height: 42, padding: '0 20px', background: 'linear-gradient(180deg, var(--accent), var(--accent))', color: '#fff', border: 0, borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 7, boxShadow: '0 2px 10px rgba(37,99,235,.25)' }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Buat Form Baru
                </button>
                <button type="button" onClick={() => setShowSchemaIO(true)} style={{ height: 42, padding: '0 20px', background: 'var(--surface)', color: 'var(--gray-700)', border: '1px solid var(--gray-200)', borderRadius: 10, fontWeight: 600, cursor: 'pointer', fontSize: 13.5, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  Import dari CSV
                </button>
              </div>
              {tpls.length > 0 && (
                <div style={{ marginTop: 40, padding: '20px 0 0', borderTop: '1px solid var(--gray-200)' }}>
                  <div style={{ fontSize: 10.5, color: 'var(--gray-500)', letterSpacing: 1.5, fontWeight: 700, marginBottom: 14, textTransform: 'uppercase' }}>Template Terakhir Diakses</div>
                  <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
                    {tpls.slice(0, 4).map((t) => {
                      const color = toneColors[t.tone || 'blue'] || 'var(--accent)';
                      const IconC = getIconComp(t.icon || 'list');
                      return (
                        <button key={t.id} type="button" onClick={() => setSel(t)} style={{ padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--gray-200)', borderRadius: 10, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 600, color: 'var(--gray-700)', transition: 'all 0.12s' }} onMouseEnter={(e) => { e.currentTarget.style.borderColor = color; e.currentTarget.style.transform = 'translateY(-1px)'; e.currentTarget.style.boxShadow = '0 4px 12px rgba(0,0,0,0.06)'; }} onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--gray-200)'; e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}>
                          <div style={{ width: 24, height: 24, borderRadius: 6, background: color + '20', color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <IconC size={12} color="currentColor" />
                          </div>
                          {t.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {sel && !preview && (
            <div style={{ maxWidth: 760, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* Template header card */}
              <div style={{ background: 'var(--surface)', borderRadius: 10, padding: 20, boxShadow: '0 1px 3px rgba(0,0,0,.06)', borderTop: '6px solid ' + (toneColors[sel.tone || 'blue'] || 'var(--accent)') }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                    {(() => { const IC = getIconComp(sel.icon); return (
                      <div style={{ width: 44, height: 44, borderRadius: 10, background: (toneColors[sel.tone || 'blue'] || 'var(--accent)') + '18', color: toneColors[sel.tone || 'blue'] || 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                        <IC size={22} color="currentColor" />
                      </div>
                    ); })()}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h2 style={{ margin: 0, fontSize: 22, color: 'var(--gray-900)', fontWeight: 400 }}>{sel.name}</h2>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 8, fontSize: 12, color: 'var(--gray-500)', flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'ui-monospace,monospace' }}>{sel.code}</span>
                        <span>·</span>
                        <button type="button" onClick={() => setShowVersionDiff(true)} title="Lihat riwayat versi & diff" style={{ padding: '2px 8px', background: 'rgba(34,197,94,.1)', color: '#15803d', border: '1px solid rgba(34,197,94,.3)', borderRadius: 6, fontSize: 11, fontWeight: 600, cursor: 'pointer', fontFamily: 'ui-monospace,monospace' }}>v{sel.current_version} · diff</button>
                        <span>·</span>
                        <span>{fields.length} pertanyaan</span>
                        {sel.group_name && <><span>·</span><span>{sel.group_name}</span></>}
                        <span style={{ marginLeft: 'auto', padding: '2px 10px', borderRadius: 12, background: sel.is_active ? 'var(--success-soft)' : 'var(--danger-soft)', color: sel.is_active ? 'var(--success)' : 'var(--danger)', fontWeight: 700, fontSize: 11 }}>{sel.is_active ? '● Aktif' : '○ Nonaktif'}</span>
                        <PresenceIndicator templateId={sel.id} />
                      </div>
                      <div style={{ marginTop: 10, maxWidth: 260 }}>
                        <IconPicker value={sel.icon} onChange={async (v) => {
                          const { error: e } = await supabase.from('report_templates').update({ icon: v }).eq('id', sel.id);
                          if (e) { setMsg('❌ Ganti icon gagal: ' + e.message); return; }
                          setSel({ ...sel, icon: v });
                          setTpls(tpls.map((t) => t.id === sel.id ? { ...t, icon: v } : t));
                          setMsg('✓ Icon diubah. Refresh halaman PIC untuk lihat perubahan.');
                        }} />
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button type="button" onClick={duplicateTpl} title="Duplikasi template" style={{ width: 36, height: 36, border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>⧉</button>
                    <button type="button" onClick={toggleActive} title={sel.is_active ? 'Nonaktifkan template' : 'Aktifkan template'} style={{ width: 36, height: 36, border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>{sel.is_active ? '🚫' : '✓'}</button>
                    <button type="button" onClick={deleteTpl} title="Hapus template" style={{ width: 36, height: 36, border: '1px solid var(--danger-soft)', background: 'var(--surface)', color: 'var(--danger)', borderRadius: 8, cursor: 'pointer', fontSize: 14 }}>🗑</button>
                    <button type="button" onClick={() => {
                      // Auto-set dashboard hint per field berdasarkan type + nama
                      const next = fields.map((f) => {
                        if (f.dashboard_widget) return f;  // skip yang sudah di-set manual
                        const low = f.field_key.toLowerCase();
                        if (f.field_type === 'number') {
                          if (/qty|jumlah|total|jam|liter|kg|m3|batang/.test(low)) return { ...f, dashboard_widget: 'kpi-sum' };
                          if (/avg|rata|rate|persen|%/.test(low)) return { ...f, dashboard_widget: 'kpi-avg' };
                          return { ...f, dashboard_widget: 'kpi-sum' };
                        }
                        if (f.field_type === 'radio' || f.field_type === 'select') return { ...f, dashboard_widget: 'dist-donut' };
                        if (f.field_type === 'checkbox') return { ...f, dashboard_widget: 'dist-bar' };
                        if (f.field_type === 'photo' || f.field_type === 'signature' || f.field_type === 'textarea') return { ...f, dashboard_widget: 'hidden' };
                        return f;
                      });
                      setFields(next);
                      toast.success('Dashboard hint di-set otomatis untuk ' + next.filter((f) => f.dashboard_widget && !fields.find((old) => old.field_key === f.field_key)?.dashboard_widget).length + ' field. Simpan untuk aktifkan.');
                    }} title="Set dashboard hint otomatis berdasarkan tipe & nama field" style={{ minHeight: 36, padding: '0 12px', border: '1px solid var(--accent-soft)', background: 'var(--accent-soft)', color: 'var(--accent)', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>⚡ Auto Dashboard</button>
                    <button type="button" onClick={save} style={{ minHeight: 36, padding: '0 14px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 8, fontWeight: 600, cursor: 'pointer', fontSize: 12 }}>Simpan field</button>
                    <button type="button" onClick={activate} style={{ minHeight: 36, padding: '0 14px', background: 'var(--accent)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Aktifkan versi baru</button>
                  </div>
                </div>
              </div>

              {/* Business Rules editor (JSON Rules Engine) */}
              <div style={{ background: 'var(--surface)', borderRadius: 10, padding: 0, boxShadow: '0 1px 3px rgba(0,0,0,.06)', borderLeft: '4px solid #8b5cf6', overflow: 'hidden' }}>
                <button type="button" onClick={() => setShowRules(!showRules)} style={{ display: 'flex', width: '100%', padding: 16, border: 0, background: 'transparent', cursor: 'pointer', alignItems: 'center', gap: 10, textAlign: 'left' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: '#e9d5ff', color: '#7e22ce', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, fontWeight: 800 }}>Σ</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--gray-900)' }}>Business Rules <span style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 500 }}>({rules.length} rule)</span></div>
                    <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Validasi lintas-field data-driven (opsional) — tidak perlu coding</div>
                  </div>
                  <span style={{ color: 'var(--gray-500)', fontSize: 14 }}>{showRules ? '▼' : '▶'}</span>
                </button>
                {showRules && (
                  <div style={{ padding: '0 16px 16px' }}>
                    <div style={{ padding: 12, background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 8, fontSize: 11, color: '#7e22ce', lineHeight: 1.6, marginBottom: 10 }}>
                      <b>Cara pakai:</b> rule berjalan saat PIC submit laporan.<br />
                      <b>Expression (WHEN):</b> pakai field_key sebagai variable. Contoh: <code>afkir &gt; qty</code>, <code>keterangan != 'CUKUP'</code>, <code>jam &gt; 8 and kategori == 'Lanjutan Muat'</code><br />
                      <b>Operator:</b> + - * / % &gt; &lt; == != &gt;= &lt;= and or, fungsi: min max round abs if<br />
                      <b>Action:</b> error (blok submit) · warn (notif saja) · require (wajibkan field lain diisi)
                    </div>
                    {rules.map((r, i) => (
                      <div key={i} style={{ border: '1px solid #e9d5ff', borderRadius: 8, padding: 12, marginBottom: 8 }}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
                          <span style={{ background: '#8b5cf6', color: '#fff', padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 700 }}>IF</span>
                          <input value={r.when} onChange={(e) => updRule(i, { when: e.target.value })} placeholder="afkir > qty" style={{ flex: 1, minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 13, fontFamily: 'ui-monospace,monospace' }} />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '80px 130px 1fr auto', gap: 8, alignItems: 'center' }}>
                          <span style={{ background: 'var(--success)', color: '#fff', padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 700, textAlign: 'center' }}>THEN</span>
                          <select value={r.then.action} onChange={(e) => updRuleThen(i, { action: e.target.value as Rule['then']['action'] })} style={{ minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                            <option value="error">❌ error (blok)</option>
                            <option value="warn">⚠ warn (notif)</option>
                            <option value="require">⚡ require (wajibkan)</option>
                          </select>
                          {r.then.action === 'require' ? (
                            <select value={r.then.field || ''} onChange={(e) => updRuleThen(i, { field: e.target.value })} style={{ minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 8px', fontSize: 12 }}>
                              <option value="">(pilih field)</option>
                              {fields.map((f) => <option key={f.field_key} value={f.field_key}>{f.label} ({f.field_key})</option>)}
                            </select>
                          ) : (
                            <input value={r.then.message || ''} onChange={(e) => updRuleThen(i, { message: e.target.value })} placeholder="Pesan untuk PIC" style={{ minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12 }} />
                          )}
                          <button type="button" onClick={() => removeRule(i)} style={{ padding: '6px 10px', border: '1px solid var(--danger-soft)', background: 'var(--surface)', color: 'var(--danger)', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>🗑</button>
                        </div>
                        {r.then.action === 'require' && (
                          <div style={{ marginTop: 6 }}>
                            <input value={r.then.message || ''} onChange={(e) => updRuleThen(i, { message: e.target.value })} placeholder="Pesan error (opsional, default: '[field] wajib diisi')" style={{ width: '100%', minHeight: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, boxSizing: 'border-box' }} />
                          </div>
                        )}
                      </div>
                    ))}
                    <button type="button" onClick={addRule} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, width: '100%', minHeight: 42, border: '1px dashed #c4b5fd', background: '#faf5ff', borderRadius: 8, cursor: 'pointer', fontSize: 13, fontWeight: 600, color: '#7e22ce' }}>+ Tambah Rule</button>
                  </div>
                )}
              </div>

              {/* Section header untuk Pertanyaan */}
              {fields.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 4px 10px', marginTop: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 4, height: 18, background: 'var(--accent)', borderRadius: 2 }} />
                    <div>
                      <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-900)', letterSpacing: '-0.2px' }}>Pertanyaan</div>
                      <div style={{ fontSize: 11.5, color: 'var(--gray-500)', marginTop: 2 }}>{fields.length} field · {fields.filter((f) => f.is_required).length} wajib · klik card untuk edit</div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11, color: 'var(--gray-500)' }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 0 3px rgba(34,197,94,.15)' }} />
                    Auto-saved
                  </div>
                </div>
              )}

              {/* Empty state fields — welcoming, actionable */}
              {fields.length === 0 && (
                <div style={{ padding: '56px 32px', textAlign: 'center', border: '1.5px dashed var(--gray-300)', borderRadius: 14, background: 'linear-gradient(180deg, var(--surface), var(--gray-50))' }}>
                  <div style={{ width: 64, height: 64, margin: '0 auto 16px', background: 'linear-gradient(135deg, var(--accent-soft), #fff)', borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 3px 15px rgba(37,99,235,.08)' }}>
                    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 11l3 3L22 4"/>
                      <path d="M21 12v7a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2h11"/>
                    </svg>
                  </div>
                  <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--gray-900)', margin: '0 0 6px', letterSpacing: '-0.2px' }}>Belum ada pertanyaan</h3>
                  <p style={{ fontSize: 13, color: 'var(--gray-500)', margin: '0 0 20px', maxWidth: 360, marginLeft: 'auto', marginRight: 'auto', lineHeight: 1.55 }}>
                    Tambahkan pertanyaan pertama untuk template ini. Dukung 11 jenis field termasuk master data link.
                  </p>
                  <button type="button" onClick={addField} style={{ height: 40, padding: '0 18px', background: 'linear-gradient(180deg, var(--accent), var(--accent))', color: '#fff', border: 0, borderRadius: 10, fontWeight: 700, cursor: 'pointer', fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 7, boxShadow: '0 2px 10px rgba(37,99,235,.25)' }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                    Tambah Pertanyaan Pertama
                  </button>
                </div>
              )}

              {fields.map((f, i) => {
                const needsOpts = ['select','radio','checkbox'].includes(f.field_type);
                const src = f.options_json?.source || '';
                const isActive = activeIdx === i;
                const meta = typeMeta[f.field_type] || typeMeta.text;
                const prevSection = i > 0 ? (fields[i - 1].section || 'Umum') : null;
                const curSection = f.section || 'Umum';
                const showSectionDivider = i === 0 || prevSection !== curSection;

                const sectionCollapsed = collapsedSections.has(curSection);
                const sectionDivider = showSectionDivider ? (
                  <div key={'sec-' + i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: i === 0 ? '0 4px 8px' : '18px 4px 10px', marginTop: i === 0 ? 0 : 6 }}>
                    <button type="button" onClick={() => toggleSection(curSection)} title={sectionCollapsed ? 'Expand section' : 'Collapse section'} style={{ width: 22, height: 22, border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 5, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-500)', transition: 'transform 0.15s', transform: sectionCollapsed ? 'rotate(-90deg)' : 'rotate(0)' }}>
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="6 9 12 15 18 9"/></svg>
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 11px', background: 'linear-gradient(90deg, rgba(37,99,235,.08), rgba(37,99,235,.02))', border: '1px solid rgba(37,99,235,.15)', borderRadius: 7 }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" strokeWidth="2.3"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
                      <input value={curSection} onChange={(e) => {
                        const newSection = e.target.value || 'Umum';
                        setFields(fields.map((fx) => (fx.section || 'Umum') === curSection ? { ...fx, section: newSection } : fx));
                      }} style={{ background: 'transparent', border: 0, outline: 0, fontSize: 12, fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.3px', width: Math.max(80, curSection.length * 8), padding: 0 }} />
                    </div>
                    <div style={{ flex: 1, height: 1, background: 'linear-gradient(90deg, var(--gray-200), transparent)' }} />
                    <span style={{ fontSize: 10.5, color: 'var(--gray-500)', fontWeight: 600 }}>{fields.filter((fx) => (fx.section || 'Umum') === curSection).length} field{sectionCollapsed ? ' · ditutup' : ''}</span>
                  </div>
                ) : null;

                // Skip render field body kalau section collapsed (tapi tetap render divider)
                if (sectionCollapsed) {
                  return showSectionDivider ? <div key={i}>{sectionDivider}</div> : null;
                }

                if (!isActive) {
                  // COLLAPSED CARD (compact row, Google Forms style) + drag-drop
                  const isDragOver = dragOverIdx === i;
                  const isDragging = dragIdx === i;
                  return (
                    <div key={i}
                      draggable
                      onDragStart={() => setDragIdx(i)}
                      onDragOver={(e) => { e.preventDefault(); if (dragIdx !== null && dragIdx !== i) setDragOverIdx(i); }}
                      onDragLeave={() => setDragOverIdx(null)}
                      onDrop={(e) => { e.preventDefault(); if (dragIdx !== null) dropReorder(dragIdx, i); setDragIdx(null); setDragOverIdx(null); }}
                      onDragEnd={() => { setDragIdx(null); setDragOverIdx(null); }}
                      style={{ opacity: isDragging ? 0.4 : 1, transform: isDragOver ? 'translateY(4px)' : 'none', transition: 'transform 0.1s' }}
                    >
                    {sectionDivider}
                    {isDragOver && <div style={{ height: 3, background: 'var(--accent)', borderRadius: 2, margin: '4px 0', boxShadow: '0 0 8px rgba(37,99,235,.5)' }} />}
                    <div onClick={() => setActiveIdx(i)} style={{ background: 'var(--surface)', borderRadius: 8, padding: '14px 18px', boxShadow: '0 1px 2px rgba(0,0,0,.05)', cursor: 'pointer', borderLeft: '6px solid transparent', display: 'flex', alignItems: 'center', gap: 14 }}>
                      <div style={{ width: 28, height: 28, borderRadius: 6, background: 'var(--gray-100)', color: 'var(--gray-500)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, flexShrink: 0 }}>{meta.icon}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 14, color: 'var(--gray-900)', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {f.label || <span style={{ color: 'var(--gray-400)', fontStyle: 'italic' }}>(tanpa label)</span>}
                          {f.is_required && <span style={{ color: 'var(--danger)', marginLeft: 4 }}>*</span>}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                          {meta.label} · {f.section || 'Umum'}
                          {needsOpts && f.options_json?.options?.length ? ' · ' + f.options_json.options.length + ' opsi' : ''}
                          {src ? ' · ' + src : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                        <span title="Drag untuk ubah urutan" style={{ width: 20, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--gray-400)', cursor: 'grab' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>
                        </span>
                        <button type="button" onClick={(e) => { e.stopPropagation(); removeField(i); }} title="Hapus" style={{ width: 28, height: 28, border: 0, background: 'transparent', borderRadius: 4, cursor: 'pointer', color: 'var(--danger)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-2 14a2 2 0 01-2 2H9a2 2 0 01-2-2L5 6"/></svg>
                        </button>
                      </div>
                    </div>
                    </div>
                  );
                }

                // EXPANDED CARD (full editor)
                return (
                  <div key={i}>
                  {sectionDivider}
                  <div style={{ background: 'var(--surface)', borderRadius: 8, padding: 20, boxShadow: '0 1px 4px rgba(0,0,0,.08)', borderLeft: '6px solid ' + (toneColors[sel.tone || 'blue'] || 'var(--accent)') }}>
                    {/* Top row: question + type */}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 220px', gap: 14, alignItems: 'flex-start' }}>
                      <div>
                        <input value={f.label} onChange={(e) => {
                          const newLabel = e.target.value;
                          const patch: Partial<F> = { label: newLabel };
                          // AI-assisted: suggest type saat label pertama kali reached threshold 5 chars
                          // dan user belum ganti type manual (masih 'text')
                          // trigger di crossing boundary dari 4 ke 5 chars (hanya sekali)
                          if (f.field_type === 'text' && newLabel.length >= 5 && f.label.length < 5) {
                            const suggest = suggestFieldType(newLabel);
                            if (suggest && suggest !== 'text') {
                              patch.field_type = suggest;
                              if (['select','radio','checkbox'].includes(suggest)) patch.options_json = { options: [] };
                              const label = typeMeta[suggest]?.label || suggest;
                              setTimeout(() => toast.success('✨ EDRA sarankan tipe: ' + label), 150);
                            }
                          }
                          updF(i, patch);
                        }} placeholder="Pertanyaan tanpa judul" style={{ width: '100%', border: 0, borderBottom: '1px solid var(--gray-200)', padding: '8px 2px', fontSize: 16, background: 'transparent', boxSizing: 'border-box', outline: 'none' }} onFocus={(e) => e.target.style.borderBottomColor = 'var(--accent)'} onBlur={(e) => e.target.style.borderBottomColor = 'var(--gray-200)'} />
                        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
                          <span style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 700 }}>KEY</span>
                          <input value={f.field_key} onChange={(e) => updF(i, { field_key: e.target.value })} placeholder="field_key" style={{ width: 200, border: '1px solid var(--gray-200)', borderRadius: 4, padding: '4px 8px', fontSize: 11, fontFamily: 'ui-monospace,monospace', background: 'var(--gray-50)' }} />
                          <span style={{ fontSize: 10, color: 'var(--gray-500)', fontWeight: 700, marginLeft: 8 }}>SECTION</span>
                          <input value={f.section || ''} onChange={(e) => updF(i, { section: e.target.value })} placeholder="Umum" style={{ width: 160, border: '1px solid var(--gray-200)', borderRadius: 4, padding: '4px 8px', fontSize: 11, background: 'var(--gray-50)' }} />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span style={{ width: 32, height: 32, borderRadius: 6, background: 'var(--gray-100)', color: 'var(--gray-900)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700 }}>{meta.icon}</span>
                        <button type="button" onClick={() => setTypePickerIdx(i)} style={{ flex: 1, minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 13, background: 'var(--surface)', cursor: 'pointer', textAlign: 'left', display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--gray-900)', fontWeight: 500 }}>
                          <span>{meta.label}</span>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--gray-500)" strokeWidth="2.5"><polyline points="6 9 12 15 18 9"/></svg>
                        </button>
                      </div>
                    </div>

                    {/* Options editor (Google Forms style: list of inputs) */}
                    {needsOpts && (
                      <div style={{ marginTop: 16 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
                          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--gray-500)', textTransform: 'uppercase', letterSpacing: 0.5 }}>Opsi {f.options_json?.options?.length ? '· ' + f.options_json.options.length : ''}</div>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            <button type="button" onClick={() => setMasterPickerIdx(i)} style={{ padding: '6px 12px', border: 'none', background: 'linear-gradient(135deg, #2563eb, #1e40af)', color: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 4 }}>🔗 Hubungkan Master</button>
                            <select value={src.startsWith('master:') ? 'master-v2' : src.startsWith('master_options:') ? src : src === 'master_items' ? 'master_items' : src.startsWith('gsheets:') ? 'gsheets' : 'manual'} onChange={(e) => {
                              const val = e.target.value;
                              if (val === 'manual') updF(i, { options_json: { options: f.options_json?.options || [] } });
                              else if (val === 'master-v2') setMasterPickerIdx(i);
                              else if (val === 'master_items') updF(i, { options_json: { source: 'master_items' } });
                              else if (val === 'gsheets') openSheetsPicker(i);
                              else updF(i, { options_json: { source: val } });
                            }} style={{ minHeight: 32, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', fontSize: 12, background: 'var(--surface)', cursor: 'pointer' }}>
                              <option value="manual">📝 Manual</option>
                              <option value="master-v2">🔗 Master v2 (dual mode)</option>
                              <option value="master_items">📦 Master Item (legacy)</option>
                              {masterCats.map((c) => <option key={c} value={'master_options:' + c}>🏷 Legacy: {c}</option>)}
                              <option value="gsheets">📊 Google Sheets (custom)</option>
                            </select>
                            <button type="button" onClick={() => { setImportIdx(i); setImportText(optsText(f)); setImportMsg(''); setImportSaveMaster(false); }} style={{ padding: '6px 12px', border: '1px solid var(--success)', background: 'var(--surface)', color: 'var(--success)', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>📥 Import</button>
                            {(!src || src === '') && f.options_json?.options?.length ? (
                              <button type="button" onClick={async () => {
                                const cat = prompt('Simpan ke Master kategori (pilih atau ketik baru):\n' + masterCats.join(', '), masterCats[0]);
                                if (cat && cat.trim()) await saveOptsToMaster(f.options_json!.options!, cat.trim().toLowerCase());
                              }} style={{ padding: '6px 12px', border: '1px solid var(--accent)', background: 'var(--surface)', color: 'var(--accent)', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>⬆ Simpan ke Master</button>
                            ) : null}
                            {src && <button type="button" onClick={() => previewMaster(src)} style={{ padding: '6px 12px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>👁 Preview</button>}
                          </div>
                        </div>

                        {(!src || src === '') ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            {(f.options_json?.options || []).map((opt, oi) => (
                              <div key={oi} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 4px' }}>
                                <span style={{ width: 20, color: 'var(--gray-500)', fontSize: 14, textAlign: 'center' }}>{f.field_type === 'radio' ? '○' : f.field_type === 'checkbox' ? '☐' : (oi + 1) + '.'}</span>
                                <input value={opt} onChange={(e) => {
                                  const next = [...(f.options_json?.options || [])];
                                  next[oi] = e.target.value;
                                  updF(i, { options_json: { options: next } });
                                }} placeholder={'Opsi ' + (oi + 1)} style={{ flex: 1, border: 0, borderBottom: '1px solid transparent', padding: '6px 2px', fontSize: 13, background: 'transparent', outline: 'none' }} onFocus={(e) => e.target.style.borderBottomColor = 'var(--accent)'} onBlur={(e) => e.target.style.borderBottomColor = 'transparent'} />
                                <button type="button" onClick={() => {
                                  const next = (f.options_json?.options || []).filter((_, j) => j !== oi);
                                  updF(i, { options_json: { options: next } });
                                }} style={{ width: 28, height: 28, border: 0, background: 'transparent', borderRadius: 4, cursor: 'pointer', color: 'var(--gray-500)', fontSize: 14 }} title="Hapus opsi">×</button>
                              </div>
                            ))}
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 4px' }}>
                              <span style={{ width: 20, color: 'var(--gray-400)', fontSize: 14, textAlign: 'center' }}>{f.field_type === 'radio' ? '○' : f.field_type === 'checkbox' ? '☐' : ((f.options_json?.options?.length || 0) + 1) + '.'}</span>
                              <button type="button" onClick={() => {
                                const next = [...(f.options_json?.options || []), ''];
                                updF(i, { options_json: { options: next } });
                              }} style={{ background: 'transparent', border: 0, color: 'var(--accent)', fontSize: 13, cursor: 'pointer', padding: '6px 2px', fontWeight: 600, textAlign: 'left' }}>+ Tambah opsi</button>
                            </div>
                          </div>
                        ) : src.startsWith('master:') ? (
                          <div style={{ padding: 14, background: 'linear-gradient(135deg, #eff6ff, #dbeafe)', borderRadius: 10, fontSize: 12, border: '1px solid #bfdbfe' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                              <span style={{ width: 28, height: 28, borderRadius: 7, background: 'linear-gradient(135deg, #2563eb, #1e40af)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>🔗</span>
                              <div style={{ flex: 1 }}>
                                <div style={{ color: 'var(--gray-900)', fontWeight: 700, fontSize: 13 }}>Terhubung ke Master Data v2</div>
                                <div style={{ color: 'var(--gray-600)', fontSize: 11, fontFamily: 'ui-monospace,monospace' }}>{src}</div>
                              </div>
                            </div>
                            <div style={{ color: 'var(--gray-600)', fontSize: 11, marginBottom: 8 }}>
                              Opsi sinkron otomatis dari Supabase atau Google Sheets. Kelola di <b>Admin → Master Data</b>.
                            </div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button type="button" onClick={() => setMasterPickerIdx(i)} style={{ padding: '5px 11px', border: '1px solid #bfdbfe', background: 'var(--surface)', borderRadius: 5, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: '#1e40af' }}>✏ Ganti Master</button>
                              <button type="button" onClick={() => updF(i, { options_json: { options: [] } })} style={{ padding: '5px 11px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 5, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--gray-700)' }}>✕ Putus</button>
                            </div>
                          </div>
                        ) : src.startsWith('gsheets:') ? (
                          <div style={{ padding: 12, background: 'var(--accent-soft)', borderRadius: 8, fontSize: 12 }}>
                            <div style={{ color: 'var(--gray-900)', fontWeight: 600, marginBottom: 4 }}>📊 Live sync dari Google Sheets</div>
                            <div style={{ color: 'var(--gray-500)', fontFamily: 'ui-monospace,monospace', fontSize: 11, marginBottom: 6 }}>{src}</div>
                            <button type="button" onClick={() => openSheetsPicker(i)} style={{ padding: '4px 10px', border: '1px solid var(--accent-soft)', background: 'var(--surface)', borderRadius: 4, cursor: 'pointer', fontSize: 11, fontWeight: 600, color: 'var(--accent)' }}>✏ Ubah URL/Sheet/Kolom</button>
                          </div>
                        ) : (
                          <div style={{ padding: 12, color: 'var(--gray-500)', fontSize: 12, background: 'var(--gray-50)', borderRadius: 8 }}>
                            Opsi terhubung ke <b>{src}</b>. Sinkron otomatis saat Master Data berubah. Kelola di <b>Admin → Master Data</b>.
                          </div>
                        )}
                      </div>
                    )}

                    {/* Number validation */}
                    {f.field_type === 'number' && (
                      <>
                        <div style={{ marginTop: 14, display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                          <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--gray-500)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            MIN
                            <input type="number" value={String(f.validation_json?.min ?? '')} onChange={(e) => updF(i, { validation_json: { ...(f.validation_json || {}), min: e.target.value === '' ? undefined : Number(e.target.value) } })} style={{ width: 80, minHeight: 30, border: '1px solid var(--gray-200)', borderRadius: 4, padding: '0 8px', fontSize: 12 }} />
                          </label>
                          <label style={{ fontSize: 11, fontWeight: 700, color: 'var(--gray-500)', display: 'flex', alignItems: 'center', gap: 6 }}>
                            MAX
                            <input type="number" value={String(f.validation_json?.max ?? '')} onChange={(e) => updF(i, { validation_json: { ...(f.validation_json || {}), max: e.target.value === '' ? undefined : Number(e.target.value) } })} style={{ width: 80, minHeight: 30, border: '1px solid var(--gray-200)', borderRadius: 4, padding: '0 8px', fontSize: 12 }} />
                          </label>
                        </div>
                        <div style={{ marginTop: 10, padding: 12, background: 'var(--warning-soft)', border: '1px solid var(--warning)', borderRadius: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: 'var(--warning)', marginBottom: 6 }}>
                            <span style={{ background: 'var(--warning-soft)', color: 'var(--warning)', padding: '2px 8px', borderRadius: 6 }}>Ƒ</span> FORMULA (opsional — field jadi read-only computed)
                          </div>
                          <input value={String((f.validation_json as { formula?: string } | null)?.formula || '')} onChange={(e) => updF(i, { validation_json: { ...(f.validation_json || {}), formula: e.target.value || undefined } })} placeholder="contoh: qty * harga, afkir / qty * 100, (selesai - mulai) / 60" style={{ width: '100%', minHeight: 36, border: '1px solid var(--warning)', borderRadius: 6, padding: '0 10px', fontSize: 12, fontFamily: 'ui-monospace,monospace', background: 'var(--surface)', boxSizing: 'border-box' }} />
                          <div style={{ fontSize: 10, color: 'var(--warning)', marginTop: 6, lineHeight: 1.5 }}>
                            <b>Operator:</b> + - * / % ( )<br />
                            <b>Fungsi:</b> min, max, round, abs, avg, sum, if(cond, a, b)<br />
                            <b>Perbandingan di if:</b> &gt; &lt; == != &gt;= &lt;=<br />
                            <b>Referensi field:</b> pakai <code>field_key</code> langsung (contoh: <code>qty * 2</code>)
                          </div>
                        </div>
                      </>
                    )}

                    {/* Type-specific preview helper */}
                    {['text','textarea','number','date','time','month'].includes(f.field_type) && (
                      <div style={{ marginTop: 14, padding: 10, background: 'var(--gray-50)', borderRadius: 6, color: 'var(--gray-500)', fontSize: 12, fontStyle: 'italic' }}>Pratinjau: {meta.label}</div>
                    )}
                    {f.field_type === 'photo' && <div style={{ marginTop: 14, padding: 16, background: 'var(--gray-50)', borderRadius: 6, color: 'var(--gray-500)', fontSize: 12, textAlign: 'center' }}>📷 PIC akan diminta upload/ambil foto</div>}
                    {f.field_type === 'signature' && <div style={{ marginTop: 14, padding: 16, background: 'var(--gray-50)', borderRadius: 6, color: 'var(--gray-500)', fontSize: 12, textAlign: 'center' }}>✍ PIC tanda tangan di canvas</div>}

                    {/* Bottom bar: actions + required toggle */}
                    <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid var(--gray-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" onClick={() => move(i, -1)} title="Naik" style={{ width: 34, height: 34, border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>▲</button>
                        <button type="button" onClick={() => move(i, 1)} title="Turun" style={{ width: 34, height: 34, border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer', fontSize: 11 }}>▼</button>
                        <button type="button" onClick={() => removeField(i)} title="Hapus pertanyaan" style={{ width: 34, height: 34, border: '1px solid var(--danger-soft)', background: 'var(--surface)', color: 'var(--danger)', borderRadius: 6, cursor: 'pointer', fontSize: 14 }}>🗑</button>
                      </div>
                      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                        <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12, color: 'var(--gray-700)' }} title="Hint untuk Dashboard Operasional: cara field ini di-visualize secara otomatis">
                          <span style={{ fontWeight: 500 }}>Dashboard</span>
                          <select value={f.dashboard_widget ?? ''} onChange={(e) => updF(i, { dashboard_widget: e.target.value || null })} style={{ minHeight: 30, padding: '0 8px', border: '1px solid var(--gray-300)', borderRadius: 6, fontSize: 12, background: 'var(--surface)' }}>
                            <option value="">Auto (otomatis)</option>
                            <option value="hidden">Sembunyikan</option>
                            <option value="kpi-count">KPI · Hitung</option>
                            <option value="kpi-sum">KPI · Total (sum)</option>
                            <option value="kpi-avg">KPI · Rata-rata</option>
                            <option value="kpi-min">KPI · Minimum</option>
                            <option value="kpi-max">KPI · Maksimum</option>
                            <option value="trend-sum">Trend · Total per periode</option>
                            <option value="trend-avg">Trend · Rata-rata per periode</option>
                            <option value="trend-count">Trend · Jumlah per periode</option>
                            <option value="dist-donut">Distribusi · Donut</option>
                            <option value="dist-bar">Distribusi · Bar</option>
                          </select>
                        </label>
                        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, color: 'var(--gray-900)', cursor: 'pointer' }}>
                          <span style={{ fontWeight: 600 }}>Wajib</span>
                          <button type="button" onClick={() => updF(i, { is_required: !f.is_required })} style={{ width: 40, height: 22, borderRadius: 11, border: 0, background: f.is_required ? 'var(--accent)' : 'var(--gray-300)', position: 'relative', cursor: 'pointer', transition: 'background .2s' }}>
                            <span style={{ position: 'absolute', top: 2, left: f.is_required ? 20 : 2, width: 18, height: 18, borderRadius: 9, background: 'var(--surface)', transition: 'left .2s', boxShadow: '0 2px 4px rgba(0,0,0,.2)' }} />
                          </button>
                        </label>
                        <button type="button" onClick={() => setActiveIdx(-1)} title="Tutup edit" style={{ padding: '6px 14px', border: '1px solid var(--gray-200)', background: 'var(--surface)', borderRadius: 6, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>Selesai</button>
                      </div>
                    </div>
                  </div>
                  </div>
                );
              })}

              {/* Add field — dashed card dengan hover lift */}
              {fields.length > 0 && (
                <button type="button" onClick={addField} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                  width: '100%', minHeight: 52,
                  border: '1.5px dashed var(--gray-300)',
                  background: 'var(--surface)', borderRadius: 11,
                  cursor: 'pointer', fontWeight: 600, color: 'var(--gray-600)', fontSize: 13.5,
                  transition: 'all 0.15s'
                }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--accent)';
                    e.currentTarget.style.color = 'var(--accent)';
                    e.currentTarget.style.background = 'var(--accent-soft)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                    e.currentTarget.style.boxShadow = '0 4px 14px rgba(37,99,235,0.12)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--gray-300)';
                    e.currentTarget.style.color = 'var(--gray-600)';
                    e.currentTarget.style.background = 'var(--surface)';
                    e.currentTarget.style.transform = '';
                    e.currentTarget.style.boxShadow = '';
                  }}
                >
                  <span style={{ width: 28, height: 28, borderRadius: 14, background: 'var(--accent-soft)', color: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  </span>
                  Tambah Pertanyaan
                </button>
              )}

              {/* Floating Action Button — always visible saat scroll */}
              {fields.length > 2 && (
                <button type="button" onClick={addField} title="Tambah pertanyaan baru (Ctrl+Shift+N)" style={{
                  position: 'fixed', bottom: 32, right: 32, zIndex: 50,
                  width: 56, height: 56, borderRadius: 28,
                  background: 'linear-gradient(135deg, var(--accent), #1e40af)',
                  color: '#fff', border: 0, cursor: 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  boxShadow: '0 10px 30px rgba(37,99,235,.35), 0 3px 10px rgba(37,99,235,.2)',
                  transition: 'transform 0.15s'
                }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = ''; }}
                >
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                </button>
              )}

              {msg && (
                <div style={{ color: msg.startsWith('❌') ? 'var(--danger)' : 'var(--success)', fontSize: 13, padding: 14, background: msg.startsWith('❌') ? 'var(--danger-soft)' : 'var(--success-soft)', borderRadius: 10, fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', border: msg.startsWith('❌') ? '1px solid var(--danger-soft)' : '1px solid var(--success-soft)' }}>
                  <span>{msg}</span>
                  {!msg.startsWith('❌') && (
                    <a href="#/pic" target="_blank" rel="noopener" style={{ padding: '6px 14px', background: 'var(--surface)', color: 'var(--success)', borderRadius: 6, fontSize: 12, fontWeight: 700, textDecoration: 'none', border: '1px solid var(--success-soft)' }}>👁 Lihat di Mode PIC ↗</a>
                  )}
                </div>
              )}
            </div>
          )}

          {sel && preview && (() => {
            // Interactive preview — isi form seperti PIC, tapi tidak submit ke DB
            function previewSet(k: string, v: unknown) {
              setPreviewValues({ ...previewValues, [k]: v });
              if (previewErrs[k]) { const { [k]: _, ...rest } = previewErrs; setPreviewErrs(rest); void _; }
            }
            function previewValidate() {
              const e: Record<string, string> = {};
              for (const f of fields) {
                const v = previewValues[f.field_key];
                const empty = v == null || v === '' || (Array.isArray(v) && v.length === 0) || (typeof v === 'object' && !(v as { url?: string }).url);
                if (f.is_required && empty) e[f.field_key] = 'Wajib diisi';
                if (f.field_type === 'number' && v !== '' && v != null) {
                  const n = Number(v);
                  const min = (f.validation_json as { min?: number } | null)?.min;
                  const max = (f.validation_json as { max?: number } | null)?.max;
                  if (min !== undefined && n < min) e[f.field_key] = 'Minimal ' + min;
                  if (max !== undefined && n > max) e[f.field_key] = 'Maksimal ' + max;
                }
              }
              // Business rules
              if (rules && rules.length) {
                const results = runRules(rules, previewValues);
                for (const r of results) {
                  if (r.level === 'error' && !e[r.field]) e[r.field] = r.message;
                }
              }
              setPreviewErrs(e);
              if (Object.keys(e).length === 0) toast.success('Semua isian valid — form siap digunakan PIC (simulasi).');
              else toast.error(Object.keys(e).length + ' field belum valid. Lihat tanda merah di form.');
            }
            function previewReset() { setPreviewValues({}); setPreviewErrs({}); }
            const sections = Array.from(new Set(fields.map((f) => f.section || 'Umum')));
            const frameWidth = previewDevice === 'mobile' ? 420 : previewDevice === 'tablet' ? 820 : 1200;
            const tone = toneColors[sel.tone || 'blue'] || 'var(--accent)';

            return (
              <div style={{ maxWidth: 820, margin: '0 auto' }}>
                {/* Toolbar preview */}
                <div style={{ background: 'var(--gray-900)', color: '#fff', borderRadius: 10, padding: '10px 14px', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>👁 Mode Pratinjau Interaktif</div>
                    <div style={{ fontSize: 11, color: 'var(--gray-400)' }}>Isi form seperti PIC — data TIDAK tersimpan</div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <div style={{ display: 'inline-flex', background: 'rgba(255,255,255,.1)', borderRadius: 8, padding: 3 }}>
                      {(['mobile','tablet','desktop'] as const).map((d) => (
                        <button key={d} type="button" onClick={() => setPreviewDevice(d)} title={d === 'mobile' ? 'iPhone 420px' : d === 'tablet' ? 'iPad 820px' : 'Desktop 1200px'} style={{ padding: '6px 12px', border: 0, borderRadius: 6, background: previewDevice === d ? '#fff' : 'transparent', color: previewDevice === d ? 'var(--gray-900)' : '#fff', cursor: 'pointer', fontSize: 11, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          {d === 'mobile' ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                          ) : d === 'tablet' ? (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>
                          ) : (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                          )}
                          {d === 'mobile' ? 'Mobile' : d === 'tablet' ? 'Tablet' : 'Desktop'}
                        </button>
                      ))}
                    </div>
                    <button type="button" onClick={previewReset} style={{ padding: '7px 14px', background: 'rgba(255,255,255,.1)', border: 0, color: '#fff', borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>↺ Reset isian</button>
                    <button type="button" onClick={previewValidate} style={{ padding: '7px 14px', background: 'var(--success)', color: '#fff', border: 0, borderRadius: 6, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}>✓ Test Validasi</button>
                  </div>
                </div>

                {/* Device frame */}
                <div style={{ display: 'flex', justifyContent: 'center' }}>
                  <div style={{
                    width: frameWidth, maxWidth: '100%',
                    background: previewDevice === 'mobile' ? 'var(--gray-900)' : previewDevice === 'tablet' ? '#2d2d2d' : 'transparent',
                    borderRadius: previewDevice === 'mobile' ? 32 : previewDevice === 'tablet' ? 20 : 0,
                    padding: previewDevice === 'mobile' ? '48px 10px 24px' : previewDevice === 'tablet' ? '28px 16px 20px' : 0,
                    transition: 'all .2s',
                    boxShadow: previewDevice !== 'desktop' ? '0 20px 60px rgba(0,0,0,.25)' : 'none'
                  }}>
                    <div style={{
                      background: 'var(--gray-50)',
                      borderRadius: previewDevice === 'mobile' ? 22 : previewDevice === 'tablet' ? 10 : 10,
                      overflow: 'hidden',
                      minHeight: 400
                    }}>
                      {/* Simulated PIC form header */}
                      <div style={{ background: tone, color: '#fff', padding: '18px 18px 20px', borderRadius: previewDevice === 'mobile' ? '22px 22px 22px 22px' : '10px 10px 0 0' }}>
                        <div style={{ fontSize: 11, opacity: 0.85 }}>PT Wahana Duta Jaya Rucika</div>
                        <h2 style={{ margin: '4px 0 0', fontSize: 20, fontWeight: 700 }}>{sel.name}</h2>
                        <div style={{ fontSize: 12, opacity: 0.85, marginTop: 4 }}>{fields.length} pertanyaan · {fields.filter((f) => f.is_required).length} wajib</div>
                      </div>

                      {/* Form body */}
                      <div style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                        {fields.length === 0 && (
                          <div style={{ padding: 30, textAlign: 'center', color: 'var(--gray-600)', fontSize: 13 }}>
                            Belum ada pertanyaan. Kembali ke edit untuk menambah.
                          </div>
                        )}
                        {sections.map((s) => (
                          <div key={s} style={{ background: 'var(--surface)', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <h3 style={{ margin: 0, fontSize: 12, color: 'var(--gray-600)', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 700 }}>{s}</h3>
                            {fields.filter((f) => (f.section || 'Umum') === s).map((f) => (
                              <label key={f.field_key} style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, fontWeight: 600, color: 'var(--gray-900)' }}>
                                <span>
                                  {f.label || <span style={{ color: 'var(--gray-400)', fontStyle: 'italic' }}>(tanpa label)</span>}
                                  {f.is_required && <span style={{ color: 'var(--danger)' }}> *</span>}
                                </span>
                                <FieldInput field={f as PicField} value={previewValues[f.field_key]} onChange={(v) => previewSet(f.field_key, v)} allValues={previewValues} />
                                {previewErrs[f.field_key] && <span style={{ color: 'var(--danger)', fontSize: 11, padding: '4px 8px', background: 'var(--danger-soft)', borderRadius: 6 }}>⚠ {previewErrs[f.field_key]}</span>}
                              </label>
                            ))}
                          </div>
                        ))}
                        {fields.length > 0 && (
                          <>
                            <div style={{ fontSize: 11, color: 'var(--gray-600)', textAlign: 'center' }}>Simulasi · data tidak tersimpan</div>
                            <div style={{ display: 'flex', gap: 8 }}>
                              <button type="button" onClick={previewReset} style={{ minHeight: 44, padding: '0 16px', border: '1px solid var(--gray-200)', borderRadius: 12, background: 'var(--surface)', fontWeight: 600, color: 'var(--gray-600)', cursor: 'pointer' }}>Reset</button>
                              <button type="button" onClick={previewValidate} style={{ flex: 1, minHeight: 44, border: 0, borderRadius: 12, background: tone, color: '#fff', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}>✓ Test Kirim (simulasi)</button>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Submitted values peek */}
                {Object.keys(previewValues).length > 0 && (
                  <details style={{ marginTop: 20, background: 'var(--surface)', borderRadius: 10, padding: 14, border: '1px solid var(--gray-200)' }}>
                    <summary style={{ cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--gray-900)' }}>🔎 Lihat isian JSON ({Object.keys(previewValues).length} field terisi)</summary>
                    <pre style={{ background: 'var(--gray-50)', padding: 12, borderRadius: 6, fontSize: 11, overflow: 'auto', marginTop: 8 }}>{JSON.stringify(previewValues, null, 2)}</pre>
                  </details>
                )}
              </div>
            );
          })()}
        </section>
      </div>

      {sheetsModal != null && (
        <div onClick={() => setSheetsModal(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, padding: 24, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>📊 Google Sheets sebagai Sumber Opsi</h2>
              <button type="button" onClick={() => setSheetsModal(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: 'var(--gray-600)' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginBottom: 12, padding: 10, background: 'var(--warning-soft)', borderRadius: 8 }}>
              <b>⚠ Penting:</b> Spreadsheet harus di-share "Anyone with the link can view" (public). Baris 1 di-skip otomatis sebagai header. Setiap perubahan di Sheets akan tersync ke form setelah max 1-5 menit (cache).
            </div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 10 }}>URL Google Sheets *
              <input value={sheetsUrl} onChange={(e) => setSheetsUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/.../edit" style={{ width: '100%', minHeight: 44, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, fontSize: 12, boxSizing: 'border-box', fontFamily: 'ui-monospace, monospace' }} autoFocus />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>Nama Sheet (tab)
                <input value={sheetsSheet} onChange={(e) => setSheetsSheet(e.target.value)} placeholder="Sheet1" style={{ width: '100%', minHeight: 40, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>Kolom
                <input value={sheetsCol} onChange={(e) => setSheetsCol(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} placeholder="A" style={{ width: '100%', minHeight: 40, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box', fontFamily: 'ui-monospace, monospace' }} />
              </label>
            </div>
            <button type="button" onClick={testSheets} disabled={sheetsBusy || !sheetsUrl} style={{ marginTop: 12, width: '100%', minHeight: 40, background: 'var(--accent)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: sheetsBusy || !sheetsUrl ? 'default' : 'pointer', opacity: sheetsBusy || !sheetsUrl ? 0.5 : 1 }}>{sheetsBusy ? '⏳ Mengambil...' : '👁 Test & Preview'}</button>
            {sheetsErr && <div style={{ color: 'var(--danger)', fontSize: 12, marginTop: 10, padding: 8, background: 'var(--danger-soft)', borderRadius: 6 }}>❌ {sheetsErr}</div>}
            {sheetsPreview.length > 0 && (
              <div style={{ marginTop: 10, padding: 10, background: 'var(--success-soft)', borderRadius: 8 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--success)', marginBottom: 6 }}>✓ Ditemukan {sheetsPreview.length}{sheetsPreview.length >= 20 ? '+' : ''} opsi (preview 20 pertama):</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 160, overflowY: 'auto' }}>
                  {sheetsPreview.map((o, i) => <span key={i} style={{ padding: '3px 10px', background: 'var(--surface)', border: '1px solid var(--success-soft)', borderRadius: 12, fontSize: 11 }}>{o}</span>)}
                </div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              <button type="button" onClick={() => setSheetsModal(null)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid var(--gray-300)', background: 'var(--surface)', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={saveSheetsSource} disabled={!sheetsPreview.length} style={{ flex: 1, minHeight: 44, background: sheetsPreview.length ? 'var(--success)' : 'var(--gray-400)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: sheetsPreview.length ? 'pointer' : 'default' }}>✓ Gunakan sumber ini</button>
            </div>
          </div>
        </div>
      )}

      {importIdx != null && (
        <div onClick={() => setImportIdx(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, padding: 24, width: '100%', maxWidth: 560, maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>📥 Import Opsi Field</h2>
              <button type="button" onClick={() => setImportIdx(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: 'var(--gray-600)' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginBottom: 10 }}>
              Field: <b>{fields[importIdx]?.label}</b>. Paste atau upload file CSV/TXT. Pemisah bisa baris baru, koma, titik koma, atau tab. Kalau ada header (koma/tab di baris pertama), hanya kolom pertama diambil.
            </div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6 }}>Upload file
              <input type="file" accept=".csv,.tsv,.txt" onChange={handleFileImport} style={{ display: 'block', marginTop: 4, fontSize: 12 }} />
            </label>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginTop: 10 }}>Atau paste di sini
              <textarea value={importText} onChange={(e) => setImportText(e.target.value)} rows={10} placeholder={'Contoh:\nSICOA\nKAMADJAJA\nMJI\nATAU: sicoa,kamadjaja,mji'} style={{ width: '100%', border: '1px solid var(--gray-300)', borderRadius: 6, padding: 10, marginTop: 4, boxSizing: 'border-box', fontSize: 12, fontFamily: 'ui-monospace,monospace' }} autoFocus />
            </label>
            {importText && (
              <div style={{ marginTop: 8, padding: 8, background: 'var(--accent-soft)', borderRadius: 6, fontSize: 11, color: 'var(--accent)' }}>
                📋 Terdeteksi <b>{parseOpts(importText).length}</b> opsi: {parseOpts(importText).slice(0, 5).join(', ')}{parseOpts(importText).length > 5 && '...'}
              </div>
            )}
            <div style={{ marginTop: 12, padding: 10, background: 'var(--gray-50)', borderRadius: 6 }}>
              <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12, fontWeight: 600 }}>
                <input type="checkbox" checked={importSaveMaster} onChange={(e) => setImportSaveMaster(e.target.checked)} />
                Juga simpan ke Master Data (reusable di form lain)
              </label>
              {importSaveMaster && (
                <div style={{ display: 'flex', gap: 6, marginTop: 8, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--gray-600)' }}>Kategori:</span>
                  <select value={importSaveCat} onChange={(e) => setImportSaveCat(e.target.value)} style={{ flex: 1, minHeight: 34, border: '1px solid var(--gray-300)', borderRadius: 6, padding: '0 10px' }}>
                    {masterCats.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input value={importSaveCat} onChange={(e) => setImportSaveCat(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} placeholder="atau kategori baru" style={{ flex: 1, minHeight: 34, border: '1px solid var(--gray-300)', borderRadius: 6, padding: '0 10px', fontFamily: 'ui-monospace,monospace', fontSize: 11 }} />
                </div>
              )}
            </div>
            {importMsg && <div style={{ color: importMsg.startsWith('❌') ? 'var(--danger)' : 'var(--success)', fontSize: 12, marginTop: 10, padding: 8, background: importMsg.startsWith('❌') ? 'var(--danger-soft)' : 'var(--success-soft)', borderRadius: 6 }}>{importMsg}</div>}
            <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
              <button type="button" onClick={() => setImportIdx(null)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid var(--gray-300)', background: 'var(--surface)', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={runImport} disabled={!importText.trim()} style={{ flex: 1, minHeight: 44, background: importText.trim() ? 'var(--success)' : 'var(--gray-400)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: importText.trim() ? 'pointer' : 'default' }}>Import {parseOpts(importText).length} opsi</button>
            </div>
          </div>
        </div>
      )}

      {masterPreview && (
        <div onClick={() => setMasterPreview(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, padding: 20, width: '100%', maxWidth: 480, maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <h3 style={{ margin: 0, fontSize: 16 }}>👁 Preview: {masterPreview.src}</h3>
              <button type="button" onClick={() => setMasterPreview(null)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: 'var(--gray-600)' }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginBottom: 8 }}>{masterPreview.items.length} opsi aktif. Yang PIC akan lihat di form:</div>
            <div style={{ overflowY: 'auto', border: '1px solid var(--gray-200)', borderRadius: 8 }}>
              {masterPreview.items.map((o, i) => <div key={i} style={{ padding: '8px 12px', borderTop: i ? '1px solid var(--gray-200)' : 0, fontSize: 13 }}>{o}</div>)}
              {masterPreview.items.length === 0 && <div style={{ padding: 20, textAlign: 'center', color: 'var(--gray-600)', fontSize: 13 }}>Master kosong. Tambah data di Admin → Master Data dulu.</div>}
            </div>
          </div>
        </div>
      )}

      {showNew && (
        <div onClick={() => setShowNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.5)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 14, padding: 24, width: '100%', maxWidth: 480 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h2 style={{ margin: 0, fontSize: 18 }}>Buat Form Baru</h2>
              <button type="button" onClick={() => setShowNew(false)} style={{ background: 'transparent', border: 0, fontSize: 24, cursor: 'pointer', color: 'var(--gray-600)', lineHeight: 1 }}>×</button>
            </div>
            <div style={{ fontSize: 12, color: 'var(--gray-600)', marginBottom: 14 }}>Form baru akan muncul di menu PIC dan dashboard SPV otomatis. Kode harus unik dan hanya huruf kecil/angka/underscore.</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Kode unik *
                <input value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '') })} placeholder="mis. inspeksi, audit_5r, komplain" style={{ width: '100%', minHeight: 40, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, fontFamily: 'ui-monospace,monospace', boxSizing: 'border-box' }} autoFocus />
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Nama tampilan *
                <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="mis. Inspeksi Harian, Audit 5R" style={{ width: '100%', minHeight: 40, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }} />
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>
                Kategori menu PIC
                <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 400, marginTop: 2 }}>Form akan muncul di Beranda PIC dalam section ini</div>
                <select value={draft.group_name} onChange={(e) => setDraft({ ...draft, group_name: e.target.value })} style={{ width: '100%', minHeight: 40, border: '1px solid var(--gray-300)', borderRadius: 8, padding: '0 12px', marginTop: 4, boxSizing: 'border-box' }}>
                  {Array.from(new Set(['LAPORAN', 'OPERASIONAL', 'CHECKER', 'PK_NCUP', 'QC', 'UTILITY', ...groups.map((g) => g.name)])).map((g) => <option key={g} value={g}>{g}</option>)}
                </select>
                <input value={draft.group_name} onChange={(e) => setDraft({ ...draft, group_name: e.target.value })} placeholder="Atau ketik kategori baru" style={{ width: '100%', minHeight: 36, border: '1px solid var(--gray-200)', borderRadius: 6, padding: '0 10px', marginTop: 4, fontSize: 12, boxSizing: 'border-box' }} />
              </label>
              <div style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-soft)', borderRadius: 8, padding: 12, fontSize: 12, color: 'var(--gray-900)' }}>
                <b>📍 Nanti akan muncul:</b><br />
                <div style={{ marginTop: 6 }}>PIC → Beranda → <b>{draft.group_name || 'LAPORAN'}</b> → <b style={{ color: toneColors[draft.tone || 'blue'] }}>{draft.name || 'Nama form'}</b></div>
                <div style={{ marginTop: 6, color: 'var(--gray-500)', fontSize: 11 }}>Default: terlihat oleh semua PIC aktif. Atur pembatasan di <b>Admin → User & Akses</b> jika perlu.</div>
              </div>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Warna tema
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  {tones.map((t) => {
                    const colorMap: Record<string, string> = { blue: 'var(--accent)', green: 'var(--success)', orange: 'var(--warning)', purple: '#7351b5', amber: 'var(--warning)', red: 'var(--danger)' };
                    return (
                      <button key={t} type="button" onClick={() => setDraft({ ...draft, tone: t })} style={{ width: 40, height: 40, border: draft.tone === t ? '3px solid var(--gray-900)' : '1px solid var(--gray-300)', background: colorMap[t], borderRadius: 8, cursor: 'pointer' }} title={t} />
                    );
                  })}
                </div>
              </label>
              <label style={{ fontSize: 12, fontWeight: 600 }}>Icon menu
                <div style={{ fontSize: 11, color: 'var(--gray-500)', fontWeight: 400, marginTop: 2, marginBottom: 6 }}>Icon tampil di sidebar, Beranda PIC, dan kartu laporan</div>
                <IconPicker value={draft.icon} onChange={(v) => setDraft({ ...draft, icon: v })} />
              </label>
              {newErr && <div style={{ color: 'var(--danger)', fontSize: 12 }}>{newErr}</div>}
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 20 }}>
              <button type="button" onClick={() => setShowNew(false)} style={{ minHeight: 44, padding: '0 20px', border: '1px solid var(--gray-300)', background: 'var(--surface)', borderRadius: 8, fontWeight: 600, cursor: 'pointer' }}>Batal</button>
              <button type="button" onClick={createTpl} style={{ flex: 1, minHeight: 44, background: 'var(--success)', color: '#fff', border: 0, borderRadius: 8, fontWeight: 700, cursor: 'pointer' }}>Buat & Mulai Edit Field</button>
            </div>
          </div>
        </div>
      )}

      {masterPickerIdx !== null && (
        <MasterSourcePicker
          value={fields[masterPickerIdx]?.options_json?.source || null}
          onChange={(src) => updF(masterPickerIdx, { options_json: { source: src } })}
          onClose={() => setMasterPickerIdx(null)}
        />
      )}

      {typePickerIdx !== null && (
        <FieldTypePicker
          current={fields[typePickerIdx]?.field_type}
          onPick={(type) => updF(typePickerIdx, { field_type: type, options_json: ['select','radio','checkbox'].includes(type) ? (fields[typePickerIdx]?.options_json || { options: [] }) : null })}
          onClose={() => setTypePickerIdx(null)}
        />
      )}

      {showLogicEditor && sel && (
        <ConditionalLogicEditor
          rules={rules}
          fields={fields.map((f) => ({ field_key: f.field_key, label: f.label, field_type: f.field_type }))}
          onChange={(newRules) => { setRules(newRules); toast.success('Logic rules disimpan. Simpan field untuk apply.'); }}
          onClose={() => setShowLogicEditor(false)}
        />
      )}

      {showLibrary && (
        <TemplateLibrary onImport={importFromLibrary} onClose={() => setShowLibrary(false)} />
      )}

      {showVersionDiff && sel && (
        <VersionDiffViewer templateId={sel.id} onClose={() => setShowVersionDiff(false)} />
      )}

      {/* Floating Logic button — kanan bawah sebelah FAB */}
      {sel && !preview && fields.length > 1 && (
        <button type="button" onClick={() => setShowLogicEditor(true)} title="Edit Logic & Rules" style={{
          position: 'fixed', bottom: 32, right: 100, zIndex: 50,
          height: 42, padding: '0 14px',
          borderRadius: 21,
          background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
          color: '#fff', border: 0, cursor: 'pointer',
          display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, fontWeight: 700,
          boxShadow: '0 8px 24px rgba(139,92,246,.35), 0 3px 10px rgba(139,92,246,.2)'
        }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/></svg>
          Logic {rules.length > 0 && <span style={{ background: 'rgba(255,255,255,.25)', padding: '1px 7px', borderRadius: 10, fontSize: 10, marginLeft: 2 }}>{rules.length}</span>}
        </button>
      )}

      {/* Keyboard shortcuts hint bar — floating bottom-left */}
      {sel && !preview && fields.length > 0 && (
        <div style={{ position: 'fixed', bottom: 20, left: 260, zIndex: 40, background: 'rgba(17,24,39,0.92)', color: '#fff', padding: '8px 14px', borderRadius: 24, fontSize: 11, display: 'flex', alignItems: 'center', gap: 14, backdropFilter: 'blur(6px)', boxShadow: '0 10px 30px rgba(0,0,0,0.2)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.15)', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 10 }}>Ctrl+Shift+N</kbd> Tambah</span>
          <span style={{ opacity: 0.4 }}>·</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.15)', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 10 }}>Ctrl+D</kbd> Duplikat</span>
          <span style={{ opacity: 0.4 }}>·</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.15)', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 10 }}>Ctrl+S</kbd> Simpan</span>
          <span style={{ opacity: 0.4 }}>·</span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><kbd style={{ padding: '2px 6px', background: 'rgba(255,255,255,0.15)', borderRadius: 4, fontFamily: 'ui-monospace,monospace', fontSize: 10 }}>Esc</kbd> Tutup edit</span>
        </div>
      )}
    </Shell>
  );
}
