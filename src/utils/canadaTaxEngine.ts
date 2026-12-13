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
  type CaProvince,
  type CapitalGainsInput,
  type CapitalGainsResult,
  type PayPeriod,
  type PeriodBreakdown,
  type TaxBracket,
  type TaxYear,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from './taxTypes';

export const CA_PROVINCE_LABELS: Record<CaProvince, string> = {
  ON: 'Ontario',
  BC: 'British Columbia',
  AB: 'Alberta',
  QC: 'Quebec',
};

interface CaYearConfig {
  federalBrackets: TaxBracket[];
  federalBpa: number;
  rrspDollarLimit: number;
  cppExemption: number;
  cppYmpe: number;
  cpp2Yampe: number;
  eiMaxInsurable: number;
  eiRate: string;
  eiRateQc: string;
}

const CA_YEAR_CONFIGS: Record<TaxYear, CaYearConfig> = {
  2025: {
    // Enacted 2025 mid-year reduction from 15% to 14% effective July 1, 2025 yields a 14.5% full-year lowest federal rate (CRA 2025)
    federalBrackets: [
      { rate: 0.145, min: 0, max: 57375 },
      { rate: 0.205, min: 57375, max: 114750 },
      { rate: 0.26, min: 114750, max: 177882 },
      { rate: 0.29, min: 177882, max: 253414 },
      { rate: 0.33, min: 253414, max: null },
    ],
    federalBpa: 16129,
    rrspDollarLimit: 32490,
    cppExemption: 3500,
    cppYmpe: 71300,
    cpp2Yampe: 81200,
    eiMaxInsurable: 65700,
    eiRate: '0.0164',
    eiRateQc: '0.0131',
  },
  2026: {
    federalBrackets: [
      { rate: 0.14, min: 0, max: 58523 },
      { rate: 0.205, min: 58523, max: 117045 },
      { rate: 0.26, min: 117045, max: 181440 },
      { rate: 0.29, min: 181440, max: 258482 },
      { rate: 0.33, min: 258482, max: null },
    ],
    federalBpa: 16452,
    rrspDollarLimit: 33810,
    cppExemption: 3500,
    cppYmpe: 74600,
    cpp2Yampe: 85000,
    eiMaxInsurable: 68900,
    eiRate: '0.0163',
    eiRateQc: '0.0130',
  },
};

interface CaProvincialSchedule {
  bpa: number;
  brackets: TaxBracket[];
  ontarioSurtaxTier1?: number;
  ontarioSurtaxTier2?: number;
}

const CA_PROVINCIAL_SCHEDULES: Record<TaxYear, Record<CaProvince, CaProvincialSchedule>> = {
  2025: {
    ON: {
      bpa: 12747,
      ontarioSurtaxTier1: 5710,
      ontarioSurtaxTier2: 7307,
      brackets: [
        { rate: 0.0505, min: 0, max: 52886 },
        { rate: 0.0915, min: 52886, max: 105775 },
        { rate: 0.1116, min: 105775, max: 150000 },
        { rate: 0.1216, min: 150000, max: 220000 },
        { rate: 0.1316, min: 220000, max: null },
      ],
    },
    BC: {
      bpa: 12932,
      brackets: [
        { rate: 0.0506, min: 0, max: 49279 },
        { rate: 0.077, min: 49279, max: 98560 },
        { rate: 0.105, min: 98560, max: 113158 },
        { rate: 0.1229, min: 113158, max: 137407 },
        { rate: 0.147, min: 137407, max: 186306 },
        { rate: 0.168, min: 186306, max: 259829 },
        { rate: 0.205, min: 259829, max: null },
      ],
    },
    AB: {
      bpa: 22323,
      brackets: [
        { rate: 0.08, min: 0, max: 60000 },
        { rate: 0.1, min: 60000, max: 151234 },
        { rate: 0.12, min: 151234, max: 181481 },
        { rate: 0.13, min: 181481, max: 241974 },
        { rate: 0.14, min: 241974, max: 362961 },
        { rate: 0.15, min: 362961, max: null },
      ],
    },
    QC: {
      bpa: 18571,
      brackets: [
        { rate: 0.14, min: 0, max: 53255 },
        { rate: 0.19, min: 53255, max: 106495 },
        { rate: 0.24, min: 106495, max: 129590 },
        { rate: 0.2575, min: 129590, max: null },
      ],
    },
  },
  2026: {
    ON: {
      bpa: 12989,
      ontarioSurtaxTier1: 5818,
      ontarioSurtaxTier2: 7446,
      brackets: [
        { rate: 0.0505, min: 0, max: 53891 },
        { rate: 0.0915, min: 53891, max: 107785 },
        { rate: 0.1116, min: 107785, max: 150000 },
        { rate: 0.1216, min: 150000, max: 220000 },
        { rate: 0.1316, min: 220000, max: null },
      ],
    },
    BC: {
      bpa: 13216,
      brackets: [
        { rate: 0.056, min: 0, max: 50363 },
        { rate: 0.077, min: 50363, max: 100728 },
        { rate: 0.105, min: 100728, max: 115648 },
        { rate: 0.1229, min: 115648, max: 140430 },
        { rate: 0.147, min: 140430, max: 190405 },
        { rate: 0.168, min: 190405, max: 265545 },
        { rate: 0.205, min: 265545, max: null },
      ],
    },
    AB: {
      bpa: 22769,
      brackets: [
        { rate: 0.08, min: 0, max: 61200 },
        { rate: 0.1, min: 61200, max: 154259 },
        { rate: 0.12, min: 154259, max: 185111 },
        { rate: 0.13, min: 185111, max: 246813 },
        { rate: 0.14, min: 246813, max: 370220 },
        { rate: 0.15, min: 370220, max: null },
      ],
    },
    QC: {
      bpa: 18952,
      brackets: [
        { rate: 0.14, min: 0, max: 54345 },
        { rate: 0.19, min: 54345, max: 108680 },
        { rate: 0.24, min: 108680, max: 132245 },
        { rate: 0.2575, min: 132245, max: null },
      ],
    },
  },
};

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

function getMarginalRate(income: Decimal, brackets: TaxBracket[]): Decimal {
  if (income.lte(0)) return dec(0);
  for (const b of brackets) {
    if (income.gt(b.min) && (b.max === null || income.lte(b.max))) {
      return dec(b.rate);
    }
  }
  return dec(brackets[brackets.length - 1].rate);
}

export function calculateCanadaTaxes(input: UnifiedTaxInput): UnifiedTaxResult {
  const year: TaxYear = input.taxYear === 2026 ? 2026 : 2025;
  const cfg = CA_YEAR_CONFIGS[year];
  const province: CaProvince = input.caProvince ?? 'ON';
  const provCfg = CA_PROVINCIAL_SCHEDULES[year][province] ?? CA_PROVINCIAL_SCHEDULES[year].ON;

  const gross = decNonNegative(input.grossIncome);

  // RRSP (capped at min(18% of gross, annual limit)) + FHSA (capped at $8,000)
  const rrspMax = decMin(gross.times(dec('0.18')), dec(cfg.rrspDollarLimit));
  const rrsp = decMin(decNonNegative(input.caRrsp), rrspMax);
  const fhsa = decMin(decNonNegative(input.caFhsa), dec(8000));
  const preTaxRegistered = rrsp.plus(fhsa);

  // CPP / CPP2 / EI statutory payroll contributions
  const cppPensionable = decMax(
    dec(0),
    decMin(gross, dec(cfg.cppYmpe)).minus(dec(cfg.cppExemption))
  );
  const cpp2Pensionable = decMax(
    dec(0),
    decMin(gross, dec(cfg.cpp2Yampe)).minus(dec(cfg.cppYmpe))
  );
  const cppRate = input.isSelfEmployed ? dec('0.119') : dec('0.0595');
  const cpp2Rate = input.isSelfEmployed ? dec('0.08') : dec('0.04');
  const cppContribution = cppPensionable.times(cppRate).plus(cpp2Pensionable.times(cpp2Rate));

  const eiRate = province === 'QC' ? dec(cfg.eiRateQc) : dec(cfg.eiRate);
  const eiContribution = input.isSelfEmployed
    ? dec(0)
    : decMin(gross, dec(cfg.eiMaxInsurable)).times(eiRate);
  const payrollTotal = cppContribution.plus(eiContribution);

  // Deductible CPP components: half of base CPP, plus all enhanced contributions.
  // Self-employed taxpayers pay both halves of enhanced CPP and all CPP2.
  const baseCppDeduction = input.isSelfEmployed
    ? cppPensionable.times(dec('0.0495'))
    : dec(0);
  const enhancedCppDeduction = cppPensionable
    .times(input.isSelfEmployed ? dec('0.02') : dec('0.01'))
    .plus(cpp2Pensionable.times(input.isSelfEmployed ? dec('0.08') : dec('0.04')));
  const cppIncomeDeduction = baseCppDeduction.plus(enhancedCppDeduction);

  const taxableIncome = decMax(dec(0), gross.minus(preTaxRegistered).minus(cppIncomeDeduction));

  // Federal Tax & Bracket Breakdown
  let fedGrossTax = dec(0);
  let fedMarginal = dec(0);
  const bracketBreakdown: BracketBreakdownRow[] = cfg.federalBrackets.map((bracket) => {
    const minD = dec(bracket.min);
    const upperD = bracket.max === null ? taxableIncome : decMin(taxableIncome, dec(bracket.max));
    const taxableInBracket = decMax(dec(0), upperD.minus(minD));
    const taxOwed = taxableInBracket.times(dec(bracket.rate));
    fedGrossTax = fedGrossTax.plus(taxOwed);

    const isMarginal =
      taxableIncome.gt(0) &&
      taxableIncome.gt(minD) &&
      (bracket.max === null || taxableIncome.lte(bracket.max));
    if (isMarginal) fedMarginal = dec(bracket.rate);

    return {
      rate: bracket.rate,
      min: bracket.min,
      max: bracket.max,
      taxableInBracket: toMoney(taxableInBracket),
      taxOwed: toMoney(taxOwed),
      isMarginal,
    };
  });

  // Federal non-refundable Basic Personal Amount + base CPP/EI credits at lowest federal rate
  const lowestFedRate = dec(cfg.federalBrackets[0].rate);
  const baseCppCreditBase = cppPensionable.times(dec('0.0495'));
  const fedCredits = dec(cfg.federalBpa)
    .plus(baseCppCreditBase)
    .plus(eiContribution)
    .times(lowestFedRate);
  let federalTax = decMax(dec(0), fedGrossTax.minus(fedCredits));

  // Quebec 16.5% refundable federal tax abatement
  let qcAbatement = dec(0);
  if (province === 'QC') {
    qcAbatement = federalTax.times(dec('0.165'));
    federalTax = decMax(dec(0), federalTax.minus(qcAbatement));
  }

  // Provincial Tax + Ontario Surtax (20% over tier 1 + 36% over tier 2)
  const provGrossTax = computeProgressive(taxableIncome, provCfg.brackets);
  const lowestProvRate = dec(provCfg.brackets[0].rate);
  // Provincial CPP/EI credits are applied only outside Quebec. Quebec uses QPP/QPIP
  // schedules and credits that are not modelled separately by this engine.
  const provincialPayrollCredits = province === 'QC'
    ? dec(0)
    : cppPensionable.times(dec('0.0495')).plus(eiContribution);
  const provCredits = dec(provCfg.bpa).plus(provincialPayrollCredits).times(lowestProvRate);
  const basicProvTax = decMax(dec(0), provGrossTax.minus(provCredits));

  const onSurtaxT1 = provCfg.ontarioSurtaxTier1 ?? 5710;
  const onSurtaxT2 = provCfg.ontarioSurtaxTier2 ?? 7307;
  let ontarioSurtax = dec(0);
  if (province === 'ON') {
    const tier1 = decMax(dec(0), basicProvTax.minus(dec(onSurtaxT1))).times(dec('0.20'));
    const tier2 = decMax(dec(0), basicProvTax.minus(dec(onSurtaxT2))).times(dec('0.36'));
    ontarioSurtax = tier1.plus(tier2);
  }
  const provincialTax = basicProvTax.plus(ontarioSurtax);

  const provMarginal = getMarginalRate(taxableIncome, provCfg.brackets);
  const combinedMarginal = fedMarginal
    .times(province === 'QC' ? dec('0.835') : dec(1))
    .plus(provMarginal);

  const totalTax = federalTax.plus(provincialTax).plus(payrollTotal);
  const netTakeHome = decMax(dec(0), gross.minus(preTaxRegistered).minus(totalTax));

  const effectivePrimaryRate = gross.gt(0) ? toRate(federalTax.div(gross).times(100)) : 0;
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
        preTaxSavings: toMoney(preTaxRegistered.div(divD)),
        incomeTax: toMoney(federalTax.div(divD)),
        payrollTax: toMoney(provincialTax.div(divD)),
        otherTax: toMoney(payrollTotal.div(divD)),
        totalTax: toMoney(totalTax.div(divD)),
        netPay: toMoney(netTakeHome.div(divD)),
      };
      return acc;
    },
    {} as Record<PayPeriod, PeriodBreakdown>
  );

  const coverage = getJurisdictionCoverage('CA');
  const yearLabel = COUNTRY_META.CA.yearLabels[input.taxYear];

  const steps: CalculationStepTrace[] = [
    {
      stepOrder: 1,
      ruleId: 'CA-RULE-FED-2025',
      label: 'Net & Taxable Income (Post RRSP/FHSA & CPP Deduction)',
      formulaSummary: `Gross (${toMoneyString(gross)}) - RRSP/FHSA (${toMoneyString(preTaxRegistered)}) - CPP Deduction (${toMoneyString(cppIncomeDeduction)})`,
      outputAmount: toMoneyString(taxableIncome),
    },
    {
      stepOrder: 2,
      ruleId: 'CA-RULE-FED-2025',
      label: province === 'QC' ? 'Federal Tax (Net of BPA Credit & 16.5% QC Abatement)' : 'Federal Income Tax (Net of BPA & Base Credits)',
      formulaSummary: `Gross Fed (${toMoneyString(fedGrossTax)}) - Credits (${toMoneyString(fedCredits)})${province === 'QC' ? ` - QC Abatement (${toMoneyString(qcAbatement)})` : ''}`,
      outputAmount: toMoneyString(federalTax),
    },
    {
      stepOrder: 3,
      ruleId: 'CA-RULE-PROV-2025',
      label: `${CA_PROVINCE_LABELS[province]} Provincial Income Tax`,
      formulaSummary: `Basic Provincial (${toMoneyString(basicProvTax)})${ontarioSurtax.gt(0) ? ` + Ontario Surtax (${toMoneyString(ontarioSurtax)})` : ''}`,
      outputAmount: toMoneyString(provincialTax),
    },
    {
      stepOrder: 4,
      ruleId: 'CA-RULE-CPP-EI-2025',
      label: 'CPP / CPP2 & Employment Insurance',
      formulaSummary: `CPP/CPP2 (${toMoneyString(cppContribution)}) + EI (${toMoneyString(eiContribution)})`,
      outputAmount: toMoneyString(payrollTotal),
    },
  ];

  const audit: TaxCalculationAuditRecord = {
    calculationId: `calc-ca-${input.taxYear}-${province}-${toMoneyString(gross)}`,
    calculatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    jurisdiction: 'CA',
    taxPeriodLabel: `${yearLabel} · ${CA_PROVINCE_LABELS[province]}`,
    coverageLevel: coverage.coverageLevel,
    appliedRuleIds: ['CA-RULE-FED-2025', 'CA-RULE-PROV-2025', 'CA-RULE-CPP-EI-2025'],
    steps,
    assumptions: [
      `Verified ${yearLabel} CRA federal & ${CA_PROVINCE_LABELS[province]} provincial progressive schedule.`,
      `RRSP (C$${toMoneyString(rrsp)}) and FHSA (C$${toMoneyString(fhsa)}) applied within statutory limits.`,
      province === 'QC'
        ? '16.5% Quebec refundable federal abatement applied to net federal tax.'
        : province === 'ON'
          ? `Ontario Surtax (20% above C$${onSurtaxT1.toLocaleString('en-CA')} and 36% above C$${onSurtaxT2.toLocaleString('en-CA')} basic provincial tax) included.`
          : 'Federal and provincial Basic Personal Amount non-refundable credits applied.',
      'Decimal arithmetic (28-digit precision, ROUND_HALF_UP) used for all monetary steps.',
    ],
    limitations: coverage.knownLimitations,
  };

  return {
    country: 'CA',
    taxYear: input.taxYear,
    grossIncome: toMoney(gross),
    preTaxSavings: toMoney(preTaxRegistered),
    adjustedGrossIncome: toMoney(taxableIncome),
    appliedDeduction: toMoney(preTaxRegistered.plus(cppIncomeDeduction)),
    standardDeduction: cfg.federalBpa,
    taxableIncome: toMoney(taxableIncome),
    primaryTaxLabel: 'Federal Tax',
    primaryTax: toMoney(federalTax),
    primaryTaxBeforeCredits: toMoney(fedGrossTax),
    creditsOrRebateApplied: toMoney(fedCredits.plus(qcAbatement)),
    secondaryTaxLabel: `${CA_PROVINCE_LABELS[province]} Tax`,
    secondaryTaxSublabel: ontarioSurtax.gt(0) ? 'Incl. ON Surtax' : 'Provincial brackets',
    secondaryTax: toMoney(provincialTax),
    tertiaryTaxLabel: 'CPP & EI',
    tertiaryTaxSublabel: input.isSelfEmployed ? 'Dual CPP / CPP2' : 'CPP, CPP2 & EI',
    tertiaryTax: toMoney(payrollTotal),
    totalTax: toMoney(totalTax),
    netTakeHome: toMoney(netTakeHome),
    effectivePrimaryRate,
    effectiveTotalRate,
    marginalRate: toRate(combinedMarginal.times(100)),
    scheduleSummaryLine: `${yearLabel} Canada · ${CA_PROVINCE_LABELS[province]} · Federal BPA C$${cfg.federalBpa.toLocaleString('en-CA')} · Combined Marginal ${(combinedMarginal.toNumber() * 100).toFixed(1)}%`,
    bracketBreakdown,
    periods,
    audit,
  };
}

export function calculateCanadaCapitalGains(
  cgInput: CapitalGainsInput,
  baseInput: UnifiedTaxInput,
  ordinaryResult: UnifiedTaxResult
): CapitalGainsResult {
  const year: TaxYear = baseInput.taxYear === 2026 ? 2026 : 2025;
  const cfg = CA_YEAR_CONFIGS[year];
  const province: CaProvince = baseInput.caProvince ?? 'ON';
  const provCfg = CA_PROVINCIAL_SCHEDULES[year][province] ?? CA_PROVINCIAL_SCHEDULES[year].ON;

  const stcg = decNonNegative(cgInput.shortTermGain);
  const ltcg = decNonNegative(cgInput.longTermGain);
  const rsu = decNonNegative(cgInput.rsuVestingValue);

  const baseTaxable = dec(ordinaryResult.taxableIncome);
  const fedFactor = province === 'QC' ? dec('0.835') : dec(1);

  const combinedTaxAt = (income: Decimal): Decimal => {
    const fed = computeProgressive(income, cfg.federalBrackets).times(fedFactor);
    const prov = computeProgressive(income, provCfg.brackets);
    return fed.plus(prov);
  };

  // RSU taxed as 100% ordinary employment income
  const taxBeforeRsu = combinedTaxAt(baseTaxable);
  const taxAfterRsu = combinedTaxAt(baseTaxable.plus(rsu));
  const rsuIncomeTax = decMax(dec(0), taxAfterRsu.minus(taxBeforeRsu));

  // Canada capital gains: 50% statutory inclusion rate (no short- vs long-term distinction)
  const totalCapitalGain = stcg.plus(ltcg);
  const taxableGain = totalCapitalGain.times(dec('0.50'));
  const excludedHalf = totalCapitalGain.minus(taxableGain);

  const taxAfterCg = combinedTaxAt(baseTaxable.plus(rsu).plus(taxableGain));
  const cgtTotal = decMax(dec(0), taxAfterCg.minus(taxAfterRsu));

  const stShare = totalCapitalGain.gt(0) ? stcg.div(totalCapitalGain) : dec(0);
  const shortTermTax = cgtTotal.times(stShare);
  const longTermTax = cgtTotal.minus(shortTermTax);

  const totalEquityTax = cgtTotal.plus(rsuIncomeTax);
  const totalEquityProceeds = totalCapitalGain.plus(rsu);
  const netEquityProceeds = decMax(dec(0), totalEquityProceeds.minus(totalEquityTax));
  const effectiveEquityRate = totalEquityProceeds.gt(0)
    ? toRate(totalEquityTax.div(totalEquityProceeds).times(100))
    : 0;

  return {
    country: 'CA',
    shortTermGain: toMoney(stcg),
    longTermGain: toMoney(ltcg),
    rsuVestingValue: toMoney(rsu),
    totalEquityProceeds: toMoney(totalEquityProceeds),
    exemptionApplied: toMoney(excludedHalf),
    shortTermTax: toMoney(shortTermTax),
    longTermTax: toMoney(longTermTax),
    surtaxOrCess: 0,
    surtaxLabel: '50% Inclusion Applied',
    rsuIncomeTax: toMoney(rsuIncomeTax),
    totalEquityTax: toMoney(totalEquityTax),
    netEquityProceeds: toMoney(netEquityProceeds),
    effectiveEquityRate,
    notes: [
      'Canada taxes 50% of realized capital gains at your combined federal and provincial marginal rates (regardless of holding period).',
      `Evaluated under ${CA_PROVINCE_LABELS[province]} provincial brackets stacked above your ordinary taxable income.`,
      'RSU vests are included 100% as T4 employment income at vesting fair market value.',
    ],
  };
}
