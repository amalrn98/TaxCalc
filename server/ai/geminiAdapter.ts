import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ExplainOutputSchema,
  ExtractedFieldOutputSchema,
  parseSecondOpinionResponse,
  redactSensitiveText,
  type AiExecutionMetadata,
  type AiProviderAdapter,
  type ExplainRequestPayload,
  type ExtractDocumentRequestPayload,
  type SecondOpinionOutput,
  type SecondOpinionRequestPayload,
} from './provider.ts';

const DEFAULT_FREE_TIER_MODEL = 'gemini-4-hydrogen';
const PROMPT_VERSION_EXPLAIN = 'taxcalc-explain-v1.0';
const PROMPT_VERSION_EXTRACT = 'taxcalc-extract-v1.0';
const PROMPT_VERSION_SECOND_OPINION = 'taxcalc-second-opinion-v1.0';

const SAFE_GEMINI_MODEL_PATTERN = /^gemini-[a-z0-9.-]+$/i;

function safeProviderErrorText(value: unknown, maxLength = 1200): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_API_KEY]')
    .slice(0, maxLength);
}

function extractEmbeddedErrorDetails(message: unknown): unknown[] {
  if (typeof message !== 'string') return [];
  const firstBrace = message.indexOf('{');
  const lastBrace = message.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace <= firstBrace) return [];
  try {
    const parsed = JSON.parse(message.slice(firstBrace, lastBrace + 1)) as {
      error?: { details?: unknown[] };
      details?: unknown[];
    };
    if (Array.isArray(parsed?.error?.details)) return parsed.error.details;
    if (Array.isArray(parsed?.details)) return parsed.details;
  } catch {
    return [];
  }
  return [];
}

function isQuotaExhaustedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { status?: number; statusCode?: number; code?: string; message?: string };
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    e.status === 429 ||
    e.statusCode === 429 ||
    e.code === 'RESOURCE_EXHAUSTED' ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('"code":429') ||
    msg.includes('429')
  );
}

function providerErrorDiagnostics(err: unknown): Record<string, unknown> {
  const error = err && typeof err === 'object' ? err as Record<string, unknown> : {};
  const response = error.response && typeof error.response === 'object'
    ? error.response as Record<string, unknown>
    : {};
  const rawDetails = Array.isArray(error.details)
    ? error.details
    : Array.isArray((error.error as Record<string, unknown> | undefined)?.details)
      ? ((error.error as Record<string, unknown>).details as unknown[])
      : extractEmbeddedErrorDetails(error.message);
  const details = rawDetails.slice(0, 8).map((item) => {
    if (!item || typeof item !== 'object') return undefined;
    const detail = item as Record<string, unknown>;
    const metadata = detail.metadata && typeof detail.metadata === 'object'
      ? detail.metadata as Record<string, unknown>
      : {};
    const quotaMetadata: Record<string, string> = {};
    for (const key of ['quota_metric', 'quota_limit', 'quota_location', 'service', 'consumer', 'quota_unit']) {
      const value = metadata[key];
      if (typeof value === 'string') quotaMetadata[key] = value.slice(0, 300);
    }
    return {
      type: safeProviderErrorText(detail['@type'], 300),
      reason: safeProviderErrorText(detail.reason, 300),
      domain: safeProviderErrorText(detail.domain, 300),
      retryDelay: safeProviderErrorText(detail.retryDelay, 100),
      metadata: quotaMetadata,
    };
  }).filter(Boolean);

  return {
    name: safeProviderErrorText(error.name, 100),
    status: error.status ?? response.status,
    statusCode: error.statusCode ?? response.statusCode,
    code: safeProviderErrorText(error.code, 200),
    message: safeProviderErrorText(error.message, 1200),
    details,
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return fenced && fenced[1] ? fenced[1].trim() : trimmed;
}

function getConfiguredModel(): string {
  const configured = process.env.GEMINI_MODEL?.trim();
  return configured && SAFE_GEMINI_MODEL_PATTERN.test(configured)
    ? configured
    : DEFAULT_FREE_TIER_MODEL;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('Gemini API key is not configured on the server.'),
      { statusCode: 503, code: 'AI_NOT_CONFIGURED' }
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function withBoundedRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      console.error('[TaxCalc AI Provider Error]', JSON.stringify({
        event: 'generate_content_failed',
        attempt,
        ...providerErrorDiagnostics(err),
      }));
      const msg = err instanceof Error ? err.message : '';
      const isTransient = msg.includes('503') || msg.includes('500') || msg.includes('DEADLINE_EXCEEDED');
      if (!isTransient || attempt === maxAttempts) break;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

export class GeminiProviderAdapter implements AiProviderAdapter {
  readonly providerName = 'google-gemini' as const;
  readonly modelName: string;

  constructor() {
    this.modelName = getConfiguredModel();
  }

  isConfigured(): boolean {
    return Boolean(process.env.GEMINI_API_KEY?.trim());
  }

  async explainCalculation(payload: ExplainRequestPayload) {
    const start = Date.now();
    const ai = createGeminiClient();
    const questionRedaction = redactSensitiveText(payload.userQuestion ?? '');

    const minimizedFacts = {
      jurisdiction: payload.jurisdiction,
      taxPeriod: payload.taxPeriodLabel,
      coverageLevel: payload.coverageLevel,
      currency: payload.currency,
      grossIncome: payload.grossIncome,
      appliedDeduction: payload.appliedDeduction,
      taxableIncome: payload.taxableIncome,
      primaryTax: payload.primaryTax,
      secondaryTax: payload.secondaryTax,
      tertiaryTax: payload.tertiaryTax,
      totalTax: payload.totalTax,
      netTakeHome: payload.netTakeHome,
      effectiveTotalRatePercent: payload.effectiveTotalRate,
      marginalRatePercent: payload.marginalRate,
      appliedRuleIds: payload.appliedRuleIds,
      assumptions: payload.assumptions,
      limitations: payload.limitations,
      userQuestion: questionRedaction.sanitizedText || undefined,
    };

    const systemInstruction = [
      'You are TaxCalc Explanation Engine. You explain deterministic tax calculation results clearly and accurately.',
      'STRICT RULES:',
      '1. NEVER recalculate or contradict the provided deterministic figures; quote them accurately.',
      '2. Distinguish verified vs. illustrative coverage honestly.',
      '3. State clearly that TaxCalc is software, not a licensed CPA, Chartered Accountant, or regulated tax advisor.',
      '4. Do not recommend any investment purely for a tax deduction; note lock-in or liquidity trade-offs.',
      '5. Keep responses concise, structured, and easy for an individual taxpayer to scan.',
    ].join('\n');

    const response = await withBoundedRetry(() =>
      ai.models.generateContent({
        model: this.modelName,
        contents: `Explain this deterministic tax calculation snapshot in plain English:\n${JSON.stringify(minimizedFacts)}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence summary of the taxpayer position and effective/marginal rates.',
              },
              keyDrivers: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3-4 concise bullet points explaining the main drivers of tax liability.',
              },
              assumptionChecks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 important assumptions or limitations the taxpayer should double-check.',
              },
              lawfulPlanningConsiderations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '2-3 lawful planning considerations noting eligibility and liquidity trade-offs.',
              },
              nonAdvisoryNotice: {
                type: Type.STRING,
                description: 'Brief statement confirming this is software output, not regulated tax advice.',
              },
            },
            required: [
              'executiveSummary',
              'keyDrivers',
              'assumptionChecks',
              'lawfulPlanningConsiderations',
              'nonAdvisoryNotice',
            ],
          },
        },
      })
    );

    const rawJson = stripJsonFences(response.text ?? '');
    const parsed = ExplainOutputSchema.parse(JSON.parse(rawJson));
    const durationMs = Date.now() - start;

    const meta: AiExecutionMetadata = {
      provider: this.providerName,
      model: this.modelName,
      promptVersion: PROMPT_VERSION_EXPLAIN,
      durationMs,
      redactionCount: questionRedaction.redactionCount,
      redactionSummary: questionRedaction.redactionSummary,
    };

    // Log execution metadata only — never log sensitive financial payloads
    console.info('[TaxCalc AI]', JSON.stringify({ event: 'explain', ...meta }));

    return { explanation: parsed, meta };
  }

  async extractDocumentFields(payload: ExtractDocumentRequestPayload) {
    const start = Date.now();
    const ai = createGeminiClient();
    const redaction = redactSensitiveText(payload.rawText);

    const systemInstruction = [
      'You are TaxCalc Document Extraction Assistant.',
      'Extract structured tax-relevant monetary line items from the provided sanitized document text.',
      'Every amount must be formatted as a plain positive decimal string like "1850000.00" with no currency symbols or commas.',
      'Include exact line or section references as pageOrLineRef, honest confidence scores between 0 and 1, and flag any ambiguity in inconsistencyFlag.',
      'Never invent numbers not present in the document.',
    ].join('\n');

    const response = await withBoundedRetry(() =>
      ai.models.generateContent({
        model: this.modelName,
        contents: `Jurisdiction: ${payload.jurisdiction}\nDocument Type: ${payload.documentType}\nSanitized Document Text:\n${redaction.sanitizedText}`,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pageOrLineRef: { type: Type.STRING },
                    category: {
                      type: Type.STRING,
                      description:
                        'One of employment_income, self_employment_income, capital_gain, investment_income, rental_income, deduction, expense, asset, withholding',
                    },
                    fieldLabel: { type: Type.STRING },
                    extractedAmount: {
                      type: Type.STRING,
                      description: 'Numeric decimal string like 150000.00 without commas or symbols',
                    },
                    confidence: { type: Type.NUMBER },
                    inconsistencyFlag: { type: Type.STRING },
                  },
                  required: [
                    'pageOrLineRef',
                    'category',
                    'fieldLabel',
                    'extractedAmount',
                    'confidence',
                  ],
                },
              },
            },
            required: ['items'],
          },
        },
      })
    );

    const rawJson = stripJsonFences(response.text ?? '');
    const parsed = ExtractedFieldOutputSchema.parse(JSON.parse(rawJson));
    const durationMs = Date.now() - start;

    const meta: AiExecutionMetadata = {
      provider: this.providerName,
      model: this.modelName,
      promptVersion: PROMPT_VERSION_EXTRACT,
      durationMs,
      redactionCount: redaction.redactionCount,
      redactionSummary: redaction.redactionSummary,
    };

    console.info('[TaxCalc AI]', JSON.stringify({ event: 'extract', ...meta, itemCount: parsed.items.length }));

    return { extracted: parsed, meta };
  }

  async verifyCalculationSecondOpinion(payload: SecondOpinionRequestPayload): Promise<{
    opinion: SecondOpinionOutput;
    meta: AiExecutionMetadata;
  }> {
    const start = Date.now();
    const ai = createGeminiClient();
    // Google Search grounding is Paid-Tier only for programmatic Gemini API keys.
    // Default to Free-Tier compatible structured model review unless GEMINI_SEARCH_GROUNDING=true.
    const preferSearchGrounding = process.env.GEMINI_SEARCH_GROUNDING === 'true';

    const anonymizedSnapshot = {
      jurisdiction: payload.jurisdiction,
      taxPeriodLabel: payload.taxPeriodLabel,
      currency: payload.currency,
      grossIncome: payload.grossIncome,
      appliedDeduction: payload.appliedDeduction,
      taxableIncome: payload.taxableIncome,
      primaryTax: { label: payload.primaryTaxLabel, amount: payload.primaryTax },
      secondaryTax: { label: payload.secondaryTaxLabel, amount: payload.secondaryTax },
      tertiaryTax: { label: payload.tertiaryTaxLabel, amount: payload.tertiaryTax },
      totalTax: payload.totalTax,
      netTakeHome: payload.netTakeHome,
      effectiveTotalRatePercent: payload.effectiveTotalRate,
      marginalRatePercent: payload.marginalRate,
      scheduleSummaryLine: payload.scheduleSummaryLine,
      appliedRuleIds: payload.appliedRuleIds,
      assumptions: payload.assumptions,
    };

    const buildSystemInstruction = (useSearchGrounding: boolean) =>
      [
        'You are TaxCalc Statutory Second-Opinion Reviewer.',
        useSearchGrounding
          ? 'Use Google Search to check the latest official tax authority rates, slabs/brackets, standard deductions, rebates, surtaxes, and budget amendments for the given jurisdiction and tax period.'
          : 'Cross-check the deterministic tax calculation snapshot against enacted statutory tax rates, slabs/brackets, standard deductions, rebates, surtaxes, and payroll/levy rules for the given jurisdiction and tax period using your knowledge. Do NOT claim to have performed a live web search.',
        'Cross-check whether the deterministic engine result aligns with enacted statutory law.',
        'RULES:',
        '1. Never invent tax rates or override deterministic arithmetic silently; if a threshold, cap, or rate appears outdated or needs confirmation, flag it clearly.',
        '2. Return ONLY a single valid JSON object (no markdown prose outside JSON) with these exact keys:',
        '   - "verdict": one of "confirmed_current", "update_flagged", or "verify_assumptions"',
        '   - "headline": concise verdict title (max 110 chars)',
        '   - "summary": 2-3 clear sentences evaluating whether the deterministic calculation matches enacted statutory law',
        '   - "arithmeticAndRuleCheck": array of 2-3 concise bullet strings verifying key slabs, deductions, and payroll/levy rules',
        '   - "latestStatutoryUpdates": array of 1-3 concise bullet strings summarizing key statutory rules or enacted changes relevant to this tax year',
        '   - "watchouts": array of 1-3 concise assumption or filing caveats to double-check',
        '   - "nonAdvisoryNotice": 1 short sentence stating this is software second-opinion verification, not licensed tax advice',
      ].join('\n');

    const runFreeTierModelReview = async () => {
      const response = await withBoundedRetry(() =>
        ai.models.generateContent({
          model: this.modelName,
          contents: `Perform a statutory second-opinion check on this deterministic tax calculation snapshot:\n${JSON.stringify(anonymizedSnapshot)}`,
          config: {
            systemInstruction: buildSystemInstruction(false),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                verdict: {
                  type: Type.STRING,
                  description: 'One of confirmed_current, update_flagged, or verify_assumptions',
                },
                headline: { type: Type.STRING },
                summary: { type: Type.STRING },
                arithmeticAndRuleCheck: { type: Type.ARRAY, items: { type: Type.STRING } },
                latestStatutoryUpdates: { type: Type.ARRAY, items: { type: Type.STRING } },
                watchouts: { type: Type.ARRAY, items: { type: Type.STRING } },
                nonAdvisoryNotice: { type: Type.STRING },
              },
              required: [
                'verdict',
                'headline',
                'summary',
                'arithmeticAndRuleCheck',
                'latestStatutoryUpdates',
                'watchouts',
                'nonAdvisoryNotice',
              ],
            },
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        })
      );
      return parseSecondOpinionResponse(response.text ?? '', [], {
        groundingMode: 'model_review',
      });
    };

    let opinion: SecondOpinionOutput;
    if (preferSearchGrounding) {
      try {
        const response = await withBoundedRetry(() =>
          ai.models.generateContent({
            model: this.modelName,
            contents: `Perform a live statutory second-opinion check on this deterministic tax calculation snapshot:\n${JSON.stringify(anonymizedSnapshot)}`,
            config: {
              systemInstruction: buildSystemInstruction(true),
              tools: [{ googleSearch: {} }],
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          })
        );
        const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        opinion = parseSecondOpinionResponse(response.text ?? '', groundingChunks, {
          groundingMode: 'search_grounded',
        });
      } catch (err) {
        if (!isQuotaExhaustedError(err)) throw err;
        console.warn(
          '[TaxCalc AI]',
          JSON.stringify({
            event: 'second_opinion_grounding_fallback',
            reason: 'search_grounding_quota_exhausted',
            model: this.modelName,
          })
        );
        opinion = await runFreeTierModelReview();
      }
    } else {
      opinion = await runFreeTierModelReview();
    }

    const durationMs = Date.now() - start;

    const meta: AiExecutionMetadata = {
      provider: this.providerName,
      model: this.modelName,
      promptVersion: PROMPT_VERSION_SECOND_OPINION,
      durationMs,
      redactionCount: 0,
      redactionSummary: 'Anonymized numeric calculation snapshot only (zero PII transmitted).',
    };

    console.info(
      '[TaxCalc AI]',
      JSON.stringify({
        event: 'second_opinion',
        jurisdiction: payload.jurisdiction,
        verdict: opinion.verdict,
        groundingMode: opinion.groundingMode ?? 'model_review',
        sourceCount: opinion.sources.length,
        durationMs,
        model: this.modelName,
      })
    );

    return { opinion, meta };
  }
}
