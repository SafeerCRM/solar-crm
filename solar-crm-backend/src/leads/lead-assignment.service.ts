import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  EntityManager,
} from 'typeorm';

import { Lead } from './lead.entity';

import {
  LeadCategory,
} from './lead-category.entity';

import {
  LeadCategoryManager,
} from './lead-category-manager.entity';

import {
  LeadAssignmentHistory,
  LeadAssignmentType,
} from './lead-assignment-history.entity';

import {
  FollowUp,
  FollowUpStatus,
} from '../followup/follow-up.entity';

import {
  User,
  UserRole,
} from '../users/user.entity';

export interface LeadAssignmentOptions {
  assignmentType: LeadAssignmentType;
  actor?: any;
  operationKey?: string;
  remarks?: string;
  transferPendingFollowups?: boolean;
  requireLeadManager?: boolean;
  expectedFromUserId?: number | null;
}

@Injectable()
export class LeadAssignmentService {

  private assertTransaction(
    manager: EntityManager,
  ): void {
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error(
        'Lead assignment requires an active transaction',
      );
    }
  }

  private validateId(
    value: unknown,
    label: string,
  ): number {
    const id = Number(value);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      throw new BadRequestException(
        `Invalid ${label}`,
      );
    }

    return id;
  }

  private isLeadManager(user: User): boolean {
    return (
      Array.isArray(user.roles) &&
      user.roles.includes(UserRole.LEAD_MANAGER)
    );
  }

  async getEligibleTarget(
    manager: EntityManager,
    targetUserId: number,
    categoryId: number | null,
    requireLeadManager = false,
  ): Promise<User> {

    this.assertTransaction(manager);

    const userId = this.validateId(
      targetUserId,
      'assignment target',
    );

    const target = await manager
      .getRepository(User)
      .findOne({
        where: {
          id: userId,
          isHidden: false,
        },
      });

    if (!target) {
      throw new NotFoundException(
        'Active assignment target not found',
      );
    }

    const targetIsLeadManager =
      this.isLeadManager(target);

    if (
      requireLeadManager &&
      !targetIsLeadManager
    ) {
      throw new BadRequestException(
        'Target user must be a Lead Manager',
      );
    }

    const targetIsOwner =
      Array.isArray(target.roles) &&
      target.roles.includes(UserRole.OWNER);

    if (targetIsLeadManager && !targetIsOwner) {

      if (!categoryId) {
        throw new ForbiddenException(
          'Lead category is required for manager assignment',
        );
      }

      const category = await manager
        .getRepository(LeadCategory)
        .findOne({
          where: {
            id: categoryId,
          },
          lock: {
            mode: 'pessimistic_read',
          },
        });

      if (!category?.isActive) {
        throw new ForbiddenException(
          'Lead category is inactive or unavailable',
        );
      }

      const mapping = await manager
        .getRepository(LeadCategoryManager)
        .findOne({
          where: {
            categoryId,
            userId,
            isActive: true,
          },
        });

      if (!mapping) {
        throw new ForbiddenException(
          `${target.name} does not have access to this lead category`,
        );
      }
    }

    return target;
  }


  async recordInitialAssignment(
    manager: EntityManager,
    lead: Lead,
    assignmentType: LeadAssignmentType =
      LeadAssignmentType.INITIAL_ASSIGNMENT,
  ) {
    this.assertTransaction(manager);

    const assignedTo = Number(
      lead.assignedTo || 0,
    );

    // An unassigned new lead does not yet
    // have an actual ownership assignment.
    if (
      !Number.isSafeInteger(assignedTo) ||
      assignedTo <= 0 ||
      assignedTo > 2147483647
    ) {
      return null;
    }

    const userRepository =
      manager.getRepository(User);

    const target = await userRepository.findOne({
      where: {
        id: assignedTo,
      },
    });

    const actorId = Number(
      lead.createdBy || 0,
    );

    const validActorId =
      Number.isSafeInteger(actorId) &&
      actorId > 0 &&
      actorId <= 2147483647
        ? actorId
        : null;

    const historyRepository =
      manager.getRepository(
        LeadAssignmentHistory,
      );

    return historyRepository.save(
      historyRepository.create({
        leadId: lead.id,
        categoryId: lead.categoryId ?? null,

        fromUserId: null,
        fromUserName: null,

        toUserId: assignedTo,
        toUserName: target?.name
          ? String(target.name).slice(0, 255)
          : null,

        assignmentType,

        performedBy: validActorId,

        performedByName: String(
          lead.createdByName ||
          'System',
        ).slice(0, 255),

        operationKey: null,

        transferredFollowupCount: 0,

        remarks:
          'Initial ownership recorded at lead creation',
      }),
    );
  }

  async assignLead(
    manager: EntityManager,
    leadId: number,
    targetUserId: number,
    options: LeadAssignmentOptions,
  ) {

    this.assertTransaction(manager);

    const id = this.validateId(
      leadId,
      'lead ID',
    );

    const leadRepository =
      manager.getRepository(Lead);

    const lead = await leadRepository.findOne({
      where: { id },
      lock: {
        mode: 'pessimistic_write',
      },
    });

    if (!lead) {
      throw new NotFoundException(
        'Lead not found',
      );
    }

    const previousUserId =
      lead.assignedTo ?? null;

    if (
      options.expectedFromUserId !== undefined &&
      previousUserId !== options.expectedFromUserId
    ) {
      throw new BadRequestException(
        'Lead ownership changed. Refresh and try again.',
      );
    }

    const target = await this.getEligibleTarget(
      manager,
      targetUserId,
      lead.categoryId ?? null,
      options.requireLeadManager === true,
    );

    if (previousUserId === target.id) {
      return {
        lead,
        changed: false,
        transferredFollowupCount: 0,
        historyId: null,
      };
    }

    const previousUser = previousUserId
      ? await manager
          .getRepository(User)
          .findOne({
            where: {
              id: previousUserId,
            },
          })
      : null;

    let transferredFollowupCount = 0;

    if (
      options.transferPendingFollowups === true &&
      previousUserId !== null
    ) {
      const result = await manager
        .getRepository(FollowUp)
        .createQueryBuilder()
        .update(FollowUp)
        .set({
          assignedTo: target.id,
        })
        .where(
          '"leadId" = :leadId',
          { leadId: lead.id },
        )
        .andWhere(
          '"assignedTo" = :previousUserId',
          { previousUserId },
        )
        .andWhere(
          'status = :pendingStatus',
          {
            pendingStatus:
              FollowUpStatus.PENDING,
          },
        )
        .execute();

      transferredFollowupCount =
        result.affected || 0;
    }

    await leadRepository.update(
      lead.id,
      {
        assignedTo: target.id,
      },
    );

    lead.assignedTo = target.id;

    const actorId = Number(
      options.actor?.id ??
      options.actor?.sub ??
      0,
    );

    const historyRepository =
      manager.getRepository(
        LeadAssignmentHistory,
      );

    const history = await historyRepository.save(
      historyRepository.create({
        leadId: lead.id,
        categoryId: lead.categoryId ?? null,

        fromUserId: previousUserId,
        fromUserName:
          previousUser?.name || null,

        toUserId: target.id,
        toUserName: target.name,

        assignmentType:
          options.assignmentType,

        performedBy:
          Number.isSafeInteger(actorId) &&
          actorId > 0 &&
          actorId <= 2147483647
            ? actorId
            : null,

        performedByName: String(
          options.actor?.name ||
          options.actor?.email ||
          'System',
        ).slice(0, 255),

        operationKey:
          options.operationKey || null,

        transferredFollowupCount,

        remarks:
          options.remarks || null,
      }),
    );

    return {
      lead,
      changed: true,
      transferredFollowupCount,
      historyId: history.id,
    };
  }
}
