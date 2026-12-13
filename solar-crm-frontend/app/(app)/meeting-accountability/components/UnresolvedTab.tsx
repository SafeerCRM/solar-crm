'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type UnresolvedSummary = {
  totalUnresolved: number;
  ambiguousCity: number;
  invalidManualCity: number;
  cityNotResolved: number;
  noEligibleManager: number;
};

type MeetingDetails = {
  id: number;
  meetingGroupId: number;
  customerName: string;
  mobile: string;
  address: string;
  gpsAddress: string | null;
  scheduledAt: string | null;
  status: string;
  assignedTo: number | null;
  assignedToName: string | null;
};

type UnresolvedAssignment = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  issueType: string;
  cityKey: string | null;
  candidateCities: unknown[];
  excludedManagers: unknown[];
  remarks: string | null;
  reportedAt: string;
  meeting: MeetingDetails | null;
};

type UnresolvedResponse = {
  summary: UnresolvedSummary;
  data: UnresolvedAssignment[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type Configuration = {
  cities: {
    cityKey: string;
  }[];
};

type Filters = {
  issueType: string;
  cityKey: string;
  meetingGroupId: string;
  fromDate: string;
  toDate: string;
};

const EMPTY_FILTERS: Filters = {
  issueType: '',
  cityKey: '',
  meetingGroupId: '',
  fromDate: '',
  toDate: '',
};

const ISSUE_TYPES = [
  {
    value: 'AMBIGUOUS_CITY',
    label: 'Ambiguous City',
    description:
      'Multiple possible cities were identified.',
  },
  {
    value: 'INVALID_MANUAL_CITY',
    label: 'Invalid Manual City',
    description:
      'The manually selected city could not be validated.',
  },
  {
    value: 'CITY_NOT_RESOLVED',
    label: 'City Not Resolved',
    description:
      'A city could not be identified from available information.',
  },
  {
    value: 'NO_ELIGIBLE_MANAGER',
    label: 'No Eligible Manager',
    description:
      'No eligible manager was available in the configured city priority.',
  },
];

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

function humanize(value?: string | null) {
  if (!value) return '—';

  return value
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) =>
      char.toUpperCase(),
    );
}

function formatDateTime(
  value?: string | null,
) {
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

function formatNumber(value: number) {
  return Number(value || 0).toLocaleString(
    'en-IN',
  );
}

function Field({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">
        {label}
      </p>

      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-slate-800">
        {value === null ||
        value === undefined ||
        value === ''
          ? '—'
          : value}
      </p>
    </div>
  );
}

function formatDiagnostic(
  value: unknown,
): string {
  if (
    value === null ||
    value === undefined
  ) {
    return '—';
  }

  if (typeof value === 'string') {
    return value;
  }

  if (
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value
      .map(formatDiagnostic)
      .join(', ');
  }

  if (typeof value === 'object') {
    return Object.entries(
      value as Record<string, unknown>,
    )
      .map(
        ([key, item]) =>
          `${humanize(
            key.replace(
              /([a-z])([A-Z])/g,
              '$1 $2',
            ),
          )}: ${formatDiagnostic(item)}`,
      )
      .join('\n');
  }

  return String(value);
}

function DiagnosticList({
  title,
  items,
}: {
  title: string;
  items: unknown[];
}) {
  if (
    !Array.isArray(items) ||
    items.length === 0
  ) {
    return null;
  }

  return (
    <section className="space-y-2 rounded-xl border bg-slate-50 p-4">
      <h4 className="text-sm font-semibold text-slate-900">
        {title}
        {' '}
        ({items.length})
      </h4>

      {items.map((item, index) => (
        <div
          key={index}
          className="whitespace-pre-wrap break-words rounded-lg border bg-white p-3 text-xs leading-relaxed text-slate-700"
        >
          {formatDiagnostic(item)}
        </div>
      ))}
    </section>
  );
}

function IssueBadge({
  issueType,
}: {
  issueType: string;
}) {
  const issue = ISSUE_TYPES.find(
    (item) => item.value === issueType,
  );

  const color =
    issueType === 'NO_ELIGIBLE_MANAGER'
      ? 'bg-red-100 text-red-700'
      : issueType === 'AMBIGUOUS_CITY'
        ? 'bg-amber-100 text-amber-800'
        : 'bg-orange-100 text-orange-700';

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${color}`}
    >
      {issue?.label ||
        humanize(issueType)}
    </span>
  );
}

export default function UnresolvedTab() {
  const [filters, setFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [report, setReport] =
    useState<UnresolvedResponse | null>(
      null,
    );

  const [configuration, setConfiguration] =
    useState<Configuration | null>(
      null,
    );

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [configurationError, setConfigurationError] =
    useState('');

  const [limit, setLimit] =
    useState(25);

  const [expandedIds, setExpandedIds] =
    useState<number[]>([]);

  const updateFilter = (
    key: keyof Filters,
    value: string,
  ) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const loadConfiguration = async () => {
    setConfigurationError('');

    try {
      const response =
        await accountabilityApi.get<Configuration>(
          '/city-configuration',
        );

      setConfiguration(response.data);
    } catch (err) {
      setConfigurationError(
        getAccountabilityError(err),
      );
    }
  };

  const loadUnresolved = async (
    nextFilters: Filters,
    page = 1,
    nextLimit = limit,
  ) => {
    setLoading(true);
    setError('');

    try {
      const params = {
        ...Object.fromEntries(
          Object.entries(
            nextFilters,
          ).filter(
            ([, value]) =>
              Boolean(value),
          ),
        ),
        page,
        limit: nextLimit,
      };

      const response =
        await accountabilityApi.get<UnresolvedResponse>(
          '/unresolved-assignments',
          { params },
        );

      setReport(response.data);

      setAppliedFilters({
        ...nextFilters,
      });

      setExpandedIds([]);
    } catch (err) {
      setReport(null);

      setError(
        getAccountabilityError(err),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfiguration();

    void loadUnresolved(
      { ...EMPTY_FILTERS },
      1,
      25,
    );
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

    if (
      filters.meetingGroupId &&
      (
        !/^\d+$/.test(
          filters.meetingGroupId,
        ) ||
        Number(
          filters.meetingGroupId,
        ) <= 0 ||
        !Number.isSafeInteger(
          Number(
            filters.meetingGroupId,
          ),
        )
      )
    ) {
      setError(
        'Enter a valid positive meeting group ID.',
      );

      return;
    }

    void loadUnresolved(
      filters,
      1,
      limit,
    );
  };

  const clearFilters = () => {
    const next = {
      ...EMPTY_FILTERS,
    };

    setFilters(next);

    void loadUnresolved(
      next,
      1,
      limit,
    );
  };

  const toggleDetails = (
    id: number,
  ) => {
    setExpandedIds((previous) =>
      previous.includes(id)
        ? previous.filter(
            (item) => item !== id,
          )
        : [...previous, id],
    );
  };

  const summary = report?.summary;

  const summaryCards = summary
    ? [
        {
          label: 'Total Unresolved',
          value: summary.totalUnresolved,
          color: 'text-slate-900',
        },
        {
          label: 'City Not Resolved',
          value: summary.cityNotResolved,
          color: 'text-orange-700',
        },
        {
          label: 'Ambiguous City',
          value: summary.ambiguousCity,
          color: 'text-amber-700',
        },
        {
          label: 'Invalid Manual City',
          value: summary.invalidManualCity,
          color: 'text-orange-700',
        },
        {
          label: 'No Eligible Manager',
          value: summary.noEligibleManager,
          color: 'text-red-700',
        },
      ]
    : [];

  return (
    <div className="space-y-5">

      {/* Header */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Unresolved Assignments
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Identify meetings where automatic
            assignment could not proceed.
          </p>

          <p className="mt-1 text-xs text-slate-500">
            All displayed timestamps are IST.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButton}
          disabled={loading}
          onClick={() => {
            void loadConfiguration();

            void loadUnresolved(
              appliedFilters,
              report?.page || 1,
              limit,
            );
          }}
        >
          {loading
            ? 'Refreshing...'
            : 'Refresh'}
        </button>
      </section>

      {/* Summary */}

      {!loading && summary && (
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
          {summaryCards.map((card) => (
            <div
              key={card.label}
              className="rounded-xl border bg-white p-4 shadow-sm"
            >
              <p className="text-sm font-medium text-slate-600">
                {card.label}
              </p>

              <p
                className={`mt-2 text-3xl font-bold ${card.color}`}
              >
                {formatNumber(
                  card.value,
                )}
              </p>
            </div>
          ))}
        </section>
      )}

      {/* Filters */}

      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <div>
          <h3 className="font-bold text-slate-900">
            Unresolved Assignment Filters
          </h3>

          <p className="mt-1 text-xs text-slate-500">
            Date filters apply to the reported
            assignment issue.
          </p>
        </div>

        {configurationError && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            City options could not be loaded.
            {' '}
            {configurationError}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Issue Type
            </label>

            <select
              className={inputClass}
              value={filters.issueType}
              disabled={loading}
              onChange={(event) =>
                updateFilter(
                  'issueType',
                  event.target.value,
                )
              }
            >
              <option value="">
                All Issues
              </option>

              {ISSUE_TYPES.map(
                (issue) => (
                  <option
                    key={issue.value}
                    value={issue.value}
                  >
                    {issue.label}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              City
            </label>

            <select
              className={inputClass}
              value={filters.cityKey}
              disabled={loading}
              onChange={(event) =>
                updateFilter(
                  'cityKey',
                  event.target.value,
                )
              }
            >
              <option value="">
                All Cities
              </option>

              {(configuration?.cities || [])
                .map(
                  (city) => city.cityKey,
                )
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
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Meeting Group ID
            </label>

            <input
              type="number"
              min={1}
              step={1}
              className={inputClass}
              value={
                filters.meetingGroupId
              }
              disabled={loading}
              placeholder="Enter meeting group ID"
              onChange={(event) =>
                updateFilter(
                  'meetingGroupId',
                  event.target.value,
                )
              }
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter'
                ) {
                  applyFilters();
                }
              }}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              From Date
            </label>

            <input
              type="date"
              className={inputClass}
              value={filters.fromDate}
              max={
                filters.toDate ||
                undefined
              }
              disabled={loading}
              onChange={(event) =>
                updateFilter(
                  'fromDate',
                  event.target.value,
                )
              }
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              To Date
            </label>

            <input
              type="date"
              className={inputClass}
              value={filters.toDate}
              min={
                filters.fromDate ||
                undefined
              }
              disabled={loading}
              onChange={(event) =>
                updateFilter(
                  'toDate',
                  event.target.value,
                )
              }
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
      </section>

      {/* Result count */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
        <div>
          <p className="text-xs text-slate-500">
            Matching Unresolved Meetings
          </p>

          <p className="mt-1 text-2xl font-bold text-slate-900">
            {report
              ? formatNumber(
                  report.total,
                )
              : '—'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">
            Records per page
          </span>

          <select
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={limit}
            disabled={loading}
            onChange={(event) => {
              const nextLimit =
                Number(
                  event.target.value,
                );

              setLimit(nextLimit);

              void loadUnresolved(
                appliedFilters,
                1,
                nextLimit,
              );
            }}
          >
            {[10, 25, 50, 100].map(
              (value) => (
                <option
                  key={value}
                  value={value}
                >
                  {value}
                </option>
              ),
            )}
          </select>
        </div>
      </section>

      {/* Loading and errors */}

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
          Loading unresolved assignments...
        </div>
      )}

      {!loading &&
        report?.data.length === 0 && (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <p className="font-semibold text-slate-800">
              No Unresolved Assignments
            </p>

            <p className="mt-2 text-sm text-slate-500">
              No unresolved assignment records
              match the selected filters.
            </p>
          </div>
        )}

      {/* Unresolved meeting cards */}

      {!loading &&
        report?.data.map((item) => {
          const issue = ISSUE_TYPES.find(
            (entry) =>
              entry.value ===
              item.issueType,
          );

          const expanded =
            expandedIds.includes(
              item.id,
            );

          return (
            <article
              key={item.id}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {item.meeting?.customerName ||
                      `Meeting #${item.meetingId}`}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Meeting ID:
                    {' '}
                    {item.meeting?.id ||
                      item.meetingId}
                    {' | Group: '}
                    {item.meetingGroupId}
                  </p>
                </div>

                <IssueBadge
                  issueType={
                    item.issueType
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 lg:grid-cols-3">
                <Field
                  label="Customer Mobile"
                  value={
                    item.meeting?.mobile
                  }
                />

                <Field
                  label="Identified City"
                  value={item.cityKey}
                />

                <Field
                  label="Reported At"
                  value={formatDateTime(
                    item.reportedAt,
                  )}
                />

                <Field
                  label="Scheduled Meeting"
                  value={formatDateTime(
                    item.meeting?.scheduledAt,
                  )}
                />

                <Field
                  label="Current Meeting Owner"
                  value={
                    item.meeting?.assignedToName ||
                    item.meeting?.assignedTo
                  }
                />

                <Field
                  label="Meeting Status"
                  value={humanize(
                    item.meeting?.status,
                  )}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field
                  label="Customer Address"
                  value={
                    item.meeting?.address
                  }
                />

                <Field
                  label="GPS Address"
                  value={
                    item.meeting?.gpsAddress
                  }
                />
              </div>

              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                <h4 className="text-sm font-semibold text-amber-900">
                  Assignment Issue
                </h4>

                <p className="text-sm text-amber-800">
                  {issue?.description ||
                    humanize(
                      item.issueType,
                    )}
                </p>

                {item.remarks && (
                  <p className="whitespace-pre-wrap break-words text-sm text-slate-700">
                    {item.remarks}
                  </p>
                )}
              </div>

              {item.issueType ===
                'NO_ELIGIBLE_MANAGER' && (
                <p className="text-xs leading-relaxed text-slate-600">
                  Check the City Priority
                  configuration, manager serving
                  city, mobile number and active
                  linked staff record.
                </p>
              )}

              {[
                'CITY_NOT_RESOLVED',
                'AMBIGUOUS_CITY',
                'INVALID_MANUAL_CITY',
              ].includes(
                item.issueType,
              ) && (
                <p className="text-xs leading-relaxed text-slate-600">
                  Check the customer address,
                  configured serving cities
                  and city aliases.
                </p>
              )}

              {expanded && (
                <div className="space-y-3 border-t pt-4">
                  <DiagnosticList
                    title="Candidate Cities"
                    items={
                      item.candidateCities ||
                      []
                    }
                  />

                  <DiagnosticList
                    title="Excluded Managers"
                    items={
                      item.excludedManagers ||
                      []
                    }
                  />

                  {(!Array.isArray(
                    item.candidateCities,
                  ) ||
                    item.candidateCities
                      .length === 0) &&
                    (!Array.isArray(
                      item.excludedManagers,
                    ) ||
                      item.excludedManagers
                        .length === 0) && (
                      <p className="text-xs text-slate-500">
                        No additional diagnostic
                        details were recorded.
                      </p>
                    )}

                  <Field
                    label="Issue Record ID"
                    value={item.id}
                  />

                  <Field
                    label="Original Meeting ID"
                    value={
                      item.meetingId
                    }
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2 border-t pt-4">
                {item.meeting && (
                  <Link
                    href={`/meeting/${item.meeting.id}`}
                    className={
                      primaryButton
                    }
                  >
                    Open Meeting
                  </Link>
                )}

                <button
                  type="button"
                  className={
                    secondaryButton
                  }
                  onClick={() =>
                    toggleDetails(
                      item.id,
                    )
                  }
                >
                  {expanded
                    ? 'Hide Diagnostics'
                    : 'View Diagnostics'}
                </button>
              </div>
            </article>
          );
        })}

      {/* Pagination */}

      {!loading && report && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
          <p className="text-xs text-slate-500">
            Showing
            {' '}
            {report.total === 0
              ? 0
              : (report.page - 1) *
                  report.limit +
                1}
            {'–'}
            {Math.min(
              report.page *
                report.limit,
              report.total,
            )}
            {' of '}
            {formatNumber(
              report.total,
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className={
                secondaryButton
              }
              disabled={
                loading ||
                report.page <= 1
              }
              onClick={() =>
                void loadUnresolved(
                  appliedFilters,
                  report.page - 1,
                  limit,
                )
              }
            >
              Previous
            </button>

            <span className="text-xs font-semibold text-slate-600">
              {report.page}
              {' / '}
              {Math.max(
                1,
                report.totalPages,
              )}
            </span>

            <button
              type="button"
              className={
                secondaryButton
              }
              disabled={
                loading ||
                report.page >=
                  report.totalPages
              }
              onClick={() =>
                void loadUnresolved(
                  appliedFilters,
                  report.page + 1,
                  limit,
                )
              }
            >
              Next
            </button>
          </div>
        </section>
      )}

      {/* Information */}

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <strong>
          About unresolved assignments:
        </strong>
        {' '}
        This report displays unresolved
        accountability issues recorded by
        the backend. It does not represent
        every unassigned meeting in the CRM.
        Correcting city or manager configuration
        does not automatically retry an existing
        unresolved assignment through this page.
        No assignment ownership or penalty
        records are modified here.
      </div>
    </div>
  );
}