'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = `${process.env.NEXT_PUBLIC_API_BASE_URL}/meeting-accountability`;

type Settings = {
  id: number;
  isEnabled: boolean;
  autoAssignmentEnabled: boolean;
  whatsappResponseEnabled: boolean;
  notificationFailureEscalationEnabled: boolean;
  notificationFailureEscalationMinutes: number;

  timezone: string;
  workingStartTime: string;
  workingEndTime: string;
  workingDays: number[];
  responseDeadlineMinutes: number;
  activityDeadlineTime: string;

  responseTimeoutPenaltyEnabled: boolean;
  responseTimeoutPenaltyAmount: string;
  responseTimeoutStaffPenaltyRuleId: number | null;

  invalidRejectionPenaltyEnabled: boolean;
  invalidRejectionPenaltyAmount: string;
  invalidRejectionStaffPenaltyRuleId: number | null;

  inactivityPenaltyEnabled: boolean;
  inactivityPenaltyAmount: string;
  inactivityStaffPenaltyRuleId: number | null;

  payrollIntegrationEnabled: boolean;

  performanceRatingEnabled: boolean;
  meetingWeight: string;
  orderWeight: string;

  meetingCalculationMode: string;
  orderCalculationMode: string;

  monthlyMeetingTarget: number;
  monthlyOrderTarget: number;

  orderQualificationMode: string;
  orderPaymentThresholdPercentage: string;
  ratingPeriod: string;

  updatedByName?: string | null;
  updatedAt?: string;
};

type PenaltyRule = {
  id: number;
  ruleName: string;
  description?: string | null;
  penaltyType: string;
  calculationType: string;
  applicableRoles: string[];
  department?: string | null;
  branchName?: string | null;
  requiresApproval: boolean;
  includeInPayroll: boolean;
};

type Option = {
  value: string;
  label: string;
};

const ACTIVATION_LOCKED = false;

const MEETING_OPTIONS: Option[] = [
  {
    value: 'COMPLETED_VS_ASSIGNED',
    label: 'Completed Meetings / Assigned Meetings',
  },
  {
    value: 'COMPLETED_VS_MONTHLY_TARGET',
    label: 'Completed Meetings / Monthly Target',
  },
];

const ORDER_OPTIONS: Option[] = [
  {
    value: 'ORDERS_VS_COMPLETED_MEETINGS',
    label: 'Qualified Projects / Completed Meetings',
  },
  {
    value: 'ORDERS_VS_ASSIGNED_MEETINGS',
    label: 'Qualified Projects / Assigned Meetings',
  },
  {
    value: 'ORDERS_VS_MONTHLY_TARGET',
    label: 'Qualified Projects / Monthly Target',
  },
];

const QUALIFICATION_OPTIONS: Option[] = [
  {
    value: 'CREATED',
    label: 'Project Created',
  },
  {
    value: 'APPROVED',
    label: 'Project Approved',
  },
  {
    value: 'PAYMENT_THRESHOLD',
    label: 'Minimum Payment Percentage Reached',
  },
  {
    value: 'INSTALLATION_COMPLETED',
    label: 'Installation Completed',
  },
  {
    value: 'GENERATION_STARTED',
    label: 'Generation Started',
  },
  {
    value: 'PROJECT_COMPLETED',
    label: 'Project Completed',
  },
  {
    value: 'FULL_PAYMENT_COMPLETED',
    label: '100% Payment Completed',
  },
  {
    value: 'PROJECT_AND_PAYMENT_COMPLETED',
    label: 'Project Completed + 100% Payment',
  },
];

const PERIOD_OPTIONS: Option[] = [
  {
    value: 'CURRENT_MONTH',
    label: 'Current Month',
  },
  {
    value: 'PREVIOUS_MONTH',
    label: 'Previous Month',
  },
  {
    value: 'ROLLING_30_DAYS',
    label: 'Last 30 Days',
  },
  {
    value: 'ROLLING_90_DAYS',
    label: 'Last 90 Days',
  },
  {
    value: 'CUSTOM',
    label: 'Custom Date Range',
  },
];

const DAYS = [
  { value: 1, label: 'Monday' },
  { value: 2, label: 'Tuesday' },
  { value: 3, label: 'Wednesday' },
  { value: 4, label: 'Thursday' },
  { value: 5, label: 'Friday' },
  { value: 6, label: 'Saturday' },
  { value: 0, label: 'Sunday' },
];

const inputClass =
  'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100 disabled:text-gray-500';

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <h3 className="text-lg font-bold text-gray-900">
        {title}
      </h3>

      {description && (
        <p className="mt-1 text-sm text-gray-500">
          {description}
        </p>
      )}

      <div className="mt-5 space-y-4">
        {children}
      </div>
    </section>
  );
}

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-xl border border-gray-200 p-3">
      <div>
        <div className="text-sm font-semibold text-gray-900">
          {label}
        </div>

        {description && (
          <div className="mt-1 text-xs text-gray-500">
            {description}
          </div>
        )}
      </div>

      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition ${
          checked
            ? 'bg-blue-600'
            : 'bg-gray-300'
        } disabled:cursor-not-allowed disabled:opacity-60`}
      >
        <span
          className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${
            checked
              ? 'left-6'
              : 'left-1'
          }`}
        />
      </button>
    </div>
  );
}

function Field({
  label,
  children,
  description,
}: {
  label: string;
  children: React.ReactNode;
  description?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-sm font-semibold text-gray-700">
        {label}
      </span>

      {children}

      {description && (
        <span className="block text-xs text-gray-500">
          {description}
        </span>
      )}
    </label>
  );
}

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message =
      error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    return error.message;
  }

  return error instanceof Error
    ? error.message
    : 'Something went wrong';
}

export default function SettingsTab({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [settings, setSettings] =
    useState<Settings | null>(null);

  const [savedSettings, setSavedSettings] =
    useState<Settings | null>(null);

  const [rules, setRules] =
    useState<PenaltyRule[]>([]);

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [rulesError, setRulesError] =
    useState('');

  const [rulesLoaded, setRulesLoaded] =
    useState(false);

  const readOnly = !isOwner || saving;

  const switchesDisabled =
    readOnly || ACTIVATION_LOCKED;

  const hasChanges =
    JSON.stringify(settings) !==
    JSON.stringify(savedSettings);

  const loadSettings = async () => {
    setLoading(true);
    setError('');
    setSuccess('');
    setRulesError('');
    setRulesLoaded(false);

    try {
      const response = await axios.get(
        `${API}/settings`,
        {
          headers: getAuthHeaders(),
        },
      );

      setSettings(response.data);
      setSavedSettings(response.data);

      if (isOwner) {
        try {
          const rulesResponse =
            await axios.get(
              `${API}/staff-penalty-rules`,
              {
                headers: getAuthHeaders(),
              },
            );

          setRules(
            Array.isArray(rulesResponse.data)
              ? rulesResponse.data
              : [],
          );

          setRulesLoaded(true);
        } catch (err) {
          setRulesError(
            getErrorMessage(err),
          );
        }
      } else {
        setRules([]);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, [isOwner]);

  function updateField<K extends keyof Settings>(
    field: K,
    value: Settings[K],
  ) {
    if (!isOwner || saving) return;

    setSettings((previous) =>
      previous
        ? {
            ...previous,
            [field]: value,
          }
        : previous,
    );

    setSuccess('');
    setError('');
  }

  const validateSettings = (
    current: Settings,
  ): string | null => {
    if (
      current.workingStartTime >=
      current.workingEndTime
    ) {
      return 'Working end time must be after start time.';
    }

    const timeFields = [
      current.workingStartTime,
      current.workingEndTime,
      current.activityDeadlineTime,
    ];

    if (
      timeFields.some(
        (value) =>
          !/^([01]\d|2[0-3]):[0-5]\d$/.test(
            value,
          ),
      )
    ) {
      return 'Please enter valid working and activity times.';
    }

    if (current.workingDays.length === 0) {
      return 'Select at least one working day.';
    }

    const durations = [
      current.responseDeadlineMinutes,
      current.notificationFailureEscalationMinutes,
    ];

    if (
      durations.some(
        (value) =>
          !Number.isSafeInteger(value) ||
          value < 1 ||
          value > 10080,
      )
    ) {
      return 'Response and escalation durations must be between 1 and 10080 minutes.';
    }

    const targets = [
      current.monthlyMeetingTarget,
      current.monthlyOrderTarget,
    ];

    if (
      targets.some(
        (value) =>
          !Number.isSafeInteger(value) ||
          value < 0 ||
          value > 2147483647,
      )
    ) {
      return 'Monthly targets must be valid non-negative whole numbers.';
    }

    const percentages = [
      current.meetingWeight,
      current.orderWeight,
      current.orderPaymentThresholdPercentage,
    ];

    if (
      percentages.some(
        (value) =>
          String(value).trim() === '' ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0 ||
          Number(value) > 100,
      )
    ) {
      return 'Percentages must be between 0 and 100.';
    }

    const totalWeight =
      Math.round(
        Number(current.meetingWeight) * 100,
      ) +
      Math.round(
        Number(current.orderWeight) * 100,
      );

    if (totalWeight !== 10000) {
      return 'Meeting and project weightage must total 100%.';
    }

    const amounts = [
      current.responseTimeoutPenaltyAmount,
      current.invalidRejectionPenaltyAmount,
      current.inactivityPenaltyAmount,
    ];

    if (
      amounts.some(
        (value) =>
          String(value).trim() === '' ||
          !Number.isFinite(Number(value)) ||
          Number(value) < 0 ||
          Number(value) > 9999999999.99,
      )
    ) {
      return 'Please enter valid non-negative penalty amounts.';
    }

    if (
      current.meetingCalculationMode ===
        'COMPLETED_VS_MONTHLY_TARGET' &&
      current.monthlyMeetingTarget <= 0
    ) {
      return 'Monthly meeting target must be greater than zero.';
    }

    if (
      current.orderCalculationMode ===
        'ORDERS_VS_MONTHLY_TARGET' &&
      current.monthlyOrderTarget <= 0
    ) {
      return 'Monthly project target must be greater than zero.';
    }

    if (
      current.orderQualificationMode ===
        'PAYMENT_THRESHOLD' &&
      Number(
        current.orderPaymentThresholdPercentage,
      ) <= 0
    ) {
      return 'Project payment threshold must be greater than zero.';
    }

    try {
      new Intl.DateTimeFormat('en-IN', {
        timeZone: current.timezone,
      }).format(new Date());
    } catch {
      return 'Please enter a valid timezone.';
    }

    return null;
  };

  const saveSettings = async () => {
    if (
      !isOwner ||
      !settings ||
      !savedSettings ||
      saving
    ) {
      return;
    }

    setError('');
    setSuccess('');

    const validationError =
      validateSettings(settings);

    if (validationError) {
      setError(validationError);
      return;
    }

    if (
      !window.confirm(
        'Save these Meeting Accountability settings?',
      )
    ) {
      return;
    }

    setSaving(true);

    try {
      const editableFields = [
        'isEnabled',
        'autoAssignmentEnabled',
        'whatsappResponseEnabled',
        'notificationFailureEscalationEnabled',
        'notificationFailureEscalationMinutes',
        'timezone',
        'workingStartTime',
        'workingEndTime',
        'workingDays',
        'responseDeadlineMinutes',
        'activityDeadlineTime',
        'responseTimeoutPenaltyEnabled',
        'responseTimeoutPenaltyAmount',
        'responseTimeoutStaffPenaltyRuleId',
        'invalidRejectionPenaltyEnabled',
        'invalidRejectionPenaltyAmount',
        'invalidRejectionStaffPenaltyRuleId',
        'inactivityPenaltyEnabled',
        'inactivityPenaltyAmount',
        'inactivityStaffPenaltyRuleId',
        'payrollIntegrationEnabled',
        'performanceRatingEnabled',
        'meetingWeight',
        'orderWeight',
        'meetingCalculationMode',
        'orderCalculationMode',
        'monthlyMeetingTarget',
        'monthlyOrderTarget',
        'orderQualificationMode',
        'orderPaymentThresholdPercentage',
        'ratingPeriod',
      ] as const;

      const payload: Record<string, unknown> = {};

      for (const field of editableFields) {
        if (
          JSON.stringify(settings[field]) !==
          JSON.stringify(savedSettings[field])
        ) {
          payload[field] = settings[field];
        }
      }

      if (Object.keys(payload).length === 0) {
        setSuccess('No changes to save.');
        return;
      }

      const response = await axios.patch(
        `${API}/settings`,
        payload,
        {
          headers: getAuthHeaders(),
        },
      );

      setSettings(response.data);
      setSavedSettings(response.data);

      setSuccess(
        'Settings saved successfully.',
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border bg-white p-10 text-center text-gray-500">
        Loading settings...
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="rounded-2xl border bg-white p-6">
        <p className="text-sm text-red-600">
          {error || 'Unable to load settings.'}
        </p>

        <button
          type="button"
          onClick={() => void loadSettings()}
          className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
        >
          Retry
        </button>
      </div>
    );
  }

  const totalWeight =
    Number(settings.meetingWeight) +
    Number(settings.orderWeight);

  const penaltyGroups = [
    {
      title: 'No Response Penalty',
      description:
        'Applied when a manager fails to respond within the configured working-hours deadline.',
      enabledField:
        'responseTimeoutPenaltyEnabled',
      amountField:
        'responseTimeoutPenaltyAmount',
      ruleField:
        'responseTimeoutStaffPenaltyRuleId',
    },
    {
      title: 'Invalid Rejection Penalty',
      description:
        'Applied when an authorized reviewer rejects the reason provided by the manager.',
      enabledField:
        'invalidRejectionPenaltyEnabled',
      amountField:
        'invalidRejectionPenaltyAmount',
      ruleField:
        'invalidRejectionStaffPenaltyRuleId',
    },
    {
      title: 'Daily Inactivity Penalty',
      description:
        'Applied when an accepted meeting receives no qualifying action before the daily deadline.',
      enabledField:
        'inactivityPenaltyEnabled',
      amountField:
        'inactivityPenaltyAmount',
      ruleField:
        'inactivityStaffPenaltyRuleId',
    },
  ] as const;

  return (
    <div className="space-y-5">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Accountability Settings
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Configure assignment, penalties and performance rules.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              settings.isEnabled
                ? 'bg-green-100 text-green-700'
                : 'bg-gray-100 text-gray-700'
            }`}
          >
            {settings.isEnabled
              ? 'Module Active'
              : 'Module Inactive'}
          </span>

          {!isOwner && (
            <span className="rounded-full bg-gray-100 px-3 py-1.5 text-xs font-semibold text-gray-700">
              Read Only
            </span>
          )}
        </div>
      </div>

      {ACTIVATION_LOCKED && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Configuration is available. Automation
          switches will remain locked until
          production verification is completed.
        </div>
      )}

      {/* Assignment automation */}

      <Section
        title="1. Assignment Automation"
        description="Control the meeting assignment and response workflow."
      >
        <Toggle
          label="Enable Meeting Accountability"
          description="Master switch for the accountability module."
          checked={settings.isEnabled}
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField('isEnabled', value)
          }
        />

        <Toggle
          label="Automatic City-Based Assignment"
          description="Assign eligible meetings according to the configured city priority."
          checked={settings.autoAssignmentEnabled}
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField(
              'autoAssignmentEnabled',
              value,
            )
          }
        />

        <Toggle
          label="WhatsApp Accept / Reject"
          description="Enable assignment response tracking through WhatsApp."
          checked={settings.whatsappResponseEnabled}
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField(
              'whatsappResponseEnabled',
              value,
            )
          }
        />

        <Toggle
          label="Notification Failure Forwarding"
          description="Forward an assignment when notification delivery cannot be established. Notification failure itself does not create a no-response penalty."
          checked={
            settings.notificationFailureEscalationEnabled
          }
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField(
              'notificationFailureEscalationEnabled',
              value,
            )
          }
        />

        <Field label="Notification Failure Escalation Minutes">
          <input
            type="number"
            min={1}
            max={10080}
            step={1}
            className={inputClass}
            disabled={readOnly}
            value={
              settings.notificationFailureEscalationMinutes
            }
            onChange={(event) =>
              updateField(
                'notificationFailureEscalationMinutes',
                event.target.valueAsNumber,
              )
            }
          />
        </Field>

        <div className="rounded-xl bg-gray-50 p-3 text-sm text-gray-600">
          City priority is configured separately.
          If all eligible managers reject or fail
          to respond, the final manager retains
          the assignment.
        </div>
      </Section>

      {/* Working hours */}

      <Section
        title="2. Working Hours & Deadlines"
        description="Configure response timings and same-day activity requirements."
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Working Start Time">
            <input
              type="time"
              className={inputClass}
              disabled={readOnly}
              value={settings.workingStartTime}
              onChange={(event) =>
                updateField(
                  'workingStartTime',
                  event.target.value,
                )
              }
            />
          </Field>

          <Field label="Working End Time">
            <input
              type="time"
              className={inputClass}
              disabled={readOnly}
              value={settings.workingEndTime}
              onChange={(event) =>
                updateField(
                  'workingEndTime',
                  event.target.value,
                )
              }
            />
          </Field>

          <Field label="Timezone">
            <input
              type="text"
              className={inputClass}
              disabled={readOnly}
              value={settings.timezone}
              onChange={(event) =>
                updateField(
                  'timezone',
                  event.target.value,
                )
              }
            />
          </Field>

          <Field
            label="Response Deadline (Minutes)"
            description="Only configured working hours count towards this deadline."
          >
            <input
              type="number"
              min={1}
              max={10080}
              step={1}
              className={inputClass}
              disabled={readOnly}
              value={settings.responseDeadlineMinutes}
              onChange={(event) =>
                updateField(
                  'responseDeadlineMinutes',
                  event.target.valueAsNumber,
                )
              }
            />
          </Field>

          <Field
            label="Daily Activity Deadline"
            description="Cutoff on the day the meeting is accepted."
          >
            <input
              type="time"
              className={inputClass}
              disabled={readOnly}
              value={settings.activityDeadlineTime}
              onChange={(event) =>
                updateField(
                  'activityDeadlineTime',
                  event.target.value,
                )
              }
            />
          </Field>
        </div>

        <div>
          <div className="mb-2 text-sm font-semibold text-gray-700">
            Working Days
          </div>

          <div className="flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const selected =
                settings.workingDays.includes(
                  day.value,
                );

              return (
                <button
                  key={day.value}
                  type="button"
                  aria-pressed={selected}
                  disabled={readOnly}
                  onClick={() =>
                    updateField(
                      'workingDays',
                      selected
                        ? settings.workingDays.filter(
                            (value) =>
                              value !== day.value,
                          )
                        : [
                            ...settings.workingDays,
                            day.value,
                          ].sort((a, b) => a - b),
                    )
                  }
                  className={`rounded-xl border px-3 py-2 text-sm font-medium ${
                    selected
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-gray-200 bg-white text-gray-500'
                  } disabled:cursor-not-allowed`}
                >
                  {day.label}
                </button>
              );
            })}
          </div>
        </div>
      </Section>

      {/* Penalties */}

      <Section
        title="3. Penalties & Payroll Integration"
        description="Configure each penalty independently and link it to the existing Staff Penalty system."
      >
        {rulesError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            Unable to load Staff Penalty Rules:
            {' '}{rulesError}
          </div>
        )}

        {isOwner &&
          rulesLoaded &&
          rules.length === 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              No eligible Staff Penalty Rules
              found. Create active MANUAL
              calculation rules applicable to
              Meeting Managers in the Staff
              Penalties module.
            </div>
          )}

        {penaltyGroups.map((group) => {
          const selectedRuleId =
            settings[group.ruleField];

          const selectedRule = rules.find(
            (rule) =>
              rule.id === selectedRuleId,
          );

          return (
            <div
              key={group.enabledField}
              className="space-y-4 rounded-xl border border-gray-200 p-4"
            >
              <Toggle
                label={group.title}
                description={group.description}
                checked={
                  settings[group.enabledField]
                }
                disabled={switchesDisabled}
                onChange={(value) =>
                  updateField(
                    group.enabledField,
                    value,
                  )
                }
              />

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Penalty Amount (₹)">
                  <input
                    type="number"
                    min={0}
                    max={9999999999.99}
                    step="0.01"
                    className={inputClass}
                    disabled={readOnly}
                    value={
                      settings[group.amountField]
                    }
                    onChange={(event) =>
                      updateField(
                        group.amountField,
                        event.target.value,
                      )
                    }
                  />
                </Field>

                <Field label="Linked Staff Penalty Rule">
                  {isOwner ? (
                    <select
                      className={inputClass}
                      disabled={
                        readOnly || !rulesLoaded
                      }
                      value={selectedRuleId ?? ''}
                      onChange={(event) =>
                        updateField(
                          group.ruleField,
                          event.target.value
                            ? Number(
                                event.target.value,
                              )
                            : null,
                        )
                      }
                    >
                      <option value="">
                        Select Staff Penalty Rule
                      </option>

                      {selectedRuleId &&
                        !selectedRule && (
                          <option
                            value={selectedRuleId}
                          >
                            Rule #{selectedRuleId}
                            {' '}(Unavailable)
                          </option>
                        )}

                      {rules.map((rule) => (
                        <option
                          key={rule.id}
                          value={rule.id}
                        >
                          {rule.ruleName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className={inputClass}>
                      {selectedRuleId
                        ? `Rule #${selectedRuleId}`
                        : 'Not configured'}
                    </div>
                  )}
                </Field>
              </div>

              {selectedRule && (
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-700">
                    {selectedRule.requiresApproval
                      ? 'Staff Approval Required'
                      : 'No Additional Staff Approval'}
                  </span>

                  <span className="rounded-full bg-gray-100 px-3 py-1 text-gray-700">
                    {selectedRule.includeInPayroll
                      ? 'Included in Payroll'
                      : 'Excluded from Payroll'}
                  </span>
                </div>
              )}
            </div>
          );
        })}

        <Toggle
          label="Staff Payroll Integration"
          description="Link accountability penalties to existing Staff Penalty records and the payroll workflow."
          checked={settings.payrollIntegrationEnabled}
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField(
              'payrollIntegrationEnabled',
              value,
            )
          }
        />
      </Section>

      {/* Performance calculation */}

      <Section
        title="4. Performance Calculation"
        description="Choose how meeting efficiency and project conversion efficiency are calculated."
      >
        <Field label="Meeting Performance Metric">
          <select
            className={inputClass}
            disabled={readOnly}
            value={settings.meetingCalculationMode}
            onChange={(event) =>
              updateField(
                'meetingCalculationMode',
                event.target.value,
              )
            }
          >
            {MEETING_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {settings.meetingCalculationMode ===
          'COMPLETED_VS_MONTHLY_TARGET' && (
          <Field label="Monthly Meeting Target">
            <input
              type="number"
              min={1}
              step={1}
              className={inputClass}
              disabled={readOnly}
              value={settings.monthlyMeetingTarget}
              onChange={(event) =>
                updateField(
                  'monthlyMeetingTarget',
                  event.target.valueAsNumber,
                )
              }
            />
          </Field>
        )}

        <Field label="Project Performance Metric">
          <select
            className={inputClass}
            disabled={readOnly}
            value={settings.orderCalculationMode}
            onChange={(event) =>
              updateField(
                'orderCalculationMode',
                event.target.value,
              )
            }
          >
            {ORDER_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {settings.orderCalculationMode ===
          'ORDERS_VS_MONTHLY_TARGET' && (
          <Field label="Monthly Project Target">
            <input
              type="number"
              min={1}
              step={1}
              className={inputClass}
              disabled={readOnly}
              value={settings.monthlyOrderTarget}
              onChange={(event) =>
                updateField(
                  'monthlyOrderTarget',
                  event.target.valueAsNumber,
                )
              }
            />
          </Field>
        )}

        <Field
          label="Project Qualification Milestone"
          description="Select the actual CRM milestone that qualifies a project for the performance calculation."
        >
          <select
            className={inputClass}
            disabled={readOnly}
            value={settings.orderQualificationMode}
            onChange={(event) =>
              updateField(
                'orderQualificationMode',
                event.target.value,
              )
            }
          >
            {QUALIFICATION_OPTIONS.map(
              (option) => (
                <option
                  key={option.value}
                  value={option.value}
                >
                  {option.label}
                </option>
              ),
            )}
          </select>
        </Field>

        {settings.orderQualificationMode ===
          'PAYMENT_THRESHOLD' && (
          <Field label="Minimum Project Payment (%)">
            <input
              type="number"
              min="0.01"
              max={100}
              step="0.01"
              className={inputClass}
              disabled={readOnly}
              value={
                settings.orderPaymentThresholdPercentage
              }
              onChange={(event) =>
                updateField(
                  'orderPaymentThresholdPercentage',
                  event.target.value,
                )
              }
            />
          </Field>
        )}
      </Section>

      {/* Rating */}

      <Section
        title="5. Rating Configuration"
        description="Configure the weighted performance rating on a scale of 0 to 5 stars."
      >
        <Toggle
          label="Enable Performance Rating"
          checked={settings.performanceRatingEnabled}
          disabled={switchesDisabled}
          onChange={(value) =>
            updateField(
              'performanceRatingEnabled',
              value,
            )
          }
        />

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Meeting Weightage (%)">
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              className={inputClass}
              disabled={readOnly}
              value={settings.meetingWeight}
              onChange={(event) =>
                updateField(
                  'meetingWeight',
                  event.target.value,
                )
              }
            />
          </Field>

          <Field label="Project Weightage (%)">
            <input
              type="number"
              min={0}
              max={100}
              step="0.01"
              className={inputClass}
              disabled={readOnly}
              value={settings.orderWeight}
              onChange={(event) =>
                updateField(
                  'orderWeight',
                  event.target.value,
                )
              }
            />
          </Field>
        </div>

        <div className="rounded-xl border border-gray-200 p-4">
          <div className="mb-3 flex justify-between gap-3 text-sm font-semibold">
            <span>Total Weightage</span>

            <span
              className={
                Math.round(totalWeight * 100) ===
                10000
                  ? 'text-green-600'
                  : 'text-red-600'
              }
            >
              {totalWeight.toFixed(2)}%
            </span>
          </div>

          <div className="flex h-4 overflow-hidden rounded-full bg-gray-100">
            <div
              className="bg-blue-600"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    Number(settings.meetingWeight) || 0,
                  ),
                )}%`,
              }}
            />

            <div
              className="bg-emerald-500"
              style={{
                width: `${Math.max(
                  0,
                  Math.min(
                    100,
                    Number(settings.orderWeight) || 0,
                  ),
                )}%`,
              }}
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-600">
            <span>
              <span className="mr-1.5 inline-block h-3 w-3 rounded bg-blue-600" />
              Meetings: {settings.meetingWeight}%
            </span>

            <span>
              <span className="mr-1.5 inline-block h-3 w-3 rounded bg-emerald-500" />
              Projects: {settings.orderWeight}%
            </span>
          </div>
        </div>

        <Field label="Default Rating Period">
          <select
            className={inputClass}
            disabled={readOnly}
            value={settings.ratingPeriod}
            onChange={(event) =>
              updateField(
                'ratingPeriod',
                event.target.value,
              )
            }
          >
            {PERIOD_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
              >
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        {settings.ratingPeriod === 'CUSTOM' && (
          <p className="text-sm text-gray-500">
            Select the actual From and To dates
            in the Performance tab when viewing
            the report.
          </p>
        )}

        <div className="rounded-xl bg-gray-50 p-4">
          <div className="text-sm font-semibold text-gray-800">
            Rating Formula
          </div>

          <p className="mt-2 text-sm text-gray-600">
            Weighted Score =
            {' '}(Meeting Efficiency ×
            {' '}{settings.meetingWeight}%)
            {' '}+ (Project Efficiency ×
            {' '}{settings.orderWeight}%)
          </p>

          <p className="mt-1 text-sm text-gray-600">
            Star Rating = Weighted Score ÷ 20
          </p>

          <p className="mt-3 text-xs text-gray-500">
            Performance ratings assist the Owner
            in deciding city-wise priority.
            Ratings do not automatically override
            the configured priority order.
          </p>
        </div>
      </Section>

      {/* Save controls */}

      <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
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
            className="rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700"
          >
            {success}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-gray-500">
            {settings.updatedByName && (
              <div>
                Last updated by:
                {' '}{settings.updatedByName}
              </div>
            )}

            {settings.updatedAt && (
              <div>
                Last updated:
                {' '}
                {new Date(
                  settings.updatedAt,
                ).toLocaleString('en-IN')}
              </div>
            )}

            {isOwner && hasChanges && (
              <div className="mt-1 font-semibold text-amber-600">
                Unsaved changes
              </div>
            )}
          </div>

          {isOwner && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!hasChanges || saving}
                onClick={() => {
                  setSettings(savedSettings);
                  setError('');
                  setSuccess('');
                }}
                className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-700 disabled:opacity-50"
              >
                Reset Changes
              </button>

              <button
                type="button"
                disabled={!hasChanges || saving}
                onClick={() => void saveSettings()}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : 'Save Settings'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}