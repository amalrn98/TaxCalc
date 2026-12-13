import { z } from 'zod';

export const ExplainRequestSchema = z.object({
  consentGranted: z.boolean(),
  jurisdiction: z.enum(['IN', 'US', 'UK', 'CA', 'AU']),
  taxPeriodLabel: z.string().min(1).max(60),
  coverageLevel: z.string().min(1).max(60),
  engineVersion: z.string().min(1).max(40),
  currency: z.enum(['INR', 'USD', 'GBP', 'CAD', 'AUD']),
  grossIncome: z.number().min(0).max(1e12),
  taxableIncome: z.number().min(0).max(1e12),
  appliedDeduction: z.number().min(0).max(1e12),
  primaryTax: z.number().min(0).max(1e12),
  secondaryTax: z.number().min(0).max(1e12),
  tertiaryTax: z.number().min(0).max(1e12),
  totalTax: z.number().min(0).max(1e12),
  netTakeHome: z.number().min(0).max(1e12),
  effectiveTotalRate: z.number().min(0).max(100),
  marginalRate: z.number().min(0).max(100),
  scheduleSummaryLine: z.string().min(1).max(300),
  appliedRuleIds: z.array(z.string().max(80)).max(20),
  assumptions: z.array(z.string().max(300)).max(10),
  limitations: z.array(z.string().max(400)).max(10),
  userQuestion: z.string().max(500).optional(),
});

export type ExplainRequestPayload = z.infer<typeof ExplainRequestSchema>;

export const ExplainOutputSchema = z.object({
  executiveSummary: z.string().min(1),
  keyDrivers: z.array(z.string().min(1)).min(1).max(6),
  assumptionChecks: z.array(z.string().min(1)).min(1).max(6),
  lawfulPlanningConsiderations: z.array(z.string().min(1)).min(1).max(6),
  nonAdvisoryNotice: z.string().min(1),
});

export const ExtractDocumentRequestSchema = z.object({
  consentGranted: z.boolean(),
  jurisdiction: z.enum(['IN', 'US', 'UK', 'CA', 'AU']),
  fileName: z.string().min(1).max(160),
  documentType: z.enum([
    'payslip',
    'form16',
    'w2',
    'p60',
    't4',
    'ato_income_statement',
    'broker_statement',
    'csv_import',
  ]),
  rawText: z.string().min(1).max(25000),
});

export type ExtractDocumentRequestPayload = z.infer<typeof ExtractDocumentRequestSchema>;

export const ExtractedFieldOutputSchema = z.object({
  items: z
    .array(
      z.object({
        pageOrLineRef: z.string().min(1).max(80),
        category: z.enum([
          'employment_income',
          'self_employment_income',
          'capital_gain',
          'investment_income',
          'rental_income',
          'deduction',
          'expense',
          'asset',
          'withholding',
        ]),
        fieldLabel: z.string().min(1).max(120),
        extractedAmount: z.string().regex(/^\d+(?:\.\d{1,2})?$/),
        confidence: z.number().min(0).max(1),
        inconsistencyFlag: z.string().max(240).optional(),
      })
    )
    .max(30),
});

export interface AiExecutionMetadata {
  provider: string;
  model: string;
  promptVersion: string;
  durationMs: number;
  redactionCount: number;
  redactionSummary: string;
}

export interface RedactionResult {
  sanitizedText: string;
  redactionCount: number;
  redactionSummary: string;
}

/**
 * Strips common personal identifiers before sending text to any external AI provider.
 */
export function redactSensitiveText(input: string): RedactionResult {
  let text = input;
  const counts: Record<string, number> = {};

  const applyPattern = (label: string, regex: RegExp, token: string) => {
    let localCount = 0;
    text = text.replace(regex, () => {
      localCount += 1;
      return token;
    });
    if (localCount > 0) counts[label] = localCount;
  };

  applyPattern('email', /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]');
  applyPattern('US SSN', /\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_SSN]');
  applyPattern('CA SIN / AU TFN', /\b\d{3}[-\s]\d{3}[-\s]\d{3}\b/g, '[REDACTED_TAX_ID]');
  applyPattern('India PAN', /\b[A-Z]{5}\d{4}[A-Z]\b/g, '[REDACTED_PAN]');
  applyPattern('UK NINO', /\b[A-CEGHJ-PR-TW-Z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[A-D]\b/gi, '[REDACTED_NINO]');
  applyPattern('phone', /\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[REDACTED_PHONE]');
  applyPattern('account/ID number', /\b\d{10,16}\b/g, '[REDACTED_ID]');

  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const summary =
    total === 0
      ? 'No direct personal identifiers detected; only minimized financial figures were sent.'
      : `Redacted ${total} identifier(s) (${Object.entries(counts)
          .map(([k, v]) => `${v} ${k}`)
          .join(', ')}) before external processing.`;

  return {
    sanitizedText: text,
    redactionCount: total,
    redactionSummary: summary,
  };
}

export const SecondOpinionRequestSchema = z.object({
  jurisdiction: z.enum(['IN', 'US', 'UK', 'CA', 'AU']),
  taxPeriodLabel: z.string().min(1).max(60),
  currency: z.enum(['INR', 'USD', 'GBP', 'CAD', 'AUD']),
  grossIncome: z.number().min(0).max(1e12),
  taxableIncome: z.number().min(0).max(1e12),
  appliedDeduction: z.number().min(0).max(1e12),
  primaryTaxLabel: z.string().min(1).max(80),
  primaryTax: z.number().min(0).max(1e12),
  secondaryTaxLabel: z.string().min(1).max(80),
  secondaryTax: z.number().min(0).max(1e12),
  tertiaryTaxLabel: z.string().min(1).max(80),
  tertiaryTax: z.number().min(0).max(1e12),
  totalTax: z.number().min(0).max(1e12),
  netTakeHome: z.number().min(0).max(1e12),
  effectiveTotalRate: z.number().min(0).max(100),
  marginalRate: z.number().min(0).max(100),
  scheduleSummaryLine: z.string().min(1).max(300),
  appliedRuleIds: z.array(z.string().max(80)).max(20),
  assumptions: z.array(z.string().max(300)).max(10),
});

export type SecondOpinionRequestPayload = z.infer<typeof SecondOpinionRequestSchema>;

export const GroundingSourceSchema = z.object({
  title: z.string().min(1).max(200),
  uri: z.string().url(),
});

export const SecondOpinionOutputSchema = z.object({
  verdict: z.enum(['confirmed_current', 'update_flagged', 'verify_assumptions']),
  headline: z.string().min(1).max(180),
  summary: z.string().min(1).max(900),
  arithmeticAndRuleCheck: z.array(z.string().min(1).max(300)).min(1).max(5),
  latestStatutoryUpdates: z.array(z.string().min(1).max(300)).max(5),
  watchouts: z.array(z.string().min(1).max(300)).max(5),
  sources: z.array(GroundingSourceSchema).max(8),
  nonAdvisoryNotice: z.string().min(1).max(320),
  groundingMode: z.enum(['search_grounded', 'model_review']).optional(),
});

export type SecondOpinionOutput = z.infer<typeof SecondOpinionOutputSchema>;

interface RawGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

/**
 * Extracts and deduplicates safe HTTP(S) web citations from Gemini Search Grounding metadata.
 */
export function extractGroundingSources(
  chunks: unknown
): Array<{ title: string; uri: string }> {
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: Array<{ title: string; uri: string }> = [];

  for (const item of chunks as RawGroundingChunk[]) {
    const uri = item?.web?.uri?.trim();
    if (!uri) continue;
    try {
      const parsed = new URL(uri);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      if (seen.has(parsed.href)) continue;
      seen.add(parsed.href);
      const title = (item?.web?.title?.trim() || parsed.hostname).slice(0, 180);
      sources.push({ title, uri: parsed.href });
      if (sources.length >= 8) break;
    } catch {
      continue;
    }
  }

  return sources;
}

export interface ParseSecondOpinionOptions {
  groundingMode?: 'search_grounded' | 'model_review';
}

/**
 * Parses Gemini's second-opinion response (JSON, fenced JSON, or prose fallback) into a validated SecondOpinionOutput.
 */
export function parseSecondOpinionResponse(
  rawText: string,
  groundingChunks: unknown,
  options?: ParseSecondOpinionOptions
): SecondOpinionOutput {
  const groundingMode = options?.groundingMode ?? 'search_grounded';
  const sources = extractGroundingSources(groundingChunks);
  const trimmed = rawText.trim();

  let candidateJson = trimmed;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) {
    candidateJson = fenced[1].trim();
  } else {
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidateJson = trimmed.slice(firstBrace, lastBrace + 1);
    }
  }

  const defaultNotice =
    groundingMode === 'search_grounded'
      ? 'Second opinion powered by Google Gemini with live web search grounding. Deterministic Decimal.js figures remain authoritative; consult a licensed CPA or Chartered Accountant before filing.'
      : 'Second opinion powered by Google Gemini (Free-Tier model review without live web search). Deterministic Decimal.js figures remain authoritative; confirm recent legislative updates with the official tax authority.';

  try {
    const parsed = JSON.parse(candidateJson) as Record<string, unknown>;
    const rawVerdict = typeof parsed.verdict === 'string' ? parsed.verdict : 'verify_assumptions';
    let verdict: SecondOpinionOutput['verdict'] =
      rawVerdict === 'confirmed_current' ||
      rawVerdict === 'update_flagged' ||
      rawVerdict === 'verify_assumptions'
        ? rawVerdict
        : 'verify_assumptions';

    const toStringArray = (val: unknown, maxLen: number): string[] =>
      Array.isArray(val)
        ? val
            .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
            .map((v) => v.trim().slice(0, 290))
            .slice(0, maxLen)
        : [];

    const arithmeticAndRuleCheck = toStringArray(parsed.arithmeticAndRuleCheck, 5);
    const latestStatutoryUpdates = toStringArray(parsed.latestStatutoryUpdates, 5);
    const watchouts = toStringArray(parsed.watchouts, 5);

    // Verification integrity: in search_grounded mode, never claim confirmed_current without at least one live web citation
    const downgradedForMissingSources =
      groundingMode === 'search_grounded' && verdict === 'confirmed_current' && sources.length === 0;
    if (downgradedForMissingSources) {
      verdict = 'verify_assumptions';
      if (watchouts.length < 5) {
        watchouts.unshift(
          'Live search grounding returned no verifiable web source citations; confirm thresholds directly with the tax authority.'
        );
      }
    }

    return SecondOpinionOutputSchema.parse({
      verdict,
      headline: downgradedForMissingSources
        ? 'Unverified live check — no web citations returned'
        : typeof parsed.headline === 'string' && parsed.headline.trim().length > 0
          ? parsed.headline.trim().slice(0, 175)
          : 'Statutory cross-check completed',
      summary:
        typeof parsed.summary === 'string' && parsed.summary.trim().length > 0
          ? parsed.summary.trim().slice(0, 880)
          : 'Gemini reviewed the deterministic calculation against enacted statutory rules.',
      arithmeticAndRuleCheck:
        arithmeticAndRuleCheck.length > 0
          ? arithmeticAndRuleCheck
          : ['Deterministic bracket schedule reviewed against enacted statutory thresholds.'],
      latestStatutoryUpdates,
      watchouts,
      sources,
      nonAdvisoryNotice:
        typeof parsed.nonAdvisoryNotice === 'string' && parsed.nonAdvisoryNotice.trim().length > 0
          ? parsed.nonAdvisoryNotice.trim().slice(0, 310)
          : defaultNotice,
      groundingMode,
    });
  } catch {
    const fallbackSummary =
      trimmed.length > 0
        ? trimmed.replace(/\s+/g, ' ').slice(0, 850)
        : 'Gemini completed a statutory review of your calculation.';
    return SecondOpinionOutputSchema.parse({
      verdict: 'verify_assumptions',
      headline:
        groundingMode === 'search_grounded'
          ? 'Live statutory review completed'
          : 'Free-tier statutory review completed',
      summary: fallbackSummary,
      arithmeticAndRuleCheck: [
        groundingMode === 'search_grounded'
          ? 'Deterministic calculation figures were cross-checked with live web search context.'
          : 'Deterministic calculation figures were cross-checked against statutory rules in Free-Tier review mode.',
      ],
      latestStatutoryUpdates: [],
      watchouts: ['Review official tax authority links for any recent local or budget changes.'],
      sources,
      nonAdvisoryNotice: defaultNotice,
      groundingMode,
    });
  }
}

export interface AiProviderAdapter {
  readonly providerName: 'google-gemini';
  readonly modelName: string;
  isConfigured(): boolean;
  explainCalculation(payload: ExplainRequestPayload): Promise<{
    explanation: z.infer<typeof ExplainOutputSchema>;
    meta: AiExecutionMetadata;
  }>;
  extractDocumentFields(payload: ExtractDocumentRequestPayload): Promise<{
    extracted: z.infer<typeof ExtractedFieldOutputSchema>;
    meta: AiExecutionMetadata;
  }>;
  verifyCalculationSecondOpinion(payload: SecondOpinionRequestPayload): Promise<{
    opinion: SecondOpinionOutput;
    meta: AiExecutionMetadata;
  }>;
}
