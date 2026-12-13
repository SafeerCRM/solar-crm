import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  PenaltyRule,
  PenaltyCalculationType,
} from '../staff/penalty-rule.entity';

@Injectable()
export class MeetingAccountabilitySettingsService {
  constructor(
    @InjectRepository(MeetingAccountabilitySettings)
    private readonly settingsRepository:
      Repository<MeetingAccountabilitySettings>,
  ) {}

  private readonly settingsId = 1;

  async getSettings(): Promise<MeetingAccountabilitySettings> {
    const existing = await this.settingsRepository.findOne({
      where: { id: this.settingsId },
    });

    if (existing) {
      return existing;
    }

    // Explicitly insert the singleton ID because TypeORM
    // omits generated increment columns from INSERT values.
    await this.settingsRepository.query(
      `
        INSERT INTO public.meeting_accountability_settings (id)
        VALUES ($1)
        ON CONFLICT (id) DO NOTHING
      `,
      [this.settingsId],
    );

    return this.settingsRepository.findOneOrFail({
      where: { id: this.settingsId },
    });
  }

  async updateSettings(
    body: Record<string, any>,
    user: any,
  ) {
    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (!roles.includes('OWNER')) {
      throw new ForbiddenException(
        'Only Owner can update meeting accountability settings',
      );
    }

    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body)
    ) {
      throw new BadRequestException(
        'Invalid settings payload',
      );
    }

    await this.getSettings();

    return this.settingsRepository.manager.transaction(
      async (tx) => {
        const repo = tx.getRepository(
          MeetingAccountabilitySettings,
        );

        const settings = await repo.findOneOrFail({
          where: { id: this.settingsId },
          lock: { mode: 'pessimistic_write' },
        });

        const booleanFields = [
          'isEnabled',
          'autoAssignmentEnabled',
          'whatsappResponseEnabled',
          'responseTimeoutPenaltyEnabled',
          'invalidRejectionPenaltyEnabled',
          'inactivityPenaltyEnabled',
          'payrollIntegrationEnabled',
          'performanceRatingEnabled',
          'notificationFailureEscalationEnabled',
        ] as const;

        for (const field of booleanFields) {
          if (body[field] !== undefined) {
            if (typeof body[field] !== 'boolean') {
              throw new BadRequestException(
                `${field} must be boolean`,
              );
            }

            settings[field] = body[field];
          }
        }

        const timeFields = [
          'workingStartTime',
          'workingEndTime',
          'activityDeadlineTime',
        ] as const;

        for (const field of timeFields) {
          if (body[field] !== undefined) {
            const value = String(body[field]).trim();

            if (
              !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)
            ) {
              throw new BadRequestException(
                `${field} must be in HH:mm format`,
              );
            }

            settings[field] = value;
          }
        }

        if (
          settings.workingStartTime >=
          settings.workingEndTime
        ) {
          throw new BadRequestException(
            'Working end time must be after working start time',
          );
        }

        if (body.workingDays !== undefined) {
          if (
            !Array.isArray(body.workingDays) ||
            body.workingDays.length === 0 ||
            body.workingDays.some(
              (day: any) =>
                !Number.isInteger(day) ||
                day < 0 ||
                day > 6,
            )
          ) {
            throw new BadRequestException(
              'Working days must contain valid day numbers from 0 to 6',
            );
          }

          settings.workingDays = [
            ...new Set<number>(body.workingDays),
          ].sort((a, b) => a - b);
        }

        const integerFields = [
  'responseDeadlineMinutes',
  'notificationFailureEscalationMinutes',
  'monthlyMeetingTarget',
  'monthlyOrderTarget',
] as const;

        for (const field of integerFields) {
          if (body[field] !== undefined) {
            const value = this.parseNumber(
              body[field],
              field,
            );

            const isDurationField =
  field === 'responseDeadlineMinutes' ||
  field === 'notificationFailureEscalationMinutes';

const minimum =
  isDurationField ? 1 : 0;

const maximum =
  isDurationField
    ? 10080
    : 2147483647;

if (
  !Number.isSafeInteger(value) ||
  value < minimum ||
  value > maximum
) {
              throw new BadRequestException(
                `Invalid value for ${field}`,
              );
            }

            settings[field] = value;
          }
        }

        const amountFields = [
          'responseTimeoutPenaltyAmount',
          'invalidRejectionPenaltyAmount',
          'inactivityPenaltyAmount',
        ] as const;

        for (const field of amountFields) {
          if (body[field] !== undefined) {
            const value = this.parseNumber(
              body[field],
              field,
            );

            if (
              value < 0 ||
              value > 9999999999.99
            ) {
              throw new BadRequestException(
                `Invalid penalty amount for ${field}`,
              );
            }

            settings[field] = value.toFixed(2);
          }
        }

        const percentageFields = [
          'meetingWeight',
          'orderWeight',
          'orderPaymentThresholdPercentage',
        ] as const;

        for (const field of percentageFields) {
          if (body[field] !== undefined) {
            const value = this.parseNumber(
              body[field],
              field,
            );

            if (value < 0 || value > 100) {
              throw new BadRequestException(
                `${field} must be between 0 and 100`,
              );
            }

            settings[field] = value.toFixed(2);
          }
        }

        const totalWeight =
          Math.round(
            Number(settings.meetingWeight) * 100,
          ) +
          Math.round(
            Number(settings.orderWeight) * 100,
          );

        if (totalWeight !== 10000) {
          throw new BadRequestException(
            'Meeting and order weights must total 100%',
          );
        }

        const allowedOptions = {
          meetingCalculationMode: [
            'COMPLETED_VS_ASSIGNED',
            'COMPLETED_VS_MONTHLY_TARGET',
          ],

          orderCalculationMode: [
            'ORDERS_VS_COMPLETED_MEETINGS',
            'ORDERS_VS_ASSIGNED_MEETINGS',
            'ORDERS_VS_MONTHLY_TARGET',
          ],

          orderQualificationMode: [
  'CREATED',
  'APPROVED',
  'PAYMENT_THRESHOLD',
  'INSTALLATION_COMPLETED',
  'GENERATION_STARTED',
  'PROJECT_COMPLETED',
  'FULL_PAYMENT_COMPLETED',
  'PROJECT_AND_PAYMENT_COMPLETED',
],

          ratingPeriod: [
            'CURRENT_MONTH',
            'PREVIOUS_MONTH',
            'ROLLING_30_DAYS',
            'ROLLING_90_DAYS',
            'CUSTOM',
          ],
        } as const;

        for (const field of Object.keys(
          allowedOptions,
        ) as Array<keyof typeof allowedOptions>) {
          if (body[field] !== undefined) {
            const value = String(body[field])
              .trim()
              .toUpperCase();

            const options: readonly string[] =
              allowedOptions[field];

            if (!options.includes(value)) {
              throw new BadRequestException(
                `Invalid option for ${field}`,
              );
            }

            settings[field] = value;
          }
        }

        if (body.timezone !== undefined) {
          const timezone = String(
            body.timezone,
          ).trim();

          if (!timezone || timezone.length > 50) {
            throw new BadRequestException(
              'Invalid timezone',
            );
          }

          try {
            new Intl.DateTimeFormat('en-IN', {
              timeZone: timezone,
            }).format(new Date());
          } catch {
            throw new BadRequestException(
              'Invalid timezone',
            );
          }

          settings.timezone = timezone;
        }

        if (settings.performanceRatingEnabled) {
          if (
            settings.meetingCalculationMode ===
              'COMPLETED_VS_MONTHLY_TARGET' &&
            settings.monthlyMeetingTarget <= 0
          ) {
            throw new BadRequestException(
              'Monthly meeting target must be greater than zero',
            );
          }

          if (
            settings.orderCalculationMode ===
              'ORDERS_VS_MONTHLY_TARGET' &&
            settings.monthlyOrderTarget <= 0
          ) {
            throw new BadRequestException(
              'Monthly order target must be greater than zero',
            );
          }

          if (
            settings.orderQualificationMode ===
              'PAYMENT_THRESHOLD' &&
            Number(
              settings.orderPaymentThresholdPercentage,
            ) <= 0
          ) {
            throw new BadRequestException(
              'Payment threshold must be greater than zero',
            );
          }
        }

        const penaltyRuleFields = [
  'responseTimeoutStaffPenaltyRuleId',
  'invalidRejectionStaffPenaltyRuleId',
  'inactivityStaffPenaltyRuleId',
] as const;

const penaltyRuleRepo =
  tx.getRepository(PenaltyRule);

for (const field of penaltyRuleFields) {
  if (
    !Object.prototype.hasOwnProperty.call(
      body,
      field,
    )
  ) {
    continue;
  }

  const rawValue = body[field];

  if (
    rawValue === null ||
    rawValue === ''
  ) {
    settings[field] = null;
    continue;
  }

  if (
    typeof rawValue !== 'number' &&
    typeof rawValue !== 'string'
  ) {
    throw new BadRequestException(
      `${field} must be a valid Staff penalty rule ID`,
    );
  }

  const ruleId = Number(rawValue);

  if (
    !Number.isSafeInteger(ruleId) ||
    ruleId <= 0 ||
    ruleId > 2147483647
  ) {
    throw new BadRequestException(
      `${field} must be a valid Staff penalty rule ID`,
    );
  }

  const rule =
    await penaltyRuleRepo.findOne({
      where: {
        id: ruleId,
        isActive: true,
        isHidden: false,
      },
    });

  if (!rule) {
    throw new BadRequestException(
      `Selected Staff penalty rule #${ruleId} is missing or inactive`,
    );
  }

  if (
    rule.calculationType !==
    PenaltyCalculationType.MANUAL
  ) {
    throw new BadRequestException(
      `Staff penalty rule "${rule.ruleName}" must use MANUAL calculation`,
    );
  }

  const applicableRoles =
    Array.isArray(rule.applicableRoles)
      ? rule.applicableRoles.map(
          (role) =>
            String(role)
              .trim()
              .toUpperCase(),
        )
      : [];

  if (
    applicableRoles.length > 0 &&
    !applicableRoles.includes(
      'MEETING_MANAGER',
    )
  ) {
    throw new BadRequestException(
      `Staff penalty rule "${rule.ruleName}" is not applicable to Meeting Managers`,
    );
  }

  settings[field] = rule.id;
}

        // Production activation remains blocked until
        // the complete workflow has been implemented.
        if (
          settings.isEnabled ||
          settings.autoAssignmentEnabled ||
          settings.whatsappResponseEnabled ||
          settings.responseTimeoutPenaltyEnabled ||
          settings.invalidRejectionPenaltyEnabled ||
          settings.inactivityPenaltyEnabled ||
          settings.payrollIntegrationEnabled ||
          settings.notificationFailureEscalationEnabled ||
          settings.performanceRatingEnabled
        ) {
          throw new BadRequestException(
            'Meeting accountability activation is not available yet',
          );
        }

        const userId = Number(
          user?.id ||
          user?.userId ||
          user?.sub,
        );

        settings.updatedBy =
          Number.isSafeInteger(userId) &&
          userId > 0
            ? userId
            : null;

        settings.updatedByName =
          String(
            user?.name ||
            user?.email ||
            '',
          ).slice(0, 255) || null;

        return repo.save(settings);
      },
    );
  }

  async getAvailableStaffPenaltyRules() {
  const rules = await this.settingsRepository
    .manager
    .getRepository(PenaltyRule)
    .find({
      where: {
        isActive: true,
        isHidden: false,
        calculationType:
          PenaltyCalculationType.MANUAL,
      },

      order: {
        ruleName: 'ASC',
        id: 'ASC',
      },
    });

  return rules
    .filter((rule) => {
      const roles =
        Array.isArray(rule.applicableRoles)
          ? rule.applicableRoles.map(
              (role) =>
                String(role)
                  .trim()
                  .toUpperCase(),
            )
          : [];

      return (
        roles.length === 0 ||
        roles.includes('MEETING_MANAGER')
      );
    })
    .map((rule) => ({
      id: rule.id,

      ruleName: rule.ruleName,

      description: rule.description,

      penaltyType: rule.penaltyType,

      calculationType:
        rule.calculationType,

      applicableRoles:
        rule.applicableRoles || [],

      department: rule.department,

      branchName: rule.branchName,

      requiresApproval:
        rule.requiresApproval,

      includeInPayroll:
        rule.includeInPayroll,
    }));
}

  private parseNumber(
    input: unknown,
    field: string,
  ): number {
    if (
      typeof input !== 'number' &&
      typeof input !== 'string'
    ) {
      throw new BadRequestException(
        `Invalid number for ${field}`,
      );
    }

    if (
      typeof input === 'string' &&
      input.trim() === ''
    ) {
      throw new BadRequestException(
        `Invalid number for ${field}`,
      );
    }

    const value = Number(input);

    if (!Number.isFinite(value)) {
      throw new BadRequestException(
        `Invalid number for ${field}`,
      );
    }

    return value;
  }
}