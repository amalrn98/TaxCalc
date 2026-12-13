import type { FinancialFact, GlobalResidencyDetermination } from '../domain/models';
import { getJurisdictionCoverage } from '../jurisdictions/registry';
import { COUNTRY_META, type UnifiedTaxInput, type UnifiedTaxResult } from './taxTypes';

export interface DraftReturnLine {
  scheduleCode: string;
  label: string;
  amount: string;
  provenance: string;
  ruleId: string;
}

export interface DraftReturnPackage {
  schemaName: string;
  schemaVersion: string;
  generatedAt: string;
  jurisdiction: string;
  coverageLevel: string;
  taxPeriod: string;
  engineVersion: string;
  residencySummary: string;
  readinessChecks: Array<{
    id: string;
    label: string;
    status: 'pass' | 'warning';
    detail: string;
  }>;
  lines: DraftReturnLine[];
  supportingFactsCount: number;
  verifiedFactsCount: number;
  disclaimer: string;
}

export function buildDraftReturnPackage(
  input: UnifiedTaxInput,
  result: UnifiedTaxResult,
  facts: FinancialFact[],
  residency: GlobalResidencyDetermination
): DraftReturnPackage {
  const coverage = getJurisdictionCoverage(input.country);
  const meta = COUNTRY_META[input.country];
  const jurisdictionRes = residency.determinations.find((d) => d.jurisdiction === input.country);
  const verifiedFacts = facts.filter((f) => f.provenance === 'verified');
  const unverifiedExtracted = facts.filter((f) => f.provenance === 'extracted');

  const lines: DraftReturnLine[] = [];

  if (input.country === 'IN') {
    lines.push(
      {
        scheduleCode: 'Part B-TI · Line 1',
        label: input.isSelfEmployed ? 'Profits & Gains of Business/Profession' : 'Gross Salary u/s 17(1)',
        amount: result.grossIncome.toFixed(2),
        provenance: verifiedFacts.length > 0 ? 'verified / user-input' : 'user-provided',
        ruleId: 'IN-RULE-STD-DED-2025',
      },
      {
        scheduleCode: 'Part B-TI · Deductions',
        label: `Applied Deductions (${input.indiaRegime === 'new' ? 'New Regime u/s 115BAC' : 'Old Regime Ch. VI-A'})`,
        amount: result.appliedDeduction.toFixed(2),
        provenance: 'calculated',
        ruleId: 'IN-RULE-STD-DED-2025',
      },
      {
        scheduleCode: 'Part B-TI · Total Income',
        label: 'Total Taxable Income',
        amount: result.taxableIncome.toFixed(2),
        provenance: 'calculated',
        ruleId:
          input.indiaRegime === 'new'
            ? 'IN-RULE-SLABS-NEW-2025'
            : 'IN-RULE-SLABS-OLD-2025',
      },
      {
        scheduleCode: 'Part B-TTI · Line 2',
        label: 'Tax on Total Income after Section 87A Rebate',
        amount: result.primaryTax.toFixed(2),
        provenance: 'calculated',
        ruleId: 'IN-RULE-87A-2025',
      },
      {
        scheduleCode: 'Part B-TTI · Surcharge & Cess',
        label: 'Surcharge + 4% Health and Education Cess',
        amount: (result.secondaryTax + result.tertiaryTax).toFixed(2),
        provenance: 'calculated',
        ruleId: 'IN-RULE-SURCHARGE-CESS-2025',
      },
      {
        scheduleCode: 'Part B-TTI · Net Tax Liability',
        label: 'Total Gross Tax Payable',
        amount: result.totalTax.toFixed(2),
        provenance: 'calculated',
        ruleId: 'IN-RULE-SURCHARGE-CESS-2025',
      }
    );
  } else if (input.country === 'US') {
    lines.push(
      {
        scheduleCode: 'Form 1040 · Line 1a/8',
        label: 'Gross Income',
        amount: result.grossIncome.toFixed(2),
        provenance: 'user-provided',
        ruleId: 'US-RULE-FED-BRACKETS-2026',
      },
      {
        scheduleCode: 'Form 1040 · Line 11',
        label: 'Adjusted Gross Income (AGI)',
        amount: result.adjustedGrossIncome.toFixed(2),
        provenance: 'calculated',
        ruleId: 'US-RULE-FED-BRACKETS-2026',
      },
      {
        scheduleCode: 'Form 1040 · Line 12',
        label: input.deductionType === 'itemized' ? 'Itemized Deductions' : 'Standard Deduction',
        amount: result.appliedDeduction.toFixed(2),
        provenance: 'calculated',
        ruleId: 'US-RULE-FED-BRACKETS-2026',
      },
      {
        scheduleCode: 'Form 1040 · Line 15',
        label: 'Taxable Income',
        amount: result.taxableIncome.toFixed(2),
        provenance: 'calculated',
        ruleId: 'US-RULE-FED-BRACKETS-2026',
      },
      {
        scheduleCode: 'Form 1040 · Line 24',
        label: 'Federal Income Tax (Net of Credits)',
        amount: result.primaryTax.toFixed(2),
        provenance: 'calculated',
        ruleId: 'US-RULE-FED-BRACKETS-2026',
      },
      {
        scheduleCode: 'Payroll / State Summary',
        label: `${result.secondaryTaxLabel} + Est. State Tax`,
        amount: (result.secondaryTax + result.tertiaryTax).toFixed(2),
        provenance: 'calculated',
        ruleId: 'US-RULE-FICA-2026',
      }
    );
  } else {
    lines.push(
      {
        scheduleCode: 'SA100 · Employment/Self-Emp',
        label: 'Gross Income',
        amount: result.grossIncome.toFixed(2),
        provenance: 'user-provided',
        ruleId: 'UK-RULE-PA-TAPER-2026',
      },
      {
        scheduleCode: 'SA100 · Allowances',
        label: 'Personal Allowance (Post-Taper)',
        amount: result.appliedDeduction.toFixed(2),
        provenance: 'calculated',
        ruleId: 'UK-RULE-PA-TAPER-2026',
      },
      {
        scheduleCode: 'SA100 · Taxable Income',
        label: 'Income Subject to Tax',
        amount: result.taxableIncome.toFixed(2),
        provenance: 'calculated',
        ruleId: 'UK-RULE-PA-TAPER-2026',
      },
      {
        scheduleCode: 'SA302 · Income Tax',
        label: 'UK Income Tax',
        amount: result.primaryTax.toFixed(2),
        provenance: 'calculated',
        ruleId: 'UK-RULE-PA-TAPER-2026',
      },
      {
        scheduleCode: 'SA302 · NI & Student Loan',
        label: 'National Insurance + Student Loan',
        amount: (result.secondaryTax + result.tertiaryTax).toFixed(2),
        provenance: 'calculated',
        ruleId: 'UK-RULE-NI-2026',
      }
    );
  }

  const readinessChecks: DraftReturnPackage['readinessChecks'] = [
    {
      id: 'chk-decimal',
      label: 'Decimal calculation reproducibility',
      status: 'pass',
      detail: `Computed by ${result.audit.engineVersion} with ${result.audit.appliedRuleIds.length} versioned rule IDs.`,
    },
    {
      id: 'chk-coverage',
      label: 'Jurisdiction rule verification status',
      status: coverage.coverageLevel === 'Verified Calculation & Optimisation' ? 'pass' : 'warning',
      detail: `${meta.name} is currently labeled "${coverage.coverageLevel}".`,
    },
    {
      id: 'chk-provenance',
      label: 'Document extraction verification gate',
      status: unverifiedExtracted.length === 0 ? 'pass' : 'warning',
      detail:
        unverifiedExtracted.length === 0
          ? `${verifiedFacts.length} verified financial fact(s); no unverified extracted records pending.`
          : `${unverifiedExtracted.length} extracted item(s) still awaiting user verification.`,
    },
    {
      id: 'chk-residency',
      label: 'Dual-residency & treaty review',
      status: residency.dualResidencyDetected ? 'warning' : 'pass',
      detail: residency.dualResidencyDetected
        ? 'Dual residency detected — DTAA Article 4 tie-breaker review required before filing.'
        : `Evaluated as ${jurisdictionRes?.statusLabel ?? 'Not evaluated'}.`,
    },
  ];

  return {
    schemaName: coverage.returnSchemaName,
    schemaVersion: coverage.returnSchemaVersion,
    generatedAt: new Date().toISOString(),
    jurisdiction: `${meta.name} (${meta.currency})`,
    coverageLevel: coverage.coverageLevel,
    taxPeriod: meta.yearLabels[input.taxYear],
    engineVersion: result.audit.engineVersion,
    residencySummary: jurisdictionRes?.statusLabel ?? 'Not evaluated',
    readinessChecks,
    lines,
    supportingFactsCount: facts.length,
    verifiedFactsCount: verifiedFacts.length,
    disclaimer:
      'Draft preparation summary for review and export only. TaxCalc does not submit filings to government portals and is not a licensed CPA, Chartered Accountant, or regulated tax agent.',
  };
}
