import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { MongoClient, type Db } from 'mongodb';
import {
  APPROVED_UNITS,
  CATEGORIES,
  CLASS_OPTIONS,
  type UnitDef,
} from '../src/shared/constants';
import type {
  AdminRole,
  AttendanceRecord,
  RegistrationRecord,
  RegistrationSource,
} from '../src/shared/validation';

export interface ConferenceSettings {
  registrationOpen: boolean;
  walkInRehearsalMode: boolean;
  posterUrl: string | null;
  eventSubtitle: string;
  announcementText: string;
}

export interface AdminAccountRecord {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  role: AdminRole;
  passwordHash: string | null;
  passwordChangedByUser?: boolean;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export type PublicAdminAccount = Omit<AdminAccountRecord, 'passwordHash'>;

export interface SessionRecord {
  id: string;
  accountId: string;
  role: AdminRole;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  actorId: string;
  actorUsername: string;
  actorRole: AdminRole;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

interface StoreSnapshot {
  units: UnitDef[];
  registrations: RegistrationRecord[];
  attendance: AttendanceRecord[];
  adminAccounts: AdminAccountRecord[];
  sessions: SessionRecord[];
  auditLogs: AuditLogRecord[];
  settings: ConferenceSettings;
  sequenceCounter: number;
}

export interface EnrichedRegistration extends RegistrationRecord {
  unitName: string;
  categoryName: string;
  classLabel: string | null;
  attendance: AttendanceRecord | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_FILE = path.join(DATA_DIR, 'conference-store.json');
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

const DEFAULT_SETTINGS: ConferenceSettings = {
  registrationOpen: true,
  walkInRehearsalMode: false,
  posterUrl: null,
  eventSubtitle: 'Unit-level & Campus Student Gathering — Mannancherry',
  announcementText: 'Bring your printed or mobile QR pass if you are in Plus One, Plus Two, or Degree.',
};

function cloneDefaultStore(): StoreSnapshot {
  return {
    units: APPROVED_UNITS.map((u) => ({ ...u })),
    registrations: [],
    attendance: [],
    adminAccounts: [],
    sessions: [],
    auditLogs: [],
    settings: { ...DEFAULT_SETTINGS },
    sequenceCounter: 0,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function sanitizeAccount(acc: AdminAccountRecord): PublicAdminAccount {
  const { passwordHash: _ignored, ...safe } = acc;
  return safe;
}

export function normalizeMongoUri(raw?: string | null): string | null {
  if (!raw) return null;
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (!cleaned || /^MY_/i.test(cleaned)) {
    return null;
  }
  if (!/^mongodb(\+srv)?:\/\//i.test(cleaned)) {
    return null;
  }
  return cleaned;
}

export class ConferenceStore {
  private mongoClient: MongoClient | null = null;
  private mongoDb: Db | null = null;
  private initPromise: Promise<void> | null = null;
  private fileLock: Promise<void> = Promise.resolve();
  private sessionSecret: string;
  private storeFile: string;

  constructor(options?: { storeFilePath?: string }) {
    this.storeFile = options?.storeFilePath ?? STORE_FILE;
    this.sessionSecret =
      process.env.SESSION_SECRET?.trim() ||
      crypto.createHmac('sha256', process.env.APP_URL || 'ssf-mannancherry-local').update('session-key').digest('hex');
  }

  public getBackendMode(): 'mongodb' | 'file' {
    return this.mongoDb ? 'mongodb' : 'file';
  }

  public async init(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initializeInternal();
    }
    return this.initPromise;
  }

  private async initializeInternal(): Promise<void> {
    const mongoUri = normalizeMongoUri(process.env.MONGODB_URI);
    if (mongoUri) {
      try {
        const client = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 5000 });
        await client.connect();
        const dbName = process.env.MONGODB_DB_NAME?.trim() || 'ssf_mannancherry_2026';
        this.mongoClient = client;
        this.mongoDb = client.db(dbName);
        await this.ensureMongoSeed();
        await this.ensureSuperAdminBootstrap();
        return;
      } catch (err) {
        console.log('[storage] MongoDB unreachable, using local persistent store:', err instanceof Error ? err.message : err);
        this.mongoClient = null;
        this.mongoDb = null;
      }
    }

    await fs.mkdir(path.dirname(this.storeFile), { recursive: true });
    try {
      await fs.access(this.storeFile);
    } catch {
      const initial = cloneDefaultStore();
      await this.writeSnapshotAtomic(initial);
    }
    await this.ensureSuperAdminBootstrap();
  }

  private async ensureSuperAdminBootstrap(): Promise<void> {
    const rawPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim().replace(/^['"]|['"]$/g, '').trim() ?? '';
    if (!rawPasscode || rawPasscode.length < 8 || /^MY_/i.test(rawPasscode)) {
      return;
    }

    const rawEmail =
      process.env.SUPER_ADMIN_EMAIL?.trim().replace(/^['"]|['"]$/g, '').trim() ||
      'Adilalameen1234@gmail.com';
    const emailLower = rawEmail.toLowerCase();
    const username = emailLower.split('@')[0] || 'superadmin';
    const now = new Date().toISOString();

    const forceSync = process.env.ADMIN_BOOTSTRAP_SYNC === '1';

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const existingSuper = await col.findOne({ role: 'super_admin' });
      if (existingSuper) {
        const currentEmail = existingSuper.email?.toLowerCase() ?? '';
        if (currentEmail === emailLower && existingSuper.passwordHash && !forceSync) {
          return;
        }
        await col.updateOne(
          { id: existingSuper.id },
          {
            $set: {
              username,
              email: emailLower,
              fullName: 'SSF Mannancherry Super Admin',
              passwordHash: hashPassword(rawPasscode),
              passwordChangedByUser: false,
              isActive: true,
              mustChangePassword: false,
              updatedAt: now,
            },
          }
        );
        await this.mongoDb.collection<SessionRecord>('sessions').updateMany(
          { accountId: existingSuper.id, revokedAt: null },
          { $set: { revokedAt: now } }
        );
        return;
      }

      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username,
        email: emailLower,
        fullName: 'SSF Mannancherry Super Admin',
        role: 'super_admin',
        passwordHash: hashPassword(rawPasscode),
        passwordChangedByUser: false,
        isActive: true,
        mustChangePassword: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };
      await col.insertOne({ ...record });
      await this.mongoDb.collection<AuditLogRecord>('audit_logs').insertOne({
        id: `audit_${crypto.randomUUID()}`,
        action: 'ADMIN_CLAIMED',
        actorId: record.id,
        actorUsername: record.username,
        actorRole: record.role,
        targetType: 'admin_account',
        targetId: record.username,
        details: `Super Admin provisioned via environment configuration (${emailLower})`,
        createdAt: now,
      });
      return;
    }

    await this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const existingSuper = snap.adminAccounts.find((a) => a.role === 'super_admin');
      if (existingSuper) {
        const currentEmail = existingSuper.email?.toLowerCase() ?? '';
        if (currentEmail === emailLower && existingSuper.passwordHash && !forceSync) {
          return;
        }
        existingSuper.username = username;
        existingSuper.email = emailLower;
        existingSuper.fullName = 'SSF Mannancherry Super Admin';
        existingSuper.passwordHash = hashPassword(rawPasscode);
        existingSuper.passwordChangedByUser = false;
        existingSuper.isActive = true;
        existingSuper.mustChangePassword = false;
        existingSuper.updatedAt = now;
        for (const s of snap.sessions) {
          if (s.accountId === existingSuper.id && !s.revokedAt) {
            s.revokedAt = now;
          }
        }
        await this.writeSnapshotAtomic(snap);
        return;
      }
      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username,
        email: emailLower,
        fullName: 'SSF Mannancherry Super Admin',
        role: 'super_admin',
        passwordHash: hashPassword(rawPasscode),
        passwordChangedByUser: false,
        isActive: true,
        mustChangePassword: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };
      snap.adminAccounts.push(record);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'ADMIN_CLAIMED',
        actorId: record.id,
        actorUsername: record.username,
        actorRole: record.role,
        targetType: 'admin_account',
        targetId: record.username,
        details: `Super Admin provisioned via environment configuration (${emailLower})`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
    });
  }

  private async ensureMongoSeed(): Promise<void> {
    if (!this.mongoDb) return;
    const unitsCol = this.mongoDb.collection<UnitDef>('units');
    const existingCount = await unitsCol.countDocuments();
    if (existingCount === 0) {
      await unitsCol.insertMany(APPROVED_UNITS.map((u) => ({ ...u })));
    }
    const settingsCol = this.mongoDb.collection<{ _id: string } & ConferenceSettings>('settings');
    const existingSettings = await settingsCol.findOne({ _id: 'conference' });
    if (!existingSettings) {
      await settingsCol.insertOne({ _id: 'conference', ...DEFAULT_SETTINGS });
    }
    await Promise.all([
      this.mongoDb.collection('registrations').createIndex({ idempotencyKey: 1 }, { unique: true }),
      this.mongoDb.collection('registrations').createIndex({ registrationCode: 1 }, { unique: true }),
      this.mongoDb.collection('registrations').createIndex({ confirmationSecret: 1 }, { unique: true }),
      this.mongoDb.collection('attendance').createIndex({ registrationId: 1 }, { unique: true }),
      this.mongoDb.collection('admin_accounts').createIndex({ username: 1 }, { unique: true }),
    ]);
  }

  private async withFileMutex<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.fileLock.then(fn, fn);
    this.fileLock = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async readSnapshot(): Promise<StoreSnapshot> {
    try {
      const raw = await fs.readFile(this.storeFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreSnapshot>;
      return {
        units: parsed.units?.length ? parsed.units : APPROVED_UNITS.map((u) => ({ ...u })),
        registrations: parsed.registrations ?? [],
        attendance: parsed.attendance ?? [],
        adminAccounts: parsed.adminAccounts ?? [],
        sessions: parsed.sessions ?? [],
        auditLogs: parsed.auditLogs ?? [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        sequenceCounter: parsed.sequenceCounter ?? (parsed.registrations?.length ?? 0),
      };
    } catch {
      const fallback = cloneDefaultStore();
      await this.writeSnapshotAtomic(fallback);
      return fallback;
    }
  }

  private async writeSnapshotAtomic(snapshot: StoreSnapshot): Promise<void> {
    await fs.mkdir(path.dirname(this.storeFile), { recursive: true });
    const tmpPath = `${this.storeFile}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
    await fs.rename(tmpPath, this.storeFile);
  }

  private signTokenId(sessionId: string): string {
    const sig = crypto.createHmac('sha256', this.sessionSecret).update(sessionId).digest('hex');
    return `${sessionId}.${sig}`;
  }

  private extractSessionId(token: string): string | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [sessionId, sig] = parts;
    if (!sessionId || !sig) return null;
    const expected = crypto.createHmac('sha256', this.sessionSecret).update(sessionId).digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    return sessionId;
  }

  public async getUnits(): Promise<UnitDef[]> {
    await this.init();
    if (this.mongoDb) {
      const docs = await this.mongoDb.collection<UnitDef>('units').find({}, { projection: { _id: 0 } }).toArray();
      return docs.sort((a, b) => a.name.localeCompare(b.name));
    }
    const snap = await this.readSnapshot();
    return [...snap.units].sort((a, b) => a.name.localeCompare(b.name));
  }

  public async setUnitActive(unitId: string, isActive: boolean, actor: PublicAdminAccount): Promise<UnitDef | null> {
    await this.init();
    const now = new Date().toISOString();
    if (this.mongoDb) {
      const res = await this.mongoDb
        .collection<UnitDef>('units')
        .findOneAndUpdate({ id: unitId }, { $set: { isActive } }, { returnDocument: 'after', projection: { _id: 0 } });
      if (!res) return null;
      await this.appendAuditLog({
        action: 'UNIT_UPDATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'unit',
        targetId: unitId,
        details: `Set ${res.name} status to ${isActive ? 'active' : 'inactive'}`,
        createdAt: now,
      });
      return res;
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const target = snap.units.find((u) => u.id === unitId);
      if (!target) return null;
      target.isActive = isActive;
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'UNIT_UPDATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'unit',
        targetId: unitId,
        details: `Set ${target.name} status to ${isActive ? 'active' : 'inactive'}`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ...target };
    });
  }

  public async getSettings(): Promise<ConferenceSettings> {
    await this.init();
    if (this.mongoDb) {
      const doc = await this.mongoDb
        .collection<{ _id: string } & ConferenceSettings>('settings')
        .findOne({ _id: 'conference' });
      if (!doc) return { ...DEFAULT_SETTINGS };
      const { _id: _ignored, ...rest } = doc;
      return { ...DEFAULT_SETTINGS, ...rest };
    }
    const snap = await this.readSnapshot();
    return { ...snap.settings };
  }

  public async updateSettings(
    patch: Partial<ConferenceSettings>,
    actor: PublicAdminAccount
  ): Promise<ConferenceSettings> {
    await this.init();
    const now = new Date().toISOString();
    if (this.mongoDb) {
      const current = await this.getSettings();
      const updated: ConferenceSettings = { ...current, ...patch };
      await this.mongoDb
        .collection<{ _id: string } & ConferenceSettings>('settings')
        .updateOne({ _id: 'conference' }, { $set: updated }, { upsert: true });
      await this.appendAuditLog({
        action: 'SETTINGS_UPDATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'settings',
        targetId: 'conference',
        details: `Updated conference settings (${Object.keys(patch).join(', ')})`,
        createdAt: now,
      });
      return updated;
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      snap.settings = { ...snap.settings, ...patch };
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'SETTINGS_UPDATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'settings',
        targetId: 'conference',
        details: `Updated conference settings (${Object.keys(patch).join(', ')})`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ...snap.settings };
    });
  }

  private async nextSequenceNumber(): Promise<number> {
    if (this.mongoDb) {
      const res = await this.mongoDb
        .collection<{ _id: string; seq: number }>('counters')
        .findOneAndUpdate(
          { _id: 'registration_seq' },
          { $inc: { seq: 1 } },
          { upsert: true, returnDocument: 'after' }
        );
      return res?.seq ?? 1;
    }
    return 1;
  }

  public async createRegistration(input: {
    fullName: string;
    categoryId: RegistrationRecord['categoryId'];
    unitId: string;
    classOptionId: string | null;
    degreeCourse: string | null;
    institutionName: string;
    phoneNumber: string;
    idempotencyKey: string;
    registrationSource: RegistrationSource;
    createdBy: string | null;
  }): Promise<{ registration: RegistrationRecord; deduplicated: boolean }> {
    await this.init();
    const isQrEligible = input.categoryId === 'CAT-04' || input.categoryId === 'CAT-05';
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<RegistrationRecord>('registrations');
      const existing = await col.findOne({ idempotencyKey: input.idempotencyKey }, { projection: { _id: 0 } });
      if (existing) {
        return { registration: existing, deduplicated: true };
      }

      const seq = await this.nextSequenceNumber();
      const registrationCode = `SSF-2026-${String(seq).padStart(4, '0')}`;
      const record: RegistrationRecord = {
        id: `reg_${crypto.randomUUID()}`,
        registrationCode,
        confirmationSecret: crypto.randomBytes(18).toString('hex'),
        fullName: input.fullName,
        categoryId: input.categoryId,
        unitId: input.unitId,
        classOptionId: input.classOptionId,
        degreeCourse: input.degreeCourse,
        institutionName: input.institutionName,
        phoneNumber: input.phoneNumber,
        qrToken: isQrEligible ? `SSFQR-${crypto.randomBytes(12).toString('hex').toUpperCase()}` : null,
        idempotencyKey: input.idempotencyKey,
        registrationSource: input.registrationSource,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
      };
      await col.insertOne({ ...record });
      return { registration: record, deduplicated: false };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const existing = snap.registrations.find((r) => r.idempotencyKey === input.idempotencyKey);
      if (existing) {
        return { registration: { ...existing }, deduplicated: true };
      }

      snap.sequenceCounter += 1;
      const registrationCode = `SSF-2026-${String(snap.sequenceCounter).padStart(4, '0')}`;
      const record: RegistrationRecord = {
        id: `reg_${crypto.randomUUID()}`,
        registrationCode,
        confirmationSecret: crypto.randomBytes(18).toString('hex'),
        fullName: input.fullName,
        categoryId: input.categoryId,
        unitId: input.unitId,
        classOptionId: input.classOptionId,
        degreeCourse: input.degreeCourse,
        institutionName: input.institutionName,
        phoneNumber: input.phoneNumber,
        qrToken: isQrEligible ? `SSFQR-${crypto.randomBytes(12).toString('hex').toUpperCase()}` : null,
        idempotencyKey: input.idempotencyKey,
        registrationSource: input.registrationSource,
        createdBy: input.createdBy,
        createdAt: now,
        updatedAt: now,
      };
      snap.registrations.push(record);
      await this.writeSnapshotAtomic(snap);
      return { registration: { ...record }, deduplicated: false };
    });
  }

  public async getRegistrationBySecret(secret: string): Promise<RegistrationRecord | null> {
    await this.init();
    if (this.mongoDb) {
      return this.mongoDb
        .collection<RegistrationRecord>('registrations')
        .findOne({ confirmationSecret: secret }, { projection: { _id: 0 } });
    }
    const snap = await this.readSnapshot();
    return snap.registrations.find((r) => r.confirmationSecret === secret) ?? null;
  }

  public async getRegistrationById(id: string): Promise<RegistrationRecord | null> {
    await this.init();
    if (this.mongoDb) {
      return this.mongoDb
        .collection<RegistrationRecord>('registrations')
        .findOne({ id }, { projection: { _id: 0 } });
    }
    const snap = await this.readSnapshot();
    return snap.registrations.find((r) => r.id === id) ?? null;
  }

  public async findRegistrationByQrToken(token: string): Promise<RegistrationRecord | null> {
    await this.init();
    const cleaned = token.trim();
    if (!cleaned) return null;
    if (this.mongoDb) {
      return this.mongoDb
        .collection<RegistrationRecord>('registrations')
        .findOne({ qrToken: cleaned }, { projection: { _id: 0 } });
    }
    const snap = await this.readSnapshot();
    return snap.registrations.find((r) => r.qrToken === cleaned) ?? null;
  }

  public async updateRegistration(
    id: string,
    updates: {
      fullName: string;
      categoryId: RegistrationRecord['categoryId'];
      unitId: string;
      classOptionId: string | null;
      degreeCourse: string | null;
      institutionName: string;
      phoneNumber: string;
    },
    actor: PublicAdminAccount
  ): Promise<RegistrationRecord | null> {
    await this.init();
    const now = new Date().toISOString();
    const shouldHaveQr = updates.categoryId === 'CAT-04' || updates.categoryId === 'CAT-05';

    if (this.mongoDb) {
      const col = this.mongoDb.collection<RegistrationRecord>('registrations');
      const existing = await col.findOne({ id }, { projection: { _id: 0 } });
      if (!existing) return null;
      const qrToken = shouldHaveQr
        ? existing.qrToken || `SSFQR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`
        : null;
      const updated = await col.findOneAndUpdate(
        { id },
        {
          $set: {
            fullName: updates.fullName,
            categoryId: updates.categoryId,
            unitId: updates.unitId,
            classOptionId: updates.classOptionId,
            degreeCourse: updates.degreeCourse,
            institutionName: updates.institutionName,
            phoneNumber: updates.phoneNumber,
            qrToken,
            updatedAt: now,
          },
        },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
      if (updated) {
        await this.appendAuditLog({
          action: 'REGISTRATION_EDITED',
          actorId: actor.id,
          actorUsername: actor.username,
          actorRole: actor.role,
          targetType: 'registration',
          targetId: existing.registrationCode,
          details: `Edited registration for ${updates.fullName} (${existing.registrationCode})`,
          createdAt: now,
        });
      }
      return updated;
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const target = snap.registrations.find((r) => r.id === id);
      if (!target) return null;
      target.fullName = updates.fullName;
      target.categoryId = updates.categoryId;
      target.unitId = updates.unitId;
      target.classOptionId = updates.classOptionId;
      target.degreeCourse = updates.degreeCourse;
      target.institutionName = updates.institutionName;
      target.phoneNumber = updates.phoneNumber;
      target.qrToken = shouldHaveQr
        ? target.qrToken || `SSFQR-${crypto.randomBytes(12).toString('hex').toUpperCase()}`
        : null;
      target.updatedAt = now;

      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'REGISTRATION_EDITED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'registration',
        targetId: target.registrationCode,
        details: `Edited registration for ${updates.fullName} (${target.registrationCode})`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ...target };
    });
  }

  public async listRegistrationsAndAttendance(): Promise<{
    registrations: RegistrationRecord[];
    attendance: AttendanceRecord[];
    units: UnitDef[];
  }> {
    await this.init();
    if (this.mongoDb) {
      const [registrations, attendance, units] = await Promise.all([
        this.mongoDb.collection<RegistrationRecord>('registrations').find({}, { projection: { _id: 0 } }).toArray(),
        this.mongoDb.collection<AttendanceRecord>('attendance').find({}, { projection: { _id: 0 } }).toArray(),
        this.mongoDb.collection<UnitDef>('units').find({}, { projection: { _id: 0 } }).toArray(),
      ]);
      return { registrations, attendance, units: units.sort((a, b) => a.name.localeCompare(b.name)) };
    }
    const snap = await this.readSnapshot();
    return {
      registrations: [...snap.registrations],
      attendance: [...snap.attendance],
      units: [...snap.units].sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  public enrichRegistration(
    reg: RegistrationRecord,
    units: UnitDef[],
    attendanceMap: Map<string, AttendanceRecord>
  ): EnrichedRegistration {
    const unit = units.find((u) => u.id === reg.unitId);
    const cat = CATEGORIES.find((c) => c.id === reg.categoryId);
    const cls = reg.classOptionId ? CLASS_OPTIONS.find((c) => c.id === reg.classOptionId) : null;
    return {
      ...reg,
      unitName: unit?.name ?? reg.unitId,
      categoryName: cat?.name ?? reg.categoryId,
      classLabel: cls?.label ?? reg.degreeCourse ?? null,
      attendance: attendanceMap.get(reg.id) ?? null,
    };
  }

  public async getAttendanceByRegistrationId(registrationId: string): Promise<AttendanceRecord | null> {
    await this.init();
    if (this.mongoDb) {
      return this.mongoDb
        .collection<AttendanceRecord>('attendance')
        .findOne({ registrationId }, { projection: { _id: 0 } });
    }
    const snap = await this.readSnapshot();
    return snap.attendance.find((a) => a.registrationId === registrationId) ?? null;
  }

  public async recordAttendanceCheckIn(input: {
    registration: RegistrationRecord;
    method: 'qr' | 'manual';
    phoneAvailable: boolean | null;
    fallbackReason: string | null;
    actor: PublicAdminAccount;
  }): Promise<{ ok: true; attendance: AttendanceRecord } | { ok: false; code: 'ALREADY_PRESENT'; attendance: AttendanceRecord }> {
    await this.init();
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AttendanceRecord>('attendance');
      const existing = await col.findOne({ registrationId: input.registration.id }, { projection: { _id: 0 } });
      if (existing && existing.status === 'present') {
        return { ok: false, code: 'ALREADY_PRESENT', attendance: existing };
      }
      const record: AttendanceRecord = {
        registrationId: input.registration.id,
        status: 'present',
        method: input.method,
        phoneAvailable: input.phoneAvailable,
        fallbackReason: input.fallbackReason,
        checkedInAt: now,
        checkedInBy: input.actor.username,
        updatedAt: now,
      };
      await col.updateOne({ registrationId: input.registration.id }, { $set: record }, { upsert: true });
      await this.appendAuditLog({
        action: 'ATTENDANCE_CHECKIN',
        actorId: input.actor.id,
        actorUsername: input.actor.username,
        actorRole: input.actor.role,
        targetType: 'attendance',
        targetId: input.registration.registrationCode,
        details: `Checked in ${input.registration.fullName} (${input.registration.registrationCode}) via ${input.method}${input.fallbackReason ? ` — Reason: ${input.fallbackReason}` : ''}`,
        createdAt: now,
      });
      return { ok: true, attendance: record };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const existingIdx = snap.attendance.findIndex((a) => a.registrationId === input.registration.id);
      if (existingIdx >= 0 && snap.attendance[existingIdx].status === 'present') {
        return { ok: false, code: 'ALREADY_PRESENT', attendance: { ...snap.attendance[existingIdx] } };
      }

      const record: AttendanceRecord = {
        registrationId: input.registration.id,
        status: 'present',
        method: input.method,
        phoneAvailable: input.phoneAvailable,
        fallbackReason: input.fallbackReason,
        checkedInAt: now,
        checkedInBy: input.actor.username,
        updatedAt: now,
      };

      if (existingIdx >= 0) {
        snap.attendance[existingIdx] = record;
      } else {
        snap.attendance.push(record);
      }

      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'ATTENDANCE_CHECKIN',
        actorId: input.actor.id,
        actorUsername: input.actor.username,
        actorRole: input.actor.role,
        targetType: 'attendance',
        targetId: input.registration.registrationCode,
        details: `Checked in ${input.registration.fullName} (${input.registration.registrationCode}) via ${input.method}${input.fallbackReason ? ` — Reason: ${input.fallbackReason}` : ''}`,
        createdAt: now,
      });

      await this.writeSnapshotAtomic(snap);
      return { ok: true, attendance: { ...record } };
    });
  }

  public async reverseAttendance(input: {
    registration: RegistrationRecord;
    reason: string;
    actor: PublicAdminAccount;
  }): Promise<AttendanceRecord | null> {
    await this.init();
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AttendanceRecord>('attendance');
      const existing = await col.findOne({ registrationId: input.registration.id }, { projection: { _id: 0 } });
      if (!existing || existing.status !== 'present') return null;
      const updated = await col.findOneAndUpdate(
        { registrationId: input.registration.id },
        {
          $set: {
            status: 'reversed',
            fallbackReason: input.reason,
            updatedAt: now,
          },
        },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
      if (updated) {
        await this.appendAuditLog({
          action: 'ATTENDANCE_REVERSED',
          actorId: input.actor.id,
          actorUsername: input.actor.username,
          actorRole: input.actor.role,
          targetType: 'attendance',
          targetId: input.registration.registrationCode,
          details: `Reversed check-in for ${input.registration.fullName} (${input.registration.registrationCode}): ${input.reason}`,
          createdAt: now,
        });
      }
      return updated;
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const existing = snap.attendance.find((a) => a.registrationId === input.registration.id);
      if (!existing || existing.status !== 'present') return null;
      existing.status = 'reversed';
      existing.fallbackReason = input.reason;
      existing.updatedAt = now;

      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'ATTENDANCE_REVERSED',
        actorId: input.actor.id,
        actorUsername: input.actor.username,
        actorRole: input.actor.role,
        targetType: 'attendance',
        targetId: input.registration.registrationCode,
        details: `Reversed check-in for ${input.registration.fullName} (${input.registration.registrationCode}): ${input.reason}`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ...existing };
    });
  }

  public async hasSuperAdmin(): Promise<boolean> {
    await this.init();
    if (this.mongoDb) {
      const count = await this.mongoDb
        .collection<AdminAccountRecord>('admin_accounts')
        .countDocuments({ role: 'super_admin' });
      return count > 0;
    }
    const snap = await this.readSnapshot();
    return snap.adminAccounts.some((a) => a.role === 'super_admin');
  }

  public async getAdminAccounts(): Promise<PublicAdminAccount[]> {
    await this.init();
    if (this.mongoDb) {
      const docs = await this.mongoDb
        .collection<AdminAccountRecord>('admin_accounts')
        .find({}, { projection: { _id: 0 } })
        .toArray();
      return docs.map(sanitizeAccount);
    }
    const snap = await this.readSnapshot();
    return snap.adminAccounts.map(sanitizeAccount);
  }

  public async findAdminByUsernameOrEmail(identifier: string): Promise<AdminAccountRecord | null> {
    await this.init();
    const normalized = identifier.trim().toLowerCase();
    if (!normalized) return null;
    if (this.mongoDb) {
      return this.mongoDb.collection<AdminAccountRecord>('admin_accounts').findOne(
        {
          $or: [{ username: normalized }, { email: normalized }],
        },
        { projection: { _id: 0 } }
      );
    }
    const snap = await this.readSnapshot();
    return (
      snap.adminAccounts.find(
        (a) => a.username.toLowerCase() === normalized || (a.email && a.email.toLowerCase() === normalized)
      ) ?? null
    );
  }

  public async findAdminById(id: string): Promise<AdminAccountRecord | null> {
    await this.init();
    if (this.mongoDb) {
      return this.mongoDb.collection<AdminAccountRecord>('admin_accounts').findOne({ id }, { projection: { _id: 0 } });
    }
    const snap = await this.readSnapshot();
    return snap.adminAccounts.find((a) => a.id === id) ?? null;
  }

  public async claimSuperAdmin(input: {
    username: string;
    email: string | null;
    fullName: string;
    password: string | null;
  }): Promise<{ ok: true; account: PublicAdminAccount } | { ok: false; error: string }> {
    await this.init();
    const now = new Date().toISOString();
    const normalizedUsername = input.username.trim().toLowerCase();
    const normalizedEmail = input.email ? input.email.trim().toLowerCase() : null;

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const existingSuper = await col.findOne({ role: 'super_admin' });
      if (existingSuper) {
        return { ok: false, error: 'Super Admin account has already been claimed.' };
      }
      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username: normalizedUsername,
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        role: 'super_admin',
        passwordHash: input.password ? hashPassword(input.password) : null,
        isActive: true,
        mustChangePassword: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      await col.insertOne({ ...record });
      const pub = sanitizeAccount(record);
      await this.appendAuditLog({
        action: 'ADMIN_CLAIMED',
        actorId: pub.id,
        actorUsername: pub.username,
        actorRole: pub.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Initial Super Admin claimed by ${pub.fullName} (${pub.username})`,
        createdAt: now,
      });
      return { ok: true, account: pub };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      if (snap.adminAccounts.some((a) => a.role === 'super_admin')) {
        return { ok: false, error: 'Super Admin account has already been claimed.' };
      }
      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username: normalizedUsername,
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        role: 'super_admin',
        passwordHash: input.password ? hashPassword(input.password) : null,
        isActive: true,
        mustChangePassword: false,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: now,
      };
      snap.adminAccounts.push(record);
      const pub = sanitizeAccount(record);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'ADMIN_CLAIMED',
        actorId: pub.id,
        actorUsername: pub.username,
        actorRole: pub.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Initial Super Admin claimed by ${pub.fullName} (${pub.username})`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ok: true, account: pub };
    });
  }

  public async createStaffAccount(
    input: { username: string; fullName: string; tempPassword: string; email?: string | null },
    actor: PublicAdminAccount
  ): Promise<{ ok: true; account: PublicAdminAccount } | { ok: false; error: string }> {
    await this.init();
    const now = new Date().toISOString();
    const normalizedUsername = input.username.trim().toLowerCase();
    const normalizedEmail = input.email?.trim() ? input.email.trim().toLowerCase() : null;

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const dup = await col.findOne({ username: normalizedUsername });
      if (dup) {
        return { ok: false, error: 'Username already exists.' };
      }
      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username: normalizedUsername,
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        role: 'staff',
        passwordHash: hashPassword(input.tempPassword),
        isActive: true,
        mustChangePassword: true,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };
      await col.insertOne({ ...record });
      const pub = sanitizeAccount(record);
      await this.appendAuditLog({
        action: 'STAFF_CREATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Provisioned staff account ${pub.username} (${pub.fullName})`,
        createdAt: now,
      });
      return { ok: true, account: pub };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      if (snap.adminAccounts.some((a) => a.username.toLowerCase() === normalizedUsername)) {
        return { ok: false, error: 'Username already exists.' };
      }
      const record: AdminAccountRecord = {
        id: `adm_${crypto.randomUUID()}`,
        username: normalizedUsername,
        email: normalizedEmail,
        fullName: input.fullName.trim(),
        role: 'staff',
        passwordHash: hashPassword(input.tempPassword),
        isActive: true,
        mustChangePassword: true,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };
      snap.adminAccounts.push(record);
      const pub = sanitizeAccount(record);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'STAFF_CREATED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Provisioned staff account ${pub.username} (${pub.fullName})`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ok: true, account: pub };
    });
  }

  public async resetStaffPassword(
    accountId: string,
    newTempPassword: string,
    actor: PublicAdminAccount
  ): Promise<{ ok: true; account: PublicAdminAccount } | { ok: false; error: string }> {
    await this.init();
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const target = await col.findOne({ id: accountId }, { projection: { _id: 0 } });
      if (!target) return { ok: false, error: 'Account not found.' };
      if (target.role === 'super_admin') return { ok: false, error: 'Cannot reset Super Admin from staff manager.' };
      const updated = await col.findOneAndUpdate(
        { id: accountId },
        {
          $set: {
            passwordHash: hashPassword(newTempPassword),
            mustChangePassword: true,
            updatedAt: now,
          },
        },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
      await this.revokeSessionsForAccount(accountId);
      if (!updated) return { ok: false, error: 'Account not found.' };
      const pub = sanitizeAccount(updated);
      await this.appendAuditLog({
        action: 'STAFF_PASSWORD_RESET',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Reset password and revoked sessions for ${pub.username}`,
        createdAt: now,
      });
      return { ok: true, account: pub };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const target = snap.adminAccounts.find((a) => a.id === accountId);
      if (!target) return { ok: false, error: 'Account not found.' };
      if (target.role === 'super_admin') return { ok: false, error: 'Cannot reset Super Admin from staff manager.' };
      target.passwordHash = hashPassword(newTempPassword);
      target.mustChangePassword = true;
      target.updatedAt = now;
      for (const s of snap.sessions) {
        if (s.accountId === accountId && !s.revokedAt) {
          s.revokedAt = now;
        }
      }
      const pub = sanitizeAccount(target);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'STAFF_PASSWORD_RESET',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `Reset password and revoked sessions for ${pub.username}`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ok: true, account: pub };
    });
  }

  public async setStaffActiveStatus(
    accountId: string,
    isActive: boolean,
    actor: PublicAdminAccount
  ): Promise<{ ok: true; account: PublicAdminAccount } | { ok: false; error: string }> {
    await this.init();
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const target = await col.findOne({ id: accountId }, { projection: { _id: 0 } });
      if (!target) return { ok: false, error: 'Account not found.' };
      if (target.role === 'super_admin') return { ok: false, error: 'Cannot deactivate Super Admin.' };
      const updated = await col.findOneAndUpdate(
        { id: accountId },
        { $set: { isActive, updatedAt: now } },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
      if (!isActive) {
        await this.revokeSessionsForAccount(accountId);
      }
      if (!updated) return { ok: false, error: 'Account not found.' };
      const pub = sanitizeAccount(updated);
      await this.appendAuditLog({
        action: 'STAFF_STATUS_CHANGED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `${isActive ? 'Reactivated' : 'Deactivated'} staff account ${pub.username}`,
        createdAt: now,
      });
      return { ok: true, account: pub };
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const target = snap.adminAccounts.find((a) => a.id === accountId);
      if (!target) return { ok: false, error: 'Account not found.' };
      if (target.role === 'super_admin') return { ok: false, error: 'Cannot deactivate Super Admin.' };
      target.isActive = isActive;
      target.updatedAt = now;
      if (!isActive) {
        for (const s of snap.sessions) {
          if (s.accountId === accountId && !s.revokedAt) {
            s.revokedAt = now;
          }
        }
      }
      const pub = sanitizeAccount(target);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'STAFF_STATUS_CHANGED',
        actorId: actor.id,
        actorUsername: actor.username,
        actorRole: actor.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `${isActive ? 'Reactivated' : 'Deactivated'} staff account ${pub.username}`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return { ok: true, account: pub };
    });
  }

  public async changeOwnPassword(
    accountId: string,
    newPassword: string
  ): Promise<PublicAdminAccount | null> {
    await this.init();
    const now = new Date().toISOString();

    if (this.mongoDb) {
      const col = this.mongoDb.collection<AdminAccountRecord>('admin_accounts');
      const updated = await col.findOneAndUpdate(
        { id: accountId },
        {
          $set: {
            passwordHash: hashPassword(newPassword),
            passwordChangedByUser: true,
            mustChangePassword: false,
            updatedAt: now,
          },
        },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
      if (!updated) return null;
      const pub = sanitizeAccount(updated);
      await this.appendAuditLog({
        action: 'OWN_PASSWORD_CHANGED',
        actorId: pub.id,
        actorUsername: pub.username,
        actorRole: pub.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `${pub.username} updated their own password`,
        createdAt: now,
      });
      return pub;
    }

    return this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const target = snap.adminAccounts.find((a) => a.id === accountId);
      if (!target) return null;
      target.passwordHash = hashPassword(newPassword);
      target.passwordChangedByUser = true;
      target.mustChangePassword = false;
      target.updatedAt = now;
      const pub = sanitizeAccount(target);
      snap.auditLogs.unshift({
        id: `audit_${crypto.randomUUID()}`,
        action: 'OWN_PASSWORD_CHANGED',
        actorId: pub.id,
        actorUsername: pub.username,
        actorRole: pub.role,
        targetType: 'admin_account',
        targetId: pub.username,
        details: `${pub.username} updated their own password`,
        createdAt: now,
      });
      await this.writeSnapshotAtomic(snap);
      return pub;
    });
  }

  public async createSession(account: AdminAccountRecord): Promise<string> {
    await this.init();
    const now = Date.now();
    const nowIso = new Date(now).toISOString();
    const sessionId = `sess_${crypto.randomBytes(18).toString('hex')}`;
    const record: SessionRecord = {
      id: sessionId,
      accountId: account.id,
      role: account.role,
      createdAt: nowIso,
      expiresAt: new Date(now + SESSION_TTL_MS).toISOString(),
      revokedAt: null,
    };

    if (this.mongoDb) {
      await this.mongoDb.collection<SessionRecord>('sessions').insertOne({ ...record });
      await this.mongoDb
        .collection<AdminAccountRecord>('admin_accounts')
        .updateOne({ id: account.id }, { $set: { lastLoginAt: nowIso } });
      return this.signTokenId(sessionId);
    }

    await this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      snap.sessions = snap.sessions.filter((s) => !s.revokedAt && new Date(s.expiresAt).getTime() > now);
      snap.sessions.push(record);
      const target = snap.adminAccounts.find((a) => a.id === account.id);
      if (target) target.lastLoginAt = nowIso;
      await this.writeSnapshotAtomic(snap);
    });
    return this.signTokenId(sessionId);
  }

  public async verifySessionToken(token: string): Promise<PublicAdminAccount | null> {
    await this.init();
    const sessionId = this.extractSessionId(token);
    if (!sessionId) return null;
    const now = Date.now();

    if (this.mongoDb) {
      const session = await this.mongoDb
        .collection<SessionRecord>('sessions')
        .findOne({ id: sessionId }, { projection: { _id: 0 } });
      if (!session || session.revokedAt || new Date(session.expiresAt).getTime() <= now) {
        return null;
      }
      const account = await this.findAdminById(session.accountId);
      if (!account || !account.isActive) return null;
      return sanitizeAccount(account);
    }

    const snap = await this.readSnapshot();
    const session = snap.sessions.find((s) => s.id === sessionId);
    if (!session || session.revokedAt || new Date(session.expiresAt).getTime() <= now) {
      return null;
    }
    const account = snap.adminAccounts.find((a) => a.id === session.accountId);
    if (!account || !account.isActive) return null;
    return sanitizeAccount(account);
  }

  public async revokeSessionToken(token: string): Promise<void> {
    await this.init();
    const sessionId = this.extractSessionId(token);
    if (!sessionId) return;
    const now = new Date().toISOString();

    if (this.mongoDb) {
      await this.mongoDb.collection<SessionRecord>('sessions').updateOne({ id: sessionId }, { $set: { revokedAt: now } });
      return;
    }

    await this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      const session = snap.sessions.find((s) => s.id === sessionId);
      if (session) {
        session.revokedAt = now;
        await this.writeSnapshotAtomic(snap);
      }
    });
  }

  public async revokeSessionsForAccount(accountId: string): Promise<void> {
    await this.init();
    const now = new Date().toISOString();
    if (this.mongoDb) {
      await this.mongoDb
        .collection<SessionRecord>('sessions')
        .updateMany({ accountId, revokedAt: null }, { $set: { revokedAt: now } });
      return;
    }
    await this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      for (const s of snap.sessions) {
        if (s.accountId === accountId && !s.revokedAt) {
          s.revokedAt = now;
        }
      }
      await this.writeSnapshotAtomic(snap);
    });
  }

  public async appendAuditLog(entry: Omit<AuditLogRecord, 'id'>): Promise<void> {
    await this.init();
    const record: AuditLogRecord = {
      id: `audit_${crypto.randomUUID()}`,
      ...entry,
    };
    if (this.mongoDb) {
      await this.mongoDb.collection<AuditLogRecord>('audit_logs').insertOne({ ...record });
      return;
    }
    await this.withFileMutex(async () => {
      const snap = await this.readSnapshot();
      snap.auditLogs.unshift(record);
      if (snap.auditLogs.length > 500) {
        snap.auditLogs = snap.auditLogs.slice(0, 500);
      }
      await this.writeSnapshotAtomic(snap);
    });
  }

  public async getAuditLogs(limit = 100): Promise<AuditLogRecord[]> {
    await this.init();
    if (this.mongoDb) {
      return this.mongoDb
        .collection<AuditLogRecord>('audit_logs')
        .find({}, { projection: { _id: 0 } })
        .sort({ createdAt: -1 })
        .limit(limit)
        .toArray();
    }
    const snap = await this.readSnapshot();
    return snap.auditLogs.slice(0, limit);
  }
}

export const store = new ConferenceStore();
