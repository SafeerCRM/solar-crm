'use client';

export type SiteVisitFeedback = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  meetingManagerId: number;
  meetingManagerName?: string | null;
  recipientName?: string | null;
  completedAt: string;
  scheduledAt?: string | null;
  status: string;
  feedbackStatus: string;
  requestStatus: string;
  feedbackReason?: string | null;
  requestedAt?: string | null;
  respondedAt?: string | null;
  reasonRequestedAt?: string | null;
  reasonReceivedAt?: string | null;
  errorMessage?: string | null;
  reasonErrorMessage?: string | null;
};

export const feedbackOptions = [
  { value: 'ALL', label: 'All Customer Feedback' },
  { value: 'SATISFIED', label: 'Satisfied (YES)' },
  { value: 'NOT_SATISFIED', label: 'Not Satisfied (NO)' },
  {
    value: 'NOT_SATISFIED_REASON_PENDING',
    label: 'Reason Pending',
  },
  {
    value: 'AWAITING_RESPONSE',
    label: 'Awaiting Response',
  },
  { value: 'REQUEST_PENDING', label: 'Request Pending' },
  { value: 'NOT_SENT', label: 'Not Sent / Failed' },
  { value: 'NO_FEEDBACK', label: 'No Feedback' },
];

export function canViewCustomerFeedback(roles: string[]) {
  if (roles.includes('OWNER')) return true;

  if (
    roles.includes('SOLAR_FRANCHISE') ||
    roles.includes('SOLAR_STORE')
  ) return false;

  return roles.some((role) =>
    [
      'MEETING_MANAGER',
      'MEETING_ASSISTANT',
      'MARKETING_HEAD',
      'PROJECT_MANAGER',
    ].includes(role),
  );
}

const statusConfig: Record<
  string,
  { label: string; className: string }
> = {
  SATISFIED: {
    label: 'Satisfied (YES)',
    className: 'bg-green-100 text-green-800',
  },
  NOT_SATISFIED: {
    label: 'Not Satisfied (NO)',
    className: 'bg-red-100 text-red-800',
  },
  NOT_SATISFIED_REASON_PENDING: {
    label: 'Not Satisfied - Reason Pending',
    className: 'bg-orange-100 text-orange-800',
  },
  AWAITING_RESPONSE: {
    label: 'Awaiting Response',
    className: 'bg-blue-100 text-blue-800',
  },
  REQUEST_PENDING: {
    label: 'Request Pending',
    className: 'bg-amber-100 text-amber-800',
  },
  NOT_SENT: {
    label: 'Not Sent / Failed',
    className: 'bg-gray-200 text-gray-800',
  },
  NO_FEEDBACK: {
    label: 'No Feedback',
    className: 'bg-gray-100 text-gray-600',
  },
};

export function FeedbackBadge({
  status,
}: {
  status: string;
}) {
  const config =
    statusConfig[status] || statusConfig.NO_FEEDBACK;

  return (
    <span
      className={
        'inline-flex rounded-full px-3 py-1 text-xs font-semibold ' +
        config.className
      }
    >
      {config.label}
    </span>
  );
}

function formatDate(value?: string | null) {
  if (!value) return '-';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '-';

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function FeedbackCard({
  feedback,
  status,
}: {
  feedback?: SiteVisitFeedback | null;
  status?: string;
}) {
  if (!status) return null;

  return (
    <div className="mt-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-gray-700">
          Customer Feedback
        </span>
        <FeedbackBadge status={status} />
      </div>

      {feedback?.feedbackReason && (
        <div className="mt-2">
          <p className="text-xs font-semibold text-red-700">
            Dissatisfaction Reason
          </p>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-800">
            {feedback.feedbackReason}
          </p>
        </div>
      )}

      {feedback?.respondedAt && (
        <p className="mt-2 text-xs text-gray-500">
          Responded: {formatDate(feedback.respondedAt)}
        </p>
      )}
    </div>
  );
}

export function FeedbackHistory({
  history,
}: {
  history: SiteVisitFeedback[];
}) {
  return (
    <section className="mb-6 rounded-xl border bg-white p-4 sm:p-6">
      <h2 className="text-xl font-semibold text-gray-900">
        Customer Site Visit Feedback
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Customer responses received through WhatsApp.
      </p>

      {!history.length ? (
        <p className="mt-4 rounded-lg bg-gray-50 p-4 text-sm text-gray-600">
          No customer feedback recorded for this meeting.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {history.map((item, index) => (
            <div
              key={item.id}
              className="rounded-xl border border-gray-200 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-gray-800">
                  {index === 0
                    ? 'Latest Site Visit Feedback'
                    : 'Previous Site Visit Feedback'}
                </span>
                <FeedbackBadge status={item.status} />
              </div>

              <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                {[
                  ['Customer', item.recipientName || '-'],
                  [
                    'Meeting Manager',
                    item.meetingManagerName || '-',
                  ],
                  ['Meeting ID', String(item.meetingId)],
                  ['Visit Completed', formatDate(item.completedAt)],
                  ['Request Status', item.requestStatus],
                  ['Request Sent At', formatDate(item.requestedAt)],
                  ['Customer Responded At', formatDate(item.respondedAt)],
                  ['Reason Requested At', formatDate(item.reasonRequestedAt)],
                  ['Reason Received At', formatDate(item.reasonReceivedAt)],
                ].map(([label, value]) => (
                  <div key={label}>
                    <p className="text-xs text-gray-500">
                      {label}
                    </p>
                    <p className="mt-1 break-words font-medium text-gray-800">
                      {value}
                    </p>
                  </div>
                ))}
              </div>

              {item.feedbackReason && (
                <div className="mt-4 rounded-lg border border-red-100 bg-red-50 p-3">
                  <p className="text-sm font-semibold text-red-800">
                    Customer Dissatisfaction Reason
                  </p>
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-800">
                    {item.feedbackReason}
                  </p>
                </div>
              )}

              {item.status ===
                'NOT_SATISFIED_REASON_PENDING' && (
                <p className="mt-3 rounded-lg bg-orange-50 p-3 text-sm text-orange-800">
                  Customer selected NO. Written reason is awaited.
                </p>
              )}

              {(item.errorMessage ||
                item.reasonErrorMessage) && (
                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  WhatsApp request requires attention.
                  Check the automation message logs.
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
