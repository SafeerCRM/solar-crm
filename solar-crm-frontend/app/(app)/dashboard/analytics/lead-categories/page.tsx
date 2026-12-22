'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { getAuthHeaders } from '@/lib/authHeaders';

const apiBaseUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL;

type CategoryOption = {
  id: number;
  name: string;
  isActive: boolean;
};

type CategoryRow = {
  categoryId: number;
  categoryCode: string;
  categoryName: string;
  isActive: boolean;
  totalLeads: number;
  activeLeads: number;
  archivedLeads: number;
  assignedLeads: number;
  unassignedLeads: number;
  meetingLeads: number;
  projectLeads: number;
  totalProjects: number;
  meetingConversionRate: number;
  projectConversionRate: number;
};

type ManagerRow = {
  managerId: number;
  managerName: string;
  isCurrentLeadManager: boolean;
  currentActiveLeads: number;
  leadsCreated: number;
  leadsReceived: number;
  assignmentEvents: number;
  leadsTransferredOut: number;
  callsLogged: number;
  leadsCalled: number;
  followupsCompleted: number;
  meetingsAttributed: number;
  meetingLeads: number;
  projectsAttributed: number;
  projectLeads: number;
};

type Report = {
  fromDate: string;
  toDate: string;
  categoryId: number | null;
  generatedAt: string;
  assignmentHistoryAvailableSince: string | null;

  summary: {
    totalLeads: number;
    meetingLeads: number;
    projectLeads: number;
    totalProjects: number;
    unassignedLeads: number;
    projectConversionRate: number;
  };

  categories: CategoryRow[];
  managers: ManagerRow[];
  unattributed: ManagerRow | null;
};

const fmt = (value: number) =>
  Number(value || 0).toLocaleString('en-IN');

const todayIST = () => {
  const parts = new Intl.DateTimeFormat(
    'en-GB',
    {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    },
  ).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(
      (part) => [part.type, part.value],
    ),
  );

  return `${values.year}-${values.month}-${values.day}`;
};

const formatDateTime = (
  value: string | null,
) =>
  value
    ? new Date(value).toLocaleString(
        'en-IN',
        {
          timeZone: 'Asia/Kolkata',
        },
      )
    : 'Not available';

function MetricCard({
  label,
  value,
  color = 'text-gray-900',
}: {
  label: string;
  value: string;
  color?: string;
}) {
  return (
    <div className="rounded-2xl border bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-gray-500">
        {label}
      </p>

      <p className={`mt-2 text-3xl font-bold ${color}`}>
        {value}
      </p>
    </div>
  );
}

function ReportChart({
  title,
  description,
  data,
  nameKey,
  series,
  percentage = false,
}: {
  title: string;
  description?: string;
  data: any[];
  nameKey: string;
  series: {
    key: string;
    label: string;
    color: string;
  }[];
  percentage?: boolean;
}) {
  const height = Math.max(
    280,
    data.length * (
      series.length > 1 ? 64 : 40
    ) + 50,
  );

  return (
    <section className="min-w-0 rounded-2xl border bg-white p-4 shadow-sm md:p-5">
      <h2 className="font-bold text-gray-900">
        {title}
      </h2>

      {description && (
        <p className="mt-1 text-xs text-gray-500">
          {description}
        </p>
      )}

      {!data.length ? (
        <p className="py-10 text-center text-sm text-gray-500">
          No data available for this report.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <div
            style={{
              height,
              minWidth: 480,
            }}
          >
            <ResponsiveContainer
              width="100%"
              height="100%"
            >
              <BarChart
                layout="vertical"
                data={data}
                margin={{
                  top: 5,
                  right: 10,
                  bottom: 5,
                  left: 5,
                }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  horizontal={false}
                />

                <XAxis
                  type="number"
                  allowDecimals={percentage}
                  domain={
                    percentage
                      ? [0, 100]
                      : [0, 'auto']
                  }
                  tick={{
                    fontSize: 11,
                  }}
                  tickFormatter={(value) =>
                    percentage
                      ? `${value}%`
                      : fmt(Number(value))
                  }
                />

                <YAxis
                  type="category"
                  dataKey={nameKey}
                  width={150}
                  tick={{
                    fontSize: 11,
                  }}
                />

                <Tooltip
                  formatter={(value: any) =>
                    percentage
                      ? `${Number(value || 0).toFixed(2)}%`
                      : fmt(Number(value))
                  }
                />

                <Legend
                  wrapperStyle={{
                    fontSize: 11,
                  }}
                />

                {series.map((item) => (
                  <Bar
                    key={item.key}
                    dataKey={item.key}
                    name={item.label}
                    fill={item.color}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </section>
  );
}

export default function LeadCategoryAnalyticsPage() {
  const today = todayIST();

  const [allowed, setAllowed] =
    useState<boolean | null>(null);

  const [fromDate, setFromDate] =
    useState(`${today.slice(0, 7)}-01`);

  const [toDate, setToDate] =
    useState(today);

  const [categoryId, setCategoryId] =
    useState('');

  const [categoryOptions, setCategoryOptions] =
    useState<CategoryOption[]>([]);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [report, setReport] =
    useState<Report | null>(null);

  const [activeView, setActiveView] =
    useState<'CATEGORIES' | 'MANAGERS'>(
      'CATEGORIES',
    );

  const fetchReport = async () => {
    if (
      !fromDate ||
      !toDate ||
      fromDate > toDate
    ) {
      setError('Please select a valid date range.');
      return;
    }

    try {
      setLoading(true);
      setError('');
      setReport(null);

      const res = await axios.get(
        `${apiBaseUrl}/lead-category-analytics`,
        {
          headers: getAuthHeaders(),

          params: {
            fromDate,
            toDate,
            categoryId:
              categoryId || undefined,
          },
        },
      );

      setReport(res.data);

    } catch (err: any) {
      const message =
        err?.response?.data?.message;

      setError(
        Array.isArray(message)
          ? message.join(', ')
          : message ||
            'Unable to generate lead analytics report.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      const roles =
        Array.isArray(user.roles)
          ? user.roles
          : user.role
            ? [user.role]
            : [];

      const owner = roles.includes('OWNER');

      setAllowed(owner);

      if (!owner) return;

      void axios.get(
        `${apiBaseUrl}/lead-categories`,
        {
          headers: getAuthHeaders(),
        },
      ).then(({ data }) => {
        setCategoryOptions(
          Array.isArray(data) ? data : [],
        );
      }).catch((err) => {
        console.error(
          'Unable to load category options',
          err,
        );
      });

      void fetchReport();

    } catch {
      setAllowed(false);
    }
  }, []);

  if (allowed === null) {
    return <p className="p-6">Loading analytics...</p>;
  }

  if (!allowed) {
    return (
      <div className="rounded-xl border bg-white p-6">
        <h1 className="font-semibold">
          Access restricted
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          This report is available to the Owner.
        </p>
      </div>
    );
  }

  const categoryChartData =
    (report?.categories || [])
      .filter(
        (item) => item.totalLeads > 0,
      )
      .sort(
        (a, b) => b.totalLeads - a.totalLeads,
      );

  const conversionChartData =
    [...categoryChartData].sort(
      (a, b) =>
        b.projectConversionRate -
        a.projectConversionRate,
    );

  const managerChartData =
    (report?.managers || [])
      .filter(
        (item) =>
          item.meetingsAttributed > 0 ||
          item.projectsAttributed > 0,
      );

  const selectedReportCategory =
    categoryOptions.find(
      (category) =>
        category.id === report?.categoryId,
    );

  return (
    <div className="min-h-screen space-y-5 bg-slate-100 p-4 md:p-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-white p-5 shadow-sm">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Lead Performance Analytics
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Acquisition category conversion and
            recorded Lead Manager performance.
          </p>
        </div>

        <Link
          href="/dashboard/analytics"
          className="rounded-lg border px-4 py-2 text-sm font-semibold"
        >
          Back to Analytics
        </Link>
      </header>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void fetchReport();
        }}
        className="grid gap-4 rounded-2xl bg-white p-5 shadow-sm md:grid-cols-4"
      >
        <label className="space-y-1">
          <span className="text-xs font-semibold text-gray-600">
            From Date
          </span>

          <input
            type="date"
            required
            disabled={loading}
            value={fromDate}
            max={toDate}
            onChange={(e) =>
              setFromDate(e.target.value)
            }
            className="w-full rounded-lg border p-2.5 text-sm"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-semibold text-gray-600">
            To Date
          </span>

          <input
            type="date"
            required
            disabled={loading}
            value={toDate}
            min={fromDate}
            max={today}
            onChange={(e) =>
              setToDate(e.target.value)
            }
            className="w-full rounded-lg border p-2.5 text-sm"
          />
        </label>

        <label className="space-y-1">
          <span className="text-xs font-semibold text-gray-600">
            Lead Category
          </span>

          <select
            value={categoryId}
            disabled={loading}
            onChange={(e) =>
              setCategoryId(e.target.value)
            }
            className="w-full rounded-lg border bg-white p-2.5 text-sm"
          >
            <option value="">
              All Categories
            </option>

            {categoryOptions.map((category) => (
              <option
                key={category.id}
                value={category.id}
              >
                {category.name}
              </option>
            ))}
          </select>
        </label>

        <div className="flex items-end">
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {loading
              ? 'Generating...'
              : 'Generate Report'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl bg-white p-10 text-center text-sm text-gray-500">
          Calculating lead conversion and manager activity...
        </div>
      )}

      {report && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
            <span>
              {report.fromDate} to {report.toDate}
              {' · '}
              {selectedReportCategory?.name ||
                'All Categories'}
            </span>

            <span>
              Generated: {formatDateTime(report.generatedAt)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <MetricCard
              label="Total Leads Generated"
              value={fmt(report.summary.totalLeads)}
            />

            <MetricCard
              label="Leads Reached Meeting"
              value={fmt(report.summary.meetingLeads)}
              color="text-blue-700"
            />

            <MetricCard
              label="Leads Reached Project"
              value={fmt(report.summary.projectLeads)}
              color="text-green-700"
            />

            <MetricCard
              label="Total Linked Projects"
              value={fmt(report.summary.totalProjects)}
            />

            <MetricCard
              label="Project Conversion Rate"
              value={`${report.summary.projectConversionRate}%`}
              color="text-green-700"
            />

            <MetricCard
              label="Currently Unassigned"
              value={fmt(report.summary.unassignedLeads)}
              color="text-orange-700"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {([
              ['CATEGORIES', 'Category Performance'],
              ['MANAGERS', 'Lead Manager Performance'],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setActiveView(value)}
                className={`rounded-xl px-5 py-3 text-sm font-semibold ${
                  activeView === value
                    ? 'bg-slate-900 text-white'
                    : 'border bg-white text-gray-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {activeView === 'CATEGORIES' ? (
            <>
              <ReportChart
                title="Category-wise Lead Conversion"
                description="Leads created in the selected period, with linked meetings and projects observed up to report generation."
                data={categoryChartData}
                nameKey="categoryName"
                series={[
                  {
                    key: 'totalLeads',
                    label: 'Total Leads',
                    color: '#64748b',
                  },
                  {
                    key: 'meetingLeads',
                    label: 'Reached Meeting',
                    color: '#2563eb',
                  },
                  {
                    key: 'projectLeads',
                    label: 'Reached Project',
                    color: '#16a34a',
                  },
                ]}
              />

              <ReportChart
                title="Project Conversion Rate"
                description="Percentage of unique leads in each category linked to at least one visible project."
                data={conversionChartData}
                nameKey="categoryName"
                percentage
                series={[
                  {
                    key: 'projectConversionRate',
                    label: 'Project Conversion',
                    color: '#16a34a',
                  },
                ]}
              />

              <section className="rounded-2xl bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold">
                  Category Report
                </h2>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1000px] text-left text-sm">
                    <thead className="bg-slate-100 text-xs">
                      <tr>
                        {[
                          'Category',
                          'Total',
                          'Active',
                          'Archived',
                          'Assigned',
                          'Unassigned',
                          'Reached Meeting',
                          'Reached Project',
                          'Projects',
                          'Conversion',
                        ].map((label) => (
                          <th
                            key={label}
                            className="whitespace-nowrap p-3"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {report.categories.map((row) => (
                        <tr
                          key={row.categoryId}
                          className="border-b"
                        >
                          <td className="p-3 font-semibold">
                            {row.categoryName}
                          </td>

                          {[
                            row.totalLeads,
                            row.activeLeads,
                            row.archivedLeads,
                            row.assignedLeads,
                            row.unassignedLeads,
                            row.meetingLeads,
                            row.projectLeads,
                            row.totalProjects,
                          ].map((value, index) => (
                            <td
                              key={index}
                              className="p-3 tabular-nums"
                            >
                              {fmt(value)}
                            </td>
                          ))}

                          <td className="p-3 font-semibold text-green-700">
                            {row.projectConversionRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : (
            <>
              <ReportChart
                title="Lead Manager — Meeting & Project Contributions"
                description="Records created within the selected period, using their stored Lead Manager attribution."
                data={managerChartData}
                nameKey="managerName"
                series={[
                  {
                    key: 'meetingsAttributed',
                    label: 'Meetings',
                    color: '#2563eb',
                  },
                  {
                    key: 'projectsAttributed',
                    label: 'Projects',
                    color: '#16a34a',
                  },
                ]}
              />

              <ReportChart
                title="Recorded Manager Activity"
                description="Work recorded during the selected reporting period."
                data={report.managers.filter(
                  (item) =>
                    item.callsLogged > 0 ||
                    item.followupsCompleted > 0 ||
                    item.leadsReceived > 0,
                )}
                nameKey="managerName"
                series={[
                  {
                    key: 'callsLogged',
                    label: 'Calls Logged',
                    color: '#64748b',
                  },
                  {
                    key: 'followupsCompleted',
                    label: 'Follow-ups Completed',
                    color: '#d97706',
                  },
                  {
                    key: 'leadsReceived',
                    label: 'Leads Received',
                    color: '#2563eb',
                  },
                ]}
              />

              <section className="rounded-2xl bg-white p-5 shadow-sm">
                <h2 className="mb-4 font-bold">
                  Lead Manager Performance Report
                </h2>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1200px] text-left text-sm">
                    <thead className="bg-slate-100 text-xs">
                      <tr>
                        {[
                          'Lead Manager',
                          'Current Active Leads',
                          'Leads Created',
                          'Leads Received',
                          'Assignment Events',
                          'Transferred Out',
                          'Calls Logged',
                          'Unique Leads Called',
                          'Follow-ups Completed',
                          'Meetings',
                          'Projects',
                        ].map((label) => (
                          <th
                            key={label}
                            className="whitespace-nowrap p-3"
                          >
                            {label}
                          </th>
                        ))}
                      </tr>
                    </thead>

                    <tbody>
                      {report.managers.map((row) => (
                        <tr
                          key={row.managerId}
                          className="border-b"
                        >
                          <td className="p-3 font-semibold">
                            {row.managerName}

                            {!row.isCurrentLeadManager && (
                              <span className="block text-xs font-normal text-gray-500">
                                Historical attribution
                              </span>
                            )}
                          </td>

                          {[
                            row.currentActiveLeads,
                            row.leadsCreated,
                            row.leadsReceived,
                            row.assignmentEvents,
                            row.leadsTransferredOut,
                            row.callsLogged,
                            row.leadsCalled,
                            row.followupsCompleted,
                            row.meetingsAttributed,
                            row.projectsAttributed,
                          ].map((value, index) => (
                            <td
                              key={index}
                              className="p-3 tabular-nums"
                            >
                              {fmt(value)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {report.unattributed && (
                <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <h3 className="font-semibold text-amber-900">
                    Missing Historical Attribution
                  </h3>

                  <p className="mt-2 text-sm text-amber-800">
                    {fmt(report.unattributed.meetingsAttributed)}
                    {' meetings and '}
                    {fmt(report.unattributed.projectsAttributed)}
                    {' projects do not have a recorded Lead Manager.'}
                  </p>
                </section>
              )}

              <div className="rounded-xl border bg-white p-4 text-xs leading-6 text-gray-600">
                <p>
                  Current Active Leads is a live workload figure.
                  Other activity metrics use the selected period.
                </p>

                <p>
                  Assignment history available since:
                  {' '}
                  {report.assignmentHistoryAvailableSince
                    ? formatDateTime(
                        report.assignmentHistoryAvailableSince,
                      )
                    : 'No assignment history recorded yet.'}
                </p>

                <p>
                  Historical ownership is not reconstructed
                  or credited without recorded evidence.
                </p>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
