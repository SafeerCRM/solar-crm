export const CONTRACTOR_REMINDER_AUTOMATION_KEY =
  'CONTRACTOR_SCHEDULED_WORK_REMINDER';

export interface ContractorReminderPolicy {
  daysBefore: number;
  sendingTime: string;
  timezone: 'Asia/Kolkata';
}

export const DEFAULT_CONTRACTOR_REMINDER_POLICY:
  ContractorReminderPolicy = {
    daysBefore: 1,
    sendingTime: '09:00',
    timezone: 'Asia/Kolkata',
  };

export function isValidContractorReminderPolicy(
  daysBefore: unknown,
  sendingTime: unknown,
): boolean {
  return (
    typeof daysBefore === 'number' &&
    Number.isInteger(daysBefore) &&
    daysBefore >= 0 &&
    daysBefore <= 30 &&
    typeof sendingTime === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(sendingTime)
  );
}

export function readContractorReminderPolicy(
  configuration: Record<string, unknown> | null,
): ContractorReminderPolicy {
  const raw =
    configuration?.contractorReminderPolicy;

  if (
    !raw ||
    typeof raw !== 'object' ||
    Array.isArray(raw)
  ) {
    return {
      ...DEFAULT_CONTRACTOR_REMINDER_POLICY,
    };
  }

  const policy =
    raw as Record<string, unknown>;

  if (
    !isValidContractorReminderPolicy(
      policy.daysBefore,
      policy.sendingTime,
    )
  ) {
    throw new Error(
      'Invalid stored contractor reminder policy',
    );
  }

  return {
    daysBefore: policy.daysBefore as number,
    sendingTime: policy.sendingTime as string,
    timezone: 'Asia/Kolkata',
  };
}

export function calculateContractorReminderWindow(
  scheduledDate: string,
  policy: ContractorReminderPolicy,
): {
  reminderScheduledFor: Date;
  scheduledDateExpiresAt: Date;
} {
  if (
    !isValidContractorReminderPolicy(
      policy.daysBefore,
      policy.sendingTime,
    )
  ) {
    throw new Error(
      'Invalid contractor reminder policy',
    );
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      scheduledDate,
    )
  ) {
    throw new Error(
      'Invalid scheduled work date',
    );
  }

  const calendarDate = new Date(
    `${scheduledDate}T00:00:00.000Z`,
  );

  if (
    !Number.isFinite(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !==
      scheduledDate
  ) {
    throw new Error(
      'Invalid scheduled calendar date',
    );
  }

  const reminderDate =
    new Date(calendarDate.getTime());

  reminderDate.setUTCDate(
    reminderDate.getUTCDate() -
      policy.daysBefore,
  );

  const reminderDateText =
    reminderDate.toISOString().slice(0, 10);

  const reminderScheduledFor = new Date(
    `${reminderDateText}T${policy.sendingTime}:00+05:30`,
  );

  const expiryDate =
    new Date(calendarDate.getTime());

  expiryDate.setUTCDate(
    expiryDate.getUTCDate() + 1,
  );

  const expiryDateText =
    expiryDate.toISOString().slice(0, 10);

  const scheduledDateExpiresAt = new Date(
    `${expiryDateText}T00:00:00+05:30`,
  );

  return {
    reminderScheduledFor,
    scheduledDateExpiresAt,
  };
}
