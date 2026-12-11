import type { ConferenceAnalytics } from '../shared/analytics';
import type { CategoryDef, ClassOptionDef, EVENT_INFO, UnitDef } from '../shared/constants';
import type { AdminRole, AttendanceRecord, RegistrationRecord, RegistrationSource } from '../shared/validation';

let memoryAdminToken: string | null = null;

export function setAdminToken(token: string | null): void {
  memoryAdminToken = token;
}

export function getAdminToken(): string | null {
  return memoryAdminToken;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly fieldErrors?: Record<string, string>;

  constructor(message: string, status: number, code?: string, fieldErrors?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}

async function requestJson<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAdminToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memoryAdminToken}`);
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    throw new ApiError(
      typeof data.error === 'string' ? data.error : `Request failed (${res.status})`,
      res.status,
      typeof data.code === 'string' ? data.code : undefined,
      typeof data.fieldErrors === 'object' && data.fieldErrors !== null
        ? (data.fieldErrors as Record<string, string>)
        : undefined
    );
  }

  return data as T;
}

export interface ConferenceSettings {
  registrationOpen: boolean;
  walkInRehearsalMode: boolean;
  posterUrl: string | null;
  eventSubtitle: string;
  announcementText: string;
}

export interface PublicConfigResponse {
  eventInfo: typeof EVENT_INFO;
  categories: CategoryDef[];
  classOptions: ClassOptionDef[];
  units: UnitDef[];
  settings: ConferenceSettings;
  fallbackReasons: string[];
  isWalkInOpenNow: boolean;
}

export interface EnrichedRegistration extends RegistrationRecord {
  unitName: string;
  categoryName: string;
  classLabel: string | null;
  attendance: AttendanceRecord | null;
}

export interface PublicRegistrationResponse {
  registration: RegistrationRecord;
  deduplicated?: boolean;
  unitName: string;
  categoryName: string;
  classLabel: string | null;
}

export interface AdminAccount {
  id: string;
  username: string;
  email: string | null;
  fullName: string;
  role: AdminRole;
  isActive: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface AuditLogItem {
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

export const api = {
  getPublicConfig(): Promise<PublicConfigResponse> {
    return requestJson('/api/public/config');
  },

  submitPublicRegistration(payload: {
    fullName: string;
    categoryId: string;
    unitId: string;
    classOptionId?: string | null;
    degreeCourse?: string | null;
    institutionName: string;
    phoneNumber: string;
    idempotencyKey: string;
  }): Promise<PublicRegistrationResponse> {
    return requestJson('/api/public/registrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getConfirmationPass(secret: string): Promise<PublicRegistrationResponse> {
    return requestJson(`/api/public/registrations/${encodeURIComponent(secret)}`);
  },

  getAuthStatus(): Promise<{
    hasSuperAdmin: boolean;
    superAdminEmailHint: string;
    firebaseGoogleEnabled: boolean;
  }> {
    return requestJson('/api/auth/status');
  },

  setupSuperAdmin(payload: {
    idToken?: string;
    username?: string;
    password?: string;
    fullName?: string;
  }): Promise<{ token: string; account: AdminAccount }> {
    return requestJson('/api/auth/setup-super-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginWithPassword(payload: { username: string; password: string }): Promise<{ token: string; account: AdminAccount }> {
    return requestJson('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  loginWithFirebase(idToken: string): Promise<{ token: string; account: AdminAccount }> {
    return requestJson('/api/auth/firebase-login', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  },

  getMe(): Promise<{ account: AdminAccount }> {
    return requestJson('/api/auth/me');
  },

  changeOwnPassword(payload: { currentPassword: string; newPassword: string }): Promise<{ account: AdminAccount }> {
    return requestJson('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return requestJson('/api/auth/logout', { method: 'POST' });
  },

  listRegistrations(params?: {
    search?: string;
    categoryId?: string;
    classOptionId?: string;
    unitId?: string;
    source?: string;
    status?: string;
  }): Promise<{ registrations: EnrichedRegistration[]; total: number }> {
    const qs = new URLSearchParams();
    if (params?.search) qs.set('search', params.search);
    if (params?.categoryId && params.categoryId !== 'all') qs.set('categoryId', params.categoryId);
    if (params?.classOptionId && params.classOptionId !== 'all') qs.set('classOptionId', params.classOptionId);
    if (params?.unitId && params.unitId !== 'all') qs.set('unitId', params.unitId);
    if (params?.source && params.source !== 'all') qs.set('source', params.source);
    if (params?.status && params.status !== 'all') qs.set('status', params.status);
    const query = qs.toString();
    return requestJson(`/api/admin/registrations${query ? `?${query}` : ''}`);
  },

  updateRegistration(
    id: string,
    payload: {
      fullName: string;
      categoryId: string;
      unitId: string;
      classOptionId?: string | null;
      degreeCourse?: string | null;
      institutionName: string;
      phoneNumber: string;
    }
  ): Promise<{ registration: EnrichedRegistration }> {
    return requestJson(`/api/admin/registrations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  async downloadCsvExport(params?: {
    categoryId?: string;
    unitId?: string;
    source?: string;
  }): Promise<void> {
    const qs = new URLSearchParams();
    if (params?.categoryId && params.categoryId !== 'all') qs.set('categoryId', params.categoryId);
    if (params?.unitId && params?.unitId !== 'all') qs.set('unitId', params.unitId);
    if (params?.source && params.source !== 'all') qs.set('source', params.source);
    const query = qs.toString();

    const headers = new Headers();
    if (memoryAdminToken) {
      headers.set('Authorization', `Bearer ${memoryAdminToken}`);
    }
    const res = await fetch(`/api/admin/registrations/export${query ? `?${query}` : ''}`, { headers });
    if (!res.ok) {
      throw new ApiError('Failed to export CSV.', res.status);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ssf-mannancherry-2026-registrations.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  submitWalkIn(payload: {
    fullName: string;
    categoryId: string;
    unitId: string;
    classOptionId?: string | null;
    degreeCourse?: string | null;
    institutionName: string;
    phoneNumber: string;
    idempotencyKey: string;
    checkInImmediately: boolean;
    phoneAvailable?: boolean | null;
    fallbackReason?: string | null;
  }): Promise<{ registration: EnrichedRegistration; checkedIn: boolean }> {
    return requestJson('/api/admin/walk-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  verifyQrToken(qrToken: string): Promise<{
    registration: EnrichedRegistration;
    alreadyCheckedIn: boolean;
  }> {
    return requestJson('/api/admin/attendance/verify-qr', {
      method: 'POST',
      body: JSON.stringify({ qrToken }),
    });
  },

  checkInAttendance(payload: {
    registrationId: string;
    method: 'qr' | 'manual';
    phoneAvailable?: boolean | null;
    fallbackReason?: string | null;
  }): Promise<{ registration: EnrichedRegistration }> {
    return requestJson('/api/admin/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  reverseAttendance(payload: {
    registrationId: string;
    reason: string;
  }): Promise<{ registration: EnrichedRegistration }> {
    return requestJson('/api/admin/attendance/reverse', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getAnalytics(filters?: {
    categoryId?: string;
    unitId?: string;
    source?: RegistrationSource | 'all';
  }): Promise<{ analytics: ConferenceAnalytics; recentActivity: AuditLogItem[] }> {
    const qs = new URLSearchParams();
    if (filters?.categoryId && filters.categoryId !== 'all') qs.set('categoryId', filters.categoryId);
    if (filters?.unitId && filters.unitId !== 'all') qs.set('unitId', filters.unitId);
    if (filters?.source && filters.source !== 'all') qs.set('source', filters.source);
    const query = qs.toString();
    return requestJson(`/api/admin/analytics${query ? `?${query}` : ''}`);
  },

  toggleUnit(unitId: string, isActive: boolean): Promise<{ unit: UnitDef }> {
    return requestJson(`/api/admin/units/${encodeURIComponent(unitId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },

  updateSettings(patch: Partial<ConferenceSettings>): Promise<{ settings: ConferenceSettings }> {
    return requestJson('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  uploadImage(file: File): Promise<{ url: string; provider: 'cloudinary' | 'local' }> {
    const formData = new FormData();
    formData.append('file', file);
    return requestJson('/api/upload', {
      method: 'POST',
      body: formData,
    });
  },

  getStaffDirectory(): Promise<{ accounts: AdminAccount[]; auditLogs: AuditLogItem[] }> {
    return requestJson('/api/admin/staff');
  },

  createStaff(payload: {
    username: string;
    fullName: string;
    tempPassword: string;
    email?: string;
  }): Promise<{ account: AdminAccount }> {
    return requestJson('/api/admin/staff', {
      method: 'POST',
      body: JSON.stringify({ ...payload, role: 'staff' }),
    });
  },

  resetStaffPassword(accountId: string, tempPassword: string): Promise<{ account: AdminAccount }> {
    return requestJson(`/api/admin/staff/${encodeURIComponent(accountId)}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ tempPassword }),
    });
  },

  setStaffStatus(accountId: string, isActive: boolean): Promise<{ account: AdminAccount }> {
    return requestJson(`/api/admin/staff/${encodeURIComponent(accountId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  },
};
