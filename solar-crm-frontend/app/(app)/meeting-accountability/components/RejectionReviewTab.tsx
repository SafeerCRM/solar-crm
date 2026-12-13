'use client';

import SearchableSelect from './SearchableSelect';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type ReviewDecision = 'APPROVED' | 'REJECTED';

type ReviewItem = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  assignmentCycleId: string;
  attemptNumber: number;
  cityKey: string;
  managerUserId: number;
  managerName: string;
  managerStaffId: number | null;
  assignedAt: string;
  rejectedAt: string | null;
  rejectionReason: string;
  rejectionReviewStatus: string;
  isLastManager: boolean;
  isForcedRetention: boolean;
  isCurrentAssignment: boolean;
  configuredPenaltyAmount: number;
  penaltyEnabled: boolean;
  customerName: string | null;
  customerMobile: string | null;
  meetingAddress: string | null;
  meetingScheduledAt: string | null;
};

type ReviewReport = {
  data: ReviewItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type ReviewResult = {
  handled: boolean;
  reason: string;
  penaltyRequired: boolean;
  penaltyCreated: boolean;
  penaltyId: number | null;
  penaltyResult: string | null;
  penaltyAmount: number;
  message: string;
};

type Filters = {
  cityKey: string;
  managerUserId: string;
};

type Configuration = {
  managers: {
    userId: number;
    managerName: string;
    cityKey: string;
    mobileNumber?: string | null;
  }[];

  cities: {
    cityKey: string;
  }[];
};

const EMPTY_FILTERS: Filters = {
  cityKey: '',
  managerUserId: '',
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

const approveButton =
  'rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50';

const rejectButton =
  'rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50';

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

function formatMoney(value: number) {
  return Number(value || 0).toLocaleString(
    'en-IN',
    {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    },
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

export default function RejectionReviewTab() {
  const [filters, setFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [report, setReport] =
    useState<ReviewReport | null>(null);

  const [configuration, setConfiguration] =
    useState<Configuration | null>(null);

  const [configurationError, setConfigurationError] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [submitting, setSubmitting] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [reviewError, setReviewError] =
    useState('');

  const [limit, setLimit] =
    useState(25);

  const [selectedReview, setSelectedReview] =
    useState<ReviewItem | null>(null);

  const [decision, setDecision] =
    useState<ReviewDecision>('APPROVED');

  const [remarks, setRemarks] =
    useState('');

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

  const loadReviews = async (
    nextFilters: Filters,
    page = 1,
    nextLimit = limit,
  ) => {
    setLoading(true);
    setError('');

    try {
      const params = {
        ...Object.fromEntries(
          Object.entries(nextFilters).filter(
            ([, value]) =>
              Boolean(value),
          ),
        ),

        page,
        limit: nextLimit,
      };

      const response =
        await accountabilityApi.get<ReviewReport>(
          '/rejection-reviews/pending',
          { params },
        );

      let result = response.data;

      if (
        page > 1 &&
        result.data.length === 0 &&
        page > Math.max(1, result.totalPages)
      ) {
        const fallback =
          await accountabilityApi.get<ReviewReport>(
            '/rejection-reviews/pending',
            {
              params: {
                ...params,
                page: Math.max(
                  1,
                  result.totalPages,
                ),
              },
            },
          );

        result = fallback.data;
      }

      setReport(result);

      setAppliedFilters({
        ...nextFilters,
      });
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

    void loadReviews(
      { ...EMPTY_FILTERS },
      1,
      25,
    );
  }, []);

  const applyFilters = () => {
    if (
      filters.managerUserId &&
      (
        !/^\d+$/.test(
          filters.managerUserId,
        ) ||
        Number(
          filters.managerUserId,
        ) <= 0 ||
        Number(
          filters.managerUserId,
        ) > 2147483647
      )
    ) {
      setError(
        'Select a valid Meeting Manager.',
      );

      return;
    }

    setSuccess('');

    void loadReviews(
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
    setSuccess('');

    void loadReviews(
      next,
      1,
      limit,
    );
  };

  const openReview = (
    item: ReviewItem,
    nextDecision: ReviewDecision,
  ) => {
    setSelectedReview(item);
    setDecision(nextDecision);
    setRemarks('');
    setReviewError('');
    setSuccess('');
  };

  const closeReview = () => {
    if (submitting) return;

    setSelectedReview(null);
    setRemarks('');
    setReviewError('');
  };

  const submitReview = async () => {
    if (
      !selectedReview ||
      submitting
    ) {
      return;
    }

    const trimmedRemarks =
      remarks.trim();

    if (
      decision === 'REJECTED' &&
      !trimmedRemarks
    ) {
      setReviewError(
        'Review remarks are mandatory when rejecting a reason.',
      );

      return;
    }

    if (
      trimmedRemarks.length > 5000
    ) {
      setReviewError(
        'Review remarks cannot exceed 5,000 characters.',
      );

      return;
    }

    const confirmation =
      decision === 'APPROVED'
        ? 'Approve this rejection reason?'
        : selectedReview.penaltyEnabled
          ? `Reject this reason? The configured penalty amount is ${formatMoney(
              selectedReview.configuredPenaltyAmount,
            )}. The backend will process the applicable penalty workflow.`
          : 'Reject this reason? The invalid rejection penalty was disabled for this assignment.';

    if (
      !window.confirm(
        `${confirmation}\n\nThis review decision cannot be submitted again.`,
      )
    ) {
      return;
    }

    setSubmitting(true);
    setReviewError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.patch<ReviewResult>(
          `/assignments/${selectedReview.id}/review-rejection`,
          {
            decision,

            remarks:
              trimmedRemarks ||
              undefined,
          },
        );

      const result = response.data;

      if (!result.handled) {
        throw new Error(
          result.message ||
            'Review could not be completed.',
        );
      }

      let message =
        result.message ||
        'Review completed successfully.';

      if (result.penaltyRequired) {
        if (result.penaltyCreated) {
          message +=
            ` Penalty incident created for ${formatMoney(
              result.penaltyAmount,
            )}.`;

          if (result.penaltyId) {
            message +=
              ` Penalty ID: ${result.penaltyId}.`;
          }
        } else if (result.penaltyId) {
          message +=
            ` Penalty record ID: ${result.penaltyId}.`;
        } else {
          message +=
            ' Penalty creation was required but no new penalty record was confirmed.';
        }

        if (result.penaltyResult) {
          message +=
            ` Processing result: ${result.penaltyResult}.`;
        }

        message +=
          ' Payroll deduction status must be verified separately.';
      } else {
        message +=
          ' No invalid rejection penalty is required.';
      }

      setSelectedReview(null);
      setRemarks('');
      setSuccess(message);

      await loadReviews(
        appliedFilters,
        report?.page || 1,
        limit,
      );
    } catch (err) {
      setReviewError(
        getAccountabilityError(err),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const busy =
    loading || submitting;

  return (
    <div className="space-y-5">

      {/* Header */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Rejection Review
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Review reasons submitted by
            Meeting Managers for rejecting
            meeting assignments.
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Oldest pending reviews appear
            first. All timestamps are IST.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButton}
          disabled={busy}
          onClick={() => {
            setSuccess('');

            void loadConfiguration();

            void loadReviews(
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

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-600">
            Pending Reviews
          </p>

          <p className="mt-2 text-3xl font-bold text-amber-700">
            {report
              ? report.total.toLocaleString(
                  'en-IN',
                )
              : '—'}
          </p>

          <p className="mt-1 text-xs text-slate-500">
            Matching selected filters
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-600">
            Reviews on This Page
          </p>

          <p className="mt-2 text-3xl font-bold text-slate-900">
            {report?.data.length ?? '—'}
          </p>
        </div>
      </section>

      {/* Filters */}

      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <h3 className="font-bold text-slate-900">
          Review Filters
        </h3>

        {configurationError && (
          <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
            City options could not be loaded.
            {' '}
            {configurationError}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              City
            </label>

            <input
              type="text"
              list="rejection-review-cities"
              className={inputClass}
              placeholder="All Cities"
              value={filters.cityKey}
              disabled={busy}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,

                  cityKey:
                    event.target.value,
                }))
              }
            />

            <datalist id="rejection-review-cities">
              {(configuration?.cities || [])
                .map(
                  (city) => city.cityKey,
                )
                .sort()
                .map((city) => (
                  <option
                    key={city}
                    value={city}
                  />
                ))}
            </datalist>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Meeting Manager
            </label>

            <SearchableSelect
              options={(configuration?.managers || [])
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
              disabled={busy || !configuration}
              allowClear
            />
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            className={secondaryButton}
            disabled={busy}
            onClick={clearFilters}
          >
            Clear Filters
          </button>

          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={applyFilters}
          >
            Apply Filters
          </button>
        </div>
      </section>

      {/* Result messages */}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm leading-relaxed text-green-800"
        >
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Page size */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
        <p className="text-sm font-semibold text-slate-700">
          Pending Rejection Reasons
        </p>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">
            Records per page
          </span>

          <select
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={limit}
            disabled={busy}
            onChange={(event) => {
              const nextLimit =
                Number(
                  event.target.value,
                );

              setLimit(nextLimit);

              void loadReviews(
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

      {loading && (
        <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">
          Loading pending rejection reviews...
        </div>
      )}

      {!loading &&
        report?.data.length === 0 && (
          <div className="rounded-2xl border bg-white p-10 text-center">
            <p className="font-semibold text-slate-800">
              No Pending Rejection Reviews
            </p>

            <p className="mt-2 text-sm text-slate-500">
              No pending reviews match
              the selected filters.
            </p>
          </div>
        )}

      {/* Review cards */}

      {!loading &&
        report?.data.map((item) => (
          <article
            key={item.id}
            className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {item.managerName}
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Manager User ID:
                  {' '}
                  {item.managerUserId}
                  {' | City: '}
                  {item.cityKey}
                </p>
              </div>

              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">
                Pending Review
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 lg:grid-cols-3">
              <Field
                label="Meeting ID"
                value={item.meetingId}
              />

              <Field
                label="Meeting Group ID"
                value={item.meetingGroupId}
              />

              <Field
                label="Assignment Attempt"
                value={item.attemptNumber}
              />

              <Field
                label="Customer Name"
                value={item.customerName}
              />

              <Field
                label="Customer Mobile"
                value={item.customerMobile}
              />

              <Field
                label="Linked Staff ID"
                value={item.managerStaffId}
              />

              <Field
                label="Assigned At"
                value={formatDateTime(
                  item.assignedAt,
                )}
              />

              <Field
                label="Rejected At"
                value={formatDateTime(
                  item.rejectedAt,
                )}
              />

              <Field
                label="Scheduled Meeting"
                value={formatDateTime(
                  item.meetingScheduledAt,
                )}
              />
            </div>

            <Field
              label="Meeting Address"
              value={item.meetingAddress}
            />

            {/* Assignment flags */}

            <div className="flex flex-wrap gap-2">
              {item.isCurrentAssignment && (
                <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800">
                  Current Assignment
                </span>
              )}

              {item.isLastManager && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Last Manager
                </span>
              )}

              {item.isForcedRetention && (
                <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-semibold text-orange-800">
                  Assignment Retained
                </span>
              )}

              {!item.isCurrentAssignment && (
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                  Historical Assignment
                </span>
              )}
            </div>

            {/* Submitted reason */}

            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                Manager&apos;s Rejection Reason
              </h4>

              <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                {item.rejectionReason ||
                  'No reason recorded'}
              </p>
            </div>

            {/* Penalty information */}

            <div
              className={`rounded-xl border p-4 ${
                item.penaltyEnabled
                  ? 'border-red-200 bg-red-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <p className="text-xs font-semibold text-slate-600">
                Invalid Rejection Penalty
              </p>

              <p
                className={`mt-1 text-xl font-bold ${
                  item.penaltyEnabled
                    ? 'text-red-700'
                    : 'text-slate-600'
                }`}
              >
                {item.penaltyEnabled
                  ? formatMoney(
                      item.configuredPenaltyAmount,
                    )
                  : 'Disabled'}
              </p>

              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Based on the settings saved
                when this assignment was made.
                A penalty is not a confirmed
                payroll deduction.
              </p>
            </div>

            {item.isForcedRetention && (
              <p className="rounded-lg bg-orange-50 p-3 text-xs leading-relaxed text-orange-800">
                This meeting was retained by
                the final manager. Reviewing
                the rejection reason will not
                change meeting ownership.
              </p>
            )}

            {/* Actions */}

            <div className="flex flex-wrap gap-2 border-t pt-4">
              <button
                type="button"
                className={approveButton}
                disabled={
                  busy ||
                  !item.rejectionReason?.trim()
                }
                onClick={() =>
                  openReview(
                    item,
                    'APPROVED',
                  )
                }
              >
                Approve Reason
              </button>

              <button
                type="button"
                className={rejectButton}
                disabled={
                  busy ||
                  !item.rejectionReason?.trim()
                }
                onClick={() =>
                  openReview(
                    item,
                    'REJECTED',
                  )
                }
              >
                Reject Reason
              </button>

              {item.customerName !== null && (
                <Link
                  href={`/meeting/${item.meetingId}`}
                  className={secondaryButton}
                >
                  Open Meeting
                </Link>
              )}
            </div>

            <p className="text-xs text-slate-400">
              Assignment Record ID:
              {' '}
              {item.id}
            </p>
          </article>
        ))}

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
              report.page * report.limit,
              report.total,
            )}
            {' of '}
            {report.total.toLocaleString(
              'en-IN',
            )}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={
                busy ||
                report.page <= 1
              }
              onClick={() =>
                void loadReviews(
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
              className={secondaryButton}
              disabled={
                busy ||
                report.page >=
                  report.totalPages
              }
              onClick={() =>
                void loadReviews(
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

      {/* Review confirmation modal */}

      {selectedReview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="review-dialog-title"
            className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="review-dialog-title"
                  className={`text-xl font-bold ${
                    decision === 'APPROVED'
                      ? 'text-green-700'
                      : 'text-red-700'
                  }`}
                >
                  {decision === 'APPROVED'
                    ? 'Approve Rejection Reason'
                    : 'Reject Rejection Reason'}
                </h3>

                <p className="mt-1 text-sm text-slate-500">
                  {selectedReview.managerName}
                  {' | Meeting #'}
                  {selectedReview.meetingId}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close review"
                disabled={submitting}
                className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50"
                onClick={closeReview}
              >
                ×
              </button>
            </div>

            <div className="rounded-xl border bg-slate-50 p-4">
              <p className="text-xs font-semibold text-slate-500">
                Submitted Rejection Reason
              </p>

              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-slate-800">
                {selectedReview.rejectionReason}
              </p>
            </div>

            {decision === 'APPROVED' ? (
              <div className="rounded-xl bg-green-50 p-3 text-sm text-green-800">
                The rejection reason will
                be marked as valid. No invalid
                rejection penalty will be
                created through this review.
              </div>
            ) : (
              <div className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
                {selectedReview.penaltyEnabled
                  ? `The rejection reason will be marked invalid. The configured penalty amount is ${formatMoney(
                      selectedReview.configuredPenaltyAmount,
                    )}.`
                  : 'The rejection reason will be marked invalid, but the penalty was disabled for this assignment.'}
              </div>
            )}

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Review Remarks
                {decision === 'REJECTED'
                  ? ' *'
                  : ' (Optional)'}
              </label>

              <textarea
                className={inputClass}
                rows={5}
                maxLength={5000}
                value={remarks}
                disabled={submitting}
                placeholder={
                  decision === 'REJECTED'
                    ? 'Explain why the submitted reason is invalid...'
                    : 'Add review remarks, if required...'
                }
                onChange={(event) => {
                  setRemarks(
                    event.target.value,
                  );

                  setReviewError('');
                }}
              />

              <p className="mt-1 text-right text-xs text-slate-500">
                {remarks.length}
                {' / 5000'}
              </p>
            </div>

            {reviewError && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
              >
                {reviewError}
              </div>
            )}

            <p className="text-xs leading-relaxed text-slate-500">
              The reviewer name, decision,
              remarks and review timestamp
              will be recorded in the
              assignment history.
              This review does not change
              meeting ownership.
            </p>

            <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
              <button
                type="button"
                className={secondaryButton}
                disabled={submitting}
                onClick={closeReview}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  decision === 'APPROVED'
                    ? approveButton
                    : rejectButton
                }
                disabled={
                  submitting ||
                  (
                    decision === 'REJECTED' &&
                    !remarks.trim()
                  )
                }
                onClick={() =>
                  void submitReview()
                }
              >
                {submitting
                  ? 'Submitting...'
                  : decision === 'APPROVED'
                    ? 'Confirm Approval'
                    : 'Confirm Rejection'}
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Information */}

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-relaxed text-slate-600">
        <strong>
          Important:
        </strong>
        {' '}
        Assignment forwarding is independent
        of the rejection review process.
        Approved and rejected reviews are
        recorded in Assignment History.
        Penalty creation, staff penalty linkage
        and payroll settlement are separate
        processing stages.
      </div>
    </div>
  );
}