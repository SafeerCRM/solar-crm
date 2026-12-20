'use client';

import { useEffect, useState } from 'react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

type Delivery = {
  status: string;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  failedAt: string | null;
  errorCode: string | null;
  errorMessage: string | null;
};

type Confirmation = {
  id: number;
  assignmentId: number;
  contractorId: number;
  contractorName: string | null;
  contractorPhone: string | null;
  confirmationVersion: number;
  isCurrent: boolean;
  responseStatus: string;
  requestStatus: string;
  rejectionReason: string | null;
  assignedAt: string;
  requestedAt: string | null;
  respondedAt: string | null;
  reasonRequestedAt: string | null;
  reasonReceivedAt: string | null;
  reminderStatus: string;
  reminderScheduledFor: string | null;
  reminderSentAt: string | null;
  supersededAt: string | null;
  errorMessage: string | null;
  reasonErrorMessage: string | null;
  reminderErrorMessage: string | null;
  assignmentDelivery: Delivery | null;
  rejectionPromptDelivery: Delivery | null;
  reminderDelivery: Delivery | null;
};

type Assignment = {
  id: number;
  contractorId: number;
  contractorName?: string | null;
  scheduledDate?: string | null;
  workScope?: string | null;
  status?: string | null;
};

function formatDate(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusLabel(status: string) {
  const labels: Record<string, string> = {
    ACCEPTED: 'Accepted',
    REJECTED: 'Rejected',
    REJECTION_REASON_PENDING: 'Rejection reason pending',
    PENDING: 'Pending',
    PROCESSING: 'Processing',
    SENT: 'Sent',
    DELIVERED: 'Delivered',
    READ: 'Read',
    FAILED: 'Failed',
    SKIPPED: 'Skipped',
  };

  return labels[status] || status.replace(/_/g, ' ');
}

function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const color =
    ['ACCEPTED', 'DELIVERED', 'READ'].includes(status)
      ? 'bg-emerald-100 text-emerald-800'
      : ['REJECTED', 'FAILED'].includes(status)
        ? 'bg-red-100 text-red-800'
        : ['PENDING', 'REJECTION_REASON_PENDING', 'PROCESSING'].includes(status)
          ? 'bg-amber-100 text-amber-800'
          : status === 'SENT'
            ? 'bg-blue-100 text-blue-800'
            : 'bg-gray-100 text-gray-700';

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}
    >
      {label || statusLabel(status)}
    </span>
  );
}

function Detail({
  label,
  value,
}: {
  label: string;
  value?: string | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-gray-800">
        {value || '—'}
      </p>
    </div>
  );
}

function DeliveryDetails({
  title,
  delivery,
  fallbackStatus,
  error,
}: {
  title: string;
  delivery: Delivery | null;
  fallbackStatus: string;
  error?: string | null;
}) {
  const status =
    delivery?.status || fallbackStatus;

  const errorText =
    delivery?.errorMessage || error;

  return (
    <div className="min-w-0 rounded-xl border bg-white p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-800">
          {title}
        </p>

        <StatusBadge
          status={status}
          label={
            status === 'FAILED'
              ? 'Delivery failed'
              : undefined
          }
        />
      </div>

      {delivery && (
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Detail
            label="Sent at"
            value={formatDate(delivery.sentAt)}
          />

          <Detail
            label="Delivered at"
            value={formatDate(delivery.deliveredAt)}
          />

          {delivery.readAt && (
            <Detail
              label="Read at"
              value={formatDate(delivery.readAt)}
            />
          )}

          {delivery.failedAt && (
            <Detail
              label="Failed at"
              value={formatDate(delivery.failedAt)}
            />
          )}
        </div>
      )}

      {errorText && (
        <div className="mt-3 break-words rounded-lg bg-red-50 p-2 text-xs text-red-700">
          {delivery?.errorCode
            ? `Error ${delivery.errorCode}: `
            : ''}
          {errorText}
        </div>
      )}
    </div>
  );
}

function ConfirmationDetails({
  item,
}: {
  item: Confirmation;
}) {
  const rejected =
    item.responseStatus === 'REJECTED' ||
    item.responseStatus === 'REJECTION_REASON_PENDING';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-gray-800">
            Confirmation #{item.confirmationVersion}
          </p>

          <p className="mt-1 text-xs text-gray-500">
            {item.isCurrent
              ? 'Current confirmation'
              : 'Historical confirmation'}
          </p>
        </div>

        <StatusBadge
          status={item.responseStatus}
          label={
            item.responseStatus === 'PENDING'
              ? 'Awaiting response'
              : undefined
          }
        />
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border bg-white p-3 md:grid-cols-4">
        <Detail
          label="Contractor phone"
          value={item.contractorPhone}
        />

        <Detail
          label="Assigned at"
          value={formatDate(item.assignedAt)}
        />

        <Detail
          label="Notification requested"
          value={formatDate(item.requestedAt)}
        />

        <Detail
          label="Response received"
          value={formatDate(item.respondedAt)}
        />
      </div>

      <DeliveryDetails
        title="Assignment notification"
        delivery={item.assignmentDelivery}
        fallbackStatus={item.requestStatus}
        error={item.errorMessage}
      />

      {rejected && (
        <>
          <DeliveryDetails
            title="Rejection reason request"
            delivery={item.rejectionPromptDelivery}
            fallbackStatus={
              item.reasonErrorMessage
                ? 'FAILED'
                : item.reasonRequestedAt
                  ? 'SENT'
                  : 'PENDING'
            }
            error={item.reasonErrorMessage}
          />

          <div className="rounded-xl border border-red-200 bg-red-50 p-3">
            <p className="text-sm font-semibold text-red-800">
              Contractor rejection reason
            </p>

            <p className="mt-2 whitespace-pre-wrap break-words text-sm text-red-900">
              {item.rejectionReason ||
                'Waiting for contractor to provide the reason.'}
            </p>

            {item.reasonReceivedAt && (
              <p className="mt-2 text-xs text-red-700">
                Received: {formatDate(item.reasonReceivedAt)}
              </p>
            )}
          </div>
        </>
      )}

      <div className="rounded-xl border bg-gray-50 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-gray-800">
            Scheduled work reminder
          </p>

          {item.responseStatus !== 'ACCEPTED' ? (
            <span className="text-xs text-gray-500">
              Not applicable until accepted
            </span>
          ) : (
            <StatusBadge
              status={
                item.reminderDelivery?.status ||
                item.reminderStatus
              }
              label={
                item.reminderStatus === 'PENDING' &&
                item.reminderScheduledFor &&
                !item.reminderDelivery
                  ? 'Scheduled'
                  : undefined
              }
            />
          )}
        </div>

        {item.responseStatus === 'ACCEPTED' && (
          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Detail
                label="Reminder scheduled for"
                value={formatDate(item.reminderScheduledFor)}
              />

              <Detail
                label="Reminder sent at"
                value={formatDate(item.reminderSentAt)}
              />
            </div>

            <DeliveryDetails
              title="Reminder delivery"
              delivery={item.reminderDelivery}
              fallbackStatus={item.reminderStatus}
              error={item.reminderErrorMessage}
            />
          </div>
        )}
      </div>

      {item.supersededAt && (
        <p className="text-xs text-gray-500">
          Superseded: {formatDate(item.supersededAt)}
        </p>
      )}
    </div>
  );
}

export default function ContractorWhatsappConfirmations({
  projectId,
  assignments,
}: {
  projectId: number;
  assignments: Assignment[];
}) {
  const [records, setRecords] =
    useState<Confirmation[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [error, setError] =
    useState('');

  const [refreshKey, setRefreshKey] =
    useState(0);

  const [lastUpdated, setLastUpdated] =
    useState<string | null>(null);

  const assignmentSignature = JSON.stringify(
    assignments.map((item) => [
      item.id,
      item.contractorId,
      item.scheduledDate,
      item.workScope,
      item.status,
    ]),
  );

  useEffect(() => {
    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
      return;
    }

    const controller = new AbortController();

    setLoading(true);
    setError('');
    setRecords([]);
    setLastUpdated(null);

    const load = async () => {
      try {
        if (!API_BASE_URL) {
          throw new Error('Backend API URL is not configured.');
        }

        const token = localStorage.getItem('token');

        if (!token) {
          throw new Error('Please log in again.');
        }

        const response = await fetch(
          `${API_BASE_URL}/project/${projectId}/contractor-whatsapp-confirmations`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            cache: 'no-store',
            signal: controller.signal,
          },
        );

        if (!response.ok) {
          throw new Error(
            response.status === 403
              ? 'You do not have permission to view contractor confirmations.'
              : `Unable to load confirmations (HTTP ${response.status}).`,
          );
        }

        const result = await response.json();

        if (
          Number(result?.projectId) !== projectId ||
          !Array.isArray(result?.data)
        ) {
          throw new Error('Invalid confirmation history received.');
        }

        if (!controller.signal.aborted) {
          setRecords(result.data);
          setLastUpdated(new Date().toISOString());
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to load contractor confirmations.',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [projectId, refreshKey, assignmentSignature]);

  const assignmentIds = Array.from(
    new Set([
      ...assignments.map((item) => item.id),
      ...records.map((item) => item.assignmentId),
    ]),
  );

  const currentRecords =
    records.filter((item) => item.isCurrent);

  const stats = [
    {
      label: 'Accepted',
      value: currentRecords.filter(
        (item) => item.responseStatus === 'ACCEPTED',
      ).length,
      color: 'text-emerald-700',
    },
    {
      label: 'Awaiting response',
      value: currentRecords.filter(
        (item) => item.responseStatus === 'PENDING',
      ).length,
      color: 'text-amber-700',
    },
    {
      label: 'Rejected / reason pending',
      value: currentRecords.filter(
        (item) =>
          item.responseStatus === 'REJECTED' ||
          item.responseStatus === 'REJECTION_REASON_PENDING',
      ).length,
      color: 'text-red-700',
    },
    {
      label: 'Reminder sent',
      value: currentRecords.filter(
        (item) =>
          ['SENT', 'DELIVERED', 'READ'].includes(
            item.reminderDelivery?.status ||
              item.reminderStatus,
          ),
      ).length,
      color: 'text-blue-700',
    },
  ];

  return (
    <section className="mt-5 overflow-hidden rounded-2xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
        <div>
          <h3 className="font-bold text-gray-900">
            Contractor WhatsApp Confirmations
          </h3>

          <p className="mt-1 text-xs text-gray-500">
            Assignment acceptance, rejection reasons and reminder delivery history.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
          className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {loading ? 'Loading...' : 'Refresh confirmations'}
        </button>
      </div>

      <div className="space-y-4 p-4">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {loading && (
          <p className="text-sm text-gray-500">
            Loading WhatsApp confirmation history...
          </p>
        )}

        {!loading && !error && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {stats.map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border bg-gray-50 p-3"
                >
                  <p className="text-xs text-gray-500">
                    {stat.label}
                  </p>

                  <p className={`mt-1 text-2xl font-bold ${stat.color}`}>
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {assignmentIds.length === 0 && (
              <p className="rounded-xl border border-dashed p-4 text-sm text-gray-500">
                No contractor assignments available.
              </p>
            )}

            {assignmentIds.map((assignmentId) => {
              const assignment = assignments.find(
                (item) => item.id === assignmentId,
              );

              const history = records
                .filter((item) => item.assignmentId === assignmentId)
                .sort(
                  (a, b) =>
                    b.confirmationVersion - a.confirmationVersion,
                );

              const current = history.find(
                (item) => item.isCurrent,
              );

              const previous = history.filter(
                (item) => !item.isCurrent,
              );

              return (
                <div
                  key={assignmentId}
                  className="space-y-3 rounded-xl border bg-gray-50 p-3 sm:p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-gray-900">
                        {assignment?.contractorName ||
                          current?.contractorName ||
                          history[0]?.contractorName ||
                          'Contractor'}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        Assignment #{assignmentId}
                        {assignment?.workScope
                          ? ` · ${assignment.workScope.replace(/_/g, ' ')}`
                          : ''}
                      </p>

                      {assignment?.scheduledDate && (
                        <p className="mt-1 text-xs text-gray-600">
                          Scheduled work: {assignment.scheduledDate.slice(0, 10)}
                        </p>
                      )}
                    </div>

                    {assignment?.status && (
                      <span className="rounded-lg border bg-white px-2 py-1 text-xs font-medium text-gray-600">
                        Work: {statusLabel(assignment.status)}
                      </span>
                    )}
                  </div>

                  {current ? (
                    <ConfirmationDetails item={current} />
                  ) : (
                    <div className="rounded-lg border border-dashed bg-white p-3 text-sm text-gray-500">
                      {history.length
                        ? 'No current confirmation. Historical records are available below.'
                        : 'No WhatsApp confirmation recorded for this assignment.'}
                    </div>
                  )}

                  {previous.length > 0 && (
                    <details className="rounded-xl border bg-white p-3">
                      <summary className="cursor-pointer text-sm font-semibold text-gray-700">
                        Previous confirmations ({previous.length})
                      </summary>

                      <div className="mt-3 space-y-4">
                        {previous.map((item) => (
                          <div
                            key={item.id}
                            className="rounded-xl border bg-gray-50 p-3"
                          >
                            <ConfirmationDetails item={item} />
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              );
            })}

            <p className="text-xs text-gray-500">
              Last refreshed: {formatDate(lastUpdated)} IST.
              WhatsApp confirmation does not change the contractor work status.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
