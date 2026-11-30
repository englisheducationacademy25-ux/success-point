import React, { useState } from 'react';
import { Check, Copy, KeyRound, ShieldAlert, ShieldCheck } from 'lucide-react';

export function evaluatePasswordStrength(pw: string): {
  valid: boolean;
  score: number;
  label: string;
  colorClass: string;
  checks: Array<{ label: string; met: boolean }>;
} {
  const checks = [
    { label: 'At least 12 characters', met: pw.length >= 12 },
    { label: 'Uppercase letter (A-Z)', met: /[A-Z]/.test(pw) },
    { label: 'Lowercase letter (a-z)', met: /[a-z]/.test(pw) },
    { label: 'Numeric digit (0-9)', met: /\d/.test(pw) },
    { label: 'Special character (!@#$%&*)', met: /[^A-Za-z0-9\s]/.test(pw) },
  ];
  const metCount = checks.filter((c) => c.met).length;
  const score = pw.length === 0 ? 0 : Math.min(100, metCount * 20);
  const valid = checks.every((c) => c.met);
  const label = !pw
    ? 'Not entered'
    : score < 60
      ? 'Weak'
      : score < 100
        ? 'Moderate'
        : 'Strong (Argon2id Ready)';
  const colorClass =
    score < 60 ? 'bg-red-600' : score < 100 ? 'bg-amber-500' : 'bg-emerald-600';

  return { valid, score, label, colorClass, checks };
}

export function PasswordStrengthMeter({ password }: { password: string }) {
  const stats = evaluatePasswordStrength(password);
  return (
    <div className="mt-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between text-[11px] font-semibold">
        <span className="text-slate-600">Password Policy Strength</span>
        <span
          className={
            stats.valid
              ? 'text-emerald-700'
              : password.length > 0
                ? 'text-amber-700'
                : 'text-slate-500'
          }
        >
          {stats.label}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
        <div
          className={`h-full transition-all duration-200 ${stats.colorClass}`}
          style={{ width: `${stats.score}%` }}
        />
      </div>
      <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
        {stats.checks.map((c) => (
          <div
            key={c.label}
            className={`flex items-center gap-1.5 text-[11px] ${
              c.met ? 'font-medium text-emerald-700' : 'text-slate-500'
            }`}
          >
            <Check className={`h-3 w-3 shrink-0 ${c.met ? 'text-emerald-600' : 'text-slate-300'}`} />
            <span>{c.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ForcedPasswordChangeModal({
  userEmail,
  userCode,
  authFetch,
  onCompleted,
  onLogout,
}: {
  userEmail: string;
  userCode?: string;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  onCompleted: () => void;
  onLogout: () => void;
}) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const policy = evaluatePasswordStrength(newPassword);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!policy.valid) {
      setError('Password must satisfy all 5 security policy rules above.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Unable to update password.');
      } else {
        onCompleted();
      }
    } catch {
      setError('Failed to update password.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-amber-100 p-2.5 text-amber-800">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
              Mandatory Security Action {userCode ? `· ${userCode}` : ''}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-950">
              Change Temporary Password
            </h2>
            <p className="mt-1 text-xs text-slate-600">
              Your account ({userEmail}) was issued a one-time temporary password. Set a permanent
              12+ character password before accessing institutional records.
            </p>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              New Permanent Password
            </label>
            <input
              required
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
            <PasswordStrengthMeter password={newPassword} />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Confirm New Password
            </label>
            <input
              required
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-blue-700 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onLogout}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={saving || !policy.valid}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {saving ? 'Securing Account...' : 'Activate Permanent Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export interface OneTimeCredentialsPayload {
  title: string;
  userCode?: string;
  username?: string;
  email: string;
  studentId?: string;
  rollNumber?: string;
  centerCode?: string;
  temporaryPasswordOnce: string;
}

export function OneTimeCredentialModal({
  credentials,
  onClose,
}: {
  credentials: OneTimeCredentialsPayload | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  if (!credentials) return null;

  const copySummary = [
    credentials.title,
    credentials.userCode ? `User ID: ${credentials.userCode}` : '',
    credentials.studentId ? `Student ID: ${credentials.studentId}` : '',
    credentials.rollNumber ? `Roll No: ${credentials.rollNumber}` : '',
    credentials.centerCode ? `Centre Code: ${credentials.centerCode}` : '',
    credentials.username ? `Username: ${credentials.username}` : '',
    `Email: ${credentials.email}`,
    `Temporary Password (Valid 24h): ${credentials.temporaryPasswordOnce}`,
  ]
    .filter(Boolean)
    .join('\n');

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(copySummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback silently ignored
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl border border-emerald-200 bg-white p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-emerald-100 p-2.5 text-emerald-700">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
              One-Time Secure Credential Issuance
            </p>
            <h2 className="font-display text-lg font-bold text-slate-950">{credentials.title}</h2>
            <p className="mt-1 text-xs text-slate-600">
              Copy and share these credentials securely now. The temporary password is hashed with
              Argon2id and will never be shown again. Expires in 24 hours; first login requires
              password replacement.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs">
          {credentials.userCode && (
            <div className="flex justify-between">
              <span className="text-slate-500">Unique User ID:</span>
              <span className="font-bold text-blue-700">{credentials.userCode}</span>
            </div>
          )}
          {credentials.studentId && (
            <div className="flex justify-between">
              <span className="text-slate-500">Student ID:</span>
              <span className="font-bold text-slate-900">{credentials.studentId}</span>
            </div>
          )}
          {credentials.rollNumber && (
            <div className="flex justify-between">
              <span className="text-slate-500">Roll Number:</span>
              <span className="font-bold text-slate-900">{credentials.rollNumber}</span>
            </div>
          )}
          {credentials.centerCode && (
            <div className="flex justify-between">
              <span className="text-slate-500">Centre Code:</span>
              <span className="font-bold text-slate-900">{credentials.centerCode}</span>
            </div>
          )}
          {credentials.username && (
            <div className="flex justify-between">
              <span className="text-slate-500">Username:</span>
              <span className="font-bold text-slate-900">{credentials.username}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-500">Email:</span>
            <span className="font-semibold text-slate-900">{credentials.email}</span>
          </div>
          <div className="mt-2 border-t border-slate-200 pt-2 flex justify-between items-center">
            <span className="text-slate-600 font-sans font-semibold">Temporary Password:</span>
            <span className="rounded bg-amber-100 px-2.5 py-1 font-bold text-amber-950 select-all">
              {credentials.temporaryPasswordOnce}
            </span>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy Credentials'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
