import { t as tr } from '../i18n/translate.js';
import { useEffect, useRef, useState } from 'react';
import { Check, Mic, Send, Square, Volume2, X } from 'lucide-react';
import { api } from '../services/api.js';
import { money, qty } from '../services/format.js';
import { TYPE_META } from '../services/catalog.js';
import { useApp } from '../context/AppContext.jsx';
import { useRecorder } from '../hooks/useRecorder.js';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition.js';
import { useSpeechSynthesis } from '../hooks/useSpeechSynthesis.js';
import { LANGUAGES, SAMPLES, langByCode } from '../voice/languages.js';
import { describeSpeechError } from '../voice/speechErrors.js';
import { Notice, Pill, Spinner, TypeBadge } from './ui.jsx';

const KIND_LABEL = { correction: 'Correction', reversal: 'Cancel entry', product_create: 'New product' };
const savedSession = () => { try { return sessionStorage.getItem('ds.session'); } catch { return null; } };
const Row = ({ label, children, strong, words }) => <div className="flex justify-between gap-4 py-1.5 text-sm"><dt className="text-ink-700">{label}</dt><dd {...(words ? {} : { 'data-no-translate': true })} className={`text-right ${strong ? 'text-lg font-bold' : 'font-semibold'}`}>{children}</dd></div>;

function Card({ card }) {
  return (
    <div className="rounded-xl bg-white p-4 ring-2 ring-brand-500">
      <div className="mb-1 flex flex-wrap items-center gap-2">{TYPE_META[card.kind] ? <TypeBadge type={card.kind} /> : <Pill tone="brand">{KIND_LABEL[card.kind] ?? card.kind}</Pill>}{card.isNewProduct && <Pill tone="due">New product</Pill>}</div>
      <dl className="divide-y divide-ink-100">
        {card.before ? <><Row label="Entry">{card.label}</Row><Row label="Now">{card.before}</Row>{card.after && <Row label="Change to" strong>{card.after}</Row>}</> : <>
          {(card.displayName || card.productName) && <Row label="Product">{card.displayName || card.productName}</Row>}
          {card.expenseCategory && <Row label="Category" words>{card.expenseCategory}</Row>}
          {card.customerName && <Row label="Customer">{card.customerName}</Row>}
          {card.quantity != null && <Row label={card.kind === 'adjustment' ? 'Counted' : 'Quantity'}>{qty(card.quantity, card.unit)}</Row>}
          {card.unitPrice != null && card.quantity != null && <Row label={card.usedListPrice ? 'Price (your saved price)' : 'Price'}>{money(card.unitPrice)} / {tr(card.unit)}</Row>}
          {card.totalAmount != null && <Row label="Total" strong>{money(card.totalAmount)}</Row>}
          {card.stockAfter != null && <Row label="Stock after saving">{qty(card.stockBefore)} → {qty(card.stockAfter, card.baseUnit)}</Row>}
        </>}
      </dl>
    </div>
  );
}

/**
 * Voice assistant. Phases: idle, recording, transcribing, processing, plus the server's awaiting_clarification and
 * awaiting_confirmation. Nothing is saved until the owner says or taps yes.
 */
export default function VoicePanel({ open, onClose }) {
  const { language, config, speakReplies, refresh } = useApp();
  const [spoken, setSpoken] = useState(language); // follows what the owner speaks; a change in Settings resets it
  useEffect(() => setSpoken(language), [language]);
  const lang = langByCode(spoken);
  const cloud = config?.providers?.stt.provider === 'sarvam', cloudVoice = config?.providers?.tts.provider === 'sarvam';
  const tts = useSpeechSynthesis();
  const [phase, setPhase] = useState('idle');
  const [turn, setTurn] = useState(null);
  const [log, setLog] = useState([]);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [voiceNote, setVoiceNote] = useState('');
  const [retry, setRetry] = useState(null);
  const session = useRef(savedSession()), audio = useRef(null), bottom = useRef(null), inFlight = useRef(false);

  async function speak({ speech, text, language: code }) {
    const words = speech || text;
    audio.current?.pause(); setVoiceNote('');
    if (!speakReplies) return;
    if (cloudVoice) {
      try { const url = URL.createObjectURL(await api.speak(words, code)); audio.current = new Audio(url); audio.current.onended = () => URL.revokeObjectURL(url); await audio.current.play(); return; } catch { /* fall back to the browser voice */ }
    }
    if (tts.speak(words, langByCode(code).speech) !== 'spoken') setVoiceNote('This device has no voice for your language, so the reply is text only.');
  }

  async function run(nextPhase, action, shown) {
    if (inFlight.current) return;
    inFlight.current = true; setPhase(nextPhase); setError(''); setRetry(null);
    try {
      const r = await action();
      session.current = r.sessionId; try { sessionStorage.setItem('ds.session', r.sessionId); } catch { /* ignore */ }
      const heard = r.transcript ?? shown;
      setLog((l) => [...l, ...(heard ? [{ who: 'me', text: heard }] : []), { who: 'app', text: r.reply.text, reply: r.reply, good: Boolean(r.result) }].slice(-30));
      setTurn(r); setTyped(''); if (r.language) setSpoken(r.language);
      if (r.result) refresh();
      speak(r.reply);
    } catch (e) {
      setError(e.message); speak({ text: tr(e.message), language }); // not everyone can read the message
      if (e.code === 'NETWORK' || e.status >= 500) setRetry(() => () => run(nextPhase, action, shown)); // the same operation id, so safe to repeat
    } finally { inFlight.current = false; setPhase('idle'); }
  }
  const base = () => ({ sessionId: session.current, language: spoken });
  const say = (text, source) => { if (text.trim()) run('processing', () => api.say({ ...base(), text: text.trim(), source })); };
  const act = (name, body, shown) => run('processing', () => api.assistant(name, { ...base(), ...body }), shown);

  const recorder = useRecorder({ onClip: (blob) => run('transcribing', () => api.hear(blob, base())) });
  const browser = useSpeechRecognition({ lang: lang.speech, onFinal: (text) => say(text, 'device') });
  const mic = cloud ? { on: recorder.recording, start: recorder.start, stop: recorder.stop, error: recorder.error, ok: true } : { on: browser.listening, start: browser.start, stop: browser.stop, error: browser.error, ok: browser.supported };

  const hush = useRef(() => {});
  hush.current = () => { recorder.abort(); browser.stop(); audio.current?.pause(); window.speechSynthesis?.cancel(); };
  useEffect(() => { if (!open) hush.current(); }, [open]);
  useEffect(() => { bottom.current?.scrollIntoView({ block: 'nearest' }); }, [log, turn, phase, error]);
  useEffect(() => { if (!open) return undefined; const k = (e) => e.key === 'Escape' && onClose(); document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [open, onClose]);
  if (!open) return null;

  const busy = phase !== 'idle', state = turn?.state;
  const status = mic.on ? 'Listening… tap to finish' : phase === 'transcribing' ? 'Writing down what you said…' : phase === 'processing' ? 'Understanding…' : state === 'awaiting_confirmation' ? 'Say yes to save, or tap Save' : state === 'awaiting_clarification' ? 'Tap and answer' : 'Tap and speak';
  const samples = SAMPLES[spoken] ?? SAMPLES.en;
  const micError = mic.error ? describeSpeechError(mic.error, lang.name) : !mic.ok && describeSpeechError('unsupported');

  return (
    <div className="fixed inset-0 z-40 !m-0 bg-ink-950/40" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section role="dialog" aria-modal="true" aria-label="Voice assistant" className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-ink-50 shadow-xl">
        <header className="flex items-center justify-between border-b border-ink-100 bg-white px-4 py-2">
          <div><h2 className="font-bold">Voice assistant</h2>{config && <p className="text-xs text-ink-700">{cloud ? 'Speech by Sarvam AI' : 'Using this browser’s speech. Sarvam AI is not connected.'}</p>}</div>
          <button className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-ink-50" onClick={onClose} aria-label="Close" autoFocus><X className="h-5 w-5" /></button>
        </header>

        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Language">{LANGUAGES.filter((l) => SAMPLES[l.code] || (cloud && l.code === language)).map((l) => <button key={l.code} data-no-translate lang={l.code} aria-pressed={l.code === spoken} className={`chip !min-h-[44px] ${l.code === spoken ? '!border-brand-600 !bg-brand-600 !text-white' : ''}`} disabled={busy || mic.on} onClick={() => setSpoken(l.code)}>{l.native}</button>)}</div>
          {log.length === 0 && <div><p className="mb-2 text-sm text-ink-700">You can say things like:</p><ul className="space-y-2">{samples.map((s) => <li key={s}><button data-no-translate className="chip w-full justify-start !rounded-lg py-2 text-left" onClick={() => say(s, 'typed')} disabled={busy}>{s}</button></li>)}</ul></div>}
          {log.map((m, i) => <div key={i} data-no-translate className={m.who === 'me' ? 'ml-10 rounded-xl bg-brand-100 p-3 text-sm' : `mr-6 rounded-xl p-3 text-[15px] ${m.good ? 'bg-gain-100 text-gain-600' : 'bg-white ring-1 ring-ink-100'}`}>{m.good && <Check className="mr-1 inline h-4 w-4" aria-label="Saved" />}{m.text}{m.reply && <button className="ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full align-middle hover:bg-ink-50" aria-label={tr('Hear it again')} onClick={() => speak(m.reply)}><Volume2 className="h-5 w-5" /></button>}</div>)}
          {voiceNote && <p className="flex items-center gap-1.5 text-xs text-ink-700"><Volume2 className="h-4 w-4 shrink-0" aria-hidden /><span>{voiceNote}</span></p>}
          {turn?.card && state !== 'idle' && <Card card={turn.card} />}
          {turn?.options?.length > 0 && <div className="flex flex-wrap gap-2">{turn.options.map((o) => <button key={o.id} data-no-translate className="chip !min-h-[44px]" disabled={busy} onClick={() => act('choose', { optionId: o.id }, o.label)}>{o.label}</button>)}</div>}
          {state === 'awaiting_confirmation' && <div className="grid grid-cols-2 gap-2"><button className="btn-ghost" disabled={busy} onClick={() => act('cancel', {})}><X className="h-5 w-5" /><span>Cancel</span></button><button className="btn bg-gain-600 text-white" disabled={busy} onClick={() => act('confirm', { operationId: turn.card.operationId })}><Check className="h-5 w-5" /><span>Save</span></button></div>}
          {error && <Notice tone="error" action={retry && <button className="btn-ghost" onClick={retry}>Try again</button>}>{error}</Notice>}
          {micError && <Notice tone="warn">{micError}</Notice>}
          {turn?.engine === 'rules' && <p className="text-xs text-ink-700">{cloud ? 'Sarvam AI did not answer, so built-in rules understood this sentence.' : 'Understood by built-in rules, not an AI model.'}</p>}
          <div ref={bottom} />
        </div>

        <footer className="border-t border-ink-100 bg-white p-4">
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              {mic.on && <span className="mic-ring absolute inset-0 rounded-full bg-loss-600" aria-hidden />}
              <button disabled={busy || !mic.ok} onClick={() => { setError(''); if (mic.on) mic.stop(); else { audio.current?.pause(); window.speechSynthesis?.cancel(); mic.start(); } }} aria-pressed={mic.on} aria-label={mic.on ? 'Stop listening' : 'Start speaking'}
                className={`relative flex h-20 w-20 items-center justify-center rounded-full text-white disabled:opacity-40 ${mic.on ? 'bg-loss-600' : 'bg-brand-600 hover:bg-brand-700'}`}>{busy ? <Spinner /> : mic.on ? <Square className="h-7 w-7" fill="currentColor" /> : <Mic className="h-9 w-9" />}</button>
            </div>
            <p className="text-sm font-semibold">{mic.on && browser.interim ? <span data-no-translate>{browser.interim}</span> : <span>{status}</span>}</p>
          </div>
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); say(typed, 'typed'); }}>
            <input className="field" aria-label="Type instead" placeholder="Or type here" value={typed} maxLength={500} onChange={(e) => setTyped(e.target.value)} />
            <button className="btn-ghost !px-3" disabled={busy || !typed.trim()} aria-label="Send"><Send className="h-5 w-5" /></button>
          </form>
        </footer>
      </section>
    </div>
  );
}
