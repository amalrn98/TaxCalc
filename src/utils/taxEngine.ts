import Decimal from 'decimal.js';
import {
  CALCULATION_ENGINE_VERSION,
  type CalculationStepTrace,
  type TaxCalculationAuditRecord,
} from '../domain/models';
import { getJurisdictionCoverage } from '../jurisdictions/registry';
import {
  dec,
  decMax,
  decMin,
  decNonNegative,
  toMoney,
  toMoneyString,
  toRate,
} from './decimalMath';
import {
  calculateIndiaCapitalGains,
  calculateIndiaTaxes,
  INDIA_NEW_REGIME_SLABS,
  INDIA_OLD_REGIME_SLABS,
} from './indiaTaxEngine';
import {
  calculateUkCapitalGains,
  calculateUkTaxes,
  getUkBands,
} from './ukTaxEngine';
import {
  CA_PROVINCE_LABELS,
  calculateCanadaCapitalGains,
  calculateCanadaTaxes,
} from './canadaTaxEngine';
import {
  AU_STAGE3_BRACKETS,
  calculateAustraliaCapitalGains,
  calculateAustraliaTaxes,
} from './australiaTaxEngine';
import {
  COUNTRY_META,
  type BracketBreakdownRow,
  type CapitalGainsInput,
  type CapitalGainsResult,
  type CountryCode,
  type FilingStatus,
  type PayPeriod,
  type PeriodBreakdown,
  type QuarterlyInstallment,
  type QuarterlyPlanInput,
  type QuarterlyPlanResult,
  type TaxBracket,
  type TaxYear,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
  type UsStateCode,
} from './taxTypes';

export * from './taxTypes';
export {
  INDIA_NEW_REGIME_SLABS,
  INDIA_OLD_REGIME_SLABS,
  getUkBands,
  CA_PROVINCE_LABELS,
  AU_STAGE3_BRACKETS,
};

export interface TaxYearConfig {
  year: TaxYear;
  socialSecurityWageBase: number;
  standardDeduction: Record<FilingStatus, number>;
  additionalMedicareThreshold: Record<FilingStatus, number>;
  niitThreshold: Record<FilingStatus, number>;
  brackets: Record<FilingStatus, TaxBracket[]>;
  ltcgBrackets: Record<FilingStatus, TaxBracket[]>;
}

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
  single: 'Single',
  married_jointly: 'Married Filing Jointly',
  married_separately: 'Married Filing Separately',
  head_of_household: 'Head of Household',
};

export const PAY_PERIOD_META: Record<PayPeriod, { label: string; divisor: number }> = {
  annual: { label: 'Annual', divisor: 1 },
  monthly: { label: 'Monthly', divisor: 12 },
  biweekly: { label: 'Bi-weekly', divisor: 26 },
  weekly: { label: 'Weekly', divisor: 52 },
};

export const US_STATE_OPTIONS: Array<{
  code: UsStateCode;
  name: string;
  scheduleType: 'none' | 'progressive' | 'flat' | 'surtax' | 'custom';
  summary: string;
}> = [
  { code: 'CA', name: 'California (Progressive 1%–13.3%)', scheduleType: 'progressive', summary: 'CA FTB progressive' },
  { code: 'NY', name: 'New York (Progressive 4%–10.9%)', scheduleType: 'progressive', summary: 'NY DTF progressive' },
  { code: 'MA', name: 'Massachusetts (5% + 4% >$1M)', scheduleType: 'surtax', summary: 'MA 5% + Fair Share' },
  { code: 'IL', name: 'Illinois (Flat 4.95%)', scheduleType: 'flat', summary: 'IL flat 4.95%' },
  { code: 'PA', name: 'Pennsylvania (Flat 3.07%)', scheduleType: 'flat', summary: 'PA flat 3.07%' },
  { code: 'CO', name: 'Colorado (Flat 4.40%)', scheduleType: 'flat', summary: 'CO flat 4.40%' },
  { code: 'TX', name: 'Texas (0% State Income Tax)', scheduleType: 'none', summary: 'TX 0% statutory' },
  { code: 'FL', name: 'Florida (0% State Income Tax)', scheduleType: 'none', summary: 'FL 0% statutory' },
  { code: 'WA', name: 'Washington (0% Wage Tax)', scheduleType: 'none', summary: 'WA 0% wage tax' },
  { code: 'CUSTOM', name: 'Other State (Custom Flat Rate)', scheduleType: 'custom', summary: 'Custom rate' },
];

// Statutory California FTB Progressive Brackets (2025 Form 540 Schedules X, Y, Z incl. 1% MHST over $1M; 2026 uses 2025 baseline pending FTB indexing)
const CA_FTB_SINGLE_BRACKETS: TaxBracket[] = [
  { rate: 0.01, min: 0, max: 11079 },
  { rate: 0.02, min: 11079, max: 26264 },
  { rate: 0.04, min: 26264, max: 41452 },
  { rate: 0.06, min: 41452, max: 57542 },
  { rate: 0.08, min: 57542, max: 72724 },
  { rate: 0.093, min: 72724, max: 371479 },
  { rate: 0.103, min: 371479, max: 445771 },
  { rate: 0.113, min: 445771, max: 742953 },
  { rate: 0.123, min: 742953, max: 1000000 },
  { rate: 0.133, min: 1000000, max: null },
];

const CA_FTB_MFJ_BRACKETS: TaxBracket[] = [
  { rate: 0.01, min: 0, max: 22158 },
  { rate: 0.02, min: 22158, max: 52528 },
  { rate: 0.04, min: 52528, max: 82904 },
  { rate: 0.06, min: 82904, max: 115084 },
  { rate: 0.08, min: 115084, max: 145448 },
  { rate: 0.093, min: 145448, max: 742958 },
  { rate: 0.103, min: 742958, max: 891542 },
  { rate: 0.113, min: 891542, max: 1000000 },
  { rate: 0.123, min: 1000000, max: 1485906 },
  { rate: 0.133, min: 1485906, max: null },
];

const CA_FTB_HOH_BRACKETS: TaxBracket[] = [
  { rate: 0.01, min: 0, max: 22173 },
  { rate: 0.02, min: 22173, max: 52530 },
  { rate: 0.04, min: 52530, max: 67716 },
  { rate: 0.06, min: 67716, max: 83805 },
  { rate: 0.08, min: 83805, max: 98990 },
  { rate: 0.093, min: 98990, max: 505208 },
  { rate: 0.103, min: 505208, max: 606251 },
  { rate: 0.113, min: 606251, max: 1000000 },
  { rate: 0.123, min: 1000000, max: 1010417 },
  { rate: 0.133, min: 1010417, max: null },
];

// Statutory New York DTF Progressive Brackets (2025 Form IT-201-I Schedules; MFS uses Single schedule)
const NY_DTF_SINGLE_BRACKETS: TaxBracket[] = [
  { rate: 0.04, min: 0, max: 8500 },
  { rate: 0.045, min: 8500, max: 11700 },
  { rate: 0.0525, min: 11700, max: 13900 },
  { rate: 0.055, min: 13900, max: 80650 },
  { rate: 0.06, min: 80650, max: 215400 },
  { rate: 0.0685, min: 215400, max: 1077550 },
  { rate: 0.0965, min: 1077550, max: 5000000 },
  { rate: 0.103, min: 5000000, max: 25000000 },
  { rate: 0.109, min: 25000000, max: null },
];

const NY_DTF_MFJ_BRACKETS: TaxBracket[] = [
  { rate: 0.04, min: 0, max: 17150 },
  { rate: 0.045, min: 17150, max: 23600 },
  { rate: 0.0525, min: 23600, max: 27900 },
  { rate: 0.055, min: 27900, max: 161550 },
  { rate: 0.06, min: 161550, max: 323200 },
  { rate: 0.0685, min: 323200, max: 2155350 },
  { rate: 0.0965, min: 2155350, max: 5000000 },
  { rate: 0.103, min: 5000000, max: 25000000 },
  { rate: 0.109, min: 25000000, max: null },
];

const NY_DTF_HOH_BRACKETS: TaxBracket[] = [
  { rate: 0.04, min: 0, max: 12800 },
  { rate: 0.045, min: 12800, max: 17650 },
  { rate: 0.0525, min: 17650, max: 20900 },
  { rate: 0.055, min: 20900, max: 107650 },
  { rate: 0.06, min: 107650, max: 269300 },
  { rate: 0.0685, min: 269300, max: 1077550 },
  { rate: 0.0965, min: 1077550, max: 5000000 },
  { rate: 0.103, min: 5000000, max: 25000000 },
  { rate: 0.109, min: 25000000, max: null },
];

export const TAX_YEAR_CONFIGS: Record<TaxYear, TaxYearConfig> = {
  2025: {
    year: 2025,
    socialSecurityWageBase: 176100,
    // Enacted 2025 standard deductions per IRC §63(c)(7) as amended by P.L. 119-21 (OBBBA, July 4, 2025)
    standardDeduction: {
      single: 15750,
      married_jointly: 31500,
      married_separately: 15750,
      head_of_household: 23625,
    },
    additionalMedicareThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    niitThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    brackets: {
      single: [
        { rate: 0.1, min: 0, max: 11925 },
        { rate: 0.12, min: 11925, max: 48475 },
        { rate: 0.22, min: 48475, max: 103350 },
        { rate: 0.24, min: 103350, max: 197300 },
        { rate: 0.32, min: 197300, max: 250525 },
        { rate: 0.35, min: 250525, max: 626350 },
        { rate: 0.37, min: 626350, max: null },
      ],
      married_jointly: [
        { rate: 0.1, min: 0, max: 23850 },
        { rate: 0.12, min: 23850, max: 96950 },
        { rate: 0.22, min: 96950, max: 206700 },
        { rate: 0.24, min: 206700, max: 394600 },
        { rate: 0.32, min: 394600, max: 501050 },
        { rate: 0.35, min: 501050, max: 751600 },
        { rate: 0.37, min: 751600, max: null },
      ],
      married_separately: [
        { rate: 0.1, min: 0, max: 11925 },
        { rate: 0.12, min: 11925, max: 48475 },
        { rate: 0.22, min: 48475, max: 103350 },
        { rate: 0.24, min: 103350, max: 197300 },
        { rate: 0.32, min: 197300, max: 250525 },
        { rate: 0.35, min: 250525, max: 375800 },
        { rate: 0.37, min: 375800, max: null },
      ],
      head_of_household: [
        { rate: 0.1, min: 0, max: 17000 },
        { rate: 0.12, min: 17000, max: 64850 },
        { rate: 0.22, min: 64850, max: 103350 },
        { rate: 0.24, min: 103350, max: 197300 },
        { rate: 0.32, min: 197300, max: 250500 },
        { rate: 0.35, min: 250500, max: 626350 },
        { rate: 0.37, min: 626350, max: null },
      ],
    },
    ltcgBrackets: {
      single: [
        { rate: 0.0, min: 0, max: 48350 },
        { rate: 0.15, min: 48350, max: 533400 },
        { rate: 0.2, min: 533400, max: null },
      ],
      married_jointly: [
        { rate: 0.0, min: 0, max: 96700 },
        { rate: 0.15, min: 96700, max: 600050 },
        { rate: 0.2, min: 600050, max: null },
      ],
      married_separately: [
        { rate: 0.0, min: 0, max: 48350 },
        { rate: 0.15, min: 48350, max: 300000 },
        { rate: 0.2, min: 300000, max: null },
      ],
      head_of_household: [
        { rate: 0.0, min: 0, max: 64750 },
        { rate: 0.15, min: 64750, max: 566700 },
        { rate: 0.2, min: 566700, max: null },
      ],
    },
  },
  2026: {
    year: 2026,
    socialSecurityWageBase: 184500,
    standardDeduction: {
      single: 16100,
      married_jointly: 32200,
      married_separately: 16100,
      head_of_household: 24150,
    },
    additionalMedicareThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    niitThreshold: {
      single: 200000,
      married_jointly: 250000,
      married_separately: 125000,
      head_of_household: 200000,
    },
    brackets: {
      single: [
        { rate: 0.1, min: 0, max: 12400 },
        { rate: 0.12, min: 12400, max: 50400 },
        { rate: 0.22, min: 50400, max: 105700 },
        { rate: 0.24, min: 105700, max: 201775 },
        { rate: 0.32, min: 201775, max: 256225 },
        { rate: 0.35, min: 256225, max: 640600 },
        { rate: 0.37, min: 640600, max: null },
      ],
      married_jointly: [
        { rate: 0.1, min: 0, max: 24800 },
        { rate: 0.12, min: 24800, max: 100800 },
        { rate: 0.22, min: 100800, max: 211400 },
        { rate: 0.24, min: 211400, max: 403550 },
        { rate: 0.32, min: 403550, max: 512450 },
        { rate: 0.35, min: 512450, max: 768700 },
        { rate: 0.37, min: 768700, max: null },
      ],
      married_separately: [
        { rate: 0.1, min: 0, max: 12400 },
        { rate: 0.12, min: 12400, max: 50400 },
        { rate: 0.22, min: 50400, max: 105700 },
        { rate: 0.24, min: 105700, max: 201775 },
        { rate: 0.32, min: 201775, max: 256225 },
        { rate: 0.35, min: 256225, max: 384350 },
        { rate: 0.37, min: 384350, max: null },
      ],
      head_of_household: [
        { rate: 0.1, min: 0, max: 17700 },
        { rate: 0.12, min: 17700, max: 67450 },
        { rate: 0.22, min: 67450, max: 105700 },
        { rate: 0.24, min: 105700, max: 201750 },
        { rate: 0.32, min: 201750, max: 256200 },
        { rate: 0.35, min: 256200, max: 640600 },
        { rate: 0.37, min: 640600, max: null },
      ],
    },
    ltcgBrackets: {
      single: [
        { rate: 0.0, min: 0, max: 49450 },
        { rate: 0.15, min: 49450, max: 545500 },
        { rate: 0.2, min: 545500, max: null },
      ],
      married_jointly: [
        { rate: 0.0, min: 0, max: 98900 },
        { rate: 0.15, min: 98900, max: 613700 },
        { rate: 0.2, min: 613700, max: null },
      ],
      married_separately: [
        { rate: 0.0, min: 0, max: 49450 },
        { rate: 0.15, min: 49450, max: 306850 },
        { rate: 0.2, min: 306850, max: null },
      ],
      head_of_household: [
        { rate: 0.0, min: 0, max: 66200 },
        { rate: 0.15, min: 66200, max: 579600 },
        { rate: 0.2, min: 579600, max: null },
      ],
    },
  },
};

export const DEFAULT_UNIFIED_INPUT: UnifiedTaxInput = {
  country: 'IN',
  taxYear: 2025,
  grossIncome: 1800000,
  isSelfEmployed: false,
  filingStatus: 'single',
  preTaxRetirement: 6000,
  deductionType: 'standard',
  itemizedDeductions: 18500,
  usStateCode: 'CA',
  stateTaxRate: 5.0,
  taxCredits: 0,
  indiaRegime: 'new',
  indiaSection80C: 150000,
  indiaSection80D: 25000,
  indiaHraExemption: 180000,
  indiaOtherDeductions: 50000,
  ukRegion: 'england_wales_ni',
  ukPension: 4000,
  ukStudentLoan: 'none',
  caProvince: 'ON',
  caRrsp: 10000,
  caFhsa: 0,
  auSuperSacrifice: 5000,
  auHasPrivateHospitalCover: true,
  auHasHelpDebt: false,
};

export function createCountryPresetInput(
  country: CountryCode,
  current: UnifiedTaxInput
): UnifiedTaxInput {
  return {
    ...current,
    country,
    grossIncome: COUNTRY_META[country].defaultGrossIncome,
  };
}

function computeProgressiveTax(taxableIncome: Decimal, brackets: TaxBracket[]): Decimal {
  let total = dec(0);
  for (const bracket of brackets) {
    const minD = dec(bracket.min);
    const upperD = bracket.max === null ? taxableIncome : decMin(taxableIncome, dec(bracket.max));
    const inBracket = decMax(dec(0), upperD.minus(minD));
    total = total.plus(inBracket.times(dec(bracket.rate)));
  }
  return total;
}

function computeUsStateTax(
  stateCode: UsStateCode,
  filingStatus: FilingStatus,
  agi: Decimal,
  federalTaxable: Decimal,
  customRatePct: Decimal
): { stateTax: Decimal; sublabel: string; formula: string } {
  const isJoint = filingStatus === 'married_jointly';

  if (stateCode === 'TX' || stateCode === 'FL' || stateCode === 'WA') {
    return {
      stateTax: dec(0),
      sublabel: `${stateCode} · 0% statutory`,
      formula: `${stateCode} levies 0% state personal wage income tax`,
    };
  }

  if (stateCode === 'CA') {
    const caStdDed = dec(isJoint || filingStatus === 'head_of_household' ? 11412 : 5706);
    const caTaxable = decMax(dec(0), agi.minus(caStdDed));
    const brackets = isJoint
      ? CA_FTB_MFJ_BRACKETS
      : filingStatus === 'head_of_household'
        ? CA_FTB_HOH_BRACKETS
        : CA_FTB_SINGLE_BRACKETS;
    const tax = computeProgressiveTax(caTaxable, brackets);
    return {
      stateTax: tax,
      sublabel: 'CA FTB progressive',
      formula: `CA AGI (${toMoneyString(agi)}) - CA Std Ded (${toMoneyString(caStdDed)}) -> CA 2025 FTB Schedule ${isJoint ? 'Y' : filingStatus === 'head_of_household' ? 'Z' : 'X'}`,
    };
  }

  if (stateCode === 'NY') {
    const nyStdDed = dec(
      isJoint ? 16050 : filingStatus === 'head_of_household' ? 11200 : 8000
    );
    const nyTaxable = decMax(dec(0), agi.minus(nyStdDed));
    const brackets = isJoint
      ? NY_DTF_MFJ_BRACKETS
      : filingStatus === 'head_of_household'
        ? NY_DTF_HOH_BRACKETS
        : NY_DTF_SINGLE_BRACKETS;
    const tax = computeProgressiveTax(nyTaxable, brackets);
    return {
      stateTax: tax,
      sublabel: 'NY DTF progressive',
      formula: `NY AGI (${toMoneyString(agi)}) - NY Std Ded (${toMoneyString(nyStdDed)}) -> NY progressive brackets (${filingStatus === 'head_of_household' ? 'HOH' : isJoint ? 'MFJ' : 'Single/MFS'})`,
    };
  }

  if (stateCode === 'MA') {
    const maExemption = dec(isJoint ? 8800 : 4400);
    const maTaxable = decMax(dec(0), agi.minus(maExemption));
    const baseTax = maTaxable.times(dec('0.05'));
    const surtax = decMax(dec(0), maTaxable.minus(dec(1083150))).times(dec('0.04'));
    return {
      stateTax: baseTax.plus(surtax),
      sublabel: surtax.gt(0) ? 'MA 5% + 4% surtax' : 'MA statutory 5.0%',
      formula: `MA 5% on (${toMoneyString(maTaxable)})${surtax.gt(0) ? ` + 4% Fair Share Surtax (${toMoneyString(surtax)})` : ''}`,
    };
  }

  if (stateCode === 'IL') {
    const ilExemption = dec(isJoint ? 5550 : 2775);
    const ilTaxable = decMax(dec(0), agi.minus(ilExemption));
    return {
      stateTax: ilTaxable.times(dec('0.0495')),
      sublabel: 'IL statutory 4.95%',
      formula: `4.95% on IL base (${toMoneyString(ilTaxable)})`,
    };
  }

  if (stateCode === 'PA') {
    return {
      stateTax: agi.times(dec('0.0307')),
      sublabel: 'PA statutory 3.07%',
      formula: `3.07% on PA taxable income (${toMoneyString(agi)})`,
    };
  }

  if (stateCode === 'CO') {
    return {
      stateTax: federalTaxable.times(dec('0.044')),
      sublabel: 'CO statutory 4.40%',
      formula: `4.40% on federal taxable income (${toMoneyString(federalTaxable)})`,
    };
  }

  // CUSTOM flat fallback
  return {
    stateTax: federalTaxable.times(customRatePct.div(100)),
    sublabel: `${customRatePct.toFixed(2)}% custom rate`,
    formula: `${customRatePct.toFixed(2)}% custom flat rate on federal taxable income`,
  };
}

export function calculateUsTaxes(rawInput: UnifiedTaxInput): UnifiedTaxResult {
  const config = TAX_YEAR_CONFIGS[rawInput.taxYear] ?? TAX_YEAR_CONFIGS[2026];
  const grossIncome = decNonNegative(rawInput.grossIncome);
  const preTaxRetirement = decMin(decNonNegative(rawInput.preTaxRetirement), grossIncome);
  const stateTaxRate = decMin(decMax(decNonNegative(rawInput.stateTaxRate), dec(0)), dec(20));
  const stateCode: UsStateCode = rawInput.usStateCode ?? 'CUSTOM';
  const taxCredits = decNonNegative(rawInput.taxCredits);
  const standardDeduction = dec(config.standardDeduction[rawInput.filingStatus]);
  const itemizedDeductions = decNonNegative(rawInput.itemizedDeductions);

  const additionalMedicareThreshold = dec(config.additionalMedicareThreshold[rawInput.filingStatus]);
  const ssWageBase = dec(config.socialSecurityWageBase);

  let socialSecurityTax = dec(0);
  let medicareTax = dec(0);
  let additionalMedicareTax = dec(0);
  let seTaxDeduction = dec(0);

  if (rawInput.isSelfEmployed) {
    const seEarnings = grossIncome.times(dec('0.9235'));
    socialSecurityTax = decMin(seEarnings, ssWageBase).times(dec('0.124'));
    medicareTax = seEarnings.times(dec('0.029'));
    additionalMedicareTax = decMax(dec(0), seEarnings.minus(additionalMedicareThreshold)).times(
      dec('0.009')
    );
    seTaxDeduction = socialSecurityTax.plus(medicareTax).times(dec('0.5'));
  } else {
    socialSecurityTax = decMin(grossIncome, ssWageBase).times(dec('0.062'));
    medicareTax = grossIncome.times(dec('0.0145'));
    additionalMedicareTax = decMax(dec(0), grossIncome.minus(additionalMedicareThreshold)).times(
      dec('0.009')
    );
  }

  const ficaTax = socialSecurityTax.plus(medicareTax).plus(additionalMedicareTax);
  const adjustedGrossIncome = decMax(
    dec(0),
    grossIncome.minus(preTaxRetirement).minus(seTaxDeduction)
  );
  const appliedDeduction =
    rawInput.deductionType === 'itemized' ? itemizedDeductions : standardDeduction;
  const taxableIncome = decMax(dec(0), adjustedGrossIncome.minus(appliedDeduction));

  const brackets = config.brackets[rawInput.filingStatus];
  let federalTaxBeforeCredits = dec(0);
  let marginalRate = dec(0);

  const bracketBreakdown: BracketBreakdownRow[] = brackets.map((bracket) => {
    const minD = dec(bracket.min);
    const upperD = bracket.max === null ? taxableIncome : decMin(taxableIncome, dec(bracket.max));
    const taxableInBracket = decMax(dec(0), upperD.minus(minD));
    const taxOwed = taxableInBracket.times(dec(bracket.rate));
    federalTaxBeforeCredits = federalTaxBeforeCredits.plus(taxOwed);

    const isMarginal =
      taxableIncome.gt(0) &&
      taxableIncome.gt(minD) &&
      (bracket.max === null || taxableIncome.lte(bracket.max));

    if (isMarginal) marginalRate = dec(bracket.rate);

    return {
      rate: bracket.rate,
      min: bracket.min,
      max: bracket.max,
      taxableInBracket: toMoney(taxableInBracket),
      taxOwed: toMoney(taxOwed),
      isMarginal,
    };
  });

  const creditsApplied = decMin(federalTaxBeforeCredits, taxCredits);
  const federalTax = decMax(dec(0), federalTaxBeforeCredits.minus(creditsApplied));

  const stateCalc = computeUsStateTax(
    stateCode,
    rawInput.filingStatus,
    adjustedGrossIncome,
    taxableIncome,
    stateTaxRate
  );
  const stateTax = stateCalc.stateTax;

  const totalTax = federalTax.plus(ficaTax).plus(stateTax);
  const netTakeHome = decMax(dec(0), grossIncome.minus(preTaxRetirement).minus(totalTax));

  const effectiveFederalRate = grossIncome.gt(0)
    ? toRate(federalTax.div(grossIncome).times(100))
    : 0;
  const effectiveTotalRate = grossIncome.gt(0)
    ? toRate(totalTax.div(grossIncome).times(100))
    : 0;

  const periods = (Object.keys(PAY_PERIOD_META) as PayPeriod[]).reduce(
    (acc, periodKey) => {
      const { label, divisor } = PAY_PERIOD_META[periodKey];
      const divD = dec(divisor);
      acc[periodKey] = {
        period: periodKey,
        label,
        divisor,
        gross: toMoney(grossIncome.div(divD)),
        preTaxSavings: toMoney(preTaxRetirement.div(divD)),
        incomeTax: toMoney(federalTax.div(divD)),
        payrollTax: toMoney(ficaTax.div(divD)),
        otherTax: toMoney(stateTax.div(divD)),
        totalTax: toMoney(totalTax.div(divD)),
        netPay: toMoney(netTakeHome.div(divD)),
      };
      return acc;
    },
    {} as Record<PayPeriod, PeriodBreakdown>
  );

  const coverage = getJurisdictionCoverage('US');
  const steps: CalculationStepTrace[] = [
    {
      stepOrder: 1,
      ruleId: 'US-RULE-FED-BRACKETS-2026',
      label: 'Adjusted Gross Income & Federal Taxable Income',
      formulaSummary: `AGI (${toMoneyString(adjustedGrossIncome)}) - ${rawInput.deductionType === 'itemized' ? 'Itemized' : 'Standard'} Deduction (${toMoneyString(appliedDeduction)})`,
      outputAmount: toMoneyString(taxableIncome),
    },
    {
      stepOrder: 2,
      ruleId: 'US-RULE-FED-BRACKETS-2026',
      label: 'Federal Income Tax (Net of Credits)',
      formulaSummary: `Progressive Tax (${toMoneyString(federalTaxBeforeCredits)}) - Credits (${toMoneyString(creditsApplied)})`,
      outputAmount: toMoneyString(federalTax),
    },
    {
      stepOrder: 3,
      ruleId: 'US-RULE-FICA-2026',
      label: rawInput.isSelfEmployed ? 'Self-Employment Tax' : 'FICA Tax',
      formulaSummary: `SS (${toMoneyString(socialSecurityTax)}) + Medicare (${toMoneyString(medicareTax)}) + Addl Medicare (${toMoneyString(additionalMedicareTax)})`,
      outputAmount: toMoneyString(ficaTax),
    },
    {
      stepOrder: 4,
      ruleId: 'US-RULE-STATE-PROGRESSIVE-2026',
      label: `State Income Tax (${stateCode})`,
      formulaSummary: stateCalc.formula,
      outputAmount: toMoneyString(stateTax),
    },
  ];

  const audit: TaxCalculationAuditRecord = {
    calculationId: `calc-us-${rawInput.taxYear}-${stateCode}-${rawInput.filingStatus}-${toMoneyString(grossIncome)}`,
    calculatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    jurisdiction: 'US',
    taxPeriodLabel: `${rawInput.taxYear} Federal + ${stateCode}`,
    coverageLevel: coverage.coverageLevel,
    appliedRuleIds: [
      'US-RULE-FED-BRACKETS-2026',
      'US-RULE-FICA-2026',
      'US-RULE-STATE-PROGRESSIVE-2026',
    ],
    steps,
    assumptions: [
      `Verified ${rawInput.taxYear} IRS statutory federal schedule (${FILING_STATUS_LABELS[rawInput.filingStatus]}).`,
      `State schedule: ${stateCalc.sublabel} (${stateCalc.formula}).`,
      'Decimal arithmetic (28-digit precision, ROUND_HALF_UP) used for all monetary steps.',
    ],
    limitations: coverage.knownLimitations,
  };

  return {
    country: 'US',
    taxYear: rawInput.taxYear,
    grossIncome: toMoney(grossIncome),
    preTaxSavings: toMoney(preTaxRetirement),
    adjustedGrossIncome: toMoney(adjustedGrossIncome),
    appliedDeduction: toMoney(appliedDeduction),
    standardDeduction: toMoney(standardDeduction),
    taxableIncome: toMoney(taxableIncome),
    primaryTaxLabel: 'Federal Income Tax',
    primaryTax: toMoney(federalTax),
    primaryTaxBeforeCredits: toMoney(federalTaxBeforeCredits),
    creditsOrRebateApplied: toMoney(creditsApplied),
    secondaryTaxLabel: rawInput.isSelfEmployed ? 'Self-Employment Tax' : 'FICA Tax',
    secondaryTaxSublabel: 'SS & Medicare',
    secondaryTax: toMoney(ficaTax),
    tertiaryTaxLabel: 'State Income Tax',
    tertiaryTaxSublabel: stateCalc.sublabel,
    tertiaryTax: toMoney(stateTax),
    totalTax: toMoney(totalTax),
    netTakeHome: toMoney(netTakeHome),
    effectivePrimaryRate: effectiveFederalRate,
    effectiveTotalRate,
    marginalRate: toRate(marginalRate.times(100)),
    scheduleSummaryLine: `${rawInput.taxYear} US Federal · ${stateCalc.sublabel} · ${FILING_STATUS_LABELS[rawInput.filingStatus]} · ${rawInput.deductionType === 'itemized' ? 'Itemized' : 'Standard'} ($${Math.round(toMoney(appliedDeduction)).toLocaleString('en-US')})`,
    bracketBreakdown,
    periods,
    audit,
  };
}

export function calculateUnifiedTaxes(input: UnifiedTaxInput): UnifiedTaxResult {
  if (input.country === 'IN') return calculateIndiaTaxes(input);
  if (input.country === 'UK') return calculateUkTaxes(input);
  if (input.country === 'CA') return calculateCanadaTaxes(input);
  if (input.country === 'AU') return calculateAustraliaTaxes(input);
  return calculateUsTaxes(input);
}

export function calculateCapitalGains(
  cgInput: CapitalGainsInput,
  baseInput: UnifiedTaxInput,
  ordinaryResult: UnifiedTaxResult
): CapitalGainsResult {
  if (baseInput.country === 'IN') {
    return calculateIndiaCapitalGains(cgInput, ordinaryResult);
  }
  if (baseInput.country === 'UK') {
    return calculateUkCapitalGains(cgInput, ordinaryResult);
  }
  if (baseInput.country === 'CA') {
    return calculateCanadaCapitalGains(cgInput, baseInput, ordinaryResult);
  }
  if (baseInput.country === 'AU') {
    return calculateAustraliaCapitalGains(cgInput, ordinaryResult);
  }

  // US Capital Gains & RSU Vesting (Decimal-exact)
  const config = TAX_YEAR_CONFIGS[baseInput.taxYear] ?? TAX_YEAR_CONFIGS[2026];
  const stcg = decNonNegative(cgInput.shortTermGain);
  const ltcg = decNonNegative(cgInput.longTermGain);
  const rsu = decNonNegative(cgInput.rsuVestingValue);

  const ordBrackets = config.brackets[baseInput.filingStatus];
  const baseTaxable = dec(ordinaryResult.taxableIncome);

  const taxBeforeRsu = computeProgressiveTax(baseTaxable, ordBrackets);
  const taxAfterRsu = computeProgressiveTax(baseTaxable.plus(rsu), ordBrackets);
  const rsuIncomeTax = decMax(dec(0), taxAfterRsu.minus(taxBeforeRsu));

  const taxAfterStcg = computeProgressiveTax(baseTaxable.plus(rsu).plus(stcg), ordBrackets);
  const shortTermTax = decMax(dec(0), taxAfterStcg.minus(taxAfterRsu));

  const ltcgStackBase = baseTaxable.plus(rsu).plus(stcg);
  const ltcgBrackets = config.ltcgBrackets[baseInput.filingStatus];
  const longTermTax = decMax(
    dec(0),
    computeProgressiveTax(ltcgStackBase.plus(ltcg), ltcgBrackets).minus(
      computeProgressiveTax(ltcgStackBase, ltcgBrackets)
    )
  );

  const niitThreshold = dec(config.niitThreshold[baseInput.filingStatus]);
  const totalMagi = dec(ordinaryResult.adjustedGrossIncome).plus(rsu).plus(stcg).plus(ltcg);
  const niitBase = decMin(stcg.plus(ltcg), decMax(dec(0), totalMagi.minus(niitThreshold)));
  const niitTax = niitBase.times(dec('0.038'));

  const totalEquityTax = rsuIncomeTax.plus(shortTermTax).plus(longTermTax).plus(niitTax);
  const totalEquityProceeds = stcg.plus(ltcg).plus(rsu);
  const netEquityProceeds = decMax(dec(0), totalEquityProceeds.minus(totalEquityTax));
  const effectiveEquityRate = totalEquityProceeds.gt(0)
    ? toRate(totalEquityTax.div(totalEquityProceeds).times(100))
    : 0;

  return {
    country: 'US',
    shortTermGain: toMoney(stcg),
    longTermGain: toMoney(ltcg),
    rsuVestingValue: toMoney(rsu),
    totalEquityProceeds: toMoney(totalEquityProceeds),
    exemptionApplied: 0,
    shortTermTax: toMoney(shortTermTax),
    longTermTax: toMoney(longTermTax),
    surtaxOrCess: toMoney(niitTax),
    surtaxLabel: '3.8% NIIT Surtax',
    rsuIncomeTax: toMoney(rsuIncomeTax),
    totalEquityTax: toMoney(totalEquityTax),
    netEquityProceeds: toMoney(netEquityProceeds),
    effectiveEquityRate,
    notes: [
      'Short-term capital gains (held <= 1 year) and RSU vests are stacked on top of your ordinary taxable income.',
      'Long-term capital gains (held > 1 year) are taxed at preferential 0%, 15%, or 20% federal rates.',
      `3.8% Net Investment Income Tax applies to investment gains once MAGI exceeds $${config.niitThreshold[baseInput.filingStatus].toLocaleString('en-US')}.`,
    ],
  };
}

export function calculateQuarterlyPlan(
  qInput: QuarterlyPlanInput,
  baseInput: UnifiedTaxInput
): QuarterlyPlanResult {
  const revenue = decNonNegative(qInput.annualBusinessRevenue);
  const expenses = decMin(decNonNegative(qInput.businessExpenses), revenue);
  const netProfit = decMax(dec(0), revenue.minus(expenses));
  const alreadyPaid = decNonNegative(qInput.alreadyPaidTaxes);

  const seResult = calculateUnifiedTaxes({
    ...baseInput,
    grossIncome: toMoney(netProfit),
    isSelfEmployed: true,
  });

  const estimatedAnnualTax = dec(seResult.totalTax);
  const remainingTaxDue = decMax(dec(0), estimatedAnnualTax.minus(alreadyPaid));
  const effectiveTaxOnProfit = netProfit.gt(0)
    ? toRate(estimatedAnnualTax.div(netProfit).times(100))
    : 0;

  const targetRate = decMax(
    dec(effectiveTaxOnProfit),
    decNonNegative(qInput.targetReservePercent)
  );
  const recommendedMonthlyReserve = netProfit.times(targetRate.div(100)).div(12);

  let installments: QuarterlyInstallment[] = [];
  const y = baseInput.taxYear;

  if (baseInput.country === 'US') {
    const perQuarter = toMoney(remainingTaxDue.div(4));
    installments = [
      {
        id: 'q1',
        quarterLabel: 'Q1 Payment',
        dueDate: `April 15, ${y}`,
        cumulativePercent: 25,
        installmentAmount: perQuarter,
        notes: 'IRS Form 1040-ES (Jan 1 – Mar 31 income)',
      },
      {
        id: 'q2',
        quarterLabel: 'Q2 Payment',
        dueDate: `June 15, ${y}`,
        cumulativePercent: 50,
        installmentAmount: perQuarter,
        notes: 'IRS Form 1040-ES (Apr 1 – May 31 income)',
      },
      {
        id: 'q3',
        quarterLabel: 'Q3 Payment',
        dueDate: `September 15, ${y}`,
        cumulativePercent: 75,
        installmentAmount: perQuarter,
        notes: 'IRS Form 1040-ES (Jun 1 – Aug 31 income)',
      },
      {
        id: 'q4',
        quarterLabel: 'Q4 Payment',
        dueDate: `January 15, ${y + 1}`,
        cumulativePercent: 100,
        installmentAmount: perQuarter,
        notes: 'IRS Form 1040-ES (Sep 1 – Dec 31 income)',
      },
    ];
  } else if (baseInput.country === 'IN') {
    const q1 = toMoney(remainingTaxDue.times(dec('0.15')));
    const q2 = toMoney(remainingTaxDue.times(dec('0.30')));
    const q3 = toMoney(remainingTaxDue.times(dec('0.30')));
    const q4 = toMoney(remainingTaxDue.times(dec('0.25')));
    installments = [
      {
        id: 'in-q1',
        quarterLabel: '1st Installment (15%)',
        dueDate: `June 15, ${y}`,
        cumulativePercent: 15,
        installmentAmount: q1,
        notes: 'At least 15% of total annual advance tax u/s 211',
      },
      {
        id: 'in-q2',
        quarterLabel: '2nd Installment (+30%)',
        dueDate: `September 15, ${y}`,
        cumulativePercent: 45,
        installmentAmount: q2,
        notes: 'Cumulative 45% of annual advance tax due',
      },
      {
        id: 'in-q3',
        quarterLabel: '3rd Installment (+30%)',
        dueDate: `December 15, ${y}`,
        cumulativePercent: 75,
        installmentAmount: q3,
        notes: 'Cumulative 75% of annual advance tax due',
      },
      {
        id: 'in-q4',
        quarterLabel: '4th Installment (+25%)',
        dueDate: `March 15, ${y + 1}`,
        cumulativePercent: 100,
        installmentAmount: q4,
        notes: '100% balance of advance tax before financial year end',
      },
    ];
  } else if (baseInput.country === 'CA') {
    const perQuarter = toMoney(remainingTaxDue.div(4));
    installments = [
      {
        id: 'ca-q1',
        quarterLabel: 'Q1 CRA Installment',
        dueDate: `March 15, ${y}`,
        cumulativePercent: 25,
        installmentAmount: perQuarter,
        notes: 'CRA quarterly installment (required if net tax > C$3,000)',
      },
      {
        id: 'ca-q2',
        quarterLabel: 'Q2 CRA Installment',
        dueDate: `June 15, ${y}`,
        cumulativePercent: 50,
        installmentAmount: perQuarter,
        notes: 'CRA quarterly installment (T1 self-employed filing deadline)',
      },
      {
        id: 'ca-q3',
        quarterLabel: 'Q3 CRA Installment',
        dueDate: `September 15, ${y}`,
        cumulativePercent: 75,
        installmentAmount: perQuarter,
        notes: 'CRA third quarterly installment',
      },
      {
        id: 'ca-q4',
        quarterLabel: 'Q4 CRA Installment',
        dueDate: `December 15, ${y}`,
        cumulativePercent: 100,
        installmentAmount: perQuarter,
        notes: 'CRA final quarterly installment for tax year',
      },
    ];
  } else if (baseInput.country === 'AU') {
    const perQuarter = toMoney(remainingTaxDue.div(4));
    installments = [
      {
        id: 'au-q1',
        quarterLabel: 'Q1 PAYG Installment (Jul–Sep)',
        dueDate: `October 28, ${y}`,
        cumulativePercent: 25,
        installmentAmount: perQuarter,
        notes: 'ATO BAS / PAYG Installment Activity Statement Q1',
      },
      {
        id: 'au-q2',
        quarterLabel: 'Q2 PAYG Installment (Oct–Dec)',
        dueDate: `February 28, ${y + 1}`,
        cumulativePercent: 50,
        installmentAmount: perQuarter,
        notes: 'ATO BAS / PAYG Installment Activity Statement Q2',
      },
      {
        id: 'au-q3',
        quarterLabel: 'Q3 PAYG Installment (Jan–Mar)',
        dueDate: `April 28, ${y + 1}`,
        cumulativePercent: 75,
        installmentAmount: perQuarter,
        notes: 'ATO BAS / PAYG Installment Activity Statement Q3',
      },
      {
        id: 'au-q4',
        quarterLabel: 'Q4 PAYG Installment (Apr–Jun)',
        dueDate: `July 28, ${y + 1}`,
        cumulativePercent: 100,
        installmentAmount: perQuarter,
        notes: 'ATO BAS / PAYG Installment Activity Statement Q4',
      },
    ];
  } else {
    const half = toMoney(remainingTaxDue.div(2));
    installments = [
      {
        id: 'uk-p1',
        quarterLabel: '1st Payment on Account (50%)',
        dueDate: `January 31, ${y + 1}`,
        cumulativePercent: 50,
        installmentAmount: half,
        notes: 'HMRC Self Assessment — first half toward current tax year',
      },
      {
        id: 'uk-p2',
        quarterLabel: '2nd Payment on Account (50%)',
        dueDate: `July 31, ${y + 1}`,
        cumulativePercent: 100,
        installmentAmount: half,
        notes: 'HMRC Self Assessment — second half toward current tax year',
      },
    ];
  }

  return {
    country: baseInput.country,
    annualBusinessRevenue: toMoney(revenue),
    businessExpenses: toMoney(expenses),
    netBusinessProfit: toMoney(netProfit),
    estimatedAnnualTax: toMoney(estimatedAnnualTax),
    alreadyPaidTaxes: toMoney(alreadyPaid),
    remainingTaxDue: toMoney(remainingTaxDue),
    recommendedMonthlyReserve: toMoney(recommendedMonthlyReserve),
    effectiveTaxOnProfit,
    installments,
  };
}

export function buildCsvSummary(
  input: UnifiedTaxInput,
  result: UnifiedTaxResult
): string {
  const meta = COUNTRY_META[input.country];
  const rows: Array<[string, string]> = [
    ['Engine Version', result.audit.engineVersion],
    ['Coverage Level', result.audit.coverageLevel],
    ['Jurisdiction', `${meta.name} (${meta.currency})`],
    ['Tax Year', meta.yearLabels[input.taxYear]],
    ['Employment Type', input.isSelfEmployed ? 'Self-Employed' : 'Salaried / Employee'],
    ['Gross Annual Income', result.grossIncome.toFixed(2)],
    ['Pre-Tax Retirement / Pension', result.preTaxSavings.toFixed(2)],
    ['Applied Deductions / Allowance', result.appliedDeduction.toFixed(2)],
    ['Taxable Income', result.taxableIncome.toFixed(2)],
    [result.primaryTaxLabel, result.primaryTax.toFixed(2)],
    [result.secondaryTaxLabel, result.secondaryTax.toFixed(2)],
    [result.tertiaryTaxLabel, result.tertiaryTax.toFixed(2)],
    ['Total Estimated Tax', result.totalTax.toFixed(2)],
    ['Net Annual Take-Home', result.netTakeHome.toFixed(2)],
    ['Monthly Take-Home', result.periods.monthly.netPay.toFixed(2)],
    ['Effective Total Tax Rate (%)', result.effectiveTotalRate.toFixed(2)],
    ['Marginal Tax Rate (%)', result.marginalRate.toFixed(1)],
    ['Applied Rule IDs', result.audit.appliedRuleIds.join('; ')],
  ];

  const header = 'Line Item,Amount';
  const body = rows
    .map(([k, v]) => `"${k.replaceAll('"', '""')}","${v.replaceAll('"', '""')}"`)
    .join('\n');
  return `${header}\n${body}\n`;
}
