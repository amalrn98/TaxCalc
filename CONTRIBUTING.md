# Contributing

Thank you for considering a contribution to TaxCalc.

## Before you start

- Check existing issues and pull requests for related work.
- For substantial changes, open an issue or discussion first so the intended scope can be agreed.
- Do not include taxpayer personal information, API keys, credentials, or production data in commits, tests, screenshots, or issue reports.
- Keep pull requests focused and explain any user-visible or tax-rule behavior changes.

## Development setup

Use Node.js 22 and npm:

```bash
npm install
npm run dev
```

The development server runs on port 3000 by default. Firebase configuration is required for authenticated Firestore features. A Gemini API key is required only to exercise server-side Gemini features. See `.env.example`.

## Validation

Run the checks relevant to your change before opening a pull request:

```bash
npm run lint
npm test
npx eslint firestore.rules
npm run build
```

The GitHub Actions CI workflow runs on GitHub-hosted Ubuntu runners. It uses Bun with a frozen lockfile, then runs the TypeScript check, tests, frontend build, and Firestore rules lint. Make sure your change passes the same checks.

## Tax-rule contributions

Tax calculations are high-impact. A tax-rule change should include:

1. Jurisdiction and tax period.
2. The official statute, tax authority publication, regulation, or government source supporting the rule.
3. Effective dates and relevant eligibility conditions.
4. The calculation method, including rounding and interactions with other rules.
5. Regression tests covering the new behavior and relevant boundary cases.
6. Any known exclusions, incomplete coverage, or assumptions.

Do not use an AI-generated answer, search snippet, blog post, or commercial calculator as the sole authority for a statutory change. Prefer primary government sources. Do not silently expand a jurisdiction's coverage label when only a subset of rules has been implemented.

The deterministic tax engine is authoritative for displayed calculations. AI features may explain or review results, but must not silently change calculated figures or be treated as legal authority.

## Pull request process

- Create a focused branch from `main`.
- Use a descriptive pull request title and explain the problem, approach, and tests.
- Link relevant issues and official tax sources.
- Include screenshots only when they help explain a frontend change, and use synthetic data.
- Wait for the required CI checks to pass and address review feedback.
- Do not merge a failing or unreviewed tax-rule change.

By contributing, you agree that your contributions are provided under the repository's Apache License 2.0.
