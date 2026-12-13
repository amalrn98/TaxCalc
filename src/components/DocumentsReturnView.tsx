import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSpreadsheet,
  FileUp,
  History,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type {
  AiConsentSettings,
  AuditEvent,
  DocumentExtractionItem,
} from '../domain/models';
import type { DraftReturnPackage } from '../utils/returnBuilder';
import {
  parseStructuredTaxDocumentLocally,
  SAMPLE_TAX_DOCUMENTS,
} from '../utils/documentParser';
import type { CountryCode } from '../utils/taxEngine';
import { CountrySelectorBar } from './CountrySelectorBar';

interface DocumentsReturnViewProps {
  country: CountryCode;
  onChangeCountry: (country: CountryCode) => void;
  aiConsent: AiConsentSettings;
  extractedItems: DocumentExtractionItem[];
  onSetExtractedItems: (items: DocumentExtractionItem[]) => void;
  onVerifyExtractedItem: (item: DocumentExtractionItem) => void;
  onRejectExtractedItem: (itemId: string) => void;
  draftReturn: DraftReturnPackage;
  onExportDraftReturn: () => void;
  auditEvents: AuditEvent[];
}

export const DocumentsReturnView: React.FC<DocumentsReturnViewProps> = ({
  country,
  onChangeCountry,
  aiConsent,
  extractedItems,
  onSetExtractedItems,
  onVerifyExtractedItem,
  onRejectExtractedItem,
  draftReturn,
  onExportDraftReturn,
  auditEvents,
}) => {
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('Pasted_Statement.csv');
  const [isExtractingAi, setIsExtractingAi] = useState(false);
  const [extractMessage, setExtractMessage] = useState<string | null>(null);
  const [extractError, setExtractError] = useState<string | null>(null);

  const countrySamples = SAMPLE_TAX_DOCUMENTS.filter((s) => s.country === country);

  const handleLoadSample = (sampleId: string) => {
    const sample = SAMPLE_TAX_DOCUMENTS.find((s) => s.id === sampleId);
    if (!sample) return;
    setFileName(sample.fileName);
    setRawText(sample.rawText);
    setExtractError(null);
    const items = parseStructuredTaxDocumentLocally(
      sample.rawText,
      sample.fileName,
      sample.country,
      sample.documentType
    );
    onSetExtractedItems(items);
    setExtractMessage(
      `Loaded ${items.length} unverified line item(s) from ${sample.fileName}. Review and verify before applying.`
    );
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 250_000) {
      setExtractError('File exceeds the 250 KB browser text preview limit.');
      return;
    }
    const text = await file.text();
    setFileName(file.name);
    setRawText(text);
    setExtractError(null);
    const items = parseStructuredTaxDocumentLocally(text, file.name, country, 'csv_import');
    onSetExtractedItems(items);
    setExtractMessage(
      items.length > 0
        ? `Parsed ${items.length} unverified observation(s) locally from ${file.name}.`
        : `Loaded ${file.name}. Click "Extract with Gemini" (if enabled) or use CSV/Key:Value lines.`
    );
  };

  const handleLocalParse = () => {
    setExtractError(null);
    if (!rawText.trim()) {
      setExtractError('Paste document lines or load a synthetic sample document first.');
      return;
    }
    const items = parseStructuredTaxDocumentLocally(rawText, fileName, country, 'csv_import');
    if (items.length === 0) {
      setExtractError(
        'No structured CSV or Key: Value monetary lines detected. Try a sample document or format lines as "Gross Salary: 1850000".'
      );
      return;
    }
    onSetExtractedItems(items);
    setExtractMessage(
      `Parsed ${items.length} observation(s) locally (offline). Every item requires explicit user verification.`
    );
  };

  const handleGeminiExtract = async () => {
    setExtractError(null);
    if (!aiConsent.externalAiEnabled) {
      setExtractError(
        'External AI is currently OFF. Enable Gemini consent in the Optimise & AI tab, or use Offline Local Parse.'
      );
      return;
    }
    if (!rawText.trim()) {
      setExtractError('Paste or upload document text first.');
      return;
    }
    setIsExtractingAi(true);
    try {
      const response = await fetch('/api/v1/ai/extract-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consentGranted: true,
          jurisdiction: country,
          fileName,
          documentType:
            country === 'IN'
              ? 'form16'
              : country === 'US'
                ? 'w2'
                : country === 'CA'
                  ? 't4'
                  : country === 'AU'
                    ? 'ato_income_statement'
                    : 'p60',
          rawText,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        setExtractError(data?.message || 'Gemini document extraction failed.');
        return;
      }
      onSetExtractedItems(data.items ?? []);
      setExtractMessage(
        `Extracted ${(data.items ?? []).length} unverified item(s) via Gemini (${data.model}). ${data.redactionSummary}`
      );
    } catch {
      setExtractError('Failed to contact backend extraction endpoint.');
    } finally {
      setIsExtractingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            Document Verification, Draft Return &amp; Audit Trail
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            Extracted document observations preserve source provenance and never enter your tax
            calculation until you explicitly verify them.
          </p>
        </div>
        <CountrySelectorBar country={country} onChangeCountry={onChangeCountry} />
      </div>

      {/* Part 1: Document Ingestion & Verification Gate */}
      <section
        aria-labelledby="doc-ingest-heading"
        className="rounded-xl border border-slate-200 bg-white p-6"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-5 w-5 text-teal-700" aria-hidden="true" />
            <h2 id="doc-ingest-heading" className="text-base font-semibold text-slate-900">
              Document Ingestion &amp; Provenance Gate
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {countrySamples.map((sample) => (
              <motion.button
                key={sample.id}
                type="button"
                whileTap={{ scale: 0.97 }}
                onClick={() => handleLoadSample(sample.id)}
                className="rounded-lg border border-teal-700 bg-teal-50/50 px-3 py-1.5 text-xs font-medium text-teal-900 hover:bg-teal-50"
              >
                Load {sample.label}
              </motion.button>
            ))}

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
              <FileUp className="h-3.5 w-3.5" aria-hidden="true" />
              Upload CSV / TXT
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleFileUpload}
                className="sr-only"
              />
            </label>
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="doc-raw-text" className="block text-xs font-medium text-slate-700">
            Document Text / CSV Preview ({fileName})
          </label>
          <textarea
            id="doc-raw-text"
            rows={4}
            placeholder="Paste CSV rows or Key: Value lines (e.g., Gross Salary: 2150000) or load a synthetic sample above..."
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-slate-50/50 p-3 font-mono text-xs text-slate-800 focus:border-teal-700 focus:bg-white focus:outline-none"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={handleLocalParse}
              className="rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              Parse Locally (Offline)
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              disabled={isExtractingAi}
              onClick={handleGeminiExtract}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              <Sparkles className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {isExtractingAi ? 'Extracting...' : 'Extract with Gemini (PII-Redacted)'}
            </motion.button>
          </div>

          {extractMessage && (
            <p className="mt-2.5 text-xs font-medium text-teal-800">{extractMessage}</p>
          )}
          {extractError && (
            <p role="alert" className="mt-2.5 text-xs font-medium text-red-700">
              {extractError}
            </p>
          )}
        </div>

        {/* Extracted Observations Verification Table */}
        {extractedItems.length > 0 && (
          <div className="mt-5 overflow-x-auto border-t border-slate-100 pt-4">
            <h3 className="mb-2 text-xs font-semibold text-slate-900">
              Extracted Observations (Mandatory User Verification Before Applying)
            </h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Field &amp; Provenance</th>
                  <th className="py-2 pr-3 text-right font-medium">Amount</th>
                  <th className="py-2 pr-3 font-medium">Confidence</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {extractedItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{item.fieldLabel}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.documentName} · {item.pageOrLineRef}
                      </div>
                      {item.inconsistencyFlag && (
                        <div className="mt-0.5 text-[11px] text-amber-700">
                          Warning: {item.inconsistencyFlag}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {item.currency} {Number(item.extractedAmount).toLocaleString()}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-600 tabular-nums">
                      {Math.round(item.confidence * 100)}%
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                          item.status === 'verified'
                            ? 'bg-teal-50 text-teal-800 ring-1 ring-inset ring-teal-200'
                            : item.status === 'rejected'
                              ? 'bg-slate-100 text-slate-500 line-through'
                              : 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200'
                        }`}
                      >
                        {item.status === 'verified'
                          ? 'Verified & Applied'
                          : item.status === 'rejected'
                            ? 'Rejected'
                            : 'Extracted (Unverified)'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      {item.status === 'extracted' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onVerifyExtractedItem(item)}
                            className="rounded bg-teal-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-teal-800"
                          >
                            Verify &amp; Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => onRejectExtractedItem(item.id)}
                            className="rounded border border-slate-200 px-2 py-1 text-[11px] text-slate-600 hover:bg-slate-100"
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Reviewed</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Part 2: Jurisdiction-Specific Draft Return & Readiness Checks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="draft-return-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-2">
              <ClipboardList className="mt-0.5 h-5 w-5 text-teal-700" aria-hidden="true" />
              <div>
                <h2 id="draft-return-heading" className="text-base font-semibold text-slate-900">
                  {draftReturn.schemaName}
                </h2>
                <p className="font-mono text-[11px] text-slate-500">
                  Schema {draftReturn.schemaVersion} · {draftReturn.taxPeriod} ·{' '}
                  {draftReturn.coverageLevel}
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onExportDraftReturn}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Export Draft JSON
            </motion.button>
          </div>

          {/* Readiness Validation Checks */}
          <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {draftReturn.readinessChecks.map((chk) => (
              <div
                key={chk.id}
                className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs ${
                  chk.status === 'pass'
                    ? 'border-teal-200/80 bg-teal-50/40 text-teal-950'
                    : 'border-amber-200 bg-amber-50/60 text-amber-950'
                }`}
              >
                {chk.status === 'pass' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                )}
                <div>
                  <div className="font-semibold">{chk.label}</div>
                  <div className="text-[11px] opacity-85">{chk.detail}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Return Schedule Lines */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Schedule Ref</th>
                  <th className="py-2 pr-3 font-medium">Line Description</th>
                  <th className="py-2 pr-3 text-right font-medium">Decimal Amount</th>
                  <th className="py-2 font-medium">Rule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {draftReturn.lines.map((line, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3 font-mono text-[11px] text-slate-600">
                      {line.scheduleCode}
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-900">{line.label}</td>
                    <td className="py-2 pr-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {line.amount}
                    </td>
                    <td className="py-2 font-mono text-[11px] text-teal-800">{line.ruleId}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[11px] text-slate-500">
            {draftReturn.disclaimer}
          </p>
        </section>

        {/* Part 3: Append-Only Audit Event Timeline */}
        <section
          aria-labelledby="audit-log-heading"
          className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-teal-700" aria-hidden="true" />
              <h2 id="audit-log-heading" className="text-base font-semibold text-slate-900">
                Append-Only Audit Trail
              </h2>
            </div>
            <span className="font-mono text-xs text-slate-500">{auditEvents.length} events</span>
          </div>

          <ol className="mt-4 max-h-96 space-y-3 overflow-y-auto pr-1 text-xs">
            {auditEvents.map((ev) => (
              <li
                key={ev.id}
                className="rounded-lg border border-slate-100 bg-slate-50/70 p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold text-teal-800">
                    <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                    {ev.eventType}
                  </span>
                  <span className="font-mono text-[10px] text-slate-400">
                    {new Date(ev.timestamp).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-1 text-slate-700">{ev.summary}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  );
};
