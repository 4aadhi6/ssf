import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('firestore.rules enforces default deny and covers every blueprint collection', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  const collectionNames = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);
  for (const col of collectionNames) {
    assert.ok(
      rulesText.includes(`match /${col}/`),
      `Expected firestore.rules to include a match block for /${col}/`
    );
  }
});

test('firestore.rules enforces PII isolation, QR eligibility, email verification, and immutable audit logs', () => {
  assert.match(rulesText, /email_verified == true/);
  assert.match(rulesText, /match \/registrations\/\{registrationId\}[\s\S]*?allow get: if isValidId\(registrationId\) && isAdmin\(\);/);
  assert.match(rulesText, /match \/registrations\/\{registrationId\}[\s\S]*?allow list: if isAdmin\(\);/);
  assert.match(rulesText, /CAT-04.*CAT-05.*qrToken is string/s);
  assert.match(rulesText, /CAT-01.*CAT-02.*CAT-03.*qrToken == null/s);
  assert.match(rulesText, /match \/audit_logs\/\{logId\}[\s\S]*?allow update, delete: if false;/);
  assert.match(rulesText, /incoming\(\)\.role == 'staff'/);
});
