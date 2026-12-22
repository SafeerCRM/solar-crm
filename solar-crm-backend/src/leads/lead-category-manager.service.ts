import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository, In, EntityManager } from 'typeorm';
import { createHash, randomUUID } from 'crypto';
import { Lead } from './lead.entity';
import { FollowUpStatus } from '../followup/follow-up.entity';
import { LeadCategory } from './lead-category.entity';
import { LeadCategoryManager } from './lead-category-manager.entity';
import { User, UserRole } from '../users/user.entity';

@Injectable()
export class LeadCategoryManagerService {
  constructor(
    @InjectRepository(LeadCategory)
    private readonly categoryRepository: Repository<LeadCategory>,

    @InjectRepository(LeadCategoryManager)
    private readonly mappingRepository: Repository<LeadCategoryManager>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    private readonly dataSource: DataSource,
  ) {}

  private isEligibleManager(user: User): boolean {
    return (
      !user.isHidden &&
      Array.isArray(user.roles) &&
      user.roles.includes(UserRole.LEAD_MANAGER)
    );
  }

  async getAvailableManagers() {
    const users = await this.userRepository.find({
      select: {
        id: true,
        name: true,
        roles: true,
        isHidden: true,
        servingCity: true,
      },
      where: {
        isHidden: false,
      },
      order: {
        name: 'ASC',
        id: 'ASC',
      },
    });

    return users
      .filter((user) => this.isEligibleManager(user))
      .map((user) => ({
        id: user.id,
        name: user.name,
        servingCity: user.servingCity,
      }));
  }

  async getCategoryManagers(categoryId: number) {
    const category = await this.categoryRepository.findOne({
      where: { id: categoryId },
    });

    if (!category) {
      throw new NotFoundException('Lead category not found');
    }

    const mappings = await this.mappingRepository.find({
      where: {
        categoryId,
        isActive: true,
      },
      order: {
        priority: 'ASC',
        id: 'ASC',
      },
    });

    const userIds = mappings.map((item) => item.userId);

    const users = userIds.length
      ? await this.userRepository.find({
          where: {
            id: In(userIds),
          },
          select: {
            id: true,
            name: true,
            roles: true,
            isHidden: true,
            servingCity: true,
          },
        })
      : [];

    const userMap = new Map(
      users.map((user) => [user.id, user]),
    );

    return {
      categoryId: category.id,
      categoryCode: category.code,
      categoryName: category.name,
      isActive: category.isActive,
      autoAssignmentEnabled: category.autoAssignmentEnabled,
      managers: mappings.map((mapping) => {
        const user = userMap.get(mapping.userId);

        return {
          mappingId: mapping.id,
          userId: mapping.userId,
          name: user?.name || 'Unavailable user',
          servingCity: user?.servingCity || null,
          priority: mapping.priority,
          isEligible: user
            ? this.isEligibleManager(user)
            : false,
        };
      }),
    };
  }

  private validateManagerSelection(
    body: Record<string, any>,
  ) {
    if (!body || !Array.isArray(body.managerIds)) {
      throw new BadRequestException(
        'managerIds must be an array',
      );
    }

    if (body.managerIds.length > 500) {
      throw new BadRequestException(
        'Too many Lead Managers selected',
      );
    }

    if (
      body.managerIds.some(
        (id: unknown) =>
          typeof id !== 'number' ||
          !Number.isSafeInteger(id) ||
          id <= 0 ||
          id > 2147483647,
      )
    ) {
      throw new BadRequestException(
        'Invalid Lead Manager ID',
      );
    }

    const managerIds: number[] = [
      ...new Set<number>(body.managerIds),
    ];

    if (
      typeof body.autoAssignmentEnabled !== 'boolean'
    ) {
      throw new BadRequestException(
        'autoAssignmentEnabled must be a boolean',
      );
    }

    const autoAssignmentEnabled =
      body.autoAssignmentEnabled;

    if (autoAssignmentEnabled && !managerIds.length) {
      throw new BadRequestException(
        'Select at least one Lead Manager before enabling automatic assignment',
      );
    }

    return {
      managerIds,
      autoAssignmentEnabled,
    };
  }

  private async buildCategoryTransferPlan(
    manager: EntityManager,
    categoryId: number,
    managerIds: number[],
  ) {
    if (!managerIds.length) {
      throw new BadRequestException(
        'Select at least one destination Lead Manager',
      );
    }

    const category = await manager
      .getRepository(LeadCategory)
      .findOne({
        where: { id: categoryId },
      });

    if (!category?.isActive) {
      throw new BadRequestException(
        'Lead category is inactive or unavailable',
      );
    }

    const userRepository =
      manager.getRepository(User);

    const targetUsers = await userRepository.find({
      where: {
        id: In(managerIds),
      },
    });

    if (
      targetUsers.filter(
        (user) => this.isEligibleManager(user),
      ).length !== managerIds.length
    ) {
      throw new BadRequestException(
        'One or more selected managers are unavailable',
      );
    }

    const selectedIds = new Set(managerIds);

    const leads = await manager
      .getRepository(Lead)
      .createQueryBuilder('lead')
      .select([
        'lead.id',
        'lead.assignedTo',
      ])
      .where('lead.categoryId = :categoryId', {
        categoryId,
      })
      .andWhere(
        'COALESCE(lead.isArchived, false) = false',
      )
      .andWhere('lead.solarStoreId IS NULL')
      .orderBy('lead.id', 'ASC')
      .getMany();

    const currentOwnerIds = [
      ...new Set(
        leads
          .map((lead) => lead.assignedTo)
          .filter(
            (id) =>
              Number.isInteger(id) &&
              id > 0 &&
              !selectedIds.has(id),
          ),
      ),
    ];

    const currentOwners = currentOwnerIds.length
      ? await userRepository.find({
          where: {
            id: In(currentOwnerIds),
          },
        })
      : [];

    const removableManagerIds = new Set(
      currentOwners
        .filter(
          (user) =>
            user.roles?.includes(
              UserRole.LEAD_MANAGER,
            ) &&
            !user.roles?.includes(
              UserRole.OWNER,
            ),
        )
        .map((user) => user.id),
    );

    let retainedCount = 0;
    let protectedCount = 0;
    let unassignedCount = 0;
    let reassignedCount = 0;

    const assignments: {
      leadId: number;
      fromUserId: number | null;
      toUserId: number;
    }[] = [];

    const distribution = new Map(
      managerIds.map((id) => [id, 0]),
    );

    // Retain existing ownership of selected managers.
    for (const lead of leads) {
      if (selectedIds.has(lead.assignedTo)) {
        retainedCount++;
      }
    }

    // Distribute transferred leads in configured
    // manager order, without creating duplicate leads.
    for (const lead of leads) {
      const currentId = lead.assignedTo ?? null;

      if (
        currentId !== null &&
        selectedIds.has(currentId)
      ) {
        continue;
      }

      if (
        currentId !== null &&
        !removableManagerIds.has(currentId)
      ) {
        protectedCount++;
        continue;
      }

      if (currentId === null) {
        unassignedCount++;
      } else {
        reassignedCount++;
      }

      const toUserId =
        managerIds[
          assignments.length % managerIds.length
        ];

      assignments.push({
        leadId: lead.id,
        fromUserId: currentId,
        toUserId,
      });

      distribution.set(
        toUserId,
        (distribution.get(toUserId) || 0) + 1,
      );
    }

    const leadIds = assignments.map(
      (item) => item.leadId,
    );

    let pendingFollowupCount = 0;

    if (leadIds.length) {
      const rows = await manager.query(
        `SELECT COUNT(*)::integer AS count
         FROM follow_up f
         INNER JOIN lead l
           ON l.id = f."leadId"
         WHERE l.id = ANY($1::integer[])
           AND f."assignedTo" = l."assignedTo"
           AND f.status = $2`,
        [
          leadIds,
          FollowUpStatus.PENDING,
        ],
      );

      pendingFollowupCount =
        Number(rows[0]?.count || 0);
    }

    const previewToken = createHash('sha256')
      .update(
        JSON.stringify({
          categoryId,
          managerIds,
          assignments,
          pendingFollowupCount,
        }),
      )
      .digest('hex');

    return {
      categoryId,
      categoryName: category.name,
      totalEligibleScope: leads.length,
      transferCount: assignments.length,
      retainedCount,
      protectedCount,
      unassignedCount,
      reassignedCount,
      pendingFollowupCount,
      previewToken,
      distribution: managerIds.map((id) => ({
        managerId: id,
        managerName:
          targetUsers.find(
            (user) => user.id === id,
          )?.name || 'Unknown',
        incomingLeads:
          distribution.get(id) || 0,
      })),
      assignments,
    };
  }

  async previewCategoryTransfer(
    categoryId: number,
    body: Record<string, any>,
  ) {
    const { managerIds } =
      this.validateManagerSelection(body);

    return this.dataSource.transaction(
      'REPEATABLE READ',
      async (manager) => {
        const plan =
          await this.buildCategoryTransferPlan(
            manager,
            categoryId,
            managerIds,
          );

        const {
          assignments,
          ...preview
        } = plan;

        return preview;
      },
    );
  }


  private async prepareConfirmedTransfer(
    manager: EntityManager,
    categoryId: number,
    managerIds: number[],
    previewToken: string,
  ) {
    const initialPlan =
      await this.buildCategoryTransferPlan(
        manager,
        categoryId,
        managerIds,
      );

    if (
      initialPlan.previewToken !== previewToken
    ) {
      throw new ConflictException(
        'Lead ownership has changed. Generate a fresh transfer preview.',
      );
    }

    const leadIds =
      initialPlan.assignments.map(
        (item) => item.leadId,
      );

    if (leadIds.length) {
      // Fail safely instead of waiting on a lead
      // locked by another assignment operation.
      await manager.query(
        `SELECT id
         FROM lead
         WHERE id = ANY($1::integer[])
         ORDER BY id
         FOR UPDATE NOWAIT`,
        [leadIds],
      );

      await manager.query(
        `SELECT f.id
         FROM follow_up f
         INNER JOIN lead l
           ON l.id = f."leadId"
         WHERE l.id = ANY($1::integer[])
           AND f."assignedTo" = l."assignedTo"
           AND f.status = $2
         ORDER BY f.id
         FOR UPDATE OF f NOWAIT`,
        [
          leadIds,
          FollowUpStatus.PENDING,
        ],
      );
    }

    // Rebuild after acquiring the record locks.
    const confirmedPlan =
      await this.buildCategoryTransferPlan(
        manager,
        categoryId,
        managerIds,
      );

    if (
      confirmedPlan.previewToken !== previewToken
    ) {
      throw new ConflictException(
        'Transfer details have changed. Generate a fresh preview.',
      );
    }

    return confirmedPlan;
  }

  private async executeCategoryTransfer(
    manager: EntityManager,
    plan: Awaited<
      ReturnType<
        LeadCategoryManagerService['buildCategoryTransferPlan']
      >
    >,
    actor: any,
  ) {
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error(
        'Category transfer requires an active transaction',
      );
    }

    const operationKey = randomUUID();

    if (!plan.assignments.length) {
      return {
        operationKey,
        transferredCount: 0,
        transferredFollowupCount: 0,
        historyCount: 0,
      };
    }

    const userIds = [
      ...new Set(
        plan.assignments.flatMap(
          (item) => [
            item.fromUserId,
            item.toUserId,
          ],
        ).filter(
          (id): id is number =>
            id !== null,
        ),
      ),
    ];

    const users = await manager
      .getRepository(User)
      .find({
        where: {
          id: In(userIds),
        },
      });

    const userNames = new Map(
      users.map(
        (user) => [
          user.id,
          String(user.name || '').slice(0, 255),
        ],
      ),
    );

    const payload = plan.assignments.map(
      (item) => ({
        ...item,
        fromUserName:
          item.fromUserId === null
            ? null
            : userNames.get(item.fromUserId) || null,
        toUserName:
          userNames.get(item.toUserId) || null,
      }),
    );

    const actorId = Number(
      actor?.id ?? actor?.sub ?? 0,
    );

    const performedBy =
      Number.isSafeInteger(actorId) &&
      actorId > 0 &&
      actorId <= 2147483647
        ? actorId
        : null;

    if (performedBy === null) {
      throw new BadRequestException(
        'Authenticated Owner identity is required',
      );
    }

    const performedByName = String(
      actor?.name ||
      actor?.email ||
      'Owner',
    ).slice(0, 255);

    const result = await manager.query(
      `
      WITH planned AS (
        SELECT *
        FROM jsonb_to_recordset($1::jsonb)
        AS p(
          "leadId" integer,
          "fromUserId" integer,
          "toUserId" integer,
          "fromUserName" varchar,
          "toUserName" varchar
        )
      ),

      changed_leads AS (
        UPDATE lead l
        SET
          "assignedTo" = p."toUserId",
          "updatedAt" = CURRENT_TIMESTAMP
        FROM planned p
        WHERE l.id = p."leadId"
          AND l."categoryId" = $2
          AND COALESCE(l."isArchived", false) = false
          AND l."solarStoreId" IS NULL
          AND l."assignedTo"
            IS NOT DISTINCT FROM p."fromUserId"
          AND l."assignedTo"
            IS DISTINCT FROM p."toUserId"
        RETURNING
          l.id AS "leadId",
          p."fromUserId",
          p."toUserId",
          p."fromUserName",
          p."toUserName"
      ),

      changed_followups AS (
        UPDATE follow_up f
        SET "assignedTo" = c."toUserId"
        FROM changed_leads c
        WHERE f."leadId" = c."leadId"
          AND f."assignedTo" = c."fromUserId"
          AND f.status = $3
        RETURNING f."leadId"
      ),

      followup_counts AS (
        SELECT
          "leadId",
          COUNT(*)::integer AS total
        FROM changed_followups
        GROUP BY "leadId"
      ),

      history AS (
        INSERT INTO lead_assignment_history (
          "leadId",
          "categoryId",
          "fromUserId",
          "fromUserName",
          "toUserId",
          "toUserName",
          "assignmentType",
          "performedBy",
          "performedByName",
          "operationKey",
          "transferredFollowupCount",
          "remarks"
        )
        SELECT
          c."leadId",
          $2,
          c."fromUserId",
          c."fromUserName",
          c."toUserId",
          c."toUserName",
          'CATEGORY_TRANSFER',
          $4,
          $5,
          $6,
          COALESCE(f.total, 0),
          'Owner confirmed category ownership transfer'
        FROM changed_leads c
        LEFT JOIN followup_counts f
          ON f."leadId" = c."leadId"
        RETURNING id
      )

      SELECT
        (
          SELECT COUNT(*)::integer
          FROM changed_leads
        ) AS "transferredCount",
        (
          SELECT COUNT(*)::integer
          FROM changed_followups
        ) AS "transferredFollowupCount",
        (
          SELECT COUNT(*)::integer
          FROM history
        ) AS "historyCount"
      `,
      [
        JSON.stringify(payload),
        plan.categoryId,
        FollowUpStatus.PENDING,
        performedBy,
        performedByName,
        operationKey,
      ],
    );

    const transferredCount = Number(
      result[0]?.transferredCount || 0,
    );

    const transferredFollowupCount = Number(
      result[0]?.transferredFollowupCount || 0,
    );

    const historyCount = Number(
      result[0]?.historyCount || 0,
    );

    if (
      transferredCount !== plan.assignments.length ||
      historyCount !== transferredCount ||
      transferredFollowupCount !==
        plan.pendingFollowupCount
    ) {
      throw new ConflictException(
        'Transfer records changed during execution. No changes were committed. Generate a fresh preview.',
      );
    }

    return {
      operationKey,
      transferredCount,
      transferredFollowupCount,
      historyCount,
    };
  }

  async updateCategoryManagers(
    categoryId: number,
    body: Record<string, any>,
    actor?: any,
  ) {
    const {
      managerIds,
      autoAssignmentEnabled,
    } = this.validateManagerSelection(body);

    if (
      body.transferExisting !== undefined &&
      typeof body.transferExisting !== 'boolean'
    ) {
      throw new BadRequestException(
        'transferExisting must be a boolean',
      );
    }

    const transferExisting =
      body.transferExisting === true;

    const previewToken =
      String(body.previewToken || '');

    if (
      transferExisting &&
      !/^[a-f0-9]{64}$/.test(previewToken)
    ) {
      throw new BadRequestException(
        'A valid transfer preview is required',
      );
    }

    const transferResult =
      await this.dataSource.transaction(async (manager) => {
      const categoryRepo =
        manager.getRepository(LeadCategory);

      const mappingRepo =
        manager.getRepository(LeadCategoryManager);

      const userRepo =
        manager.getRepository(User);

      const category = await categoryRepo.findOne({
        where: { id: categoryId },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!category) {
        throw new NotFoundException(
          'Lead category not found',
        );
      }

      if (
        autoAssignmentEnabled &&
        !category.isActive
      ) {
        throw new BadRequestException(
          'Cannot enable automatic assignment for an inactive category',
        );
      }

      const users = managerIds.length
        ? await userRepo.find({
            where: {
              id: In(managerIds),
            },
          })
        : [];

      const validUsers = users.filter(
        (user) => this.isEligibleManager(user),
      );

      if (validUsers.length !== managerIds.length) {
        throw new BadRequestException(
          'One or more selected users are not active Lead Managers',
        );
      }

      // Lock destination users against concurrent
      // role or availability changes.
      if (transferExisting && managerIds.length) {
        await userRepo
          .createQueryBuilder('target')
          .where('target.id IN (:...managerIds)', {
            managerIds,
          })
          .orderBy('target.id', 'ASC')
          .setLock('pessimistic_read')
          .setOnLocked('nowait')
          .getMany();
      }

      const transferPlan = transferExisting
        ? await this.prepareConfirmedTransfer(
            manager,
            categoryId,
            managerIds,
            previewToken,
          )
        : null;

      const existingMappings = await mappingRepo.find({
        where: { categoryId },
      });

      const existingMap = new Map(
        existingMappings.map(
          (mapping) => [mapping.userId, mapping],
        ),
      );

      const selectedIds = new Set(managerIds);

      for (const mapping of existingMappings) {
        if (
          mapping.isActive &&
          !selectedIds.has(mapping.userId)
        ) {
          mapping.isActive = false;
          await mappingRepo.save(mapping);
        }
      }

      for (let index = 0; index < managerIds.length; index++) {
        const userId = managerIds[index];

        const mapping =
          existingMap.get(userId) ||
          mappingRepo.create({
            categoryId,
            userId,
          });

        mapping.isActive = true;
        mapping.priority = index + 1;

        await mappingRepo.save(mapping);
      }

      category.autoAssignmentEnabled =
        autoAssignmentEnabled;

      if (
        category.lastAssignedManagerId !== null &&
        !selectedIds.has(category.lastAssignedManagerId)
      ) {
        category.lastAssignedManagerId = null;
      }

      await categoryRepo.save(category);

      return transferPlan
        ? this.executeCategoryTransfer(
            manager,
            transferPlan,
            actor,
          )
        : null;
    }).catch((error: any) => {
      const code =
        error?.driverError?.code || error?.code;

      if (
        code === '55P03' ||
        code === '40P01' ||
        code === '40001'
      ) {
        throw new ConflictException(
          'Another operation is modifying these records. Refresh and try again.',
        );
      }

      throw error;
    });

    return {
      ...await this.getCategoryManagers(categoryId),
      transferResult,
    };
  }
}
