import React from 'react';
import {
  CA_PROVINCE_LABELS,
  COUNTRY_META,
  FILING_STATUS_LABELS,
  TAX_YEAR_CONFIGS,
  US_STATE_OPTIONS,
  type CaProvince,
  type FilingStatus,
  type IndiaAgeBand,
  type IndiaRegime,
  type TaxYear,
  type UkRegion,
  type UkStudentLoanPlan,
  type UnifiedTaxInput,
  type UsStateCode,
} from '../utils/taxEngine';
import { formatMoney, parseNumericInput } from '../utils/formatters';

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
  const usYearConfig = TAX_YEAR_CONFIGS[input.taxYear];

  const updateField = <K extends keyof UnifiedTaxInput>(
    key: K,
    value: UnifiedTaxInput[K]
  ) => {
    onChange({ ...input, [key]: value });
  };

  return (
    <section
      aria-labelledby="inputs-heading"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex items-center justify-between border-b border-slate-100 pb-4">
        <div>
          <h2
            id="inputs-heading"
            className="text-base font-semibold tracking-tight text-slate-900"
          >
            {meta.name} Tax Inputs
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Currency: {meta.currency} ({meta.symbol})
          </p>
        </div>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-medium text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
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
            {([2025, 2026] as TaxYear[]).map((yr) => {
              const active = input.taxYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={active}
                  onClick={() => updateField('taxYear', yr)}
                  className={`rounded-md py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {meta.yearLabels[yr]}
                </button>
              );
            })}
          </div>
        </div>

        {/* Gross Annual Income */}
        <div>
          <div className="flex items-baseline justify-between gap-2">
            <label
              htmlFor="gross-income"
              className="block text-xs font-medium text-slate-600"
            >
              Gross Annual Income ({meta.currency})
            </label>
          </div>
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
              step={input.country === 'IN' ? 25000 : 1000}
              value={input.grossIncome === 0 ? '' : input.grossIncome}
              placeholder="0"
              onChange={(e) =>
                updateField('grossIncome', parseNumericInput(e.target.value))
              }
              className="block w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-3 font-mono text-base font-medium text-slate-900 tabular-nums transition-colors focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Quick income presets">
            {meta.incomePresets.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => updateField('grossIncome', preset)}
                className={`rounded-md border px-2 py-1 font-mono text-xs tabular-nums transition-colors ${
                  input.grossIncome === preset
                    ? 'border-teal-700 bg-teal-50 text-teal-800'
                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {input.country === 'IN'
                  ? `₹${(preset / 100000).toFixed(0)}L`
                  : `${meta.symbol}${(preset / 1000).toFixed(0)}k`}
              </button>
            ))}
          </div>
        </div>

        {/* Employment Type */}
        <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
          <div>
            <label
              htmlFor="self-employed-toggle"
              className="block text-xs font-medium text-slate-700"
            >
              Self-Employed / Freelancer
            </label>
            <p className="text-xs text-slate-500">
              {input.country === 'US'
                ? 'Applies 15.3% SE tax & 50% deduction'
                : input.country === 'IN'
                  ? 'Removes salaried standard deduction & u/s 10(13A) HRA'
                  : input.country === 'UK'
                    ? 'Applies Class 4 NI (6% / 2%)'
                    : input.country === 'CA'
                      ? 'Applies dual CPP/CPP2 & excludes EI'
                      : 'Self-employed PAYG installment mode'}
            </p>
          </div>
          <input
            id="self-employed-toggle"
            type="checkbox"
            checked={input.isSelfEmployed}
            onChange={(e) => updateField('isSelfEmployed', e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-teal-700 accent-teal-700 focus:ring-teal-700"
          />
        </div>

        {/* ================= US SPECIFIC INPUTS ================= */}
        {input.country === 'US' && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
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
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                {(Object.keys(FILING_STATUS_LABELS) as FilingStatus[]).map((status) => (
                  <option key={status} value={status}>
                    {FILING_STATUS_LABELS[status]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="us-state-select"
                className="block text-xs font-medium text-slate-600"
              >
                State Tax Schedule (Statutory)
              </label>
              <select
                id="us-state-select"
                value={input.usStateCode}
                onChange={(e) =>
                  updateField('usStateCode', e.target.value as UsStateCode)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                {US_STATE_OPTIONS.map((st) => (
                  <option key={st.code} value={st.code}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            {input.usStateCode === 'CUSTOM' && (
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <label
                    htmlFor="state-tax-rate"
                    className="block text-xs font-medium text-slate-600"
                  >
                    Custom State Flat Rate (%)
                  </label>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">
                    {input.stateTaxRate.toFixed(2)}%
                  </span>
                </div>
                <input
                  id="state-tax-rate"
                  type="range"
                  min={0}
                  max={13.5}
                  step={0.05}
                  value={input.stateTaxRate}
                  onChange={(e) =>
                    updateField('stateTaxRate', Number(e.target.value))
                  }
                  className="mt-2 w-full accent-teal-700"
                />
              </div>
            )}

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="pre-tax-retirement"
                  className="block text-xs font-medium text-slate-600"
                >
                  Pre-Tax Retirement (401k / IRA / HSA)
                </label>
                <span className="text-xs text-slate-400">Annual</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                >
                  $
                </span>
                <input
                  id="pre-tax-retirement"
                  type="number"
                  min={0}
                  step={500}
                  value={input.preTaxRetirement === 0 ? '' : input.preTaxRetirement}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('preTaxRetirement', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="block text-xs font-medium text-slate-600">
                  Deduction Method
                </span>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Std: {formatMoney(usYearConfig.standardDeduction[input.filingStatus], 'US')}
                </span>
              </div>
              <div
                role="group"
                aria-label="Deduction Type"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(['standard', 'itemized'] as const).map((mode) => {
                  const active = input.deductionType === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('deductionType', mode)}
                      className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mode}
                    </button>
                  );
                })}
              </div>

              {input.deductionType === 'itemized' && (
                <div className="relative mt-2.5">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400"
                  >
                    $
                  </span>
                  <input
                    id="itemized-deductions"
                    aria-label="Itemized Deductions Amount"
                    type="number"
                    min={0}
                    step={500}
                    value={input.itemizedDeductions === 0 ? '' : input.itemizedDeductions}
                    placeholder="0"
                    onChange={(e) =>
                      updateField('itemizedDeductions', parseNumericInput(e.target.value))
                    }
                    className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>
              )}
            </div>

            <div>
              <label
                htmlFor="tax-credits"
                className="block text-xs font-medium text-slate-600"
              >
                Federal Tax Credits (CTC, Energy, etc.)
              </label>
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
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= INDIA SPECIFIC INPUTS ================= */}
        {input.country === 'IN' && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div>
              <span className="block text-xs font-medium text-slate-600">
                India Tax Regime
              </span>
              <div
                role="group"
                aria-label="India Tax Regime"
                className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
              >
                {(
                  [
                    { id: 'new', label: 'New Regime' },
                    { id: 'old', label: 'Old Regime' },
                  ] as Array<{ id: IndiaRegime; label: string }>
                ).map((item) => {
                  const active = input.indiaRegime === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('indiaRegime', item.id)}
                      className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {input.indiaRegime === 'new'
                  ? 'Zero tax up to ₹12L taxable income (₹12.75L salaried) under FY 2025-26 Section 87A.'
                  : 'Allows Section 80C, 80D, HRA, and NPS deductions.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="in-age-band"
                className="block text-xs font-medium text-slate-600"
              >
                Taxpayer Age Category
              </label>
              <select
                id="in-age-band"
                value={input.indiaAgeBand ?? 'under_60'}
                onChange={(e) =>
                  updateField('indiaAgeBand', e.target.value as IndiaAgeBand)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                <option value="under_60">Below 60 Years (₹2.5L Old Regime Nil)</option>
                <option value="senior_60_79">Senior Citizen 60–79 (₹3L Old Regime Nil)</option>
                <option value="super_senior_80_plus">Super Senior 80+ (₹5L Old Regime Nil)</option>
              </select>
            </div>

            {input.indiaRegime === 'old' && (
              <div className="space-y-3.5">
                <div>
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor="in-80c"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Section 80C (PF, ELSS, PPF)
                    </label>
                    <span className="text-xs text-slate-400">Cap ₹1.5L</span>
                  </div>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                      ₹
                    </span>
                    <input
                      id="in-80c"
                      type="number"
                      min={0}
                      max={150000}
                      step={5000}
                      value={input.indiaSection80C === 0 ? '' : input.indiaSection80C}
                      placeholder="0"
                      onChange={(e) =>
                        updateField('indiaSection80C', parseNumericInput(e.target.value))
                      }
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor="in-80d"
                      className="block text-xs font-medium text-slate-600"
                    >
                      Section 80D (Health Insurance)
                    </label>
                    <span className="text-xs text-slate-400">
                      Cap {(input.indiaAgeBand ?? 'under_60') === 'under_60' ? '₹75k' : '₹1L'}
                    </span>
                  </div>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                      ₹
                    </span>
                    <input
                      id="in-80d"
                      type="number"
                      min={0}
                      step={5000}
                      value={input.indiaSection80D === 0 ? '' : input.indiaSection80D}
                      placeholder="0"
                      onChange={(e) =>
                        updateField('indiaSection80D', parseNumericInput(e.target.value))
                      }
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <label
                      htmlFor="in-hra"
                      className="block text-xs font-medium text-slate-600"
                    >
                      HRA Exemption (u/s 10(13A))
                    </label>
                    {input.isSelfEmployed && (
                      <span className="text-[11px] text-amber-700">Salaried only</span>
                    )}
                  </div>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                      ₹
                    </span>
                    <input
                      id="in-hra"
                      type="number"
                      min={0}
                      step={10000}
                      disabled={input.isSelfEmployed}
                      value={input.indiaHraExemption === 0 ? '' : input.indiaHraExemption}
                      placeholder="0"
                      onChange={(e) =>
                        updateField('indiaHraExemption', parseNumericInput(e.target.value))
                      }
                      className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums transition-colors focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="in-other"
                    className="block text-xs font-medium text-slate-600"
                  >
                    NPS 80CCD(1B) / Home Loan Interest
                  </label>
                  <div className="relative mt-1">
                    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                      ₹
                    </span>
                    <input
                      id="in-other"
                      type="number"
                      min={0}
                      step={10000}
                      value={
                        input.indiaOtherDeductions === 0 ? '' : input.indiaOtherDeductions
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
            )}
          </div>
        )}

        {/* ================= UK SPECIFIC INPUTS ================= */}
        {input.country === 'UK' && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div>
              <span className="block text-xs font-medium text-slate-600">UK Region</span>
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
                ).map((item) => {
                  const active = input.ukRegion === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => updateField('ukRegion', item.id)}
                      className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="uk-pension"
                className="block text-xs font-medium text-slate-600"
              >
                Annual Pension Contribution (Salary Sacrifice / SIPP)
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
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
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-7 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Reduces adjusted net income and helps preserve Personal Allowance above £100k.
              </p>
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
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                <option value="none">No Student Loan</option>
                <option value="plan1">Plan 1 (9% over £26,065)</option>
                <option value="plan2">Plan 2 (9% over £28,470)</option>
                <option value="plan4">Plan 4 Scotland (9% over £32,745)</option>
                <option value="postgrad">Postgraduate Loan (6% over £21,000)</option>
              </select>
            </div>
          </div>
        )}

        {/* ================= CANADA SPECIFIC INPUTS ================= */}
        {input.country === 'CA' && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div>
              <label
                htmlFor="ca-province"
                className="block text-xs font-medium text-slate-600"
              >
                Province of Residence
              </label>
              <select
                id="ca-province"
                value={input.caProvince}
                onChange={(e) =>
                  updateField('caProvince', e.target.value as CaProvince)
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              >
                {(Object.keys(CA_PROVINCE_LABELS) as CaProvince[]).map((prov) => (
                  <option key={prov} value={prov}>
                    {CA_PROVINCE_LABELS[prov]} ({prov})
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-500">
                {input.caProvince === 'ON'
                  ? 'Includes Ontario Surtax (20% / 36%).'
                  : input.caProvince === 'QC'
                    ? 'Applies 16.5% Quebec federal tax abatement & Revenu Québec brackets.'
                    : 'Applies progressive provincial brackets and BPA credit.'}
              </p>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="ca-rrsp"
                  className="block text-xs font-medium text-slate-600"
                >
                  RRSP Contribution Deduction
                </label>
                <span className="text-xs text-slate-400">Up to 18%</span>
              </div>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                  C$
                </span>
                <input
                  id="ca-rrsp"
                  type="number"
                  min={0}
                  step={1000}
                  value={input.caRrsp === 0 ? '' : input.caRrsp}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('caRrsp', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="ca-fhsa"
                  className="block text-xs font-medium text-slate-600"
                >
                  FHSA First Home Savings Deduction
                </label>
                <span className="text-xs text-slate-400">Max C$8k/yr</span>
              </div>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                  C$
                </span>
                <input
                  id="ca-fhsa"
                  type="number"
                  min={0}
                  max={8000}
                  step={500}
                  value={input.caFhsa === 0 ? '' : input.caFhsa}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('caFhsa', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= AUSTRALIA SPECIFIC INPUTS ================= */}
        {input.country === 'AU' && (
          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="au-super"
                  className="block text-xs font-medium text-slate-600"
                >
                  Concessional Super Salary Sacrifice
                </label>
                <span className="text-xs text-slate-400">Cap A$30k</span>
              </div>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-slate-400">
                  A$
                </span>
                <input
                  id="au-super"
                  type="number"
                  min={0}
                  max={30000}
                  step={1000}
                  value={input.auSuperSacrifice === 0 ? '' : input.auSuperSacrifice}
                  placeholder="0"
                  onChange={(e) =>
                    updateField('auSuperSacrifice', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 font-mono text-sm text-slate-900 tabular-nums focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="au-hospital-cover"
                  className="block text-xs font-medium text-slate-700"
                >
                  Private Hospital Cover
                </label>
                <p className="text-xs text-slate-500">
                  Exempts Medicare Levy Surcharge above A$101k
                </p>
              </div>
              <input
                id="au-hospital-cover"
                type="checkbox"
                checked={input.auHasPrivateHospitalCover}
                onChange={(e) =>
                  updateField('auHasPrivateHospitalCover', e.target.checked)
                }
                className="h-4 w-4 rounded border-slate-300 text-teal-700 accent-teal-700 focus:ring-teal-700"
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div>
                <label
                  htmlFor="au-help-debt"
                  className="block text-xs font-medium text-slate-700"
                >
                  Compulsory HELP / HECS Debt
                </label>
                <p className="text-xs text-slate-500">
                  Applies ATO FY 2025-26 marginal repayment over A$67k
                </p>
              </div>
              <input
                id="au-help-debt"
                type="checkbox"
                checked={input.auHasHelpDebt}
                onChange={(e) => updateField('auHasHelpDebt', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-700 accent-teal-700 focus:ring-teal-700"
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
