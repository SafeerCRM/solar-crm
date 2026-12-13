import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { EntityManager } from 'typeorm';

import {
  MeetingAssignmentAttempt,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAccountabilityPenalty,
  MeetingAccountabilityPenaltyType,
  MeetingAccountabilityPenaltyStatus,
} from './meeting-accountability-penalty.entity';

import {
  MeetingAssignmentHistory,
  MeetingAssignmentHistoryEvent,
} from './meeting-assignment-history.entity';

import {
  MeetingAccountabilityDeadlineService,
} from './meeting-accountability-deadline.service';

import {
  StaffMember,
} from '../staff/staff-member.entity';

import {
  lockStaffPayrollPenaltyOperations,
} from '../staff/staff-payroll-penalty-lock';

@Injectable()
export class MeetingAccountabilityPenaltyService {
  constructor(
    private readonly deadlineService:
      MeetingAccountabilityDeadlineService,
  ) {}

  private getPenaltyConfiguration(
    attempt: MeetingAssignmentAttempt,
    penaltyType: MeetingAccountabilityPenaltyType,
  ) {
    const settings =
      attempt.settingsSnapshot || {};

    switch (penaltyType) {
      case MeetingAccountabilityPenaltyType.RESPONSE_TIMEOUT:
        return {
          enabled:
            settings.responseTimeoutPenaltyEnabled === true,

          amount: Number(
            settings.responseTimeoutPenaltyAmount || 0,
          ),

          staffPenaltyRuleId:
  settings.responseTimeoutStaffPenaltyRuleId ?? null,

          reason:
            'Meeting Manager did not respond within the configured assignment deadline',
        };

      case MeetingAccountabilityPenaltyType.INVALID_REJECTION:
        return {
          enabled:
            settings.invalidRejectionPenaltyEnabled === true,

          amount: Number(
            settings.invalidRejectionPenaltyAmount || 0,
          ),

          staffPenaltyRuleId:
  settings.invalidRejectionStaffPenaltyRuleId ?? null,

          reason:
            'Meeting assignment rejection reason was rejected by an authorized reviewer',
        };

      case MeetingAccountabilityPenaltyType.NO_DAILY_ACTIVITY:
        return {
          enabled:
            settings.inactivityPenaltyEnabled === true,

          amount: Number(
            settings.inactivityPenaltyAmount || 0,
          ),

          staffPenaltyRuleId:
  settings.inactivityStaffPenaltyRuleId ?? null,

          reason:
            'No qualifying meeting activity was performed before the configured activity deadline',
        };

      default:
        throw new BadRequestException(
          'Invalid meeting accountability penalty type',
        );
    }
  }

  async createPenaltyIncident(
    tx: EntityManager,
    attempt: MeetingAssignmentAttempt,
    penaltyType: MeetingAccountabilityPenaltyType,
    incidentAt: Date,
    actor?: {
      id: number | null;
      name: string;
    },
  ) {
    const configuration =
      this.getPenaltyConfiguration(
        attempt,
        penaltyType,
      );

    if (!configuration.enabled) {
      return {
        created: false,
        reason: 'PENALTY_DISABLED',
        penalty: null,
      };
    }

    if (
      !Number.isFinite(configuration.amount) ||
      configuration.amount < 0 ||
      configuration.amount > 9999999999.99
    ) {
      throw new BadRequestException(
        'Invalid configured meeting penalty amount',
      );
    }

    if (configuration.amount === 0) {
      return {
        created: false,
        reason: 'ZERO_PENALTY_AMOUNT',
        penalty: null,
      };
    }

    if (
      !(incidentAt instanceof Date) ||
      !Number.isFinite(incidentAt.getTime())
    ) {
      throw new BadRequestException(
        'Invalid penalty incident date',
      );
    }

    const timezone = String(
      attempt.settingsSnapshot?.timezone || '',
    );

    if (!timezone) {
      throw new BadRequestException(
        'Assignment timezone is missing',
      );
    }

    const incidentDate =
      this.deadlineService.getIncidentDate(
        incidentAt,
        timezone,
      );

   const payrollMonth =
  this.deadlineService.getPayrollMonth(
    incidentAt,
    timezone,
  );

/*
 * Coordinate incident creation with payroll
 * generation for the original Staff record
 * and any currently active linked Staff record.
 */
if (
  attempt.settingsSnapshot
    ?.payrollIntegrationEnabled === true
) {
  const staffIds = new Set<number>();

  const originalStaffId =
    Number(attempt.managerStaffId || 0);

  if (
    Number.isSafeInteger(originalStaffId) &&
    originalStaffId > 0
  ) {
    staffIds.add(originalStaffId);
  }

  const linkedStaffRecords =
    await tx
      .getRepository(StaffMember)
      .find({
        where: {
          linkedUserId:
            attempt.managerUserId,

          isActive: true,

          isHidden: false,
        },
      });

  for (const staff of linkedStaffRecords) {
    const staffId = Number(staff.id);

    if (
      Number.isSafeInteger(staffId) &&
      staffId > 0
    ) {
      staffIds.add(staffId);
    }
  }

  /*
   * Acquire locks in consistent ID order
   * when multiple Staff records exist.
   */
  const orderedStaffIds =
    [...staffIds].sort(
      (a, b) => a - b,
    );

  for (const staffId of orderedStaffIds) {
    await lockStaffPayrollPenaltyOperations(
      tx,
      staffId,
      payrollMonth,
    );
  }
}

const penaltyRepo =
  tx.getRepository(
    MeetingAccountabilityPenalty,
  );

    const existingPenalty =
      await penaltyRepo.findOne({
        where: {
          attemptId: attempt.id,
          penaltyType,
        },
      });

    if (existingPenalty) {
      return {
        created: false,
        reason: 'PENALTY_ALREADY_EXISTS',
        penalty: existingPenalty,
      };
    }

    const amount =
      configuration.amount.toFixed(2);

    const evidenceSnapshot = {
      meetingId: attempt.meetingId,

      meetingGroupId:
        attempt.meetingGroupId,

      assignmentCycleId:
        attempt.assignmentCycleId,

      attemptId: attempt.id,

      attemptNumber:
        attempt.attemptNumber,

      managerUserId:
        attempt.managerUserId,

      managerStaffId:
        attempt.managerStaffId,

      managerName:
        attempt.managerName,

      cityKey: attempt.cityKey,

      penaltyType,

      assignedAt: attempt.assignedAt,

      whatsappSentAt:
        attempt.whatsappSentAt,

      responseDeadlineAt:
        attempt.responseDeadlineAt,

      responseStatus:
        attempt.responseStatus,

      respondedAt:
        attempt.respondedAt,

      acceptedAt:
        attempt.acceptedAt,

      rejectedAt:
        attempt.rejectedAt,

      timedOutAt:
        attempt.timedOutAt,

      rejectionReason:
        attempt.rejectionReason,

      rejectionReviewStatus:
        attempt.rejectionReviewStatus,

      reviewedBy:
        attempt.reviewedBy,

      reviewedByName:
        attempt.reviewedByName,

      reviewedAt:
        attempt.reviewedAt,

      reviewRemarks:
        attempt.reviewRemarks,

      activityStatus:
        attempt.activityStatus,

      activityDeadlineAt:
        attempt.activityDeadlineAt,

      firstActivityAt:
        attempt.firstActivityAt,

      firstActivityType:
        attempt.firstActivityType,

      isLastManager:
        attempt.isLastManager,

      isForcedRetention:
        attempt.isForcedRetention,

      incidentAt:
        incidentAt.toISOString(),

      configuredAmount: amount,

      configuredStaffPenaltyRuleId:
  configuration.staffPenaltyRuleId,

      payrollIntegrationEnabled:
        attempt.settingsSnapshot
          ?.payrollIntegrationEnabled === true,
    };

    const penalty =
      await penaltyRepo.save(
        penaltyRepo.create({
          meetingId:
            attempt.meetingId,

          meetingGroupId:
            attempt.meetingGroupId,

          assignmentCycleId:
            attempt.assignmentCycleId,

          attemptId: attempt.id,

          managerUserId:
            attempt.managerUserId,

          managerStaffId:
            attempt.managerStaffId,

          managerName:
            attempt.managerName,

          cityKey:
            attempt.cityKey,

          penaltyType,

          status:
            MeetingAccountabilityPenaltyStatus
              .PENDING_LINKAGE,

          originalAmount: amount,

          effectiveAmount: amount,

          incidentDate,

          payrollMonth,

          incidentAt,

          reason:
            configuration.reason,

          evidenceSnapshot,

          staffPenaltyRuleId:
  configuration.staffPenaltyRuleId,

          staffPenaltyId: null,

          linkedAt: null,

          linkageError: null,

          createdBy:
            actor?.id ?? null,

          createdByName:
            actor?.name || 'SYSTEM',
        }),
      );

    const historyRepo =
      tx.getRepository(
        MeetingAssignmentHistory,
      );

    await historyRepo.save(
      historyRepo.create({
        meetingId:
          attempt.meetingId,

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
    .PENALTY_CREATED,

eventSource:
  actor?.id ? 'CRM' : 'SYSTEM',

        performedBy:
          actor?.id ?? null,

        performedByName:
          actor?.name || 'SYSTEM',

        newStatus:
          MeetingAccountabilityPenaltyStatus
            .PENDING_LINKAGE,

        remarks:
          configuration.reason,

        metadata: {
          penaltyId: penalty.id,

          penaltyType,

          amount,

          incidentDate,

          payrollMonth,
        },
      }),
    );

    return {
      created: true,

      reason: 'PENALTY_CREATED',

      penalty,
    };
  }
}