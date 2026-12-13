import { GoogleGenAI, Type } from '@google/genai';
import {
  ExplainOutputSchema,
  ExtractedFieldOutputSchema,
  redactSensitiveText,
  type AiExecutionMetadata,
  type AiProviderAdapter,
  type ExplainRequestPayload,
  type ExtractDocumentRequestPayload,
} from './provider';

const DEFAULT_FREE_TIER_MODEL = 'gemini-4-hydrogen';
const PROMPT_VERSION_EXPLAIN = 'taxcalc-explain-v1.0';
const PROMPT_VERSION_EXTRACT = 'taxcalc-extract-v1.0';

const SAFE_GEMINI_MODEL_PATTERN = /^gemini-[a-z0-9.-]+$/i;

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

    const rawJson = (response.text ?? '').trim();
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

    const rawJson = (response.text ?? '').trim();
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
}
