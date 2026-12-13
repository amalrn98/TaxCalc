import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Lock,
  Scale,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  AiConsentSettings,
  LawfulOptimisationRecommendation,
  StructuredAiExplanation,
} from '../domain/models';
import {
  COUNTRY_META,
  type CountryCode,
  type IndiaRegime,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from '../utils/taxEngine';
import { formatMoney } from '../utils/formatters';
import { CountrySelectorBar } from './CountrySelectorBar';

interface OptimiseAiViewProps {
  input: UnifiedTaxInput;
  result: UnifiedTaxResult;
  recommendations: LawfulOptimisationRecommendation[];
  aiConsent: AiConsentSettings;
  onToggleAiConsent: (enabled: boolean) => void;
  onChangeCountry: (country: CountryCode) => void;
  onApplyIndiaRegime: (regime: IndiaRegime) => void;
  onApplyUsDeduction: (type: 'standard' | 'itemized') => void;
  onRecordAuditEvent: (summary: string) => void;
}

export const OptimiseAiView: React.FC<OptimiseAiViewProps> = ({
  input,
  result,
  recommendations,
  aiConsent,
  onToggleAiConsent,
  onChangeCountry,
  onApplyIndiaRegime,
  onApplyUsDeduction,
  onRecordAuditEvent,
}) => {
  const [question, setQuestion] = useState('');
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [explanation, setExplanation] = useState<StructuredAiExplanation | null>(null);

  const meta = COUNTRY_META[input.country];
  const zeroSpendRecs = recommendations.filter((r) => r.actionType === 'existing_arrangement');
  const lockInRecs = recommendations.filter(
    (r) => r.actionType === 'additional_spending_or_lockin'
  );

  const buildDeterministicOfflineExplanation = (): StructuredAiExplanation => ({
    provider: 'deterministic-local',
    model: `Deterministic Engine ${result.audit.engineVersion}`,
    generatedAt: new Date().toISOString(),
    executiveSummary: `On ${formatMoney(result.grossIncome, input.country)} gross income under ${result.scheduleSummaryLine}, your total estimated tax is ${formatMoney(result.totalTax, input.country)} (${result.effectiveTotalRate.toFixed(1)}% effective rate, ${result.marginalRate.toFixed(0)}% marginal bracket), leaving ${formatMoney(result.netTakeHome, input.country)} net take-home pay.`,
    keyDrivers: [
      `${result.primaryTaxLabel}: ${formatMoney(result.primaryTax, input.country)} after ${formatMoney(result.appliedDeduction, input.country)} in applied deductions/allowances.`,
      `${result.secondaryTaxLabel}: ${formatMoney(result.secondaryTax, input.country)} (${result.secondaryTaxSublabel}).`,
      `${result.tertiaryTaxLabel}: ${formatMoney(result.tertiaryTax, input.country)} (${result.tertiaryTaxSublabel}).`,
    ],
    assumptionChecks: result.audit.assumptions,
    lawfulPlanningConsiderations: recommendations.map(
      (r) => `${r.title}: ${r.eligibilityReason}`
    ),
    nonAdvisoryNotice:
      'Generated locally by deterministic TaxCalc rules with external AI disabled. TaxCalc is software, not a licensed CPA or Chartered Accountant.',
    redactionSummary: 'External AI processing is OFF — zero data left your browser.',
  });

  const handleRequestExplanation = async () => {
    setAiError(null);

    if (!aiConsent.externalAiEnabled) {
      setExplanation(buildDeterministicOfflineExplanation());
      onRecordAuditEvent('Generated deterministic local explanation (external AI disabled).');
      return;
    }

    setIsLoadingAi(true);
    try {
      const response = await fetch('/api/v1/ai/explain', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentGranted: true,
          jurisdiction: input.country,
          taxPeriodLabel: result.audit.taxPeriodLabel,
          coverageLevel: result.audit.coverageLevel,
          engineVersion: result.audit.engineVersion,
          currency: meta.currency,
          grossIncome: result.grossIncome,
          taxableIncome: result.taxableIncome,
          appliedDeduction: result.appliedDeduction,
          primaryTax: result.primaryTax,
          secondaryTax: result.secondaryTax,
          tertiaryTax: result.tertiaryTax,
          totalTax: result.totalTax,
          netTakeHome: result.netTakeHome,
          effectiveTotalRate: result.effectiveTotalRate,
          marginalRate: result.marginalRate,
          scheduleSummaryLine: result.scheduleSummaryLine,
          appliedRuleIds: result.audit.appliedRuleIds,
          assumptions: result.audit.assumptions,
          limitations: result.audit.limitations,
          userQuestion: question.trim() || undefined,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setAiError(data?.message || 'Unable to fetch Gemini explanation right now.');
        return;
      }

      setExplanation(data as StructuredAiExplanation);
      onRecordAuditEvent(`Requested Gemini structured explanation (${data.model}).`);
    } catch {
      setAiError(
        'Could not reach the backend AI endpoint. Deterministic calculations remain unaffected.'
      );
    } finally {
      setIsLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#231B14] sm:text-4xl [text-wrap:balance]">
            Lawful Tax Optimisation &amp; Privacy-First AI Review
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4E4034]">
            All tax deltas are computed deterministically. Zero-spend elections are strictly
            separated from options requiring cash outflow or liquidity lock-in.
          </p>
        </div>
        <CountrySelectorBar country={input.country} onChangeCountry={onChangeCountry} />
      </div>

      {/* Section 1: Zero-Spend / Existing-Arrangement Savings */}
      <section aria-labelledby="zero-spend-heading" className="space-y-3">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-[#0F5C52]" aria-hidden="true" />
          <h2 id="zero-spend-heading" className="text-sm font-semibold text-[#231B14]">
            Zero-Spend &amp; Existing-Arrangement Elections
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {zeroSpendRecs.length === 0 ? (
            <div className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-5 text-xs text-[#4E4034]">
              No zero-spend election changes detected for your current {meta.name} inputs.
            </div>
          ) : (
            zeroSpendRecs.map((rec) => (
              <motion.article
                key={rec.id}
                layout
                className="rounded-xl border border-[#A7C7BE] bg-[#F1E8DA] p-5"
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-[#DDEAE6] px-2 py-0.5 text-[11px] font-medium text-[#0E4F46] ring-1 ring-inset ring-[#B4D1C8]">
                        Zero Additional Spending
                      </span>
                      <span className="font-mono text-[11px] text-[#665647]">{rec.ruleId}</span>
                    </div>
                    <h3 className="text-base font-semibold text-[#231B14]">{rec.title}</h3>
                    <p className="text-xs text-[#4E4034]">{rec.eligibilityReason}</p>
                    <p className="text-xs text-[#665647]">
                      <span className="font-medium text-[#352A21]">Liquidity:</span>{' '}
                      {rec.liquidityAndLockIn}
                    </p>
                  </div>

                  <div className="flex flex-col items-start gap-2 sm:items-end shrink-0">
                    <div className="text-xs text-[#665647]">Estimated Tax Savings</div>
                    <div className="font-mono text-xl font-semibold text-[#0F5C52] tabular-nums">
                      {formatMoney(rec.estimatedTaxSavings, input.country)}
                    </div>
                    {rec.id === 'in-opt-regime-choice' &&
                      result.indiaComparison &&
                      input.indiaRegime !== result.indiaComparison.recommendedRegime && (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() =>
                            onApplyIndiaRegime(result.indiaComparison!.recommendedRegime)
                          }
                          className="rounded-lg bg-[#0F5C52] px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-[#0B463E]"
                        >
                          Apply Recommended Regime
                        </motion.button>
                      )}
                    {rec.id === 'us-opt-deduction-method' && rec.estimatedTaxSavings > 0 && (
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        onClick={() =>
                          onApplyUsDeduction(
                            input.deductionType === 'standard' ? 'itemized' : 'standard'
                          )
                        }
                        className="rounded-lg bg-[#0F5C52] px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-[#0B463E]"
                      >
                        Switch Deduction Method
                      </motion.button>
                    )}
                  </div>
                </div>
              </motion.article>
            ))
          )}
        </div>
      </section>

      {/* Section 2: Additional Spending / Lock-In Options */}
      <section aria-labelledby="lockin-heading" className="space-y-3">
        <div className="flex items-center gap-2">
          <Scale className="h-4 w-4 text-[#4E4034]" aria-hidden="true" />
          <h2 id="lockin-heading" className="text-sm font-semibold text-[#231B14]">
            Options Requiring Additional Spending or Liquidity Lock-In
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {lockInRecs.map((rec) => (
            <motion.article
              key={rec.id}
              layout
              className="flex flex-col justify-between rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-5"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      rec.eligible
                        ? 'bg-[#E6DAC8] text-[#352A21]'
                        : 'bg-[#E6DAC8] text-[#665647]'
                    }`}
                  >
                    {rec.eligible ? 'Requires Cash Outflow / Lock-In' : 'Not Tax-Advantageous Here'}
                  </span>
                  <span className="font-mono text-[11px] text-[#665647]">
                    {rec.statutoryReference}
                  </span>
                </div>

                <h3 className="mt-2.5 text-sm font-semibold text-[#231B14]">{rec.title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-[#4E4034]">
                  {rec.eligibilityReason}
                </p>

                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-[#E6DAC8] p-3 text-xs">
                  <div>
                    <dt className="text-[11px] text-[#665647]">Tax Saved</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#0F5C52] tabular-nums">
                      {formatMoney(rec.estimatedTaxSavings, input.country)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#665647]">Cash Required</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#231B14] tabular-nums">
                      {formatMoney(rec.requiredCashOutflow, input.country)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#665647]">Yr-1 Cash Impact</dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#8A5016] tabular-nums">
                      {rec.netCashFlowImpactFirstYear < 0 ? '-' : '+'}
                      {formatMoney(Math.abs(rec.netCashFlowImpactFirstYear), input.country)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3 flex items-start gap-2 text-xs text-[#4E4034]">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8A5016]" aria-hidden="true" />
                  <span>{rec.liquidityAndLockIn}</span>
                </div>
              </div>

              <ul className="mt-3 space-y-1 border-t border-[#D9CBB6] pt-3 text-[11px] text-[#665647]">
                {rec.risksAndConditions.map((risk, i) => (
                  <li key={i}>• {risk}</li>
                ))}
              </ul>
            </motion.article>
          ))}
        </div>
      </section>

      {/* Section 3: Privacy-First Gemini Structured Explanation Panel */}
      <section
        aria-labelledby="ai-explain-heading"
        className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
      >
        <div className="flex flex-col justify-between gap-4 border-b border-[#D9CBB6] pb-4 sm:flex-row sm:items-center">
          <div className="flex items-start gap-2.5">
            <Sparkles className="mt-0.5 h-5 w-5 text-[#0F5C52] shrink-0" aria-hidden="true" />
            <div>
              <h2 id="ai-explain-heading" className="text-base font-semibold text-[#231B14]">
                Structured Tax Explanation (Level 0 · Provider-Abstracted)
              </h2>
              <p className="text-xs text-[#665647]">
                Explains your deterministic result without altering numbers. Works offline when
                external AI is turned off.
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] px-3 py-2 text-xs font-medium text-[#231B14]">
            <input
              type="checkbox"
              data-testid="external-ai-toggle"
              checked={aiConsent.externalAiEnabled}
              onChange={(e) => onToggleAiConsent(e.target.checked)}
              className="h-4 w-4 rounded border-[#BFA98E] accent-[#0F5C52]"
            />
            <span>External AI (Google Gemini)</span>
          </label>
        </div>

        {/* Explicit Privacy & Consent Notice */}
        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-3.5 text-xs text-[#4E4034]">
          <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#0F5C52]" aria-hidden="true" />
          <div>
            {aiConsent.externalAiEnabled ? (
              <span>
                <strong className="text-[#231B14]">Consent active:</strong> Minimized aggregate tax
                figures (and any optional question with personal identifiers automatically redacted
                server-side) will be sent to Google Gemini via the backend API. You can disable
                external AI at any time.
              </span>
            ) : (
              <span>
                <strong className="text-[#231B14]">External AI is OFF:</strong> Clicking Explain
                below generates an offline deterministic summary locally in your browser. Enable
                the toggle above to opt in to backend Google Gemini explanations.
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="ai-question" className="sr-only">
            Optional plain-English question about your tax breakdown
          </label>
          <input
            id="ai-question"
            type="text"
            placeholder="Optional question (e.g., Why is my effective rate lower than my marginal bracket?)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1 rounded-lg border border-[#BFA98E] bg-[#F7F1E7] px-3 py-2 text-xs text-[#231B14] focus:border-[#0F5C52] focus:outline-none"
          />
          <motion.button
            type="button"
            whileTap={{ scale: 0.98 }}
            disabled={isLoadingAi}
            onClick={handleRequestExplanation}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#231B14] px-4 py-2 text-xs font-medium text-[#F5EFE6] transition-colors hover:bg-[#0F5C52] disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {isLoadingAi
              ? 'Generating Explanation...'
              : aiConsent.externalAiEnabled
                ? 'Explain with Gemini'
                : 'Generate Local Summary'}
          </motion.button>
        </div>

        {aiError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-[#D4A5A5] bg-[#F3DFDF] p-3 text-xs text-[#7D2222]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{aiError}</span>
          </div>
        )}

        <AnimatePresence mode="wait">
          {explanation && (
            <motion.div
              key={explanation.generatedAt}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              data-testid="ai-explanation-output"
              className="mt-5 space-y-4 rounded-xl border border-[#C9B8A0] bg-[#E6DAC8] p-5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D2C2AB] pb-3">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#231B14]">
                  <CheckCircle2 className="h-4 w-4 text-[#0F5C52]" aria-hidden="true" />
                  {explanation.provider === 'google-gemini'
                    ? `Google Gemini (${explanation.model})`
                    : explanation.model}
                </span>
                <span className="text-[11px] text-[#665647]">{explanation.redactionSummary}</span>
              </div>

              <p className="text-sm leading-relaxed text-[#352A21]">
                {explanation.executiveSummary}
              </p>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <h3 className="font-semibold text-[#231B14]">Key Tax Drivers</h3>
                  <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                    {explanation.keyDrivers.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-[#231B14]">Assumptions to Verify</h3>
                  <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                    {explanation.assumptionChecks.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-[#231B14]">Lawful Planning Notes</h3>
                  <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                    {explanation.lawfulPlanningConsiderations.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <p className="border-t border-[#D2C2AB] pt-3 text-[11px] text-[#665647]">
                {explanation.nonAdvisoryNotice}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </div>
  );
};
