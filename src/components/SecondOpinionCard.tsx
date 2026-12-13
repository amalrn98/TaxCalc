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

const DEBOUNCE_MS = 900;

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

  const clientCacheRef = useRef<Map<string, SecondOpinionResponse>>(new Map());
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

  const runVerification = useCallback(
    async (forceRefresh = false) => {
      if (!forceRefresh) {
        const cached = clientCacheRef.current.get(fingerprint);
        if (cached) {
          setOpinion(cached);
          setErrorMessage(null);
          setErrorCode(null);
          setStatus('ready');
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
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          setErrorCode(typeof data?.code === 'string' ? data.code : 'REQUEST_FAILED');
          setErrorMessage(
            typeof data?.message === 'string'
              ? data.message
              : 'Live Gemini statutory check could not complete right now.'
          );
          setStatus('error');
          return;
        }

        const verified = data as SecondOpinionResponse;
        clientCacheRef.current.set(fingerprint, verified);
        setOpinion(verified);
        setStatus('ready');
        auditCallbackRef.current?.(
          `Gemini Search-Grounded second opinion (${verified.verdict}) completed for ${payload.jurisdiction} ${payload.taxPeriodLabel}.`
        );
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setErrorCode('NETWORK_ERROR');
        setErrorMessage(
          'Unable to reach the Gemini second-opinion endpoint. Your deterministic calculation above remains complete.'
        );
        setStatus('error');
      }
    },
    [fingerprint, payload]
  );

  useEffect(() => {
    if (!autoCheckEnabled) {
      if (abortRef.current) abortRef.current.abort();
      return;
    }

    const cached = clientCacheRef.current.get(fingerprint);
    if (cached) {
      setOpinion(cached);
      setErrorMessage(null);
      setErrorCode(null);
      setStatus('ready');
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

  const verdictConfig =
    opinion?.verdict === 'confirmed_current'
      ? {
          label: 'Aligned with Latest Law',
          badgeClass: 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200',
          Icon: CheckCircle2,
        }
      : opinion?.verdict === 'update_flagged'
        ? {
            label: 'Recent Law Update Flagged',
            badgeClass: 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200',
            Icon: AlertTriangle,
          }
        : {
            label: 'Verify Filing Assumptions',
            badgeClass: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-200',
            Icon: Info,
          };

  const VerdictIcon = verdictConfig.Icon;

  return (
    <section
      aria-labelledby="second-opinion-heading"
      data-testid="second-opinion-card"
      className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6"
    >
      {/* Header Row */}
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-teal-200 bg-teal-50 text-teal-800">
            <SearchCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="second-opinion-heading"
                className="text-sm font-semibold tracking-tight text-slate-900"
              >
                Gemini Live Statutory Second Opinion
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Layer 2 · Search-Grounded
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Automatically cross-checks deterministic figures against latest official{' '}
              {meta.name} tax updates using anonymized numbers only.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              data-testid="auto-second-opinion-toggle"
              checked={autoCheckEnabled}
              onChange={(e) => onToggleAutoCheck(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 accent-teal-700"
            />
            <span>Auto-check</span>
          </label>

          <button
            type="button"
            data-testid="second-opinion-refresh"
            disabled={status === 'loading'}
            onClick={() => void runVerification(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${status === 'loading' ? 'animate-spin text-teal-700' : ''}`}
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
              className="rounded-md p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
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
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600">
            <span>
              Auto second-opinion check is paused (100% local deterministic mode). Click{' '}
              <strong className="font-medium text-slate-800">Verify Now</strong> or re-enable
              Auto-check anytime.
            </span>
          </div>
        )}

        {status === 'loading' && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-3 rounded-lg border border-teal-100 bg-teal-50/40 px-4 py-3 text-xs text-teal-900"
          >
            <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-teal-700" aria-hidden="true" />
            <span>
              Cross-checking your {meta.name} ({result.audit.taxPeriodLabel}) deterministic schedule
              against live official tax updates via Google Search...
            </span>
          </div>
        )}

        {status === 'error' && (
          <div
            role="status"
            data-testid="second-opinion-status-error"
            className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-700 sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-2.5">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-900">
                  {errorCode === 'AI_NOT_CONFIGURED'
                    ? 'Live Gemini Second Opinion is ready once an API key is attached'
                    : 'Live Gemini Second Opinion temporarily unavailable'}
                </p>
                <p className="mt-0.5 text-slate-600">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runVerification(true)}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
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
                  <h3 className="text-sm font-semibold text-slate-900">{opinion.headline}</h3>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  {opinion.model} {opinion.cached ? '· cached' : '· live search'}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-slate-700 sm:text-sm">{opinion.summary}</p>

              {expanded && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-100 bg-slate-50/70 p-4 text-xs md:grid-cols-3">
                    <div>
                      <h4 className="font-semibold text-slate-900">Rule &amp; Bracket Audit</h4>
                      <ul className="mt-1.5 space-y-1 text-slate-600">
                        {opinion.arithmeticAndRuleCheck.map((item, idx) => (
                          <li key={idx}>• {item}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="font-semibold text-slate-900">Latest Statutory Updates</h4>
                      <ul className="mt-1.5 space-y-1 text-slate-600">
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
                      <h4 className="font-semibold text-slate-900">Filing Watch-Outs</h4>
                      <ul className="mt-1.5 space-y-1 text-slate-600">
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
                      <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                        Live Grounding Sources Checked
                      </div>
                      <ul className="mt-1.5 flex flex-wrap gap-2">
                        {opinion.sources.map((src) => (
                          <li key={src.uri}>
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-teal-800 transition-colors hover:border-teal-300 hover:bg-teal-50/50"
                            >
                              <span className="max-w-[220px] truncate">{src.title}</span>
                              <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                    <span>{opinion.nonAdvisoryNotice}</span>
                    <span className="font-mono text-slate-400">{opinion.redactionSummary}</span>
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
