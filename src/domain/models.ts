import type { CountryCode, CurrencyCode, TaxYear } from '../utils/taxTypes';

export const CALCULATION_ENGINE_VERSION = '2.1.0-decimal';

export type CoverageLevel =
  | 'Verified Calculation & Optimisation'
  | 'Illustrative'
  | 'Experimental';

export type FactProvenance =
  | 'user-provided'
  | 'extracted'
  | 'verified'
  | 'calculated';

export type FinancialFactCategory =
  | 'employment_income'
  | 'self_employment_income'
  | 'capital_gain'
  | 'investment_income'
  | 'rental_income'
  | 'deduction'
  | 'expense'
  | 'asset'
  | 'withholding';

export interface LegalSource {
  id: string;
  jurisdiction: CountryCode;
  title: string;
  provision: string;
  authority: string;
  officialUrl: string;
  publicationDate: string;
  effectiveFrom: string;
  applicableTaxPeriods: string[];
  verificationStatus: 'verified' | 'illustrative';
}

export interface TaxRule {
  id: string;
  jurisdiction: CountryCode;
  version: string;
  sourceId: string;
  provision: string;
  summary: string;
  applicableTaxPeriods: TaxYear[];
  verificationStatus: 'verified' | 'illustrative';
}

export interface JurisdictionCoverageDeclaration {
  code: CountryCode;
  name: string;
  coverageLevel: CoverageLevel;
  supportedTaxPeriods: string[];
  taxpayerCategories: string[];
  supportedTaxTypes: string[];
  officialSources: LegalSource[];
  rules: TaxRule[];
  knownLimitations: string[];
  returnSchemaName: string;
  returnSchemaVersion: string;
}

export interface FinancialFact {
  id: string;
  category: FinancialFactCategory;
  label: string;
  amount: string; // Decimal string for exactness
  currency: CurrencyCode;
  taxPeriod: string;
  provenance: FactProvenance;
  sourceReference: string;
  confidence?: number; // 0..1 for extracted document facts
  recordedAt: string;
  verifiedAt?: string;
}

export interface TaxpayerProfile {
  id: string;
  displayLabel: string;
  primaryJurisdiction: CountryCode;
  taxYear: TaxYear;
  taxpayerCategory: 'salaried' | 'self_employed' | 'investor' | 'cross_border';
  ageBand: 'under_60' | 'senior_60_79' | 'super_senior_80_plus';
  facts: FinancialFact[];
}

export interface ResidencyInputFacts {
  taxYear: TaxYear;
  // India Section 6 physical presence facts
  indiaDaysCurrentYear: number;
  indiaDaysPrior4Years: number;
  indiaDaysPrior7Years: number;
  indiaResidentYearsInPrior10: number;
  indiaCitizenOrPioVisiting: boolean;
  indiaTotalIncomeExclForeignExceeds15L: boolean;
  // US IRS Substantial Presence Test facts
  usIsCitizenOrGreenCard: boolean;
  usDaysCurrentYear: number;
  usDaysPriorYear1: number;
  usDaysPriorYear2: number;
  usExemptDaysCurrentYear?: number;
  usExemptDaysPriorYear1?: number;
  usExemptDaysPriorYear2?: number;
  // UK HMRC Statutory Residence Test facts
  ukDaysCurrentYear: number;
  ukWasResidentInPrior3Years?: boolean;
  ukOnlyHomeInUk: boolean;
  ukWorksFullTimeInUk: boolean;
  ukTiesCount: number; // 0-5 ties
  // Canada CRA Section 250(1) facts
  caDaysCurrentYear: number;
  caHasResidentialTies: boolean;
  // Australia ATO ITAA 1936 s.6(1) facts
  auDaysCurrentYear: number;
  auDomicileInAustralia: boolean;
}

export interface JurisdictionResidencyResult {
  jurisdiction: CountryCode;
  statusCode: string;
  statusLabel: string;
  isTaxResident: boolean;
  statutoryTestName: string;
  sourceProvision: string;
  officialUrl: string;
  reasoningSteps: string[];
  scopeOfTaxation: string;
  limitations: string[];
}

export interface GlobalResidencyDetermination {
  evaluatedAt: string;
  engineVersion: string;
  factsSnapshot: ResidencyInputFacts;
  determinations: JurisdictionResidencyResult[];
  dualResidencyDetected: boolean;
  tieBreakerNotice: string | null;
}

export interface CalculationStepTrace {
  stepOrder: number;
  ruleId: string;
  label: string;
  formulaSummary: string;
  outputAmount: string; // Decimal string
}

export interface TaxCalculationAuditRecord {
  calculationId: string;
  calculatedAt: string;
  engineVersion: string;
  jurisdiction: CountryCode;
  taxPeriodLabel: string;
  coverageLevel: CoverageLevel;
  appliedRuleIds: string[];
  steps: CalculationStepTrace[];
  assumptions: string[];
  limitations: string[];
}

export type OptimisationActionType =
  | 'existing_arrangement'
  | 'additional_spending_or_lockin';

export interface LawfulOptimisationRecommendation {
  id: string;
  jurisdiction: CountryCode;
  title: string;
  actionType: OptimisationActionType;
  estimatedTaxSavings: number;
  requiredCashOutflow: number;
  netCashFlowImpactFirstYear: number;
  eligible: boolean;
  eligibilityReason: string;
  liquidityAndLockIn: string;
  risksAndConditions: string[];
  statutoryReference: string;
  ruleId: string;
}

export interface DocumentExtractionItem {
  id: string;
  documentName: string;
  documentType:
    | 'payslip'
    | 'form16'
    | 'w2'
    | 'p60'
    | 't4'
    | 'ato_income_statement'
    | 'broker_statement'
    | 'csv_import';
  pageOrLineRef: string;
  category: FinancialFactCategory;
  fieldLabel: string;
  extractedAmount: string; // Decimal string
  currency: CurrencyCode;
  confidence: number;
  status: 'extracted' | 'verified' | 'rejected';
  inconsistencyFlag?: string;
}

export interface AuditEvent {
  id: string;
  timestamp: string;
  eventType:
    | 'CALCULATION_EXECUTED'
    | 'RESIDENCY_EVALUATED'
    | 'FACT_VERIFIED'
    | 'DOCUMENT_EXTRACTED'
    | 'DOCUMENT_VERIFIED_TO_PROFILE'
    | 'AI_EXPLANATION_REQUESTED'
    | 'AI_CONSENT_UPDATED'
    | 'RETURN_DRAFT_EXPORTED';
  summary: string;
  jurisdiction?: CountryCode;
  metadata?: Record<string, string | number | boolean>;
}

export interface AiConsentSettings {
  externalAiEnabled: boolean;
  consentAcceptedAt: string | null;
}

export interface StructuredAiExplanation {
  provider: 'google-gemini' | 'deterministic-local';
  model: string;
  generatedAt: string;
  executiveSummary: string;
  keyDrivers: string[];
  assumptionChecks: string[];
  lawfulPlanningConsiderations: string[];
  nonAdvisoryNotice: string;
  redactionSummary: string;
}
