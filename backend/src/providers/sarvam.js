import { env } from '../config/env.js';
import { INTENT_SCHEMA, intentPrompt } from '../assistant/intentSchema.js';

/** Contracts verified against docs.sarvam.ai on 13 Dec 2026. The key is only ever used here, on the server. */
export class ProviderError extends Error {
  constructor(message, { status = 0, code = 'PROVIDER_ERROR' } = {}) { super(message); this.status = status; this.code = code; }
}

const RETRY = new Set([429, 500, 502, 503]);
async function call(path, { body, timeout, retries = 1 }) {
  for (let attempt = 0; ; attempt++) {
    const form = body instanceof FormData;
    let res;
    try {
      res = await fetch(env.sarvamBaseUrl + path, {
        method: 'POST', headers: { 'api-subscription-key': env.sarvamApiKey, ...(form ? {} : { 'content-type': 'application/json' }) },
        body: form ? body : JSON.stringify(body), signal: AbortSignal.timeout(timeout),
      });
    } catch (e) {
      throw new ProviderError(e.name === 'TimeoutError' ? 'Sarvam did not answer in time' : 'Sarvam could not be reached', { code: 'PROVIDER_UNREACHABLE' });
    }
    if (res.ok) return res.json();
    if (RETRY.has(res.status) && attempt < retries) { await new Promise((r) => setTimeout(r, 400 * 2 ** attempt)); continue; }
    const code = { 402: 'PROVIDER_NO_CREDITS', 403: 'PROVIDER_BAD_KEY', 429: 'PROVIDER_BUSY' }[res.status] ?? 'PROVIDER_ERROR';
    throw new ProviderError(`Sarvam answered ${res.status}`, { status: res.status, code });
  }
}

/** SpeechToTextProvider */
export const sarvamSTT = {
  name: 'sarvam', model: () => env.sarvamSttModel,
  async transcribe(audio, { mimeType, keyterms = [] }) {
    const form = new FormData();
    const ext = /webm/.test(mimeType) ? 'webm' : /ogg/.test(mimeType) ? 'ogg' : /wav/.test(mimeType) ? 'wav' : /mpeg|mp3/.test(mimeType) ? 'mp3' : /aac/.test(mimeType) ? 'aac' : 'm4a';
    form.append('file', new Blob([audio], { type: mimeType.split(';')[0] }), `speech.${ext}`);
    form.append('model', env.sarvamSttModel);
    form.append('mode', 'transcribe');
    form.append('language_code', 'unknown'); // auto-detect, so mixed and unexpected languages still work
    const terms = keyterms.map((k) => k.slice(0, 64)).slice(0, 50);
    if (terms.length && env.sarvamSttModel === 'saaras:v4') form.append('keyterms', JSON.stringify(terms));
    const r = await call('/speech-to-text', { body: form, timeout: 20000 });
    return { transcript: String(r.transcript ?? '').trim(), language: r.language_code ?? null, confidence: r.language_probability ?? null };
  },
};

/** IntentUnderstandingProvider */
export const sarvamIntent = {
  name: 'sarvam', model: () => env.sarvamChatModel,
  async understand(transcript, context) {
    const r = await call('/v2/chat/completions', {
      timeout: 9000, retries: 0,
      body: {
        model: env.sarvamChatModel, temperature: 0.1, max_tokens: 700, reasoning_effort: 'none', // extraction needs speed, not long reasoning
        messages: intentPrompt(transcript, context),
        response_format: { type: 'json_schema', json_schema: { name: 'shop_intent', strict: true, schema: INTENT_SCHEMA } },
      },
    });
    const content = r.choices?.[0]?.message?.content;
    if (!content) throw new ProviderError('Sarvam returned no structured answer');
    return JSON.parse(content.replace(/^```(?:json)?|```$/g, '').trim());
  },
};

/** TextToSpeechProvider */
export const sarvamTTS = {
  name: 'sarvam', model: () => env.sarvamTtsModel,
  async speak(text, locale) {
    const r = await call('/text-to-speech', {
      timeout: 12000,
      body: { text: text.slice(0, 2500), language_code: locale, model: env.sarvamTtsModel, output_audio_codec: 'mp3', speech_sample_rate: 24000, pace: 0.9, ...(env.sarvamTtsSpeaker ? { speaker: env.sarvamTtsSpeaker } : {}) },
    });
    if (!r.audios?.[0]) throw new ProviderError('Sarvam returned no audio');
    return { audio: Buffer.from(r.audios[0], 'base64'), mimeType: 'audio/mpeg' };
  },
};

/** TranslationProvider: only used for languages without built-in reply templates. */
export const sarvamTranslate = {
  name: 'sarvam', model: () => 'mayura:v1',
  async translate(text, locale) {
    const r = await call('/translate', { timeout: 6000, retries: 0, body: { input: text.slice(0, 1000), source_language_code: 'en-IN', target_language_code: locale, model: 'mayura:v1', mode: 'modern-colloquial' } });
    return String(r.translated_text ?? '');
  },
};
