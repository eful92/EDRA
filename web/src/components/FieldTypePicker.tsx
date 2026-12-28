// Visual grid picker untuk pilih field type — Google Forms / Typeform style
// Dipakai di AdminBuilder saat ganti tipe field atau tambah field baru

type FieldTypeDef = {
  key: string;
  label: string;
  desc: string;
  icon: JSX.Element;
  color: string;
  bg: string;
};

const FIELD_TYPES: FieldTypeDef[] = [
  { key: 'text',      label: 'Jawaban Singkat', desc: 'Satu baris teks', color: '#2563eb', bg: 'rgba(37,99,235,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="4" y1="7" x2="20" y2="7"/><line x1="9" y1="7" x2="9" y2="20"/><line x1="7" y1="20" x2="11" y2="20"/></svg> },
  { key: 'textarea',  label: 'Paragraf', desc: 'Teks panjang multi-baris', color: '#2563eb', bg: 'rgba(37,99,235,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="14" y2="18"/></svg> },
  { key: 'number',    label: 'Angka', desc: 'Numerik dengan validasi', color: '#8b5cf6', bg: 'rgba(139,92,246,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 7h16M4 12h16M4 17h10"/><text x="18" y="19" fontSize="7" fill="currentColor" fontWeight="700">#</text></svg> },
  { key: 'date',      label: 'Tanggal', desc: 'Date picker', color: '#16a34a', bg: 'rgba(22,163,74,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg> },
  { key: 'time',      label: 'Waktu', desc: 'Time picker', color: '#16a34a', bg: 'rgba(22,163,74,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> },
  { key: 'month',     label: 'Bulan', desc: 'Pilih bulan (YYYY-MM)', color: '#16a34a', bg: 'rgba(22,163,74,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="12" y1="14" x2="12" y2="18"/></svg> },
  { key: 'select',    label: 'Dropdown', desc: 'Pilih satu dari banyak opsi', color: '#0ea5e9', bg: 'rgba(14,165,233,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="6" width="18" height="12" rx="2"/><polyline points="8 11 12 15 16 11"/></svg> },
  { key: 'radio',     label: 'Pilihan Ganda', desc: 'Radio button, 1 pilihan', color: '#0ea5e9', bg: 'rgba(14,165,233,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4" fill="currentColor"/></svg> },
  { key: 'checkbox',  label: 'Kotak Centang', desc: 'Multi-select checkbox', color: '#0ea5e9', bg: 'rgba(14,165,233,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="3"/><polyline points="8 12 11 15 16 9"/></svg> },
  { key: 'photo',     label: 'Unggah Foto', desc: 'Upload foto ke Drive', color: '#f59e0b', bg: 'rgba(245,158,11,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z"/><circle cx="12" cy="13" r="4"/></svg> },
  { key: 'signature', label: 'Tanda Tangan', desc: 'Sign pad digital', color: '#f59e0b', bg: 'rgba(245,158,11,.1)',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 19H4a2 2 0 010-4h16a2 2 0 010 4z"/><path d="M4 15s4-10 8-10 4 6 4 6"/></svg> },
];

export default function FieldTypePicker({ current, onPick, onClose }: { current?: string; onPick: (type: string) => void; onClose: () => void }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 2000, padding: 16, backdropFilter: 'blur(3px)' }} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 680, maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--gray-200)', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'linear-gradient(135deg, var(--accent), #1e40af)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 700, color: 'var(--gray-900)', letterSpacing: '-0.2px' }}>Pilih Jenis Pertanyaan</div>
            <div style={{ fontSize: 12, color: 'var(--gray-500)', marginTop: 2 }}>11 jenis field tersedia · klik untuk gunakan</div>
          </div>
          <button onClick={onClose} style={{ width: 32, height: 32, border: 'none', background: 'var(--gray-100)', borderRadius: 8, cursor: 'pointer', fontSize: 18 }}>×</button>
        </div>
        <div style={{ padding: 20, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, overflow: 'auto' }}>
          {FIELD_TYPES.map((t) => {
            const active = current === t.key;
            return (
              <button key={t.key} type="button" onClick={() => { onPick(t.key); onClose(); }} style={{
                display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8,
                padding: 14, border: active ? '2px solid ' + t.color : '1.5px solid var(--gray-200)',
                background: active ? t.bg : 'var(--surface)', borderRadius: 11, cursor: 'pointer',
                textAlign: 'left', transition: 'all 0.12s', minHeight: 100
              }}
                onMouseEnter={(e) => { if (!active) { e.currentTarget.style.borderColor = t.color; e.currentTarget.style.background = t.bg; e.currentTarget.style.transform = 'translateY(-1px)'; } }}
                onMouseLeave={(e) => { if (!active) { e.currentTarget.style.borderColor = 'var(--gray-200)'; e.currentTarget.style.background = 'var(--surface)'; e.currentTarget.style.transform = ''; } }}
              >
                <div style={{ width: 36, height: 36, borderRadius: 9, background: t.bg, color: t.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  {t.icon}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 2 }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--gray-500)', lineHeight: 1.4 }}>{t.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
        <div style={{ padding: 14, borderTop: '1px solid var(--gray-200)', fontSize: 11, color: 'var(--gray-500)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>💡 Tip: field <b>select/radio/checkbox</b> bisa link ke Master Data</span>
          <kbd style={{ padding: '3px 8px', background: 'var(--gray-100)', borderRadius: 5, fontSize: 10, fontFamily: 'ui-monospace, monospace' }}>Esc untuk tutup</kbd>
        </div>
      </div>
    </div>
  );
}

export { FIELD_TYPES };
