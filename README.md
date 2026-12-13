# TaxCalc

TaxCalc is an open-source tax platform for individuals. It calculates tax with exact decimal math, checks tax residency rules, compares lawful tax options, prepares draft returns, and gives optional AI explanations.

> **Important:** TaxCalc is software. It is not a licensed CPA, Chartered Accountant, or regulated tax advisor. Check important tax decisions with a qualified tax professional.

## What TaxCalc Does

- **Deterministic Tax Engine:** Computes income tax, capital gains, equity vesting, and advance tax with 28-digit decimal arithmetic (`decimal.js`). No AI model calculates tax numbers.
- **Honest Jurisdiction Coverage:** Links tax rules to official government sources and shows clear coverage labels and known limits.
- **Taxpayer Profile and Provenance:** Keeps user-entered facts, document extractions, verified facts, and calculated outputs separate.
- **Global Tax Residency:** Evaluates physical-presence tests for India (Section 6), the United States (IRC §7701(b) SPT), and the United Kingdom (HMRC SRT). It warns when dual residency triggers treaty tie-breaker rules.
- **Lawful Tax Optimisation:** Separates zero-spend options (such as regime switches) from options that need new cash or lock-in (such as pension or Section 80C deposits).
- **Document Verification Gate:** Parses CSV or text statements offline, or extracts fields with Google Gemini after user consent. Extracted values stay unverified until the user approves them.
- **Draft Return and Audit Trail:** Builds jurisdiction-specific draft return schedules (ITR-1/ITR-2, Form 1040, SA100) and logs key actions in an append-only timeline.
- **Privacy-First Gemini Integration:** Calls Google Gemini only from the backend server, redacts personal identifiers first, and stays off until the user enables it.
- **Saved Scenarios:** Stores scenarios locally in the browser or syncs them to Firebase Firestore after Google sign-in.

## Jurisdiction Coverage

| Jurisdiction | Tax Periods | Status | Primary Sources |
|---|---|---|---|
| India (INR) | FY 2025-26, FY 2026-27 | **Verified Calculation & Optimisation** | Income-tax Act, 1961 (Finance Act, 2025), Sections 115BAC(1A), 87A, 111A, 112A, 6 |
| United States (USD) | 2025, 2026 | **Illustrative** | IRS Federal Brackets, SSA OASDI Wage Base, IRC §7701(b) |
| United Kingdom (GBP) | 2025/26, 2026/27 | **Illustrative** | HMRC Income Tax Rates, National Insurance, RDR3 SRT |
| Canada, Australia | Planned | **Not Implemented** | — |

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

Run the unit tests and Firestore security rules tests:

```bash
npx --yes tsx --test src/utils/taxEngine.test.ts firestore.rules.test.ts
```

Run TypeScript type checks and Firestore rules lint:

```bash
npm run lint
npx eslint firestore.rules
```

## Privacy and Security Rules

- The browser never receives `GEMINI_API_KEY`.
- External AI processing is **OFF by default**. Users can turn it off at any time.
- The backend redacts emails, phone numbers, PAN, SSN, NINO, and long account numbers before sending text to Gemini.
- The backend logs execution metadata only. It does not log taxpayer documents or financial payloads.
- TaxCalc does not submit filings directly to government portals.

## Roadmap

- Add senior and super-senior Old Regime slabs and surcharge marginal relief for India.
- Elevate United States (state brackets) and United Kingdom schedules from Illustrative to Verified.
- Add Canada and Australia jurisdiction modules.
- Add authorized filing export connectors when government API access is available.

## License

TaxCalc is licensed under the Apache License 2.0. See [LICENSE](./LICENSE).
