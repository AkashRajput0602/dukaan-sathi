import { env } from '../config/env.js';
import { sarvamIntent, sarvamSTT, sarvamTranslate, sarvamTTS, ProviderError } from './sarvam.js';
import { anthropicIntent } from './anthropic.js';
import { parseIntent } from '../assistant/ruleIntent.js';
import { validateIntent } from '../assistant/intentSchema.js';
import { languageOf } from './languages.js';

const sarvam = () => Boolean(env.sarvamApiKey);

/** Built-in parser: keyword and number-word rules. Not an AI model, and always labelled as such to the user. */
const ruleIntent = { name: 'rules', model: () => 'built-in rules', understand: async (t, ctx) => parseIntent(t, ctx) };

export const speechToText = () => (sarvam() ? sarvamSTT : null);
export const textToSpeech = () => (sarvam() ? sarvamTTS : null);
const intentChain = () => [sarvam() && sarvamIntent, env.anthropicApiKey && anthropicIntent, ruleIntent].filter(Boolean);

/** Tries each provider in order. A failed or malformed AI answer falls through to the next, ending with local rules. */
export async function understand(transcript, context) {
  let note = sarvam() ? null : 'SARVAM_NOT_CONFIGURED';
  for (const p of intentChain()) {
    try {
      return { ...validateIntent(await p.understand(transcript, context), transcript), engine: p.name, engineNote: note };
    } catch (e) {
      if (p === ruleIntent) throw e;
      console.warn(`[ai] ${p.name} intent failed (${e.code ?? e.name}); using the next provider`); // never log what was said
      note = e.code ?? 'AI_REQUEST_FAILED';
    }
  }
  return null;
}

/** Languages without built-in replies can only be answered when a translator is connected. */
export const canTranslate = () => Boolean(sarvam());
const cache = new Map();
/** Gives a reply in the owner's language. Without a template or translator the English text is returned and labelled. */
export async function localizeReply(englishText, code) {
  const lang = languageOf(code);
  if (lang.code === 'en' || !sarvam()) return { text: englishText, language: 'en' };
  const key = `${lang.code}|${englishText}`;
  if (!cache.has(key)) {
    try { const t = await sarvamTranslate.translate(englishText, lang.locale); if (cache.size > 500) cache.clear(); cache.set(key, t); } catch { return { text: englishText, language: 'en' }; }
  }
  return { text: cache.get(key) || englishText, language: cache.get(key) ? lang.code : 'en' };
}

export const providerStatus = () => ({
  stt: sarvam() ? { provider: 'sarvam', model: env.sarvamSttModel } : { provider: 'device', model: null },
  intent: { provider: intentChain()[0].name, model: intentChain()[0].model() },
  tts: sarvam() ? { provider: 'sarvam', model: env.sarvamTtsModel } : { provider: 'device', model: null },
});
export { ProviderError };
