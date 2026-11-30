import React, { useState, useEffect, useCallback } from 'react';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileCheck,
  FileText,
  KeyRound,
  LogIn,
  LogOut,
  MonitorSmartphone,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Ticket,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import type {
  DistrictItem,
  MigrationCertificateItem,
  PageView,
  SubjectMarkItem,
} from '../types.ts';
import {
  CertificateCardPreview,
  downloadAdmitCard,
  downloadMarksheetPdf,
  downloadMigrationPdf,
  downloadRegistrationPdf,
  downloadStudentIdCard,
} from './DocumentGenerators.tsx';
import {
  ForcedPasswordChangeModal,
  PasswordStrengthMeter,
  evaluatePasswordStrength,
} from './PasswordStrengthMeter.tsx';
import { StaffDashboard, FranchiseDashboard } from './StaffAndFranchiseDashboards.tsx';
import { AdminDashboard } from './AdminDashboard.tsx';

interface SampleProfile {
  uid: string;
  email: string;
  fullName: string;
  role: string;
}

const ADMIN_CONSOLE_ROLES = new Set([
  'super_admin',
  'admin',
  'state_admin',
  'exam_controller',
  'office_manager',
  'admission_officer',
  'accountant',
  'district_coordinator',
]);

export function PortalRouter({
  districts,
  onNavigate,
}: {
  districts: DistrictItem[];
  onNavigate: (view: PageView) => void;
}) {
  const {
    user,
    authFetch,
    updateLocalUser,
    logout,
    idleWarningSecondsLeft,
    inactivityMinutes,
    extendSession,
    revalidateSession,
    sessionNotice,
    clearSessionNotice,
  } = useAuth();

  useEffect(() => {
    if (user) {
      void revalidateSession();
    }
  }, [user, revalidateSession]);

  if (!user) {
    return (
      <PortalAuthScreen
        districts={districts}
        sessionNotice={sessionNotice}
        onDismissNotice={clearSessionNotice}
      />
    );
  }

  const roleLabel: Record<string, string> = {
    student: 'Student Portal',
    staff: 'Staff Portal',
    franchise: 'Franchise Owner Portal',
    district_coordinator: 'District Coordinator Console',
    accountant: 'Accountant & Finance Console',
    admission_officer: 'Admission Officer Console',
    office_manager: 'Office Manager Console',
    exam_controller: 'Examination Controller Console',
    admin: 'Institute Administrator Console',
    state_admin: 'Management Administrator Console',
    super_admin: 'Head Office Super Admin Console',
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {user.mustChangePassword && (
        <ForcedPasswordChangeModal
          userEmail={user.email}
          userCode={user.userCode}
          authFetch={authFetch}
          onCompleted={() => {
            updateLocalUser({ mustChangePassword: false });
            void revalidateSession();
          }}
          onLogout={() => void logout(false, 'Signed out before completing mandatory password change.')}
        />
      )}

      {/* Inactivity Session Expiry Warning Modal */}
      {idleWarningSecondsLeft !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-amber-100 p-2 text-amber-800">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-950">
                  Session Expiring Due to Inactivity
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  For institutional data security, your portal session will automatically sign out in{' '}
                  <span className="font-mono font-bold text-red-700">{idleWarningSecondsLeft}s</span>.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => void logout(false, 'Signed out from inactivity warning.')}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Sign Out Now
              </button>
              <button
                type="button"
                onClick={() => void extendSession()}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Continue Session
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Portal Identity & Session Security Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-blue-700">
            <span>{roleLabel[user.role] || 'Portal'}</span>
            {user.userCode && (
              <span className="rounded bg-blue-50 px-2 py-0.5 font-mono font-bold text-blue-800">
                {user.userCode}
              </span>
            )}
            {user.username && (
              <span className="font-mono text-slate-500">@{user.username}</span>
            )}
            <span className="text-slate-500">· {user.email}</span>
            {user.isSample ? <span className="text-amber-700">· Sample Preview</span> : null}
          </div>
          <h1 className="mt-0.5 font-display text-xl font-bold text-slate-950">
            Welcome, {user.fullName}
          </h1>
          <p className="mt-0.5 text-[11px] text-slate-500">
            {user.designation ? `${user.designation}` : 'Authorized User'}
            {user.department ? ` (${user.department})` : ''} · Server-verified session · Auto-logout after {inactivityMinutes} min inactivity
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Public Website
          </button>
          <button
            type="button"
            onClick={() => void logout(true, 'Signed out from all active devices.')}
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100"
          >
            Sign Out All Devices
          </button>
          <button
            type="button"
            onClick={() => void logout(false)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {!user.mustChangePassword && (
        <>
          {user.role === 'student' && <StudentDashboard />}
          {user.role === 'franchise' && <FranchiseDashboard />}
          {user.role === 'staff' && <StaffDashboard />}
          {ADMIN_CONSOLE_ROLES.has(user.role) && <AdminDashboard />}
        </>
      )}
    </div>
  );
}

function PortalAuthScreen({
  districts,
  sessionNotice,
  onDismissNotice,
}: {
  districts: DistrictItem[];
  sessionNotice: string;
  onDismissNotice: () => void;
}) {
  const { signInWithGoogle, setSession } = useAuth();
  const [tab, setTab] = useState<'login' | 'register' | 'reset' | 'claim_admin'>('login');
  const [loginMode, setLoginMode] = useState<'credentials' | 'student_roll'>('credentials');
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [sampleProfiles, setSampleProfiles] = useState<SampleProfile[]>([]);

  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [districtName, setDistrictName] = useState('Dhubri');
  const [endOnBrowserClose, setEndOnBrowserClose] = useState(false);

  // Student Roll + DOB + OTP login state
  const [rollNumber, setRollNumber] = useState('');
  const [studentDob, setStudentDob] = useState('');
  const [rollOtpSent, setRollOtpSent] = useState(false);
  const [rollOtp, setRollOtp] = useState('');
  const [rollOtpInfo, setRollOtpInfo] = useState('');

  // 2FA Challenge state
  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpHint, setOtpHint] = useState('');

  // Password Reset OTP state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetOtp, setResetOtp] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetInfo, setResetInfo] = useState('');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data) => {
        setAdminClaimed(Boolean(data.adminClaimed));
        setSampleProfiles(data.sampleProfiles || []);
      })
      .catch(() => {});
  }, []);

  async function handleGoogleLogin() {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed or was cancelled.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password, rememberSession: !endOnBrowserClose }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Sign in failed.');
      } else if (json.requires2FA) {
        setChallengeId(json.challengeId);
        setOtpHint(json.previewOtpHint || '');
      } else {
        setSession(json.token, json.user, !endOnBrowserClose);
      }
    } catch {
      setError('Unable to reach authentication service.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestRollOtp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setRollOtpInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-roll-login/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rollNumber, dob: studentDob }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Unable to verify Roll Number & Date of Birth.');
      } else {
        setRollOtpSent(true);
        setRollOtpInfo(
          `${json.message}${json.previewOtpHint ? ` (Preview OTP: ${json.previewOtpHint})` : ''}`
        );
      }
    } catch {
      setError('Unable to reach student verification service.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmRollOtp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-roll-login/confirm', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rollNumber,
          dob: studentDob,
          otp: rollOtp,
          rememberSession: !endOnBrowserClose,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Invalid OTP code.');
      } else {
        setSession(json.token, json.user, !endOnBrowserClose);
      }
    } catch {
      setError('Unable to confirm student OTP.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2FA(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/verify-2fa', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code: otpCode, rememberSession: !endOnBrowserClose }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Invalid verification code.');
      else setSession(json.token, json.user, !endOnBrowserClose);
    } catch {
      setError('Unable to verify two-factor code.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, phone, districtName, password }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Registration failed.');
      else setSession(json.token, json.user, true);
    } catch {
      setError('Unable to register right now.');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setResetInfo('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password-reset/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: resetIdentifier }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Unable to request OTP.');
      } else {
        setResetStep('confirm');
        setResetInfo(
          `${json.message}${json.previewOtpHint ? ` (Dev verification code: ${json.previewOtpHint})` : ''}`
        );
      }
    } catch {
      setError('Unable to initiate password reset.');
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmResetOtp(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!evaluatePasswordStrength(resetNewPassword).valid) {
      setError('New password must satisfy all 5 security rules (12+ chars, upper, lower, digit, symbol).');
      return;
    }
    setLoading(true);
    try {
      const res = await fetch('/api/auth/password-reset/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: resetIdentifier,
          otp: resetOtp,
          newPassword: resetNewPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Password reset failed.');
      } else {
        setTab('login');
        setResetStep('request');
        setResetOtp('');
        setResetNewPassword('');
        setResetInfo('');
        setError('');
      }
    } catch {
      setError('Unable to confirm password reset.');
    } finally {
      setLoading(false);
    }
  }

  async function handleClaimAdmin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/claim-admin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Admin initialization failed.');
      else setSession(json.token, json.user, true);
    } catch {
      setError('Unable to initialize administrator account.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoPreview(uid: string) {
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/demo-preview', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid }),
      });
      const json = await res.json();
      if (!res.ok) setError(json.error || 'Preview unavailable.');
      else setSession(json.token, json.user, true);
    } catch {
      setError('Failed to open sample preview.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      {sessionNotice && (
        <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs font-medium text-amber-950">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
            <span>{sessionNotice}</span>
          </div>
          <button type="button" onClick={onDismissNotice} className="font-bold underline">
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Auth Card */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-7">
          <p className="text-xs font-semibold text-blue-700">
            Secured Multi-Role Portal · Success Point Educational Institute
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-slate-950">
            Sign In to Institutional Portals
          </h1>

          {/* Google Sign-In */}
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleLogin}
            className="mt-5 flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            <LogIn className="h-4 w-4 text-blue-700" />
            Continue with Google Sign-In
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or use portal credentials</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          {/* Mode Tabs */}
          <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setChallengeId('');
                setError('');
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ${
                tab === 'login' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              Portal Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError('');
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ${
                tab === 'register' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              Registration
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('reset');
                setError('');
              }}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ${
                tab === 'reset' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'
              }`}
            >
              Reset Password
            </button>
            {!adminClaimed && (
              <button
                type="button"
                onClick={() => {
                  setTab('claim_admin');
                  setError('');
                }}
                className={`flex-1 whitespace-nowrap rounded-md px-3 py-2 text-xs font-semibold ${
                  tab === 'claim_admin' ? 'bg-white text-blue-700 shadow-xs' : 'text-blue-700'
                }`}
              >
                Admin Setup
              </button>
            )}
          </div>

          {error && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {tab === 'login' && !challengeId && (
            <div className="mt-5 space-y-4">
              {/* Sub-mode Toggle: Portal Credentials vs Student Roll + DOB + OTP */}
              <div className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('credentials');
                    setError('');
                  }}
                  className={`rounded-md px-3 py-1.5 font-semibold ${
                    loginMode === 'credentials' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Email / Username / ID
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMode('student_roll');
                    setError('');
                  }}
                  className={`rounded-md px-3 py-1.5 font-semibold ${
                    loginMode === 'student_roll' ? 'bg-blue-700 text-white' : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  Student Roll + DOB + OTP
                </button>
              </div>

              {loginMode === 'credentials' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Email, Username, User ID, or Student ID
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="e.g. email, username, SPI/SA/0001, or SPI/DHB/2026/00001"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">Password</label>
                    <input
                      required
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input
                      type="checkbox"
                      checked={endOnBrowserClose}
                      onChange={(e) => setEndOnBrowserClose(e.target.checked)}
                    />
                    Sign out automatically when this browser session closes (shared computer mode)
                  </label>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {loading ? 'Signing In...' : 'Sign In'}
                  </button>
                </form>
              ) : (
                <div className="space-y-4">
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                    Students may sign in using their official Roll Number, Date of Birth, and a mandatory
                    verified 6-digit OTP sent to their registered mobile & email.
                  </div>

                  {rollOtpInfo && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-900">
                      {rollOtpInfo}
                    </div>
                  )}

                  {!rollOtpSent ? (
                    <form onSubmit={handleRequestRollOtp} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Examination Roll Number
                        </label>
                        <input
                          required
                          type="text"
                          placeholder="e.g. SPEI-DCA-26041"
                          value={rollNumber}
                          onChange={(e) => setRollNumber(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm uppercase focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          Date of Birth
                        </label>
                        <input
                          required
                          type="date"
                          value={studentDob}
                          onChange={(e) => setStudentDob(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                      >
                        {loading ? 'Verifying Record...' : 'Verify Roll & DOB and Send OTP'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleConfirmRollOtp} className="space-y-3.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700">
                          6-Digit Student Login OTP
                        </label>
                        <input
                          required
                          type="text"
                          maxLength={6}
                          placeholder="Enter 6-digit OTP"
                          value={rollOtp}
                          onChange={(e) => setRollOtp(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRollOtpSent(false);
                            setRollOtp('');
                            setRollOtpInfo('');
                          }}
                          className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Back
                        </button>
                        <button
                          type="submit"
                          disabled={loading}
                          className="flex-1 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
                        >
                          {loading ? 'Signing In...' : 'Verify OTP & Enter Student Portal'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'login' && challengeId && (
            <form onSubmit={handleVerify2FA} className="mt-5 space-y-4">
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-900">
                <p className="font-semibold">Two-Factor Authentication Required</p>
                <p className="mt-1">
                  Enter the 6-digit verification code or a single-use backup recovery code (e.g. SPI-XXXX-XXXX).
                  {otpHint ? (
                    <>
                      {' '}
                      Dev OTP hint: <span className="font-mono font-bold">{otpHint}</span>
                    </>
                  ) : null}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  6-Digit OTP or Single-Use Recovery Code
                </label>
                <input
                  required
                  type="text"
                  maxLength={24}
                  placeholder="6-digit OTP or SPI-XXXX-XXXX"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Verify & Open Console
              </button>
            </form>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegister} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Full Name</label>
                  <input
                    required
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">10-Digit Mobile</label>
                  <input
                    required
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Email</label>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">District</label>
                  <select
                    value={districtName}
                    onChange={(e) => setDistrictName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                  >
                    {districts.map((d) => (
                      <option key={d.id} value={d.name}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Create Strong Password (12+ chars, upper, lower, digit, special char)
                </label>
                <input
                  required
                  type="password"
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <PasswordStrengthMeter password={password} />
              </div>
              <button
                type="submit"
                disabled={loading || !evaluatePasswordStrength(password).valid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <UserPlus className="h-4 w-4" />
                Create Student Account
              </button>
            </form>
          )}

          {tab === 'reset' && (
            <div className="mt-5 space-y-4">
              {resetInfo && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                  {resetInfo}
                </div>
              )}
              {resetStep === 'request' ? (
                <form onSubmit={handleRequestResetOtp} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      Registered Email, Username, or User ID
                    </label>
                    <input
                      required
                      type="text"
                      placeholder="Email, username, or SPI/... ID"
                      value={resetIdentifier}
                      onChange={(e) => setResetIdentifier(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Send Password Reset OTP
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmResetOtp} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">6-Digit OTP</label>
                    <input
                      required
                      type="text"
                      maxLength={6}
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      New Password (min 12 chars, complexity enforced)
                    </label>
                    <input
                      required
                      type="password"
                      minLength={12}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
                    />
                    <PasswordStrengthMeter password={resetNewPassword} />
                  </div>
                  <button
                    type="submit"
                    disabled={loading || !evaluatePasswordStrength(resetNewPassword).valid}
                    className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    Verify OTP & Reset Password
                  </button>
                </form>
              )}
            </div>
          )}

          {tab === 'claim_admin' && !adminClaimed && (
            <form onSubmit={handleClaimAdmin} className="mt-5 space-y-3.5">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                First-time setup: claim the Head Office Super Administrator password (with 2FA enabled).
                This form locks automatically once claimed.
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Administrator Name</label>
                <input
                  required
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Dr. Anirban Choudhury"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Admin Email</label>
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Admin Password (min 12 chars, complexity enforced)
                </label>
                <input
                  required
                  type="password"
                  minLength={12}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-700 focus:outline-none"
                />
                <PasswordStrengthMeter password={password} />
              </div>
              <button
                type="submit"
                disabled={loading || !evaluatePasswordStrength(password).valid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Shield className="h-4 w-4" />
                Claim & Initialize Admin Account
              </button>
            </form>
          )}
        </div>

        {/* Sample Role Preview Panel */}
        <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 lg:col-span-5">
          <div>
            <p className="text-xs font-semibold text-blue-700">Sample Data Preview</p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-950">
              Explore Role Dashboards
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Preview realistic sample accounts below without entering credentials. To access the
              Head Office Super Admin Console, sign in with Google as the project owner or claim the
              admin password.
            </p>
          </div>

          <div className="space-y-2.5">
            {sampleProfiles.map((p) => (
              <button
                key={p.uid}
                type="button"
                disabled={loading}
                onClick={() => handleDemoPreview(p.uid)}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3.5 text-left transition-colors hover:border-blue-700"
              >
                <div>
                  <p className="text-xs font-semibold uppercase text-blue-700">
                    {p.role.replace('_', ' ')} · Sample
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{p.fullName}</p>
                  <p className="text-xs text-slate-500">{p.email}</p>
                </div>
                <Users className="h-4 w-4 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// ==================== STUDENT DASHBOARD ====================
interface StudentDashData {
  profile: {
    fullName: string;
    email: string;
    phone?: string;
    userCode?: string;
    username?: string;
  };
  recoveryCodesCount?: number;
  applications: Array<{
    id: number;
    applicationId: string;
    courseTitle: string;
    courseCategory: string;
    districtName: string;
    status: string;
    remarks: string;
  }>;
  enrollments: Array<{
    id: number;
    enrollmentNo: string;
    registrationNo?: string;
    admissionNo?: string;
    rollNumber?: string;
    courseCode?: string;
    academicSession?: string;
    centreCode?: string;
    fatherName?: string;
    motherName?: string;
    dob?: string;
    gender?: string;
    address?: string;
    districtName?: string;
    state?: string;
    pinCode?: string;
    mobile?: string;
    email?: string;
    qualification?: string;
    photoData?: string;
    signatureData?: string;
    courseId: number;
    courseTitle: string;
    courseCategory: string;
    courseMode: string;
    duration: string;
    batchName: string;
    admissionDate: string;
    attendancePercent: number;
    feeTotal: number;
    feePaid: number;
    status: string;
  }>;
  materials: Array<{
    id: number;
    title: string;
    materialType: string;
    description: string;
    resourceUrl: string;
    createdBy: string;
  }>;
  exams: Array<{
    id: number;
    examName: string;
    academicSession?: string;
    examDate: string;
    examTiming?: string;
    examCenter: string;
    rollNumber: string;
    subjects?: SubjectMarkItem[];
    maxMarks: number;
    obtainedMarks: number;
    percentage?: number;
    grade: string;
    resultStatus: string;
    admitApproved?: boolean;
    resultApproved?: boolean;
    resultVersion?: number;
    marksheetNo?: string;
    marksheetVerificationHash?: string;
    issuedDate?: string;
    admitCardCode: string;
  }>;
  payments: Array<{
    id: number;
    receiptNo: string;
    amountInr: number;
    paymentMode: string;
    transactionRef: string;
    feeType: string;
    status: string;
    paidAt: string;
  }>;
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
  migrations?: MigrationCertificateItem[];
  attendance: Array<{ id: number; date: string; status: string; markedBy: string; remarks: string }>;
  assignments: Array<{
    id: number;
    title: string;
    submissionNotes: string;
    status: string;
    grade: string;
    feedback: string;
  }>;
  tickets: Array<{
    id: number;
    ticketNo: string;
    subject: string;
    category: string;
    status: string;
    adminReply: string;
  }>;
  notifications: Array<{ id: number; title: string; category: string; summary: string; publishedAt: string }>;
}

function StudentDashboard() {
  const { authFetch, logout } = useAuth();
  const [data, setData] = useState<StudentDashData | null>(null);
  const [sessions, setSessions] = useState<Array<{ id: number; sessionId: string; ipAddress: string; userAgent: string; lastActivityAt: string }>>([]);
  const [tab, setTab] = useState<'overview' | 'profile' | 'academics' | 'fees' | 'documents' | 'support'>('overview');
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState('');

  // Fee payment form
  const [payAmount, setPayAmount] = useState('1600');
  const [payMode, setPayMode] = useState('Razorpay / UPI');

  // Assignment form
  const [assignTitle, setAssignTitle] = useState('');
  const [assignNotes, setAssignNotes] = useState('');

  // Migration application form
  const [migExamDetails, setMigExamDetails] = useState('Completed Final Internal Assessment (2026)');
  const [migLegalMode, setMigLegalMode] = useState<'direct_issue' | 'awarding_body_referral'>('direct_issue');

  // Ticket, Password & Recovery Codes
  const [ticketSubj, setTicketSubj] = useState('');
  const [ticketMsg, setTicketMsg] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, sessRes] = await Promise.all([
        authFetch('/api/student/dashboard'),
        authFetch('/api/auth/sessions'),
      ]);
      if (res.ok) setData(await res.json());
      if (sessRes.ok) {
        const sj = await sessRes.json();
        setSessions(sj.sessions || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handlePayFee(studentId: number) {
    setMsg('');
    const res = await authFetch('/api/student/pay-fee', {
      method: 'POST',
      body: JSON.stringify({
        studentId,
        amountInr: Number(payAmount),
        paymentMode: payMode,
        feeType: 'Tuition Installment',
      }),
    });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) void loadData();
  }

  async function handleSubmitAssignment(e: React.FormEvent, studentId: number) {
    e.preventDefault();
    const res = await authFetch('/api/student/assignments', {
      method: 'POST',
      body: JSON.stringify({ studentId, title: assignTitle, submissionNotes: assignNotes }),
    });
    if (res.ok) {
      setAssignTitle('');
      setAssignNotes('');
      setMsg('Assignment submitted to faculty.');
      void loadData();
    }
  }

  async function handleApplyMigration(e: React.FormEvent, studentId: number) {
    e.preventDefault();
    setMsg('');
    const res = await authFetch('/api/student/migrations', {
      method: 'POST',
      body: JSON.stringify({
        studentId,
        lastExamDetails: migExamDetails,
        legalMode: migLegalMode,
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setMsg(`Migration application ${json.migration.migrationNo} submitted.`);
      void loadData();
    } else {
      setMsg(json.error || 'Unable to submit migration request.');
    }
  }

  async function handleCreateTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject: ticketSubj, category: 'Student Helpdesk', message: ticketMsg }),
    });
    if (res.ok) {
      setTicketSubj('');
      setTicketMsg('');
      setMsg('Support ticket raised.');
      void loadData();
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!evaluatePasswordStrength(newPassword).valid) {
      setMsg('New password must satisfy all 5 security rules (12+ chars, upper, lower, digit, special char).');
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

  async function handleGenerateRecoveryCodes() {
    setMsg('');
    const res = await authFetch('/api/auth/recovery-codes/regenerate', { method: 'POST' });
    const json = await res.json();
    if (res.ok) {
      setGeneratedRecoveryCodes(json.recoveryCodes || []);
      setMsg(json.message || 'Recovery codes generated.');
      void loadData();
    } else {
      setMsg(json.error || 'Unable to generate recovery codes.');
    }
  }

  if (loading || !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
        Loading Student Portal...
      </div>
    );
  }

  const primaryEnrollment = data.enrollments[0];
  const migrations = data.migrations || [];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1.5">
        {[
          { id: 'overview', label: 'Overview & Admissions' },
          { id: 'profile', label: 'My Profile' },
          { id: 'academics', label: 'Materials, Classes & Assignments' },
          { id: 'fees', label: 'Fee Payment & History' },
          { id: 'documents', label: 'ID Card, Admit, Marksheet, Migration & Certs' },
          { id: 'support', label: 'Helpdesk & Security' },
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
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Student ID</p>
              <p className="mt-1 font-mono text-base font-bold text-blue-700">
                {primaryEnrollment ? primaryEnrollment.enrollmentNo : 'Pending Approval'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Attendance Rate</p>
              <p className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {primaryEnrollment ? `${primaryEnrollment.attendancePercent}%` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Fee Paid</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 tabular-nums">
                INR {(primaryEnrollment?.feePaid ?? 0).toLocaleString('en-IN')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Official Documents</p>
              <p className="mt-1 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                {data.certificates.length + migrations.length}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-950">
                Admission Applications
              </h2>
              {data.applications.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">No applications linked to this account yet.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.applications.map((a) => (
                    <div key={a.id} className="rounded-lg border border-slate-200 p-4 text-xs">
                      <div className="flex justify-between">
                        <span className="font-mono font-bold text-blue-700">{a.applicationId}</span>
                        <span className="font-semibold uppercase text-slate-900">
                          {a.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-bold text-slate-900">{a.courseTitle}</p>
                      <p className="mt-1 text-slate-600">{a.remarks}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-950">
                Recent Institutional Notices
              </h2>
              <div className="mt-4 divide-y divide-slate-200">
                {data.notifications.slice(0, 4).map((n) => (
                  <div key={n.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-xs text-slate-500">
                      {n.category} · {n.publishedAt}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900">{n.title}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'profile' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div className="flex items-center gap-4">
              {primaryEnrollment?.photoData ? (
                <img
                  src={primaryEnrollment.photoData}
                  alt={data.profile.fullName}
                  className="h-20 w-20 rounded-xl border border-slate-200 object-cover"
                />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-slate-200 bg-blue-50 text-blue-700">
                  <User className="h-8 w-8" />
                </div>
              )}
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700">
                  {primaryEnrollment?.enrollmentNo || data.profile.userCode || 'Student Account'}
                  {primaryEnrollment?.rollNumber ? ` · Roll: ${primaryEnrollment.rollNumber}` : ''}
                </p>
                <h2 className="mt-0.5 font-display text-xl font-bold text-slate-950">
                  {data.profile.fullName}
                </h2>
                <p className="text-xs text-slate-600">
                  @{data.profile.username || 'student'} · {data.profile.email} · {primaryEnrollment?.mobile || data.profile.phone || '—'}
                </p>
              </div>
            </div>
            {primaryEnrollment?.signatureData && (
              <div className="text-right">
                <p className="text-[10px] font-semibold uppercase text-slate-400">Digital Signature</p>
                <img
                  src={primaryEnrollment.signatureData}
                  alt="Student signature"
                  className="mt-1 h-10 rounded border border-slate-200 bg-white px-2"
                />
              </div>
            )}
          </div>

          {primaryEnrollment ? (
            <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
              {[
                { label: 'Student Enrollment ID', value: primaryEnrollment.enrollmentNo },
                { label: 'Roll Number', value: primaryEnrollment.rollNumber || 'Assigned prior to exam' },
                { label: 'Registration No', value: primaryEnrollment.registrationNo || '—' },
                { label: 'Admission No', value: primaryEnrollment.admissionNo || '—' },
                { label: 'Academic Session', value: primaryEnrollment.academicSession || '2026-27' },
                { label: 'Study Centre Code', value: primaryEnrollment.centreCode || 'DHB-HQ' },
                { label: 'Program / Course', value: `${primaryEnrollment.courseTitle} (${primaryEnrollment.courseCode || ''})` },
                { label: 'Batch & Admission Date', value: `${primaryEnrollment.batchName} · ${primaryEnrollment.admissionDate}` },
                { label: 'Qualification', value: primaryEnrollment.qualification || '—' },
                { label: "Father's Name", value: primaryEnrollment.fatherName || '—' },
                { label: "Mother's Name", value: primaryEnrollment.motherName || '—' },
                { label: 'Date of Birth & Gender', value: `${primaryEnrollment.dob || '—'} · ${primaryEnrollment.gender || '—'}` },
                { label: 'Address', value: primaryEnrollment.address || '—' },
                { label: 'District & State', value: `${primaryEnrollment.districtName || '—'}, ${primaryEnrollment.state || 'Assam'}` },
                { label: 'PIN Code', value: primaryEnrollment.pinCode || '—' },
              ].map((field) => (
                <div key={field.label} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold text-slate-500">{field.label}</p>
                  <p className="mt-0.5 font-medium text-slate-900">{field.value}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-600">
              Your complete academic profile will appear here once an admission application is approved.
            </p>
          )}
        </div>
      )}

      {tab === 'academics' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <BookOpen className="h-4 w-4 text-blue-700" />
                Online Study Materials & Classes
              </h2>
              {data.materials.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">Materials will appear once enrolled in an active batch.</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.materials.map((m) => (
                    <div key={m.id} className="rounded-lg border border-slate-200 p-4">
                      <p className="text-xs font-semibold text-blue-700">
                        {m.materialType} · {m.createdBy}
                      </p>
                      <h3 className="mt-1 text-sm font-bold text-slate-900">{m.title}</h3>
                      <p className="mt-1 text-xs text-slate-600">{m.description}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="font-display text-base font-bold text-slate-950">Attendance Log</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Date</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Marked By</th>
                      <th className="py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.attendance.map((a) => (
                      <tr key={a.id}>
                        <td className="py-2 font-mono">{a.date}</td>
                        <td className="py-2 font-semibold uppercase text-emerald-700">{a.status}</td>
                        <td className="py-2">{a.markedBy}</td>
                        <td className="py-2 text-slate-600">{a.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="space-y-6 lg:col-span-5">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <FileCheck className="h-4 w-4 text-blue-700" />
                Submit Assignment
              </h2>
              {primaryEnrollment ? (
                <form
                  onSubmit={(e) => handleSubmitAssignment(e, primaryEnrollment.id)}
                  className="mt-4 space-y-3"
                >
                  <input
                    required
                    type="text"
                    placeholder="Assignment Title"
                    value={assignTitle}
                    onChange={(e) => setAssignTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <textarea
                    required
                    rows={3}
                    placeholder="Submission summary / link"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    Submit Assignment
                  </button>
                </form>
              ) : (
                <p className="mt-2 text-xs text-slate-500">Enroll in a course to submit assignments.</p>
              )}

              <div className="mt-5 space-y-2.5">
                {data.assignments.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{a.title}</span>
                      <span>Grade: {a.grade}</span>
                    </div>
                    <p className="mt-1 text-slate-600">{a.submissionNotes}</p>
                    {a.feedback && <p className="mt-1 text-blue-700">Feedback: {a.feedback}</p>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'fees' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <CreditCard className="h-4 w-4 text-blue-700" />
              Online Fee Payment (Razorpay / UPI)
            </h2>
            {primaryEnrollment ? (
              <div className="mt-4 space-y-4">
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <p className="font-semibold text-slate-900">{primaryEnrollment.courseTitle}</p>
                  <p className="mt-1 font-mono">
                    Total: INR {primaryEnrollment.feeTotal.toLocaleString('en-IN')} · Paid: INR{' '}
                    {primaryEnrollment.feePaid.toLocaleString('en-IN')} · Due: INR{' '}
                    {Math.max(0, primaryEnrollment.feeTotal - primaryEnrollment.feePaid).toLocaleString('en-IN')}
                  </p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Amount (INR)</label>
                  <input
                    type="number"
                    min={100}
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Payment Mode</label>
                  <select
                    value={payMode}
                    onChange={(e) => setPayMode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option>Razorpay / UPI</option>
                    <option>Debit / Credit Card</option>
                    <option>NetBanking</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => handlePayFee(primaryEnrollment.id)}
                  className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Pay Fee & Generate Receipt
                </button>
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500">No active fee ledger found.</p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
            <h2 className="font-display text-base font-bold text-slate-950">Payment History</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2">Receipt No</th>
                    <th className="py-2">Type</th>
                    <th className="py-2">Mode</th>
                    <th className="py-2 text-right">Amount</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 font-mono font-semibold text-blue-700">{p.receiptNo}</td>
                      <td className="py-2.5">{p.feeType}</td>
                      <td className="py-2.5 text-slate-600">{p.paymentMode}</td>
                      <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                        INR {p.amountInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-2.5 text-right font-semibold uppercase text-emerald-700">
                        {p.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'documents' && (
        <div className="space-y-6">
          {/* Student ID Cards & Registration Letter */}
          {data.enrollments.map((enr) => (
            <div
              key={enr.id}
              className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-6 lg:flex-row lg:items-center"
            >
              <div>
                <p className="font-mono text-xs font-semibold text-blue-700">
                  ID: {enr.enrollmentNo} · Reg: {enr.registrationNo || enr.enrollmentNo} · Adm:{' '}
                  {enr.admissionNo || 'Active'}
                </p>
                <h3 className="mt-1 font-display text-lg font-bold text-slate-950">
                  {data.profile.fullName} — {enr.courseTitle}
                </h3>
                <p className="text-xs text-slate-600">
                  Session {enr.academicSession || '2026-27'} · Batch {enr.batchName} · Centre{' '}
                  {enr.centreCode || 'DHB-HQ'} · Admitted {enr.admissionDate}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void downloadStudentIdCard({
                      enrollmentNo: enr.enrollmentNo,
                      registrationNo: enr.registrationNo,
                      admissionNo: enr.admissionNo,
                      courseCode: enr.courseCode,
                      academicSession: enr.academicSession,
                      centreCode: enr.centreCode,
                      fatherName: enr.fatherName,
                      fullName: data.profile.fullName,
                      courseTitle: enr.courseTitle,
                      batchName: enr.batchName,
                      admissionDate: enr.admissionDate,
                      photoData: enr.photoData,
                      signatureData: enr.signatureData,
                      format: 'A4',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  ID Card (A4 PDF)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadStudentIdCard({
                      enrollmentNo: enr.enrollmentNo,
                      registrationNo: enr.registrationNo,
                      admissionNo: enr.admissionNo,
                      courseCode: enr.courseCode,
                      academicSession: enr.academicSession,
                      centreCode: enr.centreCode,
                      fatherName: enr.fatherName,
                      fullName: data.profile.fullName,
                      courseTitle: enr.courseTitle,
                      batchName: enr.batchName,
                      admissionDate: enr.admissionDate,
                      photoData: enr.photoData,
                      signatureData: enr.signatureData,
                      format: 'CR80',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Pocket ID (CR80)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void downloadRegistrationPdf({
                      registrationNo: enr.registrationNo || enr.enrollmentNo,
                      studentId: enr.enrollmentNo,
                      studentName: data.profile.fullName,
                      courseTitle: enr.courseTitle,
                      academicSession: enr.academicSession || '2026-27',
                      centreCode: enr.centreCode || 'DHB-HQ',
                      admissionDate: enr.admissionDate,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Registration PDF
                </button>
              </div>
            </div>
          ))}

          {/* Examinations, Admit Cards & Subject-Wise Marksheets */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-950">
              Examinations, Admit Cards & Subject-Wise Marksheets
            </h2>
            <div className="mt-4 space-y-4">
              {data.exams.map((ex) => (
                <div key={ex.id} className="rounded-lg border border-slate-200 p-4">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="font-mono text-xs text-blue-700">
                        Roll: {ex.rollNumber} · Admit: {ex.admitCardCode} · {ex.examDate} ({ex.examTiming || '10 AM'})
                      </p>
                      <h4 className="mt-1 font-display text-sm font-bold text-slate-900">{ex.examName}</h4>
                      <p className="text-xs text-slate-600">
                        Centre: {ex.examCenter} · Result:{' '}
                        <strong className="uppercase">{ex.resultStatus}</strong>
                        {ex.resultApproved
                          ? ` (${ex.obtainedMarks}/${ex.maxMarks}, ${ex.percentage ?? 0}%, Grade ${ex.grade})`
                          : ''}
                      </p>
                    </div>
                    {primaryEnrollment && (
                      <div className="flex flex-wrap gap-2">
                        {ex.admitApproved !== false ? (
                          <button
                            type="button"
                            onClick={() =>
                              void downloadAdmitCard({
                                studentName: data.profile.fullName,
                                enrollmentNo: primaryEnrollment.enrollmentNo,
                                fatherName: primaryEnrollment.fatherName,
                                courseTitle: primaryEnrollment.courseTitle,
                                academicSession: ex.academicSession || primaryEnrollment.academicSession,
                                examName: ex.examName,
                                examDate: ex.examDate,
                                examTiming: ex.examTiming,
                                examCenter: ex.examCenter,
                                rollNumber: ex.rollNumber,
                                admitCardCode: ex.admitCardCode,
                                subjects: ex.subjects,
                                photoData: primaryEnrollment.photoData,
                                signatureData: primaryEnrollment.signatureData,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Admit Card PDF
                          </button>
                        ) : (
                          <span className="rounded bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800">
                            Admit Card Held by Admin
                          </span>
                        )}

                        {ex.resultApproved && (
                          <button
                            type="button"
                            onClick={() =>
                              void downloadMarksheetPdf({
                                marksheetNo: ex.marksheetNo || `SPI-MKS-${ex.rollNumber}`,
                                verificationHash: ex.marksheetVerificationHash || ex.admitCardCode,
                                studentName: data.profile.fullName,
                                fatherName: primaryEnrollment.fatherName,
                                enrollmentNo: primaryEnrollment.enrollmentNo,
                                registrationNo: primaryEnrollment.registrationNo,
                                courseTitle: primaryEnrollment.courseTitle,
                                examName: ex.examName,
                                academicSession: ex.academicSession,
                                rollNumber: ex.rollNumber,
                                examDate: ex.examDate,
                                subjects: ex.subjects || [],
                                maxMarks: ex.maxMarks,
                                obtainedMarks: ex.obtainedMarks,
                                percentage: ex.percentage || Math.round((ex.obtainedMarks / (ex.maxMarks || 100)) * 100),
                                grade: ex.grade,
                                resultStatus: ex.resultStatus,
                                resultVersion: ex.resultVersion,
                                issuedDate: ex.issuedDate,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                          >
                            <Download className="h-3.5 w-3.5" />
                            Marksheet PDF
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {ex.resultApproved && ex.subjects && ex.subjects.length > 0 && (
                    <div className="mt-3 overflow-x-auto border-t border-slate-100 pt-3">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="text-slate-500">
                            <th className="py-1">Subject / Paper</th>
                            <th className="py-1">Max</th>
                            <th className="py-1">Pass</th>
                            <th className="py-1">Obtained</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {ex.subjects.map((sub, i) => (
                            <tr key={i}>
                              <td className="py-1 font-medium text-slate-800">{sub.name}</td>
                              <td className="py-1 font-mono">{sub.maxMarks}</td>
                              <td className="py-1 font-mono">{sub.passingMarks}</td>
                              <td className="py-1 font-mono font-bold text-slate-950">{sub.obtainedMarks}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Migration Certificate Application & Downloads */}
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-bold text-slate-950">
              Migration Certificate & Transfer Referral Desk
            </h2>
            {primaryEnrollment && (
              <form
                onSubmit={(e) => handleApplyMigration(e, primaryEnrollment.id)}
                className="mt-3 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12"
              >
                <div className="sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-slate-600">
                    Last Examination Completed
                  </label>
                  <input
                    required
                    type="text"
                    value={migExamDetails}
                    onChange={(e) => setMigExamDetails(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-slate-600">Issuance Mode</label>
                  <select
                    value={migLegalMode}
                    onChange={(e) => setMigLegalMode(e.target.value as 'direct_issue' | 'awarding_body_referral')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                  >
                    <option value="direct_issue">Direct Institutional Issue</option>
                    <option value="awarding_body_referral">Awarding-Body Migration Referral</option>
                  </select>
                </div>
                <div className="flex items-end sm:col-span-3">
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Apply for Migration
                  </button>
                </div>
              </form>
            )}

            <div className="mt-4 space-y-2.5">
              {migrations.map((m) => (
                <div
                  key={m.id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 p-4 text-xs sm:flex-row sm:items-center"
                >
                  <div>
                    <p className="font-mono font-bold text-blue-700">
                      {m.migrationNo} · Hash: {m.verificationHash}
                    </p>
                    <p className="mt-0.5 font-semibold text-slate-900">
                      {m.courseTitle} ({m.legalMode === 'awarding_body_referral' ? 'University Referral' : 'Direct Issue'})
                    </p>
                    <p className="text-slate-600">
                      Fee Cleared: {m.feeCleared ? 'Yes' : 'Pending'} · Doc Verified:{' '}
                      {m.documentVerified ? 'Yes' : 'Pending'} · Status:{' '}
                      <strong className="uppercase">{m.status}</strong>
                    </p>
                  </div>
                  {m.status === 'issued' && (
                    <button
                      type="button"
                      onClick={() => void downloadMigrationPdf(m)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 font-semibold text-white hover:bg-blue-800"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Migration PDF
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Certificates */}
          <div className="space-y-3">
            <h2 className="font-display text-base font-bold text-slate-950">
              Verified Digital Certificates
            </h2>
            {data.certificates.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
                No certificates issued yet.
              </div>
            ) : (
              data.certificates.map((c) => <CertificateCardPreview key={c.id} cert={c} />)
            )}
          </div>
        </div>
      )}

      {tab === 'support' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
              <Ticket className="h-4 w-4 text-blue-700" />
              Raise Support / Helpdesk Ticket
            </h2>
            <form onSubmit={handleCreateTicket} className="mt-4 space-y-3">
              <input
                required
                type="text"
                placeholder="Ticket Subject"
                value={ticketSubj}
                onChange={(e) => setTicketSubj(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <textarea
                required
                rows={3}
                placeholder="Describe your query"
                value={ticketMsg}
                onChange={(e) => setTicketMsg(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Submit Ticket
              </button>
            </form>
            <div className="mt-5 space-y-3">
              {data.tickets.map((t) => (
                <div key={t.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                  <div className="flex justify-between font-semibold">
                    <span className="font-mono text-blue-700">{t.ticketNo}</span>
                    <span className="uppercase">{t.status}</span>
                  </div>
                  <p className="mt-1 font-bold text-slate-900">{t.subject}</p>
                  {t.adminReply && <p className="mt-1 text-emerald-800">Reply: {t.adminReply}</p>}
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                <KeyRound className="h-4 w-4 text-blue-700" />
                Change Portal Password (Argon2id Policy)
              </h2>
              <form onSubmit={handleChangePassword} className="mt-4 space-y-3">
                <input
                  type="password"
                  placeholder="Current password (if previously set)"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  required
                  type="password"
                  minLength={12}
                  placeholder="New password (min 12 chars, complexity enforced)"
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

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                  <ShieldCheck className="h-4 w-4 text-blue-700" />
                  2FA Backup Recovery Codes ({data.recoveryCodesCount ?? 0} Active)
                </h2>
                <button
                  type="button"
                  onClick={() => void handleGenerateRecoveryCodes()}
                  className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  Generate Single-Use Codes
                </button>
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                Each backup code works once if you lose access to OTP verification. Regenerating invalidates prior unused codes.
              </p>
              {generatedRecoveryCodes.length > 0 && (
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 font-mono text-xs text-emerald-950 sm:grid-cols-3">
                  {generatedRecoveryCodes.map((code) => (
                    <span key={code} className="rounded bg-white px-2 py-1 text-center font-bold select-all">
                      {code}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
                  <MonitorSmartphone className="h-4 w-4 text-blue-700" />
                  Active Login Sessions ({sessions.length})
                </h2>
                <button
                  type="button"
                  onClick={() => void logout(true, 'All sessions terminated.')}
                  className="text-xs font-semibold text-red-700 hover:underline"
                >
                  Revoke All Devices
                </button>
              </div>
              <div className="mt-3 space-y-2 text-xs">
                {sessions.map((s) => (
                  <div key={s.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5">
                    <p className="font-mono font-semibold text-slate-800">{s.sessionId.slice(0, 18)}...</p>
                    <p className="text-[11px] text-slate-500">
                      IP: {s.ipAddress || 'Web'} · Last Active: {new Date(s.lastActivityAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
