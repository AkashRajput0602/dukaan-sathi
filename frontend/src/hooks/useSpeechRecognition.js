import { useCallback, useEffect, useRef, useState } from 'react';

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

/**
 * Wraps the browser SpeechRecognition API (real microphone input; no mock).
 * onFinal(text, confidence) fires once when the utterance ends with recognised text.
 */
export function useSpeechRecognition({ lang, onFinal }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState(null);
  const recRef = useRef(null);
  const finalRef = useRef({ text: '', confidence: 1 });
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const supported = !!SR;

  const start = useCallback(() => {
    setError(null);
    if (!SR) return setError('unsupported');
    if (!window.isSecureContext) return setError('insecure');
    try { recRef.current?.abort(); } catch { /* ignore */ }

    const rec = new SR();
    rec.lang = lang;
    rec.interimResults = true;
    rec.continuous = false;
    rec.maxAlternatives = 1;
    finalRef.current = { text: '', confidence: 1 };
    setInterim('');

    rec.onstart = () => setListening(true);
    rec.onresult = (e) => {
      let interimText = '';
      let finalText = '';
      let conf = 1;
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) { finalText += r[0].transcript; conf = Math.min(conf, r[0].confidence || 1); }
        else interimText += r[0].transcript;
      }
      if (finalText) finalRef.current = { text: finalText.trim(), confidence: conf };
      setInterim(finalText ? '' : interimText);
    };
    rec.onerror = (e) => setError(e.error || 'unknown');
    rec.onend = () => {
      setListening(false);
      setInterim('');
      const { text, confidence } = finalRef.current;
      finalRef.current = { text: '', confidence: 1 };
      if (text) onFinalRef.current?.(text, confidence);
    };
    try { rec.start(); recRef.current = rec; } catch (err) { setError(err?.name === 'InvalidStateError' ? 'aborted' : 'unknown'); }
  }, [lang]);

  const stop = useCallback(() => { try { recRef.current?.stop(); } catch { /* ignore */ } }, []);
  useEffect(() => () => { try { recRef.current?.abort(); } catch { /* ignore */ } }, []);

  return { supported, listening, interim, error, start, stop, clearError: () => setError(null) };
}
