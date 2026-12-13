import { useEffect } from 'react';
import { langByCode } from '../voice/languages.js';

/** Reading aid from VoiceLedger: speaks the text under the pointer or focus. Off unless the owner turns it on. */
export function useHoverSpeech(enabled, language) {
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!enabled || !synth) return undefined;
    const locale = langByCode(language).speech;
    let last = '';
    const read = (e) => {
      const el = e.target?.closest?.('button,a,label,h1,h2,h3,p,th,td,li');
      if (!el || el.closest('[data-no-speak]')) return;
      const text = (el.innerText || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ');
      if (!text || text.length > 220 || text === last) return;
      last = text; synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = locale; u.voice = synth.getVoices().find((v) => v.lang.replace('_', '-').startsWith(language)) ?? null;
      synth.speak(u);
    };
    document.addEventListener('pointerover', read); document.addEventListener('focusin', read);
    return () => { document.removeEventListener('pointerover', read); document.removeEventListener('focusin', read); synth.cancel(); };
  }, [enabled, language]);
}
