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
}
