import {
  Injectable,
  Logger,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
} from 'typeorm';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
} from '../whatsapp/whatsapp-message.entity';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentWhatsappResponseService,
} from './meeting-assignment-whatsapp-response.service';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  parseMeetingWhatsappTimestamp,
} from './meeting-whatsapp-timestamp.util';

@Injectable()
export class MeetingIncomingResponseRecoveryService {
  private readonly logger = new Logger(
    MeetingIncomingResponseRecoveryService.name,
  );

  constructor(
    @InjectRepository(WhatsappMessage)
    private readonly messageRepository:
      Repository<WhatsappMessage>,

    @InjectRepository(MeetingAssignmentAttempt)
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

    private readonly responseService:
      MeetingAssignmentWhatsappResponseService,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,
  ) {}

  private normalizePhone(
    value: unknown,
  ): string {
    const digits = String(value || '')
      .replace(/\D/g, '');

    return digits.length === 12 &&
      digits.startsWith('91')
      ? digits.slice(2)
      : digits;
  }

  async recoverAttemptResponses(
    attemptId: number,
  ) {
    const settings =
      await this.settingsService
        .getSettings();

    if (
      !settings.isEnabled ||
      !settings.whatsappResponseEnabled
    ) {
      return {
        processed: 0,

        recovered: 0,

        reason:
          'WHATSAPP_RESPONSE_DISABLED',
      };
    }

    const attempt =
      await this.attemptRepository.findOne({
        where: {
          id: attemptId,
        },
      });

    if (
      !attempt ||
      !attempt.isCurrentAssignment ||
      attempt.responseStatus !==
        MeetingAssignmentResponseStatus.PENDING ||
      attempt.settingsSnapshot
        ?.whatsappResponseEnabled !== true ||
      !attempt.whatsappMessageId ||
      !attempt.whatsappSentAt
    ) {
      return {
        processed: 0,

        recovered: 0,

        reason:
          'ASSIGNMENT_NOT_ELIGIBLE_FOR_RECOVERY',
      };
    }

    const contextIds = [
      attempt.whatsappMessageId,
      attempt.rejectionReasonPromptMessageId,
    ].filter(
      (value): value is string =>
        Boolean(value),
    );

    const messages =
      await this.messageRepository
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
          `wm."metaPayload"->'context'->>'id'
            IN (:...contextIds)`,
          {
            contextIds,
          },
        )
        .andWhere(
          'wm."metaMessageId" IS NOT NULL',
        )
        .orderBy('wm.id', 'ASC')
        .getMany();

    const managerPhone =
      this.normalizePhone(
        attempt.managerPhone,
      );

    const candidates = messages
      .map((log) => {
        const payload =
          log.metaPayload as
            | Record<string, any>
            | null;

        const respondedAt =
          parseMeetingWhatsappTimestamp(
            payload?.timestamp,
          );

        return {
          log,
          payload,
          respondedAt,
        };
      })
      .filter((item) => {
        if (
          !item.payload ||
          !item.respondedAt
        ) {
          return false;
        }

        return (
          this.normalizePhone(
            item.log.recipientPhone,
          ) === managerPhone &&

          this.normalizePhone(
            item.payload.from,
          ) === managerPhone &&

          String(
            item.payload.id || '',
          ) ===
            item.log.metaMessageId
        );
      })
      .sort((a, b) => {
        const timeDifference =
          a.respondedAt!.getTime() -
          b.respondedAt!.getTime();

        return (
          timeDifference ||
          a.log.id - b.log.id
        );
      });

    let processed = 0;
    let recovered = 0;

    const results: Array<{
      messageId: string;
      handled: boolean;
      reason: string;
    }> = [];

    const processedMessageIds =
      new Set<string>();

    for (const candidate of candidates) {
      const messageId =
        String(
          candidate.log.metaMessageId,
        );

      if (
        processedMessageIds.has(
          messageId,
        )
      ) {
        continue;
      }

      processedMessageIds.add(
        messageId,
      );

      const currentAttempt =
        await this.attemptRepository
          .findOne({
            where: {
              id: attemptId,
            },
          });

      if (
        !currentAttempt ||
        !currentAttempt.isCurrentAssignment ||
        currentAttempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING
      ) {
        break;
      }

      if (
        currentAttempt
          .responseWhatsappMessageId ===
          messageId ||

        currentAttempt
          .rejectionReasonMessageId ===
          messageId ||

        (
          currentAttempt
            .rejectionRequestMessageId ===
            messageId &&

          currentAttempt
            .rejectionReasonPromptMessageId
        )
      ) {
        continue;
      }

      processed++;

      try {
        const result =
          await this.responseService
            .handleIncomingMessage(
              candidate.payload!,
            );

        if (result.handled) {
          recovered++;
        }

        results.push({
          messageId,

          handled:
            result.handled,

          reason:
            result.reason,
        });
      } catch (error: unknown) {
        const reason =
          error instanceof Error
            ? error.message
            : String(error);

        this.logger.error(
          `Incoming response recovery failed for assignment ${attemptId}, message ${messageId}: ${reason}`,
        );

        results.push({
          messageId,

          handled: false,

          reason,
        });
      }
    }

    return {
      attemptId,

      processed,

      recovered,

      results,

      reason:
        'INCOMING_RESPONSE_RECOVERY_COMPLETED',
    };
  }
}