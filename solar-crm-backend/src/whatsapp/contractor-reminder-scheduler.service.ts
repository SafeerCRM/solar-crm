import {
  Injectable,
  Logger,
} from '@nestjs/common';

import { Cron } from '@nestjs/schedule';

import { DataSource } from 'typeorm';

import { WhatsappService } from './whatsapp.service';

import {
  WhatsappMessage,
  WhatsappMessageStatus,
  WhatsappMessageDirection,
} from './whatsapp-message.entity';

import {
  ProjectContractorWhatsappConfirmation,
  ContractorWhatsappResponseStatus,
  ContractorWhatsappRequestStatus,
} from './project-contractor-whatsapp-confirmation.entity';

import {
  ProjectContractorAssignment,
  ProjectContractorWorkStatus,
} from '../project/project-contractor-assignment.entity';

import {
  ProjectContractor,
} from '../project/project-contractor.entity';

import { Project } from '../project/project.entity';

import {
  CONTRACTOR_REMINDER_AUTOMATION_KEY,
  readContractorReminderPolicy,
  calculateContractorReminderWindow,
} from './contractor-reminder-policy';

@Injectable()
export class ContractorReminderSchedulerService {
  private readonly logger = new Logger(
    ContractorReminderSchedulerService.name,
  );

  private readonly referenceType =
    'CONTRACTOR_WHATSAPP_CONFIRMATION';

  private isRunning = false;

  private reminderCursor = 0;

  private readonly reminderBatchSize = 100;


  private cleanText(
    value: unknown,
    fallback = 'उपलब्ध नहीं',
    maxLength = 250,
  ): string {
    const text = String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim();

    return Array.from(text || fallback)
      .slice(0, maxLength)
      .join('');
  }

  private normalizeWorkItems(
    value: unknown,
  ): string {
    return JSON.stringify(
      Array.isArray(value)
        ? value.map(String).sort()
        : [],
    );
  }

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
  ) {}

  @Cron('* * * * *', {
    name: 'contractor-whatsapp-reminder-scheduler',
    timeZone: 'Asia/Kolkata',
  })
  async processScheduledReminders() {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      await this.recoverInterruptedReminders();

      const automation =
        await this.whatsappService.getAutomation(
          CONTRACTOR_REMINDER_AUTOMATION_KEY,
        );

      if (!automation?.isEnabled) {
        return;
      }

      const policy =
        readContractorReminderPolicy(
          automation.configuration,
        );

      const repository =
        this.dataSource.getRepository(
          ProjectContractorWhatsappConfirmation,
        );

      const buildCandidateQuery = () =>
        repository
          .createQueryBuilder('confirmation')
          .select('confirmation.id')
          .where('confirmation."isCurrent" = true')
          .andWhere(
            'confirmation."responseStatus" = :responseStatus',
            {
              responseStatus:
                ContractorWhatsappResponseStatus.ACCEPTED,
            },
          )
          .andWhere(
            'confirmation."reminderStatus" = :reminderStatus',
            {
              reminderStatus:
                ContractorWhatsappRequestStatus.PENDING,
            },
          )
          .orderBy('confirmation.id', 'ASC');

      const candidates =
        await buildCandidateQuery()
          .andWhere(
            'confirmation.id > :cursor',
            {
              cursor: this.reminderCursor,
            },
          )
          .take(this.reminderBatchSize)
          .getMany();

      if (
        candidates.length < this.reminderBatchSize &&
        this.reminderCursor > 0
      ) {
        const wrapped =
          await buildCandidateQuery()
            .andWhere(
              'confirmation.id <= :cursor',
              {
                cursor: this.reminderCursor,
              },
            )
            .take(
              this.reminderBatchSize -
                candidates.length,
            )
            .getMany();

        candidates.push(...wrapped);
      }

      this.reminderCursor = candidates.length
        ? candidates[candidates.length - 1].id
        : 0;

      for (const candidate of candidates) {
        try {
          await this.processReminder(
            candidate.id,
            policy,
          );
        } catch (error: unknown) {
          this.logger.error(
            `Contractor reminder ${candidate.id}: ${
              error instanceof Error
                ? error.message
                : String(error)
            }`,
          );
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Contractor reminder scheduler: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    } finally {
      this.isRunning = false;
    }
  }

  private getDeduplicationKey(
    confirmationId: number,
  ): string {
    return [
      CONTRACTOR_REMINDER_AUTOMATION_KEY,
      this.referenceType,
      String(confirmationId),
      'scheduled-work-reminder',
    ].join(':');
  }

  private async processReminder(
    confirmationId: number,
    policy: ReturnType<
      typeof readContractorReminderPolicy
    >,
  ) {
    const prepared =
      await this.dataSource.transaction(
        async (manager) => {
          const repository =
            manager.getRepository(
              ProjectContractorWhatsappConfirmation,
            );

          const initial =
            await repository.findOne({
              where: {
                id: confirmationId,
              },
            });

          if (!initial) {
            return null;
          }

          const assignment =
            await manager
              .getRepository(
                ProjectContractorAssignment,
              )
              .findOne({
                where: {
                  id: initial.assignmentId,
                },
                lock: {
                  mode: 'pessimistic_write',
                },
              });

          const confirmation =
            await repository.findOne({
              where: {
                id: confirmationId,
              },
              lock: {
                mode: 'pessimistic_write',
              },
            });

          if (
            !confirmation ||
            !confirmation.isCurrent ||
            confirmation.responseStatus !==
              ContractorWhatsappResponseStatus.ACCEPTED ||
            confirmation.requestStatus !==
              ContractorWhatsappRequestStatus.SENT ||
            confirmation.reminderStatus !==
              ContractorWhatsappRequestStatus.PENDING ||
            !confirmation.respondedAt
          ) {
            return null;
          }

          if (
            !assignment ||
            assignment.status ===
              ProjectContractorWorkStatus.COMPLETED ||
            assignment.status ===
              ProjectContractorWorkStatus.REASSIGNED ||
            assignment.contractorId !==
              confirmation.contractorId ||
            assignment.projectId !==
              confirmation.projectId
          ) {
            await repository.update(
              confirmation.id,
              {
                reminderStatus:
                  ContractorWhatsappRequestStatus.SKIPPED,
                reminderErrorMessage:
                  'ASSIGNMENT_NO_LONGER_ELIGIBLE',
              },
            );

            return null;
          }

          const dateRow = await manager
            .getRepository(
              ProjectContractorAssignment,
            )
            .createQueryBuilder('assignment')
            .select(
              `TO_CHAR(
                assignment."scheduledDate",
                'YYYY-MM-DD'
              )`,
              'scheduledDate',
            )
            .where(
              'assignment.id = :id',
              { id: assignment.id },
            )
            .getRawOne<{
              scheduledDate: string | null;
            }>();

          const scheduledDate =
            dateRow?.scheduledDate;

          if (!scheduledDate) {
            if (confirmation.reminderScheduledFor) {
              await repository.update(
                confirmation.id,
                {
                  reminderScheduledFor: null,
                },
              );
            }

            return null;
          }

          const window =
            calculateContractorReminderWindow(
              scheduledDate,
              policy,
            );

          const now = new Date();

          if (
            now.getTime() >=
              window.scheduledDateExpiresAt.getTime()
          ) {
            await repository.update(
              confirmation.id,
              {
                reminderStatus:
                  ContractorWhatsappRequestStatus.SKIPPED,
                reminderScheduledFor:
                  window.reminderScheduledFor,
                reminderErrorMessage:
                  'SCHEDULED_WORK_DATE_EXPIRED',
              },
            );

            return null;
          }

          if (
            confirmation.reminderScheduledFor
              ?.getTime() !==
            window.reminderScheduledFor.getTime()
          ) {
            await repository.update(
              confirmation.id,
              {
                reminderScheduledFor:
                  window.reminderScheduledFor,
              },
            );
          }

          if (
            assignment.status !==
              ProjectContractorWorkStatus.ASSIGNED ||
            now.getTime() <
              window.reminderScheduledFor.getTime()
          ) {
            return null;
          }

          const contractor =
            await manager
              .getRepository(ProjectContractor)
              .findOne({
                where: {
                  linkedUserId: confirmation.contractorId,
                  isActive: true,
                },
              });

          if (!contractor) {
            return null;
          }

          const rollout =
            this.whatsappService
              .checkAutomationRolloutRecipient(
                contractor.phone,
              );

          if (
            !/^91[6-9]\d{9}$/.test(
              rollout.recipientPhone,
            ) ||
            rollout.recipientPhone !==
              confirmation.recipientPhone
          ) {
            return null;
          }

          if (
            !rollout.recipientAllowed ||
            !rollout.globalAutomationsEnabled ||
            rollout.sendMode !== 'PRODUCTION'
          ) {
            return null;
          }

          const assignmentPhone =
            this.whatsappService
              .checkAutomationRolloutRecipient(
                assignment.contractorPhone || '',
              ).recipientPhone;

          if (
            assignmentPhone &&
            assignmentPhone !==
              rollout.recipientPhone
          ) {
            return null;
          }

          const snapshot =
            confirmation.assignmentSnapshot || {};

          if (
            Number(snapshot.contractorId) !==
              assignment.contractorId ||
            String(snapshot.workScope || '') !==
              String(assignment.workScope || '') ||
            this.normalizeWorkItems(
              snapshot.assignedWorkItems,
            ) !==
            this.normalizeWorkItems(
              assignment.assignedWorkItems,
            )
          ) {
            return null;
          }

          const project =
            await manager
              .getRepository(Project)
              .findOne({
                where: {
                  id: confirmation.projectId,
                },
              });

          if (!project) {
            return null;
          }

          await repository.update(
            confirmation.id,
            {
              reminderStatus:
                ContractorWhatsappRequestStatus.PROCESSING,
              reminderScheduledFor:
                window.reminderScheduledFor,
              reminderErrorMessage: null,
            },
          );

          return {
            confirmation,
            assignment,
            project,
            scheduledDate,
          };
        },
      );

    if (!prepared) {
      return;
    }

    const {
      confirmation,
      assignment,
      project,
      scheduledDate,
    } = prepared;

    const repository =
      this.dataSource.getRepository(
        ProjectContractorWhatsappConfirmation,
      );

    const deduplicationKey =
      this.getDeduplicationKey(
        confirmation.id,
      );

    try {
      const existingLog =
        await this.dataSource
          .getRepository(WhatsappMessage)
          .findOne({
            where: {
              deduplicationKey,
            },
          });

      if (existingLog) {
        await this.reconcileReminder(
          confirmation.id,
        );

        return;
      }

      // Recheck the current assignment immediately
      // before sending.
      const current =
        await repository.findOne({
          where: {
            id: confirmation.id,
            isCurrent: true,
            responseStatus:
              ContractorWhatsappResponseStatus.ACCEPTED,
            reminderStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
        });

      const latestAssignment =
        await this.dataSource
          .getRepository(
            ProjectContractorAssignment,
          )
          .findOne({
            where: {
              id: assignment.id,
            },
          });

      const latestContractor =
        await this.dataSource
          .getRepository(ProjectContractor)
          .findOne({
            where: {
              linkedUserId: confirmation.contractorId,
              isActive: true,
            },
          });

      const latestAutomation =
        await this.whatsappService.getAutomation(
          CONTRACTOR_REMINDER_AUTOMATION_KEY,
        );

      const latestDateRow =
        await this.dataSource
          .getRepository(
            ProjectContractorAssignment,
          )
          .createQueryBuilder('assignment')
          .select(
            `TO_CHAR(
              assignment."scheduledDate",
              'YYYY-MM-DD'
            )`,
            'scheduledDate',
          )
          .where(
            'assignment.id = :id',
            { id: assignment.id },
          )
          .getRawOne<{
            scheduledDate: string | null;
          }>();

      const latestPhone =
        this.whatsappService
          .checkAutomationRolloutRecipient(
            latestContractor?.phone || '',
          );

      const latestAssignmentPhone =
        this.whatsappService
          .checkAutomationRolloutRecipient(
            latestAssignment?.contractorPhone || '',
          ).recipientPhone;

      const latestPolicy = latestAutomation
        ? readContractorReminderPolicy(
            latestAutomation.configuration,
          )
        : null;

      if (
        !current ||
        !latestAssignment ||
        latestAssignment.status !==
          ProjectContractorWorkStatus.ASSIGNED ||
        latestAssignment.contractorId !==
          confirmation.contractorId ||
        latestAssignment.projectId !==
          confirmation.projectId ||
        latestAssignment.workScope !==
          assignment.workScope ||
        this.normalizeWorkItems(
          latestAssignment.assignedWorkItems,
        ) !==
        this.normalizeWorkItems(
          assignment.assignedWorkItems,
        ) ||
        !latestContractor ||
        latestPhone.recipientPhone !==
          confirmation.recipientPhone ||
        (
          latestAssignmentPhone &&
          latestAssignmentPhone !==
            latestPhone.recipientPhone
        ) ||
        !latestPhone.recipientAllowed ||
        !latestPhone.globalAutomationsEnabled ||
        latestPhone.sendMode !== 'PRODUCTION' ||
        latestDateRow?.scheduledDate !==
          scheduledDate ||
        !latestAutomation?.isEnabled ||
        !latestPolicy ||
        latestPolicy.daysBefore !==
          policy.daysBefore ||
        latestPolicy.sendingTime !==
          policy.sendingTime
      ) {
        await repository.update(
          {
            id: confirmation.id,
            isCurrent: true,
            reminderStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
          {
            reminderStatus:
              ContractorWhatsappRequestStatus.PENDING,
            reminderErrorMessage:
              'PRE_SEND_VALIDATION_CHANGED',
          },
        );

        return;
      }

      const finalWindow =
        calculateContractorReminderWindow(
          scheduledDate,
          latestPolicy,
        );

      if (
        Date.now() >=
          finalWindow.scheduledDateExpiresAt.getTime()
      ) {
        await repository.update(
          {
            id: confirmation.id,
            isCurrent: true,
            reminderStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
          {
            reminderStatus:
              ContractorWhatsappRequestStatus.SKIPPED,
            reminderErrorMessage:
              'SCHEDULED_WORK_DATE_EXPIRED',
          },
        );

        return;
      }

      const formattedDate =
        new Intl.DateTimeFormat('hi-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'long',
          year: 'numeric',
        }).format(
          new Date(
            `${scheduledDate}T12:00:00+05:30`,
          ),
        );

      const workItems =
        Array.isArray(
          latestAssignment.assignedWorkItems,
        )
          ? latestAssignment.assignedWorkItems
          : [];

      const bodyParameters = [
        this.cleanText(
          latestContractor.contractorName,
          'कॉन्ट्रैक्टर',
          100,
        ),
        String(project.id),
        this.cleanText(
          project.customerName,
          'ग्राहक',
          100,
        ),
        this.cleanText(
          project.customerPhone,
          'उपलब्ध नहीं',
          30,
        ),
        this.cleanText(
          project.address ||
          project.gpsAddress ||
          project.city,
          'उपलब्ध नहीं',
          250,
        ),
        this.cleanText(
          workItems.join(', ') ||
          latestAssignment.workScope,
          'निर्धारित कार्य',
          180,
        ),
        formattedDate,
      ].map((text) => ({
        type: 'text',
        text,
      }));

      const result =
        await this.whatsappService.executeAutomation({
          automationKey:
            CONTRACTOR_REMINDER_AUTOMATION_KEY,
          recipientPhone:
            confirmation.recipientPhone!,
          recipientName:
            confirmation.recipientName,
          referenceType:
            this.referenceType,
          referenceId:
            confirmation.id,
          occurrenceKey:
            'scheduled-work-reminder',
          components: [
            {
              type: 'body',
              parameters: bodyParameters,
            },
          ],
        });

      const reconciled =
        await this.reconcileReminder(
          confirmation.id,
        );

      if (!reconciled) {
        await repository.update(
          {
            id: confirmation.id,
            isCurrent: true,
            reminderStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
          {
            reminderStatus:
              ContractorWhatsappRequestStatus.FAILED,
            reminderErrorMessage:
              'reason' in result
                ? String(result.reason)
                : 'REMINDER_LOG_NOT_CONFIRMED',
          },
        );
      }
    } catch (error: unknown) {
      const reconciled =
        await this.reconcileReminder(
          confirmation.id,
        );

      if (!reconciled) {
        await repository.update(
          {
            id: confirmation.id,
            isCurrent: true,
            reminderStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
          {
            reminderStatus:
              ContractorWhatsappRequestStatus.FAILED,
            reminderErrorMessage:
              error instanceof Error
                ? error.message
                : String(error),
          },
        );
      }
    }
  }

  private async reconcileReminder(
    confirmationId: number,
  ): Promise<boolean> {
    const repository =
      this.dataSource.getRepository(
        ProjectContractorWhatsappConfirmation,
      );

    const confirmation =
      await repository.findOne({
        where: {
          id: confirmationId,
        },
      });

    if (!confirmation) {
      return false;
    }

    const log =
      await this.dataSource
        .getRepository(WhatsappMessage)
        .findOne({
          where: {
            deduplicationKey:
              this.getDeduplicationKey(
                confirmationId,
              ),
          },
        });

    if (!log) {
      return false;
    }

    if (
      log.direction !==
        WhatsappMessageDirection.OUTBOUND ||
      log.automationKey !==
        CONTRACTOR_REMINDER_AUTOMATION_KEY ||
      log.referenceType !==
        this.referenceType ||
      String(log.referenceId) !==
        String(confirmationId) ||
      log.recipientPhone !==
        confirmation.recipientPhone
    ) {
      await repository.update(
        confirmationId,
        {
          reminderStatus:
            ContractorWhatsappRequestStatus.FAILED,
          reminderErrorMessage:
            'REMINDER_LOG_MISMATCH',
        },
      );

      return true;
    }

    if (
      log.metaMessageId &&
      log.sentAt &&
      [
        WhatsappMessageStatus.SENT,
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ].includes(log.status)
    ) {
      await repository.update(
        confirmationId,
        {
          reminderStatus:
            ContractorWhatsappRequestStatus.SENT,
          reminderMessageId:
            log.metaMessageId,
          reminderSentAt:
            log.sentAt,
          reminderErrorMessage: null,
        },
      );

      return true;
    }

    if (
      log.status ===
        WhatsappMessageStatus.FAILED
    ) {
      await repository.update(
        confirmationId,
        {
          reminderStatus:
            ContractorWhatsappRequestStatus.FAILED,
          reminderErrorMessage:
            log.errorMessage ||
            'REMINDER_WHATSAPP_SEND_FAILED',
        },
      );

      return true;
    }

    // Never automatically resend an ambiguous message.
    // Move stale processing records to manual review.
    if (
      confirmation.reminderStatus ===
        ContractorWhatsappRequestStatus.PROCESSING &&
      Date.now() -
        new Date(
          confirmation.updatedAt,
        ).getTime() >= 10 * 60 * 1000
    ) {
      await repository.update(
        {
          id: confirmationId,
          reminderStatus:
            ContractorWhatsappRequestStatus.PROCESSING,
        },
        {
          reminderStatus:
            ContractorWhatsappRequestStatus.FAILED,
          reminderErrorMessage:
            'AMBIGUOUS_REMINDER_SEND_REQUIRES_REVIEW',
        },
      );
    }

    return true;
  }

  private async recoverInterruptedReminders() {
    const repository =
      this.dataSource.getRepository(
        ProjectContractorWhatsappConfirmation,
      );

    const interrupted =
      await repository
        .createQueryBuilder('confirmation')
        .where(
          'confirmation."reminderStatus" = :status',
          {
            status:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
        )
        .andWhere(
          `confirmation."updatedAt" <
            NOW() - INTERVAL '10 minutes'`,
        )
        .orderBy('confirmation.id', 'ASC')
        .take(100)
        .getMany();

    for (const confirmation of interrupted) {
      try {
        const reconciled =
          await this.reconcileReminder(
            confirmation.id,
          );

        if (!reconciled) {
          await repository.update(
            {
              id: confirmation.id,
              reminderStatus:
                ContractorWhatsappRequestStatus.PROCESSING,
            },
            {
              reminderStatus:
                ContractorWhatsappRequestStatus.FAILED,
              reminderErrorMessage:
                'INTERRUPTED_REMINDER_REQUIRES_REVIEW',
            },
          );
        }
      } catch (error: unknown) {
        this.logger.error(
          `Reminder recovery ${confirmation.id}: ${
            error instanceof Error
              ? error.message
              : String(error)
          }`,
        );
      }
    }
  }
}
