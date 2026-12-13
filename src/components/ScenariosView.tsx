import React from 'react';
import type { User } from 'firebase/auth';
import { ArrowUpRight, Cloud, HardDrive, LogIn, LogOut, Trash2 } from 'lucide-react';
import {
  calculateUnifiedTaxes,
  COUNTRY_META,
  type SavedScenario,
} from '../utils/taxEngine';
import { formatMoney, formatPercent } from '../utils/formatters';

interface ScenariosViewProps {
  scenarios: SavedScenario[];
  user: User | null;
  authReady: boolean;
  syncError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onLoadScenario: (scenario: SavedScenario) => void;
  onDeleteScenario: (scenario: SavedScenario) => void;
  onOpenSaveModal: () => void;
}

export const ScenariosView: React.FC<ScenariosViewProps> = ({
  scenarios,
  user,
  authReady,
  syncError,
  onSignIn,
  onSignOut,
  onLoadScenario,
  onDeleteScenario,
  onOpenSaveModal,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#231B14] sm:text-4xl">
            Saved Tax Scenarios
          </h1>
          <p className="mt-1.5 text-sm text-[#4E4034]">
            Compare offers across India, the US, the UK, Canada, and Australia or benchmark regimes
            and retirement strategies side by side.
          </p>
        </div>

        {/* Cloud Sync / Google Auth Bar */}
        <div className="flex flex-wrap items-center gap-3">
          {authReady && user ? (
            <div className="flex items-center gap-3 rounded-lg border border-[#C9B8A0] bg-[#F1E8DA] px-3.5 py-2 text-xs text-[#352A21]">
              <Cloud className="h-3.5 w-3.5 text-[#0F5C52]" aria-hidden="true" />
              <span className="max-w-[180px] truncate font-medium text-[#231B14]">
                {user.displayName || user.email}
              </span>
              <span aria-hidden="true" className="text-[#BFA98E]">
                ·
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 font-medium text-[#4E4034] transition-colors hover:text-[#231B14] whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 rounded-lg border border-[#BFA98E] bg-[#F7F1E7] px-3.5 py-2 text-xs font-medium text-[#231B14] transition-colors hover:border-[#A68E71] hover:bg-[#E7DCCB] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C52]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#0F5C52]" aria-hidden="true" />
              Sign in with Google for Cloud Sync
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="rounded-lg border border-[#D4A5A5] bg-[#F3DFDF] px-4 py-3 text-xs font-medium text-[#7D2222]"
        >
          {syncError}
        </div>
      )}

      {scenarios.length === 0 ? (
        <section className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-[#231B14]">
            No saved scenarios yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[#665647]">
            {user
              ? 'Save your current tax calculation to sync it across devices with your Google account.'
              : 'Save your current calculation locally in this browser, or sign in with Google above to sync across devices.'}
          </p>
          <button
            type="button"
            onClick={onOpenSaveModal}
            className="mt-5 rounded-lg bg-[#0F5C52] px-4 py-2 text-sm font-medium text-[#F5EFE6] transition-colors hover:bg-[#0B463E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C52]"
          >
            Save Current Scenario
          </button>
        </section>
      ) : (
        <section
          aria-label="Saved Scenarios Comparison Table"
          className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
        >
          <div className="mb-4 flex items-center justify-between text-xs text-[#665647]">
            <span className="inline-flex items-center gap-1.5">
              {user ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-[#0F5C52]" aria-hidden="true" />
                  Synced to Cloud Firestore
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-[#766352]" aria-hidden="true" />
                  Stored locally in this browser
                </>
              )}
            </span>
            <span>{scenarios.length} saved</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#C9B8A0] text-xs font-medium text-[#665647]">
                  <th scope="col" className="py-2.5 pr-4 font-medium">
                    Scenario
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Gross Income
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Income Tax
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Total Tax
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Eff. Rate
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Annual Net
                  </th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">
                    Monthly Net
                  </th>
                  <th scope="col" className="pl-3 py-2.5 text-right font-medium">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DDD0BC]">
                {scenarios.map((scenario) => {
                  const res = calculateUnifiedTaxes(scenario.input);
                  const country = scenario.input.country;
                  const meta = COUNTRY_META[country];

                  return (
                    <tr key={scenario.id} className="hover:bg-[#E6DAC8]/70">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-[#231B14]">{scenario.name}</div>
                        <div className="mt-0.5 text-xs text-[#665647]">
                          {meta.name} · {meta.yearLabels[scenario.input.taxYear]} ·{' '}
                          {scenario.source === 'cloud' ? 'Cloud' : 'Local'}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-[#352A21] tabular-nums">
                        {formatMoney(res.grossIncome, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                        {formatMoney(res.primaryTax, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                        {formatMoney(res.totalTax, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-[#4E4034] tabular-nums">
                        {formatPercent(res.effectiveTotalRate, 1)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm font-semibold text-[#0E4F46] tabular-nums">
                        {formatMoney(res.netTakeHome, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-[#352A21] tabular-nums">
                        {formatMoney(res.periods.monthly.netPay, country)}
                      </td>
                      <td className="pl-3 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadScenario(scenario)}
                            aria-label={`Load scenario ${scenario.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-[#C9B8A0] bg-[#F7F1E7] px-2.5 py-1.5 text-xs font-medium text-[#352A21] transition-colors hover:border-[#B5A085] hover:bg-[#E7DCCB] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5C52]"
                          >
                            Load
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScenario(scenario)}
                            aria-label={`Delete scenario ${scenario.name}`}
                            className="inline-flex items-center justify-center rounded-md border border-[#C9B8A0] bg-[#F7F1E7] p-1.5 text-[#665647] transition-colors hover:border-[#D4A5A5] hover:bg-[#F3DFDF] hover:text-[#9B2C2C] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5C52]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
