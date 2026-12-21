import {
  Injectable,
  Logger,
} from '@nestjs/common';
import { DataSource } from 'typeorm';

import { WhatsappService } from './whatsapp.service';

import {
  WhatsappMessage,
  WhatsappMessageStatus,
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

import { ProjectContractor } from '../project/project-contractor.entity';
import { Project } from '../project/project.entity';

@Injectable()
export class ContractorAssignmentWhatsappService {
  private readonly logger = new Logger(
    ContractorAssignmentWhatsappService.name,
  );

  private readonly automationKey =
    'CONTRACTOR_ASSIGNMENT_CONFIRMATION';

  private readonly referenceType =
    'CONTRACTOR_WHATSAPP_CONFIRMATION';

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
  ) {}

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

  private formatDate(value: Date | string): string {
    return new Intl.DateTimeFormat('hi-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date(value));
  }

  private formatDateTime(value: Date | string): string {
    return new Intl.DateTimeFormat('hi-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(value));
  }

  private isInactiveAssignment(
    assignment: ProjectContractorAssignment,
  ): boolean {
    return [
      ProjectContractorWorkStatus.COMPLETED,
      ProjectContractorWorkStatus.REASSIGNED,
    ].includes(assignment.status);
  }

  async invalidateAssignment(assignmentId: number) {
    try {
      await this.dataSource
        .getRepository(ProjectContractorWhatsappConfirmation)
        .createQueryBuilder()
        .update(ProjectContractorWhatsappConfirmation)
        .set({
          isCurrent: false,
          supersededAt: new Date(),
          reminderStatus: () =>
            `CASE
              WHEN "reminderStatus" = 'SENT'
              THEN "reminderStatus"
              ELSE 'SKIPPED'
            END`,
        })
        .where('"assignmentId" = :assignmentId', {
          assignmentId,
        })
        .andWhere('"isCurrent" = true')
        .execute();

      return true;
    } catch (error: unknown) {
      this.logger.error(
        `Contractor confirmation invalidation ${assignmentId}: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );

      return false;
    }
  }

  async handleAssignmentModification(
    assignmentId: number,
    requiresFreshConfirmation: boolean,
  ) {
    try {
      const assignment = await this.dataSource
        .getRepository(ProjectContractorAssignment)
        .findOne({
          where: { id: assignmentId },
        });

      if (!assignment) {
        return;
      }

      if (this.isInactiveAssignment(assignment)) {
        await this.invalidateAssignment(assignmentId);
        return;
      }

      const repository = this.dataSource.getRepository(
        ProjectContractorWhatsappConfirmation,
      );

      const current = await repository.findOne({
        where: {
          assignmentId,
          isCurrent: true,
        },
      });

      // Do not automatically notify historical assignments
      // that never had a WhatsApp confirmation.
      if (!current) {
        return;
      }

      if (requiresFreshConfirmation) {
        const invalidated =
          await this.invalidateAssignment(assignmentId);

        if (invalidated) {
          await this.notifyAssignment(assignmentId);
        }

        return;
      }

      // Reactivate only expired reminders for accepted
      // assignments when no outbound reminder was attempted.
      if (
        current.responseStatus ===
          ContractorWhatsappResponseStatus.ACCEPTED &&
        current.reminderStatus ===
          ContractorWhatsappRequestStatus.SKIPPED &&
        current.reminderErrorMessage ===
          'SCHEDULED_WORK_DATE_EXPIRED' &&
        !current.reminderMessageId &&
        !current.reminderSentAt &&
        assignment.scheduledDate
      ) {
        const expiredReminderDeduplicationKey = [
          'CONTRACTOR_SCHEDULED_WORK_REMINDER',
          'CONTRACTOR_WHATSAPP_CONFIRMATION',
          String(current.id),
          'scheduled-work-reminder',
        ].join(':');

        await this.dataSource.transaction(
          async (manager) => {
            const latestAssignment =
              await manager
                .getRepository(ProjectContractorAssignment)
                .findOne({
                  where: { id: assignmentId },
                  lock: { mode: 'pessimistic_write' },
                });

            if (
              !latestAssignment ||
              this.isInactiveAssignment(latestAssignment) ||
              !latestAssignment.scheduledDate
            ) {
              return;
            }

            const confirmationRepository =
              manager.getRepository(
                ProjectContractorWhatsappConfirmation,
              );

            const latestConfirmation =
              await confirmationRepository.findOne({
                where: {
                  id: current.id,
                  isCurrent: true,
                },
                lock: { mode: 'pessimistic_write' },
              });

            if (
              !latestConfirmation ||
              latestConfirmation.responseStatus !==
                ContractorWhatsappResponseStatus.ACCEPTED ||
              latestConfirmation.reminderStatus !==
                ContractorWhatsappRequestStatus.SKIPPED ||
              latestConfirmation.reminderErrorMessage !==
                'SCHEDULED_WORK_DATE_EXPIRED' ||
              latestConfirmation.reminderMessageId ||
              latestConfirmation.reminderSentAt ||
              latestConfirmation.contractorId !==
                latestAssignment.contractorId ||
              latestConfirmation.projectId !==
                latestAssignment.projectId
            ) {
              return;
            }

            const dateRow = await manager
              .getRepository(ProjectContractorAssignment)
              .createQueryBuilder('assignment')
              .select(
                `TO_CHAR(assignment."scheduledDate", 'YYYY-MM-DD')`,
                'scheduledDate',
              )
              .where('assignment.id = :id', {
                id: assignmentId,
              })
              .getRawOne();

            const scheduledDate =
              dateRow?.scheduledDate;

            if (
              typeof scheduledDate !== 'string' ||
              !/^\d{4}-\d{2}-\d{2}$/.test(scheduledDate)
            ) {
              return;
            }

            const indiaDateParts =
              new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Kolkata',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).formatToParts(new Date());

            const getDatePart = (type: string) =>
              indiaDateParts.find(
                (part) => part.type === type,
              )?.value || '';

            const todayInIndia = [
              getDatePart('year'),
              getDatePart('month'),
              getDatePart('day'),
            ].join('-');

            if (scheduledDate < todayInIndia) {
              return;
            }

            const existingReminder =
              await manager
                .getRepository(WhatsappMessage)
                .findOne({
                  where: {
                    deduplicationKey:
                      expiredReminderDeduplicationKey,
                  },
                });

            // Any existing outbound log prevents automatic
            // reactivation, including failed or uncertain sends.
            if (existingReminder) {
              return;
            }

            await confirmationRepository.update(
              latestConfirmation.id,
              {
                reminderStatus:
                  ContractorWhatsappRequestStatus.PENDING,
                reminderScheduledFor: null,
                reminderErrorMessage: null,
              },
            );
          },
        );
      }

      // The reminder scheduler will calculate the new due
      // time from the latest scheduled work date.
      // Previously sent reminders remain preserved.
      await repository
        .createQueryBuilder()
        .update(ProjectContractorWhatsappConfirmation)
        .set({
          reminderScheduledFor: null,
        })
        .where('"id" = :id', {
          id: current.id,
        })
        .andWhere('"isCurrent" = true')
        .andWhere('"reminderStatus" = :pending', {
          pending: ContractorWhatsappRequestStatus.PENDING,
        })
        .execute();
    } catch (error: unknown) {
      this.logger.error(
        `Contractor assignment modification ${assignmentId}: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    }
  }

  async notifyAssignment(assignmentId: number) {
    try {
      return await this.prepareAndSendAssignment(
        assignmentId,
      );
    } catch (error: unknown) {
      this.logger.error(
        `Contractor assignment ${assignmentId}: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );

      return {
        sent: false,
        reason: 'CONTRACTOR_NOTIFICATION_FAILED',
      };
    }
  }

  private async prepareAndSendAssignment(
    assignmentId: number,
  ) {
    if (
      !Number.isSafeInteger(assignmentId) ||
      assignmentId <= 0
    ) {
      return {
        sent: false,
        reason: 'INVALID_ASSIGNMENT_ID',
      };
    }

    const automation =
      await this.whatsappService.getAutomation(
        this.automationKey,
      );

    if (!automation?.isEnabled) {
      return {
        sent: false,
        reason: 'AUTOMATION_DISABLED',
      };
    }

    const prepared = await this.dataSource.transaction(
      async (manager) => {
        const assignment = await manager
          .getRepository(ProjectContractorAssignment)
          .findOne({
            where: { id: assignmentId },
            lock: { mode: 'pessimistic_write' },
          });

        if (
          !assignment ||
          this.isInactiveAssignment(assignment)
        ) {
          return null;
        }

        const contractor = await manager
          .getRepository(ProjectContractor)
          .findOne({
            where: {
              linkedUserId: assignment.contractorId,
              isActive: true,
            },
          });

        if (!contractor) {
          return null;
        }

        const rollout =
          this.whatsappService
            .checkAutomationRolloutRecipient(
              String(contractor.phone || ''),
            );

        if (
          !/^91[6-9]\d{9}$/.test(
            rollout.recipientPhone,
          ) ||
          !rollout.recipientAllowed ||
          !rollout.globalAutomationsEnabled ||
          rollout.sendMode !== 'PRODUCTION'
        ) {
          return null;
        }

        const assignmentPhone =
          this.whatsappService
            .checkAutomationRolloutRecipient(
              String(assignment.contractorPhone || ''),
            ).recipientPhone;

        if (
          assignmentPhone &&
          assignmentPhone !== rollout.recipientPhone
        ) {
          this.logger.warn(
            `Contractor phone mismatch for assignment ${assignmentId}`,
          );

          return null;
        }

        const project = await manager
          .getRepository(Project)
          .findOne({
            where: { id: assignment.projectId },
          });

        if (!project) {
          return null;
        }

        const repository = manager.getRepository(
          ProjectContractorWhatsappConfirmation,
        );

        const existing = await repository.findOne({
          where: {
            assignmentId,
            isCurrent: true,
          },
        });

        // Existing confirmation must not be resent.
        // Edit/version handling will be added separately.
        if (existing) {
          return null;
        }

        const latest = await repository.findOne({
          where: { assignmentId },
          order: {
            confirmationVersion: 'DESC',
          },
        });

        const workItems = Array.isArray(
          assignment.assignedWorkItems,
        )
          ? assignment.assignedWorkItems
          : [];

        const confirmation = repository.create({
          assignmentId,
          projectId: assignment.projectId,
          contractorId: assignment.contractorId,
          confirmationVersion:
            (latest?.confirmationVersion || 0) + 1,
          isCurrent: true,
          recipientPhone: rollout.recipientPhone,
          recipientName: this.cleanText(
            contractor.contractorName,
            'कॉन्ट्रैक्टर',
            100,
          ),
          assignmentSnapshot: {
            contractorId: assignment.contractorId,
            workScope: assignment.workScope,
            assignedWorkItems: workItems,
            scheduledDate:
              assignment.scheduledDate || null,
          },
          responseStatus:
            ContractorWhatsappResponseStatus.PENDING,
          requestStatus:
            ContractorWhatsappRequestStatus.PROCESSING,
          reminderStatus:
            ContractorWhatsappRequestStatus.PENDING,
          assignedAt: assignment.createdAt,
        });

        const saved =
          await repository.save(confirmation);

        return {
          confirmation: saved,
          project,
          assignment,
          workItems,
        };
      },
    );

    if (!prepared) {
      return {
        sent: false,
        reason: 'ASSIGNMENT_NOT_ELIGIBLE',
      };
    }

    const {
      confirmation,
      project,
      assignment,
      workItems,
    } = prepared;

    const repository = this.dataSource.getRepository(
      ProjectContractorWhatsappConfirmation,
    );

    const deduplicationKey = [
      this.automationKey,
      this.referenceType,
      String(confirmation.id),
      'assignment-confirmation',
    ].join(':');

    try {
      const latestAssignment =
        await this.dataSource
          .getRepository(ProjectContractorAssignment)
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

      const latestConfirmation =
        await repository.findOne({
          where: {
            id: confirmation.id,
            isCurrent: true,
            responseStatus:
              ContractorWhatsappResponseStatus.PENDING,
            requestStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
        });

      const latestAutomation =
        await this.whatsappService.getAutomation(
          this.automationKey,
        );

      const rollout =
        this.whatsappService
          .checkAutomationRolloutRecipient(
            latestContractor?.phone || '',
          );

      const latestAssignmentPhone =
        this.whatsappService
          .checkAutomationRolloutRecipient(
            latestAssignment?.contractorPhone || '',
          ).recipientPhone;

      const normalizeWorkItems = (
        value: unknown,
      ) =>
        JSON.stringify(
          Array.isArray(value)
            ? value.map(String).sort()
            : [],
        );

      if (
        !latestAssignment ||
        !latestContractor ||
        !latestConfirmation ||
        !latestAutomation?.isEnabled ||
        this.isInactiveAssignment(latestAssignment) ||
        latestAssignment.contractorId !==
          confirmation.contractorId ||
        latestAssignment.projectId !==
          confirmation.projectId ||
        latestAssignment.workScope !==
          assignment.workScope ||
        normalizeWorkItems(
          latestAssignment.assignedWorkItems,
        ) !== normalizeWorkItems(
          assignment.assignedWorkItems,
        ) ||
        rollout.recipientPhone !==
          confirmation.recipientPhone ||
        (
          latestAssignmentPhone &&
          latestAssignmentPhone !==
            confirmation.recipientPhone
        ) ||
        !rollout.recipientAllowed ||
        !rollout.globalAutomationsEnabled ||
        rollout.sendMode !== 'PRODUCTION'
      ) {
        await repository.update(
          {
            id: confirmation.id,
            isCurrent: true,
            requestStatus:
              ContractorWhatsappRequestStatus.PROCESSING,
          },
          {
            requestStatus:
              ContractorWhatsappRequestStatus.SKIPPED,
            errorMessage:
              'ASSIGNMENT_PRE_SEND_VALIDATION_CHANGED',
          },
        );

        return {
          sent: false,
          confirmationId: confirmation.id,
          reason:
            'ASSIGNMENT_PRE_SEND_VALIDATION_CHANGED',
        };
      }

      const values = [
        confirmation.recipientName || 'कॉन्ट्रैक्टर',
        String(project.id),
        this.cleanText(project.customerName, 'नाम उपलब्ध नहीं', 100),
        this.cleanText(project.customerPhone, 'नंबर उपलब्ध नहीं', 30),
        this.cleanText(
          project.address ||
          project.gpsAddress ||
          project.city,
          'पता उपलब्ध नहीं',
          250,
        ),
        this.cleanText(
          workItems.length
            ? workItems.join(', ')
            : assignment.workScope,
          'कार्य विवरण उपलब्ध नहीं',
          180,
        ),
        this.formatDateTime(confirmation.assignedAt),
        latestAssignment.scheduledDate
          ? this.formatDate(
              latestAssignment.scheduledDate,
            )
          : 'अभी निर्धारित नहीं',
      ];

      const result =
        await this.whatsappService.executeAutomation({
          automationKey: this.automationKey,
          recipientPhone: confirmation.recipientPhone!,
          recipientName: confirmation.recipientName,
          referenceType: this.referenceType,
          referenceId: confirmation.id,
          occurrenceKey: 'assignment-confirmation',
          components: [
            {
              type: 'body',
              parameters: values.map((text) => ({
                type: 'text',
                text,
              })),
            },
            {
              type: 'button',
              sub_type: 'quick_reply',
              index: '0',
              parameters: [
                {
                  type: 'payload',
                  payload:
                    `PCA_ACCEPT:${confirmation.id}`,
                },
              ],
            },
            {
              type: 'button',
              sub_type: 'quick_reply',
              index: '1',
              parameters: [
                {
                  type: 'payload',
                  payload:
                    `PCA_REJECT:${confirmation.id}`,
                },
              ],
            },
          ],
        });

      const message = await this.dataSource
        .getRepository(WhatsappMessage)
        .findOne({
          where: { deduplicationKey },
        });

      if (
        message?.metaMessageId &&
        [
          WhatsappMessageStatus.SENT,
          WhatsappMessageStatus.DELIVERED,
          WhatsappMessageStatus.READ,
        ].includes(message.status)
      ) {
        await repository.update(confirmation.id, {
          requestStatus:
            ContractorWhatsappRequestStatus.SENT,
          requestMessageId: message.metaMessageId,
          requestedAt: message.sentAt || new Date(),
          errorMessage: null,
        });

        return {
          sent: true,
          confirmationId: confirmation.id,
          whatsappMessageId: message.metaMessageId,
        };
      }

      await repository.update(confirmation.id, {
        requestStatus:
          message?.status === WhatsappMessageStatus.FAILED
            ? ContractorWhatsappRequestStatus.FAILED
            : ContractorWhatsappRequestStatus.SKIPPED,
        errorMessage:
          message?.errorMessage ||
          ('reason' in result
            ? String(result.reason)
            : 'WHATSAPP_MESSAGE_ID_UNAVAILABLE'),
      });

      return {
        sent: false,
        confirmationId: confirmation.id,
        reason: 'ASSIGNMENT_MESSAGE_NOT_CONFIRMED',
      };
    } catch (error: unknown) {
      await repository.update(confirmation.id, {
        requestStatus:
          ContractorWhatsappRequestStatus.FAILED,
        errorMessage:
          error instanceof Error
            ? error.message
            : String(error),
      });

      throw error;
    }
  }
}
