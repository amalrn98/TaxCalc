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
        <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#231B14] sm:text-4xl [text-wrap:balance]">
          Taxpayer Profile, Fact Provenance &amp; Global Residency
        </h1>
        <p className="mt-1.5 max-w-3xl text-sm text-[#4E4034]">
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
          className="flex items-start gap-3 rounded-xl border border-[#C9A66B] bg-[#EFE1C6] p-4 text-sm text-[#4F2F0B]"
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#8A5016]" aria-hidden="true" />
          <div>
            <p className="font-semibold">Dual Tax Residency Triggered — DTAA Tie-Breaker Required</p>
            <p className="mt-1 text-xs leading-relaxed text-[#623B10]">
              {residencyResult.tieBreakerNotice}
            </p>
          </div>
        </motion.div>
      )}

      {/* Global Statutory Residency Section */}
      <section
        aria-labelledby="residency-heading"
        className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
      >
        <div className="flex flex-col gap-2 border-b border-[#D9CBB6] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Globe2 className="h-5 w-5 text-[#0F5C52]" aria-hidden="true" />
            <h2 id="residency-heading" className="text-base font-semibold text-[#231B14]">
              Global Statutory Residency Evaluator
            </h2>
          </div>
          <span className="font-mono text-xs text-[#665647]">
            Engine {residencyResult.engineVersion} · Deterministic Statutory Rules
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* India Inputs */}
          <div className="space-y-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4">
            <h3 className="text-sm font-semibold text-[#231B14]">
              India · Section 6 Presence Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="in-days-curr" className="font-medium text-[#352A21]">
                  Days in India (Current FY)
                </label>
                <span className="font-mono font-semibold text-[#231B14] tabular-nums">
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
                className="mt-1.5 w-full accent-[#0F5C52]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="in-days-4yr" className="block text-xs font-medium text-[#352A21]">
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
                  className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
                />
              </div>
              <div>
                <label htmlFor="in-days-7yr" className="block text-xs font-medium text-[#352A21]">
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
                  className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="in-res-10" className="block text-xs font-medium text-[#352A21]">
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
                className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.indiaCitizenOrPioVisiting}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    indiaCitizenOrPioVisiting: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              Indian citizen / PIO visiting from abroad
            </label>
          </div>

          {/* US Inputs */}
          <div className="space-y-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4">
            <h3 className="text-sm font-semibold text-[#231B14]">
              United States · IRC §7701(b) SPT Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="us-days-curr" className="font-medium text-[#352A21]">
                  Days in US (Current Year)
                </label>
                <span className="font-mono font-semibold text-[#231B14] tabular-nums">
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
                className="mt-1.5 w-full accent-[#0F5C52]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="us-days-y1" className="block text-xs font-medium text-[#352A21]">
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
                  className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
                />
              </div>
              <div>
                <label htmlFor="us-days-y2" className="block text-xs font-medium text-[#352A21]">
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
                  className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {([
                ['usExemptDaysCurrentYear', 'us-exempt-curr', 'Exempt Visa Days (Current Year)'],
                ['usExemptDaysPriorYear1', 'us-exempt-y1', 'Exempt Visa Days (Prior Year 1)'],
                ['usExemptDaysPriorYear2', 'us-exempt-y2', 'Exempt Visa Days (Prior Year 2)'],
              ] as const).map(([field, id, label]) => (
                <div key={field}>
                  <label htmlFor={id} className="block text-xs font-medium text-[#352A21]">
                    {label}
                  </label>
                  <input
                    id={id}
                    type="number"
                    min={0}
                    max={366}
                    value={residencyFacts[field] ?? 0}
                    onChange={(e) =>
                      onChangeResidencyFacts({
                        ...residencyFacts,
                        [field]: Math.min(366, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
                  />
                </div>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-[#665647]">
              Enter days excluded from the Substantial Presence Test under an eligible IRS exempt-individual category. Confirm eligibility before excluding days.
            </p>

            <label className="flex items-center gap-2 pt-1 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.usIsCitizenOrGreenCard}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    usIsCitizenOrGreenCard: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              US Citizen or Green Card Holder
            </label>
          </div>

          {/* UK Inputs */}
          <div className="space-y-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4">
            <h3 className="text-sm font-semibold text-[#231B14]">
              United Kingdom · HMRC SRT Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="uk-days-curr" className="font-medium text-[#352A21]">
                  Days in UK (Tax Year)
                </label>
                <span className="font-mono font-semibold text-[#231B14] tabular-nums">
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
                className="mt-1.5 w-full accent-[#0F5C52]"
              />
            </div>

            <div>
              <label htmlFor="uk-ties" className="block text-xs font-medium text-[#352A21]">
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
                className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={Boolean(residencyFacts.ukWasResidentInPrior3Years)}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukWasResidentInPrior3Years: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              UK resident in any of prior 3 tax years (Leaver)
            </label>
            <label className="flex items-center gap-2 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.ukOnlyHomeInUk}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukOnlyHomeInUk: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              Only home is in the UK
            </label>
            <label className="flex items-center gap-2 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.ukWorksFullTimeInUk}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    ukWorksFullTimeInUk: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              Works full-time in the UK
            </label>
          </div>

          {/* Canada Inputs */}
          <div className="space-y-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4">
            <h3 className="text-sm font-semibold text-[#231B14]">
              Canada · CRA ITA s.250(1) Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="ca-days-curr" className="font-medium text-[#352A21]">
                  Days in Canada (Calendar Year)
                </label>
                <span className="font-mono font-semibold text-[#231B14] tabular-nums">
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
                className="mt-1.5 w-full accent-[#0F5C52]"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.caHasResidentialTies}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    caHasResidentialTies: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
              />
              Significant residential ties in Canada (home / spouse)
            </label>
          </div>

          {/* Australia Inputs */}
          <div className="space-y-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4">
            <h3 className="text-sm font-semibold text-[#231B14]">
              Australia · ATO ITAA s.6(1) Facts
            </h3>
            <div>
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="au-days-curr" className="font-medium text-[#352A21]">
                  Days in Australia (Financial Year)
                </label>
                <span className="font-mono font-semibold text-[#231B14] tabular-nums">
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
                className="mt-1.5 w-full accent-[#0F5C52]"
              />
            </div>

            <label className="flex items-center gap-2 pt-1 text-xs text-[#352A21]">
              <input
                type="checkbox"
                checked={residencyFacts.auDomicileInAustralia}
                onChange={(e) =>
                  onChangeResidencyFacts({
                    ...residencyFacts,
                    auDomicileInAustralia: e.target.checked,
                  })
                }
                className="rounded border-[#BFA98E] accent-[#0F5C52]"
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
                  ? 'border-[#A7C7BE] bg-[#DDEAE6]/65'
                  : 'border-[#C9B8A0] bg-[#F7F1E7]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[#665647]">
                  {COUNTRY_META[det.jurisdiction].name}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                    det.isTaxResident
                      ? 'bg-[#0F5C52] text-[#F5EFE6]'
                      : 'bg-[#DDD0BC] text-[#352A21]'
                  }`}
                >
                  {det.statusCode}
                </span>
              </div>
              <h3 className="mt-2 text-sm font-semibold text-[#231B14]">{det.statusLabel}</h3>
              <p className="mt-1.5 text-xs text-[#4E4034]">{det.scopeOfTaxation}</p>
              <ul className="mt-2.5 space-y-1 border-t border-[#C9B8A0]/70 pt-2.5 text-xs text-[#352A21]">
                {det.reasoningSteps.map((step, i) => (
                  <li key={i}>• {step}</li>
                ))}
              </ul>
              <a
                href={det.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#0E4F46] hover:underline"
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
        className="rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6"
      >
        <div className="flex flex-col gap-3 border-b border-[#D9CBB6] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-[#0F5C52]" aria-hidden="true" />
            <div>
              <h2 id="profile-ledger-heading" className="text-base font-semibold text-[#231B14]">
                Taxpayer Profile &amp; Financial Fact Ledger
              </h2>
              <p className="text-xs text-[#665647]">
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
              className="rounded-lg border border-[#BFA98E] bg-[#F7F1E7] px-3 py-1.5 text-xs font-medium text-[#231B14]"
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
          className="mt-4 grid grid-cols-1 gap-3 rounded-lg border border-[#C9B8A0] bg-[#E6DAC8] p-4 sm:grid-cols-12"
        >
          <div className="sm:col-span-4">
            <label htmlFor="fact-label" className="block text-xs font-medium text-[#352A21]">
              Fact Description
            </label>
            <input
              id="fact-label"
              type="text"
              placeholder="e.g., Base Salary or PPF Contribution"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 text-xs text-[#231B14]"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="fact-category" className="block text-xs font-medium text-[#352A21]">
              Category
            </label>
            <select
              id="fact-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as FinancialFactCategory)}
              className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 text-xs text-[#231B14]"
            >
              {(Object.keys(FACT_CATEGORY_LABELS) as FinancialFactCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {FACT_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="fact-amount" className="block text-xs font-medium text-[#352A21]">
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
              className="mt-1 w-full rounded-md border border-[#BFA98E] bg-[#F7F1E7] px-2.5 py-1.5 font-mono text-xs text-[#231B14]"
            />
          </div>
          <div className="flex items-end sm:col-span-2">
            <motion.button
              type="submit"
              whileTap={{ scale: 0.97 }}
              className="inline-flex w-full items-center justify-center gap-1 rounded-md bg-[#0F5C52] px-3 py-1.5 text-xs font-medium text-[#F5EFE6] hover:bg-[#0B463E]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add Fact
            </motion.button>
          </div>
          {formError && (
            <p role="alert" className="text-xs font-medium text-[#9B2C2C] sm:col-span-12">
              {formError}
            </p>
          )}
        </form>

        {/* Facts Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#C9B8A0] text-[#665647]">
                <th className="py-2 pr-3 font-medium">Fact &amp; Source</th>
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 text-right font-medium">Amount</th>
                <th className="py-2 pr-3 font-medium">Provenance</th>
                <th className="py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DDD0BC]">
              {profile.facts.map((fact) => (
                <tr key={fact.id} className="hover:bg-[#E6DAC8]/70">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-[#231B14]">{fact.label}</div>
                    <div className="text-[11px] text-[#665647]">{fact.sourceReference}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-[#4E4034]">
                    {FACT_CATEGORY_LABELS[fact.category]}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-medium text-[#231B14] tabular-nums">
                    {fact.currency} {Number(fact.amount).toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span
                      className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                        fact.provenance === 'verified'
                          ? 'bg-[#DDEAE6] text-[#0E4F46] ring-1 ring-inset ring-[#B4D1C8]'
                          : fact.provenance === 'extracted'
                            ? 'bg-[#EFE1C6] text-[#6E4414] ring-1 ring-inset ring-[#D8BC8E]'
                            : 'bg-[#E6DAC8] text-[#352A21]'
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
                        className="rounded border border-[#0F5C52] px-2.5 py-1 text-[11px] font-medium text-[#0E4F46] hover:bg-[#DDEAE6]"
                      >
                        Verify Fact
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#0F5C52]">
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
