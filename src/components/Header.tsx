import React from 'react';
import { motion } from 'motion/react';

export type ActiveTab = 'calculator' | 'residency' | 'optimise' | 'documents' | 'scenarios';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  scenarioCount: number;
  onOpenSaveModal: () => void;
  onReturnToLanding: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onSelectTab,
  scenarioCount,
  onOpenSaveModal,
  onReturnToLanding,
}) => {
  const navItems: Array<{ id: ActiveTab; label: string; mobileLabel: string }> = [
    { id: 'calculator', label: 'Calculator', mobileLabel: 'Calc' },
    { id: 'residency', label: 'Residency & Profile', mobileLabel: 'Residency' },
    { id: 'optimise', label: 'Optimise & AI', mobileLabel: 'Optimise' },
    { id: 'documents', label: 'Documents & Return', mobileLabel: 'Docs' },
    {
      id: 'scenarios',
      label: scenarioCount > 0 ? `Scenarios (${scenarioCount})` : 'Scenarios',
      mobileLabel: scenarioCount > 0 ? `Saved (${scenarioCount})` : 'Saved',
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#C9B8A0] bg-[#E7DCCB]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 md:h-16 md:gap-8 lg:px-8">
        <a
          href="#overview"
          onClick={(e) => {
            e.preventDefault();
            onReturnToLanding();
          }}
          title="Return to TaxCalc Overview"
          className="inline-flex items-center gap-2 font-editorial text-2xl font-medium tracking-[-0.02em] text-[#231B14] whitespace-nowrap shrink-0 transition-colors hover:text-[#0F5C52] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5C52]"
        >
          TaxCalc
        </a>

        <nav aria-label="Primary" className="hidden items-center gap-6 md:flex">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5C52] ${
                  isActive ? 'text-[#231B14]' : 'text-[#5C4D3F] hover:text-[#231B14]'
                }`}
              >
                {item.label}
                {isActive && (
                  <motion.span
                    layoutId="desktopNavIndicator"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-0.5 bg-[#0F5C52]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <motion.button
            type="button"
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.97 }}
            onClick={onOpenSaveModal}
            className="rounded-sm bg-[#231B14] px-3.5 py-2 text-xs font-medium text-[#F5EFE6] transition-colors hover:bg-[#0F5C52] whitespace-nowrap shrink-0 sm:px-4 sm:text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C52]"
          >
            Save Scenario
          </motion.button>
        </div>
      </div>

      {/* Compact mobile navigation strip */}
      <nav
        aria-label="Mobile Primary"
        className="flex items-center justify-around border-t border-[#C9B8A0] px-1 md:hidden"
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative px-2 py-2.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F5C52] ${
                isActive ? 'text-[#0F5C52]' : 'text-[#5C4D3F] hover:text-[#231B14]'
              }`}
            >
              {item.mobileLabel}
              {isActive && (
                <motion.span
                  layoutId="mobileNavIndicator"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  aria-hidden="true"
                  className="absolute inset-x-1.5 bottom-0 h-0.5 bg-[#0F5C52]"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
