import { env } from '../config/env.js';
import { INTENT_SCHEMA, intentPrompt } from '../assistant/intentSchema.js';

/** Optional second IntentUnderstandingProvider, carried over from VoiceLedger. Used only when ANTHROPIC_API_KEY is set. */
export const anthropicIntent = {
  name: 'anthropic', model: () => env.anthropicModel,
  async understand(transcript, context) {
    const [system, user] = intentPrompt(transcript, context);
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.anthropicApiKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model: env.anthropicModel, max_tokens: 700, system: `${system.content}\nJSON schema:\n${JSON.stringify(INTENT_SCHEMA)}`, messages: [{ role: 'user', content: user.content }] }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`LLM HTTP ${res.status}`);
    const text = ((await res.json()).content ?? []).filter((b) => b.type === 'text').map((b) => b.text).join('');
    return JSON.parse(text.replace(/```json|```/g, '').trim());
  },
};
