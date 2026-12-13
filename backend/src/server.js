import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectWithRetry } from './config/db.js';
import { providerStatus } from './providers/index.js';

createApp().listen(env.port, '0.0.0.0', () => {
  const p = providerStatus();
  console.log(`[api] listening on :${env.port}`);
  console.log(`[api] speech: ${p.stt.model ?? 'device only (SARVAM_API_KEY not set)'} | understanding: ${p.intent.model} | voice: ${p.tts.model ?? 'device only'}`);
});
connectWithRetry();
