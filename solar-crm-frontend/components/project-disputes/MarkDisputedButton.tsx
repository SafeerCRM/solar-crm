'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import Link from 'next/link';
import axios from 'axios';

import {
  DISPUTE_REASONS,
  DisputeReason,
  DisputeSource,
  ProjectDisputeSummary,
  createProjectDispute,
  getProjectDisputeSummary,
  disputeError,
  disputeLabel,
  disputeStatusClass,
} from '@/lib/projectDisputes';

type Props = {
  projectId: number;
  customerName?: string;
  projectSerial?: string;
  source: DisputeSource;
  enabled?: boolean;
  onChanged?: () => void;
};

export default function MarkDisputedButton({
  projectId,
  customerName,
  projectSerial,
  source,
  enabled = true,
  onChanged,
}: Props) {
  const [summary, setSummary] =
    useState<ProjectDisputeSummary | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] =
    useState<DisputeReason | ''>('');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [success, setSuccess] = useState('');

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      if (!enabled || !projectId) return;

      setLoading(true);
      setLoadError('');

      try {
        const result = await getProjectDisputeSummary(
          projectId,
          signal,
        );

        if (!signal?.aborted) {
          setSummary(result);
        }
      } catch (err) {
        if (signal?.aborted || axios.isCancel(err)) return;

        setSummary(null);

        if (
          axios.isAxiosError(err) &&
          [401, 403, 404].includes(
            err.response?.status || 0,
          )
        ) {
          return;
        }

        setLoadError(disputeError(err));
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [projectId, enabled],
  );

  useEffect(() => {
    const controller = new AbortController();

    setSummary(null);
    setSuccess('');
    setOpen(false);

    void loadSummary(controller.signal);

    return () => controller.abort();
  }, [loadSummary]);

  useEffect(() => {
    if (!open) return;

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        setOpen(false);
      }
    };

    window.addEventListener('keydown', handleEscape);

    return () =>
      window.removeEventListener(
        'keydown',
        handleEscape,
      );
  }, [open, saving]);

  const submit = async () => {
    if (saving || !summary?.canMarkDisputed) return;

    if (!reason || !remarks.trim()) {
      setError('Select a reason and enter remarks.');
      return;
    }

    setSaving(true);
    setError('');

    try {
      await createProjectDispute(projectId, {
        reason,
        source,
        remarks: remarks.trim(),
      });

      setOpen(false);
      setReason('');
      setRemarks('');

      setSuccess(
        'Project marked as disputed. Legal case created.',
      );

      await loadSummary();

      onChanged?.();
    } catch (err) {
      setError(disputeError(err));

      if (
        axios.isAxiosError(err) &&
        err.response?.status === 409
      ) {
        await loadSummary();
      }
    } finally {
      setSaving(false);
    }
  };

  if (!enabled || !projectId) return null;

  if (loading && !summary) {
    return (
      <span className="text-xs text-gray-400">
        Checking dispute status...
      </span>
    );
  }

  if (loadError && !summary) {
    return (
      <button
        type="button"
        onClick={() => void loadSummary()}
        className="text-xs text-red-600 underline"
        title={loadError}
      >
        Retry dispute status
      </button>
    );
  }

  if (!summary) return null;

  return (
    <div className="flex flex-col items-start gap-2">
      {summary.isDisputed ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-800">
            Disputed
          </span>

          {summary.activeDispute && (
            <>
              <span
                className={`rounded-full px-3 py-1 text-xs font-medium ${disputeStatusClass(
                  summary.activeDispute.status,
                )}`}
              >
                {disputeLabel(
                  summary.activeDispute.status,
                )}
              </span>

              <Link
                href={`/project/disputed-projects?disputeId=${summary.activeDispute.id}`}
                className="text-sm font-medium text-blue-700 hover:underline"
              >
                View dispute
              </Link>
            </>
          )}

          {summary.disputeDetailsRestricted && (
            <span className="text-xs text-gray-500">
              Details restricted
            </span>
          )}
        </div>
      ) : (
        summary.canMarkDisputed && (
          <button
            type="button"
            onClick={() => {
              setReason('');
              setRemarks('');
              setError('');
              setSuccess('');
              setOpen(true);
            }}
            className="rounded-lg border border-red-300 bg-white px-3 py-2 text-sm font-semibold text-red-700 transition hover:bg-red-50"
          >
            Mark as Disputed
          </button>
        )
      )}

      {success && (
        <p
          role="status"
          className="text-xs font-medium text-emerald-700"
        >
          {success}
        </p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
          onClick={() => {
            if (!saving) setOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Mark project as disputed"
            className="flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between border-b border-red-100 bg-red-50 p-5">
              <div>
                <h2 className="text-xl font-bold text-red-900">
                  Mark Project as Disputed
                </h2>
                <p className="mt-1 text-sm text-red-700">
                  Report a customer dispute for review.
                </p>
              </div>

              <button
                type="button"
                aria-label="Close"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-1 text-xl text-gray-600 hover:bg-white"
              >
                ×
              </button>
            </div>

            <div className="space-y-5 overflow-y-auto p-5">
              <div className="rounded-xl border bg-gray-50 p-4">
                <p className="text-xs font-medium uppercase tracking-wide text-gray-500">
                  Customer
                </p>
                <p className="mt-1 font-semibold text-gray-900">
                  {customerName ||
                    summary.customerName ||
                    'Customer'}
                </p>
                <p className="mt-1 text-sm text-gray-600">
                  {projectSerial ||
                    summary.projectSerial ||
                    `Project #${projectId}`}
                </p>
              </div>

              <div>
                <label
                  htmlFor={`dispute-reason-${projectId}`}
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Dispute Reason *
                </label>

                <select
                  id={`dispute-reason-${projectId}`}
                  value={reason}
                  disabled={saving}
                  onChange={(event) =>
                    setReason(
                      event.target.value as DisputeReason | '',
                    )
                  }
                  className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900"
                >
                  <option value="">Select reason</option>

                  {DISPUTE_REASONS.map((item) => (
                    <option key={item} value={item}>
                      {disputeLabel(item)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor={`dispute-remarks-${projectId}`}
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Remarks *
                </label>

                <textarea
                  id={`dispute-remarks-${projectId}`}
                  rows={5}
                  maxLength={5000}
                  value={remarks}
                  disabled={saving}
                  onChange={(event) =>
                    setRemarks(event.target.value)
                  }
                  placeholder="Explain why the project is being marked as disputed..."
                  className="w-full resize-y rounded-lg border border-gray-300 p-3 text-sm text-gray-900"
                />

                <p className="mt-1 text-right text-xs text-gray-400">
                  {remarks.length}/5000
                </p>
              </div>

              <div className="rounded-lg border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
                A linked draft Legal case will be created
                automatically. Existing project amounts,
                payments and project status will remain
                unchanged.
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                >
                  {error}
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap justify-end gap-3 border-t bg-white p-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="rounded-lg border px-4 py-2 text-sm font-medium text-gray-700"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  saving ||
                  !reason ||
                  !remarks.trim() ||
                  !summary.canMarkDisputed
                }
                onClick={() => void submit()}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? 'Creating dispute...'
                  : 'Confirm Dispute'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
