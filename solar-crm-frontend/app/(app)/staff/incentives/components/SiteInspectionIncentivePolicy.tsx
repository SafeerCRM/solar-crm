'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type InspectionPolicy = {
  id: number | null;
  isEnabled: boolean;
  amountPerInspection: number;
  effectiveFrom: string | null;
  createdBy: number | null;
  createdByName: string | null;
  remarks: string | null;
  createdAt: string | null;
};

function money(value: number) {
  return Number(value || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });
}

function formatDate(value: string | null) {
  if (!value) return '-';

  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function headers() {
  const token = localStorage.getItem('token');

  return token
    ? { Authorization: `Bearer ${token}` }
    : {};
}

function errorMessage(error: any, fallback: string) {
  const message = error?.response?.data?.message;

  if (Array.isArray(message)) return message.join(', ');

  return typeof message === 'string'
    ? message
    : fallback;
}

export default function SiteInspectionIncentivePolicy() {
  const [isOwner, setIsOwner] = useState(false);
  const [policy, setPolicy] = useState<InspectionPolicy | null>(null);
  const [history, setHistory] = useState<InspectionPolicy[]>([]);

  const [enabled, setEnabled] = useState(false);
  const [amount, setAmount] = useState('125');
  const [remarks, setRemarks] = useState('');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadPolicy = async () => {
    setLoading(true);
    setError('');

    try {
      const [currentRes, historyRes] = await Promise.all([
        axios.get(
          `${API_BASE_URL}/staff/inspection-incentive-policy`,
          { headers: headers() },
        ),
        axios.get(
          `${API_BASE_URL}/staff/inspection-incentive-policy/history`,
          { headers: headers() },
        ),
      ]);

      const current: InspectionPolicy = currentRes.data;

      setPolicy(current);
      setEnabled(current.isEnabled);
      setAmount(String(current.amountPerInspection));
      setRemarks('');

      setHistory(
        Array.isArray(historyRes.data)
          ? historyRes.data
          : [],
      );
    } catch (err: any) {
      setError(
        errorMessage(
          err,
          'Unable to load inspection incentive policy.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('user');

      if (!storedUser) return;

      const user = JSON.parse(storedUser);

      const owner =
        Array.isArray(user?.roles) &&
        user.roles.includes('OWNER');

      setIsOwner(owner);

      if (owner) {
        void loadPolicy();
      }
    } catch {
      setIsOwner(false);
    }
  }, []);

  const validAmount =
    /^\d+(\.\d{1,2})?$/.test(amount.trim()) &&
    Number.isFinite(Number(amount)) &&
    Number(amount) > 0 &&
    Number(amount) <= 9999999999.99;

  const hasChanges =
    policy !== null &&
    (
      enabled !== policy.isEnabled ||
      Number(amount) !== Number(policy.amountPerInspection)
    );

  const savePolicy = async () => {
    if (!policy || loading || saving || !hasChanges) return;

    setError('');
    setSuccess('');

    if (!validAmount) {
      setError(
        'Enter a positive incentive amount with up to two decimal places.',
      );
      return;
    }

    if (remarks.trim().length > 1000) {
      setError('Remarks cannot exceed 1000 characters.');
      return;
    }

    const confirmation = [
      'Confirm Site Inspection Incentive policy change:',
      '',
      `Current: ${policy.isEnabled ? 'Enabled' : 'Disabled'} — ${money(policy.amountPerInspection)}`,
      `New: ${enabled ? 'Enabled' : 'Disabled'} — ${money(Number(amount))}`,
      '',
      'Changes take effect immediately after saving.',
      'Previously earned incentives will not be modified.',
      '',
      'Do you want to continue?',
    ].join('\n');

    if (!window.confirm(confirmation)) return;

    setSaving(true);

    try {
      const res = await axios.post(
        `${API_BASE_URL}/staff/inspection-incentive-policy`,
        {
          isEnabled: enabled,
          amountPerInspection: Number(amount),
          remarks: remarks.trim(),
        },
        { headers: headers() },
      );

      setPolicy(res.data);
      setEnabled(res.data.isEnabled);
      setAmount(String(res.data.amountPerInspection));
      setRemarks('');

      await loadPolicy();

      setSuccess(
        res.data?.changed === false
          ? 'Policy is already up to date.'
          : 'Inspection incentive policy updated successfully.',
      );
    } catch (err: any) {
      setError(
        errorMessage(
          err,
          'Unable to update inspection incentive policy.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  if (!isOwner) return null;

  return (
    <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm">
      <div className="border-b border-indigo-100 bg-indigo-50 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-indigo-600">
              Automatic Payroll Incentive
            </p>

            <h2 className="mt-1 text-xl font-bold text-indigo-950">
              Site Inspection Incentive
            </h2>

            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-indigo-700">
              Configure automatic incentives for eligible completed
              project inspections. Earnings are recorded independently
              and included in staff payroll.
            </p>
          </div>

          {policy && (
            <span
              className={`rounded-full px-4 py-2 text-xs font-bold ${
                policy.isEnabled
                  ? 'bg-green-100 text-green-800'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {policy.isEnabled ? 'Enabled' : 'Disabled'}
            </span>
          )}
        </div>
      </div>

      <div className="space-y-5 p-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            {success}
          </div>
        )}

        {loading ? (
          <p className="py-6 text-center text-sm text-gray-500">
            Loading inspection incentive policy...
          </p>
        ) : !policy ? (
          <button
            type="button"
            onClick={loadPolicy}
            className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Retry Loading Policy
          </button>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border bg-gray-50 p-4">
                <p className="text-xs text-gray-500">
                  Current Incentive
                </p>
                <p className="mt-2 text-2xl font-bold text-indigo-700">
                  {money(policy.amountPerInspection)}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Per eligible project
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-4">
                <p className="text-xs text-gray-500">
                  Maximum Eligibility
                </p>
                <p className="mt-2 font-bold text-gray-900">
                  Once Per Project
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Lifetime duplicate protection
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-4">
                <p className="text-xs text-gray-500">
                  Effective From (IST)
                </p>
                <p className="mt-2 text-sm font-bold text-gray-900">
                  {formatDate(policy.effectiveFrom)}
                </p>
              </div>

              <div className="rounded-xl border bg-gray-50 p-4">
                <p className="text-xs text-gray-500">
                  Last Modified By
                </p>
                <p className="mt-2 break-words text-sm font-bold text-gray-900">
                  {policy.createdByName || '-'}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Policy #{policy.id ?? '-'}
                </p>
              </div>
            </div>

            {policy.remarks && (
              <div className="rounded-xl border bg-gray-50 p-3">
                <p className="text-xs font-semibold text-gray-500">
                  Current Policy Remarks
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-700">
                  {policy.remarks}
                </p>
              </div>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
              <div className="space-y-4 rounded-xl border p-4">
                <h3 className="font-bold text-gray-900">
                  Policy Configuration
                </h3>

                <div>
                  <p className="mb-2 text-sm font-semibold text-gray-700">
                    Incentive Status
                  </p>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      aria-pressed={enabled}
                      onClick={() => setEnabled(true)}
                      className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                        enabled
                          ? 'border-green-500 bg-green-50 text-green-800'
                          : 'bg-white text-gray-600'
                      }`}
                    >
                      Enable
                    </button>

                    <button
                      type="button"
                      disabled={saving}
                      aria-pressed={!enabled}
                      onClick={() => setEnabled(false)}
                      className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                        !enabled
                          ? 'border-amber-500 bg-amber-50 text-amber-800'
                          : 'bg-white text-gray-600'
                      }`}
                    >
                      Disable
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="text-sm font-semibold text-gray-700">
                    Incentive Amount Per Project (₹)
                  </span>

                  <input
                    type="number"
                    min="0.01"
                    max="9999999999.99"
                    step="0.01"
                    disabled={saving}
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="mt-2 w-full rounded-xl border p-3"
                  />

                  {!validAmount && (
                    <span className="mt-1 block text-xs text-red-700">
                      Enter a valid positive amount.
                    </span>
                  )}
                </label>

                <label className="block">
                  <span className="text-sm font-semibold text-gray-700">
                    Policy Change Remarks
                  </span>

                  <textarea
                    rows={3}
                    maxLength={1000}
                    disabled={saving}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Reason for revising the policy (optional)"
                    className="mt-2 w-full rounded-xl border p-3"
                  />

                  <span className="block text-right text-xs text-gray-400">
                    {remarks.length}/1000
                  </span>
                </label>

                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                  Policy changes take effect prospectively.
                  Previously earned incentives retain their original
                  amount. Disabling the policy does not cancel
                  existing earnings.
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={saving || !hasChanges || !validAmount}
                    onClick={savePolicy}
                    className="flex-1 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving ? 'Saving...' : 'Save Policy Configuration'}
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setSuccess('');
                      void loadPolicy();
                    }}
                    className="rounded-xl border px-4 py-3 text-sm font-semibold text-gray-700 disabled:opacity-50"
                  >
                    Refresh
                  </button>
                </div>

                {!hasChanges && (
                  <p className="text-xs text-gray-500">
                    No configuration changes to save.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                <h3 className="font-bold text-indigo-950">
                  Eligibility & Financial Rules
                </h3>

                <div className="mt-4 space-y-3">
                  {[
                    [
                      'Inspection Manager',
                      'Eligible when completing a qualifying project inspection.',
                    ],
                    [
                      'Project Owner',
                      'Eligible when inspecting their own assigned project.',
                    ],
                    [
                      'Completed Inspection',
                      'Inspection must be completed with mandatory findings.',
                    ],
                    [
                      'Once Per Project',
                      'Repeated inspections cannot generate duplicate incentives.',
                    ],
                    [
                      'No Payment Threshold',
                      'Independent of the project payment percentage.',
                    ],
                    [
                      'Independent Salary Eligibility',
                      'Separate from regular salary targets and staff incentives.',
                    ],
                    [
                      'No Historical Backfill',
                      'Eligible new inspections may include existing projects.',
                    ],
                    [
                      'Payroll Protection',
                      'Earned amounts are reserved and settled through payroll.',
                    ],
                  ].map(([title, description]) => (
                    <div key={title} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                        ✓
                      </span>

                      <div>
                        <p className="text-sm font-semibold text-indigo-950">
                          {title}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-indigo-700">
                          {description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border">
              <button
                type="button"
                aria-expanded={historyOpen}
                onClick={() => setHistoryOpen(!historyOpen)}
                className="flex w-full items-center justify-between gap-3 p-4 text-left"
              >
                <div>
                  <h3 className="font-bold text-gray-900">
                    Policy History
                  </h3>

                  <p className="mt-1 text-xs text-gray-500">
                    {history.length} recorded policy version(s)
                  </p>
                </div>

                <span className="text-sm font-semibold text-indigo-700">
                  {historyOpen ? 'Hide History' : 'View History'}
                </span>
              </button>

              {historyOpen && (
                <div className="overflow-x-auto border-t">
                  {history.length === 0 ? (
                    <p className="p-4 text-sm text-gray-500">
                      No policy history available.
                    </p>
                  ) : (
                    <table className="w-full min-w-[850px] text-left text-sm">
                      <thead className="bg-gray-50 text-xs text-gray-600">
                        <tr>
                          <th className="px-4 py-3">Policy</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Effective From (IST)</th>
                          <th className="px-4 py-3">Modified By</th>
                          <th className="px-4 py-3">Remarks</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y">
                        {history.map((item) => (
                          <tr
                            key={item.id}
                            className={
                              item.id === policy.id
                                ? 'bg-indigo-50'
                                : 'bg-white'
                            }
                          >
                            <td className="px-4 py-3 font-semibold">
                              #{item.id}

                              {item.id === policy.id && (
                                <span className="mt-1 block text-xs font-semibold text-indigo-700">
                                  Current
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3">
                              <span
                                className={`rounded-full px-2 py-1 text-xs font-semibold ${
                                  item.isEnabled
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {item.isEnabled ? 'Enabled' : 'Disabled'}
                              </span>
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 font-bold text-indigo-700">
                              {money(item.amountPerInspection)}
                            </td>

                            <td className="px-4 py-3 text-gray-600">
                              {formatDate(item.effectiveFrom)}
                            </td>

                            <td className="px-4 py-3">
                              {item.createdByName || '-'}
                            </td>

                            <td className="max-w-xs whitespace-pre-wrap break-words px-4 py-3 text-xs text-gray-600">
                              {item.remarks || '-'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
