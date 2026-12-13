import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, googleProvider } from './firebase';
import { LandingPage } from './components/LandingPage';
import { Header, type ActiveTab } from './components/Header';
import { CountrySelectorBar } from './components/CountrySelectorBar';
import { TaxInputPanel } from './components/TaxInputPanel';
import { ResultsSummary } from './components/ResultsSummary';
import { SecondOpinionCard } from './components/SecondOpinionCard';
import { BracketBreakdownTable } from './components/BracketBreakdownTable';
import { PayPeriodTable } from './components/PayPeriodTable';
import { CapitalGainsView } from './components/CapitalGainsView';
import { QuarterlyPlannerView } from './components/QuarterlyPlannerView';
import { ScenariosView } from './components/ScenariosView';
import { SaveScenarioModal } from './components/SaveScenarioModal';
import { ResidencyProfileView } from './components/ResidencyProfileView';
import { OptimiseAiView } from './components/OptimiseAiView';
import { DocumentsReturnView } from './components/DocumentsReturnView';
import {
  buildCsvSummary,
  calculateCapitalGains,
  calculateQuarterlyPlan,
  calculateUnifiedTaxes,
  COUNTRY_META,
  createCountryPresetInput,
  DEFAULT_UNIFIED_INPUT,
  type CapitalGainsInput,
  type CountryCode,
  type IndiaRegime,
  type PayPeriod,
  type QuarterlyPlanInput,
  type SavedScenario,
  type UnifiedTaxInput,
} from './utils/taxEngine';
import { loadLocalScenarios, saveLocalScenarios } from './utils/storage';
import {
  createCloudScenario,
  deleteCloudScenario,
  subscribeUserScenarios,
} from './utils/cloudScenarios';
import {
  DEFAULT_RESIDENCY_FACTS,
  evaluateGlobalResidency,
} from './jurisdictions/residencyEngine';
import { evaluateLawfulOptimisations } from './utils/optimisationEngine';
import { buildDraftReturnPackage } from './utils/returnBuilder';
import { getJurisdictionCoverage } from './jurisdictions/registry';
import type {
  AiConsentSettings,
  AuditEvent,
  DocumentExtractionItem,
  FinancialFact,
  ResidencyInputFacts,
  TaxpayerProfile,
} from './domain/models';

type CalcSubTab = 'income' | 'equity' | 'quarterly';

function defaultCapitalGainsForCountry(country: CountryCode): CapitalGainsInput {
  if (country === 'IN') {
    return { shortTermGain: 150000, longTermGain: 350000, rsuVestingValue: 400000 };
  }
  if (country === 'UK') {
    return { shortTermGain: 5000, longTermGain: 18000, rsuVestingValue: 15000 };
  }
  if (country === 'CA') {
    return { shortTermGain: 10000, longTermGain: 40000, rsuVestingValue: 25000 };
  }
  if (country === 'AU') {
    return { shortTermGain: 8000, longTermGain: 32000, rsuVestingValue: 20000 };
  }
  return { shortTermGain: 8000, longTermGain: 35000, rsuVestingValue: 25000 };
}

function defaultQuarterlyForCountry(country: CountryCode): QuarterlyPlanInput {
  if (country === 'IN') {
    return {
      annualBusinessRevenue: 2400000,
      businessExpenses: 400000,
      alreadyPaidTaxes: 50000,
      targetReservePercent: 22,
    };
  }
  if (country === 'UK') {
    return {
      annualBusinessRevenue: 95000,
      businessExpenses: 15000,
      alreadyPaidTaxes: 2000,
      targetReservePercent: 28,
    };
  }
  if (country === 'CA') {
    return {
      annualBusinessRevenue: 155000,
      businessExpenses: 25000,
      alreadyPaidTaxes: 4000,
      targetReservePercent: 30,
    };
  }
  if (country === 'AU') {
    return {
      annualBusinessRevenue: 150000,
      businessExpenses: 20000,
      alreadyPaidTaxes: 4500,
      targetReservePercent: 28,
    };
  }
  return {
    annualBusinessRevenue: 160000,
    businessExpenses: 35000,
    alreadyPaidTaxes: 4000,
    targetReservePercent: 28,
  };
}

function createInitialProfile(): TaxpayerProfile {
  return {
    id: 'profile-primary',
    displayLabel: 'Individual Taxpayer Profile',
    primaryJurisdiction: 'IN',
    taxYear: 2025,
    taxpayerCategory: 'salaried',
    ageBand: 'under_60',
    facts: [
      {
        id: 'fact-seed-salary',
        category: 'employment_income',
        label: 'Annual Gross Salary (Default Input)',
        amount: '1800000.00',
        currency: 'INR',
        taxPeriod: 'FY 2025-26',
        provenance: 'user-provided',
        sourceReference: 'Interactive Calculator Input',
        recordedAt: new Date().toISOString(),
      },
      {
        id: 'fact-seed-80c',
        category: 'deduction',
        label: 'Section 80C Investments (EPF / ELSS)',
        amount: '150000.00',
        currency: 'INR',
        taxPeriod: 'FY 2025-26',
        provenance: 'user-provided',
        sourceReference: 'Interactive Calculator Input',
        recordedAt: new Date().toISOString(),
      },
    ],
  };
}

function shouldAutostartWorkspace(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export function App() {
  const [showLanding, setShowLanding] = useState<boolean>(() => !shouldAutostartWorkspace());
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [calcSubTab, setCalcSubTab] = useState<CalcSubTab>('income');
  const [input, setInput] = useState<UnifiedTaxInput>(DEFAULT_UNIFIED_INPUT);
  const [activePeriod, setActivePeriod] = useState<PayPeriod>('annual');
  const [cgInput, setCgInput] = useState<CapitalGainsInput>(() =>
    defaultCapitalGainsForCountry(DEFAULT_UNIFIED_INPUT.country)
  );
  const [qInput, setQInput] = useState<QuarterlyPlanInput>(() =>
    defaultQuarterlyForCountry(DEFAULT_UNIFIED_INPUT.country)
  );

  // Domain Profile, Residency, Documents, AI Consent & Append-Only Audit Trail
  const [profile, setProfile] = useState<TaxpayerProfile>(() => createInitialProfile());
  const [residencyFacts, setResidencyFacts] = useState<ResidencyInputFacts>(
    DEFAULT_RESIDENCY_FACTS
  );
  const [extractedItems, setExtractedItems] = useState<DocumentExtractionItem[]>([]);
  const [aiConsent, setAiConsent] = useState<AiConsentSettings>({
    externalAiEnabled: true,
    consentAcceptedAt: new Date().toISOString(),
  });
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(() => [
    {
      id: 'audit-init',
      timestamp: new Date().toISOString(),
      eventType: 'CALCULATION_EXECUTED',
      jurisdiction: DEFAULT_UNIFIED_INPUT.country,
      summary:
        'Initialized deterministic Decimal.js tax engine (5 Verified jurisdictions: IN, US, UK, CA, AU).',
    },
  ]);

  // Auth & Scenarios state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localScenarios, setLocalScenarios] = useState<SavedScenario[]>(() =>
    loadLocalScenarios()
  );
  const [cloudScenarios, setCloudScenarios] = useState<SavedScenario[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isSavingScenario, setIsSavingScenario] = useState(false);
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);

  const appendAudit = (
    eventType: AuditEvent['eventType'],
    summary: string,
    jurisdiction?: CountryCode
  ) => {
    setAuditEvents((prev) => [
      {
        id: `audit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        eventType,
        jurisdiction: jurisdiction ?? input.country,
        summary,
      },
      ...prev.slice(0, 49),
    ]);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setCloudScenarios([]);
      }
    });
    return unsub;
  }, []);

  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;
    setSyncError(null);
    const unsub = subscribeUserScenarios(
      uid,
      (items) => {
        setCloudScenarios(items);
        setSyncError(null);
      },
      () => {
        setSyncError(
          'Unable to sync cloud scenarios right now. Check your permissions or connection.'
        );
      }
    );
    return unsub;
  }, [authReady, uid]);

  const activeScenarios = user ? cloudScenarios : localScenarios;

  const result = useMemo(() => calculateUnifiedTaxes(input), [input]);
  const cgResult = useMemo(
    () => calculateCapitalGains(cgInput, input, result),
    [cgInput, input, result]
  );
  const qResult = useMemo(() => calculateQuarterlyPlan(qInput, input), [qInput, input]);
  const residencyResult = useMemo(
    () => evaluateGlobalResidency(residencyFacts),
    [residencyFacts]
  );
  const optimisations = useMemo(
    () => evaluateLawfulOptimisations(input, result),
    [input, result]
  );
  const draftReturn = useMemo(
    () => buildDraftReturnPackage(input, result, profile.facts, residencyResult),
    [input, result, profile.facts, residencyResult]
  );

  const handleChangeCountry = (nextCountry: CountryCode) => {
    if (nextCountry === input.country) return;
    setInput((prev) => createCountryPresetInput(nextCountry, prev));
    setCgInput(defaultCapitalGainsForCountry(nextCountry));
    setQInput(defaultQuarterlyForCountry(nextCountry));
    setProfile((prev) => ({ ...prev, primaryJurisdiction: nextCountry }));
    appendAudit(
      'CALCULATION_EXECUTED',
      `Switched active jurisdiction to ${COUNTRY_META[nextCountry].name} (${getJurisdictionCoverage(nextCountry).coverageLevel}).`,
      nextCountry
    );
  };

  const handleEnterWorkspace = (selectedCountry?: CountryCode) => {
    if (selectedCountry && selectedCountry !== input.country) {
      handleChangeCountry(selectedCountry);
    }
    setActiveTab('calculator');
    setCalcSubTab('income');
    setShowLanding(false);
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  };

  const handleReset = () => {
    setInput(createCountryPresetInput(input.country, DEFAULT_UNIFIED_INPUT));
    setActivePeriod('annual');
  };

  const handleSelectIndiaRegime = (regime: IndiaRegime) => {
    setInput((prev) => ({ ...prev, indiaRegime: regime }));
    appendAudit(
      'CALCULATION_EXECUTED',
      `Selected India ${regime === 'new' ? 'New Tax Regime (u/s 115BAC)' : 'Old Tax Regime'}.`,
      'IN'
    );
  };

  const handleVerifyFact = (factId: string) => {
    setProfile((prev) => ({
      ...prev,
      facts: prev.facts.map((f) =>
        f.id === factId
          ? { ...f, provenance: 'verified', verifiedAt: new Date().toISOString() }
          : f
      ),
    }));
    appendAudit('FACT_VERIFIED', `User verified financial fact (${factId}) in taxpayer profile.`);
  };

  const handleAddFact = (fact: FinancialFact) => {
    setProfile((prev) => ({ ...prev, facts: [fact, ...prev.facts] }));
    appendAudit(
      'CALCULATION_EXECUTED',
      `Added user-provided fact: ${fact.label} (${fact.currency} ${fact.amount}).`
    );
  };

  const handleToggleAiConsent = (enabled: boolean) => {
    setAiConsent({
      externalAiEnabled: enabled,
      consentAcceptedAt: enabled ? new Date().toISOString() : null,
    });
    appendAudit(
      'AI_CONSENT_UPDATED',
      enabled
        ? 'User enabled external AI processing (Google Gemini backend with PII redaction).'
        : 'User disabled external AI processing (100% local deterministic mode).'
    );
  };

  const handleVerifyExtractedItem = (item: DocumentExtractionItem) => {
    setExtractedItems((prev) =>
      prev.map((row) => (row.id === item.id ? { ...row, status: 'verified' } : row))
    );

    const verifiedFact: FinancialFact = {
      id: `fact_doc_${item.id}`,
      category: item.category,
      label: item.fieldLabel,
      amount: item.extractedAmount,
      currency: item.currency,
      taxPeriod: COUNTRY_META[input.country].yearLabels[input.taxYear],
      provenance: 'verified',
      sourceReference: `${item.documentName} (${item.pageOrLineRef})`,
      confidence: item.confidence,
      recordedAt: new Date().toISOString(),
      verifiedAt: new Date().toISOString(),
    };
    setProfile((prev) => ({ ...prev, facts: [verifiedFact, ...prev.facts] }));

    const numericVal = Number(item.extractedAmount);
    if (Number.isFinite(numericVal) && numericVal > 0) {
      const lower = item.fieldLabel.toLowerCase();
      setInput((prev) => {
        if (item.category === 'employment_income' || item.category === 'self_employment_income') {
          return { ...prev, grossIncome: numericVal };
        }
        if (item.category === 'deduction') {
          if (lower.includes('80c')) return { ...prev, indiaSection80C: numericVal };
          if (lower.includes('80d')) return { ...prev, indiaSection80D: numericVal };
          if (lower.includes('hra')) return { ...prev, indiaHraExemption: numericVal };
          if (lower.includes('401')) return { ...prev, preTaxRetirement: numericVal };
          if (lower.includes('pension')) return { ...prev, ukPension: numericVal };
          if (lower.includes('rrsp')) return { ...prev, caRrsp: numericVal };
          if (lower.includes('fhsa')) return { ...prev, caFhsa: numericVal };
          if (lower.includes('super')) return { ...prev, auSuperSacrifice: numericVal };
        }
        return prev;
      });
    }

    appendAudit(
      'DOCUMENT_VERIFIED_TO_PROFILE',
      `Verified "${item.fieldLabel}" (${item.currency} ${item.extractedAmount}) from ${item.documentName} (${item.pageOrLineRef}) and applied to calculator.`
    );
  };

  const handleRejectExtractedItem = (itemId: string) => {
    setExtractedItems((prev) =>
      prev.map((row) => (row.id === itemId ? { ...row, status: 'rejected' } : row))
    );
  };

  const handleSignIn = async () => {
    setSyncError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setSyncError('Google sign-in could not be completed. Please try again.');
      }
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    try {
      await signOut(auth);
    } catch {
      setSyncError('Could not sign out cleanly.');
    }
  };

  const handleSaveScenario = async (name: string) => {
    setIsSavingScenario(true);
    setSyncError(null);
    try {
      if (user) {
        await createCloudScenario(user.uid, name, input);
      } else {
        const newScenario: SavedScenario = {
          id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          name,
          createdAt: new Date().toISOString(),
          source: 'local',
          input: { ...input },
        };
        const updated = [newScenario, ...localScenarios];
        setLocalScenarios(updated);
        saveLocalScenarios(updated);
      }
      setIsSaveModalOpen(false);
      setActiveTab('scenarios');
    } catch {
      setSyncError('Failed to save scenario. Please try again.');
    } finally {
      setIsSavingScenario(false);
    }
  };

  const handleLoadScenario = (scenario: SavedScenario) => {
    setInput({ ...DEFAULT_UNIFIED_INPUT, ...scenario.input });
    setActiveTab('calculator');
    setCalcSubTab('income');
  };

  const handleDeleteScenario = async (scenario: SavedScenario) => {
    setSyncError(null);
    if (scenario.source === 'cloud' && user) {
      try {
        await deleteCloudScenario(scenario.id);
      } catch {
        setSyncError('Failed to delete cloud scenario.');
      }
    } else {
      const updated = localScenarios.filter((item) => item.id !== scenario.id);
      setLocalScenarios(updated);
      saveLocalScenarios(updated);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildCsvSummary(input, result);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `taxcalc-${input.country.toLowerCase()}-${input.taxYear}-summary.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportDraftReturn = () => {
    const json = JSON.stringify(draftReturn, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `taxcalc-${input.country.toLowerCase()}-${input.taxYear}-draft-return.json`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    appendAudit(
      'RETURN_DRAFT_EXPORTED',
      `Exported ${draftReturn.schemaName} (${draftReturn.schemaVersion}) JSON draft package.`
    );
  };

  const countryMeta = COUNTRY_META[input.country];
  const coverage = getJurisdictionCoverage(input.country);

  const calcSubTabs: Array<{ id: CalcSubTab; label: string; mobileLabel: string }> = [
    { id: 'income', label: 'Income Tax', mobileLabel: 'Income Tax' },
    { id: 'equity', label: 'Capital Gains & RSU', mobileLabel: 'Equity & RSU' },
    { id: 'quarterly', label: 'Freelance Quarterly', mobileLabel: 'Quarterly' },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence mode="wait">
        {showLanding ? (
          <motion.div
            key="landing-shell"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          >
            <LandingPage onEnterWorkspace={handleEnterWorkspace} />
          </motion.div>
        ) : (
          <motion.div
            key="workspace-shell"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="flex min-h-screen flex-col bg-[#E7DCCB] text-[#231B14]"
          >
            <Header
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              scenarioCount={activeScenarios.length}
              onOpenSaveModal={() => setIsSaveModalOpen(true)}
              onReturnToLanding={() => {
                setShowLanding(true);
                if (typeof window !== 'undefined') {
                  window.scrollTo({ top: 0, behavior: 'instant' });
                }
              }}
            />

            <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
              <AnimatePresence mode="wait">
                {activeTab === 'calculator' && (
                  <motion.div
                    key="tab-calculator"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-6"
                  >
                    {/* Calculator Sub-Navigation Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#C9B8A0] pb-4">
                      <div
                        role="tablist"
                        aria-label="Calculator Modules"
                        className="inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-lg bg-[#D8C9B3] p-1"
                      >
                        {calcSubTabs.map((sub) => {
                          const active = calcSubTab === sub.id;
                          return (
                            <button
                              key={sub.id}
                              role="tab"
                              type="button"
                              aria-selected={active}
                              onClick={() => setCalcSubTab(sub.id)}
                              className={`relative rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-sm ${
                                active ? 'text-[#231B14]' : 'text-[#524336] hover:text-[#231B14]'
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="calcSubTabBg"
                                  transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                                  aria-hidden="true"
                                  className="absolute inset-0 rounded-md bg-[#F7F1E7] shadow-xs"
                                />
                              )}
                              <span className="relative z-10 sm:hidden">{sub.mobileLabel}</span>
                              <span className="relative z-10 hidden sm:inline">{sub.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <CountrySelectorBar
                        country={input.country}
                        onChangeCountry={handleChangeCountry}
                      />
                    </div>

                    {calcSubTab === 'income' && (
                      <div className="space-y-6">
                        <div>
                          <h1 className="font-editorial text-3xl font-medium tracking-tight text-[#231B14] sm:text-4xl [text-wrap:balance]">
                            Deterministic Global Income Tax Calculator
                          </h1>
                          <p className="mt-1.5 max-w-2xl text-sm text-[#4E4034]">
                            Decimal-exact progressive brackets, deductions, and paycheck schedules
                            across five verified tax jurisdictions with full statutory citations.
                          </p>
                        </div>

                        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                          <div className="lg:col-span-4">
                            <TaxInputPanel
                              input={input}
                              onChange={setInput}
                              onReset={handleReset}
                            />
                          </div>

                          <div className="space-y-6 lg:col-span-8">
                            <ResultsSummary
                              input={input}
                              result={result}
                              activePeriod={activePeriod}
                              onSelectPeriod={setActivePeriod}
                              onSelectIndiaRegime={handleSelectIndiaRegime}
                              onDownloadCsv={handleDownloadCsv}
                            />
                            <SecondOpinionCard
                              result={result}
                              autoCheckEnabled={aiConsent.externalAiEnabled}
                              onToggleAutoCheck={handleToggleAiConsent}
                              onRecordAuditEvent={(summary) =>
                                appendAudit('AI_EXPLANATION_REQUESTED', summary)
                              }
                            />
                            <BracketBreakdownTable result={result} />
                            <PayPeriodTable result={result} activePeriod={activePeriod} />
                          </div>
                        </div>
                      </div>
                    )}

                    {calcSubTab === 'equity' && (
                      <CapitalGainsView
                        country={input.country}
                        onChangeCountry={handleChangeCountry}
                        cgInput={cgInput}
                        onChangeCgInput={setCgInput}
                        cgResult={cgResult}
                        ordinaryResult={result}
                      />
                    )}

                    {calcSubTab === 'quarterly' && (
                      <QuarterlyPlannerView
                        country={input.country}
                        onChangeCountry={handleChangeCountry}
                        qInput={qInput}
                        onChangeQInput={setQInput}
                        qResult={qResult}
                      />
                    )}
                  </motion.div>
                )}

                {activeTab === 'residency' && (
                  <motion.div
                    key="tab-residency"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <ResidencyProfileView
                      profile={profile}
                      onUpdateProfile={setProfile}
                      onVerifyFact={handleVerifyFact}
                      onAddFact={handleAddFact}
                      residencyFacts={residencyFacts}
                      onChangeResidencyFacts={(next) => {
                        setResidencyFacts(next);
                      }}
                      residencyResult={residencyResult}
                    />
                  </motion.div>
                )}

                {activeTab === 'optimise' && (
                  <motion.div
                    key="tab-optimise"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <OptimiseAiView
                      input={input}
                      result={result}
                      recommendations={optimisations}
                      aiConsent={aiConsent}
                      onToggleAiConsent={handleToggleAiConsent}
                      onChangeCountry={handleChangeCountry}
                      onApplyIndiaRegime={handleSelectIndiaRegime}
                      onApplyUsDeduction={(type) =>
                        setInput((prev) => ({ ...prev, deductionType: type }))
                      }
                      onRecordAuditEvent={(summary) =>
                        appendAudit('AI_EXPLANATION_REQUESTED', summary)
                      }
                    />
                  </motion.div>
                )}

                {activeTab === 'documents' && (
                  <motion.div
                    key="tab-documents"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <DocumentsReturnView
                      country={input.country}
                      onChangeCountry={handleChangeCountry}
                      aiConsent={aiConsent}
                      extractedItems={extractedItems}
                      onSetExtractedItems={(items) => {
                        setExtractedItems(items);
                        appendAudit(
                          'DOCUMENT_EXTRACTED',
                          `Extracted ${items.length} unverified observation(s) awaiting user review.`
                        );
                      }}
                      onVerifyExtractedItem={handleVerifyExtractedItem}
                      onRejectExtractedItem={handleRejectExtractedItem}
                      draftReturn={draftReturn}
                      onExportDraftReturn={handleExportDraftReturn}
                      auditEvents={auditEvents}
                    />
                  </motion.div>
                )}

                {activeTab === 'scenarios' && (
                  <motion.div
                    key="tab-scenarios"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <ScenariosView
                      scenarios={activeScenarios}
                      user={user}
                      authReady={authReady}
                      syncError={syncError}
                      onSignIn={handleSignIn}
                      onSignOut={handleSignOut}
                      onLoadScenario={handleLoadScenario}
                      onDeleteScenario={handleDeleteScenario}
                      onOpenSaveModal={() => setIsSaveModalOpen(true)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </main>

            <footer className="border-t border-[#C9B8A0] bg-[#DFD2BE]">
              <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs text-[#5A4B3E] sm:px-6 lg:px-8">
                <span>
                  TaxCalc is open-source software, not a licensed CPA, Chartered Accountant, or
                  regulated tax advisor.
                </span>
                <span>
                  {countryMeta.name} · {countryMeta.yearLabels[input.taxYear]} ·{' '}
                  {coverage.coverageLevel}
                </span>
              </div>
            </footer>

            <SaveScenarioModal
              isOpen={isSaveModalOpen}
              isCloudSignedIn={Boolean(user)}
              isSaving={isSavingScenario}
              input={input}
              result={result}
              onClose={() => setIsSaveModalOpen(false)}
              onSave={handleSaveScenario}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}

export default App;
