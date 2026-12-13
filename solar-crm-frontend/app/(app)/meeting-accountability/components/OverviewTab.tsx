'use client';

import SearchableSelect from './SearchableSelect';

import { useEffect, useState } from 'react';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type OverviewSummary = {
  totalAssignments: number;
  uniqueMeetings: number;
  assignmentCycles: number;

  pendingResponses: number;
  acceptedAssignments: number;
  rejectedAssignments: number;
  timedOutAssignments: number;
  notificationFailedAssignments: number;
  cancelledAssignments: number;
  supersededAssignments: number;

  currentAssignments: number;
  forcedRetentions: number;
  forwardedAssignments: number;

  pendingRejectionReasons: number;
  pendingRejectionReviews: number;
  approvedRejectionReasons: number;
  invalidRejectionReasons: number;

  pendingActivities: number;
  completedActivities: number;
  missedActivities: number;

  whatsappSent: number;
  whatsappDelivered: number;
  notificationIssues: number;
};

type OverviewResponse = {
  generatedAt: string;
  summary: OverviewSummary;
};

type Manager = {
  userId: number;
  managerName: string;
  cityKey: string;
};

type CityConfiguration = {
  managers: Manager[];
  cities: {
    cityKey: string;
  }[];
};

type Filters = {
  fromDate: string;
  toDate: string;
  cityKey: string;
  managerUserId: string;
};

type Metric = {
  key: keyof OverviewSummary;
  label: string;
  description: string;
  color?: string;
};

const EMPTY_FILTERS: Filters = {
  fromDate: '',
  toDate: '',
  cityKey: '',
  managerUserId: '',
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

const SECTIONS: {
  title: string;
  description: string;
  metrics: Metric[];
}[] = [
  {
    title: 'Overall Assignment Statistics',
    description:
      'Meeting coverage, assignment attempts and current ownership.',
    metrics: [
      {
        key: 'uniqueMeetings',
        label: 'Unique Meetings',
        description:
          'Distinct meeting groups tracked.',
        color: 'text-blue-700',
      },
      {
        key: 'totalAssignments',
        label: 'Total Assignment Attempts',
        description:
          'Includes forwarded and historical attempts.',
      },
      {
        key: 'assignmentCycles',
        label: 'Assignment Cycles',
        description:
          'Distinct assignment cycles initiated.',
      },
      {
        key: 'currentAssignments',
        label: 'Current Assignments',
        description:
          'Attempts marked as current.',
        color: 'text-blue-700',
      },
      {
        key: 'forwardedAssignments',
        label: 'Forwarded Assignments',
        description:
          'Second and subsequent assignment attempts.',
        color: 'text-indigo-700',
      },
      {
        key: 'forcedRetentions',
        label: 'Forced Retentions',
        description:
          'Assignments retained under the final manager rule.',
        color: 'text-amber-700',
      },
    ],
  },
  {
    title: 'Meeting Manager Responses',
    description:
      'Response outcomes across the selected assignment attempts.',
    metrics: [
      {
        key: 'pendingResponses',
        label: 'Pending Responses',
        description:
          'Assignments awaiting a completed response.',
        color: 'text-amber-700',
      },
      {
        key: 'acceptedAssignments',
        label: 'Accepted',
        description:
          'Assignments accepted by managers.',
        color: 'text-green-700',
      },
      {
        key: 'rejectedAssignments',
        label: 'Rejected',
        description:
          'Assignments rejected by managers.',
        color: 'text-red-600',
      },
      {
        key: 'timedOutAssignments',
        label: 'Response Timed Out',
        description:
          'Response deadline expired.',
        color: 'text-red-600',
      },
      {
        key: 'notificationFailedAssignments',
        label: 'Notification Failed',
        description:
          'Attempts closed with notification failure.',
        color: 'text-orange-700',
      },
      {
        key: 'cancelledAssignments',
        label: 'Cancelled',
        description:
          'Cancelled assignment attempts.',
      },
      {
        key: 'supersededAssignments',
        label: 'Superseded',
        description:
          'Attempts replaced or superseded.',
      },
    ],
  },
  {
    title: 'Rejection Reasons & Reviews',
    description:
      'Monitor rejection reasons and management decisions.',
    metrics: [
      {
        key: 'pendingRejectionReasons',
        label: 'Awaiting Rejection Reason',
        description:
          'Rejection initiated but reason still awaited.',
        color: 'text-amber-700',
      },
      {
        key: 'pendingRejectionReviews',
        label: 'Pending Reviews',
        description:
          'Submitted reasons awaiting review.',
        color: 'text-amber-700',
      },
      {
        key: 'approvedRejectionReasons',
        label: 'Valid Rejection Reasons',
        description:
          'Reasons approved by authorized reviewers.',
        color: 'text-green-700',
      },
      {
        key: 'invalidRejectionReasons',
        label: 'Invalid Rejection Reasons',
        description:
          'Reasons rejected by authorized reviewers.',
        color: 'text-red-600',
      },
    ],
  },
  {
    title: 'Daily Activity Compliance',
    description:
      'Track required meeting activity after assignment acceptance.',
    metrics: [
      {
        key: 'pendingActivities',
        label: 'Pending Activity',
        description:
          'Required meeting activity still awaited.',
        color: 'text-amber-700',
      },
      {
        key: 'completedActivities',
        label: 'Activity Completed',
        description:
          'Qualifying activity requirement satisfied.',
        color: 'text-green-700',
      },
      {
        key: 'missedActivities',
        label: 'Activity Missed',
        description:
          'Required activity deadline missed.',
        color: 'text-red-600',
      },
    ],
  },
  {
    title: 'WhatsApp Notification Monitoring',
    description:
      'Assignment message delivery and outstanding notification issues.',
    metrics: [
      {
        key: 'whatsappSent',
        label: 'WhatsApp Sent',
        description:
          'Attempts with recorded message sending.',
        color: 'text-blue-700',
      },
      {
        key: 'whatsappDelivered',
        label: 'WhatsApp Delivered',
        description:
          'Attempts with recorded delivery.',
        color: 'text-green-700',
      },
      {
        key: 'notificationIssues',
        label: 'Pending Notification Issues',
        description:
          'Pending responses with recorded notification or rejection prompt failures.',
        color: 'text-red-600',
      },
    ],
  },
];

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString(
    'en-IN',
  );
}

function formatDateTime(value: string) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function getPercentage(
  numerator: number,
  denominator: number,
) {
  if (denominator <= 0) return null;

  return Math.round(
    (numerator / denominator) * 1000,
  ) / 10;
}

function MetricCard({
  metric,
  summary,
}: {
  metric: Metric;
  summary: OverviewSummary;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-sm font-medium text-slate-600">
        {metric.label}
      </p>

      <p
        className={`mt-2 text-3xl font-bold ${
          metric.color || 'text-slate-900'
        }`}
      >
        {formatNumber(summary[metric.key])}
      </p>

      <p className="mt-2 text-xs leading-relaxed text-slate-500">
        {metric.description}
      </p>
    </div>
  );
}

function RateCard({
  label,
  numerator,
  denominator,
  description,
  color,
}: {
  label: string;
  numerator: number;
  denominator: number;
  description: string;
  color: string;
}) {
  const percentage = getPercentage(
    numerator,
    denominator,
  );

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <p className="text-sm font-semibold text-slate-700">
        {label}
      </p>

      <p className="mt-2 text-2xl font-bold text-slate-900">
        {percentage === null
          ? '—'
          : `${percentage}%`}
      </p>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${color}`}
          style={{
            width: `${Math.min(
              100,
              Math.max(0, percentage ?? 0),
            )}%`,
          }}
        />
      </div>

      <p className="mt-2 text-xs text-slate-500">
        {formatNumber(numerator)}
        {' / '}
        {formatNumber(denominator)}
      </p>

      <p className="mt-1 text-xs text-slate-500">
        {description}
      </p>
    </div>
  );
}

export default function OverviewTab() {
  const [filters, setFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [report, setReport] =
    useState<OverviewResponse | null>(null);

  const [configuration, setConfiguration] =
    useState<CityConfiguration | null>(null);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [configurationError, setConfigurationError] =
    useState('');

  const loadConfiguration = async () => {
    setConfigurationError('');

    try {
      const response =
        await accountabilityApi.get<CityConfiguration>(
          '/city-configuration',
        );

      setConfiguration(response.data);
    } catch (err) {
      setConfigurationError(
        getAccountabilityError(err),
      );
    }
  };

  const loadOverview = async (
    nextFilters: Filters,
  ) => {
    setLoading(true);
    setError('');

    try {
      const params = Object.fromEntries(
        Object.entries(nextFilters).filter(
          ([, value]) => Boolean(value),
        ),
      );

      const response =
        await accountabilityApi.get<OverviewResponse>(
          '/overview',
          { params },
        );

      setReport(response.data);
      setAppliedFilters({
        ...nextFilters,
      });
    } catch (err) {
      setReport(null);
      setError(getAccountabilityError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfiguration();

    void loadOverview({
      ...EMPTY_FILTERS,
    });
  }, []);

  const applyFilters = () => {
    if (
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      setError(
        'From date must not be after to date.',
      );

      return;
    }

    void loadOverview(filters);
  };

  const clearFilters = () => {
    const nextFilters = {
      ...EMPTY_FILTERS,
    };

    setFilters(nextFilters);

    void loadOverview(nextFilters);
  };

  const filteredManagers = (
    configuration?.managers || []
  )
    .filter(
      (manager) =>
        !filters.cityKey ||
        manager.cityKey === filters.cityKey,
    )
    .sort((a, b) =>
      a.managerName.localeCompare(
        b.managerName,
      ),
    );

  const summary = report?.summary;

  const completedResponses = summary
    ? summary.acceptedAssignments +
      summary.rejectedAssignments +
      summary.timedOutAssignments
    : 0;

  const reviewedReasons = summary
    ? summary.approvedRejectionReasons +
      summary.invalidRejectionReasons
    : 0;

  const resolvedActivities = summary
    ? summary.completedActivities +
      summary.missedActivities
    : 0;

  const appliedManager =
    configuration?.managers.find(
      (manager) =>
        String(manager.userId) ===
        appliedFilters.managerUserId,
    );

  return (
    <div className="space-y-5">

      {/* Header */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Accountability Overview
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Monitor assignment responses, daily
            activity, rejection reviews and
            notification delivery.
          </p>

          {report && (
            <p className="mt-2 text-xs text-slate-500">
              Last generated:
              {' '}
              {formatDateTime(
                report.generatedAt,
              )}
              {' '}IST
            </p>
          )}
        </div>

        <button
          type="button"
          className={secondaryButton}
          disabled={loading}
          onClick={() => {
            void loadOverview(
              appliedFilters,
            );

            void loadConfiguration();
          }}
        >
          {loading
            ? 'Refreshing...'
            : 'Refresh Dashboard'}
        </button>
      </section>

      {/* Filters */}

      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <div>
          <h3 className="font-bold text-slate-900">
            Dashboard Filters
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            Date filters apply to the assignment
            date, using the configured backend
            timezone.
          </p>
        </div>

        {configurationError && (
          <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            City and manager options could not
            be loaded.
            {' '}
            {configurationError}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              From Date
            </label>

            <input
              type="date"
              className={inputClass}
              value={filters.fromDate}
              max={filters.toDate || undefined}
              disabled={loading}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  fromDate: event.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              To Date
            </label>

            <input
              type="date"
              className={inputClass}
              value={filters.toDate}
              min={filters.fromDate || undefined}
              disabled={loading}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  toDate: event.target.value,
                }))
              }
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              City
            </label>

            <select
              className={inputClass}
              value={filters.cityKey}
              disabled={loading}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  cityKey: event.target.value,
                  managerUserId: '',
                }))
              }
            >
              <option value="">
                All Cities
              </option>

              {(configuration?.cities || [])
                .map((city) => city.cityKey)
                .sort()
                .map((city) => (
                  <option
                    key={city}
                    value={city}
                  >
                    {city}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">
              Meeting Manager
            </label>

            <SearchableSelect
              options={(filteredManagers)
                .map((manager) => ({
                  value: String(manager.userId),
                  label: manager.managerName,
                  description: [
                    manager.cityKey || 'No City',
                    'mobileNumber' in manager
                      ? String(manager.mobileNumber || '')
                      : '',
                    `User ID: ${manager.userId}`,
                  ].filter(Boolean).join(' · '),
                  searchText: [
                    manager.managerName,
                    manager.cityKey,
                    'mobileNumber' in manager
                      ? String(manager.mobileNumber || '')
                      : '',
                    String(manager.userId),
                  ].filter(Boolean).join(' '),
                }))
                .sort((a, b) =>
                  a.label.localeCompare(b.label)
                )}
              value={filters.managerUserId}
              onChange={(value) =>
                setFilters((previous) => ({
                  ...previous,
                  managerUserId: value,
                }))}
              placeholder="All Meeting Managers"
              searchPlaceholder="Search name, city or mobile..."
              emptyLabel="No matching Meeting Managers."
              ariaLabel="Filter by Meeting Manager"
              disabled={loading || !configuration}
              allowClear
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={clearFilters}
          >
            Clear Filters
          </button>

          <button
            type="button"
            className={primaryButton}
            disabled={loading}
            onClick={applyFilters}
          >
            Apply Filters
          </button>
        </div>

        {report && (
          <div className="flex flex-wrap gap-x-5 gap-y-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <span>
              Period:
              {' '}
              <strong>
                {appliedFilters.fromDate ||
                  'Beginning'}
                {' to '}
                {appliedFilters.toDate ||
                  'Present'}
              </strong>
            </span>

            <span>
              City:
              {' '}
              <strong>
                {appliedFilters.cityKey ||
                  'All Cities'}
              </strong>
            </span>

            <span>
              Manager:
              {' '}
              <strong>
                {appliedManager?.managerName ||
                  appliedFilters.managerUserId ||
                  'All Managers'}
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* Error and loading states */}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">
          Loading accountability dashboard...
        </div>
      )}

      {!loading && summary && (
        <>
          {summary.totalAssignments === 0 && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
              No accountability assignment
              records found for the selected
              filters. Existing meetings without
              accountability records are not
              included in these statistics.
            </div>
          )}

          {/* Operational rates */}

          <section className="space-y-4 rounded-2xl border bg-white p-5">
            <div>
              <h3 className="font-bold text-slate-900">
                Operational Indicators
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Operational compliance indicators,
                separate from the configurable
                Meeting Manager performance rating.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <RateCard
                label="Acceptance Rate"
                numerator={
                  summary.acceptedAssignments
                }
                denominator={
                  completedResponses
                }
                description="Accepted out of accepted, rejected and timed-out attempts."
                color="bg-green-500"
              />

              <RateCard
                label="Response Compliance"
                numerator={
                  summary.acceptedAssignments +
                  summary.rejectedAssignments
                }
                denominator={
                  completedResponses
                }
                description="Completed responses out of completed responses and timeouts."
                color="bg-blue-500"
              />

              <RateCard
                label="Valid Rejection Rate"
                numerator={
                  summary.approvedRejectionReasons
                }
                denominator={
                  reviewedReasons
                }
                description="Approved reasons out of reviewed rejection reasons."
                color="bg-indigo-500"
              />

              <RateCard
                label="Activity Compliance"
                numerator={
                  summary.completedActivities
                }
                denominator={
                  resolvedActivities
                }
                description="Completed activity out of completed and missed requirements."
                color="bg-green-500"
              />
            </div>
          </section>

          {/* All dashboard sections */}

          {SECTIONS.map((section) => (
            <section
              key={section.title}
              className="space-y-4 rounded-2xl border bg-white p-5 shadow-sm"
            >
              <div>
                <h3 className="font-bold text-slate-900">
                  {section.title}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  {section.description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
                {section.metrics.map(
                  (metric) => (
                    <MetricCard
                      key={metric.key}
                      metric={metric}
                      summary={summary}
                    />
                  ),
                )}
              </div>
            </section>
          ))}

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
            <strong>
              Understanding this dashboard:
            </strong>
            {' '}
            Assignment attempts, unique meetings
            and assignment cycles represent
            different counts. Forwarding a meeting
            can create multiple attempts for the
            same meeting. These statistics reflect
            accountability records only. Penalty
            amounts, payroll deductions and
            configurable performance ratings are
            available in their respective sections.
          </div>
        </>
      )}
    </div>
  );
}