import React from 'react';
import type { PayPeriod, UnifiedTaxResult } from '../utils/taxEngine';
import { formatMoney } from '../utils/formatters';

interface PayPeriodTableProps {
  result: UnifiedTaxResult;
  activePeriod: PayPeriod;
}

const PERIOD_ORDER: PayPeriod[] = ['annual', 'monthly', 'biweekly', 'weekly'];

export const PayPeriodTable: React.FC<PayPeriodTableProps> = ({
  result,
  activePeriod,
}) => {
  const country = result.country;

  return (
    <section
      aria-labelledby="paycheck-schedule-heading"
      className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
    >
      <div className="border-b border-[#D9CBB6] pb-4">
        <h2
          id="paycheck-schedule-heading"
          className="text-base font-semibold tracking-tight text-[#231B14]"
        >
          Paycheck Schedule Breakdown
        </h2>
        <p className="mt-0.5 text-xs text-[#665647]">
          Estimated withholding and net deposit per pay period.
        </p>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[580px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#C9B8A0] text-xs font-medium text-[#665647]">
              <th scope="col" className="py-2.5 pr-4 font-medium">
                Period
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Gross
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {country === 'UK' ? 'Pension' : 'Pre-Tax'}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                Income Tax
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {result.secondaryTaxLabel}
              </th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">
                {result.tertiaryTaxLabel}
              </th>
              <th scope="col" className="pl-3 py-2.5 text-right font-medium">
                Net Pay
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DDD0BC]">
            {PERIOD_ORDER.map((periodKey) => {
              const row = result.periods[periodKey];
              const isSelected = activePeriod === periodKey;
              const cents = periodKey !== 'annual' && country !== 'IN';

              return (
                <tr
                  key={periodKey}
                  className={isSelected ? 'bg-[#DDEAE6]/65' : 'hover:bg-[#E6DAC8]/70'}
                >
                  <td className="py-3 pr-4 text-sm font-medium text-[#231B14] whitespace-nowrap">
                    {row.label}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                    {formatMoney(row.gross, country, cents)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm text-[#665647] tabular-nums">
                    {formatMoney(row.preTaxSavings, country, cents)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                    {formatMoney(row.incomeTax, country, cents)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                    {formatMoney(row.payrollTax, country, cents)}
                  </td>
                  <td className="px-3 py-3 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                    {formatMoney(row.otherTax, country, cents)}
                  </td>
                  <td className="pl-3 py-3 text-right font-mono text-sm font-semibold text-[#0E4F46] tabular-nums">
                    {formatMoney(row.netPay, country, cents)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};
