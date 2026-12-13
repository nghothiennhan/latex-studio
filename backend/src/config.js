import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readPositiveInt(name, fallback, min = 1, max = Number.MAX_SAFE_INTEGER) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

export function loadConfig() {
  const allowedOriginsRaw = (process.env.ALLOWED_ORIGINS || '*').trim();
  const allowedOrigins =
    allowedOriginsRaw === '*'
      ? '*'
      : allowedOriginsRaw
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

  return {
    port: readPositiveInt('PORT', 7860, 1, 65535),
    compileTimeoutMs: readPositiveInt('COMPILE_TIMEOUT_MS', 60_000, 5_000, 180_000),
    maxConcurrentCompiles: readPositiveInt('MAX_CONCURRENT_COMPILES', 4, 1, 16),
    maxQueueLength: readPositiveInt('MAX_QUEUE_LENGTH', 20, 1, 100),
    maxFiles: readPositiveInt('MAX_FILES', 200, 1, 1000),
    maxTotalBytes: readPositiveInt('MAX_TOTAL_BYTES', 30 * 1024 * 1024, 1024 * 1024, 100 * 1024 * 1024),
    maxLogBytes: readPositiveInt('MAX_LOG_BYTES', 512 * 1024, 16 * 1024, 4 * 1024 * 1024),
    rateLimitWindowMs: readPositiveInt('RATE_LIMIT_WINDOW_MS', 60_000, 1_000, 3_600_000),
    rateLimitMax: readPositiveInt('RATE_LIMIT_MAX', 30, 1, 1000),
    allowedOrigins,
    apiKey: (process.env.API_KEY || '').trim(),
    securityDir: path.resolve(__dirname, '..', 'security'),
  };
}
