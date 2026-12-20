import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';

import { DataSource } from 'typeorm';

import {
  WhatsappAutomation,
} from './whatsapp-automation.entity';

import {
  CONTRACTOR_REMINDER_AUTOMATION_KEY,
  readContractorReminderPolicy,
  isValidContractorReminderPolicy,
} from './contractor-reminder-policy';

@Injectable()
export class ContractorReminderSettingsService {
  constructor(
    private readonly dataSource: DataSource,
  ) {}

  async getSettings() {
    const automation = await this.dataSource
      .getRepository(WhatsappAutomation)
      .findOne({
        where: {
          automationKey:
            CONTRACTOR_REMINDER_AUTOMATION_KEY,
        },
      });

    if (!automation) {
      throw new NotFoundException(
        'Contractor reminder automation not found',
      );
    }

    return {
      automationKey: automation.automationKey,
      isEnabled: automation.isEnabled,
      policy: readContractorReminderPolicy(
        automation.configuration,
      ),
      lastPolicyChange:
        automation.configuration
          ?.lastContractorReminderPolicyChange ||
        null,
      updatedAt: automation.updatedAt,
    };
  }

  async updateSettings(input: {
    daysBefore: number;
    sendingTime: string;
    changedBy: number;
  }) {
    if (
      !isValidContractorReminderPolicy(
        input.daysBefore,
        input.sendingTime,
      )
    ) {
      throw new BadRequestException(
        'daysBefore must be an integer from 0 to 30 and sendingTime must be HH:mm',
      );
    }

    if (
      !Number.isSafeInteger(input.changedBy) ||
      input.changedBy <= 0
    ) {
      throw new BadRequestException(
        'Valid OWNER ID is required',
      );
    }

    return this.dataSource.transaction(
      async (manager) => {
        const repository =
          manager.getRepository(
            WhatsappAutomation,
          );

        const automation =
          await repository.findOne({
            where: {
              automationKey:
                CONTRACTOR_REMINDER_AUTOMATION_KEY,
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!automation) {
          throw new NotFoundException(
            'Contractor reminder automation not found',
          );
        }

        const previousPolicy =
          readContractorReminderPolicy(
            automation.configuration,
          );

        const newPolicy = {
          daysBefore: input.daysBefore,
          sendingTime: input.sendingTime,
          timezone: 'Asia/Kolkata' as const,
        };

        if (
          previousPolicy.daysBefore ===
            newPolicy.daysBefore &&
          previousPolicy.sendingTime ===
            newPolicy.sendingTime
        ) {
          return {
            automationKey:
              automation.automationKey,
            isEnabled: automation.isEnabled,
            policy: previousPolicy,
            changed: false,
            updatedAt: automation.updatedAt,
          };
        }

        automation.configuration = {
          ...(automation.configuration || {}),

          contractorReminderPolicy:
            newPolicy,

          lastContractorReminderPolicyChange: {
            previousPolicy,
            newPolicy,
            changedBy: input.changedBy,
            changedAt: new Date().toISOString(),
          },
        };

        automation.triggerOffsetMinutes =
          newPolicy.daysBefore * 1440;

        const saved =
          await repository.save(automation);

        return {
          automationKey: saved.automationKey,
          isEnabled: saved.isEnabled,
          policy: newPolicy,
          changed: true,
          updatedAt: saved.updatedAt,
        };
      },
    );
  }
}
