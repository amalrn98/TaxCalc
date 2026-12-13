# TaxCalc

TaxCalc is an open-source tax calculation and planning platform for individuals across India, the United States, the United Kingdom, Canada, and Australia. It combines deterministic tax calculations, tax-residency checks, lawful planning comparisons, draft-return schedules, and an automatic AI second opinion.

> **Important:** TaxCalc is software, not a licensed CPA, Chartered Accountant, or regulated tax adviser. Verify important tax decisions with a qualified professional and the relevant tax authority.

## Features

- **Deterministic tax engine:** Uses `decimal.js` for financial arithmetic. AI does not calculate or replace the engine's tax figures.
- **Five-country coverage:** Income tax and selected payroll, capital gains, residency, and planning rules for India, the US, the UK, Canada, and Australia.
- **Tax residency checks:** Evaluates country-specific physical-presence tests and flags cases where treaty tie-breaker analysis may be needed.
- **Lawful planning comparisons:** Separates options that do not require new spending from deductions or contributions that may involve cash outlay or lock-in.
- **Document extraction:** Supports offline CSV/text parsing and consent-based Gemini extraction. AI-extracted fields remain unverified until the user reviews them.
- **Draft return schedules:** Prepares draft schedules for supported return types. TaxCalc does not submit filings to government portals.
- **Automatic Gemini second opinion:** Reviews completed deterministic calculations. The current default is a model-based review without live Search grounding. It can flag outdated statutory assumptions, so its conclusions must be checked against official sources. The deterministic result remains authoritative.
- **Saved scenarios:** Stores scenarios locally or syncs them to Firestore after Google sign-in.

## Jurisdiction coverage

Coverage varies by tax year and tax feature. The application identifies supported rules, assumptions, and known gaps. Do not interpret a country being listed as complete coverage of every tax, region, deduction, or filing scenario.

| Jurisdiction | Supported periods | Coverage notes |
|---|---|---|
| India (INR) | FY 2025-26, FY 2026-27 | Partial statutory coverage. Some deductions, age-specific provisions, and section mappings remain incomplete. |
| United States (USD) | 2025, 2026 | Federal calculations and selected state schedules and payroll rules. |
| United Kingdom (GBP) | 2025/26, 2026/27 | rUK and Scottish income tax, selected National Insurance, capital gains, and residency rules. |
| Canada (CAD) | 2025, 2026 | Federal calculations and selected provincial schedules, CPP/EI, and registered-plan rules. |
| Australia (AUD) | FY 2025-26, FY 2026-27 | Resident income tax, selected levies, superannuation, HELP/HECS, and residency rules. |

Always review the in-app coverage notes and linked official sources for the relevant scenario.

## Technology stack

### Application

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS 4, Motion, Lucide
- **Backend:** Node.js 22, Express 5, TypeScript
- **Validation:** Zod
- **Financial arithmetic:** `decimal.js`
- **Authentication and persistence:** Firebase Authentication and Cloud Firestore
- **AI integration:** Google Gemini through the official `@google/genai` SDK and a server-side provider adapter

### CI

GitHub Actions runs the `.github/workflows/ci.yml` workflow on GitHub-hosted `ubuntu-latest` runners. It runs for pushes to `main` and `fix/**`, and for pull requests targeting `main`.

The workflow:

1. Checks out the repository with `actions/checkout`.
2. Installs Bun using `oven-sh/setup-bun`.
3. Installs dependencies with `bun install --frozen-lockfile`.
4. Runs the TypeScript check (`bun run lint`).
5. Runs the tax-engine tests and Firestore rules source-invariant tests (`bun run test`).
6. Builds the frontend (`bun run build`).
7. Lints the Firestore rules source (`bunx eslint firestore.rules`).

The workflow has read-only repository-content permissions. A passing CI run does not replace jurisdiction-specific legal review, Firebase Emulator authorization tests, or production monitoring.

## Hosting and deployment

The current public deployment is hosted as one **Render Free Web Service** in Singapore:

- **Live application:** [taxcalc-hq18.onrender.com](https://taxcalc-hq18.onrender.com)
- **Hosting provider:** Render
- **Runtime:** Node.js
- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- **Deployment branch:** `main`
- **Deployment trigger:** Render auto-deploys when a new commit reaches the configured branch.

The service builds the Vite frontend and serves its static output through the Express application. The frontend and API therefore share one Render service. The free service may spin down after inactivity, so the first request after a quiet period can take longer while it starts.

GitHub Actions provides CI validation. Render provides application hosting and deployment. They are separate systems. A push to `main` can trigger a Render deployment even if a developer did not manually request one. Keep this in mind when merging changes.

Firebase Authentication and Cloud Firestore are managed services configured separately from Render. Gemini requests are made server-side using the configured Google AI API key.

## Local development

Requirements:

- Node.js 22 or a compatible current Node.js release
- npm (or Bun if you prefer to use the CI package manager)
- Firebase project configuration for authenticated Firestore features
- Gemini API key only if you want to exercise AI features

Install and run:

```bash
npm install
npm run dev
```

The development server runs on port 3000 by default.

Build and validate:

```bash
npm run lint
npm test
npx eslint firestore.rules
npm run build
```

To run the production server locally after building:

```bash
npm start
```

See `.env.example` for supported server environment variables. Keep real credentials in your local environment or hosting provider's secret store. Never commit a populated `.env` file.

## Gemini configuration and limitations

- `GEMINI_API_KEY` is used only by the backend. Do not expose it in frontend variables or client bundles.
- `GEMINI_MODEL` optionally selects the model. If omitted or invalid, the adapter uses its configured default.
- `GEMINI_SEARCH_GROUNDING` defaults to `false`. Enabling it requires a Gemini API tier that supports Search grounding. If a grounded request fails specifically because of quota exhaustion, the current adapter falls back to a model-only review.
- The model-only review has no live access to current tax authority publications. It can be outdated or incorrect. Treat it as an additional review signal, not a source of legal authority.
- The second-opinion endpoint sends an anonymized numeric calculation snapshot, not taxpayer names, email addresses, or tax identifiers.
- Document extraction and free-form explanation are separate consent-based AI features. The backend applies sensitive-text redaction before sending their content to Gemini, but users should still avoid submitting unnecessary personal information.

## Security and privacy

See [SECURITY.md](./SECURITY.md) for vulnerability reporting and security practices.

Key safeguards include server-side handling of the Gemini API key, schema validation on AI endpoints, consent checks for document extraction and explanations, sensitive-text redaction, owner-scoped Firestore rules for saved scenarios, and a default-deny Firestore rule for unmatched paths.

The public AI endpoints use an in-memory per-IP rate limiter. This is suitable only for the current single-instance deployment model. It is not a distributed rate limiter and must be replaced with shared storage before scaling to multiple application instances.

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request. Changes to tax rules should include the jurisdiction, tax period, official source, assumptions, and regression tests.

## License

TaxCalc is licensed under the Apache License 2.0. See [LICENSE](./LICENSE).
