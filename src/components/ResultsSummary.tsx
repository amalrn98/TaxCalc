import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Download, ExternalLink, Info, ShieldCheck } from 'lucide-react';
import {
  PAY_PERIOD_META,
  type IndiaRegime,
  type PayPeriod,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from '../utils/taxEngine';
import { getJurisdictionCoverage } from '../jurisdictions/registry';
import { formatMoney, formatPercent } from '../utils/formatters';
import { AnimatedNumber } from './AnimatedNumber';

interface ResultsSummaryProps {
  input: UnifiedTaxInput;
  result: UnifiedTaxResult;
  activePeriod: PayPeriod;
  onSelectPeriod: (period: PayPeriod) => void;
  onSelectIndiaRegime: (regime: IndiaRegime) => void;
  onDownloadCsv: () => void;
}

export const ResultsSummary: React.FC<ResultsSummaryProps> = ({
  input,
  result,
  activePeriod,
  onSelectPeriod,
  onSelectIndiaRegime,
  onDownloadCsv,
}) => {
  const [showAuditTrace, setShowAuditTrace] = useState(false);

  const periodData = result.periods[activePeriod];
  const gross = result.grossIncome;
  const country = result.country;
  const showCents = activePeriod !== 'annual' && country !== 'IN';
  const coverage = getJurisdictionCoverage(country);
  const isVerified = coverage.coverageLevel === 'Verified Calculation & Optimisation';

  const segments = [
    {
      id: 'net',
      label: 'Net Take-Home',
      amount: periodData.netPay,
      share: gross > 0 ? (result.netTakeHome / gross) * 100 : 0,
      colorClass: 'bg-teal-700',
      swatchClass: 'bg-teal-700',
    },
    {
      id: 'primary',
      label: result.primaryTaxLabel,
      amount: periodData.incomeTax,
      share: gross > 0 ? (result.primaryTax / gross) * 100 : 0,
      colorClass: 'bg-slate-800',
      swatchClass: 'bg-slate-800',
    },
    {
      id: 'secondary',
      label: result.secondaryTaxLabel,
      amount: periodData.payrollTax,
      share: gross > 0 ? (result.secondaryTax / gross) * 100 : 0,
      colorClass: 'bg-slate-500',
      swatchClass: 'bg-slate-500',
    },
    {
      id: 'tertiary',
      label: result.tertiaryTaxLabel,
      amount: periodData.otherTax,
      share: gross > 0 ? (result.tertiaryTax / gross) * 100 : 0,
      colorClass: 'bg-amber-600',
      swatchClass: 'bg-amber-600',
    },
    {
      id: 'pretax',
      label: country === 'UK' ? 'Pension' : 'Pre-Tax Savings',
      amount: periodData.preTaxSavings,
      share: gross > 0 ? (result.preTaxSavings / gross) * 100 : 0,
      colorClass: 'bg-sky-600',
      swatchClass: 'bg-sky-600',
    },
  ].filter((segment) => segment.id === 'net' || segment.amount > 0);

  const takeHomePercent = gross > 0 ? (result.netTakeHome / gross) * 100 : 0;

  return (
    <section
      aria-labelledby="summary-heading"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      {/* Top toolbar row */}
      <div className="border-b border-slate-100 pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="summary-heading" className="text-xs font-medium text-slate-500">
                Estimated {periodData.label} Take-Home Pay
              </h2>
              <span
                data-testid="coverage-label"
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                  isVerified
                    ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200'
                    : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                }`}
              >
                {isVerified ? (
                  <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                ) : (
                  <Info className="h-3 w-3" aria-hidden="true" />
                )}
                {coverage.coverageLevel}
              </span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-baseline gap-3">
              <p className="font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums sm:text-4xl">
                <AnimatedNumber
                  data-testid="net-take-home"
                  value={periodData.netPay}
                  formatter={(v) => formatMoney(v, country, showCents)}
                />
              </p>
              <span className="font-mono text-sm font-medium text-teal-700 tabular-nums">
                {formatPercent(takeHomePercent, 1)} of gross
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Pay Period View"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1"
            >
              {(Object.keys(PAY_PERIOD_META) as PayPeriod[]).map((periodKey) => {
                const active = activePeriod === periodKey;
                return (
                  <button
                    key={periodKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectPeriod(periodKey)}
                    className={`relative rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                      active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="periodActiveBg"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-white shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{PAY_PERIOD_META[periodKey].label}</span>
                  </button>
                );
              })}
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </motion.button>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-slate-500">{result.scheduleSummaryLine}</p>
      </div>

      {/* India Old vs New Regime Side-by-Side Comparison Strip */}
      {result.country === 'IN' && result.indiaComparison && (
        <div className="mt-5 flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 sm:flex-row sm:items-center">
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Regime Comparison: </span>
            New Regime{' '}
            <span className="font-mono font-medium tabular-nums">
              {formatMoney(result.indiaComparison.newRegimeTax, 'IN')}
            </span>{' '}
            vs. Old Regime{' '}
            <span className="font-mono font-medium tabular-nums">
              {formatMoney(result.indiaComparison.oldRegimeTax, 'IN')}
            </span>
            {result.indiaComparison.savingsAmount > 0 && (
              <span className="ml-1 font-medium text-teal-800">
                —{' '}
                {result.indiaComparison.recommendedRegime === 'new'
                  ? 'New Regime'
                  : 'Old Regime'}{' '}
                saves{' '}
                <span className="font-mono tabular-nums">
                  {formatMoney(result.indiaComparison.savingsAmount, 'IN')}
                </span>
              </span>
            )}
          </div>
          {input.indiaRegime !== result.indiaComparison.recommendedRegime && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                onSelectIndiaRegime(result.indiaComparison!.recommendedRegime)
              }
              className="rounded-md border border-teal-700 bg-white px-3 py-1 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-50 whitespace-nowrap shrink-0"
            >
              Switch to{' '}
              {result.indiaComparison.recommendedRegime === 'new'
                ? 'New Regime'
                : 'Old Regime'}
            </motion.button>
          )}
        </div>
      )}

      {/* 4-column Key Tax Metrics */}
      <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
        <div className="sm:border-r sm:border-slate-100 sm:pr-4">
          <dt className="text-xs font-medium text-slate-500">Total Tax</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            <AnimatedNumber
              data-testid="total-tax"
              value={periodData.totalTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
            {formatPercent(result.effectiveTotalRate, 1)} effective
          </dd>
        </div>

        <div className="sm:border-r sm:border-slate-100 sm:pr-4">
          <dt className="text-xs font-medium text-slate-500">{result.primaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            <AnimatedNumber
              data-testid="primary-tax"
              value={periodData.incomeTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
            {formatPercent(result.marginalRate, 0)} marginal bracket
          </dd>
        </div>

        <div className="sm:border-r sm:border-slate-100 sm:pr-4">
          <dt className="text-xs font-medium text-slate-500">{result.secondaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            <AnimatedNumber
              data-testid="secondary-tax"
              value={periodData.payrollTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
            {result.secondaryTaxSublabel}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium text-slate-500">{result.tertiaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            <AnimatedNumber
              data-testid="tertiary-tax"
              value={periodData.otherTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
            {result.tertiaryTaxSublabel}
          </dd>
        </div>
      </dl>

      {/* Proportional Income Distribution Bar */}
      <div className="mt-6 border-t border-slate-100 pt-5">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span className="font-medium text-slate-700">Gross Income Allocation</span>
          <span className="font-mono tabular-nums">
            Gross: {formatMoney(periodData.gross, country, showCents)}
          </span>
        </div>

        <div
          role="img"
          aria-label={`Income allocation: ${segments
            .map((s) => `${s.label} ${formatPercent(s.share, 1)}`)
            .join(', ')}`}
          className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-slate-100"
        >
          {segments.map((segment) => (
            <motion.div
              key={segment.id}
              initial={false}
              animate={{ width: `${Math.max(0, segment.share)}%` }}
              transition={{ type: 'spring', stiffness: 280, damping: 32 }}
              className={segment.colorClass}
            />
          ))}
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3 lg:grid-cols-5">
          {segments.map((segment) => (
            <div key={segment.id} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-xs ${segment.swatchClass}`}
              />
              <div className="min-w-0">
                <div className="truncate text-xs text-slate-600">{segment.label}</div>
                <div className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                  {formatMoney(segment.amount, country, showCents)}{' '}
                  <span className="text-slate-400">({formatPercent(segment.share, 1)})</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expandable Decimal Trace, Official Sources & Known Limitations */}
      <div className="mt-5 border-t border-slate-100 pt-4">
        <button
          type="button"
          aria-expanded={showAuditTrace}
          onClick={() => setShowAuditTrace((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-medium text-slate-600 transition-colors hover:text-slate-900"
        >
          <span>
            Rule Trace, Official Sources &amp; Known Limitations ({result.audit.appliedRuleIds.length}{' '}
            rules · Engine {result.audit.engineVersion})
          </span>
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${
              showAuditTrace ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        <AnimatePresence initial={false}>
          {showAuditTrace && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="overflow-hidden"
            >
              <div className="mt-4 space-y-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div>
                  <h3 className="font-semibold text-slate-900">Deterministic Calculation Steps</h3>
                  <ol className="mt-2 space-y-1.5">
                    {result.audit.steps.map((step) => (
                      <li
                        key={step.stepOrder}
                        className="flex flex-col justify-between gap-1 border-b border-slate-200/70 pb-1.5 last:border-b-0 sm:flex-row sm:items-center"
                      >
                        <div>
                          <span className="font-mono text-[11px] text-teal-800">{step.ruleId}</span>{' '}
                          <span className="font-medium text-slate-800">{step.label}:</span>{' '}
                          <span className="text-slate-600">{step.formulaSummary}</span>
                        </div>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                          {step.outputAmount}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-900">Authoritative Legal Sources</h3>
                  <ul className="mt-1.5 space-y-1">
                    {coverage.officialSources.map((src) => (
                      <li key={src.id} className="flex flex-wrap items-center gap-x-2 text-slate-600">
                        <span className="font-mono text-[11px] text-slate-500">{src.id}</span>
                        <a
                          href={src.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-teal-800 underline decoration-teal-700/40 underline-offset-2 hover:text-teal-950"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <span className="text-slate-400">({src.authority})</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-slate-900">Known Limitations</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-slate-600">
                    {result.audit.limitations.map((lim, i) => (
                      <li key={i}>{lim}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
