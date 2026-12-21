import {
  Injectable,
  Logger,
} from '@nestjs/common';

import {
  DataSource,
  EntityManager,
} from 'typeorm';

import { WhatsappService } from './whatsapp.service';

import {
  WhatsappMessage,
  WhatsappMessageStatus,
  WhatsappMessageDirection,
  WhatsappRecipientType,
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

@Injectable()
export class ContractorAssignmentWhatsappResponseService {
  private readonly logger = new Logger(
    ContractorAssignmentWhatsappResponseService.name,
  );

  private readonly automationKey =
    'CONTRACTOR_ASSIGNMENT_CONFIRMATION';

  private readonly referenceType =
    'CONTRACTOR_WHATSAPP_CONFIRMATION';

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
  ) {}

  private normalizePhone(value: unknown): string {
    return this.whatsappService
      .checkAutomationRolloutRecipient(
        String(value || ''),
      ).recipientPhone;
  }

  private parseTimestamp(value: unknown): Date | null {
    const seconds = Number(value);

    if (
      !Number.isSafeInteger(seconds) ||
      seconds <= 0
    ) {
      return null;
    }

    const date = new Date(seconds * 1000);

    if (
      !Number.isFinite(date.getTime()) ||
      date.getTime() > Date.now() + 300000
    ) {
      return null;
    }

    return date;
  }

  private normalizeWorkItems(value: unknown): string {
    return JSON.stringify(
      Array.isArray(value)
        ? value.map(String).sort()
        : [],
    );
  }

  private async getValidConfirmation(
    manager: EntityManager,
    confirmationId: number,
    senderPhone: string,
  ): Promise<ProjectContractorWhatsappConfirmation | null> {
    const repository = manager.getRepository(
      ProjectContractorWhatsappConfirmation,
    );

    const initial = await repository.findOne({
      where: { id: confirmationId },
    });

    if (!initial) {
      return null;
    }

    // Lock assignment first, then confirmation.
    const assignment = await manager
      .getRepository(ProjectContractorAssignment)
      .findOne({
        where: { id: initial.assignmentId },
        lock: { mode: 'pessimistic_write' },
      });

    if (!assignment) {
      return null;
    }

    const confirmation = await repository.findOne({
      where: { id: confirmationId },
      lock: { mode: 'pessimistic_write' },
    });

    if (
      !confirmation ||
      !confirmation.isCurrent ||
      confirmation.recipientPhone !== senderPhone ||
      confirmation.requestStatus !==
        ContractorWhatsappRequestStatus.SENT ||
      !confirmation.requestMessageId ||
      !confirmation.requestedAt
    ) {
      return null;
    }

    if (
      assignment.status ===
        ProjectContractorWorkStatus.COMPLETED ||
      assignment.status ===
        ProjectContractorWorkStatus.REASSIGNED ||
      assignment.contractorId !== confirmation.contractorId ||
      assignment.projectId !== confirmation.projectId
    ) {
      return null;
    }

    const contractor = await manager
      .getRepository(ProjectContractor)
      .findOne({
        where: {
          linkedUserId: confirmation.contractorId,
          isActive: true,
        },
      });

    if (
      !contractor ||
      this.normalizePhone(contractor.phone) !== senderPhone
    ) {
      return null;
    }

    const assignmentPhone =
      this.normalizePhone(assignment.contractorPhone);

    if (
      assignmentPhone &&
      assignmentPhone !== senderPhone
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
      this.normalizeWorkItems(snapshot.assignedWorkItems) !==
        this.normalizeWorkItems(assignment.assignedWorkItems)
    ) {
      return null;
    }

    return confirmation;
  }

  async handleIncomingMessage(message: any): Promise<boolean> {
    const messageId = String(message?.id || '').trim();

    const senderPhone =
      this.normalizePhone(message?.from);

    const contextId =
      String(message?.context?.id || '').trim();

    const respondedAt =
      this.parseTimestamp(message?.timestamp);

    if (
      !messageId ||
      !contextId ||
      !respondedAt ||
      !/^91[6-9]\d{9}$/.test(senderPhone)
    ) {
      return false;
    }

    const payload = String(
      message?.button?.payload ||
      message?.interactive?.button_reply?.id ||
      '',
    ).trim();

    const match =
      /^(PCA_ACCEPT|PCA_REJECT):([1-9]\d*)$/.exec(
        payload,
      );

    if (match) {
      const confirmationId = Number(match[2]);

      if (!Number.isSafeInteger(confirmationId)) {
        return false;
      }

      return this.handleButtonResponse({
        confirmationId,
        senderPhone,
        contextId,
        messageId,
        respondedAt,
        accepted: match[1] === 'PCA_ACCEPT',
      });
    }

    if (message?.type === 'text') {
      const reason = String(
        message?.text?.body || '',
      ).trim();

      if (!reason || reason.length > 5000) {
        return false;
      }

      return this.handleRejectionReason({
        senderPhone,
        contextId,
        messageId,
        respondedAt,
        reason,
      });
    }

    return false;
  }

  private async handleButtonResponse(input: {
    confirmationId: number;
    senderPhone: string;
    contextId: string;
    messageId: string;
    respondedAt: Date;
    accepted: boolean;
  }): Promise<boolean> {
    const result = await this.dataSource.transaction(
      async (manager) => {
        const confirmation =
          await this.getValidConfirmation(
            manager,
            input.confirmationId,
            input.senderPhone,
          );

        if (
          !confirmation ||
          confirmation.requestMessageId !== input.contextId ||
          input.respondedAt.getTime() <
            Math.floor(
              confirmation.requestedAt!.getTime() / 1000,
            ) * 1000
        ) {
          return null;
        }

        // Permit recovery of the rejection prompt when
        // the same NO webhook is delivered again.
        if (
          !input.accepted &&
          confirmation.responseMessageId === input.messageId &&
          confirmation.responseStatus ===
            ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING
        ) {
          return {
            confirmation,
            needsReason: true,
          };
        }

        if (
          confirmation.responseStatus !==
            ContractorWhatsappResponseStatus.PENDING
        ) {
          return null;
        }

        const repository = manager.getRepository(
          ProjectContractorWhatsappConfirmation,
        );

        confirmation.responseStatus = input.accepted
          ? ContractorWhatsappResponseStatus.ACCEPTED
          : ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING;

        confirmation.responseMessageId =
          input.messageId;

        confirmation.respondedAt =
          input.respondedAt;

        confirmation.reminderStatus = input.accepted
          ? ContractorWhatsappRequestStatus.PENDING
          : ContractorWhatsappRequestStatus.SKIPPED;

        confirmation.reminderScheduledFor = null;

        const saved =
          await repository.save(confirmation);

        return {
          confirmation: saved,
          needsReason: !input.accepted,
        };
      },
    );

    if (!result) {
      return false;
    }

    if (result.needsReason) {
      await this.sendRejectionReasonPrompt(
        result.confirmation.id,
      );
    }

    return true;
  }

  private async sendRejectionReasonPrompt(
    confirmationId: number,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(
      ProjectContractorWhatsappConfirmation,
    );

    const messageRepository =
      this.dataSource.getRepository(WhatsappMessage);

    const initial = await repository.findOne({
      where: { id: confirmationId },
    });

    if (!initial?.recipientPhone) {
      return;
    }

    const confirmation = await this.dataSource.transaction(
      async (manager) =>
        this.getValidConfirmation(
          manager,
          confirmationId,
          initial.recipientPhone!,
        ),
    );

    if (
      !confirmation ||
      confirmation.responseStatus !==
        ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING ||
      confirmation.reasonRequestMessageId
    ) {
      return;
    }

    const deduplicationKey = [
      this.automationKey,
      this.referenceType,
      String(confirmationId),
      'rejection-reason-prompt',
    ].join(':');

    const recoverPrompt = async (): Promise<boolean> => {
      const log = await messageRepository.findOne({
        where: { deduplicationKey },
      });

      if (!log) {
        return false;
      }

      if (
        log.direction === WhatsappMessageDirection.OUTBOUND &&
        log.automationKey === this.automationKey &&
        log.referenceType === this.referenceType &&
        String(log.referenceId) === String(confirmationId) &&
        log.recipientPhone === confirmation.recipientPhone &&
        log.metaMessageId &&
        log.sentAt &&
        [
          WhatsappMessageStatus.SENT,
          WhatsappMessageStatus.DELIVERED,
          WhatsappMessageStatus.READ,
        ].includes(log.status)
      ) {
        await repository.update(
          {
            id: confirmationId,
            isCurrent: true,
            responseStatus:
              ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
          },
          {
            reasonRequestMessageId: log.metaMessageId,
            reasonRequestedAt: log.sentAt,
            reasonErrorMessage: null,
          },
        );
      } else {
        await repository.update(
          {
            id: confirmationId,
            isCurrent: true,
            responseStatus:
              ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
          },
          {
            reasonErrorMessage:
              log.errorMessage ||
              `REJECTION_PROMPT_LOG_${log.status}`,
          },
        );
      }

      // Existing log prevents another send attempt.
      return true;
    };

    try {
      if (await recoverPrompt()) {
        return;
      }

      const automation =
        await this.whatsappService.getAutomation(
          this.automationKey,
        );

      const rollout =
        this.whatsappService.checkAutomationRolloutRecipient(
          confirmation.recipientPhone!,
        );

      if (
        !automation?.isEnabled ||
        !rollout.globalAutomationsEnabled ||
        !rollout.recipientAllowed ||
        rollout.sendMode !== 'PRODUCTION'
      ) {
        await repository.update(confirmationId, {
          reasonErrorMessage:
            'REJECTION_PROMPT_AUTOMATION_UNAVAILABLE',
        });

        return;
      }

      // Free-text messages require an open WhatsApp
      // customer service window.
      if (
        !confirmation.respondedAt ||
        Date.now() -
          confirmation.respondedAt.getTime() >=
          24 * 60 * 60 * 1000
      ) {
        await repository.update(confirmationId, {
          reasonErrorMessage:
            'REJECTION_PROMPT_WINDOW_EXPIRED',
        });

        return;
      }

      const message = [
        `नमस्कार ${confirmation.recipientName || 'कॉन्ट्रैक्टर'},`,
        '',
        `प्रोजेक्ट ID: ${confirmation.projectId}`,
        `कार्य ID: ${confirmation.assignmentId}`,
        '',
        'आपने सौंपे गए कार्य को स्वीकार नहीं करने का विकल्प चुना है।',
        '',
        'कृपया इसी संदेश पर Reply करके कार्य स्वीकार नहीं करने का स्पष्ट कारण लिखें।',
        '',
        'कारण देना अनिवार्य है।',
        '',
        'धन्यवाद,',
        'आदित्य सोलर्स',
      ].join('\n');

      await this.whatsappService.sendTextMessage(
        confirmation.recipientPhone!,
        message,
        {
          recipientType: WhatsappRecipientType.STAFF,
          recipientName:
            confirmation.recipientName || undefined,
          automationKey: this.automationKey,
          referenceType: this.referenceType,
          referenceId: confirmationId,
          deduplicationKey,
        },
      );

      if (!(await recoverPrompt())) {
        await repository.update(confirmationId, {
          reasonErrorMessage:
            'REJECTION_PROMPT_LOG_NOT_FOUND',
        });
      }
    } catch (error: unknown) {
      if (await recoverPrompt()) {
        return;
      }

      await repository.update(confirmationId, {
        reasonErrorMessage:
          error instanceof Error
            ? error.message
            : String(error),
      });

      this.logger.error(
        `Contractor rejection prompt failed: ${confirmationId}`,
      );
    }
  }

  private async handleRejectionReason(input: {
    senderPhone: string;
    contextId: string;
    messageId: string;
    respondedAt: Date;
    reason: string;
  }): Promise<boolean> {
    return this.dataSource.transaction(
      async (manager) => {
        const repository = manager.getRepository(
          ProjectContractorWhatsappConfirmation,
        );

        const initial = await repository.findOne({
          where: {
            reasonRequestMessageId: input.contextId,
            recipientPhone: input.senderPhone,
            isCurrent: true,
          },
        });

        if (!initial) {
          return false;
        }

        const confirmation =
          await this.getValidConfirmation(
            manager,
            initial.id,
            input.senderPhone,
          );

        if (
          !confirmation ||
          confirmation.responseStatus !==
            ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING ||
          confirmation.reasonRequestMessageId !== input.contextId ||
          !confirmation.reasonRequestedAt ||
          input.respondedAt.getTime() <
            Math.floor(
              confirmation.reasonRequestedAt.getTime() / 1000,
            ) * 1000
        ) {
          return false;
        }

        confirmation.responseStatus =
          ContractorWhatsappResponseStatus.REJECTED;

        confirmation.rejectionReason =
          input.reason;

        confirmation.reasonMessageId =
          input.messageId;

        confirmation.reasonReceivedAt =
          input.respondedAt;

        confirmation.reminderStatus =
          ContractorWhatsappRequestStatus.SKIPPED;

        confirmation.reminderScheduledFor = null;

        confirmation.reasonErrorMessage = null;

        await repository.save(confirmation);

        return true;
      },
    );
  }
}
