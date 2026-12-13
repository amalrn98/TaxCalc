# TaxCalc

TaxCalc is an open-source global tax platform for individuals. It calculates tax with exact decimal math, checks tax residency rules across five countries, compares lawful tax options, prepares draft returns, and gives optional AI explanations.

> **Important:** TaxCalc is software. It is not a licensed CPA, Chartered Accountant, or regulated tax advisor. Check important tax decisions with a qualified tax professional.

## What TaxCalc Does

- **Editorial Front Door:** Opens with a luxury typography and animated minimalist overview featuring a live five-nation calculation specimen before entering the interactive workspace.
- **Deterministic Tax Engine:** Computes income tax, state or provincial brackets, capital gains, equity vesting, and advance tax with 28-digit decimal arithmetic (`decimal.js`). No AI model calculates tax numbers.
- **Honest Jurisdiction Coverage:** Links every tax rule to official government sources and states verified scopes and known limits clearly.
- **Taxpayer Profile and Provenance:** Keeps user-entered facts, document extractions, verified facts, and calculated outputs separate.
- **Global Tax Residency:** Evaluates physical-presence tests for India (Section 6), the United States (IRC §7701(b) SPT), the United Kingdom (HMRC SRT), Canada (CRA ITA s.250(1)), and Australia (ATO ITAA s.6(1)). It warns when dual residency triggers treaty tie-breaker rules.
- **Lawful Tax Optimisation:** Separates zero-spend options (such as regime switches or salary sacrifice) from options that need new cash or lock-in (such as 401(k), HSA, RRSP, FHSA, Superannuation, or Section 80C deposits).
- **Document Verification Gate:** Parses CSV or text statements offline (including synthetic Form 16, W-2, P60, T4, and ATO Income Statements), or extracts fields with Google Gemini after user consent. Extracted values stay unverified until the user approves them.
- **Draft Return and Audit Trail:** Builds jurisdiction-specific draft return schedules (ITR-1/ITR-2, Form 1040, SA100/SA302, CRA T1 General, ATO Individual Tax Return) and logs key actions in an append-only timeline.
- **Automatic Gemini Second Opinion:** Runs completed deterministic calculations through server-side Google Gemini with Google Search Grounding to check statutory updates and cite live sources, using anonymized numeric calculation data. Users can pause auto-checks at any time.
- **Saved Scenarios:** Stores scenarios locally in the browser or syncs them to Firebase Firestore after Google sign-in.

## Jurisdiction Coverage

| Jurisdiction | Tax Periods | Status | Primary Sources |
|---|---|---|---|
| India (INR) | FY 2025-26, FY 2026-27 | **Partial statutory coverage** | FY 2025-26: Income-tax Act, 1961 and Finance Act, 2025. FY 2026-27: Income-tax Act, 2025 and Finance Act, 2026. Section mapping and selected deductions remain incomplete. |
| United States (USD) | 2025, 2026 | **Verified Calculation & Optimisation** | IRS Rev. Proc. 2024-40 / 2025-32, CA FTB & NY DTF Progressive Brackets, MA Surtax, SSA OASDI, IRC §7701(b) |
| United Kingdom (GBP) | 2025/26, 2026/27 | **Verified Calculation & Optimisation** | HMRC rUK & Scottish 6-Band Income Tax, ITA 2007 s.35 Taper, Class 1/4 NI, CGT, RDR3 SRT |
| Canada (CAD) | 2025, 2026 | **Verified Calculation & Optimisation** | CRA Federal Tax, ON (+ Surtax), BC, AB, QC (+ 16.5% Abatement), CPP/CPP2/EI, RRSP/FHSA, ITA s.250(1) |
| Australia (AUD) | FY 2025-26, FY 2026-27 | **Verified Calculation & Optimisation** | ATO Stage 3 Resident Brackets, LITO, 2% Medicare Levy, MLS, Concessional Super, HELP/HECS, ITAA s.6(1) |

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion (`motion/react`), Lucide icons
- **Backend:** Node.js 22, Express (`server.ts`), Zod schema validation
- **Tax Math:** `decimal.js` (zero binary floating-point money math)
- **Database and Auth:** Firebase Authentication and Cloud Firestore with owner-scoped security rules
- **Optional AI Provider:** Official `@google/genai` SDK behind a provider adapter (`server/ai/provider.ts`)

## Quick Start

1. Install the dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` if you want optional backend Gemini explanations:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY` in `.env`. Keep the file private and never commit secrets. TaxCalc still works fully without an API key.
3. Start the full-stack server on port 3000:
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   ```

## Tests and Checks

Run the unit tests and Firestore rules source-invariant checks:

```bash
npm test
```

The Firestore test currently checks rule-source invariants. It does not replace Firebase Emulator authorization tests.

Run TypeScript type checks and Firestore rules lint:

```bash
npm run lint
npx eslint firestore.rules
```

## Privacy and Security Rules

- The browser never receives `GEMINI_API_KEY`.
- Automatic Gemini second-opinion checks send anonymized calculation data only (no names, emails, or tax IDs) and can be paused at any time for fully local use.
- Public AI endpoints enforce an in-memory per-IP request limit. Configure `TRUST_PROXY_HOPS` only when the server is behind a known number of trusted reverse proxies.
- The backend redacts emails, phone numbers, PAN, SSN, NINO, SIN, TFN, and long account numbers before sending document text or questions to Gemini.
- The backend logs execution metadata only. It does not log taxpayer documents or financial payloads.
- TaxCalc does not submit filings directly to government portals.

## Roadmap

- Add senior and super-senior Old Regime slabs and surcharge cliff marginal relief for India.
- Add remaining smaller US state and Canadian provincial/territorial progressive schedules.
- Add authorized filing export connectors when official government API access is available.

## License

TaxCalc is licensed under the Apache License 2.0. See [LICENSE](./LICENSE).
