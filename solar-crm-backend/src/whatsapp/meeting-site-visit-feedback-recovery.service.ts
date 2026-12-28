import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

import { WhatsappService } from './whatsapp.service';

import {
  MeetingSiteVisitFeedbackService,
} from './meeting-site-visit-feedback.service';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
  WhatsappMessageType,
  WhatsappRecipientType,
} from './whatsapp-message.entity';

import {
  MeetingSiteVisitFeedback,
  SiteVisitFeedbackStatus,
  SiteVisitFeedbackRequestStatus,
} from './meeting-site-visit-feedback.entity';

import {
  MeetingSiteVisitFeedbackResponseService,
} from './meeting-site-visit-feedback-response.service';

@Injectable()
export class MeetingSiteVisitFeedbackRecoveryService {
  private readonly logger = new Logger(
    MeetingSiteVisitFeedbackRecoveryService.name,
  );

  private readonly automationKey =
    'CUSTOMER_SITE_VISIT_FEEDBACK';

  private readonly referenceType =
    'MEETING_SITE_VISIT_FEEDBACK';

  private isRunning = false;
  private cursor = 0;

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,

    private readonly feedbackService:
      MeetingSiteVisitFeedbackService,
    private readonly responseService:
      MeetingSiteVisitFeedbackResponseService,
  ) {}

  @Cron('* * * * *', {
    name: 'meeting-site-visit-feedback-recovery',
    timeZone: 'Asia/Kolkata',
  })
  async recoverPendingFeedback(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const repository = this.dataSource.getRepository(
        MeetingSiteVisitFeedback,
      );

      const buildQuery = () =>
        repository
          .createQueryBuilder('f')
          .where(
            `((
              f."feedbackStatus" = :pending
              AND f."requestStatus" IN (:...requestStatuses)
            ) OR (
              f."feedbackStatus" = :reasonPending
            ))`,
            {
              pending: SiteVisitFeedbackStatus.PENDING,

              reasonPending:
                SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,

              requestStatuses: [
                SiteVisitFeedbackRequestStatus.PENDING,
                SiteVisitFeedbackRequestStatus.PROCESSING,
                SiteVisitFeedbackRequestStatus.SENT,
                SiteVisitFeedbackRequestStatus.FAILED,
              ],
            },
          )
          .orderBy('f.id', 'ASC');

      const batch = await buildQuery()
        .andWhere('f.id > :cursor', {
          cursor: this.cursor,
        })
        .take(100)
        .getMany();

      if (batch.length < 100 && this.cursor > 0) {
        const wrapped = await buildQuery()
          .andWhere('f.id <= :cursor', {
            cursor: this.cursor,
          })
          .take(100 - batch.length)
          .getMany();

        batch.push(...wrapped);
      }

      this.cursor = batch.length
        ? batch[batch.length - 1].id
        : 0;

      for (const feedback of batch) {
        try {
          if (
            feedback.requestStatus ===
              SiteVisitFeedbackRequestStatus.PENDING
          ) {
            await this.feedbackService
              .dispatchPendingFeedback(feedback.id);
          }

          await this.recoverRequest(feedback.id);

          await this.recoverIncoming(feedback.id);

          await this.recoverReasonPrompt(feedback.id);

          await this.recoverIncoming(feedback.id);
        } catch (error: unknown) {
          this.logger.error(
            `Site visit feedback recovery ${feedback.id}: ${
              error instanceof Error
                ? error.message
                : String(error)
            }`,
          );
        }
      }
    } catch (error: unknown) {
      this.logger.error(
        `Site visit feedback recovery failed: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    } finally {
      this.isRunning = false;
    }
  }

  private async recoverRequest(
    feedbackId: number,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(
      MeetingSiteVisitFeedback,
    );

    const feedback = await repository.findOne({
      where: { id: feedbackId },
    });

    if (
      !feedback ||
      feedback.feedbackStatus !==
        SiteVisitFeedbackStatus.PENDING ||
      (
        feedback.requestStatus ===
          SiteVisitFeedbackRequestStatus.SENT &&
        feedback.requestMessageId &&
        feedback.requestedAt
      )
    ) {
      return;
    }

    const deduplicationKey = [
      this.automationKey,
      this.referenceType,
      String(feedback.id),
      'site-visit-request',
    ].join(':');

    const log = await this.dataSource
      .getRepository(WhatsappMessage)
      .findOne({
        where: { deduplicationKey },
      });

    const validLog =
      log &&
      log.direction ===
        WhatsappMessageDirection.OUTBOUND &&
      log.messageType ===
        WhatsappMessageType.TEMPLATE &&
      log.recipientType ===
        WhatsappRecipientType.CUSTOMER &&
      log.automationKey === this.automationKey &&
      log.referenceType === this.referenceType &&
      String(log.referenceId) === String(feedback.id) &&
      log.recipientPhone === feedback.recipientPhone &&
      log.templateName ===
        'customer_site_visit_feedback_hi' &&
      log.templateLanguage === 'hi';

    if (
      validLog &&
      log.metaMessageId &&
      log.sentAt &&
      [
        WhatsappMessageStatus.SENT,
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ].includes(log.status) &&
      log.sentAt.getTime() >=
        Math.floor(
          feedback.completedAt.getTime() / 1000,
        ) * 1000 &&
      log.sentAt.getTime() <= Date.now() + 60000
    ) {
      await repository
        .createQueryBuilder()
        .update(MeetingSiteVisitFeedback)
        .set({
          requestStatus:
            SiteVisitFeedbackRequestStatus.SENT,

          requestMessageId: log.metaMessageId,
          requestedAt: log.sentAt,
          errorMessage: null,
        })
        .where('"id" = :id', {
          id: feedback.id,
        })
        .andWhere('"feedbackStatus" = :pending', {
          pending: SiteVisitFeedbackStatus.PENDING,
        })
        .andWhere(
          `(
            "requestMessageId" IS NULL
            OR "requestMessageId" = :messageId
          )`,
          { messageId: log.metaMessageId },
        )
        .execute();

      return;
    }

    // Never automatically resend an uncertain request.
    if (
      feedback.requestStatus ===
        SiteVisitFeedbackRequestStatus.PROCESSING &&
      Date.now() - feedback.updatedAt.getTime() >=
        10 * 60 * 1000
    ) {
      await repository.update(
        {
          id: feedback.id,
          feedbackStatus:
            SiteVisitFeedbackStatus.PENDING,
          requestStatus:
            SiteVisitFeedbackRequestStatus.PROCESSING,
        },
        {
          requestStatus:
            SiteVisitFeedbackRequestStatus.FAILED,

          errorMessage:
            (validLog ? log.errorMessage : null) ||
            'INTERRUPTED_SITE_VISIT_SEND_REQUIRES_REVIEW',
        },
      );
    }
  }

  private async recoverReasonPrompt(
    feedbackId: number,
  ): Promise<void> {
    const feedback = await this.dataSource
      .getRepository(MeetingSiteVisitFeedback)
      .findOne({
        where: { id: feedbackId },
      });

    if (
      !feedback ||
      feedback.feedbackStatus !==
        SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING ||
      feedback.reasonRequestMessageId ||
      !feedback.respondedAt
    ) {
      return;
    }

    // Existing outbound logs are reconciled by
    // sendReasonPrompt, rather than sent again.
    await this.responseService.sendReasonPrompt(
      feedback.id,
    );
  }

  private async recoverIncoming(
    feedbackId: number,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(
      MeetingSiteVisitFeedback,
    );

    const feedback = await repository.findOne({
      where: { id: feedbackId },
    });

    if (
      !feedback ||
      !feedback.recipientPhone ||
      feedback.requestStatus !==
        SiteVisitFeedbackRequestStatus.SENT ||
      !feedback.requestMessageId
    ) {
      return;
    }

    const awaitingButton =
      feedback.feedbackStatus ===
        SiteVisitFeedbackStatus.PENDING;

    const awaitingReason =
      feedback.feedbackStatus ===
        SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING;

    if (!awaitingButton && !awaitingReason) {
      return;
    }

    // Search only the context relevant to the current
    // feedback state, avoiding already processed buttons.
    const contextId = awaitingButton
      ? feedback.requestMessageId
      : feedback.reasonRequestMessageId;

    if (!contextId) {
      return;
    }

    const query = this.dataSource
      .getRepository(WhatsappMessage)
      .createQueryBuilder('wm')
      .where('wm.direction = :direction', {
        direction: WhatsappMessageDirection.INBOUND,
      })
      .andWhere('wm.status = :status', {
        status: WhatsappMessageStatus.RECEIVED,
      })
      .andWhere('wm."recipientPhone" = :phone', {
        phone: feedback.recipientPhone,
      })
      .andWhere(
        `wm."metaPayload"->'context'->>'id' = :contextId`,
        { contextId },
      )
      .andWhere('wm."metaMessageId" IS NOT NULL')
      .andWhere('wm."createdAt" >= :completedAt', {
        completedAt: feedback.completedAt,
      });

    if (awaitingButton) {
      query.andWhere(
        `COALESCE(
          wm."metaPayload"->'button'->>'payload',
          wm."metaPayload"->'interactive'->'button_reply'->>'id'
        ) IN (:...payloads)`,
        {
          payloads: [
            `MSVF_YES:${feedback.id}`,
            `MSVF_NO:${feedback.id}`,
          ],
        },
      );
    } else {
      query.andWhere(
        `wm."metaPayload"->>'type' = 'text'`,
      );
    }

    const messages = await query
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

        const phone = this.whatsappService
          .checkAutomationRolloutRecipient(
            String(payload.from || ''),
          ).recipientPhone;

        const timestamp = Number(payload.timestamp);

        return (
          phone === feedback.recipientPhone &&
          String(payload.id || '') ===
            log.metaMessageId &&
          Number.isSafeInteger(timestamp) &&
          timestamp > 0 &&
          timestamp * 1000 <= Date.now() + 300000
        );
      })
      .sort(
        (a, b) =>
          Number(a.payload!.timestamp) -
            Number(b.payload!.timestamp) ||
          a.log.id - b.log.id,
      );

    for (const candidate of candidates) {
      const handled =
        await this.responseService.handleIncomingMessage(
          candidate.payload,
        );

      if (handled) {
        break;
      }
    }
  }
}
