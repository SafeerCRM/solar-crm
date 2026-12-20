import {
  Injectable,
  Logger,
} from '@nestjs/common';

import { Cron } from '@nestjs/schedule';

import { DataSource } from 'typeorm';

import { WhatsappService } from './whatsapp.service';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
  WhatsappMessageType,
} from './whatsapp-message.entity';

import {
  ProjectContractorWhatsappConfirmation,
  ContractorWhatsappResponseStatus,
  ContractorWhatsappRequestStatus,
} from './project-contractor-whatsapp-confirmation.entity';

import {
  ContractorAssignmentWhatsappResponseService,
} from './contractor-assignment-whatsapp-response.service';

@Injectable()
export class ContractorWhatsappRecoveryService {
  private readonly logger = new Logger(
    ContractorWhatsappRecoveryService.name,
  );

  private readonly automationKey =
    'CONTRACTOR_ASSIGNMENT_CONFIRMATION';

  private readonly referenceType =
    'CONTRACTOR_WHATSAPP_CONFIRMATION';

  private isRunning = false;

  private cursor = 0;

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
    private readonly responseService:
      ContractorAssignmentWhatsappResponseService,
  ) {}

  @Cron('* * * * *', {
    name: 'contractor-whatsapp-recovery',
    timeZone: 'Asia/Kolkata',
  })
  async recoverPendingConfirmations() {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const repository =
        this.dataSource.getRepository(
          ProjectContractorWhatsappConfirmation,
        );

      const buildQuery = () =>
        repository
          .createQueryBuilder('c')
          .where('c."isCurrent" = true')
          .andWhere(
            'c."responseStatus" IN (:...statuses)',
            {
              statuses: [
                ContractorWhatsappResponseStatus.PENDING,
                ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
              ],
            },
          )
          .orderBy('c.id', 'ASC');

      const batch = await buildQuery()
        .andWhere('c.id > :cursor', {
          cursor: this.cursor,
        })
        .take(100)
        .getMany();

      if (
        batch.length < 100 &&
        this.cursor > 0
      ) {
        const wrapped = await buildQuery()
          .andWhere('c.id <= :cursor', {
            cursor: this.cursor,
          })
          .take(100 - batch.length)
          .getMany();

        batch.push(...wrapped);
      }

      this.cursor = batch.length
        ? batch[batch.length - 1].id
        : 0;

      for (const confirmation of batch) {
        try {
          await this.recoverNotification(
            confirmation.id,
          );

          await this.recoverIncomingResponses(
            confirmation.id,
          );

          await this.recoverRejectionPrompt(
            confirmation.id,
          );

          await this.recoverIncomingResponses(
            confirmation.id,
          );
        } catch (error: unknown) {
          this.logger.error(
            `Contractor recovery ${confirmation.id}: ${
              error instanceof Error
                ? error.message
                : String(error)
            }`,
          );
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Contractor WhatsApp recovery: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    } finally {
      this.isRunning = false;
    }
  }

  private async findOutboundLog(
    confirmation:
      ProjectContractorWhatsappConfirmation,
    occurrenceKey:
      | 'assignment-confirmation'
      | 'rejection-reason-prompt',
  ) {
    const deduplicationKey = [
      this.automationKey,
      this.referenceType,
      String(confirmation.id),
      occurrenceKey,
    ].join(':');

    const log = await this.dataSource
      .getRepository(WhatsappMessage)
      .findOne({
        where: { deduplicationKey },
      });

    if (!log) {
      return null;
    }

    const expectedType =
      occurrenceKey === 'assignment-confirmation'
        ? WhatsappMessageType.TEMPLATE
        : WhatsappMessageType.TEXT;

    if (
      log.direction !==
        WhatsappMessageDirection.OUTBOUND ||
      log.messageType !== expectedType ||
      log.automationKey !== this.automationKey ||
      log.referenceType !== this.referenceType ||
      String(log.referenceId) !==
        String(confirmation.id) ||
      log.recipientPhone !==
        confirmation.recipientPhone
    ) {
      this.logger.warn(
        `Contractor recovery log mismatch: ${confirmation.id}`,
      );

      return null;
    }

    return log;
  }

  private isConfirmedSend(
    log: WhatsappMessage,
    minimumDate: Date,
  ): boolean {
    if (
      !log.metaMessageId ||
      !log.sentAt ||
      ![
        WhatsappMessageStatus.SENT,
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ].includes(log.status)
    ) {
      return false;
    }

    const sentAt =
      new Date(log.sentAt).getTime();

    const minimum =
      new Date(minimumDate).getTime();

    return (
      Number.isFinite(sentAt) &&
      Number.isFinite(minimum) &&
      sentAt >=
        Math.floor(minimum / 1000) * 1000 &&
      sentAt <= Date.now() + 60000
    );
  }

  async recoverNotification(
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
          isCurrent: true,
        },
      });

    if (
      !confirmation ||
      confirmation.responseStatus !==
        ContractorWhatsappResponseStatus.PENDING
    ) {
      return false;
    }

    if (
      confirmation.requestStatus ===
        ContractorWhatsappRequestStatus.SENT &&
      confirmation.requestMessageId &&
      confirmation.requestedAt
    ) {
      return false;
    }

    const log = await this.findOutboundLog(
      confirmation,
      'assignment-confirmation',
    );

    if (
      log &&
      this.isConfirmedSend(
        log,
        confirmation.assignedAt,
      )
    ) {
      const result = await repository
        .createQueryBuilder()
        .update(
          ProjectContractorWhatsappConfirmation,
        )
        .set({
          requestStatus:
            ContractorWhatsappRequestStatus.SENT,
          requestMessageId:
            log.metaMessageId,
          requestedAt: log.sentAt,
          errorMessage: null,
        })
        .where('"id" = :id', {
          id: confirmationId,
        })
        .andWhere('"isCurrent" = true')
        .andWhere(
          '"responseStatus" = :pending',
          {
            pending:
              ContractorWhatsappResponseStatus.PENDING,
          },
        )
        .andWhere(
          `(
            "requestMessageId" IS NULL
            OR "requestMessageId" = :messageId
          )`,
          {
            messageId: log.metaMessageId,
          },
        )
        .execute();

      return Boolean(result.affected);
    }

    if (
      confirmation.requestStatus ===
        ContractorWhatsappRequestStatus.PROCESSING &&
      Date.now() -
        new Date(
          confirmation.updatedAt,
        ).getTime() >= 10 * 60 * 1000
    ) {
      await repository.update(
        {
          id: confirmationId,
          isCurrent: true,
          responseStatus:
            ContractorWhatsappResponseStatus.PENDING,
          requestStatus:
            ContractorWhatsappRequestStatus.PROCESSING,
        },
        {
          requestStatus:
            ContractorWhatsappRequestStatus.FAILED,
          errorMessage:
            log?.errorMessage ||
            'INTERRUPTED_ASSIGNMENT_SEND_REQUIRES_REVIEW',
        },
      );
    }

    return false;
  }

  async recoverRejectionPrompt(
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
          isCurrent: true,
          responseStatus:
            ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
        },
      });

    if (
      !confirmation ||
      !confirmation.respondedAt ||
      confirmation.reasonRequestMessageId
    ) {
      return false;
    }

    const log = await this.findOutboundLog(
      confirmation,
      'rejection-reason-prompt',
    );

    if (
      !log ||
      !this.isConfirmedSend(
        log,
        confirmation.respondedAt,
      )
    ) {
      return false;
    }

    const result = await repository
      .createQueryBuilder()
      .update(
        ProjectContractorWhatsappConfirmation,
      )
      .set({
        reasonRequestMessageId:
          log.metaMessageId,
        reasonRequestedAt:
          log.sentAt,
        reasonErrorMessage: null,
      })
      .where('"id" = :id', {
        id: confirmationId,
      })
      .andWhere('"isCurrent" = true')
      .andWhere(
        '"responseStatus" = :pending',
        {
          pending:
            ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
        },
      )
      .andWhere(
        '"reasonRequestMessageId" IS NULL',
      )
      .execute();

    return Boolean(result.affected);
  }

  async recoverIncomingResponses(
    confirmationId: number,
  ) {
    const repository =
      this.dataSource.getRepository(
        ProjectContractorWhatsappConfirmation,
      );

    const confirmation =
      await repository.findOne({
        where: {
          id: confirmationId,
          isCurrent: true,
        },
      });

    if (
      !confirmation ||
      !confirmation.recipientPhone ||
      !confirmation.requestMessageId ||
      confirmation.requestStatus !==
        ContractorWhatsappRequestStatus.SENT ||
      ![
        ContractorWhatsappResponseStatus.PENDING,
        ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
      ].includes(confirmation.responseStatus)
    ) {
      return;
    }

    const contextIds = [
      confirmation.requestMessageId,
      confirmation.reasonRequestMessageId,
    ].filter(
      (value): value is string =>
        Boolean(value),
    );

    const messages = await this.dataSource
      .getRepository(WhatsappMessage)
      .createQueryBuilder('wm')
      .where(
        'wm.direction = :direction',
        {
          direction:
            WhatsappMessageDirection.INBOUND,
        },
      )
      .andWhere(
        'wm.status = :status',
        {
          status:
            WhatsappMessageStatus.RECEIVED,
        },
      )
      .andWhere(
        'wm."recipientPhone" = :phone',
        {
          phone:
            confirmation.recipientPhone,
        },
      )
      .andWhere(
        `wm."metaPayload"->'context'->>'id'
          IN (:...contextIds)`,
        { contextIds },
      )
      .andWhere(
        'wm."metaMessageId" IS NOT NULL',
      )
      .andWhere(
        'wm."createdAt" >= :assignedAt',
        {
          assignedAt:
            confirmation.assignedAt,
        },
      )
      .orderBy('wm.id', 'ASC')
      .take(100)
      .getMany();

    const candidates = messages
      .map((log) => ({
        log,
        payload: log.metaPayload as
          Record<string, any> | null,
      }))
      .filter(({ log, payload }) => {
        if (!payload) {
          return false;
        }

        const phone =
          this.whatsappService
            .checkAutomationRolloutRecipient(
              String(payload.from || ''),
            ).recipientPhone;

        const timestamp =
          Number(payload.timestamp);

        return (
          phone === confirmation.recipientPhone &&
          String(payload.id || '') ===
            log.metaMessageId &&
          Number.isSafeInteger(timestamp) &&
          timestamp > 0
        );
      })
      .sort(
        (a, b) =>
          Number(a.payload!.timestamp) -
            Number(b.payload!.timestamp) ||
          a.log.id - b.log.id,
      );

    const processed = new Set<string>();

    for (const candidate of candidates) {
      const messageId =
        String(candidate.log.metaMessageId);

      if (processed.has(messageId)) {
        continue;
      }

      processed.add(messageId);

      const current =
        await repository.findOne({
          where: {
            id: confirmationId,
            isCurrent: true,
          },
        });

      if (
        !current ||
        ![
          ContractorWhatsappResponseStatus.PENDING,
          ContractorWhatsappResponseStatus.REJECTION_REASON_PENDING,
        ].includes(current.responseStatus)
      ) {
        break;
      }

      if (
        current.reasonMessageId === messageId ||
        (
          current.responseMessageId === messageId &&
          current.reasonRequestMessageId
        )
      ) {
        continue;
      }

      await this.responseService
        .handleIncomingMessage(
          candidate.payload,
        );
    }
  }
}
