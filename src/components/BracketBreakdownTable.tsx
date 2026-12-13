import React from 'react';
import type { UnifiedTaxResult } from '../utils/taxEngine';
import {
  formatBracketRange,
  formatMoney,
  formatPercent,
} from '../utils/formatters';

interface BracketBreakdownTableProps {
  result: UnifiedTaxResult;
}

export const BracketBreakdownTable: React.FC<BracketBreakdownTableProps> = ({
  result,
}) => {
  const country = result.country;
  const maxTaxInBracket = Math.max(
    1,
    ...result.bracketBreakdown.map((row) => row.taxOwed)
  );

  const heading =
    country === 'IN'
      ? 'Income Tax Slab Breakdown'
      : country === 'UK'
        ? 'UK Income Tax Band Breakdown'
        : country === 'CA'
          ? 'CRA Federal Tax Bracket Breakdown'
          : country === 'AU'
            ? 'ATO Resident Tax Bracket Breakdown'
            : 'Federal Tax Bracket Breakdown';

  const rebateLabel =
    country === 'IN'
      ? 'Less Section 87A Rebate / Relief'
      : country === 'CA'
        ? 'Less Federal BPA & Credits Applied'
        : country === 'AU'
          ? 'Less Low Income Tax Offset (LITO)'
          : 'Less Federal Tax Credits Applied';

  return (
    <section
      aria-labelledby="brackets-breakdown-heading"
      className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#D9CBB6] pb-4">
        <div>
          <h2
            id="brackets-breakdown-heading"
            className="text-base font-semibold tracking-tight text-[#231B14]"
          >
            {heading}
          </h2>
          <p className="mt-0.5 text-xs text-[#665647]">
            Progressive rates apply only to taxable income within each tier.
          </p>
        </div>
        <div className="font-mono text-xs text-[#4E4034] tabular-nums">
          Taxable Income:{' '}
          <span data-testid="taxable-income" className="font-semibold text-[#231B14]">
            {formatMoney(result.taxableIncome, country)}
          </span>
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[520px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#C9B8A0] text-xs font-medium text-[#665647]">
              <th scope="col" className="py-2.5 pr-4 font-medium">
                Rate
              </th>
              <th scope="col" className="px-4 py-2.5 font-medium">
                Taxable Bracket Range
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                Income Taxed
              </th>
              <th scope="col" className="pl-4 py-2.5 text-right font-medium">
                Tax Owed
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DDD0BC]">
            {result.bracketBreakdown.map((row) => {
              const isUsed = row.taxableInBracket > 0;
              const barWidth = isUsed ? (row.taxOwed / maxTaxInBracket) * 100 : 0;

              return (
                <tr
                  key={`${row.rate}-${row.min}`}
                  className={`transition-colors ${
                    row.isMarginal
                      ? 'bg-[#DDEAE6]/65'
                      : isUsed
                        ? 'hover:bg-[#E6DAC8]/70'
                        : 'text-[#8C7B6B]'
                  }`}
                >
                  <td className="py-3 pr-4 font-mono text-sm font-semibold tabular-nums">
                    <div className="flex items-center gap-2">
                      <span className={isUsed ? 'text-[#231B14]' : 'text-[#8C7B6B]'}>
                        {formatPercent(
                          row.rate * 100,
                          Math.abs((row.rate * 100) % 1) < 1e-6 ? 0 : 1
                        )}
                      </span>
                      {row.isMarginal && (
                        <span className="font-sans text-xs font-medium text-[#0F5C52]">
                          Marginal
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">
                    <span className={isUsed ? 'text-[#4E4034]' : 'text-[#8C7B6B]'}>
                      {formatBracketRange(row.min, row.max, country)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-sm tabular-nums">
                    <span className={isUsed ? 'text-[#352A21]' : 'text-[#8C7B6B]'}>
                      {formatMoney(row.taxableInBracket, country)}
                    </span>
                  </td>
                  <td className="pl-4 py-3 text-right font-mono text-sm tabular-nums">
                    <div className="flex flex-col items-end gap-1">
                      <span
                        className={
                          isUsed ? 'font-medium text-[#231B14]' : 'text-[#8C7B6B]'
                        }
                      >
                        {formatMoney(row.taxOwed, country)}
                      </span>
                      <div className="h-1 w-20 overflow-hidden rounded-full bg-[#DDD0BC]">
                        <div
                          style={{ width: `${barWidth}%` }}
                          className={`h-full rounded-full ${
                            row.isMarginal ? 'bg-[#0F5C52]' : 'bg-[#6E5C4D]'
                          }`}
                        />
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-[#C9B8A0] font-medium text-[#231B14]">
              <td colSpan={2} className="pt-3.5 text-xs text-[#4E4034]">
                {result.primaryTaxLabel} Before Rebates/Credits
              </td>
              <td className="px-4 pt-3.5 text-right font-mono text-sm tabular-nums">
                {formatMoney(result.taxableIncome, country)}
              </td>
              <td className="pl-4 pt-3.5 text-right font-mono text-sm font-semibold tabular-nums">
                {formatMoney(result.primaryTaxBeforeCredits, country)}
              </td>
            </tr>
            {result.creditsOrRebateApplied > 0 && (
              <tr className="text-[#0E4F46]">
                <td colSpan={3} className="pt-2 text-xs font-medium">
                  {rebateLabel}
                </td>
                <td className="pl-4 pt-2 text-right font-mono text-sm font-medium tabular-nums">
                  −{formatMoney(result.creditsOrRebateApplied, country)}
                </td>
              </tr>
            )}
            {result.creditsOrRebateApplied > 0 && (
              <tr className="text-[#231B14]">
                <td colSpan={3} className="pt-2 text-xs font-semibold">
                  Net {result.primaryTaxLabel}
                </td>
                <td className="pl-4 pt-2 text-right font-mono text-sm font-semibold tabular-nums">
                  {formatMoney(result.primaryTax, country)}
                </td>
              </tr>
            )}
          </tfoot>
        </table>
      </div>
    </section>
  );
};
