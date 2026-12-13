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
import {
  extractGroundingSources,
  parseSecondOpinionResponse,
  redactSensitiveText,
} from '../../server/ai/provider';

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
  assert.equal(zeroTaxRes.audit.engineVersion, '2.1.0-decimal');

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
  assert.equal(marginalRes.secondaryTax, 400);
  assert.equal(marginalRes.totalTax, 10400);
});

test('US 2026 Verified Federal + Statutory Progressive California & Texas State Engines', () => {
  const caRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'US',
    taxYear: 2026,
    grossIncome: 95000,
    preTaxRetirement: 6000,
    deductionType: 'standard',
    usStateCode: 'CA',
    isSelfEmployed: false,
  });
  assert.equal(caRes.adjustedGrossIncome, 89000);
  assert.equal(caRes.taxableIncome, 72900);
  assert.equal(caRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
  // Federal: 10% of 12400 (1240) + 12% of 38000 (4560) + 22% of 22500 (4950) = 10750
  assert.equal(caRes.primaryTax, 10750);
  assert.equal(caRes.secondaryTax, 7267.5);
  // CA FTB progressive on (89000 - 5540 = 83460): > 0 and strictly progressive
  assert.ok(caRes.tertiaryTax > 4000 && caRes.tertiaryTax < 5500);

  const txRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'US',
    taxYear: 2026,
    grossIncome: 95000,
    preTaxRetirement: 6000,
    usStateCode: 'TX',
    isSelfEmployed: false,
  });
  assert.equal(txRes.tertiaryTax, 0);
  assert.equal(txRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
});

test('UK Verified HMRC 2025/26 Personal Allowance taper & Scotland 6-band schedule', () => {
  const taperRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'UK',
    grossIncome: 125140,
    ukPension: 0,
    ukRegion: 'england_wales_ni',
    ukStudentLoan: 'none',
  });
  assert.equal(taperRes.ukPersonalAllowance, 0);
  assert.equal(taperRes.taxableIncome, 125140);
  assert.equal(taperRes.audit.coverageLevel, 'Verified Calculation & Optimisation');

  const scotRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'UK',
    grossIncome: 75000,
    ukPension: 0,
    ukRegion: 'scotland',
    ukStudentLoan: 'none',
  });
  assert.equal(scotRes.bracketBreakdown.length, 6);
  assert.equal(scotRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
});

test('Canada Verified CRA 2025 Federal + Ontario Surtax, Quebec 16.5% Abatement & CPP/EI', () => {
  const onRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'CA',
    taxYear: 2025,
    grossIncome: 150000,
    caProvince: 'ON',
    caRrsp: 10000,
    caFhsa: 8000,
    isSelfEmployed: false,
  });
  assert.equal(onRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
  assert.equal(onRes.preTaxSavings, 18000);
  assert.ok(onRes.primaryTax > 15000);
  assert.ok(onRes.secondaryTax > 8000);
  assert.ok(onRes.tertiaryTax > 5000); // CPP + CPP2 + EI
  assert.equal(onRes.secondaryTaxSublabel, 'Incl. ON Surtax');

  // Quebec 16.5% federal abatement lowers federal tax relative to Ontario at same income
  const qcRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'CA',
    taxYear: 2025,
    grossIncome: 150000,
    caProvince: 'QC',
    caRrsp: 10000,
    caFhsa: 8000,
    isSelfEmployed: false,
  });
  assert.equal(qcRes.audit.coverageLevel, 'Verified Calculation & Optimisation');
  assert.ok(qcRes.primaryTax < onRes.primaryTax);
});

test('Australia Verified ATO Stage 3 Brackets, LITO, 2% Medicare Levy, MLS & HELP', () => {
  // Low-income check: A$35,000 gets full LITO ($700)
  const lowRes = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'AU',
    taxYear: 2025,
    grossIncome: 35000,
    auSuperSacrifice: 0,
    auHasPrivateHospitalCover: true,
    auHasHelpDebt: false,
  });
  // Raw Stage 3 tax: (35000 - 18200) * 16% = 2688; minus LITO 700 = 1988
  assert.equal(lowRes.primaryTax, 1988);
  assert.equal(lowRes.creditsOrRebateApplied, 700);
  assert.equal(lowRes.secondaryTax, 700); // 2% Medicare Levy on 35000
  assert.equal(lowRes.audit.coverageLevel, 'Verified Calculation & Optimisation');

  // High-income MLS + HELP check at A$130,000 without private hospital cover
  const highNoCover = calculateUnifiedTaxes({
    ...DEFAULT_UNIFIED_INPUT,
    country: 'AU',
    taxYear: 2025,
    grossIncome: 130000,
    auSuperSacrifice: 0,
    auHasPrivateHospitalCover: false,
    auHasHelpDebt: true,
  });
  // Medicare Levy 2% (2600) + MLS 1.25% (1625) = 4225
  assert.equal(highNoCover.secondaryTax, 4225);
  // HELP FY 2025-26 marginal: 8700 + (130000 - 125000)*0.17 = 9550
  assert.equal(highNoCover.tertiaryTax, 9550);
});

test('Capital Gains & Quarterly Planner compute accurately across IN, CA, and AU', () => {
  const inBase = calculateUnifiedTaxes({ ...DEFAULT_UNIFIED_INPUT, country: 'IN', grossIncome: 1800000 });
  const inCg = calculateCapitalGains(
    { shortTermGain: 100000, longTermGain: 225000, rsuVestingValue: 0 },
    { ...DEFAULT_UNIFIED_INPUT, country: 'IN', grossIncome: 1800000 },
    inBase
  );
  assert.equal(inCg.exemptionApplied, 125000);
  assert.equal(inCg.totalEquityTax, 33800);

  // Canada 50% inclusion
  const caBase = calculateUnifiedTaxes({ ...DEFAULT_UNIFIED_INPUT, country: 'CA', grossIncome: 115000 });
  const caCg = calculateCapitalGains(
    { shortTermGain: 10000, longTermGain: 30000, rsuVestingValue: 0 },
    { ...DEFAULT_UNIFIED_INPUT, country: 'CA', grossIncome: 115000 },
    caBase
  );
  assert.equal(caCg.exemptionApplied, 20000); // 50% excluded

  // Australia 50% LTCG discount
  const auBase = calculateUnifiedTaxes({ ...DEFAULT_UNIFIED_INPUT, country: 'AU', grossIncome: 110000 });
  const auCg = calculateCapitalGains(
    { shortTermGain: 0, longTermGain: 40000, rsuVestingValue: 0 },
    { ...DEFAULT_UNIFIED_INPUT, country: 'AU', grossIncome: 110000 },
    auBase
  );
  assert.equal(auCg.exemptionApplied, 20000); // 50% CGT discount

  const auQ = calculateQuarterlyPlan(
    { annualBusinessRevenue: 150000, businessExpenses: 20000, alreadyPaidTaxes: 4000, targetReservePercent: 28 },
    { ...DEFAULT_UNIFIED_INPUT, country: 'AU', taxYear: 2025 }
  );
  assert.equal(auQ.installments.length, 4);
  assert.ok(auQ.installments[0].dueDate.includes('October 28'));
});

test('5-Country Global Tax Residency Engine evaluates IN, US, UK, CA & AU and flags dual residency', () => {
  const dual = evaluateGlobalResidency({
    ...DEFAULT_RESIDENCY_FACTS,
    indiaDaysCurrentYear: 190,
    indiaDaysPrior7Years: 1000,
    indiaResidentYearsInPrior10: 5,
    caDaysCurrentYear: 190,
    auDaysCurrentYear: 0,
    usDaysCurrentYear: 10,
    ukDaysCurrentYear: 0,
  });
  assert.equal(dual.determinations.length, 5);
  assert.equal(dual.determinations.find((d) => d.jurisdiction === 'IN')?.statusCode, 'ROR');
  assert.equal(dual.determinations.find((d) => d.jurisdiction === 'CA')?.statusCode, 'CA_DEEMED_RESIDENT');
  assert.equal(dual.determinations.find((d) => d.jurisdiction === 'AU')?.statusCode, 'AU_FOREIGN_RESIDENT');
  assert.equal(dual.dualResidencyDetected, true);
  assert.ok(dual.tieBreakerNotice?.includes('DTAA') && dual.tieBreakerNotice?.includes('Article 4'));
});

test('Lawful Optimisation preserves Year-1 cash-flow invariant across all 5 verified jurisdictions', () => {
  const countries = ['IN', 'US', 'UK', 'CA', 'AU'] as const;
  for (const country of countries) {
    const sampleInput = {
      ...DEFAULT_UNIFIED_INPUT,
      country,
      grossIncome: country === 'IN' ? 1800000 : 120000,
      indiaRegime: 'old' as const,
      auHasPrivateHospitalCover: false,
    };
    const res = calculateUnifiedTaxes(sampleInput);
    const recs = evaluateLawfulOptimisations(sampleInput, res);
    assert.ok(recs.length >= 2, `Expected >=2 lawful optimisation recommendations for ${country}`);
    for (const r of recs) {
      assert.ok(
        Math.abs(r.netCashFlowImpactFirstYear - (r.estimatedTaxSavings - r.requiredCashOutflow)) < 0.01,
        `Cash flow invariant failed for ${country}:${r.id}`
      );
    }
  }
});

test('Document parser supports all 5 synthetic jurisdiction samples and keeps items unverified', () => {
  assert.equal(SAMPLE_TAX_DOCUMENTS.length, 5);
  for (const sample of SAMPLE_TAX_DOCUMENTS) {
    const parsed = parseStructuredTaxDocumentLocally(
      sample.rawText,
      sample.fileName,
      sample.country,
      sample.documentType
    );
    assert.ok(parsed.length >= 3, `Expected >=3 rows for ${sample.id}`);
    assert.ok(parsed.every((item) => item.status === 'extracted'));
  }
});

test('Draft Return Builder & CSV export produce Verified packages for all 5 jurisdictions', () => {
  const residency = evaluateGlobalResidency(DEFAULT_RESIDENCY_FACTS);
  for (const country of ['IN', 'US', 'UK', 'CA', 'AU'] as const) {
    const inp = { ...DEFAULT_UNIFIED_INPUT, country };
    const res = calculateUnifiedTaxes(inp);
    const draft = buildDraftReturnPackage(inp, res, [], residency);
    assert.equal(draft.coverageLevel, 'Verified Calculation & Optimisation');
    assert.equal(draft.engineVersion, '2.1.0-decimal');
    assert.ok(draft.lines.length >= 5);

    const csv = buildCsvSummary(inp, res);
    assert.ok(csv.includes('2.1.0-decimal'));
    assert.ok(csv.includes('Verified Calculation & Optimisation'));
  }
});

test('Server PII redactor strips emails, SSN, India PAN, CA SIN / AU TFN, and phone numbers', () => {
  const raw =
    'Taxpayer john.doe@example.com PAN ABCDE1234F SSN 123-45-6789 SIN 123-456-789 Phone 555-234-5678 earned 1800000';
  const result = redactSensitiveText(raw);
  assert.equal(result.redactionCount, 5);
  assert.ok(!result.sanitizedText.includes('john.doe@example.com'));
  assert.ok(!result.sanitizedText.includes('ABCDE1234F'));
  assert.ok(!result.sanitizedText.includes('123-45-6789'));
  assert.ok(!result.sanitizedText.includes('123-456-789'));
  assert.ok(result.sanitizedText.includes('1800000'));
});

test('Second-opinion parser handles fenced JSON, prose fallback, and deduplicates safe HTTPS grounding URLs', () => {
  const chunks = [
    { web: { title: 'IRS 2026 Brackets', uri: 'https://www.irs.gov/newsroom/2026' } },
    { web: { title: 'Duplicate IRS Link', uri: 'https://www.irs.gov/newsroom/2026' } },
    { web: { title: 'Unsafe Script URL', uri: 'javascript:alert(1)' } },
    { web: { title: 'CRA Federal Rates', uri: 'https://www.canada.ca/en/revenue-agency.html' } },
  ];

  const sources = extractGroundingSources(chunks);
  assert.equal(sources.length, 2);
  assert.equal(sources[0].uri, 'https://www.irs.gov/newsroom/2026');
  assert.equal(sources[1].uri, 'https://www.canada.ca/en/revenue-agency.html');

  const fencedResponse = [
    '```json',
    JSON.stringify({
      verdict: 'confirmed_current',
      headline: 'Matches FY 2025-26 Finance Act 2025 New Regime',
      summary: 'All slabs, ₹75,000 standard deduction, and 4% cess match current statutory law.',
      arithmeticAndRuleCheck: ['Section 115BAC(1A) slabs verified.'],
      latestStatutoryUpdates: ['Finance Act 2025 increased 87A rebate ceiling to ₹12L.'],
      watchouts: ['Verify employer NPS contributions separately.'],
    }),
    '```',
  ].join('\n');

  const parsedJson = parseSecondOpinionResponse(fencedResponse, chunks);
  assert.equal(parsedJson.verdict, 'confirmed_current');
  assert.equal(parsedJson.sources.length, 2);
  assert.equal(parsedJson.arithmeticAndRuleCheck.length, 1);

  const parsedProse = parseSecondOpinionResponse(
    'Your calculation aligns with the latest 2025/26 statutory tax thresholds.',
    chunks
  );
  assert.equal(parsedProse.verdict, 'verify_assumptions');
  assert.ok(parsedProse.summary.includes('2025/26'));
  assert.equal(parsedProse.sources.length, 2);
});
