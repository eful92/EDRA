// Tanya EDRA — Conversational Analytics
// Chat UI dengan rule-based NLP (no LLM), master spreadsheet integration, auto-insight

import { useEffect, useRef, useState } from 'react';
import { useAuth } from '../lib/auth';
import Shell from '../components/Shell';
import InlineChart from '../components/InlineChart';
import { askEdra, type ChartResponse } from '../lib/edraChat';

type ChatMsg =
  | { role: 'user'; text: string; time: string }
  | { role: 'edra'; response: ChartResponse; time: string }
  | { role: 'edra'; error: string; time: string };

const QUICK_PROMPTS = [
  'Pareto penyok per lokasi bulan ini',
  'Trend reject 3 bulan terakhir',
  'Bandingkan muat LA vs Cibitung',
  'Top 5 PIC penyumbang penyok',
  'Total lembur bulan ini',
  'Breakdown checklist harian per area',
];

function now(): string {
  const d = new Date();
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0');
}

export default function DataChat() {
  const { profile } = useAuth();
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);

  async function send(q?: string) {
    const query = (q ?? input).trim();
    if (!query || busy) return;
    const t = now();
    setMsgs((m) => [...m, { role: 'user', text: query, time: t }]);
    setInput(''); setBusy(true);
    try {
      const r = await askEdra(query);
      setMsgs((m) => [...m, { role: 'edra', response: r, time: now() }]);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'edra', error: (e as Error).message || 'Gagal memproses.', time: now() }]);
    } finally {
      setBusy(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  const userInitial = (profile?.full_name || 'U').split(' ').map((x) => x[0]).slice(0, 2).join('').toUpperCase();

  return (
    <Shell>
      <div style={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 120px)', minHeight: 500 }}>
        {/* Header */}
        <div style={{ padding: '18px 0', borderBottom: '1px solid var(--gray-200)', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
            <span style={{ fontSize: 22 }}>💬</span>
            <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.3px', margin: 0 }}>Tanya EDRA</h1>
            <span style={{ fontSize: 10, background: 'linear-gradient(135deg,#c084fc,#8b5cf6)', color: '#fff', padding: '3px 8px', borderRadius: 6, letterSpacing: 1, fontWeight: 700 }}>✨ SMART</span>
          </div>
          <p style={{ fontSize: 12.5, color: 'var(--gray-500)', margin: 0 }}>Tanya pakai bahasa Indonesia. EDRA cari data dari master spreadsheet, bikin chart, dan kasih insight — tanpa LLM, data lokal, private.</p>
        </div>

        {/* Conversation */}
        <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', paddingRight: 8, display: 'flex', flexDirection: 'column', gap: 20 }}>
          {msgs.length === 0 && <EmptyState onPick={(q) => send(q)} />}
          {msgs.map((m, i) => m.role === 'user'
            ? <UserBubble key={i} text={m.text} initial={userInitial} time={m.time} />
            : 'response' in m
              ? <EdraBubble key={i} r={m.response} time={m.time} onSuggest={(q) => send(q)} />
              : <EdraError key={i} error={m.error} time={m.time} />)}
          {busy && <ThinkingBubble />}
        </div>

        {/* Input */}
        <div style={{ paddingTop: 16 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', background: 'var(--surface)', border: '1.5px solid var(--gray-200)', borderRadius: 14, padding: '6px 6px 6px 16px', boxShadow: '0 2px 12px rgba(0,0,0,0.04)' }}>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="Tanya apapun tentang data operasional kamu..."
              style={{ flex: 1, border: 0, outline: 0, background: 'transparent', fontSize: 14, color: 'var(--gray-900)', padding: '10px 0' }}
              autoFocus
              disabled={busy}
            />
            <button type="button" onClick={() => send()} disabled={busy || !input.trim()} style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: busy ? 'wait' : 'pointer', opacity: busy || !input.trim() ? 0.5 : 1, boxShadow: '0 2px 8px rgba(139,92,246,.3)' }}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--gray-400)', textAlign: 'center', marginTop: 8 }}>EDRA memproses data lokal — tidak kirim ke LLM eksternal. Private &amp; secure.</div>
        </div>
      </div>
    </Shell>
  );
}

function UserBubble({ text, initial, time }: { text: string; initial: string; time: string }) {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #fef3c7, #fde68a)', color: '#92400e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flexShrink: 0 }}>{initial}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Kamu <span style={{ fontSize: 11, color: 'var(--gray-400)', fontWeight: 400, marginLeft: 6 }}>{time}</span></div>
        <div style={{ fontSize: 14, lineHeight: 1.6, color: 'var(--gray-900)', fontWeight: 500 }}>{text}</div>
      </div>
    </div>
  );
}

function EdraBubble({ r, time, onSuggest }: { r: ChartResponse; time: string; onSuggest: (q: string) => void }) {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>E</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>EDRA <span style={{ fontSize: 11, color: 'var(--gray-400)', fontWeight: 400, marginLeft: 6 }}>{time}</span></div>

        {/* Thinking chips */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0', fontSize: 11, color: 'var(--gray-600)' }}>
          {r.thinking.map((t, i) => (
            <span key={i} style={{ padding: '3px 8px', background: 'var(--gray-100)', borderRadius: 10, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
              {t}
            </span>
          ))}
        </div>

        {/* Chart card */}
        <div style={{ background: 'var(--gray-50)', border: '1px solid var(--gray-200)', borderRadius: 12, padding: 18, marginTop: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 14 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 700, color: 'var(--gray-900)' }}>{r.title}</div>
              <div style={{ fontSize: 10.5, color: 'var(--gray-500)', marginTop: 2 }}>{r.subtitle}</div>
            </div>
            <div style={{ display: 'flex', gap: 12, fontSize: 10, color: 'var(--gray-500)', textAlign: 'center' }}>
              <div><div style={{ color: 'var(--gray-500)' }}>Total</div><strong style={{ color: 'var(--gray-900)', fontSize: 13, fontWeight: 700 }}>{r.totalCurrent.toLocaleString('id-ID')}</strong></div>
              {r.totalPrev !== undefined && <div><div>vs Prev</div><strong style={{ color: 'var(--gray-700)', fontSize: 13, fontWeight: 700 }}>{r.totalPrev.toLocaleString('id-ID')}</strong></div>}
              {r.totalPrev !== undefined && r.totalPrev > 0 && (() => {
                const c = Math.round(((r.totalCurrent - r.totalPrev) / r.totalPrev) * 100);
                return <div style={{ color: c > 0 ? '#dc2626' : '#15803d' }}><div>Trend</div><strong style={{ fontSize: 13, fontWeight: 700 }}>{c > 0 ? '↑ +' : '↓ '}{Math.abs(c)}%</strong></div>;
              })()}
            </div>
          </div>
          <InlineChart type={r.chartType} data={r.data} height={260} />
        </div>

        {/* Insight lines */}
        {r.insights.length > 0 && (
          <div style={{ background: 'linear-gradient(90deg, rgba(139,92,246,.07), rgba(139,92,246,.02))', borderLeft: '3px solid #8b5cf6', padding: '10px 14px', borderRadius: '0 8px 8px 0', marginTop: 12, fontSize: 12.5, color: 'var(--gray-700)', lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, color: 'var(--gray-900)', marginBottom: 4 }}>🎯 Insight:</div>
            {r.insights.map((ins, i) => (
              <div key={i} style={{ marginTop: i === 0 ? 0 : 4 }} dangerouslySetInnerHTML={{ __html: (i + 1) + '. ' + ins.replace(/\*\*(.+?)\*\*/g, '<strong style="color:var(--gray-900);font-weight:600;">$1</strong>') }} />
            ))}
          </div>
        )}

        {/* Suggestions */}
        {r.suggestions.length > 0 && (
          <div style={{ display: 'flex', gap: 6, marginTop: 12, flexWrap: 'wrap' }}>
            {r.suggestions.map((s, i) => (
              <button key={i} type="button" onClick={() => onSuggest(s)} style={{ padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--gray-200)', borderRadius: 20, fontSize: 11.5, color: 'var(--gray-700)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#8b5cf6" strokeWidth="2.5"><polyline points="9 18 15 12 9 6"/></svg>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function EdraError({ error, time }: { error: string; time: string }) {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #fecaca, #fca5a5)', color: '#991b1b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14, flexShrink: 0 }}>!</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>EDRA <span style={{ fontSize: 11, color: 'var(--gray-400)', fontWeight: 400, marginLeft: 6 }}>{time}</span></div>
        <div style={{ padding: 12, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 10, fontSize: 13, color: '#991b1b', lineHeight: 1.5 }}>{error}</div>
      </div>
    </div>
  );
}

function ThinkingBubble() {
  return (
    <div style={{ display: 'flex', gap: 12 }}>
      <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg, #8b5cf6, #6d28d9)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 14 }}>E</div>
      <div style={{ padding: '10px 14px', background: 'var(--gray-100)', borderRadius: 12, display: 'flex', gap: 4, alignItems: 'center' }}>
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b5cf6', animation: 'pulse 1.4s ease-in-out infinite' }} />
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b5cf6', animation: 'pulse 1.4s ease-in-out 0.2s infinite' }} />
        <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b5cf6', animation: 'pulse 1.4s ease-in-out 0.4s infinite' }} />
        <style>{`@keyframes pulse { 0%, 80%, 100% { opacity: 0.3; transform: scale(0.8); } 40% { opacity: 1; transform: scale(1); } }`}</style>
      </div>
    </div>
  );
}

function EmptyState({ onPick }: { onPick: (q: string) => void }) {
  return (
    <div style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--gray-500)' }}>
      <div style={{ fontSize: 48, marginBottom: 16 }}>💬</div>
      <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--gray-900)', marginBottom: 8 }}>Halo! Tanya apa saja tentang data operasional kamu.</div>
      <div style={{ fontSize: 13, marginBottom: 24, maxWidth: 480, margin: '0 auto 24px' }}>
        Saya ngerti bahasa Indonesia natural. Coba pertanyaan di bawah atau ketik sendiri.
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', maxWidth: 720, margin: '0 auto' }}>
        {QUICK_PROMPTS.map((p) => (
          <button key={p} type="button" onClick={() => onPick(p)} style={{ padding: '8px 14px', background: 'var(--surface)', border: '1px solid var(--gray-200)', borderRadius: 20, fontSize: 12.5, color: 'var(--gray-700)', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#8b5cf6' }}>✨</span> {p}
          </button>
        ))}
      </div>
    </div>
  );
}
