import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync('firestore.rules', 'utf8');
const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));

test('firestore.rules enforces default-deny catch-all and rules_version 2', () => {
  assert.match(rulesContent, /rules_version\s*=\s*'2';/);
  assert.match(rulesContent, /match\s+\/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('firestore.rules secures every collection in firebase-blueprint.json', () => {
  assert.ok(blueprint.firestore['/scenarios/{scenarioId}']);
  assert.match(rulesContent, /match\s+\/scenarios\/\{scenarioId\}/);
});

test('Dirty Dozen security invariants are enforced by rule predicates', () => {
  // 1-2: Verified user auth gate
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);
  // 3-5: Owner identity binding on get, list, create, update, delete
  assert.match(rulesContent, /data\.ownerId == request\.auth\.uid/);
  assert.match(rulesContent, /existing\(\)\.ownerId == request\.auth\.uid/);
  // 6: Strict keys allowlist (blocks ghost fields)
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesContent, /payload\.keys\(\)\.hasOnly\(/);
  // 7: Synchronized maxLength constraint from blueprint (name <= 60)
  assert.equal(blueprint.entities.TaxScenario.properties.name.maxLength, 60);
  assert.match(rulesContent, /data\.name\.size\(\) <= 60/);
  // 8: Country enum guard
  assert.match(rulesContent, /country in \['US', 'IN', 'UK', 'CA', 'AU'\]/);
  // 9: Path variable ID hardening
  assert.match(rulesContent, /isValidId\(scenarioId\)/);
  // 10-11: Server timestamp integrity & immutable ownership
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rulesContent, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  // 12: Action-based updates validate full schema first
  assert.match(rulesContent, /allow update: if isVerified\(\)\s*&& isValidId\(scenarioId\)\s*&& isValidTaxScenario\(incoming\(\)\)/);
});
