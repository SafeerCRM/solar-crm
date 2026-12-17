'use client';

export type ResolutionFeedback = {
  id: number;
  resolutionCycle: number;
  feedbackStatus: 'PENDING' | 'SATISFIED' | 'NOT_SATISFIED';
  requestStatus: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED';
  feedbackReason?: string | null;
  resolvedByName?: string | null;
  resolvedAt?: string | null;
  requestedAt?: string | null;
  respondedAt?: string | null;
  reasonRequestedAt?: string | null;
  reasonReceivedAt?: string | null;
  reasonPromptFailed?: boolean;
};

export type ComplaintFeedbackFields = {
  resolutionFeedback?: ResolutionFeedback | null;
  resolutionFeedbackHistory?: ResolutionFeedback[];
};

export const FEEDBACK_FILTER_OPTIONS = [
  { value: '', label: 'All Feedback' },
  { value: 'SATISFIED', label: 'Satisfied' },
  { value: 'NOT_SATISFIED', label: 'Not Satisfied' },
  { value: 'AWAITING_RESPONSE', label: 'Awaiting Response' },
  { value: 'NOT_SENT', label: 'Not Sent / Failed' },
  { value: 'REQUEST_PENDING', label: 'Request Pending' },
  { value: 'NO_FEEDBACK', label: 'No Feedback' },
];

function formatDate(value?: string | null) {
  if (!value) return '-';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '-'
    : date.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
      });
}

function getFeedbackAppearance(
  feedback?: ResolutionFeedback | null,
) {
  if (!feedback) {
    return {
      label: 'No Feedback Requested',
      style: 'bg-gray-100 text-gray-600',
    };
  }

  if (feedback.feedbackStatus === 'SATISFIED') {
    return {
      label: 'Satisfied',
      style: 'bg-emerald-100 text-emerald-800',
    };
  }

  if (feedback.feedbackStatus === 'NOT_SATISFIED') {
    return {
      label: 'Not Satisfied',
      style: 'bg-red-100 text-red-800',
    };
  }

  if (feedback.requestStatus === 'SENT') {
    return {
      label: 'Awaiting Response',
      style: 'bg-amber-100 text-amber-800',
    };
  }

  if (
    feedback.requestStatus === 'FAILED' ||
    feedback.requestStatus === 'SKIPPED'
  ) {
    return {
      label: 'Not Sent / Failed',
      style: 'bg-gray-200 text-gray-700',
    };
  }

  return {
    label: 'Request Pending',
    style: 'bg-blue-100 text-blue-800',
  };
}

export function ComplaintFeedbackBadge({
  feedback,
}: {
  feedback?: ResolutionFeedback | null;
}) {
  const appearance = getFeedbackAppearance(feedback);

  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${appearance.style}`}
    >
      {appearance.label}
    </span>
  );
}

function FeedbackDetails({
  feedback,
}: {
  feedback: ResolutionFeedback;
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ComplaintFeedbackBadge feedback={feedback} />

        <span className="text-xs font-medium text-gray-500">
          Resolution #{feedback.resolutionCycle}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <p className="text-xs text-gray-500">WhatsApp Request</p>
          <p className="font-semibold text-gray-800">
            {feedback.requestStatus}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Request Sent At</p>
          <p className="font-semibold text-gray-800">
            {formatDate(feedback.requestedAt)}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Response Received</p>
          <p className="font-semibold text-gray-800">
            {formatDate(feedback.respondedAt)}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Resolved By</p>
          <p className="font-semibold text-gray-800">
            {feedback.resolvedByName || '-'}
          </p>
        </div>

        <div>
          <p className="text-xs text-gray-500">Resolved At</p>
          <p className="font-semibold text-gray-800">
            {formatDate(feedback.resolvedAt)}
          </p>
        </div>
      </div>

      {feedback.feedbackStatus === 'NOT_SATISFIED' && (
        <div className="rounded-xl border border-red-100 bg-red-50 p-3">
          <p className="text-xs font-bold text-red-800">
            Dissatisfaction Reason
          </p>

          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-800">
            {feedback.feedbackReason ||
              'No reason provided. Providing a reason is optional.'}
          </p>

          {feedback.reasonReceivedAt && (
            <p className="mt-2 text-xs text-gray-500">
              Received: {formatDate(feedback.reasonReceivedAt)}
            </p>
          )}

          {feedback.reasonPromptFailed && !feedback.feedbackReason && (
            <p className="mt-2 text-xs font-semibold text-red-700">
              Optional reason request could not be sent.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default function ComplaintResolutionFeedback({
  complaint,
}: {
  complaint: ComplaintFeedbackFields & {
    status?: string;
  };
}) {
  const current = complaint.resolutionFeedback;

  const history = complaint.resolutionFeedbackHistory || [];

  const previous = history.filter(
    (record) => record.id !== current?.id,
  );

  const isResolved =
    complaint.status === 'RESOLVED' ||
    complaint.status === 'CLOSED';

  if (!isResolved && !history.length) {
    return null;
  }

  return (
    <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-4">
      <div className="mb-3">
        <h4 className="text-sm font-bold text-gray-900">
          Resolution Feedback
        </h4>

        <p className="mt-1 text-xs text-gray-500">
          Satisfaction response received through WhatsApp.
        </p>
      </div>

      {current ? (
        <FeedbackDetails feedback={current} />
      ) : (
        <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-500">
          {isResolved
            ? 'No feedback request recorded for this complaint.'
            : 'Complaint is not currently resolved. Previous feedback is available below.'}
        </p>
      )}

      {previous.length > 0 && (
        <details className="mt-4 border-t pt-3">
          <summary className="cursor-pointer text-sm font-semibold text-blue-700">
            Previous Feedback History ({previous.length})
          </summary>

          <div className="mt-3 space-y-3">
            {previous.map((record) => (
              <div
                key={record.id}
                className="rounded-xl border bg-gray-50 p-3"
              >
                <FeedbackDetails feedback={record} />
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
