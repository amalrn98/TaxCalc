# TaxCalc Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path in `/databases/{database}/documents` is explicitly denied.
2. **Verified Ownership**: Only authenticated users with `request.auth.token.email_verified == true` may read, list, create, update, or delete their own documents in `/scenarios/{scenarioId}`.
3. **No Cross-User Leakage**: `allow get`, `allow list`, and `allow delete` strictly verify `existing().ownerId == request.auth.uid` (no blanket `isSignedIn()` reads).
4. **Path ID Hardening**: `scenarioId` on single-document operations (`get`, `create`, `update`, `delete`) must satisfy `isValidId(scenarioId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars).
5. **Strict Schema & No Ghost Fields**: Creation enforces `data.keys().hasAll(...) && data.keys().hasOnly(...)` with explicit type checks, numeric range bounds, enum checks (`US`, `IN`, `UK`), and string `.size()` limits (`name.size() >= 1 && name.size() <= 60`, `ownerId.size() <= 128`).
6. **Immutable Ownership & Temporal Integrity**: `createdAt == request.time` and `updatedAt == request.time` on create; on update, `ownerId` and `createdAt` are immutable and `updatedAt == request.time` with `affectedKeys().hasOnly(...)`.
7. **Zero PII Stored**: No emails, phone numbers, or addresses are persisted in Firestore documents.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Read/List**: `auth == null` attempting `get` or `list` on `/scenarios`.
2. **Unverified Email Write**: `auth.token.email_verified == false` attempting `create` on `/scenarios/s1`.
3. **Identity Spoofing on Create**: `ownerId: "other-user-uid"` while authenticated as `"user-a"`.
4. **Cross-User Get**: `"user-b"` attempting `get` on `"user-a"`'s scenario.
5. **Cross-User List / Query Scraping**: `"user-b"` listing `/scenarios` without matching `ownerId == "user-b"`.
6. **Shadow / Ghost Field Injection**: Valid payload plus `"isAdmin": true` or `"role": "superadmin"`.
7. **Oversized Name / Resource Exhaustion**: `name` of 500 characters (`> 60` maxLength).
8. **Invalid Country Enum**: `country: "MARS"` (not in `['US', 'IN', 'UK']`).
9. **Path ID Poisoning**: `scenarioId` containing invalid characters or > 128 chars.
10. **Client-Forged Timestamp**: `createdAt` set to a past client timestamp instead of `request.time`.
11. **Ownership Transfer on Update**: Attempting to mutate `ownerId` or `createdAt` during an `update`.
12. **Value Poisoning on Allowed Update Field**: Updating `name` with a boolean (`true`) or empty string (`""`).
