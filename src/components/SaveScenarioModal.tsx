import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  COUNTRY_META,
  type UnifiedTaxInput,
  type UnifiedTaxResult,
} from '../utils/taxEngine';
import { SCENARIO_NAME_MAX_LENGTH } from '../utils/cloudScenarios';
import { formatMoney } from '../utils/formatters';

interface SaveScenarioModalProps {
  isOpen: boolean;
  isCloudSignedIn: boolean;
  isSaving: boolean;
  input: UnifiedTaxInput;
  result: UnifiedTaxResult;
  onClose: () => void;
  onSave: (name: string) => void;
}

export const SaveScenarioModal: React.FC<SaveScenarioModalProps> = ({
  isOpen,
  isCloudSignedIn,
  isSaving,
  input,
  result,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setName('');
      setError('');
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const meta = COUNTRY_META[input.country];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a name for this scenario.');
      return;
    }
    if (trimmed.length > SCENARIO_NAME_MAX_LENGTH) {
      setError(`Scenario name must be ${SCENARIO_NAME_MAX_LENGTH} characters or less.`);
      return;
    }
    onSave(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-scenario-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231B14]/50 p-4 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <h2
            id="save-scenario-title"
            className="text-base font-semibold text-[#231B14]"
          >
            Save Tax Scenario
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-[#665647] transition-colors hover:bg-[#E6DAC8] hover:text-[#231B14] focus-visible:outline-2 focus-visible:outline-[#0F5C52]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-2 text-xs text-[#665647]">
          {meta.name} · {meta.yearLabels[input.taxYear]} · Gross{' '}
          {formatMoney(result.grossIncome, input.country)} · Net{' '}
          {formatMoney(result.netTakeHome, input.country)}
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <div className="flex items-baseline justify-between">
              <label
                htmlFor="scenario-name-input"
                className="block text-xs font-medium text-[#352A21]"
              >
                Scenario Name
              </label>
              <span className="text-xs text-[#665647]">
                {isCloudSignedIn ? 'Saves to Cloud' : 'Saves locally'}
              </span>
            </div>
            <input
              ref={inputRef}
              id="scenario-name-input"
              type="text"
              maxLength={SCENARIO_NAME_MAX_LENGTH}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Bengaluru ₹24L New Regime"
              className="mt-1.5 block w-full rounded-lg border border-[#BFA98E] bg-[#F7F1E7] px-3 py-2 text-sm text-[#231B14] focus:border-[#0F5C52] focus:outline-none focus:ring-2 focus:ring-[#0F5C52]/20"
            />
            {error && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-[#9B2C2C]">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#C9B8A0] bg-[#F7F1E7] px-4 py-2 text-sm font-medium text-[#352A21] transition-colors hover:bg-[#E7DCCB]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-[#0F5C52] px-4 py-2 text-sm font-medium text-[#F5EFE6] transition-colors hover:bg-[#0B463E] disabled:opacity-60"
            >
              {isSaving ? 'Saving...' : 'Save Scenario'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
