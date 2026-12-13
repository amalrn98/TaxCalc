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
  COUNTRY_META,
  type BracketBreakdownRow,
  type CapitalGainsInput,
  type CapitalGainsResult,
  type IndiaAgeBand,
  type IndiaRegime,
  type PayPeriod,
  type PeriodBreakdown,
  type TaxBracket,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from './taxTypes';

// India FY 2025-26 & FY 2026-27 New Tax Regime (u/s 115BAC(1A), Finance Act 2025 slabs — uniform across age bands)
export const INDIA_NEW_REGIME_SLABS: TaxBracket[] = [
  { rate: 0.0, min: 0, max: 400000 },
  { rate: 0.05, min: 400000, max: 800000 },
  { rate: 0.1, min: 800000, max: 1200000 },
  { rate: 0.15, min: 1200000, max: 1600000 },
  { rate: 0.2, min: 1600000, max: 2000000 },
  { rate: 0.25, min: 2000000, max: 2400000 },
  { rate: 0.3, min: 2400000, max: null },
];

// India Old Tax Regime slabs (Individuals below 60 years)
export const INDIA_OLD_REGIME_SLABS: TaxBracket[] = [
  { rate: 0.0, min: 0, max: 250000 },
  { rate: 0.05, min: 250000, max: 500000 },
  { rate: 0.2, min: 500000, max: 1000000 },
  { rate: 0.3, min: 1000000, max: null },
];

// India Old Tax Regime slabs (Resident Senior Citizens aged 60–79)
export const INDIA_OLD_REGIME_SENIOR_SLABS: TaxBracket[] = [
  { rate: 0.0, min: 0, max: 300000 },
  { rate: 0.05, min: 300000, max: 500000 },
  { rate: 0.2, min: 500000, max: 1000000 },
  { rate: 0.3, min: 1000000, max: null },
];

// India Old Tax Regime slabs (Resident Super Senior Citizens aged 80+)
export const INDIA_OLD_REGIME_SUPER_SENIOR_SLABS: TaxBracket[] = [
  { rate: 0.0, min: 0, max: 500000 },
  { rate: 0.2, min: 500000, max: 1000000 },
  { rate: 0.3, min: 1000000, max: null },
];

export function getIndiaOldRegimeSlabs(ageBand: IndiaAgeBand = 'under_60'): TaxBracket[] {
  if (ageBand === 'super_senior_80_plus') return INDIA_OLD_REGIME_SUPER_SENIOR_SLABS;
  if (ageBand === 'senior_60_79') return INDIA_OLD_REGIME_SENIOR_SLABS;
  return INDIA_OLD_REGIME_SLABS;
}

const INDIA_AGE_BAND_LABELS: Record<IndiaAgeBand, string> = {
  under_60: 'under age 60',
  senior_60_79: 'Senior Citizen (60–79)',
  super_senior_80_plus: 'Super Senior Citizen (80+)',
};

const PAY_PERIOD_DIVISORS: Record<PayPeriod, { label: string; divisor: number }> = {
  annual: { label: 'Annual', divisor: 1 },
  monthly: { label: 'Monthly', divisor: 12 },
  biweekly: { label: 'Bi-weekly', divisor: 26 },
  weekly: { label: 'Weekly', divisor: 52 },
};

function computeProgressiveSlabs(income: Decimal, slabs: TaxBracket[]): Decimal {
  let total = dec(0);
  for (const slab of slabs) {
    const minD = dec(slab.min);
    const upperD = slab.max === null ? income : decMin(income, dec(slab.max));
    const inBracket = decMax(dec(0), upperD.minus(minD));
    total = total.plus(inBracket.times(dec(slab.rate)));
  }
  return total;
}

interface SurchargeComputation {
  surchargeRate: Decimal;
  rawSurcharge: Decimal;
  marginalRelief: Decimal;
  surcharge: Decimal;
}

/**
 * Computes statutory India surcharge with Finance Act Marginal Relief across ₹50L, ₹1Cr, ₹2Cr, and ₹5Cr cliffs.
 * Ensures the increase in (tax + surcharge) above a surcharge threshold never exceeds the income exceeding that threshold.
 */
function computeSurchargeWithMarginalRelief(
  taxableIncome: Decimal,
  taxAfterRebate: Decimal,
  slabs: TaxBracket[],
  regime: IndiaRegime
): SurchargeComputation {
  let surchargeRate = dec(0);
  let threshold: Decimal | null = null;
  let priorRate = dec(0);

  if (taxableIncome.gt(50000000)) {
    if (regime === 'new') {
      // New Regime caps surcharge at 25% above ₹2Cr (no new cliff at ₹5Cr)
      surchargeRate = dec('0.25');
      threshold = dec(20000000);
      priorRate = dec('0.15');
    } else {
      surchargeRate = dec('0.37');
      threshold = dec(50000000);
      priorRate = dec('0.25');
    }
  } else if (taxableIncome.gt(20000000)) {
    surchargeRate = dec('0.25');
    threshold = dec(20000000);
    priorRate = dec('0.15');
  } else if (taxableIncome.gt(10000000)) {
    surchargeRate = dec('0.15');
    threshold = dec(10000000);
    priorRate = dec('0.10');
  } else if (taxableIncome.gt(5000000)) {
    surchargeRate = dec('0.10');
    threshold = dec(5000000);
    priorRate = dec(0);
  }

  const rawSurcharge = taxAfterRebate.times(surchargeRate);
  if (!threshold || surchargeRate.eq(0)) {
    return {
      surchargeRate,
      rawSurcharge,
      marginalRelief: dec(0),
      surcharge: rawSurcharge,
    };
  }

  const taxAtThreshold = computeProgressiveSlabs(threshold, slabs);
  const taxPlusSurchargeAtThreshold = taxAtThreshold.times(dec(1).plus(priorRate));
  const excessIncome = taxableIncome.minus(threshold);
  const maxAllowedTaxPlusSurcharge = taxPlusSurchargeAtThreshold.plus(excessIncome);
  const rawTotalTaxPlusSurcharge = taxAfterRebate.plus(rawSurcharge);

  const marginalRelief = decMax(dec(0), rawTotalTaxPlusSurcharge.minus(maxAllowedTaxPlusSurcharge));
  const surcharge = decMax(dec(0), rawSurcharge.minus(marginalRelief));

  return {
    surchargeRate,
    rawSurcharge,
    marginalRelief,
    surcharge,
  };
}

function computeRegimeCore(input: UnifiedTaxInput, regime: IndiaRegime) {
  const gross = decNonNegative(input.grossIncome);
  const ageBand: IndiaAgeBand = input.indiaAgeBand ?? 'under_60';
  const stdDeduction = input.isSelfEmployed
    ? dec(0)
    : regime === 'new'
      ? dec(75000)
      : dec(50000);

  let totalDeductions = stdDeduction;
  if (regime === 'old') {
    const sec80C = decMin(decNonNegative(input.indiaSection80C), dec(150000));
    // The current input is a single taxpayer/family amount. Parent-specific eligibility
    // and senior-parent limits are not collected, so apply only the taxpayer/family ceiling.
    // Parent deductions must not be inferred from the taxpayer's age.
    const sec80DCap = ageBand === 'under_60' ? dec(25000) : dec(50000);
    const sec80D = decMin(decNonNegative(input.indiaSection80D), sec80DCap);
    // Section 10(13A) HRA exemption is statutorily restricted to salaried employees receiving HRA
    const hra = input.isSelfEmployed ? dec(0) : decNonNegative(input.indiaHraExemption);
    const other = decNonNegative(input.indiaOtherDeductions);
    totalDeductions = totalDeductions.plus(sec80C).plus(sec80D).plus(hra).plus(other);
  }

  const appliedDeduction = decMin(gross, totalDeductions);
  const taxableIncome = decMax(dec(0), gross.minus(appliedDeduction));

  const slabs = regime === 'new' ? INDIA_NEW_REGIME_SLABS : getIndiaOldRegimeSlabs(ageBand);
  let slabTaxBeforeRebate = dec(0);
  let marginalRate = dec(0);

  const bracketBreakdown: BracketBreakdownRow[] = slabs.map((slab) => {
    const minD = dec(slab.min);
    const upperD = slab.max === null ? taxableIncome : decMin(taxableIncome, dec(slab.max));
    const taxableInBracket = decMax(dec(0), upperD.minus(minD));
    const taxOwed = taxableInBracket.times(dec(slab.rate));
    slabTaxBeforeRebate = slabTaxBeforeRebate.plus(taxOwed);

    const isMarginal =
      taxableIncome.gt(0) &&
      taxableIncome.gt(minD) &&
      (slab.max === null || taxableIncome.lte(slab.max));

    if (isMarginal) marginalRate = dec(slab.rate);

    return {
      rate: slab.rate,
      min: slab.min,
      max: slab.max,
      taxableInBracket: toMoney(taxableInBracket),
      taxOwed: toMoney(taxOwed),
      isMarginal,
    };
  });

  // Section 87A Rebate & Marginal Relief (Decimal-exact)
  let rebate87A = dec(0);
  if (regime === 'new') {
    if (taxableIncome.lte(1200000)) {
      rebate87A = slabTaxBeforeRebate;
    } else {
      const excessOver12L = taxableIncome.minus(1200000);
      if (slabTaxBeforeRebate.gt(excessOver12L)) {
        rebate87A = slabTaxBeforeRebate.minus(excessOver12L);
      }
    }
  } else if (taxableIncome.lte(500000)) {
    rebate87A = decMin(slabTaxBeforeRebate, dec(12500));
  }

  const incomeTaxAfterRebate = decMax(dec(0), slabTaxBeforeRebate.minus(rebate87A));
  const surchargeInfo = computeSurchargeWithMarginalRelief(
    taxableIncome,
    incomeTaxAfterRebate,
    slabs,
    regime
  );
  const surchargeRate = surchargeInfo.surchargeRate;
  const surcharge = surchargeInfo.surcharge;
  const surchargeMarginalRelief = surchargeInfo.marginalRelief;
  const cess = incomeTaxAfterRebate.plus(surcharge).times(dec('0.04'));
  const totalTax = incomeTaxAfterRebate.plus(surcharge).plus(cess);

  return {
    gross,
    ageBand,
    stdDeduction,
    appliedDeduction,
    taxableIncome,
    slabTaxBeforeRebate,
    rebate87A,
    incomeTaxAfterRebate,
    surchargeRate,
    surchargeMarginalRelief,
    surcharge,
    cess,
    totalTax,
    marginalRatePercent: toRate(marginalRate.times(100)),
    bracketBreakdown,
  };
}

export function calculateIndiaTaxes(input: UnifiedTaxInput): UnifiedTaxResult {
  const activeRegime = input.indiaRegime;
  const newCore = computeRegimeCore(input, 'new');
  const oldCore = computeRegimeCore(input, 'old');
  const chosen = activeRegime === 'new' ? newCore : oldCore;

  const recommendedRegime: IndiaRegime = newCore.totalTax.lte(oldCore.totalTax) ? 'new' : 'old';
  const savingsAmount = newCore.totalTax.minus(oldCore.totalTax).abs();

  const netTakeHome = decMax(dec(0), chosen.gross.minus(chosen.totalTax));
  const effectivePrimaryRate = chosen.gross.gt(0)
    ? toRate(chosen.incomeTaxAfterRebate.div(chosen.gross).times(100))
    : 0;
  const effectiveTotalRate = chosen.gross.gt(0)
    ? toRate(chosen.totalTax.div(chosen.gross).times(100))
    : 0;

  const periods = (Object.keys(PAY_PERIOD_DIVISORS) as PayPeriod[]).reduce(
    (acc, key) => {
      const { label, divisor } = PAY_PERIOD_DIVISORS[key];
      const divD = dec(divisor);
      acc[key] = {
        period: key,
        label,
        divisor,
        gross: toMoney(chosen.gross.div(divD)),
        preTaxSavings: 0,
        incomeTax: toMoney(chosen.incomeTaxAfterRebate.div(divD)),
        payrollTax: toMoney(chosen.cess.div(divD)),
        otherTax: toMoney(chosen.surcharge.div(divD)),
        totalTax: toMoney(chosen.totalTax.div(divD)),
        netPay: toMoney(netTakeHome.div(divD)),
      };
      return acc;
    },
    {} as Record<PayPeriod, PeriodBreakdown>
  );

  const yearLabel = COUNTRY_META.IN.yearLabels[input.taxYear];
  const coverage = getJurisdictionCoverage('IN');
  const slabRuleId =
    activeRegime === 'new' ? 'IN-RULE-SLABS-NEW-2025' : 'IN-RULE-SLABS-OLD-2025';

  const steps: CalculationStepTrace[] = [
    {
      stepOrder: 1,
      ruleId: 'IN-RULE-STD-DED-2025',
      label: 'Deductions & Taxable Income',
      formulaSummary: `Gross (${toMoneyString(chosen.gross)}) - Applied Deductions (${toMoneyString(chosen.appliedDeduction)})`,
      outputAmount: toMoneyString(chosen.taxableIncome),
    },
    {
      stepOrder: 2,
      ruleId: slabRuleId,
      label: 'Progressive Slab Tax (Pre-Rebate)',
      formulaSummary: `${activeRegime === 'new' ? 'Section 115BAC(1A)' : `Old Regime (${INDIA_AGE_BAND_LABELS[chosen.ageBand]})`} slab schedule applied`,
      outputAmount: toMoneyString(chosen.slabTaxBeforeRebate),
    },
    {
      stepOrder: 3,
      ruleId: 'IN-RULE-87A-2025',
      label: 'Section 87A Rebate / Marginal Relief',
      formulaSummary: `Slab Tax (${toMoneyString(chosen.slabTaxBeforeRebate)}) - Rebate (${toMoneyString(chosen.rebate87A)})`,
      outputAmount: toMoneyString(chosen.incomeTaxAfterRebate),
    },
    {
      stepOrder: 4,
      ruleId: 'IN-RULE-SURCHARGE-CESS-2025',
      label: 'Surcharge (with Marginal Relief) & 4% Cess',
      formulaSummary: `Tax (${toMoneyString(chosen.incomeTaxAfterRebate)}) + Surcharge (${toMoneyString(chosen.surcharge)})${chosen.surchargeMarginalRelief.gt(0) ? ` [Marginal Relief -${toMoneyString(chosen.surchargeMarginalRelief)}]` : ''} + 4% Cess (${toMoneyString(chosen.cess)})`,
      outputAmount: toMoneyString(chosen.totalTax),
    },
  ];

  const audit: TaxCalculationAuditRecord = {
    calculationId: `calc-in-${input.taxYear}-${activeRegime}-${chosen.ageBand}-${toMoneyString(chosen.gross)}`,
    calculatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    jurisdiction: 'IN',
    taxPeriodLabel: yearLabel,
    coverageLevel: coverage.coverageLevel,
    appliedRuleIds: [
      'IN-RULE-STD-DED-2025',
      slabRuleId,
      'IN-RULE-87A-2025',
      'IN-RULE-SURCHARGE-CESS-2025',
    ],
    steps,
    assumptions: [
      `Resident individual taxpayer (${INDIA_AGE_BAND_LABELS[chosen.ageBand]}, ${input.isSelfEmployed ? 'Self-Employed — Section 10(13A) HRA and Section 16(ia) standard deduction excluded' : 'Salaried'}).`,
      `Evaluated under ${activeRegime === 'new' ? 'New Tax Regime u/s 115BAC(1A)' : 'Old Tax Regime'} for ${yearLabel} with statutory surcharge marginal relief.`,
      'All monetary arithmetic performed using 28-digit Decimal arithmetic (ROUND_HALF_UP).',
    ],
    limitations: coverage.knownLimitations,
  };

  return {
    country: 'IN',
    taxYear: input.taxYear,
    grossIncome: toMoney(chosen.gross),
    preTaxSavings: 0,
    adjustedGrossIncome: toMoney(chosen.gross),
    appliedDeduction: toMoney(chosen.appliedDeduction),
    standardDeduction: toMoney(chosen.stdDeduction),
    taxableIncome: toMoney(chosen.taxableIncome),
    primaryTaxLabel: 'Income Tax (Slabs)',
    primaryTax: toMoney(chosen.incomeTaxAfterRebate),
    primaryTaxBeforeCredits: toMoney(chosen.slabTaxBeforeRebate),
    creditsOrRebateApplied: toMoney(chosen.rebate87A),
    secondaryTaxLabel: 'Health & Ed. Cess',
    secondaryTaxSublabel: '4% on tax + surcharge',
    secondaryTax: toMoney(chosen.cess),
    tertiaryTaxLabel: 'Surcharge',
    tertiaryTaxSublabel: chosen.surchargeRate.gt(0)
      ? chosen.surchargeMarginalRelief.gt(0)
        ? `${chosen.surchargeRate.times(100).toFixed(0)}% tier (marginal relief)`
        : `${chosen.surchargeRate.times(100).toFixed(0)}% high-income tier`
      : 'Applies above ₹50L',
    tertiaryTax: toMoney(chosen.surcharge),
    totalTax: toMoney(chosen.totalTax),
    netTakeHome: toMoney(netTakeHome),
    effectivePrimaryRate,
    effectiveTotalRate,
    marginalRate: chosen.marginalRatePercent,
    scheduleSummaryLine: `${yearLabel} · ${activeRegime === 'new' ? 'New Tax Regime (u/s 115BAC(1A))' : `Old Tax Regime (${INDIA_AGE_BAND_LABELS[chosen.ageBand]})`} · Deductions ₹${Math.round(toMoney(chosen.appliedDeduction)).toLocaleString('en-IN')}`,
    bracketBreakdown: chosen.bracketBreakdown,
    periods,
    indiaComparison: {
      newRegimeTax: toMoney(newCore.totalTax),
      oldRegimeTax: toMoney(oldCore.totalTax),
      recommendedRegime,
      savingsAmount: toMoney(savingsAmount),
    },
    audit,
  };
}

export function calculateIndiaCapitalGains(
  cgInput: CapitalGainsInput,
  ordinaryResult: UnifiedTaxResult
): CapitalGainsResult {
  const stcg = decNonNegative(cgInput.shortTermGain);
  const ltcg = decNonNegative(cgInput.longTermGain);
  const rsu = decNonNegative(cgInput.rsuVestingValue);

  // Listed Equity: STCG u/s 111A at 20%, LTCG u/s 112A at 12.5% above ₹1,25,000 exemption
  const exemptionApplied = decMin(ltcg, dec(125000));
  const taxableLtcg = decMax(dec(0), ltcg.minus(exemptionApplied));

  const shortTermTax = stcg.times(dec('0.20'));
  const longTermTax = taxableLtcg.times(dec('0.125'));
  const rsuMarginal = decMax(dec(ordinaryResult.marginalRate).div(100), dec('0.30'));
  const rsuIncomeTax = rsu.times(rsuMarginal);

  const baseTax = shortTermTax.plus(longTermTax).plus(rsuIncomeTax);
  const cess = baseTax.times(dec('0.04'));
  const totalEquityTax = baseTax.plus(cess);
  const totalEquityProceeds = stcg.plus(ltcg).plus(rsu);
  const netEquityProceeds = decMax(dec(0), totalEquityProceeds.minus(totalEquityTax));
  const effectiveEquityRate = totalEquityProceeds.gt(0)
    ? toRate(totalEquityTax.div(totalEquityProceeds).times(100))
    : 0;

  return {
    country: 'IN',
    shortTermGain: toMoney(stcg),
    longTermGain: toMoney(ltcg),
    rsuVestingValue: toMoney(rsu),
    totalEquityProceeds: toMoney(totalEquityProceeds),
    exemptionApplied: toMoney(exemptionApplied),
    shortTermTax: toMoney(shortTermTax),
    longTermTax: toMoney(longTermTax),
    surtaxOrCess: toMoney(cess),
    surtaxLabel: '4% Health & Ed. Cess',
    rsuIncomeTax: toMoney(rsuIncomeTax),
    totalEquityTax: toMoney(totalEquityTax),
    netEquityProceeds: toMoney(netEquityProceeds),
    effectiveEquityRate,
    notes: [
      'Listed equity STCG (held <= 12 months) is taxed at 20% u/s 111A (excluded from Section 87A rebate).',
      'Listed equity LTCG (held > 12 months) receives a ₹1,25,000 annual exemption, then 12.5% u/s 112A.',
      'RSU/ESOP vesting perquisite is taxed as salary income at your marginal slab rate plus 4% cess.',
    ],
  };
}
