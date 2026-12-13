import { useCallback, useEffect, useState } from 'react';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;

export function useSpeechSynthesis() {
  const [voices, setVoices] = useState([]);
  useEffect(() => {
    if (!synth) return undefined;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.('voiceschanged', load);
    return () => synth.removeEventListener?.('voiceschanged', load);
  }, []);

  const findVoice = useCallback(
    (speechLang) => {
      const base = speechLang.split('-')[0].toLowerCase();
      const inLang = (code) => voices.find((v) => v.lang.toLowerCase().startsWith(code));
      return voices.find((v) => v.lang.replace('_', '-').toLowerCase() === speechLang.toLowerCase()) || inLang(base) || (base === 'mr' ? inLang('hi') : undefined); // a Hindi voice reads Marathi script; better than silence for someone who cannot read
    },
    [voices]
  );

  /** @returns {'spoken'|'no-voice'|'unsupported'|'error'} */
  const speak = useCallback(
    (text, speechLang) => {
      if (!synth) return 'unsupported';
      const voice = findVoice(speechLang);
      if (!voice) return 'no-voice';
      try {
        synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.88; // a little slower than normal, so amounts are easy to catch
        synth.speak(u);
        return 'spoken';
      } catch {
        return 'error'; // never let a speech failure affect a saved entry
      }
    },
    [findVoice]
  );

  return { supported: !!synth, speak, hasVoiceFor: (l) => !!findVoice(l), voicesLoaded: voices.length > 0 };
}
