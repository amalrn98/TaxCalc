import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCsvSummary,
  calculateCapitalGains,
  calculateQuarterlyPlan,
  calculateUnifiedTaxes,
  DEFAULT_UNIFIED_INPUT,
} from './taxEngine';
import {
  DEFAULT_RESIDENCY_FACTS,
  evaluateGlobalResidency,
} from '../jurisdictions/residencyEngine';
import { evaluateLawfulOptimisations } from './optimisationEngine';
import {
  parseStructuredTaxDocumentLocally,
  SAMPLE_TAX_DOCUMENTS,
} from './documentParser';
import { buildDraftReturnPackage } from './returnBuilder';
import { redactSensitiveText } from '../../server/ai/provider';

test('India FY 2025-26 New Regime: 87A zero tax at ₹12.75L gross and marginal relief at ₹12.85L', () => {
  const zeroTaxRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'IN',
    taxYear: 2025,
    grossIncome: 1275000,
    indiaRegime: 'new',
    isSelfEmployed: false,
  });
  assert.equal(zeroTaxRes.appliedDeduction, 75000);
  assert.equal(zeroTaxRes.taxableIncome, 1200000);
  assert.equal(zeroTaxRes.primaryTax, 0);
  assert.equal(zeroTaxRes.totalTax, 0);
  assert.equal(zeroTaxRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
  assert.equal(zeroTaxRes.audit.engineVersion, '2.0.0-decimal');

  // Marginal relief just above ₹12L taxable (gross ₹12,85,000 -> taxable ₹12,10,000 -> excess ₹10,000)
  const marginalRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'IN',
    taxYear: 2025,
    grossIncome: 1285000,
    indiaRegime: 'new',
    isSelfEmployed: false,
  });
  assert.equal(marginalRes.taxableIncome, 1210000);
  assert.equal(marginalRes.primaryTax, 10000);
  assert.equal(marginalRes.secondaryTax, 400); // 4% cess on ₹10,000
  assert.equal(marginalRes.totalTax, 10400);
});

test('India Old vs New Regime comparison recommends lower-tax regime accurately', () => {
  const res = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'IN',
    grossIncome: 1800000,
    indiaRegime: 'old',
    indiaSection80C: 150000,
    indiaSection80D: 25000,
    indiaHraExemption: 180000,
    indiaOtherDeductions: 50000,
  });
  assert.ok(res.indiaComparison);
  assert.equal(res.indiaComparison.recommendedRegime, 'new');
  assert.ok(res.indiaComparison.savingsAmount > 0);
});

test('US 2026 Single W-2 decimal calculation & Illustrative coverage label', () => {
  const res = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'US',
    taxYear: 2026,
    grossIncome: 95000,
    preTaxRetirement: 6000,
    deductionType: 'standard',
    stateTaxRate: 5.0,
    isSelfEmployed: false,
  });
  assert.equal(res.adjustedGrossIncome, 89000);
  assert.equal(res.taxableIncome, 72900);
  assert.equal(res.audit.coverageLevel, 'Illustrative');
  // 10% of 12400 (1240) + 12% of 38000 (4560) + 22% of 22500 (4950) = 10750
  assert.equal(res.primaryTax, 10750);
  assert.equal(res.secondaryTax, 7267.5);
  assert.equal(res.tertiaryTax, 3645);
});

test('UK Personal Allowance tapers to £0 at £125,140', () => {
  const res = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'UK',
    grossIncome: 125140,
    ukPension: 0,
    ukRegion: 'england_wales_ni',
    ukStudentLoan: 'none',
  });
  assert.equal(res.ukPersonalAllowance, 0);
  assert.equal(res.taxableIncome, 125140);
  assert.equal(res.audit.coverageLevel, 'Illustrative');
});

test('Capital Gains & Quarterly Planner compute accurately with Decimal arithmetic', () => {
  const inBase = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'IN',
    grossIncome: 1800000,
  });
  const inCg = calculateCapitalGains(
    { shortTermGain: 100000, longTermGain: 225000, rsuVestingValue: 0 },
    { ...DEFAULT_UNIFIED_INPUT, country: 'IN', grossIncome: 1800000 },
    inBase
  );
  assert.equal(inCg.exemptionApplied, 125000);
  assert.equal(inCg.shortTermTax, 20000);
  assert.equal(inCg.longTermTax, 12500);
  assert.equal(inCg.surtaxOrCess, 1300);
  assert.equal(inCg.totalEquityTax, 33800);

  const qPlan = calculateQuarterlyPlan(
    {
      annualBusinessRevenue: 2400000,
      businessExpenses: 400000,
      alreadyPaidTaxes: 50000,
      targetReservePercent: 22,
    },
    { ...DEFAULT_UNIFIED_INPUT, country: 'IN', taxYear: 2025 }
  );
  assert.equal(qPlan.netBusinessProfit, 2000000);
  assert.equal(qPlan.installments.length, 4);
  assert.equal(qPlan.installments[0].cumulativePercent, 15);
});

test('Global Tax Residency Engine separates facts, evaluates ROR/RNOR/NR & US SPT, and flags dual residency', () => {
  const dual = evaluateGlobalResidency({
    ...DEFAULT_RESIDENCY_FACTS,
    indiaDaysCurrentYear: 190,
    indiaDaysPrior7Years: 1000,
    indiaResidentYearsInPrior10: 5,
    usDaysCurrentYear: 195,
    usDaysPriorYear1: 0,
    usDaysPriorYear2: 0,
    ukDaysCurrentYear: 10,
  });
  const inDet = dual.determinations.find((d) => d.jurisdiction === 'IN');
  const usDet = dual.determinations.find((d) => d.jurisdiction === 'US');
  const ukDet = dual.determinations.find((d) => d.jurisdiction === 'UK');

  assert.equal(inDet?.statusCode, 'ROR');
  assert.equal(usDet?.statusCode, 'US_RESIDENT_SPT');
  assert.equal(ukDet?.statusCode, 'UK_NONRESIDENT');
  assert.equal(dual.dualResidencyDetected, true);
  assert.ok(dual.tieBreakerNotice?.includes('DTAA') && dual.tieBreakerNotice?.includes('Article 4'));

  // India RNOR test (190 days current year, but only 1/10 prior resident years)
  const rnorEval = evaluateGlobalResidency({
    ...DEFAULT_RESIDENCY_FACTS,
    indiaDaysCurrentYear: 190,
    indiaResidentYearsInPrior10: 1,
    usDaysCurrentYear: 10,
    ukDaysCurrentYear: 0,
  });
  assert.equal(
    rnorEval.determinations.find((d) => d.jurisdiction === 'IN')?.statusCode,
    'RNOR'
  );
  assert.equal(rnorEval.dualResidencyDetected, false);
});

test('Lawful Optimisation separates zero-spend existing elections from lock-in/spending actions', () => {
  const oldInput = {
    ...DEFAULT_UNIFIED_INPUT,
    country: 'IN' as const,
    grossIncome: 1800000,
    indiaRegime: 'old' as const,
  };
  const oldResult = calculateUnifiedTaxes(oldInput);
  const recs = evaluateLawfulOptimisations(oldInput, oldResult);

  const zeroSpend = recs.find((r) => r.actionType === 'existing_arrangement');
  const lockIn = recs.filter((r) => r.actionType === 'additional_spending_or_lockin');
  assert.ok(zeroSpend);
  assert.equal(zeroSpend.requiredCashOutflow, 0);
  assert.ok(zeroSpend.estimatedTaxSavings > 0);
  assert.ok(lockIn.length >= 1);
  assert.ok(lockIn.every((r) => r.liquidityAndLockIn.length > 0));
  assert.ok(
    recs.every(
      (r) => Math.abs(r.netCashFlowImpactFirstYear - (r.estimatedTaxSavings - r.requiredCashOutflow)) < 0.01
    )
  );
});

test('Offline document parser keeps extracted observations unverified with provenance', () => {
  const sample = SAMPLE_TAX_DOCUMENTS[0];
  const parsed = parseStructuredTaxDocumentLocally(
    sample.rawText,
    sample.fileName,
    sample.country,
    sample.documentType
  );
  assert.equal(parsed.length, 5);
  assert.ok(parsed.every((item) => item.status === 'extracted'));
  assert.equal(parsed[0].extractedAmount, '2150000.00');
  assert.equal(parsed[0].pageOrLineRef, 'Part B Line 1(d)');
});

test('Draft Return Builder & CSV export include engine version and applied rule IDs', () => {
  const res = calculateUnifiedTaxes(DEFAULT_UNIFIED_INPUT);
  const residency = evaluateGlobalResidency(DEFAULT_RESIDENCY_FACTS);
  const draft = buildDraftReturnPackage(DEFAULT_UNIFIED_INPUT, res, [], residency);

  assert.equal(draft.schemaName, 'ITR-1 (Sahaj) / ITR-2 Draft Schedule');
  assert.equal(draft.engineVersion, '2.0.0-decimal');
  assert.ok(draft.lines.length >= 5);

  const csv = buildCsvSummary(DEFAULT_UNIFIED_INPUT, res);
  assert.ok(csv.includes('2.0.0-decimal'));
  assert.ok(csv.includes('IN-RULE-87A-2025'));
});

test('Server PII redactor strips emails, SSN, India PAN, and phone numbers before AI processing', () => {
  const raw =
    'Taxpayer john.doe@example.com PAN ABCDE1234F SSN 123-45-6789 Phone 555-234-5678 earned 1800000';
  const result = redactSensitiveText(raw);
  assert.equal(result.redactionCount, 4);
  assert.ok(!result.sanitizedText.includes('john.doe@example.com'));
  assert.ok(!result.sanitizedText.includes('ABCDE1234F'));
  assert.ok(!result.sanitizedText.includes('123-45-6789'));
  assert.ok(result.sanitizedText.includes('1800000'));
});
