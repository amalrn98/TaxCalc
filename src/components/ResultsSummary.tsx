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
      colorClass: 'bg-[#0F5C52]',
      swatchClass: 'bg-[#0F5C52]',
    },
    {
      id: 'primary',
      label: result.primaryTaxLabel,
      amount: periodData.incomeTax,
      share: gross > 0 ? (result.primaryTax / gross) * 100 : 0,
      colorClass: 'bg-[#382C22]',
      swatchClass: 'bg-[#382C22]',
    },
    {
      id: 'secondary',
      label: result.secondaryTaxLabel,
      amount: periodData.payrollTax,
      share: gross > 0 ? (result.secondaryTax / gross) * 100 : 0,
      colorClass: 'bg-[#7A6654]',
      swatchClass: 'bg-[#7A6654]',
    },
    {
      id: 'tertiary',
      label: result.tertiaryTaxLabel,
      amount: periodData.otherTax,
      share: gross > 0 ? (result.tertiaryTax / gross) * 100 : 0,
      colorClass: 'bg-[#A66A2C]',
      swatchClass: 'bg-[#A66A2C]',
    },
    {
      id: 'pretax',
      label: country === 'UK' ? 'Pension' : 'Pre-Tax Savings',
      amount: periodData.preTaxSavings,
      share: gross > 0 ? (result.preTaxSavings / gross) * 100 : 0,
      colorClass: 'bg-[#2E6B7E]',
      swatchClass: 'bg-[#2E6B7E]',
    },
  ].filter((segment) => segment.id === 'net' || segment.amount > 0);

  const takeHomePercent = gross > 0 ? (result.netTakeHome / gross) * 100 : 0;

  return (
    <section
      aria-labelledby="summary-heading"
      className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
    >
      {/* Top toolbar row */}
      <div className="border-b border-[#D9CBB6] pb-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="summary-heading" className="text-xs font-medium text-[#665647]">
                Estimated {periodData.label} Take-Home Pay
              </h2>
              <span
                data-testid="coverage-label"
                className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                  isVerified
                    ? 'bg-[#DDEAE6] text-[#0E4F46] ring-1 ring-inset ring-[#B4D1C8]'
                    : 'bg-[#EFE1C6] text-[#6E4414] ring-1 ring-inset ring-[#D8BC8E]'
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
              <p className="font-mono text-3xl font-semibold tracking-tight text-[#231B14] tabular-nums sm:text-4xl">
                <AnimatedNumber
                  data-testid="net-take-home"
                  value={periodData.netPay}
                  formatter={(v) => formatMoney(v, country, showCents)}
                />
              </p>
              <span className="font-mono text-sm font-medium text-[#0F5C52] tabular-nums">
                {formatPercent(takeHomePercent, 1)} of gross
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Pay Period View"
              className="inline-flex items-center gap-0.5 rounded-lg bg-[#DDD0BC] p-1"
            >
              {(Object.keys(PAY_PERIOD_META) as PayPeriod[]).map((periodKey) => {
                const active = activePeriod === periodKey;
                return (
                  <button
                    key={periodKey}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectPeriod(periodKey)}
                    className={`relative rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5C52] ${
                      active ? 'text-[#231B14]' : 'text-[#524336] hover:text-[#231B14]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="periodActiveBg"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-md bg-[#F7F1E7] shadow-xs"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9B8A0] bg-[#F7F1E7] px-3 py-1.5 text-xs font-medium text-[#352A21] transition-colors hover:border-[#B5A085] hover:bg-[#E7DCCB] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C52]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export CSV
            </motion.button>
          </div>
        </div>

        <p className="mt-2.5 text-xs text-[#665647]">{result.scheduleSummaryLine}</p>
      </div>

      {/* India Old vs New Regime Side-by-Side Comparison Strip */}
      {result.country === 'IN' && result.indiaComparison && (
        <div className="mt-5 flex flex-col justify-between gap-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] px-4 py-3 sm:flex-row sm:items-center">
          <div className="text-xs text-[#352A21]">
            <span className="font-semibold text-[#231B14]">Regime Comparison: </span>
            New Regime{' '}
            <span className="font-mono font-medium tabular-nums">
              {formatMoney(result.indiaComparison.newRegimeTax, 'IN')}
            </span>{' '}
            vs. Old Regime{' '}
            <span className="font-mono font-medium tabular-nums">
              {formatMoney(result.indiaComparison.oldRegimeTax, 'IN')}
            </span>
            {result.indiaComparison.savingsAmount > 0 && (
              <span className="ml-1 font-medium text-[#0E4F46]">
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
              className="rounded-md border border-[#0F5C52] bg-[#F7F1E7] px-3 py-1 text-xs font-medium text-[#0E4F46] transition-colors hover:bg-[#DDEAE6] whitespace-nowrap shrink-0"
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
        <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
          <dt className="text-xs font-medium text-[#665647]">Total Tax</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
            <AnimatedNumber
              data-testid="total-tax"
              value={periodData.totalTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
            {formatPercent(result.effectiveTotalRate, 1)} effective
          </dd>
        </div>

        <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
          <dt className="text-xs font-medium text-[#665647]">{result.primaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
            <AnimatedNumber
              data-testid="primary-tax"
              value={periodData.incomeTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
            {formatPercent(result.marginalRate, 0)} marginal bracket
          </dd>
        </div>

        <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
          <dt className="text-xs font-medium text-[#665647]">{result.secondaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
            <AnimatedNumber
              data-testid="secondary-tax"
              value={periodData.payrollTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
            {result.secondaryTaxSublabel}
          </dd>
        </div>

        <div>
          <dt className="text-xs font-medium text-[#665647]">{result.tertiaryTaxLabel}</dt>
          <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
            <AnimatedNumber
              data-testid="tertiary-tax"
              value={periodData.otherTax}
              formatter={(v) => formatMoney(v, country, showCents)}
            />
          </dd>
          <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
            {result.tertiaryTaxSublabel}
          </dd>
        </div>
      </dl>

      {/* Proportional Income Distribution Bar */}
      <div className="mt-6 border-t border-[#D9CBB6] pt-5">
        <div className="flex items-center justify-between text-xs text-[#665647]">
          <span className="font-medium text-[#352A21]">Gross Income Allocation</span>
          <span className="font-mono tabular-nums">
            Gross: {formatMoney(periodData.gross, country, showCents)}
          </span>
        </div>

        <div
          role="img"
          aria-label={`Income allocation: ${segments
            .map((s) => `${s.label} ${formatPercent(s.share, 1)}`)
            .join(', ')}`}
          className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-[#DDD0BC]"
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
                <div className="truncate text-xs text-[#4E4034]">{segment.label}</div>
                <div className="font-mono text-xs font-medium text-[#231B14] tabular-nums">
                  {formatMoney(segment.amount, country, showCents)}{' '}
                  <span className="text-[#665647]">({formatPercent(segment.share, 1)})</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expandable Decimal Trace, Official Sources & Known Limitations */}
      <div className="mt-5 border-t border-[#D9CBB6] pt-4">
        <button
          type="button"
          aria-expanded={showAuditTrace}
          onClick={() => setShowAuditTrace((prev) => !prev)}
          className="flex w-full items-center justify-between text-left text-xs font-medium text-[#4E4034] transition-colors hover:text-[#231B14]"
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
              <div className="mt-4 space-y-4 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4 text-xs">
                <div>
                  <h3 className="font-semibold text-[#231B14]">Deterministic Calculation Steps</h3>
                  <ol className="mt-2 space-y-1.5">
                    {result.audit.steps.map((step) => (
                      <li
                        key={step.stepOrder}
                        className="flex flex-col justify-between gap-1 border-b border-[#D2C2AB] pb-1.5 last:border-b-0 sm:flex-row sm:items-center"
                      >
                        <div>
                          <span className="font-mono text-[11px] text-[#0E4F46]">{step.ruleId}</span>{' '}
                          <span className="font-medium text-[#352A21]">{step.label}:</span>{' '}
                          <span className="text-[#4E4034]">{step.formulaSummary}</span>
                        </div>
                        <span className="font-mono font-semibold text-[#231B14] tabular-nums shrink-0">
                          {step.outputAmount}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div>
                  <h3 className="font-semibold text-[#231B14]">Authoritative Legal Sources</h3>
                  <ul className="mt-1.5 space-y-1">
                    {coverage.officialSources.map((src) => (
                      <li key={src.id} className="flex flex-wrap items-center gap-x-2 text-[#4E4034]">
                        <span className="font-mono text-[11px] text-[#665647]">{src.id}</span>
                        <a
                          href={src.officialUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#0E4F46] underline decoration-[#0F5C52]/40 underline-offset-2 hover:text-[#083831]"
                        >
                          {src.title}
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <span className="text-[#665647]">({src.authority})</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="font-semibold text-[#231B14]">Known Limitations</h3>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-[#4E4034]">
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
