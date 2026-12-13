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
  WhatsappMessageType,
} from '../whatsapp/whatsapp-message.entity';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

@Injectable()
export class MeetingAssignmentRecoveryService {
  private recoveryBatchCursor = 0;

  private readonly logger = new Logger(
    MeetingAssignmentRecoveryService.name,
  );

  constructor(
    @InjectRepository(
      MeetingAssignmentAttempt,
    )
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

    @InjectRepository(WhatsappMessage)
    private readonly messageRepository:
      Repository<WhatsappMessage>,

    private readonly assignmentService:
      MeetingAssignmentService,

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

  private async findRecoverableMessage(
    attempt: MeetingAssignmentAttempt,

    occurrenceKey:
      | 'initial'
      | 'rejection-reason-prompt',
  ) {
    const automationKey =
      'MEETING_MANAGER_ASSIGNMENT_RESPONSE';

    const referenceType =
      'MEETING_ASSIGNMENT_ATTEMPT';

    const deduplicationKey = [
      automationKey,
      referenceType,
      String(attempt.id),
      occurrenceKey,
    ].join(':');

    const log =
      await this.messageRepository.findOne({
        where: {
          deduplicationKey,
        },
      });

    if (!log) {
      return {
        recoverable: false,

        reason:
          'WHATSAPP_LOG_NOT_FOUND',

        log: null,
      };
    }

    const expectedMessageType =
      occurrenceKey === 'initial'
        ? WhatsappMessageType.TEMPLATE
        : WhatsappMessageType.TEXT;

    if (
      log.direction !==
        WhatsappMessageDirection.OUTBOUND ||

      log.messageType !==
        expectedMessageType ||

      log.automationKey !==
        automationKey ||

      log.referenceType !==
        referenceType ||

      String(log.referenceId) !==
        String(attempt.id) ||

      this.normalizePhone(
        log.recipientPhone,
      ) !==
        this.normalizePhone(
          attempt.managerPhone,
        )
    ) {
      return {
        recoverable: false,

        reason:
          'WHATSAPP_LOG_IDENTITY_MISMATCH',

        log: null,
      };
    }

    if (
      ![
        WhatsappMessageStatus.SENT,
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ].includes(log.status)
    ) {
      return {
        recoverable: false,

        reason:
          `WHATSAPP_LOG_${log.status}`,

        log: null,
      };
    }

    if (
      !log.metaMessageId ||
      !log.sentAt ||
      !Number.isFinite(
        new Date(log.sentAt).getTime(),
      ) ||
      new Date(log.sentAt).getTime() >
        Date.now()
    ) {
      return {
        recoverable: false,

        reason:
          'WHATSAPP_MESSAGE_REFERENCE_INCOMPLETE',

        log: null,
      };
    }

    if (
      occurrenceKey === 'initial' &&
      new Date(log.sentAt).getTime() <
        new Date(
          attempt.assignedAt,
        ).getTime()
    ) {
      return {
        recoverable: false,

        reason:
          'INVALID_ASSIGNMENT_NOTIFICATION_TIMESTAMP',

        log: null,
      };
    }

    if (
      occurrenceKey ===
        'rejection-reason-prompt' &&
      (
        !attempt.rejectionReasonRequestedAt ||
        new Date(log.sentAt).getTime() <
          new Date(
            attempt.rejectionReasonRequestedAt,
          ).getTime()
      )
    ) {
      return {
        recoverable: false,

        reason:
          'INVALID_REJECTION_PROMPT_TIMESTAMP',

        log: null,
      };
    }

    return {
      recoverable: true,

      reason:
        'RECOVERABLE_WHATSAPP_MESSAGE',

      log,
    };
  }

  async recoverAssignmentNotification(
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
        recovered: false,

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

    if (!attempt) {
      return {
        recovered: false,

        reason:
          'ASSIGNMENT_ATTEMPT_NOT_FOUND',
      };
    }

    if (
      !attempt.isCurrentAssignment ||
      attempt.responseStatus !==
        MeetingAssignmentResponseStatus.PENDING ||
      attempt.settingsSnapshot
        ?.whatsappResponseEnabled !== true
    ) {
      return {
        recovered: false,

        reason:
          'ASSIGNMENT_NOT_ELIGIBLE_FOR_RECOVERY',
      };
    }

    if (
      attempt.whatsappMessageId &&
      attempt.whatsappLogId &&
      attempt.whatsappSentAt &&
      attempt.responseDeadlineAt
    ) {
      return {
        recovered: false,

        reason:
          'NOTIFICATION_ALREADY_REGISTERED',
      };
    }

    const recovery =
      await this.findRecoverableMessage(
        attempt,
        'initial',
      );

    if (
      !recovery.recoverable ||
      !recovery.log ||
      !recovery.log.metaMessageId ||
      !recovery.log.sentAt
    ) {
      return {
        recovered: false,

        reason:
          recovery.reason,
      };
    }

    const registration =
      await this.assignmentService
        .registerAssignmentNotification(
          attempt.id,
          {
            whatsappLogId:
              recovery.log.id,

            whatsappMessageId:
              recovery.log.metaMessageId,

            whatsappSentAt:
              recovery.log.sentAt,
          },
        );

    return {
      recovered:
        registration.registered,

      reason:
        registration.reason,

      attemptId:
        attempt.id,
    };
  }

  async recoverRejectionPrompt(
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
        recovered: false,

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

    if (!attempt) {
      return {
        recovered: false,

        reason:
          'ASSIGNMENT_ATTEMPT_NOT_FOUND',
      };
    }

    if (
      !attempt.isCurrentAssignment ||
      attempt.responseStatus !==
        MeetingAssignmentResponseStatus.PENDING ||
      attempt.settingsSnapshot
        ?.whatsappResponseEnabled !== true ||
      !attempt.rejectionReasonRequestedAt ||
      !attempt.rejectionRequestMessageId ||
      !attempt.whatsappMessageId
    ) {
      return {
        recovered: false,

        reason:
          'REJECTION_PROMPT_NOT_ELIGIBLE_FOR_RECOVERY',
      };
    }

    if (
      attempt.rejectionReasonPromptLogId &&
      attempt.rejectionReasonPromptMessageId
    ) {
      return {
        recovered: false,

        reason:
          'REJECTION_PROMPT_ALREADY_REGISTERED',
      };
    }

    const recovery =
      await this.findRecoverableMessage(
        attempt,
        'rejection-reason-prompt',
      );

    if (
      !recovery.recoverable ||
      !recovery.log ||
      !recovery.log.metaMessageId ||
      !recovery.log.sentAt
    ) {
      return {
        recovered: false,

        reason:
          recovery.reason,
      };
    }

    const registration =
      await this.assignmentService
        .registerRejectionReasonPrompt(
          attempt.id,
          {
            whatsappPhone:
              attempt.managerPhone,

            originalWhatsappMessageId:
              attempt.whatsappMessageId,

            promptLogId:
              recovery.log.id,

            promptMessageId:
              recovery.log.metaMessageId,

            requestedAt:
              recovery.log.sentAt,
          },
        );

    return {
      recovered:
        registration.registered,

      reason:
        registration.reason,

      attemptId:
        attempt.id,
    };
  }

  async recoverPendingNotifications(
    limit = 50,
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

    const safeLimit =
      Number.isSafeInteger(limit)
        ? Math.min(
            Math.max(limit, 1),
            200,
          )
        : 50;

    const buildRecoveryQuery = () =>
      this.attemptRepository
        .createQueryBuilder('a')
        .where(
          'a."isCurrentAssignment" = true',
        )
        .andWhere(
          'a."responseStatus" = :status',
          {
            status:
              MeetingAssignmentResponseStatus
                .PENDING,
          },
        )
        .andWhere(
          `a."settingsSnapshot"->>'whatsappResponseEnabled' = 'true'`,
        )
        .andWhere(
          `(
            (
              a."whatsappMessageId" IS NULL

              AND EXISTS (
                SELECT 1
                FROM whatsapp_message wm
                WHERE wm."deduplicationKey" =
                  CONCAT(
                    'MEETING_MANAGER_ASSIGNMENT_RESPONSE:MEETING_ASSIGNMENT_ATTEMPT:',
                    a.id,
                    ':initial'
                  )
                AND wm.status IN (
                  'SENT',
                  'DELIVERED',
                  'READ'
                )
                AND wm."metaMessageId" IS NOT NULL
                AND wm."sentAt" IS NOT NULL
                  AND wm.direction = 'OUTBOUND'
                  AND wm."messageType" = 'TEMPLATE'
                  AND wm."automationKey" = 'MEETING_MANAGER_ASSIGNMENT_RESPONSE'
                  AND wm."referenceType" = 'MEETING_ASSIGNMENT_ATTEMPT'
                  AND wm."referenceId" = a.id::text
                  AND (CASE WHEN regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') ~ '^91[0-9]{10}$' THEN substring(regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') FROM 3) ELSE regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') END) =
                    (CASE WHEN regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') ~ '^91[0-9]{10}$' THEN substring(regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') FROM 3) ELSE regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') END)
                  AND wm."metaMessageId" <> ''
                  AND isfinite(wm."sentAt")
                  AND wm."sentAt" <= clock_timestamp()
                  AND wm."sentAt" >= a."assignedAt"
              )
            )
            OR
            (
              a."rejectionReasonRequestedAt" IS NOT NULL
                AND a."rejectionRequestMessageId" IS NOT NULL
                AND a."rejectionRequestMessageId" <> ''
                AND a."whatsappMessageId" IS NOT NULL
                AND a."whatsappMessageId" <> ''

              AND a."rejectionReasonPromptMessageId" IS NULL



              AND EXISTS (
                SELECT 1
                FROM whatsapp_message wm
                WHERE wm."deduplicationKey" =
                  CONCAT(
                    'MEETING_MANAGER_ASSIGNMENT_RESPONSE:MEETING_ASSIGNMENT_ATTEMPT:',
                    a.id,
                    ':rejection-reason-prompt'
                  )
                AND wm.status IN (
                  'SENT',
                  'DELIVERED',
                  'READ'
                )
                AND wm."metaMessageId" IS NOT NULL
                AND wm."sentAt" IS NOT NULL
                  AND wm.direction = 'OUTBOUND'
                  AND wm."messageType" = 'TEXT'
                  AND wm."automationKey" = 'MEETING_MANAGER_ASSIGNMENT_RESPONSE'
                  AND wm."referenceType" = 'MEETING_ASSIGNMENT_ATTEMPT'
                  AND wm."referenceId" = a.id::text
                  AND (CASE WHEN regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') ~ '^91[0-9]{10}$' THEN substring(regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') FROM 3) ELSE regexp_replace(COALESCE(wm."recipientPhone", ''), '[^0-9]', '', 'g') END) =
                    (CASE WHEN regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') ~ '^91[0-9]{10}$' THEN substring(regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') FROM 3) ELSE regexp_replace(COALESCE(a."managerPhone", ''), '[^0-9]', '', 'g') END)
                  AND wm."metaMessageId" <> ''
                  AND isfinite(wm."sentAt")
                  AND wm."sentAt" <= clock_timestamp()
                  AND wm."sentAt" >= a."rejectionReasonRequestedAt"
              )
            )
          )`,
        )
        .orderBy('a.id', 'ASC');

    // Advance past previously selected candidates even
    // when their registration failed. Wrap around to
    // retry older candidates without exceeding the limit.
    const cursor = this.recoveryBatchCursor;

    const attempts = await buildRecoveryQuery()
      .andWhere('a.id > :recoveryCursor', {
        recoveryCursor: cursor,
      })
      .take(safeLimit)
      .getMany();

    if (
      attempts.length < safeLimit &&
      cursor > 0
    ) {
      const wrapped = await buildRecoveryQuery()
        .andWhere('a.id <= :recoveryCursor', {
          recoveryCursor: cursor,
        })
        .take(safeLimit - attempts.length)
        .getMany();

      attempts.push(...wrapped);
    }

    if (attempts.length > 0) {
      this.recoveryBatchCursor =
        attempts[attempts.length - 1].id;
    } else {
      this.recoveryBatchCursor = 0;
    }

    let recovered = 0;

    const results: Array<{
      attemptId: number;
      type: string;
      recovered: boolean;
      reason: string;
    }> = [];

    for (const attempt of attempts) {
      try {
        if (!attempt.whatsappMessageId) {
          const result =
            await this.recoverAssignmentNotification(
              attempt.id,
            );

          if (result.recovered) {
            recovered++;
          }

          results.push({
            attemptId: attempt.id,

            type:
              'ASSIGNMENT_NOTIFICATION',

            recovered:
              result.recovered,

            reason:
              result.reason,
          });
        }

        if (
          attempt.rejectionReasonRequestedAt &&
          !attempt.rejectionReasonPromptMessageId
        ) {
          const result =
            await this.recoverRejectionPrompt(
              attempt.id,
            );

          if (result.recovered) {
            recovered++;
          }

          results.push({
            attemptId: attempt.id,

            type:
              'REJECTION_REASON_PROMPT',

            recovered:
              result.recovered,

            reason:
              result.reason,
          });
        }
      } catch (error: unknown) {
        const reason =
          error instanceof Error
            ? error.message
            : String(error);

        this.logger.error(
          `Notification recovery failed for attempt ${attempt.id}: ${reason}`,
        );

        results.push({
          attemptId: attempt.id,

          type: 'RECOVERY_ERROR',

          recovered: false,

          reason,
        });
      }
    }

    return {
      processed:
        attempts.length,

      recovered,

      results,
    };
  }
}