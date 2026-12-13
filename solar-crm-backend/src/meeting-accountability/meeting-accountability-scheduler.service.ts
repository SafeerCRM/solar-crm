import {
  Injectable,
  Logger,
} from '@nestjs/common';

import {
  Cron,
} from '@nestjs/schedule';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
} from 'typeorm';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
  MeetingAssignmentActivityStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingAssignmentRecoveryService,
} from './meeting-assignment-recovery.service';

import {
  MeetingIncomingResponseRecoveryService,
} from './meeting-incoming-response-recovery.service';

import {
  MeetingAssignmentNotificationService,
} from './meeting-assignment-notification.service';

import {
  MeetingStaffPenaltyLinkageService,
} from './meeting-staff-penalty-linkage.service';

@Injectable()
export class MeetingAccountabilitySchedulerService {
  private readonly logger = new Logger(
    MeetingAccountabilitySchedulerService.name,
  );

  private isRunning = false;

  private lastProcessedAttemptId = 0;
  private lastProcessedActivityAttemptId = 0;

  constructor(
    @InjectRepository(MeetingAssignmentAttempt)
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,

    private readonly assignmentService:
      MeetingAssignmentService,

    private readonly recoveryService:
      MeetingAssignmentRecoveryService,

    private readonly incomingRecoveryService:
      MeetingIncomingResponseRecoveryService,

    private readonly notificationService:
      MeetingAssignmentNotificationService,

    private readonly penaltyLinkageService:
      MeetingStaffPenaltyLinkageService,
  ) {}

  private async notifyForwardedAttempt(
  result: {
    notificationRequired?: boolean;
    attempt?: { id: number } | null;
  },
): Promise<void> {
  if (
    !result.notificationRequired ||
    !result.attempt
  ) {
    return;
  }

  try {
    await this.notificationService
      .notifyAssignment(
        result.attempt.id,
      );
  } catch (error: unknown) {
    this.logger.error(
      `Forwarded assignment ${result.attempt.id} notification failed: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`,
    );
  }
}

  private async processPendingAttempt(
  attemptId: number,
) {
  let attempt =
    await this.attemptRepository.findOne({
      where: {
        id: attemptId,
      },
    });

  if (
    !attempt ||
    !attempt.isCurrentAssignment ||
    attempt.responseStatus !==
      MeetingAssignmentResponseStatus.PENDING
  ) {
    return {
      timedOut: false,
      escalated: false,

      reason:
        'ASSIGNMENT_NO_LONGER_PENDING',
    };
  }

  /*
   * Recover or initiate a notification
   * if the assignment was committed but
   * its WhatsApp notification was not.
   */
  if (!attempt.whatsappMessageId) {
    await this.notificationService
      .notifyAssignment(attemptId);
  }

  attempt =
    await this.attemptRepository.findOne({
      where: {
        id: attemptId,
      },
    });

  if (
    !attempt ||
    !attempt.isCurrentAssignment ||
    attempt.responseStatus !==
      MeetingAssignmentResponseStatus.PENDING
  ) {
    return {
      timedOut: false,
      escalated: false,

      reason:
        'ASSIGNMENT_NO_LONGER_PENDING',
    };
  }

  /*
   * Process delivery and incoming replies
   * whenever a notification is registered.
   */
  if (attempt.whatsappMessageId) {
    await this.assignmentService
      .verifyAndRefreshDeliveryDeadline(
        attemptId,
      );

    await this.incomingRecoveryService
      .recoverAttemptResponses(
        attemptId,
      );

    /*
     * The first recovery may have
     * registered a rejection reason prompt.
     */
    await this.incomingRecoveryService
      .recoverAttemptResponses(
        attemptId,
      );
  }

  const currentAttempt =
    await this.attemptRepository.findOne({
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
    return {
      timedOut: false,
      escalated: false,

      reason:
        'ASSIGNMENT_RESPONSE_RECOVERED',
    };
  }

  const verification =
    await this.assignmentService
      .verifyAndRefreshDeliveryDeadline(
        attemptId,
      );

  /*
   * If delivery cannot be confirmed,
   * evaluate technical failure escalation
   * instead of applying a staff penalty.
   */
  if (
    !verification.verified ||
    !('responseDeadlineAt' in verification) ||
    !verification.responseDeadlineAt
  ) {
    const escalation =
      await this.assignmentService
        .escalateNotificationFailure(
          attemptId,
        );

    if (escalation.handled) {
  if (
    'notificationRequired' in escalation &&
    'attempt' in escalation
  ) {
    await this.notifyForwardedAttempt({
      notificationRequired:
        escalation.notificationRequired,

      attempt:
        escalation.attempt,
    });
  }

  return {
    timedOut: false,
    escalated: true,

    reason:
      escalation.reason,
  };
}

    return {
      timedOut: false,
      escalated: false,

      reason:
        escalation.reason,
    };
  }

  const responseDeadlineAt =
    new Date(
      verification.responseDeadlineAt,
    );

  if (
    responseDeadlineAt.getTime() >
    Date.now()
  ) {
    return {
      timedOut: false,
      escalated: false,

      reason:
        'RESPONSE_DEADLINE_NOT_REACHED',
    };
  }

  /*
   * Final timeout processing verifies
   * delivery, deadline, incoming responses
   * and current ownership transactionally.
   */
  const result =
    await this.assignmentService
      .processAssignmentResponse(
        attemptId,
        {
          response: 'TIMED_OUT',

          source: 'SYSTEM',
        },
      );

  if (!result.handled) {
    return {
      timedOut: false,
      escalated: false,

      reason:
        result.reason,
    };
  }

  await this.notifyForwardedAttempt(
    result,
  );

  return {
    timedOut: true,
    escalated: false,

    reason:
      result.reason,
  };
}

private async processPendingActivities() {
  const now = new Date();

  const getBatch = async (
    lastId: number,
  ) => {
    return this.attemptRepository
      .createQueryBuilder('a')
      .where(
        'a."isCurrentAssignment" = true',
      )
      .andWhere(
        'a."responseStatus" = :responseStatus',
        {
          responseStatus:
            MeetingAssignmentResponseStatus
              .ACCEPTED,
        },
      )
      .andWhere(
        'a."activityStatus" = :activityStatus',
        {
          activityStatus:
            MeetingAssignmentActivityStatus
              .PENDING,
        },
      )
      .andWhere(
        'a."activityDeadlineAt" IS NOT NULL',
      )
      .andWhere(
        'a."activityDeadlineAt" < :now',
        { now },
      )
      .andWhere(
        'a.id > :lastId',
        { lastId },
      )
      .orderBy('a.id', 'ASC')
      .take(100)
      .getMany();
  };

  let attempts = await getBatch(
    this.lastProcessedActivityAttemptId,
  );

  if (
    attempts.length === 0 &&
    this.lastProcessedActivityAttemptId > 0
  ) {
    this.lastProcessedActivityAttemptId = 0;

    attempts = await getBatch(0);
  }

  let processed = 0;

  let recovered = 0;

  let missed = 0;

  let penaltiesCreated = 0;

  for (const attempt of attempts) {
    this.lastProcessedActivityAttemptId =
      attempt.id;

    processed++;

    try {
      const result =
        await this.assignmentService
          .processMissedMeetingActivity(
            attempt.id,
          );

      if (!result.handled) {
        continue;
      }

      if (
        result.reason ===
        'MEETING_ACTIVITY_RECOVERED'
      ) {
        recovered++;
      }

      if (
        result.reason ===
        'MEETING_ACTIVITY_MISSED'
      ) {
        missed++;
      }

      if (
        'penaltyCreated' in result &&
        result.penaltyCreated
      ) {
        penaltiesCreated++;
      }
    } catch (error: unknown) {
      this.logger.error(
        `Meeting activity ${attempt.id} processing failed: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    }
  }

  return {
    processed,

    recovered,

    missed,

    penaltiesCreated,
  };
}

  @Cron('* * * * *', {
    name: 'meeting-accountability-scheduler',

    timeZone: 'Asia/Kolkata',
  })
  async runScheduler() {
    if (this.isRunning) {
      return;
    }

    this.isRunning = true;

    try {
      const settings =
        await this.settingsService
          .getSettings();

      if (!settings.isEnabled) {
        return;
      }

      let processed = 0;
let timedOut = 0;
let escalated = 0;

      if (
        settings.whatsappResponseEnabled
      ) {
        /*
         * Recover outgoing notifications
         * before examining incoming replies.
         */
        await this.recoveryService
          .recoverPendingNotifications(50);

        /*
         * Process pending attempts in
         * rotating batches to avoid older
         * undelivered assignments blocking
         * all newer assignments.
         */
        let attempts =
          await this.attemptRepository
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
              'a.id > :lastId',
              {
                lastId:
                  this.lastProcessedAttemptId,
              },
            )
            .orderBy('a.id', 'ASC')
            .take(100)
            .getMany();

        if (
          attempts.length === 0 &&
          this.lastProcessedAttemptId > 0
        ) {
          this.lastProcessedAttemptId = 0;

          attempts =
            await this.attemptRepository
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
              .orderBy('a.id', 'ASC')
              .take(100)
              .getMany();
        }

        for (const attempt of attempts) {
          this.lastProcessedAttemptId =
            attempt.id;

          processed++;

          try {
            const result =
              await this.processPendingAttempt(
                attempt.id,
              );

            if (result.timedOut) {
              timedOut++;
            }

            if (result.escalated) {
  escalated++;
}
          } catch (error: unknown) {
            this.logger.error(
              `Assignment ${attempt.id} processing failed: ${
                error instanceof Error
                  ? error.message
                  : String(error)
              }`,
            );
          }
        }
      }

      /*
 * Process expired meeting activity deadlines.
 * Persistent activity evidence is checked
 * before any inactivity penalty is created.
 */
const activityResult =
  await this.processPendingActivities();

if (
  activityResult.recovered > 0 ||
  activityResult.missed > 0 ||
  activityResult.penaltiesCreated > 0
) {
  this.logger.log(
    `Meeting activity: processed=${activityResult.processed}, recovered=${activityResult.recovered}, missed=${activityResult.missed}, penaltiesCreated=${activityResult.penaltiesCreated}`,
  );
}

      /*
       * Process pending financial penalties
       * independently of WhatsApp responses.
       */
      if (
        settings.payrollIntegrationEnabled
      ) {
        await this.penaltyLinkageService
          .processPendingPenalties(50);
      }

      if (
  timedOut > 0 ||
  escalated > 0
) {
  this.logger.log(
    `Meeting accountability: processed=${processed}, timedOut=${timedOut}, notificationEscalations=${escalated}`,
  );
}
    } catch (error: unknown) {
      this.logger.error(
        `Meeting accountability scheduler failed: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    } finally {
      this.isRunning = false;
    }
  }
}