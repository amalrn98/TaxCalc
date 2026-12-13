# Security Policy

## Supported versions

Security fixes are applied to the current default branch, `main`. There are no separate maintained release branches at this time.

## Reporting a vulnerability

Please do not report exploitable vulnerabilities in a public issue or pull request.

If GitHub Private Vulnerability Reporting is enabled for this repository, use the repository's **Security** tab and select **Report a vulnerability** to send a private report. If that option is unavailable, contact the repository maintainer through their GitHub profile and ask for a private channel.

Include, where possible:

- A clear description of the affected component and impact.
- The steps needed to reproduce the issue.
- A proof of concept that does not access, alter, or expose another person's data.
- Any suggested mitigation.

Do not include real taxpayer records, API keys, passwords, access tokens, or other secrets in a report.

Please allow time for the maintainer to investigate and prepare a fix before making the issue public. There is no formal bug-bounty programme or guaranteed response-time SLA.

## Security design notes

- Gemini API credentials belong on the server and must never be included in frontend code or committed files.
- AI request bodies are validated with Zod. Document extraction and free-form explanations require explicit consent.
- Sensitive text is redacted before document text or free-form questions are sent to Gemini. Redaction is a safeguard, not a guarantee that every possible identifier will be detected.
- Automatic second-opinion requests use an anonymized numeric calculation snapshot.
- Firestore rules deny unmatched document paths by default. Saved scenarios require a verified user and enforce owner-scoped access and payload validation.
- AI endpoints have an in-memory per-IP request limit and quota cooldown. These controls are process-local, not distributed.
- Provider diagnostics are intended to record bounded error metadata, not taxpayer request payloads.

## Deployment and operational limitations

The current application is a single Render web service. Before deploying multiple instances, replace process-local rate limiting, cache, in-flight request deduplication, and quota cooldown state with shared infrastructure.

The repository's Firestore rules tests currently include source-invariant checks. They are not a substitute for authorization tests against the Firebase Emulator. Run emulator-based tests before making material changes to authentication or database rules.

Report suspected secret exposure immediately. Rotate affected credentials in the relevant provider dashboard, remove the exposed value from active configuration, and assess whether repository history or deployment logs also need remediation.
