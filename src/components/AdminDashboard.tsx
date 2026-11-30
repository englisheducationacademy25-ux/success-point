import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Building2,
  CreditCard,
  Download,
  Edit3,
  FileCheck,
  Image,
  MapPin,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  COURSE_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  frontendHasModuleAction,
  type SubjectMarkItem,
} from '../types.ts';
import { downloadStudentIdCard } from './DocumentGenerators.tsx';
import {
  AdminCmsAndBrandingPanel,
  AdminExamMarksheetCertPanel,
  AdminSecurityBackupVaultPanel,
  type SecurityAndOpsData,
} from './AdminAdvancedPanels.tsx';
import { UserManagementPanel } from './UserManagementPanel.tsx';
import {
  AccountantFinanceOpsPanel,
  AdmissionFollowUpsPanel,
  StaffOpsManagementPanel,
} from './RoleOpsPanels.tsx';
import {
  OneTimeCredentialModal,
  type OneTimeCredentialsPayload,
} from './PasswordStrengthMeter.tsx';

interface AdminOverviewData {
  kpis: {
    totalStudents: number;
    totalApplications: number;
    approvedAdmissions: number;
    pendingApplications: number;
    totalCourses: number;
    totalStaff: number;
    totalFranchises: number;
    pendingFranchises: number;
    totalRevenue: number;
    pendingPayments: number;
  };
  districtReport: Array<{
    districtId: number;
    code: string;
    name: string;
    state: string;
    isHeadOffice: boolean;
    coordinatorName: string;
    centresCount: number;
    applicationsCount: number;
    studentsCount: number;
    revenueInr: number;
  }>;
  districts: Array<{ id: number; code: string; name: string; state: string; coordinatorName: string; status: string }>;
  courses: Array<{ id: number; title: string; category: string; duration: string; feesInr: number; mode: string; isActive: boolean }>;
  applications: Array<{
    id: number;
    applicationId: string;
    fullName: string;
    mobile: string;
    email: string;
    courseTitle: string;
    districtName: string;
    qualification: string;
    status: string;
  }>;
  students: Array<{
    id: number;
    enrollmentNo: string;
    registrationNo?: string;
    admissionNo?: string;
    courseCode?: string;
    academicSession?: string;
    centreCode?: string;
    fatherName?: string;
    photoData?: string;
    idGenerationCount?: number;
    fullName: string;
    email: string;
    courseTitle: string;
    attendancePercent: number;
    feeTotal: number;
    feePaid: number;
    status: string;
  }>;
  franchises: Array<{
    id: number;
    centerCode: string;
    applicantName: string;
    organizationName: string;
    districtName: string;
    state: string;
    mobile: string;
    commissionRate: number;
    status: string;
  }>;
  payments: Array<{
    id: number;
    receiptNo: string;
    amountInr: number;
    paymentMode: string;
    feeType: string;
    commissionInr: number;
    status: string;
  }>;
  notifications: Array<{
    id: number;
    title: string;
    category: string;
    summary: string;
    publishedAt: string;
  }>;
  gallery: Array<{ id: number; title: string; category: string; eventDate: string }>;
  certificates: Array<{
    id: number;
    certificateNo: string;
    verificationHash: string;
    documentType?: string;
    studentName: string;
    courseTitle: string;
    grade: string;
    issueDate: string;
    status: string;
    reprintCount?: number;
  }>;
  exams: Array<{
    id: number;
    studentId: number;
    courseId: number;
    examName: string;
    academicSession?: string;
    rollNumber: string;
    examDate: string;
    examTiming?: string;
    examCenter?: string;
    admitCardCode?: string;
    admitApproved?: boolean;
    resultApproved?: boolean;
    resultVersion?: number;
    subjects?: SubjectMarkItem[];
    obtainedMarks: number;
    maxMarks: number;
    percentage?: number;
    grade: string;
    resultStatus: string;
    marksheetNo?: string;
    marksheetVerificationHash?: string;
    correctionHistory?: Array<{ version: number; editedBy: string; editedAt: string; previousTotal: number; newTotal: number; reason: string }>;
  }>;
  enquiries: Array<{ id: number; name: string; mobile: string; districtName: string; subject: string; message: string; status: string }>;
  tickets: Array<{ id: number; ticketNo: string; subject: string; message: string; status: string; adminReply: string }>;
  users: Array<{ id: number; email: string; fullName: string; role: string; status: string; customPermissions?: string[]; isSample: boolean }>;
  auditLogs: Array<{ id: number; actorEmail: string; action: string; entityType: string; entityId: string; previousValue?: string; updatedValue?: string; ipAddress?: string; details: string }>;
  settings: {
    announcementText?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
    workingHours?: string;
  };
}

type AdminTab =
  | 'overview'
  | 'applications'
  | 'franchises'
  | 'courses'
  | 'students_fees'
  | 'certificates_exams'
  | 'staff_ops'
  | 'cms_branding_wa'
  | 'cms_notices'
  | 'support_users'
  | 'security_backups'
  | 'districts_settings';

export function AdminDashboard() {
  const { authFetch, user } = useAuth();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [ops, setOps] = useState<SecurityAndOpsData | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [issuedCreds, setIssuedCreds] = useState<OneTimeCredentialsPayload | null>(null);
  const [editingCourse, setEditingCourse] = useState<{ id: number; title: string; duration: string; feesInr: string; mode: string } | null>(null);

  // Course create form
  const [courseForm, setCourseForm] = useState({
    title: '',
    category: COURSE_CATEGORIES[5] as string,
    description: '',
    eligibility: 'Class X Passed',
    duration: '6 Months',
    feesInr: '5000',
    mode: 'Hybrid',
    authorizedBy: 'Success Point Academic & Skill Division',
  });

  // Notice create form
  const [noticeForm, setNoticeForm] = useState({
    title: '',
    category: NOTIFICATION_CATEGORIES[1] as string,
    summary: '',
    content: '',
    isPinned: false,
  });

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    announcementText: '',
    phone: '',
    whatsapp: '',
    email: '',
    workingHours: '',
  });

  // District form
  const [districtForm, setDistrictForm] = useState({
    name: '',
    state: 'Assam',
    coordinatorName: '',
    coordinatorEmail: '',
    coordinatorPhone: '',
    address: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [res, opsRes] = await Promise.all([
        authFetch('/api/admin/overview'),
        authFetch('/api/admin/security-and-ops'),
      ]);
      if (res.ok) {
        const json: AdminOverviewData = await res.json();
        setData(json);
        setSettingsForm({
          announcementText: json.settings.announcementText || '',
          phone: json.settings.phone || '',
          whatsapp: json.settings.whatsapp || '',
          email: json.settings.email || '',
          workingHours: json.settings.workingHours || '',
        });
      }
      if (opsRes.ok) {
        setOps(await opsRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function updateAppStatus(id: number, status: string) {
    const res = await authFetch(`/api/admin/applications/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Application status updated to ${status}.`);
      if (json.generatedStudentCredentials) {
        setIssuedCreds({
          title: `Student Login Auto-Provisioned (${json.generatedStudentCredentials.studentId})`,
          userCode: json.generatedStudentCredentials.userCode,
          username: json.generatedStudentCredentials.username,
          email: json.generatedStudentCredentials.email,
          studentId: json.generatedStudentCredentials.studentId,
          rollNumber: json.generatedStudentCredentials.rollNumber,
          temporaryPasswordOnce: json.generatedStudentCredentials.temporaryPasswordOnce,
        });
      }
      void load();
    } else {
      setMsg(json.error || 'Unable to update application status.');
    }
  }

  async function updateFranchiseStatus(id: number, status: string) {
    const res = await authFetch(`/api/admin/franchises/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Franchise partner status set to ${status}.`);
      if (json.generatedFranchiseCredentials) {
        setIssuedCreds({
          title: `Franchise Centre Login Provisioned (${json.generatedFranchiseCredentials.centerCode})`,
          userCode: json.generatedFranchiseCredentials.franchiseCodeId,
          centerCode: json.generatedFranchiseCredentials.centerCode,
          username: json.generatedFranchiseCredentials.username,
          email: json.generatedFranchiseCredentials.email,
          temporaryPasswordOnce: json.generatedFranchiseCredentials.temporaryPasswordOnce,
        });
      }
      void load();
    } else {
      setMsg(json.error || 'Unable to update franchise partner status.');
    }
  }

  async function createCourse(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/courses', {
      method: 'POST',
      body: JSON.stringify({ ...courseForm, feesInr: Number(courseForm.feesInr) }),
    });
    if (res.ok) {
      setMsg('New course added to catalog.');
      setCourseForm({ ...courseForm, title: '', description: '' });
      load();
    }
  }

  async function archiveCourse(id: number) {
    const res = await authFetch(`/api/admin/courses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setMsg('Course archived.');
      load();
    }
  }

  async function publishNotice(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/notifications', {
      method: 'POST',
      body: JSON.stringify(noticeForm),
    });
    if (res.ok) {
      setMsg('Notification published.');
      setNoticeForm({ title: '', category: 'Admission', summary: '', content: '', isPinned: false });
      load();
    }
  }

  async function deleteNotice(id: number) {
    const res = await authFetch(`/api/admin/notifications/${id}`, { method: 'DELETE' });
    if (res.ok) load();
  }

  async function issueCertificate(studentId: number) {
    const res = await authFetch('/api/admin/certificates', {
      method: 'POST',
      body: JSON.stringify({ studentId, grade: 'A+' }),
    });
    if (res.ok) {
      setMsg('QR-verified certificate issued.');
      load();
    }
  }

  async function updateCertificateStatus(id: number, status: string) {
    const res = await authFetch(`/api/admin/certificates/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMsg(`Certificate status updated to ${status}.`);
      load();
    }
  }

  async function publishExamResult(id: number) {
    const res = await authFetch(`/api/admin/exams/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ obtainedMarks: 86, grade: 'A', resultStatus: 'passed' }),
    });
    if (res.ok) {
      setMsg('Examination result published.');
      void load();
    }
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify(settingsForm),
    });
    if (res.ok) {
      setMsg('Website content settings saved.');
      load();
    }
  }

  async function addDistrict(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/districts', {
      method: 'POST',
      body: JSON.stringify(districtForm),
    });
    if (res.ok) {
      setMsg('District hub added to multi-district network.');
      setDistrictForm({
        name: '',
        state: 'Assam',
        coordinatorName: '',
        coordinatorEmail: '',
        coordinatorPhone: '',
        address: '',
      });
      load();
    }
  }

  async function saveCourseEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingCourse) return;
    const res = await authFetch(`/api/admin/courses/${editingCourse.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        title: editingCourse.title,
        duration: editingCourse.duration,
        feesInr: Number(editingCourse.feesInr),
        mode: editingCourse.mode,
      }),
    });
    if (res.ok) {
      setEditingCourse(null);
      setMsg('Course fee & curriculum details updated.');
      void load();
    }
  }

  async function reprintStudentId(s: AdminOverviewData['students'][number]) {
    await authFetch(`/api/admin/students/reprint-id/${s.id}`, { method: 'POST' });
    await downloadStudentIdCard({
      enrollmentNo: s.enrollmentNo,
      registrationNo: s.registrationNo,
      admissionNo: s.admissionNo,
      courseCode: s.courseCode,
      academicSession: s.academicSession,
      centreCode: s.centreCode,
      fatherName: s.fatherName,
      fullName: s.fullName,
      courseTitle: s.courseTitle,
      batchName: 'Regular Batch',
      admissionDate: new Date().toISOString().slice(0, 10),
      photoData: s.photoData,
      format: 'A4',
    });
    setMsg(`Generated & logged Student ID print for ${s.enrollmentNo}.`);
    void load();
  }

  async function replyTicket(id: number) {
    const res = await authFetch(`/api/admin/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status: 'resolved',
        adminReply: 'Reviewed and resolved by Head Office Administration.',
      }),
    });
    if (res.ok) void load();
  }

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
        Loading Head Office & District Management Console...
      </div>
    );
  }

  const allTabs: Array<{ id: AdminTab; label: string; allowed: boolean }> = [
    {
      id: 'overview',
      label: 'Overview & District Reports',
      allowed: true,
    },
    {
      id: 'applications',
      label: 'Admissions & Follow-Ups',
      allowed: frontendHasModuleAction(user, 'admissions', 'view'),
    },
    {
      id: 'franchises',
      label: 'Franchise Management',
      allowed: frontendHasModuleAction(user, 'franchises', 'view'),
    },
    {
      id: 'courses',
      label: 'Courses & Fees',
      allowed: frontendHasModuleAction(user, 'courses', 'view'),
    },
    {
      id: 'students_fees',
      label: 'Students, IDs & Finance',
      allowed:
        frontendHasModuleAction(user, 'students', 'view') ||
        frontendHasModuleAction(user, 'fees', 'view') ||
        frontendHasModuleAction(user, 'payments', 'view') ||
        frontendHasModuleAction(user, 'refunds', 'view'),
    },
    {
      id: 'certificates_exams',
      label: 'Exams, Marksheets, Migrations & Certs',
      allowed:
        frontendHasModuleAction(user, 'exams', 'view') ||
        frontendHasModuleAction(user, 'marksheets', 'view') ||
        frontendHasModuleAction(user, 'certificates', 'view') ||
        frontendHasModuleAction(user, 'migrations', 'view'),
    },
    {
      id: 'staff_ops',
      label: 'Staff Leaves & Work Reports',
      allowed: frontendHasModuleAction(user, 'staff', 'view'),
    },
    {
      id: 'cms_branding_wa',
      label: 'Visual CMS, Logos & WhatsApp',
      allowed:
        frontendHasModuleAction(user, 'cms', 'view') ||
        frontendHasModuleAction(user, 'branding', 'view') ||
        frontendHasModuleAction(user, 'templates', 'view'),
    },
    {
      id: 'cms_notices',
      label: 'Notices & Gallery',
      allowed:
        frontendHasModuleAction(user, 'notices', 'view') ||
        frontendHasModuleAction(user, 'gallery', 'view'),
    },
    {
      id: 'support_users',
      label: 'Users, RBAC & Tickets',
      allowed:
        frontendHasModuleAction(user, 'users', 'view') ||
        frontendHasModuleAction(user, 'tickets', 'view') ||
        frontendHasModuleAction(user, 'enquiries', 'view'),
    },
    {
      id: 'security_backups',
      label: 'Security, Sessions & Backups',
      allowed:
        frontendHasModuleAction(user, 'security', 'view') ||
        frontendHasModuleAction(user, 'backups', 'view'),
    },
    {
      id: 'districts_settings',
      label: 'Districts & Contact Info',
      allowed:
        frontendHasModuleAction(user, 'districts', 'view') ||
        frontendHasModuleAction(user, 'cms', 'edit'),
    },
  ];

  const tabs = allTabs.filter((t) => t.allowed);
  const activeTab: AdminTab = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id || 'overview';

  return (
    <div className="space-y-6">
      <OneTimeCredentialModal credentials={issuedCreds} onClose={() => setIssuedCreds(null)} />

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === t.id ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {msg}
        </div>
      )}

      {/* TAB 1: OVERVIEW & DISTRICT REPORTS */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {[
              { label: 'Total Students', val: data.kpis.totalStudents },
              { label: 'Applications', val: data.kpis.totalApplications },
              { label: 'Approved Admissions', val: data.kpis.approvedAdmissions },
              { label: 'Pending Applications', val: data.kpis.pendingApplications },
              { label: 'Active Courses', val: data.kpis.totalCourses },
              { label: 'Staff & Coordinators', val: data.kpis.totalStaff },
              { label: 'Approved Franchises', val: data.kpis.totalFranchises },
              { label: 'Pending Franchises', val: data.kpis.pendingFranchises },
              { label: 'Total Revenue', val: `INR ${data.kpis.totalRevenue.toLocaleString('en-IN')}` },
              { label: 'Pending Student Fees', val: `INR ${data.kpis.pendingPayments.toLocaleString('en-IN')}` },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">{k.label}</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-950 tabular-nums">
                  {k.val}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <MapPin className="h-4 w-4 text-blue-700" />
              Multi-District Network: Student & Financial Report (Assam & Expansion)
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5">Code</th>
                    <th className="py-2.5">District / Hub</th>
                    <th className="py-2.5">Coordinator</th>
                    <th className="py-2.5 text-right">Centres</th>
                    <th className="py-2.5 text-right">Applications</th>
                    <th className="py-2.5 text-right">Students</th>
                    <th className="py-2.5 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.districtReport.map((d) => (
                    <tr key={d.districtId}>
                      <td className="py-2.5 font-mono text-blue-700">{d.code}</td>
                      <td className="py-2.5 font-semibold text-slate-900">
                        {d.name} {d.isHeadOffice ? '(Head Office)' : ''}
                      </td>
                      <td className="py-2.5 text-slate-600">{d.coordinatorName}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{d.centresCount}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{d.applicationsCount}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{d.studentsCount}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        INR {d.revenueInr.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: APPLICATIONS & FOLLOW-UPS */}
      {activeTab === 'applications' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <FileCheck className="h-4 w-4 text-blue-700" />
              Admission Applications Management
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">App ID</th>
                    <th className="py-2">Applicant</th>
                    <th className="py-2">Course</th>
                    <th className="py-2">District</th>
                    <th className="py-2">Status</th>
                    <th className="py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.applications.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 font-mono font-semibold text-blue-700">{a.applicationId}</td>
                      <td className="py-2.5">
                        <p className="font-semibold text-slate-900">{a.fullName}</p>
                        <p className="text-slate-500">{a.mobile}</p>
                      </td>
                      <td className="py-2.5 text-slate-700">{a.courseTitle}</td>
                      <td className="py-2.5">{a.districtName}</td>
                      <td className="py-2.5 font-semibold uppercase">{a.status.replace('_', ' ')}</td>
                      <td className="py-2.5 text-right">
                        {frontendHasModuleAction(user, 'admissions', 'approve') && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateAppStatus(a.id, 'approved')}
                              className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                            >
                              Approve & Enroll
                            </button>
                            <button
                              type="button"
                              onClick={() => updateAppStatus(a.id, 'rejected')}
                              className="rounded border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                            >
                              Reject
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <AdmissionFollowUpsPanel authFetch={authFetch} setMsg={setMsg} />
        </div>
      )}

      {/* TAB 3: FRANCHISES */}
      {activeTab === 'franchises' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <Building2 className="h-4 w-4 text-blue-700" />
            Franchise Partners & Centre Approvals
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Code</th>
                  <th className="py-2">Centre Name</th>
                  <th className="py-2">District</th>
                  <th className="py-2">Commission</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.franchises.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 font-mono font-semibold text-blue-700">{f.centerCode}</td>
                    <td className="py-2.5">
                      <p className="font-semibold text-slate-900">{f.organizationName}</p>
                      <p className="text-slate-500">
                        {f.applicantName} · {f.mobile}
                      </p>
                    </td>
                    <td className="py-2.5">
                      {f.districtName}, {f.state}
                    </td>
                    <td className="py-2.5 font-mono">{f.commissionRate}%</td>
                    <td className="py-2.5 font-semibold uppercase">{f.status}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateFranchiseStatus(f.id, 'approved')}
                          className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFranchiseStatus(f.id, 'suspended')}
                          className="rounded border border-slate-300 px-2.5 py-1 text-slate-700 hover:bg-slate-50"
                        >
                          Suspend
                        </button>
                        <button
                          type="button"
                          onClick={() => updateFranchiseStatus(f.id, 'rejected')}
                          className="rounded border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: COURSES */}
      {activeTab === 'courses' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={createCourse}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
          >
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <BookOpen className="h-4 w-4 text-blue-700" />
              Add Authorized Program
            </h2>
            <input
              required
              type="text"
              placeholder="Course Title"
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={courseForm.category}
              onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {COURSE_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                type="text"
                placeholder="Duration"
                value={courseForm.duration}
                onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                required
                type="number"
                placeholder="Fees (INR)"
                value={courseForm.feesInr}
                onChange={(e) => setCourseForm({ ...courseForm, feesInr: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <textarea
              required
              rows={3}
              placeholder="Course Description"
              value={courseForm.description}
              onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Publish Course
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-slate-950">Active Course Catalog</h2>
            {editingCourse && (
              <form onSubmit={saveCourseEdit} className="mt-3 space-y-2 rounded-lg border border-blue-200 bg-blue-50/40 p-3 text-xs">
                <p className="font-bold text-blue-900">Edit Course: {editingCourse.title}</p>
                <input
                  required
                  type="text"
                  value={editingCourse.title}
                  onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
                  className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    required
                    type="text"
                    value={editingCourse.duration}
                    onChange={(e) => setEditingCourse({ ...editingCourse, duration: e.target.value })}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                  <input
                    required
                    type="number"
                    value={editingCourse.feesInr}
                    onChange={(e) => setEditingCourse({ ...editingCourse, feesInr: e.target.value })}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
                  />
                  <input
                    required
                    type="text"
                    value={editingCourse.mode}
                    onChange={(e) => setEditingCourse({ ...editingCourse, mode: e.target.value })}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5"
                  />
                </div>
                <div className="flex gap-2">
                  <button type="submit" className="rounded bg-blue-700 px-3 py-1 font-semibold text-white">
                    Save Changes
                  </button>
                  <button type="button" onClick={() => setEditingCourse(null)} className="rounded border border-slate-300 bg-white px-3 py-1">
                    Cancel
                  </button>
                </div>
              </form>
            )}
            <div className="mt-4 space-y-2.5 text-xs">
              {data.courses.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-blue-700">
                      {c.category} · {c.duration} · {c.mode}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{c.title}</p>
                    <p className="font-mono text-slate-600">INR {c.feesInr.toLocaleString('en-IN')}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCourse({
                          id: c.id,
                          title: c.title,
                          duration: c.duration,
                          feesInr: String(c.feesInr),
                          mode: c.mode,
                        })
                      }
                      className="rounded border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
                      title="Edit course"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    {c.isActive && (
                      <button
                        type="button"
                        onClick={() => archiveCourse(c.id)}
                        className="rounded border border-slate-300 p-2 text-slate-600 hover:bg-red-50 hover:text-red-700"
                        title="Archive course"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: STUDENTS, PAYMENTS & ACCOUNTANT REFUNDS */}
      {activeTab === 'students_fees' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Users className="h-4 w-4 text-blue-700" />
              Enrolled Students Directory & ID Card Generator
            </h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Student ID</th>
                    <th className="py-2">Student</th>
                    <th className="py-2">Course</th>
                    <th className="py-2 text-right">Fee Paid / Total</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.students.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 font-mono font-bold text-blue-700">
                        {s.enrollmentNo}
                        <span className="block text-[10px] font-normal text-slate-500">
                          Prints: {s.idGenerationCount ?? 1}
                        </span>
                      </td>
                      <td className="py-2.5 font-medium text-slate-900">{s.fullName}</td>
                      <td className="py-2.5 text-slate-600">{s.courseTitle}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        INR {s.feePaid.toLocaleString('en-IN')} / {s.feeTotal.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex flex-wrap gap-1.5 justify-end">
                          {frontendHasModuleAction(user, 'id_cards', 'download') && (
                            <button
                              type="button"
                              onClick={() => void reprintStudentId(s)}
                              className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              <Download className="h-3 w-3" />
                              ID Card PDF
                            </button>
                          )}
                          {frontendHasModuleAction(user, 'certificates', 'add') && (
                            <button
                              type="button"
                              onClick={() => issueCertificate(s.id)}
                              className="rounded bg-blue-700 px-2.5 py-1 font-semibold text-white hover:bg-blue-800"
                            >
                              Issue Certificate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {frontendHasModuleAction(user, 'refunds', 'view') && (
            <AccountantFinanceOpsPanel
              payments={data.payments}
              authFetch={authFetch}
              setMsg={setMsg}
              onParentRefresh={() => void load()}
            />
          )}

          {frontendHasModuleAction(user, 'payments', 'view') && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <CreditCard className="h-4 w-4 text-blue-700" />
                Fee & Commission Ledger
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Receipt</th>
                      <th className="py-2">Type</th>
                      <th className="py-2">Mode</th>
                      <th className="py-2 text-right">Amount</th>
                      <th className="py-2 text-right">Franchise Share</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2 font-mono text-blue-700">{p.receiptNo}</td>
                        <td className="py-2">{p.feeType}</td>
                        <td className="py-2 text-slate-600">{p.paymentMode}</td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          INR {p.amountInr.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">
                          INR {p.commissionInr.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 6: EXAMS, ADMIT CARDS, MARKSHEETS, MIGRATIONS & CERTIFICATES */}
      {activeTab === 'certificates_exams' && ops && (
        <AdminExamMarksheetCertPanel
          data={data}
          ops={ops}
          authFetch={authFetch}
          onRefresh={() => void load()}
          setMsg={setMsg}
        />
      )}

      {/* TAB 6C: STAFF LEAVES & WORK REPORTS */}
      {activeTab === 'staff_ops' && (
        <StaffOpsManagementPanel authFetch={authFetch} setMsg={setMsg} />
      )}

      {/* TAB 6B: VISUAL CMS, LOGOS, TEMPLATES & WHATSAPP */}
      {activeTab === 'cms_branding_wa' && ops && (
        <AdminCmsAndBrandingPanel
          ops={ops}
          authFetch={authFetch}
          onRefresh={() => void load()}
          setMsg={setMsg}
        />
      )}

      {/* TAB 7: NOTICES & GALLERY */}
      {activeTab === 'cms_notices' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={publishNotice}
            className="space-y-3 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5"
          >
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Bell className="h-4 w-4 text-blue-700" />
              Publish Digital Notice
            </h2>
            <input
              required
              type="text"
              placeholder="Notice Title"
              value={noticeForm.title}
              onChange={(e) => setNoticeForm({ ...noticeForm, title: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={noticeForm.category}
              onChange={(e) => setNoticeForm({ ...noticeForm, category: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {NOTIFICATION_CATEGORIES.filter((c) => c !== 'All').map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input
              required
              type="text"
              placeholder="Short Summary"
              value={noticeForm.summary}
              onChange={(e) => setNoticeForm({ ...noticeForm, summary: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={3}
              placeholder="Full Announcement Content"
              value={noticeForm.content}
              onChange={(e) => setNoticeForm({ ...noticeForm, content: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={noticeForm.isPinned}
                onChange={(e) => setNoticeForm({ ...noticeForm, isPinned: e.target.checked })}
              />
              Pin notice to top of board
            </label>
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Publish Notification
            </button>
          </form>

          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-950">Published Notices</h2>
              <div className="mt-3 space-y-2.5 text-xs">
                {data.notifications.map((n) => (
                  <div key={n.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
                    <div>
                      <p className="font-semibold text-blue-700">
                        {n.category} · {n.publishedAt}
                      </p>
                      <p className="font-bold text-slate-900">{n.title}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteNotice(n.id)}
                      className="rounded border border-slate-300 p-1.5 text-slate-600 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <Image className="h-4 w-4 text-blue-700" />
                Gallery Items ({data.gallery.length})
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
                {data.gallery.map((g) => (
                  <div key={g.id} className="rounded-lg border border-slate-200 p-3">
                    <p className="text-blue-700 font-semibold">{g.category}</p>
                    <p className="font-bold text-slate-900">{g.title}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 8: ENQUIRIES, TICKETS & CENTRALIZED USER MANAGEMENT */}
      {activeTab === 'support_users' && (
        <div className="space-y-6">
          {frontendHasModuleAction(user, 'users', 'view') && (
            <UserManagementPanel
              authFetch={authFetch}
              districts={data.districts}
              franchises={data.franchises}
              currentUser={user}
              setMsg={setMsg}
              onParentRefresh={() => void load()}
            />
          )}

          {(frontendHasModuleAction(user, 'enquiries', 'view') || frontendHasModuleAction(user, 'tickets', 'view')) && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {frontendHasModuleAction(user, 'enquiries', 'view') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h2 className="font-display text-base font-bold text-slate-950">Contact Enquiries</h2>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {data.enquiries.map((e) => (
                      <div key={e.id} className="rounded-lg border border-slate-200 p-3">
                        <p className="font-bold text-slate-900">
                          {e.name} · <span className="font-mono">{e.mobile}</span> ({e.districtName})
                        </p>
                        <p className="font-semibold text-blue-700">{e.subject}</p>
                        <p className="mt-1 text-slate-600">{e.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {frontendHasModuleAction(user, 'tickets', 'view') && (
                <div className="rounded-xl border border-slate-200 bg-white p-6">
                  <h2 className="font-display text-base font-bold text-slate-950">Support Tickets</h2>
                  <div className="mt-3 space-y-2.5 text-xs">
                    {data.tickets.map((t) => (
                      <div key={t.id} className="rounded-lg border border-slate-200 p-3">
                        <div className="flex justify-between">
                          <span className="font-mono font-bold text-blue-700">{t.ticketNo}</span>
                          <span className="font-semibold uppercase">{t.status}</span>
                        </div>
                        <p className="mt-1 font-bold text-slate-900">{t.subject}</p>
                        <p className="mt-0.5 text-slate-600">{t.message}</p>
                        {t.status !== 'resolved' && frontendHasModuleAction(user, 'tickets', 'edit') && (
                          <button
                            type="button"
                            onClick={() => replyTicket(t.id)}
                            className="mt-2 rounded bg-slate-900 px-3 py-1 font-semibold text-white"
                          >
                            Mark Resolved
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 9: SECURITY, SESSIONS, BACKUPS & RECOVERY VAULT */}
      {activeTab === 'security_backups' && ops && (
        <AdminSecurityBackupVaultPanel
          data={data}
          ops={ops}
          authFetch={authFetch}
          onRefresh={() => void load()}
          setMsg={setMsg}
          user={user}
        />
      )}

      {/* TAB 9: DISTRICTS, SETTINGS & AUDIT LOGS */}
      {activeTab === 'districts_settings' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={saveSettings}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-6"
            >
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <Settings className="h-4 w-4 text-blue-700" />
                Website Content & Announcement Settings
              </h2>
              <textarea
                rows={2}
                placeholder="Top Announcement Bar Text"
                value={settingsForm.announcementText}
                onChange={(e) => setSettingsForm({ ...settingsForm, announcementText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Phone"
                  value={settingsForm.phone}
                  onChange={(e) => setSettingsForm({ ...settingsForm, phone: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  placeholder="WhatsApp (with 91)"
                  value={settingsForm.whatsapp}
                  onChange={(e) => setSettingsForm({ ...settingsForm, whatsapp: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="email"
                placeholder="Official Email"
                value={settingsForm.email}
                onChange={(e) => setSettingsForm({ ...settingsForm, email: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Save Website Settings
              </button>
            </form>

            <form
              onSubmit={addDistrict}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-6"
            >
              <h2 className="font-display text-base font-bold text-slate-950">
                Expand Multi-District / Pan-India Hub
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="text"
                  placeholder="District / City Name"
                  value={districtForm.name}
                  onChange={(e) => setDistrictForm({ ...districtForm, name: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="text"
                  placeholder="State"
                  value={districtForm.state}
                  onChange={(e) => setDistrictForm({ ...districtForm, state: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                required
                type="text"
                placeholder="Coordinator Name"
                value={districtForm.coordinatorName}
                onChange={(e) => setDistrictForm({ ...districtForm, coordinatorName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="email"
                  placeholder="Coordinator Email"
                  value={districtForm.coordinatorEmail}
                  onChange={(e) => setDistrictForm({ ...districtForm, coordinatorEmail: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="tel"
                  placeholder="Coordinator Phone"
                  value={districtForm.coordinatorPhone}
                  onChange={(e) => setDistrictForm({ ...districtForm, coordinatorPhone: e.target.value })}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                required
                type="text"
                placeholder="Hub Address"
                value={districtForm.address}
                onChange={(e) => setDistrictForm({ ...districtForm, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                Add District Hub
              </button>
            </form>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <ShieldCheck className="h-4 w-4 text-blue-700" />
              Security & Administrative Audit Logs
            </h2>
            <div className="mt-3 max-h-72 overflow-y-auto text-xs">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Action</th>
                    <th className="py-2">Actor</th>
                    <th className="py-2">Entity</th>
                    <th className="py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 font-mono font-semibold text-blue-700">{log.action}</td>
                      <td className="py-2 text-slate-700">{log.actorEmail}</td>
                      <td className="py-2 font-mono text-slate-500">
                        {log.entityType}:{log.entityId}
                      </td>
                      <td className="py-2 text-slate-600">{log.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
