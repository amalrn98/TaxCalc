import React from 'react';
import { RotateCcw } from 'lucide-react';
import {
  COUNTRY_META,
  FILING_STATUS_LABELS,
  STATE_PRESETS,
  TAX_YEAR_CONFIGS,
  type FilingStatus,
  type IndiaRegime,
  type TaxYear,
  type UkRegion,
  type UkStudentLoanPlan,
  type UnifiedTaxInput,
} from '../utils/taxEngine';
import {
  formatCompactPreset,
  formatMoney,
  parseNumericInput,
} from '../utils/formatters';

interface TaxInputPanelProps {
  input: UnifiedTaxInput;
  onChange: (next: UnifiedTaxInput) => void;
  onReset: () => void;
}

export const TaxInputPanel: React.FC<TaxInputPanelProps> = ({
  input,
  onChange,
  onReset,
}) => {
  const meta = COUNTRY_META[input.country];
  const usStandardDeduction =
    TAX_YEAR_CONFIGS[input.taxYear].standardDeduction[input.filingStatus];

  const updateField = <K extends keyof UnifiedTaxInput>(
    key: K,
    value: UnifiedTaxInput[K]
  ) => {
    onChange({ ...input, [key]: value });
  };

  return (
    <section
      aria-labelledby="income-inputs-heading"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <h2
          id="income-inputs-heading"
          className="text-base font-semibold tracking-tight text-slate-900"
        >
          {meta.name} Filing Details
        </h2>
        <button
          type="button"
          onClick={onReset}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="mt-5 space-y-5">
        {/* Tax Year */}
        <div>
          <span className="block text-xs font-medium text-slate-600">Tax Year</span>
          <div
            role="group"
            aria-label="Tax Year"
            className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
          >
            {([2025, 2026] as TaxYear[]).map((year) => {
              const active = input.taxYear === year;
              return (
                <button
                  key={year}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateField('taxYear', year)}
                  className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {meta.yearLabels[year]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gross Annual Income */}
        <div>
          <label
            htmlFor="gross-income"
            className="block text-xs font-medium text-slate-600"
          >
            Gross Annual Income ({meta.currency})
          </label>
          <div className="relative mt-1.5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
            >
              {meta.symbol}
            </span>
            <input
              id="gross-income"
              type="number"
              min={0}
              step={input.country === 'IN' ? 50000 : 1000}
              inputMode="decimal"
              value={input.grossIncome === 0 ? '' : input.grossIncome}
              placeholder="0"
              onChange={(e) =>
                updateField('grossIncome', parseNumericInput(e.target.value))
              }
              className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm font-medium text-slate-900 tabular-nums transition-colors hover:border-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {meta.incomePresets.map((preset) => {
              const selected = input.grossIncome === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateField('grossIncome', preset)}
                  className={`rounded-md border px-2.5 py-1 font-mono text-xs tabular-nums transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                    selected
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                  }`}
                >
                  {formatCompactPreset(preset, input.country)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Employment Type */}
        <div>
          <span className="block text-xs font-medium text-slate-600">
            Employment Type
          </span>
          <div
            role="group"
            aria-label="Employment Type"
            className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
          >
            <button
              type="button"
              aria-pressed={!input.isSelfEmployed}
              onClick={() => updateField('isSelfEmployed', false)}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                !input.isSelfEmployed
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {input.country === 'US' ? 'W-2 Employee' : 'Salaried'}
            </button>
            <button
              type="button"
              aria-pressed={input.isSelfEmployed}
              onClick={() => updateField('isSelfEmployed', true)}
              className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                input.isSelfEmployed
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Self-Employed
            </button>
          </div>
        </div>

        {/* US-SPECIFIC CONTROLS */}
        {input.country === 'US' && (
          <>
            <div>
              <label
                htmlFor="filing-status"
                className="block text-xs font-medium text-slate-600"
              >
                Filing Status
              </label>
              <select
                id="filing-status"
                value={input.filingStatus}
                onChange={(e) =>
                  updateField('filingStatus', e.target.value as FilingStatus)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 transition-colors hover:border-slate-400 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                {(Object.keys(FILING_STATUS_LABELS) as FilingStatus[]).map(
                  (status) => (
                    <option key={status} value={status}>
                      {FILING_STATUS_LABELS[status]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="pretax-retirement"
                  className="block text-xs font-medium text-slate-600"
                >
                  Pre-Tax 401(k) / IRA / HSA
                </label>
                <span className="text-xs text-slate-400">Reduces AGI</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  $
                </span>
                <input
                  id="pretax-retirement"
                  type="number"
                  min={0}
                  step={500}
                  inputMode="decimal"
                  value={input.preTaxRetirement === 0 ? '' : input.preTaxRetirement}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('preTaxRetirement', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="block text-xs font-medium text-slate-600">
                  Deduction Method
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Standard: {formatMoney(usStandardDeduction, 'US')}
                </span>
              </div>
              <div
                role="group"
                aria-label="Deduction Method"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                <button
                  type="button"
                  aria-pressed={input.deductionType === 'standard'}
                  onClick={() => updateField('deductionType', 'standard')}
                  className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    input.deductionType === 'standard'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Standard
                </button>
                <button
                  type="button"
                  aria-pressed={input.deductionType === 'itemized'}
                  onClick={() => updateField('deductionType', 'itemized')}
                  className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                    input.deductionType === 'itemized'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Itemized
                </button>
              </div>

              {input.deductionType === 'itemized' && (
                <div className="mt-3">
                  <label
                    htmlFor="itemized-deductions"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Itemized Deductions Amount
                  </label>
                  <div className="relative mt-1.5">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                    >
                      $
                    </span>
                    <input
                      id="itemized-deductions"
                      type="number"
                      min={0}
                      step={500}
                      value={
                        input.itemizedDeductions === 0 ? '' : input.itemizedDeductions
                      }
                      placeholder="0"
                      onChange={(e) =>
                        updateField(
                          'itemizedDeductions',
                          parseNumericInput(e.target.value)
                        )
                      }
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="border-t border-slate-100 pt-4">
              <label
                htmlFor="state-preset"
                className="block text-xs font-medium text-slate-600"
              >
                State Income Tax Estimate
              </label>
              <select
                id="state-preset"
                value={
                  STATE_PRESETS.find(
                    (s) => Math.abs(s.rate - input.stateTaxRate) < 0.001
                  )?.code ?? 'CUSTOM'
                }
                onChange={(e) => {
                  const preset = STATE_PRESETS.find((s) => s.code === e.target.value);
                  if (preset) updateField('stateTaxRate', preset.rate);
                }}
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                {STATE_PRESETS.map((state) => (
                  <option key={state.code} value={state.code}>
                    {state.name}
                  </option>
                ))}
                <option value="CUSTOM">Custom Effective Rate</option>
              </select>

              <div className="mt-2.5 flex items-center justify-between gap-3">
                <label
                  htmlFor="state-tax-rate"
                  className="text-xs text-slate-500 whitespace-nowrap"
                >
                  Effective State Rate (%)
                </label>
                <div className="relative w-28">
                  <input
                    id="state-tax-rate"
                    type="number"
                    min={0}
                    max={20}
                    step={0.1}
                    value={input.stateTaxRate}
                    onChange={(e) =>
                      updateField(
                        'stateTaxRate',
                        Math.min(20, parseNumericInput(e.target.value))
                      )
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-3 pr-7 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center font-mono text-xs text-slate-400"
                  >
                    %
                  </span>
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="tax-credits"
                  className="block text-xs font-medium text-slate-600"
                >
                  Federal Tax Credits
                </label>
                <span className="text-xs text-slate-400">Child, EV, Education</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  $
                </span>
                <input
                  id="tax-credits"
                  type="number"
                  min={0}
                  step={250}
                  value={input.taxCredits === 0 ? '' : input.taxCredits}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('taxCredits', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>
          </>
        )}

        {/* INDIA-SPECIFIC CONTROLS */}
        {input.country === 'IN' && (
          <>
            <div className="border-t border-slate-100 pt-4">
              <div className="flex items-baseline justify-between gap-2">
                <span className="block text-xs font-medium text-slate-600">
                  Tax Regime
                </span>
                <span className="text-xs text-slate-400">Auto-compared on right</span>
              </div>
              <div
                role="group"
                aria-label="India Tax Regime"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(['new', 'old'] as IndiaRegime[]).map((regime) => {
                  const active = input.indiaRegime === regime;
                  return (
                    <button
                      key={regime}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('indiaRegime', regime)}
                      className={`rounded-md py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {regime === 'new' ? 'New Regime' : 'Old Regime'}
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {input.indiaRegime === 'new'
                  ? 'Includes ₹75,000 standard deduction (salaried) and zero tax up to ₹12L taxable income u/s 87A.'
                  : 'Enter your Old Regime exemptions below to compare against the New Regime.'}
              </p>
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-4">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Old Regime Deductions
                </span>
                <span className="text-xs text-slate-400">Used for comparison</span>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <label
                    htmlFor="india-80c"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Section 80C (EPF, ELSS, PPF)
                  </label>
                  <span className="text-xs text-slate-400">Max ₹1.5L</span>
                </div>
                <div className="relative mt-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                  >
                    ₹
                  </span>
                  <input
                    id="india-80c"
                    type="number"
                    min={0}
                    max={150000}
                    step={5000}
                    value={input.indiaSection80C === 0 ? '' : input.indiaSection80C}
                    placeholder="0"
                    onChange={(e) =>
                      updateField(
                        'indiaSection80C',
                        Math.min(150000, parseNumericInput(e.target.value))
                      )
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="india-80d"
                  className="block text-xs font-medium text-slate-600"
                >
                  Section 80D (Health Insurance)
                </label>
                <div className="relative mt-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                  >
                    ₹
                  </span>
                  <input
                    id="india-80d"
                    type="number"
                    min={0}
                    max={100000}
                    step={2500}
                    value={input.indiaSection80D === 0 ? '' : input.indiaSection80D}
                    placeholder="0"
                    onChange={(e) =>
                      updateField(
                        'indiaSection80D',
                        Math.min(100000, parseNumericInput(e.target.value))
                      )
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="india-hra"
                  className="block text-xs font-medium text-slate-600"
                >
                  HRA &amp; LTA Exemption
                </label>
                <div className="relative mt-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                  >
                    ₹
                  </span>
                  <input
                    id="india-hra"
                    type="number"
                    min={0}
                    step={10000}
                    value={
                      input.indiaHraExemption === 0 ? '' : input.indiaHraExemption
                    }
                    placeholder="0"
                    onChange={(e) =>
                      updateField(
                        'indiaHraExemption',
                        parseNumericInput(e.target.value)
                      )
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="india-other"
                  className="block text-xs font-medium text-slate-600"
                >
                  Home Loan Interest (24b) / NPS (80CCD)
                </label>
                <div className="relative mt-1">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                  >
                    ₹
                  </span>
                  <input
                    id="india-other"
                    type="number"
                    min={0}
                    step={10000}
                    value={
                      input.indiaOtherDeductions === 0
                        ? ''
                        : input.indiaOtherDeductions
                    }
                    placeholder="0"
                    onChange={(e) =>
                      updateField(
                        'indiaOtherDeductions',
                        parseNumericInput(e.target.value)
                      )
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              </div>
            </div>
          </>
        )}

        {/* UK-SPECIFIC CONTROLS */}
        {input.country === 'UK' && (
          <>
            <div className="border-t border-slate-100 pt-4">
              <span className="block text-xs font-medium text-slate-600">
                Tax Region
              </span>
              <div
                role="group"
                aria-label="UK Tax Region"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(
                  [
                    { id: 'england_wales_ni', label: 'England / Wales / NI' },
                    { id: 'scotland', label: 'Scotland' },
                  ] as Array<{ id: UkRegion; label: string }>
                ).map((region) => {
                  const active = input.ukRegion === region.id;
                  return (
                    <button
                      key={region.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('ukRegion', region.id)}
                      className={`rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {region.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="uk-pension"
                  className="block text-xs font-medium text-slate-600"
                >
                  Pension Contribution (Annual)
                </label>
                <span className="text-xs text-slate-400">Restores allowance</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  £
                </span>
                <input
                  id="uk-pension"
                  type="number"
                  min={0}
                  step={500}
                  value={input.ukPension === 0 ? '' : input.ukPension}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('ukPension', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="uk-student-loan"
                className="block text-xs font-medium text-slate-600"
              >
                Student Loan Plan
              </label>
              <select
                id="uk-student-loan"
                value={input.ukStudentLoan}
                onChange={(e) =>
                  updateField('ukStudentLoan', e.target.value as UkStudentLoanPlan)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                <option value="none">No Student Loan</option>
                <option value="plan1">Plan 1 (9% over £26,065)</option>
                <option value="plan2">Plan 2 (9% over £28,470)</option>
                <option value="plan4">Plan 4 Scotland (9% over £32,745)</option>
                <option value="postgrad">Postgraduate Loan (6% over £21,000)</option>
              </select>
            </div>
          </>
        )}
      </div>
    </section>
  );
};
