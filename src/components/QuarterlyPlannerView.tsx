import React from 'react';
import {
  COUNTRY_META,
  type CountryCode,
  type QuarterlyPlanInput,
  type QuarterlyPlanResult,
} from '../utils/taxEngine';
import { formatMoney, formatPercent, parseNumericInput } from '../utils/formatters';
import { CountrySelectorBar } from './CountrySelectorBar';

interface QuarterlyPlannerViewProps {
  country: CountryCode;
  onChangeCountry: (country: CountryCode) => void;
  qInput: QuarterlyPlanInput;
  onChangeQInput: (next: QuarterlyPlanInput) => void;
  qResult: QuarterlyPlanResult;
}

export const QuarterlyPlannerView: React.FC<QuarterlyPlannerViewProps> = ({
  country,
  onChangeCountry,
  qInput,
  onChangeQInput,
  qResult,
}) => {
  const meta = COUNTRY_META[country];

  const updateField = <K extends keyof QuarterlyPlanInput>(
    key: K,
    value: QuarterlyPlanInput[K]
  ) => {
    onChangeQInput({ ...qInput, [key]: value });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#231B14] sm:text-4xl [text-wrap:balance]">
            Freelance &amp; Quarterly Estimated Tax Planner
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#4E4034]">
            Calculate net self-employment profit, recommended monthly tax reserves, and{' '}
            {meta.name} installment due dates.
          </p>
        </div>

        <CountrySelectorBar country={country} onChangeCountry={onChangeCountry} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Inputs */}
        <section
          aria-labelledby="quarterly-inputs-heading"
          className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6 lg:col-span-4"
        >
          <h2
            id="quarterly-inputs-heading"
            className="border-b border-[#D9CBB6] pb-4 text-base font-semibold tracking-tight text-[#231B14]"
          >
            Business Income &amp; Expenses
          </h2>

          <div className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="biz-revenue"
                className="block text-xs font-medium text-[#4E4034]"
              >
                Annual Freelance / Business Revenue ({meta.currency})
              </label>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-[#766352]"
                >
                  {meta.symbol}
                </span>
                <input
                  id="biz-revenue"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 50000 : 1000}
                  value={
                    qInput.annualBusinessRevenue === 0
                      ? ''
                      : qInput.annualBusinessRevenue
                  }
                  placeholder="0"
                  onChange={(e) =>
                    updateField(
                      'annualBusinessRevenue',
                      parseNumericInput(e.target.value)
                    )
                  }
                  className="block w-full rounded-lg border border-[#BFA98E] bg-[#F7F1E7] py-2.5 pl-7 pr-3 font-mono text-sm text-[#231B14] tabular-nums focus:border-[#0F5C52] focus:outline-none focus:ring-2 focus:ring-[#0F5C52]/20"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="biz-expenses"
                  className="block text-xs font-medium text-[#4E4034]"
                >
                  Deductible Business Expenses
                </label>
                <span className="text-xs text-[#665647]">Software, office, travel</span>
              </div>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-[#766352]"
                >
                  {meta.symbol}
                </span>
                <input
                  id="biz-expenses"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 10000 : 500}
                  value={
                    qInput.businessExpenses === 0 ? '' : qInput.businessExpenses
                  }
                  placeholder="0"
                  onChange={(e) =>
                    updateField('businessExpenses', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-[#BFA98E] bg-[#F7F1E7] py-2.5 pl-7 pr-3 font-mono text-sm text-[#231B14] tabular-nums focus:border-[#0F5C52] focus:outline-none focus:ring-2 focus:ring-[#0F5C52]/20"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="already-paid"
                className="block text-xs font-medium text-[#4E4034]"
              >
                Estimated Taxes Already Paid / TDS
              </label>
              <div className="relative mt-1.5">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center font-mono text-sm text-[#766352]"
                >
                  {meta.symbol}
                </span>
                <input
                  id="already-paid"
                  type="number"
                  min={0}
                  step={country === 'IN' ? 10000 : 500}
                  value={
                    qInput.alreadyPaidTaxes === 0 ? '' : qInput.alreadyPaidTaxes
                  }
                  placeholder="0"
                  onChange={(e) =>
                    updateField('alreadyPaidTaxes', parseNumericInput(e.target.value))
                  }
                  className="block w-full rounded-lg border border-[#BFA98E] bg-[#F7F1E7] py-2.5 pl-7 pr-3 font-mono text-sm text-[#231B14] tabular-nums focus:border-[#0F5C52] focus:outline-none focus:ring-2 focus:ring-[#0F5C52]/20"
                />
              </div>
            </div>

            <div>
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="reserve-rate"
                  className="block text-xs font-medium text-[#4E4034]"
                >
                  Minimum Safe-Harbor Reserve (%)
                </label>
                <span className="font-mono text-xs text-[#665647] tabular-nums">
                  {qInput.targetReservePercent}%
                </span>
              </div>
              <input
                id="reserve-rate"
                type="range"
                min={10}
                max={45}
                step={1}
                value={qInput.targetReservePercent}
                onChange={(e) =>
                  updateField('targetReservePercent', Number(e.target.value))
                }
                className="mt-2 w-full accent-[#0F5C52]"
              />
            </div>
          </div>
        </section>

        {/* Right Schedule & KPIs */}
        <div className="space-y-6 lg:col-span-8">
          <section
            aria-labelledby="quarterly-summary-heading"
            className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
          >
            <div className="border-b border-[#D9CBB6] pb-5">
              <h2
                id="quarterly-summary-heading"
                className="text-xs font-medium text-[#665647]"
              >
                Recommended Monthly Tax Reserve
              </h2>
              <div className="mt-1 flex flex-wrap items-baseline gap-3">
                <p
                  data-testid="monthly-tax-reserve"
                  className="font-mono text-3xl font-semibold tracking-tight text-[#231B14] tabular-nums sm:text-4xl"
                >
                  {formatMoney(qResult.recommendedMonthlyReserve, country)}
                </p>
                <span className="font-mono text-sm font-medium text-[#0F5C52] tabular-nums">
                  per month into tax savings
                </span>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
              <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
                <dt className="text-xs font-medium text-[#665647]">Net Profit</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
                  {formatMoney(qResult.netBusinessProfit, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
                  After expenses
                </dd>
              </div>

              <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
                <dt className="text-xs font-medium text-[#665647]">
                  Est. Annual Tax
                </dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
                  {formatMoney(qResult.estimatedAnnualTax, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
                  {formatPercent(qResult.effectiveTaxOnProfit, 1)} of profit
                </dd>
              </div>

              <div className="sm:border-r sm:border-[#D9CBB6] sm:pr-4">
                <dt className="text-xs font-medium text-[#665647]">Already Paid</dt>
                <dd className="mt-1 font-mono text-xl font-semibold text-[#231B14] tabular-nums">
                  {formatMoney(qResult.alreadyPaidTaxes, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
                  Withheld / TDS
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-[#665647]">
                  Remaining Due
                </dt>
                <dd
                  data-testid="remaining-quarterly-tax"
                  className="mt-1 font-mono text-xl font-semibold text-[#0E4F46] tabular-nums"
                >
                  {formatMoney(qResult.remainingTaxDue, country)}
                </dd>
                <dd className="mt-0.5 truncate font-mono text-xs text-[#665647] tabular-nums">
                  Across {qResult.installments.length} installments
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="installment-schedule-heading"
            className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
          >
            <div className="border-b border-[#D9CBB6] pb-4">
              <h2
                id="installment-schedule-heading"
                className="text-base font-semibold tracking-tight text-[#231B14]"
              >
                {meta.name} Estimated Payment Schedule
              </h2>
              <p className="mt-0.5 text-xs text-[#665647]">
                Statutory installment dates and payment targets for remaining tax due.
              </p>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#C9B8A0] text-xs font-medium text-[#665647]">
                    <th scope="col" className="py-2.5 pr-4 font-medium">
                      Installment
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-medium">
                      Due Date
                    </th>
                    <th scope="col" className="px-3 py-2.5 text-right font-medium">
                      Cumulative
                    </th>
                    <th scope="col" className="pl-3 py-2.5 text-right font-medium">
                      Payment Due
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DDD0BC]">
                  {qResult.installments.map((item) => (
                    <tr key={item.id} className="hover:bg-[#E6DAC8]/70">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#231B14]">
                          {item.quarterLabel}
                        </div>
                        <div className="mt-0.5 text-xs text-[#665647]">
                          {item.notes}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-xs text-[#4E4034] whitespace-nowrap">
                        {item.dueDate}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-xs text-[#665647] tabular-nums">
                        {item.cumulativePercent}%
                      </td>
                      <td className="pl-3 py-3.5 text-right font-mono text-sm font-semibold text-[#0E4F46] tabular-nums">
                        {formatMoney(item.installmentAmount, country)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
