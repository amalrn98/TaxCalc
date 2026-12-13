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
  type PayPeriod,
  type PeriodBreakdown,
  type TaxBracket,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from './taxTypes';

// ATO Stage 3 Resident Income Tax Brackets (FY 2025-26 & FY 2026-27)
export const AU_STAGE3_BRACKETS: TaxBracket[] = [
  { rate: 0.0, min: 0, max: 18200 },
  { rate: 0.16, min: 18200, max: 45000 },
  { rate: 0.3, min: 45000, max: 135000 },
  { rate: 0.37, min: 135000, max: 190000 },
  { rate: 0.45, min: 190000, max: null },
];

const CONCESSIONAL_SUPER_CAP = dec(30000);

const PAY_PERIOD_DIVISORS: Record<PayPeriod, { label: string; divisor: number }> = {
  annual: { label: 'Annual', divisor: 1 },
  monthly: { label: 'Monthly', divisor: 12 },
  biweekly: { label: 'Bi-weekly', divisor: 26 },
  weekly: { label: 'Weekly', divisor: 52 },
};

function computeProgressive(income: Decimal, brackets: TaxBracket[]): Decimal {
  let total = dec(0);
  for (const b of brackets) {
    const minD = dec(b.min);
    const upperD = b.max === null ? income : decMin(income, dec(b.max));
    const inBracket = decMax(dec(0), upperD.minus(minD));
    total = total.plus(inBracket.times(dec(b.rate)));
  }
  return total;
}

// Low Income Tax Offset (LITO) — ATO statutory schedule
function computeLito(taxableIncome: Decimal): Decimal {
  if (taxableIncome.lte(37500)) return dec(700);
  if (taxableIncome.lte(45000)) {
    return decMax(dec(0), dec(700).minus(taxableIncome.minus(37500).times(dec('0.05'))));
  }
  if (taxableIncome.lte(66667)) {
    return decMax(dec(0), dec(325).minus(taxableIncome.minus(45000).times(dec('0.015'))));
  }
  return dec(0);
}

// 2% Medicare Levy with low-income shade-in (FY 2025-26 single threshold A$27,222 to A$34,027)
function computeMedicareLevy(taxableIncome: Decimal): Decimal {
  if (taxableIncome.lte(27222)) return dec(0);
  if (taxableIncome.lte(34027)) {
    return taxableIncome.minus(27222).times(dec('0.10'));
  }
  return taxableIncome.times(dec('0.02'));
}

// Medicare Levy Surcharge (MLS) — FY 2025-26 single thresholds on Income for MLS Purposes
function computeMedicareLevySurcharge(
  mlsIncome: Decimal,
  hasPrivateHospitalCover: boolean
): { amount: Decimal; ratePercent: number } {
  if (hasPrivateHospitalCover || mlsIncome.lte(101000)) {
    return { amount: dec(0), ratePercent: 0 };
  }
  if (mlsIncome.lte(118000)) {
    return { amount: mlsIncome.times(dec('0.01')), ratePercent: 1.0 };
  }
  if (mlsIncome.lte(158000)) {
    return { amount: mlsIncome.times(dec('0.0125')), ratePercent: 1.25 };
  }
  return { amount: mlsIncome.times(dec('0.015')), ratePercent: 1.5 };
}

// Compulsory HELP / HECS Repayment (FY 2025-26 ATO marginal system)
function computeHelpRepayment(repaymentIncome: Decimal, hasHelpDebt: boolean): Decimal {
  if (!hasHelpDebt || repaymentIncome.lte(67000)) return dec(0);
  if (repaymentIncome.lte(125000)) {
    return repaymentIncome.minus(67000).times(dec('0.15'));
  }
  if (repaymentIncome.lte(179285)) {
    return dec(8700).plus(repaymentIncome.minus(125000).times(dec('0.17')));
  }
  return repaymentIncome.times(dec('0.10'));
}

export function calculateAustraliaTaxes(input: UnifiedTaxInput): UnifiedTaxResult {
  const gross = decNonNegative(input.grossIncome);
  const superSacrifice = decMin(
    decNonNegative(input.auSuperSacrifice),
    decMin(gross, CONCESSIONAL_SUPER_CAP)
  );
  const taxableIncome = decMax(dec(0), gross.minus(superSacrifice));
  // ATO adds reportable employer super back when testing MLS and HELP repayment income
  const incomeForSurchargeAndHelp = taxableIncome.plus(superSacrifice);

  let rawIncomeTax = dec(0);
  let marginalRate = dec(0);
  const bracketBreakdown: BracketBreakdownRow[] = AU_STAGE3_BRACKETS.map((bracket) => {
    const minD = dec(bracket.min);
    const upperD = bracket.max === null ? taxableIncome : decMin(taxableIncome, dec(bracket.max));
    const taxableInBracket = decMax(dec(0), upperD.minus(minD));
    const taxOwed = taxableInBracket.times(dec(bracket.rate));
    rawIncomeTax = rawIncomeTax.plus(taxOwed);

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

  const lito = computeLito(taxableIncome);
  const litoApplied = decMin(rawIncomeTax, lito);
  const incomeTaxAfterOffset = decMax(dec(0), rawIncomeTax.minus(litoApplied));

  const medicareLevy = computeMedicareLevy(taxableIncome);
  const mls = computeMedicareLevySurcharge(
    incomeForSurchargeAndHelp,
    Boolean(input.auHasPrivateHospitalCover)
  );
  const medicareTotal = medicareLevy.plus(mls.amount);

  const helpRepayment = computeHelpRepayment(
    incomeForSurchargeAndHelp,
    Boolean(input.auHasHelpDebt)
  );

  // Note: 15% concessional super contributions tax is levied inside the super fund; personal take-home deducts salary sacrifice & personal taxes.
  const totalTax = incomeTaxAfterOffset.plus(medicareTotal).plus(helpRepayment);
  const netTakeHome = decMax(dec(0), gross.minus(superSacrifice).minus(totalTax));

  const effectivePrimaryRate = gross.gt(0) ? toRate(incomeTaxAfterOffset.div(gross).times(100)) : 0;
  const effectiveTotalRate = gross.gt(0) ? toRate(totalTax.div(gross).times(100)) : 0;

  const periods = (Object.keys(PAY_PERIOD_DIVISORS) as PayPeriod[]).reduce(
    (acc, key) => {
      const { label, divisor } = PAY_PERIOD_DIVISORS[key];
      const divD = dec(divisor);
      acc[key] = {
        period: key,
        label,
        divisor,
        gross: toMoney(gross.div(divD)),
        preTaxSavings: toMoney(superSacrifice.div(divD)),
        incomeTax: toMoney(incomeTaxAfterOffset.div(divD)),
        payrollTax: toMoney(medicareTotal.div(divD)),
        otherTax: toMoney(helpRepayment.div(divD)),
        totalTax: toMoney(totalTax.div(divD)),
        netPay: toMoney(netTakeHome.div(divD)),
      };
      return acc;
    },
    {} as Record<PayPeriod, PeriodBreakdown>
  );

  const coverage = getJurisdictionCoverage('AU');
  const yearLabel = COUNTRY_META.AU.yearLabels[input.taxYear];

  const steps: CalculationStepTrace[] = [
    {
      stepOrder: 1,
      ruleId: 'AU-RULE-STAGE3-2025',
      label: 'Taxable Income & Stage 3 Resident Income Tax',
      formulaSummary: `Gross (${toMoneyString(gross)}) - Super Sacrifice (${toMoneyString(superSacrifice)}) = Taxable (${toMoneyString(taxableIncome)}); Raw Tax (${toMoneyString(rawIncomeTax)}) - LITO (${toMoneyString(litoApplied)})`,
      outputAmount: toMoneyString(incomeTaxAfterOffset),
    },
    {
      stepOrder: 2,
      ruleId: 'AU-RULE-MEDICARE-MLS-2025',
      label: 'Medicare Levy (2%) & Medicare Levy Surcharge',
      formulaSummary: `Medicare Levy (${toMoneyString(medicareLevy)}) + MLS ${mls.ratePercent}% (${toMoneyString(mls.amount)})`,
      outputAmount: toMoneyString(medicareTotal),
    },
    {
      stepOrder: 3,
      ruleId: 'AU-RULE-SUPER-HELP-2025',
      label: 'Compulsory HELP / HECS Repayment',
      formulaSummary: input.auHasHelpDebt
        ? `ATO FY 2025-26 marginal HELP schedule on repayment income A$${toMoneyString(incomeForSurchargeAndHelp)}`
        : 'No HELP/HECS debt declared',
      outputAmount: toMoneyString(helpRepayment),
    },
  ];

  const audit: TaxCalculationAuditRecord = {
    calculationId: `calc-au-${input.taxYear}-${toMoneyString(gross)}`,
    calculatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    jurisdiction: 'AU',
    taxPeriodLabel: yearLabel,
    coverageLevel: coverage.coverageLevel,
    appliedRuleIds: [
      'AU-RULE-STAGE3-2025',
      'AU-RULE-MEDICARE-MLS-2025',
      'AU-RULE-SUPER-HELP-2025',
    ],
    steps,
    assumptions: [
      `Verified ${yearLabel} ATO Stage 3 resident tax brackets (tax-free threshold A$18,200) and LITO offset.`,
      mls.amount.gt(0)
        ? `Medicare Levy Surcharge (${mls.ratePercent}%) applied because private hospital cover is turned off above A$101,000.`
        : 'Private hospital cover active or income below A$101,000 MLS threshold (0% MLS).',
      superSacrifice.gt(0)
        ? `Salary sacrifice A$${toMoneyString(superSacrifice)} reduces taxable income (note: 15% contributions tax applies inside the super fund).`
        : 'No voluntary concessional super salary sacrifice modeled.',
      'Decimal arithmetic (28-digit precision, ROUND_HALF_UP) used for all monetary steps.',
    ],
    limitations: coverage.knownLimitations,
  };

  return {
    country: 'AU',
    taxYear: input.taxYear,
    grossIncome: toMoney(gross),
    preTaxSavings: toMoney(superSacrifice),
    adjustedGrossIncome: toMoney(taxableIncome),
    appliedDeduction: toMoney(superSacrifice.plus(dec(18200))),
    standardDeduction: 18200,
    taxableIncome: toMoney(taxableIncome),
    primaryTaxLabel: 'Income Tax',
    primaryTax: toMoney(incomeTaxAfterOffset),
    primaryTaxBeforeCredits: toMoney(rawIncomeTax),
    creditsOrRebateApplied: toMoney(litoApplied),
    secondaryTaxLabel: 'Medicare & MLS',
    secondaryTaxSublabel: mls.amount.gt(0) ? `2% Levy + ${mls.ratePercent}% MLS` : '2% Medicare Levy',
    secondaryTax: toMoney(medicareTotal),
    tertiaryTaxLabel: 'HELP / HECS',
    tertiaryTaxSublabel: input.auHasHelpDebt ? 'FY 2025-26 marginal' : 'No study loan',
    tertiaryTax: toMoney(helpRepayment),
    totalTax: toMoney(totalTax),
    netTakeHome: toMoney(netTakeHome),
    effectivePrimaryRate,
    effectiveTotalRate,
    marginalRate: toRate(marginalRate.times(100)),
    scheduleSummaryLine: `${yearLabel} Australia · ATO Stage 3 Resident · Tax-Free Threshold A$18,200${mls.amount.gt(0) ? ` · ${mls.ratePercent}% MLS` : ''}`,
    bracketBreakdown,
    periods,
    audit,
  };
}

export function calculateAustraliaCapitalGains(
  cgInput: CapitalGainsInput,
  ordinaryResult: UnifiedTaxResult
): CapitalGainsResult {
  const stcg = decNonNegative(cgInput.shortTermGain);
  const ltcg = decNonNegative(cgInput.longTermGain);
  const rsu = decNonNegative(cgInput.rsuVestingValue);

  const baseTaxable = dec(ordinaryResult.taxableIncome);
  // 50% ATO CGT discount on assets held > 12 months
  const discountedLtcg = ltcg.times(dec('0.50'));
  const discountSaved = ltcg.minus(discountedLtcg);

  const taxBeforeRsu = computeProgressive(baseTaxable, AU_STAGE3_BRACKETS);
  const taxAfterRsu = computeProgressive(baseTaxable.plus(rsu), AU_STAGE3_BRACKETS);
  const rsuIncomeTax = decMax(dec(0), taxAfterRsu.minus(taxBeforeRsu));

  const taxAfterStcg = computeProgressive(baseTaxable.plus(rsu).plus(stcg), AU_STAGE3_BRACKETS);
  const shortTermTax = decMax(dec(0), taxAfterStcg.minus(taxAfterRsu));

  const taxAfterLtcg = computeProgressive(
    baseTaxable.plus(rsu).plus(stcg).plus(discountedLtcg),
    AU_STAGE3_BRACKETS
  );
  const longTermTax = decMax(dec(0), taxAfterLtcg.minus(taxAfterStcg));

  const addedTaxableIncome = rsu.plus(stcg).plus(discountedLtcg);
  const medicareOnEquity = addedTaxableIncome.times(dec('0.02'));

  const totalEquityTax = rsuIncomeTax.plus(shortTermTax).plus(longTermTax).plus(medicareOnEquity);
  const totalEquityProceeds = stcg.plus(ltcg).plus(rsu);
  const netEquityProceeds = decMax(dec(0), totalEquityProceeds.minus(totalEquityTax));
  const effectiveEquityRate = totalEquityProceeds.gt(0)
    ? toRate(totalEquityTax.div(totalEquityProceeds).times(100))
    : 0;

  return {
    country: 'AU',
    shortTermGain: toMoney(stcg),
    longTermGain: toMoney(ltcg),
    rsuVestingValue: toMoney(rsu),
    totalEquityProceeds: toMoney(totalEquityProceeds),
    exemptionApplied: toMoney(discountSaved),
    shortTermTax: toMoney(shortTermTax),
    longTermTax: toMoney(longTermTax),
    surtaxOrCess: toMoney(medicareOnEquity),
    surtaxLabel: '2% Medicare Levy',
    rsuIncomeTax: toMoney(rsuIncomeTax),
    totalEquityTax: toMoney(totalEquityTax),
    netEquityProceeds: toMoney(netEquityProceeds),
    effectiveEquityRate,
    notes: [
      'Assets held longer than 12 months qualify for the ATO 50% CGT discount for Australian tax residents.',
      'Short-term gains (held <= 12 months) and ESS/RSU vesting are taxed 100% at Stage 3 marginal income tax rates.',
      '2% Medicare Levy applies to the net taxable capital gain and vested ESS income.',
    ],
  };
}
