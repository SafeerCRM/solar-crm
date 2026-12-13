import {
  Injectable,
  Logger,
  BadRequestException,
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
  MeetingAssignmentHistory,
  MeetingAssignmentHistoryEvent,
} from './meeting-assignment-history.entity';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

@Injectable()
export class MeetingAssignmentNotificationService {
  private readonly logger = new Logger(
    MeetingAssignmentNotificationService.name,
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

    private readonly settingsService:
      MeetingAccountabilitySettingsService,
  ) {}

  private async recordNotificationFailure(
    attemptId: number,
    reason: string,
  ) {
    return this.attemptRepository.manager
      .transaction(async (tx) => {
        const attempt =
          await tx
            .getRepository(
              MeetingAssignmentAttempt,
            )
            .findOne({
              where: {
                id: attemptId,
              },

              lock: {
                mode: 'pessimistic_write',
              },
            });

        if (
          !attempt ||
          !attempt.isCurrentAssignment ||
          attempt.responseStatus !==
            MeetingAssignmentResponseStatus.PENDING ||
          attempt.whatsappMessageId
        ) {
          return;
        }

        const historyRepo =
          tx.getRepository(
            MeetingAssignmentHistory,
          );

        const previousFailure =
          await historyRepo.findOne({
            where: {
              attemptId: attempt.id,

              eventType:
                MeetingAssignmentHistoryEvent
                  .WHATSAPP_FAILED,
            },

            order: {
              id: 'DESC',
            },
          });

        const failureReason =
          String(
            reason ||
              'UNKNOWN_NOTIFICATION_FAILURE',
          ).slice(0, 2000);

          const now = new Date();

if (!attempt.notificationFailedAt) {
  attempt.notificationFailedAt = now;
}

attempt.notificationFailureReason =
  failureReason;

attempt.notificationLastAttemptAt =
  now;

await tx
  .getRepository(
    MeetingAssignmentAttempt,
  )
  .save(attempt);

        if (
          previousFailure?.metadata
            ?.failureReason === failureReason
        ) {
          return;
        }

        const history =
          historyRepo.create({
            meetingId:
              attempt.meetingId,

            meetingGroupId:
              attempt.meetingGroupId,

            assignmentCycleId:
              attempt.assignmentCycleId,

            attemptId:
              attempt.id,

            managerUserId:
              attempt.managerUserId,

            managerName:
              attempt.managerName,

            eventType:
              MeetingAssignmentHistoryEvent
                .WHATSAPP_FAILED,

            eventSource: 'SYSTEM',

            performedBy: null,

            performedByName: 'SYSTEM',

            previousStatus:
              attempt.responseStatus,

            newStatus:
              attempt.responseStatus,

            remarks:
              'Assignment notification could not be confirmed. Response timer was not started.',

            metadata: {
              failureReason,

              responseTimerStarted: false,
            },
          });

        await historyRepo.save(history);
      });
  }

  async notifyAssignment(
    attemptId: number,
  ) {
    if (
      !Number.isSafeInteger(attemptId) ||
      attemptId <= 0
    ) {
      throw new BadRequestException(
        'Invalid assignment attempt ID',
      );
    }

    const settings =
      await this.settingsService
        .getSettings();

    if (
      !settings.isEnabled ||
      !settings.whatsappResponseEnabled
    ) {
      return {
        notified: false,

        reason:
          'MEETING_ACCOUNTABILITY_WHATSAPP_DISABLED',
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
        notified: false,

        reason:
          'ASSIGNMENT_ATTEMPT_NOT_FOUND',
      };
    }

    if (
      !attempt.isCurrentAssignment ||
      attempt.responseStatus !==
        MeetingAssignmentResponseStatus.PENDING
    ) {
      return {
        notified: false,

        reason:
          'ASSIGNMENT_IS_NOT_CURRENT',
      };
    }

    if (
      attempt.whatsappMessageId &&
      attempt.whatsappSentAt &&
      attempt.responseDeadlineAt
    ) {
      return {
        notified: true,

        reason:
          'NOTIFICATION_ALREADY_REGISTERED',

        attempt,
      };
    }

    if (
      attempt.settingsSnapshot
        ?.whatsappResponseEnabled !== true
    ) {
      return {
        notified: false,

        reason:
          'ASSIGNMENT_WHATSAPP_DISABLED',
      };
    }

    /*
     * Verify current meeting ownership
     * using the latest meeting version.
     */
    const currentMeeting =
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
      !currentMeeting ||
      currentMeeting.meetingCategory !==
        MeetingCategory.COMPANY_MEETING ||
      currentMeeting.status !==
        MeetingStatus.SCHEDULED ||
      currentMeeting.solarStoreId ||
      currentMeeting.convertToProject ||
      Number(currentMeeting.assignedTo) !==
        attempt.managerUserId
    ) {
      return {
        notified: false,

        reason:
          'MEETING_IS_NO_LONGER_ELIGIBLE',
      };
    }

    // Prefer the original assigned meeting when it
// still exists and belongs to the correct manager.
// Otherwise use the latest surviving meeting.
const assignedMeeting =
  await this.meetingRepository.findOne({
    where: {
      id: attempt.meetingId,
    },
  });

const notificationMeetingId =
  assignedMeeting &&
  Number(
    assignedMeeting.meetingGroupId ||
      assignedMeeting.id,
  ) === attempt.meetingGroupId &&
  Number(assignedMeeting.assignedTo) ===
    attempt.managerUserId
    ? assignedMeeting.id
    : currentMeeting.id;

    try {
      const result =
  await this.whatsappService
    .sendMeetingManagerAssignmentResponse(
  {
    ...currentMeeting,

    id: notificationMeetingId,

    meetingGroupId:
      attempt.meetingGroupId,
  },
  attempt,
);

      if (
        !result.sent ||
        !result.whatsappLogId ||
        !result.whatsappMessageId ||
        !result.whatsappSentAt
      ) {
        const reason =
          result.reason ||
          'WHATSAPP_NOTIFICATION_NOT_CONFIRMED';

        await this.recordNotificationFailure(
          attempt.id,
          reason,
        );

        return {
          notified: false,
          reason,
        };
      }

      const registration =
        await this.assignmentService
          .registerAssignmentNotification(
            attempt.id,
            {
              whatsappLogId:
                result.whatsappLogId,

              whatsappMessageId:
                result.whatsappMessageId,

              whatsappSentAt:
                result.whatsappSentAt,
            },
          );

      if (!registration.registered) {
        this.logger.warn(
          `Assignment ${attempt.id}: WhatsApp sent but registration skipped: ${registration.reason}`,
        );

        return {
          notified: false,

          whatsappSent: true,

          reason:
            registration.reason,
        };
      }

      return {
        notified: true,

        reason:
          registration.reason,

        attempt:
          registration.attempt,
      };
    } catch (error: any) {
      const reason = String(
        error?.message ||
          'ASSIGNMENT_NOTIFICATION_FAILED',
      ).slice(0, 2000);

      this.logger.error(
        `Assignment ${attempt.id}: ${reason}`,
      );

      await this.recordNotificationFailure(
        attempt.id,
        reason,
      );

      return {
        notified: false,
        reason,
      };
    }
  }
}