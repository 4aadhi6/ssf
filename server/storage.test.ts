import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ConferenceStore, normalizeMongoUri, verifyPassword } from './storage';

test('normalizeMongoUri accepts valid mongodb/mongodb+srv URIs and rejects placeholders or invalid schemes', () => {
  assert.equal(normalizeMongoUri(undefined), null);
  assert.equal(normalizeMongoUri(''), null);
  assert.equal(normalizeMongoUri('   ""  '), null);
  assert.equal(normalizeMongoUri('MY_MONGODB_URI'), null);
  assert.equal(normalizeMongoUri('cluster0.example.mongodb.net'), null);
  assert.equal(normalizeMongoUri('postgres://user:pass@localhost:5432/db'), null);

  assert.equal(
    normalizeMongoUri('  "mongodb+srv://user:pass@cluster0.mongodb.net/ssf"  '),
    'mongodb+srv://user:pass@cluster0.mongodb.net/ssf'
  );
  assert.equal(
    normalizeMongoUri('mongodb://127.0.0.1:27017/ssf'),
    'mongodb://127.0.0.1:27017/ssf'
  );
});

test('ConferenceStore falls back cleanly to local store when MONGODB_URI has an invalid scheme and bootstraps Super Admin without deadlock', async () => {
  const prevUri = process.env.MONGODB_URI;
  const prevPass = process.env.ADMIN_BOOTSTRAP_PASSCODE;
  const prevEmail = process.env.SUPER_ADMIN_EMAIL;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ssf-store-test-'));
  const tmpStoreFile = path.join(tmpDir, 'store.json');

  process.env.MONGODB_URI = 'MY_MONGODB_URI';
  process.env.SUPER_ADMIN_EMAIL = 'Adilalameen1234@gmail.com';
  process.env.ADMIN_BOOTSTRAP_PASSCODE = 'TestPass@2026';

  try {
    const testStore = new ConferenceStore({ storeFilePath: tmpStoreFile });
    await testStore.init();
    assert.equal(testStore.getBackendMode(), 'file');
    const units = await testStore.getUnits();
    assert.equal(units.length, 20);
    assert.equal(await testStore.hasSuperAdmin(), true);
    const admin = await testStore.findAdminByUsernameOrEmail('Adilalameen1234@gmail.com');
    assert.ok(admin);
    assert.equal(verifyPassword('TestPass@2026', admin.passwordHash), true);
  } finally {
    if (prevUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = prevUri;
    if (prevPass === undefined) delete process.env.ADMIN_BOOTSTRAP_PASSCODE;
    else process.env.ADMIN_BOOTSTRAP_PASSCODE = prevPass;
    if (prevEmail === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    else process.env.SUPER_ADMIN_EMAIL = prevEmail;
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
