import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Info,
  RefreshCw,
  SearchCheck,
  Sparkles,
} from 'lucide-react';
import { COUNTRY_META, type UnifiedTaxResult } from '../utils/taxEngine';

export interface SecondOpinionResponse {
  provider: string;
  model: string;
  checkedAt: string;
  cached?: boolean;
  groundingMode?: 'search_grounded' | 'model_review';
  redactionSummary: string;
  verdict: 'confirmed_current' | 'update_flagged' | 'verify_assumptions';
  headline: string;
  summary: string;
  arithmeticAndRuleCheck: string[];
  latestStatutoryUpdates: string[];
  watchouts: string[];
  sources: Array<{ title: string; uri: string }>;
  nonAdvisoryNotice: string;
}

interface SecondOpinionCardProps {
  result: UnifiedTaxResult;
  autoCheckEnabled: boolean;
  onToggleAutoCheck: (enabled: boolean) => void;
  onRecordAuditEvent?: (summary: string) => void;
}

const DEBOUNCE_MS = 1800;
const DEFAULT_QUOTA_COOLDOWN_MS = 45 * 1000;

// Persist cache and recent failure state across workspace tab switches so unmounting
// and remounting SecondOpinionCard never fires duplicate Gemini requests.
const moduleSecondOpinionCache = new Map<string, SecondOpinionResponse>();
const moduleFailedFingerprints = new Set<string>();
let moduleQuotaCooldownUntil = 0;

export const SecondOpinionCard: React.FC<SecondOpinionCardProps> = ({
  result,
  autoCheckEnabled,
  onToggleAutoCheck,
  onRecordAuditEvent,
}) => {
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [opinion, setOpinion] = useState<SecondOpinionResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const abortRef = useRef<AbortController | null>(null);
  const auditCallbackRef = useRef(onRecordAuditEvent);
  auditCallbackRef.current = onRecordAuditEvent;

  const meta = COUNTRY_META[result.country];

  const payload = useMemo(
    () => ({
      jurisdiction: result.country,
      taxPeriodLabel: result.audit.taxPeriodLabel,
      currency: meta.currency,
      grossIncome: result.grossIncome,
      taxableIncome: result.taxableIncome,
      appliedDeduction: result.appliedDeduction,
      primaryTaxLabel: result.primaryTaxLabel,
      primaryTax: result.primaryTax,
      secondaryTaxLabel: result.secondaryTaxLabel,
      secondaryTax: result.secondaryTax,
      tertiaryTaxLabel: result.tertiaryTaxLabel,
      tertiaryTax: result.tertiaryTax,
      totalTax: result.totalTax,
      netTakeHome: result.netTakeHome,
      effectiveTotalRate: result.effectiveTotalRate,
      marginalRate: result.marginalRate,
      scheduleSummaryLine: result.scheduleSummaryLine,
      appliedRuleIds: result.audit.appliedRuleIds,
      assumptions: result.audit.assumptions,
    }),
    [meta.currency, result]
  );

  const fingerprint = useMemo(
    () =>
      [
        payload.jurisdiction,
        payload.taxPeriodLabel,
        payload.scheduleSummaryLine,
        Math.round(payload.grossIncome),
        Math.round(payload.taxableIncome),
        Math.round(payload.totalTax),
        payload.appliedRuleIds.join(','),
      ].join('|'),
    [payload]
  );

  const payloadRef = useRef(payload);
  payloadRef.current = payload;
  const fingerprintRef = useRef(fingerprint);
  fingerprintRef.current = fingerprint;

  const runVerification = useCallback(async (forceRefresh = false) => {
    const activeFingerprint = fingerprintRef.current;
    const activePayload = payloadRef.current;

    if (!forceRefresh) {
      const cached = moduleSecondOpinionCache.get(activeFingerprint);
      if (cached) {
        setOpinion(cached);
        setErrorMessage(null);
        setErrorCode(null);
        setStatus('ready');
        return;
      }

      if (Date.now() < moduleQuotaCooldownUntil) {
        const waitSeconds = Math.max(
          1,
          Math.ceil((moduleQuotaCooldownUntil - Date.now()) / 1000)
        );
        setErrorCode('AI_QUOTA_EXCEEDED');
        setErrorMessage(
          `Gemini Free Tier quota is cooling down. Auto-check is paused for ${waitSeconds}s (click Retry Check to try sooner).`
        );
        setStatus('error');
        return;
      }

      if (moduleFailedFingerprints.has(activeFingerprint)) {
        return;
      }
    }

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    setStatus('loading');
    setErrorMessage(null);
    setErrorCode(null);

    try {
      const response = await fetch('/api/v1/ai/second-opinion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(activePayload),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = typeof data?.code === 'string' ? data.code : 'REQUEST_FAILED';
        moduleFailedFingerprints.add(activeFingerprint);
        if (response.status === 429 || code === 'AI_QUOTA_EXCEEDED' || code === 'RATE_LIMITED') {
          const retrySeconds =
            typeof data?.retryAfterSeconds === 'number' && data.retryAfterSeconds > 0
              ? data.retryAfterSeconds
              : Math.ceil(DEFAULT_QUOTA_COOLDOWN_MS / 1000);
          moduleQuotaCooldownUntil = Date.now() + retrySeconds * 1000;
        }
        setErrorCode(code);
        setErrorMessage(
          typeof data?.message === 'string'
            ? data.message
            : 'Gemini statutory check could not complete right now.'
        );
        setStatus('error');
        return;
      }

      const verified = data as SecondOpinionResponse;
      moduleFailedFingerprints.delete(activeFingerprint);
      moduleSecondOpinionCache.set(activeFingerprint, verified);
      setOpinion(verified);
      setStatus('ready');
      const modeLabel =
        verified.groundingMode === 'search_grounded'
          ? 'Search-Grounded'
          : 'Free-Tier Model Review';
      auditCallbackRef.current?.(
        `Gemini ${modeLabel} second opinion (${verified.verdict}) completed for ${activePayload.jurisdiction} ${activePayload.taxPeriodLabel}.`
      );
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      moduleFailedFingerprints.add(activeFingerprint);
      setErrorCode('NETWORK_ERROR');
      setErrorMessage(
        'Unable to reach the Gemini second-opinion endpoint. Your deterministic calculation above remains complete.'
      );
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!autoCheckEnabled) {
      if (abortRef.current) abortRef.current.abort();
      return;
    }

    const cached = moduleSecondOpinionCache.get(fingerprint);
    if (cached) {
      setOpinion(cached);
      setErrorMessage(null);
      setErrorCode(null);
      setStatus('ready');
      return;
    }

    if (moduleFailedFingerprints.has(fingerprint)) {
      return;
    }

    const timer = window.setTimeout(() => {
      void runVerification(false);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [autoCheckEnabled, fingerprint, runVerification]);

  useEffect(() => {
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, []);

  const isSearchGrounded = opinion?.groundingMode === 'search_grounded';

  const verdictConfig =
    opinion?.verdict === 'confirmed_current'
      ? {
          label: isSearchGrounded ? 'Aligned with Latest Law' : 'Verified · Model Review',
          badgeClass: 'bg-[#DDEAE6] text-[#0E4F46] ring-1 ring-inset ring-[#B4D1C8]',
          Icon: CheckCircle2,
        }
      : opinion?.verdict === 'update_flagged'
        ? {
            label: 'Recent Law Update Flagged',
            badgeClass: 'bg-[#EFE1C6] text-[#6E4414] ring-1 ring-inset ring-[#D8BC8E]',
            Icon: AlertTriangle,
          }
        : {
            label: 'Verify Filing Assumptions',
            badgeClass: 'bg-[#E6DAC8] text-[#4E4034] ring-1 ring-inset ring-[#C9B8A0]',
            Icon: Info,
          };

  const VerdictIcon = verdictConfig.Icon;

  return (
    <section
      aria-labelledby="second-opinion-heading"
      data-testid="second-opinion-card"
      className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-3 border-b border-[#D9CBB6] pb-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#B4D1C8] bg-[#DDEAE6] text-[#0E4F46]">
            <SearchCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="second-opinion-heading"
                className="text-sm font-semibold tracking-tight text-[#231B14]"
              >
                Gemini Statutory Second Opinion
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#665647]">
                {isSearchGrounded ? 'Layer 2 · Search-Grounded' : 'Layer 2 · Free-Tier Review'}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#665647]">
              Automatically cross-checks deterministic figures against enacted {meta.name} statutory
              rules using anonymized numbers only.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-[#C9B8A0] bg-[#E6DAC8] px-2.5 py-1.5 text-xs font-medium text-[#352A21]">
            <input
              type="checkbox"
              data-testid="auto-second-opinion-toggle"
              checked={autoCheckEnabled}
              onChange={(e) => onToggleAutoCheck(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-[#BFA98E] accent-[#0F5C52]"
            />
            <span>Auto-check</span>
          </label>

          <button
            type="button"
            data-testid="second-opinion-refresh"
            disabled={status === 'loading'}
            onClick={() => void runVerification(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#C9B8A0] bg-[#F7F1E7] px-2.5 py-1.5 text-xs font-medium text-[#352A21] transition-colors hover:border-[#B5A085] hover:bg-[#E7DCCB] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin text-[#0F5C52]' : ''}`}
              aria-hidden="true"
            />
            <span>{status === 'loading' ? 'Checking...' : opinion ? 'Re-verify' : 'Verify Now'}</span>
          </button>

          {opinion && (
            <button
              type="button"
              aria-expanded={expanded}
              aria-label={expanded ? 'Collapse second opinion details' : 'Expand second opinion details'}
              onClick={() => setExpanded((prev) => !prev)}
              className="rounded-md p-1.5 text-[#665647] transition-colors hover:bg-[#E6DAC8] hover:text-[#231B14]"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      </div>

      {/* Body States */}
      <div className="mt-4">
        {!autoCheckEnabled && status !== 'ready' && status !== 'loading' && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] px-3.5 py-2.5 text-xs text-[#4E4034]">
            <span>
              Auto second-opinion check is paused (100% local deterministic mode). Click{' '}
              <strong className="font-medium text-[#231B14]">Verify Now</strong> or re-enable
              Auto-check anytime.
            </span>
          </div>
        )}

        {status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-lg border border-[#B4D1C8] bg-[#DDEAE6]/80 px-4 py-3 text-xs text-[#0E4F46]"
          >
            <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-[#0F5C52]" aria-hidden="true" />
            <span>
              Cross-checking your {meta.name} ({result.audit.taxPeriodLabel}) deterministic schedule
              with Gemini...
            </span>
          </div>
        )}

        {status === 'error' && (
          <div
            role="status"
            data-testid="second-opinion-status-error"
            className="flex flex-col justify-between gap-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] px-4 py-3 text-xs text-[#352A21] sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#665647]" aria-hidden="true" />
              <div>
                <p className="font-medium text-[#231B14]">
                  {errorCode === 'AI_NOT_CONFIGURED'
                    ? 'Gemini Second Opinion is ready once an API key is attached'
                    : 'Gemini Second Opinion temporarily unavailable'}
                </p>
                <p className="mt-0.5 text-[#4E4034]">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runVerification(true)}
              className="rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-3 py-1.5 text-xs font-medium text-[#231B14] hover:bg-[#E7DCCB] whitespace-nowrap shrink-0"
            >
              Retry Check
            </button>
          </div>
        )}

        <AnimatePresence initial={false}>
          {status === 'ready' && opinion && (
            <motion.div
              key={opinion.checkedAt}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              data-testid="second-opinion-result"
              className="space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${verdictConfig.badgeClass}`}
                  >
                    <VerdictIcon className="h-3 w-3" aria-hidden="true" />
                    {verdictConfig.label}
                  </span>
                  <h3 className="text-sm font-semibold text-[#231B14]">{opinion.headline}</h3>
                </div>
                <span className="font-mono text-[11px] text-[#665647]">
                  {opinion.model}{' '}
                  {opinion.cached
                    ? '· cached'
                    : isSearchGrounded
                      ? '· live search'
                      : '· free-tier review'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-[#352A21] sm:text-sm">{opinion.summary}</p>

              {expanded && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 rounded-lg border border-[#D2C2AB] bg-[#E6DAC8] p-4 text-xs md:grid-cols-3">
                    <div>
                      <h4 className="font-semibold text-[#231B14]">Rule &amp; Bracket Audit</h4>
                      <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                        {opinion.arithmeticAndRuleCheck.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold text-[#231B14]">Latest Statutory Updates</h4>
                      <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                        {opinion.latestStatutoryUpdates.length > 0 ? (
                          opinion.latestStatutoryUpdates.map((item, idx) => (
                            <li key={idx}>• {item}</li>
                          ))
                        ) : (
                          <li>• No breaking rate changes flagged for {result.audit.taxPeriodLabel}.</li>
                        )}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold text-[#231B14]">Filing Watch-Outs</h4>
                      <ul className="mt-1.5 space-y-1 text-[#4E4034]">
                        {opinion.watchouts.length > 0 ? (
                          opinion.watchouts.map((item, idx) => <li key={idx}>• {item}</li>)
                        ) : (
                          <li>• Verify deductions against your final annual statements.</li>
                        )}
                      </ul>
                    </div>
                  </div>

                  {opinion.sources.length > 0 && (
                    <div>
                      <div className="text-[11px] font-medium uppercase tracking-wider text-[#665647]">
                        Live Grounding Sources Checked
                      </div>
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {opinion.sources.map((src) => (
                          <li key={src.uri}>
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#C9B8A0] bg-[#F7F1E7] px-2.5 py-1 text-[11px] font-medium text-[#0E4F46] transition-colors hover:border-[#0F5C52] hover:bg-[#DDEAE6]"
                            >
                              <span className="max-w-[220px] truncate">{src.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#D9CBB6] pt-3 text-[11px] text-[#665647]">
                    <span>{opinion.nonAdvisoryNotice}</span>
                    <span className="font-mono text-[#665647]">{opinion.redactionSummary}</span>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
