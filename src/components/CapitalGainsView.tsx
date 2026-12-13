import React from 'react';
import {
  COUNTRY_META,
  type CapitalGainsInput,
  type CapitalGainsResult,
  type CountryCode,
  type UnifiedTaxResult,
} from '../utils/taxEngine';
import { formatMoney, formatPercent, parseNumericInput } from '../utils/formatters';
import { CountrySelectorBar } from './CountrySelectorBar';

interface CapitalGainsViewProps {
  country: CountryCode;
  onChangeCountry: (country: CountryCode) => void;
  cgInput: CapitalGainsInput;
  onChangeCgInput: (next: CapitalGainsInput) => void;
  cgResult: CapitalGainsResult;
  ordinaryResult: UnifiedTaxResult;
}

export const CapitalGainsView: React.FC<CapitalGainsViewProps> = ({
  country,
  onChangeCountry,
  cgInput,
  onChangeCgInput,
  cgResult,
  ordinaryResult,
}) => {
  const meta = COUNTRY_META[country];

  const updateField = <K extends keyof CapitalGainsInput>(
    key: K,
    value: CapitalGainsInput[K]
  ) => {
    onChangeCgInput({ ...cgInput, [key]: value });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            Capital Gains &amp; Equity Modeling
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Model short-term gains, long-term equity sales, and RSU vesting stacked on
            top of your {meta.name} ordinary income ({formatMoney(ordinaryResult.grossIncome, country)}).
          </p>
        </div>

        <CountrySelectorBar country={country} onChangeCountry={onChangeCountry} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Input Panel */}
        <section
          aria-labelledby="equity-inputs-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4"
        >
          <h2
            id="equity-inputs-heading"
            className="border-b border-slate-100 pb-4 text-base font-semibold tracking-tight text-slate-900"
          >
            Realized Gains &amp; Vesting
          </h2>

          <div className="mt-5 space-y-5">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="stcg-input"
                  className="block text-xs font-medium text-slate-600"
                >
                  Short-Term Capital Gains
                </label>
                <span className="text-xs text-slate-400">Held &le; 12 mo</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  {meta.symbol}
                </span>
                <input
                  id="stcg-input"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 25000 : 1000}
                  value={cgInput.shortTermGain === 0 ? '' : cgInput.shortTermGain}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('shortTermGain', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="ltcg-input"
                  className="block text-xs font-medium text-slate-600"
                >
                  Long-Term Capital Gains
                </label>
                <span className="text-xs text-slate-400">Held &gt; 12 mo</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  {meta.symbol}
                </span>
                <input
                  id="ltcg-input"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 25000 : 1000}
                  value={cgInput.longTermGain === 0 ? '' : cgInput.longTermGain}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('longTermGain', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="rsu-input"
                  className="block text-xs font-medium text-slate-600"
                >
                  RSU / ESOP Vesting Value
                </label>
                <span className="text-xs text-slate-400">Ordinary income</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  {meta.symbol}
                </span>
                <input
                  id="rsu-input"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 50000 : 1000}
                  value={
                    cgInput.rsuVestingValue === 0 ? '' : cgInput.rsuVestingValue
                  }
                  placeholder="0"
                  onChange={(e) =>
                    updateField('rsuVestingValue', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 pt-4 text-xs text-slate-500">
              Base Ordinary Taxable Income:{' '}
              <span className="font-mono font-medium text-slate-900 tabular-nums">
                {formatMoney(ordinaryResult.taxableIncome, country)}
              </span>
            </div>
          </div>
        </section>

        {/* Right Breakdown Panel */}
        <div className="space-y-6 lg:col-span-8">
          <section
            aria-labelledby="equity-summary-heading"
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <div className="border-b border-slate-100 pb-5">
              <h2
                id="equity-summary-heading"
                className="text-xs font-medium text-slate-500"
              >
                Estimated Net Equity Proceeds After Tax
              </h2>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <p
                  data-testid="net-equity-proceeds"
                  className="font-mono text-3xl font-semibold tracking-tight text-slate-900 tabular-nums sm:text-4xl"
                >
                  {formatMoney(cgResult.netEquityProceeds, country)}
                </p>
                <span className="font-mono text-sm font-medium text-teal-700 tabular-nums">
                  {formatPercent(cgResult.effectiveEquityRate, 1)} effective tax
                </span>
              </div>
              <p className="mt-2 text-xs text-slate-500">
                Total Gains &amp; Vests:{' '}
                <span className="font-mono text-slate-800 tabular-nums">
                  {formatMoney(cgResult.totalEquityProceeds, country)}
                </span>
                {cgResult.exemptionApplied > 0 && (
                  <>
                    {' '}
                    · Annual Exemption Applied:{' '}
                    <span className="font-mono text-teal-800 tabular-nums">
                      {formatMoney(cgResult.exemptionApplied, country)}
                    </span>
                  </>
                )}
              </p>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <div className="sm:border-r sm:border-slate-100 sm:pr-4">
                <dt className="text-xs font-medium text-slate-500">
                  Total Equity Tax
                </dt>
                <dd
                  data-testid="total-equity-tax"
                  className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums"
                >
                  {formatMoney(cgResult.totalEquityTax, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
                  Combined liability
                </dd>
              </div>

              <div className="sm:border-r sm:border-slate-100 sm:pr-4">
                <dt className="text-xs font-medium text-slate-500">
                  Short-Term Tax
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatMoney(cgResult.shortTermTax, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
                  On {formatMoney(cgResult.shortTermGain, country)}
                </dd>
              </div>

              <div className="sm:border-r sm:border-slate-100 sm:pr-4">
                <dt className="text-xs font-medium text-slate-500">
                  Long-Term Tax
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatMoney(cgResult.longTermTax, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
                  On {formatMoney(cgResult.longTermGain, country)}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">
                  RSU Vesting Tax
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {formatMoney(cgResult.rsuIncomeTax, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-slate-500 tabular-nums">
                  {cgResult.surtaxOrCess > 0
                    ? `+ ${formatMoney(cgResult.surtaxOrCess, country)} ${cgResult.surtaxLabel}`
                    : cgResult.surtaxLabel}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-label="Jurisdiction Capital Gains Rules"
            className="rounded-xl border border-slate-200 bg-white p-6"
          >
            <h2 className="text-sm font-semibold text-slate-900">
              {meta.name} Equity &amp; Capital Gains Rules Applied
            </h2>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              {cgResult.notes.map((note) => (
                <li key={note} className="leading-relaxed">
                  {note}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
