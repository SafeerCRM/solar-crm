import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';
import { EntityManager, In } from 'typeorm';
import { Lead } from './lead.entity';
import { LeadCategory } from './lead-category.entity';
import { LeadCategoryManager } from './lead-category-manager.entity';
import { User, UserRole } from '../users/user.entity';

export type LeadCategoryEntryMode =
  | 'MANUAL'
  | 'IMPORT'
  | 'CRM'
  | 'API';

@Injectable()
export class LeadCategoryRoutingService {
  private readonly sourceCategoryMap: Record<string, string> = {
    TELECALLING: 'TELECALLING',
    SOLAR_MITRA: 'SOLAR_MITRA',
    CUSTOMER_REFERRAL: 'CUSTOMER_REFERENCE',
    STORAGE_IMPORT: 'LEGACY_IMPORT',
    LEAD_IMPORT: 'LEGACY_IMPORT',
    LEAD_STORAGE: 'LEGACY_IMPORT',
  };

  resolveSourceCode(source?: string | null): string {
    const normalized = String(source || '')
      .trim()
      .toUpperCase();

    return this.sourceCategoryMap[normalized]
      || 'UNCATEGORISED';
  }

  private validateEntryMode(
    category: LeadCategory,
    mode: LeadCategoryEntryMode,
  ) {
    if (!category.isActive) {
      throw new BadRequestException(
        'Selected lead category is inactive',
      );
    }

    const allowed = {
      MANUAL: category.allowManualCreation,
      IMPORT: category.allowManualImport,
      CRM: category.allowCrmWorkflow,
      API: category.allowApiIntegration,
    };

    if (allowed[mode] !== true) {
      throw new BadRequestException(
        `This lead category does not allow ${mode} entry`,
      );
    }
  }

  async prepareLead(
    manager: EntityManager,
    data: Partial<Lead>,
    options: {
      categoryId?: number;
      entryMode?: LeadCategoryEntryMode;
      preserveExplicitAssignment?: boolean;
      skipAutomaticAssignment?: boolean;
    } = {},
  ): Promise<Partial<Lead>> {
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error(
        'Lead category routing requires an active transaction',
      );
    }

    const categoryRepo =
      manager.getRepository(LeadCategory);

    const mappingRepo =
      manager.getRepository(LeadCategoryManager);

    const userRepo =
      manager.getRepository(User);

    let category: LeadCategory | null;

    if (options.categoryId !== undefined) {
      if (
        !Number.isSafeInteger(options.categoryId) ||
        options.categoryId <= 0 ||
        options.categoryId > 2147483647
      ) {
        throw new BadRequestException(
          'Invalid lead category',
        );
      }

      if (!options.entryMode) {
        throw new BadRequestException(
          'Lead category entry mode is required',
        );
      }

      category = await categoryRepo.findOne({
        where: {
          id: options.categoryId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!category) {
        throw new BadRequestException(
          'Selected lead category does not exist',
        );
      }

      this.validateEntryMode(
        category,
        options.entryMode,
      );
    } else {
      const code = this.resolveSourceCode(
        data.source,
      );

      category = await categoryRepo.findOne({
        where: { code },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!category) {
        throw new Error(
          `Required lead category is missing: ${code}`,
        );
      }
    }

    const prepared: Partial<Lead> = {
      ...data,
      categoryId: category.id,
    };

    // Protected internal workflows retain their
    // existing ownership and assignment behaviour.
    if (options.skipAutomaticAssignment === true) {
      return prepared;
    }

    const preserveExplicitAssignment =
      options.preserveExplicitAssignment !== false;

    if (
      preserveExplicitAssignment &&
      prepared.assignedTo
    ) {
      return prepared;
    }

    if (
      !category.isActive ||
      !category.autoAssignmentEnabled
    ) {
      return prepared;
    }

    // Automatic category routing takes precedence
    // when explicit assignment is not being preserved.
    // If no eligible manager remains, keep the lead
    // unassigned for Owner attention.
    delete prepared.assignedTo;
    delete prepared.leadManagerId;
    delete prepared.leadManagerName;
    delete prepared.leadManagerRole;

    const mappings = await mappingRepo.find({
      where: {
        categoryId: category.id,
        isActive: true,
      },
      order: {
        priority: 'ASC',
        id: 'ASC',
      },
    });

    if (!mappings.length) {
      return prepared;
    }

    const users = await userRepo.find({
      where: {
        id: In(
          mappings.map((mapping) => mapping.userId),
        ),
        isHidden: false,
      },
      select: {
        id: true,
        name: true,
        roles: true,
        isHidden: true,
      },
    });

    const eligibleUsers = new Map(
      users
        .filter(
          (user) =>
            !user.isHidden &&
            Array.isArray(user.roles) &&
            user.roles.includes(
              UserRole.LEAD_MANAGER,
            ),
        )
        .map((user) => [user.id, user]),
    );

    const eligibleMappings = mappings.filter(
      (mapping) =>
        eligibleUsers.has(mapping.userId),
    );

    if (!eligibleMappings.length) {
      return prepared;
    }

    const lastIndex = eligibleMappings.findIndex(
      (mapping) =>
        mapping.userId ===
        category.lastAssignedManagerId,
    );

    const nextIndex =
      (lastIndex + 1) % eligibleMappings.length;

    const selectedMapping =
      eligibleMappings[nextIndex];

    const selectedUser =
      eligibleUsers.get(selectedMapping.userId)!;

    prepared.assignedTo = selectedUser.id;
    prepared.leadManagerId = selectedUser.id;
    prepared.leadManagerName = selectedUser.name;
    prepared.leadManagerRole = UserRole.LEAD_MANAGER;

    await categoryRepo.update(category.id, {
      lastAssignedManagerId: selectedUser.id,
    });

    return prepared;
  }
}
