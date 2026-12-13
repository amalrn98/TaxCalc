export type CountryCode = 'US' | 'IN' | 'UK';

export type TaxYear = 2025 | 2026;

export type FilingStatus =
  | 'single'
  | 'married_jointly'
  | 'married_separately'
  | 'head_of_household';

export type DeductionType = 'standard' | 'itemized';

export type IndiaRegime = 'new' | 'old';

export type UkRegion = 'england_wales_ni' | 'scotland';

export type UkStudentLoanPlan = 'none' | 'plan1' | 'plan2' | 'plan4' | 'postgrad';

export type PayPeriod = 'annual' | 'monthly' | 'biweekly' | 'weekly';

export interface CountryMeta {
  code: CountryCode;
  name: string;
  shortName: string;
  currency: 'USD' | 'INR' | 'GBP';
  symbol: string;
  locale: string;
  yearLabels: Record<TaxYear, string>;
  incomePresets: number[];
  defaultGrossIncome: number;
}

export const COUNTRY_META: Record<CountryCode, CountryMeta> = {
  US: {
    code: 'US',
    name: 'United States',
    shortName: 'US (USD)',
    currency: 'USD',
    symbol: '$',
    locale: 'en-US',
    yearLabels: { 2025: '2025', 2026: '2026' },
    incomePresets: [65000, 95000, 150000, 250000],
    defaultGrossIncome: 95000,
  },
  IN: {
    code: 'IN',
    name: 'India',
    shortName: 'India (INR)',
    currency: 'INR',
    symbol: '₹',
    locale: 'en-IN',
    yearLabels: { 2025: 'FY 2025-26', 2026: 'FY 2026-27' },
    incomePresets: [1000000, 1800000, 3000000, 6000000],
    defaultGrossIncome: 1800000,
  },
  UK: {
    code: 'UK',
    name: 'United Kingdom',
    shortName: 'UK (GBP)',
    currency: 'GBP',
    symbol: '£',
    locale: 'en-GB',
    yearLabels: { 2025: '2025/26', 2026: '2026/27' },
    incomePresets: [40000, 65000, 110000, 160000],
    defaultGrossIncome: 65000,
  },
};

export interface TaxBracket {
  rate: number;
  min: number;
  max: number | null;
}

export interface BracketBreakdownRow {
  rate: number;
  min: number;
  max: number | null;
  taxableInBracket: number;
  taxOwed: number;
  isMarginal: boolean;
}

export interface PeriodBreakdown {
  period: PayPeriod;
  label: string;
  divisor: number;
  gross: number;
  preTaxSavings: number;
  incomeTax: number;
  payrollTax: number;
  otherTax: number;
  totalTax: number;
  netPay: number;
}

export interface IndiaRegimeComparison {
  newRegimeTax: number;
  oldRegimeTax: number;
  recommendedRegime: IndiaRegime;
  savingsAmount: number;
}

export interface UnifiedTaxInput {
  country: CountryCode;
  taxYear: TaxYear;
  grossIncome: number;
  isSelfEmployed: boolean;
  // US specific
  filingStatus: FilingStatus;
  preTaxRetirement: number;
  deductionType: DeductionType;
  itemizedDeductions: number;
  stateTaxRate: number;
  taxCredits: number;
  // India specific
  indiaRegime: IndiaRegime;
  indiaSection80C: number;
  indiaSection80D: number;
  indiaHraExemption: number;
  indiaOtherDeductions: number;
  // UK specific
  ukRegion: UkRegion;
  ukPension: number;
  ukStudentLoan: UkStudentLoanPlan;
}

export interface UnifiedTaxResult {
  country: CountryCode;
  taxYear: TaxYear;
  grossIncome: number;
  preTaxSavings: number;
  adjustedGrossIncome: number;
  appliedDeduction: number;
  standardDeduction: number;
  taxableIncome: number;
  // 3 primary tax buckets (labelled cleanly per country)
  primaryTaxLabel: string;
  primaryTax: number;
  primaryTaxBeforeCredits: number;
  creditsOrRebateApplied: number;
  secondaryTaxLabel: string;
  secondaryTaxSublabel: string;
  secondaryTax: number;
  tertiaryTaxLabel: string;
  tertiaryTaxSublabel: string;
  tertiaryTax: number;
  totalTax: number;
  netTakeHome: number;
  effectivePrimaryRate: number;
  effectiveTotalRate: number;
  marginalRate: number;
  scheduleSummaryLine: string;
  bracketBreakdown: BracketBreakdownRow[];
  periods: Record<PayPeriod, PeriodBreakdown>;
  indiaComparison?: IndiaRegimeComparison;
  ukPersonalAllowance?: number;
  audit: import('../domain/models').TaxCalculationAuditRecord;
}

export interface CapitalGainsInput {
  shortTermGain: number;
  longTermGain: number;
  rsuVestingValue: number;
}

export interface CapitalGainsResult {
  country: CountryCode;
  shortTermGain: number;
  longTermGain: number;
  rsuVestingValue: number;
  totalEquityProceeds: number;
  exemptionApplied: number;
  shortTermTax: number;
  longTermTax: number;
  surtaxOrCess: number;
  surtaxLabel: string;
  rsuIncomeTax: number;
  totalEquityTax: number;
  netEquityProceeds: number;
  effectiveEquityRate: number;
  notes: string[];
}

export interface QuarterlyInstallment {
  id: string;
  quarterLabel: string;
  dueDate: string;
  cumulativePercent: number;
  installmentAmount: number;
  notes: string;
}

export interface QuarterlyPlanInput {
  annualBusinessRevenue: number;
  businessExpenses: number;
  alreadyPaidTaxes: number;
  targetReservePercent: number;
}

export interface QuarterlyPlanResult {
  country: CountryCode;
  annualBusinessRevenue: number;
  businessExpenses: number;
  netBusinessProfit: number;
  estimatedAnnualTax: number;
  alreadyPaidTaxes: number;
  remainingTaxDue: number;
  recommendedMonthlyReserve: number;
  effectiveTaxOnProfit: number;
  installments: QuarterlyInstallment[];
}

export interface SavedScenario {
  id: string;
  name: string;
  createdAt: string;
  source: 'cloud' | 'local';
  input: UnifiedTaxInput;
}
