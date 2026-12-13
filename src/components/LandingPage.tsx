import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, ArrowUpRight, ShieldCheck } from 'lucide-react';
import {
  calculateUnifiedTaxes,
  COUNTRY_META,
  createCountryPresetInput,
  DEFAULT_UNIFIED_INPUT,
  type CountryCode,
} from '../utils/taxEngine';
import { getJurisdictionCoverage } from '../jurisdictions/registry';
import { formatMoney } from '../utils/formatters';
import { AnimatedNumber } from './AnimatedNumber';

interface LandingPageProps {
  onEnterWorkspace: (country?: CountryCode) => void;
}

const ALL_COUNTRIES: CountryCode[] = ['IN', 'US', 'UK', 'CA', 'AU'];

const JURISDICTION_EDITORIAL: Record<
  CountryCode,
  {
    index: string;
    authority: string;
    highlight: string;
    specimenNote: string;
  }
> = {
  IN: {
    index: '01',
    authority: 'Income Tax Dept · Finance Act 2025',
    highlight: 'New u/s 115BAC(1A) & Old Regime comparison, Section 87A marginal relief, Surcharge, 4% Cess & Listed CGT',
    specimenNote: 'Salaried · New Regime u/s 115BAC',
  },
  US: {
    index: '02',
    authority: 'IRS Rev. Proc. 2024-40 & 2025-32 · State FTB/DTF',
    highlight: 'Federal 4-status brackets, California & New York progressive state schedules, MA surtax, FICA & 3.8% NIIT',
    specimenNote: 'Single W-2 · California FTB Progressive',
  },
  UK: {
    index: '03',
    authority: 'HMRC & Revenue Scotland · 2025/26–2026/27',
    highlight: 'rUK & 6-band Scottish schedules, £100k–£125,140 Personal Allowance taper, Class 1/4 NI & CGT',
    specimenNote: 'PAYE · England, Wales & NI',
  },
  CA: {
    index: '04',
    authority: 'Canada Revenue Agency · Revenu Québec',
    highlight: 'Federal brackets & BPA credit, Ontario Surtax, BC, Alberta, Quebec 16.5% abatement, CPP/CPP2 & RRSP/FHSA',
    specimenNote: 'T4 Salaried · Ontario + Surtax',
  },
  AU: {
    index: '05',
    authority: 'Australian Taxation Office · Stage 3',
    highlight: 'Stage 3 resident brackets, LITO offset, 2% Medicare Levy, MLS threshold guard, Superannuation & HELP/HECS',
    specimenNote: 'Resident PAYG · Stage 3 Schedule',
  },
};

const EASE_LUXURY = [0.22, 1, 0.36, 1] as const;

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterWorkspace }) => {
  const [specimenCountry, setSpecimenCountry] = useState<CountryCode>('IN');

  const specimenResult = useMemo(() => {
    const preset = createCountryPresetInput(specimenCountry, DEFAULT_UNIFIED_INPUT);
    return calculateUnifiedTaxes(preset);
  }, [specimenCountry]);

  const specimenMeta = COUNTRY_META[specimenCountry];
  const specimenCoverage = getJurisdictionCoverage(specimenCountry);

  return (
    <div className="min-h-screen bg-[#E7DCCB] text-[#231B14]">
      {/* Strict 1-row, 3-zone Editorial Header */}
      <header className="sticky top-0 z-30 border-b border-[#C9B8A0] bg-[#E7DCCB]/92 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-6 px-5 sm:px-8">
          <a
            href="#top"
            className="font-editorial text-2xl font-medium tracking-[-0.02em] text-[#231B14] whitespace-nowrap shrink-0"
          >
            TaxCalc
          </a>

          <nav aria-label="Editorial Navigation" className="hidden items-center gap-8 md:flex">
            <a
              href="#jurisdictions"
              className="text-sm text-[#4E4034] transition-colors hover:text-[#231B14] whitespace-nowrap"
            >
              Jurisdictions
            </a>
            <a
              href="#architecture"
              className="text-sm text-[#4E4034] transition-colors hover:text-[#231B14] whitespace-nowrap"
            >
              Architecture
            </a>
            <a
              href="#privacy"
              className="text-sm text-[#4E4034] transition-colors hover:text-[#231B14] whitespace-nowrap"
            >
              Privacy
            </a>
            <button
              type="button"
              onClick={() => onEnterWorkspace('IN')}
              className="text-sm text-[#4E4034] transition-colors hover:text-[#231B14] whitespace-nowrap"
            >
              Residency
            </button>
          </nav>

          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => onEnterWorkspace(specimenCountry)}
            data-testid="landing-header-cta"
            className="inline-flex items-center gap-2 rounded-sm bg-[#231B14] px-4 py-2 text-xs font-medium tracking-wide text-[#F5EFE6] transition-colors hover:bg-[#0F5C52] whitespace-nowrap shrink-0 sm:px-5 sm:py-2.5 sm:text-sm"
          >
            Enter Workspace
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </motion.button>
        </div>
      </header>

      <main id="top">
        {/* Hero Section — Luxury Typography + Live Sovereign Specimen */}
        <section className="mx-auto max-w-7xl px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:pb-28 lg:pt-24">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12 lg:gap-10">
            {/* Left Editorial Statement */}
            <div className="lg:col-span-7">
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_LUXURY }}
                className="font-mono text-xs tracking-[0.14em] text-[#0F5C52] uppercase"
              >
                Open-Source Sovereign Tax Platform · Five Verified Jurisdictions
              </motion.p>

              <div className="mt-6 overflow-hidden">
                <motion.h1
                  initial={{ opacity: 0, y: 28 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.7, delay: 0.08, ease: EASE_LUXURY }}
                  className="font-editorial text-[clamp(2.85rem,5.4vw,4.9rem)] font-normal leading-[1.03] tracking-[-0.025em] text-[#231B14] [text-wrap:balance]"
                >
                  Sovereign tax clarity, rendered in{' '}
                  <span className="italic text-[#0F5C52]">exact arithmetic.</span>
                </motion.h1>
              </div>

              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.18, ease: EASE_LUXURY }}
                className="mt-7 max-w-xl text-base leading-relaxed text-[#4E4034] sm:text-lg"
              >
                Deterministic 28-digit decimal calculation, five-nation statutory residency
                evaluation, and lawful cash-flow optimisation — built with full statutory
                citations and zero cloud lock-in.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.28, ease: EASE_LUXURY }}
                className="mt-9 flex flex-wrap items-center gap-6"
              >
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onEnterWorkspace(specimenCountry)}
                  data-testid="landing-hero-cta"
                  className="inline-flex items-center gap-3 rounded-sm bg-[#0F5C52] px-7 py-3.5 text-sm font-medium text-[#F5EFE6] transition-colors hover:bg-[#0B463E]"
                >
                  Enter Tax Workspace
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>

                <a
                  href="#jurisdictions"
                  className="inline-flex items-center gap-1.5 border-b border-[#231B14]/35 pb-1 text-sm font-medium text-[#231B14] transition-colors hover:border-[#0F5C52] hover:text-[#0F5C52]"
                >
                  Inspect five verified schedules
                </a>
              </motion.div>

              {/* Minimal Hairline Key Figures Strip (Zero pills) */}
              <motion.dl
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.7, delay: 0.38, ease: EASE_LUXURY }}
                className="mt-14 grid grid-cols-3 gap-6 border-t border-[#C9B8A0] pt-7"
              >
                <div>
                  <dt className="text-xs text-[#665647]">Verified Nations</dt>
                  <dd className="mt-1 font-editorial text-3xl font-medium text-[#231B14] tabular-nums">
                    05
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#665647]">Numeric Precision</dt>
                  <dd className="mt-1 font-mono text-xl font-medium text-[#231B14] tabular-nums sm:text-2xl">
                    28-digit
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[#665647]">Live Second Opinion</dt>
                  <dd className="mt-1 font-mono text-xl font-medium text-[#0F5C52] tabular-nums sm:text-2xl">
                    Gemini
                  </dd>
                </div>
              </motion.dl>
            </div>

            {/* Right Column: Live Architectural Calculation Specimen */}
            <motion.aside
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, delay: 0.22, ease: EASE_LUXURY }}
              aria-label="Live Deterministic Calculation Specimen"
              className="rounded-sm border border-[#3B2F25] bg-[#221B15] p-6 text-[#F5EFE6] sm:p-8 lg:col-span-5"
            >
              <div className="flex items-center justify-between border-b border-[#F5EFE6]/12 pb-4">
                <span className="font-mono text-[11px] tracking-[0.12em] text-[#C8B9A6] uppercase">
                  Live Engine Specimen
                </span>
                <span className="font-mono text-[11px] text-[#67D4C0]">
                  {specimenResult.audit.engineVersion}
                </span>
              </div>

              {/* Interactive Nation Switcher */}
              <div
                role="tablist"
                aria-label="Preview Jurisdiction"
                className="mt-5 flex items-center justify-between border-b border-[#F5EFE6]/12 pb-3"
              >
                {ALL_COUNTRIES.map((code) => {
                  const active = specimenCountry === code;
                  return (
                    <button
                      key={code}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setSpecimenCountry(code)}
                      className={`relative pb-2 font-mono text-xs tracking-wider transition-colors ${
                        active ? 'text-[#F5EFE6]' : 'text-[#C8B9A6]/65 hover:text-[#F5EFE6]/90'
                      }`}
                    >
                      {code}
                      {active && (
                        <motion.span
                          layoutId="specimenCountryUnderline"
                          transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                          className="absolute inset-x-0 -bottom-[13px] h-[1.5px] bg-[#67D4C0]"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={specimenCountry}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.25, ease: EASE_LUXURY }}
                  className="mt-6"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="font-editorial text-2xl font-normal text-[#F5EFE6]">
                      {specimenMeta.name}
                    </h2>
                    <span className="font-mono text-xs text-[#C8B9A6]">
                      {specimenMeta.yearLabels[specimenResult.taxYear]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#C8B9A6]/90">
                    {JURISDICTION_EDITORIAL[specimenCountry].specimenNote} ·{' '}
                    {specimenCoverage.coverageLevel}
                  </p>

                  <div className="mt-6 border-y border-[#F5EFE6]/12 py-5">
                    <div className="text-[11px] tracking-wider text-[#C8B9A6] uppercase">
                      Annual Net Take-Home
                    </div>
                    <div className="mt-1.5 font-mono text-3xl font-medium tracking-tight text-[#F5EFE6] tabular-nums sm:text-4xl">
                      <AnimatedNumber
                        value={specimenResult.netTakeHome}
                        formatter={(v) => formatMoney(v, specimenCountry)}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-xs text-[#C8B9A6] tabular-nums">
                      <span>Gross {formatMoney(specimenResult.grossIncome, specimenCountry)}</span>
                      <span className="text-[#67D4C0]">
                        {specimenResult.effectiveTotalRate.toFixed(1)}% effective
                      </span>
                    </div>
                  </div>

                  <dl className="mt-5 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <dt className="text-[#C8B9A6]">{specimenResult.primaryTaxLabel}</dt>
                      <dd className="font-mono text-[#F5EFE6] tabular-nums">
                        {formatMoney(specimenResult.primaryTax, specimenCountry)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#C8B9A6]">{specimenResult.secondaryTaxLabel}</dt>
                      <dd className="font-mono text-[#F5EFE6] tabular-nums">
                        {formatMoney(specimenResult.secondaryTax, specimenCountry)}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between">
                      <dt className="text-[#C8B9A6]">{specimenResult.tertiaryTaxLabel}</dt>
                      <dd className="font-mono text-[#F5EFE6] tabular-nums">
                        {formatMoney(specimenResult.tertiaryTax, specimenCountry)}
                      </dd>
                    </div>
                  </dl>

                  <button
                    type="button"
                    onClick={() => onEnterWorkspace(specimenCountry)}
                    className="mt-7 flex w-full items-center justify-between border-t border-[#F5EFE6]/15 pt-4 text-xs font-medium tracking-wide text-[#67D4C0] transition-colors hover:text-[#F5EFE6]"
                  >
                    <span>Calculate your {specimenMeta.name} schedule</span>
                    <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </motion.div>
              </AnimatePresence>
            </motion.aside>
          </div>
        </section>

        {/* Section 2: Five Verified Jurisdictions Editorial Ledger */}
        <section
          id="jurisdictions"
          className="border-t border-[#C9B8A0] bg-[#DFD2BE] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-7">
                <p className="font-mono text-xs tracking-[0.14em] text-[#0F5C52] uppercase">
                  Statutory Coverage Ledger
                </p>
                <h2 className="mt-3 font-editorial text-[clamp(2rem,3.6vw,3.25rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#231B14] [text-wrap:balance]">
                  Five jurisdictions, all verified to statutory brackets.
                </h2>
              </div>
              <p className="text-sm leading-relaxed text-[#4E4034] lg:col-span-5">
                Every jurisdiction below runs through exact Decimal.js schedules, progressive
                regional taxes, statutory residency tests, and deterministic lawful optimisation.
                Select any nation to open its live calculator.
              </p>
            </div>

            <div className="mt-14 divide-y divide-[#C9B8A0] border-y border-[#C9B8A0]">
              {ALL_COUNTRIES.map((code, idx) => {
                const meta = COUNTRY_META[code];
                const cov = getJurisdictionCoverage(code);
                const editorial = JURISDICTION_EDITORIAL[code];
                return (
                  <motion.button
                    key={code}
                    type="button"
                    initial={{ opacity: 0, y: 12 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ duration: 0.45, delay: idx * 0.05, ease: EASE_LUXURY }}
                    onClick={() => onEnterWorkspace(code)}
                    data-testid={`landing-jurisdiction-${code}`}
                    className="group grid w-full grid-cols-1 items-baseline gap-3 py-6 text-left transition-colors hover:bg-[#E7DCCB]/80 sm:px-4 md:grid-cols-12 md:items-center md:gap-6"
                  >
                    <div className="flex items-baseline gap-4 md:col-span-3">
                      <span className="font-editorial text-xl italic text-[#766352]">
                        {editorial.index}
                      </span>
                      <div>
                        <span className="font-editorial text-2xl font-medium text-[#231B14] transition-colors group-hover:text-[#0F5C52]">
                          {meta.name}
                        </span>
                        <span className="ml-2 font-mono text-xs text-[#665647]">
                          {meta.currency}
                        </span>
                      </div>
                    </div>

                    <div className="text-xs leading-relaxed text-[#4E4034] md:col-span-5">
                      <div className="font-medium text-[#231B14]">{editorial.authority}</div>
                      <div className="mt-0.5">{editorial.highlight}</div>
                    </div>

                    <div className="flex items-center justify-between gap-4 md:col-span-4 md:justify-end">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5C52]">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {cov.coverageLevel}
                      </span>
                      <ArrowUpRight
                        className="h-4 w-4 shrink-0 text-[#766352] transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-[#231B14]"
                        aria-hidden="true"
                      />
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 3: Architectural Principles (Asymmetric Hairline Bento) */}
        <section
          id="architecture"
          className="border-t border-[#C9B8A0] bg-[#E7DCCB] py-20 lg:py-28"
        >
          <div className="mx-auto max-w-7xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <p className="font-mono text-xs tracking-[0.14em] text-[#0F5C52] uppercase">
                Engineering Discipline
              </p>
              <h2 className="mt-3 font-editorial text-[clamp(2rem,3.6vw,3.25rem)] font-normal leading-[1.08] tracking-[-0.02em] text-[#231B14]">
                Built for auditability, never guesswork.
              </h2>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <motion.article
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, ease: EASE_LUXURY }}
                className="border border-[#C9B8A0] bg-[#F1E8DA] p-8 lg:col-span-7"
              >
                <span className="font-editorial text-2xl italic text-[#0F5C52]">01</span>
                <h3 className="mt-3 font-editorial text-3xl font-normal text-[#231B14]">
                  Deterministic Decimal Engine
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#4E4034]">
                  Every monetary figure is computed with 28-digit Decimal.js arithmetic and
                  ROUND_HALF_UP rounding. Every line item records its exact statutory rule ID,
                  formula trace, and official government source URL.
                </p>
                <div className="mt-6 border-t border-[#D9CBB6] pt-4 font-mono text-xs text-[#665647]">
                  IN 115BAC · US IRC §1/CA FTB/NY DTF · UK ITA 2007 · CRA T1 · ATO Stage 3
                </div>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, delay: 0.08, ease: EASE_LUXURY }}
                className="border border-[#C9B8A0] bg-[#F1E8DA] p-8 lg:col-span-5"
              >
                <span className="font-editorial text-2xl italic text-[#0F5C52]">02</span>
                <h3 className="mt-3 font-editorial text-3xl font-normal text-[#231B14]">
                  Global Statutory Residency
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4E4034]">
                  Evaluate physical presence and ties across India Section 6, US Substantial
                  Presence, UK HMRC SRT, Canada ITA s.250(1), and Australia ITAA s.6(1)
                  simultaneously — with automatic DTAA Article 4 dual-residency alerts.
                </p>
              </motion.article>

              <motion.article
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, delay: 0.12, ease: EASE_LUXURY }}
                className="border border-[#C9B8A0] bg-[#F1E8DA] p-8 lg:col-span-5"
              >
                <span className="font-editorial text-2xl italic text-[#0F5C52]">03</span>
                <h3 className="mt-3 font-editorial text-3xl font-normal text-[#231B14]">
                  Honest Lawful Optimisation
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#4E4034]">
                  Zero-spend statutory elections (such as regime switches or salary sacrifice) are
                  strictly separated from options requiring cash outflow or retirement lock-in,
                  always showing Year-1 net cash impact.
                </p>
              </motion.article>

              <motion.article
                id="privacy"
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.5, delay: 0.16, ease: EASE_LUXURY }}
                className="border border-[#3B2F25] bg-[#221B15] p-8 text-[#F5EFE6] lg:col-span-7"
              >
                <span className="font-editorial text-2xl italic text-[#67D4C0]">04</span>
                <h3 className="mt-3 font-editorial text-3xl font-normal text-[#F5EFE6]">
                  Live Gemini Second Opinion &amp; Zero-PII Guard
                </h3>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#D7C9B8]">
                  Every deterministic calculation is automatically cross-checked against the latest
                  official tax law using Google Gemini with live Search Grounding — sending only
                  anonymized numbers with zero personal identifiers. You can pause auto-checks
                  anytime for 100% offline use, and server-side redaction strips emails, SSNs, PANs,
                  NINOs, SINs, and TFNs before any request leaves the server.
                </p>
                <div className="mt-6 border-t border-[#F5EFE6]/12 pt-4 font-mono text-xs text-[#67D4C0]">
                  Search-grounded auto-check · Zero-PII numeric snapshot · Pauseable anytime
                </div>
              </motion.article>
            </div>
          </div>
        </section>

        {/* Closing Editorial Invitation */}
        <section className="border-t border-[#C9B8A0] bg-[#DFD2BE] py-20 lg:py-24">
          <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-8 px-5 sm:px-8 md:flex-row md:items-end">
            <div>
              <h2 className="font-editorial text-[clamp(2.25rem,4vw,3.5rem)] font-normal leading-[1.06] tracking-[-0.02em] text-[#231B14]">
                Begin with <span className="italic text-[#0F5C52]">exact figures.</span>
              </h2>
              <p className="mt-3 max-w-lg text-sm text-[#4E4034]">
                Switch seamlessly between India, United States, United Kingdom, Canada, and
                Australia, export CSV or draft return JSON packages, and save scenarios privately.
              </p>
            </div>

            <motion.button
              type="button"
              whileHover={{ y: -1 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onEnterWorkspace(specimenCountry)}
              className="inline-flex items-center gap-3 rounded-sm bg-[#231B14] px-7 py-3.5 text-sm font-medium text-[#F5EFE6] transition-colors hover:bg-[#0F5C52] whitespace-nowrap shrink-0"
            >
              Launch TaxCalc Workspace
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </motion.button>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#C9B8A0] bg-[#D6C6AE]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-5 py-8 text-xs text-[#5A4B3E] sm:flex-row sm:items-center sm:px-8">
          <span className="font-editorial text-lg font-medium text-[#231B14]">TaxCalc</span>
          <span>
            Open-source software for deterministic tax modeling. Not a licensed CPA, Chartered
            Accountant, or regulated tax advisor.
          </span>
        </div>
      </footer>
    </div>
  );
};
