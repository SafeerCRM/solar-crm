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
  Meeting,
  MeetingStatus,
  MeetingCategory,
} from '../meeting/meeting.entity';

import {
  WhatsappService,
} from '../whatsapp/whatsapp.service';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingAssignmentNotificationService,
} from './meeting-assignment-notification.service';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  parseMeetingWhatsappTimestamp,
} from './meeting-whatsapp-timestamp.util';

@Injectable()
export class MeetingAssignmentWhatsappResponseService {
  private readonly logger = new Logger(
    MeetingAssignmentWhatsappResponseService.name,
  );

  constructor(
    @InjectRepository(
      MeetingAssignmentAttempt,
    )
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

    @InjectRepository(Meeting)
    private readonly meetingRepository:
      Repository<Meeting>,

    private readonly whatsappService:
      WhatsappService,

    private readonly assignmentService:
      MeetingAssignmentService,

    private readonly notificationService:
      MeetingAssignmentNotificationService,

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

  private async refreshAttemptDeadline(
  attempt: MeetingAssignmentAttempt,
): Promise<MeetingAssignmentAttempt> {
  const verification =
    await this.assignmentService
      .verifyAndRefreshDeliveryDeadline(
        attempt.id,
      );

  if (
    verification.verified &&
    'attempt' in verification &&
    verification.attempt
  ) {
    return verification.attempt;
  }

  return (
    await this.attemptRepository.findOne({
      where: {
        id: attempt.id,
      },
    })
  ) || attempt;
}

 private async validateCurrentAttempt(
  attempt: MeetingAssignmentAttempt,
  incomingPhone: string,
  whatsappRespondedAt: Date | null,
) {
    const phone =
      this.normalizePhone(
        incomingPhone,
      );

    if (
      !/^[6-9]\d{9}$/.test(phone) ||
      phone !==
        this.normalizePhone(
          attempt.managerPhone,
        )
    ) {
      return {
        valid: false,

        reason:
          'WHATSAPP_SENDER_MISMATCH',
      };
    }

    if (
      !attempt.isCurrentAssignment ||
      attempt.responseStatus !==
        MeetingAssignmentResponseStatus.PENDING
    ) {
      return {
        valid: false,

        reason:
          'ASSIGNMENT_ALREADY_PROCESSED',
      };
    }

    if (
      attempt.settingsSnapshot
        ?.whatsappResponseEnabled !== true
    ) {
      return {
        valid: false,

        reason:
          'ASSIGNMENT_WHATSAPP_DISABLED',
      };
    }

    if (
      !attempt.whatsappMessageId ||
      !attempt.whatsappSentAt ||
      !attempt.responseDeadlineAt
    ) {
      return {
        valid: false,

        reason:
          'RESPONSE_TIMER_NOT_STARTED',
      };
    }

    if (
  !whatsappRespondedAt ||
  !Number.isFinite(
    whatsappRespondedAt.getTime(),
  ) ||
  whatsappRespondedAt.getTime() >
    Date.now()
) {
  return {
    valid: false,

    reason:
      'INVALID_WHATSAPP_RESPONSE_TIMESTAMP',
  };
}

const earliestResponseTimestamp =
  Math.floor(
    new Date(
      attempt.whatsappSentAt,
    ).getTime() / 1000,
  ) * 1000;

if (
  whatsappRespondedAt.getTime() <
    earliestResponseTimestamp
) {
  return {
    valid: false,

    reason:
      'WHATSAPP_RESPONSE_BEFORE_ASSIGNMENT',
  };
}

if (
  whatsappRespondedAt.getTime() >=
  new Date(
    attempt.responseDeadlineAt,
  ).getTime()
) {
  return {
    valid: false,

    reason:
      'RESPONSE_DEADLINE_EXPIRED',
  };
}

    const meeting =
      await this.meetingRepository
        .createQueryBuilder('m')
        .where(
          'COALESCE(m."meetingGroupId", m.id) = :groupId',
          {
            groupId:
              attempt.meetingGroupId,
          },
        )
        .orderBy('m.id', 'DESC')
        .getOne();

    if (
      !meeting ||
      meeting.meetingCategory !==
        MeetingCategory.COMPANY_MEETING ||
      meeting.status !==
        MeetingStatus.SCHEDULED ||
      meeting.solarStoreId ||
      meeting.convertToProject ||
      Number(meeting.assignedTo) !==
        attempt.managerUserId
    ) {
      return {
        valid: false,

        reason:
          'MEETING_IS_NO_LONGER_ELIGIBLE',
      };
    }

    return {
      valid: true,
      reason: 'VALID_ASSIGNMENT',
    };
  }

  private async notifyForwardedAssignment(
    result: {
      notificationRequired?: boolean;
      attempt?: {
        id: number;
      };
    },
  ) {
    if (
      !result.notificationRequired ||
      !result.attempt?.id
    ) {
      return null;
    }

    try {
      return await this.notificationService
        .notifyAssignment(
          result.attempt.id,
        );
    } catch (error: any) {
      this.logger.error(
        `Forwarded assignment ${result.attempt.id}: ${
          error?.message || error
        }`,
      );

      return {
        notified: false,

        reason:
          'FORWARDED_NOTIFICATION_FAILED',
      };
    }
  }

  async handleIncomingMessage(
    message: Record<string, any>,
  ) {
    const incomingMessageId =
      String(message?.id || '').trim();

    const incomingPhone =
      String(message?.from || '').trim();

    const contextMessageId =
      String(
        message?.context?.id || '',
      ).trim();

    const messageType =
      String(message?.type || '');

      const whatsappRespondedAt =
  parseMeetingWhatsappTimestamp(
    message?.timestamp,
  );

    let buttonPayload = '';

    if (messageType === 'button') {
      buttonPayload = String(
        message?.button?.payload || '',
      ).trim();
    }

    if (
      messageType === 'interactive' &&
      message?.interactive?.type ===
        'button_reply'
    ) {
      buttonPayload = String(
        message?.interactive
          ?.button_reply?.id || '',
      ).trim();
    }

    const buttonMatch =
      /^(MMA_ACCEPT|MMA_REJECT):([1-9]\d*)$/
        .exec(buttonPayload);

    const textBody =
      messageType === 'text'
        ? String(
            message?.text?.body || '',
          ).trim()
        : '';

    /*
     * Ignore unrelated WhatsApp messages.
     */
    if (
      !buttonMatch &&
      !(textBody && contextMessageId)
    ) {
      return {
        handled: false,

        reason:
          'NOT_MEETING_ASSIGNMENT_RESPONSE',
      };
    }

    if (
      !incomingMessageId ||
      !incomingPhone ||
      !contextMessageId
    ) {
      return {
        handled: false,

        reason:
          'INCOMPLETE_WHATSAPP_RESPONSE',
      };
    }

    const settings =
      await this.settingsService
        .getSettings();

    if (
      !settings.isEnabled ||
      !settings.whatsappResponseEnabled
    ) {
      return {
        handled: false,

        reason:
          'MEETING_WHATSAPP_RESPONSE_DISABLED',
      };
    }

    /*
     * ACCEPT / REJECT BUTTON RESPONSE
     */
    if (buttonMatch) {
      const action = buttonMatch[1];

      const attemptId =
        Number(buttonMatch[2]);

      if (
        !Number.isSafeInteger(attemptId) ||
        attemptId <= 0
      ) {
        return {
          handled: false,

          reason:
            'INVALID_ASSIGNMENT_ATTEMPT_ID',
        };
      }

      let attempt =
        await this.attemptRepository
          .findOne({
            where: {
              id: attemptId,
            },
          });

      if (!attempt) {
        return {
          handled: false,

          reason:
            'ASSIGNMENT_ATTEMPT_NOT_FOUND',
        };
      }

      if (
        !attempt.whatsappMessageId ||
        attempt.whatsappMessageId !==
          contextMessageId
      ) {
        return {
          handled: false,

          reason:
            'ORIGINAL_ASSIGNMENT_MESSAGE_MISMATCH',
        };
      }

      if (
  this.normalizePhone(incomingPhone) !==
  this.normalizePhone(
    attempt.managerPhone,
  )
) {
  return {
    handled: false,

    reason:
      'WHATSAPP_SENDER_MISMATCH',
  };
}

attempt =
  await this.refreshAttemptDeadline(
    attempt,
  );

      const validation =
        await this.validateCurrentAttempt(
  attempt,
  incomingPhone,
  whatsappRespondedAt,
);

      if (!validation.valid) {
        return {
          handled: false,

          reason: validation.reason,
        };
      }

      /*
       * ACCEPT
       */
      if (action === 'MMA_ACCEPT') {
        return this.assignmentService
          .processAssignmentResponse(
            attempt.id,
            {
              response: 'ACCEPTED',

              source: 'WHATSAPP',

              whatsappPhone:
                incomingPhone,

              originalWhatsappMessageId:
                contextMessageId,

              incomingWhatsappMessageId:
                incomingMessageId,

                whatsappRespondedAt:
  whatsappRespondedAt || undefined,
            },
          );
      }

      /*
       * REJECT BUTTON
       *
       * The assignment remains pending
       * until the reason is received.
       */
      if (
        attempt.rejectionReasonPromptMessageId
      ) {
        return {
          handled: true,

          reason:
            'REJECTION_REASON_ALREADY_REQUESTED',

          attemptId: attempt.id,
        };
      }

     if (!whatsappRespondedAt) {
  return {
    handled: false,

    reason:
      'INVALID_WHATSAPP_RESPONSE_TIMESTAMP',

    attemptId:
      attempt.id,
  };
}

const rejectionRequest =
  await this.assignmentService
    .registerRejectionRequest(
      attempt.id,
      {
        whatsappPhone:
          incomingPhone,

        originalWhatsappMessageId:
          contextMessageId,

        incomingWhatsappMessageId:
          incomingMessageId,

        whatsappRespondedAt,
      },
    );

if (!rejectionRequest.registered) {
  return {
    handled: false,

    reason:
      rejectionRequest.reason,

    attemptId:
      attempt.id,
  };
}

     const prompt =
  await this.whatsappService
    .sendMeetingAssignmentRejectionPrompt({
      attemptId: attempt.id,

      meetingId:
        attempt.meetingId,

      managerPhone:
        attempt.managerPhone,

      managerName:
        attempt.managerName,
    })
    .catch((error: unknown) => {
      const reason =
        error instanceof Error
          ? error.message
          : String(
              error ||
                'REJECTION_PROMPT_SEND_FAILED',
            );

      return {
        sent: false,

        reason,

        whatsappLogId: undefined,

        whatsappMessageId: undefined,

        whatsappSentAt: undefined,
      };
    });

      if (
  !prompt.sent ||
  !prompt.whatsappLogId ||
  !prompt.whatsappMessageId ||
  !prompt.whatsappSentAt
) {
  const failureReason =
    prompt.reason ||
    'REJECTION_PROMPT_FAILED';

  await this.assignmentService
    .recordRejectionPromptFailure(
      attempt.id,
      failureReason,
    );

  this.logger.warn(
    `Rejection prompt failed for assignment ${attempt.id}: ${failureReason}`,
  );

  return {
    handled: false,

    reason:
      failureReason,

    attemptId: attempt.id,
  };
}

      const registration =
        await this.assignmentService
          .registerRejectionReasonPrompt(
            attempt.id,
            {
              whatsappPhone:
                incomingPhone,

              originalWhatsappMessageId:
                contextMessageId,

              promptLogId:
                prompt.whatsappLogId,

              promptMessageId:
                prompt.whatsappMessageId,

              requestedAt:
                prompt.whatsappSentAt,
            },
          );

      return {
        handled:
          registration.registered,

        reason:
          registration.reason,

        attemptId:
          attempt.id,
      };
    }

    /*
     * REJECTION REASON TEXT RESPONSE
     */
    let attempt =
  await this.attemptRepository
    .findOne({
      where: {
        rejectionReasonPromptMessageId:
          contextMessageId,
      },
    });

    if (!attempt) {
      return {
        handled: false,

        reason:
          'NOT_MEETING_REJECTION_REASON',
      };
    }

    if (
  this.normalizePhone(incomingPhone) !==
  this.normalizePhone(
    attempt.managerPhone,
  )
) {
  return {
    handled: false,

    reason:
      'WHATSAPP_SENDER_MISMATCH',
  };
}

attempt =
  await this.refreshAttemptDeadline(
    attempt,
  );

    const validation =
      await this.validateCurrentAttempt(
  attempt,
  incomingPhone,
  whatsappRespondedAt,
);

    if (!validation.valid) {
      return {
        handled: false,

        reason:
          validation.reason,
      };
    }

    if (
      !textBody ||
      textBody.length > 5000
    ) {
      return {
        handled: false,

        reason:
          'INVALID_REJECTION_REASON',
      };
    }

    const result =
      await this.assignmentService
        .processAssignmentResponse(
          attempt.id,
          {
            response: 'REJECTED',

            source: 'WHATSAPP',

            whatsappPhone:
              incomingPhone,

            originalWhatsappMessageId:
              attempt.whatsappMessageId!,

            rejectionReason:
              textBody,

            rejectionReasonPromptMessageId:
              contextMessageId,

            incomingWhatsappMessageId:
              incomingMessageId,

              whatsappRespondedAt:
  whatsappRespondedAt || undefined,
          },
        );

    let forwardingNotification: unknown =
      null;

    if (
      result.handled &&
      'notificationRequired' in result &&
      result.notificationRequired &&
      'attempt' in result &&
      result.attempt
    ) {
      forwardingNotification =
        await this.notifyForwardedAssignment({
          notificationRequired: true,

          attempt: result.attempt,
        });
    }

    return {
      ...result,

      forwardingNotification,
    };
  }
}