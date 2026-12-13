'use client';

import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

import SearchableSelect, {
  type SearchableOption,
} from './SearchableSelect';

type PeriodKey =
  | ''
  | 'CURRENT_MONTH'
  | 'PREVIOUS_MONTH'
  | 'ROLLING_30_DAYS'
  | 'ROLLING_90_DAYS'
  | 'CUSTOM';

type PeriodFilter = {
  period: PeriodKey;
  fromDate: string;
  toDate: string;
};

type PerformancePeriod = {
  period: string;
  timezone: string;
  fromDate: string;
  toDate: string;
  endExclusiveDate: string;
  periodStart: string;
  periodEnd: string;
  numberOfDays: number;
  monthEquivalent: number;
  monthlyMeetingTarget: number;
  monthlyOrderTarget: number;
  meetingTarget: number;
  orderTarget: number;
  targetCalculationMethod: string;
};

type Configuration = {
  meetingCalculationMode: string;
  orderCalculationMode: string;
  orderQualificationMode: string;
  orderPaymentThresholdPercentage: number;
  meetingWeight: number;
  orderWeight: number;
  ratingPeriod: string;
};

type ReportConfiguration = Configuration & {
  monthlyMeetingTarget: number;
  monthlyOrderTarget: number;
};

type Manager = {
  userId: number;
  managerName: string;
  servingCity: string;
  cityKey: string;
  mobileNumber: string;
  staffId: number | null;
  staffRole: string | null;
  activeStaffCount: number;
  isConfigured: boolean;
  isReady: boolean;
  issues: string[];
};

type PerformanceMetrics = {
  assignedMeetings: number;
  completedMeetings: number;
  createdOrders: number;
  approvedOrders: number;
  paymentQualifiedOrders: number;
  installationCompletedOrders: number;
  generationStartedOrders: number;
  projectCompletedOrders: number;
  fullPaymentCompletedOrders: number;
  projectAndPaymentCompletedOrders: number;
  qualifyingOrders: number;
  meetingTarget: number;
  orderTarget: number;
};

type Calculation = {
  numerator: number;
  denominator: number;
  rawPercentage: number | null;
  percentage: number;
  hasValidDenominator: boolean;
  weightedScore: number;
};

type PerformanceRow = {
  manager: Manager;
  cityPriorities: {
    cityKey: string;
    priority: number;
  }[];
  trackedAssignedMeetings: number;
  historicalAssignedMeetings: number;
  ratingEnabled: boolean;
  ratingAvailable: boolean;
  hasSufficientData: boolean;
  metrics: PerformanceMetrics;
  configuration: Configuration;
  meetingPerformance: Calculation;
  orderPerformance: Calculation;
  totalScore: number | null;
  starRating: number | null;
  maximumRating: number;
};

type PerformanceSummary = {
  totalManagers: number;
  readyManagers: number;
  incompleteManagers: number;
  configuredManagers: number;
  ratedManagers: number;
  unratedManagers: number;
  averageStarRating: number | null;
  totalAssignedMeetings: number;
  totalCompletedMeetings: number;
  totalQualifyingOrders: number;
};

type PerformanceReport = {
  generatedAt: string;
  ratingEnabled: boolean;
  period: PerformancePeriod;
  configuration: ReportConfiguration;
  summary: PerformanceSummary;
  data: PerformanceRow[];
};

const DEFAULT_FILTER: PeriodFilter = {
  period: '',
  fromDate: '',
  toDate: '',
};

const PERIOD_LABELS: Record<string, string> = {
  CURRENT_MONTH: 'Current Month',
  PREVIOUS_MONTH: 'Previous Month',
  ROLLING_30_DAYS: 'Rolling 30 Days',
  ROLLING_90_DAYS: 'Rolling 90 Days',
  CUSTOM: 'Custom Date Range',
};

const MEETING_MODES: Record<string, string> = {
  COMPLETED_VS_ASSIGNED:
    'Completed Meetings / Assigned Meetings',
  COMPLETED_VS_MONTHLY_TARGET:
    'Completed Meetings / Period Meeting Target',
};

const ORDER_MODES: Record<string, string> = {
  ORDERS_VS_COMPLETED_MEETINGS:
    'Qualifying Orders / Completed Meetings',
  ORDERS_VS_ASSIGNED_MEETINGS:
    'Qualifying Orders / Assigned Meetings',
  ORDERS_VS_MONTHLY_TARGET:
    'Qualifying Orders / Period Order Target',
};

const QUALIFICATION_MODES: Record<string, string> = {
  CREATED: 'Project Created',
  APPROVED: 'Project Approved',
  PAYMENT_THRESHOLD: 'Payment Threshold Reached',
  INSTALLATION_COMPLETED: 'Installation Completed',
  GENERATION_STARTED: 'Generation Started',
  PROJECT_COMPLETED: 'Project Completed',
  FULL_PAYMENT_COMPLETED: 'Full Payment Completed',
  PROJECT_AND_PAYMENT_COMPLETED:
    'Project and Full Payment Completed',
};

const ORDER_MILESTONES: {
  key: keyof PerformanceMetrics;
  mode: string;
  label: string;
}[] = [
  {
    key: 'createdOrders',
    mode: 'CREATED',
    label: 'Projects Created',
  },
  {
    key: 'approvedOrders',
    mode: 'APPROVED',
    label: 'Projects Approved',
  },
  {
    key: 'paymentQualifiedOrders',
    mode: 'PAYMENT_THRESHOLD',
    label: 'Payment Threshold Reached',
  },
  {
    key: 'installationCompletedOrders',
    mode: 'INSTALLATION_COMPLETED',
    label: 'Installation Completed',
  },
  {
    key: 'generationStartedOrders',
    mode: 'GENERATION_STARTED',
    label: 'Generation Started',
  },
  {
    key: 'projectCompletedOrders',
    mode: 'PROJECT_COMPLETED',
    label: 'Projects Completed',
  },
  {
    key: 'fullPaymentCompletedOrders',
    mode: 'FULL_PAYMENT_COMPLETED',
    label: 'Full Payment Completed',
  },
  {
    key: 'projectAndPaymentCompletedOrders',
    mode: 'PROJECT_AND_PAYMENT_COMPLETED',
    label: 'Project and Full Payment Completed',
  },
];

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

function formatNumber(
  value: number | null | undefined,
  digits = 2,
) {
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(value)
  ) {
    return '—';
  }

  return value.toLocaleString('en-IN', {
    maximumFractionDigits: digits,
  });
}

function formatPercent(
  value: number | null | undefined,
) {
  return value === null ||
    value === undefined ||
    !Number.isFinite(value)
    ? '—'
    : `${formatNumber(value)}%`;
}

function formatDate(value: string) {
  if (!value) return '—';

  const date = new Date(
    `${value}T00:00:00.000Z`,
  );

  if (!Number.isFinite(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateTime(
  value: string,
  timezone: string,
) {
  const date = new Date(value);

  if (!Number.isFinite(date.getTime())) {
    return '—';
  }

  try {
    return date.toLocaleString('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: timezone,
    });
  } catch {
    return value;
  }
}

function labelFor(
  labels: Record<string, string>,
  value: string,
) {
  return labels[value] || value || '—';
}

function qualificationLabel(
  configuration: Configuration,
) {
  const label = labelFor(
    QUALIFICATION_MODES,
    configuration.orderQualificationMode,
  );

  return configuration.orderQualificationMode ===
    'PAYMENT_THRESHOLD'
    ? `${label} (${formatPercent(
        configuration.orderPaymentThresholdPercentage,
      )})`
    : label;
}

function Field({
  label,
  value,
}: {
  label: string;
  value: string | number;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">
        {label}
      </p>

      <p className="mt-1 break-words text-sm font-semibold text-slate-800">
        {value}
      </p>
    </div>
  );
}

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description?: string;
}) {
  return (
    <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">
        {label}
      </p>

      <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
        {value}
      </p>

      {description && (
        <p className="mt-1 text-xs leading-relaxed text-slate-500">
          {description}
        </p>
      )}
    </div>
  );
}

function RatingStars({
  rating,
  maximum,
}: {
  rating: number | null;
  maximum: number;
}) {
  if (rating === null) {
    return (
      <span className="text-sm font-medium text-slate-500">
        Rating unavailable
      </span>
    );
  }

  return (
    <div
      className="flex items-center gap-1"
      role="img"
      aria-label={`${rating} out of ${maximum} stars`}
    >
      {Array.from(
        { length: maximum },
        (_, index) => {
          const fill = Math.max(
            0,
            Math.min(1, rating - index),
          ) * 100;

          return (
            <span
              key={index}
              aria-hidden="true"
              className="relative inline-block text-xl leading-none text-slate-300"
            >
              ★
              <span
                className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap text-amber-500"
                style={{ width: `${fill}%` }}
              >
                ★
              </span>
            </span>
          );
        },
      )}
    </div>
  );
}

function PerformanceMetric({
  title,
  calculation,
  weight,
  mode,
  variant,
}: {
  title: string;
  calculation: Calculation;
  weight: number;
  mode: string;
  variant: 'meeting' | 'order';
}) {
  const barClass =
    variant === 'meeting'
      ? 'bg-blue-600'
      : 'bg-teal-600';

  return (
    <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="text-sm font-semibold text-slate-800">
          {title}
        </h4>

        <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600">
          {formatPercent(weight)} weight
        </span>
      </div>

      <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">
        {formatPercent(
          calculation.rawPercentage,
        )}
      </p>

      <p className="mt-1 text-xs text-slate-500">
        Actual achievement
      </p>

      <p className="mt-3 text-sm font-medium text-slate-700">
        {formatNumber(calculation.numerator)}
        {' / '}
        {formatNumber(calculation.denominator)}
      </p>

      <p className="mt-1 text-xs leading-relaxed text-slate-500">
        {mode}
      </p>

      {calculation.hasValidDenominator ? (
        <>
          <div
            className="mt-4 h-2 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-label={`${title} scoring percentage`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={calculation.percentage}
          >
            <div
              className={`h-full rounded-full ${barClass}`}
              style={{
                width: `${calculation.percentage}%`,
              }}
            />
          </div>

          <p className="mt-2 text-xs text-slate-600">
            Scoring percentage:{' '}
            {formatPercent(calculation.percentage)}
          </p>

          {calculation.rawPercentage !== null &&
            calculation.rawPercentage > 100 && (
              <p className="mt-1 text-xs font-medium text-teal-700">
                Actual achievement exceeds 100%.
                Scoring is capped at 100%.
              </p>
            )}
        </>
      ) : (
        <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
          No valid denominator for this calculation.
          {weight === 0
            ? ' This metric has zero weight.'
            : ''}
        </p>
      )}

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-200 pt-3">
        <span className="text-xs font-medium text-slate-600">
          Weighted contribution
        </span>

        <span className="text-sm font-bold tabular-nums text-slate-900">
          {formatNumber(calculation.weightedScore)}
          {' / '}
          {formatNumber(weight)}
        </span>
      </div>
    </div>
  );
}

function ManagerCard({
  row,
  reportPosition,
}: {
  row: PerformanceRow;
  reportPosition: number;
}) {
  const manager = row.manager;
  const config = row.configuration;
  const metrics = row.metrics;

  const rating =
    row.ratingAvailable
      ? row.starRating
      : null;

  const ratingReason = !row.ratingEnabled
    ? 'Performance ratings are disabled.'
    : !row.hasSufficientData
      ? 'Insufficient data for a weighted rating.'
      : 'Rating unavailable.';

  return (
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            {row.ratingAvailable &&
              row.totalScore !== null && (
                <span className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                  Report position #{reportPosition}
                </span>
              )}

            <span
              className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                manager.isReady
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-800'
              }`}
            >
              {manager.isReady
                ? 'Configuration Ready'
                : 'Configuration Incomplete'}
            </span>
          </div>

          <h3 className="mt-2 break-words text-lg font-bold text-slate-900">
            {manager.managerName}
          </h3>

          <p className="mt-1 text-sm text-slate-600">
            {manager.servingCity ||
              manager.cityKey ||
              'Serving city not configured'}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            User ID: {manager.userId}
            {manager.staffId
              ? ` · Staff ID: ${manager.staffId}`
              : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 lg:min-w-52">
          <p className="text-xs font-semibold text-slate-500">
            Performance Rating
          </p>

          {rating !== null ? (
            <>
              <p className="my-1 text-2xl font-bold tabular-nums text-slate-900">
                {formatNumber(rating)}
                <span className="text-sm font-medium text-slate-500">
                  {' / '}
                  {row.maximumRating}
                </span>
              </p>

              <RatingStars
                rating={rating}
                maximum={row.maximumRating}
              />
            </>
          ) : (
            <p className="mt-2 text-sm font-medium text-slate-600">
              {ratingReason}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ['Assigned Meetings', metrics.assignedMeetings],
          ['Completed Meetings', metrics.completedMeetings],
          ['Qualifying Orders', metrics.qualifyingOrders],
          ['Projects Created', metrics.createdOrders],
        ].map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-slate-200 p-3"
          >
            <p className="text-xs font-medium text-slate-500">
              {label}
            </p>

            <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
              {formatNumber(Number(value))}
            </p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <PerformanceMetric
          title="Meeting Performance"
          calculation={row.meetingPerformance}
          weight={config.meetingWeight}
          mode={labelFor(
            MEETING_MODES,
            config.meetingCalculationMode,
          )}
          variant="meeting"
        />

        <PerformanceMetric
          title="Order Performance"
          calculation={row.orderPerformance}
          weight={config.orderWeight}
          mode={labelFor(
            ORDER_MODES,
            config.orderCalculationMode,
          )}
          variant="order"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50 p-4">
        <div>
          <p className="text-sm font-semibold text-blue-900">
            Final Weighted Performance Score
          </p>

          <p className="mt-1 text-xs text-blue-800">
            Backend-calculated score
          </p>
        </div>

        <p className="text-xl font-bold tabular-nums text-blue-900">
          {row.totalScore === null
            ? 'Unavailable'
            : `${formatNumber(row.totalScore)} / 100`}
        </p>
      </div>

      <details className="mt-4 rounded-xl border border-slate-200">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
          View Detailed Performance &amp; Configuration
        </summary>

        <div className="space-y-5 border-t border-slate-200 p-4">
          <section>
            <h4 className="text-sm font-bold text-slate-900">
              Meeting Assignment Breakdown
            </h4>

            <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Tracked Assignments"
                value={formatNumber(
                  row.trackedAssignedMeetings,
                )}
              />

              <Field
                label="Historical Assignments"
                value={formatNumber(
                  row.historicalAssignedMeetings,
                )}
              />

              <Field
                label="Total Assigned Meetings"
                value={formatNumber(
                  metrics.assignedMeetings,
                )}
              />

              <Field
                label="Completed Meetings"
                value={formatNumber(
                  metrics.completedMeetings,
                )}
              />

              <Field
                label="Period Meeting Target"
                value={formatNumber(
                  metrics.meetingTarget,
                )}
              />

              <Field
                label="Period Order Target"
                value={formatNumber(
                  metrics.orderTarget,
                )}
              />
            </div>
          </section>

          <section className="border-t border-slate-200 pt-4">
            <h4 className="text-sm font-bold text-slate-900">
              Order Qualification Milestones
            </h4>

            <p className="mt-1 text-xs text-slate-500">
              Active qualification: {qualificationLabel(config)}.
              Milestone counts may overlap and must not be added together.
            </p>

            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {ORDER_MILESTONES.map((milestone) => {
                const selected =
                  config.orderQualificationMode ===
                  milestone.mode;

                return (
                  <div
                    key={milestone.key}
                    className={`rounded-xl border p-3 ${
                      selected
                        ? 'border-teal-300 bg-teal-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <p className="text-xs font-medium text-slate-600">
                      {milestone.label}
                    </p>

                    <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
                      {formatNumber(
                        metrics[milestone.key],
                      )}
                    </p>

                    {selected && (
                      <p className="mt-1 text-xs font-semibold text-teal-700">
                        Used for order performance
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="border-t border-slate-200 pt-4">
            <h4 className="text-sm font-bold text-slate-900">
              Manager Configuration
            </h4>

            <div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Meeting Manager"
                value={manager.managerName}
              />

              <Field
                label="Serving City"
                value={manager.servingCity || '—'}
              />

              <Field
                label="Registered Mobile"
                value={manager.mobileNumber || '—'}
              />

              <Field
                label="Staff Role"
                value={manager.staffRole || 'Not mapped'}
              />

              <Field
                label="Active Staff Records"
                value={formatNumber(
                  manager.activeStaffCount,
                )}
              />

              <Field
                label="City Priority Configured"
                value={
                  manager.isConfigured
                    ? 'Yes'
                    : 'No'
                }
              />
            </div>

            {manager.issues.length > 0 && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-900">
                  Configuration Issues
                </p>

                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-amber-800">
                  {manager.issues.map(
                    (issue, index) => (
                      <li key={`${index}-${issue}`}>
                        {issue}
                      </li>
                    ),
                  )}
                </ul>
              </div>
            )}

            <p className="mt-4 text-xs font-semibold text-slate-600">
              Configured City Assignment Priorities
            </p>

            {row.cityPriorities.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {row.cityPriorities.map(
                  (priority, index) => (
                    <span
                      key={`${priority.cityKey}-${index}`}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700"
                    >
                      {priority.cityKey}
                      {' · Priority '}
                      {priority.priority}
                    </span>
                  ),
                )}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">
                No active city assignment priorities.
              </p>
            )}

            <p className="mt-3 text-xs leading-relaxed text-slate-500">
              Performance report position is informational
              only. It does not change configured city
              assignment priorities.
            </p>
          </section>
        </div>
      </details>
    </article>
  );
}

export default function PerformanceTab() {
  const [draft, setDraft] =
    useState<PeriodFilter>({
      ...DEFAULT_FILTER,
    });

  const [applied, setApplied] =
    useState<PeriodFilter>({
      ...DEFAULT_FILTER,
    });

  const [report, setReport] =
    useState<PerformanceReport | null>(null);

  const [managerId, setManagerId] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [validationError, setValidationError] =
    useState('');

  const [refreshKey, setRefreshKey] =
    useState(0);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');
      setReport(null);

      try {
        const params: Record<string, string> = {};

        if (applied.period) {
          params.period = applied.period;
        }

        if (applied.period === 'CUSTOM') {
          params.fromDate = applied.fromDate;
          params.toDate = applied.toDate;
        }

        const response =
          await accountabilityApi.get<PerformanceReport>(
            '/performance',
            { params },
          );

        if (!active) return;

        if (
          !response.data ||
          !Array.isArray(response.data.data) ||
          !response.data.period ||
          !response.data.summary ||
          !response.data.configuration
        ) {
          throw new Error(
            'Unexpected performance report response.',
          );
        }

        setReport(response.data);

        setManagerId((previous) =>
          previous &&
          !response.data.data.some(
            (row) =>
              String(row.manager.userId) === previous,
          )
            ? ''
            : previous,
        );
      } catch (err) {
        if (active) {
          setError(getAccountabilityError(err));
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [applied, refreshKey]);

  const managerOptions =
    useMemo<SearchableOption[]>(() => {
      return (report?.data || [])
        .map(({ manager }) => ({
          value: String(manager.userId),
          label: manager.managerName,
          description: [
            manager.servingCity || manager.cityKey,
            manager.mobileNumber,
            `User ID: ${manager.userId}`,
          ].filter(Boolean).join(' · '),
          searchText: [
            manager.managerName,
            manager.servingCity,
            manager.cityKey,
            manager.mobileNumber,
            manager.userId,
            manager.staffId,
          ].filter(Boolean).join(' '),
        }))
        .sort((a, b) =>
          a.label.localeCompare(b.label),
        );
    }, [report]);

  const visibleRows = useMemo(() => {
    return (report?.data || [])
      .map((row, index) => ({
        row,
        reportPosition: index + 1,
      }))
      .filter(({ row }) =>
        !managerId ||
        String(row.manager.userId) === managerId,
      );
  }, [report, managerId]);

  const applyFilters = () => {
    setValidationError('');

    if (draft.period === 'CUSTOM') {
      if (!draft.fromDate || !draft.toDate) {
        setValidationError(
          'Select both From Date and To Date.',
        );
        return;
      }

      const from = new Date(
        `${draft.fromDate}T00:00:00.000Z`,
      );

      const to = new Date(
        `${draft.toDate}T00:00:00.000Z`,
      );

      if (
        !Number.isFinite(from.getTime()) ||
        !Number.isFinite(to.getTime()) ||
        from.toISOString().slice(0, 10) !==
          draft.fromDate ||
        to.toISOString().slice(0, 10) !==
          draft.toDate
      ) {
        setValidationError(
          'Select valid reporting dates.',
        );
        return;
      }

      if (draft.fromDate > draft.toDate) {
        setValidationError(
          'To Date must not be before From Date.',
        );
        return;
      }

      const days =
        (to.getTime() - from.getTime()) /
          86400000 + 1;

      if (days > 3660) {
        setValidationError(
          'The reporting period cannot exceed 3,660 days.',
        );
        return;
      }
    }

    setApplied({
      period: draft.period,
      fromDate:
        draft.period === 'CUSTOM'
          ? draft.fromDate
          : '',
      toDate:
        draft.period === 'CUSTOM'
          ? draft.toDate
          : '',
    });
  };

  const clearFilters = () => {
    setDraft({ ...DEFAULT_FILTER });
    setApplied({ ...DEFAULT_FILTER });
    setManagerId('');
    setValidationError('');
  };

  return (
    <div className="min-w-0 space-y-5">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Performance &amp; Ratings
            </h2>

            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-500">
              Review Meeting Manager performance,
              order qualification and configured
              weighted ratings for the selected period.
            </p>
          </div>

          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={() =>
              setRefreshKey(
                (previous) => previous + 1,
              )
            }
          >
            {loading ? 'Loading...' : 'Refresh Report'}
          </button>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold text-slate-600">
              Reporting Period
            </span>

            <select
              className={inputClass}
              value={draft.period}
              onChange={(event) => {
                setValidationError('');

                setDraft((previous) => ({
                  ...previous,
                  period:
                    event.target.value as PeriodKey,
                }));
              }}
            >
              <option value="">
                Configured Default Period
              </option>

              {Object.entries(PERIOD_LABELS).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>

          {draft.period === 'CUSTOM' && (
            <>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                  From Date
                </span>

                <input
                  type="date"
                  className={inputClass}
                  value={draft.fromDate}
                  max={draft.toDate || undefined}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      fromDate: event.target.value,
                    }))
                  }
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                  To Date
                </span>

                <input
                  type="date"
                  className={inputClass}
                  value={draft.toDate}
                  min={draft.fromDate || undefined}
                  onChange={(event) =>
                    setDraft((previous) => ({
                      ...previous,
                      toDate: event.target.value,
                    }))
                  }
                />
              </label>
            </>
          )}

          <div className="min-w-0">
            <p className="mb-1.5 text-xs font-semibold text-slate-600">
              Meeting Manager
            </p>

            <SearchableSelect
              options={managerOptions}
              value={managerId}
              onChange={setManagerId}
              placeholder="All Meeting Managers"
              searchPlaceholder="Search name, city or mobile"
              emptyLabel="No matching managers"
              ariaLabel="Filter by Meeting Manager"
              loading={loading}
              disabled={loading || !report}
              allowClear
            />
          </div>
        </div>

        {validationError && (
          <p
            role="alert"
            className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700"
          >
            {validationError}
          </p>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryButton}
            disabled={loading}
            onClick={applyFilters}
          >
            Apply Period
          </button>

          <button
            type="button"
            className={secondaryButton}
            disabled={loading}
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Manager selection filters the displayed manager
          cards. Report summary totals remain for all
          managers in the selected reporting period.
        </p>
      </section>

      {loading && (
        <div
          role="status"
          className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm font-medium text-slate-500"
        >
          Loading performance report...
        </div>
      )}

      {error && !loading && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50 p-5"
        >
          <p className="font-semibold text-red-900">
            Performance report could not be loaded
          </p>

          <p className="mt-2 text-sm text-red-700">
            {error}
          </p>

          <button
            type="button"
            className={`${secondaryButton} mt-4`}
            onClick={() =>
              setRefreshKey(
                (previous) => previous + 1,
              )
            }
          >
            Retry Report
          </button>
        </div>
      )}

      {!loading && !error && report && (
        <>
          <section
            className={`rounded-2xl border p-4 ${
              report.ratingEnabled
                ? 'border-emerald-200 bg-emerald-50'
                : 'border-amber-200 bg-amber-50'
            }`}
          >
            <p
              className={`text-sm font-bold ${
                report.ratingEnabled
                  ? 'text-emerald-900'
                  : 'text-amber-900'
              }`}
            >
              {report.ratingEnabled
                ? 'Performance Ratings Enabled'
                : 'Performance Ratings Disabled'}
            </p>

            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {report.ratingEnabled
                ? 'Ratings are displayed only when the backend confirms sufficient calculation data.'
                : 'Meeting and order metrics remain visible. Final weighted scores and star ratings are unavailable while ratings are disabled.'}
            </p>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="text-base font-bold text-slate-900">
              Reporting Period &amp; Targets
            </h3>

            <p className="mt-2 text-sm font-semibold text-blue-700">
              {labelFor(
                PERIOD_LABELS,
                report.period.period,
              )}
              {' · '}
              {formatDate(report.period.fromDate)}
              {' – '}
              {formatDate(report.period.toDate)}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Field
                label="Calendar Days"
                value={formatNumber(
                  report.period.numberOfDays,
                )}
              />

              <Field
                label="Timezone"
                value={report.period.timezone}
              />

              <Field
                label="Calendar Month Equivalent"
                value={formatNumber(
                  report.period.monthEquivalent,
                  6,
                )}
              />

              <Field
                label="Monthly Meeting Target"
                value={formatNumber(
                  report.period.monthlyMeetingTarget,
                )}
              />

              <Field
                label="Monthly Order Target"
                value={formatNumber(
                  report.period.monthlyOrderTarget,
                )}
              />

              <Field
                label="Period Meeting Target"
                value={formatNumber(
                  report.period.meetingTarget,
                )}
              />

              <Field
                label="Period Order Target"
                value={formatNumber(
                  report.period.orderTarget,
                )}
              />

              <Field
                label="Target Calculation"
                value={
                  report.period.targetCalculationMethod ===
                  'CALENDAR_MONTH_PRORATED'
                    ? 'Calendar Month Prorated'
                    : report.period.targetCalculationMethod
                }
              />
            </div>

            {report.period.period === 'CURRENT_MONTH' && (
              <p className="mt-4 rounded-xl bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
                Current Month uses the complete calendar
                month and its full configured targets.
              </p>
            )}

            <p className="mt-3 text-xs text-slate-500">
              Report generated:{' '}
              {formatDateTime(
                report.generatedAt,
                report.period.timezone,
              )}
            </p>
          </section>

          <section>
            <h3 className="mb-3 text-base font-bold text-slate-900">
              Overall Performance Summary
            </h3>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-5">
              <SummaryCard
                label="Total Managers"
                value={formatNumber(
                  report.summary.totalManagers,
                )}
              />

              <SummaryCard
                label="Configured Managers"
                value={formatNumber(
                  report.summary.configuredManagers,
                )}
              />

              <SummaryCard
                label="Ready Managers"
                value={formatNumber(
                  report.summary.readyManagers,
                )}
              />

              <SummaryCard
                label="Incomplete Managers"
                value={formatNumber(
                  report.summary.incompleteManagers,
                )}
              />

              <SummaryCard
                label="Rated Managers"
                value={formatNumber(
                  report.summary.ratedManagers,
                )}
              />

              <SummaryCard
                label="Unrated Managers"
                value={formatNumber(
                  report.summary.unratedManagers,
                )}
              />

              <SummaryCard
                label="Average Rating"
                value={
                  report.summary.averageStarRating === null
                    ? '—'
                    : `${formatNumber(
                        report.summary.averageStarRating,
                      )} / 5`
                }
                description="Rated managers only"
              />

              <SummaryCard
                label="Assigned Meetings"
                value={formatNumber(
                  report.summary.totalAssignedMeetings,
                )}
              />

              <SummaryCard
                label="Completed Meetings"
                value={formatNumber(
                  report.summary.totalCompletedMeetings,
                )}
              />

              <SummaryCard
                label="Qualifying Orders"
                value={formatNumber(
                  report.summary.totalQualifyingOrders,
                )}
              />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <h3 className="text-base font-bold text-slate-900">
              Active Performance Configuration
            </h3>

            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm font-semibold text-blue-900">
                  Meeting Weight
                </p>

                <p className="mt-2 text-3xl font-bold text-blue-900">
                  {formatPercent(
                    report.configuration.meetingWeight,
                  )}
                </p>

                <p className="mt-2 text-xs leading-relaxed text-blue-800">
                  {labelFor(
                    MEETING_MODES,
                    report.configuration.meetingCalculationMode,
                  )}
                </p>
              </div>

              <div className="rounded-xl border border-teal-100 bg-teal-50 p-4">
                <p className="text-sm font-semibold text-teal-900">
                  Order Weight
                </p>

                <p className="mt-2 text-3xl font-bold text-teal-900">
                  {formatPercent(
                    report.configuration.orderWeight,
                  )}
                </p>

                <p className="mt-2 text-xs leading-relaxed text-teal-800">
                  {labelFor(
                    ORDER_MODES,
                    report.configuration.orderCalculationMode,
                  )}
                </p>
              </div>
            </div>

            <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
              <div
                className="bg-blue-600"
                style={{
                  width: `${report.configuration.meetingWeight}%`,
                }}
              />

              <div
                className="bg-teal-600"
                style={{
                  width: `${report.configuration.orderWeight}%`,
                }}
              />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Field
                label="Order Qualification"
                value={qualificationLabel(
                  report.configuration,
                )}
              />

              <Field
                label="Configured Payment Threshold"
                value={formatPercent(
                  report.configuration.orderPaymentThresholdPercentage,
                )}
              />

              <Field
                label="Configured Default Rating Period"
                value={labelFor(
                  PERIOD_LABELS,
                  report.configuration.ratingPeriod,
                )}
              />
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Calculation modes, qualification criteria,
              weightages and targets are supplied by the
              backend. This report does not change settings
              or recalculate performance ratings.
            </p>
          </section>

          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Manager-wise Performance
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Backend report order is preserved.
                  Assignment priorities remain unchanged.
                </p>
              </div>

              <span className="text-xs font-semibold text-slate-600">
                Showing {visibleRows.length} of{' '}
                {report.data.length} managers
              </span>
            </div>

            {visibleRows.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
                <p className="text-sm font-semibold text-slate-700">
                  No Meeting Managers to display
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {managerId
                    ? 'Clear the manager selection to view all available managers.'
                    : 'No managers were returned for this report.'}
                </p>

                {managerId && (
                  <button
                    type="button"
                    className={`${secondaryButton} mt-3`}
                    onClick={() => setManagerId('')}
                  >
                    Show All Managers
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {visibleRows.map(
                  ({ row, reportPosition }) => (
                    <ManagerCard
                      key={row.manager.userId}
                      row={row}
                      reportPosition={reportPosition}
                    />
                  ),
                )}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
