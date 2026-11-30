import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, ClipboardCheck, Download, PhoneCall, RefreshCcw } from 'lucide-react';
import type {
  AdmissionFollowUpItem,
  RefundRequestItem,
  StaffLeaveRequestItem,
  StaffWorkReportItem,
} from '../types.ts';

export function AccountantFinanceOpsPanel({
  payments,
  authFetch,
  setMsg,
  onParentRefresh,
}: {
  payments: Array<{ id: number; receiptNo: string; amountInr: number; feeType: string }>;
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  setMsg: (m: string) => void;
  onParentRefresh: () => void;
}) {
  const [refunds, setRefunds] = useState<RefundRequestItem[]>([]);
  const [paymentId, setPaymentId] = useState('');
  const [amountInr, setAmountInr] = useState('');
  const [reason, setReason] = useState('');

  const loadRefunds = useCallback(async () => {
    const res = await authFetch('/api/accountant/refunds');
    if (res.ok) {
      const json = await res.json();
      setRefunds(json.refunds || []);
    }
  }, [authFetch]);

  useEffect(() => {
    void loadRefunds();
  }, [loadRefunds]);

  async function submitRefund(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/accountant/refunds', {
      method: 'POST',
      body: JSON.stringify({
        paymentId: Number(paymentId),
        amountInr: Number(amountInr),
        reason,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to log refund request.');
      return;
    }
    setPaymentId('');
    setAmountInr('');
    setReason('');
    setMsg(`Refund request ${json.refund.refundNo} logged.`);
    void loadRefunds();
  }

  async function updateRefundStatus(id: number, status: string) {
    const res = await authFetch(`/api/accountant/refunds/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg(json.error || 'Unable to update refund.');
      return;
    }
    setMsg(`Refund marked as ${status}.`);
    void loadRefunds();
    onParentRefresh();
  }

  async function downloadFinancialCsv() {
    const res = await authFetch('/api/accountant/financial-report');
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setMsg(json.error || 'Financial export failed.');
      return;
    }
    const json = await res.json();
    const blob = new Blob([json.csv || ''], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SPI_Financial_Report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setMsg('Financial CSV report downloaded.');
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
            <RefreshCcw className="h-4 w-4 text-blue-700" />
            Accountant Refund Desk & Financial Ledger Export
          </h3>
          <p className="text-xs text-slate-600">
            Process fee refunds and export verified payment & commission ledgers.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void downloadFinancialCsv()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
        >
          <Download className="h-3.5 w-3.5" />
          Export Financial CSV
        </button>
      </div>

      <form onSubmit={submitRefund} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 text-xs">
        <div className="sm:col-span-4">
          <label className="font-semibold text-slate-700">Payment Receipt</label>
          <select
            required
            value={paymentId}
            onChange={(e) => setPaymentId(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          >
            <option value="">Select receipt...</option>
            {payments.map((p) => (
              <option key={p.id} value={p.id}>
                {p.receiptNo} — INR {p.amountInr} ({p.feeType})
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label className="font-semibold text-slate-700">Amount (INR)</label>
          <input
            required
            type="number"
            min={1}
            value={amountInr}
            onChange={(e) => setAmountInr(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono"
          />
        </div>
        <div className="sm:col-span-4">
          <label className="font-semibold text-slate-700">Refund Reason</label>
          <input
            required
            type="text"
            placeholder="Duplicate debit / withdrawal"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
          />
        </div>
        <div className="flex items-end sm:col-span-2">
          <button
            type="submit"
            className="w-full rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white hover:bg-blue-800"
          >
            Log Refund
          </button>
        </div>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Refund No</th>
              <th className="py-2">Student & Receipt</th>
              <th className="py-2">Reason</th>
              <th className="py-2 text-right">Amount</th>
              <th className="py-2">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {refunds.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-center text-slate-500">
                  No refund requests logged yet.
                </td>
              </tr>
            ) : (
              refunds.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 font-mono font-bold text-blue-700">{r.refundNo}</td>
                  <td className="py-2.5">
                    <p className="font-semibold text-slate-900">{r.studentName}</p>
                    <p className="font-mono text-[11px] text-slate-500">{r.receiptNo}</p>
                  </td>
                  <td className="py-2.5 text-slate-600">{r.reason}</td>
                  <td className="py-2.5 text-right font-mono font-semibold">
                    INR {r.amountInr.toLocaleString('en-IN')}
                  </td>
                  <td className="py-2.5 font-semibold uppercase">{r.status}</td>
                  <td className="py-2.5 text-right">
                    {r.status !== 'processed' && r.status !== 'rejected' && (
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => void updateRefundStatus(r.id, 'processed')}
                          className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white hover:bg-emerald-800"
                        >
                          Process Refund
                        </button>
                        <button
                          type="button"
                          onClick={() => void updateRefundStatus(r.id, 'rejected')}
                          className="rounded border border-red-200 px-2.5 py-1 text-red-700 hover:bg-red-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdmissionFollowUpsPanel({
  authFetch,
  setMsg,
}: {
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  setMsg: (m: string) => void;
}) {
  const [followUps, setFollowUps] = useState<AdmissionFollowUpItem[]>([]);
  const [applicantName, setApplicantName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [followUpDate, setFollowUpDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');

  const load = useCallback(async () => {
    const res = await authFetch('/api/admissions/follow-ups');
    if (res.ok) {
      const json = await res.json();
      setFollowUps(json.followUps || []);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function addFollowUp(e: React.FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/admissions/follow-ups', {
      method: 'POST',
      body: JSON.stringify({ applicantName, contactPhone, followUpDate, notes }),
    });
    if (res.ok) {
      setApplicantName('');
      setContactPhone('');
      setNotes('');
      setMsg('Admission follow-up scheduled.');
      void load();
    }
  }

  async function updateOutcome(id: number, outcome: string) {
    const res = await authFetch(`/api/admissions/follow-ups/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ outcome }),
    });
    if (res.ok) {
      setMsg('Follow-up outcome updated.');
      void load();
    }
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
      <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
        <PhoneCall className="h-4 w-4 text-blue-700" />
        Admission Officer Applicant Follow-Ups
      </h3>

      <form onSubmit={addFollowUp} className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-12 text-xs">
        <input
          required
          type="text"
          placeholder="Applicant Name"
          value={applicantName}
          onChange={(e) => setApplicantName(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 sm:col-span-3"
        />
        <input
          required
          type="tel"
          placeholder="10-Digit Mobile"
          value={contactPhone}
          onChange={(e) => setContactPhone(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono sm:col-span-2"
        />
        <input
          required
          type="date"
          value={followUpDate}
          onChange={(e) => setFollowUpDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 sm:col-span-2"
        />
        <input
          required
          type="text"
          placeholder="Counselling / Document Notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 sm:col-span-3"
        />
        <button
          type="submit"
          className="rounded-lg bg-blue-700 px-3 py-2 font-semibold text-white hover:bg-blue-800 sm:col-span-2"
        >
          Add Follow-Up
        </button>
      </form>

      <div className="space-y-2 text-xs">
        {followUps.map((f) => (
          <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-3">
            <div>
              <p className="font-bold text-slate-900">
                {f.applicantName} · <span className="font-mono text-blue-700">{f.contactPhone}</span>
              </p>
              <p className="text-slate-600">{f.notes}</p>
              <p className="text-[11px] text-slate-500">
                Follow-up: {f.followUpDate} · Officer: {f.officerName}
              </p>
            </div>
            <select
              value={f.outcome}
              onChange={(e) => void updateOutcome(f.id, e.target.value)}
              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-semibold"
            >
              <option value="pending">Pending</option>
              <option value="interested">Interested</option>
              <option value="docs_submitted">Docs Submitted</option>
              <option value="enrolled">Enrolled</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StaffOpsManagementPanel({
  authFetch,
  setMsg,
}: {
  authFetch: (url: string, options?: RequestInit) => Promise<Response>;
  setMsg: (m: string) => void;
}) {
  const [leaves, setLeaves] = useState<StaffLeaveRequestItem[]>([]);
  const [reports, setReports] = useState<StaffWorkReportItem[]>([]);

  const load = useCallback(async () => {
    const res = await authFetch('/api/admin/staff-ops');
    if (res.ok) {
      const json = await res.json();
      setLeaves(json.leaves || []);
      setReports(json.reports || []);
    }
  }, [authFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  async function decideLeave(id: number, status: 'approved' | 'rejected') {
    const res = await authFetch(`/api/admin/staff-leaves/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        reviewNote: status === 'approved' ? 'Approved by Office Administration' : 'Unable to approve for selected dates',
      }),
    });
    if (res.ok) {
      setMsg(`Leave request ${status}.`);
      void load();
    }
  }

  async function markReportReviewed(id: number) {
    const res = await authFetch(`/api/admin/staff-work-reports/${id}`, { method: 'PATCH' });
    if (res.ok) {
      setMsg('Work report marked reviewed.');
      void load();
    }
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
          <CalendarClock className="h-4 w-4 text-blue-700" />
          Staff Leave Requests ({leaves.length})
        </h3>
        <div className="mt-3 space-y-2.5 text-xs">
          {leaves.length === 0 ? (
            <p className="text-slate-500">No leave requests submitted.</p>
          ) : (
            leaves.map((l) => (
              <div key={l.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex justify-between">
                  <span className="font-bold text-slate-900">
                    {l.staffName} <span className="font-mono text-blue-700">({l.staffCode || 'Staff'})</span>
                  </span>
                  <span className="font-semibold uppercase text-slate-700">{l.status}</span>
                </div>
                <p className="mt-1 text-slate-700">
                  {l.leaveType}: {l.fromDate} → {l.toDate}
                </p>
                <p className="text-slate-600">{l.reason}</p>
                {l.status === 'pending' && (
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void decideLeave(l.id, 'approved')}
                      className="rounded bg-emerald-700 px-2.5 py-1 font-semibold text-white"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void decideLeave(l.id, 'rejected')}
                      className="rounded border border-red-200 px-2.5 py-1 text-red-700"
                    >
                      Reject
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h3 className="flex items-center gap-2 font-display text-base font-bold text-slate-950">
          <ClipboardCheck className="h-4 w-4 text-blue-700" />
          Staff Work Reports ({reports.length})
        </h3>
        <div className="mt-3 space-y-2.5 text-xs">
          {reports.length === 0 ? (
            <p className="text-slate-500">No work reports submitted yet.</p>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex justify-between">
                  <span className="font-bold text-slate-900">
                    {r.title} · <span className="font-mono text-blue-700">{r.reportDate}</span>
                  </span>
                  <span className="font-semibold uppercase text-emerald-700">{r.status}</span>
                </div>
                <p className="mt-0.5 text-slate-600">
                  By {r.staffName} ({r.department}) · Tasks Completed: {r.tasksCompleted}
                </p>
                <p className="mt-1 text-slate-700">{r.summary}</p>
                {r.status !== 'reviewed' && (
                  <button
                    type="button"
                    onClick={() => void markReportReviewed(r.id)}
                    className="mt-2 inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 font-semibold text-white"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Mark Reviewed
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
