import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import multer from 'multer';
import QRCode from 'qrcode';
import firebaseConfig from '../firebase-applet-config.json';
import { computeConferenceAnalytics } from '../src/shared/analytics';
import {
  CATEGORIES,
  CLASS_OPTIONS,
  EVENT_INFO,
  FALLBACK_REASONS,
  SUPER_ADMIN_EMAIL,
} from '../src/shared/constants';
import {
  escapeCsvCell,
  isWalkInAllowedDate,
  validateAttendanceInput,
  validateRegistrationInput,
} from '../src/shared/validation';
import { store, verifyPassword, type PublicAdminAccount } from './storage';

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com')
);

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only PNG, JPEG, or WEBP images up to 5 MB are allowed.'));
    }
  },
});

interface AuthenticatedRequest extends Request {
  adminAccount?: PublicAdminAccount;
  bearerToken?: string;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitPublicRegistration(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxReqs = 30;
  const bucket = rateBuckets.get(ip);

  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  if (bucket.count >= maxReqs) {
    res.status(429).json({
      error: 'Too many registration requests from this connection. Please wait a few minutes and try again.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

function rateLimitAuth(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxReqs = 15;
  const bucket = authRateBuckets.get(ip);

  if (!bucket || bucket.resetAt <= now) {
    authRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  if (bucket.count >= maxReqs) {
    res.status(429).json({
      error: 'Too many sign-in attempts. Please wait a few minutes and try again.',
    });
    return;
  }

  bucket.count += 1;
  next();
}

function getEffectiveSuperAdminEmail(): string {
  const envVal = process.env.SUPER_ADMIN_EMAIL?.trim().replace(/^['"]|['"]$/g, '').trim();
  return envVal || SUPER_ADMIN_EMAIL;
}

async function verifyFirebaseGoogleToken(idToken: string): Promise<{
  uid: string;
  email: string;
  name: string;
}> {
  const projectId = firebaseConfig.projectId;
  const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
    issuer: `https://securetoken.google.com/${projectId}`,
    audience: projectId,
  });

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const emailVerified = payload.email_verified === true;
  if (!email || !emailVerified) {
    throw new Error('Google account email must be verified.');
  }

  const uid = typeof payload.user_id === 'string' ? payload.user_id : String(payload.sub ?? '');
  const name = typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim() : email.split('@')[0];

  return { uid, email, name };
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim() || null;
}

async function requireAuthAllowPasswordReset(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const account = await store.verifySessionToken(token);
  if (!account) {
    res.status(401).json({ error: 'Session expired or revoked. Sign in again.' });
    return;
  }
  req.adminAccount = account;
  req.bearerToken = token;
  next();
}

async function requireActiveAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireAuthAllowPasswordReset(req, res, () => {
    if (req.adminAccount?.mustChangePassword) {
      res.status(403).json({
        error: 'Password update required before accessing admin operations.',
        code: 'MUST_CHANGE_PASSWORD',
      });
      return;
    }
    next();
  });
}

async function requireSuperAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  await requireActiveAdmin(req, res, () => {
    if (req.adminAccount?.role !== 'super_admin') {
      res.status(403).json({
        error: 'Restricted to Super Admin only.',
      });
      return;
    }
    next();
  });
}

function extractQrToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  const match = trimmed.match(/SSFQR-[A-Z0-9]+/i);
  if (match) return match[0].toUpperCase();
  return trimmed;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  router.get('/health', async (_req, res) => {
    await store.init();
    res.json({
      ok: true,
      storage: store.getBackendMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // Public conference metadata & active units
  router.get('/public/config', async (_req, res) => {
    const [units, settings] = await Promise.all([store.getUnits(), store.getSettings()]);
    res.json({
      eventInfo: EVENT_INFO,
      categories: CATEGORIES,
      classOptions: CLASS_OPTIONS,
      units,
      settings,
      fallbackReasons: FALLBACK_REASONS,
      isWalkInOpenNow: isWalkInAllowedDate(new Date(), settings.walkInRehearsalMode),
    });
  });

  // Public student registration
  router.post('/public/registrations', rateLimitPublicRegistration, async (req, res) => {
    const [units, settings] = await Promise.all([store.getUnits(), store.getSettings()]);
    if (!settings.registrationOpen) {
      res.status(403).json({
        error: 'Online registration is currently closed. Contact the SSF Mannancherry helpdesk at 8089920551.',
      });
      return;
    }

    const validated = validateRegistrationInput(req.body ?? {}, units);
    if (!validated.ok) {
      res.status(400).json({ error: 'Please check the highlighted fields.', fieldErrors: validated.errors });
      return;
    }

    const result = await store.createRegistration({
      ...validated.data,
      registrationSource: 'online',
      createdBy: null,
    });

    const unit = units.find((u) => u.id === result.registration.unitId);
    const category = CATEGORIES.find((c) => c.id === result.registration.categoryId);
    const classOpt = result.registration.classOptionId
      ? CLASS_OPTIONS.find((c) => c.id === result.registration.classOptionId)
      : null;

    res.status(result.deduplicated ? 200 : 201).json({
      registration: result.registration,
      deduplicated: result.deduplicated,
      unitName: unit?.name ?? result.registration.unitId,
      categoryName: category?.name ?? result.registration.categoryId,
      classLabel: classOpt?.label ?? result.registration.degreeCourse ?? null,
    });
  });

  // Scoped confirmation pass lookup by secret
  router.get('/public/registrations/:secret', async (req, res) => {
    const reg = await store.getRegistrationBySecret(String(req.params.secret ?? ''));
    if (!reg) {
      res.status(404).json({ error: 'Registration confirmation pass not found.' });
      return;
    }
    const units = await store.getUnits();
    const unit = units.find((u) => u.id === reg.unitId);
    const category = CATEGORIES.find((c) => c.id === reg.categoryId);
    const classOpt = reg.classOptionId ? CLASS_OPTIONS.find((c) => c.id === reg.classOptionId) : null;

    res.json({
      registration: reg,
      unitName: unit?.name ?? reg.unitId,
      categoryName: category?.name ?? reg.categoryId,
      classLabel: classOpt?.label ?? reg.degreeCourse ?? null,
    });
  });

  // PNG QR download strictly for CAT-04 & CAT-05
  router.get('/public/qr/:secret', async (req, res) => {
    const reg = await store.getRegistrationBySecret(String(req.params.secret ?? ''));
    if (!reg) {
      res.status(404).json({ error: 'Registration pass not found.' });
      return;
    }
    if ((reg.categoryId !== 'CAT-04' && reg.categoryId !== 'CAT-05') || !reg.qrToken) {
      res.status(400).json({ error: 'QR passes are issued only for Plus One, Plus Two, and Degree participants.' });
      return;
    }

    const pngBuffer = await QRCode.toBuffer(reg.qrToken, {
      type: 'png',
      width: 560,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    });

    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Disposition', `attachment; filename="${reg.registrationCode}-pass.png"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pngBuffer);
  });

  // Auth status
  router.get('/auth/status', async (_req, res) => {
    const hasSuper = await store.hasSuperAdmin();
    res.json({
      hasSuperAdmin: hasSuper,
      superAdminEmailHint: getEffectiveSuperAdminEmail(),
      firebaseGoogleEnabled: true,
    });
  });

  // First-run Super Admin claim
  router.post('/auth/setup-super-admin', rateLimitAuth, async (req, res) => {
    const alreadyExists = await store.hasSuperAdmin();
    if (alreadyExists) {
      res.status(409).json({ error: 'Super Admin account already exists. Please sign in.' });
      return;
    }

    const { idToken, username, password, fullName } = req.body ?? {};
    const designatedEmail = getEffectiveSuperAdminEmail();

    if (typeof idToken === 'string' && idToken.trim()) {
      try {
        const fbUser = await verifyFirebaseGoogleToken(idToken);
        if (fbUser.email.toLowerCase() !== designatedEmail.toLowerCase()) {
          res.status(403).json({
            error: `Only the designated organizer Google account (${designatedEmail}) can claim Super Admin via Google Sign-In.`,
          });
          return;
        }
        const claim = await store.claimSuperAdmin({
          username: fbUser.email.split('@')[0],
          email: fbUser.email,
          fullName: fbUser.name,
          password: null,
        });
        if (!claim.ok) {
          res.status(409).json({ error: claim.error });
          return;
        }
        const fullAcc = await store.findAdminById(claim.account.id);
        if (!fullAcc) {
          res.status(500).json({ error: 'Failed to create session.' });
          return;
        }
        const token = await store.createSession(fullAcc);
        res.status(201).json({ token, account: claim.account });
        return;
      } catch (err) {
        res.status(401).json({
          error: err instanceof Error ? err.message : 'Invalid Firebase Google ID token.',
        });
        return;
      }
    }

    const cleanUsername = String(username ?? '').trim().toLowerCase();
    const cleanPassword = String(password ?? '');
    const cleanName = String(fullName ?? '').trim();

    if (!/^[a-z0-9._-]{3,40}$/.test(cleanUsername)) {
      res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).' });
      return;
    }
    if (cleanPassword.length < 8) {
      res.status(400).json({ error: 'Password must be at least 8 characters.' });
      return;
    }
    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Enter the Super Admin full name.' });
      return;
    }

    const claim = await store.claimSuperAdmin({
      username: cleanUsername,
      email: designatedEmail,
      fullName: cleanName,
      password: cleanPassword,
    });
    if (!claim.ok) {
      res.status(409).json({ error: claim.error });
      return;
    }

    const fullAcc = await store.findAdminById(claim.account.id);
    if (!fullAcc) {
      res.status(500).json({ error: 'Failed to issue session token.' });
      return;
    }
    const token = await store.createSession(fullAcc);
    res.status(201).json({ token, account: claim.account });
  });

  // Username & password login
  router.post('/auth/login', rateLimitAuth, async (req, res) => {
    const username = String(req.body?.username ?? '').trim();
    const password = String(req.body?.password ?? '');
    if (!username || !password) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const account = await store.findAdminByUsernameOrEmail(username);
    if (!account || !verifyPassword(password, account.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    if (!account.isActive) {
      res.status(403).json({ error: 'This account has been deactivated. Contact the Super Admin.' });
      return;
    }

    const token = await store.createSession(account);
    const { passwordHash: _ignored, ...safeAccount } = account;
    res.json({ token, account: safeAccount });
  });

  // Firebase Google Sign-In
  router.post('/auth/firebase-login', rateLimitAuth, async (req, res) => {
    const idToken = String(req.body?.idToken ?? '').trim();
    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const fbUser = await verifyFirebaseGoogleToken(idToken);
      let account = await store.findAdminByUsernameOrEmail(fbUser.email);

      if (!account) {
        const hasSuper = await store.hasSuperAdmin();
        const designatedEmail = getEffectiveSuperAdminEmail();
        if (!hasSuper && fbUser.email.toLowerCase() === designatedEmail.toLowerCase()) {
          const claimed = await store.claimSuperAdmin({
            username: fbUser.email.split('@')[0],
            email: fbUser.email,
            fullName: fbUser.name,
            password: null,
          });
          if (!claimed.ok) {
            res.status(409).json({ error: claimed.error });
            return;
          }
          account = await store.findAdminById(claimed.account.id);
        }
      }

      if (!account) {
        res.status(403).json({
          error: `Google account (${fbUser.email}) is not authorized as SSF Mannancherry admin or staff.`,
        });
        return;
      }

      if (!account.isActive) {
        res.status(403).json({ error: 'This admin account is deactivated.' });
        return;
      }

      const token = await store.createSession(account);
      const { passwordHash: _ignored, ...safeAccount } = account;
      res.json({ token, account: safeAccount });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Unable to verify Google sign-in token.',
      });
    }
  });

  router.get('/auth/me', requireAuthAllowPasswordReset, (req: AuthenticatedRequest, res) => {
    res.json({ account: req.adminAccount });
  });

  router.post('/auth/change-password', requireAuthAllowPasswordReset, async (req: AuthenticatedRequest, res) => {
    const currentAccount = req.adminAccount!;
    const fullRecord = await store.findAdminById(currentAccount.id);
    if (!fullRecord) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }

    const currentPassword = String(req.body?.currentPassword ?? '');
    const newPassword = String(req.body?.newPassword ?? '');

    if (fullRecord.passwordHash && !verifyPassword(currentPassword, fullRecord.passwordHash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    if (fullRecord.passwordHash && currentPassword === newPassword) {
      res.status(400).json({ error: 'Choose a new password different from your temporary password.' });
      return;
    }

    const updated = await store.changeOwnPassword(currentAccount.id, newPassword);
    res.json({ account: updated });
  });

  router.post('/auth/logout', requireAuthAllowPasswordReset, async (req: AuthenticatedRequest, res) => {
    if (req.bearerToken) {
      await store.revokeSessionToken(req.bearerToken);
    }
    res.json({ ok: true });
  });

  // Admin: Registrations list
  router.get('/admin/registrations', requireActiveAdmin, async (req, res) => {
    const search = String(req.query.search ?? '').trim().toLowerCase();
    const categoryId = String(req.query.categoryId ?? 'all');
    const classOptionId = String(req.query.classOptionId ?? 'all');
    const unitId = String(req.query.unitId ?? 'all');
    const source = String(req.query.source ?? 'all');
    const status = String(req.query.status ?? 'all');

    const { registrations, attendance, units } = await store.listRegistrationsAndAttendance();
    const attendanceMap = new Map(attendance.map((a) => [a.registrationId, a]));

    let enriched = registrations.map((r) => store.enrichRegistration(r, units, attendanceMap));

    if (categoryId !== 'all') {
      enriched = enriched.filter((r) => r.categoryId === categoryId);
    }
    if (classOptionId !== 'all') {
      enriched = enriched.filter((r) => r.classOptionId === classOptionId);
    }
    if (unitId !== 'all') {
      enriched = enriched.filter((r) => r.unitId === unitId);
    }
    if (source !== 'all') {
      enriched = enriched.filter((r) => r.registrationSource === source);
    }
    if (status === 'present') {
      enriched = enriched.filter((r) => r.attendance?.status === 'present');
    } else if (status === 'not_checked_in') {
      enriched = enriched.filter((r) => r.attendance?.status !== 'present');
    }

    if (search) {
      enriched = enriched.filter((r) => {
        return (
          r.fullName.toLowerCase().includes(search) ||
          r.registrationCode.toLowerCase().includes(search) ||
          r.phoneNumber.toLowerCase().includes(search) ||
          r.institutionName.toLowerCase().includes(search) ||
          r.unitName.toLowerCase().includes(search) ||
          (r.degreeCourse ?? '').toLowerCase().includes(search)
        );
      });
    }

    enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    res.json({ registrations: enriched, total: enriched.length });
  });

  // Admin: Edit registration
  router.patch('/admin/registrations/:id', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const regId = String(req.params.id);
    const [units, existingReg, existingAttendance] = await Promise.all([
      store.getUnits(),
      store.getRegistrationById(regId),
      store.getAttendanceByRegistrationId(regId),
    ]);
    if (!existingReg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const validated = validateRegistrationInput(req.body ?? {}, units, { allowInactiveUnit: true });
    if (!validated.ok) {
      res.status(400).json({ error: 'Invalid registration fields.', fieldErrors: validated.errors });
      return;
    }

    if (existingAttendance?.status === 'present' && validated.data.categoryId !== existingReg.categoryId) {
      res.status(409).json({
        error: 'Cannot change category while student is checked in. Reverse attendance first with an audit reason.',
      });
      return;
    }

    const updated = await store.updateRegistration(
      regId,
      {
        fullName: validated.data.fullName,
        categoryId: validated.data.categoryId,
        unitId: validated.data.unitId,
        classOptionId: validated.data.classOptionId,
        degreeCourse: validated.data.degreeCourse,
        institutionName: validated.data.institutionName,
        phoneNumber: validated.data.phoneNumber,
      },
      req.adminAccount!
    );

    if (!updated) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const { attendance } = await store.listRegistrationsAndAttendance();
    const attMap = new Map(attendance.map((a) => [a.registrationId, a]));
    res.json({ registration: store.enrichRegistration(updated, units, attMap) });
  });

  // Admin: CSV export
  router.get('/admin/registrations/export', requireActiveAdmin, async (req, res) => {
    const categoryId = String(req.query.categoryId ?? 'all');
    const unitId = String(req.query.unitId ?? 'all');
    const source = String(req.query.source ?? 'all');

    const { registrations, attendance, units } = await store.listRegistrationsAndAttendance();
    const attendanceMap = new Map(attendance.map((a) => [a.registrationId, a]));

    let enriched = registrations.map((r) => store.enrichRegistration(r, units, attendanceMap));
    if (categoryId !== 'all') enriched = enriched.filter((r) => r.categoryId === categoryId);
    if (unitId !== 'all') enriched = enriched.filter((r) => r.unitId === unitId);
    if (source !== 'all') enriched = enriched.filter((r) => r.registrationSource === source);

    enriched.sort((a, b) => a.registrationCode.localeCompare(b.registrationCode));

    const headers = [
      'Registration Code',
      'Full Name',
      'Category',
      'Class / Course',
      'SSF Unit',
      'Institution',
      'Phone Number',
      'Source',
      'Attendance Status',
      'Check-in Method',
      'Phone With Student (8-10)',
      'Fallback / Reversal Reason',
      'Checked-in At',
      'Checked-in By',
      'Registered At',
    ];

    const rows = enriched.map((r) => [
      r.registrationCode,
      r.fullName,
      r.categoryName,
      r.classLabel ?? '',
      r.unitName,
      r.institutionName,
      r.phoneNumber,
      r.registrationSource === 'walk_in' ? 'Walk-in' : 'Online',
      r.attendance?.status === 'present' ? 'Present' : 'Not checked in',
      r.attendance?.status === 'present' ? r.attendance.method.toUpperCase() : '',
      r.attendance?.status === 'present' && r.attendance.phoneAvailable !== null
        ? r.attendance.phoneAvailable
          ? 'Yes'
          : 'No'
        : '',
      r.attendance?.fallbackReason ?? '',
      r.attendance?.status === 'present' ? r.attendance.checkedInAt : '',
      r.attendance?.status === 'present' ? r.attendance.checkedInBy : '',
      r.createdAt,
    ]);

    const csvContent = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ssf-mannancherry-2026-registrations.csv"');
    res.send(`\uFEFF${csvContent}`);
  });

  // Admin: Walk-in registration (event day or rehearsal mode)
  router.post('/admin/walk-in', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const [units, settings] = await Promise.all([store.getUnits(), store.getSettings()]);
    if (!isWalkInAllowedDate(new Date(), settings.walkInRehearsalMode)) {
      res.status(403).json({
        error: `Walk-in registration is restricted to the event date (${EVENT_INFO.eventDateDisplay} IST). Enable Walk-in Rehearsal Mode in Dashboard Settings to test pre-event walk-ins.`,
      });
      return;
    }

    const validated = validateRegistrationInput(req.body ?? {}, units);
    if (!validated.ok) {
      res.status(400).json({ error: 'Please complete all required student fields.', fieldErrors: validated.errors });
      return;
    }

    const checkInImmediately = Boolean(req.body?.checkInImmediately);
    let checkInValidated: ReturnType<typeof validateAttendanceInput> | null = null;
    if (checkInImmediately) {
      checkInValidated = validateAttendanceInput(
        { categoryId: validated.data.categoryId },
        {
          method: 'manual',
          phoneAvailable: req.body?.phoneAvailable ?? null,
          fallbackReason:
            req.body?.fallbackReason ??
            (validated.data.categoryId === 'CAT-04' || validated.data.categoryId === 'CAT-05'
              ? 'Walk-in at registration desk'
              : null),
        }
      );
      if (!checkInValidated.ok) {
        res.status(400).json({ error: checkInValidated.error });
        return;
      }
    }

    const created = await store.createRegistration({
      ...validated.data,
      registrationSource: 'walk_in',
      createdBy: req.adminAccount!.username,
    });

    await store.appendAuditLog({
      action: 'WALK_IN_REGISTERED',
      actorId: req.adminAccount!.id,
      actorUsername: req.adminAccount!.username,
      actorRole: req.adminAccount!.role,
      targetType: 'registration',
      targetId: created.registration.registrationCode,
      details: `Walk-in registered ${created.registration.fullName} (${created.registration.registrationCode})`,
      createdAt: new Date().toISOString(),
    });

    let attendanceRecord = null;
    if (checkInImmediately && checkInValidated && checkInValidated.ok) {
      const attResult = await store.recordAttendanceCheckIn({
        registration: created.registration,
        method: checkInValidated.method,
        phoneAvailable: checkInValidated.phoneAvailable,
        fallbackReason: checkInValidated.fallbackReason,
        actor: req.adminAccount!,
      });
      attendanceRecord = attResult.attendance;
    }

    const attMap = new Map(attendanceRecord ? [[created.registration.id, attendanceRecord]] : []);
    res.status(201).json({
      registration: store.enrichRegistration(created.registration, units, attMap),
      checkedIn: Boolean(attendanceRecord),
    });
  });

  // Admin: Verify QR token for CAT-04 / CAT-05
  router.post('/admin/attendance/verify-qr', requireActiveAdmin, async (req, res) => {
    const rawToken = String(req.body?.qrToken ?? '');
    const token = extractQrToken(rawToken);
    if (!token) {
      res.status(400).json({ error: 'Scan or enter a valid QR pass token.' });
      return;
    }

    const reg = await store.findRegistrationByQrToken(token);
    if (!reg) {
      res.status(404).json({ error: 'No registration matches this QR pass token.' });
      return;
    }
    if (reg.categoryId !== 'CAT-04' && reg.categoryId !== 'CAT-05') {
      res.status(400).json({ error: 'QR passes apply only to Plus One, Plus Two, and Degree students.' });
      return;
    }

    const [units, existingAttendance] = await Promise.all([
      store.getUnits(),
      store.getAttendanceByRegistrationId(reg.id),
    ]);
    const attMap = new Map(existingAttendance ? [[reg.id, existingAttendance]] : []);
    const enriched = store.enrichRegistration(reg, units, attMap);

    res.json({
      registration: enriched,
      alreadyCheckedIn: existingAttendance?.status === 'present',
    });
  });

  // Admin: Record attendance check-in
  router.post('/admin/attendance/check-in', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const registrationId = String(req.body?.registrationId ?? '').trim();
    if (!registrationId) {
      res.status(400).json({ error: 'Select a student registration before checking in.' });
      return;
    }

    const reg = await store.getRegistrationById(registrationId);
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const validated = validateAttendanceInput(reg, {
      method: req.body?.method,
      phoneAvailable: req.body?.phoneAvailable ?? null,
      fallbackReason: req.body?.fallbackReason ?? null,
    });

    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const result = await store.recordAttendanceCheckIn({
      registration: reg,
      method: validated.method,
      phoneAvailable: validated.phoneAvailable,
      fallbackReason: validated.fallbackReason,
      actor: req.adminAccount!,
    });

    if (!result.ok) {
      res.status(409).json({
        error: `${reg.fullName} (${reg.registrationCode}) is already checked in.`,
        attendance: result.attendance,
      });
      return;
    }

    const units = await store.getUnits();
    const attMap = new Map([[reg.id, result.attendance]]);
    res.json({
      registration: store.enrichRegistration(reg, units, attMap),
    });
  });

  // Admin: Reverse check-in
  router.post('/admin/attendance/reverse', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const registrationId = String(req.body?.registrationId ?? '').trim();
    const reason = String(req.body?.reason ?? '').trim();
    if (!registrationId) {
      res.status(400).json({ error: 'Registration ID is required.' });
      return;
    }
    if (reason.length < 3) {
      res.status(400).json({ error: 'Provide a clear reason (at least 3 characters) to reverse attendance.' });
      return;
    }

    const reg = await store.getRegistrationById(registrationId);
    if (!reg) {
      res.status(404).json({ error: 'Registration not found.' });
      return;
    }

    const updated = await store.reverseAttendance({
      registration: reg,
      reason: reason.slice(0, 200),
      actor: req.adminAccount!,
    });

    if (!updated) {
      res.status(400).json({ error: 'Student is not currently marked present.' });
      return;
    }

    const units = await store.getUnits();
    const attMap = new Map([[reg.id, updated]]);
    res.json({ registration: store.enrichRegistration(reg, units, attMap) });
  });

  // Admin: Analytics
  router.get('/admin/analytics', requireActiveAdmin, async (req, res) => {
    const categoryId = String(req.query.categoryId ?? 'all');
    const unitId = String(req.query.unitId ?? 'all');
    const sourceRaw = String(req.query.source ?? 'all');
    const source = sourceRaw === 'online' || sourceRaw === 'walk_in' ? sourceRaw : 'all';

    const [{ registrations, attendance, units }, auditLogs] = await Promise.all([
      store.listRegistrationsAndAttendance(),
      store.getAuditLogs(15),
    ]);

    const analytics = computeConferenceAnalytics(registrations, attendance, units, {
      categoryId,
      unitId,
      source,
    });

    res.json({
      analytics,
      recentActivity: auditLogs,
    });
  });

  // Admin: Units toggle
  router.patch('/admin/units/:id', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const isActive = Boolean(req.body?.isActive);
    const updated = await store.setUnitActive(String(req.params.id), isActive, req.adminAccount!);
    if (!updated) {
      res.status(404).json({ error: 'SSF unit not found.' });
      return;
    }
    res.json({ unit: updated });
  });

  // Admin: Settings update
  router.patch('/admin/settings', requireActiveAdmin, async (req: AuthenticatedRequest, res) => {
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.registrationOpen === 'boolean') {
      patch.registrationOpen = req.body.registrationOpen;
    }
    if (typeof req.body?.walkInRehearsalMode === 'boolean') {
      patch.walkInRehearsalMode = req.body.walkInRehearsalMode;
    }
    if (req.body?.posterUrl === null || typeof req.body?.posterUrl === 'string') {
      const url = typeof req.body.posterUrl === 'string' ? req.body.posterUrl.trim() : null;
      if (url && !/^(\/uploads\/|https:\/\/res\.cloudinary\.com\/|https:\/\/)/.test(url)) {
        res.status(400).json({ error: 'Poster URL must be an uploaded asset or valid HTTPS image URL.' });
        return;
      }
      patch.posterUrl = url || null;
    }
    if (typeof req.body?.eventSubtitle === 'string') {
      patch.eventSubtitle = req.body.eventSubtitle.trim().slice(0, 140);
    }
    if (typeof req.body?.announcementText === 'string') {
      patch.announcementText = req.body.announcementText.trim().slice(0, 260);
    }

    const settings = await store.updateSettings(patch, req.adminAccount!);
    res.json({ settings });
  });

  // Image Upload (Cloudinary if configured, local /uploads fallback)
  router.post(
    '/upload',
    requireActiveAdmin,
    uploadMiddleware.single('file'),
    async (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Attach an image file (PNG, JPEG, or WEBP up to 5 MB).' });
        return;
      }

      const cleanEnv = (v?: string) => {
        const t = v?.trim().replace(/^['"]|['"]$/g, '').trim() ?? '';
        return t && !/^MY_/i.test(t) ? t : '';
      };

      const cloudName = cleanEnv(process.env.CLOUDINARY_CLOUD_NAME);
      const uploadPreset = cleanEnv(process.env.CLOUDINARY_UPLOAD_PRESET);
      const apiKey = cleanEnv(process.env.CLOUDINARY_API_KEY);
      const apiSecret = cleanEnv(process.env.CLOUDINARY_API_SECRET);

      if (cloudName && (uploadPreset || (apiKey && apiSecret))) {
        try {
          const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`;
          const formData = new FormData();
          const blob = new Blob([new Uint8Array(file.buffer)], { type: file.mimetype });
          formData.append('file', blob, file.originalname || 'poster.png');

          if (uploadPreset && !apiSecret) {
            formData.append('upload_preset', uploadPreset);
          } else if (apiKey && apiSecret) {
            const timestamp = Math.floor(Date.now() / 1000).toString();
            const folder = 'ssf-mannancherry-2026';
            const paramsToSign = uploadPreset
              ? `folder=${folder}&timestamp=${timestamp}&upload_preset=${uploadPreset}`
              : `folder=${folder}&timestamp=${timestamp}`;
            const signature = crypto.createHash('sha1').update(`${paramsToSign}${apiSecret}`).digest('hex');
            formData.append('api_key', apiKey);
            formData.append('timestamp', timestamp);
            formData.append('folder', folder);
            if (uploadPreset) formData.append('upload_preset', uploadPreset);
            formData.append('signature', signature);
          }

          const cloudRes = await fetch(endpoint, { method: 'POST', body: formData });
          const cloudData = (await cloudRes.json()) as { secure_url?: string; error?: { message?: string } };
          if (cloudRes.ok && cloudData.secure_url) {
            res.json({ url: cloudData.secure_url, provider: 'cloudinary' });
            return;
          }
          console.log('[upload] Cloudinary returned error, falling back to local:', cloudData.error?.message);
        } catch (err) {
          console.log('[upload] Cloudinary upload error, falling back to local:', err);
        }
      }

      await fs.mkdir(UPLOADS_DIR, { recursive: true });
      const ext =
        file.mimetype === 'image/png' ? '.png' : file.mimetype === 'image/webp' ? '.webp' : '.jpg';
      const filename = `poster-${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
      await fs.writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
      res.json({ url: `/uploads/${filename}`, provider: 'local' });
    }
  );

  // Super Admin Only: Staff Management & Audit Logs
  router.get('/admin/staff', requireSuperAdmin, async (_req, res) => {
    const [accounts, auditLogs] = await Promise.all([store.getAdminAccounts(), store.getAuditLogs(100)]);
    res.json({ accounts, auditLogs });
  });

  router.post('/admin/staff', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    const username = String(req.body?.username ?? '').trim().toLowerCase();
    const fullName = String(req.body?.fullName ?? '').trim();
    const tempPassword = String(req.body?.tempPassword ?? '');
    const email = req.body?.email ? String(req.body.email).trim() : null;

    if (req.body?.role && req.body.role !== 'staff') {
      res.status(403).json({ error: 'Only Staff accounts can be provisioned here. Second Super Admin is prohibited.' });
      return;
    }

    if (!/^[a-z0-9._-]{3,40}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).' });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Enter staff full name.' });
      return;
    }
    if (tempPassword.length < 8) {
      res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
      return;
    }

    const result = await store.createStaffAccount(
      { username, fullName, tempPassword, email },
      req.adminAccount!
    );
    if (!result.ok) {
      res.status(409).json({ error: result.error });
      return;
    }
    res.status(201).json({ account: result.account });
  });

  router.post('/admin/staff/:id/reset-password', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    const newTempPassword = String(req.body?.tempPassword ?? '');
    if (newTempPassword.length < 8) {
      res.status(400).json({ error: 'Temporary password must be at least 8 characters.' });
      return;
    }
    const result = await store.resetStaffPassword(String(req.params.id), newTempPassword, req.adminAccount!);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ account: result.account });
  });

  router.patch('/admin/staff/:id/status', requireSuperAdmin, async (req: AuthenticatedRequest, res) => {
    const isActive = Boolean(req.body?.isActive);
    const result = await store.setStaffActiveStatus(String(req.params.id), isActive, req.adminAccount!);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ account: result.account });
  });

  // Multer error handler
  router.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError || err instanceof Error) {
      res.status(400).json({ error: err.message });
      return;
    }
    next(err);
  });

  return router;
}
