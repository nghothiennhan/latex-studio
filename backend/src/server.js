import path from 'node:path';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { CompileQueue, compileProject, detectEnvironment, normalizeEngine } from './compiler.js';
import { ValidationError, extractZipProject, validateJsonFiles } from './security.js';

export function createApp(overrides = {}) {
  const config = { ...loadConfig(), ...overrides };
  const compileQueue = new CompileQueue(config.maxConcurrentCompiles, config.maxQueueLength);
  const compileFn = overrides.compileFn || compileProject;
  const startedAt = Date.now();
  let cachedEnv = null;

  const getEnvInfo = async () => {
    if (!cachedEnv) {
      cachedEnv = overrides.envInfo || (await detectEnvironment());
    }
    return cachedEnv;
  };

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: config.allowedOrigins === '*' ? true : config.allowedOrigins,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
      exposedHeaders: ['X-Compile-Duration-Ms', 'X-Compile-Engine'],
    }),
  );

  // Allow ~45MB JSON body so 30MB binary assets encoded in base64 fit comfortably
  app.use(express.json({ limit: '45mb' }));

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: config.maxTotalBytes,
      files: 1,
    },
  });

  const requireApiKey = (req, res, next) => {
    if (!config.apiKey) return next();
    const headerKey =
      req.headers['x-api-key'] ||
      (typeof req.headers.authorization === 'string' && req.headers.authorization.startsWith('Bearer ')
        ? req.headers.authorization.slice(7).trim()
        : '');
    if (headerKey !== config.apiKey) {
      return res.status(401).json({
        success: false,
        error: 'Thiếu hoặc sai API Key (gửi qua header X-API-Key hoặc Authorization: Bearer).',
      });
    }
    return next();
  };

  const compileLimiter = rateLimit({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'Bạn gửi quá nhiều yêu cầu biên dịch liên tiếp. Vui lòng thử lại sau ít phút.',
    },
  });

  app.get('/', async (_req, res) => {
    const env = await getEnvInfo();
    res.json({
      service: 'LaTeX Studio Compiler Backend',
      status: env.ready ? 'ready' : 'tex-missing',
      engines: env.engines,
      docs: {
        health: 'GET /api/health',
        compileJson: 'POST /api/compile (application/json)',
        compileZip: 'POST /api/compile (multipart/form-data: archive, mainFile, engine)',
      },
    });
  });

  app.get('/api/health', async (_req, res) => {
    const env = await getEnvInfo();
    res.json({
      status: env.ready ? 'ok' : 'degraded',
      ready: env.ready,
      engines: env.engines,
      tools: env.tools,
      texliveVersion: env.texliveVersion,
      authRequired: Boolean(config.apiKey),
      queue: compileQueue.getStats(),
      limits: {
        maxFiles: config.maxFiles,
        maxTotalMb: Math.round(config.maxTotalBytes / (1024 * 1024)),
        timeoutSec: Math.round(config.compileTimeoutMs / 1000),
      },
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
    });
  });

  app.post('/api/compile', compileLimiter, requireApiKey, (req, res, next) => {
    const contentType = req.headers['content-type'] || '';
    if (contentType.includes('multipart/form-data')) {
      return upload.single('archive')(req, res, (err) => {
        if (err) {
          return next(new ValidationError(`Lỗi tải lên file .zip: ${err.message}`, 400));
        }
        return next();
      });
    }
    return next();
  }, async (req, res, next) => {
    try {
      const contentType = req.headers['content-type'] || '';
      let validated;
      let engine;

      if (contentType.includes('multipart/form-data')) {
        if (!req.file) {
          throw new ValidationError('Vui lòng đính kèm file .zip trong trường "archive".');
        }
        engine = normalizeEngine(req.body?.engine || 'xelatex');
        validated = await extractZipProject(req.file.buffer, req.body?.mainFile, config);
      } else {
        const body = req.body || {};
        engine = normalizeEngine(body.engine || 'xelatex');
        validated = validateJsonFiles(body.files, body.mainFile, config);
      }

      const result = await compileQueue.run(() =>
        compileFn({
          files: validated.files,
          mainFile: validated.mainFile,
          engine,
          config,
        }),
      );

      res.setHeader('X-Compile-Duration-Ms', String(result.durationMs));
      res.setHeader('X-Compile-Engine', result.engine);

      if (req.query.format === 'pdf') {
        if (!result.pdfBuffer) {
          return res.status(422).json({
            success: false,
            engine: result.engine,
            mainFile: result.mainFile,
            durationMs: result.durationMs,
            errors: result.errors,
            warnings: result.warnings,
            rawLog: result.rawLog,
          });
        }
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', 'inline; filename="output.pdf"');
        return res.status(200).send(result.pdfBuffer);
      }

      return res.status(200).json({
        success: result.success,
        partialPdf: result.partialPdf,
        engine: result.engine,
        mainFile: result.mainFile,
        durationMs: result.durationMs,
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        pdfBase64: result.pdfBuffer ? result.pdfBuffer.toString('base64') : null,
        errors: result.errors,
        warnings: result.warnings,
        diagnostics: result.diagnostics,
        rawLog: result.rawLog,
      });
    } catch (err) {
      return next(err);
    }
  });

  // Centralized error handler
  app.use((err, _req, res, _next) => {
    if (err instanceof ValidationError) {
      return res.status(err.statusCode).json({
        success: false,
        error: err.message,
      });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({
        success: false,
        error: 'Dữ liệu gửi lên vượt quá giới hạn dung lượng cho phép.',
      });
    }
    console.error('[latex-studio-backend] Unhandled error:', err);
    return res.status(500).json({
      success: false,
      error: 'Đã xảy ra lỗi nội bộ trên máy chủ biên dịch.',
    });
  });

  return app;
}

const isMainModule = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMainModule) {
  const config = loadConfig();
  const app = createApp(config);
  app.listen(config.port, '0.0.0.0', async () => {
    const env = await detectEnvironment();
    console.log(`[latex-studio-backend] Listening on http://0.0.0.0:${config.port}`);
    console.log(`[latex-studio-backend] Available engines: ${env.engines.join(', ') || 'none'}`);
  });
}
