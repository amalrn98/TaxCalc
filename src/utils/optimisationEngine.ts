import type { LawfulOptimisationRecommendation } from '../domain/models';
import { dec, decMax, toMoney } from './decimalMath';
import { calculateUnifiedTaxes, type UnifiedTaxInput, type UnifiedTaxResult } from './taxEngine';

/**
 * Deterministic lawful tax optimisation evaluator (README §5.4).
 * Strictly separates zero-spend existing-arrangement savings from actions requiring
 * additional spending or liquidity lock-in, and evaluates every tax delta through
 * the decimal calculation engine (never LLM-generated math).
 */
export function evaluateLawfulOptimisations(
  input: UnifiedTaxInput,
  currentResult: UnifiedTaxResult
): LawfulOptimisationRecommendation[] {
  const recs: LawfulOptimisationRecommendation[] = [];

  if (input.country === 'IN') {
    // 1. Existing arrangement: New vs Old Regime switch (₹0 additional cash outlay)
    if (currentResult.indiaComparison) {
      const { recommendedRegime, savingsAmount, newRegimeTax, oldRegimeTax } =
        currentResult.indiaComparison;
      const isAlreadyOptimal = input.indiaRegime === recommendedRegime;
      recs.push({
        id: 'in-opt-regime-choice',
        jurisdiction: 'IN',
        title: isAlreadyOptimal
          ? `Optimal Tax Regime Active (${recommendedRegime === 'new' ? 'New Regime' : 'Old Regime'})`
          : `Switch to ${recommendedRegime === 'new' ? 'New Tax Regime (u/s 115BAC)' : 'Old Tax Regime'}`,
        actionType: 'existing_arrangement',
        estimatedTaxSavings: isAlreadyOptimal ? 0 : savingsAmount,
        requiredCashOutflow: 0,
        netCashFlowImpactFirstYear: isAlreadyOptimal ? 0 : savingsAmount,
        eligible: true,
        eligibilityReason: isAlreadyOptimal
          ? `Your current ${recommendedRegime === 'new' ? 'New' : 'Old'} Regime selection already yields the lower liability (₹${Math.min(newRegimeTax, oldRegimeTax).toLocaleString('en-IN')}).`
          : `Based on your already-declared deductions, electing the ${recommendedRegime === 'new' ? 'New' : 'Old'} Regime lowers tax without spending any extra money.`,
        liquidityAndLockIn: 'Immediate cash-flow improvement with zero lock-in or extra investment.',
        risksAndConditions: [
          'Salaried individuals without business income can choose between Old and New regimes annually before the ITR due date.',
          'Individuals with business/profession income face restrictions when switching back from Old to New u/s 115BAC(6).',
        ],
        statutoryReference: 'Income-tax Act, 1961 — Section 115BAC(1A) & (6)',
        ruleId: 'IN-RULE-SLABS-NEW-2025',
      });
    }

    // 2. Additional spending / lock-in: Section 80C gap (Old Regime only)
    const remaining80C = Math.max(0, 150000 - Math.max(0, input.indiaSection80C));
    const sim80CInput: UnifiedTaxInput = {
      ...input,
      indiaRegime: 'old',
      indiaSection80C: 150000,
    };
    const sim80CResult = calculateUnifiedTaxes(sim80CInput);
    const baselineOld = currentResult.indiaComparison?.oldRegimeTax ?? currentResult.totalTax;
    const taxSaved80C = toMoney(decMax(dec(0), dec(baselineOld).minus(dec(sim80CResult.totalTax))));
    const oldWouldBeatNew =
      sim80CResult.totalTax < (currentResult.indiaComparison?.newRegimeTax ?? Infinity);

    const effectiveTaxSaved80C = remaining80C > 0 && oldWouldBeatNew ? taxSaved80C : 0;

    recs.push({
      id: 'in-opt-80c',
      jurisdiction: 'IN',
      title: 'Utilise Remaining Section 80C Allowance (Old Regime)',
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: effectiveTaxSaved80C,
      requiredCashOutflow: remaining80C,
      netCashFlowImpactFirstYear: toMoney(dec(effectiveTaxSaved80C).minus(dec(remaining80C))),
      eligible: remaining80C > 0 && oldWouldBeatNew,
      eligibilityReason:
        remaining80C === 0
          ? 'Section 80C ₹1,50,000 cap is already fully utilised.'
          : !oldWouldBeatNew
            ? 'Not recommended: Even with full ₹1,50,000 Section 80C utilisation, the New Regime remains lower-tax with zero cash lock-in.'
            : `Contributing ₹${remaining80C.toLocaleString('en-IN')} under Old Regime reduces Old Regime tax by ₹${taxSaved80C.toLocaleString('en-IN')}.`,
      liquidityAndLockIn:
        'High lock-in: ELSS (3 years), Tax-Saver FD (5 years), PPF (15 years). Do not commit solely for a tax deduction.',
      risksAndConditions: [
        'Section 80C deductions are disallowed under the New Tax Regime u/s 115BAC(1A).',
        'Lock-in reduces near-term liquidity; evaluate expected post-tax return versus your emergency fund and goals.',
      ],
      statutoryReference: 'Income-tax Act, 1961 — Section 80C',
      ruleId: 'IN-RULE-SLABS-OLD-2025',
    });

    // 3. Additional spending / lock-in: Section 80CCD(1B) NPS (Old Regime)
    const npsCap = 50000;
    const simNpsInput: UnifiedTaxInput = {
      ...input,
      indiaRegime: 'old',
      indiaOtherDeductions: Math.max(0, input.indiaOtherDeductions) + npsCap,
    };
    const simNpsResult = calculateUnifiedTaxes(simNpsInput);
    const npsDelta = toMoney(decMax(dec(0), dec(baselineOld).minus(dec(simNpsResult.totalTax))));
    const npsBeatsNew =
      simNpsResult.totalTax < (currentResult.indiaComparison?.newRegimeTax ?? Infinity);
    const effectiveNpsTaxSaved = npsBeatsNew ? npsDelta : 0;

    recs.push({
      id: 'in-opt-nps-80ccd1b',
      jurisdiction: 'IN',
      title: 'Voluntary NPS Tier-I Contribution (Section 80CCD(1B))',
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: effectiveNpsTaxSaved,
      requiredCashOutflow: npsCap,
      netCashFlowImpactFirstYear: toMoney(dec(effectiveNpsTaxSaved).minus(dec(npsCap))),
      eligible: npsBeatsNew && npsDelta > 0,
      eligibilityReason: npsBeatsNew
        ? `An extra ₹50,000 voluntary NPS Tier-I deposit reduces Old Regime tax by ₹${npsDelta.toLocaleString('en-IN')}.`
        : 'Not tax-advantageous under New Regime: Voluntary Section 80CCD(1B) is disallowed in New Regime (note: Employer NPS u/s 80CCD(2) up to 14% of basic+DA is eligible in New Regime).',
      liquidityAndLockIn:
        'Very high lock-in: Funds are locked until age 60, with mandatory annuity purchase rules on exit.',
      risksAndConditions: [
        'Only suitable for long-horizon retirement savings, not short-term liquidity.',
        'If salaried under New Regime, check employer-contributed NPS u/s 80CCD(2) instead (up to 14% of Basic + DA for private/govt employees from FY 2024-25).',
      ],
      statutoryReference: 'Income-tax Act, 1961 — Section 80CCD(1B) & 80CCD(2)',
      ruleId: 'IN-RULE-SLABS-OLD-2025',
    });
  } else if (input.country === 'US') {
    // 1. Existing arrangement: Standard vs Itemized check
    const altType = input.deductionType === 'standard' ? 'itemized' : 'standard';
    const altResult = calculateUnifiedTaxes({ ...input, deductionType: altType });
    const diff = toMoney(dec(currentResult.totalTax).minus(dec(altResult.totalTax)));
    recs.push({
      id: 'us-opt-deduction-method',
      jurisdiction: 'US',
      title:
        diff > 0
          ? `Switch to ${altType === 'itemized' ? 'Itemized' : 'Standard'} Deduction`
          : `Optimal Deduction Method Active (${input.deductionType === 'itemized' ? 'Itemized' : 'Standard'})`,
      actionType: 'existing_arrangement',
      estimatedTaxSavings: diff > 0 ? diff : 0,
      requiredCashOutflow: 0,
      netCashFlowImpactFirstYear: diff > 0 ? diff : 0,
      eligible: true,
      eligibilityReason:
        diff > 0
          ? `Switching to ${altType} deduction saves $${diff.toLocaleString('en-US')} with zero additional cash outlay.`
          : 'Your current deduction method already produces the lower estimated federal liability.',
      liquidityAndLockIn: 'Zero cash outlay and zero lock-in.',
      risksAndConditions: [
        'Itemized deductions require substantiating receipts and are subject to statutory caps (e.g., SALT cap).',
      ],
      statutoryReference: 'Internal Revenue Code §63',
      ruleId: 'US-RULE-FED-BRACKETS-2026',
    });

    // 2. Additional spending / lock-in: 401(k) Pre-Tax Headroom (2025/2026 illustrative $23,500 limit)
    const limit401k = 23500;
    const headroom = Math.max(0, limit401k - Math.max(0, input.preTaxRetirement));
    const addAmount = Math.min(headroom, 5000);
    const sim401k = calculateUnifiedTaxes({
      ...input,
      preTaxRetirement: Math.max(0, input.preTaxRetirement) + addAmount,
    });
    const saved401k = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(sim401k.totalTax))));

    recs.push({
      id: 'us-opt-401k',
      jurisdiction: 'US',
      title: `Increase Pre-Tax 401(k) Contribution (+$${addAmount.toLocaleString('en-US')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: saved401k,
      requiredCashOutflow: addAmount,
      netCashFlowImpactFirstYear: toMoney(dec(saved401k).minus(dec(addAmount))),
      eligible: addAmount > 0 && saved401k > 0,
      eligibilityReason:
        addAmount > 0
          ? `Deferring an extra $${addAmount.toLocaleString('en-US')} pre-tax saves an estimated $${saved401k.toLocaleString('en-US')} in current-year federal/state tax.`
          : 'You are already at or above the illustrative $23,500 employee deferral benchmark.',
      liquidityAndLockIn:
        'Locked until age 59½ (10% early withdrawal penalty plus ordinary income tax on early distributions).',
      risksAndConditions: [
        'Pre-tax contributions defer—not eliminate—income tax; withdrawals in retirement are taxed as ordinary income.',
        'Does not reduce FICA Social Security/Medicare payroll taxes.',
      ],
      statutoryReference: 'Internal Revenue Code §401(k) & §402(g)',
      ruleId: 'US-RULE-FED-BRACKETS-2026',
    });
  } else {
    // UK: Personal Allowance £100k–£125,140 60% effective marginal tax trap mitigation via Pension
    const inTaperZone =
      currentResult.adjustedGrossIncome > 100000 && currentResult.adjustedGrossIncome <= 135000;
    const excessOver100k = Math.max(0, currentResult.adjustedGrossIncome - 100000);
    const suggestedPension = inTaperZone ? Math.min(excessOver100k, 25140) : 4000;
    const simPension = calculateUnifiedTaxes({
      ...input,
      ukPension: Math.max(0, input.ukPension) + suggestedPension,
    });
    const taxSaved = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(simPension.totalTax))));

    recs.push({
      id: 'uk-opt-pension-taper',
      jurisdiction: 'UK',
      title: inTaperZone
        ? 'Restore Tapered Personal Allowance via Pension Contribution'
        : `Additional UK Pension Contribution (+£${suggestedPension.toLocaleString('en-GB')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: taxSaved,
      requiredCashOutflow: suggestedPension,
      netCashFlowImpactFirstYear: toMoney(dec(taxSaved).minus(dec(suggestedPension))),
      eligible: taxSaved > 0,
      eligibilityReason: inTaperZone
        ? `Your adjusted net income sits in the £100k–£125,140 Personal Allowance taper band (60%+ effective marginal rate). Contributing £${suggestedPension.toLocaleString('en-GB')} saves £${taxSaved.toLocaleString('en-GB')} in tax.`
        : `Contributing an additional £${suggestedPension.toLocaleString('en-GB')} to a registered pension saves an estimated £${taxSaved.toLocaleString('en-GB')} in income tax.`,
      liquidityAndLockIn:
        'Locked until Normal Minimum Pension Age (55, rising to 57 from April 2028).',
      risksAndConditions: [
        'Subject to HMRC £60,000 Annual Allowance (and tapered allowance above £260,000 threshold income).',
        'Assess liquidity needs before locking cash in a pension wrapper.',
      ],
      statutoryReference: 'Income Tax Act 2007 s.35 & Finance Act 2004 (Pension Relief)',
      ruleId: 'UK-RULE-PA-TAPER-2026',
    });
  }

  return recs;
}
