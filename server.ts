import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  ExplainRequestSchema,
  ExtractDocumentRequestSchema,
  SecondOpinionRequestSchema,
  type SecondOpinionOutput,
} from './server/ai/provider.ts';
import { GeminiProviderAdapter } from './server/ai/geminiAdapter.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const aiAdapter = new GeminiProviderAdapter();

interface SecondOpinionCacheEntry {
  expiresAt: number;
  response: SecondOpinionOutput & {
    provider: string;
    model: string;
    checkedAt: string;
    redactionSummary: string;
  };
}

const SECOND_OPINION_CACHE_TTL_MS = 10 * 60 * 1000;
const SECOND_OPINION_CACHE_MAX = 200;
const SECOND_OPINION_QUOTA_COOLDOWN_MS = 45 * 1000;
const secondOpinionCache = new Map<string, SecondOpinionCacheEntry>();
const inFlightSecondOpinions = new Map<string, Promise<SecondOpinionCacheEntry['response']>>();
let secondOpinionQuotaCooldownUntil = 0;
const AI_RATE_LIMIT_WINDOW_MS = 60 * 1000;
const AI_RATE_LIMIT_MAX_REQUESTS = 30;
const aiRequestWindows = new Map<string, { startedAt: number; count: number }>();

function aiRateLimit(req: Request, res: Response, next: NextFunction): void {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  let window = aiRequestWindows.get(key);

  if (!window || now - window.startedAt >= AI_RATE_LIMIT_WINDOW_MS) {
    window = { startedAt: now, count: 0 };
    aiRequestWindows.set(key, window);
  }

  if (aiRequestWindows.size > 10000) {
    for (const [client, entry] of aiRequestWindows) {
      if (now - entry.startedAt >= AI_RATE_LIMIT_WINDOW_MS) aiRequestWindows.delete(client);
    }
  }

  if (window.count >= AI_RATE_LIMIT_MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((window.startedAt + AI_RATE_LIMIT_WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfter));
    res.status(429).json({
      code: 'RATE_LIMITED',
      message: 'AI request limit reached. Wait before trying again.',
    });
    return;
  }

  window.count += 1;
  next();
}


function buildSecondOpinionCacheKey(payload: z.infer<typeof SecondOpinionRequestSchema>): string {
  return [
    payload.jurisdiction,
    payload.taxPeriodLabel,
    payload.scheduleSummaryLine,
    Math.round(payload.grossIncome),
    Math.round(payload.taxableIncome),
    Math.round(payload.totalTax),
    payload.appliedRuleIds.join(','),
  ].join('|');
}

function mapAiError(err: unknown): { status: number; message: string; code: string } {
  if (err instanceof z.ZodError) {
    return {
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request or AI response failed schema validation.',
    };
  }
  const anyErr = err as { statusCode?: number; status?: number; code?: string; message?: string };
  const msg = anyErr?.message ?? 'Unexpected AI provider error.';

  if (anyErr?.code === 'AI_NOT_CONFIGURED' || anyErr?.statusCode === 503) {
    return {
      status: 503,
      code: 'AI_NOT_CONFIGURED',
      message:
        'External Gemini AI is not configured in this environment. Deterministic tax calculations remain fully available.',
    };
  }
  if (
    anyErr?.status === 429 ||
    anyErr?.statusCode === 429 ||
    anyErr?.code === 'RESOURCE_EXHAUSTED' ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429')
  ) {
    return {
      status: 429,
      code: 'QUOTA_EXHAUSTED',
      message:
        'Gemini API rate limit or quota reached. Wait a moment or check your API tier in Settings > Secrets.',
    };
  }
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      code: 'PROVIDER_AUTH_ERROR',
      message:
        'Gemini API rejected credentials. Verify the GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return {
    status: 502,
    code: 'AI_PROVIDER_ERROR',
    message: 'External AI provider could not complete the request. Deterministic calculations are unaffected.',
  };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  const trustProxyHops = Number.parseInt(process.env.TRUST_PROXY_HOPS ?? '0', 10);
  if (Number.isInteger(trustProxyHops) && trustProxyHops >= 0) {
    app.set('trust proxy', trustProxyHops);
  }
  app.use(express.json({ limit: '512kb' }));

  // Health & capability metadata (no secrets exposed)
  app.get('/api/v1/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      engineVersion: '2.1.0-decimal',
      aiProvider: aiAdapter.providerName,
      aiModel: aiAdapter.modelName,
      aiProviderConfigured: aiAdapter.isConfigured(),
    });
  });

  // Controlled Level-0 AI Explanation Route (requires explicit user consent)
  app.post('/api/v1/ai/explain', aiRateLimit, async (req: Request, res: Response) => {
    const parsed = ExplainRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_PAYLOAD',
        message: 'Calculation payload failed validation.',
      });
      return;
    }

    if (!parsed.data.consentGranted) {
      res.status(403).json({
        code: 'CONSENT_REQUIRED',
        message:
          'External AI processing is disabled. Enable external AI consent to request a Gemini explanation.',
      });
      return;
    }

    try {
      const { explanation, meta } = await aiAdapter.explainCalculation(parsed.data);
      res.json({
        provider: meta.provider,
        model: meta.model,
        generatedAt: new Date().toISOString(),
        redactionSummary: meta.redactionSummary,
        ...explanation,
      });
    } catch (err) {
      const mapped = mapAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // Controlled Document Extraction Route (requires explicit user consent; always returns unverified extracted items)
  app.post('/api/v1/ai/extract-document', aiRateLimit, async (req: Request, res: Response) => {
    const parsed = ExtractDocumentRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_PAYLOAD',
        message: 'Document extraction payload failed validation.',
      });
      return;
    }

    if (!parsed.data.consentGranted) {
      res.status(403).json({
        code: 'CONSENT_REQUIRED',
        message:
          'External AI processing is disabled. Use offline CSV parsing or enable external AI consent.',
      });
      return;
    }

    try {
      const { extracted, meta } = await aiAdapter.extractDocumentFields(parsed.data);
      const currencyMap: Record<string, string> = {
        IN: 'INR',
        US: 'USD',
        UK: 'GBP',
        CA: 'CAD',
        AU: 'AUD',
      };
      const currency = currencyMap[parsed.data.jurisdiction] ?? 'USD';

      res.json({
        provider: meta.provider,
        model: meta.model,
        redactionSummary: meta.redactionSummary,
        items: extracted.items.map((item, idx) => ({
          id: `ai_doc_${Date.now()}_${idx}`,
          documentName: parsed.data.fileName,
          documentType: parsed.data.documentType,
          pageOrLineRef: item.pageOrLineRef,
          category: item.category,
          fieldLabel: item.fieldLabel,
          extractedAmount: item.extractedAmount,
          currency,
          confidence: item.confidence,
          status: 'extracted' as const,
          inconsistencyFlag: item.inconsistencyFlag,
        })),
      });
    } catch (err) {
      const mapped = mapAiError(err);
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // Layer-2 Automatic Gemini Second-Opinion Verification Route (Free-Tier compatible by default)
  app.post('/api/v1/ai/second-opinion', aiRateLimit, async (req: Request, res: Response) => {
    const parsed = SecondOpinionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        code: 'INVALID_PAYLOAD',
        message: 'Second-opinion calculation payload failed validation.',
      });
      return;
    }

    const cacheKey = buildSecondOpinionCacheKey(parsed.data);
    const now = Date.now();
    const cached = secondOpinionCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json({ ...cached.response, cached: true });
      return;
    }

    if (secondOpinionQuotaCooldownUntil > now) {
      const retryAfter = Math.max(1, Math.ceil((secondOpinionQuotaCooldownUntil - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        code: 'QUOTA_EXHAUSTED',
        message: `Gemini API quota cooldown active. Retry in ${retryAfter}s; deterministic calculations above remain complete.`,
        retryAfterSeconds: retryAfter,
      });
      return;
    }

    let inFlight = inFlightSecondOpinions.get(cacheKey);
    const isInitiator = !inFlight;
    if (!inFlight) {
      inFlight = aiAdapter
        .verifyCalculationSecondOpinion(parsed.data)
        .then(({ opinion, meta }) => {
          const responsePayload: SecondOpinionCacheEntry['response'] = {
            provider: meta.provider,
            model: meta.model,
            checkedAt: new Date().toISOString(),
            redactionSummary: meta.redactionSummary,
            ...opinion,
          };

          if (secondOpinionCache.size >= SECOND_OPINION_CACHE_MAX) {
            const oldestKey = secondOpinionCache.keys().next().value;
            if (oldestKey) secondOpinionCache.delete(oldestKey);
          }
          secondOpinionCache.set(cacheKey, {
            expiresAt: Date.now() + SECOND_OPINION_CACHE_TTL_MS,
            response: responsePayload,
          });
          return responsePayload;
        })
        .finally(() => {
          inFlightSecondOpinions.delete(cacheKey);
        });
      inFlightSecondOpinions.set(cacheKey, inFlight);
    }

    try {
      const responsePayload = await inFlight;
      res.json({ ...responsePayload, cached: !isInitiator });
    } catch (err) {
      const mapped = mapAiError(err);
      if (mapped.status === 429) {
        secondOpinionQuotaCooldownUntil = Date.now() + SECOND_OPINION_QUOTA_COOLDOWN_MS;
        const retryAfter = Math.ceil(SECOND_OPINION_QUOTA_COOLDOWN_MS / 1000);
        res.setHeader('Retry-After', String(retryAfter));
        res.status(429).json({
          code: mapped.code,
          message: mapped.message,
          retryAfterSeconds: retryAfter,
        });
        return;
      }
      res.status(mapped.status).json({ code: mapped.code, message: mapped.message });
    }
  });

  // Mount Vite middleware in development or static dist in production
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.info(`TaxCalc full-stack server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start TaxCalc server:', err);
  process.exit(1);
});
