import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Districts & Multi-District Network
export const districts = pgTable('districts', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  state: text('state').notNull().default('Assam'),
  isHeadOffice: boolean('is_head_office').notNull().default(false),
  coordinatorName: text('coordinator_name').notNull(),
  coordinatorEmail: text('coordinator_email').notNull(),
  coordinatorPhone: text('coordinator_phone').notNull(),
  address: text('address').notNull(),
  lat: doublePrecision('lat').notNull(),
  lng: doublePrecision('lng').notNull(),
  status: text('status').notNull().default('active'), // active | upcoming
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 2. Users & Role-Based Access (10 Granular Roles + Lockout & Argon2id Security Tracking)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  userCode: text('user_code').notNull().default(''),
  username: text('username').notNull().default(''),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull().default(''),
  role: text('role').notNull().default('student'),
  // super_admin | admin | franchise | student | exam_controller | office_manager | admission_officer | accountant | district_coordinator | staff
  department: text('department').notNull().default('General'),
  designation: text('designation').notNull().default(''),
  assignedResponsibilities: text('assigned_responsibilities').notNull().default(''),
  districtId: integer('district_id').references(() => districts.id),
  franchiseId: integer('franchise_id'),
  passwordHash: text('password_hash'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  tempPasswordExpiresAt: timestamp('temp_password_expires_at'),
  passwordChangedAt: timestamp('password_changed_at'),
  passwordHistory: jsonb('password_history').$type<string[]>().notNull().default([]),
  twoFactorEnabled: boolean('two_factor_enabled').notNull().default(false),
  recoveryCodesHash: jsonb('recovery_codes_hash').$type<string[]>().notNull().default([]),
  failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until'),
  lastLoginAt: timestamp('last_login_at'),
  lastLoginIp: text('last_login_ip').notNull().default(''),
  customPermissions: jsonb('custom_permissions').$type<string[]>().notNull().default([]),
  permissionMatrix: jsonb('permission_matrix').$type<Record<string, string[]>>().notNull().default({}),
  status: text('status').notNull().default('active'), // active | inactive | suspended | pending
  createdBy: text('created_by').notNull().default('system'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 3. Courses (11 Categories)
export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  courseCode: text('course_code').notNull().default('SPI-GEN'),
  title: text('title').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  eligibility: text('eligibility').notNull(),
  duration: text('duration').notNull(),
  feesInr: integer('fees_inr').notNull(),
  mode: text('mode').notNull().default('Hybrid'), // Offline | Online | Hybrid
  admissionRequirements: text('admission_requirements').notNull(),
  syllabus: jsonb('syllabus').$type<string[]>().notNull(),
  careerOpportunities: jsonb('career_opportunities').$type<string[]>().notNull(),
  authorizedBy: text('authorized_by').notNull(),
  featured: boolean('featured').notNull().default(false),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 4. Franchise Partners & Centres
export const franchises = pgTable('franchises', {
  id: serial('id').primaryKey(),
  centerCode: text('center_code').notNull().unique(),
  franchiseCodeId: text('franchise_code_id').notNull().default(''),
  ownerUserId: integer('owner_user_id'),
  applicantName: text('applicant_name').notNull(),
  organizationName: text('organization_name').notNull(),
  mobile: text('mobile').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  districtId: integer('district_id').references(() => districts.id),
  districtName: text('district_name').notNull(),
  state: text('state').notNull().default('Assam'),
  proposedLocation: text('proposed_location').notNull(),
  infrastructureDetails: text('infrastructure_details').notNull(),
  experienceYears: integer('experience_years').notNull().default(1),
  documentName: text('document_name').notNull().default(''),
  documentData: text('document_data').notNull().default(''),
  commissionRate: integer('commission_rate').notNull().default(20),
  lat: doublePrecision('lat').notNull().default(26.0207),
  lng: doublePrecision('lng').notNull().default(89.9743),
  status: text('status').notNull().default('pending'), // pending | approved | rejected | suspended
  approvedAt: timestamp('approved_at'),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 5. Online Admission Applications
export const applications = pgTable('applications', {
  id: serial('id').primaryKey(),
  applicationId: text('application_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  districtId: integer('district_id').references(() => districts.id),
  franchiseId: integer('franchise_id').references(() => franchises.id),
  fullName: text('full_name').notNull(),
  fatherName: text('father_name').notNull(),
  motherName: text('mother_name').notNull(),
  dob: text('dob').notNull(),
  gender: text('gender').notNull(),
  mobile: text('mobile').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  state: text('state').notNull().default('Assam'),
  districtName: text('district_name').notNull(),
  pinCode: text('pin_code').notNull(),
  qualification: text('qualification').notNull(),
  photoData: text('photo_data').notNull().default(''),
  signatureData: text('signature_data').notNull().default(''),
  documentName: text('document_name').notNull().default(''),
  documentData: text('document_data').notNull().default(''),
  status: text('status').notNull().default('submitted'), // submitted | under_review | document_verified | approved | rejected
  remarks: text('remarks').notNull().default('Application received and queued for document verification.'),
  isSample: boolean('is_sample').notNull().default(false),
  isDeleted: boolean('is_deleted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Enrolled Students & Automatic Student ID Metadata
export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  enrollmentNo: text('enrollment_no').notNull().unique(), // e.g., SPI/DHB/2026/00001
  registrationNo: text('registration_no').notNull().default(''),
  admissionNo: text('admission_no').notNull().default(''),
  rollNumber: text('roll_number').notNull().default(''),
  courseCode: text('course_code').notNull().default('SPI-GEN'),
  academicSession: text('academic_session').notNull().default('2026-27'),
  centreCode: text('centre_code').notNull().default('DHB-HQ'),
  fatherName: text('father_name').notNull().default('Guardian'),
  motherName: text('mother_name').notNull().default(''),
  dob: text('dob').notNull().default(''),
  gender: text('gender').notNull().default(''),
  address: text('address').notNull().default(''),
  districtName: text('district_name').notNull().default('Dhubri'),
  state: text('state').notNull().default('Assam'),
  pinCode: text('pin_code').notNull().default(''),
  mobile: text('mobile').notNull().default(''),
  email: text('email').notNull().default(''),
  qualification: text('qualification').notNull().default(''),
  photoData: text('photo_data').notNull().default(''),
  signatureData: text('signature_data').notNull().default(''),
  idGenerationCount: integer('id_generation_count').notNull().default(1),
  userId: integer('user_id').references(() => users.id).notNull(),
  applicationId: integer('application_id').references(() => applications.id),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  districtId: integer('district_id').references(() => districts.id),
  franchiseId: integer('franchise_id').references(() => franchises.id),
  batchName: text('batch_name').notNull().default('2026-27 Morning Batch'),
  admissionDate: text('admission_date').notNull(),
  attendancePercent: integer('attendance_percent').notNull().default(88),
  feeTotal: integer('fee_total').notNull(),
  feePaid: integer('fee_paid').notNull().default(0),
  status: text('status').notNull().default('active'), // active | completed | suspended | cancelled
  idCardIssued: boolean('id_card_issued').notNull().default(true),
  admitCardIssued: boolean('admit_card_issued').notNull().default(true),
  isDeleted: boolean('is_deleted').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 7. Fee Payments & Commission Ledger
export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  receiptNo: text('receipt_no').notNull().unique(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  userId: integer('user_id').references(() => users.id).notNull(),
  districtId: integer('district_id').references(() => districts.id),
  franchiseId: integer('franchise_id').references(() => franchises.id),
  amountInr: integer('amount_inr').notNull(),
  paymentMode: text('payment_mode').notNull().default('Razorpay / UPI'),
  transactionRef: text('transaction_ref').notNull(),
  feeType: text('fee_type').notNull().default('Tuition Installment'),
  status: text('status').notNull().default('paid'), // paid | pending | failed
  commissionInr: integer('commission_inr').notNull().default(0),
  paidAt: timestamp('paid_at').defaultNow().notNull(),
});

// 8. Digital Notice Board & Notifications
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(), // Admission | Examination | Result | Announcement | Holiday | Scholarship | Job | Event
  summary: text('summary').notNull(),
  content: text('content').notNull(),
  districtId: integer('district_id').references(() => districts.id),
  isPinned: boolean('is_pinned').notNull().default(false),
  publishedBy: text('published_by').notNull().default('Academic Office, Dhubri'),
  publishedAt: text('published_at').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Gallery Items
export const galleryItems = pgTable('gallery_items', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(), // Campus | Events | Seminar | Student Activities | Certificate Distribution | Video
  mediaType: text('media_type').notNull().default('photo'), // photo | video
  mediaUrl: text('media_url').notNull(),
  caption: text('caption').notNull(),
  eventDate: text('event_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 10. Study Materials & Online Classes
export const studyMaterials = pgTable('study_materials', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  title: text('title').notNull(),
  materialType: text('material_type').notNull(), // PDF Notes | Recorded Lecture | Assignment | Live Class Link
  description: text('description').notNull(),
  resourceUrl: text('resource_url').notNull(),
  createdBy: text('created_by').notNull().default('Faculty'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 11. Assignments
export const assignments = pgTable('assignments', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  title: text('title').notNull(),
  submissionNotes: text('submission_notes').notNull(),
  fileName: text('file_name').notNull().default('assignment.pdf'),
  status: text('status').notNull().default('submitted'), // submitted | graded
  grade: text('grade').notNull().default('Pending'),
  feedback: text('feedback').notNull().default(''),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export interface SubjectMarkItem {
  name: string;
  maxMarks: number;
  passingMarks: number;
  obtainedMarks: number;
}

export interface ResultCorrectionEntry {
  version: number;
  editedBy: string;
  editedAt: string;
  previousTotal: number;
  newTotal: number;
  reason: string;
}

// 12. Examinations, Admit Cards & Marksheets
export const examsAndResults = pgTable('exams_and_results', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  examName: text('exam_name').notNull(),
  academicSession: text('academic_session').notNull().default('2026-27'),
  examDate: text('exam_date').notNull(),
  examTiming: text('exam_timing').notNull().default('10:00 AM – 01:00 PM IST'),
  examCenter: text('exam_center').notNull(),
  rollNumber: text('roll_number').notNull(),
  subjects: jsonb('subjects').$type<SubjectMarkItem[]>().notNull().default([]),
  maxMarks: integer('max_marks').notNull().default(100),
  passingMarks: integer('passing_marks').notNull().default(40),
  obtainedMarks: integer('obtained_marks').notNull().default(0),
  percentage: doublePrecision('percentage').notNull().default(0),
  grade: text('grade').notNull().default('Pending'),
  resultStatus: text('result_status').notNull().default('scheduled'), // scheduled | review_pending | approved | published | passed | failed
  admitApproved: boolean('admit_approved').notNull().default(true),
  resultApproved: boolean('result_approved').notNull().default(false),
  resultVersion: integer('result_version').notNull().default(1),
  correctionHistory: jsonb('correction_history').$type<ResultCorrectionEntry[]>().notNull().default([]),
  marksheetNo: text('marksheet_no').notNull().default(''),
  marksheetVerificationHash: text('marksheet_verification_hash').notNull().default(''),
  admitCardCode: text('admit_card_code').notNull(),
  issuedDate: text('issued_date').notNull().default(''),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 13. Verifiable Digital Certificates (All Authorized Document Types + QR Code)
export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  certificateNo: text('certificate_no').notNull().unique(),
  verificationHash: text('verification_hash').notNull().unique(),
  documentType: text('document_type').notNull().default('Course Completion Certificate'),
  studentId: integer('student_id').references(() => students.id).notNull(),
  courseId: integer('course_id').references(() => courses.id).notNull(),
  districtId: integer('district_id').references(() => districts.id),
  franchiseId: integer('franchise_id').references(() => franchises.id),
  studentName: text('student_name').notNull(),
  courseTitle: text('course_title').notNull(),
  grade: text('grade').notNull().default('A'),
  issueDate: text('issue_date').notNull(),
  authorizedSignatory: text('authorized_signatory').notNull().default('Director, Success Point Educational Institute'),
  legalAuthorityNote: text('legal_authority_note').notNull().default('Institutional Certificate issued by Success Point Educational Institute.'),
  reprintCount: integer('reprint_count').notNull().default(0),
  reprintHistory: jsonb('reprint_history').$type<Array<{ by: string; at: string }>>().notNull().default([]),
  correctionNotes: text('correction_notes').notNull().default(''),
  status: text('status').notNull().default('issued'), // issued | requested | revoked | cancelled
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 14. Migration Certificates & Referrals
export const migrationCertificates = pgTable('migration_certificates', {
  id: serial('id').primaryKey(),
  migrationNo: text('migration_no').notNull().unique(),
  verificationHash: text('verification_hash').notNull().unique(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  studentName: text('student_name').notNull(),
  fatherName: text('father_name').notNull(),
  studentCode: text('student_code').notNull(),
  registrationNo: text('registration_no').notNull(),
  courseTitle: text('course_title').notNull(),
  academicSession: text('academic_session').notNull().default('2026-27'),
  lastExamDetails: text('last_exam_details').notNull(),
  legalMode: text('legal_mode').notNull().default('direct_issue'), // direct_issue | awarding_body_referral
  feeCleared: boolean('fee_cleared').notNull().default(false),
  documentVerified: boolean('document_verified').notNull().default(false),
  status: text('status').notNull().default('pending'), // pending | verified | approved | issued | rejected | cancelled
  issueDate: text('issue_date').notNull().default(''),
  authorizedBy: text('authorized_by').notNull().default('Examination Controller, Success Point'),
  remarks: text('remarks').notNull().default(''),
  isSample: boolean('is_sample').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 15. Attendance Logs
export const attendanceLogs = pgTable('attendance_logs', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  date: text('date').notNull(),
  status: text('status').notNull(), // present | absent | late
  markedBy: text('marked_by').notNull(),
  remarks: text('remarks').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 16. Contact Enquiries
export const enquiries = pgTable('enquiries', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  mobile: text('mobile').notNull(),
  email: text('email').notNull().default(''),
  districtName: text('district_name').notNull().default('Dhubri'),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  source: text('source').notNull().default('contact_form'),
  status: text('status').notNull().default('new'), // new | in_progress | resolved
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 17. Support & Helpdesk Tickets
export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  ticketNo: text('ticket_no').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  role: text('role').notNull(),
  subject: text('subject').notNull(),
  category: text('category').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'), // open | in_progress | resolved
  adminReply: text('admin_reply').notNull().default(''),
  districtId: integer('district_id').references(() => districts.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 18. Staff Assigned Tasks
export const staffTasks = pgTable('staff_tasks', {
  id: serial('id').primaryKey(),
  assignedToUserId: integer('assigned_to_user_id').references(() => users.id).notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  priority: text('priority').notNull().default('normal'), // normal | high
  dueDate: text('due_date').notNull(),
  status: text('status').notNull().default('pending'), // pending | in_progress | completed
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 19. Educational Blog & News
export const blogPosts = pgTable('blog_posts', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  excerpt: text('excerpt').notNull(),
  content: text('content').notNull(),
  authorName: text('author_name').notNull(),
  publishedAt: text('published_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 20. Testimonials (Admin Managed)
export const testimonials = pgTable('testimonials', {
  id: serial('id').primaryKey(),
  studentName: text('student_name').notNull(),
  courseTitle: text('course_title').notNull(),
  districtName: text('district_name').notNull().default('Dhubri'),
  quote: text('quote').notNull(),
  rating: integer('rating').notNull().default(5),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 21. Newsletter Subscribers
export const newsletterSubscribers = pgTable('newsletter_subscribers', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  subscribedAt: timestamp('subscribed_at').defaultNow().notNull(),
});

// 22. Website Content & Settings (Admin CMS + Theme + WhatsApp + Security Timeout + SEO + Legal)
export const siteSettings = pgTable('site_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: jsonb('value').$type<Record<string, unknown>>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 23. CMS Content Version History & Restore
export const cmsContentVersions = pgTable('cms_content_versions', {
  id: serial('id').primaryKey(),
  sectionKey: text('section_key').notNull(),
  versionNo: integer('version_no').notNull(),
  data: jsonb('data').$type<Record<string, unknown>>().notNull(),
  summary: text('summary').notNull().default('Updated via Admin CMS'),
  publishedBy: text('published_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 24. Document Templates (ID Card, Admit Card, Marksheet, Migration, Certificate, Registration, Letter)
export const documentTemplates = pgTable('document_templates', {
  id: serial('id').primaryKey(),
  templateType: text('template_type').notNull().unique(),
  title: text('title').notNull(),
  paperSize: text('paper_size').notNull().default('A4'), // A4 | CR80
  orientation: text('orientation').notNull().default('portrait'), // portrait | landscape
  accentColor: text('accent_color').notNull().default('#1D4ED8'),
  borderColor: text('border_color').notNull().default('#0B1E3D'),
  fontFamily: text('font_family').notNull().default('helvetica'), // helvetica | times | courier
  headerText: text('header_text').notNull(),
  footerText: text('footer_text').notNull(),
  signatoryTitle: text('signatory_title').notNull().default('Authorized Signatory / Controller'),
  showQr: boolean('show_qr').notNull().default(true),
  showSeal: boolean('show_seal').notNull().default(true),
  showSignature: boolean('show_signature').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 25. Institution Logo & Branding Library
export const brandingAssets = pgTable('branding_assets', {
  id: serial('id').primaryKey(),
  slot: text('slot').notNull().unique(),
  // main_logo | transparent_logo | svg_logo | favicon | official_seal | authorized_signature | website_banner | login_logo | student_logo | certificate_logo | id_card_logo | admit_card_logo | marksheet_logo
  label: text('label').notNull(),
  mimeType: text('mime_type').notNull().default('image/png'),
  dataUri: text('data_uri').notNull().default(''),
  updatedBy: text('updated_by').notNull().default('system'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 26. Atomic Student ID Sequences (Never Reused)
export const idSequences = pgTable('id_sequences', {
  id: serial('id').primaryKey(),
  prefix: text('prefix').notNull().unique(), // e.g. SPI/DHB/2026
  lastSeq: integer('last_seq').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 27. Server-Side Active Sessions (Revocation, Inactivity Timeout, All-Device Logout)
export const userSessions = pgTable('user_sessions', {
  id: serial('id').primaryKey(),
  sessionId: text('session_id').notNull().unique(),
  userId: integer('user_id').references(() => users.id).notNull(),
  role: text('role').notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  lastActivityAt: timestamp('last_activity_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  revokedReason: text('revoked_reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 28. Login Attempt Monitoring & Suspicious Login Detection
export const loginAttempts = pgTable('login_attempts', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  success: boolean('success').notNull().default(false),
  suspicious: boolean('suspicious').notNull().default(false),
  reason: text('reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 29. Password Reset OTP Tokens
export const passwordResetOtps = pgTable('password_reset_otps', {
  id: serial('id').primaryKey(),
  email: text('email').notNull(),
  otpHash: text('otp_hash').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  used: boolean('used').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 30. Encrypted Database Backups (Isolated Payload Snapshot)
export const databaseBackups = pgTable('database_backups', {
  id: serial('id').primaryKey(),
  backupCode: text('backup_code').notNull().unique(),
  backupType: text('backup_type').notNull().default('manual'), // manual | scheduled_daily
  recordCounts: jsonb('record_counts').$type<Record<string, number>>().notNull(),
  checksumSha256: text('checksum_sha256').notNull(),
  encryptedPayload: text('encrypted_payload').notNull(),
  createdBy: text('created_by').notNull(),
  status: text('status').notNull().default('verified'), // verified | restored | test_passed
  lastTestedAt: timestamp('last_tested_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 31. Soft-Deleted Record Archive & Recovery Vault
export const deletedRecordsArchive = pgTable('deleted_records_archive', {
  id: serial('id').primaryKey(),
  tableName: text('table_name').notNull(),
  recordId: text('record_id').notNull(),
  recordLabel: text('record_label').notNull().default(''),
  recordData: jsonb('record_data').$type<Record<string, unknown>>().notNull(),
  deletedByEmail: text('deleted_by_email').notNull(),
  deletedReason: text('deleted_reason').notNull().default('Admin soft delete'),
  restored: boolean('restored').notNull().default(false),
  deletedAt: timestamp('deleted_at').defaultNow().notNull(),
});

// 32. Immutable Security Audit Logs
export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id'),
  actorEmail: text('actor_email').notNull().default('system'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull().default(''),
  previousValue: text('previous_value').notNull().default(''),
  updatedValue: text('updated_value').notNull().default(''),
  sessionId: text('session_id').notNull().default(''),
  ipAddress: text('ip_address').notNull().default(''),
  userAgent: text('user_agent').notNull().default(''),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 33. Student Roll Number + DOB + Verified OTP Login Challenges
export const studentLoginOtps = pgTable('student_login_otps', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  rollNumber: text('roll_number').notNull(),
  dob: text('dob').notNull(),
  otpHash: text('otp_hash').notNull(),
  deliveryChannel: text('delivery_channel').notNull().default('mobile_and_email'),
  expiresAt: timestamp('expires_at').notNull(),
  attempts: integer('attempts').notNull().default(0),
  used: boolean('used').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 34. Staff Leave Requests
export const staffLeaveRequests = pgTable('staff_leave_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  staffCode: text('staff_code').notNull().default(''),
  staffName: text('staff_name').notNull(),
  leaveType: text('leave_type').notNull().default('Casual Leave'), // Casual Leave | Medical Leave | Academic Duty | Earned Leave
  fromDate: text('from_date').notNull(),
  toDate: text('to_date').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  reviewedBy: text('reviewed_by').notNull().default(''),
  reviewNote: text('review_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 35. Staff Daily / Operational Work Reports
export const staffWorkReports = pgTable('staff_work_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id).notNull(),
  staffCode: text('staff_code').notNull().default(''),
  staffName: text('staff_name').notNull(),
  department: text('department').notNull().default('General'),
  reportDate: text('report_date').notNull(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  tasksCompleted: integer('tasks_completed').notNull().default(0),
  status: text('status').notNull().default('submitted'), // submitted | reviewed
  reviewedBy: text('reviewed_by').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 36. Accountant Refund Requests
export const refundRequests = pgTable('refund_requests', {
  id: serial('id').primaryKey(),
  refundNo: text('refund_no').notNull().unique(),
  paymentId: integer('payment_id').references(() => payments.id).notNull(),
  studentId: integer('student_id').references(() => students.id).notNull(),
  studentName: text('student_name').notNull(),
  receiptNo: text('receipt_no').notNull(),
  amountInr: integer('amount_inr').notNull(),
  reason: text('reason').notNull(),
  status: text('status').notNull().default('pending'), // pending | approved | processed | rejected
  requestedBy: text('requested_by').notNull(),
  processedBy: text('processed_by').notNull().default(''),
  processedAt: timestamp('processed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 37. Admission Officer Follow-ups
export const admissionFollowUps = pgTable('admission_follow_ups', {
  id: serial('id').primaryKey(),
  applicationId: integer('application_id').references(() => applications.id),
  enquiryId: integer('enquiry_id').references(() => enquiries.id),
  officerUserId: integer('officer_user_id').references(() => users.id).notNull(),
  officerName: text('officer_name').notNull(),
  applicantName: text('applicant_name').notNull(),
  contactPhone: text('contact_phone').notNull(),
  followUpDate: text('follow_up_date').notNull(),
  notes: text('notes').notNull(),
  outcome: text('outcome').notNull().default('pending'), // pending | interested | docs_submitted | enrolled | closed
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 38. Password Reset & Temporary Password Audit History
export const passwordResetHistory = pgTable('password_reset_history', {
  id: serial('id').primaryKey(),
  targetUserId: integer('target_user_id').references(() => users.id).notNull(),
  targetEmail: text('target_email').notNull(),
  targetUserCode: text('target_user_code').notNull().default(''),
  resetType: text('reset_type').notNull(), // self_otp | admin_temp_password | first_login_change | user_change
  performedBy: text('performed_by').notNull(),
  ipAddress: text('ip_address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const districtsRelations = relations(districts, ({ many }) => ({
  users: many(users),
  franchises: many(franchises),
  applications: many(applications),
  students: many(students),
}));

export const coursesRelations = relations(courses, ({ many }) => ({
  applications: many(applications),
  students: many(students),
  studyMaterials: many(studyMaterials),
}));
