import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  KeyRound,
  LockOpen,
  Plus,
  Search,
  Shield,
  Sliders,
  UserCog,
  Users,
} from 'lucide-react';
import {
  ALL_USER_ROLES,
  DEFAULT_ROLE_PERMISSION_MATRIX,
  PERMISSION_ACTIONS,
  PERMISSION_MODULES,
  type AccountReportData,
  type PermissionMatrix,
  type UserProfile,
} from '../types.ts';
import { OneTimeCredentialModal, type OneTimeCredentialsPayload } from './PasswordStrengthMeter.tsx';

interface ManagedUserRow extends UserProfile {
  districtName?: string;
  franchiseCode?: string;
  franchiseName?: string;
  studentIds?: string[];
  rollNumbers?: string[];
}

export function UserManagementPanel({
  authFetch,
  districts,
  franchises,
  currentUser,
  setMsg,
  onParentRefresh,
}: {
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  districts: Array<{ id: number; name: string; code: string }>;
  franchises: Array<{ id: number; centerCode: string; organizationName: string }>;
  currentUser: UserProfile | null;
  setMsg: (m: string) => void;
  onParentRefresh: () => void;
}) {
  const [subTab, setSubTab] = useState<'directory' | 'reports'>('directory');
  const [usersList, setUsersList] = useState<ManagedUserRow[]>([]);
  const [reports, setReports] = useState<AccountReportData | null>(null);
  const [loading, setLoading] = useState(true);

  const [q, setQ] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [districtFilter, setDistrictFilter] = useState('');

  // Create Account Modal
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    username: '',
    role: 'staff',
    department: 'Academic Administration',
    designation: 'Office Executive',
    assignedResponsibilities: '',
    districtId: '',
    franchiseId: '',
  });

  // Edit User Modal
  const [editingUser, setEditingUser] = useState<ManagedUserRow | null>(null);
  const [editForm, setEditForm] = useState({
    fullName: '',
    phone: '',
    role: 'staff',
    status: 'active',
    department: '',
    designation: '',
    assignedResponsibilities: '',
    districtId: '',
    franchiseId: '',
  });

  // Permission Matrix Editor Modal
  const [matrixUser, setMatrixUser] = useState<ManagedUserRow | null>(null);
  const [matrixDraft, setMatrixDraft] = useState<PermissionMatrix>({});

  // One-time temporary password modal
  const [issuedCreds, setIssuedCreds] = useState<OneTimeCredentialsPayload | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (roleFilter) params.set('role', roleFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (districtFilter) params.set('districtId', districtFilter);
      const res = await authFetch(`/api/admin/users?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setUsersList(json.users || []);
      }
    } finally {
      setLoading(false);
    }
  }, [authFetch, q, roleFilter, statusFilter, districtFilter]);

  const loadReports = useCallback(async () => {
    const res = await authFetch('/api/admin/account-reports');
    if (res.ok) {
      setReports(await res.json());
    }
  }, [authFetch]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (subTab === 'reports') {
      void loadReports();
    }
  }, [subTab, loadReports]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({
        ...createForm,
        districtId: createForm.districtId ? Number(createForm.districtId) : null,
        franchiseId: createForm.franchiseId ? Number(createForm.franchiseId) : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to create account.');
      return;
    }
    setShowCreate(false);
    setCreateForm({
      fullName: '',
      email: '',
      phone: '',
      username: '',
      role: 'staff',
      department: 'Academic Administration',
      designation: 'Office Executive',
      assignedResponsibilities: '',
      districtId: '',
      franchiseId: '',
    });
    setIssuedCreds({
      title: `Account Created (${json.user.role.replace(/_/g, ' ').toUpperCase()})`,
      userCode: json.user.userCode,
      username: json.user.username,
      email: json.user.email,
      temporaryPasswordOnce: json.temporaryPasswordOnce,
    });
    setMsg(`Created account ${json.user.userCode} for ${json.user.fullName}.`);
    void loadDirectory();
    onParentRefresh();
  }

  function openEditUser(u: ManagedUserRow) {
    setEditingUser(u);
    setEditForm({
      fullName: u.fullName,
      phone: u.phone || '',
      role: u.role,
      status: u.status || 'active',
      department: u.department || '',
      designation: u.designation || '',
      assignedResponsibilities: u.assignedResponsibilities || '',
      districtId: u.districtId ? String(u.districtId) : '',
      franchiseId: u.franchiseId ? String(u.franchiseId) : '',
    });
  }

  async function handleSaveUserEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    const res = await authFetch(`/api/admin/users/${editingUser.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        ...editForm,
        districtId: editForm.districtId ? Number(editForm.districtId) : null,
        franchiseId: editForm.franchiseId ? Number(editForm.franchiseId) : null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to update user.');
      return;
    }
    setEditingUser(null);
    setMsg(`Updated account ${editingUser.userCode || editingUser.email}.`);
    void loadDirectory();
    onParentRefresh();
  }

  function openMatrixEditor(u: ManagedUserRow) {
    const roleKey = u.role === 'state_admin' ? 'admin' : u.role;
    const base =
      u.permissionMatrix && Object.keys(u.permissionMatrix).length > 0
        ? u.permissionMatrix
        : DEFAULT_ROLE_PERMISSION_MATRIX[roleKey] || {};
    const cloned: PermissionMatrix = {};
    for (const mod of PERMISSION_MODULES) {
      cloned[mod] = Array.isArray(base[mod]) ? [...base[mod]] : [];
    }
    setMatrixUser(u);
    setMatrixDraft(cloned);
  }

  function toggleMatrixCell(mod: string, action: string) {
    setMatrixDraft((prev) => {
      const current = prev[mod] || [];
      const next = current.includes(action)
        ? current.filter((a) => a !== action)
        : [...current, action];
      return { ...prev, [mod]: next };
    });
  }

  async function saveMatrix() {
    if (!matrixUser) return;
    const res = await authFetch(`/api/admin/users/${matrixUser.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ permissionMatrix: matrixDraft }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to save permission matrix.');
      return;
    }
    setMsg(`Permission matrix updated for ${matrixUser.fullName}.`);
    setMatrixUser(null);
    void loadDirectory();
  }

  async function handleForceResetPassword(u: ManagedUserRow) {
    const res = await authFetch(`/api/admin/users/${u.id}/reset-password`, { method: 'POST' });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to reset password.');
      return;
    }
    setIssuedCreds({
      title: `Password Reset Issued — ${u.fullName}`,
      userCode: json.userCode,
      username: json.username,
      email: json.email,
      temporaryPasswordOnce: json.temporaryPasswordOnce,
    });
    setMsg(`Temporary password issued and active sessions revoked for ${u.email}.`);
  }

  async function handleUnlockUser(userId: number) {
    const res = await authFetch(`/api/admin/users/${userId}/unlock`, { method: 'POST' });
    const json = await res.json();
    setMsg(json.message || json.error || '');
    if (res.ok) {
      void loadDirectory();
      if (subTab === 'reports') void loadReports();
    }
  }

  const canManageUsers =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'admin' ||
    currentUser?.role === 'state_admin';

  return (
    <div className="space-y-5">
      <OneTimeCredentialModal credentials={issuedCreds} onClose={() => setIssuedCreds(null)} />

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              subTab === 'directory' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Centralized User Directory & Matrix
          </button>
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              subTab === 'reports' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Account Management Reports
          </button>
        </div>
        {canManageUsers && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Role Account
          </button>
        )}
      </div>

      {subTab === 'directory' && (
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          {/* Global Search & Multi-Facet Filter */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="relative md:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search Name, Username, User ID (SPI/...), Student ID, Roll No, Mobile..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-xs focus:border-blue-700 focus:outline-none"
              />
            </div>
            <div className="md:col-span-3">
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">All 10 Institutional Roles</option>
                {ALL_USER_ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">All Statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="suspended">Suspended</option>
                <option value="pending">Pending</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <select
                value={districtFilter}
                onChange={(e) => setDistrictFilter(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">All Districts</option>
                {districts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {loading ? (
              <p className="py-6 text-xs text-slate-500">Searching institutional accounts...</p>
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5">User ID & Username</th>
                    <th className="py-2.5">Name & Contact</th>
                    <th className="py-2.5">Role / Assignment</th>
                    <th className="py-2.5">Status & Security</th>
                    <th className="py-2.5 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {usersList.map((u) => {
                    const isLocked = Boolean(u.lockedUntil && new Date(u.lockedUntil) > new Date());
                    return (
                      <tr key={u.id}>
                        <td className="py-3">
                          <p className="font-mono font-bold text-blue-700">{u.userCode || `#${u.id}`}</p>
                          <p className="font-mono text-[11px] text-slate-600">@{u.username || '—'}</p>
                          {u.studentIds && u.studentIds.length > 0 && (
                            <p className="font-mono text-[10px] text-slate-500">
                              STU: {u.studentIds[0]}
                              {u.rollNumbers?.[0] ? ` · ${u.rollNumbers[0]}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="py-3">
                          <p className="font-semibold text-slate-950">{u.fullName}</p>
                          <p className="text-slate-600">{u.email}</p>
                          {u.phone && <p className="font-mono text-[11px] text-slate-500">{u.phone}</p>}
                        </td>
                        <td className="py-3">
                          <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-semibold uppercase text-slate-900">
                            {u.role.replace(/_/g, ' ')}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-600">
                            {u.designation || u.department || 'General'}
                          </p>
                          {(u.districtName || u.franchiseCode) && (
                            <p className="text-[10px] text-blue-700">
                              {u.districtName}
                              {u.franchiseCode ? ` · ${u.franchiseCode}` : ''}
                            </p>
                          )}
                        </td>
                        <td className="py-3">
                          <span
                            className={`inline-block rounded px-2 py-0.5 font-semibold uppercase ${
                              u.status === 'active'
                                ? 'bg-emerald-50 text-emerald-700'
                                : u.status === 'suspended'
                                  ? 'bg-red-50 text-red-700'
                                  : 'bg-amber-50 text-amber-800'
                            }`}
                          >
                            {u.status || 'active'}
                          </span>
                          {isLocked && (
                            <span className="ml-1.5 inline-block rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                              LOCKED
                            </span>
                          )}
                          {u.mustChangePassword && (
                            <p className="mt-1 text-[10px] font-semibold text-amber-700">
                              Temp Password Pending
                            </p>
                          )}
                          <p className="mt-0.5 text-[10px] text-slate-500">
                            Last login:{' '}
                            {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString() : 'Never'}
                          </p>
                        </td>
                        <td className="py-3 text-right">
                          {canManageUsers && (
                            <div className="inline-flex flex-wrap justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-50"
                                title="Edit User Role & Details"
                              >
                                <UserCog className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => openMatrixEditor(u)}
                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-800 hover:bg-blue-100"
                                title="Permission Matrix"
                              >
                                <Sliders className="h-3 w-3" />
                                Permissions
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleForceResetPassword(u)}
                                className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 font-semibold text-amber-900 hover:bg-amber-100"
                                title="Issue Temporary Password"
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset Pwd
                              </button>
                              {isLocked && (
                                <button
                                  type="button"
                                  onClick={() => void handleUnlockUser(u.id)}
                                  className="inline-flex items-center gap-1 rounded bg-emerald-700 px-2 py-1 font-semibold text-white hover:bg-emerald-800"
                                >
                                  <LockOpen className="h-3 w-3" />
                                  Unlock
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {subTab === 'reports' && reports && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Total Accounts', val: reports.summary.totalAccounts },
              { label: 'Active Accounts', val: reports.summary.activeAccounts },
              { label: 'Suspended / Inactive', val: reports.summary.suspendedOrInactive },
              { label: 'Locked Accounts', val: reports.summary.lockedAccountsCount },
              { label: 'Temp Pwd Pending', val: reports.summary.mustChangePasswordCount },
              { label: '2FA Enabled', val: reports.summary.twoFactorEnabledCount },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-[11px] text-slate-500">{k.label}</p>
                <p className="mt-1 font-mono text-xl font-bold text-slate-950">{k.val}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-sm font-bold text-slate-950">Accounts by Role</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">Role</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Active</th>
                      <th className="py-2 text-right">Suspended/Inactive</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {Object.entries(reports.roleBreakdown).map(([role, counts]) => (
                      <tr key={role}>
                        <td className="py-2 font-semibold uppercase text-slate-800">
                          {role.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2 text-right font-mono">{counts.total}</td>
                        <td className="py-2 text-right font-mono text-emerald-700">{counts.active}</td>
                        <td className="py-2 text-right font-mono text-red-700">
                          {counts.suspended + counts.inactive}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-sm font-bold text-slate-950">Accounts by District</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2">District</th>
                      <th className="py-2 text-right">Students</th>
                      <th className="py-2 text-right">Franchises</th>
                      <th className="py-2 text-right">Staff</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reports.districtBreakdown.map((d) => (
                      <tr key={d.districtId}>
                        <td className="py-2 font-semibold text-slate-800">{d.districtName}</td>
                        <td className="py-2 text-right font-mono">{d.students}</td>
                        <td className="py-2 text-right font-mono">{d.franchises}</td>
                        <td className="py-2 text-right font-mono">{d.staff}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {reports.lockedUsers.length > 0 && (
            <div className="rounded-xl border border-red-200 bg-red-50/40 p-6">
              <h3 className="font-display text-sm font-bold text-red-900">
                Currently Locked Accounts ({reports.lockedUsers.length})
              </h3>
              <div className="mt-3 space-y-2 text-xs">
                {reports.lockedUsers.map((lu) => (
                  <div
                    key={lu.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white p-3"
                  >
                    <div>
                      <span className="font-mono font-bold text-blue-700">{lu.userCode}</span>{' '}
                      <strong>{lu.fullName}</strong> ({lu.email}) · Locked until{' '}
                      {new Date(lu.lockedUntil).toLocaleTimeString()}
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleUnlockUser(lu.id)}
                      className="rounded bg-emerald-700 px-3 py-1 font-semibold text-white"
                    >
                      Unlock Account
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-sm font-bold text-slate-950">
                Password Reset & Credential History
              </h3>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
                {reports.passwordResetHistory.map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="font-bold text-blue-700">{h.targetUserCode || h.targetEmail}</span>
                      <span className="uppercase text-slate-600">{h.resetType}</span>
                    </div>
                    <p className="mt-0.5 text-slate-700">{h.notes}</p>
                    <p className="mt-0.5 text-[10px] text-slate-500">
                      By: {h.performedBy} · {new Date(h.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-6">
              <h3 className="font-display text-sm font-bold text-slate-950">
                Recent Login & Security Monitor
              </h3>
              <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-xs">
                {reports.loginHistory.map((l) => (
                  <div key={l.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <div className="flex justify-between">
                      <span className="font-semibold text-slate-900">{l.email}</span>
                      <span
                        className={`font-semibold uppercase ${
                          l.success ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {l.success ? 'Success' : 'Failed'}
                        {l.suspicious ? ' · Alert' : ''}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      {l.reason} · IP {l.ipAddress || 'Web'} ·{' '}
                      {new Date(l.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE ACCOUNT MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-950">
              Create Institutional Account
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Auto-generates a unique User ID (e.g. SPI/EXM/0002), username, and 24-hour Argon2id
              temporary password.
            </p>
            <form onSubmit={handleCreateUser} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Full Name *</label>
                  <input
                    required
                    type="text"
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Role *</label>
                  <select
                    value={createForm.role}
                    onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {ALL_USER_ROLES.filter(
                      (r) => currentUser?.role === 'super_admin' || r.value !== 'super_admin'
                    ).map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Email *</label>
                  <input
                    required
                    type="email"
                    value={createForm.email}
                    onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">10-Digit Mobile</label>
                  <input
                    type="tel"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-semibold text-slate-700">Username (Optional)</label>
                  <input
                    type="text"
                    placeholder="Auto-generated"
                    value={createForm.username}
                    onChange={(e) => setCreateForm({ ...createForm, username: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Department</label>
                  <input
                    type="text"
                    value={createForm.department}
                    onChange={(e) => setCreateForm({ ...createForm, department: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Designation</label>
                  <input
                    type="text"
                    value={createForm.designation}
                    onChange={(e) => setCreateForm({ ...createForm, designation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Assigned District</label>
                  <select
                    value={createForm.districtId}
                    onChange={(e) => setCreateForm({ ...createForm, districtId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Head Office / All Districts</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Linked Franchise (if any)</label>
                  <select
                    value={createForm.franchiseId}
                    onChange={(e) => setCreateForm({ ...createForm, franchiseId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {franchises.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.centerCode} — {f.organizationName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Assigned Responsibilities</label>
                <textarea
                  rows={2}
                  value={createForm.assignedResponsibilities}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, assignedResponsibilities: e.target.value })
                  }
                  placeholder="Describe functional duties..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-5 py-2 font-semibold text-white hover:bg-blue-800"
                >
                  Create Account & Generate Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* EDIT ACCOUNT MODAL */}
      {editingUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-slate-950">
              Edit Account: {editingUser.userCode || editingUser.email}
            </h3>
            <form onSubmit={handleSaveUserEdit} className="mt-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Full Name</label>
                  <input
                    required
                    type="text"
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Phone</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Role</label>
                  <select
                    value={editForm.role}
                    onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {ALL_USER_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Account Status</label>
                  <select
                    value={editForm.status}
                    onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="suspended">Suspended (Revokes Sessions)</option>
                    <option value="pending">Pending</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Department</label>
                  <input
                    type="text"
                    value={editForm.department}
                    onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Designation</label>
                  <input
                    type="text"
                    value={editForm.designation}
                    onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-slate-700">Assigned District</label>
                  <select
                    value={editForm.districtId}
                    onChange={(e) => setEditForm({ ...editForm, districtId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Head Office / Global</option>
                    {districts.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-700">Assigned Franchise</label>
                  <select
                    value={editForm.franchiseId}
                    onChange={(e) => setEditForm({ ...editForm, franchiseId: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">None</option>
                    {franchises.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.centerCode} — {f.organizationName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-semibold text-slate-700">Responsibilities</label>
                <textarea
                  rows={2}
                  value={editForm.assignedResponsibilities}
                  onChange={(e) =>
                    setEditForm({ ...editForm, assignedResponsibilities: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-slate-900 px-5 py-2 font-semibold text-white hover:bg-slate-800"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PERMISSION MATRIX MODAL */}
      {matrixUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
          <div className="flex max-h-[90vh] w-full max-w-5xl flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-blue-700">
                  <Shield className="h-3.5 w-3.5" />
                  Granular Module × Action RBAC Matrix
                </p>
                <h3 className="mt-0.5 font-display text-lg font-bold text-slate-950">
                  {matrixUser.fullName} ({matrixUser.userCode} · {matrixUser.role.replace(/_/g, ' ')})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setMatrixUser(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
              >
                Close
              </button>
            </div>

            <div className="mt-4 flex-1 overflow-auto">
              <table className="w-full text-left text-[11px]">
                <thead className="sticky top-0 bg-slate-100 text-slate-700">
                  <tr>
                    <th className="px-2 py-2">Module</th>
                    {PERMISSION_ACTIONS.map((act) => (
                      <th key={act} className="px-1.5 py-2 text-center uppercase">
                        {act.replace('_', ' ')}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PERMISSION_MODULES.map((mod) => (
                    <tr key={mod} className="hover:bg-slate-50">
                      <td className="px-2 py-2 font-semibold uppercase text-slate-800">
                        {mod.replace(/_/g, ' ')}
                      </td>
                      {PERMISSION_ACTIONS.map((act) => {
                        const checked = (matrixDraft[mod] || []).includes(act);
                        return (
                          <td key={act} className="px-1.5 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleMatrixCell(mod, act)}
                              className="h-3.5 w-3.5 accent-blue-700"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex justify-end gap-2.5 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => setMatrixUser(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void saveMatrix()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Save Permission Matrix
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
