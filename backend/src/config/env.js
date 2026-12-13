import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Local development reads the repository's .env; Docker passes variables directly.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile?.(envFile);

const DEV_ORIGINS = ['http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000'];
const str = (k, d = '') => { const v = (process.env[k] ?? '').trim(); return !v || v === 'your-api-key-here' ? d : v; };

export const env = {
  port: Number(process.env.PORT) || 5000,
  mongoUri: str('MONGODB_URI', 'mongodb://127.0.0.1:27027/dukaan_saathi?replicaSet=rs0'),
  sarvamApiKey: str('SARVAM_API_KEY'),
  sarvamBaseUrl: str('SARVAM_BASE_URL', 'https://api.sarvam.ai'),
  sarvamSttModel: str('SARVAM_STT_MODEL', 'saaras:v4'),
  sarvamChatModel: str('SARVAM_CHAT_MODEL', 'sarvam-105b'),
  sarvamTtsModel: str('SARVAM_TTS_MODEL', 'bulbul:v4-flash'),
  sarvamTtsSpeaker: str('SARVAM_TTS_SPEAKER'), // empty = the model's own default voice
  anthropicApiKey: str('ANTHROPIC_API_KEY'),
  anthropicModel: str('ANTHROPIC_MODEL', 'claude-sonnet-4-6'),
  // Comma-separated allowlist. Default is local development only; '*' must now be set explicitly.
  corsOrigin: str('CORS_ORIGIN', DEV_ORIGINS.join(',')),
  trustProxy: process.env.TRUST_PROXY === '1',
  nodeEnv: process.env.NODE_ENV || 'development',
};
