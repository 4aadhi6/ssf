import {
  CATEGORIES,
  CLASS_OPTIONS,
  EVENT_INFO,
  type CategoryId,
  type UnitDef,
} from './constants';

export type RegistrationSource = 'online' | 'walk_in';
export type AttendanceStatus = 'present' | 'reversed';
export type AttendanceMethod = 'qr' | 'manual';
export type AdminRole = 'super_admin' | 'staff';

export interface RegistrationRecord {
  id: string;
  registrationCode: string;
  confirmationSecret: string;
  fullName: string;
  categoryId: CategoryId;
  unitId: string;
  classOptionId: string | null;
  degreeCourse: string | null;
  institutionName: string;
  phoneNumber: string;
  qrToken: string | null;
  idempotencyKey: string;
  registrationSource: RegistrationSource;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  registrationId: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  phoneAvailable: boolean | null;
  fallbackReason: string | null;
  checkedInAt: string;
  checkedInBy: string;
  updatedAt: string;
}

export interface RegistrationInput {
  fullName: string;
  categoryId: string;
  unitId: string;
  classOptionId?: string | null;
  degreeCourse?: string | null;
  institutionName: string;
  phoneNumber: string;
  idempotencyKey?: string;
}

export interface NormalizedRegistrationInput {
  fullName: string;
  categoryId: CategoryId;
  unitId: string;
  classOptionId: string | null;
  degreeCourse: string | null;
  institutionName: string;
  phoneNumber: string;
  idempotencyKey: string;
}

export function normalizeIndianPhone(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[\s\-().]/g, '');

  let digits = cleaned;
  if (digits.startsWith('+91')) {
    digits = digits.slice(3);
  } else if (digits.startsWith('91') && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      ok: false,
      error: 'Enter a valid 10-digit Indian mobile number (with or without +91).',
    };
  }

  return { ok: true, value: `+91${digits}` };
}

export function validateRegistrationInput(
  input: RegistrationInput,
  units: UnitDef[],
  options?: { allowInactiveUnit?: boolean }
): { ok: true; data: NormalizedRegistrationInput } | { ok: false; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  const fullName = String(input.fullName ?? '').trim();
  if (fullName.length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  } else if (fullName.length > 120) {
    errors.fullName = 'Full name cannot exceed 120 characters.';
  }

  const category = CATEGORIES.find((c) => c.id === input.categoryId);
  if (!category) {
    errors.categoryId = 'Select a valid student category.';
  }

  const unit = units.find((u) => u.id === input.unitId);
  if (!unit) {
    errors.unitId = 'Select a valid SSF unit.';
  } else if (!unit.isActive && !options?.allowInactiveUnit) {
    errors.unitId = 'Selected SSF unit is currently inactive.';
  }

  let classOptionId: string | null = null;
  let degreeCourse: string | null = null;

  if (category) {
    if (category.id === 'CAT-05') {
      const trimmedCourse = String(input.degreeCourse ?? '').trim();
      if (trimmedCourse.length < 2) {
        errors.degreeCourse = 'Enter your degree course details (e.g., B.Com, BSc CS).';
      } else if (trimmedCourse.length > 150) {
        errors.degreeCourse = 'Degree course details cannot exceed 150 characters.';
      } else {
        degreeCourse = trimmedCourse;
      }
      if (input.classOptionId) {
        errors.classOptionId = 'School class is not applicable for Degree category.';
      }
    } else {
      const allowedClasses = CLASS_OPTIONS.filter((opt) => opt.categoryId === category.id);
      const matchedClass = allowedClasses.find((opt) => opt.id === input.classOptionId);
      if (!matchedClass) {
        errors.classOptionId = `Select a valid class for ${category.name}.`;
      } else {
        classOptionId = matchedClass.id;
      }
    }
  }

  const institutionName = String(input.institutionName ?? '').trim();
  if (institutionName.length < 2) {
    errors.institutionName = `Enter a valid ${category?.institutionLabel.toLowerCase() ?? 'school or college name'}.`;
  } else if (institutionName.length > 160) {
    errors.institutionName = 'Institution name cannot exceed 160 characters.';
  }

  const phoneResult = normalizeIndianPhone(input.phoneNumber);
  if (!phoneResult.ok) {
    errors.phoneNumber = phoneResult.error;
  }

  const rawIdem = String(input.idempotencyKey ?? '').trim();
  const idempotencyKey = /^[a-zA-Z0-9_-]{8,128}$/.test(rawIdem)
    ? rawIdem
    : `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  if (Object.keys(errors).length > 0 || !category || !unit || !phoneResult.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    data: {
      fullName,
      categoryId: category.id,
      unitId: unit.id,
      classOptionId,
      degreeCourse,
      institutionName,
      phoneNumber: phoneResult.value,
      idempotencyKey,
    },
  };
}

export interface CheckInPayload {
  method: AttendanceMethod;
  phoneAvailable?: boolean | null;
  fallbackReason?: string | null;
}

export function validateAttendanceInput(
  registration: Pick<RegistrationRecord, 'categoryId'>,
  payload: CheckInPayload
):
  | {
      ok: true;
      method: AttendanceMethod;
      phoneAvailable: boolean | null;
      fallbackReason: string | null;
    }
  | { ok: false; error: string } {
  const category = CATEGORIES.find((c) => c.id === registration.categoryId);
  if (!category) {
    return { ok: false, error: 'Invalid registration category.' };
  }

  if (payload.method !== 'qr' && payload.method !== 'manual') {
    return { ok: false, error: 'Attendance method must be qr or manual.' };
  }

  if (payload.method === 'qr' && !category.qrEligible) {
    return { ok: false, error: `QR check-in is not allowed for ${category.name}. Use manual check-in.` };
  }

  let phoneAvailable: boolean | null = null;
  if (category.askPhoneAtCheckin) {
    if (typeof payload.phoneAvailable !== 'boolean') {
      return {
        ok: false,
        error: 'Select Yes or No for whether the Classes 8–10 student has a phone at the conference.',
      };
    }
    phoneAvailable = payload.phoneAvailable;
  } else {
    phoneAvailable = null;
  }

  let fallbackReason: string | null = null;
  if (category.qrEligible && payload.method === 'manual') {
    const trimmedReason = String(payload.fallbackReason ?? '').trim();
    if (trimmedReason.length < 3) {
      return {
        ok: false,
        error: 'Provide a fallback reason when manually checking in a Plus One, Plus Two, or Degree student.',
      };
    }
    fallbackReason = trimmedReason.slice(0, 200);
  }

  return {
    ok: true,
    method: payload.method,
    phoneAvailable,
    fallbackReason,
  };
}

export function getISTDateString(date: Date = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: EVENT_INFO.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

export function isWalkInAllowedDate(now: Date = new Date(), rehearsalModeEnabled = false): boolean {
  if (rehearsalModeEnabled) return true;
  return getISTDateString(now) === EVENT_INFO.eventDateISO;
}

export function formatISTDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const dt = new Date(isoString);
  if (Number.isNaN(dt.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: EVENT_INFO.timezone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(dt);
}

export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
