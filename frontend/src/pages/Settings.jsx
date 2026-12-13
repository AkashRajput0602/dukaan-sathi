import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Info } from 'lucide-react';
import { api } from '../services/api.js';
import { useApp } from '../context/AppContext.jsx';
import { LANGUAGES } from '../voice/languages.js';
import { Field, Notice, PageHead } from '../components/ui.jsx';
import { describeSpeechError } from '../voice/speechErrors.js';
import { CURRENCIES, SHOP_TYPES, ZONES } from './Welcome.jsx';

/** Real microphone capture check: opens the mic and shows a live input level. Nothing is recorded or sent. */
function MicTest() {
  const [state, setState] = useState('idle'); // idle | starting | live | error
  const [level, setLevel] = useState(0);
  const [msg, setMsg] = useState('');
  const [device, setDevice] = useState('');
  const ref = useRef({});
  const stop = () => {
    cancelAnimationFrame(ref.current.raf);
    ref.current.stream?.getTracks().forEach((t) => t.stop());
    ref.current.ctx?.close().catch(() => {});
    ref.current = {};
    setState('idle'); setLevel(0);
  };
  useEffect(() => stop, []);
  async function start() {
    setMsg('');
    if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) { setState('error'); return setMsg(describeSpeechError(window.isSecureContext ? 'unsupported' : 'insecure')); }
    setState('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const analyser = ctx.createAnalyser(); analyser.fftSize = 512;
      ctx.createMediaStreamSource(stream).connect(analyser);
      const buf = new Uint8Array(analyser.fftSize);
      ref.current = { stream, ctx };
      setDevice(stream.getAudioTracks()[0]?.label || 'Default microphone');
      const tick = () => {
        analyser.getByteTimeDomainData(buf);
        let peak = 0; for (const v of buf) peak = Math.max(peak, Math.abs(v - 128));
        setLevel(Math.min(100, Math.round((peak / 128) * 160)));
        ref.current.raf = requestAnimationFrame(tick);
      };
      tick(); setState('live');
    } catch (e) {
      setState('error');
      setMsg(describeSpeechError(e.name === 'NotFoundError' ? 'audio-capture' : 'not-allowed'));
    }
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-ghost" onClick={state === 'live' ? stop : start} disabled={state === 'starting'}>{state === 'live' ? 'Stop microphone test' : 'Test microphone'}</button>
        {state === 'live' && <span className="text-xs text-ink-700"><span>Speak, and the bar should move.</span> <span data-no-translate>{device}</span></span>}
      </div>
      {state === 'live' && (
        <div className="mt-3 h-3 w-full max-w-sm overflow-hidden rounded-full bg-ink-100" role="meter" aria-label="Microphone input level" aria-valuemin={0} aria-valuemax={100} aria-valuenow={level}>
          <div className="h-full rounded-full bg-gain-600 transition-[width] duration-75" style={{ width: `${level}%` }} />
        </div>
      )}
      {msg && <div className="mt-3"><Notice tone="error">{msg}</Notice></div>}
      <p className="mt-2 text-xs text-ink-700">Nothing is recorded or sent.</p>
    </div>
  );
}

const Row = ({ ok, label, children }) => (
  <li className="flex items-start gap-3 py-2.5">{ok ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-gain-600" aria-label="Connected" /> : <Info className="mt-0.5 h-5 w-5 shrink-0 text-due-600" aria-label="Not connected" />}<div><p className="text-sm font-semibold">{label}</p><p className="text-xs text-ink-700">{children}</p></div></li>
);
const Check = ({ checked, onChange, label, hint }) => <label className="flex items-start gap-3 py-1 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span><span className="font-medium">{label}</span>{hint && <span className="block text-xs text-ink-700">{hint}</span>}</span></label>;

export default function Settings() {
  const { business, saveBusiness, speakReplies, setSpeakReplies, hoverSpeech, setHoverSpeech, config, refresh, showToast } = useApp();
  const [f, setF] = useState(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const v = f ?? business, p = config?.providers;
  const set = (k) => (e) => setF({ ...v, [k]: e.target.value });
  const attempt = async (fn, done) => { setBusy(true); setError(''); try { await fn(); refresh(); showToast(done); } catch (e) { setError(e.message); } finally { setBusy(false); } };
  const lang = config?.languages.find((l) => l.code === business.language);
  const opts = (list, value) => [...new Set([...list, value])].map((c) => <option key={c} value={c}>{c}</option>);
  return (
    <>
      <PageHead title="Settings" />
      {error && <Notice tone="error">{error}</Notice>}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form className="card space-y-4 p-4" onSubmit={(e) => { e.preventDefault(); attempt(() => saveBusiness({ name: v.name, ownerName: v.ownerName, category: v.category, currency: v.currency, timezone: v.timezone }).then(() => setF(null)), 'Settings saved'); }}>
          <h2 className="font-semibold">Your shop</h2>
          <Field label="Shop name" id="s-shop"><input id="s-shop" required className="field" maxLength={80} value={v.name} onChange={set('name')} /></Field>
          <Field label="Your name (optional)" id="s-own"><input id="s-own" className="field" maxLength={80} value={v.ownerName} onChange={set('ownerName')} /></Field>
          <Field label="Type of shop" id="s-cat"><select id="s-cat" className="field" value={v.category} onChange={set('category')}>{opts(SHOP_TYPES, v.category)}</select></Field>
          <div className="grid grid-cols-2 gap-3"><Field label="Currency" id="s-cur"><select id="s-cur" className="field" value={v.currency} onChange={set('currency')}>{opts(CURRENCIES, v.currency)}</select></Field><Field label="Time zone" id="s-tz"><select id="s-tz" className="field" value={v.timezone} onChange={set('timezone')}>{opts(ZONES, v.timezone)}</select></Field></div>
          <button className="btn-primary" disabled={busy || !f}>Save</button>
        </form>

        <section className="card space-y-4 p-4">
          <h2 className="font-semibold">Language and voice</h2>
          <Field label="Language" id="s-lang"><select id="s-lang" data-no-translate className="field" value={business.language} disabled={busy} onChange={(e) => attempt(() => saveBusiness({ language: e.target.value }), 'Settings saved')}>{LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native} ({l.name})</option>)}</select></Field>
          {lang && !lang.ui && <Notice tone="warn">Most menus are still in English for this language. You can speak in it, and replies are translated when Sarvam AI is connected.</Notice>}
          <Check checked={speakReplies} onChange={setSpeakReplies} label="Read replies aloud" />
          <Check checked={hoverSpeech} onChange={setHoverSpeech} label="Read text aloud when I point to it" hint="Uses the voices installed on this device." />
          <div><h3 className="mb-2 text-sm font-semibold">Check the microphone</h3><MicTest /></div>
        </section>

        <section className="card p-4">
          <h2 className="font-semibold">Connections</h2>
          <ul className="divide-y divide-ink-100">
            <Row ok={config?.dbConnected} label="Database">{config?.dbConnected ? 'Connected' : 'Not connected'}</Row>
            <Row ok={p?.stt.provider === 'sarvam'} label="Hearing you">{p?.stt.provider === 'sarvam' ? <span data-no-translate>Sarvam AI, {p.stt.model}</span> : 'Sarvam AI is not connected. This browser’s own speech recognition is used.'}</Row>
            <Row ok={p && p.intent.provider !== 'rules'} label="Understanding what you mean">{p?.intent.provider === 'rules' ? 'Built-in rules, not an AI model.' : <span data-no-translate>{p?.intent.model}</span>}</Row>
            <Row ok={p?.tts.provider === 'sarvam'} label="Spoken replies">{p?.tts.provider === 'sarvam' ? <span data-no-translate>Sarvam AI, {p.tts.model}</span> : 'This device’s own voice is used.'}</Row>
          </ul>
          <div className="mt-3 border-t border-ink-100 pt-3"><Check checked={business.externalLookup} onChange={(on) => attempt(() => saveBusiness({ externalLookup: on }), 'Settings saved')} label="Look up unknown barcodes online" hint="Sends only the barcode number to Open Food Facts, a public catalogue." /></div>
        </section>

        <section className="card space-y-3 p-4">
          <h2 className="font-semibold">Sample data</h2>
          <p className="text-sm text-ink-700">Fills an empty shop with 35 days of sample entries, all marked as samples. They can be removed until you add your first real entry.</p>
          <div className="flex flex-wrap gap-2"><button className="btn-ghost" disabled={busy} onClick={() => attempt(api.seedDemo, 'Sample data added')}>Add sample data</button><button className="btn-ghost" disabled={busy} onClick={() => attempt(api.clearDemo, 'Sample data removed')}>Remove sample data</button></div>
        </section>
      </div>
    </>
  );
}
