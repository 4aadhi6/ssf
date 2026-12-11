import test from 'node:test';
import assert from 'node:assert/strict';
import { APPROVED_UNITS, CATEGORIES, CLASS_OPTIONS } from './constants';
import {
  isWalkInAllowedDate,
  normalizeIndianPhone,
  validateAttendanceInput,
  validateRegistrationInput,
  type AttendanceRecord,
  type RegistrationRecord,
} from './validation';
import { computeConferenceAnalytics } from './analytics';

test('Approved units list contains all 20 units in alphabetical order', () => {
  assert.equal(APPROVED_UNITS.length, 20);
  const names = APPROVED_UNITS.map((u) => u.name);
  const sorted = [...names].sort((a, b) => a.localeCompare(b));
  assert.deepEqual(names, sorted);
  assert.equal(names[0], 'Adivaram');
  assert.equal(names[19], 'Thayyilveli');
});

test('Indian phone number normalization handles +91, 91, 0, and spaces', () => {
  assert.deepEqual(normalizeIndianPhone('8089920551'), { ok: true, value: '+918089920551' });
  assert.deepEqual(normalizeIndianPhone('+91 80899 20551'), { ok: true, value: '+918089920551' });
  assert.deepEqual(normalizeIndianPhone('08089920551'), { ok: true, value: '+918089920551' });
  assert.equal(normalizeIndianPhone('12345').ok, false);
  assert.equal(normalizeIndianPhone('5089920551').ok, false);
});

test('Registration validation enforces category-specific class vs degree course rules', () => {
  const validSchool = validateRegistrationInput(
    {
      fullName: '  Muhammed Fasil  ',
      categoryId: 'CAT-03',
      unitId: 'unit-chiyamveli',
      classOptionId: 'cls-9',
      institutionName: 'GHSS Kalavoor',
      phoneNumber: '9876543210',
    },
    APPROVED_UNITS
  );
  assert.equal(validSchool.ok, true);
  if (validSchool.ok) {
    assert.equal(validSchool.data.fullName, 'Muhammed Fasil');
    assert.equal(validSchool.data.classOptionId, 'cls-9');
    assert.equal(validSchool.data.degreeCourse, null);
  }

  const mismatch = validateRegistrationInput(
    {
      fullName: 'Amina',
      categoryId: 'CAT-01',
      unitId: 'unit-chiyamveli',
      classOptionId: 'cls-10',
      institutionName: 'LPS Mannancherry',
      phoneNumber: '9876543210',
    },
    APPROVED_UNITS
  );
  assert.equal(mismatch.ok, false);

  const validDegree = validateRegistrationInput(
    {
      fullName: 'അനസ് കെ',
      categoryId: 'CAT-05',
      unitId: 'unit-ponnad',
      degreeCourse: 'BSc Computer Science',
      institutionName: 'SD College Alappuzha',
      phoneNumber: '+91 9847012345',
    },
    APPROVED_UNITS
  );
  assert.equal(validDegree.ok, true);
});

test('Attendance validation enforces CAT-03 phone availability and CAT-04/05 fallback reasons', () => {
  const missingPhone = validateAttendanceInput({ categoryId: 'CAT-03' }, { method: 'manual' });
  assert.equal(missingPhone.ok, false);

  const qrForClass9 = validateAttendanceInput(
    { categoryId: 'CAT-03' },
    { method: 'qr', phoneAvailable: true }
  );
  assert.equal(qrForClass9.ok, false);

  const validClass9 = validateAttendanceInput(
    { categoryId: 'CAT-03' },
    { method: 'manual', phoneAvailable: false }
  );
  assert.equal(validClass9.ok, true);

  const missingReason = validateAttendanceInput({ categoryId: 'CAT-04' }, { method: 'manual' });
  assert.equal(missingReason.ok, false);

  const validFallback = validateAttendanceInput(
    { categoryId: 'CAT-04' },
    { method: 'manual', fallbackReason: 'Lost QR code', phoneAvailable: true }
  );
  assert.equal(validFallback.ok, true);
  if (validFallback.ok) {
    assert.equal(validFallback.phoneAvailable, null);
    assert.equal(validFallback.fallbackReason, 'Lost QR code');
  }
});

test('IST event date check matches 2026-12-20 in Asia/Kolkata', () => {
  const istEventStart = new Date('2026-12-19T20:00:00.000Z');
  assert.equal(isWalkInAllowedDate(istEventStart, false), true);

  const nonEventDay = new Date('2026-12-10T12:00:00.000Z');
  assert.equal(isWalkInAllowedDate(nonEventDay, false), false);
  assert.equal(isWalkInAllowedDate(nonEventDay, true), true);
});

test('Analytics computation handles empty state (N/A rate), reversed attendance, and 20 units', () => {
  const empty = computeConferenceAnalytics([], [], APPROVED_UNITS);
  assert.equal(empty.summary.totalRegistrations, 0);
  assert.equal(empty.summary.attendanceRate, null);
  assert.equal(empty.byUnit.length, 20);
  assert.equal(empty.byCategory.length, CATEGORIES.length);
  assert.equal(empty.byClass.length, CLASS_OPTIONS.length);

  const regs: RegistrationRecord[] = [
    {
      id: 'reg1',
      registrationCode: 'SSF-2026-0001',
      confirmationSecret: 'sec1',
      fullName: 'Student One',
      categoryId: 'CAT-03',
      unitId: 'unit-chiyamveli',
      classOptionId: 'cls-9',
      degreeCourse: null,
      institutionName: 'School A',
      phoneNumber: '+919876543210',
      qrToken: null,
      idempotencyKey: 'k1',
      registrationSource: 'online',
      createdBy: null,
      createdAt: '2026-12-20T08:00:00.000Z',
      updatedAt: '2026-12-20T08:00:00.000Z',
    },
    {
      id: 'reg2',
      registrationCode: 'SSF-2026-0002',
      confirmationSecret: 'sec2',
      fullName: 'Student Two',
      categoryId: 'CAT-05',
      unitId: 'unit-ponnad',
      classOptionId: null,
      degreeCourse: 'B.Com',
      institutionName: 'College B',
      phoneNumber: '+919876543211',
      qrToken: 'tok1234567890abcdef',
      idempotencyKey: 'k2',
      registrationSource: 'walk_in',
      createdBy: 'staff1',
      createdAt: '2026-12-20T09:00:00.000Z',
      updatedAt: '2026-12-20T09:00:00.000Z',
    },
    {
      id: 'reg3',
      registrationCode: 'SSF-2026-0003',
      confirmationSecret: 'sec3',
      fullName: 'Student Three',
      categoryId: 'CAT-03',
      unitId: 'unit-chiyamveli',
      classOptionId: 'cls-10',
      degreeCourse: null,
      institutionName: 'School A',
      phoneNumber: '+919876543212',
      qrToken: null,
      idempotencyKey: 'k3',
      registrationSource: 'online',
      createdBy: null,
      createdAt: '2026-12-20T09:30:00.000Z',
      updatedAt: '2026-12-20T09:30:00.000Z',
    },
  ];

  const atts: AttendanceRecord[] = [
    {
      registrationId: 'reg1',
      status: 'present',
      method: 'manual',
      phoneAvailable: true,
      fallbackReason: null,
      checkedInAt: '2026-12-20T09:00:00.000Z',
      checkedInBy: 'admin1',
      updatedAt: '2026-12-20T09:00:00.000Z',
    },
    {
      registrationId: 'reg2',
      status: 'present',
      method: 'qr',
      phoneAvailable: null,
      fallbackReason: null,
      checkedInAt: '2026-12-20T09:15:00.000Z',
      checkedInBy: 'admin1',
      updatedAt: '2026-12-20T09:15:00.000Z',
    },
    {
      registrationId: 'reg3',
      status: 'reversed',
      method: 'manual',
      phoneAvailable: false,
      fallbackReason: 'Mistaken scan',
      checkedInAt: '2026-12-20T09:40:00.000Z',
      checkedInBy: 'admin1',
      updatedAt: '2026-12-20T09:45:00.000Z',
    },
  ];

  const metrics = computeConferenceAnalytics(regs, atts, APPROVED_UNITS);
  assert.equal(metrics.summary.totalRegistrations, 3);
  assert.equal(metrics.summary.totalPresent, 2);
  assert.equal(metrics.summary.notCheckedIn, 1);
  assert.equal(metrics.summary.onlineRegistrations, 2);
  assert.equal(metrics.summary.walkInRegistrations, 1);
  assert.equal(metrics.summary.walkInAttendance, 1);
  assert.equal(metrics.summary.qrCheckIns, 1);
  assert.equal(metrics.summary.manualCheckIns, 1);
  assert.equal(metrics.summary.class8to10WithPhones, 1);
  assert.equal(metrics.summary.class8to10WithoutPhones, 0);
  assert.equal(metrics.summary.attendanceRate, 66.7);
});
