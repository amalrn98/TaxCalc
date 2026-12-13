import type { CountryCode, CurrencyCode } from './taxTypes';
import type { DocumentExtractionItem, FinancialFactCategory } from '../domain/models';
import { decNonNegative, toMoneyString } from './decimalMath';

export interface SampleTaxDocument {
  id: string;
  country: CountryCode;
  fileName: string;
  documentType: DocumentExtractionItem['documentType'];
  label: string;
  rawText: string;
}

export const SAMPLE_TAX_DOCUMENTS: SampleTaxDocument[] = [
  {
    id: 'sample-in-form16',
    country: 'IN',
    fileName: 'Form16_FY2025-26_Synthetic.csv',
    documentType: 'form16',
    label: 'India Form 16 (Synthetic Salaried FY 2025-26)',
    rawText: [
      'Line,Field,Category,Amount,Currency',
      'Part B Line 1(d),Gross Salary u/s 17(1),employment_income,2150000,INR',
      'Part B Line 2(e),HRA Exemption u/s 10(13A),deduction,216000,INR',
      'Part B Line 10(a),Section 80C Investments (EPF+ELSS),deduction,150000,INR',
      'Part B Line 10(d),Section 80D Health Insurance,deduction,25000,INR',
      'Part A Total,TDS Deducted by Employer,withholding,185000,INR',
    ].join('\n'),
  },
  {
    id: 'sample-us-w2',
    country: 'US',
    fileName: 'FormW2_2026_Synthetic.csv',
    documentType: 'w2',
    label: 'US Form W-2 (Synthetic Employee 2026)',
    rawText: [
      'Line,Field,Category,Amount,Currency',
      'Box 1,Wages Tips and Other Compensation,employment_income,132000,USD',
      'Box 12 Code D,401(k) Elective Deferrals,deduction,12000,USD',
      'Box 2,Federal Income Tax Withheld,withholding,19450,USD',
    ].join('\n'),
  },
  {
    id: 'sample-uk-p60',
    country: 'UK',
    fileName: 'HMRC_P60_2026_Synthetic.csv',
    documentType: 'p60',
    label: 'UK Form P60 (Synthetic PAYE 2025/26)',
    rawText: [
      'Line,Field,Category,Amount,Currency',
      'Pay in this employment,Total Gross Pay,employment_income,88500,GBP',
      'Workplace Pension,Employee Pension Contribution,deduction,6500,GBP',
      'Tax deducted,PAYE Income Tax Deducted,withholding,20120,GBP',
    ].join('\n'),
  },
  {
    id: 'sample-ca-t4',
    country: 'CA',
    fileName: 'CRA_T4_2025_Synthetic.csv',
    documentType: 't4',
    label: 'Canada CRA T4 Slip (Synthetic 2025)',
    rawText: [
      'Line,Field,Category,Amount,Currency',
      'Box 14,Employment Income,employment_income,124000,CAD',
      'RRSP Receipt,RRSP Contribution Deduction,deduction,14000,CAD',
      'Box 22,Income Tax Deducted at Source,withholding,27850,CAD',
    ].join('\n'),
  },
  {
    id: 'sample-au-income',
    country: 'AU',
    fileName: 'ATO_IncomeStatement_FY2025-26_Synthetic.csv',
    documentType: 'ato_income_statement',
    label: 'Australia ATO Income Statement (Synthetic FY 2025-26)',
    rawText: [
      'Line,Field,Category,Amount,Currency',
      'Gross Payments,Salary and Wages Gross,employment_income,128000,AUD',
      'RESC,Concessional Super Salary Sacrifice,deduction,8000,AUD',
      'PAYG Withholding,Total PAYG Tax Withheld,withholding,28940,AUD',
    ].join('\n'),
  },
];

const VALID_CATEGORIES = new Set<FinancialFactCategory>([
  'employment_income',
  'self_employment_income',
  'capital_gain',
  'investment_income',
  'rental_income',
  'deduction',
  'expense',
  'asset',
  'withholding',
]);

function inferCategory(label: string, explicit?: string): FinancialFactCategory {
  if (explicit && VALID_CATEGORIES.has(explicit as FinancialFactCategory)) {
    return explicit as FinancialFactCategory;
  }
  const lower = label.toLowerCase();
  if (
    lower.includes('tds') ||
    lower.includes('withheld') ||
    lower.includes('withholding') ||
    lower.includes('tax deducted')
  ) {
    return 'withholding';
  }
  if (
    lower.includes('80c') ||
    lower.includes('80d') ||
    lower.includes('hra') ||
    lower.includes('401') ||
    lower.includes('pension') ||
    lower.includes('rrsp') ||
    lower.includes('fhsa') ||
    lower.includes('super') ||
    lower.includes('deduction')
  ) {
    return 'deduction';
  }
  if (lower.includes('gain') || lower.includes('rsu') || lower.includes('equity')) {
    return 'capital_gain';
  }
  if (lower.includes('freelance') || lower.includes('business') || lower.includes('revenue')) {
    return 'self_employment_income';
  }
  return 'employment_income';
}

function currencyForCountry(country: CountryCode): CurrencyCode {
  if (country === 'IN') return 'INR';
  if (country === 'UK') return 'GBP';
  if (country === 'CA') return 'CAD';
  if (country === 'AU') return 'AUD';
  return 'USD';
}

export function parseStructuredTaxDocumentLocally(
  rawText: string,
  fileName: string,
  country: CountryCode,
  documentType: DocumentExtractionItem['documentType'] = 'csv_import'
): DocumentExtractionItem[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return [];

  const defaultCurrency = currencyForCountry(country);
  const items: DocumentExtractionItem[] = [];

  lines.forEach((line, idx) => {
    if (idx === 0 && /line|field|category|amount/i.test(line)) return;

    const parts = line.split(',').map((p) => p.trim().replace(/^"|"$/g, ''));
    if (parts.length >= 4) {
      const [ref, fieldLabel, explicitCat, amountRaw, currRaw] = parts;
      const numericClean = amountRaw.replace(/[^0-9.-]/g, '');
      if (!numericClean || Number.isNaN(Number(numericClean))) return;
      const decAmt = decNonNegative(numericClean);
      const currency: CurrencyCode =
        currRaw === 'INR' ||
        currRaw === 'USD' ||
        currRaw === 'GBP' ||
        currRaw === 'CAD' ||
        currRaw === 'AUD'
          ? currRaw
          : defaultCurrency;

      items.push({
        id: `doc_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        documentName: fileName,
        documentType,
        pageOrLineRef: ref || `Line ${idx + 1}`,
        category: inferCategory(fieldLabel, explicitCat),
        fieldLabel,
        extractedAmount: toMoneyString(decAmt),
        currency,
        confidence: 0.98,
        status: 'extracted',
        inconsistencyFlag:
          decAmt.isZero() ? 'Zero amount extracted — verify source document.' : undefined,
      });
      return;
    }

    const kv = line.match(/^([^:=]+)[:=]\s*(?:C\$|A\$|[₹$£])?\s*([0-9,]+(?:\.[0-9]+)?)/);
    if (kv) {
      const fieldLabel = kv[1].trim();
      const amountClean = kv[2].replaceAll(',', '');
      const decAmt = decNonNegative(amountClean);
      items.push({
        id: `doc_${idx}_${Math.random().toString(36).slice(2, 7)}`,
        documentName: fileName,
        documentType,
        pageOrLineRef: `Line ${idx + 1}`,
        category: inferCategory(fieldLabel),
        fieldLabel,
        extractedAmount: toMoneyString(decAmt),
        currency: defaultCurrency,
        confidence: 0.85,
        status: 'extracted',
      });
    }
  });

  return items;
}
