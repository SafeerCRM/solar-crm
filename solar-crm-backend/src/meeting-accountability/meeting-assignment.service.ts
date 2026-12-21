import { MeetingGeographyService } from './meeting-geography.service';

import {
  consumeMeetingRoundRobinPosition,
  type MeetingRoundRobinMetadata,
} from './meeting-round-robin.util';

import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';

import {
  Repository,
  EntityManager,
} from 'typeorm';

import { randomUUID } from 'crypto';

import {
  Meeting,
  MeetingStatus,
  MeetingCategory,
} from '../meeting/meeting.entity';

import { Lead } from '../leads/lead.entity';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

import {
  MeetingCityResolutionService,
} from './meeting-city-resolution.service';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
  MeetingRejectionReviewStatus,
  MeetingAssignmentActivityStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentHistory,
  MeetingAssignmentHistoryEvent,
} from './meeting-assignment-history.entity';

import {
  MeetingAccountabilityDeadlineService,
} from './meeting-accountability-deadline.service';

import {
  MeetingAccountabilityPenaltyService,
} from './meeting-accountability-penalty.service';

import {
  MeetingAccountabilityPenaltyType,
} from './meeting-accountability-penalty.entity';

import {
  MeetingAssignmentDeliveryService,
} from './meeting-assignment-delivery.service';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
} from '../whatsapp/whatsapp-message.entity';

import {
  parseMeetingWhatsappTimestamp,
} from './meeting-whatsapp-timestamp.util';

import {
  MeetingActivityEvent,
} from './meeting-activity-event.entity';

@Injectable()
export class MeetingAssignmentService {
  constructor(
    private readonly meetingGeographyService: MeetingGeographyService,

    @InjectRepository(Meeting)
    private readonly meetingRepository:
      Repository<Meeting>,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,

    private readonly cityConfigurationService:
      MeetingCityConfigurationService,

    private readonly cityResolutionService:
      MeetingCityResolutionService,

      private readonly deadlineService:
  MeetingAccountabilityDeadlineService,

  private readonly penaltyService:
  MeetingAccountabilityPenaltyService,

  private readonly deliveryService:
  MeetingAssignmentDeliveryService,
  ) {}

  private async findUnprocessedTimelyResponse(
  tx: EntityManager,
  attempt: MeetingAssignmentAttempt,
) {
  if (
    !attempt.whatsappMessageId ||
    !attempt.whatsappSentAt ||
    !attempt.responseDeadlineAt
  ) {
    return null;
  }

  const normalizePhone = (
    value: unknown,
  ): string => {
    const digits = String(value || '')
      .replace(/\D/g, '');

    return digits.length === 12 &&
      digits.startsWith('91')
      ? digits.slice(2)
      : digits;
  };

  const contextIds = [
    attempt.whatsappMessageId,
    attempt.rejectionReasonPromptMessageId,
  ].filter(
    (value): value is string =>
      Boolean(value),
  );

  const messages =
    await tx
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
    normalizePhone(
      attempt.managerPhone,
    );

  const earliestResponseAt =
    Math.floor(
      new Date(
        attempt.whatsappSentAt,
      ).getTime() / 1000,
    ) * 1000;

  const responseDeadlineAt =
    new Date(
      attempt.responseDeadlineAt,
    ).getTime();

  for (const log of messages) {
    const payload =
      log.metaPayload as
        | Record<string, any>
        | null;

    if (!payload) {
      continue;
    }

    const messageId = String(
      payload.id || '',
    ).trim();

    if (
      !messageId ||
      messageId !== log.metaMessageId ||
      normalizePhone(log.recipientPhone) !==
        managerPhone ||
      normalizePhone(payload.from) !==
        managerPhone
    ) {
      continue;
    }

    if (
      messageId ===
        attempt.responseWhatsappMessageId ||
      messageId ===
        attempt.rejectionReasonMessageId ||
      messageId ===
        attempt.rejectionRequestMessageId
    ) {
      continue;
    }

    const respondedAt =
      parseMeetingWhatsappTimestamp(
        payload.timestamp,
      );

    if (
      !respondedAt ||
      respondedAt.getTime() <
        earliestResponseAt ||
      respondedAt.getTime() >=
        responseDeadlineAt
    ) {
      continue;
    }

    const contextMessageId =
      String(
        payload.context?.id || '',
      ).trim();

    let buttonPayload = '';

    if (payload.type === 'button') {
      buttonPayload = String(
        payload.button?.payload || '',
      ).trim();
    }

    if (
      payload.type === 'interactive' &&
      payload.interactive?.type ===
        'button_reply'
    ) {
      buttonPayload = String(
        payload.interactive
          ?.button_reply?.id || '',
      ).trim();
    }

    if (
      contextMessageId ===
        attempt.whatsappMessageId
    ) {
      const isAccept =
        buttonPayload ===
        `MMA_ACCEPT:${attempt.id}`;

      const isReject =
        buttonPayload ===
          `MMA_REJECT:${attempt.id}` &&
        !attempt.rejectionReasonRequestedAt;

      const originalDeadlineAt =
        new Date(
          attempt.responseDeadlineAt,
        ).getTime();

      // Accept uses the current response window.
      // Reject uses the current response window; repeated requests are blocked separately.
      if (
        isAccept ||
        (
          isReject &&
          respondedAt.getTime() <
            originalDeadlineAt
        )
      ) {
        return {
          messageId,

          whatsappLogId: log.id,

          respondedAt,

          responseType:
            isAccept
              ? 'ACCEPT'
              : 'REJECT_REQUEST',
        };
      }
    }

    if (
      attempt.rejectionReasonRequestedAt &&
      attempt.rejectionReasonPromptMessageId &&
      contextMessageId ===
        attempt.rejectionReasonPromptMessageId &&
      payload.type === 'text'
    ) {
      const rejectionReason =
        String(
          payload.text?.body || '',
        ).trim();

      if (
        rejectionReason &&
        rejectionReason.length <= 5000 &&
        respondedAt.getTime() >=
          attempt.rejectionReasonRequestedAt
            .getTime()
      ) {
        return {
          messageId,

          whatsappLogId: log.id,

          respondedAt,

          responseType:
            'REJECTION_REASON',
        };
      }
    }
  }

  return null;
}

private async recoverTimelyActivityEvidence(
  tx: EntityManager,
  attempt: MeetingAssignmentAttempt,
  meeting: Meeting,
): Promise<boolean> {
  if (
    !attempt.isCurrentAssignment ||
    attempt.responseStatus !==
      MeetingAssignmentResponseStatus.ACCEPTED ||
    attempt.activityStatus !==
      MeetingAssignmentActivityStatus.PENDING ||
    !attempt.acceptedAt ||
    !attempt.activityDeadlineAt
  ) {
    return false;
  }

  if (
    Number(meeting.assignedTo) !==
    attempt.managerUserId
  ) {
    return false;
  }

  const eventRepo =
    tx.getRepository(MeetingActivityEvent);

  const evidence =
    await eventRepo
      .createQueryBuilder('e')
      .where(
        'e."meetingGroupId" = :meetingGroupId',
        {
          meetingGroupId:
            attempt.meetingGroupId,
        },
      )
      .andWhere(
        'e."managerUserId" = :managerUserId',
        {
          managerUserId:
            attempt.managerUserId,
        },
      )
      .andWhere(
        'e."activityAt" >= :acceptedAt',
        {
          acceptedAt:
            attempt.acceptedAt,
        },
      )
      .andWhere(
        'e."activityAt" <= :deadlineAt',
        {
          deadlineAt:
            attempt.activityDeadlineAt,
        },
      )
      .andWhere(
        `(
          e."assignmentAttemptId" IS NULL
          OR e."assignmentAttemptId" = :attemptId
        )`,
        {
          attemptId: attempt.id,
        },
      )
      .orderBy('e."activityAt"', 'ASC')
      .addOrderBy('e.id', 'ASC')
      .setLock('pessimistic_write')
      .getOne();

  if (!evidence) {
    return false;
  }

  attempt.activityStatus =
    MeetingAssignmentActivityStatus.COMPLETED;

  attempt.firstActivityAt =
    evidence.activityAt;

  attempt.firstActivityType =
    evidence.activityType;

  attempt.firstActivityBy =
    evidence.managerUserId;

  attempt.firstActivityReferenceType =
    evidence.referenceType;

  attempt.firstActivityReferenceId =
    evidence.referenceId;

  await tx
    .getRepository(MeetingAssignmentAttempt)
    .save(attempt);

  evidence.assignmentAttemptId =
    attempt.id;

  evidence.processedAt =
    new Date();

  evidence.processingResult =
    'ACTIVITY_COMPLETED';

  evidence.processingError =
    null;

  await eventRepo.save(evidence);

  await this.writeHistory(tx, {
    meetingId: meeting.id,

    meetingGroupId:
      attempt.meetingGroupId,

    assignmentCycleId:
      attempt.assignmentCycleId,

    attemptId: attempt.id,

    managerUserId:
      attempt.managerUserId,

    managerName:
      attempt.managerName,

    eventType:
      MeetingAssignmentHistoryEvent
        .ACTIVITY_COMPLETED,

    eventSource: 'SYSTEM',

    performedBy:
      evidence.managerUserId,

    performedByName:
      evidence.managerName,

    previousStatus:
      MeetingAssignmentActivityStatus
        .PENDING,

    newStatus:
      MeetingAssignmentActivityStatus
        .COMPLETED,

    remarks:
      'Qualifying meeting activity recovered from persistent CRM activity evidence',

    metadata: {
      activityEventId:
        evidence.id,

      eventKey:
        evidence.eventKey,

      activityType:
        evidence.activityType,

      activityAt:
        evidence.activityAt.toISOString(),

      acceptedAt:
        attempt.acceptedAt.toISOString(),

      activityDeadlineAt:
        attempt.activityDeadlineAt
          .toISOString(),

      referenceType:
        evidence.referenceType,

      referenceId:
        evidence.referenceId,

      recoveredAt:
        new Date().toISOString(),
    },
  });

  return true;
}

async recordMeetingActivity(
  input: {
    meetingId: number;
    activityType: string;
    referenceType: string;
    referenceId: number | string;
    activityAt?: Date;
  },
  user: any,
) {
  const actor = this.getActor(user);

  if (!actor.id) {
    return {
      recorded: false,
      reason: 'INVALID_ACTIVITY_ACTOR',
    };
  }

  const meetingId = Number(
    input.meetingId,
  );

  if (
    !Number.isSafeInteger(meetingId) ||
    meetingId <= 0
  ) {
    return {
      recorded: false,
      reason: 'INVALID_MEETING_ID',
    };
  }

  const settings =
    await this.settingsService.getSettings();

  if (!settings.isEnabled) {
    return {
      recorded: false,
      reason: 'ACCOUNTABILITY_DISABLED',
    };
  }

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const currentSettings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (!currentSettings.isEnabled) {
        return {
          recorded: false,
          reason: 'ACCOUNTABILITY_DISABLED',
        };
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroup(
        tx,
        meetingId,
      );

      const attempt =
        await tx
          .getRepository(
            MeetingAssignmentAttempt,
          )
          .findOne({
            where: {
              meetingGroupId,
              isCurrentAssignment: true,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

      if (!attempt) {
        return {
          recorded: false,
          reason: 'NO_CURRENT_ASSIGNMENT',
        };
      }

      if (
        attempt.managerUserId !== actor.id ||
        Number(meeting.assignedTo) !== actor.id
      ) {
        return {
          recorded: false,
          reason: 'ACTIVITY_NOT_BY_ASSIGNED_MANAGER',
        };
      }

      if (
        attempt.activityStatus ===
        MeetingAssignmentActivityStatus.COMPLETED
      ) {
        return {
          recorded: false,
          reason: 'ACTIVITY_ALREADY_COMPLETED',
        };
      }

      const recovered =
        await this.recoverTimelyActivityEvidence(
          tx,

          attempt,

          meeting,
        );

      return {
        recorded: recovered,

        reason: recovered
          ? 'MEETING_ACTIVITY_COMPLETED'
          : 'NO_QUALIFYING_ACTIVITY_EVIDENCE',

        attempt,
      };
    });
}

async processMissedMeetingActivity(
  attemptId: number,
  existingTransaction?: EntityManager,
) {
  if (
  existingTransaction &&
  !existingTransaction.queryRunner
    ?.isTransactionActive
) {
  throw new Error(
    'Activity settlement requires an active transaction',
  );
}

if (!existingTransaction) {
  await this.settingsService.getSettings();
}

const executeActivitySettlement = async (
  tx: EntityManager,
) => {
      const settings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (!settings.isEnabled) {
        return {
          handled: false,
          reason: 'ACCOUNTABILITY_DISABLED',
        };
      }

      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const existing =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },
        });

      if (!existing) {
        return {
          handled: false,
          reason: 'ASSIGNMENT_NOT_FOUND',
        };
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroupById(
  tx,
  existing.meetingGroupId,
);

      const attempt =
        await attemptRepo.findOneOrFail({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.ACCEPTED ||
        attempt.activityStatus !==
          MeetingAssignmentActivityStatus.PENDING ||
        !attempt.activityDeadlineAt
      ) {
        return {
          handled: false,
          reason: 'ACTIVITY_NOT_PENDING',
        };
      }

      if (
        Number(meeting.assignedTo) !==
        attempt.managerUserId
      ) {
        return {
          handled: false,
          reason: 'MEETING_OWNERSHIP_CHANGED',
        };
      }

      const activityRecovered =
  await this.recoverTimelyActivityEvidence(
    tx,

    attempt,

    meeting,
  );

if (activityRecovered) {
  return {
    handled: true,

    reason:
      'MEETING_ACTIVITY_RECOVERED',

    attemptId:
      attempt.id,

    penaltyCreated:
      false,

    penaltyId:
      null,
  };
}

      const now = new Date();

      if (
        now.getTime() <=
        attempt.activityDeadlineAt.getTime()
      ) {
        return {
          handled: false,
          reason: 'ACTIVITY_DEADLINE_NOT_REACHED',
        };
      }

      attempt.activityStatus =
        MeetingAssignmentActivityStatus.MISSED;

      await attemptRepo.save(attempt);

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId,

        assignmentCycleId:
          attempt.assignmentCycleId,

        attemptId: attempt.id,

        managerUserId:
          attempt.managerUserId,

        managerName:
          attempt.managerName,

        eventType:
          MeetingAssignmentHistoryEvent
            .ACTIVITY_MISSED,

        eventSource: 'SYSTEM',

        performedBy: null,

        performedByName: 'SYSTEM',

        previousStatus:
          MeetingAssignmentActivityStatus
            .PENDING,

        newStatus:
          MeetingAssignmentActivityStatus
            .MISSED,

        remarks:
          'No qualifying meeting activity was recorded before the configured deadline',

        metadata: {
          acceptedAt:
            attempt.acceptedAt
              ?.toISOString() || null,

          activityDeadlineAt:
            attempt.activityDeadlineAt
              .toISOString(),

          processedAt:
            now.toISOString(),

          penaltyEnabled:
            settings.inactivityPenaltyEnabled,
        },
      });

      let penaltyCreated = false;

      let penaltyId: number | null = null;

      if (
        settings.inactivityPenaltyEnabled &&
        attempt.settingsSnapshot
          ?.inactivityPenaltyEnabled === true
      ) {
        const penaltyResult =
          await this.penaltyService
            .createPenaltyIncident(
              tx,

              attempt,

              MeetingAccountabilityPenaltyType
                .NO_DAILY_ACTIVITY,

              attempt.activityDeadlineAt,

              {
                id: null,
                name: 'SYSTEM',
              },
            );

        penaltyCreated =
          penaltyResult.created;

        penaltyId =
          penaltyResult.penalty?.id || null;
      }

    return {
  handled: true,

  reason:
    'MEETING_ACTIVITY_MISSED',

  attemptId: attempt.id,

  penaltyCreated,

  penaltyId,
};
  };

  if (existingTransaction) {
    return executeActivitySettlement(
      existingTransaction,
    );
  }

  return this.meetingRepository.manager
    .transaction(executeActivitySettlement);
}

  private getActor(user: any) {
    const id = Number(
      user?.id ||
      user?.userId ||
      user?.sub ||
      0,
    );

    return {
      id:
        Number.isSafeInteger(id) && id > 0
          ? id
          : null,

      name:
        String(
          user?.name ||
          user?.email ||
          'SYSTEM',
        ).slice(0, 255),
    };
  }

  private isEligibleMeeting(
    meeting: Meeting,
  ): boolean {
    return (
      meeting.meetingCategory ===
        MeetingCategory.COMPANY_MEETING &&
      meeting.status ===
        MeetingStatus.SCHEDULED &&
      !meeting.solarStoreId &&
      !meeting.convertToProject
    );
  }

  private createSettingsSnapshot(
    settings: MeetingAccountabilitySettings,
  ): Record<string, any> {
    return {
      timezone: settings.timezone,

      workingStartTime:
        settings.workingStartTime,

      workingEndTime:
        settings.workingEndTime,

      workingDays: [
        ...settings.workingDays,
      ],

      responseDeadlineMinutes:
        settings.responseDeadlineMinutes,

        notificationFailureEscalationEnabled:
  settings.notificationFailureEscalationEnabled,

notificationFailureEscalationMinutes:
  settings.notificationFailureEscalationMinutes,

      activityDeadlineTime:
        settings.activityDeadlineTime,

      whatsappResponseEnabled:
        settings.whatsappResponseEnabled,

      responseTimeoutPenaltyEnabled:
        settings.responseTimeoutPenaltyEnabled,

      responseTimeoutPenaltyAmount:
        settings.responseTimeoutPenaltyAmount,

      invalidRejectionPenaltyEnabled:
        settings.invalidRejectionPenaltyEnabled,

      invalidRejectionPenaltyAmount:
        settings.invalidRejectionPenaltyAmount,

      inactivityPenaltyEnabled:
        settings.inactivityPenaltyEnabled,

      inactivityPenaltyAmount:
        settings.inactivityPenaltyAmount,

      payrollIntegrationEnabled:
        settings.payrollIntegrationEnabled,

        responseTimeoutStaffPenaltyRuleId:
  settings.responseTimeoutStaffPenaltyRuleId,

invalidRejectionStaffPenaltyRuleId:
  settings.invalidRejectionStaffPenaltyRuleId,

inactivityStaffPenaltyRuleId:
  settings.inactivityStaffPenaltyRuleId,
    };
  }

  private async writeHistory(
    tx: EntityManager,
    data: Partial<MeetingAssignmentHistory>,
  ) {
    const repo = tx.getRepository(
      MeetingAssignmentHistory,
    );

    return repo.save(
      repo.create(data),
    );
  }

  private async findLatestMeetingInGroup(
  tx: EntityManager,
  meetingGroupId: number,
): Promise<Meeting | null> {
  return tx
    .getRepository(Meeting)
    .createQueryBuilder('m')
    .where(
      `COALESCE(
        m."meetingGroupId",
        m.id
      ) = :meetingGroupId`,
      { meetingGroupId },
    )
    .orderBy('m.id', 'DESC')
    .getOne();
}

private async lockMeetingGroupById(
  tx: EntityManager,
  meetingGroupId: number,
) {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Meeting group locking requires an active transaction',
    );
  }

  if (
    !Number.isSafeInteger(meetingGroupId) ||
    meetingGroupId <= 0
  ) {
    throw new BadRequestException(
      'Invalid meeting group ID',
    );
  }

  await tx.query(
    `
      SELECT pg_advisory_xact_lock(
        hashtextextended($1::text, 0)
      )
    `,
    [
      `MEETING_ACCOUNTABILITY_GROUP:${meetingGroupId}`,
    ],
  );

  const meeting =
    await tx
      .getRepository(Meeting)
      .createQueryBuilder('m')
      .where(
        `COALESCE(
          m."meetingGroupId",
          m.id
        ) = :meetingGroupId`,
        { meetingGroupId },
      )
      .orderBy('m.id', 'DESC')
      .setLock('pessimistic_write')
      .getOne();

  if (!meeting) {
    throw new NotFoundException(
      'No surviving meeting found in this group',
    );
  }

  return {
    meetingGroupId,
    meeting,
  };
}

  private async lockMeetingGroup(
    tx: EntityManager,
    meetingId: number,
  ) {
    const repo = tx.getRepository(Meeting);

    const requestedMeeting =
      await repo.findOne({
        where: { id: meetingId },
      });

    if (!requestedMeeting) {
      throw new NotFoundException(
        'Meeting not found',
      );
    }

    const meetingGroupId = Number(
      requestedMeeting.meetingGroupId ||
      requestedMeeting.id,
    );

    if (!tx.queryRunner?.isTransactionActive) {
  throw new Error(
    'Meeting group locking requires an active transaction',
  );
}

// Serialize accountability operations using the
// permanent meeting group identity, even if the
// original meeting record has been deleted.
await tx.query(
  `
    SELECT pg_advisory_xact_lock(
      hashtextextended($1::text, 0)
    )
  `,
  [
    `MEETING_ACCOUNTABILITY_GROUP:${meetingGroupId}`,
  ],
);

// Recheck the requested record after acquiring
// the group lock.
const lockedRequestedMeeting =
  await repo.findOne({
    where: {
      id: meetingId,
    },
    lock: {
      mode: 'pessimistic_write',
    },
  });

if (!lockedRequestedMeeting) {
  throw new NotFoundException(
    'Meeting no longer exists',
  );
}

if (
  Number(
    lockedRequestedMeeting.meetingGroupId ||
    lockedRequestedMeeting.id,
  ) !== meetingGroupId
) {
  throw new BadRequestException(
    'Meeting group has changed. Please refresh and retry.',
  );
}

    const latestMeeting =
      await repo
        .createQueryBuilder('m')
        .where(
          `COALESCE(
            m."meetingGroupId",
            m.id
          ) = :meetingGroupId`,
          { meetingGroupId },
        )
        .orderBy('m.id', 'DESC')
        .setLock('pessimistic_write')
        .getOne();

    if (!latestMeeting) {
      throw new NotFoundException(
        'Latest meeting not found',
      );
    }

    return {
      meetingGroupId,
      meeting: latestMeeting,
    };
  }

  private async updateMeetingOwnership(
    tx: EntityManager,
    meetingGroupId: number,
    managerUserId: number,
    managerName: string,
    actor: {
      id: number | null;
      name: string;
    },
  ) {
    const repo = tx.getRepository(Meeting);

    const updateData: Partial<Meeting> = {
      assignedTo: managerUserId,
      assignedToName: managerName,
      updatedByName: actor.name,
    };

    if (actor.id !== null) {
      updateData.updatedBy = actor.id;
    }

    await repo
      .createQueryBuilder()
      .update(Meeting)
      .set(updateData)
      .where(
        `COALESCE(
          "meetingGroupId",
          id
        ) = :meetingGroupId`,
        { meetingGroupId },
      )
      .execute();
  }

  async verifyAndRefreshDeliveryDeadline(
  attemptId: number,
  existingTransaction?: EntityManager,
) {
  if (
    existingTransaction &&
    !existingTransaction.queryRunner
      ?.isTransactionActive
  ) {
    throw new Error(
      'Delivery verification requires an active transaction',
    );
  }

  if (!existingTransaction) {
    await this.settingsService.getSettings();
  }

  const executeVerification = async (
    tx: EntityManager,
  ) => {
      const settings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (
        !settings.isEnabled ||
        !settings.whatsappResponseEnabled
      ) {
        return {
          verified: false,

          reason:
            'WHATSAPP_RESPONSE_DISABLED',
        };
      }

      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const initialAttempt =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },
        });

      if (!initialAttempt) {
        return {
          verified: false,

          reason:
            'ASSIGNMENT_ATTEMPT_NOT_FOUND',
        };
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroupById(
  tx,
  initialAttempt.meetingGroupId,
);

      const attempt =
        await attemptRepo.findOneOrFail({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING ||
        attempt.meetingGroupId !==
          meetingGroupId ||
        Number(meeting.assignedTo) !==
          attempt.managerUserId ||
        !this.isEligibleMeeting(meeting) ||
        attempt.settingsSnapshot
          ?.whatsappResponseEnabled !== true
      ) {
        return {
          verified: false,

          reason:
            'ASSIGNMENT_IS_NO_LONGER_CURRENT',
        };
      }

      if (
        !attempt.whatsappSentAt ||
        !attempt.responseDeadlineAt ||
        !attempt.whatsappMessageId ||
        !attempt.whatsappLogId
      ) {
        return {
          verified: false,

          reason:
            'ASSIGNMENT_NOTIFICATION_NOT_REGISTERED',
        };
      }

      const assignmentDelivery =
        await this.deliveryService
          .verifyAssignmentDelivery(
            attempt,
            tx,
          );

      if (
        !assignmentDelivery.confirmed ||
        !assignmentDelivery.deliveredAt
      ) {
        return {
          verified: false,

          reason:
            assignmentDelivery.reason,
        };
      }

      const snapshotSettings =
        Object.assign(
          new MeetingAccountabilitySettings(),
          attempt.settingsSnapshot,
        );

      const previousDeadline =
        new Date(
          attempt.responseDeadlineAt,
        );

      const previousAssignmentDelivery =
        attempt.whatsappDeliveredAt
          ?.getTime() || null;

      const previousPromptDelivery =
        attempt.rejectionPromptDeliveredAt
          ?.getTime() || null;

      const assignmentDeliveredAt =
        new Date(
          Math.max(
            new Date(
              attempt.whatsappSentAt,
            ).getTime(),

            new Date(
              assignmentDelivery.deliveredAt,
            ).getTime(),
          ),
        );

      attempt.whatsappDeliveredAt =
        assignmentDeliveredAt;

      let refreshedDeadline =
        this.deadlineService
          .calculateResponseDeadline(
            assignmentDeliveredAt,
            snapshotSettings,
          );

      if (
        attempt.rejectionReasonRequestedAt
      ) {
        const promptDelivery =
          await this.deliveryService
            .verifyRejectionPromptDelivery(
              attempt,
              tx,
            );

        if (
          !promptDelivery.confirmed ||
          !promptDelivery.deliveredAt
        ) {
          return {
            verified: false,

            reason:
              promptDelivery.reason,
          };
        }

        const promptDeliveredAt =
          new Date(
            Math.max(
              new Date(
                promptDelivery.deliveredAt,
              ).getTime(),

              new Date(
                attempt.rejectionReasonRequestedAt,
              ).getTime(),

              assignmentDeliveredAt.getTime(),
            ),
          );

        attempt.rejectionPromptDeliveredAt =
          promptDeliveredAt;

        const promptDeadline =
          this.deadlineService
            .calculateResponseDeadline(
              promptDeliveredAt,
              snapshotSettings,
            );

        refreshedDeadline =
          new Date(
            Math.max(
              refreshedDeadline.getTime(),
              promptDeadline.getTime(),
            ),
          );
      }

      attempt.responseDeadlineAt =
        new Date(
          Math.max(
            previousDeadline.getTime(),
            refreshedDeadline.getTime(),
          ),
        );

      const deadlineExtended =
        attempt.responseDeadlineAt.getTime() >
        previousDeadline.getTime();

      const deliveryChanged =
        previousAssignmentDelivery !==
          attempt.whatsappDeliveredAt
            ?.getTime() ||

        previousPromptDelivery !==
          (
            attempt.rejectionPromptDeliveredAt
              ?.getTime() || null
          );

      const firstVerification =
        !attempt.deliveryDeadlineVerifiedAt;

      if (
        firstVerification ||
        deadlineExtended ||
        deliveryChanged
      ) {
        if (
          !attempt.originalResponseDeadlineAt
        ) {
          attempt.originalResponseDeadlineAt =
            previousDeadline;
        }

        attempt.deliveryDeadlineVerifiedAt =
          new Date();

        await attemptRepo.save(attempt);

        await this.writeHistory(tx, {
          meetingId: meeting.id,

          meetingGroupId,

          assignmentCycleId:
            attempt.assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            attempt.managerUserId,

          managerName:
            attempt.managerName,

          eventType:
            MeetingAssignmentHistoryEvent
              .DELIVERY_DEADLINE_VERIFIED,

          eventSource: 'SYSTEM',

          performedBy: null,

          performedByName: 'SYSTEM',

          previousStatus:
            attempt.responseStatus,

          newStatus:
            attempt.responseStatus,

          remarks:
            'Response deadline verified against WhatsApp delivery timestamps',

          metadata: {
            whatsappSentAt:
              attempt.whatsappSentAt
                .toISOString(),

            whatsappDeliveredAt:
              attempt.whatsappDeliveredAt
                .toISOString(),

            rejectionPromptDeliveredAt:
              attempt.rejectionPromptDeliveredAt
                ?.toISOString() || null,

            originalResponseDeadlineAt:
              attempt.originalResponseDeadlineAt
                ?.toISOString() || null,

            previousResponseDeadlineAt:
              previousDeadline.toISOString(),

            responseDeadlineAt:
              attempt.responseDeadlineAt
                .toISOString(),

            deadlineExtended,
          },
        });
      }

     return {
  verified: true,

  reason:
    'DELIVERY_DEADLINE_VERIFIED',

  deadlineExtended,

  responseDeadlineAt:
    attempt.responseDeadlineAt,

  attempt,
};
  };

  if (existingTransaction) {
    return executeVerification(
      existingTransaction,
    );
  }

  return this.meetingRepository.manager
    .transaction(executeVerification);
}

  async registerAssignmentNotification(
  attemptId: number,
  notification: {
    whatsappLogId: number;
    whatsappMessageId: string;
    whatsappSentAt: Date | string;
  },
) {
  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0
  ) {
    throw new BadRequestException(
      'Invalid assignment attempt ID',
    );
  }

  const whatsappLogId = Number(
    notification.whatsappLogId,
  );

  const whatsappMessageId = String(
    notification.whatsappMessageId || '',
  ).trim();

  const whatsappSentAt = new Date(
    notification.whatsappSentAt,
  );

  if (
    !Number.isSafeInteger(whatsappLogId) ||
    whatsappLogId <= 0 ||
    !whatsappMessageId ||
    !Number.isFinite(
      whatsappSentAt.getTime(),
    )
  ) {
    throw new BadRequestException(
      'Invalid WhatsApp notification details',
    );
  }

  return this.meetingRepository
    .manager.transaction(
      async (tx) => {
        const attemptRepo =
          tx.getRepository(
            MeetingAssignmentAttempt,
          );

        const existing =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },
          });

        if (!existing) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        /*
         * Maintain the same locking order
         * as the assignment response engine.
         */
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

        // Use the permanent meeting group identity.
        // The original meeting may have been deleted.
        const { meeting } =
          await this.lockMeetingGroupById(
            tx,
            Number(existing.meetingGroupId),
          );

        const attempt =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!attempt) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        /*
         * A notification may have been
         * registered by another process.
         */
        if (attempt.whatsappMessageId) {
          if (
            attempt.whatsappMessageId ===
              whatsappMessageId &&
            attempt.whatsappLogId ===
              whatsappLogId
          ) {
            return {
              registered: true,
              reason:
                'NOTIFICATION_ALREADY_REGISTERED',
              attempt,
            };
          }

          throw new BadRequestException(
            'A different WhatsApp notification is already registered',
          );
        }

        /*
         * Never start a response timer for
         * an assignment that is no longer
         * current or eligible.
         */
        if (
          !meeting ||
          !this.isEligibleMeeting(meeting) ||
          !attempt.isCurrentAssignment ||
          attempt.responseStatus !==
            MeetingAssignmentResponseStatus.PENDING ||
          Number(meeting.assignedTo) !==
            attempt.managerUserId
        ) {
          return {
            registered: false,

            reason:
              'ASSIGNMENT_IS_NO_LONGER_CURRENT',

            attempt,
          };
        }

        if (
          attempt.settingsSnapshot
            ?.whatsappResponseEnabled !== true
        ) {
          return {
            registered: false,

            reason:
              'ASSIGNMENT_WHATSAPP_DISABLED',

            attempt,
          };
        }

        if (
          whatsappSentAt.getTime() <
          new Date(
            attempt.assignedAt,
          ).getTime()
        ) {
          throw new BadRequestException(
            'Notification predates the assignment',
          );
        }

        const responseDeadlineAt =
          this.deadlineService
            .calculateResponseDeadline(
              whatsappSentAt,
              attempt.settingsSnapshot as
                MeetingAccountabilitySettings,
            );

        attempt.whatsappLogId =
          whatsappLogId;

        attempt.whatsappMessageId =
          whatsappMessageId;

        attempt.whatsappSentAt =
          whatsappSentAt;

       attempt.responseDeadlineAt =
  responseDeadlineAt;

attempt.notificationFailedAt =
  null;

attempt.notificationFailureReason =
  null;

attempt.notificationLastAttemptAt =
  whatsappSentAt;

const saved =
  await attemptRepo.save(attempt);

        await this.writeHistory(tx, {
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
              .WHATSAPP_SENT,

          eventSource: 'SYSTEM',

          performedBy: null,

          performedByName: 'SYSTEM',

          previousStatus:
            attempt.responseStatus,

          newStatus:
            saved.responseStatus,

          remarks:
            'Assignment notification sent and response deadline registered',

          metadata: {
            whatsappLogId,

            whatsappMessageId,

            whatsappSentAt:
              whatsappSentAt.toISOString(),

            responseDeadlineAt:
              responseDeadlineAt.toISOString(),

            responseDeadlineMinutes:
              attempt.settingsSnapshot
                ?.responseDeadlineMinutes,
          },
        });

        return {
          registered: true,

          reason:
            'NOTIFICATION_REGISTERED',

          attempt: saved,
        };
      },
    );
}

async closeCurrentAssignment(
  tx: EntityManager,
  input: {
    meetingGroupId: number;
    reason: string;
    closureType: 'SUPERSEDED' | 'CANCELLED';
    newManagerUserId?: number;
  },
  user: any,
) {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Assignment closure requires an active transaction',
    );
  }

  const actor = this.getActor(user);

  const attemptRepo =
    tx.getRepository(
      MeetingAssignmentAttempt,
    );

  const attempt =
    await attemptRepo.findOne({
      where: {
        meetingGroupId:
          input.meetingGroupId,

        isCurrentAssignment: true,
      },

      lock: {
        mode: 'pessimistic_write',
      },
    });

  if (!attempt) {
    return {
      closed: false,

      reason: 'NO_CURRENT_ASSIGNMENT',
    };
  }

  if (
    input.closureType === 'SUPERSEDED' &&
    input.newManagerUserId &&
    attempt.managerUserId ===
      input.newManagerUserId
  ) {
    return {
      closed: false,

      reason: 'ASSIGNMENT_UNCHANGED',
    };
  }

  const previousResponseStatus =
    attempt.responseStatus;

  const previousActivityStatus =
    attempt.activityStatus;

  const now = new Date();

  attempt.isCurrentAssignment = false;

  attempt.closedAt = now;

  attempt.closeReason =
    input.reason;

  /*
   * Preserve genuine historical responses.
   * Only unanswered assignments are changed
   * to SUPERSEDED or CANCELLED.
   */
  if (
    attempt.responseStatus ===
    MeetingAssignmentResponseStatus.PENDING
  ) {
    attempt.responseStatus =
      input.closureType === 'CANCELLED'
        ? MeetingAssignmentResponseStatus
            .CANCELLED
        : MeetingAssignmentResponseStatus
            .SUPERSEDED;
  }

  /*
   * Stop future inactivity penalties
   * for an assignment that is no longer
   * the manager's responsibility.
   */
  if (
    attempt.activityStatus ===
    MeetingAssignmentActivityStatus.PENDING
  ) {
    attempt.activityStatus =
      MeetingAssignmentActivityStatus
        .CANCELLED;
  }

  const savedAttempt =
    await attemptRepo.save(attempt);

  await this.writeHistory(tx, {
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
      input.closureType === 'CANCELLED'
        ? MeetingAssignmentHistoryEvent
            .CANCELLED
        : MeetingAssignmentHistoryEvent
            .SUPERSEDED,

    eventSource: 'CRM',

    performedBy:
      actor.id,

    performedByName:
      actor.name,

    previousStatus:
      previousResponseStatus,

    newStatus:
      savedAttempt.responseStatus,

    remarks:
      input.reason,

    metadata: {
      closureType:
        input.closureType,

      previousManagerUserId:
        attempt.managerUserId,

      newManagerUserId:
        input.newManagerUserId || null,

      previousActivityStatus,

      newActivityStatus:
        savedAttempt.activityStatus,

      closedAt:
        now.toISOString(),
    },
  });

  return {
    closed: true,

    reason: input.closureType,

    attempt: savedAttempt,
  };
}

async hasMeetingVersionAssignment(
  meetingId: number,
  managerUserId: number,
): Promise<boolean> {
  const attempt =
    await this.meetingRepository.manager
      .getRepository(
        MeetingAssignmentAttempt,
      )
      .findOne({
        where: {
          meetingId,

          managerUserId,

          assignmentSource:
            'MEETING_EDIT_REASSIGNMENT',
        },

        select: {
          id: true,
        },
      });

  return !!attempt;
}

async lockMeetingForVersionUpdate(
  tx: EntityManager,
  baseMeeting: Meeting,
): Promise<void> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Meeting version update requires an active transaction',
    );
  }

  const { meeting } =
    await this.lockMeetingGroup(
      tx,
      baseMeeting.id,
    );

  if (
    meeting.id !== baseMeeting.id ||

    Number(meeting.assignedTo || 0) !==
      Number(baseMeeting.assignedTo || 0) ||

    new Date(meeting.updatedAt).getTime() !==
      new Date(baseMeeting.updatedAt).getTime()
  ) {
    throw new BadRequestException(
      'Meeting has changed. Please refresh and retry.',
    );
  }
}

async settleMeetingVersionBeforeSave(
  tx: EntityManager,
  previousMeeting: Meeting,
  nextMeeting: Meeting,
): Promise<void> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Meeting version settlement requires an active transaction',
    );
  }

  if (
    previousMeeting.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||
    !!previousMeeting.solarStoreId ||
    !!nextMeeting.solarStoreId
  ) {
    return;
  }

  const managerChanged =
    Number(previousMeeting.assignedTo || 0) !==
    Number(nextMeeting.assignedTo || 0);

  const eligibilityRemoved =
    nextMeeting.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||
    nextMeeting.status ===
      MeetingStatus.CANCELLED ||
    !!nextMeeting.convertToProject;

  if (!managerChanged && !eligibilityRemoved) {
    return;
  }

  const {
    meeting,
    meetingGroupId,
  } = await this.lockMeetingGroup(
    tx,
    previousMeeting.id,
  );

  if (meeting.id !== previousMeeting.id) {
    throw new BadRequestException(
      'Meeting version changed. Please refresh and retry.',
    );
  }

  const currentAttempt =
    await tx
      .getRepository(MeetingAssignmentAttempt)
      .findOne({
        where: {
          meetingGroupId,
          isCurrentAssignment: true,
        },

        lock: {
          mode: 'pessimistic_write',
        },
      });

  if (!currentAttempt) {
    return;
  }

  await this.settleAssignmentBeforeClosure(
    tx,
    currentAttempt,
    meeting,
  );
}

async synchronizeMeetingVersionAssignment(
  tx: EntityManager,
  previousMeeting: Meeting,
  savedMeeting: Meeting,
  user: any,
): Promise<{
  handled: boolean;
  attemptId: number | null;
  notificationRequired: boolean;
}> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Meeting version assignment requires an active transaction',
    );
  }

  const unchangedResult = {
    handled: false,
    attemptId: null,
    notificationRequired: false,
  };

  const previousManagerId =
    Number(previousMeeting.assignedTo || 0);

  const newManagerId =
    Number(savedMeeting.assignedTo || 0);

  if (
    previousMeeting.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||

    !!previousMeeting.solarStoreId ||

    !!savedMeeting.solarStoreId
  ) {
    return unchangedResult;
  }

  const managerChanged =
    previousManagerId !== newManagerId;

  const eligibilityRemoved =
    savedMeeting.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||

    savedMeeting.status ===
      MeetingStatus.CANCELLED ||

    !!savedMeeting.convertToProject;

  if (
    !managerChanged &&
    !eligibilityRemoved
  ) {
    return unchangedResult;
  }

  const {
    meeting,
    meetingGroupId,
  } = await this.lockMeetingGroup(
    tx,
    savedMeeting.id,
  );

  if (meeting.id !== savedMeeting.id) {
    throw new BadRequestException(
      'Meeting version changed. Please refresh and retry.',
    );
  }

  const currentAttempt =
    await tx
      .getRepository(
        MeetingAssignmentAttempt,
      )
      .findOne({
        where: {
          meetingGroupId,
          isCurrentAssignment: true,
        },

        lock: {
          mode: 'pessimistic_write',
        },
      });

  if (currentAttempt) {

    await this.closeCurrentAssignment(
      tx,
      {
        meetingGroupId,

        reason: eligibilityRemoved
          ? 'MEETING_ELIGIBILITY_REMOVED'
          : 'MEETING_EDIT_REASSIGNMENT',

        closureType: eligibilityRemoved
          ? 'CANCELLED'
          : 'SUPERSEDED',

        newManagerUserId:
          newManagerId || undefined,
      },
      user,
    );
  }

  if (
    eligibilityRemoved ||
    !managerChanged ||
    newManagerId <= 0 ||
    !this.isEligibleMeeting(savedMeeting)
  ) {
    return {
      handled: true,
      attemptId: null,
      notificationRequired: false,
    };
  }

  const assignment =
    await this.startAssignmentCycle(
      savedMeeting.id,
      user,
      {
        preferredManagerUserId:
          newManagerId,

        assignmentSource:
          'MEETING_EDIT_REASSIGNMENT',

        preserveHistoricalOwnership:
          true,
      },
      tx,
    );

  if (
    assignment.handled &&

    'notificationRequired' in assignment &&

    assignment.notificationRequired &&

    'attempt' in assignment &&

    assignment.attempt instanceof
      MeetingAssignmentAttempt
  ) {
    return {
      handled: true,

      attemptId:
        assignment.attempt.id,

      notificationRequired: true,
    };
  }

  if (assignment.handled) {
    throw new BadRequestException(
      'Unexpected existing assignment. Please refresh and retry.',
    );
  }

  const actor = this.getActor(user);

  await this.writeHistory(tx, {
    meetingId: savedMeeting.id,

    meetingGroupId,

    managerUserId:
      newManagerId,

    managerName:
      savedMeeting.assignedToName,

    eventType:
      MeetingAssignmentHistoryEvent
        .MANUAL_OVERRIDE,

    eventSource: 'CRM',

    performedBy: actor.id,

    performedByName: actor.name,

    remarks:
      'Meeting edited with manual assignment fallback',

    metadata: {
      previousManagerId,

      newManagerId,

      fallbackReason:
        assignment.reason,

      preserveHistoricalOwnership:
        true,
    },
  });

  return {
    handled: true,
    attemptId: null,
    notificationRequired: false,
  };
}

private async settleAssignmentBeforeClosure(
  tx: EntityManager,
  attempt: MeetingAssignmentAttempt,
  meeting: Meeting,
): Promise<void> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Assignment settlement requires an active transaction',
    );
  }

  if (!attempt.isCurrentAssignment) {
    return;
  }

  const attemptRepo = tx.getRepository(
    MeetingAssignmentAttempt,
  );

  await this.recoverTimelyActivityEvidence(
    tx,
    attempt,
    meeting,
  );

  // Settle an expired activity obligation.
  if (
    attempt.activityStatus ===
      MeetingAssignmentActivityStatus.PENDING &&
    attempt.activityDeadlineAt &&
    attempt.activityDeadlineAt.getTime() <
      Date.now()
  ) {
    await this.processMissedMeetingActivity(
      attempt.id,
      tx,
    );

    const refreshed =
      await attemptRepo.findOneOrFail({
        where: {
          id: attempt.id,
        },
      });

    Object.assign(attempt, refreshed);

    if (
      attempt.activityStatus ===
        MeetingAssignmentActivityStatus.PENDING
    ) {
      throw new BadRequestException(
        `Meeting ${meeting.id} has an unresolved activity obligation.`,
      );
    }
  }

  // No pending response obligation.
  if (
    attempt.responseStatus !==
      MeetingAssignmentResponseStatus.PENDING
  ) {
    return;
  }

  // Verify actual WhatsApp delivery and refresh
  // the response deadline before applying penalties.
  const verification =
    await this.verifyAndRefreshDeliveryDeadline(
      attempt.id,
      tx,
    );

  const refreshed =
    await attemptRepo.findOneOrFail({
      where: {
        id: attempt.id,
      },
    });

  Object.assign(attempt, refreshed);

  // Preserve any timely incoming response.
  const pendingResponse =
    await this.findUnprocessedTimelyResponse(
      tx,
      attempt,
    );

  if (pendingResponse) {
    throw new BadRequestException(
      `Meeting ${meeting.id} has a pending WhatsApp response. Please retry after response processing.`,
    );
  }

  // Never penalize an unverified delivery.
  if (!verification.verified) {
    return;
  }

  if (
    !attempt.responseDeadlineAt ||
    attempt.responseDeadlineAt.getTime() >
      Date.now()
  ) {
    return;
  }

  // Settle the timeout without forwarding,
  // because the caller is closing the assignment.
  const settlement =
    await this.processAssignmentResponse(
      attempt.id,
      {
        response: 'TIMED_OUT',
        source: 'SYSTEM',
      },
      tx,
      {
        suppressTimeoutForwarding: true,
      },
    );

  if (!settlement.handled) {
    throw new BadRequestException(
      `Meeting ${meeting.id} has an unresolved response obligation: ${settlement.reason}. Please retry after processing.`,
    );
  }

  const settledAttempt =
    await attemptRepo.findOneOrFail({
      where: {
        id: attempt.id,
      },
    });

  Object.assign(attempt, settledAttempt);
}

async lockMeetingForDeletion(
  tx: EntityManager,
  meetingId: number,
): Promise<void> {
  await this.lockMeetingGroup(
    tx,
    meetingId,
  );
}

async synchronizeMeetingDeletion(
  tx: EntityManager,
  meetingId: number,
  user: any,
): Promise<{
  restartAssignment: boolean;
  survivingMeetingId: number | null;
  survivingManagerUserId: number | null;
}> {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Meeting deletion requires an active transaction',
    );
  }

  const unchangedResult = {
  restartAssignment: false,
  survivingMeetingId: null,
  survivingManagerUserId: null,
};

  const {
    meeting,
    meetingGroupId,
  } = await this.lockMeetingGroup(
    tx,
    meetingId,
  );

  const meetingRepo =
    tx.getRepository(Meeting);

  const requestedMeeting =
    await meetingRepo.findOneOrFail({
      where: {
        id: meetingId,
      },
    });

  if (
    requestedMeeting.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||
    requestedMeeting.solarStoreId
  ) {
    return unchangedResult;
  }

  const attemptRepo =
    tx.getRepository(
      MeetingAssignmentAttempt,
    );

  const currentAttempt =
    await attemptRepo.findOne({
      where: {
        meetingGroupId,
        isCurrentAssignment: true,
      },
      lock: {
        mode: 'pessimistic_write',
      },
    });

  if (!currentAttempt) {
    return unchangedResult;
  }

  // Deleting a historical version must not
  // terminate the current assignment.
  if (meeting.id !== meetingId) {
    return unchangedResult;
  }

  const survivingMeeting =
    await meetingRepo
      .createQueryBuilder('m')
      .where(
        `COALESCE(
          m."meetingGroupId",
          m.id
        ) = :meetingGroupId`,
        { meetingGroupId },
      )
      .andWhere(
        'm.id != :meetingId',
        { meetingId },
      )
      .orderBy('m.id', 'DESC')
      .setLock('pessimistic_write')
      .getOne();

  await this.settleAssignmentBeforeClosure(
  tx,
  currentAttempt,
  meeting,
);

  await this.closeCurrentAssignment(
    tx,
    {
      meetingGroupId,

      reason: survivingMeeting
        ? 'LATEST_MEETING_VERSION_DELETED'
        : 'MEETING_GROUP_DELETED',

      closureType: 'CANCELLED',
    },
    user,
  );

  const survivingManagerUserId =
  Number(
    survivingMeeting?.assignedTo || 0,
  );

if (
  survivingMeeting &&
  this.isEligibleMeeting(
    survivingMeeting,
  ) &&
  Number.isSafeInteger(
    survivingManagerUserId,
  ) &&
  survivingManagerUserId > 0
) {
  return {
    restartAssignment: true,

    survivingMeetingId:
      survivingMeeting.id,

    survivingManagerUserId,
  };
}

return unchangedResult;
}

async synchronizeBulkReassignment(
  tx: EntityManager,
  meetingIds: number[],
  assignedTo: number,
  assignedToName: string,
  user: any,
) {
  if (!tx.queryRunner?.isTransactionActive) {
    throw new Error(
      'Bulk reassignment synchronization requires an active transaction',
    );
  }

  const actor = this.getActor(user);

  const uniqueMeetingIds = [
    ...new Set(meetingIds),
  ].sort((a, b) => a - b);

  // Acquire permanent group locks in a consistent order
  // before locking individual meeting versions.
  if (uniqueMeetingIds.length > 0) {
    const groupRows = await tx
      .getRepository(Meeting)
      .createQueryBuilder('m')
      .select(
        'COALESCE(m."meetingGroupId", m.id)',
        'groupId',
      )
      .where('m.id IN (:...meetingIds)', {
        meetingIds: uniqueMeetingIds,
      })
      .distinct(true)
      .getRawMany();

    const groupIds = [
      ...new Set<number>(
        groupRows.map(row => Number(row.groupId)),
      ),
    ].sort((a, b) => a - b);

    for (const groupId of groupIds) {
      if (
        !Number.isSafeInteger(groupId) ||
        groupId <= 0
      ) {
        throw new BadRequestException(
          'Invalid meeting group ID',
        );
      }

      await tx.query(
        `
          SELECT pg_advisory_xact_lock(
            hashtextextended($1::text, 0)
          )
        `,
        [
          `MEETING_ACCOUNTABILITY_GROUP:${groupId}`,
        ],
      );
    }
  }

  let closedAssignments = 0;

  for (const meetingId of uniqueMeetingIds) {
    const {
      meeting,
      meetingGroupId,
    } = await this.lockMeetingGroup(
      tx,
      meetingId,
    );

    if (
      meeting.id !== meetingId ||

      meeting.meetingCategory !==
        MeetingCategory.COMPANY_MEETING ||

      !!meeting.solarStoreId ||

      Number(meeting.assignedTo || 0) ===
        assignedTo
    ) {
      continue;
    }

    const currentAttempt =
      await tx
        .getRepository(
          MeetingAssignmentAttempt,
        )
        .findOne({
          where: {
            meetingGroupId,
            isCurrentAssignment: true,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

    if (!currentAttempt) {
      continue;
    }

    await this.settleAssignmentBeforeClosure(
  tx,
  currentAttempt,
  meeting,
);

    const closure =
      await this.closeCurrentAssignment(
        tx,
        {
          meetingGroupId,

          reason: 'BULK_REASSIGNMENT',

          closureType: 'SUPERSEDED',

          newManagerUserId: assignedTo,
        },
        user,
      );

    if (!closure.closed) {
      continue;
    }

    closedAssignments++;

    await this.writeHistory(tx, {
      meetingId: meeting.id,

      meetingGroupId,

      managerUserId: assignedTo,

      managerName: assignedToName,

      eventType:
        MeetingAssignmentHistoryEvent
          .MANUAL_OVERRIDE,

      eventSource: 'CRM',

      performedBy: actor.id,

      performedByName: actor.name,

      remarks:
        'Meeting transferred through bulk reassignment',

      metadata: {
        previousAssignedTo:
          meeting.assignedTo || null,

        assignedTo,

        assignmentSource:
          'BULK_REASSIGNMENT',

        previousAttemptId:
          currentAttempt.id,

        notificationRequired: false,
      },
    });
  }

  return {
    closedAssignments,
  };
}

async reassignMeetingWithAccountability(
  meetingId: number,
  assignedTo: number,
  assignedToName: string,
  scope: 'single' | 'group',
  user: any,
) {
  const actor = this.getActor(user);

  const initialSettings =
    await this.settingsService.getSettings();

  if (!initialSettings.isEnabled) {
    return {
      handled: false as const,
      reason: 'ACCOUNTABILITY_DISABLED',
    };
  }

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const settings = await tx
        .getRepository(
          MeetingAccountabilitySettings,
        )
        .findOneOrFail({
          where: { id: 1 },
          lock: {
            mode: 'pessimistic_read',
          },
        });

      if (!settings.isEnabled) {
        return {
          handled: false as const,
          reason: 'ACCOUNTABILITY_DISABLED',
        };
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroup(
        tx,
        meetingId,
      );

      const meetingRepo =
        tx.getRepository(Meeting);

      const requestedMeeting =
        await meetingRepo.findOneOrFail({
          where: {
            id: meetingId,
          },
        });

      if (
        meeting.meetingCategory !==
          MeetingCategory.COMPANY_MEETING ||
        !!meeting.solarStoreId ||
        requestedMeeting.meetingCategory !==
          MeetingCategory.COMPANY_MEETING ||
        !!requestedMeeting.solarStoreId
      ) {
        return {
          handled: false as const,
          reason: 'MEETING_NOT_ELIGIBLE',
        };
      }

      /*
       * Historical single-record reassignment
       * must not close the current group's
       * accountability tracking.
       */
      if (
        scope === 'single' &&
        requestedMeeting.id !== meeting.id
      ) {
        return {
          handled: false as const,
          reason: 'HISTORICAL_RECORD_ONLY',
        };
      }

      const previousAssignedTo =
        Number(meeting.assignedTo || 0);

      if (
        previousAssignedTo === assignedTo
      ) {
        return {
          handled: false as const,
          reason: 'ASSIGNMENT_UNCHANGED',
        };
      }

      const currentAttempt =
        await tx
          .getRepository(
            MeetingAssignmentAttempt,
          )
          .findOne({
            where: {
              meetingGroupId,
              isCurrentAssignment: true,
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

      /*
       * Recover genuine completed work before
       * closing the previous assignment.
       */
      if (currentAttempt) {
        await this.settleAssignmentBeforeClosure(
  tx,
  currentAttempt,
  meeting,
);
      }

      await this.closeCurrentAssignment(
        tx,
        {
          meetingGroupId,

          reason: 'MANUAL_REASSIGNMENT',

          closureType: 'SUPERSEDED',

          newManagerUserId: assignedTo,
        },
        user,
      );

      /*
       * Start the new assignment using
       * the same database transaction.
       */
      const assignment =
  scope === 'single'
    ? {
        handled: false as const,

        reason:
          'SINGLE_RECORD_MANUAL_OVERRIDE',
      }
    : await this.startAssignmentCycle(
        meeting.id,

        user,

        {
          preferredManagerUserId:
            assignedTo,

          assignmentSource:
            'MANUAL_REASSIGNMENT',
        },

        tx,
      );

     if (
  assignment.handled &&
  'notificationRequired' in assignment &&
  assignment.notificationRequired &&
  'attempt' in assignment &&
  assignment.attempt instanceof MeetingAssignmentAttempt
) {
        return {
          handled: true as const,

          reason:
            'MANUAL_ASSIGNMENT_CREATED',

          notificationRequired: true,

          attemptId:
            assignment.attempt.id,

          meetingGroupId,

          previousAssignedTo,

          assignedTo:
            assignment.attempt.managerUserId,

          assignedToName:
            assignment.attempt.managerName,
        };
      }

      /*
       * Preserve existing manual reassignment
       * when the new assignment engine cannot
       * create an eligible assignment.
       */
      if (assignment.handled) {
        throw new BadRequestException(
          'Unexpected existing assignment. Please refresh and retry.',
        );
      }

      if (scope === 'single') {
        await meetingRepo.update(
          requestedMeeting.id,
          {
            assignedTo,

            assignedToName,

            updatedBy: actor.id!,

            updatedByName: actor.name,
          },
        );
      } else {
        await this.updateMeetingOwnership(
          tx,

          meetingGroupId,

          assignedTo,

          assignedToName,

          actor,
        );
      }

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId,

        managerUserId: assignedTo,

        managerName: assignedToName,

        eventType:
          MeetingAssignmentHistoryEvent
            .MANUAL_OVERRIDE,

        eventSource: 'CRM',

        performedBy: actor.id,

        performedByName: actor.name,

        remarks:
          'Manual reassignment completed without a new accountability attempt',

        metadata: {
          previousAssignedTo,

          assignedTo,

          scope,

          fallbackReason:
            assignment.reason,
        },
      });

      return {
        handled: true as const,

        reason:
          'MANUAL_ASSIGNMENT_FALLBACK',

        notificationRequired: false,

        attemptId: null,

        meetingGroupId,

        previousAssignedTo,

        assignedTo,

        assignedToName,
      };
    });
}

  async startAssignmentCycle(
    meetingId: number,
    user: any,
   options?: {
  manualCity?: string;
  contactCity?: string;
  assignmentSource?: string;
  preferredManagerUserId?: number;
  preserveHistoricalOwnership?: boolean;
  consumeRoundRobinPosition?: boolean;
},
existingTransaction?: EntityManager,
  ) {
    if (
      !Number.isSafeInteger(meetingId) ||
      meetingId <= 0
    ) {
      throw new BadRequestException(
        'Invalid meeting ID',
      );
    }

    const isManualAssignment =
  options?.preferredManagerUserId !== undefined;

const preferredManagerUserId =
  isManualAssignment
    ? Number(options?.preferredManagerUserId)
    : null;

if (
  isManualAssignment &&
  (
    !Number.isSafeInteger(
      preferredManagerUserId,
    ) ||
    Number(preferredManagerUserId) <= 0
  )
) {
  throw new BadRequestException(
    'Invalid preferred Meeting Manager',
  );
}

    const initialSettings =
  existingTransaction
    ? await existingTransaction
        .getRepository(
          MeetingAccountabilitySettings,
        )
        .findOne({
          where: { id: 1 },
        })
    : await this.settingsService.getSettings();

   if (
  !initialSettings?.isEnabled ||

  (
    !isManualAssignment &&
    !initialSettings.autoAssignmentEnabled
  ) ||

  !initialSettings.whatsappResponseEnabled
) {
      return {
        handled: false,
        reason: 'AUTOMATION_DISABLED',
      };
    }

    const actor = this.getActor(user);

   const executeAssignment = async (
  tx: EntityManager,
) => {
        const settings = await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOne({
            where: { id: 1 },
            lock: {
              mode: 'pessimistic_read',
            },
          });

        if (
  !settings?.isEnabled ||

  (
    !isManualAssignment &&
    !settings.autoAssignmentEnabled
  ) ||

  !settings.whatsappResponseEnabled
) {
          return {
            handled: false,
            reason: 'AUTOMATION_DISABLED',
          };
        }

        const {
          meetingGroupId,
          meeting,
        } = await this.lockMeetingGroup(
          tx,
          meetingId,
        );

        if (!this.isEligibleMeeting(meeting)) {
          return {
            handled: false,
            reason: 'MEETING_NOT_ELIGIBLE',
          };
        }

        const attemptRepo =
          tx.getRepository(
            MeetingAssignmentAttempt,
          );

        const existingAttempt =
          await attemptRepo.findOne({
            where: {
              meetingGroupId,
              isCurrentAssignment: true,
            },
          });

        if (existingAttempt) {
          return {
            handled: true,
            reason: 'ASSIGNMENT_ALREADY_EXISTS',
            attempt: existingAttempt,
          };
        }

        const lead = meeting.leadId
          ? await tx
              .getRepository(Lead)
              .findOne({
                where: {
                  id: Number(meeting.leadId),
                },
              })
          : null;


const hasStandardizedLocation =
  meeting.locationServiceId !== null &&
  meeting.locationServiceId !== undefined;

const standardizedLocation =
  hasStandardizedLocation
    ? await this.meetingGeographyService
        .resolveMeetingLocation(
          {
            locationServiceId:
              meeting.locationServiceId,

            locationPlaceId:
              meeting.locationPlaceId,
          },
          {
            required: true,

            tx,

            preferredManagerUserId:
              isManualAssignment
                ? Number(preferredManagerUserId)
                : undefined,
          },
        )
    : null;

if (
  standardizedLocation &&
  standardizedLocation.locationCityKey !==
    meeting.locationCityKey
) {
  throw new BadRequestException(
    'Meeting location mapping has changed. Please review the geographical assignment before continuing.',
  );
}

if (
  standardizedLocation &&
  options?.manualCity &&
  this.cityConfigurationService.normalizeCity(
    options.manualCity,
  ) !== standardizedLocation.locationCityKey
) {
  throw new BadRequestException(
    'Manual assignment city does not match the confirmed meeting location.',
  );
}

const resolution = standardizedLocation
  ? {
      status: 'RESOLVED' as const,

      cityKey:
        standardizedLocation.locationCityKey,

      source: 'STANDARDIZED_LOCATION',

      matches: [],

      candidateCities: [
        standardizedLocation.locationCityKey,
      ],

      remarks:
        'Resolved from confirmed geographical location',
    }
  : await this.cityResolutionService
    .resolveCity({
      address: meeting.address,
      gpsAddress: meeting.gpsAddress,
      leadCity: lead?.city,
      leadAddress: lead?.address,
      contactCity: options?.contactCity,
      manualCity: options?.manualCity,
    });

        if (
          resolution.status !== 'RESOLVED' ||
          !resolution.cityKey
        ) {
          await this.writeHistory(tx, {
            meetingId: meeting.id,
            meetingGroupId,

            eventType:
              MeetingAssignmentHistoryEvent
                .CITY_RESOLUTION_REQUIRED,

            eventSource: 'SYSTEM',

            performedBy: actor.id,
            performedByName: actor.name,

            remarks: resolution.remarks,

            metadata: {
              resolution,
            },
          });

          return {
            handled: false,
            reason: 'CITY_RESOLUTION_REQUIRED',
            resolution,
          };
        }

        const cityKey = resolution.cityKey;

        const configuration =
          await this.cityConfigurationService
            .getConfiguration(tx);

        const managerMap = new Map(
          configuration.managers.map(
            (manager) => [
              manager.userId,
              manager,
            ],
          ),
        );

        const cityPriorities =
          configuration.priorities
            .filter(
              (item) =>
                item.isActive &&
                item.cityKey === cityKey,
            )
            .sort(
              (a, b) =>
                a.priority - b.priority ||
                a.id - b.id,
            );

        const queue: Array<{
          managerUserId: number;
          priority: number;
        }> = [];

        const excludedManagers: Array<{
          managerUserId: number;
          issues: string[];
        }> = [];

        for (const item of cityPriorities) {
          const manager = managerMap.get(
            item.managerUserId,
          );

          if (
            !manager ||
            !manager.isReady
          ) {
            excludedManagers.push({
              managerUserId:
                item.managerUserId,

              issues:
                manager?.issues ||
                ['INVALID_MEETING_MANAGER'],
            });

            continue;
          }

          queue.push({
            managerUserId:
              item.managerUserId,

            priority: item.priority,
          });
        }

        if (queue.length === 0) {
          await this.writeHistory(tx, {
            meetingId: meeting.id,
            meetingGroupId,

            eventType:
              MeetingAssignmentHistoryEvent
                .CITY_RESOLUTION_REQUIRED,

            eventSource: 'SYSTEM',

            performedBy: actor.id,
            performedByName: actor.name,

            remarks:
              'No eligible configured Meeting Manager',

            metadata: {
              cityKey,
              excludedManagers,
            },
          });

          return {
            handled: false,
            reason: 'NO_ELIGIBLE_MANAGER',
            cityKey,
            excludedManagers,
          };
        }

        if (isManualAssignment) {
  const preferredIndex =
    queue.findIndex(
      (item) =>
        item.managerUserId ===
        preferredManagerUserId,
    );

  if (preferredIndex === -1) {
    return {
      handled: false,

      reason:
        'PREFERRED_MANAGER_NOT_ELIGIBLE',

      cityKey,

      preferredManagerUserId,
    };
  }

  /*
   * Respect the manually selected manager
   * as the first recipient.
   *
   * Preserve configured priority for
   * all remaining eligible managers.
   */
  const [preferredManager] =
    queue.splice(preferredIndex, 1);

  queue.unshift(preferredManager);
}

let roundRobinMetadata: MeetingRoundRobinMetadata | null = null;

        const shouldConsumeRoundRobin =
          !isManualAssignment &&
          options?.consumeRoundRobinPosition === true &&
          options?.preserveHistoricalOwnership !== true &&
          (
            options?.assignmentSource === 'MEETING_CREATED' ||
            options?.assignmentSource === 'TELECALLING_CONVERSION'
          );

        if (shouldConsumeRoundRobin) {
          const rotation =
            await consumeMeetingRoundRobinPosition(
              tx,
              cityKey,
              queue,
            );

          queue.splice(
            0,
            queue.length,
            ...rotation.queue,
          );

          roundRobinMetadata = rotation.metadata;
        }

        const selected = queue[0];

        const manager = managerMap.get(
          selected.managerUserId,
        );

        if (!manager || !manager.staffId) {
          throw new BadRequestException(
            'Selected manager is not ready',
          );
        }

        const assignmentCycleId =
          randomUUID();

        const assignedAt = new Date();

        const attempt =
          await attemptRepo.save(
            attemptRepo.create({
              meetingId: meeting.id,
              meetingGroupId,
              assignmentCycleId,

              attemptNumber: 1,

              cityKey,

              cityResolutionSource:
                resolution.source ||
                'UNKNOWN',

              managerUserId:
                manager.userId,

              managerStaffId:
                manager.staffId,

              managerName:
                manager.managerName,

              managerPhone:
                manager.mobileNumber,

              priorityAtAssignment:
                selected.priority,

              priorityQueueSnapshot:
                queue,

              settingsSnapshot: {
  ...this.createSettingsSnapshot(
    settings,
  ),

  roundRobin: roundRobinMetadata,

  preserveHistoricalOwnership:
    options?.preserveHistoricalOwnership === true,
},

              isLastManager:
                queue.length === 1,

              isCurrentAssignment: true,

              isForcedRetention: false,

              assignmentSource:
                options?.assignmentSource ||
                'AUTO_CITY_PRIORITY',

              assignedBy: actor.id,

              assignedByName:
                actor.name,

              assignedAt,

              responseStatus:
                MeetingAssignmentResponseStatus
                  .PENDING,

              responseDeadlineAt: null,

              rejectionReviewStatus:
                MeetingRejectionReviewStatus
                  .NOT_REQUIRED,

              activityStatus:
                MeetingAssignmentActivityStatus
                  .NOT_REQUIRED,
            }),
          );

        if (options?.preserveHistoricalOwnership) {
  const updateData: Partial<Meeting> = {
    assignedTo: manager.userId,

    assignedToName: manager.managerName,

    updatedByName: actor.name,
  };

  if (actor.id !== null) {
    updateData.updatedBy = actor.id;
  }

  await tx
    .getRepository(Meeting)
    .update(
      meeting.id,
      updateData,
    );
} else {
  await this.updateMeetingOwnership(
    tx,

    meetingGroupId,

    manager.userId,

    manager.managerName,

    actor,
  );
}

        await this.writeHistory(tx, {
          meetingId: meeting.id,
          meetingGroupId,
          assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            manager.userId,

          managerName:
            manager.managerName,

          eventType:
            MeetingAssignmentHistoryEvent
              .CITY_RESOLVED,

          eventSource: 'SYSTEM',

          performedBy: actor.id,

          performedByName:
            actor.name,

          metadata: {
            resolution,
          },
        });

        await this.writeHistory(tx, {
          meetingId: meeting.id,
          meetingGroupId,
          assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            manager.userId,

          managerName:
            manager.managerName,

          eventType:
            MeetingAssignmentHistoryEvent
              .ASSIGNED,

          eventSource: 'SYSTEM',

          performedBy: actor.id,

          performedByName:
            actor.name,

          newStatus:
            MeetingAssignmentResponseStatus
              .PENDING,

          remarks:
  isManualAssignment
    ? 'Assigned to manually selected Meeting Manager'
    : roundRobinMetadata
      ? 'Assigned according to daily city round robin'
      : 'Assigned according to configured city priority',

          metadata: {
            cityKey,

            isManualAssignment,

preferredManagerUserId,

            previousAssignedTo:
              meeting.assignedTo || null,

            previousAssignedToName:
              meeting.assignedToName || null,

            roundRobin: roundRobinMetadata,

            priority:
              selected.priority,

            queue,

            excludedManagers,
          },
        });

        return {
          handled: true,
          reason: 'ASSIGNMENT_CREATED',

          notificationRequired: true,

          attempt,

          meeting: {
            ...meeting,

            assignedTo:
              manager.userId,

            assignedToName:
              manager.managerName,
          },
                };
      };

  if (existingTransaction) {
    if (
      !existingTransaction.queryRunner
        ?.isTransactionActive
    ) {
      throw new Error(
        'Existing assignment transaction is not active',
      );
    }

    return executeAssignment(
      existingTransaction,
    );
  }

  return this.meetingRepository.manager
    .transaction(executeAssignment);
}

  async escalateNotificationFailure(
  attemptId: number,
) {
  await this.settingsService.getSettings();

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const settings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (
        !settings.isEnabled ||
        !settings.autoAssignmentEnabled ||
        !settings.whatsappResponseEnabled ||
        !settings.notificationFailureEscalationEnabled
      ) {
        return {
          handled: false,

          reason:
            'NOTIFICATION_ESCALATION_DISABLED',
        };
      }

      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const initialAttempt =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },
        });

      if (!initialAttempt) {
        return {
          handled: false,

          reason:
            'ASSIGNMENT_ATTEMPT_NOT_FOUND',
        };
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroupById(
  tx,
  initialAttempt.meetingGroupId,
);

      const attempt =
        await attemptRepo.findOneOrFail({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING ||
        attempt.meetingGroupId !==
          meetingGroupId ||
        !this.isEligibleMeeting(meeting) ||
        Number(meeting.assignedTo) !==
          attempt.managerUserId
      ) {
        return {
          handled: false,

          reason:
            'ASSIGNMENT_IS_NO_LONGER_CURRENT',
        };
      }

      if (
        attempt.settingsSnapshot
          ?.whatsappResponseEnabled !== true ||
        attempt.settingsSnapshot
          ?.notificationFailureEscalationEnabled !== true
      ) {
        return {
          handled: false,

          reason:
            'ASSIGNMENT_ESCALATION_DISABLED',
        };
      }

      const escalationMinutes = Number(
        attempt.settingsSnapshot
          ?.notificationFailureEscalationMinutes,
      );

      if (
        !Number.isSafeInteger(escalationMinutes) ||
        escalationMinutes < 1 ||
        escalationMinutes > 10080
      ) {
        return {
          handled: false,

          reason:
            'INVALID_ESCALATION_CONFIGURATION',
        };
      }

      /*
       * Check the existing outgoing message
       * records before treating a notification
       * as failed.
       */
      const messageRepo =
        tx.getRepository(WhatsappMessage);

      const deduplicationPrefix = [
        'MEETING_MANAGER_ASSIGNMENT_RESPONSE',
        'MEETING_ASSIGNMENT_ATTEMPT',
        String(attempt.id),
      ].join(':');

      const assignmentLog =
        await messageRepo.findOne({
          where: {
            deduplicationKey:
              `${deduplicationPrefix}:initial`,
          },
        });

      const promptLog =
        await messageRepo.findOne({
          where: {
            deduplicationKey:
              `${deduplicationPrefix}:rejection-reason-prompt`,
          },
        });

      const successfulStatuses = [
        WhatsappMessageStatus.SENT,
        WhatsappMessageStatus.DELIVERED,
        WhatsappMessageStatus.READ,
      ];

      /*
       * A successful send that has not yet
       * been registered must be recovered,
       * not treated as a failure.
       */
      if (
        !attempt.whatsappMessageId &&
        assignmentLog &&
        successfulStatuses.includes(
          assignmentLog.status,
        )
      ) {
        return {
          handled: false,

          reason:
            'ASSIGNMENT_NOTIFICATION_RECOVERY_REQUIRED',
        };
      }

      if (
        attempt.rejectionReasonRequestedAt &&
        !attempt.rejectionReasonPromptMessageId &&
        promptLog &&
        successfulStatuses.includes(
          promptLog.status,
        )
      ) {
        return {
          handled: false,

          reason:
            'REJECTION_PROMPT_RECOVERY_REQUIRED',
        };
      }

      /*
       * Do not forward while an outgoing
       * message has an uncertain send result.
       */
      if (
        assignmentLog?.status ===
          WhatsappMessageStatus.PENDING ||
        (
          attempt.rejectionReasonRequestedAt &&
          promptLog?.status ===
            WhatsappMessageStatus.PENDING
        )
      ) {
        return {
          handled: false,

          reason:
            'WHATSAPP_SEND_RESULT_PENDING',
        };
      }

      const assessment =
        await this.deliveryService
          .getDeliveryAssessment(
            attempt,
            tx,
          );

      if (assessment.deliveryVerified) {
        return {
          handled: false,

          reason:
            'WHATSAPP_DELIVERY_CONFIRMED',
        };
      }

      let failureReason: string;

      let failureStartedAt: Date;

      if (attempt.rejectionReasonRequestedAt) {
        failureReason =
          attempt.rejectionPromptFailureReason ||
          assessment.rejectionPrompt.reason;

        failureStartedAt =
          attempt.rejectionPromptLastAttemptAt ||
          attempt.rejectionReasonRequestedAt;
      } else {
        failureReason =
          attempt.notificationFailureReason ||
          assessment.assignment.reason;

        failureStartedAt =
          attempt.notificationFailedAt ||
          attempt.whatsappSentAt ||
          attempt.assignedAt;
      }

      /*
       * Identity inconsistencies require
       * investigation, not automatic forwarding.
       */
      if (
        assessment.assignment.reason ===
          'WHATSAPP_LOG_IDENTITY_MISMATCH' ||
        assessment.rejectionPrompt.reason ===
          'WHATSAPP_LOG_IDENTITY_MISMATCH'
      ) {
        return {
          handled: false,

          reason:
            'WHATSAPP_LOG_REVIEW_REQUIRED',
        };
      }

      const escalationSettings =
        Object.assign(
          new MeetingAccountabilitySettings(),
          attempt.settingsSnapshot,

          {
            responseDeadlineMinutes:
              escalationMinutes,
          },
        );

      const escalationDeadlineAt =
        this.deadlineService
          .calculateResponseDeadline(
            new Date(failureStartedAt),
            escalationSettings,
          );

      const now = new Date();

      if (
        now.getTime() <
        escalationDeadlineAt.getTime()
      ) {
        return {
          handled: false,

          reason:
            'NOTIFICATION_ESCALATION_WINDOW_ACTIVE',

          escalationDeadlineAt,
        };
      }

      /*
       * Protect any stored timely response
       * before forwarding.
       */
      const pendingResponse =
        await this.findUnprocessedTimelyResponse(
          tx,
          attempt,
        );

      if (pendingResponse) {
        return {
          handled: false,

          reason:
            'UNPROCESSED_TIMELY_WHATSAPP_RESPONSE',

          pendingResponse,
        };
      }

      attempt.responseStatus =
        MeetingAssignmentResponseStatus
          .NOTIFICATION_FAILED;

      attempt.notificationFailedAt =
        attempt.notificationFailedAt ||
        new Date(failureStartedAt);

      attempt.notificationFailureReason =
        String(failureReason).slice(0, 2000);

      attempt.notificationFailureEscalatedAt =
        now;

      attempt.responseSource =
        'SYSTEM';

      await attemptRepo.save(attempt);

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId,

        assignmentCycleId:
          attempt.assignmentCycleId,

        attemptId: attempt.id,

        managerUserId:
          attempt.managerUserId,

        managerName:
          attempt.managerName,

        eventType:
          MeetingAssignmentHistoryEvent
            .NOTIFICATION_FAILURE_ESCALATED,

        eventSource: 'SYSTEM',

        performedBy: null,

        performedByName: 'SYSTEM',

        previousStatus:
          MeetingAssignmentResponseStatus
            .PENDING,

        newStatus:
          MeetingAssignmentResponseStatus
            .NOTIFICATION_FAILED,

        remarks:
          'Notification could not be confirmed within configured escalation window. No staff penalty applied.',

        metadata: {
          failureReason,

          failureStartedAt:
            new Date(
              failureStartedAt,
            ).toISOString(),

          escalationDeadlineAt:
            escalationDeadlineAt.toISOString(),

          escalationMinutes,

          escalatedAt:
            now.toISOString(),

          penaltyApplied: false,

          deliveryAssessment:
            assessment,
        },
      });

      const forwarding =
        await this.forwardToNextManager(
          tx,

          meeting,

          attempt,

          'NOTIFICATION_FAILED',
        );

      return {
        handled: true,

        reason:
          'NOTIFICATION_FAILURE_ESCALATED',

        failedAttemptId:
          attempt.id,

        penaltyCreated: false,

        ...forwarding,
      };
    });
}

   private async forwardToNextManager(
  tx: EntityManager,
  meeting: Meeting,
  currentAttempt: MeetingAssignmentAttempt,
  trigger:
    | 'REJECTED'
    | 'TIMED_OUT'
    | 'NOTIFICATION_FAILED',
) {
    const attemptRepo =
      tx.getRepository(
        MeetingAssignmentAttempt,
      );

    if (!currentAttempt.isCurrentAssignment) {
      throw new BadRequestException(
        'Assignment is no longer current',
      );
    }

    if (
      currentAttempt.responseStatus !== trigger
    ) {
      throw new BadRequestException(
        'Invalid assignment forwarding status',
      );
    }

    if (
      Number(meeting.assignedTo || 0) !==
      Number(currentAttempt.managerUserId)
    ) {
      throw new BadRequestException(
        'Meeting ownership has changed',
      );
    }

    if (!this.isEligibleMeeting(meeting)) {
      throw new BadRequestException(
        'Meeting is no longer eligible for automatic reassignment',
      );
    }

    const queue =
      currentAttempt.priorityQueueSnapshot || [];

    const currentIndex = queue.findIndex(
      (item) =>
        Number(item.managerUserId) ===
        Number(currentAttempt.managerUserId),
    );

    if (currentIndex < 0) {
      throw new BadRequestException(
        'Current manager is missing from assignment queue',
      );
    }

    const previousAttempts =
      await attemptRepo.find({
        where: {
          assignmentCycleId:
            currentAttempt.assignmentCycleId,
        },
      });

    const attemptedManagerIds = new Set(
      previousAttempts.map(
        (item) =>
          Number(item.managerUserId),
      ),
    );

    const configuration =
      await this.cityConfigurationService
        .getConfiguration();

    const managerMap = new Map(
      configuration.managers.map(
        (manager) => [
          manager.userId,
          manager,
        ],
      ),
    );

    const skippedManagers: Array<{
      managerUserId: number;
      issues: string[];
    }> = [];

    const remainingManagers: Array<{
      managerUserId: number;
      priority: number;
    }> = [];

    for (
      let index = currentIndex + 1;
      index < queue.length;
      index++
    ) {
      const item = queue[index];

      const managerUserId =
        Number(item.managerUserId);

      if (
        attemptedManagerIds.has(
          managerUserId,
        )
      ) {
        continue;
      }

      const manager =
        managerMap.get(managerUserId);

      if (
        !manager ||
        !manager.isReady ||
        !manager.staffId
      ) {
        skippedManagers.push({
          managerUserId,

          issues:
            manager?.issues ||
            ['INVALID_MEETING_MANAGER'],
        });

        continue;
      }

      const stillConfigured =
        configuration.priorities.some(
          (priority) =>
            priority.isActive &&
            priority.cityKey ===
              currentAttempt.cityKey &&
            Number(priority.managerUserId) ===
              managerUserId,
        );

      if (!stillConfigured) {
        skippedManagers.push({
          managerUserId,

          issues: [
            'MANAGER_REMOVED_FROM_CITY_QUEUE',
          ],
        });

        continue;
      }

      remainingManagers.push({
        managerUserId,

        priority: item.priority,
      });
    }

    // No further eligible manager:
    // the current manager retains ownership,
    // even after rejection or timeout.
    if (remainingManagers.length === 0) {
      currentAttempt.isLastManager = true;

      currentAttempt.isForcedRetention = true;

      currentAttempt.isCurrentAssignment = true;

      currentAttempt.closedAt = new Date();

      currentAttempt.closeReason =
        'FINAL_MANAGER_RETAINED';

      const retainedAttempt =
        await attemptRepo.save(
          currentAttempt,
        );

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId:
          currentAttempt.meetingGroupId,

        assignmentCycleId:
          currentAttempt.assignmentCycleId,

        attemptId:
          currentAttempt.id,

        managerUserId:
          currentAttempt.managerUserId,

        managerName:
          currentAttempt.managerName,

        eventType:
          MeetingAssignmentHistoryEvent
            .FINAL_MANAGER_RETAINED,

        eventSource: 'SYSTEM',

        performedBy: null,

        performedByName: 'SYSTEM',

        previousStatus: trigger,

        newStatus: trigger,

        remarks:
          'No further eligible manager. Current manager retains the meeting.',

        metadata: {
          trigger,

          cityKey:
            currentAttempt.cityKey,

          skippedManagers,
        },
      });

      return {
        forwarded: false,

        finalManagerRetained: true,

        notificationRequired: false,

        attempt: retainedAttempt,

        meeting,

        skippedManagers,
      };
    }

    const selected =
      remainingManagers[0];

    const nextManager =
      managerMap.get(
        selected.managerUserId,
      );

    if (
      !nextManager ||
      !nextManager.staffId
    ) {
      throw new BadRequestException(
        'Next Meeting Manager is not ready',
      );
    }

    const now = new Date();

    // Close the previous assignment before
    // creating the next current assignment.
    currentAttempt.isCurrentAssignment = false;

    currentAttempt.closedAt = now;

    currentAttempt.closeReason =
  trigger === 'REJECTED'
    ? 'FORWARDED_AFTER_REJECTION'
    : trigger === 'NOTIFICATION_FAILED'
      ? 'FORWARDED_AFTER_NOTIFICATION_FAILURE'
      : 'FORWARDED_AFTER_TIMEOUT';

    if (
      currentAttempt.activityStatus ===
      MeetingAssignmentActivityStatus.PENDING
    ) {
      currentAttempt.activityStatus =
        MeetingAssignmentActivityStatus.CANCELLED;
    }

    await attemptRepo.save(
      currentAttempt,
    );

    const nextAttemptNumber =
      Math.max(
        currentAttempt.attemptNumber,

        ...previousAttempts.map(
          (item) =>
            item.attemptNumber,
        ),
      ) + 1;

    const nextAttempt =
      await attemptRepo.save(
        attemptRepo.create({
          meetingId: meeting.id,

          meetingGroupId:
            currentAttempt.meetingGroupId,

          assignmentCycleId:
            currentAttempt.assignmentCycleId,

          attemptNumber:
            nextAttemptNumber,

          cityKey:
            currentAttempt.cityKey,

          cityResolutionSource:
            currentAttempt.cityResolutionSource,

          managerUserId:
            nextManager.userId,

          managerStaffId:
            nextManager.staffId,

          managerName:
            nextManager.managerName,

          managerPhone:
            nextManager.mobileNumber,

          priorityAtAssignment:
            selected.priority,

          priorityQueueSnapshot:
            currentAttempt.priorityQueueSnapshot,

          settingsSnapshot:
            currentAttempt.settingsSnapshot,

          isLastManager:
            remainingManagers.length === 1,

          isCurrentAssignment: true,

          isForcedRetention: false,

          previousAttemptId:
            currentAttempt.id,

          assignmentSource:
  trigger === 'REJECTED'
    ? 'AUTO_FORWARD_REJECTION'
    : trigger === 'NOTIFICATION_FAILED'
      ? 'AUTO_FORWARD_NOTIFICATION_FAILURE'
      : 'AUTO_FORWARD_TIMEOUT',

          assignedBy: null,

          assignedByName: 'SYSTEM',

          assignedAt: now,

          responseStatus:
            MeetingAssignmentResponseStatus
              .PENDING,

          responseDeadlineAt: null,

          rejectionReviewStatus:
            MeetingRejectionReviewStatus
              .NOT_REQUIRED,

          activityStatus:
            MeetingAssignmentActivityStatus
              .NOT_REQUIRED,
        }),
      );

   if (
  currentAttempt.settingsSnapshot
    ?.preserveHistoricalOwnership === true
) {
  await tx
    .getRepository(Meeting)
    .update(
      meeting.id,
      {
        assignedTo:
          nextManager.userId,

        assignedToName:
          nextManager.managerName,

        updatedByName:
          'SYSTEM',
      },
    );
} else {
  await this.updateMeetingOwnership(
    tx,

    currentAttempt.meetingGroupId,

    nextManager.userId,

    nextManager.managerName,

    {
      id: null,

      name: 'SYSTEM',
    },
  );
}

    await this.writeHistory(tx, {
      meetingId: meeting.id,

      meetingGroupId:
        currentAttempt.meetingGroupId,

      assignmentCycleId:
        currentAttempt.assignmentCycleId,

      attemptId:
        currentAttempt.id,

      managerUserId:
        currentAttempt.managerUserId,

      managerName:
        currentAttempt.managerName,

      eventType:
  trigger === 'NOTIFICATION_FAILED'
    ? MeetingAssignmentHistoryEvent
        .NOTIFICATION_FAILURE_FORWARDED
    : MeetingAssignmentHistoryEvent
        .REASSIGNED,

      eventSource: 'SYSTEM',

      performedBy: null,

      performedByName: 'SYSTEM',

      previousStatus: trigger,

      newStatus: trigger,

      remarks:
        'Meeting forwarded to next eligible manager',

      metadata: {
        trigger,

        nextAttemptId:
          nextAttempt.id,

        nextManagerUserId:
          nextManager.userId,

        nextManagerName:
          nextManager.managerName,

        skippedManagers,
      },
    });

    await this.writeHistory(tx, {
      meetingId: meeting.id,

      meetingGroupId:
        currentAttempt.meetingGroupId,

      assignmentCycleId:
        currentAttempt.assignmentCycleId,

      attemptId:
        nextAttempt.id,

      managerUserId:
        nextManager.userId,

      managerName:
        nextManager.managerName,

      eventType:
        MeetingAssignmentHistoryEvent
          .ASSIGNED,

      eventSource: 'SYSTEM',

      performedBy: null,

      performedByName: 'SYSTEM',

      newStatus:
        MeetingAssignmentResponseStatus
          .PENDING,

      remarks:
        'Assigned to next manager in city priority queue',

      metadata: {
        trigger,

        previousAttemptId:
          currentAttempt.id,

        previousManagerUserId:
          currentAttempt.managerUserId,

        priority:
          selected.priority,

        isLastManager:
          nextAttempt.isLastManager,
      },
    });

    return {
      forwarded: true,

      finalManagerRetained: false,

      notificationRequired: true,

      attempt: nextAttempt,

      meeting: {
        ...meeting,

        assignedTo:
          nextManager.userId,

        assignedToName:
          nextManager.managerName,
      },

      skippedManagers,
    };
  }

 async registerRejectionRequest(
  attemptId: number,
  input: {
    whatsappPhone: string;
    originalWhatsappMessageId: string;
    incomingWhatsappMessageId: string;
    whatsappRespondedAt: Date;
  },
) {
  const incomingMessageId = String(
    input.incomingWhatsappMessageId || '',
  ).trim();

  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0 ||
    !incomingMessageId
  ) {
    throw new BadRequestException(
      'Invalid rejection request',
    );
  }

  const normalizePhone = (
    value: unknown,
  ): string => {
    const digits = String(value || '')
      .replace(/\D/g, '');

    return digits.length === 12 &&
      digits.startsWith('91')
      ? digits.slice(2)
      : digits;
  };

  await this.settingsService.getSettings();

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const settings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (
        !settings.isEnabled ||
        !settings.whatsappResponseEnabled
      ) {
        return {
          registered: false,

          reason:
            'WHATSAPP_RESPONSE_DISABLED',
        };
      }

      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const initialAttempt =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },
        });

      if (!initialAttempt) {
        throw new NotFoundException(
          'Assignment attempt not found',
        );
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroupById(
  tx,
  initialAttempt.meetingGroupId,
);

      const attempt =
        await attemptRepo.findOneOrFail({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      const incomingPhone =
        normalizePhone(
          input.whatsappPhone,
        );

      if (
        !/^[6-9]\d{9}$/.test(incomingPhone) ||
        incomingPhone !==
          normalizePhone(
            attempt.managerPhone,
          ) ||
        !attempt.whatsappMessageId ||
        attempt.whatsappMessageId !==
          input.originalWhatsappMessageId
      ) {
        throw new BadRequestException(
          'Invalid WhatsApp assignment identity',
        );
      }

      if (
        attempt.meetingGroupId !==
          meetingGroupId ||
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING ||
        Number(meeting.assignedTo) !==
          attempt.managerUserId ||
        !this.isEligibleMeeting(meeting) ||
        attempt.settingsSnapshot
          ?.whatsappResponseEnabled !== true
      ) {
        return {
          registered: false,

          reason:
            'ASSIGNMENT_IS_NO_LONGER_CURRENT',
        };
      }

      const now = new Date();

const whatsappRespondedAt =
  input.whatsappRespondedAt;

if (
  !(whatsappRespondedAt instanceof Date) ||
  !Number.isFinite(
    whatsappRespondedAt.getTime(),
  ) ||
  whatsappRespondedAt.getTime() >
    now.getTime()
) {
  return {
    registered: false,

    reason:
      'INVALID_WHATSAPP_RESPONSE_TIMESTAMP',
  };
}

if (
  !attempt.whatsappSentAt ||
  !attempt.responseDeadlineAt
) {
  return {
    registered: false,

    reason:
      'RESPONSE_TIMER_NOT_STARTED',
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
    registered: false,

    reason:
      'WHATSAPP_RESPONSE_BEFORE_ASSIGNMENT',
  };
}

if (
  this.deadlineService
    .isDeadlineReached(
      attempt.responseDeadlineAt,
      whatsappRespondedAt,
    )
) {
  return {
    registered: false,

    reason:
      'RESPONSE_DEADLINE_EXPIRED',
  };
}

      if (
        attempt.rejectionReasonRequestedAt
      ) {
        return {
          registered: true,

          reason:
            'REJECTION_REQUEST_ALREADY_REGISTERED',

          attempt,
        };
      }

      const existingRequest =
        await attemptRepo.findOne({
          where: {
            rejectionRequestMessageId:
              incomingMessageId,
          },
        });

      if (
        existingRequest &&
        existingRequest.id !== attempt.id
      ) {
        throw new BadRequestException(
          'WhatsApp rejection request has already been used',
        );
      }

      attempt.rejectionReasonRequestedAt =
  whatsappRespondedAt;

      attempt.rejectionRequestMessageId =
        incomingMessageId;

      const saved =
        await attemptRepo.save(attempt);

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId,

        assignmentCycleId:
          attempt.assignmentCycleId,

        attemptId: attempt.id,

        managerUserId:
          attempt.managerUserId,

        managerName:
          attempt.managerName,

        eventType:
          MeetingAssignmentHistoryEvent
            .REJECTION_REASON_REQUESTED,

        eventSource: 'WHATSAPP',

        performedBy:
          attempt.managerUserId,

        performedByName:
          attempt.managerName,

        previousStatus:
          attempt.responseStatus,

        newStatus:
          attempt.responseStatus,

        remarks:
          'Manager pressed Reject. Mandatory rejection reason is awaited.',

        metadata: {
          incomingWhatsappMessageId:
            incomingMessageId,

          requestedAt:
  whatsappRespondedAt.toISOString(),

requestProcessedAt:
  now.toISOString(),

          originalWhatsappMessageId:
            attempt.whatsappMessageId,

          responseDeadlineAt:
            attempt.responseDeadlineAt
              .toISOString(),

          promptRegistered: false,
        },
      });

      return {
        registered: true,

        reason:
          'REJECTION_REQUEST_REGISTERED',

        attempt: saved,
      };
    });
}

async recordRejectionPromptFailure(
  attemptId: number,
  failureReason: string,
) {
  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0
  ) {
    throw new BadRequestException(
      'Invalid assignment attempt ID',
    );
  }

  const reason = String(
    failureReason ||
      'REJECTION_PROMPT_FAILED',
  ).trim().slice(0, 2000);

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const attempt =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!attempt) {
        return {
          recorded: false,

          reason:
            'ASSIGNMENT_ATTEMPT_NOT_FOUND',
        };
      }

      if (
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING ||
        !attempt.rejectionReasonRequestedAt ||
        attempt.rejectionReasonPromptMessageId
      ) {
        return {
          recorded: false,

          reason:
            'REJECTION_PROMPT_FAILURE_NOT_APPLICABLE',
        };
      }

      const previousFailure =
        attempt.rejectionPromptFailureReason;

      const now = new Date();

      attempt.rejectionPromptFailureReason =
        reason;

      attempt.rejectionPromptLastAttemptAt =
        now;

      await attemptRepo.save(attempt);

      if (previousFailure !== reason) {
        await this.writeHistory(tx, {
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
              .REJECTION_REASON_PROMPT_FAILED,

          eventSource: 'SYSTEM',

          performedBy: null,

          performedByName: 'SYSTEM',

          previousStatus:
            attempt.responseStatus,

          newStatus:
            attempt.responseStatus,

          remarks:
            'Rejection reason prompt could not be confirmed. Notification recovery is required.',

          metadata: {
            failureReason:
              reason,

            previousFailureReason:
              previousFailure || null,

            failedAt:
              now.toISOString(),

            rejectionRequestedAt:
              attempt.rejectionReasonRequestedAt
                .toISOString(),

            responseDeadlineAt:
              attempt.responseDeadlineAt
                ?.toISOString() || null,
          },
        });
      }

      return {
        recorded: true,

        reason:
          'REJECTION_PROMPT_FAILURE_RECORDED',

        attemptId:
          attempt.id,
      };
    });
}

  async registerRejectionReasonPrompt(
  attemptId: number,
  input: {
    whatsappPhone: string;
    originalWhatsappMessageId: string;
    promptLogId: number;
    promptMessageId: string;
    requestedAt: Date;
  },
) {
  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0 ||
    !Number.isSafeInteger(input.promptLogId) ||
    input.promptLogId <= 0 ||
    !String(input.promptMessageId || '').trim() ||
    !Number.isFinite(
      new Date(input.requestedAt).getTime(),
    )
  ) {
    throw new BadRequestException(
      'Invalid rejection reason prompt details',
    );
  }

  const normalizePhone = (
    value: unknown,
  ): string => {
    const digits = String(value || '')
      .replace(/\D/g, '');

    return digits.length === 12 &&
      digits.startsWith('91')
      ? digits.slice(2)
      : digits;
  };

  await this.settingsService.getSettings();

  return this.meetingRepository.manager
    .transaction(async (tx) => {
      const settings =
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

      if (
        !settings.isEnabled ||
        !settings.whatsappResponseEnabled
      ) {
        return {
          registered: false,

          reason:
            'WHATSAPP_RESPONSE_DISABLED',
        };
      }

      const attemptRepo =
        tx.getRepository(
          MeetingAssignmentAttempt,
        );

      const initialAttempt =
        await attemptRepo.findOne({
          where: {
            id: attemptId,
          },
        });

      if (!initialAttempt) {
        throw new NotFoundException(
          'Assignment attempt not found',
        );
      }

      const {
        meeting,
        meetingGroupId,
      } = await this.lockMeetingGroupById(
  tx,
  initialAttempt.meetingGroupId,
);

      const attempt =
        await attemptRepo.findOneOrFail({
          where: {
            id: attemptId,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      const incomingPhone =
        normalizePhone(
          input.whatsappPhone,
        );

      if (
        !/^[6-9]\d{9}$/.test(incomingPhone) ||
        incomingPhone !==
          normalizePhone(
            attempt.managerPhone,
          ) ||
        !attempt.whatsappMessageId ||
        attempt.whatsappMessageId !==
          input.originalWhatsappMessageId
      ) {
        throw new BadRequestException(
          'Invalid WhatsApp assignment identity',
        );
      }

      if (
        attempt.meetingGroupId !==
          meetingGroupId ||
        !attempt.isCurrentAssignment ||
        attempt.responseStatus !==
          MeetingAssignmentResponseStatus.PENDING ||
        Number(meeting.assignedTo) !==
          attempt.managerUserId ||
        !this.isEligibleMeeting(meeting) ||
        attempt.settingsSnapshot
          ?.whatsappResponseEnabled !== true
      ) {
        return {
          registered: false,

          reason:
            'ASSIGNMENT_IS_NO_LONGER_CURRENT',
        };
      }

      if (
  !attempt.whatsappSentAt ||
  !attempt.responseDeadlineAt
) {
  return {
    registered: false,

    reason:
      'RESPONSE_TIMER_NOT_STARTED',
  };
}

if (
  !attempt.rejectionReasonRequestedAt ||
  !attempt.rejectionRequestMessageId
) {
  return {
    registered: false,

    reason:
      'REJECTION_REQUEST_NOT_REGISTERED',
  };
}

      if (
        attempt.rejectionReasonPromptMessageId
      ) {
        if (
          attempt.rejectionReasonPromptMessageId ===
            input.promptMessageId &&
          attempt.rejectionReasonPromptLogId ===
            input.promptLogId
        ) {
          return {
            registered: true,

            reason:
              'REJECTION_PROMPT_ALREADY_REGISTERED',

            attempt,
          };
        }

        return {
          registered: false,

          reason:
            'DIFFERENT_REJECTION_PROMPT_ALREADY_REGISTERED',
        };
      }

      const requestedAt =
  new Date(input.requestedAt);

if (
  requestedAt.getTime() <
    new Date(
      attempt.whatsappSentAt,
    ).getTime() ||
  requestedAt.getTime() <
    new Date(
      attempt.rejectionReasonRequestedAt,
    ).getTime() ||
  requestedAt.getTime() >
    Date.now()
) {
  throw new BadRequestException(
    'Invalid rejection prompt timestamp',
  );
}

const previousResponseDeadlineAt =
  new Date(
    attempt.responseDeadlineAt,
  );

if (!attempt.originalResponseDeadlineAt) {
  attempt.originalResponseDeadlineAt =
    previousResponseDeadlineAt;
}

const snapshotSettings =
  Object.assign(
    new MeetingAccountabilitySettings(),
    attempt.settingsSnapshot,
  );

const protectedDeadline =
  this.deadlineService
    .calculateResponseDeadline(
      requestedAt,
      snapshotSettings,
    );

attempt.responseDeadlineAt =
  new Date(
    Math.max(
      previousResponseDeadlineAt.getTime(),
      protectedDeadline.getTime(),
    ),
  );

attempt.rejectionPromptLastAttemptAt =
  requestedAt;

attempt.rejectionPromptFailureReason =
  null;

      attempt.rejectionReasonPromptLogId =
        input.promptLogId;

      attempt.rejectionReasonPromptMessageId =
        input.promptMessageId;

      const saved =
        await attemptRepo.save(attempt);

      await this.writeHistory(tx, {
        meetingId: meeting.id,

        meetingGroupId,

        assignmentCycleId:
          attempt.assignmentCycleId,

        attemptId: attempt.id,

        managerUserId:
          attempt.managerUserId,

        managerName:
          attempt.managerName,

       eventType:
  MeetingAssignmentHistoryEvent
    .REJECTION_REASON_PROMPT_SENT,

        eventSource: 'WHATSAPP',

        performedBy:
          attempt.managerUserId,

        performedByName:
          attempt.managerName,

        previousStatus:
          attempt.responseStatus,

        newStatus:
          attempt.responseStatus,

        remarks:
          'Manager requested rejection. Mandatory rejection reason is awaited.',

       metadata: {
  rejectionRequestedAt:
    attempt.rejectionReasonRequestedAt
      .toISOString(),

  promptSentAt:
    requestedAt.toISOString(),

  promptLogId:
    input.promptLogId,

  promptMessageId:
    input.promptMessageId,

  originalResponseDeadlineAt:
    attempt.originalResponseDeadlineAt
      ?.toISOString() || null,

  previousResponseDeadlineAt:
    previousResponseDeadlineAt
      .toISOString(),

  responseDeadlineAt:
    attempt.responseDeadlineAt
      .toISOString(),

  responseDeadlineExtended:
    attempt.responseDeadlineAt.getTime() >
    previousResponseDeadlineAt.getTime(),

  extensionReason:
    'REJECTION_REASON_PROMPT_RESPONSE_WINDOW',
},
      });

      return {
        registered: true,

        reason:
          'REJECTION_PROMPT_REGISTERED',

        attempt: saved,
      };
    });
}

    async processAssignmentResponse(
    attemptId: number,
    input: {
      response:
        | 'ACCEPTED'
        | 'REJECTED'
        | 'TIMED_OUT';

      source:
        | 'CRM'
        | 'WHATSAPP'
        | 'SYSTEM';

      managerUserId?: number;

      whatsappPhone?: string;

      originalWhatsappMessageId?: string;

rejectionReason?: string;

rejectionReasonPromptMessageId?: string;

incomingWhatsappMessageId?: string;

whatsappRespondedAt?: Date;
    },
    existingTransaction?: EntityManager,
    options?: {
      suppressTimeoutForwarding?: boolean;
    },
  ) {
    if (
      !Number.isSafeInteger(attemptId) ||
      attemptId <= 0
    ) {
      throw new BadRequestException(
        'Invalid assignment attempt ID',
      );
    }

    if (
      ![
        'ACCEPTED',
        'REJECTED',
        'TIMED_OUT',
      ].includes(input.response)
    ) {
      throw new BadRequestException(
        'Invalid assignment response',
      );
    }

    if (
      ![
        'CRM',
        'WHATSAPP',
        'SYSTEM',
      ].includes(input.source)
    ) {
      throw new BadRequestException(
        'Invalid response source',
      );
    }

    if (
      (input.response === 'TIMED_OUT') !==
      (input.source === 'SYSTEM')
    ) {
      throw new BadRequestException(
        'Invalid system response',
      );
    }

    const rejectionReason =
      String(
        input.rejectionReason || '',
      ).trim();

    if (
      input.response === 'REJECTED' &&
      !rejectionReason
    ) {
      throw new BadRequestException(
        'Rejection reason is required',
      );
    }

    if (rejectionReason.length > 5000) {
      throw new BadRequestException(
        'Rejection reason is too long',
      );
    }

   if (
  existingTransaction &&
  !existingTransaction.queryRunner
    ?.isTransactionActive
) {
  throw new Error(
    'Assignment response processing requires an active transaction',
  );
}

if (
  options?.suppressTimeoutForwarding === true &&
  (
    !existingTransaction ||
    input.response !== 'TIMED_OUT' ||
    input.source !== 'SYSTEM'
  )
) {
  throw new BadRequestException(
    'Timeout forwarding can only be suppressed during transactional system settlement',
  );
}

if (!existingTransaction) {
  await this.settingsService.getSettings();
}

const executeResponse = async (
  tx: EntityManager,
) => {
        const settings = await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

        if (!settings.isEnabled) {
          return {
            handled: false,
            reason: 'AUTOMATION_DISABLED',
          };
        }

        if (
          input.source === 'WHATSAPP' &&
          !settings.whatsappResponseEnabled
        ) {
          return {
            handled: false,
            reason: 'WHATSAPP_RESPONSE_DISABLED',
          };
        }

        const attemptRepo =
          tx.getRepository(
            MeetingAssignmentAttempt,
          );

        const initialAttempt =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },
          });

        if (!initialAttempt) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        // Maintain the same locking order
        // used during assignment creation.
        const {
          meeting,
          meetingGroupId,
        } = await this.lockMeetingGroupById(
          tx,
          initialAttempt.meetingGroupId,
        );

        const attempt =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!attempt) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        if (
          attempt.meetingGroupId !==
          meetingGroupId
        ) {
          throw new BadRequestException(
            'Assignment meeting group mismatch',
          );
        }

        // Validate the identity before
        // returning any assignment information.
        if (input.source === 'CRM') {
          if (
            Number(input.managerUserId || 0) !==
            Number(attempt.managerUserId)
          ) {
            throw new BadRequestException(
              'This assignment does not belong to you',
            );
          }
        }

        if (input.source === 'WHATSAPP') {
          const normalizePhone = (
            value: unknown,
          ) => {
            const digits = String(
              value || '',
            ).replace(/\D/g, '');

            if (
              digits.length === 12 &&
              digits.startsWith('91')
            ) {
              return digits.slice(2);
            }

            return digits;
          };

          const incomingPhone =
            normalizePhone(
              input.whatsappPhone,
            );

          const assignedPhone =
            normalizePhone(
              attempt.managerPhone,
            );

          if (
            !/^[6-9]\d{9}$/.test(
              incomingPhone,
            ) ||
            incomingPhone !== assignedPhone
          ) {
            throw new BadRequestException(
              'WhatsApp sender does not match assigned manager',
            );
          }

          if (
            !attempt.whatsappMessageId ||
            !input.originalWhatsappMessageId ||
            attempt.whatsappMessageId !==
              input.originalWhatsappMessageId
          ) {
            throw new BadRequestException(
              'WhatsApp response does not match this assignment',
            );
          }

          if (input.response === 'REJECTED') {
  if (
    !attempt.rejectionReasonRequestedAt ||
    !attempt.rejectionReasonPromptMessageId ||
    !input.rejectionReasonPromptMessageId ||
    attempt.rejectionReasonPromptMessageId !==
      input.rejectionReasonPromptMessageId
  ) {
    throw new BadRequestException(
      'Rejection reason does not match the assignment prompt',
    );
  }

  const incomingMessageId = String(
    input.incomingWhatsappMessageId || '',
  ).trim();

  if (!incomingMessageId) {
    throw new BadRequestException(
      'Incoming WhatsApp rejection message ID is required',
    );
  }

  const existingReasonMessage =
    await attemptRepo.findOne({
      where: {
        rejectionReasonMessageId:
          incomingMessageId,
      },
    });

  if (
    existingReasonMessage &&
    existingReasonMessage.id !== attempt.id
  ) {
    throw new BadRequestException(
      'This WhatsApp rejection reason has already been used',
    );
  }
}
        }

        // Prevent duplicate or stale responses.
        if (
          !attempt.isCurrentAssignment ||
          attempt.responseStatus !==
            MeetingAssignmentResponseStatus.PENDING
        ) {
          return {
            handled: false,

            reason:
              'ASSIGNMENT_ALREADY_PROCESSED',

            attemptId: attempt.id,

            responseStatus:
              attempt.responseStatus,
          };
        }

        if (
          Number(meeting.assignedTo || 0) !==
          Number(attempt.managerUserId)
        ) {
          return {
            handled: false,

            reason:
              'MEETING_OWNERSHIP_CHANGED',
          };
        }

        if (!this.isEligibleMeeting(meeting)) {
          return {
            handled: false,

            reason:
              'MEETING_NOT_ELIGIBLE',
          };
        }

        const now = new Date();

        // A response deadline must only exist
        // after successful notification.
        if (
          !attempt.whatsappSentAt ||
          !attempt.responseDeadlineAt
        ) {
          return {
            handled: false,

            reason:
              'RESPONSE_TIMER_NOT_STARTED',
          };
        }

       let effectiveResponseAt = now;

if (input.source === 'WHATSAPP') {
  const whatsappRespondedAt =
    input.whatsappRespondedAt;

  if (
    !(whatsappRespondedAt instanceof Date) ||
    !Number.isFinite(
      whatsappRespondedAt.getTime(),
    ) ||
    whatsappRespondedAt.getTime() >
      now.getTime()
  ) {
    return {
      handled: false,

      reason:
        'INVALID_WHATSAPP_RESPONSE_TIMESTAMP',
    };
  }

  // WhatsApp timestamps have second-level
  // precision, while CRM timestamps
  // include milliseconds.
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
      handled: false,

      reason:
        'WHATSAPP_RESPONSE_BEFORE_ASSIGNMENT',
    };
  }

  effectiveResponseAt =
    whatsappRespondedAt;
}

if (input.response === 'TIMED_OUT') {
  const deliveryAssessment =
    await this.deliveryService
      .getDeliveryAssessment(
        attempt,
        tx,
      );

  if (!deliveryAssessment.deliveryVerified) {
    return {
      handled: false,

      reason:
        'WHATSAPP_DELIVERY_NOT_VERIFIED',

      deliveryAssessment,
    };
  }

  const timeoutSettings =
    Object.assign(
      new MeetingAccountabilitySettings(),
      attempt.settingsSnapshot,
    );

  const assignmentDeliveredAt =
    new Date(
      Math.max(
        new Date(
          attempt.whatsappSentAt!,
        ).getTime(),

        new Date(
          deliveryAssessment.assignment
            .deliveredAt!,
        ).getTime(),
      ),
    );

  let protectedDeadline =
    this.deadlineService
      .calculateResponseDeadline(
        assignmentDeliveredAt,
        timeoutSettings,
      );

  if (
    deliveryAssessment.rejectionPrompt
      .required
  ) {
    const promptDeliveredAt =
      new Date(
        Math.max(
          assignmentDeliveredAt.getTime(),

          new Date(
            attempt.rejectionReasonRequestedAt!,
          ).getTime(),

          new Date(
            deliveryAssessment.rejectionPrompt
              .deliveredAt!,
          ).getTime(),
        ),
      );

    const promptDeadline =
      this.deadlineService
        .calculateResponseDeadline(
          promptDeliveredAt,
          timeoutSettings,
        );

    protectedDeadline =
      new Date(
        Math.max(
          protectedDeadline.getTime(),
          promptDeadline.getTime(),
        ),
      );
  }

  if (
    protectedDeadline.getTime() >
    attempt.responseDeadlineAt.getTime()
  ) {
    return {
      handled: false,

      reason:
        'DELIVERY_DEADLINE_REFRESH_REQUIRED',

      protectedDeadline,
    };
  }
}

const deadlineReached =
  this.deadlineService
    .isDeadlineReached(
      attempt.responseDeadlineAt,

      input.response === 'TIMED_OUT'
        ? now
        : effectiveResponseAt,
    );

        if (
          input.response === 'TIMED_OUT' &&
          !deadlineReached
        ) {
          return {
            handled: false,

            reason:
              'RESPONSE_DEADLINE_NOT_REACHED',
          };
        }

        if (input.response === 'TIMED_OUT') {
  const processingGraceMs =
    2 * 60 * 1000;

  const timeoutFinalizationAt =
    attempt.responseDeadlineAt.getTime() +
    processingGraceMs;

  if (
    now.getTime() <
    timeoutFinalizationAt
  ) {
    return {
      handled: false,

      reason:
        'RESPONSE_PROCESSING_GRACE_PERIOD',

      timeoutFinalizationAt:
        new Date(timeoutFinalizationAt),
    };
  }
}

if (input.response === 'TIMED_OUT') {
  const pendingResponse =
    await this.findUnprocessedTimelyResponse(
      tx,
      attempt,
    );

  if (pendingResponse) {
    return {
      handled: false,

      reason:
        'UNPROCESSED_TIMELY_WHATSAPP_RESPONSE',

      pendingResponse,
    };
  }
}

        if (
          input.response !== 'TIMED_OUT' &&
          deadlineReached
        ) {
          return {
            handled: false,

            reason:
              'RESPONSE_DEADLINE_EXPIRED',
          };
        }

        if (input.source === 'WHATSAPP') {
  const incomingMessageId = String(
    input.incomingWhatsappMessageId || '',
  ).trim();

  if (!incomingMessageId) {
    return {
      handled: false,

      reason:
        'WHATSAPP_RESPONSE_MESSAGE_ID_MISSING',
    };
  }

  const existingResponse =
    await attemptRepo.findOne({
      where: {
        responseWhatsappMessageId:
          incomingMessageId,
      },
    });

  if (
    existingResponse &&
    existingResponse.id !== attempt.id
  ) {
    return {
      handled: false,

      reason:
        'WHATSAPP_RESPONSE_ALREADY_USED',
    };
  }

  attempt.responseWhatsappMessageId =
    incomingMessageId;
}

attempt.responseProcessedAt = now;

        const snapshotSettings =
          Object.assign(
            new MeetingAccountabilitySettings(),
            attempt.settingsSnapshot,
          );

        const actorId =
          input.source === 'SYSTEM'
            ? null
            : attempt.managerUserId;

        const actorName =
          input.source === 'SYSTEM'
            ? 'SYSTEM'
            : attempt.managerName;

        // ACCEPTED
        if (input.response === 'ACCEPTED') {
          attempt.responseStatus =
            MeetingAssignmentResponseStatus
              .ACCEPTED;

          attempt.respondedAt =
  effectiveResponseAt;

attempt.acceptedAt =
  effectiveResponseAt;

          attempt.responseSource =
            input.source;

          attempt.rejectionReviewStatus =
            MeetingRejectionReviewStatus
              .NOT_REQUIRED;

          const activityDeadline =
  this.deadlineService
    .calculateActivityDeadline(
      effectiveResponseAt,
      snapshotSettings,
    );

         const activityDeadlineAvailable =
  activityDeadline.getTime() >
  effectiveResponseAt.getTime();

attempt.activityDeadlineAt =
  activityDeadlineAvailable
    ? activityDeadline
    : null;

attempt.activityStatus =
  activityDeadlineAvailable
    ? MeetingAssignmentActivityStatus
        .PENDING
    : MeetingAssignmentActivityStatus
        .NOT_REQUIRED;

          const savedAttempt =
            await attemptRepo.save(
              attempt,
            );

          await this.writeHistory(tx, {
            meetingId: meeting.id,

            meetingGroupId,

            assignmentCycleId:
              attempt.assignmentCycleId,

            attemptId: attempt.id,

            managerUserId:
              attempt.managerUserId,

            managerName:
              attempt.managerName,

            eventType:
              MeetingAssignmentHistoryEvent
                .ACCEPTED,

            eventSource:
              input.source,

            performedBy: actorId,

            performedByName:
              actorName,

            previousStatus:
              MeetingAssignmentResponseStatus
                .PENDING,

            newStatus:
              MeetingAssignmentResponseStatus
                .ACCEPTED,

            remarks:
              'Meeting assignment accepted',

            metadata: {
              acceptedAt:
  effectiveResponseAt.toISOString(),

responseProcessedAt:
  now.toISOString(),

responseWhatsappMessageId:
  attempt.responseWhatsappMessageId ||
  null,

              activityDeadlineAt:
                attempt.activityDeadlineAt
                  ?.toISOString() || null,

              activityDeadlineAvailable,

              isLastManager:
                attempt.isLastManager,
            },
          });

          await this.recoverTimelyActivityEvidence(
  tx,

  savedAttempt,

  meeting,
);

          return {
            handled: true,

            reason:
              'ASSIGNMENT_ACCEPTED',

            notificationRequired: false,

            attempt: savedAttempt,

            meeting,
          };
        }

        // REJECTED
        if (input.response === 'REJECTED') {
          attempt.responseStatus =
            MeetingAssignmentResponseStatus
              .REJECTED;

         attempt.respondedAt =
  effectiveResponseAt;

attempt.rejectedAt =
  effectiveResponseAt;

          attempt.responseSource =
            input.source;

         attempt.rejectionReason =
  rejectionReason;

if (input.source === 'WHATSAPP') {
  attempt.rejectionReasonMessageId =
    String(
      input.incomingWhatsappMessageId,
    ).trim();
}

attempt.rejectionReviewStatus =
  MeetingRejectionReviewStatus
    .PENDING;

          await attemptRepo.save(
            attempt,
          );

          await this.writeHistory(tx, {
            meetingId: meeting.id,

            meetingGroupId,

            assignmentCycleId:
              attempt.assignmentCycleId,

            attemptId: attempt.id,

            managerUserId:
              attempt.managerUserId,

            managerName:
              attempt.managerName,

            eventType:
              MeetingAssignmentHistoryEvent
                .REJECTED,

            eventSource:
              input.source,

            performedBy: actorId,

            performedByName:
              actorName,

            previousStatus:
              MeetingAssignmentResponseStatus
                .PENDING,

            newStatus:
              MeetingAssignmentResponseStatus
                .REJECTED,

            remarks:
              rejectionReason,

           metadata: {
  rejectedAt:
  effectiveResponseAt.toISOString(),

responseProcessedAt:
  now.toISOString(),

responseWhatsappMessageId:
  attempt.responseWhatsappMessageId ||
  null,

  rejectionReviewStatus:
    attempt.rejectionReviewStatus,

  originalWhatsappMessageId:
    input.source === 'WHATSAPP'
      ? attempt.whatsappMessageId
      : null,

  rejectionReasonRequestedAt:
    attempt.rejectionReasonRequestedAt
      ?.toISOString() || null,

  rejectionReasonPromptMessageId:
    input.source === 'WHATSAPP'
      ? attempt.rejectionReasonPromptMessageId
      : null,

  rejectionReasonMessageId:
    input.source === 'WHATSAPP'
      ? attempt.rejectionReasonMessageId
      : null,
},
          });

          const forwarding =
            await this.forwardToNextManager(
              tx,

              meeting,

              attempt,

              'REJECTED',
            );

          return {
            handled: true,

            reason:
              'ASSIGNMENT_REJECTED',

            rejectionReviewRequired: true,

            rejectedAttemptId:
              attempt.id,

            ...forwarding,
          };
        }

        // TIMED OUT
        attempt.responseStatus =
          MeetingAssignmentResponseStatus
            .TIMED_OUT;

        attempt.timedOutAt = now;

        attempt.responseSource = 'SYSTEM';

        await attemptRepo.save(
          attempt,
        );

        await this.writeHistory(tx, {
          meetingId: meeting.id,

          meetingGroupId,

          assignmentCycleId:
            attempt.assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            attempt.managerUserId,

          managerName:
            attempt.managerName,

          eventType:
            MeetingAssignmentHistoryEvent
              .RESPONSE_TIMED_OUT,

          eventSource: 'SYSTEM',

          performedBy: null,

          performedByName: 'SYSTEM',

          previousStatus:
            MeetingAssignmentResponseStatus
              .PENDING,

          newStatus:
            MeetingAssignmentResponseStatus
              .TIMED_OUT,

          remarks:
            'Manager did not respond within configured working-hours deadline',

          metadata: {
            responseDeadlineAt:
              attempt.responseDeadlineAt
                .toISOString(),

            timedOutAt:
              now.toISOString(),

            penaltyEnabled:
              snapshotSettings
                .responseTimeoutPenaltyEnabled,

            penaltyAmount:
              snapshotSettings
                .responseTimeoutPenaltyAmount,
          },
        });

        const penaltyResult =
  await this.penaltyService.createPenaltyIncident(
    tx,

    attempt,

    MeetingAccountabilityPenaltyType
      .RESPONSE_TIMEOUT,

    attempt.responseDeadlineAt,

    {
      id: null,

      name: 'SYSTEM',
    },
  );

       const forwarding =
  options?.suppressTimeoutForwarding === true
    ? {
        forwarded: false,
        finalManagerRetained: false,
        notificationRequired: false,
      }
    : await this.forwardToNextManager(
        tx,

        meeting,

        attempt,

        'TIMED_OUT',
      );

        return {
  handled: true,

  reason:
    'ASSIGNMENT_TIMED_OUT',

  timedOutAttemptId:
    attempt.id,

  penaltyRequired:
    snapshotSettings
      .responseTimeoutPenaltyEnabled,

  penaltyCreated:
    penaltyResult.created,

  penaltyId:
    penaltyResult.penalty?.id || null,

   penaltyResult:
    penaltyResult.reason,

  ...forwarding,
};
  };

  if (existingTransaction) {
    return executeResponse(
      existingTransaction,
    );
  }

  return this.meetingRepository.manager
    .transaction(executeResponse);
}

    async reviewRejectionReason(
    attemptId: number,
    body: {
      decision: 'APPROVED' | 'REJECTED';
      remarks?: string;
    },
    user: any,
  ) {
    const allowedRoles = [
      'OWNER',
      'MARKETING_HEAD',
      'MEETING_ASSISTANT',
    ];

    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (
      !roles.some(
        (role: string) =>
          allowedRoles.includes(role),
      )
    ) {
      throw new ForbiddenException(
        'You are not authorized to review meeting rejection reasons',
      );
    }

    if (
      !Number.isSafeInteger(attemptId) ||
      attemptId <= 0
    ) {
      throw new BadRequestException(
        'Invalid assignment attempt ID',
      );
    }

    const decision = String(
      body?.decision || '',
    )
      .trim()
      .toUpperCase();

    if (
      decision !== 'APPROVED' &&
      decision !== 'REJECTED'
    ) {
      throw new BadRequestException(
        'Review decision must be APPROVED or REJECTED',
      );
    }

    const remarks = String(
      body?.remarks || '',
    ).trim();

    if (
      decision === 'REJECTED' &&
      !remarks
    ) {
      throw new BadRequestException(
        'Review remarks are required when rejecting a reason',
      );
    }

    if (remarks.length > 5000) {
      throw new BadRequestException(
        'Review remarks are too long',
      );
    }

    const actor = this.getActor(user);

    if (!actor.id) {
      throw new ForbiddenException(
        'Invalid reviewer identity',
      );
    }

    await this.settingsService.getSettings();

    return this.meetingRepository.manager
      .transaction(async (tx) => {
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },

            lock: {
              mode: 'pessimistic_read',
            },
          });

        const attemptRepo =
          tx.getRepository(
            MeetingAssignmentAttempt,
          );

        const initialAttempt =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },
          });

        if (!initialAttempt) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        const meetingGroupId = Number(
  initialAttempt.meetingGroupId,
);

if (
  !Number.isSafeInteger(meetingGroupId) ||
  meetingGroupId <= 0
) {
  throw new BadRequestException(
    'Invalid assignment meeting group ID',
  );
}

// Historical rejection reviews must remain
// available even after all meeting versions
// have been deleted.
await tx.query(
  `
    SELECT pg_advisory_xact_lock(
      hashtextextended($1::text, 0)
    )
  `,
  [
    `MEETING_ACCOUNTABILITY_GROUP:${meetingGroupId}`,
  ],
);

        const attempt =
          await attemptRepo.findOne({
            where: {
              id: attemptId,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!attempt) {
          throw new NotFoundException(
            'Assignment attempt not found',
          );
        }

        if (
          attempt.meetingGroupId !==
          meetingGroupId
        ) {
          throw new BadRequestException(
            'Assignment meeting group mismatch',
          );
        }

        if (
          attempt.responseStatus !==
          MeetingAssignmentResponseStatus.REJECTED
        ) {
          throw new BadRequestException(
            'Only rejected assignments can be reviewed',
          );
        }

        if (
          attempt.rejectionReviewStatus !==
          MeetingRejectionReviewStatus.PENDING
        ) {
          throw new BadRequestException(
            'This rejection reason has already been reviewed',
          );
        }

        if (
          Number(actor.id) ===
          Number(attempt.managerUserId)
        ) {
          throw new ForbiddenException(
            'Managers cannot review their own rejection reasons',
          );
        }

        if (
          !String(
            attempt.rejectionReason || '',
          ).trim()
        ) {
          throw new BadRequestException(
            'Assignment rejection reason is missing',
          );
        }

        const now = new Date();

        const snapshotSettings =
          Object.assign(
            new MeetingAccountabilitySettings(),
            attempt.settingsSnapshot,
          );

        const reasonApproved =
          decision === 'APPROVED';

        attempt.rejectionReviewStatus =
          reasonApproved
            ? MeetingRejectionReviewStatus.APPROVED
            : MeetingRejectionReviewStatus.REJECTED;

        attempt.reviewedBy = actor.id;

        attempt.reviewedByName =
          actor.name;

        attempt.reviewedAt = now;

        attempt.reviewRemarks =
          remarks || null;

        const savedAttempt =
          await attemptRepo.save(
            attempt,
          );

        const penaltyRequired =
          !reasonApproved &&
          snapshotSettings
            .invalidRejectionPenaltyEnabled;

            const penaltyResult =
  penaltyRequired
    ? await this.penaltyService
        .createPenaltyIncident(
          tx,

          attempt,

          MeetingAccountabilityPenaltyType
            .INVALID_REJECTION,

          now,

          {
            id: actor.id,

            name: actor.name,
          },
        )
    : null;

        await this.writeHistory(tx, {
  meetingId: attempt.meetingId,

  meetingGroupId,

  assignmentCycleId:
    attempt.assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            attempt.managerUserId,

          managerName:
            attempt.managerName,

          eventType:
            reasonApproved
              ? MeetingAssignmentHistoryEvent
                  .REJECTION_REASON_APPROVED
              : MeetingAssignmentHistoryEvent
                  .REJECTION_REASON_REJECTED,

          eventSource: 'CRM',

          performedBy: actor.id,

          performedByName:
            actor.name,

          previousStatus:
            MeetingRejectionReviewStatus
              .PENDING,

          newStatus:
            attempt.rejectionReviewStatus,

          remarks:
            remarks || null,

          metadata: {
            reviewDecision:
              decision,

            rejectionReason:
              attempt.rejectionReason,

            reviewedAt:
              now.toISOString(),

            penaltyRequired,

            configuredPenaltyAmount:
              snapshotSettings
                .invalidRejectionPenaltyAmount,

            isCurrentAssignment:
              attempt.isCurrentAssignment,

            isForcedRetention:
              attempt.isForcedRetention,
          },
        });

        return {
          handled: true,

          reason:
            reasonApproved
              ? 'REJECTION_REASON_APPROVED'
              : 'REJECTION_REASON_REJECTED',

          attempt: savedAttempt,

         penaltyRequired,

penaltyCreated:
  penaltyResult?.created || false,

penaltyId:
  penaltyResult?.penalty?.id || null,

penaltyResult:
  penaltyResult?.reason || null,

penaltyAmount:
  penaltyRequired
    ? Number(
        snapshotSettings
          .invalidRejectionPenaltyAmount,
      )
    : 0,

          message:
            reasonApproved
              ? 'Rejection reason approved successfully'
              : 'Rejection reason rejected successfully',
        };
      });
  }

    async getPendingRejectionReviews(
    query: {
      page?: number | string;
      limit?: number | string;
      cityKey?: string;
      managerUserId?: number | string;
    } = {},
  ) {
    const rawPage = Number(
      query.page ?? 1,
    );

    const rawLimit = Number(
      query.limit ?? 50,
    );

    if (
      !Number.isSafeInteger(rawPage) ||
      rawPage < 1 ||
      rawPage > 1000000
    ) {
      throw new BadRequestException(
        'Invalid page number',
      );
    }

    if (
      !Number.isSafeInteger(rawLimit) ||
      rawLimit < 1 ||
      rawLimit > 100
    ) {
      throw new BadRequestException(
        'Limit must be between 1 and 100',
      );
    }

    const page = rawPage;
    const limit = rawLimit;

    const repo =
      this.meetingRepository.manager
        .getRepository(
          MeetingAssignmentAttempt,
        );

    const qb = repo
      .createQueryBuilder('attempt')
      .where(
        'attempt."responseStatus" = :responseStatus',
        {
          responseStatus:
            MeetingAssignmentResponseStatus
              .REJECTED,
        },
      )
      .andWhere(
        'attempt."rejectionReviewStatus" = :reviewStatus',
        {
          reviewStatus:
            MeetingRejectionReviewStatus
              .PENDING,
        },
      );

    if (query.cityKey) {
      const cityKey =
        this.cityConfigurationService
          .normalizeCity(query.cityKey);

      qb.andWhere(
        'attempt."cityKey" = :cityKey',
        { cityKey },
      );
    }

    if (
      query.managerUserId !== undefined &&
      query.managerUserId !== ''
    ) {
      const managerUserId =
        Number(query.managerUserId);

      if (
        !Number.isSafeInteger(
          managerUserId,
        ) ||
        managerUserId <= 0 ||
        managerUserId > 2147483647
      ) {
        throw new BadRequestException(
          'Invalid manager user ID',
        );
      }

      qb.andWhere(
        'attempt."managerUserId" = :managerUserId',
        { managerUserId },
      );
    }

    const [attempts, total] =
      await qb
        .orderBy(
          'attempt."rejectedAt"',
          'ASC',
        )
        .addOrderBy(
          'attempt.id',
          'ASC',
        )
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

    const meetingIds = [
      ...new Set(
        attempts.map(
          (attempt) => attempt.meetingId,
        ),
      ),
    ];

    const meetings =
      meetingIds.length > 0
        ? await this.meetingRepository
            .createQueryBuilder('m')
            .where(
              'm.id IN (:...meetingIds)',
              { meetingIds },
            )
            .getMany()
        : [];

    const meetingMap = new Map(
      meetings.map(
        (meeting) => [
          meeting.id,
          meeting,
        ],
      ),
    );

    return {
      data: attempts.map((attempt) => {
        const meeting =
          meetingMap.get(
            attempt.meetingId,
          );

        return {
          id: attempt.id,

          meetingId:
            attempt.meetingId,

          meetingGroupId:
            attempt.meetingGroupId,

          assignmentCycleId:
            attempt.assignmentCycleId,

          attemptNumber:
            attempt.attemptNumber,

          cityKey:
            attempt.cityKey,

          managerUserId:
            attempt.managerUserId,

          managerName:
            attempt.managerName,

          managerStaffId:
            attempt.managerStaffId,

          assignedAt:
            attempt.assignedAt,

          rejectedAt:
            attempt.rejectedAt,

          rejectionReason:
            attempt.rejectionReason,

          rejectionReviewStatus:
            attempt.rejectionReviewStatus,

          isLastManager:
            attempt.isLastManager,

          isForcedRetention:
            attempt.isForcedRetention,

          isCurrentAssignment:
            attempt.isCurrentAssignment,

          configuredPenaltyAmount:
            Number(
              attempt.settingsSnapshot
                ?.invalidRejectionPenaltyAmount ||
                0,
            ),

          penaltyEnabled:
            Boolean(
              attempt.settingsSnapshot
                ?.invalidRejectionPenaltyEnabled,
            ),

          customerName:
            meeting?.customerName ||
            null,

          customerMobile:
            meeting?.mobile || null,

          meetingAddress:
            meeting?.address || null,

          meetingScheduledAt:
            meeting?.scheduledAt ||
            null,
        };
      }),

      total,
      page,
      limit,

      totalPages:
        Math.ceil(total / limit),
    };
  }
}