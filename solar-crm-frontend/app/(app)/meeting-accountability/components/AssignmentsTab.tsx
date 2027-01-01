'use client';

import SearchableSelect from './SearchableSelect';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import {
  FeedbackCard,
  type SiteVisitFeedback,
} from '@/app/components/meeting/CustomerSiteVisitFeedback';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type MeetingDetails = {
  id: number;
  meetingGroupId: number;
  customerName: string;
  mobile: string;
  address: string;
  scheduledAt: string | null;
  status: string;
  meetingType: string;
  assignedTo: number | null;
  assignedToName: string | null;
  convertToProject: boolean;
};

type Assignment = {
  customerFeedback?: SiteVisitFeedback | null;
  customerFeedbackStatus?: string;

  id: number;
  meetingId: number;
  meetingGroupId: number;
  assignmentCycleId: string;
  attemptNumber: number;

  cityKey: string;
  cityResolutionSource: string;

  managerUserId: number;
  managerStaffId: number | null;
  managerName: string;
  managerPhone: string;
  priorityAtAssignment: number;

  isLastManager: boolean;
  isCurrentAssignment: boolean;
  isForcedRetention: boolean;
  previousAttemptId: number | null;

  assignmentSource: string;
  assignedBy: number | null;
  assignedByName: string | null;
  assignedAt: string;

  responseStatus: string;
  responseDeadlineAt: string | null;
  originalResponseDeadlineAt: string | null;
  respondedAt: string | null;
  responseProcessedAt: string | null;
  responseSource: string | null;

  acceptedAt: string | null;
  rejectedAt: string | null;
  timedOutAt: string | null;

  rejectionReason: string | null;
  rejectionReasonRequestedAt: string | null;
  rejectionPromptFailureReason: string | null;
  rejectionPromptLastAttemptAt: string | null;
  rejectionReasonPromptLogId: number | null;

  rejectionReviewStatus: string;
  reviewedBy: number | null;
  reviewedByName: string | null;
  reviewRemarks: string | null;
  reviewedAt: string | null;

  whatsappLogId: number | null;
  whatsappSentAt: string | null;
  whatsappDeliveredAt: string | null;
  rejectionPromptDeliveredAt: string | null;
  deliveryDeadlineVerifiedAt: string | null;

  notificationFailedAt: string | null;
  notificationFailureReason: string | null;
  notificationLastAttemptAt: string | null;
  notificationFailureEscalatedAt: string | null;

  activityStatus: string;
  activityDeadlineAt: string | null;
  firstActivityAt: string | null;
  firstActivityType: string | null;
  firstActivityBy: number | null;
  firstActivityReferenceType: string | null;
  firstActivityReferenceId: string | null;

  closedAt: string | null;
  closeReason: string | null;

  createdAt: string;
  updatedAt: string;

  meeting: MeetingDetails | null;
};

type HistoryEvent = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  assignmentCycleId: string | null;
  attemptId: number | null;
  managerUserId: number | null;
  managerName: string | null;
  eventType: string;
  eventSource: string;
  performedBy: number | null;
  performedByName: string | null;
  previousStatus: string | null;
  newStatus: string | null;
  remarks: string | null;
  createdAt: string;
};

type Paginated<T> = {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type Configuration = {
  managers: {
    userId: number;
    managerName: string;
    cityKey: string;
  }[];

  cities: {
    cityKey: string;
  }[];
};

type Filters = {
  search: string;
  meetingId: string;
  meetingGroupId: string;
  managerUserId: string;
  cityKey: string;
  fromDate: string;
  toDate: string;
  responseStatus: string;
  activityStatus: string;
  rejectionReviewStatus: string;
  isCurrentAssignment: string;
  isForcedRetention: string;
  isLastManager: string;
};

const EMPTY_FILTERS: Filters = {
  search: '',
  meetingId: '',
  meetingGroupId: '',
  managerUserId: '',
  cityKey: '',
  fromDate: '',
  toDate: '',
  responseStatus: '',
  activityStatus: '',
  rejectionReviewStatus: '',
  isCurrentAssignment: '',
  isForcedRetention: '',
  isLastManager: '',
};

const RESPONSE_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'TIMED_OUT',
  'NOTIFICATION_FAILED',
  'SUPERSEDED',
  'CANCELLED',
];

const ACTIVITY_STATUSES = [
  'NOT_REQUIRED',
  'PENDING',
  'COMPLETED',
  'MISSED',
  'CANCELLED',
];

const REVIEW_STATUSES = [
  'NOT_REQUIRED',
  'PENDING',
  'APPROVED',
  'REJECTED',
];

const HISTORY_EVENTS = [
  'CITY_RESOLVED',
  'CITY_RESOLUTION_REQUIRED',
  'ASSIGNED',
  'WHATSAPP_SENT',
  'WHATSAPP_FAILED',
  'ACCEPTED',
  'REJECTION_REASON_REQUESTED',
  'REJECTED',
  'RESPONSE_TIMED_OUT',
  'REASSIGNED',
  'FINAL_MANAGER_RETAINED',
  'REJECTION_REASON_APPROVED',
  'REJECTION_REASON_REJECTED',
  'ACTIVITY_COMPLETED',
  'ACTIVITY_MISSED',
  'PENALTY_CREATED',
  'PENALTY_LINKED_TO_STAFF',
  'PENALTY_LINKAGE_FAILED',
  'PENALTY_WAIVED',
  'PENALTY_ADJUSTED',
  'MANUAL_OVERRIDE',
  'SUPERSEDED',
  'CANCELLED',
  'PENALTY_LINKAGE_RETRY_REQUESTED',
  'PENALTY_LINKAGE_CONFIGURATION_UPDATED',
  'REJECTION_REASON_PROMPT_SENT',
  'REJECTION_REASON_PROMPT_FAILED',
  'DELIVERY_DEADLINE_VERIFIED',
  'NOTIFICATION_FAILURE_ESCALATED',
  'NOTIFICATION_FAILURE_FORWARDED',
];

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';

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
    second: '2-digit',
    hour12: true,
  });
}

function StatusBadge({
  status,
}: {
  status: string;
}) {
  let color =
    'bg-slate-100 text-slate-600';

  if (
    [
      'ACCEPTED',
      'APPROVED',
      'COMPLETED',
      'DELIVERED',
    ].includes(status)
  ) {
    color =
      'bg-green-100 text-green-700';
  } else if (
    [
      'REJECTED',
      'TIMED_OUT',
      'MISSED',
      'NOTIFICATION_FAILED',
    ].includes(status)
  ) {
    color =
      'bg-red-100 text-red-700';
  } else if (
    [
      'PENDING',
      'AWAITING_REASON',
      'SENT',
    ].includes(status)
  ) {
    color =
      'bg-amber-100 text-amber-800';
  }

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}
    >
      {humanize(status)}
    </span>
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

function SelectFilter({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string;
  value: string;
  options: {
    value: string;
    label: string;
  }[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
        {label}
      </label>

      <select
        className={inputClass}
        value={value}
        disabled={disabled}
        onChange={(event) =>
          onChange(event.target.value)
        }
      >
        <option value="">
          All
        </option>

        {options.map((option) => (
          <option
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  total,
  limit,
  loading,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
  loading: boolean;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4">
      <div className="text-xs text-slate-500">
        Showing
        {' '}
        {total === 0
          ? 0
          : (page - 1) * limit + 1}
        {'–'}
        {Math.min(page * limit, total)}
        {' of '}
        {total.toLocaleString('en-IN')}
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          className={secondaryButton}
          disabled={loading || page <= 1}
          onClick={() =>
            onPageChange(page - 1)
          }
        >
          Previous
        </button>

        <span className="text-xs font-semibold text-slate-600">
          {page} / {Math.max(1, totalPages)}
        </span>

        <button
          type="button"
          className={secondaryButton}
          disabled={
            loading ||
            page >= totalPages
          }
          onClick={() =>
            onPageChange(page + 1)
          }
        >
          Next
        </button>
      </div>
    </div>
  );
}

function AssignmentDetails({
  assignment,
}: {
  assignment: Assignment;
}) {
  const item = assignment;

  return (
    <div className="space-y-4 border-t bg-slate-50 p-4">

      {/* Assignment information */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <h4 className="font-semibold text-slate-900">
          Assignment Information
        </h4>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field
            label="Attempt ID"
            value={item.id}
          />

          <Field
            label="Meeting ID at Assignment"
            value={item.meetingId}
          />

          <Field
            label="Meeting Group ID"
            value={item.meetingGroupId}
          />

          <Field
            label="Attempt Number"
            value={item.attemptNumber}
          />

          <Field
            label="Priority at Assignment"
            value={item.priorityAtAssignment}
          />

          <Field
            label="Previous Attempt ID"
            value={item.previousAttemptId}
          />

          <Field
            label="City Resolution Source"
            value={humanize(
              item.cityResolutionSource,
            )}
          />

          <Field
            label="Assignment Source"
            value={humanize(
              item.assignmentSource,
            )}
          />

          <Field
            label="Assigned By"
            value={
              item.assignedByName ||
              item.assignedBy
            }
          />

          <Field
            label="Assigned At"
            value={formatDateTime(
              item.assignedAt,
            )}
          />

          <Field
            label="Manager User ID"
            value={item.managerUserId}
          />

          <Field
            label="Manager Staff ID"
            value={item.managerStaffId}
          />
        </div>

        <Field
          label="Assignment Cycle ID"
          value={item.assignmentCycleId}
        />
      </section>

      {/* WhatsApp information */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <h4 className="font-semibold text-slate-900">
          WhatsApp & Notification Tracking
        </h4>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field
            label="WhatsApp Log ID"
            value={item.whatsappLogId}
          />

          <Field
            label="WhatsApp Sent At"
            value={formatDateTime(
              item.whatsappSentAt,
            )}
          />

          <Field
            label="WhatsApp Delivered At"
            value={formatDateTime(
              item.whatsappDeliveredAt,
            )}
          />

          <Field
            label="Delivery Deadline Verified"
            value={formatDateTime(
              item.deliveryDeadlineVerifiedAt,
            )}
          />

          <Field
            label="Notification Last Attempt"
            value={formatDateTime(
              item.notificationLastAttemptAt,
            )}
          />

          <Field
            label="Notification Failed At"
            value={formatDateTime(
              item.notificationFailedAt,
            )}
          />

          <Field
            label="Failure Escalated At"
            value={formatDateTime(
              item.notificationFailureEscalatedAt,
            )}
          />

          <Field
            label="Rejection Prompt Log ID"
            value={item.rejectionReasonPromptLogId}
          />

          <Field
            label="Rejection Prompt Delivered"
            value={formatDateTime(
              item.rejectionPromptDeliveredAt,
            )}
          />

          <Field
            label="Rejection Prompt Last Attempt"
            value={formatDateTime(
              item.rejectionPromptLastAttemptAt,
            )}
          />
        </div>

        {item.notificationFailureReason && (
          <div className="rounded-lg bg-red-50 p-3">
            <Field
              label="Notification Failure Reason"
              value={
                item.notificationFailureReason
              }
            />
          </div>
        )}

        {item.rejectionPromptFailureReason && (
          <div className="rounded-lg bg-red-50 p-3">
            <Field
              label="Rejection Prompt Failure"
              value={
                item.rejectionPromptFailureReason
              }
            />
          </div>
        )}
      </section>

      {/* Response information */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-slate-900">
            Response Tracking
          </h4>

          <StatusBadge
            status={item.responseStatus}
          />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field
            label="Original Response Deadline"
            value={formatDateTime(
              item.originalResponseDeadlineAt,
            )}
          />

          <Field
            label="Current Response Deadline"
            value={formatDateTime(
              item.responseDeadlineAt,
            )}
          />

          <Field
            label="Responded At"
            value={formatDateTime(
              item.respondedAt,
            )}
          />

          <Field
            label="Response Processed At"
            value={formatDateTime(
              item.responseProcessedAt,
            )}
          />

          <Field
            label="Response Source"
            value={humanize(
              item.responseSource,
            )}
          />

          <Field
            label="Accepted At"
            value={formatDateTime(
              item.acceptedAt,
            )}
          />

          <Field
            label="Rejected At"
            value={formatDateTime(
              item.rejectedAt,
            )}
          />

          <Field
            label="Timed Out At"
            value={formatDateTime(
              item.timedOutAt,
            )}
          />
        </div>
      </section>

      {/* Rejection review */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-slate-900">
            Rejection Reason & Review
          </h4>

          <StatusBadge
            status={
              item.rejectionReviewStatus
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field
            label="Reason Requested At"
            value={formatDateTime(
              item.rejectionReasonRequestedAt,
            )}
          />

          <Field
            label="Reviewed By"
            value={
              item.reviewedByName ||
              item.reviewedBy
            }
          />

          <Field
            label="Reviewed At"
            value={formatDateTime(
              item.reviewedAt,
            )}
          />
        </div>

        <div className="rounded-lg bg-slate-50 p-3">
          <Field
            label="Manager's Rejection Reason"
            value={item.rejectionReason}
          />
        </div>

        <Field
          label="Reviewer Remarks"
          value={item.reviewRemarks}
        />
      </section>

      {/* Activity tracking */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-semibold text-slate-900">
            Daily Activity Tracking
          </h4>

          <StatusBadge
            status={item.activityStatus}
          />
        </div>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Field
            label="Activity Deadline"
            value={formatDateTime(
              item.activityDeadlineAt,
            )}
          />

          <Field
            label="First Qualifying Activity"
            value={formatDateTime(
              item.firstActivityAt,
            )}
          />

          <Field
            label="Activity Type"
            value={humanize(
              item.firstActivityType,
            )}
          />

          <Field
            label="Activity Performed By User ID"
            value={item.firstActivityBy}
          />

          <Field
            label="Activity Reference Type"
            value={humanize(
              item.firstActivityReferenceType,
            )}
          />

          <Field
            label="Activity Reference ID"
            value={
              item.firstActivityReferenceId
            }
          />
        </div>
      </section>

      {/* Closure */}

      <section className="space-y-3 rounded-xl border bg-white p-4">
        <h4 className="font-semibold text-slate-900">
          Assignment Closure
        </h4>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          <Field
            label="Current Assignment"
            value={
              item.isCurrentAssignment
                ? 'Yes'
                : 'No'
            }
          />

          <Field
            label="Final Manager"
            value={
              item.isLastManager
                ? 'Yes'
                : 'No'
            }
          />

          <Field
            label="Forced Retention"
            value={
              item.isForcedRetention
                ? 'Yes'
                : 'No'
            }
          />

          <Field
            label="Closed At"
            value={formatDateTime(
              item.closedAt,
            )}
          />

          <Field
            label="Record Created At"
            value={formatDateTime(
              item.createdAt,
            )}
          />

          <Field
            label="Last Updated At"
            value={formatDateTime(
              item.updatedAt,
            )}
          />
        </div>

        <Field
          label="Closure Reason"
          value={item.closeReason}
        />
      </section>
    </div>
  );
}

function AssignmentHistory({
  groupId,
  onClose,
}: {
  groupId: number;
  onClose: () => void;
}) {
  const [report, setReport] =
    useState<Paginated<HistoryEvent> | null>(
      null,
    );

  const [eventType, setEventType] =
    useState('');

  const [appliedEventType, setAppliedEventType] =
    useState('');

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const loadHistory = async (
    page: number,
    selectedEventType: string,
  ) => {
    setLoading(true);
    setError('');

    try {
      const response =
        await accountabilityApi.get<
          Paginated<HistoryEvent>
        >(
          `/assignments/history/${groupId}`,
          {
            params: {
              page,
              limit: 25,
              eventType:
                selectedEventType ||
                undefined,
            },
          },
        );

      setReport(response.data);

      setAppliedEventType(
        selectedEventType,
      );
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
    void loadHistory(1, '');
  }, [groupId]);

  useEffect(() => {
    const previous =
      document.body.style.overflow;

    document.body.style.overflow =
      'hidden';

    const handleKeyDown = (
      event: KeyboardEvent,
    ) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener(
      'keydown',
      handleKeyDown,
    );

    return () => {
      document.body.style.overflow =
        previous;

      window.removeEventListener(
        'keydown',
        handleKeyDown,
      );
    };
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Meeting Assignment History"
      className="fixed inset-0 z-[100] flex justify-end bg-black/40"
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">

        {/* History header */}

        <div className="flex items-start justify-between gap-3 border-b p-5">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Complete Assignment History
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Meeting Group #{groupId}
            </p>

            <p className="mt-1 text-xs text-slate-500">
              Latest events first. All times IST.
            </p>
          </div>

          <button
            type="button"
            className={secondaryButton}
            onClick={onClose}
          >
            Close
          </button>
        </div>

        {/* History filters */}

        <div className="space-y-3 border-b p-4">
          <SelectFilter
            label="History Event"
            value={eventType}
            disabled={loading}
            options={HISTORY_EVENTS.map(
              (event) => ({
                value: event,
                label: humanize(event),
              }),
            )}
            onChange={setEventType}
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={loading}
              onClick={() => {
                setEventType('');

                void loadHistory(1, '');
              }}
            >
              Clear
            </button>

            <button
              type="button"
              className={primaryButton}
              disabled={loading}
              onClick={() =>
                void loadHistory(
                  1,
                  eventType,
                )
              }
            >
              Apply
            </button>
          </div>
        </div>

        {/* History events */}

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {error && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700">
              {error}
            </div>
          )}

          {loading && (
            <p className="py-8 text-center text-sm text-slate-500">
              Loading assignment history...
            </p>
          )}

          {!loading &&
            report?.data.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                No matching history events.
              </p>
            )}

          {!loading && report && (
            <div className="space-y-4 border-l-2 border-slate-200 pl-5">
              {report.data.map((event) => (
                <div
                  key={event.id}
                  className="relative rounded-xl border bg-white p-4"
                >
                  <div className="absolute -left-[27px] top-5 h-3 w-3 rounded-full border-2 border-white bg-blue-600" />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-semibold text-slate-900">
                      {humanize(
                        event.eventType,
                      )}
                    </h4>

                    <span className="text-xs text-slate-500">
                      {formatDateTime(
                        event.createdAt,
                      )}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <Field
                      label="Manager"
                      value={
                        event.managerName ||
                        event.managerUserId
                      }
                    />

                    <Field
                      label="Performed By"
                      value={
                        event.performedByName ||
                        event.performedBy
                      }
                    />

                    <Field
                      label="Event Source"
                      value={humanize(
                        event.eventSource,
                      )}
                    />

                    <Field
                      label="Attempt ID"
                      value={event.attemptId}
                    />

                    <Field
                      label="Previous Status"
                      value={humanize(
                        event.previousStatus,
                      )}
                    />

                    <Field
                      label="New Status"
                      value={humanize(
                        event.newStatus,
                      )}
                    />
                  </div>

                  {event.remarks && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3">
                      <Field
                        label="Remarks"
                        value={event.remarks}
                      />
                    </div>
                  )}

                  <p className="mt-3 text-xs text-slate-400">
                    Event ID: {event.id}
                    {' | '}
                    Meeting ID: {event.meetingId}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* History pagination */}

        {report && (
          <div className="border-t p-3">
            <Pagination
              page={report.page}
              totalPages={report.totalPages}
              total={report.total}
              limit={report.limit}
              loading={loading}
              onPageChange={(page) =>
                void loadHistory(
                  page,
                  appliedEventType,
                )
              }
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default function AssignmentsTab() {
  const [filters, setFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>({
      ...EMPTY_FILTERS,
    });

  const [configuration, setConfiguration] =
    useState<Configuration | null>(null);

  const [report, setReport] =
    useState<Paginated<Assignment> | null>(
      null,
    );

  const [limit, setLimit] =
    useState(25);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [configurationError, setConfigurationError] =
    useState('');

  const [expandedIds, setExpandedIds] =
    useState<number[]>([]);

  const [historyGroupId, setHistoryGroupId] =
    useState<number | null>(null);

  const updateFilter = (
    field: keyof Filters,
    value: string,
  ) => {
    setFilters((previous) => ({
      ...previous,
      [field]: value,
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

  const loadAssignments = async (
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
        await accountabilityApi.get<
          Paginated<Assignment>
        >(
          '/assignments',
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

    void loadAssignments(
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

    for (const value of [
      filters.meetingId,
      filters.meetingGroupId,
    ]) {
      if (
        value &&
        (
          !/^\d+$/.test(value) ||
          Number(value) <= 0 ||
          !Number.isSafeInteger(
            Number(value),
          )
        )
      ) {
        setError(
          'Enter a valid positive meeting ID.',
        );

        return;
      }
    }

    void loadAssignments(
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

    void loadAssignments(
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

  const activeFilterCount =
    Object.values(
      appliedFilters,
    ).filter(Boolean).length;

  const booleanOptions = [
    {
      value: 'true',
      label: 'Yes',
    },
    {
      value: 'false',
      label: 'No',
    },
  ];

  return (
    <div className="space-y-5">

      {/* Header */}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Assignment Tracking
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Track manager assignments,
            responses, forwarding, rejection
            reasons and daily activity.
          </p>

          <p className="mt-1 text-xs text-slate-500">
            All displayed timestamps are IST.
          </p>
        </div>

        <button
          type="button"
          className={secondaryButton}
          disabled={loading}
          onClick={() =>
            void loadAssignments(
              appliedFilters,
              report?.page || 1,
              limit,
            )
          }
        >
          {loading
            ? 'Refreshing...'
            : 'Refresh'}
        </button>
      </section>

      {/* Filters */}

      <section className="space-y-4 rounded-2xl border bg-white p-5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-bold text-slate-900">
            Assignment Filters
          </h3>

          <span className="text-xs text-slate-500">
            {activeFilterCount}
            {' '}applied filter(s)
          </span>
        </div>

        {configurationError && (
          <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            Manager and city options
            could not be loaded.
            {' '}
            {configurationError}
          </p>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">
            Search
          </label>

          <input
            className={inputClass}
            value={filters.search}
            maxLength={150}
            disabled={loading}
            placeholder="Customer name, mobile, address, manager, city or meeting ID"
            onChange={(event) =>
              updateFilter(
                'search',
                event.target.value,
              )
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                applyFilters();
              }
            }}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Exact Meeting ID
            </label>

            <input
              type="number"
              min={1}
              step={1}
              className={inputClass}
              value={filters.meetingId}
              disabled={loading}
              onChange={(event) =>
                updateFilter(
                  'meetingId',
                  event.target.value,
                )
              }
            />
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
              onChange={(event) =>
                updateFilter(
                  'meetingGroupId',
                  event.target.value,
                )
              }
            />
          </div>

          <SelectFilter
            label="City"
            value={filters.cityKey}
            disabled={loading}
            options={(
              configuration?.cities || []
            ).map((city) => ({
              value: city.cityKey,
              label: city.cityKey,
            }))}
            onChange={(value) =>
              updateFilter(
                'cityKey',
                value,
              )
            }
          />

          <div>
            <p className="mb-1.5 block text-xs font-semibold text-slate-700">
              Meeting Manager
            </p>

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
                updateFilter('managerUserId', value)}
              placeholder="All Meeting Managers"
              searchPlaceholder="Search name, city or mobile..."
              emptyLabel="No matching Meeting Managers."
              ariaLabel="Filter by Meeting Manager"
              disabled={loading || !configuration}
              allowClear
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700">
              Assigned From Date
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
              Assigned To Date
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

          <SelectFilter
            label="Response Status"
            value={filters.responseStatus}
            disabled={loading}
            options={RESPONSE_STATUSES.map(
              (status) => ({
                value: status,
                label: humanize(status),
              }),
            )}
            onChange={(value) =>
              updateFilter(
                'responseStatus',
                value,
              )
            }
          />

          <SelectFilter
            label="Activity Status"
            value={filters.activityStatus}
            disabled={loading}
            options={ACTIVITY_STATUSES.map(
              (status) => ({
                value: status,
                label: humanize(status),
              }),
            )}
            onChange={(value) =>
              updateFilter(
                'activityStatus',
                value,
              )
            }
          />

          <SelectFilter
            label="Rejection Review"
            value={
              filters.rejectionReviewStatus
            }
            disabled={loading}
            options={REVIEW_STATUSES.map(
              (status) => ({
                value: status,
                label: humanize(status),
              }),
            )}
            onChange={(value) =>
              updateFilter(
                'rejectionReviewStatus',
                value,
              )
            }
          />

          <SelectFilter
            label="Current Assignment"
            value={
              filters.isCurrentAssignment
            }
            disabled={loading}
            options={booleanOptions}
            onChange={(value) =>
              updateFilter(
                'isCurrentAssignment',
                value,
              )
            }
          />

          <SelectFilter
            label="Forced Retention"
            value={
              filters.isForcedRetention
            }
            disabled={loading}
            options={booleanOptions}
            onChange={(value) =>
              updateFilter(
                'isForcedRetention',
                value,
              )
            }
          />

          <SelectFilter
            label="Final Manager"
            value={filters.isLastManager}
            disabled={loading}
            options={booleanOptions}
            onChange={(value) =>
              updateFilter(
                'isLastManager',
                value,
              )
            }
          />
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
            Matching Assignment Attempts
          </p>

          <p className="mt-1 text-2xl font-bold text-slate-900">
            {report
              ? report.total.toLocaleString(
                  'en-IN',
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
                Number(event.target.value);

              setLimit(nextLimit);

              void loadAssignments(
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
          Loading assignment records...
        </div>
      )}

      {!loading &&
        report?.data.length === 0 && (
          <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">
            No assignment attempts found
            for the selected filters.
          </div>
        )}

      {/* Assignment cards */}

      {!loading &&
        report?.data.map((item) => {
          const expanded =
            expandedIds.includes(item.id);

          const awaitingReason =
            item.responseStatus === 'PENDING' &&
            Boolean(
              item.rejectionReasonRequestedAt,
            );

          const responseDeadlinePassed =
            item.responseStatus === 'PENDING' &&
            Boolean(
              item.responseDeadlineAt,
            ) &&
            new Date(
              item.responseDeadlineAt!,
            ).getTime() < Date.now();

          const activityDeadlinePassed =
            item.activityStatus === 'PENDING' &&
            Boolean(
              item.activityDeadlineAt,
            ) &&
            new Date(
              item.activityDeadlineAt!,
            ).getTime() < Date.now();

          return (
            <article
              key={item.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="space-y-4 p-5">

                {/* Customer and assignment status */}

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {item.meeting?.customerName ||
                        `Meeting #${item.meetingId}`}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      Meeting ID:
                      {' '}
                      {item.meeting?.id ||
                        item.meetingId}
                      {' | Group: '}
                      {item.meetingGroupId}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Attempt #{item.attemptNumber}
                      {' | Record ID: '}
                      {item.id}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <StatusBadge
                      status={
                        item.responseStatus
                      }
                    />

                    {awaitingReason && (
                      <StatusBadge
                        status="AWAITING_REASON"
                      />
                    )}

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        item.isCurrentAssignment
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {item.isCurrentAssignment
                        ? 'Current Assignment'
                        : 'Historical Attempt'}
                    </span>

                    {item.isForcedRetention && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                        Forced Retention
                      </span>
                    )}

                    {item.isLastManager && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                        Final Manager
                      </span>
                    )}
                  </div>
                </div>

                {/* Customer details */}

                <div className="grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                  <Field
                    label="Customer Mobile"
                    value={item.meeting?.mobile}
                  />

                  <Field
                    label="Customer Address"
                    value={item.meeting?.address}
                  />

                  <Field
                    label="Scheduled Meeting"
                    value={formatDateTime(
                      item.meeting?.scheduledAt,
                    )}
                  />

                  <Field
                    label="Latest Meeting Status"
                    value={humanize(
                      item.meeting?.status,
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
                    label="Converted to Project"
                    value={
                      item.meeting
                        ? item.meeting.convertToProject
                          ? 'Yes'
                          : 'No'
                        : null
                    }
                  />
                </div>

                {!item.meeting && (
                  <p className="text-xs text-amber-700">
                    Latest meeting details are
                    unavailable. Historical
                    accountability records remain
                    accessible.
                  </p>
                )}

                {/* Assigned manager */}

                <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <Field
                    label="Assigned Manager"
                    value={item.managerName}
                  />

                  <Field
                    label="Manager Mobile"
                    value={item.managerPhone}
                  />

                  <Field
                    label="Assignment City"
                    value={item.cityKey}
                  />

                  <Field
                    label="Priority"
                    value={
                      item.priorityAtAssignment
                    }
                  />

                  <Field
                    label="Assigned At"
                    value={formatDateTime(
                      item.assignedAt,
                    )}
                  />

                  <Field
                    label="Response Deadline"
                    value={formatDateTime(
                      item.responseDeadlineAt,
                    )}
                  />

                  <Field
                    label="Responded At"
                    value={formatDateTime(
                      item.respondedAt,
                    )}
                  />

                  <Field
                    label="WhatsApp Delivered"
                    value={formatDateTime(
                      item.whatsappDeliveredAt,
                    )}
                  />
                </div>

                {responseDeadlinePassed && (
                  <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                    Response deadline has passed.
                    The backend still reports this
                    attempt as pending. Awaiting
                    server-side processing or
                    verification.
                  </p>
                )}

                {/* Rejection reason */}

                {(
                  item.rejectionReason ||
                  item.rejectionReasonRequestedAt
                ) && (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-amber-900">
                        Rejection Reason
                      </h4>

                      <StatusBadge
                        status={
                          item.rejectionReviewStatus
                        }
                      />
                    </div>

                    <p className="whitespace-pre-wrap break-words text-sm text-slate-800">
                      {item.rejectionReason ||
                        'Waiting for manager to submit a reason.'}
                    </p>

                    {item.reviewedByName && (
                      <p className="text-xs text-slate-600">
                        Reviewed by:
                        {' '}
                        {item.reviewedByName}
                      </p>
                    )}

                    {item.reviewRemarks && (
                      <p className="whitespace-pre-wrap text-xs text-slate-600">
                        Review remarks:
                        {' '}
                        {item.reviewRemarks}
                      </p>
                    )}
                  </div>
                )}

                {/* Daily activity */}

                <div className="space-y-3 rounded-xl border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Daily Activity
                    </h4>

                    <StatusBadge
                      status={
                        item.activityStatus
                      }
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                    <Field
                      label="Activity Deadline"
                      value={formatDateTime(
                        item.activityDeadlineAt,
                      )}
                    />

                    <Field
                      label="First Activity"
                      value={formatDateTime(
                        item.firstActivityAt,
                      )}
                    />

                    <Field
                      label="Activity Type"
                      value={humanize(
                        item.firstActivityType,
                      )}
                    />
                  </div>

                  {activityDeadlinePassed && (
                    <p className="text-xs text-amber-700">
                      Activity deadline has passed.
                      Awaiting backend processing
                      or evidence verification.
                    </p>
                  )}
                </div>


                {/* Customer site visit feedback */}

                {item.customerFeedbackStatus && (
                  <div>

                    <FeedbackCard
                      feedback={item.customerFeedback}
                      status={item.customerFeedbackStatus}
                    />

                    {item.customerFeedback && (
                      <div className="mt-2 space-y-1 text-xs text-slate-500">
                        <p>
                          Latest feedback for this meeting group
                          {' | Visit ID: '}
                          {item.customerFeedback.meetingId}
                        </p>

                        <p>
                          Visit completed by:
                          {' '}
                          {item.customerFeedback.meetingManagerName || '-'}
                          {' | '}
                          {formatDateTime(
                            item.customerFeedback.completedAt,
                          )}
                        </p>
                      </div>
                    )}

                  </div>
                )}

{/* Notification issues */}

                {(
                  item.notificationFailureReason ||
                  item.rejectionPromptFailureReason
                ) && (
                  <div className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
                    <strong>
                      Recorded Notification Issue:
                    </strong>

                    <p className="mt-1 whitespace-pre-wrap break-words">
                      {[
                        item.notificationFailureReason,
                        item.rejectionPromptFailureReason,
                      ]
                        .filter(Boolean)
                        .join(' | ')}
                    </p>
                  </div>
                )}

                {/* Actions */}

                <div className="flex flex-wrap gap-2 border-t pt-4">
                  {item.meeting && (
                    <Link
                      href={`/meeting/${item.meeting.id}`}
                      className={primaryButton}
                    >
                      Open Meeting
                    </Link>
                  )}

                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() =>
                      setHistoryGroupId(
                        item.meetingGroupId,
                      )
                    }
                  >
                    Assignment History
                  </button>

                  <button
                    type="button"
                    className={secondaryButton}
                    onClick={() =>
                      toggleDetails(item.id)
                    }
                  >
                    {expanded
                      ? 'Hide Full Details'
                      : 'View Full Details'}
                  </button>
                </div>
              </div>

              {expanded && (
                <AssignmentDetails
                  assignment={item}
                />
              )}
            </article>
          );
        })}

      {/* Main pagination */}

      {!loading && report && (
        <Pagination
          page={report.page}
          totalPages={report.totalPages}
          total={report.total}
          limit={report.limit}
          loading={loading}
          onPageChange={(page) =>
            void loadAssignments(
              appliedFilters,
              page,
              limit,
            )
          }
        />
      )}

      {/* History drawer */}

      {historyGroupId !== null && (
        <AssignmentHistory
          key={historyGroupId}
          groupId={historyGroupId}
          onClose={() =>
            setHistoryGroupId(null)
          }
        />
      )}
    </div>
  );
}