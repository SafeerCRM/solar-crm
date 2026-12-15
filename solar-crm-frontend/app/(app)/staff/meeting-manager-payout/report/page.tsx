'use client';

import Link from 'next/link';
import axios from 'axios';
import { useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const field =
  'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm';

const money = (value: any) =>
  Number(value || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });

const label = (value: string) =>
  String(value || '')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

const dateTime = (value: any) =>
  value
    ? new Date(value).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
      })
    : '—';

function currentMonth() {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date());

  return `${parts.find((p) => p.type === 'year')?.value}-${parts.find((p) => p.type === 'month')?.value}`;
}

function Status({ value }: { value: string }) {
  const colors: Record<string, string> = {
    PAID: 'bg-green-100 text-green-800',
    APPROVED: 'bg-blue-100 text-blue-800',
    GENERATED: 'bg-amber-100 text-amber-800',
    NOT_GENERATED: 'bg-gray-100 text-gray-700',
    INTERESTED: 'bg-green-100 text-green-800',
    NOT_INTERESTED: 'bg-orange-100 text-orange-800',
    FAKE: 'bg-red-100 text-red-800',
  };

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${colors[value] || 'bg-gray-100 text-gray-700'}`}>
      {label(value)}
    </span>
  );
}

export default function MeetingManagerPayoutReport() {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [month, setMonth] = useState(currentMonth);
  const [staffId, setStaffId] = useState('');
  const [branch, setBranch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [payrollStatus, setPayrollStatus] = useState('ALL');
  const [search, setSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<number[]>([]);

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

  async function loadReport(reset = false) {
    setLoading(true);
    setError('');
    setReport(null);
    setExpanded([]);

    try {
      const res = await axios.get(
        `${API}/staff/meeting-payout-report`,
        {
          headers: getAuthHeaders(),
          params: {
            month,
            staffId: reset ? undefined : staffId || undefined,
            branch: reset ? undefined : branch || undefined,
            categoryId: reset ? undefined : categoryId || undefined,
            payrollStatus: reset ? 'ALL' : payrollStatus,
            search: reset ? undefined : search || undefined,
          },
        },
      );

      setReport(res.data);
    } catch (err: any) {
      setError(
        err?.response?.data?.message?.toString() ||
        'Unable to load payout report.',
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (allowed) void loadReport(true);
  }, [allowed]);

  function clearFilters() {
    setStaffId('');
    setBranch('');
    setCategoryId('');
    setPayrollStatus('ALL');
    setSearch('');
    setEmployeeSearch('');
    void loadReport(true);
  }

  function toggle(id: number) {
    setExpanded((prev) =>
      prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [...prev, id],
    );
  }

  function downloadCSV() {
    if (!report?.data?.length) return;

    const headers = [
      'Month',
      'Employee Name',
      'Employee Code',
      'Branch',
      'Category',
      'Verified Meetings',
      'Interested',
      'Not Interested',
      'Fake',
      'Eligible Meetings',
      'Payable Meetings',
      'Qualifying Projects',
      'Payable Projects',
      'Rate Per Meeting',
      'Rate Per Project',
      'Meeting Payout',
      'Project Incentive',
      'Total Payout',
      'Payroll Status',
      'Calculation Source',
      'Eligibility Reason',
    ];

    const rows = report.data.map((row: any) => {
      const p = row.payout;

      return [
        report.month,
        row.staffName,
        row.employeeCode,
        row.branchName,
        p?.category?.name || '',
        p?.totalVerifiedMeetings ?? '',
        p?.verificationCounts?.INTERESTED ?? '',
        p?.verificationCounts?.NOT_INTERESTED ?? '',
        p?.verificationCounts?.FAKE ?? '',
        p?.eligibleMeetings ?? '',
        p?.payableMeetings ?? '',
        p?.qualifyingProjects ?? '',
        p?.payableProjects ?? '',
        p?.amountPerMeeting ?? '',
        p?.amountPerProject ?? '',
        p?.meetingPayout ?? '',
        p?.projectIncentive ?? '',
        p?.totalPayout ?? '',
        row.payrollStatus,
        row.calculationSource,
        p?.eligibilityReason || row.calculationMessage,
      ];
    });

    const escapeCSV = (value: any) => {
      let text = String(value ?? '');

      if (/^[\s]*[=+\-@]/.test(text)) {
        text = "'" + text;
      }

      return `"${text.replaceAll('"', '""')}"`;
    };

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCSV).join(','))
      .join('\r\n');

    const url = URL.createObjectURL(
      new Blob(['\uFEFF', csv], {
        type: 'text/csv;charset=utf-8;',
      }),
    );

    const a = document.createElement('a');
    a.href = url;
    a.download = `meeting-manager-payout-${report.month}.csv`;
    a.click();

    URL.revokeObjectURL(url);
  }

  if (allowed === null) {
    return <div className="p-6">Loading...</div>;
  }

  if (!allowed) {
    return <div className="p-6">Access denied.</div>;
  }

  const summary = report?.summary || {};

  const cards = [
    ['Meeting Managers', summary.totalEmployees || 0],
    ['Eligible Managers', summary.eligibleEmployees || 0],
    ['Verified Meetings', summary.totalVerifiedMeetings || 0],
    ['Eligible Meetings', summary.totalEligibleMeetings || 0],
    ['Payable Meetings', summary.totalPayableMeetings || 0],
    ['Qualifying Projects', summary.totalQualifyingProjects || 0],
    ['Payable Projects', summary.totalPayableProjects || 0],
    ['Meeting Payout', money(summary.totalMeetingPayout)],
    ['Project Incentive', money(summary.totalProjectIncentive)],
    ['Total Payout', money(summary.totalPayout)],
    ['Paid Payout Component', money(summary.totalPaidPayout)],
  ];

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Meeting Manager Payout Report
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Monthly performance, category eligibility and payroll earnings.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/staff/meeting-manager-payout"
            className="rounded-xl border px-4 py-2 text-sm font-semibold"
          >
            Payout Settings
          </Link>

          <Link
            href="/staff/payroll"
            className="rounded-xl border px-4 py-2 text-sm font-semibold"
          >
            Payroll
          </Link>

          <button
            onClick={downloadCSV}
            disabled={loading || !report?.data?.length}
            className="rounded-xl bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            Download CSV
          </button>
        </div>
      </div>

      <div className="rounded-2xl border bg-white p-4 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1 text-sm font-medium">
            <span>Payroll Month</span>
            <input
              type="month"
              className={field}
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setCategoryId('');
              }}
            />
          </label>

          <label className="space-y-1 text-sm font-medium">
            <span>Search Employee</span>
            <input
              className={field}
              placeholder="Name, employee code or branch"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>

          <div className="space-y-1 text-sm font-medium">
            <div>Select Meeting Manager</div>

            <input
              className={field}
              placeholder="Search manager names..."
              value={employeeSearch}
              onChange={(e) => setEmployeeSearch(e.target.value)}
            />

            <select
              className={field}
              value={staffId}
              onChange={(e) => setStaffId(e.target.value)}
            >
              <option value="">All Meeting Managers</option>

              {(report?.filters?.employees || [])
                .filter((item: any) =>
                  String(item.staffId) === staffId ||
                  item.staffName
                    .toLowerCase()
                    .includes(employeeSearch.toLowerCase()),
                )
                .map((item: any) => (
                  <option key={item.staffId} value={item.staffId}>
                    {item.staffName}
                    {item.branchName ? ` — ${item.branchName}` : ''}
                  </option>
                ))}
            </select>
          </div>

          <label className="space-y-1 text-sm font-medium">
            <span>Branch</span>
            <select
              className={field}
              value={branch}
              onChange={(e) => setBranch(e.target.value)}
            >
              <option value="">All Branches</option>
              {(report?.filters?.branches || []).map((item: string) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm font-medium">
            <span>Achieved Category</span>
            <select
              className={field}
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              <option value="">All Categories</option>
              <option value="NOT_ELIGIBLE">Not Eligible</option>

              {(report?.filters?.categories || []).map((item: any) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-sm font-medium">
            <span>Payroll Status</span>
            <select
              className={field}
              value={payrollStatus}
              onChange={(e) => setPayrollStatus(e.target.value)}
            >
              {[
                'ALL',
                'NOT_GENERATED',
                'DRAFT',
                'GENERATED',
                'APPROVED',
                'PAID',
                'CANCELLED',
              ].map((item) => (
                <option key={item} value={item}>
                  {label(item)}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            disabled={loading || !month}
            onClick={() => void loadReport()}
            className="rounded-xl bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Apply Filters'}
          </button>

          <button
            disabled={loading}
            onClick={clearFilters}
            className="rounded-xl border px-5 py-2.5 text-sm font-semibold"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
          Calculating employee-wise payouts...
        </div>
      )}

      {report && !loading && (
        <>
          <div className="rounded-2xl border bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="font-semibold">
                Report Month: {report.month}
              </div>

              <Status value={report.isPolicyEnabled ? 'POLICY_ENABLED' : 'POLICY_NOT_ENABLED'} />
            </div>

            {report.isPolicyEnabled && report.policy && (
              <div className="mt-3 grid gap-2 text-sm text-gray-600 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  Policy Effective: {report.policy.effectiveMonth}
                </div>

                <div>
                  Minimum Projects: {report.policy.minimumQualifyingProjects}
                </div>

                <div>
                  Milestone: {label(report.policy.projectMilestone)}
                </div>

                {report.policy.projectMilestone === 'PAYMENT_THRESHOLD' && (
                  <div>
                    Payment Threshold: {report.policy.minimumPaymentPercentage}%
                  </div>
                )}

                <div>
                  Meeting Month: {label(report.policy.meetingMonthBasis)}
                </div>

                <div>
                  Eligible Statuses: {
                    report.policy.eligibleVerificationStatuses
                      .map(label)
                      .join(', ')
                  }
                </div>
              </div>
            )}

            {!report.isMonthClosed && (
              <div className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                This month has not closed. Live payout figures are provisional
                and may change as meetings and projects qualify.
              </div>
            )}

            {!report.isPolicyEnabled && (
              <div className="mt-3 rounded-lg bg-gray-100 p-3 text-sm text-gray-700">
                The new payout policy is not enabled for this month.
                Existing historical payroll records remain unchanged.
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {cards.map(([title, value]) => (
              <div
                key={title}
                className="rounded-2xl border bg-white p-4 shadow-sm"
              >
                <div className="text-sm text-gray-500">{title}</div>
                <div className="mt-2 text-xl font-bold text-gray-900">
                  {value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[
              ['Not Generated', summary.notGenerated],
              ['Generated', summary.generated],
              ['Approved', summary.approved],
              ['Paid', summary.paid],
            ].map(([title, value]) => (
              <div key={title} className="rounded-xl border bg-white p-4">
                <div className="text-sm text-gray-500">{title}</div>
                <div className="mt-1 text-xl font-bold">{value || 0}</div>
              </div>
            ))}
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-bold">
              Employee-wise Payouts
            </h2>

            {!report.data?.length && (
              <div className="rounded-xl border bg-white p-8 text-center text-gray-500">
                No matching employees found.
              </div>
            )}

            {(report.data || []).map((row: any) => {
              const p = row.payout;
              const isOpen = expanded.includes(row.staffId);
              const payableGroups = new Set(
                p?.payableMeetingGroupIds || [],
              );
              const payableProjects = new Set(
                p?.payableProjectIds || [],
              );

              return (
                <div
                  key={row.staffId}
                  className="overflow-hidden rounded-2xl border bg-white shadow-sm"
                >
                  <div className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="text-lg font-bold">
                          {row.staffName}
                        </div>

                        <div className="text-sm text-gray-500">
                          {row.branchName || 'No branch'}
                          {row.employeeCode && ` · ${row.employeeCode}`}
                          {!row.isActive && ' · Inactive / Historical'}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-2">
                          <Status value={row.payrollStatus} />
                          <Status value={row.calculationSource} />
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="text-xs text-gray-500">
                          Meeting + Project Payout
                        </div>

                        <div className="text-2xl font-bold text-green-700">
                          {p ? money(p.totalPayout) : '—'}
                        </div>
                      </div>
                    </div>

                    {p ? (
                      <>
                        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
                          {[
                            ['Category', p.category?.name || 'Not Eligible'],
                            ['Qualifying Projects', p.qualifyingProjects],
                            ['Verified Meetings', p.totalVerifiedMeetings],
                            ['Eligible Meetings', p.eligibleMeetings],
                            ['Payable Meetings', p.payableMeetings],
                            ['Payable Projects', p.payableProjects],
                            ['Interested', p.verificationCounts?.INTERESTED || 0],
                            ['Not Interested', p.verificationCounts?.NOT_INTERESTED || 0],
                            ['Fake', p.verificationCounts?.FAKE || 0],
                            ['Rate / Meeting', money(p.amountPerMeeting)],
                            ['Rate / Project', money(p.amountPerProject)],
                            ['Previously Settled Projects', p.previouslySettledProjects || 0],
                          ].map(([title, value]) => (
                            <div
                              key={title}
                              className="rounded-xl bg-gray-50 p-3"
                            >
                              <div className="text-xs text-gray-500">{title}</div>
                              <div className="mt-1 font-semibold">{value}</div>
                            </div>
                          ))}
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          <div className="rounded-xl border border-blue-100 bg-blue-50 p-3">
                            <div className="text-sm text-blue-800">
                              Meeting Payout
                            </div>
                            <div className="text-xl font-bold text-blue-900">
                              {money(p.meetingPayout)}
                            </div>
                            <div className="text-xs text-blue-700">
                              {p.payableMeetings} × {money(p.amountPerMeeting)}
                            </div>
                          </div>

                          <div className="rounded-xl border border-green-100 bg-green-50 p-3">
                            <div className="text-sm text-green-800">
                              Project Incentive
                            </div>
                            <div className="text-xl font-bold text-green-900">
                              {money(p.projectIncentive)}
                            </div>
                            <div className="text-xs text-green-700">
                              {p.payableProjects} × {money(p.amountPerProject)}
                            </div>
                          </div>
                        </div>

                        <div className={`mt-3 text-sm font-medium ${p.eligibilityMet ? 'text-green-700' : 'text-orange-700'}`}>
                          {p.eligibilityReason}
                        </div>
                      </>
                    ) : (
                      <div className="mt-4 rounded-xl bg-gray-50 p-3 text-sm text-gray-600">
                        {row.calculationMessage || 'Payout unavailable.'}
                      </div>
                    )}

                    {row.payrollAmounts && (
                      <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border p-3 md:grid-cols-4">
                        {[
                          ['Gross Payroll', row.payrollAmounts.grossSalary],
                          ['Net Payroll', row.payrollAmounts.netSalary],
                          ['Solar Mitra Incentive', row.payrollAmounts.solarMitraIncentive],
                          ['Site Inspection Incentive', row.payrollAmounts.siteInspectionIncentive],
                          ['Penalty', row.payrollAmounts.penaltyAmount],
                          ['Other Allowance', row.payrollAmounts.otherAllowance],
                          ['Other Deduction', row.payrollAmounts.otherDeduction],
                        ].map(([title, value]) => (
                          <div key={title}>
                            <div className="text-xs text-gray-500">{title}</div>
                            <div className="font-semibold">{money(value)}</div>
                          </div>
                        ))}

                        {row.payrollAmounts.ownerOverrideApplied && (
                          <div className="text-sm font-semibold text-orange-700">
                            Owner override applied
                          </div>
                        )}
                      </div>
                    )}

                    {p && (
                      <button
                        onClick={() => toggle(row.staffId)}
                        className="mt-4 rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700"
                      >
                        {isOpen ? 'Hide Details' : 'View Meeting & Project Details'}
                      </button>
                    )}
                  </div>

                  {isOpen && p && (
                    <div className="space-y-5 border-t bg-gray-50 p-4">
                      <div>
                        <h3 className="mb-3 font-bold">
                          Meeting Verification Records
                        </h3>

                        <div className="overflow-x-auto rounded-xl border bg-white">
                          <table className="w-full whitespace-nowrap text-left text-sm">
                            <thead className="bg-gray-100">
                              <tr>
                                {[
                                  'Meeting',
                                  'Completed At',
                                  'Verification',
                                  'Verified By',
                                  'Verified At',
                                  'Payable',
                                  'Amount',
                                ].map((title) => (
                                  <th key={title} className="p-3">{title}</th>
                                ))}
                              </tr>
                            </thead>

                            <tbody>
                              {(p.meetingDetails || []).map((item: any) => {
                                const payable = payableGroups.has(
                                  Number(item.meetingGroupId),
                                );

                                return (
                                  <tr key={item.meetingGroupId} className="border-t">
                                    <td className="p-3">
                                      <Link
                                        href={`/meeting/${item.meetingId}`}
                                        className="font-semibold text-blue-700"
                                      >
                                        {item.customerName || `Meeting #${item.meetingId}`}
                                      </Link>

                                      <div className="mt-1 text-xs text-gray-500">
                                        Meeting #{item.meetingId}
                                      </div>
                                    </td>
                                    <td className="p-3">{dateTime(item.completedAt)}</td>
                                    <td className="p-3"><Status value={item.status} /></td>
                                    <td className="p-3">{item.verifiedByName || '—'}</td>
                                    <td className="p-3">{dateTime(item.verifiedAt)}</td>
                                    <td className="p-3">{payable ? 'Yes' : 'No'}</td>
                                    <td className="p-3">
                                      {money(payable ? p.amountPerMeeting : 0)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>

                          {!p.meetingDetails?.length && (
                            <div className="p-4 text-sm text-gray-500">
                              No verification records available.
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <h3 className="mb-3 font-bold">
                          Qualifying Projects
                        </h3>

                        <div className="overflow-x-auto rounded-xl border bg-white">
                          <table className="w-full text-left text-sm">
                            <thead className="bg-gray-100">
                              <tr>
                                <th className="p-3">Project</th>
                                <th className="p-3">Milestone</th>
                                <th className="p-3">Payable</th>
                                <th className="p-3">Incentive</th>
                              </tr>
                            </thead>

                            <tbody>
                              {(p.qualifyingProjectIds || []).map((id: number) => {
                                const payable = payableProjects.has(id);

                                const project = (p.projectDetails || []).find(
                                  (item: any) => Number(item.projectId) === Number(id),
                                );

                                return (
                                  <tr key={id} className="border-t">
                                    <td className="p-3">
                                      <Link
                                        href={`/project/${id}`}
                                        className="font-semibold text-blue-700"
                                      >
                                        {project?.customerName || `Project #${id}`}
                                      </Link>

                                      <div className="mt-1 text-xs text-gray-500">
                                        #{id}
                                        {project?.city ? ` · ${project.city}` : ''}
                                      </div>
                                    </td>

                                    <td className="p-3">
                                      {label(p.projectMilestone)}
                                    </td>

                                    <td className="p-3">
                                      {payable ? 'Yes' : 'No'}
                                    </td>

                                    <td className="p-3">
                                      {money(payable ? p.amountPerProject : 0)}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>

                          {!p.qualifyingProjectIds?.length && (
                            <div className="p-4 text-sm text-gray-500">
                              No qualifying projects.
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="text-xs text-gray-500">
                        Calculation source: {label(row.calculationSource)}
                        {' · '}
                        Calculated at: {dateTime(p.calculatedAt)}
                        {' · '}
                        Policy #{p.policyId}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
