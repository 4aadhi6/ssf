export const EVENT_INFO = {
  organizer: 'SSF Mannancherry',
  officialTitleMl: 'വിദ്യാർത്ഥി സമ്മേളനം',
  officialTitleEn: 'Student Conference',
  eventDateISO: '2026-12-20',
  eventDateDisplay: 'Sunday, 20 December 2026',
  startTimeDisplay: '2:00 PM IST',
  venue: 'SNDP Hall, Chiyamveli',
  contactPhone: '8089920551',
  timezone: 'Asia/Kolkata',
  defaultDescription:
    'Join students across all 20 SSF Mannancherry units for an inspiring afternoon of learning, mentorship, and community dialogue at SNDP Hall, Chiyamveli.',
} as const;

export type CategoryId = 'CAT-01' | 'CAT-02' | 'CAT-03' | 'CAT-04' | 'CAT-05';

export interface CategoryDef {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  qrEligible: boolean;
  askPhoneAtCheckin: boolean;
  institutionLabel: string;
  displayOrder: number;
}

export const CATEGORIES: CategoryDef[] = [
  {
    id: 'CAT-01',
    name: 'Classes 1–4',
    shortName: 'Classes 1–4',
    description: 'Lower primary students from Class 1 to Class 4',
    qrEligible: false,
    askPhoneAtCheckin: false,
    institutionLabel: 'School Name',
    displayOrder: 1,
  },
  {
    id: 'CAT-02',
    name: 'Classes 5–7',
    shortName: 'Classes 5–7',
    description: 'Upper primary students from Class 5 to Class 7',
    qrEligible: false,
    askPhoneAtCheckin: false,
    institutionLabel: 'School Name',
    displayOrder: 2,
  },
  {
    id: 'CAT-03',
    name: 'Classes 8–10',
    shortName: 'Classes 8–10',
    description: 'High school students from Class 8 to Class 10',
    qrEligible: false,
    askPhoneAtCheckin: true,
    institutionLabel: 'School Name',
    displayOrder: 3,
  },
  {
    id: 'CAT-04',
    name: 'Plus One & Plus Two',
    shortName: 'Plus One & Two',
    description: 'Higher secondary students (Class 11 & Class 12) with QR pass',
    qrEligible: true,
    askPhoneAtCheckin: false,
    institutionLabel: 'School / Institution Name',
    displayOrder: 4,
  },
  {
    id: 'CAT-05',
    name: 'Degree',
    shortName: 'Degree',
    description: 'Undergraduate & college students with QR pass',
    qrEligible: true,
    askPhoneAtCheckin: false,
    institutionLabel: 'College / Institution Name',
    displayOrder: 5,
  },
];

export interface ClassOptionDef {
  id: string;
  categoryId: Exclude<CategoryId, 'CAT-05'>;
  label: string;
  displayOrder: number;
}

export const CLASS_OPTIONS: ClassOptionDef[] = [
  { id: 'cls-1', categoryId: 'CAT-01', label: 'Class 1', displayOrder: 1 },
  { id: 'cls-2', categoryId: 'CAT-01', label: 'Class 2', displayOrder: 2 },
  { id: 'cls-3', categoryId: 'CAT-01', label: 'Class 3', displayOrder: 3 },
  { id: 'cls-4', categoryId: 'CAT-01', label: 'Class 4', displayOrder: 4 },
  { id: 'cls-5', categoryId: 'CAT-02', label: 'Class 5', displayOrder: 5 },
  { id: 'cls-6', categoryId: 'CAT-02', label: 'Class 6', displayOrder: 6 },
  { id: 'cls-7', categoryId: 'CAT-02', label: 'Class 7', displayOrder: 7 },
  { id: 'cls-8', categoryId: 'CAT-03', label: 'Class 8', displayOrder: 8 },
  { id: 'cls-9', categoryId: 'CAT-03', label: 'Class 9', displayOrder: 9 },
  { id: 'cls-10', categoryId: 'CAT-03', label: 'Class 10', displayOrder: 10 },
  { id: 'cls-11', categoryId: 'CAT-04', label: 'Plus One (Class 11)', displayOrder: 11 },
  { id: 'cls-12', categoryId: 'CAT-04', label: 'Plus Two (Class 12)', displayOrder: 12 },
];

export interface UnitDef {
  id: string;
  name: string;
  isActive: boolean;
}

export const APPROVED_UNITS: UnitDef[] = [
  { id: 'unit-adivaram', name: 'Adivaram', isActive: true },
  { id: 'unit-ambalakkadav', name: 'Ambalakkadav', isActive: true },
  { id: 'unit-ambanakulangara', name: 'Ambanakulangara', isActive: true },
  { id: 'unit-chiyamveli', name: 'Chiyamveli', isActive: true },
  { id: 'unit-darul-huda', name: 'Darul Huda', isActive: true },
  { id: 'unit-komalapuram', name: 'Komalapuram', isActive: true },
  { id: 'unit-kunnapally', name: 'Kunnapally', isActive: true },
  { id: 'unit-kuppezham', name: 'Kuppezham', isActive: true },
  { id: 'unit-mannancherry-north', name: 'Mannancherry North', isActive: true },
  { id: 'unit-mannancherry-south', name: 'Mannancherry South', isActive: true },
  { id: 'unit-muhamma', name: 'Muhamma', isActive: true },
  { id: 'unit-muryamveli', name: 'Muryamveli', isActive: true },
  { id: 'unit-nethaji', name: 'Nethaji', isActive: true },
  { id: 'unit-north-aryad', name: 'North Aryad', isActive: true },
  { id: 'unit-padinjare-palli', name: 'Padinjare Palli', isActive: true },
  { id: 'unit-pappaly', name: 'Pappaly', isActive: true },
  { id: 'unit-ponnad', name: 'Ponnad', isActive: true },
  { id: 'unit-south-aryad', name: 'South Aryad', isActive: true },
  { id: 'unit-thafreejiyya', name: 'Thafreejiyya', isActive: true },
  { id: 'unit-thayyilveli', name: 'Thayyilveli', isActive: true },
];

export const FALLBACK_REASONS = [
  'Lost QR code',
  'Phone unavailable or battery dead',
  'QR image damaged or unreadable',
  'Walk-in at registration desk',
  'Verified identity override',
] as const;

export const SUPER_ADMIN_EMAIL = 'Adilalameen1234@gmail.com';
