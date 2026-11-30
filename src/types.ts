export type LanguageCode = 'en' | 'hi' | 'as';

export type PageView =
  | 'home'
  | 'about'
  | 'courses'
  | 'admissions'
  | 'notifications'
  | 'gallery'
  | 'franchise'
  | 'contact'
  | 'verify'
  | 'portal';

export type UserRole =
  | 'super_admin'
  | 'admin'
  | 'exam_controller'
  | 'office_manager'
  | 'admission_officer'
  | 'accountant'
  | 'district_coordinator'
  | 'franchise'
  | 'staff'
  | 'student';

export const ALL_USER_ROLES: Array<{ value: UserRole; label: string }> = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'exam_controller', label: 'Examination Controller' },
  { value: 'office_manager', label: 'Office Manager' },
  { value: 'admission_officer', label: 'Admission Officer' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'district_coordinator', label: 'District Coordinator' },
  { value: 'franchise', label: 'Franchise Owner' },
  { value: 'staff', label: 'Staff Member' },
  { value: 'student', label: 'Student' },
];

export type PermissionAction =
  | 'view'
  | 'add'
  | 'edit'
  | 'approve'
  | 'reject'
  | 'download'
  | 'print'
  | 'export'
  | 'delete'
  | 'manage_users';

export type PermissionMatrix = Record<string, string[]>;

export const PERMISSION_MODULES = [
  'students',
  'admissions',
  'franchises',
  'courses',
  'exams',
  'admit_cards',
  'marksheets',
  'certificates',
  'migrations',
  'fees',
  'payments',
  'refunds',
  'staff',
  'attendance',
  'id_cards',
  'notices',
  'gallery',
  'cms',
  'branding',
  'templates',
  'districts',
  'enquiries',
  'tickets',
  'users',
  'reports',
  'backups',
  'security',
] as const;

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'add',
  'edit',
  'approve',
  'reject',
  'download',
  'print',
  'export',
  'delete',
  'manage_users',
];

const ALL_ACTS = [...PERMISSION_ACTIONS];

export const DEFAULT_ROLE_PERMISSION_MATRIX: Record<string, PermissionMatrix> = {
  super_admin: Object.fromEntries(PERMISSION_MODULES.map((m) => [m, ALL_ACTS])),
  admin: {
    students: ['view', 'add', 'edit', 'approve', 'download', 'print', 'export'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject', 'export'],
    franchises: ['view', 'add', 'edit', 'approve', 'reject', 'export'],
    courses: ['view', 'add', 'edit', 'delete'],
    exams: ['view', 'add', 'edit', 'approve'],
    admit_cards: ['view', 'approve', 'download', 'print'],
    marksheets: ['view', 'add', 'edit', 'approve', 'download', 'print'],
    certificates: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    migrations: ['view', 'edit', 'approve', 'reject', 'download', 'print'],
    fees: ['view', 'add', 'edit', 'export'],
    payments: ['view', 'add', 'edit', 'export'],
    refunds: ['view', 'approve', 'reject'],
    staff: ['view', 'add', 'edit', 'approve'],
    attendance: ['view', 'add', 'edit'],
    id_cards: ['view', 'print', 'download'],
    notices: ['view', 'add', 'edit', 'delete'],
    gallery: ['view', 'add', 'delete'],
    cms: ['view', 'edit'],
    branding: ['view', 'edit'],
    templates: ['view', 'edit'],
    districts: ['view', 'add', 'edit'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    users: ['view', 'add', 'edit', 'manage_users'],
    reports: ['view', 'export'],
    backups: ['view', 'add'],
    security: ['view', 'edit'],
  },
  exam_controller: {
    students: ['view', 'download'],
    exams: ['view', 'add', 'edit', 'approve'],
    admit_cards: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    marksheets: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print', 'export'],
    certificates: ['view', 'add', 'edit', 'approve', 'reject', 'download', 'print'],
    migrations: ['view', 'edit', 'approve', 'reject', 'download', 'print'],
    templates: ['view', 'edit'],
    notices: ['view', 'add'],
    reports: ['view', 'export'],
  },
  office_manager: {
    students: ['view', 'add', 'edit', 'download', 'print'],
    admissions: ['view', 'add', 'edit'],
    staff: ['view', 'edit', 'approve'],
    attendance: ['view', 'add', 'edit'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    notices: ['view', 'add', 'edit', 'delete'],
    gallery: ['view', 'add', 'delete'],
    reports: ['view', 'export'],
  },
  admission_officer: {
    students: ['view', 'add', 'download'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'add', 'edit'],
    notices: ['view'],
    reports: ['view', 'export'],
  },
  accountant: {
    students: ['view'],
    fees: ['view', 'add', 'edit', 'export'],
    payments: ['view', 'add', 'edit', 'approve', 'download', 'print', 'export'],
    refunds: ['view', 'add', 'edit', 'approve', 'reject'],
    franchises: ['view', 'edit'],
    migrations: ['view', 'edit'],
    reports: ['view', 'export'],
  },
  district_coordinator: {
    students: ['view', 'add', 'edit', 'download', 'print'],
    admissions: ['view', 'add', 'edit', 'approve', 'reject'],
    franchises: ['view', 'approve', 'reject'],
    fees: ['view'],
    payments: ['view'],
    id_cards: ['view', 'download', 'print'],
    enquiries: ['view', 'edit'],
    tickets: ['view', 'edit'],
    notices: ['view', 'add'],
    staff: ['view'],
    reports: ['view', 'export'],
  },
  franchise: {
    students: ['view', 'add', 'download', 'print'],
    admissions: ['view', 'add'],
    attendance: ['view', 'add'],
    fees: ['view', 'add'],
    payments: ['view', 'add', 'download', 'print'],
    id_cards: ['view', 'download', 'print'],
    admit_cards: ['view', 'download'],
    marksheets: ['view', 'download'],
    certificates: ['view', 'add'],
    notices: ['view'],
    tickets: ['view', 'add'],
    reports: ['view', 'export'],
  },
  staff: {
    students: ['view'],
    admissions: ['view', 'edit'],
    attendance: ['view', 'add', 'edit'],
    notices: ['view', 'add'],
    tickets: ['view', 'edit'],
    staff: ['view', 'add'],
  },
  student: {
    students: ['view'],
    fees: ['view', 'add'],
    payments: ['view', 'download'],
    admit_cards: ['view', 'download'],
    marksheets: ['view', 'download'],
    certificates: ['view', 'download'],
    migrations: ['view', 'add', 'download'],
    id_cards: ['view', 'download'],
    tickets: ['view', 'add'],
    notices: ['view'],
  },
};

export interface UserProfile {
  id: number;
  uid: string;
  userCode?: string;
  username?: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole | string;
  department?: string;
  designation?: string;
  assignedResponsibilities?: string;
  districtId?: number | null;
  franchiseId?: number | null;
  status?: string;
  mustChangePassword?: boolean;
  twoFactorEnabled?: boolean;
  customPermissions?: string[];
  permissionMatrix?: PermissionMatrix;
  lastLoginAt?: string | null;
  lastLoginIp?: string;
  lockedUntil?: string | null;
  isSample?: boolean;
}

export function frontendHasModuleAction(
  user: UserProfile | null | undefined,
  moduleName: string,
  action: PermissionAction = 'view'
): boolean {
  if (!user) return false;
  const role = user.role === 'state_admin' ? 'admin' : user.role;
  if (role === 'super_admin') return true;
  const customModule = user.permissionMatrix?.[moduleName];
  if (Array.isArray(customModule)) {
    return customModule.includes(action) || customModule.includes('*');
  }
  const roleDefault = DEFAULT_ROLE_PERMISSION_MATRIX[role]?.[moduleName];
  if (Array.isArray(roleDefault) && roleDefault.includes(action)) return true;
  if (Array.isArray(user.customPermissions) && user.customPermissions.includes(moduleName)) {
    return action === 'view' || action === 'edit' || action === 'add';
  }
  return false;
}

export interface StaffLeaveRequestItem {
  id: number;
  userId: number;
  staffCode: string;
  staffName: string;
  leaveType: string;
  fromDate: string;
  toDate: string;
  reason: string;
  status: string;
  reviewedBy: string;
  reviewNote: string;
  createdAt: string;
}

export interface StaffWorkReportItem {
  id: number;
  userId: number;
  staffCode: string;
  staffName: string;
  department: string;
  reportDate: string;
  title: string;
  summary: string;
  tasksCompleted: number;
  status: string;
  reviewedBy: string;
  createdAt: string;
}

export interface RefundRequestItem {
  id: number;
  refundNo: string;
  paymentId: number;
  studentId: number;
  studentName: string;
  receiptNo: string;
  amountInr: number;
  reason: string;
  status: string;
  requestedBy: string;
  processedBy: string;
  createdAt: string;
}

export interface AdmissionFollowUpItem {
  id: number;
  applicationId: number | null;
  enquiryId: number | null;
  officerName: string;
  applicantName: string;
  contactPhone: string;
  followUpDate: string;
  notes: string;
  outcome: string;
  createdAt: string;
}

export interface AccountReportData {
  summary: {
    totalAccounts: number;
    activeAccounts: number;
    suspendedOrInactive: number;
    lockedAccountsCount: number;
    mustChangePasswordCount: number;
    twoFactorEnabledCount: number;
  };
  roleBreakdown: Record<string, { total: number; active: number; suspended: number; inactive: number }>;
  districtBreakdown: Array<{
    districtId: number;
    districtName: string;
    totalUsers: number;
    students: number;
    franchises: number;
    staff: number;
  }>;
  lockedUsers: Array<{
    id: number;
    userCode: string;
    username: string;
    fullName: string;
    email: string;
    role: string;
    lockedUntil: string;
  }>;
  passwordResetHistory: Array<{
    id: number;
    targetEmail: string;
    targetUserCode: string;
    resetType: string;
    performedBy: string;
    notes: string;
    createdAt: string;
  }>;
  loginHistory: Array<{
    id: number;
    email: string;
    ipAddress: string;
    success: boolean;
    suspicious: boolean;
    reason: string;
    createdAt: string;
  }>;
}

export interface DistrictItem {
  id: number;
  code: string;
  name: string;
  state: string;
  isHeadOffice: boolean;
  coordinatorName: string;
  coordinatorEmail: string;
  coordinatorPhone: string;
  address: string;
  lat: number;
  lng: number;
  status: string;
}

export interface CourseItem {
  id: number;
  slug: string;
  courseCode?: string;
  title: string;
  category: string;
  description: string;
  eligibility: string;
  duration: string;
  feesInr: number;
  mode: string;
  admissionRequirements: string;
  syllabus: string[];
  careerOpportunities: string[];
  authorizedBy: string;
  featured: boolean;
}

export interface NotificationItem {
  id: number;
  title: string;
  category: string;
  summary: string;
  content: string;
  isPinned: boolean;
  publishedBy: string;
  publishedAt: string;
}

export interface GalleryItem {
  id: number;
  title: string;
  category: string;
  mediaType: string;
  mediaUrl: string;
  caption: string;
  eventDate: string;
}

export interface BlogPostItem {
  id: number;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  content: string;
  authorName: string;
  publishedAt: string;
}

export interface TestimonialItem {
  id: number;
  studentName: string;
  courseTitle: string;
  districtName: string;
  quote: string;
  rating: number;
  isActive: boolean;
}

export interface FranchiseCentre {
  id: number;
  centerCode: string;
  organizationName: string;
  applicantName: string;
  mobile: string;
  email: string;
  address: string;
  districtId: number | null;
  districtName: string;
  state: string;
  lat: number;
  lng: number;
  status: string;
  commissionRate?: number;
  proposedLocation?: string;
  infrastructureDetails?: string;
  experienceYears?: number;
  isSample?: boolean;
}

export interface BrandingAssetItem {
  id: number;
  slot: string;
  label: string;
  mimeType: string;
  dataUri: string;
  updatedBy: string;
  updatedAt?: string;
}

export interface DocumentTemplateItem {
  id: number;
  templateType: string;
  title: string;
  paperSize: string;
  orientation: string;
  accentColor: string;
  borderColor: string;
  fontFamily: string;
  headerText: string;
  footerText: string;
  signatoryTitle: string;
  showQr: boolean;
  showSeal: boolean;
  showSignature: boolean;
}

export interface SubjectMarkItem {
  name: string;
  maxMarks: number;
  passingMarks: number;
  obtainedMarks: number;
}

export interface MigrationCertificateItem {
  id: number;
  migrationNo: string;
  verificationHash: string;
  studentId: number;
  studentName: string;
  fatherName: string;
  studentCode: string;
  registrationNo: string;
  courseTitle: string;
  academicSession: string;
  lastExamDetails: string;
  legalMode: string;
  feeCleared: boolean;
  documentVerified: boolean;
  status: string;
  issueDate: string;
  authorizedBy: string;
  remarks: string;
  isSample?: boolean;
}

export interface WhatsAppConfigData {
  enabled: boolean;
  phoneNumber: string;
  welcomeTitle: string;
  welcomeMessage: string;
  popupDelaySeconds: number;
  workingHoursText: string;
  admissionMessage: string;
  courseMessage: string;
  franchiseMessage: string;
  supportMessage: string;
}

export interface SecurityPolicyData {
  inactivityTimeoutMinutes: number;
  warningBeforeSeconds: number;
  maxFailedLoginAttempts: number;
  lockoutDurationMinutes: number;
  enforceAdmin2FA: boolean;
  idFormatPattern: string;
  academicSession: string;
}

export interface CmsContentData {
  heroEyebrow?: string;
  heroTitle?: string;
  heroSubtitle?: string;
  aboutSummary?: string;
  visionText?: string;
  missionText?: string;
  directorName?: string;
  directorTitle?: string;
  directorMessage?: string;
  admissionNote?: string;
  footerTagline?: string;
  facebookUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
  menuOrder?: string[];
}

export interface ThemeConfigData {
  primaryNavy?: string;
  accentBlue?: string;
  headingFont?: string;
  bodyFont?: string;
}

export interface SeoConfigData {
  metaTitle?: string;
  metaDescription?: string;
  keywords?: string;
}

export interface LegalPagesData {
  privacyPolicy?: string;
  termsOfService?: string;
}

export interface SiteSettingsData {
  name?: string;
  tagline?: string;
  headOfficeAddress?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  workingHours?: string;
  announcementText?: string;
  complianceNotice?: string;
}

export const COURSE_CATEGORIES = [
  'All',
  'School Education',
  'Higher Secondary Education',
  'College Education',
  'University-Level Programs',
  'Computer Courses',
  'Professional Courses',
  'Skill Development',
  'Vocational Training',
  'Competitive Examination Preparation',
  'Teacher Training',
  'Distance Education Guidance',
] as const;

export const NOTIFICATION_CATEGORIES = [
  'All',
  'Admission',
  'Examination',
  'Result',
  'Announcement',
  'Holiday',
  'Scholarship',
  'Job',
  'Event',
] as const;

export const CERTIFICATE_DOCUMENT_TYPES = [
  'Course Completion Certificate',
  'Training Certificate',
  'Participation Certificate',
  'Achievement Certificate',
  'Internship Certificate',
  'Experience Certificate',
  'Migration Certificate',
  'Provisional Certificate',
  'Academic Marksheet',
  'Student Identity Card',
  'Admit Card',
  'Registration Certificate',
] as const;
