import {
  Injectable,
  ForbiddenException,
NotFoundException,
BadRequestException,
} from '@nestjs/common';

import { EntityManager } from 'typeorm';

import {
  StaffMember,
} from '../staff/staff-member.entity';

import {
  StaffPenalty,
  StaffPenaltyStatus,
} from '../staff/staff-penalty.entity';

import {
  PenaltyRule,
  PenaltyCalculationType,
} from '../staff/penalty-rule.entity';

import {
  MeetingAccountabilityPenalty,
  MeetingAccountabilityPenaltyStatus,
  MeetingAccountabilityPenaltyType,
} from './meeting-accountability-penalty.entity';

import {
  StaffPayroll,
} from '../staff/staff-payroll.entity';

import {
  MeetingAssignmentHistory,
  MeetingAssignmentHistoryEvent,
} from './meeting-assignment-history.entity';

import { InjectRepository } from '@nestjs/typeorm';

import {
  Repository,
  In,
} from 'typeorm';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  lockStaffPayrollPenaltyOperations,
} from '../staff/staff-payroll-penalty-lock';

@Injectable()
export class MeetingStaffPenaltyLinkageService {

      constructor(
    @InjectRepository(MeetingAccountabilityPenalty)
    private readonly penaltyRepository:
      Repository<MeetingAccountabilityPenalty>,
  ) {}

  async validateStaffAndRule(
    tx: EntityManager,
    penalty: MeetingAccountabilityPenalty,
    penaltyRuleId: number,
  ) {
    if (
      !Number.isSafeInteger(penaltyRuleId) ||
      penaltyRuleId <= 0
    ) {
      throw new BadRequestException(
        'Valid Staff penalty rule is required',
      );
    }

    const staffRepo =
      tx.getRepository(StaffMember);

    const staffRecords =
      await staffRepo.find({
        where: {
          linkedUserId:
            penalty.managerUserId,

          isActive: true,

          isHidden: false,
        },
      });

    if (staffRecords.length !== 1) {
      throw new BadRequestException(
        'Meeting Manager must have exactly one active linked Staff record',
      );
    }

    const staff = staffRecords[0];

    if (
      !penalty.managerStaffId ||
      Number(penalty.managerStaffId) !==
        Number(staff.id)
    ) {
      throw new BadRequestException(
        'Staff mapping has changed since the assignment was created',
      );
    }

    const staffRole = String(
      staff.staffRole ||
      staff.designation ||
      '',
    )
      .trim()
      .toUpperCase();

    if (staffRole !== 'MEETING_MANAGER') {
      throw new BadRequestException(
        'Linked Staff record must have MEETING_MANAGER role',
      );
    }

    const rule = await tx
      .getRepository(PenaltyRule)
      .findOne({
        where: {
          id: penaltyRuleId,

          isActive: true,

          isHidden: false,
        },
      });

    if (!rule) {
      throw new BadRequestException(
        'Configured Staff penalty rule is missing or inactive',
      );
    }

    if (
      rule.calculationType !==
      PenaltyCalculationType.MANUAL
    ) {
      throw new BadRequestException(
        'Meeting Accountability requires a MANUAL calculation Staff penalty rule',
      );
    }

    const applicableRoles =
      Array.isArray(rule.applicableRoles)
        ? rule.applicableRoles.map(
            (role) =>
              String(role)
                .trim()
                .toUpperCase(),
          )
        : [];

    if (
      applicableRoles.length > 0 &&
      !applicableRoles.includes(staffRole)
    ) {
      throw new BadRequestException(
        'Penalty rule is not applicable to the linked Staff role',
      );
    }

    const normalize = (
      value: unknown,
    ) =>
      String(value || '')
        .trim()
        .toLowerCase();

    if (
      normalize(rule.department) &&
      normalize(rule.department) !==
        normalize(staff.department)
    ) {
      throw new BadRequestException(
        'Penalty rule department does not match Staff department',
      );
    }

    if (
      normalize(rule.branchName) &&
      normalize(rule.branchName) !==
        normalize(staff.branchName)
    ) {
      throw new BadRequestException(
        'Penalty rule branch does not match Staff branch',
      );
    }

    return {
      staff,
      rule,
    };
  }

    private async assertPayrollAvailable(
    tx: EntityManager,
    staffId: number,
    payrollMonth: string,
  ): Promise<void> {
    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(
        payrollMonth,
      )
    ) {
      throw new BadRequestException(
        'Invalid penalty payroll month',
      );
    }

    const existingPayroll =
      await tx
        .getRepository(StaffPayroll)
        .findOne({
          where: {
            staffId,
            payrollMonth,
            isHidden: false,
          },
        });

    if (existingPayroll) {
      throw new BadRequestException(
        `Financial linkage blocked: Payroll #${existingPayroll.id} already exists for ${payrollMonth} with status ${existingPayroll.status}`,
      );
    }
  }

  async buildStaffPenalty(
    tx: EntityManager,
    penalty: MeetingAccountabilityPenalty,
    penaltyRuleId: number,
  ): Promise<StaffPenalty> {
    if (
      penalty.status !==
      MeetingAccountabilityPenaltyStatus
        .PENDING_LINKAGE
    ) {
      throw new BadRequestException(
        'Penalty is not pending financial linkage',
      );
    }

    if (penalty.staffPenaltyId) {
      throw new BadRequestException(
        'Penalty is already linked to Staff',
      );
    }

    const amount = Number(
      penalty.effectiveAmount,
    );

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > 9999999999.99
    ) {
      throw new BadRequestException(
        'Invalid effective penalty amount',
      );
    }

    const {
      staff,
      rule,
    } = await this.validateStaffAndRule(
      tx,

      penalty,

      penaltyRuleId,
    );

    if (rule.includeInPayroll !== false) {
  await lockStaffPayrollPenaltyOperations(
    tx,
    staff.id,
    penalty.payrollMonth,
  );

  await this.assertPayrollAvailable(
    tx,
    staff.id,
    penalty.payrollMonth,
  );
}

    const requiresApproval =
      rule.requiresApproval !== false;

    const includeInPayroll =
      rule.includeInPayroll !== false;

    const proposedAmount =
      Number(amount.toFixed(2));

    const now = new Date();

    const repo =
      tx.getRepository(StaffPenalty);

    return repo.create({
      staffId: staff.id,

      staffName:
        staff.fullName || '',

      employeeCode:
        staff.employeeCode || '',

      staffRole:
        staff.staffRole ||
        staff.designation ||
        '',

      department:
        staff.department || '',

      branchName:
        staff.branchName || '',

      penaltyRuleId:
        rule.id,

      penaltyRuleName:
        rule.ruleName || '',

      penaltyType:
        rule.penaltyType || 'CUSTOM',

      calculationType:
        PenaltyCalculationType.MANUAL,

      ruleAmount:
        Number(rule.amount || 0),

      percentageRate:
        Number(rule.percentageRate || 0),

      calculationBaseAmount: 0,

      proposedAmount,

      approvedAmount:
        requiresApproval
          ? 0
          : proposedAmount,

      incidentDate:
        penalty.incidentDate,

      payrollMonth:
        penalty.payrollMonth,

      reason:
        penalty.reason,

      evidenceUrl: '',

      evidenceRemarks:
        JSON.stringify({
          source:
            'MEETING_ACCOUNTABILITY',

          meetingPenaltyId:
            penalty.id,

          meetingId:
            penalty.meetingId,

          meetingGroupId:
            penalty.meetingGroupId,

          assignmentCycleId:
            penalty.assignmentCycleId,

          attemptId:
            penalty.attemptId,

          penaltyType:
            penalty.penaltyType,

          managerUserId:
            penalty.managerUserId,

          cityKey:
            penalty.cityKey,

          evidence:
            penalty.evidenceSnapshot,
        }),

      requiresApproval,

      includeInPayroll,

      status:
        requiresApproval
          ? StaffPenaltyStatus.PENDING
          : StaffPenaltyStatus.APPROVED,

      reviewedBy: null,

      reviewedByName:
        requiresApproval
          ? ''
          : 'SYSTEM',

      reviewedAt:
        requiresApproval
          ? null
          : now,

      reviewRemarks:
        requiresApproval
          ? ''
          : 'Auto-approved because the configured Staff penalty rule does not require approval',

      payrollId: null,

      appliedToPayrollAt: null,

      createdBy:
        penalty.createdBy,

      createdByName:
        penalty.createdByName ||
        'SYSTEM',

      isHidden: false,
    });
  }

    async linkPenaltyToStaff(
  tx: EntityManager,
  penaltyId: number,
  penaltyRuleId: number,
  actor?: {
    id: number;
    name: string;
  },
) {
    if (
      !Number.isSafeInteger(penaltyId) ||
      penaltyId <= 0
    ) {
      throw new BadRequestException(
        'Invalid meeting penalty ID',
      );
    }

    const penaltyRepo =
      tx.getRepository(
        MeetingAccountabilityPenalty,
      );

    const penalty =
      await penaltyRepo.findOne({
        where: {
          id: penaltyId,
        },

        lock: {
          mode: 'pessimistic_write',
        },
      });

    if (!penalty) {
      throw new BadRequestException(
        'Meeting penalty not found',
      );
    }

    if (
      penalty.status ===
        MeetingAccountabilityPenaltyStatus.LINKED &&
      penalty.staffPenaltyId
    ) {
      return {
        linked: true,

        alreadyLinked: true,

        penaltyId: penalty.id,

        staffPenaltyId:
          penalty.staffPenaltyId,
      };
    }

    if (
      penalty.status !==
      MeetingAccountabilityPenaltyStatus
        .PENDING_LINKAGE
    ) {
      throw new BadRequestException(
        'Meeting penalty is not pending linkage',
      );
    }

    if (penalty.staffPenaltyId) {
      throw new BadRequestException(
        'Inconsistent existing Staff penalty linkage',
      );
    }

    if (
      penalty.evidenceSnapshot
        ?.payrollIntegrationEnabled !== true
    ) {
      return {
        linked: false,

        alreadyLinked: false,

        reason:
          'PAYROLL_INTEGRATION_DISABLED',

        penaltyId: penalty.id,

        staffPenaltyId: null,
      };
    }

    if (
  penalty.staffPenaltyRuleId !==
  penaltyRuleId
) {
  throw new BadRequestException(
    'Staff penalty rule does not match the configured incident rule',
  );
}

    const staffPenalty =
      await this.buildStaffPenalty(
        tx,

        penalty,

        penaltyRuleId,
      );

    const savedStaffPenalty =
      await tx
        .getRepository(StaffPenalty)
        .save(staffPenalty);

    penalty.staffPenaltyId =
      savedStaffPenalty.id;

    penalty.staffPenaltyRuleId =
      penaltyRuleId;

    penalty.status =
      MeetingAccountabilityPenaltyStatus
        .LINKED;

    penalty.linkedAt = new Date();

    penalty.linkageError = null;

    await penaltyRepo.save(penalty);

    const historyRepo =
      tx.getRepository(
        MeetingAssignmentHistory,
      );

    await historyRepo.save(
      historyRepo.create({
        meetingId:
          penalty.meetingId,

        meetingGroupId:
          penalty.meetingGroupId,

        assignmentCycleId:
          penalty.assignmentCycleId,

        attemptId:
          penalty.attemptId,

        managerUserId:
          penalty.managerUserId,

        managerName:
          penalty.managerName,

        eventType:
          MeetingAssignmentHistoryEvent
            .PENALTY_LINKED_TO_STAFF,

        eventSource:
  actor ? 'CRM' : 'SYSTEM',

performedBy:
  actor?.id ?? null,

performedByName:
  actor?.name ?? 'SYSTEM',

        previousStatus:
          MeetingAccountabilityPenaltyStatus
            .PENDING_LINKAGE,

        newStatus:
          MeetingAccountabilityPenaltyStatus
            .LINKED,

        remarks:
          'Meeting penalty linked to existing Staff penalty system',

        metadata: {
          meetingPenaltyId:
            penalty.id,

          staffPenaltyId:
            savedStaffPenalty.id,

          staffPenaltyRuleId:
            penaltyRuleId,

          staffId:
            savedStaffPenalty.staffId,

          proposedAmount:
            savedStaffPenalty.proposedAmount,

          approvedAmount:
            savedStaffPenalty.approvedAmount,

          staffPenaltyStatus:
            savedStaffPenalty.status,

          requiresApproval:
            savedStaffPenalty.requiresApproval,

          includeInPayroll:
            savedStaffPenalty.includeInPayroll,

          payrollMonth:
            penalty.payrollMonth,
        },
      }),
    );

    return {
      linked: true,

      alreadyLinked: false,

      penaltyId: penalty.id,

      staffPenaltyId:
        savedStaffPenalty.id,

      staffPenaltyStatus:
        savedStaffPenalty.status,

      proposedAmount:
        savedStaffPenalty.proposedAmount,

      approvedAmount:
        savedStaffPenalty.approvedAmount,

      includeInPayroll:
        savedStaffPenalty.includeInPayroll,
    };
  }

   async processPendingPenalty(
  penaltyId: number,
  actor?: {
    id: number;
    name: string;
  },
) {
    if (
      !Number.isSafeInteger(penaltyId) ||
      penaltyId <= 0
    ) {
      throw new BadRequestException(
        'Invalid meeting penalty ID',
      );
    }

    try {
      return await this.penaltyRepository.manager
        .transaction(async (tx) => {
          const settings = await tx
            .getRepository(
              MeetingAccountabilitySettings,
            )
            .findOne({
              where: { id: 1 },

              lock: {
                mode: 'pessimistic_write',
              },
            });

          if (
            !settings?.isEnabled ||
            !settings.payrollIntegrationEnabled
          ) {
            return {
              linked: false,

              reason:
                'PAYROLL_INTEGRATION_DISABLED',
            };
          }

          const penalty = await tx
            .getRepository(
              MeetingAccountabilityPenalty,
            )
            .findOne({
              where: {
                id: penaltyId,
              },

              lock: {
                mode: 'pessimistic_write',
              },
            });

          if (!penalty) {
            throw new BadRequestException(
              'Meeting penalty not found',
            );
          }

          if (
            penalty.status ===
              MeetingAccountabilityPenaltyStatus.LINKED &&
            penalty.staffPenaltyId
          ) {
            return {
              linked: true,

              alreadyLinked: true,

              penaltyId: penalty.id,

              staffPenaltyId:
                penalty.staffPenaltyId,
            };
          }

          if (
            penalty.status !==
            MeetingAccountabilityPenaltyStatus
              .PENDING_LINKAGE
          ) {
            return {
              linked: false,

              reason:
                'PENALTY_NOT_PENDING_LINKAGE',
            };
          }

          if (
            penalty.evidenceSnapshot
              ?.payrollIntegrationEnabled !== true
          ) {
            return {
              linked: false,

              reason:
                'PAYROLL_INTEGRATION_DISABLED_AT_INCIDENT',
            };
          }

          const ruleId = Number(
            penalty.staffPenaltyRuleId || 0,
          );

          if (
            !Number.isSafeInteger(ruleId) ||
            ruleId <= 0
          ) {
            throw new BadRequestException(
              'Staff penalty rule was not configured for this incident',
            );
          }

          return this.linkPenaltyToStaff(
  tx,
  penalty.id,
  ruleId,
  actor,
);
        });
    } catch (error) {
      const errorMessage = String(
        error instanceof Error
          ? error.message
          : 'Unknown financial linkage error',
      ).slice(0, 2000);

      await this.penaltyRepository.manager
        .transaction(async (tx) => {
          const penaltyRepo =
            tx.getRepository(
              MeetingAccountabilityPenalty,
            );

          const penalty =
            await penaltyRepo.findOne({
              where: {
                id: penaltyId,
              },

              lock: {
                mode: 'pessimistic_write',
              },
            });

          if (
            !penalty ||
            penalty.status !==
              MeetingAccountabilityPenaltyStatus
                .PENDING_LINKAGE ||
            penalty.staffPenaltyId
          ) {
            return;
          }

          // Avoid repeatedly creating identical
          // failure history entries.
          if (
  !actor &&
  penalty.linkageError ===
    errorMessage
) {
  return;
}

          penalty.linkageError =
            errorMessage;

          await penaltyRepo.save(
            penalty,
          );

          const historyRepo =
            tx.getRepository(
              MeetingAssignmentHistory,
            );

          await historyRepo.save(
            historyRepo.create({
              meetingId:
                penalty.meetingId,

              meetingGroupId:
                penalty.meetingGroupId,

              assignmentCycleId:
                penalty.assignmentCycleId,

              attemptId:
                penalty.attemptId,

              managerUserId:
                penalty.managerUserId,

              managerName:
                penalty.managerName,

              eventType:
                MeetingAssignmentHistoryEvent
                  .PENALTY_LINKAGE_FAILED,

              eventSource:
  actor ? 'CRM' : 'SYSTEM',

performedBy:
  actor?.id ?? null,

performedByName:
  actor?.name ?? 'SYSTEM',

              previousStatus:
                penalty.status,

              newStatus:
                penalty.status,

              remarks:
                errorMessage,

              metadata: {
                penaltyId:
                  penalty.id,

                staffPenaltyRuleId:
                  penalty.staffPenaltyRuleId,

                payrollMonth:
                  penalty.payrollMonth,
              },
            }),
          );
        });

      return {
        linked: false,

        penaltyId,

        reason:
          'FINANCIAL_LINKAGE_FAILED',

        error:
          errorMessage,
      };
    }
  }

  async recoverPenaltyConfiguration(
  penaltyId: number,
  body: Record<string, any>,
  user: any,
) {
  const roles = Array.isArray(user?.roles)
    ? user.roles
    : [];

  if (!roles.includes('OWNER')) {
    throw new ForbiddenException(
      'Only Owner can recover penalty configuration',
    );
  }

  const actorId = Number(
    user?.id ||
    user?.userId ||
    user?.sub,
  );

  if (
    !Number.isSafeInteger(actorId) ||
    actorId <= 0
  ) {
    throw new BadRequestException(
      'Invalid acting user',
    );
  }

  const actorName = String(
    user?.name ||
    user?.email ||
    'OWNER',
  ).slice(0, 255);

  const reason = String(
    body?.reason || '',
  ).trim();

  if (
    !reason ||
    reason.length > 5000
  ) {
    throw new BadRequestException(
      'A valid recovery reason is required',
    );
  }

  if (
    body.refreshStaffMapping !== undefined &&
    typeof body.refreshStaffMapping !== 'boolean'
  ) {
    throw new BadRequestException(
      'refreshStaffMapping must be boolean',
    );
  }

  return this.penaltyRepository
    .manager.transaction(
      async (tx) => {
        const repo = tx.getRepository(
          MeetingAccountabilityPenalty,
        );

        const penalty =
          await repo.findOne({
            where: {
              id: penaltyId,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!penalty) {
          throw new NotFoundException(
            'Meeting penalty not found',
          );
        }

        if (
          penalty.status !==
            MeetingAccountabilityPenaltyStatus
              .PENDING_LINKAGE ||
          penalty.staffPenaltyId
        ) {
          throw new BadRequestException(
            'Only pending unlinked penalties can be recovered',
          );
        }

        if (
          penalty.evidenceSnapshot
            ?.payrollIntegrationEnabled !== true
        ) {
          throw new BadRequestException(
            'Payroll integration was disabled when this incident occurred',
          );
        }

        const previousStaffId =
          penalty.managerStaffId;

        const previousRuleId =
          penalty.staffPenaltyRuleId;

        const previousLinkageError =
          penalty.linkageError;

        /*
         * Refresh only from the Staff record
         * linked to the original manager.
         *
         * The Owner cannot transfer this
         * penalty to another manager.
         */
        if (
          body.refreshStaffMapping === true
        ) {
          const staffRecords =
            await tx
              .getRepository(StaffMember)
              .find({
                where: {
                  linkedUserId:
                    penalty.managerUserId,

                  isActive: true,

                  isHidden: false,
                },
              });

          if (
            staffRecords.length !== 1
          ) {
            throw new BadRequestException(
              'Meeting Manager must have exactly one active linked Staff record',
            );
          }

          penalty.managerStaffId =
            staffRecords[0].id;
        }

        /*
         * Allow explicit correction of
         * the incident's Staff penalty rule.
         */
        if (
          body.staffPenaltyRuleId !== undefined
        ) {
          const rawRuleId =
            body.staffPenaltyRuleId;

          if (
            (
              typeof rawRuleId !== 'number' &&
              typeof rawRuleId !== 'string'
            ) ||
            String(rawRuleId).trim() === ''
          ) {
            throw new BadRequestException(
              'Valid Staff penalty rule ID is required',
            );
          }

          const ruleId =
            Number(rawRuleId);

          if (
            !Number.isSafeInteger(ruleId) ||
            ruleId <= 0 ||
            ruleId > 2147483647
          ) {
            throw new BadRequestException(
              'Invalid Staff penalty rule ID',
            );
          }

          penalty.staffPenaltyRuleId =
            ruleId;
        }

        const ruleId = Number(
          penalty.staffPenaltyRuleId || 0,
        );

        /*
         * Reuse existing Staff, role,
         * department, branch and rule
         * compatibility validations.
         */
        const {
          staff,
          rule,
        } = await this.validateStaffAndRule(
          tx,
          penalty,
          ruleId,
        );

        if (
          rule.includeInPayroll !== false
        ) {
          await lockStaffPayrollPenaltyOperations(
            tx,
            staff.id,
            penalty.payrollMonth,
          );

          await this.assertPayrollAvailable(
            tx,
            staff.id,
            penalty.payrollMonth,
          );
        }

        if (
          previousStaffId ===
            penalty.managerStaffId &&
          previousRuleId ===
            penalty.staffPenaltyRuleId
        ) {
          throw new BadRequestException(
            'Configuration is unchanged. Use retry linkage instead.',
          );
        }

        /*
         * Preserve the original evidence.
         * Keep the previous failure visible
         * until linkage succeeds.
         */
        const saved =
          await repo.save(penalty);

        const historyRepo =
          tx.getRepository(
            MeetingAssignmentHistory,
          );

        await historyRepo.save(
          historyRepo.create({
            meetingId:
              penalty.meetingId,

            meetingGroupId:
              penalty.meetingGroupId,

            assignmentCycleId:
              penalty.assignmentCycleId,

            attemptId:
              penalty.attemptId,

            managerUserId:
              penalty.managerUserId,

            managerName:
              penalty.managerName,

            eventType:
              MeetingAssignmentHistoryEvent
                .PENALTY_LINKAGE_CONFIGURATION_UPDATED,

            eventSource: 'CRM',

            performedBy:
              actorId,

            performedByName:
              actorName,

            previousStatus:
              penalty.status,

            newStatus:
              saved.status,

            remarks:
              reason,

            metadata: {
              penaltyId:
                penalty.id,

              previousStaffId,

              newStaffId:
                saved.managerStaffId,

              previousRuleId,

              newRuleId:
                saved.staffPenaltyRuleId,

              previousLinkageError,

              payrollMonth:
                saved.payrollMonth,

              effectiveAmount:
                saved.effectiveAmount,
            },
          }),
        );

        return {
          success: true,

          penalty: saved,

          message:
            'Configuration recovered. Retry financial linkage to complete processing.',
        };
      },
    );
}

  async retryPenaltyLinkage(
  penaltyId: number,
  user: any,
) {
  const roles = Array.isArray(user?.roles)
    ? user.roles
    : [];

  if (!roles.includes('OWNER')) {
    throw new ForbiddenException(
      'Only Owner can retry financial linkage',
    );
  }

  const actorId = Number(
    user?.id ||
    user?.userId ||
    user?.sub,
  );

  if (
    !Number.isSafeInteger(actorId) ||
    actorId <= 0
  ) {
    throw new BadRequestException(
      'Invalid acting user',
    );
  }

  const actor = {
    id: actorId,

    name: String(
      user?.name ||
      user?.email ||
      'OWNER',
    ).slice(0, 255),
  };

  await this.penaltyRepository
    .manager.transaction(
      async (tx) => {
        const repo = tx.getRepository(
          MeetingAccountabilityPenalty,
        );

        const penalty =
          await repo.findOne({
            where: {
              id: penaltyId,
            },

            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!penalty) {
          throw new NotFoundException(
            'Meeting penalty not found',
          );
        }

        if (
          penalty.status !==
            MeetingAccountabilityPenaltyStatus
              .PENDING_LINKAGE ||
          penalty.staffPenaltyId
        ) {
          throw new BadRequestException(
            'Only pending unlinked penalties can be retried',
          );
        }

        const historyRepo =
          tx.getRepository(
            MeetingAssignmentHistory,
          );

        await historyRepo.save(
          historyRepo.create({
            meetingId:
              penalty.meetingId,

            meetingGroupId:
              penalty.meetingGroupId,

            assignmentCycleId:
              penalty.assignmentCycleId,

            attemptId:
              penalty.attemptId,

            managerUserId:
              penalty.managerUserId,

            managerName:
              penalty.managerName,

            eventType:
              MeetingAssignmentHistoryEvent
                .PENALTY_LINKAGE_RETRY_REQUESTED,

            eventSource: 'CRM',

            performedBy:
              actor.id,

            performedByName:
              actor.name,

            previousStatus:
              penalty.status,

            newStatus:
              penalty.status,

            remarks:
              'Owner requested financial linkage retry',

            metadata: {
              penaltyId:
                penalty.id,

              staffPenaltyRuleId:
                penalty.staffPenaltyRuleId,

              managerStaffId:
                penalty.managerStaffId,

              previousLinkageError:
                penalty.linkageError,

              effectiveAmount:
                penalty.effectiveAmount,
            },
          }),
        );
      },
    );

  return this.processPendingPenalty(
    penaltyId,
    actor,
  );
}

  async modifyUnlinkedPenalty(
  penaltyId: number,
  body: Record<string, any>,
  user: any,
) {
  const roles = Array.isArray(user?.roles)
    ? user.roles
    : [];

  if (!roles.includes('OWNER')) {
    throw new ForbiddenException(
      'Only Owner can adjust or waive meeting penalties',
    );
  }

  const actorId = Number(
    user?.id ||
    user?.userId ||
    user?.sub,
  );

  if (
    !Number.isSafeInteger(actorId) ||
    actorId <= 0
  ) {
    throw new BadRequestException(
      'Invalid acting user',
    );
  }

  const actorName = String(
    user?.name ||
    user?.email ||
    'OWNER',
  ).slice(0, 255);

  const action = String(
    body?.action || '',
  ).trim().toUpperCase();

  if (
    action !== 'ADJUST' &&
    action !== 'WAIVE'
  ) {
    throw new BadRequestException(
      'Action must be ADJUST or WAIVE',
    );
  }

  const reason = String(
    body?.reason || '',
  ).trim();

  if (
    !reason ||
    reason.length > 5000
  ) {
    throw new BadRequestException(
      'A valid reason is required',
    );
  }

  return this.penaltyRepository
    .manager.transaction(
      async (tx) => {
        const repo = tx.getRepository(
          MeetingAccountabilityPenalty,
        );

        const penalty =
          await repo.findOne({
            where: {
              id: penaltyId,
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!penalty) {
          throw new NotFoundException(
            'Meeting penalty not found',
          );
        }

        if (
          penalty.staffPenaltyId ||
          penalty.status ===
            MeetingAccountabilityPenaltyStatus.LINKED
        ) {
          throw new BadRequestException(
            'This penalty is already linked to Staff. Manage it through the Staff penalty module.',
          );
        }

        if (
          penalty.status !==
          MeetingAccountabilityPenaltyStatus.PENDING_LINKAGE
        ) {
          throw new BadRequestException(
            'Only pending unlinked penalties can be modified',
          );
        }

        const previousAmount =
          Number(penalty.effectiveAmount);

        const previousStatus =
          penalty.status;

        const now = new Date();

        let eventType:
          MeetingAssignmentHistoryEvent;

        if (action === 'ADJUST') {
          if (
            (
              typeof body.amount !== 'number' &&
              typeof body.amount !== 'string'
            ) ||
            String(body.amount).trim() === ''
          ) {
            throw new BadRequestException(
              'A valid penalty amount is required',
            );
          }

          const amount =
            Number(body.amount);

          if (
            !Number.isFinite(amount) ||
            amount <= 0 ||
            amount > 9999999999.99 ||
            Number(amount.toFixed(2)) <= 0
          ) {
            throw new BadRequestException(
              'Adjusted amount must be positive and within the allowed limit. Use WAIVE to remove the penalty.',
            );
          }

          const normalizedAmount =
            amount.toFixed(2);

          if (
            Number(normalizedAmount) ===
            previousAmount
          ) {
            throw new BadRequestException(
              'Adjusted amount is unchanged',
            );
          }

          penalty.effectiveAmount =
            normalizedAmount;

          penalty.adjustedBy =
            actorId;

          penalty.adjustedByName =
            actorName;

          penalty.adjustmentReason =
            reason;

          penalty.adjustedAt =
            now;

          eventType =
            MeetingAssignmentHistoryEvent
              .PENALTY_ADJUSTED;
        } else {
          penalty.effectiveAmount =
            '0.00';

          penalty.status =
            MeetingAccountabilityPenaltyStatus
              .WAIVED;

          penalty.waivedBy =
            actorId;

          penalty.waivedByName =
            actorName;

          penalty.waiverReason =
            reason;

          penalty.waivedAt =
            now;

          eventType =
            MeetingAssignmentHistoryEvent
              .PENALTY_WAIVED;
        }

        const saved =
          await repo.save(penalty);

        const historyRepo =
          tx.getRepository(
            MeetingAssignmentHistory,
          );

        await historyRepo.save(
          historyRepo.create({
            meetingId:
              penalty.meetingId,

            meetingGroupId:
              penalty.meetingGroupId,

            assignmentCycleId:
              penalty.assignmentCycleId,

            attemptId:
              penalty.attemptId,

            managerUserId:
              penalty.managerUserId,

            managerName:
              penalty.managerName,

            eventType,

            eventSource: 'CRM',

            performedBy:
              actorId,

            performedByName:
              actorName,

            previousStatus,

            newStatus:
              saved.status,

            remarks:
              reason,

            metadata: {
              penaltyId:
                penalty.id,

              penaltyType:
                penalty.penaltyType,

              originalAmount:
                Number(
                  penalty.originalAmount,
                ),

              previousAmount,

              newAmount:
                Number(
                  saved.effectiveAmount,
                ),

              action,
            },
          }),
        );

        return {
          success: true,
          penalty: saved,
        };
      },
    );
}

    async getPenaltyManagers() {
    const managers = await this.penaltyRepository
      .createQueryBuilder('penalty')
      .select(
        'penalty."managerUserId"',
        'userId',
      )
      .addSelect(
        'penalty."managerName"',
        'managerName',
      )
      .addSelect(
        'penalty."cityKey"',
        'cityKey',
      )
      .distinctOn([
        'penalty."managerUserId"',
      ])
      .orderBy(
        'penalty."managerUserId"',
        'ASC',
      )
      .addOrderBy(
        'penalty."incidentAt"',
        'DESC',
      )
      .addOrderBy(
        'penalty.id',
        'DESC',
      )
      .getRawMany<{
        userId: number;
        managerName: string;
        cityKey: string;
      }>();

    return managers
      .map((manager) => ({
        userId: Number(manager.userId),
        managerName: manager.managerName,
        cityKey: manager.cityKey,
      }))
      .sort(
        (a, b) =>
          a.managerName.localeCompare(b.managerName) ||
          a.userId - b.userId,
      );
  }

  async getPenalties(
    query: Record<string, any>,
  ) {
    const page = Number(
      query.page ?? 1,
    );

    const limit = Number(
      query.limit ?? 20,
    );

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 1000000 ||
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Invalid pagination',
      );
    }

    const qb = this.penaltyRepository
      .createQueryBuilder('penalty');

    if (query.status) {
      const status = String(
        query.status,
      ).trim().toUpperCase();

      if (
        !Object.values(
          MeetingAccountabilityPenaltyStatus,
        ).includes(
          status as MeetingAccountabilityPenaltyStatus,
        )
      ) {
        throw new BadRequestException(
          'Invalid penalty status',
        );
      }

      qb.andWhere(
        'penalty.status = :status',
        { status },
      );
    }

    if (query.penaltyType) {
      const penaltyType = String(
        query.penaltyType,
      ).trim().toUpperCase();

      if (
        !Object.values(
          MeetingAccountabilityPenaltyType,
        ).includes(
          penaltyType as MeetingAccountabilityPenaltyType,
        )
      ) {
        throw new BadRequestException(
          'Invalid penalty type',
        );
      }

      qb.andWhere(
        'penalty."penaltyType" = :penaltyType',
        { penaltyType },
      );
    }

    if (query.managerUserId) {
      const managerUserId = Number(
        query.managerUserId,
      );

      if (
        !Number.isSafeInteger(managerUserId) ||
        managerUserId <= 0 ||
        managerUserId > 2147483647
      ) {
        throw new BadRequestException(
          'Invalid Meeting Manager ID',
        );
      }

      qb.andWhere(
        'penalty."managerUserId" = :managerUserId',
        { managerUserId },
      );
    }

    if (query.cityKey) {
      const cityKey = String(
        query.cityKey,
      ).trim().toUpperCase();

      qb.andWhere(
        'penalty."cityKey" = :cityKey',
        { cityKey },
      );
    }

    if (query.payrollMonth) {
      const payrollMonth = String(
        query.payrollMonth,
      ).trim();

      if (
        !/^\d{4}-(0[1-9]|1[0-2])$/.test(
          payrollMonth,
        )
      ) {
        throw new BadRequestException(
          'Invalid payroll month',
        );
      }

      qb.andWhere(
        'penalty."payrollMonth" = :payrollMonth',
        { payrollMonth },
      );
    }

    if (
      query.failedOnly === 'true' ||
      query.failedOnly === true
    ) {
      qb.andWhere(
        'penalty.status = :pendingStatus',
        {
          pendingStatus:
            MeetingAccountabilityPenaltyStatus
              .PENDING_LINKAGE,
        },
      );

      qb.andWhere(
        'penalty."linkageError" IS NOT NULL',
      );
    }

    const summaryRows = await qb
  .clone()
  .select('penalty.status', 'status')
  .addSelect('COUNT(*)', 'count')
  .addSelect(
    'COALESCE(SUM(penalty."originalAmount"), 0)',
    'originalAmount',
  )
  .addSelect(
    'COALESCE(SUM(penalty."effectiveAmount"), 0)',
    'effectiveAmount',
  )
  .groupBy('penalty.status')
  .getRawMany();

const summary = {
  totalPenalties: 0,
  totalOriginalAmount: 0,

  pendingLinkageCount: 0,
  pendingLinkageAmount: 0,

  linkedCount: 0,
  linkedAmount: 0,

  waivedCount: 0,
  waivedOriginalAmount: 0,

  cancelledCount: 0,
  cancelledOriginalAmount: 0,
};

for (const row of summaryRows) {
  const count = Number(row.count || 0);

  const originalAmount = Number(
    row.originalAmount || 0,
  );

  const effectiveAmount = Number(
    row.effectiveAmount || 0,
  );

  summary.totalPenalties += count;
  summary.totalOriginalAmount += originalAmount;

  switch (row.status) {
    case MeetingAccountabilityPenaltyStatus.PENDING_LINKAGE:
      summary.pendingLinkageCount += count;
      summary.pendingLinkageAmount += effectiveAmount;
      break;

    case MeetingAccountabilityPenaltyStatus.LINKED:
      summary.linkedCount += count;
      summary.linkedAmount += effectiveAmount;
      break;

    case MeetingAccountabilityPenaltyStatus.WAIVED:
      summary.waivedCount += count;
      summary.waivedOriginalAmount += originalAmount;
      break;

    case MeetingAccountabilityPenaltyStatus.CANCELLED:
      summary.cancelledCount += count;
      summary.cancelledOriginalAmount += originalAmount;
      break;
  }
}

    const [penalties, total] =
      await qb
        .orderBy(
          'penalty."incidentAt"',
          'DESC',
        )
        .addOrderBy(
          'penalty.id',
          'DESC',
        )
        .skip((page - 1) * limit)
        .take(limit)
        .getManyAndCount();

    const staffPenaltyIds = [
      ...new Set(
        penalties
          .map(
            (penalty) =>
              penalty.staffPenaltyId,
          )
          .filter(
            (id): id is number =>
              typeof id === 'number' &&
              id > 0,
          ),
      ),
    ];

    const staffPenalties =
      staffPenaltyIds.length > 0
        ? await this.penaltyRepository
            .manager
            .getRepository(StaffPenalty)
            .find({
              where: {
                id: In(staffPenaltyIds),
              },
            })
        : [];

    const staffPenaltyMap = new Map(
      staffPenalties.map(
        (penalty) => [
          penalty.id,
          penalty,
        ],
      ),
    );

    const data = penalties.map(
      (penalty) => {
        const linkedPenalty =
          penalty.staffPenaltyId
            ? staffPenaltyMap.get(
                penalty.staffPenaltyId,
              )
            : undefined;

        return {
          ...penalty,

          staffPenalty:
            linkedPenalty
              ? {
                  id: linkedPenalty.id,

                  status:
                    linkedPenalty.status,

                  proposedAmount:
                    Number(
                      linkedPenalty.proposedAmount,
                    ),

                  approvedAmount:
                    Number(
                      linkedPenalty.approvedAmount,
                    ),

                  requiresApproval:
                    linkedPenalty.requiresApproval,

                  includeInPayroll:
                    linkedPenalty.includeInPayroll,

                  payrollId:
                    linkedPenalty.payrollId,

                  appliedToPayrollAt:
                    linkedPenalty.appliedToPayrollAt,

                  isHidden:
                    linkedPenalty.isHidden,

                  reviewedByName:
                    linkedPenalty.reviewedByName,

                  reviewedAt:
                    linkedPenalty.reviewedAt,

                  reviewRemarks:
                    linkedPenalty.reviewRemarks,
                }
              : null,
        };
      },
    );

   return {
  summary,

  data,

  total,

  page,

  limit,

  totalPages:
    Math.ceil(total / limit),
};
  }

    async processPendingPenalties(
    limit: number = 50,
  ) {
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 100
    ) {
      throw new BadRequestException(
        'Batch limit must be between 1 and 100',
      );
    }

    const pendingPenalties =
      await this.penaltyRepository
        .createQueryBuilder('penalty')
        .where(
          'penalty.status = :status',
          {
            status:
              MeetingAccountabilityPenaltyStatus
                .PENDING_LINKAGE,
          },
        )
        .andWhere(
          'penalty."staffPenaltyId" IS NULL',
        )

        .andWhere(
          `penalty."evidenceSnapshot"
            ->> 'payrollIntegrationEnabled' = 'true'`,
        )
        .andWhere(
          'penalty."linkageError" IS NULL',
        )
        .orderBy(
          'penalty.id',
          'ASC',
        )
        .take(limit)
        .getMany();

    const results: Array<{
      penaltyId: number;
      result: any;
    }> = [];

    for (const penalty of pendingPenalties) {
      try {
        const result =
          await this.processPendingPenalty(
            penalty.id,
          );

        results.push({
          penaltyId: penalty.id,
          result,
        });
      } catch (error) {
        results.push({
          penaltyId: penalty.id,

          result: {
            linked: false,

            reason:
              'PENALTY_PROCESSING_FAILED',

            error: String(
              error instanceof Error
                ? error.message
                : error,
            ),
          },
        });
      }
    }

    const linked = results.filter(
      (item) =>
        item.result?.linked === true,
    ).length;

    return {
      processed: results.length,

      linked,

      notLinked:
        results.length - linked,

      results,
    };
  }
}