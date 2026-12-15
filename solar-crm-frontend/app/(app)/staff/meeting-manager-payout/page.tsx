'use client';

import Link from 'next/link';
import axios from 'axios';
import { useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const MILESTONES = [
  ['CREATED', 'Project Created'],
  ['APPROVED', 'Project Approved'],
  ['PAYMENT_THRESHOLD', 'Payment Percentage Achieved'],
  ['INSTALLATION_COMPLETED', 'Installation Completed'],
  ['GENERATION_STARTED', 'Generation Started'],
  ['PROJECT_COMPLETED', 'Project Completed'],
  ['FULL_PAYMENT_COMPLETED', '100% Payment Completed'],
  ['PROJECT_AND_PAYMENT_COMPLETED', 'Project and Payment Completed'],
];

const VERIFICATION_OPTIONS = [
  ['INTERESTED', 'Interested'],
  ['NOT_INTERESTED', 'Not Interested'],
  ['FAKE', 'Fake'],
];

type Category = {
  id: string;
  name: string;
  minimumProjects: number;
  maximumProjects: number | null;
  amountPerMeeting: number;
  amountPerProject: number;
  maximumPayableMeetings: number | null;
  isEnabled: boolean;
};

type Policy = {
  id?: number;
  isEnabled: boolean;
  effectiveMonth: string;
  minimumQualifyingProjects: number;
  projectMilestone: string;
  minimumPaymentPercentage: number;
  eligibleVerificationStatuses: string[];
  salaryMode: string;
  meetingMonthBasis: string;
  categories: Category[];
  remarks: string | null;
  createdByName?: string;
  createdAt?: string;
};

type Overview = {
  currentMonth: string;
  currentPolicy: Policy | null;
  scheduledPolicies: Policy[];
  history: Policy[];
};

const field =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const panel =
  'rounded-2xl border border-gray-200 bg-white p-5 shadow-sm';

const primary =
  'rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';

const secondary =
  'rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50';

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value || 0);

function nextMonth(current?: string) {
  const month = current
    ? new Date(`${current.slice(0, 7)}-01T00:00:00Z`)
    : new Date(
        new Date().toLocaleDateString('en-CA', {
          timeZone: 'Asia/Kolkata',
        }) + 'T00:00:00Z',
      );

  if (Number.isNaN(month.getTime())) {
    return '';
  }

  month.setUTCDate(1);
  month.setUTCMonth(month.getUTCMonth() + 1);

  return month.toISOString().slice(0, 7);
}

function blankPolicy(currentMonth?: string): Policy {
  return {
    isEnabled: false,
    effectiveMonth: nextMonth(currentMonth),
    minimumQualifyingProjects: 1,
    projectMilestone: 'PAYMENT_THRESHOLD',
    minimumPaymentPercentage: 20,
    eligibleVerificationStatuses: ['INTERESTED'],
    salaryMode: 'PAYOUT_ONLY',
    meetingMonthBasis: 'COMPLETION_MONTH',
    categories: [],
    remarks: '',
  };
}

function Label({
  title,
  children,
  help,
}: {
  title: string;
  children: React.ReactNode;
  help?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-gray-700">
        {title}
      </span>
      {children}
      {help && (
        <span className="block text-xs text-gray-500">
          {help}
        </span>
      )}
    </label>
  );
}

function PolicySummary({ policy }: { policy: Policy }) {
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ['Effective Month', policy.effectiveMonth.slice(0, 7)],
          ['Minimum Projects', policy.minimumQualifyingProjects],
          [
            'Project Milestone',
            MILESTONES.find(
              ([key]) => key === policy.projectMilestone,
            )?.[1] || policy.projectMilestone,
          ],
          [
            'Eligible Verification',
            policy.eligibleVerificationStatuses
              .map(
                (status) =>
                  VERIFICATION_OPTIONS.find(
                    ([key]) => key === status,
                  )?.[1] || status,
              )
              .join(', '),
          ],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl bg-gray-50 p-3"
          >
            <div className="text-xs text-gray-500">
              {label}
            </div>
            <div className="mt-1 text-sm font-semibold text-gray-800">
              {value}
            </div>
          </div>
        ))}
      </div>

      <div className="text-sm text-gray-600">
        Payout: Meeting and Project Payout Only
        {' · '}
        Meeting month: {
          policy.meetingMonthBasis === 'COMPLETION_MONTH'
            ? 'Completion month'
            : 'Verification month'
        }
        {policy.projectMilestone === 'PAYMENT_THRESHOLD' &&
          ` · Payment threshold: ${policy.minimumPaymentPercentage}%`}
      </div>

      {policy.categories.length > 0 && (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full whitespace-nowrap text-left text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                {[
                  'Category',
                  'Project Range',
                  'Per Meeting',
                  'Per Project',
                  'Meeting Limit',
                  'Status',
                ].map((item) => (
                  <th key={item} className="px-4 py-3">
                    {item}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {policy.categories.map((category) => (
                <tr key={category.id} className="border-t">
                  <td className="px-4 py-3 font-semibold">
                    {category.name}
                  </td>
                  <td className="px-4 py-3">
                    {category.minimumProjects} – {
                      category.maximumProjects ?? 'Unlimited'
                    }
                  </td>
                  <td className="px-4 py-3">
                    {money(category.amountPerMeeting)}
                  </td>
                  <td className="px-4 py-3">
                    {money(category.amountPerProject)}
                  </td>
                  <td className="px-4 py-3">
                    {category.maximumPayableMeetings ?? 'Unlimited'}
                  </td>
                  <td className="px-4 py-3">
                    {category.isEnabled ? 'Enabled' : 'Disabled'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function MeetingManagerPayoutPage() {
  const [allowed, setAllowed] =
    useState<boolean | null>(null);

  const [overview, setOverview] =
    useState<Overview | null>(null);

  const [form, setForm] =
    useState<Policy>(() => blankPolicy());

  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [sampleProjects, setSampleProjects] = useState(5);
  const [sampleMeetings, setSampleMeetings] = useState(40);

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      setAllowed(
        Array.isArray(user.roles) &&
          user.roles.includes('OWNER'),
      );
    } catch {
      setAllowed(false);
    }
  }, []);

  const load = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await axios.get<Overview>(
        `${API}/staff/meeting-payout-policy`,
        { headers: getAuthHeaders() },
      );

      setOverview(response.data);

      return response.data;
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
          'Unable to load payout policies',
      );

      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (allowed) {
      load().then((data) => {
        if (data) {
          setForm(blankPolicy(data.currentMonth));
        }
      });
    }
  }, [allowed]);

  function update<K extends keyof Policy>(
    key: K,
    value: Policy[K],
  ) {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function updateCategory<K extends keyof Category>(
    id: string,
    key: K,
    value: Category[K],
  ) {
    setForm((previous) => ({
      ...previous,
      categories: previous.categories.map(
        (category) =>
          category.id === id
            ? { ...category, [key]: value }
            : category,
      ),
    }));
  }

  function addCategory() {
    setForm((previous) => ({
      ...previous,
      categories: [
        ...previous.categories,
        {
          id: `CATEGORY_${crypto.randomUUID()}`,
          name: '',
          minimumProjects: 0,
          maximumProjects: null,
          amountPerMeeting: 0,
          amountPerProject: 0,
          maximumPayableMeetings: null,
          isEnabled: true,
        },
      ],
    }));
  }

  function openPolicy(policy: Policy, edit: boolean) {
    setForm({
      ...policy,
      effectiveMonth: edit
        ? policy.effectiveMonth.slice(0, 7)
        : nextMonth(overview?.currentMonth),
      categories: policy.categories.map(
        (category) => ({ ...category }),
      ),
      eligibleVerificationStatuses: [
        ...policy.eligibleVerificationStatuses,
      ],
    });

    setEditingId(edit ? policy.id || null : null);
    setError('');
    setMessage('');

    document.getElementById('policy-editor')
      ?.scrollIntoView({ behavior: 'smooth' });
  }

  async function save() {
    if (saving || !overview) return;

    if (!form.effectiveMonth) {
      setError('Select an effective month.');
      return;
    }

    if (
      form.isEnabled &&
      !window.confirm(
        `Schedule this payout policy from ${form.effectiveMonth}? It will replace the existing Meeting Manager payout rules from that month.`,
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      setError('');
      setMessage('');

      await axios.post(
        `${API}/staff/meeting-payout-policy`,
        {
          ...form,
          replacePolicyId: editingId || undefined,
        },
        { headers: getAuthHeaders() },
      );

      setMessage('Payout policy saved successfully.');
      setEditingId(null);

      const data = await load();

      if (data) {
        setForm(blankPolicy(data.currentMonth));
      }
    } catch (err: any) {
      const detail = err?.response?.data?.message;

      setError(
        Array.isArray(detail)
          ? detail.join(', ')
          : detail || 'Unable to save payout policy',
      );
    } finally {
      setSaving(false);
    }
  }

  const sampleCategory =
    sampleProjects >= form.minimumQualifyingProjects
      ? form.categories.find(
          (category) =>
            category.isEnabled &&
            sampleProjects >= category.minimumProjects &&
            (
              category.maximumProjects === null ||
              sampleProjects <= category.maximumProjects
            ),
        )
      : undefined;

  const payableMeetings = sampleCategory
    ? Math.min(
        sampleMeetings,
        sampleCategory.maximumPayableMeetings ??
          sampleMeetings,
      )
    : 0;

  const meetingAmount =
    payableMeetings *
    (sampleCategory?.amountPerMeeting || 0);

  const projectAmount =
    sampleProjects *
    (sampleCategory?.amountPerProject || 0);

  if (allowed === null) {
    return <div className="p-5">Loading...</div>;
  }

  if (!allowed) {
    return (
      <div className={panel}>
        <h1 className="text-xl font-bold">Access Denied</h1>
        <p className="mt-2 text-sm text-gray-500">
          Only Owner can configure Meeting Manager payouts.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 pb-10">

      <div className={panel}>
        <Link
          href="/hr-portal"
          className="text-sm font-semibold text-blue-600"
        >
          ← Back to HR Portal
        </Link>

        <h1 className="mt-3 text-2xl font-bold text-gray-900">
          Meeting Manager Payout
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Configure monthly categories, verified meeting
          eligibility, project milestones and payout rates.
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/staff/meeting-manager-payout/report"
            className="inline-flex items-center rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
          >
            View Monthly Payout Report
          </Link>

          <Link
            href="/staff/payroll"
            className="inline-flex items-center rounded-xl border border-gray-300 bg-white px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
          >
            Open Staff Payroll
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {message}
        </div>
      )}

      {loading && (
        <div className="text-sm text-gray-500">
          Loading payout policies...
        </div>
      )}

      <div className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            Current Policy
          </h2>

          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            overview?.currentPolicy?.isEnabled
              ? 'bg-green-100 text-green-700'
              : 'bg-gray-100 text-gray-600'
          }`}>
            {overview?.currentPolicy?.isEnabled
              ? 'Enabled'
              : 'Disabled'}
          </span>
        </div>

        <div className="mt-4">
          {overview?.currentPolicy ? (
            <>
              <PolicySummary policy={overview.currentPolicy} />

              <button
                className={`${secondary} mt-4`}
                onClick={() =>
                  openPolicy(overview.currentPolicy!, false)
                }
              >
                Copy for Future Month
              </button>
            </>
          ) : (
            <p className="text-sm text-gray-500">
              {overview
                ? 'No effective payout policy. Existing payroll rules remain applicable.'
                : 'Policy information not loaded.'}
            </p>
          )}
        </div>
      </div>

      <div className={panel}>
        <h2 className="text-lg font-bold">
          Scheduled Policies
        </h2>

        <div className="mt-4 space-y-3">
          {overview?.scheduledPolicies.length ? (
            overview.scheduledPolicies.map((policy) => (
              <div
                key={policy.id}
                className="rounded-xl border p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold">
                      Effective from {policy.effectiveMonth.slice(0, 7)}
                    </div>
                    <div className="text-sm text-gray-500">
                      {policy.isEnabled
                        ? 'Scheduled activation'
                        : 'Scheduled deactivation'}
                    </div>
                  </div>

                  <button
                    className={secondary}
                    onClick={() => openPolicy(policy, true)}
                  >
                    Edit Scheduled Policy
                  </button>
                </div>

                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-blue-600">
                    View Configuration
                  </summary>
                  <div className="mt-4">
                    <PolicySummary policy={policy} />
                  </div>
                </details>
              </div>
            ))
          ) : (
            <p className="text-sm text-gray-500">
              No scheduled policies.
            </p>
          )}
        </div>
      </div>

      <div id="policy-editor" className={panel}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">
            {editingId
              ? 'Edit Scheduled Policy'
              : 'Configure New Policy'}
          </h2>

          <button
            className={secondary}
            onClick={() => {
              setForm(blankPolicy(overview?.currentMonth));
              setEditingId(null);
              setError('');
              setMessage('');
            }}
          >
            Reset Form
          </button>
        </div>

        <div className="mt-5 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
          Changes can only become effective from a future
          month. Current and historical policies are locked.
        </div>

        <label className="mt-5 flex items-center gap-3 rounded-xl border p-4">
          <input
            type="checkbox"
            checked={form.isEnabled}
            onChange={(e) =>
              update('isEnabled', e.target.checked)
            }
            className="h-5 w-5"
          />
          <div>
            <div className="font-semibold">
              Enable New Payout Policy
            </div>
            <div className="text-xs text-gray-500">
              Apply from the selected effective month.
            </div>
          </div>
        </label>

        <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">

          <Label title="Effective Month">
            <input
              type="month"
              className={field}
              min={nextMonth(overview?.currentMonth)}
              disabled={!!editingId}
              value={form.effectiveMonth}
              onChange={(e) =>
                update('effectiveMonth', e.target.value)
              }
            />
          </Label>

          <Label
            title="Minimum Qualifying Projects"
            help="Minimum monthly projects required for payout eligibility."
          >
            <input
              type="number"
              min="0"
              step="1"
              className={field}
              value={form.minimumQualifyingProjects}
              onChange={(e) =>
                update(
                  'minimumQualifyingProjects',
                  Math.max(0, Number(e.target.value)),
                )
              }
            />
          </Label>

          <Label title="Project Qualification Milestone">
            <select
              className={field}
              value={form.projectMilestone}
              onChange={(e) =>
                update('projectMilestone', e.target.value)
              }
            >
              {MILESTONES.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Label>

          {form.projectMilestone === 'PAYMENT_THRESHOLD' && (
            <Label title="Required Payment Percentage">
              <input
                type="number"
                min="0.0001"
                max="100"
                step="0.01"
                className={field}
                value={form.minimumPaymentPercentage}
                onChange={(e) =>
                  update(
                    'minimumPaymentPercentage',
                    Number(e.target.value),
                  )
                }
              />
            </Label>
          )}

          <Label title="Payroll Calculation">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <div className="font-semibold text-blue-900">
                Meeting and Project Payout Only
              </div>

              <p className="mt-1 text-sm text-blue-800">
                No basic salary or previous performance-based
                salary will be included under this policy.
                Applicable independent incentives, allowances,
                penalties and deductions will continue through
                the existing payroll system.
              </p>
            </div>
          </Label>

          <Label title="Meeting Payout Month">
            <select
              className={field}
              value={form.meetingMonthBasis}
              onChange={(e) =>
                update('meetingMonthBasis', e.target.value)
              }
            >
              <option value="COMPLETION_MONTH">
                Meeting Completion Month
              </option>
              <option value="VERIFICATION_MONTH">
                Meeting Verification Month
              </option>
            </select>
          </Label>
        </div>

        <div className="mt-6">
          <h3 className="font-semibold">
            Eligible Meeting Verification Statuses
          </h3>

          <p className="mt-1 text-xs text-gray-500">
            Only completed meetings with selected
            verification statuses will qualify.
          </p>

          <div className="mt-3 flex flex-wrap gap-3">
            {VERIFICATION_OPTIONS.map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm"
              >
                <input
                  type="checkbox"
                  checked={
                    form.eligibleVerificationStatuses.includes(key)
                  }
                  onChange={(e) =>
                    update(
                      'eligibleVerificationStatuses',
                      e.target.checked
                        ? [
                            ...form.eligibleVerificationStatuses,
                            key,
                          ]
                        : form.eligibleVerificationStatuses.filter(
                            (status) => status !== key,
                          ),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>

          {form.eligibleVerificationStatuses.includes('FAKE') && (
            <p className="mt-2 text-sm text-amber-700">
              Warning: Meetings marked Fake will qualify
              for payout under this configuration.
            </p>
          )}
        </div>

        <div className="mt-7 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold">
                Payout Categories
              </h3>
              <p className="mt-1 text-xs text-gray-500">
                Categories are determined automatically from
                monthly qualifying project counts.
              </p>
            </div>

            <button
              className={primary}
              onClick={addCategory}
            >
              + Add Category
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {form.categories.map((category, index) => (
              <div
                key={category.id}
                className="rounded-xl border bg-gray-50 p-4"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <h4 className="font-semibold">
                    {category.name || `Category ${index + 1}`}
                  </h4>

                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={category.isEnabled}
                        onChange={(e) =>
                          updateCategory(
                            category.id,
                            'isEnabled',
                            e.target.checked,
                          )
                        }
                      />
                      Enabled
                    </label>

                    <button
                      className="text-sm font-semibold text-red-600"
                      onClick={() =>
                        update(
                          'categories',
                          form.categories.filter(
                            (item) => item.id !== category.id,
                          ),
                        )
                      }
                    >
                      Remove
                    </button>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

                  <Label title="Category Name">
                    <input
                      className={field}
                      placeholder="e.g. Junior"
                      value={category.name}
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'name',
                          e.target.value,
                        )
                      }
                    />
                  </Label>

                  <Label title="Minimum Projects">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className={field}
                      value={category.minimumProjects}
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'minimumProjects',
                          Number(e.target.value),
                        )
                      }
                    />
                  </Label>

                  <Label title="Maximum Projects">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className={field}
                      placeholder="Unlimited"
                      value={category.maximumProjects ?? ''}
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'maximumProjects',
                          e.target.value === ''
                            ? null
                            : Number(e.target.value),
                        )
                      }
                    />
                  </Label>

                  <Label title="Payout per Meeting (₹)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={field}
                      value={category.amountPerMeeting}
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'amountPerMeeting',
                          Number(e.target.value),
                        )
                      }
                    />
                  </Label>

                  <Label title="Incentive per Project (₹)">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={field}
                      value={category.amountPerProject}
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'amountPerProject',
                          Number(e.target.value),
                        )
                      }
                    />
                  </Label>

                  <Label title="Maximum Payable Meetings">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      className={field}
                      placeholder="Unlimited"
                      value={
                        category.maximumPayableMeetings ?? ''
                      }
                      onChange={(e) =>
                        updateCategory(
                          category.id,
                          'maximumPayableMeetings',
                          e.target.value === ''
                            ? null
                            : Number(e.target.value),
                        )
                      }
                    />
                  </Label>

                </div>
              </div>
            ))}

            {!form.categories.length && (
              <div className="rounded-xl border border-dashed p-6 text-center text-sm text-gray-500">
                No categories configured. Add your first
                payout category.
              </div>
            )}
          </div>
        </div>

        <div className="mt-6">
          <Label title="Policy Remarks">
            <textarea
              rows={3}
              className={field}
              value={form.remarks || ''}
              onChange={(e) =>
                update('remarks', e.target.value)
              }
            />
          </Label>
        </div>

        <button
          className={`${primary} mt-5`}
          disabled={saving || loading || !overview}
          onClick={save}
        >
          {saving
            ? 'Saving...'
            : editingId
              ? 'Update Scheduled Policy'
              : 'Save Scheduled Policy'}
        </button>
      </div>

      <div className={panel}>
        <h2 className="text-lg font-bold">
          Payout Calculator
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Simulate the configured category rates before
          scheduling the policy. This is not actual payroll.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Label title="Sample Qualifying Projects">
            <input
              type="number"
              min="0"
              step="1"
              className={field}
              value={sampleProjects}
              onChange={(e) =>
                setSampleProjects(
                  Math.max(0, Math.floor(Number(e.target.value))),
                )
              }
            />
          </Label>

          <Label title="Sample Eligible Meetings">
            <input
              type="number"
              min="0"
              step="1"
              className={field}
              value={sampleMeetings}
              onChange={(e) =>
                setSampleMeetings(
                  Math.max(0, Math.floor(Number(e.target.value))),
                )
              }
            />
          </Label>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [
              'Achieved Category',
              sampleCategory?.name || 'Not Eligible',
            ],
            ['Payable Meetings', payableMeetings],
            ['Meeting Payout', money(meetingAmount)],
            ['Project Incentive', money(projectAmount)],
          ].map(([label, value]) => (
            <div
              key={label}
              className="rounded-xl border bg-gray-50 p-4"
            >
              <div className="text-xs text-gray-500">
                {label}
              </div>
              <div className="mt-2 text-lg font-bold">
                {value}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 rounded-xl bg-slate-900 p-5 text-white">
          <div className="text-sm text-slate-300">
            Estimated Performance Payout
          </div>
          <div className="mt-2 text-3xl font-bold">
            {money(meetingAmount + projectAmount)}
          </div>
          <div className="mt-2 text-xs text-slate-300">
            Excludes basic salary, attendance deductions,
            penalties and other payroll adjustments.
          </div>
        </div>
      </div>

      <div className={panel}>
        <h2 className="text-lg font-bold">
          Policy History
        </h2>

        <div className="mt-4 space-y-3">
          {overview?.history.length ? (
            overview.history.map((policy) => (
              <details
                key={policy.id}
                className="rounded-xl border p-4"
              >
                <summary className="cursor-pointer text-sm font-semibold">
                  {policy.effectiveMonth.slice(0, 7)}
                  {' — '}
                  {policy.isEnabled ? 'Enabled' : 'Disabled'}
                  {' — '}
                  {policy.categories.length} Categories
                </summary>

                <div className="mt-4">
                  <PolicySummary policy={policy} />

                  {policy.remarks && (
                    <p className="mt-3 text-sm text-gray-600">
                      Remarks: {policy.remarks}
                    </p>
                  )}

                  <p className="mt-3 text-xs text-gray-500">
                    Configured by: {
                      policy.createdByName || 'Unknown'
                    }
                  </p>

                  <button
                    className={`${secondary} mt-3`}
                    onClick={() => openPolicy(policy, false)}
                  >
                    Copy Configuration
                  </button>
                </div>
              </details>
            ))
          ) : (
            <p className="text-sm text-gray-500">
              No policy history available.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
