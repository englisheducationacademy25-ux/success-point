import React, { useEffect, useState, useCallback } from 'react';
import {
  Award,
  Bell,
  Building2,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  CreditCard,
  Download,
  FileCheck,
  FileText,
  KeyRound,
  Ticket,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type { StaffLeaveRequestItem, StaffWorkReportItem } from '../types.ts';
import { downloadAdmitCard, downloadStudentIdCard } from './DocumentGenerators.tsx';
import {
  OneTimeCredentialModal,
  PasswordStrengthMeter,
  evaluatePasswordStrength,
  type OneTimeCredentialsPayload,
} from './PasswordStrengthMeter.tsx';

// ==================== FRANCHISE PARTNER DASHBOARD (STRICT CENTRE ISOLATION) ====================
export function FranchiseDashboard() {
  const { authFetch, user } = useAuth();
  const [tab, setTab] = useState<'overview' | 'students' | 'register' | 'exams' | 'payments' | 'security'>('overview');
  const [data, setData] = useState<{
    franchise: {
      id: number;
      centerCode: string;
      franchiseCodeId?: string;
      organizationName: string;
      applicantName: string;
      email: string;
      mobile: string;
      address: string;
      districtName: string;
      state: string;
      status: string;
      commissionRate: number;
    } | null;
    students: Array<{
      id: number;
      enrollmentNo: string;
      registrationNo?: string;
      rollNumber?: string;
      courseCode?: string;
      academicSession?: string;
      centreCode?: string;
      fatherName?: string;
      dob?: string;
      mobile?: string;
      photoData?: string;
      attendancePercent: number;
      fullName: string;
      courseTitle: string;
      feeTotal: number;
      feePaid: number;
      status: string;
      admissionDate: string;
    }>;
    applications: Array<{
      id: number;
      applicationId: string;
      fullName: string;
      mobile: string;
      courseTitle: string;
      status: string;
    }>;
    payments: Array<{
      id: number;
      receiptNo: string;
      amountInr: number;
      paymentMode?: string;
      commissionInr: number;
      feeType: string;
      status?: string;
    }>;
    certificates: Array<{
      id: number;
      certificateNo: string;
      studentName: string;
      courseTitle: string;
      status: string;
    }>;
    exams?: Array<{
      id: number;
      studentId: number;
      examName: string;
      examDate: string;
      examTiming?: string;
      examCenter: string;
      rollNumber: string;
      admitCardCode: string;
      admitApproved?: boolean;
      resultApproved?: boolean;
      obtainedMarks: number;
      maxMarks: number;
      grade: string;
      resultStatus: string;
    }>;
    tickets: Array<{ id: number; ticketNo: string; subject: string; status: string; adminReply?: string }>;
  } | null>(null);
  const [coursesList, setCoursesList] = useState<Array<{ id: number; title: string; feesInr: number; duration: string }>>([]);
  const [msg, setMsg] = useState('');
  const [issuedCreds, setIssuedCreds] = useState<OneTimeCredentialsPayload | null>(null);

  // Register Centre Student Form
  const [regForm, setRegForm] = useState({
    courseId: '',
    fullName: '',
    fatherName: '',
    motherName: '',
    dob: '',
    gender: 'Female',
    mobile: '',
    email: '',
    address: '',
    pinCode: '783301',
    qualification: 'HS Passed',
  });

  // Collect Fee inline state
  const [feeStudentId, setFeeStudentId] = useState<number | null>(null);
  const [feeAmount, setFeeAmount] = useState('1500');
  const [feeMode, setFeeMode] = useState('Centre Cash / UPI');

  // Support ticket & password
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    const [res, coursesRes] = await Promise.all([
      authFetch('/api/franchise/dashboard'),
      authFetch('/api/franchise/courses'),
    ]);
    if (res.ok) setData(await res.json());
    if (coursesRes.ok) {
      const cj = await coursesRes.json();
      setCoursesList(cj.courses || []);
      if (cj.courses?.length && !regForm.courseId) {
        setRegForm((prev) => ({ ...prev, courseId: String(cj.courses[0].id) }));
      }
    }
  }, [authFetch, regForm.courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function registerCentreStudent(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await authFetch('/api/franchise/register-student', {
      method: 'POST',
      body: JSON.stringify({ ...regForm, courseId: Number(regForm.courseId) }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to register student.');
      return;
    }
    setMsg(`Student ${json.student.enrollmentNo} enrolled under ${data?.franchise?.centerCode || 'your centre'}.`);
    if (json.generatedCredentials) {
      setIssuedCreds({
        title: `Student Account Provisioned: ${regForm.fullName}`,
        userCode: json.generatedCredentials.userCode,
        username: json.generatedCredentials.username,
        email: regForm.email,
        studentId: json.student.enrollmentNo,
        rollNumber: json.student.rollNumber,
        temporaryPasswordOnce: json.generatedCredentials.temporaryPasswordOnce,
      });
    }
    setRegForm({
      courseId: coursesList[0] ? String(coursesList[0].id) : '',
      fullName: '',
      fatherName: '',
      motherName: '',
      dob: '',
      gender: 'Female',
      mobile: '',
      email: '',
      address: '',
      pinCode: '783301',
      qualification: 'HS Passed',
    });
    void load();
  }

  async function markCentreAttendance(studentId: number, status: 'present' | 'absent') {
    const res = await authFetch('/api/franchise/attendance', {
      method: 'POST',
      body: JSON.stringify({ studentId, status }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) void load();
  }

  async function collectCentreFee(e: React.FormEvent) {
    e.preventDefault();
    if (!feeStudentId) return;
    const res = await authFetch('/api/franchise/collect-fee', {
      method: 'POST',
      body: JSON.stringify({
        studentId: feeStudentId,
        amountInr: Number(feeAmount),
        paymentMode: feeMode,
        feeType: 'Centre Tuition Fee',
      }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) {
      setFeeStudentId(null);
      void load();
    }
  }

  async function requestCert(studentId: number) {
    const res = await authFetch('/api/franchise/request-certificate', {
      method: 'POST',
      body: JSON.stringify({ studentId, grade: 'A' }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) void load();
  }

  async function submitTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({
        subject: ticketSubject,
        category: 'Franchise Support',
        message: ticketMessage,
      }),
    });
    if (res.ok) {
      setTicketSubject('');
      setTicketMessage('');
      setMsg('Ticket submitted to Head Office.');
      void load();
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!evaluatePasswordStrength(newPassword).valid) {
      setMsg('Password must meet all 5 security rules (12+ chars, upper, lower, digit, special char).');
      return;
    }
    const res = await authFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
    }
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading Franchise Partner Portal...
      </div>
    );
  }

  const totalCollected = data.payments.reduce((s, p) => s + p.amountInr, 0);
  const totalCommission = data.payments.reduce((s, p) => s + p.commissionInr, 0);
  const centreExams = data.exams || [];
  const studentMap = new Map(data.students.map((s) => [s.id, s]));

  return (
    <div className="space-y-6">
      <OneTimeCredentialModal credentials={issuedCreds} onClose={() => setIssuedCreds(null)} />

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5">
        {[
          { id: 'overview', label: 'Centre Profile & KPIs' },
          { id: 'students', label: `Centre Students (${data.students.length})` },
          { id: 'register', label: 'Register Student' },
          { id: 'exams', label: `Admit & Exams (${centreExams.length})` },
          { id: 'payments', label: 'Fees, Commissions & Support' },
          { id: 'security', label: 'Password & Security' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === item.id ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {msg}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-6">
          {data.franchise && (
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <p className="font-mono text-xs font-semibold text-blue-700">
                    Franchise ID: {data.franchise.franchiseCodeId || user?.userCode || data.franchise.centerCode} · Centre Code: {data.franchise.centerCode}
                  </p>
                  <h2 className="mt-1 font-display text-xl font-bold text-slate-950">
                    {data.franchise.organizationName}
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Owner: {data.franchise.applicantName} · {data.franchise.address}, {data.franchise.districtName}, {data.franchise.state}
                  </p>
                  <p className="text-xs text-slate-500">
                    {data.franchise.mobile} · {data.franchise.email}
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-semibold uppercase text-emerald-700">
                    Status: {data.franchise.status}
                  </p>
                  <p className="font-mono text-slate-600">
                    Partner Commission Share: {data.franchise.commissionRate}%
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Centre Students</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{data.students.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Applications</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">{data.applications.length}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Fee Collections</p>
              <p className="mt-1 font-mono text-2xl font-bold tabular-nums">
                INR {totalCollected.toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Partner Commission</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                INR {totalCommission.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Building2 className="h-4 w-4 text-blue-700" />
              Certificate Request Queue ({data.certificates.length})
            </h3>
            <div className="mt-3 space-y-2 text-xs">
              {data.certificates.length === 0 ? (
                <p className="text-slate-500">No certificate requests submitted yet.</p>
              ) : (
                data.certificates.map((c) => (
                  <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                    <div>
                      <span className="font-mono font-bold text-blue-700">{c.certificateNo}</span>
                      <p className="text-slate-700">
                        {c.studentName} · {c.courseTitle}
                      </p>
                    </div>
                    <span className="font-semibold uppercase text-blue-700">{c.status}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <Users className="h-4 w-4 text-blue-700" />
            Centre Student Roster, ID Cards, Attendance & Fee Collection
          </h3>

          {feeStudentId && (
            <form onSubmit={collectCentreFee} className="grid grid-cols-1 gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-4 sm:grid-cols-12 text-xs">
              <div className="sm:col-span-4">
                <p className="font-bold text-blue-950">
                  Collecting Fee for: {studentMap.get(feeStudentId)?.fullName}
                </p>
                <p className="font-mono text-slate-600">{studentMap.get(feeStudentId)?.enrollmentNo}</p>
              </div>
              <input
                required
                type="number"
                min={100}
                value={feeAmount}
                onChange={(e) => setFeeAmount(e.target.value)}
                placeholder="Amount (INR)"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono sm:col-span-3"
              />
              <select
                value={feeMode}
                onChange={(e) => setFeeMode(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 sm:col-span-3"
              >
                <option>Centre Cash / UPI</option>
                <option>UPI QR</option>
                <option>Bank Transfer</option>
              </select>
              <div className="flex gap-1.5 sm:col-span-2">
                <button type="submit" className="flex-1 rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white">
                  Record
                </button>
                <button
                  type="button"
                  onClick={() => setFeeStudentId(null)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-slate-700"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {data.students.length === 0 ? (
            <p className="text-sm text-slate-500">
              No enrolled students assigned to this centre yet. Use the Register Student tab to enroll a student.
            </p>
          ) : (
            <div className="space-y-3">
              {data.students.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4 text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-blue-700">
                      {s.enrollmentNo} {s.rollNumber ? `· Roll: ${s.rollNumber}` : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{s.fullName}</p>
                    <p className="text-slate-600">
                      {s.courseTitle} · Attendance: <strong className="font-mono">{s.attendancePercent}%</strong> · Fee:{' '}
                      <span className="font-mono">
                        INR {s.feePaid.toLocaleString('en-IN')} / {s.feeTotal.toLocaleString('en-IN')}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void downloadStudentIdCard({
                          enrollmentNo: s.enrollmentNo,
                          registrationNo: s.registrationNo,
                          courseCode: s.courseCode,
                          academicSession: s.academicSession,
                          centreCode: s.centreCode || data.franchise?.centerCode,
                          fatherName: s.fatherName,
                          fullName: s.fullName,
                          courseTitle: s.courseTitle,
                          batchName: 'Centre Batch',
                          admissionDate: s.admissionDate,
                          photoData: s.photoData,
                          format: 'CR80',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      ID Card
                    </button>
                    <button
                      type="button"
                      onClick={() => void markCentreAttendance(s.id, 'present')}
                      className="rounded-lg bg-emerald-700 px-2.5 py-1.5 font-semibold text-white hover:bg-emerald-800"
                    >
                      Present
                    </button>
                    <button
                      type="button"
                      onClick={() => void markCentreAttendance(s.id, 'absent')}
                      className="rounded-lg border border-slate-300 px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Absent
                    </button>
                    <button
                      type="button"
                      onClick={() => setFeeStudentId(s.id)}
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 font-semibold text-blue-800 hover:bg-blue-100"
                    >
                      Collect Fee
                    </button>
                    <button
                      type="button"
                      onClick={() => void requestCert(s.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 font-semibold text-white hover:bg-slate-800"
                    >
                      <Award className="h-3.5 w-3.5" />
                      Request Cert
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'register' && (
        <form onSubmit={registerCentreStudent} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <UserPlus className="h-4 w-4 text-blue-700" />
            Direct Centre Student Admission & Login Provisioning
          </h3>
          <p className="text-xs text-slate-600">
            Registers the student exclusively under{' '}
            <span className="font-mono font-bold text-blue-700">{data.franchise?.centerCode}</span>,
            generates Student ID & Roll Number, and issues a one-time temporary portal password.
          </p>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 text-xs">
            <div className="sm:col-span-2 lg:col-span-1">
              <label className="font-semibold text-slate-700">Course Program</label>
              <select
                required
                value={regForm.courseId}
                onChange={(e) => setRegForm({ ...regForm, courseId: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {coursesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} (INR {c.feesInr})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">Student Full Name</label>
              <input
                required
                type="text"
                value={regForm.fullName}
                onChange={(e) => setRegForm({ ...regForm, fullName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Father's Name</label>
              <input
                required
                type="text"
                value={regForm.fatherName}
                onChange={(e) => setRegForm({ ...regForm, fatherName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Mother's Name</label>
              <input
                type="text"
                value={regForm.motherName}
                onChange={(e) => setRegForm({ ...regForm, motherName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Date of Birth</label>
              <input
                required
                type="date"
                value={regForm.dob}
                onChange={(e) => setRegForm({ ...regForm, dob: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Gender</label>
              <select
                value={regForm.gender}
                onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700">10-Digit Mobile</label>
              <input
                required
                type="tel"
                value={regForm.mobile}
                onChange={(e) => setRegForm({ ...regForm, mobile: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Email Address</label>
              <input
                required
                type="email"
                value={regForm.email}
                onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">Last Qualification</label>
              <input
                type="text"
                value={regForm.qualification}
                onChange={(e) => setRegForm({ ...regForm, qualification: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="font-semibold text-slate-700">Residential Address</label>
              <input
                type="text"
                value={regForm.address}
                onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-700">PIN Code</label>
              <input
                type="text"
                value={regForm.pinCode}
                onChange={(e) => setRegForm({ ...regForm, pinCode: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Enroll Student & Generate Login Credentials
          </button>
        </form>
      )}

      {tab === 'exams' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <FileText className="h-4 w-4 text-blue-700" />
            Centre Examination & Admit Card Records
          </h3>
          {centreExams.length === 0 ? (
            <p className="mt-3 text-sm text-slate-500">No examinations scheduled for centre students yet.</p>
          ) : (
            <div className="mt-4 space-y-2.5 text-xs">
              {centreExams.map((ex) => {
                const st = studentMap.get(ex.studentId);
                return (
                  <div key={ex.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5">
                    <div>
                      <p className="font-mono font-bold text-blue-700">
                        Roll: {ex.rollNumber} · Admit: {ex.admitCardCode}
                      </p>
                      <p className="text-sm font-bold text-slate-900">
                        {st?.fullName || `Student #${ex.studentId}`} — {ex.examName}
                      </p>
                      <p className="text-slate-600">
                        {ex.examDate} ({ex.examTiming || '10 AM'}) · Status: <strong className="uppercase">{ex.resultStatus}</strong>
                        {ex.resultApproved ? ` (${ex.obtainedMarks}/${ex.maxMarks}, Grade ${ex.grade})` : ''}
                      </p>
                    </div>
                    {st && ex.admitApproved !== false && (
                      <button
                        type="button"
                        onClick={() =>
                          void downloadAdmitCard({
                            studentName: st.fullName,
                            enrollmentNo: st.enrollmentNo,
                            fatherName: st.fatherName,
                            courseTitle: st.courseTitle,
                            academicSession: st.academicSession,
                            examName: ex.examName,
                            examDate: ex.examDate,
                            examTiming: ex.examTiming,
                            examCenter: ex.examCenter,
                            rollNumber: ex.rollNumber,
                            admitCardCode: ex.admitCardCode,
                            photoData: st.photoData,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Admit Card PDF
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'payments' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <CreditCard className="h-4 w-4 text-blue-700" />
              Centre Payment & Commission Ledger
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Receipt</th>
                    <th className="py-2">Fee Type</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="py-2 text-right">Commission</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 font-mono font-bold text-blue-700">{p.receiptNo}</td>
                      <td className="py-2">{p.feeType}</td>
                      <td className="py-2 text-right font-mono">INR {p.amountInr.toLocaleString('en-IN')}</td>
                      <td className="py-2 text-right font-mono text-emerald-700">
                        INR {p.commissionInr.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Ticket className="h-4 w-4 text-blue-700" />
              Head Office Support Desk
            </h3>
            <form onSubmit={submitTicket} className="mt-3 space-y-2.5">
              <input
                required
                type="text"
                placeholder="Subject"
                value={ticketSubject}
                onChange={(e) => setTicketSubject(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={2}
                placeholder="Message to Dhubri Head Office"
                value={ticketMessage}
                onChange={(e) => setTicketMessage(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Send Ticket
              </button>
            </form>
            <div className="mt-4 space-y-2 text-xs">
              {data.tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                  <div className="flex justify-between font-semibold">
                    <span className="font-mono text-blue-700">{t.ticketNo}</span>
                    <span className="uppercase">{t.status}</span>
                  </div>
                  <p className="mt-0.5 font-bold text-slate-900">{t.subject}</p>
                  {t.adminReply && <p className="text-emerald-700">Reply: {t.adminReply}</p>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <KeyRound className="h-4 w-4 text-blue-700" />
            Change Franchise Owner Password
          </h3>
          <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
            <input
              type="password"
              placeholder="Current Password (optional if already verified)"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={12}
              placeholder="New Password (min 12 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <PasswordStrengthMeter password={newPassword} />
            <button
              type="submit"
              disabled={!evaluatePasswordStrength(newPassword).valid}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Update Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

// ==================== OFFICE / STAFF DASHBOARD ====================
export function StaffDashboard() {
  const { authFetch, user } = useAuth();
  const [tab, setTab] = useState<'workspace' | 'leaves' | 'reports' | 'security'>('workspace');
  const [data, setData] = useState<{
    applications: Array<{
      id: number;
      applicationId: string;
      fullName: string;
      mobile: string;
      districtName: string;
      qualification: string;
      status: string;
      courseTitle: string;
    }>;
    students: Array<{
      id: number;
      enrollmentNo: string;
      fullName: string;
      courseTitle: string;
      attendancePercent: number;
      feeTotal: number;
      feePaid: number;
    }>;
    tasks: Array<{
      id: number;
      title: string;
      description: string;
      priority: string;
      dueDate: string;
      status: string;
    }>;
    tickets: Array<{ id: number; ticketNo: string; subject: string; status: string; adminReply: string }>;
    leaves?: StaffLeaveRequestItem[];
    workReports?: StaffWorkReportItem[];
  } | null>(null);
  const [msg, setMsg] = useState('');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeSummary, setNoticeSummary] = useState('');

  // Leave request form
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [fromDate, setFromDate] = useState(new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  // Work report form
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [reportTitle, setReportTitle] = useState('');
  const [tasksCompleted, setTasksCompleted] = useState('5');
  const [reportSummary, setReportSummary] = useState('');

  // Password form
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch('/api/staff/dashboard');
    if (res.ok) setData(await res.json());
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function verifyApplication(id: number, status: 'under_review' | 'document_verified') {
    const res = await authFetch('/api/staff/verify-application', {
      method: 'POST',
      body: JSON.stringify({
        id,
        status,
        remarks:
          status === 'document_verified'
            ? 'Documents verified by Office Staff. Ready for Admin admission approval.'
            : 'Application moved to review queue.',
      }),
    });
    if (res.ok) {
      setMsg(`Application marked as ${status.replace('_', ' ')}.`);
      void load();
    }
  }

  async function markAttendance(studentId: number, status: 'present' | 'absent') {
    const res = await authFetch('/api/staff/attendance', {
      method: 'POST',
      body: JSON.stringify({ studentId, status }),
    });
    if (res.ok) {
      setMsg('Attendance recorded.');
      void load();
    }
  }

  async function updateTask(id: number, status: string) {
    const res = await authFetch(`/api/staff/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) void load();
  }

  async function publishNotice(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/notifications', {
      method: 'POST',
      body: JSON.stringify({
        title: noticeTitle,
        category: 'Announcement',
        summary: noticeSummary,
      }),
    });
    if (res.ok) {
      setNoticeTitle('');
      setNoticeSummary('');
      setMsg('Notice published.');
      void load();
    }
  }

  async function submitLeaveRequest(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/staff/leaves', {
      method: 'POST',
      body: JSON.stringify({ leaveType, fromDate, toDate, reason: leaveReason }),
    });
    const json = await res.json();
    if (res.ok) {
      setLeaveReason('');
      setMsg('Leave request submitted for Office Manager approval.');
      void load();
    } else {
      setMsg(json.error || 'Unable to submit leave request.');
    }
  }

  async function submitWorkReport(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/staff/work-reports', {
      method: 'POST',
      body: JSON.stringify({
        reportDate,
        title: reportTitle,
        tasksCompleted: Number(tasksCompleted),
        summary: reportSummary,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setReportTitle('');
      setReportSummary('');
      setMsg('Daily work report submitted.');
      void load();
    } else {
      setMsg(json.error || 'Unable to submit work report.');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!evaluatePasswordStrength(newPassword).valid) {
      setMsg('Password must meet all 5 security rules.');
      return;
    }
    const res = await authFetch('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) {
      setCurrentPassword('');
      setNewPassword('');
    }
  }

  if (!data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Loading Staff Workspace...
      </div>
    );
  }

  const leaves = data.leaves || [];
  const workReports = data.workReports || [];

  return (
    <div className="space-y-6">
      {/* Staff Profile Summary Banner */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold text-blue-700">
              Staff ID: {user?.userCode || 'SPI/STA'} · @{user?.username || 'staff'} · {user?.department || 'Operations'}
            </p>
            <h2 className="mt-0.5 font-display text-lg font-bold text-slate-950">
              {user?.designation || 'Institutional Staff Member'}
            </h2>
            {user?.assignedResponsibilities && (
              <p className="mt-0.5 text-xs text-slate-600">Responsibilities: {user.assignedResponsibilities}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1">
            {[
              { id: 'workspace', label: 'Verification, Attendance & Tasks' },
              { id: 'leaves', label: `Leave Requests (${leaves.length})` },
              { id: 'reports', label: `Work Reports (${workReports.length})` },
              { id: 'security', label: 'Password' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  tab === t.id ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600 hover:text-slate-950'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-xs font-medium text-blue-900">
          {msg}
        </div>
      )}

      {tab === 'workspace' && (
        <div className="space-y-6">
          {/* Document Verification Queue */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <FileCheck className="h-4 w-4 text-blue-700" />
              Admission Document Verification Queue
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
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.applications.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 font-mono font-semibold text-blue-700">{a.applicationId}</td>
                      <td className="py-2.5 font-medium text-slate-900">{a.fullName}</td>
                      <td className="py-2.5 text-slate-600">{a.courseTitle}</td>
                      <td className="py-2.5">{a.districtName}</td>
                      <td className="py-2.5 font-semibold uppercase">{a.status.replace('_', ' ')}</td>
                      <td className="py-2.5 text-right">
                        {a.status !== 'approved' && (
                          <div className="inline-flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => void verifyApplication(a.id, 'under_review')}
                              className="rounded border border-slate-300 px-2.5 py-1 hover:bg-slate-50"
                            >
                              Review
                            </button>
                            <button
                              type="button"
                              onClick={() => void verifyApplication(a.id, 'document_verified')}
                              className="rounded bg-blue-700 px-2.5 py-1 font-semibold text-white hover:bg-blue-800"
                            >
                              Verify Docs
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

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Student Attendance */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <h2 className="font-display text-base font-bold text-slate-950">
                Student Attendance & Fee Status
              </h2>
              <div className="mt-4 space-y-2.5">
                {data.students.map((s) => (
                  <div
                    key={s.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3.5 text-xs"
                  >
                    <div>
                      <p className="font-mono font-bold text-blue-700">{s.enrollmentNo}</p>
                      <p className="text-sm font-bold text-slate-900">{s.fullName}</p>
                      <p className="text-slate-600">
                        {s.courseTitle} · Attendance: <span className="font-mono">{s.attendancePercent}%</span>
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void markAttendance(s.id, 'present')}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
                      >
                        Mark Present
                      </button>
                      <button
                        type="button"
                        onClick={() => void markAttendance(s.id, 'absent')}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Absent
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Assigned Tasks + Publish Notice */}
            <div className="space-y-6 lg:col-span-5">
              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                  <CheckSquare className="h-4 w-4 text-blue-700" />
                  Assigned Office Tasks
                </h2>
                <div className="mt-3 space-y-2.5 text-xs">
                  {data.tasks.map((t) => (
                    <div key={t.id} className="rounded-lg border border-slate-200 p-3">
                      <p className="font-bold text-slate-900">{t.title}</p>
                      <p className="mt-1 text-slate-600">{t.description}</p>
                      <div className="mt-2 flex items-center justify-between">
                        <span className="font-mono text-slate-500">Due: {t.dueDate}</span>
                        <select
                          value={t.status}
                          onChange={(e) => void updateTask(t.id, e.target.value)}
                          className="rounded border border-slate-300 px-2 py-1 text-xs"
                        >
                          <option value="pending">Pending</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                  <Bell className="h-4 w-4 text-blue-700" />
                  Quick Announcement
                </h2>
                <form onSubmit={publishNotice} className="mt-3 space-y-2.5">
                  <input
                    required
                    type="text"
                    placeholder="Notice Headline"
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    required
                    rows={2}
                    placeholder="Summary"
                    value={noticeSummary}
                    onChange={(e) => setNoticeSummary(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Publish Notice
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'leaves' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={submitLeaveRequest} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <CalendarClock className="h-4 w-4 text-blue-700" />
              Apply for Leave
            </h3>
            <select
              value={leaveType}
              onChange={(e) => setLeaveType(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option>Casual Leave</option>
              <option>Medical / Sick Leave</option>
              <option>Earned Leave</option>
              <option>Academic Duty Leave</option>
            </select>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-600">From Date</label>
                <input
                  required
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">To Date</label>
                <input
                  required
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <textarea
              required
              rows={3}
              placeholder="Reason for leave"
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800">
              Submit Leave Request
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="font-display text-base font-bold text-slate-950">My Leave History</h3>
            <div className="mt-3 space-y-2.5 text-xs">
              {leaves.length === 0 ? (
                <p className="text-slate-500">No leave requests submitted.</p>
              ) : (
                leaves.map((l) => (
                  <div key={l.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex justify-between font-bold">
                      <span>{l.leaveType}</span>
                      <span className="uppercase text-blue-700">{l.status}</span>
                    </div>
                    <p className="mt-0.5 font-mono text-slate-600">
                      {l.fromDate} → {l.toDate}
                    </p>
                    <p className="mt-1 text-slate-700">{l.reason}</p>
                    {l.reviewNote && <p className="mt-1 text-emerald-700">Note: {l.reviewNote}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'reports' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={submitWorkReport} className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 lg:col-span-5">
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <ClipboardCheck className="h-4 w-4 text-blue-700" />
              Submit Daily Work Report
            </h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-600">Date</label>
                <input
                  required
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600">Tasks Completed</label>
                <input
                  required
                  type="number"
                  min={0}
                  value={tasksCompleted}
                  onChange={(e) => setTasksCompleted(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <input
              required
              type="text"
              placeholder="Report Headline (e.g. Verified 12 Admission Files)"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              required
              rows={3}
              placeholder="Summary of tasks & pending handoffs"
              value={reportSummary}
              onChange={(e) => setReportSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button type="submit" className="w-full rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800">
              Submit Work Report
            </button>
          </form>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h3 className="font-display text-base font-bold text-slate-950">Submitted Daily Reports</h3>
            <div className="mt-3 space-y-2.5 text-xs">
              {workReports.length === 0 ? (
                <p className="text-slate-500">No work reports submitted yet.</p>
              ) : (
                workReports.map((r) => (
                  <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                    <div className="flex justify-between font-bold">
                      <span>{r.title}</span>
                      <span className="uppercase text-emerald-700">{r.status}</span>
                    </div>
                    <p className="font-mono text-slate-500">
                      {r.reportDate} · Tasks Completed: {r.tasksCompleted}
                    </p>
                    <p className="mt-1 text-slate-700">{r.summary}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="max-w-lg rounded-xl border border-slate-200 bg-white p-6">
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <KeyRound className="h-4 w-4 text-blue-700" />
            Change Staff Portal Password
          </h3>
          <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
            <input
              type="password"
              placeholder="Current Password (optional)"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              minLength={12}
              placeholder="New Password (min 12 chars)"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <PasswordStrengthMeter password={newPassword} />
            <button
              type="submit"
              disabled={!evaluatePasswordStrength(newPassword).valid}
              className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              Update Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
