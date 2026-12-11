import {
  CATEGORIES,
  CLASS_OPTIONS,
  type CategoryId,
  type UnitDef,
} from './constants';
import type {
  AttendanceRecord,
  RegistrationRecord,
  RegistrationSource,
} from './validation';

export interface AnalyticsFilters {
  categoryId?: string;
  unitId?: string;
  source?: RegistrationSource | 'all';
}

export interface BreakdownRow {
  id: string;
  label: string;
  registrations: number;
  present: number;
  notCheckedIn: number;
  attendanceRate: number | null;
}

export interface DegreeCourseRow {
  course: string;
  registrations: number;
  present: number;
}

export interface ConferenceAnalytics {
  filters: AnalyticsFilters;
  generatedAt: string;
  summary: {
    totalRegistrations: number;
    onlineRegistrations: number;
    walkInRegistrations: number;
    walkInAttendance: number;
    onlineAttendance: number;
    totalPresent: number;
    notCheckedIn: number;
    attendanceRate: number | null;
    qrEligibleRegistrations: number;
    qrCheckIns: number;
    manualCheckIns: number;
    class8to10Present: number;
    class8to10WithPhones: number;
    class8to10WithoutPhones: number;
  };
  byCategory: BreakdownRow[];
  byUnit: BreakdownRow[];
  byClass: BreakdownRow[];
  degreeCourses: DegreeCourseRow[];
}

function calcRate(present: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((present / total) * 1000) / 10;
}

export function computeConferenceAnalytics(
  registrations: RegistrationRecord[],
  attendanceRecords: AttendanceRecord[],
  units: UnitDef[],
  filters: AnalyticsFilters = {}
): ConferenceAnalytics {
  const attendanceMap = new Map<string, AttendanceRecord>();
  for (const att of attendanceRecords) {
    attendanceMap.set(att.registrationId, att);
  }

  const filtered = registrations.filter((reg) => {
    if (filters.categoryId && filters.categoryId !== 'all' && reg.categoryId !== filters.categoryId) {
      return false;
    }
    if (filters.unitId && filters.unitId !== 'all' && reg.unitId !== filters.unitId) {
      return false;
    }
    if (filters.source && filters.source !== 'all' && reg.registrationSource !== filters.source) {
      return false;
    }
    return true;
  });

  let onlineRegistrations = 0;
  let walkInRegistrations = 0;
  let walkInAttendance = 0;
  let onlineAttendance = 0;
  let totalPresent = 0;
  let qrEligibleRegistrations = 0;
  let qrCheckIns = 0;
  let manualCheckIns = 0;
  let class8to10Present = 0;
  let class8to10WithPhones = 0;
  let class8to10WithoutPhones = 0;

  const categoryBuckets = new Map<CategoryId, { reg: number; present: number }>();
  for (const cat of CATEGORIES) {
    categoryBuckets.set(cat.id, { reg: 0, present: 0 });
  }

  const unitBuckets = new Map<string, { reg: number; present: number }>();
  for (const u of units) {
    unitBuckets.set(u.id, { reg: 0, present: 0 });
  }

  const classBuckets = new Map<string, { reg: number; present: number }>();
  for (const cls of CLASS_OPTIONS) {
    classBuckets.set(cls.id, { reg: 0, present: 0 });
  }

  const degreeMap = new Map<string, { label: string; reg: number; present: number }>();

  for (const reg of filtered) {
    const att = attendanceMap.get(reg.id);
    const isPresent = att?.status === 'present';

    if (reg.registrationSource === 'online') {
      onlineRegistrations += 1;
      if (isPresent) onlineAttendance += 1;
    } else {
      walkInRegistrations += 1;
      if (isPresent) walkInAttendance += 1;
    }

    if (reg.categoryId === 'CAT-04' || reg.categoryId === 'CAT-05') {
      qrEligibleRegistrations += 1;
    }

    if (isPresent && att) {
      totalPresent += 1;
      if (att.method === 'qr') {
        qrCheckIns += 1;
      } else {
        manualCheckIns += 1;
      }

      if (reg.categoryId === 'CAT-03') {
        class8to10Present += 1;
        if (att.phoneAvailable === true) {
          class8to10WithPhones += 1;
        } else if (att.phoneAvailable === false) {
          class8to10WithoutPhones += 1;
        }
      }
    }

    const catStat = categoryBuckets.get(reg.categoryId);
    if (catStat) {
      catStat.reg += 1;
      if (isPresent) catStat.present += 1;
    }

    const unitStat = unitBuckets.get(reg.unitId);
    if (unitStat) {
      unitStat.reg += 1;
      if (isPresent) unitStat.present += 1;
    }

    if (reg.classOptionId) {
      const clsStat = classBuckets.get(reg.classOptionId);
      if (clsStat) {
        clsStat.reg += 1;
        if (isPresent) clsStat.present += 1;
      }
    }

    if (reg.categoryId === 'CAT-05' && reg.degreeCourse) {
      const normalizedKey = reg.degreeCourse.trim().toLowerCase();
      const existingCourse = degreeMap.get(normalizedKey) ?? {
        label: reg.degreeCourse.trim(),
        reg: 0,
        present: 0,
      };
      existingCourse.reg += 1;
      if (isPresent) existingCourse.present += 1;
      degreeMap.set(normalizedKey, existingCourse);
    }
  }

  const totalRegistrations = filtered.length;
  const notCheckedIn = totalRegistrations - totalPresent;

  const byCategory: BreakdownRow[] = CATEGORIES.map((cat) => {
    const stat = categoryBuckets.get(cat.id) ?? { reg: 0, present: 0 };
    return {
      id: cat.id,
      label: cat.name,
      registrations: stat.reg,
      present: stat.present,
      notCheckedIn: stat.reg - stat.present,
      attendanceRate: calcRate(stat.present, stat.reg),
    };
  });

  const sortedUnits = [...units].sort((a, b) => a.name.localeCompare(b.name));
  const byUnit: BreakdownRow[] = sortedUnits.map((u) => {
    const stat = unitBuckets.get(u.id) ?? { reg: 0, present: 0 };
    return {
      id: u.id,
      label: u.name,
      registrations: stat.reg,
      present: stat.present,
      notCheckedIn: stat.reg - stat.present,
      attendanceRate: calcRate(stat.present, stat.reg),
    };
  });

  const byClass: BreakdownRow[] = CLASS_OPTIONS.map((cls) => {
    const stat = classBuckets.get(cls.id) ?? { reg: 0, present: 0 };
    return {
      id: cls.id,
      label: cls.label,
      registrations: stat.reg,
      present: stat.present,
      notCheckedIn: stat.reg - stat.present,
      attendanceRate: calcRate(stat.present, stat.reg),
    };
  });

  const degreeCourses: DegreeCourseRow[] = Array.from(degreeMap.values())
    .map((entry) => ({
      course: entry.label,
      registrations: entry.reg,
      present: entry.present,
    }))
    .sort((a, b) => b.registrations - a.registrations || a.course.localeCompare(b.course));

  return {
    filters,
    generatedAt: new Date().toISOString(),
    summary: {
      totalRegistrations,
      onlineRegistrations,
      walkInRegistrations,
      walkInAttendance,
      onlineAttendance,
      totalPresent,
      notCheckedIn,
      attendanceRate: calcRate(totalPresent, totalRegistrations),
      qrEligibleRegistrations,
      qrCheckIns,
      manualCheckIns,
      class8to10Present,
      class8to10WithPhones,
      class8to10WithoutPhones,
    },
    byCategory,
    byUnit,
    byClass,
    degreeCourses,
  };
}
