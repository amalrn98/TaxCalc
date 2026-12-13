import {
  CALCULATION_ENGINE_VERSION,
  type GlobalResidencyDetermination,
  type JurisdictionResidencyResult,
  type ResidencyInputFacts,
} from '../domain/models';
import { dec } from '../utils/decimalMath';

export const DEFAULT_RESIDENCY_FACTS: ResidencyInputFacts = {
  taxYear: 2025,
  indiaDaysCurrentYear: 210,
  indiaDaysPrior4Years: 900,
  indiaDaysPrior7Years: 1800,
  indiaResidentYearsInPrior10: 8,
  indiaCitizenOrPioVisiting: false,
  indiaTotalIncomeExclForeignExceeds15L: false,
  usIsCitizenOrGreenCard: false,
  usDaysCurrentYear: 45,
  usDaysPriorYear1: 30,
  usDaysPriorYear2: 20,
  usExemptDaysCurrentYear: 0,
  usExemptDaysPriorYear1: 0,
  usExemptDaysPriorYear2: 0,
  ukDaysCurrentYear: 15,
  ukWasResidentInPrior3Years: false,
  ukOnlyHomeInUk: false,
  ukWorksFullTimeInUk: false,
  ukTiesCount: 0,
  caDaysCurrentYear: 0,
  caHasResidentialTies: false,
  auDaysCurrentYear: 0,
  auDomicileInAustralia: false,
};

function clampDays(value: number, maxDays = 366): number {
  if (!Number.isFinite(value) || value < 0) return 0;
  return Math.min(Math.floor(value), maxDays);
}

export function evaluateIndiaResidency(facts: ResidencyInputFacts): JurisdictionResidencyResult {
  const daysCurr = clampDays(facts.indiaDaysCurrentYear, 366);
  const days4Yr = clampDays(facts.indiaDaysPrior4Years, 1465);
  const days7Yr = clampDays(facts.indiaDaysPrior7Years, 2560);
  const resIn10 = clampDays(facts.indiaResidentYearsInPrior10, 10);

  const steps: string[] = [];
  let isBasicResident = false;

  if (daysCurr >= 182) {
    isBasicResident = true;
    steps.push(`Satisfies Section 6(1)(a): ${daysCurr} days in India during FY (>= 182 days).`);
  } else {
    const secondConditionDayThreshold = facts.indiaCitizenOrPioVisiting
      ? facts.indiaTotalIncomeExclForeignExceeds15L
        ? 120
        : 182
      : 60;

    if (daysCurr >= secondConditionDayThreshold && days4Yr >= 365) {
      isBasicResident = true;
      steps.push(
        `Satisfies Section 6(1)(c): ${daysCurr} days (>= ${secondConditionDayThreshold} threshold) and ${days4Yr} days in preceding 4 FYs (>= 365).`
      );
    } else {
      steps.push(
        `Did not meet Section 6(1) day thresholds (${daysCurr} days current FY; ${days4Yr} days in prior 4 FYs).`
      );
    }
  }

  if (!isBasicResident) {
    return {
      jurisdiction: 'IN',
      statusCode: 'NR',
      statusLabel: 'Non-Resident (NR)',
      isTaxResident: false,
      statutoryTestName: 'Income-tax Act, 1961 — Section 6 Physical Presence Test',
      sourceProvision: 'Section 6(1) & Section 6(6)',
      officialUrl: 'https://www.incometaxindia.gov.in/pages/acts/income-tax-act.aspx',
      reasoningSteps: steps,
      scopeOfTaxation: 'Taxable in India only on income received, accrued, or arising in India.',
      limitations: [
        'Deemed residency u/s 6(1A) for stateless Indian citizens earning > ₹15L from Indian sources requires separate statelessness verification.',
      ],
    };
  }

  const triggered120DaySpecialRule =
    facts.indiaCitizenOrPioVisiting &&
    facts.indiaTotalIncomeExclForeignExceeds15L &&
    daysCurr >= 120 &&
    daysCurr < 182;

  const meetsBothRorConditions = resIn10 >= 2 && days7Yr >= 730 && !triggered120DaySpecialRule;

  if (meetsBothRorConditions) {
    steps.push(
      `Satisfies Section 6(6) ROR tests: Resident in ${resIn10}/10 preceding FYs (>= 2) and ${days7Yr} days in preceding 7 FYs (>= 730).`
    );
    return {
      jurisdiction: 'IN',
      statusCode: 'ROR',
      statusLabel: 'Resident and Ordinarily Resident (ROR)',
      isTaxResident: true,
      statutoryTestName: 'Income-tax Act, 1961 — Section 6 Physical Presence Test',
      sourceProvision: 'Section 6(1) & Section 6(6)',
      officialUrl: 'https://www.incometaxindia.gov.in/pages/acts/income-tax-act.aspx',
      reasoningSteps: steps,
      scopeOfTaxation: 'Worldwide income is taxable in India (subject to applicable DTAA relief).',
      limitations: [
        'Does not automatically apply DTAA Article 4 tie-breaker if also resident in another country.',
      ],
    };
  }

  steps.push(
    triggered120DaySpecialRule
      ? 'Classified as RNOR under Section 6(6)(c) because residency triggered via 120–181 day visiting citizen/PIO rule.'
      : `Classified as RNOR under Section 6(6): did not satisfy both >= 2/10 resident years (${resIn10}) and >= 730 days in 7 years (${days7Yr}).`
  );

  return {
    jurisdiction: 'IN',
    statusCode: 'RNOR',
    statusLabel: 'Resident but Not Ordinarily Resident (RNOR)',
    isTaxResident: true,
    statutoryTestName: 'Income-tax Act, 1961 — Section 6 Physical Presence Test',
    sourceProvision: 'Section 6(1) & Section 6(6)',
    officialUrl: 'https://www.incometaxindia.gov.in/pages/acts/income-tax-act.aspx',
    reasoningSteps: steps,
    scopeOfTaxation:
      'Taxable on Indian-source income and income from a business controlled in or profession set up in India; most foreign income is exempt.',
    limitations: [
      'Confirm RNOR foreign-asset reporting exemptions under Schedule FA with a qualified Chartered Accountant.',
    ],
  };
}

export function evaluateUsResidency(facts: ResidencyInputFacts): JurisdictionResidencyResult {
  const currPhysical = clampDays(facts.usDaysCurrentYear, 366);
  const y1Physical = clampDays(facts.usDaysPriorYear1, 366);
  const y2Physical = clampDays(facts.usDaysPriorYear2, 366);

  const exemptCurr = Math.min(currPhysical, clampDays(facts.usExemptDaysCurrentYear ?? 0, 366));
  const exemptY1 = Math.min(y1Physical, clampDays(facts.usExemptDaysPriorYear1 ?? 0, 366));
  const exemptY2 = Math.min(y2Physical, clampDays(facts.usExemptDaysPriorYear2 ?? 0, 366));

  const curr = currPhysical - exemptCurr;
  const y1 = y1Physical - exemptY1;
  const y2 = y2Physical - exemptY2;

  const weightedDays = dec(curr)
    .plus(dec(y1).div(3))
    .plus(dec(y2).div(6))
    .toDecimalPlaces(2)
    .toNumber();

  const steps: string[] = [];

  if (facts.usIsCitizenOrGreenCard) {
    steps.push('Taxpayer is a US citizen or Lawful Permanent Resident (Green Card Test under IRC §7701(b)(1)(A)(i)).');
    return {
      jurisdiction: 'US',
      statusCode: 'US_RESIDENT_STATUS',
      statusLabel: 'US Tax Resident (Citizenship / Green Card)',
      isTaxResident: true,
      statutoryTestName: 'IRC §7701(b) Green Card & Substantial Presence Test',
      sourceProvision: 'IRC §7701(b)(1)(A)',
      officialUrl: 'https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test',
      reasoningSteps: steps,
      scopeOfTaxation: 'Worldwide income is reportable to the IRS (FEIE / Foreign Tax Credit may apply).',
      limitations: [
        'Green Card holders remain US tax residents until lawful permanent resident status is formally abandoned or rescinded (Form I-407 / treaty election).',
      ],
    };
  }

  if (exemptCurr > 0 || exemptY1 > 0 || exemptY2 > 0) {
    steps.push(
      `Excluded IRC §7701(b)(5) exempt-individual visa days (Form 8843): current year ${exemptCurr}d, prior year 1 ${exemptY1}d, prior year 2 ${exemptY2}d.`
    );
  }

  const meetsSpt = curr >= 31 && weightedDays >= 183;
  steps.push(
    `Substantial Presence countable days: ${curr} + (${y1} / 3) + (${y2} / 6) = ${weightedDays} weighted days (threshold: >= 31 current year AND >= 183 weighted).`
  );

  return {
    jurisdiction: 'US',
    statusCode: meetsSpt ? 'US_RESIDENT_SPT' : 'US_NONRESIDENT',
    statusLabel: meetsSpt
      ? 'Resident Alien (Substantial Presence Test)'
      : 'Nonresident Alien (NRA)',
    isTaxResident: meetsSpt,
    statutoryTestName: 'IRC §7701(b)(3) & §7701(b)(5) Substantial Presence Test',
    sourceProvision: 'IRC §7701(b)(3) & §7701(b)(5)',
    officialUrl: 'https://www.irs.gov/individuals/international-taxpayers/substantial-presence-test',
    reasoningSteps: steps,
    scopeOfTaxation: meetsSpt
      ? 'Taxable on worldwide income unless a Closer Connection Exception (Form 8840) or tax treaty tie-breaker (Form 8833) applies.'
      : 'Generally taxable only on US-source income and income effectively connected with a US trade or business.',
    limitations: [
      'Verify Form 8843 filing eligibility (e.g., 5-calendar-year limit for F/J students and 2-of-6-year limit for J/Q teachers/trainees), medical condition exclusions, and Form 8840 Closer Connection Exception separately.',
    ],
  };
}

export function evaluateUkResidency(facts: ResidencyInputFacts): JurisdictionResidencyResult {
  const days = clampDays(facts.ukDaysCurrentYear, 366);
  const ties = clampDays(facts.ukTiesCount, 5);
  const isLeaver = Boolean(facts.ukWasResidentInPrior3Years);
  const steps: string[] = [];

  // STEP 1: HMRC RDR3 Automatic Overseas Tests (Finance Act 2013 Sch 45 Part 2) take statutory precedence over Automatic UK Tests
  if (isLeaver && days < 16) {
    steps.push(
      `1st Automatic Overseas Test met (Leaver — UK resident in >= 1 of prior 3 tax years): ${days} UK days (< 16 days). Takes precedence over Automatic UK Tests.`
    );
    return {
      jurisdiction: 'UK',
      statusCode: 'UK_NONRESIDENT_OVERSEAS',
      statusLabel: 'Non-UK Tax Resident (Automatic Overseas Test)',
      isTaxResident: false,
      statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
      sourceProvision: 'Finance Act 2013, Schedule 45, Para 12',
      officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
      reasoningSteps: steps,
      scopeOfTaxation: 'Generally taxable in the UK only on UK-source income.',
      limitations: [
        'Deceased-in-year exception (4th/5th Automatic Overseas Tests) and temporary non-residence anti-avoidance rules are not evaluated.',
      ],
    };
  }

  if (!isLeaver && days < 46) {
    steps.push(
      `2nd Automatic Overseas Test met (Arriver — non-resident in all 3 prior tax years): ${days} UK days (< 46 days). Takes precedence over Automatic UK Tests.`
    );
    return {
      jurisdiction: 'UK',
      statusCode: 'UK_NONRESIDENT_OVERSEAS',
      statusLabel: 'Non-UK Tax Resident (Automatic Overseas Test)',
      isTaxResident: false,
      statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
      sourceProvision: 'Finance Act 2013, Schedule 45, Para 13',
      officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
      reasoningSteps: steps,
      scopeOfTaxation: 'Generally taxable in the UK only on UK-source income.',
      limitations: [
        '3rd Automatic Overseas Test (full-time work overseas with <91 UK days and <31 UK workdays) requires separate workday-hour verification.',
      ],
    };
  }

  // STEP 2: HMRC RDR3 Automatic UK Tests (Finance Act 2013 Sch 45 Part 2)
  if (days >= 183) {
    steps.push(`1st Automatic UK Test met: ${days} days spent in the UK (>= 183 days).`);
    return {
      jurisdiction: 'UK',
      statusCode: 'UK_RESIDENT',
      statusLabel: 'UK Tax Resident (Automatic Day Count)',
      isTaxResident: true,
      statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
      sourceProvision: 'Finance Act 2013, Schedule 45, Para 7',
      officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
      reasoningSteps: steps,
      scopeOfTaxation: 'Generally taxable in the UK on worldwide income and gains.',
      limitations: [
        'Split-year treatment (Cases 1–8) and Foreign Income and Gains (FIG) transitional rules require detailed review.',
      ],
    };
  }

  if (facts.ukOnlyHomeInUk && days >= 30) {
    steps.push(
      `2nd Automatic UK Test met (Automatic Overseas Tests 1 & 2 not met): only home is in the UK and present for ${days} days (>= 30).`
    );
    return {
      jurisdiction: 'UK',
      statusCode: 'UK_RESIDENT',
      statusLabel: 'UK Tax Resident (UK Home Test)',
      isTaxResident: true,
      statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
      sourceProvision: 'Finance Act 2013, Schedule 45, Para 8',
      officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
      reasoningSteps: steps,
      scopeOfTaxation: 'Generally taxable in the UK on worldwide income and gains.',
      limitations: [
        '3rd Automatic Overseas Test (full-time work overseas with <91 UK days and <31 UK workdays) still takes precedence if satisfied; 91-consecutive-day home ownership window must also be verified.',
      ],
    };
  }

  if (facts.ukWorksFullTimeInUk && days >= 46) {
    steps.push(`3rd Automatic UK Test indicated: full-time work in the UK with ${days} days.`);
    return {
      jurisdiction: 'UK',
      statusCode: 'UK_RESIDENT',
      statusLabel: 'UK Tax Resident (Full-Time UK Work)',
      isTaxResident: true,
      statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
      sourceProvision: 'Finance Act 2013, Schedule 45, Para 9',
      officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
      reasoningSteps: steps,
      scopeOfTaxation: 'Generally taxable in the UK on worldwide income and gains.',
      limitations: [
        'Full-time work test requires verifying a 365-day period with no significant break and >= 75% UK workdays.',
      ],
    };
  }

  // STEP 3: HMRC RDR3 Sufficient Ties Test (Table A for Leavers, Table B for Arrivers)
  let residentByTies = false;
  if (isLeaver) {
    // Table A (Leaver: UK resident in 1+ of prior 3 tax years)
    if (days >= 121 && ties >= 1) residentByTies = true;
    else if (days >= 91 && ties >= 2) residentByTies = true;
    else if (days >= 46 && ties >= 3) residentByTies = true;
    else if (days >= 16 && ties >= 4) residentByTies = true;
  } else {
    // Table B (Arriver: non-resident in all 3 prior tax years)
    if (days >= 121 && ties >= 2) residentByTies = true;
    else if (days >= 91 && ties >= 3) residentByTies = true;
    else if (days >= 46 && ties >= 4) residentByTies = true;
  }

  steps.push(
    `Sufficient Ties Test (${isLeaver ? 'Table A — Leaver' : 'Table B — Arriver'}): ${days} UK days with ${ties} UK ties -> ${residentByTies ? 'Resident' : 'Non-Resident'}.`
  );

  return {
    jurisdiction: 'UK',
    statusCode: residentByTies ? 'UK_RESIDENT_TIES' : 'UK_NONRESIDENT',
    statusLabel: residentByTies
      ? `UK Tax Resident (Sufficient Ties — ${isLeaver ? 'Leaver' : 'Arriver'})`
      : 'Non-UK Tax Resident',
    isTaxResident: residentByTies,
    statutoryTestName: 'HMRC Statutory Residence Test (RDR3)',
    sourceProvision: 'Finance Act 2013, Schedule 45, Paras 17–19',
    officialUrl: 'https://www.gov.uk/government/publications/rdr3-statutory-residence-test-srt',
    reasoningSteps: steps,
    scopeOfTaxation: residentByTies
      ? 'Generally taxable in the UK on worldwide income and gains.'
      : 'Generally taxable in the UK only on UK-source income.',
    limitations: [
      '3rd Automatic Overseas Test (full-time work overseas) and split-year Cases 1–8 require separate workday/departure verification.',
    ],
  };
}

export function evaluateCanadaResidency(facts: ResidencyInputFacts): JurisdictionResidencyResult {
  const days = clampDays(facts.caDaysCurrentYear ?? 0, 366);
  const ties = Boolean(facts.caHasResidentialTies);
  const steps: string[] = [];

  if (ties) {
    steps.push('Significant residential ties in Canada (home, spouse, or dependants) indicate Factual Resident status under CRA Folio S5-F1-C1.');
    return {
      jurisdiction: 'CA',
      statusCode: 'CA_FACTUAL_RESIDENT',
      statusLabel: 'Canadian Factual Tax Resident',
      isTaxResident: true,
      statutoryTestName: 'CRA Folio S5-F1-C1 & ITA s.250(1)',
      sourceProvision: 'Income Tax Act (Canada) s.2(1) & s.250(1)',
      officialUrl:
        'https://www.canada.ca/en/revenue-agency/services/tax/technical-information/income-tax/income-tax-folios-index/series-5-international-residency/folio-1-residency/income-tax-folio-s5-f1-c1-determining-individual-s-residence-status.html',
      reasoningSteps: steps,
      scopeOfTaxation: 'Taxable in Canada on worldwide income (subject to treaty relief if dual resident).',
      limitations: [
        'Deemed non-resident rule under ITA s.250(5) applies if a tax treaty tie-breaker assigns residence to another country.',
      ],
    };
  }

  if (days >= 183) {
    steps.push(`Sojourner rule triggered under ITA s.250(1)(a): ${days} days in Canada (>= 183 days).`);
    return {
      jurisdiction: 'CA',
      statusCode: 'CA_DEEMED_RESIDENT',
      statusLabel: 'Canadian Deemed Tax Resident (183-Day Rule)',
      isTaxResident: true,
      statutoryTestName: 'CRA Folio S5-F1-C1 & ITA s.250(1)(a)',
      sourceProvision: 'Income Tax Act (Canada) s.250(1)(a)',
      officialUrl:
        'https://www.canada.ca/en/revenue-agency/services/tax/technical-information/income-tax/income-tax-folios-index/series-5-international-residency/folio-1-residency/income-tax-folio-s5-f1-c1-determining-individual-s-residence-status.html',
      reasoningSteps: steps,
      scopeOfTaxation: 'Taxable on worldwide income for the entire calendar year (federal surtax applies instead of provincial tax if no provincial residential ties).',
      limitations: [
        'Verify Form NR73/NR74 determinations and tax treaty tie-breakers with a Canadian CPA.',
      ],
    };
  }

  steps.push(`No significant Canadian residential ties and ${days} days present (< 183 days).`);
  return {
    jurisdiction: 'CA',
    statusCode: 'CA_NONRESIDENT',
    statusLabel: 'Non-Resident of Canada',
    isTaxResident: false,
    statutoryTestName: 'CRA Folio S5-F1-C1 & ITA s.250(1)',
    sourceProvision: 'Income Tax Act (Canada) s.2(3) & s.250(1)',
    officialUrl:
      'https://www.canada.ca/en/revenue-agency/services/tax/technical-information/income-tax/income-tax-folios-index/series-5-international-residency/folio-1-residency/income-tax-folio-s5-f1-c1-determining-individual-s-residence-status.html',
    reasoningSteps: steps,
    scopeOfTaxation: 'Taxable in Canada only on Canadian-source income (e.g., Part XIII withholding or Canadian employment).',
    limitations: ['Departure tax (deemed disposition) rules apply when ceasing Canadian residency.'],
  };
}

export function evaluateAustraliaResidency(facts: ResidencyInputFacts): JurisdictionResidencyResult {
  const days = clampDays(facts.auDaysCurrentYear ?? 0, 366);
  const domiciled = Boolean(facts.auDomicileInAustralia);
  const steps: string[] = [];

  if (days >= 183) {
    steps.push(`183-Day Statutory Test satisfied: ${days} days in Australia during FY (>= 183 days).`);
    return {
      jurisdiction: 'AU',
      statusCode: 'AU_RESIDENT_183',
      statusLabel: 'Australian Tax Resident (183-Day Test)',
      isTaxResident: true,
      statutoryTestName: 'ATO Residency Tests (ITAA 1936 s.6(1) & TR 2023/1)',
      sourceProvision: 'ITAA 1936 s.6(1)',
      officialUrl:
        'https://www.ato.gov.au/individuals-and-families/coming-to-australia-or-going-overseas/your-tax-residency',
      reasoningSteps: steps,
      scopeOfTaxation: 'Taxable in Australia on worldwide income with access to the A$18,200 tax-free threshold.',
      limitations: [
        '183-day test does not confer residency if usual place of abode is outside Australia with no intention to take up residence.',
      ],
    };
  }

  if (domiciled) {
    steps.push('Domicile Test satisfied: Australian domicile maintained without a permanent place of abode overseas.');
    return {
      jurisdiction: 'AU',
      statusCode: 'AU_RESIDENT_DOMICILE',
      statusLabel: 'Australian Tax Resident (Domicile Test)',
      isTaxResident: true,
      statutoryTestName: 'ATO Residency Tests (ITAA 1936 s.6(1) & TR 2023/1)',
      sourceProvision: 'ITAA 1936 s.6(1)',
      officialUrl:
        'https://www.ato.gov.au/individuals-and-families/coming-to-australia-or-going-overseas/your-tax-residency',
      reasoningSteps: steps,
      scopeOfTaxation: 'Taxable in Australia on worldwide income (foreign income tax offset may apply).',
      limitations: ['Confirm permanent place of abode factors under ATO Taxation Ruling TR 2023/1.'],
    };
  }

  steps.push(`Spent ${days} days in Australia (< 183 days) and no Australian domicile indicated.`);
  return {
    jurisdiction: 'AU',
    statusCode: 'AU_FOREIGN_RESIDENT',
    statusLabel: 'Foreign Resident for Australian Tax',
    isTaxResident: false,
    statutoryTestName: 'ATO Residency Tests (ITAA 1936 s.6(1) & TR 2023/1)',
    sourceProvision: 'ITAA 1936 s.6(1)',
    officialUrl:
      'https://www.ato.gov.au/individuals-and-families/coming-to-australia-or-going-overseas/your-tax-residency',
    reasoningSteps: steps,
    scopeOfTaxation: 'Taxable only on Australian-source income (no A$18,200 tax-free threshold; exempt from Medicare Levy).',
    limitations: ['Ordinary-concepts "resides" test may still apply for part-year arrivals or returning residents.'],
  };
}

export function evaluateGlobalResidency(
  facts: ResidencyInputFacts
): GlobalResidencyDetermination {
  const determinations: JurisdictionResidencyResult[] = [
    evaluateIndiaResidency(facts),
    evaluateUsResidency(facts),
    evaluateUkResidency(facts),
    evaluateCanadaResidency(facts),
    evaluateAustraliaResidency(facts),
  ];

  const residentJurisdictions = determinations.filter((d) => d.isTaxResident);
  const dualResidencyDetected = residentJurisdictions.length > 1;

  const tieBreakerNotice = dualResidencyDetected
    ? `Dual tax residency triggered across ${residentJurisdictions
        .map((r) => `${r.jurisdiction} (${r.statusCode})`)
        .join(' & ')}. Domestic law residency in multiple countries requires evaluating the applicable Double Taxation Avoidance Agreement (DTAA) Article 4 tie-breaker cascade (permanent home -> centre of vital interests -> habitual abode -> nationality) with a cross-border tax advisor.`
    : null;

  return {
    evaluatedAt: new Date().toISOString(),
    engineVersion: CALCULATION_ENGINE_VERSION,
    factsSnapshot: { ...facts },
    determinations,
    dualResidencyDetected,
    tieBreakerNotice,
  };
}
