import {
  Injectable,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
  EntityManager,
} from 'typeorm';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
  WhatsappMessageType,
} from '../whatsapp/whatsapp-message.entity';

import {
  MeetingAssignmentAttempt,
} from './meeting-assignment-attempt.entity';

@Injectable()
export class MeetingAssignmentDeliveryService {
  constructor(
    @InjectRepository(WhatsappMessage)
    private readonly messageRepository:
      Repository<WhatsappMessage>,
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

  private async verifyMessage(
    attempt: MeetingAssignmentAttempt,

    input: {
      logId: number | null;
      messageId: string | null;
      occurrenceKey: string;
      messageType: WhatsappMessageType;
    },

    manager?: EntityManager,
  ) {
    if (
      !input.logId ||
      !input.messageId
    ) {
      return {
        confirmed: false,

        reason:
          'MESSAGE_REFERENCE_MISSING',

        deliveredAt: null,

        messageStatus: null,
      };
    }

    const repository = manager
      ? manager.getRepository(
          WhatsappMessage,
        )
      : this.messageRepository;

    const log =
      await repository.findOne({
        where: {
          id: input.logId,
        },
      });

    if (!log) {
      return {
        confirmed: false,

        reason:
          'WHATSAPP_LOG_NOT_FOUND',

        deliveredAt: null,

        messageStatus: null,
      };
    }

    const expectedDeduplicationKey = [
      'MEETING_MANAGER_ASSIGNMENT_RESPONSE',
      'MEETING_ASSIGNMENT_ATTEMPT',
      String(attempt.id),
      input.occurrenceKey,
    ].join(':');

    if (
      log.direction !==
        WhatsappMessageDirection.OUTBOUND ||

      log.messageType !==
        input.messageType ||

      log.metaMessageId !==
        input.messageId ||

      log.automationKey !==
        'MEETING_MANAGER_ASSIGNMENT_RESPONSE' ||

      log.referenceType !==
        'MEETING_ASSIGNMENT_ATTEMPT' ||

      String(log.referenceId) !==
        String(attempt.id) ||

      log.deduplicationKey !==
        expectedDeduplicationKey ||

      this.normalizePhone(
        log.recipientPhone,
      ) !==
        this.normalizePhone(
          attempt.managerPhone,
        )
    ) {
      return {
        confirmed: false,

        reason:
          'WHATSAPP_LOG_IDENTITY_MISMATCH',

        deliveredAt: null,

        messageStatus:
          log.status,
      };
    }

    if (
      log.status ===
        WhatsappMessageStatus.FAILED
    ) {
      return {
        confirmed: false,

        reason:
          'WHATSAPP_DELIVERY_FAILED',

        deliveredAt: null,

        messageStatus:
          log.status,
      };
    }

    if (
      ![
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ].includes(log.status)
    ) {
      return {
        confirmed: false,

        reason:
          'WHATSAPP_DELIVERY_UNCONFIRMED',

        deliveredAt: null,

        messageStatus:
          log.status,
      };
    }

    const deliveredAt =
      log.deliveredAt ||
      log.readAt;

    if (
      !deliveredAt ||
      !Number.isFinite(
        new Date(deliveredAt).getTime(),
      ) ||
      new Date(deliveredAt).getTime() >
        Date.now()
    ) {
      return {
        confirmed: false,

        reason:
          'DELIVERY_TIMESTAMP_UNAVAILABLE',

        deliveredAt: null,

        messageStatus:
          log.status,
      };
    }

    return {
      confirmed: true,

      reason:
        'WHATSAPP_DELIVERY_CONFIRMED',

      deliveredAt:
        new Date(deliveredAt),

      messageStatus:
        log.status,
    };
  }

  async verifyAssignmentDelivery(
    attempt: MeetingAssignmentAttempt,

    manager?: EntityManager,
  ) {
    return this.verifyMessage(
      attempt,

      {
        logId:
          attempt.whatsappLogId,

        messageId:
          attempt.whatsappMessageId,

        occurrenceKey:
          'initial',

        messageType:
          WhatsappMessageType.TEMPLATE,
      },

      manager,
    );
  }

  async verifyRejectionPromptDelivery(
    attempt: MeetingAssignmentAttempt,

    manager?: EntityManager,
  ) {
    if (
      !attempt.rejectionReasonRequestedAt &&
      !attempt.rejectionReasonPromptLogId &&
      !attempt.rejectionReasonPromptMessageId
    ) {
      return {
        required: false,

        confirmed: false,

        reason:
          'REJECTION_PROMPT_NOT_REQUESTED',

        deliveredAt: null,

        messageStatus: null,
      };
    }

    const result =
      await this.verifyMessage(
        attempt,

        {
          logId:
            attempt.rejectionReasonPromptLogId,

          messageId:
            attempt.rejectionReasonPromptMessageId,

          occurrenceKey:
            'rejection-reason-prompt',

          messageType:
            WhatsappMessageType.TEXT,
        },

        manager,
      );

    return {
      required: true,

      ...result,
    };
  }

  async getDeliveryAssessment(
    attempt: MeetingAssignmentAttempt,

    manager?: EntityManager,
  ) {
    const assignment =
      await this.verifyAssignmentDelivery(
        attempt,
        manager,
      );

    const rejectionPrompt =
      await this.verifyRejectionPromptDelivery(
        attempt,
        manager,
      );

    const deliveryVerified =
      assignment.confirmed &&
      (
        !rejectionPrompt.required ||
        rejectionPrompt.confirmed
      );

    return {
      attemptId:
        attempt.id,

      meetingId:
        attempt.meetingId,

      managerUserId:
        attempt.managerUserId,

      deliveryVerified,

      assignment,

      rejectionPrompt,
    };
  }
}