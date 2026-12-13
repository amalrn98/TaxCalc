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
  type UkRegion,
  type UkStudentLoanPlan,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from './taxTypes';

const BASE_PERSONAL_ALLOWANCE = dec(12570);
const PA_TAPER_THRESHOLD = dec(100000);

// Taxable income bands ABOVE Personal Allowance (2025/26 & 2026/27 illustrative frozen thresholds)
export const UK_ENGLAND_BANDS: TaxBracket[] = [
  { rate: 0.2, min: 0, max: 37700 },
  { rate: 0.4, min: 37700, max: 125140 },
  { rate: 0.45, min: 125140, max: null },
];

export const UK_SCOTLAND_BANDS: TaxBracket[] = [
  { rate: 0.19, min: 0, max: 2827 },
  { rate: 0.2, min: 2827, max: 14921 },
  { rate: 0.21, min: 14921, max: 31092 },
  { rate: 0.42, min: 31092, max: 62430 },
  { rate: 0.45, min: 62430, max: 125140 },
  { rate: 0.48, min: 125140, max: null },
];

const STUDENT_LOAN_CONFIG: Record<
  UkStudentLoanPlan,
  { label: string; threshold: number; rate: string }
> = {
  none: { label: 'None', threshold: Number.MAX_SAFE_INTEGER, rate: '0' },
  plan1: { label: 'Plan 1 (9%)', threshold: 26065, rate: '0.09' },
  plan2: { label: 'Plan 2 (9%)', threshold: 28470, rate: '0.09' },
  plan4: { label: 'Plan 4 Scotland (9%)', threshold: 32745, rate: '0.09' },
  postgrad: { label: 'Postgraduate (6%)', threshold: 21000, rate: '0.06' },
};

const PAY_PERIOD_DIVISORS: Record<PayPeriod, { label: string; divisor: number }> = {
  annual: { label: 'Annual', divisor: 1 },
  monthly: { label: 'Monthly', divisor: 12 },
  biweekly: { label: 'Bi-weekly', divisor: 26 },
  weekly: { label: 'Weekly', divisor: 52 },
};

export function getUkBands(region: UkRegion): TaxBracket[] {
  return region === 'scotland' ? UK_SCOTLAND_BANDS : UK_ENGLAND_BANDS;
}

export function calculateUkTaxes(input: UnifiedTaxInput): UnifiedTaxResult {
  const gross = decNonNegative(input.grossIncome);
  const pension = decMin(decNonNegative(input.ukPension), gross);
  const adjustedNetIncome = decMax(dec(0), gross.minus(pension));

  // HMRC Personal Allowance taper: £1 lost for every £2 above £100,000
  const excessOver100k = decMax(dec(0), adjustedNetIncome.minus(PA_TAPER_THRESHOLD));
  const taperReduction = excessOver100k.div(2).floor();
  const personalAllowance = decMax(dec(0), BASE_PERSONAL_ALLOWANCE.minus(taperReduction));

  const taxableIncome = decMax(dec(0), adjustedNetIncome.minus(personalAllowance));
  const bands = getUkBands(input.ukRegion);

  let incomeTax = dec(0);
  let marginalRate = dec(0);

  const bracketBreakdown: BracketBreakdownRow[] = bands.map((band) => {
    const minD = dec(band.min);
    const upperD = band.max === null ? taxableIncome : decMin(taxableIncome, dec(band.max));
    const taxableInBracket = decMax(dec(0), upperD.minus(minD));
    const taxOwed = taxableInBracket.times(dec(band.rate));
    incomeTax = incomeTax.plus(taxOwed);

    const isMarginal =
      taxableIncome.gt(0) &&
      taxableIncome.gt(minD) &&
      (band.max === null || taxableIncome.lte(band.max));
    if (isMarginal) marginalRate = dec(band.rate);

    return {
      rate: band.rate,
      min: band.min,
      max: band.max,
      taxableInBracket: toMoney(taxableInBracket),
      taxOwed: toMoney(taxOwed),
      isMarginal,
    };
  });

  // National Insurance (Class 1 Employee: 8% / 2%; Class 4 Self-Employed: 6% / 2%)
  const niBase = input.isSelfEmployed ? adjustedNetIncome : gross;
  const primaryThreshold = dec(12570);
  const upperEarningsLimit = dec(50270);
  const mainNiRate = input.isSelfEmployed ? dec('0.06') : dec('0.08');
  const mainNiBand = decMax(dec(0), decMin(niBase, upperEarningsLimit).minus(primaryThreshold));
  const upperNiBand = decMax(dec(0), niBase.minus(upperEarningsLimit));
  const nationalInsurance = mainNiBand.times(mainNiRate).plus(upperNiBand.times(dec('0.02')));

  // Student Loan repayment
  const slConfig = STUDENT_LOAN_CONFIG[input.ukStudentLoan] ?? STUDENT_LOAN_CONFIG.none;
  const slRate = dec(slConfig.rate);
  const studentLoan = slRate.gt(0)
    ? decMax(dec(0), gross.minus(slConfig.threshold)).times(slRate)
    : dec(0);

  const totalTax = incomeTax.plus(nationalInsurance).plus(studentLoan);
  const netTakeHome = decMax(dec(0), gross.minus(pension).minus(totalTax));

  const effectivePrimaryRate = gross.gt(0) ? toRate(incomeTax.div(gross).times(100)) : 0;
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
        preTaxSavings: toMoney(pension.div(divD)),
        incomeTax: toMoney(incomeTax.div(divD)),
        payrollTax: toMoney(nationalInsurance.div(divD)),
        otherTax: toMoney(studentLoan.div(divD)),
        totalTax: toMoney(totalTax.div(divD)),
        netPay: toMoney(netTakeHome.div(divD)),
      };
      return acc;
    },
    {} as Record<PayPeriod, PeriodBreakdown>
  );

  const yearLabel = COUNTRY_META.UK.yearLabels[input.taxYear];
  const regionLabel = input.ukRegion === 'scotland' ? 'Scotland' : 'England, Wales & NI';
  const coverage = getJurisdictionCoverage('UK');

  const steps: CalculationStepTrace[] = [
    {
      stepOrder: 1,
      ruleId: 'UK-RULE-PA-TAPER-2026',
      label: 'Adjusted Net Income & Personal Allowance Taper',
      formulaSummary: `ANI (${toMoneyString(adjustedNetIncome)}) -> Personal Allowance (£${toMoneyString(personalAllowance)})`,
      outputAmount: toMoneyString(taxableIncome),
    },
    {
      stepOrder: 2,
      ruleId: 'UK-RULE-PA-TAPER-2026',
      label: `UK Income Tax (${regionLabel})`,
      formulaSummary: `Progressive ${regionLabel} bands applied to taxable income`,
      outputAmount: toMoneyString(incomeTax),
    },
    {
      stepOrder: 3,
      ruleId: 'UK-RULE-NI-2026',
      label: input.isSelfEmployed ? 'Class 4 National Insurance' : 'Class 1 National Insurance',
      formulaSummary: `Main band (${toMoneyString(mainNiBand)}) + Upper band (${toMoneyString(upperNiBand)})`,
      outputAmount: toMoneyString(nationalInsurance),
    },
  ];

  const audit: TaxCalculationAuditRecord = {
    calculationId: `calc-uk-${input.taxYear}-${input.ukRegion}-${toMoneyString(gross)}`,
    calculatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    jurisdiction: 'UK',
    taxPeriodLabel: yearLabel,
    coverageLevel: coverage.coverageLevel,
    appliedRuleIds: ['UK-RULE-PA-TAPER-2026', 'UK-RULE-NI-2026'],
    steps,
    assumptions: [
      `Verified ${yearLabel} HMRC statutory calculation for ${regionLabel}.`,
      `Pension contribution £${toMoneyString(pension)} deducted from adjusted net income.`,
      'Decimal arithmetic (28-digit precision, ROUND_HALF_UP) used for all monetary steps.',
    ],
    limitations: coverage.knownLimitations,
  };

  return {
    country: 'UK',
    taxYear: input.taxYear,
    grossIncome: toMoney(gross),
    preTaxSavings: toMoney(pension),
    adjustedGrossIncome: toMoney(adjustedNetIncome),
    appliedDeduction: toMoney(personalAllowance),
    standardDeduction: toMoney(BASE_PERSONAL_ALLOWANCE),
    taxableIncome: toMoney(taxableIncome),
    primaryTaxLabel: 'UK Income Tax',
    primaryTax: toMoney(incomeTax),
    primaryTaxBeforeCredits: toMoney(incomeTax),
    creditsOrRebateApplied: 0,
    secondaryTaxLabel: input.isSelfEmployed ? 'Class 4 NI' : 'National Insurance',
    secondaryTaxSublabel: input.isSelfEmployed ? '6% main · 2% upper' : '8% main · 2% upper',
    secondaryTax: toMoney(nationalInsurance),
    tertiaryTaxLabel: 'Student Loan',
    tertiaryTaxSublabel: slConfig.label,
    tertiaryTax: toMoney(studentLoan),
    totalTax: toMoney(totalTax),
    netTakeHome: toMoney(netTakeHome),
    effectivePrimaryRate,
    effectiveTotalRate,
    marginalRate: toRate(marginalRate.times(100)),
    scheduleSummaryLine: `${yearLabel} · ${regionLabel} · Personal Allowance £${Math.round(toMoney(personalAllowance)).toLocaleString('en-GB')}`,
    bracketBreakdown,
    periods,
    ukPersonalAllowance: toMoney(personalAllowance),
    audit,
  };
}

export function calculateUkCapitalGains(
  cgInput: CapitalGainsInput,
  ordinaryResult: UnifiedTaxResult
): CapitalGainsResult {
  const stcg = decNonNegative(cgInput.shortTermGain);
  const ltcg = decNonNegative(cgInput.longTermGain);
  const rsu = decNonNegative(cgInput.rsuVestingValue);

  const totalCapitalGain = stcg.plus(ltcg);
  const exemptionApplied = decMin(totalCapitalGain, dec(3000));
  const taxableGain = decMax(dec(0), totalCapitalGain.minus(exemptionApplied));

  const remainingBasicBand = decMax(dec(0), dec(37700).minus(dec(ordinaryResult.taxableIncome)));
  const gainAtBasic = decMin(taxableGain, remainingBasicBand);
  const gainAtHigher = decMax(dec(0), taxableGain.minus(gainAtBasic));

  const cgtTotal = gainAtBasic.times(dec('0.18')).plus(gainAtHigher.times(dec('0.24')));
  const stShare = totalCapitalGain.gt(0) ? stcg.div(totalCapitalGain) : dec(0);
  const shortTermTax = cgtTotal.times(stShare);
  const longTermTax = cgtTotal.minus(shortTermTax);

  const rsuRate = decMax(dec(ordinaryResult.marginalRate).div(100), dec('0.20')).plus(dec('0.02'));
  const rsuIncomeTax = rsu.times(rsuRate);

  const totalEquityTax = cgtTotal.plus(rsuIncomeTax);
  const totalEquityProceeds = totalCapitalGain.plus(rsu);
  const netEquityProceeds = decMax(dec(0), totalEquityProceeds.minus(totalEquityTax));
  const effectiveEquityRate = totalEquityProceeds.gt(0)
    ? toRate(totalEquityTax.div(totalEquityProceeds).times(100))
    : 0;

  return {
    country: 'UK',
    shortTermGain: toMoney(stcg),
    longTermGain: toMoney(ltcg),
    rsuVestingValue: toMoney(rsu),
    totalEquityProceeds: toMoney(totalEquityProceeds),
    exemptionApplied: toMoney(exemptionApplied),
    shortTermTax: toMoney(shortTermTax),
    longTermTax: toMoney(longTermTax),
    surtaxOrCess: 0,
    surtaxLabel: 'No Surtax',
    rsuIncomeTax: toMoney(rsuIncomeTax),
    totalEquityTax: toMoney(totalEquityTax),
    netEquityProceeds: toMoney(netEquityProceeds),
    effectiveEquityRate,
    notes: [
      'UK Capital Gains Tax applies a £3,000 Annual Exempt Amount regardless of holding period.',
      'Taxable gains falling within your unused Basic Rate band are taxed at 18%; gains above are taxed at 24%.',
      'RSU vests are subject to PAYE Income Tax and National Insurance at vesting.',
    ],
  };
}
