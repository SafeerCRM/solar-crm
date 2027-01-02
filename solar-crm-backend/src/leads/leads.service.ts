import { WhatsappService } from '../whatsapp/whatsapp.service';
import { randomUUID as createLeadAssignmentOperationKey } from 'crypto';
import {
  LeadAssignmentService,
} from './lead-assignment.service';

import {
  LeadAssignmentType,
} from './lead-assignment-history.entity';

import { randomUUID } from 'crypto';

import { LeadCategory } from './lead-category.entity';
import { LeadCategoryManager } from './lead-category-manager.entity';
import {
  LeadCategoryRoutingService,
  LeadCategoryEntryMode,
} from './lead-category-routing.service';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { Lead, LeadStatus, LeadPotential } from './lead.entity';
import { LeadStorage, LeadStoragePotential } from './lead-storage.entity';
import {
  FollowUp,
  FollowUpStatus,
  FollowUpType,
} from '../followup/follow-up.entity';
import { CallLog } from '../telecalling/call-log.entity';
import { LeadNote } from './lead-note.entity';
import { UserRole } from '../users/user.entity';
import * as XLSX from 'xlsx';
import { User } from '../users/user.entity';
import { SolarStore, SolarStoreStatus } from '../solar-store/solar-store.entity';

@Injectable()
export class LeadsService {
  constructor(
  @InjectRepository(Lead)
  private readonly leadRepository: Repository<Lead>,

  @InjectRepository(User)
  private readonly userRepository: Repository<User>,

  @InjectRepository(SolarStore)
private readonly solarStoreRepository: Repository<SolarStore>,

  @InjectRepository(FollowUp)
  private readonly followUpRepository: Repository<FollowUp>,

  @InjectRepository(CallLog)
  private readonly callLogRepository: Repository<CallLog>,

  @InjectRepository(LeadNote)
  private readonly leadNoteRepository: Repository<LeadNote>,

  @InjectRepository(LeadStorage)
  private readonly leadStorageRepository: Repository<LeadStorage>,

  private readonly dataSource: DataSource,
  private readonly categoryRoutingService: LeadCategoryRoutingService,
  private readonly leadAssignmentService: LeadAssignmentService,
    private readonly whatsappService: WhatsappService,
) {}

private normalizeLeadPhone(value: unknown): string {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

async createLeadWithDuplicateProtection(
  data: Partial<Lead>,
  storageId?: number,
  storageAssignedTo?: number,
  existingManager?: EntityManager,
  categoryOptions?: {
    categoryId?: number;
    entryMode?: LeadCategoryEntryMode;
    preserveExplicitAssignment?: boolean;
    skipAutomaticAssignment?: boolean;
  },
): Promise<Lead> {
  const phone = this.normalizeLeadPhone(data.phone);

  if (phone.length !== 10) {
    throw new BadRequestException(
      'Valid 10 digit customer phone is required',
    );
  }

  const execute = async (
  manager: EntityManager,
): Promise<Lead> => {
    /*
     * Serialize cooperating Lead creation requests
     * for the same normalized customer phone.
     *
     * The lock is released automatically when the
     * transaction commits or rolls back.
     */
    await manager.query(
      `SELECT pg_advisory_xact_lock(
        hashtext($1),
        hashtext($2)
      )`,
      ['CRM_LEAD_PHONE', phone],
    );

    const existing = await manager
      .getRepository(Lead)
      .createQueryBuilder('lead')
      .where(
        `RIGHT(
          REGEXP_REPLACE(
            COALESCE(lead.phone, ''),
            '[^0-9]',
            '',
            'g'
          ),
          10
        ) = :phone`,
        { phone },
      )
      .getOne();

    if (existing) {
      throw new BadRequestException(
        'Lead with this number already exists.',
      );
    }

    // Direct category imports must not duplicate
    // existing unconverted Lead Storage records.
    if (
      categoryOptions?.entryMode === 'IMPORT' &&
      storageId === undefined
    ) {
      const existingStorageLead = await manager
        .getRepository(LeadStorage)
        .createQueryBuilder('storage')
        .where('storage.isConverted = false')
        .andWhere(
          `RIGHT(
            REGEXP_REPLACE(
              COALESCE(storage.phone, ''),
              '[^0-9]',
              '',
              'g'
            ),
            10
          ) = :phone`,
          { phone },
        )
        .getOne();

      if (existingStorageLead) {
        throw new BadRequestException(
          'Phone already exists in Lead Storage',
        );
      }
    }

    const preparedData =
      await this.categoryRoutingService.prepareLead(
        manager,
        {
          ...data,
          phone,
        },
        categoryOptions,
      );

    if (preparedData.assignedTo != null) {
      await this.leadAssignmentService.getEligibleTarget(
        manager,
        Number(preparedData.assignedTo),
        preparedData.categoryId ?? null,
        false,
      );
    }

    const lead = manager.getRepository(Lead).create({
      ...preparedData,
      phone,
    });

    const savedLead = await manager
  .getRepository(Lead)
  .save(lead);

    await this.leadAssignmentService.recordInitialAssignment(
      manager,
      savedLead,
      storageId !== undefined
        ? LeadAssignmentType.STORAGE_CONVERSION
        : LeadAssignmentType.INITIAL_ASSIGNMENT,
    );


if (storageId !== undefined) {
  const result = await manager
    .getRepository(LeadStorage)
    .createQueryBuilder()
    .update(LeadStorage)
    .set({
  isConverted: true,
  ...(storageAssignedTo !== undefined
    ? { assignedTo: storageAssignedTo }
    : {}),
})
    .where('id = :storageId', { storageId })
    .andWhere('"isConverted" = false')
    .execute();

  if (result.affected !== 1) {
    throw new BadRequestException(
      'Storage Lead already converted or unavailable',
    );
  }
}

    return savedLead;
  };

  if (existingManager) {
    return execute(existingManager);
  }

  return this.dataSource.transaction(execute);
}

  private getRoles(user: any): string[] {
    if (Array.isArray(user?.roles)) {
      return user.roles;
    }

    if (user?.role) {
      return [user.role];
    }

    return [];
  }

  private hasAnyRole(user: any, roles: string[]) {
    const currentRoles = this.getRoles(user);
    return roles.some((role) => currentRoles.includes(role));
  }

  private isOwner(user: any) {
    return this.hasAnyRole(user, [UserRole.OWNER]);
  }

  private isLeadManager(user: any) {
    return this.hasAnyRole(user, [UserRole.LEAD_MANAGER]);
  }

  private isTelecaller(user: any) {
    return this.hasAnyRole(user, [UserRole.TELECALLER]);
  }

  private isLeadExecutive(user: any) {
    return this.hasAnyRole(user, [UserRole.LEAD_EXECUTIVE]);
  }

  private isMeetingManager(user: any) {
    return this.hasAnyRole(user, [UserRole.MEETING_MANAGER]);
  }

  private isProjectManager(user: any) {
    return this.hasAnyRole(user, [UserRole.PROJECT_MANAGER]);
  }

  private isProjectExecutive(user: any) {
    return this.hasAnyRole(user, [UserRole.PROJECT_EXECUTIVE]);
  }

  private isMarketingHead(user: any) {
    return this.hasAnyRole(user, [UserRole.MARKETING_HEAD]);
  }

  private isTelecallingAssistant(user: any) {
  return this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any]);
}

    private isTelecallingManager(user: any) {
    return this.hasAnyRole(user, [UserRole.TELECALLING_MANAGER]);
  }

  private canModifyLeadAsOperationalUser(user: any): boolean {
    return this.hasAnyRole(user, [
      'OWNER',
      'LEAD_MANAGER',
      'MARKETING_HEAD',
      'TELECALLING_MANAGER',
      'TELECALLER',
      'LEAD_EXECUTIVE',
      'MEETING_MANAGER',
      'PROJECT_EXECUTIVE',
      'PROJECT_MANAGER',
      'TELECALLING_ASSISTANT',
      'SOLAR_STORE',
    ]);
  }

  private isOwnOnlyLeadRole(user: any) {
    return this.hasAnyRole(user, [
      UserRole.TELECALLER,
      UserRole.LEAD_EXECUTIVE,
      UserRole.MEETING_MANAGER,
      UserRole.PROJECT_EXECUTIVE,
    ]);
  }

  private getCurrentUserId(user: any) {
    return Number(user?.id ?? user?.sub);
  }

  private getCurrentUserName(user: any) {
    return user?.name || user?.email || 'Unknown User';
  }

  private isSolarStore(user: any): boolean {
  return this.hasAnyRole(user, [UserRole.SOLAR_STORE]);
}

private async getAuthenticatedSolarStore(
  user: any,
): Promise<SolarStore> {
  if (!this.isSolarStore(user)) {
    throw new ForbiddenException(
      'This operation requires a Solar Store account',
    );
  }

  const userId = this.getCurrentUserId(user);

  if (!Number.isInteger(userId) || userId <= 0) {
    throw new ForbiddenException('Invalid Solar Store account');
  }

  const store = await this.solarStoreRepository.findOne({
    where: {
      linkedUserId: userId,
      isHidden: false,
      status: SolarStoreStatus.ACTIVE,
    },
  });

  if (!store) {
    throw new ForbiddenException(
      'No active Solar Store is linked to your account',
    );
  }

  return store;
}

  private normalizePotentialPercentage(value: any) {
    const numericValue = Number(value);

    if (Number.isNaN(numericValue)) {
      return undefined;
    }

    const allowedValues = [15, 50, 75];

    if (!allowedValues.includes(numericValue)) {
      throw new BadRequestException(
        'Potential percentage must be one of 15, 50, or 75',
      );
    }

    return numericValue;
  }

    normalizeLeadRating(value: any): number | null {
    if (
      value === undefined ||
      value === null ||
      value === ''
    ) {
      return null;
    }

    if (
      typeof value !== 'number' &&
      typeof value !== 'string'
    ) {
      throw new BadRequestException(
        'Lead rating must be a whole number between 1 and 10',
      );
    }

    const numericValue = Number(value);

    if (
      !Number.isInteger(numericValue) ||
      numericValue < 1 ||
      numericValue > 10
    ) {
      throw new BadRequestException(
        'Lead rating must be a whole number between 1 and 10',
      );
    }

    return numericValue;
  }

  private getProjectPipelineStatuses() {
    return [
      LeadStatus.INTERESTED,
      LeadStatus.SITE_VISIT,
      LeadStatus.QUOTATION,
      LeadStatus.NEGOTIATION,
      LeadStatus.WON,
    ];
  }

  private async getAccessibleLead(
    id: number,
    user: any,
    transactionManager?: EntityManager,
  ) {
    const lead = await (
      transactionManager?.getRepository(Lead) ??
      this.leadRepository
    ).findOne({
      where: { id },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    const currentUserId = this.getCurrentUserId(user);

    if (this.isOwner(user)) {
      return lead;
    }

    if (this.requiresLeadCategoryAccess(user)) {
      await this.assertLeadManagerCategoryAccess(
        lead,
        user,
      );

      return lead;
    }


    if (this.isSolarStore(user)) {
  const solarStore =
    await this.getAuthenticatedSolarStore(user);

  if (
    Number(lead.solarStoreId) !==
    Number(solarStore.id)
  ) {
    throw new ForbiddenException(
      'You can only access leads belonging to your Solar Store',
    );
  }

  return lead;
}

    const canAccessDirectly =
  this.isOwner(user) ||
  this.isLeadManager(user) ||
  this.isMarketingHead(user) ||
  this.isTelecallingManager(user) ||
  lead.createdBy === currentUserId ||
  lead.assignedTo === currentUserId ||
  lead.originTelecallerId === currentUserId;

    if (canAccessDirectly) {
      return lead;
    }

    if (this.isTelecaller(user) || this.isLeadExecutive(user)) {
      if (
        lead.assignedTo !== null &&
        lead.assignedTo !== undefined &&
        lead.assignedTo !== currentUserId
      ) {
        throw new ForbiddenException(
          'You can only access your available or assigned leads',
        );
      }

      return lead;
    }

    if (this.isMeetingManager(user) || this.isProjectExecutive(user)) {
      if (lead.assignedTo !== currentUserId && lead.createdBy !== currentUserId) {
        throw new ForbiddenException('You can only access your own related leads');
      }

      return lead;
    }

    if (this.isProjectManager(user)) {
      const allowedStatuses = this.getProjectPipelineStatuses();

      if (!allowedStatuses.includes(lead.status)) {
        throw new ForbiddenException(
          'You can only access qualified pipeline leads',
        );
      }

      return lead;
    }

    throw new ForbiddenException('You do not have access to this lead');
  }

  async create(
    data: Partial<Lead>,
    user: any,
    internalWorkflow?: 'CUSTOMER_REFERRAL',
  ) {
    data = { ...data };

    return this.dataSource.transaction(
      async (manager) => {

    const phone = this.normalizeLeadPhone(data.phone);

    if (phone.length !== 10) {
      throw new BadRequestException(
        'Valid 10 digit customer phone is required',
      );
    }

    data.phone = phone;

    // Acquire phone lock before category lock.
    await manager.query(
      `SELECT pg_advisory_xact_lock(
        hashtext($1),
        hashtext($2)
      )`,
      ['CRM_LEAD_PHONE', phone],
    );

    const categoryRepo =
      manager.getRepository(LeadCategory);

    let selectedCategory: LeadCategory | null;

    if (internalWorkflow === 'CUSTOMER_REFERRAL') {
      selectedCategory = await categoryRepo.findOne({
        where: { code: 'CUSTOMER_REFERENCE' },
        lock: { mode: 'pessimistic_write' },
      });
    } else if (
      data.categoryId !== undefined &&
      data.categoryId !== null
    ) {
      const categoryId = data.categoryId;

      if (
        typeof categoryId !== 'number' ||
        !Number.isSafeInteger(categoryId) ||
        categoryId <= 0 ||
        categoryId > 2147483647
      ) {
        throw new BadRequestException(
          'Invalid lead category',
        );
      }

      selectedCategory = await categoryRepo.findOne({
        where: { id: categoryId },
        lock: { mode: 'pessimistic_write' },
      });
    } else {
      selectedCategory = await categoryRepo.findOne({
        where: { code: 'SELF' },
        lock: { mode: 'pessimistic_write' },
      });
    }

    if (!selectedCategory || !selectedCategory.isActive) {
      throw new BadRequestException(
        'Selected lead category is unavailable',
      );
    }

    if (internalWorkflow === 'CUSTOMER_REFERRAL') {
      if (!selectedCategory.allowCrmWorkflow) {
        throw new BadRequestException(
          'Customer Reference workflow is disabled',
        );
      }
    } else if (!selectedCategory.allowManualCreation) {
      throw new BadRequestException(
        'Selected category does not allow manual lead creation',
      );
    }

    // Source and category attribution are server-controlled.
    delete data.categoryId;
    delete data.source;

    data.source =
      internalWorkflow === 'CUSTOMER_REFERRAL'
        ? 'CUSTOMER_REFERRAL'
        : selectedCategory.code;

    // Prevent client-controlled Lead Manager attribution.
    delete data.leadManagerId;
    delete data.leadManagerName;
    delete data.leadManagerRole;

    const categoryOptions = {
      categoryId: selectedCategory.id,
      entryMode: (
        internalWorkflow === 'CUSTOMER_REFERRAL'
          ? 'CRM'
          : 'MANUAL'
      ) as LeadCategoryEntryMode,
      preserveExplicitAssignment: true,
    };

    const existing = await manager.getRepository(Lead).findOne({
      where: { phone: data.phone },
    });

    if (existing) {
      throw new BadRequestException('Lead with this phone already exists');
    }

    const currentUserId = this.getCurrentUserId(user);
const currentUserName = this.getCurrentUserName(user);

const solarStore = this.isSolarStore(user)
  ? await this.getAuthenticatedSolarStore(user)
  : null;

// When OWNER creates a lead for a Solar Store,
// resolve its linked CRM user to the actual store.
let assignedSolarStore = solarStore;

if (
  !assignedSolarStore &&
  this.isOwner(user) &&
  data.assignedTo
) {
  const selectedUserId = Number(data.assignedTo);

  if (
    Number.isInteger(selectedUserId) &&
    selectedUserId > 0
  ) {
    assignedSolarStore =
      await manager.getRepository(SolarStore).findOne({
        where: {
          linkedUserId: selectedUserId,
          status: SolarStoreStatus.ACTIVE,
          isHidden: false,
        },
      });
  }
}

// Preserve protected Solar Store assignments.
const protectedSolarStoreAssignment =
  Boolean(assignedSolarStore);

categoryOptions.preserveExplicitAssignment =
  protectedSolarStoreAssignment;

const automaticAssignment =
  selectedCategory.autoAssignmentEnabled &&
  !protectedSolarStoreAssignment;

const leadRating = this.normalizeLeadRating(
  data.leadRating,
);

let leadData: Partial<Lead> = {
  ...data,

  leadRating,
  leadRatedBy:
    leadRating !== null ? currentUserId : null,
  leadRatedAt:
    leadRating !== null ? new Date() : null,

  solarStoreId: assignedSolarStore?.id ?? null,
  solarStoreName: assignedSolarStore?.name ?? null,

  createdBy: currentUserId,
  createdByName: currentUserName,
      originTelecallerId:
        (data as any).originTelecallerId !== undefined &&
        (data as any).originTelecallerId !== null
          ? Number((data as any).originTelecallerId)
          : this.isTelecaller(user)
          ? currentUserId
          : undefined,
      originTelecallerName:
        (data as any).originTelecallerName || (this.isTelecaller(user) ? currentUserName : undefined),
      potentialPercentage:
        data.potentialPercentage !== undefined &&
        data.potentialPercentage !== null
          ? this.normalizePotentialPercentage(data.potentialPercentage)
          : 15,
    };

    if (automaticAssignment) {
  // The central routing engine selects the manager.
  delete leadData.assignedTo;
} else if (
  !this.isOwner(user) &&
  !this.isLeadManager(user) &&
  !this.isLeadExecutive(user) &&
  !this.isSolarStore(user)
) {
  const selectedLeadManagerId = Number(
    data.assignedTo || 0,
  );

  if (
    !selectedLeadManagerId &&
    data.assignedTo == null
  ) {
    const availableManagers =
      await this.getAssignableCategoryManagers(
        selectedCategory.id,
        manager,
      );

    if (availableManagers.length) {
      throw new BadRequestException(
        'Please select a Lead Manager',
      );
    }

    // Preserve the lead for Owner allocation
    // when no eligible manager is configured.
    delete leadData.assignedTo;

  } else {


  if (
    !Number.isSafeInteger(selectedLeadManagerId) ||
    selectedLeadManagerId <= 0 ||
    selectedLeadManagerId > 2147483647
  ) {
    throw new BadRequestException(
      'Please select a Lead Manager',
    );
  }

  const selectedLeadManager =
    await manager.getRepository(User).findOne({
      where: {
        id: selectedLeadManagerId,
      },
    });

  if (!selectedLeadManager || selectedLeadManager.isHidden) {
  throw new BadRequestException(
    'Selected Lead Manager is not available',
  );
}

  if (
    !selectedLeadManager.roles?.includes(
      UserRole.LEAD_MANAGER,
    )
  ) {
    throw new BadRequestException(
      'Selected user must be a Lead Manager',
    );
  }

  leadData = {
    ...leadData,
    assignedTo: selectedLeadManagerId,
  };
  }
} else if (this.isLeadExecutive(user)) {
  leadData = {
    ...leadData,
    assignedTo:
      data.assignedTo !== undefined &&
      data.assignedTo !== null
        ? Number(data.assignedTo)
        : currentUserId,
  };
}

    return this.createLeadWithDuplicateProtection(
      leadData,
      undefined,
      undefined,
      manager,
      {
        ...categoryOptions,
        skipAutomaticAssignment:
          protectedSolarStoreAssignment,
      },
    );
      },
    );
  }

  async createSolarMitraLead(
  data: Partial<Lead>,
) {
  const phone = String(
    data.phone || '',
  ).trim();

  if (!phone) {
    throw new BadRequestException(
      'Customer phone is required',
    );
  }

  const existing =
    await this.leadRepository.findOne({
      where: {
        phone,
      },
    });

  if (existing) {
    throw new BadRequestException(
      'Lead with this phone already exists',
    );
  }

  const leadData: Partial<Lead> = {
    ...data,

    source: 'SOLAR_MITRA',

    /*
     * Solar Mitra/public QR leads enter the normal
     * Leads section as unassigned.
     *
     * The CRM team can then assign the appropriate
     * Lead Manager through the existing workflow.
     */
    assignedTo: undefined,

    createdBy: undefined,

    createdByName:
      'Solar Mitra Referral',

    originTelecallerId: undefined,
    originTelecallerName: undefined,

    telecallerId: undefined,
    telecallerName: undefined,
    telecallerRole: undefined,

    telecallingAssistantId: undefined,
    telecallingAssistantName: undefined,
    telecallingAssistantRole: undefined,

    leadManagerId: undefined,
    leadManagerName: undefined,
    leadManagerRole: undefined,

    potentialPercentage:
      data.potentialPercentage !== undefined &&
      data.potentialPercentage !== null
        ? this.normalizePotentialPercentage(
            data.potentialPercentage,
          )
        : 15,
  };

  return this.createLeadWithDuplicateProtection(
  leadData,
);
}

  async getLeadManagerLeadCount(userId: number, user: any) {
  if (!this.isOwner(user)) {
    throw new ForbiddenException('Only owner can view lead manager count');
  }

  const count = await this.leadRepository.count({
    where: {
      assignedTo: Number(userId),
      isArchived: false,
    },
  });

  return { count };
}


private async assignExistingLeadBatch(
  manager: EntityManager,
  leadIds: number[],
  targetUserId: number,
  previousUserId: number | null,
  user: any,
  remarks: string,
) {
  const ids = [...new Set(leadIds)]
    .sort((a, b) => a - b);

  if (!ids.length) {
    return {
      assignedCount: 0,
      transferredFollowupCount: 0,
      operationKey: null,
    };
  }

  const lockedLeads = await manager
    .getRepository(Lead)
    .createQueryBuilder('lead')
    .where('lead.id IN (:...ids)', { ids })
    .orderBy('lead.id', 'ASC')
    .setLock('pessimistic_write')
    .getMany();

  if (
    lockedLeads.length !== ids.length ||
    lockedLeads.some(
      (lead) =>
        lead.isArchived ||
        (lead.assignedTo ?? null) !== previousUserId,
    )
  ) {
    throw new BadRequestException(
      'Lead ownership changed. Refresh and try again.',
    );
  }

  const categoryIds = [
    ...new Set(
      lockedLeads.map(
        (lead) => lead.categoryId ?? null,
      ),
    ),
  ].sort(
    (a, b) => (a ?? 0) - (b ?? 0),
  );

  // Validate all destination categories before
  // transferring any selected lead.
  for (const categoryId of categoryIds) {
    await this.leadAssignmentService.getEligibleTarget(
      manager,
      targetUserId,
      categoryId,
      true,
    );
  }

  const operationKey =
    createLeadAssignmentOperationKey();

  let assignedCount = 0;
  let transferredFollowupCount = 0;

  for (const lead of lockedLeads) {
    const result =
      await this.leadAssignmentService.assignLead(
        manager,
        lead.id,
        targetUserId,
        {
          assignmentType: LeadAssignmentType.BULK,
          actor: user,
          operationKey,
          remarks,
          expectedFromUserId: previousUserId,
          transferPendingFollowups: true,
          requireLeadManager: true,
        },
      );

    if (result.changed) {
      assignedCount++;
    }

    transferredFollowupCount +=
      result.transferredFollowupCount || 0;
  }

  return {
    assignedCount,
    transferredFollowupCount,
    operationKey,
  };
}


async transferLeadsBetweenManagers(
  fromUserId: number,
  toUserId: number,
  count: number | undefined,
  user: any,
  filters?: {
    city?: string;
    potentialPercentage?: number;
  },
) {
  if (!this.isOwner(user)) {
    throw new ForbiddenException(
      'Only owner can transfer leads',
    );
  }

  fromUserId = Number(fromUserId);
  toUserId = Number(toUserId);

  if (
    !Number.isSafeInteger(fromUserId) ||
    !Number.isSafeInteger(toUserId) ||
    fromUserId <= 0 ||
    toUserId <= 0 ||
    fromUserId > 2147483647 ||
    toUserId > 2147483647
  ) {
    throw new BadRequestException(
      'Valid From and To Lead Managers are required',
    );
  }

  if (fromUserId === toUserId) {
    throw new BadRequestException(
      'From and To Lead Manager cannot be same',
    );
  }

  const requestedCount = Number(count || 0);

  if (
    !Number.isSafeInteger(requestedCount) ||
    requestedCount < 0
  ) {
    throw new BadRequestException(
      'Invalid transfer count',
    );
  }

  return this.dataSource.transaction(
    async (manager) => {
      const qb = manager
        .getRepository(Lead)
        .createQueryBuilder('lead')
        .select(['lead.id'])
        .where(
          'lead.assignedTo = :fromUserId',
          { fromUserId },
        )
        .andWhere(
          'COALESCE(lead.isArchived, false) = false',
        )
        .orderBy('lead.createdAt', 'DESC')
        .addOrderBy('lead.id', 'DESC');

      const cityFilter =
        String(filters?.city || '').trim();

      const potentialPercentage =
        Number(filters?.potentialPercentage || 0);

      if (cityFilter) {
        qb.andWhere(
          `(
            LOWER(TRIM(lead.city)) =
              LOWER(TRIM(:cityExact))
            OR LOWER(TRIM(lead.zone)) =
              LOWER(TRIM(:cityExact))
          )`,
          { cityExact: cityFilter },
        );
      }

      if (potentialPercentage > 0) {
        qb.andWhere(
          'lead.potentialPercentage = :potentialPercentage',
          { potentialPercentage },
        );
      }

      if (requestedCount > 0) {
        qb.take(requestedCount);
      }

      const leads = await qb.getMany();

      if (!leads.length) {
        throw new NotFoundException(
          'No leads available to transfer',
        );
      }

      const result =
        await this.assignExistingLeadBatch(
          manager,
          leads.map((lead) => lead.id),
          toUserId,
          fromUserId,
          user,
          'Owner initiated Lead Manager transfer',
        );

      return {
        message:
          'Transferred ' +
          result.assignedCount +
          ' leads successfully',
        transferredCount: result.assignedCount,
        transferredFollowupCount:
          result.transferredFollowupCount,
        operationKey: result.operationKey,
      };
    },
  );
}

private applyLeadListSorting(
  query: SelectQueryBuilder<Lead>,
  filters: any,
): SelectQueryBuilder<Lead> {
  const ratingSort = String(
    filters?.ratingSort || '',
  )
    .trim()
    .toUpperCase();

  if (
    ratingSort === 'ASC' ||
    ratingSort === 'DESC'
  ) {
    query
      .orderBy(
        'lead.leadRating',
        ratingSort,
        'NULLS LAST',
      )
      .addOrderBy(
        'lead.createdAt',
        'DESC',
      );
  } else {
    query.orderBy(
      'lead.createdAt',
      'DESC',
    );
  }

  query.addOrderBy('lead.id', 'DESC');

  return query;
}

private requiresLeadCategoryAccess(
  user: any,
): boolean {
  return (
    !this.isOwner(user) &&
    this.isLeadManager(user)
  );
}

private applyLeadManagerCategoryVisibility(
  query: SelectQueryBuilder<Lead>,
  user: any,
): void {
  const currentUserId =
    this.getCurrentUserId(user);

  query.andWhere(
    `(
      lead.assignedTo = :categoryVisibilityUserId
      OR lead.createdBy = :categoryVisibilityUserId
    )`,
    {
      categoryVisibilityUserId: currentUserId,
    },
  );

  query.andWhere(
    `EXISTS (
      SELECT 1
      FROM lead_category_manager lcm
      INNER JOIN lead_category lc
        ON lc.id = lcm."categoryId"
      WHERE lcm."categoryId" = lead."categoryId"
        AND lcm."userId" = :categoryVisibilityUserId
        AND lcm."isActive" = TRUE
        AND lc."isActive" = TRUE
    )`,
    {
      categoryVisibilityUserId: currentUserId,
    },
  );
}

private async assertLeadManagerCategoryAccess(
  lead: Lead,
  user: any,
): Promise<void> {
  if (!this.requiresLeadCategoryAccess(user)) {
    return;
  }

  const currentUserId =
    this.getCurrentUserId(user);

  if (
    lead.assignedTo !== currentUserId &&
    lead.createdBy !== currentUserId
  ) {
    throw new ForbiddenException(
      'You can only access your assigned or created leads',
    );
  }

  if (!lead.categoryId) {
    throw new ForbiddenException(
      'This lead does not have an accessible category',
    );
  }

  const mapping = await this.dataSource
    .getRepository(LeadCategoryManager)
    .createQueryBuilder('mapping')
    .innerJoin(
      LeadCategory,
      'category',
      'category.id = mapping.categoryId',
    )
    .where(
      'mapping.categoryId = :categoryId',
      { categoryId: lead.categoryId },
    )
    .andWhere(
      'mapping.userId = :userId',
      { userId: currentUserId },
    )
    .andWhere('mapping.isActive = true')
    .andWhere('category.isActive = true')
    .getOne();

  if (!mapping) {
    throw new ForbiddenException(
      'You do not have access to this lead category',
    );
  }
}

private applyLeadRecordVisibility(
  query: SelectQueryBuilder<Lead>,
  user: any,
): void {
  // OWNER retains unrestricted record visibility.
  if (this.isOwner(user)) {
    return;
  }

  if (this.requiresLeadCategoryAccess(user)) {
    this.applyLeadManagerCategoryVisibility(
      query,
      user,
    );
    return;
  }



  const currentUserId =
  this.getCurrentUserId(user);

if (this.isSolarStore(user)) {
  query.andWhere(
    `"lead"."solarStoreId" IN (
      SELECT "solarStore"."id"
      FROM "solar_store" "solarStore"
      WHERE "solarStore"."linkedUserId" = :visibilityUserId
        AND "solarStore"."status" = :visibilityActiveStoreStatus
        AND "solarStore"."isHidden" = false
    )`,
    {
      visibilityUserId: currentUserId,
      visibilityActiveStoreStatus: SolarStoreStatus.ACTIVE,
    },
  );
} else if (this.isTelecaller(user)) {
    query.andWhere(
      `(
        lead.originTelecallerId = :visibilityUserId
        OR lead.createdBy = :visibilityUserId
        OR lead.assignedTo = :visibilityUserId
      )`,
      { visibilityUserId: currentUserId },
    );
  } else if (this.isLeadExecutive(user)) {
    query.andWhere(
      `(
        lead.assignedTo = :visibilityAssignedTo
        OR lead.assignedTo IS NULL
      )`,
      {
        visibilityAssignedTo: currentUserId,
      },
    );
  } else if (
    this.isMeetingManager(user) ||
    this.isProjectExecutive(user)
  ) {
    query.andWhere(
      `(
        lead.assignedTo = :visibilityUserId
        OR lead.createdBy = :visibilityUserId
      )`,
      { visibilityUserId: currentUserId },
    );
  } else if (this.isProjectManager(user)) {
    query.andWhere(
      'lead.status IN (:...visibilityPipelineStatuses)',
      {
        visibilityPipelineStatuses:
          this.getProjectPipelineStatuses(),
      },
    );
  } else if (this.isLeadManager(user)) {
    query.andWhere(
      `(
        lead.assignedTo = :visibilityUserId
        OR lead.createdBy = :visibilityUserId
      )`,
      { visibilityUserId: currentUserId },
    );
  } else if (
  this.isTelecallingAssistant(user)
) {
  query.andWhere(
    'lead.createdBy = :visibilityUserId',
    { visibilityUserId: currentUserId },
  );
} else if (
  !this.isOwner(user) &&
  !this.isMarketingHead(user) &&
  !this.isTelecallingManager(user)
) {
  // Other authenticated roles can see only
  // leads they personally created.
  query.andWhere(
    'lead.createdBy = :visibilityUserId',
    { visibilityUserId: currentUserId },
  );
}
}

private buildLeadListQuery(
  filters: any,
  user: any,
): SelectQueryBuilder<Lead> {
  const query =
    this.leadRepository.createQueryBuilder('lead');

  query.andWhere(
    'COALESCE(lead.isArchived, false) = false',
  );

  const requestedFollowUpFilter = String(
  filters?.followUpFilter ||
    (this.isSolarStore(user) ? 'ALL' : 'WITHOUT'),
)
  .trim()
  .toUpperCase();

  const allowedFollowUpFilters = [
    'WITHOUT',
    'WITH',
    'ALL',
  ];

  /*
   * Only OWNER can inspect leads that already have
   * follow-ups or combine both groups.
   *
   * Every other role always keeps the existing
   * WITHOUT-follow-up behaviour.
   */
  const followUpFilter =
  (this.isOwner(user) || this.isSolarStore(user)) &&
  allowedFollowUpFilters.includes(
    requestedFollowUpFilter,
  )
    ? requestedFollowUpFilter
    : 'WITHOUT';

  if (followUpFilter !== 'ALL') {
    query.andWhere((qb) => {
      const followUpExistsSubQuery = qb
        .subQuery()
        .select('1')
        .from(FollowUp, 'existingFollowUp')
        .where(
          'existingFollowUp.leadId = lead.id',
        )
        .getQuery();

      if (followUpFilter === 'WITH') {
        return `EXISTS ${followUpExistsSubQuery}`;
      }

      return `NOT EXISTS ${followUpExistsSubQuery}`;
    });
  }

  this.applyLeadRecordVisibility(query, user);

  if (
    filters?.categoryId !== undefined &&
    filters?.categoryId !== null &&
    filters?.categoryId !== ''
  ) {
    const categoryId = Number(filters.categoryId);

    if (
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0 ||
      categoryId > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid lead category filter',
      );
    }

    query.andWhere(
      'lead.categoryId = :filterCategoryId',
      { filterCategoryId: categoryId },
    );
  }

  if (filters?.assignedTo) {
    query.andWhere(
      'lead.assignedTo = :filterAssignedTo',
      {
        filterAssignedTo: Number(
          filters.assignedTo,
        ),
      },
    );
  }

  if (filters?.status) {
    query.andWhere(
      'lead.status = :status',
      {
        status: filters.status,
      },
    );
  }

  if (filters?.phone) {
    query.andWhere(
      'lead.phone ILIKE :phone',
      {
        phone: `%${String(
          filters.phone,
        ).trim()}%`,
      },
    );
  }

  if (filters?.city) {
    query.andWhere(
      `(
        lead.city ILIKE :city
        OR lead.zone ILIKE :city
        OR lead.address ILIKE :city
      )`,
      {
        city: `%${String(
          filters.city,
        ).trim()}%`,
      },
    );
  }

  if (filters?.zone) {
    query.andWhere(
      'lead.zone ILIKE :zone',
      {
        zone: `%${String(
          filters.zone,
        ).trim()}%`,
      },
    );
  }

  if (filters?.region) {
    query.andWhere(
      'lead.region ILIKE :region',
      {
        region: `%${String(
          filters.region,
        ).trim()}%`,
      },
    );
  }

  if (filters?.potentialPercentage) {
    query.andWhere(
      `lead.potentialPercentage =
        :potentialPercentage`,
      {
        potentialPercentage: Number(
          filters.potentialPercentage,
        ),
      },
    );
  }

    // Lead rating filters
  const ratingFrom = this.normalizeLeadRating(
    filters?.ratingFrom,
  );

  const ratingTo = this.normalizeLeadRating(
    filters?.ratingTo,
  );

  const ratingStatus = String(
    filters?.ratingStatus || 'ALL',
  )
    .trim()
    .toUpperCase();

  if (
    ratingFrom !== null &&
    ratingTo !== null &&
    ratingFrom > ratingTo
  ) {
    throw new BadRequestException(
      'Rating From cannot be greater than Rating To',
    );
  }

  if (ratingStatus === 'UNRATED') {
    query.andWhere(
      'lead.leadRating IS NULL',
    );
  } else {
    if (ratingStatus === 'RATED') {
      query.andWhere(
        'lead.leadRating IS NOT NULL',
      );
    }

    if (ratingFrom !== null) {
      query.andWhere(
        'lead.leadRating >= :ratingFrom',
        { ratingFrom },
      );
    }

    if (ratingTo !== null) {
      query.andWhere(
        'lead.leadRating <= :ratingTo',
        { ratingTo },
      );
    }
  }

  if (
    filters?.contactedStatus ===
    'NEVER_CONTACTED'
  ) {
    query.andWhere((qb) => {
      const subQuery = qb
        .subQuery()
        .select('1')
        .from(CallLog, 'call')
        .where('call.leadId = lead.id')
        .getQuery();

      return `NOT EXISTS ${subQuery}`;
    });
  }

  if (
    filters?.contactedStatus === 'CONTACTED'
  ) {
    query.andWhere((qb) => {
      const subQuery = qb
        .subQuery()
        .select('1')
        .from(CallLog, 'call')
        .where('call.leadId = lead.id')
        .getQuery();

      return `EXISTS ${subQuery}`;
    });
  }

  if (filters?.search) {
    query.andWhere(
      `(
        lead.name ILIKE :search
        OR lead.phone ILIKE :search
        OR lead.email ILIKE :search
        OR lead.city ILIKE :search
        OR lead.zone ILIKE :search
        OR lead.address ILIKE :search
      )`,
      {
        search: `%${String(
          filters.search,
        ).trim()}%`,
      },
    );
  }

  const solarMitraOnly =
  String(
    filters?.solarMitraOnly || '',
  )
    .trim()
    .toLowerCase() === 'true';

const solarMitraId = Number(
  filters?.solarMitraId || 0,
);

if (solarMitraOnly) {
  query.andWhere(
    `lead.source = :solarMitraSource`,
    {
      solarMitraSource: 'SOLAR_MITRA',
    },
  );

  query.andWhere((qb) => {
    const subQuery = qb
      .subQuery()
      .select('1')
      .from(
        'solar_mitra_referral',
        'solarMitraReferral',
      )
      .where(
  `"solarMitraReferral"."linkedLeadId" = lead.id`,
);

    if (
      Number.isInteger(solarMitraId) &&
      solarMitraId > 0
    ) {
      subQuery.andWhere(
  `"solarMitraReferral"."solarMitraId" = :solarMitraId`,
);
    }

    return `EXISTS ${subQuery.getQuery()}`;
  });

  if (
    Number.isInteger(solarMitraId) &&
    solarMitraId > 0
  ) {
    query.setParameter(
      'solarMitraId',
      solarMitraId,
    );
  }
}

  return query;
}

async getSolarMitraOptions() {
  const rows =
    await this.leadRepository.manager.query(
      `
      SELECT
        sm.id,
        sm.name,
        sm."businessName",
        sm."primaryPhone"
      FROM solar_mitra sm
      WHERE
        COALESCE(sm."isHidden", false) = false
        AND sm.status = 'ACTIVE'
      ORDER BY
        LOWER(sm.name) ASC,
        sm.id ASC
      `,
    );

  return rows.map((row: any) => ({
    id: Number(row.id),
    name: row.name,
    businessName:
      row.businessName || null,
    primaryPhone:
      row.primaryPhone || null,
  }));
}


  async getAssignableCategoryManagers(
    categoryId: number,
    manager: EntityManager = this.dataSource.manager,
  ) {
    if (
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0 ||
      categoryId > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid lead category',
      );
    }

    const category = await manager
      .getRepository(LeadCategory)
      .findOne({
        where: {
          id: categoryId,
          isActive: true,
        },
      });

    if (!category) {
      throw new BadRequestException(
        'Lead category is unavailable',
      );
    }

    const mappings = await manager
      .getRepository(LeadCategoryManager)
      .find({
        where: {
          categoryId,
          isActive: true,
        },
        order: {
          priority: 'ASC',
          id: 'ASC',
        },
      });

    if (!mappings.length) {
      return [];
    }

    const users = await manager
      .getRepository(User)
      .find({
        where: {
          id: In(
            mappings.map((mapping) => mapping.userId),
          ),
          isHidden: false,
        },
      });

    const eligibleUsers = new Map(
      users
        .filter(
          (user) =>
            user.roles?.includes(
              UserRole.LEAD_MANAGER,
            ),
        )
        .map((user) => [user.id, user]),
    );

    return mappings.flatMap((mapping) => {
      const user = eligibleUsers.get(mapping.userId);

      return user
        ? [{
            id: user.id,
            name: user.name,
            servingCity: user.servingCity,
          }]
        : [];
    });
  }

  async getCategoryTabs(user: any) {
    const currentUserId =
      this.getCurrentUserId(user);

    const categoryRepo =
      this.dataSource.getRepository(LeadCategory);

    const mappingRepo =
      this.dataSource.getRepository(LeadCategoryManager);

    const categories = await categoryRepo.find({
      order: {
        displayOrder: 'ASC',
        id: 'ASC',
      },
    });

    const countQuery = this.buildLeadListQuery(
      {},
      user,
    );

    const countRows = await countQuery
      .select('lead.categoryId', 'categoryId')
      .addSelect('COUNT(DISTINCT lead.id)', 'total')
      .groupBy('lead.categoryId')
      .orderBy()
      .getRawMany();

    const countMap = new Map<number, number>();

    let totalAccessibleLeads = 0;
    let withoutCategoryCount = 0;

    for (const row of countRows) {
      const total = Number(row.total || 0);

      totalAccessibleLeads += total;

      if (row.categoryId === null ||
          row.categoryId === undefined) {
        withoutCategoryCount += total;
        continue;
      }

      countMap.set(
        Number(row.categoryId),
        total,
      );
    }

    const mappings = this.isLeadManager(user)
      ? await mappingRepo.find({
          where: {
            userId: currentUserId,
            isActive: true,
          },
        })
      : [];

    const mappedCategoryIds = new Set(
      mappings.map(
        (mapping) => mapping.categoryId,
      ),
    );

    const isOwner = this.isOwner(user);

    const tabs = categories
      .filter((category) => {
        const accessibleCount =
          countMap.get(category.id) || 0;

        if (isOwner) {
          return (
            category.isActive ||
            accessibleCount > 0
          );
        }

        if (this.requiresLeadCategoryAccess(user)) {
          return (
            category.isActive &&
            mappedCategoryIds.has(category.id)
          );
        }

        if (accessibleCount > 0) {
          return true;
        }

        return (
          category.isActive &&
          mappedCategoryIds.has(category.id)
        );
      })
      .map((category) => ({
        id: category.id,
        code: category.code,
        name: category.name,
        displayOrder: category.displayOrder,
        isActive: category.isActive,
        totalLeads:
          countMap.get(category.id) || 0,
        isConfiguredManager:
          mappedCategoryIds.has(category.id),
        allowManualCreation:
          category.isActive &&
          category.allowManualCreation,
        allowManualImport:
          isOwner &&
          category.isActive &&
          category.allowManualImport,
      }));

    return {
      totalAccessibleLeads,
      withoutCategoryCount,
      categories: tabs,
    };
  }

  async findAll(filters: any, user: any) {
  const page = Math.max(
    Number(filters?.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(filters?.limit || 50),
      1,
    ),
    200,
  );

  const skip = (page - 1) * limit;

  const query = this.buildLeadListQuery(
    filters,
    user,
  );

    const [data, total] = await this
    .applyLeadListSorting(query, filters)
    .skip(skip)
    .take(limit)
    .getManyAndCount();

const solarMitraLeadIds = data
  .filter(
    (lead) =>
      String(lead.source || '')
        .trim()
        .toUpperCase() ===
      'SOLAR_MITRA',
  )
  .map((lead) => Number(lead.id))
  .filter(
    (id) =>
      Number.isInteger(id) &&
      id > 0,
  );

const solarMitraByLeadId =
  new Map<number, any>();

if (solarMitraLeadIds.length) {
  const referralRows =
    await this.leadRepository.manager.query(
      `
      SELECT
        smr."linkedLeadId" AS "leadId",
        smr."solarMitraId" AS "solarMitraId",
        smr."solarMitraName" AS "solarMitraName",
       smr."solarMitraBusinessName" AS "solarMitraBusinessName",
smr."solarMitraPhone" AS "solarMitraPhone",
sm."createdByName" AS "solarMitraCreatorName"
FROM solar_mitra_referral smr
LEFT JOIN solar_mitra sm
  ON sm.id = smr."solarMitraId"
      WHERE
        smr."linkedLeadId" = ANY($1::int[])
        AND COALESCE(
          smr."isHidden",
          false
        ) = false
      ORDER BY
        smr."createdAt" DESC,
        smr.id DESC
      `,
      [solarMitraLeadIds],
    );

  for (const row of referralRows) {
    const leadId = Number(row.leadId);

    if (
      !solarMitraByLeadId.has(leadId)
    ) {
      solarMitraByLeadId.set(
        leadId,
        {
          solarMitraId:
            Number(row.solarMitraId),
          solarMitraName:
            row.solarMitraName || null,
          solarMitraBusinessName:
            row.solarMitraBusinessName ||
            null,
          solarMitraPhone:
  row.solarMitraPhone || null,
solarMitraCreatorName:
  row.solarMitraCreatorName || null,
        },
      );
    }
  }
}

const enrichedData = data.map(
  (lead) => {
    const attribution =
      solarMitraByLeadId.get(
        Number(lead.id),
      );

    if (!attribution) {
      return lead;
    }

    return {
      ...lead,
      ...attribution,
    };
  },
);

return {
  data: enrichedData,
  total,
  page,
  limit,
  totalPages:
    Math.ceil(total / limit) || 1,
};
}

  async findOne(id: number, user: any) {
    return this.getAccessibleLead(id, user);
  }

  async getLeadHistory(id: number, user: any) {
    const lead = await this.getAccessibleLead(id, user);

       const assignedLeadManager = lead.assignedTo
  ? await this.userRepository.findOne({
      where: {
        id: Number(lead.assignedTo),
      },
    })
  : null;

    const leadRatedByUser = lead.leadRatedBy
      ? Number(lead.leadRatedBy) === Number(lead.assignedTo)
        ? assignedLeadManager
        : await this.userRepository.findOne({
            where: {
              id: Number(lead.leadRatedBy),
            },
          })
      : null;

    const [callLogs, followUps, notes] = await Promise.all([
  this.callLogRepository.find({
    where: { leadId: id },
    order: { createdAt: 'DESC' },
    take: 50,
  }),
  this.followUpRepository.find({
    where: { leadId: id },
    order: { createdAt: 'DESC' },
    take: 50,
  }),
  this.leadNoteRepository.find({
    where: { leadId: id },
    order: { createdAt: 'DESC' },
    take: 50,
  }),
]);

    const timeline: Array<{
      type: 'LEAD_CREATED' | 'CALL_LOG' | 'FOLLOWUP' | 'NOTE';
      timestamp: Date;
      title: string;
      description: string;
      meta?: Record<string, any>;
      noteId?: number;
    }> = [];

    timeline.push({
      type: 'LEAD_CREATED',
      timestamp: lead.createdAt,
      title: 'Lead Created',
      description: `Lead created by ${lead.createdByName || 'Unknown User'}`,
      meta: {
        createdBy: lead.createdByName || '-',
leadOwner:
  assignedLeadManager?.name ||
  assignedLeadManager?.email ||
  '-',
        currentStatus: lead.status,
        potentialPercentage: lead.potentialPercentage || 15,
        currentRemarks: lead.remarks || '',
      },
    });

    for (const call of callLogs) {
      timeline.push({
        type: 'CALL_LOG',
        timestamp: call.createdAt,
        title: `Call ${call.callStatus || ''}`.trim(),
        description: call.callNotes || 'Call log recorded',
        meta: {
          telecallerId: call.telecallerId,
          reviewStatus: call.reviewStatus,
          nextFollowUpDate: call.nextFollowUpDate || null,
        },
      });
    }

    for (const followUp of followUps) {
      timeline.push({
        type: 'FOLLOWUP',
        timestamp: followUp.createdAt,
        title: `Follow-up ${followUp.status || ''}`.trim(),
        description:
          followUp.note || followUp.remarks || 'Follow-up activity recorded',
        meta: {
          followUpType: followUp.followUpType,
          followUpDate: followUp.followUpDate,
          assignedTo: followUp.assignedTo,
        },
      });
    }

    for (const note of notes) {
      timeline.push({
        type: 'NOTE',
        timestamp: note.updatedAt || note.createdAt,
        title: `Note by ${note.createdByName || 'Unknown User'}`,
        description: note.note,
        noteId: note.id,
        meta: {
          createdBy: note.createdByName || '-',
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        },
      });
    }

    timeline.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return {
      lead: {
        id: lead.id,
        name: lead.name,
        phone: lead.phone,
        city: lead.city,
        zone: lead.zone,
                status: lead.status,
        potentialPercentage: lead.potentialPercentage || 15,

        leadRating: lead.leadRating ?? null,
        leadRatedBy: lead.leadRatedBy ?? null,
        leadRatedAt: lead.leadRatedAt ?? null,
        leadRatedByName:
          leadRatedByUser?.name ||
          leadRatedByUser?.email ||
          (lead.leadRatedBy
            ? `User ID: ${lead.leadRatedBy}`
            : null),

        createdByName: lead.createdByName || '-',

leadOwnerName:
  assignedLeadManager?.name ||
  assignedLeadManager?.email ||
  '-',
        assignedTo: lead.assignedTo,
        remarks: lead.remarks || '',
        createdAt: lead.createdAt,
        updatedAt: lead.updatedAt,
      },
      timeline,
    };
  }

    async addLeadNote(id: number, note: string, user: any) {
    const lead = await this.getAccessibleLead(id, user);

    if (!this.canModifyLeadAsOperationalUser(user)) {
      throw new ForbiddenException(
        'You can track this lead, but cannot add notes',
      );
    }

    if (!note || !String(note).trim()) {
      throw new BadRequestException('Note is required');
    }

    const item = this.leadNoteRepository.create({
      leadId: lead.id,
      note: String(note).trim(),
      createdBy: this.getCurrentUserId(user),
      createdByName: this.getCurrentUserName(user),
    });

    return this.leadNoteRepository.save(item);
  }

    async updateLeadNote(
    id: number,
    noteId: number,
    note: string,
    user: any,
  ) {
    await this.getAccessibleLead(id, user);

    if (!this.canModifyLeadAsOperationalUser(user)) {
      throw new ForbiddenException(
        'You can track this lead, but cannot edit notes',
      );
    }

    if (!note || !String(note).trim()) {
      throw new BadRequestException('Note is required');
    }

    const existingNote = await this.leadNoteRepository.findOne({
      where: { id: noteId, leadId: id },
    });

    if (!existingNote) {
      throw new NotFoundException('Lead note not found');
    }

    existingNote.note = String(note).trim();
    return this.leadNoteRepository.save(existingNote);
  }

    async findByAssignedUser(userId: number, user: any) {
    const currentUserId = this.getCurrentUserId(user);

    if (
      this.isProjectManager(user) &&
      !this.isOwner(user) &&
      !this.isLeadManager(user)
    ) {
      throw new ForbiddenException(
        'Project manager cannot access assigned lead buckets directly',
      );
    }

    if (
      !this.isOwner(user) &&
      !this.isLeadManager(user) &&
      !this.isTelecallingManager(user) &&
      !this.isTelecaller(user) &&
      !this.isLeadExecutive(user) &&
      !this.isMeetingManager(user) &&
      !this.isProjectExecutive(user)
    ) {
      throw new ForbiddenException(
        'You can track your created leads through the Leads page',
      );
    }

    if (
      !this.isOwner(user) &&
      !this.isLeadManager(user) &&
      !this.isTelecallingManager(user) &&
      currentUserId !== userId
    ) {
      throw new ForbiddenException(
        'You can only access your assigned leads',
      );
    }

    if (
      this.requiresLeadCategoryAccess(user) &&
      currentUserId !== userId
    ) {
      throw new ForbiddenException(
        'You can only access your own assigned lead bucket',
      );
    }

    const query =
      this.leadRepository.createQueryBuilder('lead');

    query.where(
      'lead.assignedTo = :bucketUserId',
      { bucketUserId: userId },
    );

    this.applyLeadRecordVisibility(
      query,
      user,
    );

    return query
      .orderBy('lead.createdAt', 'DESC')
      .getMany();
  }


private async lockAccessibleLeadForMutation(
  manager: EntityManager,
  id: number,
  user: any,
): Promise<Lead> {
  const lead = await manager
    .getRepository(Lead)
    .findOne({
      where: { id },
      lock: {
        mode: 'pessimistic_write',
      },
    });

  if (!lead) {
    throw new NotFoundException('Lead not found');
  }

  if (lead.categoryId) {
    await manager
      .getRepository(LeadCategory)
      .findOne({
        where: {
          id: lead.categoryId,
        },
        lock: {
          mode: 'pessimistic_read',
        },
      });
  }

  await this.getAccessibleLead(
    id,
    user,
    manager,
  );

  return lead;
}

private async claimUnassignedLead(
  manager: EntityManager,
  lead: Lead,
  user: any,
) {
  if (lead.assignedTo != null) {
    return;
  }

  const result =
    await this.leadAssignmentService.assignLead(
      manager,
      lead.id,
      this.getCurrentUserId(user),
      {
        assignmentType:
          LeadAssignmentType.SELF_ASSIGNMENT,
        actor: user,
        expectedFromUserId: null,
        transferPendingFollowups: false,
        requireLeadManager: false,
        remarks:
          'Lead claimed through an existing operational workflow',
      },
    );

  lead.assignedTo = result.lead.assignedTo;
}

async update(id: number, data: Partial<Lead>, user: any) {
    return this.dataSource.transaction(async (manager) => {
    const lead = await this.lockAccessibleLeadForMutation(
      manager,
      id,
      user,
    );

    const canManageLead =
  this.isOwner(user) ||
  this.isLeadManager(user) ||
  this.isMarketingHead(user) ||
  this.isTelecallingManager(user) ||
  this.isTelecaller(user) ||
  this.isLeadExecutive(user) ||
  this.isMeetingManager(user) ||
  this.isProjectExecutive(user) ||
  this.isProjectManager(user) ||
  this.isTelecallingAssistant(user) ||
  this.isSolarStore(user);

if (!canManageLead) {
  throw new ForbiddenException(
    'You can track this lead, but you cannot edit it',
  );
}

// Protect record identity and historical attribution.
delete data.id;
delete data.createdAt;
delete data.updatedAt;
delete data.createdBy;
delete data.createdByName;

delete data.originTelecallerId;
delete data.originTelecallerName;

delete data.telecallerId;
delete data.telecallerName;
delete data.telecallerRole;

delete data.telecallingAssistantId;
delete data.telecallingAssistantName;
delete data.telecallingAssistantRole;

// Ownership changes must use dedicated assignment workflows.
delete data.assignedTo;

// Prevent relation updates through the general endpoint.
delete data.callLogs;
delete data.followUps;

// Lead acquisition attribution is protected.
delete data.categoryId;
delete data.source;

// Lead Manager attribution must be controlled
// by dedicated assignment workflows.
delete data.leadManagerId;
delete data.leadManagerName;
delete data.leadManagerRole;

// Solar Store attribution is permanent.
// It cannot be changed through a normal lead update.
delete data.solarStoreId;
delete data.solarStoreName;

// Rating metadata must only be generated by the backend.
delete data.leadRatedBy;
delete data.leadRatedAt;

const requestedLeadRating =
  data.leadRating !== undefined
    ? this.normalizeLeadRating(data.leadRating)
    : undefined;

// Handle rating separately from general lead updates.
delete data.leadRating;

const isRatingOnlyUpdate =
  requestedLeadRating !== undefined &&
  Object.keys(data).length === 0;

const currentUserId = this.getCurrentUserId(user);
const currentUserName = this.getCurrentUserName(user);

    if (data.potentialPercentage !== undefined) {
      data.potentialPercentage = this.normalizePotentialPercentage(
        data.potentialPercentage,
      );
    }

    if (this.isTelecaller(user) || this.isLeadExecutive(user)) {
      if (
        lead.assignedTo !== null &&
        lead.assignedTo !== undefined &&
        lead.assignedTo !== currentUserId
      ) {
        throw new ForbiddenException(
          'You can only update your available or assigned leads',
        );
      }

      if (data.assignedTo !== undefined) {
        delete data.assignedTo;
      }

            if (!lead.assignedTo && !isRatingOnlyUpdate) {
        await this.claimUnassignedLead(
          manager,
          lead,
          user,
        );
      }
    }

    // Rating-only updates must not affect other lead operations.
    if (isRatingOnlyUpdate) {
      if (requestedLeadRating === lead.leadRating) {
        return lead;
      }

      const ratingUpdatedAt = new Date();

      await manager.getRepository(Lead).update(id, {
        leadRating: requestedLeadRating,
        leadRatedBy: currentUserId,
        leadRatedAt: ratingUpdatedAt,
      });

      return {
        ...lead,
        leadRating: requestedLeadRating,
        leadRatedBy: currentUserId,
        leadRatedAt: ratingUpdatedAt,
      };
    }

    if (this.isMeetingManager(user) || this.isProjectExecutive(user)) {
      if (data.assignedTo !== undefined) {
        delete data.assignedTo;
      }
    }

    if (this.isProjectManager(user)) {
      const allowedFields: Partial<Lead> = {
        status: data.status,
        remarks: data.remarks,
        nextFollowUpDate: data.nextFollowUpDate,
        potentialPercentage: data.potentialPercentage,
      };

      Object.assign(lead, allowedFields);
    } else {
      Object.assign(lead, data);
    }

        if (
      requestedLeadRating !== undefined &&
      requestedLeadRating !== lead.leadRating
    ) {
      lead.leadRating = requestedLeadRating;
      lead.leadRatedBy = currentUserId;
      lead.leadRatedAt = new Date();
    }

    if (lead.status === LeadStatus.NOT_INTERESTED) {
      lead.isArchived = true;
    }

    const updatedLead = await manager.getRepository(Lead).save(lead);

        if (data.nextFollowUpDate && updatedLead.assignedTo) {
      const followUp = manager.getRepository(FollowUp).create({
        leadId: updatedLead.id,
        assignedTo: updatedLead.assignedTo,
        createdBy: currentUserId,
        createdByName: currentUserName,
        sourceModule: 'LEAD',
        sourceStage: 'LEAD_UPDATE',
        followUpType: FollowUpType.GENERAL,
        note: updatedLead.remarks || 'Follow-up created from lead update',
        followUpDate: data.nextFollowUpDate,
        status: FollowUpStatus.PENDING,
      });

      await manager.getRepository(FollowUp).save(followUp);
    }

    return updatedLead;
    });
  }

  async assignLead(
  id: number,
  assignedTo: number,
  user?: any,
) {
  if (!user) {
    throw new ForbiddenException(
      'Authenticated user is required for lead assignment',
    );
  }

  if (
    !this.isOwner(user) &&
    !this.isLeadManager(user) &&
    !this.isSolarStore(user)
  ) {
    throw new ForbiddenException(
      'You do not have permission to assign leads',
    );
  }

  const accessibleLead =
    await this.getAccessibleLead(id, user);

  const targetUserId = Number(assignedTo);

  if (
    !Number.isSafeInteger(targetUserId) ||
    targetUserId <= 0 ||
    targetUserId > 2147483647
  ) {
    throw new BadRequestException(
      'A valid assigned user is required',
    );
  }

  const operationKey = randomUUID();

  return this.dataSource.transaction(
    async (manager) => {

      const leadRepository =
        manager.getRepository(Lead);

      const lockedLead =
        await leadRepository.findOne({
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!lockedLead) {
        throw new NotFoundException(
          'Lead not found',
        );
      }

      if (
        (lockedLead.assignedTo ?? null) !==
          (accessibleLead.assignedTo ?? null) ||
        lockedLead.categoryId !==
          accessibleLead.categoryId ||
        lockedLead.createdBy !==
          accessibleLead.createdBy ||
        lockedLead.solarStoreId !==
          accessibleLead.solarStoreId
      ) {
        throw new BadRequestException(
          'Lead ownership or access changed. Refresh and try again.',
        );
      }

      // Revalidate acting manager access inside
      // the assignment transaction.
      if (this.requiresLeadCategoryAccess(user)) {

        const actorId =
          this.getCurrentUserId(user);

        if (
          lockedLead.assignedTo !== actorId &&
          lockedLead.createdBy !== actorId
        ) {
          throw new ForbiddenException(
            'You can only assign your accessible leads',
          );
        }

        await this.leadAssignmentService
          .getEligibleTarget(
            manager,
            actorId,
            lockedLead.categoryId ?? null,
            true,
          );
      }

      if (
        !this.isOwner(user) &&
        this.isSolarStore(user)
      ) {
        if (!lockedLead.solarStoreId) {
          throw new ForbiddenException(
            'You cannot assign leads belonging to another Solar Store',
          );
        }

        const store = await manager
          .getRepository(SolarStore)
          .findOne({
            where: {
              id: lockedLead.solarStoreId,
              linkedUserId:
                this.getCurrentUserId(user),
              status: SolarStoreStatus.ACTIVE,
              isHidden: false,
            },
          });

        if (!store) {
          throw new ForbiddenException(
            'You cannot assign leads belonging to another Solar Store',
          );
        }
      }

      const result =
        await this.leadAssignmentService.assignLead(
          manager,
          id,
          targetUserId,
          {
            assignmentType:
              LeadAssignmentType.MANUAL,

            actor: user,
            operationKey,

            expectedFromUserId:
              lockedLead.assignedTo ?? null,

            transferPendingFollowups: true,
          },
        );

      const lead = result.lead;

      // Preserve existing Solar Store assignment
      // functionality for Owner.
      if (
        this.isOwner(user) &&
        !lead.solarStoreId
      ) {
        const targetStore = await manager
          .getRepository(SolarStore)
          .findOne({
            where: {
              linkedUserId: targetUserId,
              status: SolarStoreStatus.ACTIVE,
              isHidden: false,
            },
          });

        if (targetStore) {
          await leadRepository.update(
            lead.id,
            {
              solarStoreId: targetStore.id,
              solarStoreName: targetStore.name,
            },
          );

          lead.solarStoreId = targetStore.id;
          lead.solarStoreName = targetStore.name;
        }
      }

      return leadRepository.findOneByOrFail({
        id: lead.id,
      });
    },
  );
}

  async assignBulk(
  body: {
    leadIds: number[];
    assignedTo: number;
  },
  user?: any,
) {
  if (!user || !this.isOwner(user)) {
    throw new ForbiddenException(
      'Only OWNER can perform bulk lead assignment',
    );
  }

  if (
    !Array.isArray(body?.leadIds) ||
    !body.leadIds.length
  ) {
    throw new BadRequestException(
      'No leads selected for bulk assignment',
    );
  }

  const leadIds = Array.from(
    new Set(body.leadIds.map(Number)),
  ).sort((a, b) => a - b);

  if (
    leadIds.some(
      id =>
        !Number.isSafeInteger(id) ||
        id <= 0 ||
        id > 2147483647,
    )
  ) {
    throw new BadRequestException(
      'Invalid lead IDs selected',
    );
  }

  if (leadIds.length > 1000) {
    throw new BadRequestException(
      'Select a maximum of 1000 leads per bulk assignment',
    );
  }

  const assignedTo = Number(body.assignedTo);

  if (
    !Number.isSafeInteger(assignedTo) ||
    assignedTo <= 0 ||
    assignedTo > 2147483647
  ) {
    throw new BadRequestException(
      'A valid assigned user is required',
    );
  }

  const operationKey = randomUUID();

  return this.dataSource.transaction(
    async (manager) => {

      const leadRepository =
        manager.getRepository(Lead);

      // Lock selected leads in a consistent order.
      const leads = await leadRepository
        .createQueryBuilder('lead')
        .where('lead.id IN (:...leadIds)', {
          leadIds,
        })
        .orderBy('lead.id', 'ASC')
        .setLock('pessimistic_write')
        .getMany();

      if (leads.length !== leadIds.length) {
        throw new NotFoundException(
          'One or more selected leads no longer exist',
        );
      }

      // Validate each distinct category before
      // changing any lead ownership.
      const categoryIds = Array.from(
        new Set(
          leads.map(
            lead => lead.categoryId ?? null,
          ),
        ),
      ).sort(
        (a, b) => (a ?? 0) - (b ?? 0),
      );

      for (const categoryId of categoryIds) {
        await this.leadAssignmentService
          .getEligibleTarget(
            manager,
            assignedTo,
            categoryId,
          );
      }

      const targetStore = await manager
        .getRepository(SolarStore)
        .findOne({
          where: {
            linkedUserId: assignedTo,
            status: SolarStoreStatus.ACTIVE,
            isHidden: false,
          },
        });

      let changedCount = 0;
      let unchangedCount = 0;
      let transferredFollowupCount = 0;

      for (const lead of leads) {

        const result =
          await this.leadAssignmentService
            .assignLead(
              manager,
              lead.id,
              assignedTo,
              {
                assignmentType:
                  LeadAssignmentType.BULK,

                actor: user,
                operationKey,

                expectedFromUserId:
                  lead.assignedTo ?? null,

                transferPendingFollowups: true,
              },
            );

        if (result.changed) {
          changedCount++;
        } else {
          unchangedCount++;
        }

        transferredFollowupCount +=
          result.transferredFollowupCount;

        if (
          targetStore &&
          !result.lead.solarStoreId
        ) {
          await leadRepository.update(
            lead.id,
            {
              solarStoreId: targetStore.id,
              solarStoreName: targetStore.name,
            },
          );
        }
      }

      return {
        message:
          'Assigned ' + changedCount + ' leads successfully',

        count: changedCount,
        selectedCount: leadIds.length,
        changedCount,
        unchangedCount,
        transferredFollowupCount,
        operationKey,
      };
    },
  );
}

  async exportCsv(
  filters: any,
  user: any,
) {
  if (!this.isOwner(user)) {
    throw new ForbiddenException(
      'Only owner can export leads',
    );
  }

    const query = this
    .buildLeadListQuery(filters, user)
    .select([
      'lead.id',
      'lead.name',
      'lead.phone',
      'lead.city',
      'lead.leadRating',
    ]);

  const leads = await this
    .applyLeadListSorting(query, filters)
    .getMany();

  const escapeCsv = (value: any) => {
    if (
      value === null ||
      value === undefined
    ) {
      return '""';
    }

    const stringValue = String(value)
      .replace(/"/g, '""');

    return `"${stringValue}"`;
  };

    const headers = [
    'Name',
    'Phone Number',
    'City',
    'Lead Rating',
  ];

   const rows = leads.map((lead) =>
    [
      lead.name || '',
      lead.phone || '',
      lead.city || '',
      lead.leadRating ?? 'Not Rated',
    ]
      .map(escapeCsv)
      .join(','),
  );

  /*
   * UTF-8 BOM helps Excel correctly display
   * Hindi names and other non-English text.
   */
  return `\uFEFF${[
    headers.join(','),
    ...rows,
  ].join('\n')}`;
}

    private async parseLeadImportFile(
    file: any,
    directImport = false,
  ) {
    if (!file || !file.buffer) {
      throw new BadRequestException(
        'File is required',
      );
    }

  const fileName = String(file.originalname || '').toLowerCase();

  let rows: Record<string, any>[] = [];

  const normalizeHeader = (value: any) =>
    String(value || '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
      const normalizePhone = (phone: any) => {
  return String(phone || '')
    .replace(/\D/g, '')
    .slice(-10);
};

  if (directImport) {
    const XLSX = await import('xlsx');

    const workbook = fileName.endsWith('.csv')
      ? XLSX.read(
          file.buffer.toString('utf-8').replace(/^\\uFEFF/, ''),
          {
            type: 'string',
            raw: true,
            FS: ',',
          },
        )
      : XLSX.read(file.buffer, {
          type: 'buffer',
        });

    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];

      if (!sheet) continue;

      const rawRows = XLSX.utils.sheet_to_json(sheet, {
        defval: '',
        raw: true,
      }) as Record<string, any>[];

      for (const rawRow of rawRows) {
        const normalizedRow: Record<string, any> = {};

        for (const key of Object.keys(rawRow)) {
          normalizedRow[normalizeHeader(key)] = rawRow[key];
        }

        normalizedRow.__importSheetName =
          fileName.endsWith('.csv') ? 'CSV' : sheetName;

        normalizedRow.__importRowNumber =
          Number(rawRow.__rowNum__) + 1;

        rows.push(normalizedRow);
      }
    }
  } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
  const XLSX = await import('xlsx');

  const workbook = XLSX.read(file.buffer, { type: 'buffer' });

  if (!workbook.SheetNames.length) {
    throw new BadRequestException('Excel file has no sheets');
  }

  const allRows: Record<string, any>[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];

    if (!sheet) continue;

    const rawRows = XLSX.utils.sheet_to_json(sheet, {
      defval: '',
    }) as Record<string, any>[];

    const normalizedRows = rawRows.map((row) => {
      const normalizedRow: Record<string, any> = {};

      Object.keys(row).forEach((key) => {
        normalizedRow[normalizeHeader(key)] = row[key];
      });

      return normalizedRow;
    });

    allRows.push(...normalizedRows);
  }

  rows = allRows;
} else {
    const content = file.buffer.toString('utf-8').trim();

    if (!content) {
      throw new BadRequestException('CSV file is empty');
    }

    const lines = content
      .split(/\r?\n/)
      .map((line: string) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      throw new BadRequestException(
        'CSV must contain header row and at least one data row',
      );
    }

    const parseCsvLine = (line: string): string[] => {
      const values: string[] = [];
      let current = '';
      let insideQuotes = false;

      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        const nextChar = line[i + 1];

        if (char === '"') {
          if (insideQuotes && nextChar === '"') {
            current += '"';
            i++;
          } else {
            insideQuotes = !insideQuotes;
          }
        } else if (char === ',' && !insideQuotes) {
          values.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }

      values.push(current.trim());
      return values;
    };

    const headers = parseCsvLine(lines[0]).map((header) =>
      normalizeHeader(header.replace(/^"|"$/g, '')),
    );

    const normalizeValue = (value?: string) => {
      if (!value) return '';
      return value.replace(/^"|"$/g, '').trim();
    };

    for (let i = 1; i < lines.length; i++) {
      const rowValues = parseCsvLine(lines[i]);
      const row: Record<string, any> = {};

      headers.forEach((header, index) => {
        row[header] = normalizeValue(rowValues[index]);
      });

      rows.push(row);
    }
  }

  if (!rows.length) {
    throw new BadRequestException('File does not contain any valid rows');
  }

  const getValue = (row: Record<string, any>, keys: string[]) => {
    for (const key of keys) {
      const normalizedKey = normalizeHeader(key);
      const value = row[normalizedKey];

      if (value !== undefined && value !== null && String(value).trim()) {
        return String(value).trim();
      }
    }

    return '';
  };

  const normalizePotential = (value: string): LeadStoragePotential => {
    const normalized = String(value || '').trim().toUpperCase();

    if (normalized === 'HIGH') return LeadStoragePotential.HIGH;
    if (normalized === 'MEDIUM') return LeadStoragePotential.MEDIUM;
    return LeadStoragePotential.LOW;
  };

  const parsedRows = rows.map((row) => {
    const name = getValue(row, [
      'name',
      'customer name',
      'customer',
      'consumer name',
      'lead name',
    ]);

    const rawPhone = getValue(row, [
  'phone',
  'mobile',
  'mobile number',
  'contact',
  'contact number',
  'phone number',
]);

const phone = normalizePhone(rawPhone);

    const alternatePhone = getValue(row, [
      'alternate phone',
      'alternate mobile',
      'alternate number',
      'alt phone',
    ]);

    const email = getValue(row, ['email', 'email address']);
    const city = getValue(row, ['city', 'location', 'town']);
    const state = getValue(row, ['state']);
    const zone = getValue(row, ['zone']);
    const region = getValue(row, ['region']);
    const address = getValue(row, ['address']);
    const source = getValue(row, ['source']);
    const remarks = getValue(row, ['remarks', 'remark', 'notes']);
    const leadPotential = getValue(row, [
  'lead potential',
  'Lead Potential',
  'LEAD POTENTIAL',
  'potential',
  'Potential',
  'POTENTIAL',
  'leadpotential',
  'lead_potential',
  'lead Potential',
]);

    return {
      rawPhone,
      importSheetName: row.__importSheetName as string | undefined,
      importRowNumber: row.__importRowNumber as number | undefined,
      name,
      phone,
      alternatePhone,
      email,
      city,
      state,
      zone,
      region,
      address,
      source,
      remarks,
      leadPotential: normalizePotential(leadPotential),
    };
  });


    return parsedRows;
  }

async importCsv(file: any, user: any) {
  if (!file) {
    throw new BadRequestException('File is required');
  }

  if (!this.isOwner(user)) {
    throw new ForbiddenException('Only owner can import leads to storage');
  }

  const parsedRows =
    await this.parseLeadImportFile(file);

  let importedCount = 0;
  let skippedCount = 0;
  let duplicateCount = 0;

  const validRows = parsedRows.filter((row) => {
    if (!row.name || !row.phone) {
      skippedCount++;
      return false;
    }

    return true;
  });

  const incomingPhoneSet = new Set<string>();

  const uniqueRows = validRows.filter((row) => {
    const phone = String(row.phone || '').trim();

    if (incomingPhoneSet.has(phone)) {
      duplicateCount++;
      skippedCount++;
      return false;
    }

    incomingPhoneSet.add(phone);
    return true;
  });

  const incomingPhones = uniqueRows.map((row) => row.phone).filter(Boolean);

  const existingLeads = incomingPhones.length
    ? await this.leadRepository.find({
        select: ['phone'],
        where: {
          phone: In(incomingPhones),
        },
      })
    : [];

  const existingStorageLeads = incomingPhones.length
    ? await this.leadStorageRepository.find({
        select: ['phone'],
        where: {
          phone: In(incomingPhones),
          isConverted: false,
        },
      })
    : [];

  const existingPhoneSet = new Set([
    ...existingLeads.map((lead) => String(lead.phone || '').trim()),
    ...existingStorageLeads.map((item) => String(item.phone || '').trim()),
  ]);

  const currentUserId = this.getCurrentUserId(user);
  const currentUserName = this.getCurrentUserName(user);

  const storageItems = uniqueRows
    .filter((row) => {
      if (existingPhoneSet.has(row.phone)) {
        duplicateCount++;
        skippedCount++;
        return false;
      }

      return true;
    })
    .map((row) =>
      this.leadStorageRepository.create({
        name: row.name,
        phone: row.phone,
        alternatePhone: row.alternatePhone || undefined,
        email: row.email || undefined,
        city: row.city || undefined,
        state: row.state || undefined,
        zone: row.zone || undefined,
        region: row.region || undefined,
        address: row.address || undefined,
        source: row.source || 'LEAD_IMPORT',
        remarks: row.remarks || undefined,
        leadPotential: row.leadPotential,
        importedBy: currentUserId,
        importedByName: currentUserName,
        isConverted: false,
      }),
    );

  if (storageItems.length > 0) {
  const chunkSize = 1000;

  for (let i = 0; i < storageItems.length; i += chunkSize) {
    const chunk = storageItems.slice(i, i + chunkSize);
    await this.leadStorageRepository.insert(chunk);
    importedCount += chunk.length;
  }
}

  return {
    message: 'File import completed. Imported data is available in Lead Storage.',
    importedCount,
    skippedCount,
    duplicateCount,
  };
}

    async importCategoryLeads(
    file: any,
    categoryId: number,
    user: any,
  ) {
    if (!this.isOwner(user)) {
      throw new ForbiddenException(
        'Only Owner can import category leads',
      );
    }

    if (
      !Number.isSafeInteger(categoryId) ||
      categoryId <= 0 ||
      categoryId > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid lead category',
      );
    }

    if (!file || !file.buffer) {
      throw new BadRequestException(
        'File is required',
      );
    }

    const fileName = String(
      file.originalname || '',
    ).toLowerCase();

    if (!/\.(csv|xls|xlsx)$/.test(fileName)) {
      throw new BadRequestException(
        'Only CSV, XLS and XLSX files are supported',
      );
    }

    const category = await this.dataSource
      .getRepository(LeadCategory)
      .findOne({
        where: {
          id: categoryId,
        },
      });

    if (
      !category ||
      !category.isActive ||
      !category.allowManualImport
    ) {
      throw new BadRequestException(
        'Selected category does not allow manual import',
      );
    }

    const rows =
      await this.parseLeadImportFile(file, true);

    // Initial synchronous import safety limit.
    if (rows.length > 2000) {
      throw new BadRequestException(
        'Maximum 2000 rows allowed per direct import',
      );
    }

    const currentUserId =
      this.getCurrentUserId(user);

    const currentUserName =
      this.getCurrentUserName(user);

    const seenPhones = new Set<string>();

    const rejectedRows: {
      rowNumber: number;
      sheetName: string;
      phone: string;
      reason: string;
    }[] = [];

    let importedCount = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    let assignedCount = 0;
    let unassignedCount = 0;
    let failedCount = 0;
    let processedCount = 0;
    let stoppedEarly = false;

    for (
      let index = 0;
      index < rows.length;
      index++
    ) {
      const row = rows[index];

      const rowNumber =
        Number.isSafeInteger(row.importRowNumber)
          ? row.importRowNumber!
          : index + 2;

      const sheetName =
        row.importSheetName || 'Unknown';

      const phone =
        this.normalizeLeadPhone(row.phone);

      const name =
        String(row.name || '').trim() ||
        (
          category.code === 'IVR'
            ? 'IVR Customer'
            : ''
        );

      processedCount++;

      const rawPhone = String(row.rawPhone || '').trim();

      const phoneDigits = rawPhone.replace(/\D/g, '');

      const validPhoneFormat =
        /^\+?[0-9\s()-]+$/.test(rawPhone) &&
        (
          phoneDigits.length === 10 ||
          (
            phoneDigits.length === 12 &&
            phoneDigits.startsWith('91')
          ) ||
          (
            phoneDigits.length === 11 &&
            phoneDigits.startsWith('0')
          )
        );

      if (!validPhoneFormat || phone.length !== 10 || !name) {
        invalidCount++;

        rejectedRows.push({
          rowNumber,
          sheetName,
          phone,
          reason:
            !validPhoneFormat || phone.length !== 10
              ? 'Invalid customer phone'
              : 'Customer name is required',
        });

        continue;
      }

      if (seenPhones.has(phone)) {
        duplicateCount++;

        rejectedRows.push({
          rowNumber,
          sheetName,
          phone,
          reason: 'Duplicate phone within file',
        });

        continue;
      }

      seenPhones.add(phone);

      try {
        const potential =
          row.leadPotential === 'HIGH'
            ? LeadPotential.HIGH
            : row.leadPotential === 'MEDIUM'
              ? LeadPotential.MEDIUM
              : LeadPotential.LOW;

        const savedLead =
          await this.createLeadWithDuplicateProtection(
            {
              name,
              phone,
              alternatePhone:
                row.alternatePhone || undefined,
              email: row.email || undefined,
              city: row.city || undefined,
              state: row.state || undefined,
              zone: row.zone || undefined,
              region: row.region || undefined,
              address: row.address || undefined,
              remarks: row.remarks || undefined,

              source: category.code,

              potential,
              potentialPercentage:
                potential === LeadPotential.HIGH
                  ? 75
                  : potential === LeadPotential.MEDIUM
                    ? 50
                    : 15,

              status: LeadStatus.NEW,
              createdBy: currentUserId,
              createdByName: currentUserName,
            },
            undefined,
            undefined,
            undefined,
            {
              categoryId: category.id,
              entryMode: 'IMPORT',
              preserveExplicitAssignment: false,
            },
          );

        importedCount++;

        if (savedLead.assignedTo) {
          assignedCount++;
        } else {
          unassignedCount++;
        }
      } catch (error) {
        if (
          error instanceof BadRequestException &&
          error.message ===
            'Lead with this number already exists.'
        ) {
          duplicateCount++;

          rejectedRows.push({
            rowNumber,
          sheetName,
            phone,
            reason: 'Lead already exists in CRM',
          });

          continue;
        }

        if (
          error instanceof BadRequestException &&
          error.message ===
            'Phone already exists in Lead Storage'
        ) {
          duplicateCount++;

          rejectedRows.push({
            rowNumber,
            sheetName,
            phone,
            reason: 'Phone already exists in Lead Storage',
          });

          continue;
        }

        // Stop on unexpected errors rather than
        // silently treating them as duplicates.
        failedCount++;
        stoppedEarly = true;

        rejectedRows.push({
          rowNumber,
          sheetName,
          phone,
          reason:
            error instanceof BadRequestException
              ? error.message
              : 'Import interrupted by a server error',
        });

        console.error(
          'Direct category import interrupted',
          {
            categoryId: category.id,
            rowNumber,
            errorType:
              error instanceof Error
                ? error.name
                : 'UnknownError',
          },
        );

        break;
      }
    }

    return {
      message: stoppedEarly
        ? 'Import partially completed'
        : 'Category lead import completed',

      categoryId: category.id,
      categoryCode: category.code,
      categoryName: category.name,

      totalRows: rows.length,
      processedCount,
      importedCount,
      duplicateCount,
      invalidCount,
      failedCount,
      assignedCount,
      unassignedCount,

      skippedCount:
        duplicateCount +
        invalidCount +
        failedCount,

      unprocessedCount:
        rows.length - processedCount,

      stoppedEarly,
      rejectedRows,
    };
  }

  async getHotLeads(user: any) {
    if (!this.canModifyLeadAsOperationalUser(user)) {
      throw new ForbiddenException(
        'Hot Leads is not available for tracking-only users',
      );
    }

    const query = this.leadRepository.createQueryBuilder('lead');

    query.andWhere('lead.status IN (:...statuses)', {
      statuses: [LeadStatus.INTERESTED, LeadStatus.CONTACTED],
    });

    this.applyLeadRecordVisibility(query, user);

    query.andWhere('COALESCE(lead.isArchived, false) = false');

    return query.orderBy('lead.updatedAt', 'DESC').take(10).getMany();
  }

    async getLeadsForAutoCall(
  user: any,
  categoryId?: string,
) {
  if (!this.canModifyLeadAsOperationalUser(user)) {
    throw new ForbiddenException(
      'Auto-calling is not available for tracking-only users',
    );
  }

  const currentUserId = this.getCurrentUserId(user);

  const qb = this.leadRepository.createQueryBuilder('lead');

  qb.where('COALESCE(lead.isArchived, false) = false');

  // Enforce shared lead record visibility in addition
  // to the existing Auto Call eligibility rules.
  this.applyLeadRecordVisibility(qb, user);

  if (
    categoryId !== undefined &&
    categoryId !== null &&
    categoryId !== ''
  ) {
    const selectedCategoryId = Number(categoryId);

    if (
      !Number.isSafeInteger(selectedCategoryId) ||
      selectedCategoryId <= 0 ||
      selectedCategoryId > 2147483647
    ) {
      throw new BadRequestException(
        'Invalid AutoCall category',
      );
    }

    qb.andWhere(
      'lead.categoryId = :autoCallCategoryId',
      {
        autoCallCategoryId: selectedCategoryId,
      },
    );
  }




  // ✅ Respect role visibility
  if (this.isTelecaller(user) || this.isLeadExecutive(user)) {
    qb.andWhere(
      '(lead.assignedTo = :currentUserId OR lead.originTelecallerId = :currentUserId)',
      { currentUserId },
    );
  } else if (this.isLeadManager(user)) {
    qb.andWhere('lead.assignedTo = :currentUserId', { currentUserId });
  } else if (this.isMeetingManager(user) || this.isProjectExecutive(user)) {
    qb.andWhere(
      '(lead.assignedTo = :currentUserId OR lead.createdBy = :currentUserId)',
      { currentUserId },
    );
  } else if (this.isProjectManager(user)) {
    qb.andWhere('lead.status IN (:...statuses)', {
      statuses: this.getProjectPipelineStatuses(),
    });
  }

  // ✅ Strong repeat prevention:
  // Exclude every lead that already has a saved call log by this user.
  // No 1000-limit. No frontend memory dependency.
  const alreadyCalledSubQuery = this.callLogRepository
    .createQueryBuilder('callLog')
    .select('1')
    .where('callLog.leadId = lead.id')
    .andWhere('callLog.telecallerId = :currentUserId')
    .andWhere('callLog.leadId IS NOT NULL')
    .getQuery();

  qb.andWhere(`NOT EXISTS (${alreadyCalledSubQuery})`, { currentUserId });

  qb.orderBy('lead.createdAt', 'DESC');

  return qb.take(300).getMany();
}


async assignLeadsByCount(
  assignCount: number,
  assignedTo: number,
  user: any,
) {
  if (!user || !this.isOwner(user)) {
    throw new ForbiddenException(
      'Only OWNER can assign unassigned leads by count',
    );
  }

  assignCount = Number(assignCount);
  assignedTo = Number(assignedTo);

  if (
    !Number.isSafeInteger(assignCount) ||
    assignCount <= 0
  ) {
    throw new BadRequestException(
      'Invalid assign count',
    );
  }

  if (
    !Number.isSafeInteger(assignedTo) ||
    assignedTo <= 0 ||
    assignedTo > 2147483647
  ) {
    throw new BadRequestException(
      'Valid Lead Manager is required',
    );
  }

  return this.dataSource.transaction(
    async (manager) => {
      const target = await manager
        .getRepository(User)
        .findOne({
          where: {
            id: assignedTo,
            isHidden: false,
          },
        });

      if (
        !target ||
        !target.roles?.includes(
          UserRole.LEAD_MANAGER,
        )
      ) {
        throw new BadRequestException(
          'Selected user must be an active Lead Manager',
        );
      }

      const qb = manager
        .getRepository(Lead)
        .createQueryBuilder('lead')
        .select(['lead.id'])
        .where(
          'COALESCE(lead.isArchived, false) = false',
        )
        .andWhere('lead.assignedTo IS NULL');

      if (
        !target.roles?.includes(UserRole.OWNER)
      ) {
        qb.andWhere(
          `EXISTS (
            SELECT 1
            FROM lead_category_manager mapping
            INNER JOIN lead_category category
              ON category.id = mapping."categoryId"
            WHERE mapping."categoryId" = lead."categoryId"
              AND mapping."userId" = :targetId
              AND mapping."isActive" = true
              AND category."isActive" = true
          )`,
          { targetId: assignedTo },
        );
      }

      qb.orderBy('lead.createdAt', 'ASC')
        .addOrderBy('lead.id', 'ASC')
        .take(Math.min(assignCount, 1000));

      const leads = await qb.getMany();

      if (!leads.length) {
        return {
          message:
            'No eligible unassigned leads available in the selected manager categories',
          assignedCount: 0,
          assignedTo,
        };
      }

      const result =
        await this.assignExistingLeadBatch(
          manager,
          leads.map((lead) => lead.id),
          assignedTo,
          null,
          user,
          'Owner assigned unassigned leads by count',
        );

      return {
        message:
          'Assigned ' +
          result.assignedCount +
          ' leads successfully',
        assignedCount: result.assignedCount,
        assignedTo,
        transferredFollowupCount:
          result.transferredFollowupCount,
        operationKey: result.operationKey,
      };
    },
  );
}

async assignStorageLeadsByCount(
  assignCount: number,
  assignedTo: number,
  filters: any,
  user: any,
) {
  if (!assignCount || assignCount <= 0) {
    throw new BadRequestException('Invalid assign count');
  }

  if (!assignedTo) {
    throw new BadRequestException('Lead manager is required');
  }

  const manager = await this.userRepository.findOne({
    where: { id: assignedTo },
  });

  if (!manager) {
    throw new NotFoundException('Lead manager not found');
  }

  if (!manager.roles?.includes(UserRole.LEAD_MANAGER)) {
    throw new BadRequestException('User must be a lead manager');
  }

  const qb = this.leadStorageRepository.createQueryBuilder('storage');

  // ONLY UNCONVERTED STORAGE
  qb.where('storage.isConverted = false');

  // APPLY FILTERS
  if (filters?.city) {
    qb.andWhere('LOWER(storage.city) LIKE :city', {
      city: `%${filters.city.toLowerCase()}%`,
    });
  }

  if (filters?.potential) {
    qb.andWhere('storage.leadPotential = :potential', {
      potential: filters.potential.toUpperCase(),
    });
  }

  qb.orderBy('storage.createdAt', 'ASC');
  qb.take(Math.min(assignCount, 1000));

  const storageLeads = await qb.getMany();

  if (!storageLeads.length) {
    return { message: 'No storage leads available for selected filter' };
  }

    let createdCount = 0;
  let skippedCount = 0;

  const processedPhones = new Set<string>();

  for (const storage of storageLeads) {
    const phone = this.normalizeLeadPhone(
      storage.phone,
    );

    // Skip invalid numbers and duplicates
    // within the same storage batch.
    if (
      phone.length !== 10 ||
      processedPhones.has(phone)
    ) {
      skippedCount++;
      continue;
    }

    processedPhones.add(phone);

    const leadData: Partial<Lead> = {
      name: storage.name,
      phone,
      city: storage.city,
      zone: storage.zone,
      address: storage.address,
      source: 'STORAGE_IMPORT',
      assignedTo,
      createdBy: this.getCurrentUserId(user),
      createdByName: this.getCurrentUserName(user),
      status: LeadStatus.NEW,
    };

    try {
      await this.createLeadWithDuplicateProtection(
  leadData,
  storage.id,
);

createdCount++;
    } catch (error) {
      if (
        error instanceof BadRequestException &&
        error.message ===
          'Lead with this number already exists.'
      ) {
        skippedCount++;
        continue;
      }

      // Unexpected errors must not be silently ignored.
      throw error;
    }
  }



  return {
    message:
      `Assigned ${createdCount} storage leads successfully`,
    assignedTo,
    createdCount,
    skippedCount,
  };
}

        async quickCall(
    id: number,
    body: {
      callStatus?: string;
      marketingConsent?: boolean;
      callNotes?: string;
      nextFollowUpDate?: string;
      leadPotential?: string;
    },
    user: any,
  ) {
    let marketingCandidate: {
      customerName: string;
      customerPhone: string;
      callerId: number;
      sourceId: number;
    } | undefined;

    const result = await this.dataSource.transaction(async (manager) => {
    const lead = await this.lockAccessibleLeadForMutation(
      manager,
      id,
      user,
    );

    if (!this.canModifyLeadAsOperationalUser(user)) {
      throw new ForbiddenException(
        'You can track this lead, but cannot record calls',
      );
    }

    const currentUserId = this.getCurrentUserId(user);
    const currentUserName = this.getCurrentUserName(user);

    const callStatus = String(body.callStatus || 'CONNECTED').trim().toUpperCase();
    const callNotes = String(body.callNotes || '').trim();
    const leadPotential = String(body.leadPotential || '').trim().toUpperCase() || undefined;

    const nextFollowUpDate = body.nextFollowUpDate
      ? new Date(body.nextFollowUpDate)
      : undefined;

    const callLog = manager.getRepository(CallLog).create({
      leadId: lead.id,
      telecallerId: currentUserId,
      callStatus,
      callNotes: callNotes || undefined,
      nextFollowUpDate,
      providerName: 'MANUAL' as any,
      callDirection: 'OUTBOUND' as any,
      disposition: callStatus,
      leadPotential,
      receiverNumber: lead.phone || undefined,
    });

    await manager.getRepository(CallLog).save(callLog);

    const explicitOutcome = String(
      body.callStatus || '',
    ).trim().toUpperCase();

    if (
      body.marketingConsent === true &&
      ['CONNECTED', 'INTERESTED', 'CALLBACK', 'PROPOSAL_SENT']
        .includes(explicitOutcome)
    ) {
      marketingCandidate = {
        customerName: lead.name,
        customerPhone: lead.phone,
        callerId: currentUserId,
        sourceId: lead.id,
      };
    }


    if (callStatus === 'INTERESTED') {
      lead.status = LeadStatus.INTERESTED;
    } else if (callStatus === 'NOT_INTERESTED') {
      lead.status = LeadStatus.LOST;
    } else if (
      callStatus === 'CALLBACK' ||
      callStatus === 'CONNECTED' ||
      callStatus === 'CNR' ||
      callStatus === 'PROPOSAL_SENT'
    ) {
      lead.status = LeadStatus.CONTACTED;
    }

    if (callNotes) {
      lead.remarks = callNotes;
    }

    if (nextFollowUpDate) {
      lead.nextFollowUpDate = nextFollowUpDate;
    }

    if (leadPotential) {
      if (leadPotential === 'HIGH') {
        lead.potentialPercentage = 75;
      } else if (leadPotential === 'MEDIUM') {
        lead.potentialPercentage = 50;
      } else if (leadPotential === 'LOW') {
        lead.potentialPercentage = 15;
      }
    }

    if (!lead.assignedTo) {
      await this.claimUnassignedLead(
          manager,
          lead,
          user,
        );
    }

    await manager.getRepository(Lead).save(lead);

    if (nextFollowUpDate && lead.assignedTo) {
      const followUp = manager.getRepository(FollowUp).create({
        leadId: lead.id,
        assignedTo: lead.assignedTo,
        createdBy: currentUserId,
        createdByName: currentUserName,
        sourceModule: 'LEAD',
        sourceStage: 'QUICK_CALL',
        followUpType:
          callStatus === 'CALLBACK'
            ? FollowUpType.CALLBACK
            : callStatus === 'INTERESTED'
            ? FollowUpType.CALL
            : FollowUpType.GENERAL,
        note:
          callNotes ||
          (callStatus === 'INTERESTED'
            ? 'Interested follow-up created from lead quick call'
            : callStatus === 'CALLBACK'
            ? 'Callback follow-up created from lead quick call'
            : 'Follow-up created from lead quick call'),
        followUpDate: nextFollowUpDate,
        status: FollowUpStatus.PENDING,
      });

      await manager.getRepository(FollowUp).save(followUp);
    }

    return {
      message: 'Lead quick call saved successfully',
    };
    });

    if (marketingCandidate) {
      try {
        const candidate = marketingCandidate;

        const caller = await this.userRepository.findOne({
          where: {
            id: candidate.callerId,
            isHidden: false,
          },
          select: ['id', 'mobileNumber'],
        });

        if (caller?.mobileNumber) {
          const marketingResult = await this.whatsappService.sendPostCallMarketing({
            customerName: candidate.customerName,
            customerPhone: candidate.customerPhone,
            callbackNumber: caller.mobileNumber,
            marketingConsent: true,
            sourceModule: 'LEAD',
            sourceId: candidate.sourceId,
          });

      console.log(
        '[LEAD_POST_CALL_MARKETING] Result:',
        JSON.stringify({
          leadId: candidate.sourceId,
          sent: marketingResult.sent,
          reason: 'reason' in marketingResult
            ? marketingResult.reason
            : null,
        }),
      );

        }
      } catch (error: any) {
        console.error(
          '[LEAD_POST_CALL_MARKETING]',
          error?.message || 'WhatsApp sending failed',
        );
      }
    }

    return result;

  }

    async archiveLead(id: number, user: any) {
    return this.dataSource.transaction(async (manager) => {
    const lead = await this.lockAccessibleLeadForMutation(
      manager,
      id,
      user,
    );

    if (!this.isOwner(user) && !this.isLeadManager(user)) {
      throw new ForbiddenException('Not allowed to archive lead');
    }

    lead.isArchived = true;

    await manager.getRepository(Lead).save(lead);

    return { message: 'Lead archived successfully' };
    });
  }
async getArchivedLeads(user: any) {
  const query = this.leadRepository
    .createQueryBuilder('lead')
    .where('COALESCE(lead.isArchived, false) = true');

  this.applyLeadRecordVisibility(query, user);

  return query.orderBy('lead.createdAt', 'DESC').getMany();
}

async restoreLead(id: number, user: any) {
  return this.dataSource.transaction(async (manager) => {
    const lead = await this.lockAccessibleLeadForMutation(
      manager,
      id,
      user,
    );

  if (!this.isOwner(user) && !this.isLeadManager(user)) {
    throw new ForbiddenException('Not allowed to restore lead');
  }

  lead.isArchived = false;

  await manager.getRepository(Lead).save(lead);

  return { message: 'Lead restored successfully' };
  });
  }

async getLeadStorage(query: any) {
  const page = Math.max(Number(query?.page || 1), 1);
  const limit = Math.min(Math.max(Number(query?.limit || 50), 1), 200);
  const skip = (page - 1) * limit;

  const qb = this.leadStorageRepository.createQueryBuilder('storage');

  qb.where('COALESCE(storage.isConverted, false) = false');

  if (query?.name) {
    qb.andWhere('storage.name ILIKE :name', {
      name: `%${query.name}%`,
    });
  }

  if (query?.phone) {
    qb.andWhere('storage.phone ILIKE :phone', {
      phone: `%${query.phone}%`,
    });
  }

  if (query?.city) {
    qb.andWhere(
      `(storage.city ILIKE :city 
        OR storage.zone ILIKE :city 
        OR storage.address ILIKE :city 
        OR storage.region ILIKE :city)`,
      {
        city: `%${query.city}%`,
      },
    );
  }

  if (query?.leadPotential) {
    qb.andWhere('storage.leadPotential = :leadPotential', {
      leadPotential: String(query.leadPotential).toUpperCase(),
    });
  }

  const [data, total] = await qb
    .orderBy('storage.createdAt', 'DESC')
    .skip(skip)
    .take(limit)
    .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

async getLeadStorageFilteredIds(query: any) {
  const qb = this.leadStorageRepository.createQueryBuilder('storage');

  qb.where('COALESCE(storage.isConverted, false) = false');

  if (query?.name) {
    qb.andWhere('storage.name ILIKE :name', {
      name: `%${query.name}%`,
    });
  }

  if (query?.phone) {
    qb.andWhere('storage.phone ILIKE :phone', {
      phone: `%${query.phone}%`,
    });
  }

  if (query?.city) {
    qb.andWhere(
      `(storage.city ILIKE :city 
        OR storage.zone ILIKE :city 
        OR storage.address ILIKE :city 
        OR storage.region ILIKE :city)`,
      {
        city: `%${query.city}%`,
      },
    );
  }

  if (query?.leadPotential) {
    qb.andWhere('storage.leadPotential = :leadPotential', {
      leadPotential: String(query.leadPotential).toUpperCase(),
    });
  }

  const rows = await qb
  .select('storage.id', 'id')
  .orderBy('storage.createdAt', 'DESC')
  .take(2000)
  .getRawMany();

  const ids = rows
    .map((row) => Number(row.id))
    .filter((id) => Number.isFinite(id) && id > 0);

  return {
    ids,
    count: ids.length,
  };
}

async assignStorageLeads(
  body: { contactIds: number[]; assignedTo: number },
  user: any,
) {
  if (!this.isOwner(user)) {
    throw new ForbiddenException('Only owner can assign storage leads');
  }

  const ids = Array.isArray(body.contactIds)
    ? body.contactIds.map(Number).filter(Boolean)
    : [];

  if (!ids.length) {
    throw new BadRequestException('No storage leads selected');
  }

  if (!body.assignedTo) {
    throw new BadRequestException('assignedTo is required');
  }

  const assignedTo = Number(body.assignedTo);

  await this.leadStorageRepository.update(
    { id: In(ids) },
    { assignedTo }
  );

  return {
    message: `${ids.length} storage leads assigned successfully`,
    assignedTo,
  };
}


async convertStorageToLeads(
  body: { contactIds: number[]; assignedTo?: number },
  user: any,
) {
  if (!this.isOwner(user)) {
    throw new ForbiddenException(
      'Only owner can convert storage to leads',
    );
  }

  const storageIds = Array.isArray(body?.contactIds)
    ? [
        ...new Set(
          body.contactIds
            .map(Number)
            .filter(
              (id) =>
                Number.isSafeInteger(id) && id > 0,
            ),
        ),
      ]
    : [];

  if (!storageIds.length) {
    throw new BadRequestException(
      'No storage leads selected',
    );
  }

  const storageItems =
    await this.leadStorageRepository.find({
      where: {
        id: In(storageIds),
        isConverted: false,
      },
    });

  if (!storageItems.length) {
    throw new BadRequestException(
      'No valid storage leads found',
    );
  }

  const currentUserId =
    this.getCurrentUserId(user);

  const currentUserName =
    this.getCurrentUserName(user);

  let createdCount = 0;
  let skippedCount = 0;

  const processedPhones = new Set<string>();

  for (const item of storageItems) {
    const phone = this.normalizeLeadPhone(
      item.phone,
    );

    if (
      phone.length !== 10 ||
      processedPhones.has(phone)
    ) {
      skippedCount++;
      continue;
    }

    processedPhones.add(phone);

    const potentialPercentage =
      item.leadPotential ===
      LeadStoragePotential.HIGH
        ? 75
        : item.leadPotential ===
            LeadStoragePotential.MEDIUM
          ? 50
          : 15;

    const leadData: Partial<Lead> = {
      name: item.name || 'Unknown',
      phone,
      alternatePhone:
        item.alternatePhone || undefined,
      email: item.email || undefined,
      city: item.city || undefined,
      state: item.state || undefined,
      zone: item.zone || undefined,
      region: item.region || undefined,
      address: item.address || undefined,
      source: item.source || 'LEAD_STORAGE',
      assignedTo: body.assignedTo
        ? Number(body.assignedTo)
        : undefined,
      createdBy: currentUserId,
      createdByName: currentUserName,
      potential: item.leadPotential as any,
      potentialPercentage,
      status: LeadStatus.NEW,
      remarks: item.remarks || undefined,
    };

    try {
      await this.createLeadWithDuplicateProtection(
  leadData,
  item.id,
  body.assignedTo
    ? Number(body.assignedTo)
    : undefined,
);

      createdCount++;
    } catch (error) {
      if (
        error instanceof BadRequestException &&
        (
          error.message ===
            'Lead with this number already exists.' ||
          error.message ===
            'Storage Lead already converted or unavailable'
        )
      ) {
        skippedCount++;
        continue;
      }

      throw error;
    }
  }

  return {
    message:
      `${createdCount} leads created successfully from storage`,
    createdCount,
    skippedCount,
  };
}


}