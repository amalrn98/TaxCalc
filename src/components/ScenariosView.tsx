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
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Saved Tax Scenarios
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Compare offers across the US, India, and UK or benchmark regimes and
            retirement strategies side by side.
          </p>
        </div>

        {/* Cloud Sync / Google Auth Bar */}
        <div className="flex flex-wrap items-center gap-3">
          {authReady && user ? (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-700">
              <Cloud className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              <span className="max-w-[180px] truncate font-medium text-slate-900">
                {user.displayName || user.email}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-1 font-medium text-slate-600 transition-colors hover:text-slate-900 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <LogIn className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Sign in with Google for Cloud Sync
            </button>
          )}
        </div>
      </div>

      {syncError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
        >
          {syncError}
        </div>
      )}

      {scenarios.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-slate-900">
            No saved scenarios yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
            {user
              ? 'Save your current tax calculation to sync it across devices with your Google account.'
              : 'Save your current calculation locally in this browser, or sign in with Google above to sync across devices.'}
          </p>
          <button
            type="button"
            onClick={onOpenSaveModal}
            className="mt-5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
          >
            Save Current Scenario
          </button>
        </section>
      ) : (
        <section
          aria-label="Saved Scenarios Comparison Table"
          className="rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="mb-4 flex items-center justify-between text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              {user ? (
                <>
                  <Cloud className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  Synced to Cloud Firestore
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Stored locally in this browser
                </>
              )}
            </span>
            <span>{scenarios.length} saved</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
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
              <tbody className="divide-y divide-slate-100">
                {scenarios.map((scenario) => {
                  const res = calculateUnifiedTaxes(scenario.input);
                  const country = scenario.input.country;
                  const meta = COUNTRY_META[country];

                  return (
                    <tr key={scenario.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <div className="font-medium text-slate-900">{scenario.name}</div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {meta.name} · {meta.yearLabels[scenario.input.taxYear]} ·{' '}
                          {scenario.source === 'cloud' ? 'Cloud' : 'Local'}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-slate-800 tabular-nums">
                        {formatMoney(res.grossIncome, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-slate-700 tabular-nums">
                        {formatMoney(res.primaryTax, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-slate-700 tabular-nums">
                        {formatMoney(res.totalTax, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-slate-700 tabular-nums">
                        {formatPercent(res.effectiveTotalRate, 1)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm font-semibold text-teal-800 tabular-nums">
                        {formatMoney(res.netTakeHome, country)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-mono text-sm text-slate-800 tabular-nums">
                        {formatMoney(res.periods.monthly.netPay, country)}
                      </td>
                      <td className="pl-3 py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadScenario(scenario)}
                            aria-label={`Load scenario ${scenario.name}`}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
                          >
                            Load
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteScenario(scenario)}
                            aria-label={`Delete scenario ${scenario.name}`}
                            className="inline-flex items-center justify-center rounded-md border border-slate-200 p-1.5 text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700"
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
