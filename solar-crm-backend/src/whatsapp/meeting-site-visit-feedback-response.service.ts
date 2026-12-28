import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager, IsNull } from 'typeorm';

import { WhatsappService } from './whatsapp.service';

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

@Injectable()
export class MeetingSiteVisitFeedbackResponseService {
  private readonly logger = new Logger(
    MeetingSiteVisitFeedbackResponseService.name,
  );

  private readonly automationKey =
    'CUSTOMER_SITE_VISIT_FEEDBACK';

  private readonly reasonKey =
    'SITE_VISIT_FEEDBACK_REASON_REQUEST';

  private readonly referenceType =
    'MEETING_SITE_VISIT_FEEDBACK';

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

  private isAfter(
    response: Date,
    original: Date,
  ): boolean {
    return (
      Math.floor(response.getTime() / 1000) >=
      Math.floor(original.getTime() / 1000)
    );
  }

  private reasonDeduplicationKey(id: number): string {
    return `${this.reasonKey}:${this.referenceType}:${id}:reason-request`;
  }

  private async findValidOutbound(
    manager: EntityManager,
    feedback: MeetingSiteVisitFeedback,
    contextId: string,
    reasonPrompt = false,
  ): Promise<WhatsappMessage | null> {
    const message = await manager
      .getRepository(WhatsappMessage)
      .createQueryBuilder('message')
      .where('message."metaMessageId" = :contextId', {
        contextId,
      })
      .andWhere('message.direction = :direction', {
        direction: WhatsappMessageDirection.OUTBOUND,
      })
      .andWhere('message."recipientPhone" = :phone', {
        phone: feedback.recipientPhone,
      })
      .andWhere('message."recipientType" = :recipientType', {
        recipientType: WhatsappRecipientType.CUSTOMER,
      })
      .andWhere('message."automationKey" = :key', {
        key: reasonPrompt
          ? this.reasonKey
          : this.automationKey,
      })
      .andWhere('message."referenceType" = :referenceType', {
        referenceType: this.referenceType,
      })
      .andWhere('message."referenceId" = :referenceId', {
        referenceId: String(feedback.id),
      })
      .andWhere('message."messageType" = :messageType', {
        messageType: reasonPrompt
          ? WhatsappMessageType.TEXT
          : WhatsappMessageType.TEMPLATE,
      })
      .andWhere(
        'message."deduplicationKey" = :deduplicationKey',
        {
          deduplicationKey: reasonPrompt
            ? this.reasonDeduplicationKey(feedback.id)
            : [
                this.automationKey,
                this.referenceType,
                String(feedback.id),
                'site-visit-request',
              ].join(':'),
        },
      )
      .andWhere('message.status IN (:...statuses)', {
        statuses: [
          WhatsappMessageStatus.SENT,
          WhatsappMessageStatus.DELIVERED,
          WhatsappMessageStatus.READ,
        ],
      })
      .getOne();

    if (!message?.metaMessageId) {
      return null;
    }

    if (
      !reasonPrompt &&
      (
        message.templateName !==
          'customer_site_visit_feedback_hi' ||
        message.templateLanguage !== 'hi'
      )
    ) {
      return null;
    }

    return message;
  }

  async handleIncomingMessage(
    message: any,
  ): Promise<boolean> {
    const messageId =
      String(message?.id || '').trim();

    const contextId =
      String(message?.context?.id || '').trim();

    const senderPhone =
      this.normalizePhone(message?.from);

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
      /^(MSVF_YES|MSVF_NO):([1-9]\d*)$/.exec(
        payload,
      );

    if (match) {
      const feedbackId = Number(match[2]);

      if (!Number.isSafeInteger(feedbackId)) {
        return false;
      }

      return this.handleButtonResponse({
        feedbackId,
        messageId,
        contextId,
        senderPhone,
        respondedAt,
        satisfied: match[1] === 'MSVF_YES',
      });
    }

    if (message?.type === 'text') {
      const reason = String(
        message?.text?.body || '',
      ).trim();

      if (!reason || reason.length > 5000) {
        return false;
      }

      return this.handleReason({
        messageId,
        contextId,
        senderPhone,
        respondedAt,
        reason,
      });
    }

    return false;
  }

  private async handleButtonResponse(input: {
    feedbackId: number;
    messageId: string;
    contextId: string;
    senderPhone: string;
    respondedAt: Date;
    satisfied: boolean;
  }): Promise<boolean> {
    const result =
      await this.dataSource.transaction(async (tx) => {
        const repository = tx.getRepository(
          MeetingSiteVisitFeedback,
        );

        const feedback = await repository.findOne({
          where: { id: input.feedbackId },
          lock: { mode: 'pessimistic_write' },
        });

        if (
          !feedback ||
          feedback.recipientPhone !== input.senderPhone ||
          (
            feedback.requestMessageId &&
            feedback.requestMessageId !== input.contextId
          )
        ) {
          return null;
        }

        const outbound = await this.findValidOutbound(
          tx,
          feedback,
          input.contextId,
        );

        if (!outbound) {
          return null;
        }

        const requestedAt =
          outbound.sentAt || outbound.createdAt;

        if (
          !this.isAfter(
            input.respondedAt,
            requestedAt,
          )
        ) {
          return null;
        }

        // Preserve the first valid customer response.
        if (
          feedback.feedbackStatus !==
          SiteVisitFeedbackStatus.PENDING
        ) {
          if (
            feedback.responseMessageId === input.messageId &&
            feedback.feedbackStatus ===
              SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING
          ) {
            return {
              id: feedback.id,
              askReason: !feedback.reasonRequestMessageId,
            };
          }

          return null;
        }

        await repository.update(feedback.id, {
          requestStatus:
            SiteVisitFeedbackRequestStatus.SENT,

          requestMessageId: input.contextId,
          requestedAt,

          feedbackStatus: input.satisfied
            ? SiteVisitFeedbackStatus.SATISFIED
            : SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,

          responseMessageId: input.messageId,
          respondedAt: input.respondedAt,
          errorMessage: null,
        });

        return {
          id: feedback.id,
          askReason: !input.satisfied,
        };
      });

    if (!result) {
      return false;
    }

    if (result.askReason) {
      await this.sendReasonPrompt(result.id);
    }

    return true;
  }

  async sendReasonPrompt(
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
        SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING ||
      feedback.reasonRequestMessageId ||
      !feedback.respondedAt ||
      !feedback.recipientPhone
    ) {
      return;
    }

    const deduplicationKey =
      this.reasonDeduplicationKey(feedback.id);

    const messageRepository =
      this.dataSource.getRepository(WhatsappMessage);

    const existing = await messageRepository.findOne({
      where: { deduplicationKey },
    });

    let failureReason: string | null = null;

    if (!existing) {
      const rollout =
        this.whatsappService.checkAutomationRolloutRecipient(
          feedback.recipientPhone,
        );

      const automation =
        await this.whatsappService.getAutomation(
          this.automationKey,
        );

      if (
        !automation?.isEnabled ||
        !rollout.globalAutomationsEnabled ||
        !rollout.recipientAllowed ||
        rollout.sendMode !== 'PRODUCTION'
      ) {
        await repository.update({
          id: feedback.id,
          feedbackStatus:
            SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,
          reasonRequestMessageId: IsNull(),
        }, {
          reasonErrorMessage:
            'REASON_REQUEST_AUTOMATION_DISABLED_OR_BLOCKED',
        });

        return;
      }

      // Do not send a free-form message outside
      // the customer's 24-hour service window.
      if (
        Date.now() - feedback.respondedAt.getTime() >=
        24 * 60 * 60 * 1000
      ) {
        await repository.update({
          id: feedback.id,
          feedbackStatus:
            SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,
          reasonRequestMessageId: IsNull(),
        }, {
          reasonErrorMessage:
            'CUSTOMER_SERVICE_WINDOW_EXPIRED',
        });

        return;
      }

      const text = [
        'हमें खेद है कि आप हमारी साइट विज़िट से संतुष्ट नहीं हैं।',
        '',
        'कृपया अपनी असंतुष्टि का कारण बताएं, ताकि हम अपनी सेवाओं में सुधार कर सकें।',
        '',
        'कृपया इसी संदेश पर Reply करके अपना कारण लिखें।',
        '',
        'धन्यवाद,',
        'टीम Aditya Solars',
      ].join('\n');

      try {
        await this.whatsappService.sendTextMessage(
          feedback.recipientPhone,
          text,
          {
            recipientType:
              WhatsappRecipientType.CUSTOMER,

            recipientName:
              feedback.recipientName ?? undefined,

            automationKey: this.reasonKey,

            referenceType: this.referenceType,
            referenceId: feedback.id,
            deduplicationKey,
          },
        );
      } catch (error: unknown) {
        failureReason =
          error instanceof Error
            ? error.message
            : String(error);
      }
    }

    // Reconcile the outbound log instead of resending.
    const log = await messageRepository.findOne({
      where: { deduplicationKey },
    });

    if (log?.metaMessageId) {
      const outbound = await this.findValidOutbound(
        this.dataSource.manager,
        feedback,
        log.metaMessageId,
        true,
      );

      if (outbound) {
        await repository.update(
          {
            id: feedback.id,
            feedbackStatus:
              SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,
            reasonRequestMessageId: IsNull(),
          },
          {
            reasonRequestMessageId:
              outbound.metaMessageId,

            reasonRequestedAt:
              outbound.sentAt || outbound.createdAt,

            reasonErrorMessage: null,
          },
        );

        return;
      }
    }

    if (log?.status === WhatsappMessageStatus.PENDING) {
      const pendingSince =
        log.updatedAt || log.createdAt;

      if (
        Date.now() - pendingSince.getTime() <
        10 * 60 * 1000
      ) {
        return;
      }

      const errorCode =
        'INTERRUPTED_REASON_REQUEST_REQUIRES_REVIEW';

      await repository
        .createQueryBuilder()
        .update(MeetingSiteVisitFeedback)
        .set({
          reasonErrorMessage: errorCode,
        })
        .where('"id" = :id', {
          id: feedback.id,
        })
        .andWhere('"feedbackStatus" = :status', {
          status:
            SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,
        })
        .andWhere('"reasonRequestMessageId" IS NULL')
        .andWhere(
          '"reasonErrorMessage" IS DISTINCT FROM :errorCode',
          { errorCode },
        )
        .execute();

      return;
    }

    await repository.update(
      {
        id: feedback.id,
        feedbackStatus:
          SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING,
        reasonRequestMessageId: IsNull(),
      },
      {
        reasonErrorMessage:
          log?.errorMessage ||
          failureReason ||
          'REASON_REQUEST_DELIVERY_UNCONFIRMED',
      },
    );

    this.logger.warn(
      `Site visit feedback ${feedback.id}: reason prompt not confirmed`,
    );
  }

  private async handleReason(input: {
    messageId: string;
    contextId: string;
    senderPhone: string;
    respondedAt: Date;
    reason: string;
  }): Promise<boolean> {
    return this.dataSource.transaction(async (tx) => {
      const repository = tx.getRepository(
        MeetingSiteVisitFeedback,
      );

      // Locate the exact feedback record through
      // the original reason-request message.
      const outbound = await tx
        .getRepository(WhatsappMessage)
        .findOne({
          where: {
            metaMessageId: input.contextId,
            direction:
              WhatsappMessageDirection.OUTBOUND,
            recipientPhone: input.senderPhone,
            automationKey: this.reasonKey,
            referenceType: this.referenceType,
          },
        });

      const feedbackId = Number(outbound?.referenceId);

      if (
        !outbound ||
        !Number.isSafeInteger(feedbackId) ||
        feedbackId <= 0
      ) {
        return false;
      }

      const feedback = await repository.findOne({
        where: { id: feedbackId },
        lock: { mode: 'pessimistic_write' },
      });

      if (
        !feedback ||
        feedback.recipientPhone !== input.senderPhone ||
        feedback.feedbackStatus !==
          SiteVisitFeedbackStatus.NOT_SATISFIED_REASON_PENDING ||
        feedback.reasonMessageId ||
        (
          feedback.reasonRequestMessageId &&
          feedback.reasonRequestMessageId !== input.contextId
        )
      ) {
        return false;
      }

      const verifiedPrompt =
        await this.findValidOutbound(
          tx,
          feedback,
          input.contextId,
          true,
        );

      if (!verifiedPrompt) {
        return false;
      }

      const reasonRequestedAt =
        verifiedPrompt.sentAt ||
        verifiedPrompt.createdAt;

      if (
        !this.isAfter(
          input.respondedAt,
          reasonRequestedAt,
        )
      ) {
        return false;
      }

      await repository.update(feedback.id, {
        feedbackStatus:
          SiteVisitFeedbackStatus.NOT_SATISFIED,

        feedbackReason: input.reason,

        reasonRequestMessageId: input.contextId,
        reasonRequestedAt,

        reasonMessageId: input.messageId,
        reasonReceivedAt: input.respondedAt,

        reasonErrorMessage: null,
      });

      return true;
    });
  }
}
