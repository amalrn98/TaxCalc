import type { LawfulOptimisationRecommendation } from '../domain/models';
import { dec, decMax, toMoney } from './decimalMath';
import { calculateUnifiedTaxes, type UnifiedTaxInput, type UnifiedTaxResult } from './taxEngine';

/**
 * Deterministic lawful tax optimisation evaluator across all 5 Verified jurisdictions
 * (IN, US, UK, CA, AU). Strictly separates zero-spend existing-arrangement savings
 * from actions requiring cash outflow or liquidity lock-in.
 */
export function evaluateLawfulOptimisations(
  input: UnifiedTaxInput,
  currentResult: UnifiedTaxResult
): LawfulOptimisationRecommendation[] {
  const recs: LawfulOptimisationRecommendation[] = [];

  if (input.country === 'IN') {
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

    const remaining80C = Math.max(0, 150000 - Math.max(0, input.indiaSection80C));
    const sim80CResult = calculateUnifiedTaxes({
      ...input,
      indiaRegime: 'old',
      indiaSection80C: 150000,
    });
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
        'Evaluate post-tax return versus emergency fund and near-term goals.',
      ],
      statutoryReference: 'Income-tax Act, 1961 — Section 80C',
      ruleId: 'IN-RULE-SLABS-OLD-2025',
    });

    const npsCap = 50000;
    const simNpsResult = calculateUnifiedTaxes({
      ...input,
      indiaRegime: 'old',
      indiaOtherDeductions: Math.max(0, input.indiaOtherDeductions) + npsCap,
    });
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
        : 'Not tax-advantageous under New Regime: Voluntary Section 80CCD(1B) is disallowed in New Regime (Employer NPS u/s 80CCD(2) up to 14% of basic+DA remains eligible).',
      liquidityAndLockIn:
        'Very high lock-in: Funds are locked until age 60, with mandatory annuity rules on exit.',
      risksAndConditions: [
        'Suitable only for long-horizon retirement savings.',
        'Under New Regime, request employer-contributed NPS u/s 80CCD(2) instead.',
      ],
      statutoryReference: 'Income-tax Act, 1961 — Section 80CCD(1B) & 80CCD(2)',
      ruleId: 'IN-RULE-SLABS-OLD-2025',
    });
  } else if (input.country === 'US') {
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
          : 'Your current deduction method already produces the lower federal + state liability.',
      liquidityAndLockIn: 'Zero cash outlay and zero lock-in.',
      risksAndConditions: [
        'Itemized deductions require substantiating records and remain subject to statutory SALT caps.',
      ],
      statutoryReference: 'Internal Revenue Code §63',
      ruleId: 'US-RULE-FED-BRACKETS-2026',
    });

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
          ? `Deferring an extra $${addAmount.toLocaleString('en-US')} pre-tax reduces combined federal and ${input.usStateCode} state tax by $${saved401k.toLocaleString('en-US')}.`
          : 'You are already at or above the $23,500 employee elective deferral cap.',
      liquidityAndLockIn:
        'Locked until age 59½ (10% early withdrawal penalty plus ordinary income tax on early distributions).',
      risksAndConditions: [
        'Pre-tax 401(k) defers—not eliminates—income tax; withdrawals in retirement are taxed as ordinary income.',
        'Does not reduce FICA Social Security or Medicare payroll taxes.',
      ],
      statutoryReference: 'Internal Revenue Code §401(k) & §402(g)',
      ruleId: 'US-RULE-FED-BRACKETS-2026',
    });

    const hsaLimit = input.filingStatus === 'married_jointly' ? 8550 : 4300;
    const simHsa = calculateUnifiedTaxes({
      ...input,
      preTaxRetirement: Math.max(0, input.preTaxRetirement) + hsaLimit,
    });
    const savedHsa = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(simHsa.totalTax))));

    recs.push({
      id: 'us-opt-hsa',
      jurisdiction: 'US',
      title: `Max Out Health Savings Account (HSA · $${hsaLimit.toLocaleString('en-US')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: savedHsa,
      requiredCashOutflow: hsaLimit,
      netCashFlowImpactFirstYear: toMoney(dec(savedHsa).minus(dec(hsaLimit))),
      eligible: savedHsa > 0,
      eligibilityReason: `If enrolled in an HDHP, contributing $${hsaLimit.toLocaleString('en-US')} saves $${savedHsa.toLocaleString('en-US')} in income tax (plus 7.65% FICA if via payroll Section 125 cafeteria plan).`,
      liquidityAndLockIn:
        'Tax-free for qualified medical expenses anytime; non-medical withdrawals before age 65 incur income tax + 20% penalty.',
      risksAndConditions: [
        'Requires enrollment in an IRS-qualified High Deductible Health Plan (HDHP).',
        'California does not conform to federal HSA deductions at the state level.',
      ],
      statutoryReference: 'Internal Revenue Code §223',
      ruleId: 'US-RULE-FED-BRACKETS-2026',
    });
  } else if (input.country === 'UK') {
    // 1. Existing arrangement check: Salary Sacrifice NI optimisation on already-declared pension
    const existingPension = Math.max(0, input.ukPension);
    const niRateAboveUel = input.grossIncome > 50270 ? dec('0.02') : dec('0.08');
    const salarySacrificeNiSaving =
      !input.isSelfEmployed && existingPension > 0
        ? toMoney(dec(existingPension).times(niRateAboveUel))
        : 0;

    recs.push({
      id: 'uk-opt-salary-sacrifice',
      jurisdiction: 'UK',
      title: 'Elect Pension via Employer Salary Sacrifice (Existing Contribution)',
      actionType: 'existing_arrangement',
      estimatedTaxSavings: salarySacrificeNiSaving,
      requiredCashOutflow: 0,
      netCashFlowImpactFirstYear: salarySacrificeNiSaving,
      eligible: salarySacrificeNiSaving > 0,
      eligibilityReason:
        salarySacrificeNiSaving > 0
          ? `Routing your existing £${existingPension.toLocaleString('en-GB')} workplace pension through Salary Sacrifice saves an estimated £${salarySacrificeNiSaving.toLocaleString('en-GB')} in employee Class 1 NI without spending an extra penny.`
          : 'Applies to PAYE employees making workplace pension contributions above National Minimum Wage.',
      liquidityAndLockIn: 'Zero additional cash outlay; preserves existing pension schedule.',
      risksAndConditions: [
        'Salary sacrifice cannot reduce contractual cash pay below UK National Minimum Wage.',
        'Lower headline salary can affect mortgage affordability multiples or statutory maternity pay.',
      ],
      statutoryReference: 'HMRC EIM42750 & Income Tax Act 2007',
      ruleId: 'UK-RULE-NI-2026',
    });

    // 2. Personal Allowance £100k–£125,140 60% marginal taper escape via Pension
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
        ? `Your adjusted net income sits in the £100k–£125,140 Personal Allowance taper zone (60%+ effective marginal rate). Contributing £${suggestedPension.toLocaleString('en-GB')} saves £${taxSaved.toLocaleString('en-GB')} in tax.`
        : `Contributing an additional £${suggestedPension.toLocaleString('en-GB')} to a registered pension saves £${taxSaved.toLocaleString('en-GB')} in income tax.`,
      liquidityAndLockIn:
        'Locked until Normal Minimum Pension Age (55, rising to 57 from April 2028). Compare against £20,000 flexible ISA allowance if liquidity is needed.',
      risksAndConditions: [
        'Subject to HMRC £60,000 Annual Allowance (and tapered allowance above £260,000 threshold income).',
        '25% pension lump sum is tax-free up to the £268,275 Lump Sum Allowance; remainder taxed as income on drawdown.',
      ],
      statutoryReference: 'Income Tax Act 2007 s.35 & Finance Act 2004',
      ruleId: 'UK-RULE-PA-TAPER-2026',
    });
  } else if (input.country === 'CA') {
    // 1. FHSA First Home Savings Account (C$8,000 annual deduction + tax-free qualifying withdrawal)
    const fhsaHeadroom = Math.max(0, 8000 - Math.max(0, input.caFhsa));
    const simFhsa = calculateUnifiedTaxes({
      ...input,
      caFhsa: Math.max(0, input.caFhsa) + fhsaHeadroom,
    });
    const savedFhsa = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(simFhsa.totalTax))));

    recs.push({
      id: 'ca-opt-fhsa',
      jurisdiction: 'CA',
      title: `Contribute to First Home Savings Account (FHSA · +C$${fhsaHeadroom.toLocaleString('en-CA')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: fhsaHeadroom > 0 ? savedFhsa : 0,
      requiredCashOutflow: fhsaHeadroom,
      netCashFlowImpactFirstYear: toMoney(
        dec(fhsaHeadroom > 0 ? savedFhsa : 0).minus(dec(fhsaHeadroom))
      ),
      eligible: fhsaHeadroom > 0 && savedFhsa > 0,
      eligibilityReason:
        fhsaHeadroom > 0
          ? `If you are a qualifying first-time home buyer, contributing C$${fhsaHeadroom.toLocaleString('en-CA')} to an FHSA saves C$${savedFhsa.toLocaleString('en-CA')} in combined federal & ${input.caProvince} tax, with tax-free withdrawal for a qualifying home.`
          : 'Annual C$8,000 FHSA contribution room is already fully utilised.',
      liquidityAndLockIn:
        'Tax-free only for a qualifying Canadian first home purchase (or tax-deferred transfer to RRSP after 15 years). Non-qualifying withdrawals are taxable.',
      risksAndConditions: [
        'Must be a Canadian resident aged 18+ who has not lived in a home owned by you or your spouse in the current or prior 4 calendar years.',
        'Lifetime FHSA limit is C$40,000.',
      ],
      statutoryReference: 'Income Tax Act (Canada) s.146.6',
      ruleId: 'CA-RULE-FED-2025',
    });

    // 2. RRSP Deduction Headroom
    const rrspAnnualCap = Math.min(Math.round(input.grossIncome * 0.18), input.taxYear === 2026 ? 33810 : 32490);
    const rrspHeadroom = Math.max(0, rrspAnnualCap - Math.max(0, input.caRrsp));
    const suggestedRrsp = Math.min(rrspHeadroom, 8000);
    const simRrsp = calculateUnifiedTaxes({
      ...input,
      caRrsp: Math.max(0, input.caRrsp) + suggestedRrsp,
    });
    const savedRrsp = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(simRrsp.totalTax))));

    recs.push({
      id: 'ca-opt-rrsp',
      jurisdiction: 'CA',
      title: `Top Up RRSP Deduction (+C$${suggestedRrsp.toLocaleString('en-CA')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: savedRrsp,
      requiredCashOutflow: suggestedRrsp,
      netCashFlowImpactFirstYear: toMoney(dec(savedRrsp).minus(dec(suggestedRrsp))),
      eligible: suggestedRrsp > 0 && savedRrsp > 0,
      eligibilityReason:
        suggestedRrsp > 0
          ? `Contributing C$${suggestedRrsp.toLocaleString('en-CA')} to your RRSP saves C$${savedRrsp.toLocaleString('en-CA')} at your ${currentResult.marginalRate.toFixed(1)}% combined marginal rate.`
          : 'You have already utilised your modeled 18% earned-income RRSP room.',
      liquidityAndLockIn:
        'Tax-deferred until withdrawal (RRIF conversion by age 71). If your retirement marginal bracket is equal or higher, consider a TFSA (C$7,000 annual room, 100% liquid) first.',
      risksAndConditions: [
        'Confirm exact unused RRSP deduction limit on your latest CRA Notice of Assessment.',
        'Over-contributions above C$2,000 incur a 1% per month penalty tax.',
      ],
      statutoryReference: 'Income Tax Act (Canada) s.146',
      ruleId: 'CA-RULE-PROV-2025',
    });
  } else {
    // Australia (AU)
    // 1. Medicare Levy Surcharge avoidance via Private Hospital Cover (if > A$101k and uncovered)
    const paysMls = !input.auHasPrivateHospitalCover && input.grossIncome > 101000;
    const simWithCover = calculateUnifiedTaxes({
      ...input,
      auHasPrivateHospitalCover: true,
    });
    const mlsSaved = toMoney(decMax(dec(0), dec(currentResult.totalTax).minus(dec(simWithCover.totalTax))));
    const estimatedBasicHospitalPolicyCost = 1450;

    recs.push({
      id: 'au-opt-mls-hospital-cover',
      jurisdiction: 'AU',
      title: paysMls
        ? 'Avoid Medicare Levy Surcharge (MLS) with Complying Hospital Cover'
        : 'Medicare Levy Surcharge (MLS) Already Avoided',
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: paysMls ? mlsSaved : 0,
      requiredCashOutflow: paysMls ? estimatedBasicHospitalPolicyCost : 0,
      netCashFlowImpactFirstYear: paysMls
        ? toMoney(dec(mlsSaved).minus(dec(estimatedBasicHospitalPolicyCost)))
        : 0,
      eligible: paysMls && mlsSaved > 0,
      eligibilityReason: paysMls
        ? `Without private hospital cover above A$101,000, you pay A$${mlsSaved.toLocaleString('en-AU')} in Medicare Levy Surcharge. A complying hospital policy (est. ~A$${estimatedBasicHospitalPolicyCost.toLocaleString('en-AU')}/yr) eliminates the surcharge.`
        : 'You either hold complying private hospital cover or earn below the A$101,000 single MLS threshold.',
      liquidityAndLockIn:
        'Annual insurance premium (no capital lock-in). Must hold hospital cover for the full financial year to avoid pro-rata MLS.',
      risksAndConditions: [
        'Policy must be an eligible private patient hospital policy with excess <= A$750 (single) or A$1,500 (family); extras-only cover does not exempt MLS.',
        'MLS is tested on Income for MLS Purposes, which adds back reportable employer super contributions.',
      ],
      statutoryReference: 'Medicare Levy Act 1986 s.8B–8D',
      ruleId: 'AU-RULE-MEDICARE-MLS-2025',
    });

    // 2. Concessional Superannuation Salary Sacrifice (net of 15% super fund tax!)
    const superCap = 30000;
    const headroom = Math.max(0, superCap - Math.max(0, input.auSuperSacrifice));
    const addSuper = Math.min(headroom, 6000);
    const simSuper = calculateUnifiedTaxes({
      ...input,
      auSuperSacrifice: Math.max(0, input.auSuperSacrifice) + addSuper,
    });
    const personalTaxSaved = decMax(dec(0), dec(currentResult.totalTax).minus(dec(simSuper.totalTax)));
    // Account honestly for 15% contributions tax inside the Australian super fund!
    const superFundTax = dec(addSuper).times(dec('0.15'));
    const netCombinedTaxSaved = toMoney(decMax(dec(0), personalTaxSaved.minus(superFundTax)));

    recs.push({
      id: 'au-opt-super-sacrifice',
      jurisdiction: 'AU',
      title: `Concessional Super Salary Sacrifice (+A$${addSuper.toLocaleString('en-AU')})`,
      actionType: 'additional_spending_or_lockin',
      estimatedTaxSavings: netCombinedTaxSaved,
      requiredCashOutflow: addSuper,
      netCashFlowImpactFirstYear: toMoney(dec(netCombinedTaxSaved).minus(dec(addSuper))),
      eligible: addSuper > 0 && netCombinedTaxSaved > 0,
      eligibilityReason:
        addSuper > 0 && netCombinedTaxSaved > 0
          ? `Salary sacrificing A$${addSuper.toLocaleString('en-AU')} cuts personal tax by A$${toMoney(personalTaxSaved).toLocaleString('en-AU')} minus A$${toMoney(superFundTax).toLocaleString('en-AU')} (15% super fund tax) = A$${netCombinedTaxSaved.toLocaleString('en-AU')} net tax saving.`
          : 'Either the A$30,000 concessional cap is reached or your marginal rate does not meaningfully exceed the 15% super contributions tax.',
      liquidityAndLockIn:
        'Preserved in superannuation until preservation age (60) and meeting a condition of release.',
      risksAndConditions: [
        'Employer 12% Superannuation Guarantee (SG) counts toward the same A$30,000 annual concessional cap — verify remaining cap in myGov.',
        'Division 293 adds an extra 15% super tax if combined income + concessional super exceeds A$250,000.',
      ],
      statutoryReference: 'ITAA 1997 Division 291 & Superannuation Industry Act',
      ruleId: 'AU-RULE-SUPER-HELP-2025',
    });
  }

  return recs;
}
