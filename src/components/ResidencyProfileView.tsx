import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe2,
  Plus,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  FinancialFact,
  FinancialFactCategory,
  GlobalResidencyDetermination,
  ResidencyInputFacts,
  TaxpayerProfile,
} from '../domain/models';
import { COUNTRY_META } from '../utils/taxEngine';
import { decNonNegative, toMoneyString } from '../utils/decimalMath';

interface ResidencyProfileViewProps {
  profile: TaxpayerProfile;
  onUpdateProfile: (next: TaxpayerProfile) => void;
  onVerifyFact: (factId: string) => void;
  onAddFact: (fact: FinancialFact) => void;
  residencyFacts: ResidencyInputFacts;
  onChangeResidencyFacts: (next: ResidencyInputFacts) => void;
  residencyResult: GlobalResidencyDetermination;
}

const FACT_CATEGORY_LABELS: Record<FinancialFactCategory, string> = {
  employment_income: 'Employment Income',
  self_employment_income: 'Self-Employment',
  capital_gain: 'Capital Gain',
  investment_income: 'Investment Income',
  rental_income: 'Rental Income',
  deduction: 'Deduction / Exemption',
  expense: 'Deductible Expense',
  asset: 'Asset Record',
  withholding: 'Tax Withheld / TDS',
};

export const ResidencyProfileView: React.FC<ResidencyProfileViewProps> = ({
  profile,
  onUpdateProfile,
  onVerifyFact,
  onAddFact,
  residencyFacts,
  onChangeResidencyFacts,
  residencyResult,
}) => {
  const [newLabel, setNewLabel] = useState('');
  const [newAmount, setNewAmount] = useState('');
  const [newCategory, setNewCategory] = useState<FinancialFactCategory>('employment_income');
  const [newSource, setNewSource] = useState('Manual Taxpayer Assertion');
  const [formError, setFormError] = useState<string | null>(null);

  const meta = COUNTRY_META[profile.primaryJurisdiction];

  const handleAddFactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedLabel = newLabel.trim();
    const numeric = Number(newAmount);
    if (!trimmedLabel) {
      setFormError('Enter a short description for the financial fact.');
      return;
    }
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setFormError('Enter a positive monetary amount.');
      return;
    }
    setFormError(null);

    const fact: FinancialFact = {
      id: `fact_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      category: newCategory,
      label: trimmedLabel,
      amount: toMoneyString(decNonNegative(numeric)),
      currency: meta.currency,
      taxPeriod: meta.yearLabels[profile.taxYear],
      provenance: 'user-provided',
      sourceReference: newSource.trim() || 'Manual Taxpayer Assertion',
      recordedAt: new Date().toISOString(),
    };
    onAddFact(fact);
    setNewLabel('');
    setNewAmount('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
          Taxpayer Profile, Fact Provenance &amp; Global Residency
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-slate-600">
          Underlying financial facts and day-count records are stored separately from verified
          conclusions and statutory tax residency determinations.
        </p>
      </div>

      {/* Dual Residency Tie-Breaker Banner */}
      {residencyResult.dualResidencyDetected && residencyResult.tieBreakerNotice && (
        <motion.div
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          role="alert"
          data-testid="dual-residency-alert"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">Dual Tax Residency Triggered — DTAA Tie-Breaker Required</p>
            <p className="mt-1 text-xs leading-relaxed text-amber-900">
              {residencyResult.tieBreakerNotice}
            </p>
          </div>
        </motion.div>
      )}

      {/* Global Statutory Residency Section */}
      <section
        aria-labelledby="residency-heading"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Globe2 className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 id="residency-heading" className="text-base font-semibold text-slate-900">
              Global Statutory Residency Evaluator
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Engine {residencyResult.engineVersion} · Deterministic Statutory Rules
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* India Inputs */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              India · Section 6 Presence Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="in-days-curr" className="font-medium text-slate-700">
                  Days in India (Current FY)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {residencyFacts.indiaDaysCurrentYear}d
                </span>
              </div>
              <input
                id="in-days-curr"
                type="range"
                min={0}
                max={365}
                value={residencyFacts.indiaDaysCurrentYear}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    indiaDaysCurrentYear: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="in-days-4yr" className="block text-xs font-medium text-slate-700">
                  Prior 4 FYs Days
                </label>
                <input
                  id="in-days-4yr"
                  type="number"
                  min={0}
                  max={1465}
                  value={residencyFacts.indiaDaysPrior4Years}
                  onChange={(e) =>
                    onChangeResidencyFacts({
                      ...residencyFacts,
                      indiaDaysPrior4Years: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="in-days-7yr" className="block text-xs font-medium text-slate-700">
                  Prior 7 FYs Days
                </label>
                <input
                  id="in-days-7yr"
                  type="number"
                  min={0}
                  max={2560}
                  value={residencyFacts.indiaDaysPrior7Years}
                  onChange={(e) =>
                    onChangeResidencyFacts({
                      ...residencyFacts,
                      indiaDaysPrior7Years: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="in-res-10" className="block text-xs font-medium text-slate-700">
                Resident Years in Prior 10 FYs (0–10)
              </label>
              <input
                id="in-res-10"
                type="number"
                min={0}
                max={10}
                value={residencyFacts.indiaResidentYearsInPrior10}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    indiaResidentYearsInPrior10: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.indiaCitizenOrPioVisiting}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    indiaCitizenOrPioVisiting: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              Indian citizen / PIO visiting from abroad
            </label>
          </div>

          {/* US Inputs */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              United States · IRC §7701(b) SPT Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="us-days-curr" className="font-medium text-slate-700">
                  Days in US (Current Year)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {residencyFacts.usDaysCurrentYear}d
                </span>
              </div>
              <input
                id="us-days-curr"
                type="range"
                min={0}
                max={365}
                value={residencyFacts.usDaysCurrentYear}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    usDaysCurrentYear: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="us-days-y1" className="block text-xs font-medium text-slate-700">
                  Prior Year 1 (1/3 wt)
                </label>
                <input
                  id="us-days-y1"
                  type="number"
                  min={0}
                  max={366}
                  value={residencyFacts.usDaysPriorYear1}
                  onChange={(e) =>
                    onChangeResidencyFacts({
                      ...residencyFacts,
                      usDaysPriorYear1: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="us-days-y2" className="block text-xs font-medium text-slate-700">
                  Prior Year 2 (1/6 wt)
                </label>
                <input
                  id="us-days-y2"
                  type="number"
                  min={0}
                  max={366}
                  value={residencyFacts.usDaysPriorYear2}
                  onChange={(e) =>
                    onChangeResidencyFacts({
                      ...residencyFacts,
                      usDaysPriorYear2: Number(e.target.value) || 0,
                    })
                  }
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="us-exempt-curr" className="block text-xs font-medium text-slate-700">
                Exempt Visa Days (F/J/M/Q Form 8843 — Current Yr)
              </label>
              <input
                id="us-exempt-curr"
                type="number"
                min={0}
                max={366}
                value={residencyFacts.usExemptDaysCurrentYear ?? 0}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    usExemptDaysCurrentYear: Number(e.target.value) || 0,
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.usIsCitizenOrGreenCard}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    usIsCitizenOrGreenCard: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              US Citizen or Green Card Holder
            </label>
          </div>

          {/* UK Inputs */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              United Kingdom · HMRC SRT Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="uk-days-curr" className="font-medium text-slate-700">
                  Days in UK (Tax Year)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {residencyFacts.ukDaysCurrentYear}d
                </span>
              </div>
              <input
                id="uk-days-curr"
                type="range"
                min={0}
                max={365}
                value={residencyFacts.ukDaysCurrentYear}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukDaysCurrentYear: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>

            <div>
              <label htmlFor="uk-ties" className="block text-xs font-medium text-slate-700">
                UK Statutory Ties Count (0–5)
              </label>
              <input
                id="uk-ties"
                type="number"
                min={0}
                max={5}
                value={residencyFacts.ukTiesCount}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukTiesCount: Math.min(5, Math.max(0, Number(e.target.value) || 0)),
                  })
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(residencyFacts.ukWasResidentInPrior3Years)}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukWasResidentInPrior3Years: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              UK resident in any of prior 3 tax years (Leaver)
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.ukOnlyHomeInUk}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukOnlyHomeInUk: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              Only home is in the UK
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.ukWorksFullTimeInUk}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukWorksFullTimeInUk: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              Works full-time in the UK
            </label>
          </div>

          {/* Canada Inputs */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Canada · CRA ITA s.250(1) Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ca-days-curr" className="font-medium text-slate-700">
                  Days in Canada (Calendar Year)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {residencyFacts.caDaysCurrentYear}d
                </span>
              </div>
              <input
                id="ca-days-curr"
                type="range"
                min={0}
                max={365}
                value={residencyFacts.caDaysCurrentYear}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    caDaysCurrentYear: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.caHasResidentialTies}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    caHasResidentialTies: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              Significant residential ties in Canada (home / spouse)
            </label>
          </div>

          {/* Australia Inputs */}
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
            <h3 className="text-sm font-semibold text-slate-900">
              Australia · ATO ITAA s.6(1) Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="au-days-curr" className="font-medium text-slate-700">
                  Days in Australia (Financial Year)
                </label>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {residencyFacts.auDaysCurrentYear}d
                </span>
              </div>
              <input
                id="au-days-curr"
                type="range"
                min={0}
                max={365}
                value={residencyFacts.auDaysCurrentYear}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    auDaysCurrentYear: Number(e.target.value),
                  })
                }
                className="mt-1.5 w-full accent-teal-700"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={residencyFacts.auDomicileInAustralia}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    auDomicileInAustralia: e.target.checked,
                  })
                }
                className="rounded border-slate-300 accent-teal-700"
              />
              Australian domicile (no permanent overseas abode)
            </label>
          </div>
        </div>

        {/* Determined Legal Residency Outputs (Strictly separated from facts above) */}
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {residencyResult.determinations.map((det) => (
            <motion.article
              key={det.jurisdiction}
              layout
              data-testid={`residency-card-${det.jurisdiction}`}
              className={`rounded-xl border p-4 transition-colors ${
                det.isTaxResident
                  ? 'border-teal-200 bg-teal-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {COUNTRY_META[det.jurisdiction].name}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    det.isTaxResident
                      ? 'bg-teal-700 text-white'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {det.statusCode}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-slate-900">{det.statusLabel}</h3>
              <p className="mt-1.5 text-xs text-slate-600">{det.scopeOfTaxation}</p>
              <ul className="mt-2.5 space-y-1 border-t border-slate-200/70 pt-2.5 text-xs text-slate-700">
                {det.reasoningSteps.map((step, i) => (
                  <li key={i}>• {step}</li>
                ))}
              </ul>
              <a
                href={det.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-teal-800 hover:underline"
              >
                {det.sourceProvision}
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            </motion.article>
          ))}
        </div>
      </section>

      {/* Taxpayer Profile & Financial Facts Provenance Ledger */}
      <section
        aria-labelledby="profile-ledger-heading"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <div>
              <h2 id="profile-ledger-heading" className="text-base font-semibold text-slate-900">
                Taxpayer Profile &amp; Financial Fact Ledger
              </h2>
              <p className="text-xs text-slate-500">
                Provenance tracking ensures extracted observations never silently become verified
                facts.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="profile-category" className="sr-only">
              Taxpayer Category
            </label>
            <select
              id="profile-category"
              value={profile.taxpayerCategory}
              onChange={(e) =>
                onUpdateProfile({
                  ...profile,
                  taxpayerCategory: e.target.value as TaxpayerProfile['taxpayerCategory'],
                })
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800"
            >
              <option value="salaried">Salaried Individual</option>
              <option value="self_employed">Self-Employed / Freelancer</option>
              <option value="investor">Investor / Trader</option>
              <option value="cross_border">Cross-Border / Expatriate</option>
            </select>
          </div>
        </div>

        {/* Add Financial Fact Form */}
        <form
          onSubmit={handleAddFactSubmit}
          className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label htmlFor="fact-label" className="block text-xs font-medium text-slate-700">
              Fact Description
            </label>
            <input
              id="fact-label"
              type="text"
              placeholder="e.g., Base Salary or PPF Contribution"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="fact-category" className="block text-xs font-medium text-slate-700">
              Category
            </label>
            <select
              id="fact-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as FinancialFactCategory)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              {(Object.keys(FACT_CATEGORY_LABELS) as FinancialFactCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {FACT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="fact-amount" className="block text-xs font-medium text-slate-700">
              Amount ({meta.currency})
            </label>
            <input
              id="fact-amount"
              type="number"
              min={0}
              step="0.01"
              placeholder="0.00"
              value={newAmount}
              onChange={(e) => setNewAmount(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Fact
            </motion.button>
          </div>
          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700 sm:col-span-12">
              {formError}
            </p>
          )}
        </form>

        {/* Facts Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Fact &amp; Source</th>
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 text-right font-medium">Amount</th>
                <th className="py-2 pr-3 font-medium">Provenance</th>
                <th className="py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profile.facts.map((fact) => (
                <tr key={fact.id} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-900">{fact.label}</div>
                    <div className="text-[11px] text-slate-500">{fact.sourceReference}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {FACT_CATEGORY_LABELS[fact.category]}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-medium text-slate-900 tabular-nums">
                    {fact.currency} {Number(fact.amount).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                        fact.provenance === 'verified'
                          ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200'
                          : fact.provenance === 'extracted'
                            ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {fact.provenance === 'verified' && (
                        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      )}
                      {fact.provenance}
                    </span>
                  </td>
                  <td className="py-2.5 text-right">
                    {fact.provenance !== 'verified' ? (
                      <button
                        type="button"
                        onClick={() => onVerifyFact(fact.id)}
                        className="rounded border border-teal-700 px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-50"
                      >
                        Verify Fact
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-teal-700">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Verified
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
