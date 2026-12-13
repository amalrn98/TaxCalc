import React, { useId } from 'react';
import { motion } from 'motion/react';
import { ShieldCheck } from 'lucide-react';
import { COUNTRY_META, type CountryCode } from '../utils/taxEngine';
import { getJurisdictionCoverage } from '../jurisdictions/registry';

interface CountrySelectorBarProps {
  country: CountryCode;
  onChangeCountry: (next: CountryCode) => void;
}

const COUNTRIES: CountryCode[] = ['IN', 'US', 'UK', 'CA', 'AU'];

export const CountrySelectorBar: React.FC<CountrySelectorBarProps> = ({
  country,
  onChangeCountry,
}) => {
  const layoutGroupId = useId();

  return (
    <div
      role="group"
      aria-label="Tax Jurisdiction"
      className="inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-[#D8C9B3] p-1"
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
            data-testid={`country-btn-${code}`}
            onClick={() => onChangeCountry(code)}
            className={`relative inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-3 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#0F5C52] ${
              active ? 'text-[#231B14]' : 'text-[#524336] hover:text-[#231B14]'
            }`}
          >
            {active && (
              <motion.span
                layoutId={`countryActiveBg-${layoutGroupId}`}
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                aria-hidden="true"
                className="absolute inset-0 rounded-md bg-[#F7F1E7] shadow-xs"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1">
              {isVerified && (
                <ShieldCheck
                  className="hidden h-3.5 w-3.5 text-[#0F5C52] shrink-0 sm:inline-block"
                  aria-hidden="true"
                />
              )}
              <span>{COUNTRY_META[code].shortName}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
};
