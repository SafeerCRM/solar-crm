'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

const ENDPOINT =
  '/webhooks/whatsapp/automation-management/contractor-reminder-settings';

type ReminderPolicy = {
  daysBefore: number;
  sendingTime: string;
  timezone: 'Asia/Kolkata';
};

type ReminderSettings = {
  automationKey: string;
  isEnabled: boolean;
  policy: ReminderPolicy;
  updatedAt: string;
  changed?: boolean;
};

function formatDate(value: string | null) {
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

async function requestSettings(
  method: 'GET' | 'PATCH',
  body?: {
    daysBefore: number;
    sendingTime: string;
  },
): Promise<ReminderSettings> {
  if (!API_BASE_URL) {
    throw new Error('Backend API URL is not configured.');
  }

  const token = localStorage.getItem('token');

  if (!token) {
    throw new Error('Please log in again.');
  }

  const response = await fetch(
    `${API_BASE_URL}${ENDPOINT}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(method === 'PATCH'
          ? { 'Content-Type': 'application/json' }
          : {}),
      },
      cache: 'no-store',
      ...(body
        ? { body: JSON.stringify(body) }
        : {}),
    },
  );

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(
      Array.isArray(result?.message)
        ? result.message.join(', ')
        : typeof result?.message === 'string'
          ? result.message
          : `Unable to access reminder settings (HTTP ${response.status}).`,
    );
  }

  if (
    !result?.policy ||
    !Number.isInteger(result.policy.daysBefore) ||
    result.policy.daysBefore < 0 ||
    result.policy.daysBefore > 30 ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(
      result.policy.sendingTime,
    ) ||
    result.policy.timezone !== 'Asia/Kolkata'
  ) {
    throw new Error(
      'Invalid reminder settings received from the server.',
    );
  }

  return result;
}

export default function ContractorReminderSettings() {
  const [settings, setSettings] =
    useState<ReminderSettings | null>(null);

  const [daysBefore, setDaysBefore] =
    useState('1');

  const [sendingTime, setSendingTime] =
    useState('09:00');

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await requestSettings('GET');

      setSettings(result);
      setDaysBefore(
        String(result.policy.daysBefore),
      );
      setSendingTime(
        result.policy.sendingTime,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load reminder settings.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const numericDays = Number(daysBefore);

  const valid =
    daysBefore.trim() !== '' &&
    Number.isInteger(numericDays) &&
    numericDays >= 0 &&
    numericDays <= 30 &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(
      sendingTime,
    );

  const changed = Boolean(
    settings &&
      (
        numericDays !== settings.policy.daysBefore ||
        sendingTime !== settings.policy.sendingTime
      ),
  );

  const timingLabel =
    numericDays === 0
      ? 'On the scheduled work date'
      : numericDays === 1
        ? '1 day before scheduled work'
        : `${numericDays} days before scheduled work`;

  const saveSettings = async () => {
    if (
      saving ||
      loading ||
      !settings ||
      !valid ||
      !changed
    ) {
      return;
    }

    const confirmed = window.confirm(
      'Update contractor reminder settings?\n\n' +
      `${timingLabel}\n` +
      `Sending time: ${sendingTime} IST\n\n` +
      'The updated policy will apply to eligible pending reminders. ' +
      'Previously sent reminders will not be repeated.',
    );

    if (!confirmed) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const result = await requestSettings(
        'PATCH',
        {
          daysBefore: numericDays,
          sendingTime,
        },
      );

      setSettings(result);

      setDaysBefore(
        String(result.policy.daysBefore),
      );

      setSendingTime(
        result.policy.sendingTime,
      );

      setSuccess(
        'Contractor reminder settings saved successfully.',
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save reminder settings.',
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 disabled:bg-gray-100';

  return (
    <section className="overflow-hidden rounded-2xl border bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <div>
          <h2 className="font-semibold text-gray-900">
            Contractor Reminder Settings
          </h2>

          <p className="mt-1 text-xs text-gray-500">
            Configure automatic WhatsApp reminders for accepted contractor assignments.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || saving}
          onClick={() => {
            if (
              changed &&
              !window.confirm(
                'Discard unsaved reminder settings?',
              )
            ) {
              return;
            }

            void loadSettings();
          }}
          className="rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {loading ? 'Loading...' : 'Refresh settings'}
        </button>
      </div>

      <div className="space-y-5 p-5">
        {error && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {success && (
          <div
            role="status"
            className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700"
          >
            {success}
          </div>
        )}

        {loading && !settings && (
          <p className="text-sm text-gray-500">
            Loading contractor reminder settings...
          </p>
        )}

        {settings && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label
                  htmlFor="contractorReminderDays"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Send reminder
                </label>

                <select
                  id="contractorReminderDays"
                  value={daysBefore}
                  disabled={loading || saving}
                  onChange={(event) => {
                    setDaysBefore(event.target.value);
                    setSuccess('');
                  }}
                  className={inputClass}
                >
                  <option value="0">
                    Same day as scheduled work
                  </option>

                  {Array.from(
                    { length: 30 },
                    (_, index) => index + 1,
                  ).map((day) => (
                    <option
                      key={day}
                      value={String(day)}
                    >
                      {day === 1
                        ? '1 day before scheduled work'
                        : `${day} days before scheduled work`}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="contractorReminderTime"
                  className="mb-2 block text-sm font-semibold text-gray-700"
                >
                  Sending time (IST)
                </label>

                <input
                  id="contractorReminderTime"
                  type="time"
                  value={sendingTime}
                  disabled={loading || saving}
                  onChange={(event) => {
                    setSendingTime(event.target.value);
                    setSuccess('');
                  }}
                  className={inputClass}
                />

                <p className="mt-2 text-xs text-gray-500">
                  Time zone: Asia/Kolkata
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                Reminder policy preview
              </p>

              <p className="mt-2 text-lg font-bold text-blue-900">
                {timingLabel}
              </p>

              <p className="mt-1 text-sm text-blue-800">
                Sending time: {sendingTime || '—'} IST
              </p>

              <p className="mt-3 text-xs leading-relaxed text-blue-700">
                Timing is calculated using the scheduled work date,
                not the assignment creation date or acceptance time.
              </p>
            </div>

            <div className="rounded-xl border bg-gray-50 p-4">
              <h3 className="text-sm font-semibold text-gray-900">
                Reminder eligibility
              </h3>

              <ul className="mt-2 list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-gray-600">
                <li>
                  Contractor must accept the assignment on WhatsApp.
                </li>
                <li>
                  Work must have a scheduled date and remain eligible.
                </li>
                <li>
                  Rejected, unanswered, completed and superseded assignments are excluded.
                </li>
                <li>
                  Previously sent reminders are not repeated.
                </li>
                <li>
                  Sending also depends on the individual automation switch and global WhatsApp configuration.
                </li>
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <div>
                <p className="text-xs text-gray-500">
                  Automation record updated: {formatDate(settings.updatedAt)}
                </p>

                {changed && (
                  <p className="mt-1 text-xs font-semibold text-amber-700">
                    You have unsaved changes.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={!changed || saving || loading}
                  onClick={() => {
                    setDaysBefore(
                      String(settings.policy.daysBefore),
                    );
                    setSendingTime(
                      settings.policy.sendingTime,
                    );
                    setError('');
                    setSuccess('');
                  }}
                  className="rounded-xl border px-4 py-2.5 text-sm font-semibold disabled:opacity-40"
                >
                  Reset
                </button>

                <button
                  type="button"
                  disabled={
                    !valid ||
                    !changed ||
                    saving ||
                    loading
                  }
                  onClick={() => void saveSettings()}
                  className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {saving
                    ? 'Saving...'
                    : 'Save reminder settings'}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
