import { Product } from '../models/Product.js';
import { HttpError } from '../middleware/errorHandler.js';
import * as engine from '../assistant/engine.js';
import { ProviderError, speechToText, textToSpeech } from '../providers/index.js';
import { LANGUAGES, languageOf } from '../providers/languages.js';
import { asString, requireObjectId } from '../services/queryParams.js';

const SOURCES = ['voice', 'typed', 'device'];
const open = (req, from = req.body) => {
  const lang = asString(from?.language, 5);
  return engine.loadSession(req.business, asString(from?.sessionId, 24), LANGUAGES.some((l) => l.code === lang) ? lang : null);
};
const providerFailure = (e, what) => new HttpError(e.code === 'PROVIDER_BUSY' ? 429 : 502, e.code ?? 'PROVIDER_ERROR', `${what} is not available right now. You can type or use the phone's own speech instead.`);

/** Text from typing or from the device's own speech recognition. */
export async function text(req, res) {
  const source = SOURCES.includes(req.body?.source) ? req.body.source : 'typed';
  res.json(await engine.handleText(req.business, await open(req), asString(req.body?.text, 500), { source }));
}

/** Audio in, full assistant answer out. The audio is passed to the speech provider and never stored. */
export async function audio(req, res) {
  const stt = speechToText();
  if (!stt) throw new HttpError(503, 'STT_NOT_CONFIGURED', 'Sarvam speech recognition is not set up on the server. Use the device speech option.');
  if (!Buffer.isBuffer(req.body) || req.body.length < 800) throw new HttpError(400, 'AUDIO_EMPTY', 'We did not hear anything. Hold the button a little longer and speak.');
  const names = await Product.find({ businessId: req.business._id, active: true }).sort({ updatedAt: -1 }).limit(45).distinct('name');
  let heard;
  try { heard = await stt.transcribe(req.body, { mimeType: req.headers['content-type'], keyterms: names }); } catch (e) { if (e instanceof ProviderError) throw providerFailure(e, 'Speech recognition'); throw e; }
  if (!heard.transcript) throw new HttpError(422, 'NO_SPEECH', 'We did not hear any words. Please try again.');
  const out = await engine.handleText(req.business, await open(req, req.query), heard.transcript, { source: 'voice' });
  res.json({ ...out, speech: { provider: stt.name, model: stt.model(), language: heard.language, confidence: heard.confidence } });
}

export async function confirm(req, res) { res.json(await engine.confirm(req.business, await open(req), asString(req.body?.operationId, 60), { source: asString(req.body?.source, 10) })); }
export async function choose(req, res) { res.json(await engine.choose(req.business, await open(req), asString(req.body?.optionId, 120))); }
export async function cancel(req, res) { res.json(await engine.cancel(req.business, await open(req))); }
export async function activeProduct(req, res) { res.json(await engine.setActiveProduct(req.business, await open(req), requireObjectId(req.body?.productId, 'product'))); }

/** Speaks a reply. 503 tells the client to use the device voice or show text only. */
export async function speak(req, res) {
  const tts = textToSpeech(), lang = languageOf(asString(req.body?.language, 5)), say = asString(req.body?.text, 1000);
  if (!say) throw new HttpError(400, 'TEXT_EMPTY', 'Nothing to speak.');
  if (!tts || !lang.tts) throw new HttpError(503, 'TTS_NOT_CONFIGURED', 'Sarvam speech output is not set up on the server.');
  try { const a = await tts.speak(say, lang.locale); res.type(a.mimeType).send(a.audio); } catch (e) { if (e instanceof ProviderError) throw providerFailure(e, 'Speech output'); throw e; }
}
