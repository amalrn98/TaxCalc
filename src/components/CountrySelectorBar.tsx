import React, { useId } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { COUNTRY_META, type CountryCode } from '../utils/taxEngine';
import { getJurisdictionCoverage } from '../jurisdictions/registry';

interface CountrySelectorBarProps {
  country: CountryCode;
  onChangeCountry: (next: CountryCode) => void;
}

const COUNTRIES: CountryCode[] = ['IN', 'US', 'UK'];

export const CountrySelectorBar: React.FC<CountrySelectorBarProps> = ({
  country,
  onChangeCountry,
}) => {
  const layoutGroupId = useId();

  return (
    <div
      role="group"
      aria-label="Tax Jurisdiction"
      className="inline-flex max-w-full items-center gap-1 rounded-lg bg-slate-200/75 p-1"
    >
      {COUNTRIES.map((code) => {
        const active = country === code;
        const coverage = getJurisdictionCoverage(code);
        const isVerified = coverage.coverageLevel === 'Verified Calculation & Optimisation';
        return (
          <button
            key={code}
            type="button"
            aria-pressed={active}
            onClick={() => onChangeCountry(code)}
            className={`relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3.5 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-teal-700 ${
              active ? 'text-slate-900' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`countryActiveBg-${layoutGroupId}`}
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-white shadow-xs"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {isVerified && (
                <ShieldCheck
                  className="h-3.5 w-3.5 text-teal-700 shrink-0"
                  aria-hidden="true"
                />
              )}
              {COUNTRY_META[code].shortName}
            </span>
          </button>
        );
      })}
    </div>
  );
};
