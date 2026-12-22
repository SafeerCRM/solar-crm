import {
  ForbiddenException,
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  LessThan,
  Between,
  In,
  Brackets,
} from 'typeorm';
import { FollowUp, FollowUpStatus } from './follow-up.entity';
import { Lead } from '../leads/lead.entity';
import { Meeting } from '../meeting/meeting.entity';
import { User, UserRole } from '../users/user.entity';
import { LeadAssignmentService } from '../leads/lead-assignment.service';
import { LeadAssignmentType } from '../leads/lead-assignment-history.entity';
import { LeadCategory } from '../leads/lead-category.entity';
import { LeadCategoryManager } from '../leads/lead-category-manager.entity';
import { randomUUID } from 'crypto';
import {
  MeetingAssignmentService,
} from '../meeting-accountability/meeting-assignment.service';
import {
  MeetingActivityEventService,
} from '../meeting-accountability/meeting-activity-event.service';

@Injectable()
export class FollowupService {

  private readonly accountabilityLogger =
  new Logger('MeetingFollowupAccountability');

    constructor(
    @InjectRepository(FollowUp)
    private readonly followUpRepository: Repository<FollowUp>,

    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,

        @InjectRepository(Meeting)
    private readonly meetingRepository: Repository<Meeting>,

    private readonly meetingAssignmentService:
  MeetingAssignmentService,

  private readonly meetingActivityEventService:
  MeetingActivityEventService,

  private readonly leadAssignmentService:
    LeadAssignmentService,
  ) {}

  private async saveFollowupWithActivityEvidence(
  followUp: FollowUp,
  activityType: string | null,
  user: any,
): Promise<FollowUp> {
  const meetingId = Number(
    followUp.meetingId || 0,
  );

  if (
    !activityType ||
    !Number.isSafeInteger(meetingId) ||
    meetingId <= 0 ||
    !this.isMeetingManager(user)
  ) {
    return this.followUpRepository.save(
      followUp,
    );
  }

  return this.followUpRepository.manager
    .transaction(async (tx) => {
      const trackingEnabled =
        await this.meetingActivityEventService
          .lockActivityConfiguration(tx);

      if (trackingEnabled) {
        await this.meetingActivityEventService
          .lockMeetingActivityGroup(
            tx,
            meetingId,
          );
      }

      const saved =
        await tx
          .getRepository(FollowUp)
          .save(followUp);

      if (trackingEnabled) {
        await this.meetingActivityEventService
          .recordEvent(
            tx,
            {
              meetingId,

              activityType,

              referenceType: 'FOLLOWUP',

              referenceId: saved.id,
            },
            user,
          );
      }

      return saved;
    });
}

  private async recordMeetingFollowupActivity(
  followUp: FollowUp,
  activityType: string,
  user: any,
): Promise<void> {
  const meetingId = Number(
    followUp.meetingId || 0,
  );

  if (
    !Number.isSafeInteger(meetingId) ||
    meetingId <= 0 ||
    !this.isMeetingManager(user)
  ) {
    return;
  }

  try {
    await this.meetingAssignmentService
      .recordMeetingActivity(
        {
          meetingId,

          activityType,

          referenceType: 'FOLLOWUP',

          referenceId: followUp.id,

          activityAt: new Date(),
        },
        user,
      );
  } catch (error: unknown) {
    this.accountabilityLogger.error(
      `Followup ${followUp.id} activity recording failed: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`,
    );
  }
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

  private hasAnyRole(user: any, roles: string[]): boolean {
    const currentRoles = this.getRoles(user);
    return roles.some((role) => currentRoles.includes(role));
  }

  private isOwner(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.OWNER]);
  }

  private isSolarStore(user: any): boolean {
  return this.hasAnyRole(user, [UserRole.SOLAR_STORE]);
}

  private isLeadManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.LEAD_MANAGER]);
  }

  private isTelecallingManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.TELECALLING_MANAGER]);
  }

  private isMarketingHead(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.MARKETING_HEAD]);
  }

  private isTelecaller(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.TELECALLER]);
  }

  private isLeadExecutive(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.LEAD_EXECUTIVE]);
  }

  private isMeetingManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.MEETING_MANAGER]);
  }

  private isMeetingAssistant(user: any): boolean {
  return this.hasAnyRole(user, [UserRole.MEETING_ASSISTANT]);
}

  private isProjectManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.PROJECT_MANAGER]);
  }

  private isProjectExecutive(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.PROJECT_EXECUTIVE]);
  }

  private isBroadAccessRole(user: any): boolean {
    return (
      this.isOwner(user) ||
      this.isTelecallingManager(user) ||
      this.isMarketingHead(user)
    );
  }

  private isOwnAssignedOnlyRole(user: any): boolean {
  return this.hasAnyRole(user, [
    UserRole.TELECALLER,
    UserRole.LEAD_EXECUTIVE,
    UserRole.MEETING_MANAGER,
    UserRole.PROJECT_EXECUTIVE,
    UserRole.LEAD_MANAGER,
    'SOLAR_FRANCHISE' as any,
  ]);
}

private canManageFollowups(user: any): boolean {
  return (
    this.isBroadAccessRole(user) ||
    this.isSolarStore(user) ||
    this.isOwnAssignedOnlyRole(user) ||
    this.isMeetingAssistant(user)
  );
}

  private getCurrentUserId(user: any): number {
    return Number(user?.id ?? user?.sub);
  }

  private applyFollowupFilters(qb: any, query: any) {
  const name = String(query?.name || '').trim().toLowerCase();
  const phone = String(query?.phone || '').trim().toLowerCase();
  const city = String(query?.city || '').trim().toLowerCase();
  const zone = String(query?.zone || '').trim().toLowerCase();
  const source = String(query?.source || '').trim().toUpperCase();
  const status = String(query?.status || '').trim().toUpperCase();
  const due = String(query?.due || '').trim().toUpperCase();

  const assignedTo = Number(
  query?.assignedTo || 0,
);

  const potential = String(
  query?.potential || '',
)
  .trim()
  .toUpperCase();

  if (name) {
    qb.andWhere(
      `(
        LOWER(COALESCE(lead.name, '')) LIKE :name
        OR LOWER(COALESCE(followUp.customerName, '')) LIKE :name
      )`,
      { name: `%${name}%` },
    );
  }

  if (phone) {
    qb.andWhere(
      `(
        LOWER(COALESCE(lead.phone, '')) LIKE :phone
        OR LOWER(COALESCE(followUp.customerPhone, '')) LIKE :phone
      )`,
      { phone: `%${phone}%` },
    );
  }

  if (city) {
    qb.andWhere(`LOWER(COALESCE(lead.city, '')) LIKE :city`, {
      city: `%${city}%`,
    });
  }

  if (potential) {
  qb.andWhere(
    `UPPER(COALESCE(lead.potential, '')) = :potential`,
    {
      potential,
    },
  );
}

  if (zone) {
    qb.andWhere(`LOWER(COALESCE(lead.zone, '')) LIKE :zone`, {
      zone: `%${zone}%`,
    });
  }

  if (source) {
    qb.andWhere('UPPER(followUp.sourceModule) = :source', {
      source,
    });
  }

  if (status) {
  qb.andWhere(
    'followUp.status = :status',
    {
      status,
    },
  );
}

  if (
  assignedTo &&
  !Number.isNaN(assignedTo)
) {
  qb.andWhere(
    'followUp.assignedTo = :assignedTo',
    {
      assignedTo,
    },
  );
}

  const now = new Date();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  if (due === 'TODAY') {
  qb.andWhere(
    'followUp.followUpDate BETWEEN :todayStart AND :todayEnd',
    {
      todayStart,
      todayEnd,
    },
  );

  qb.andWhere(
    'followUp.status = :todayPendingStatus',
    {
      todayPendingStatus:
        FollowUpStatus.PENDING,
    },
  );
}

if (due === 'OVERDUE') {
  qb.andWhere(
    'followUp.followUpDate < :todayStart',
    {
      todayStart,
    },
  );

  qb.andWhere(
    'followUp.status = :overduePendingStatus',
    {
      overduePendingStatus:
        FollowUpStatus.PENDING,
    },
  );
}

  if (due === 'UPCOMING') {
    qb.andWhere('followUp.followUpDate > :todayEnd', {
      todayEnd,
    });
  }

  if (due === 'COMPLETED') {
    qb.andWhere('followUp.status = :completedStatus', {
      completedStatus: FollowUpStatus.COMPLETED,
    });
  }
}

  private async getAccessibleFollowUp(id: number, user: any) {
    const followUp = await this.followUpRepository.findOne({
      where: { id },
      relations: ['lead'],
    });

    if (!followUp) {
      throw new NotFoundException('Follow-up not found');
    }

    const currentUserId = this.getCurrentUserId(user);

if (this.isSolarStore(user)) {
  const solarStoreId = Number(
    followUp.lead?.solarStoreId,
  );

  if (
    !followUp.lead ||
    !Number.isInteger(solarStoreId) ||
    solarStoreId <= 0
  ) {
    throw new ForbiddenException(
      'This follow-up is not linked to your Solar Store lead',
    );
  }

  const store = await this.leadRepository.manager
    .createQueryBuilder()
    .select('store.id', 'id')
    .from('solar_store', 'store')
    .where('store.id = :solarStoreId', {
      solarStoreId,
    })
    .andWhere('store."linkedUserId" = :currentUserId', {
      currentUserId,
    })
    .andWhere('store.status = :status', {
      status: 'ACTIVE',
    })
    .andWhere('store."isHidden" = false')
    .getRawOne();

  if (!store) {
    throw new ForbiddenException(
      'You cannot access another Solar Store follow-up',
    );
  }

  return followUp;
}

if (this.isBroadAccessRole(user)) {
  return followUp;
}

    if (this.isMeetingAssistant(user)) {
  if (String(followUp.sourceModule || '').toUpperCase() !== 'MEETING') {
    throw new ForbiddenException(
      'Meeting assistant can access only meeting-related followups',
    );
  }

  return followUp;
}

    if (this.isProjectManager(user)) {
      throw new ForbiddenException('Project manager cannot access followups');
    }

        if (this.isOwnAssignedOnlyRole(user)) {
      const isAssignedToUser = followUp.assignedTo === currentUserId;
      const isCreatedByUser = followUp.createdBy === currentUserId;
      const isLeadAssignedToUser = followUp.lead?.assignedTo === currentUserId;
      const isLeadCreatedByUser = followUp.lead?.createdBy === currentUserId;
      const isLeadOriginTelecaller =
        followUp.lead?.originTelecallerId === currentUserId;

      if (
        !isAssignedToUser &&
        !isCreatedByUser &&
        !isLeadAssignedToUser &&
        !isLeadCreatedByUser &&
        !isLeadOriginTelecaller
      ) {
        throw new ForbiddenException(
          'You can only access your own or related followups',
        );
      }

           return followUp;
    }

    if (
      followUp.lead &&
      Number(followUp.lead.createdBy) === currentUserId
    ) {
      return followUp;
    }

    throw new ForbiddenException(
      'You can only view follow-ups belonging to leads you created',
    );
  }

    async create(data: Partial<FollowUp>, user: any) {
  if (this.isProjectManager(user)) {
    throw new ForbiddenException(
      'Project manager cannot create followups',
    );
  }

  const currentUserId = this.getCurrentUserId(user);
const currentUserName = user?.name || user?.email || 'Unknown User';

if (this.isSolarStore(user)) {
  const leadId = Number(data.leadId);

  if (!Number.isInteger(leadId) || leadId <= 0) {
    throw new ForbiddenException(
      'Solar Store follow-ups must be linked to an existing lead',
    );
  }

  const lead = await this.leadRepository.findOne({
    where: { id: leadId },
  });

  if (!lead || !lead.solarStoreId) {
    throw new ForbiddenException(
      'Lead does not belong to a Solar Store',
    );
  }

  const activeStore = await this.leadRepository.manager
    .createQueryBuilder()
    .select('store.id', 'id')
    .from('solar_store', 'store')
    .where('store.id = :solarStoreId', {
      solarStoreId: lead.solarStoreId,
    })
    .andWhere('store."linkedUserId" = :currentUserId', {
      currentUserId,
    })
    .andWhere('store.status = :status', {
      status: 'ACTIVE',
    })
    .andWhere('store."isHidden" = false')
    .getRawOne();

  if (!activeStore) {
    throw new ForbiddenException(
      'You can only create follow-ups for your Solar Store leads',
    );
  }

  // Meeting and contact follow-ups will be integrated
  // separately with their own ownership checks.
  if ((data as any).meetingId || (data as any).contactId) {
    throw new ForbiddenException(
      'Solar Store meeting/contact follow-ups are not enabled yet',
    );
  }

  data.assignedTo = currentUserId;
}

const sourceModule = String(data.sourceModule || 'FOLLOWUP').toUpperCase();

  if (
    !data.leadId &&
    !(data as any).meetingId &&
    !(data as any).contactId &&
    !String((data as any).customerName || '').trim() &&
    !String((data as any).customerPhone || '').trim()
  ) {
    throw new ForbiddenException(
      'Followup must be linked with lead, meeting, contact, or customer details',
    );
  }

  const cleanData: Partial<FollowUp> = {
    ...data,
    leadId: data.leadId ? Number(data.leadId) : null,
    meetingId: (data as any).meetingId
      ? Number((data as any).meetingId)
      : null,
    contactId: (data as any).contactId
      ? Number((data as any).contactId)
      : null,
    customerName:
      String((data as any).customerName || '').trim() || null,
    customerPhone:
      String((data as any).customerPhone || '').trim() || null,
    sourceModule,
    sourceStage: data.sourceStage || 'MANUAL',
    createdBy: currentUserId,
    createdByName: currentUserName,
  } as any;

  if (this.isOwnAssignedOnlyRole(user)) {
    cleanData.assignedTo = data.assignedTo ?? currentUserId;
  } else {
    cleanData.assignedTo = data.assignedTo;
  }

  const followUp =
  this.followUpRepository.create(cleanData);

const savedFollowUp =
  await this.saveFollowupWithActivityEvidence(
    followUp,

    'MEETING_FOLLOWUP_CREATED',

    user,
  );

await this.recordMeetingFollowupActivity(
  savedFollowUp,
  'MEETING_FOLLOWUP_CREATED',
  user,
);

return savedFollowUp;
}

private async attachMeetingRatings(
  followups: FollowUp[],
  user: any,
) {
  const meetingIds = [
    ...new Set(
      followups
        .filter(
          (item) =>
            String(item.sourceModule || '')
              .trim()
              .toUpperCase() === 'MEETING',
        )
        .map((item) => Number(item.meetingId))
        .filter(
          (id) =>
            Number.isInteger(id) && id > 0,
        ),
    ),
  ];

  if (meetingIds.length === 0) {
    return followups;
  }

  const linkedMeetings =
    await this.meetingRepository
      .createQueryBuilder('linkedMeeting')
      .select([
        'linkedMeeting.id',
        'linkedMeeting.meetingGroupId',
      ])
      .where(
        'linkedMeeting.id IN (:...meetingIds)',
        { meetingIds },
      )
      .getMany();

  const groupIds = [
    ...new Set(
      linkedMeetings.map(
        (meeting) =>
          meeting.meetingGroupId || meeting.id,
      ),
    ),
  ];

  if (groupIds.length === 0) {
    return followups;
  }

  const latestMeetings =
    await this.meetingRepository
      .createQueryBuilder('meeting')
      .select([
        'meeting.id',
        'meeting.meetingGroupId',
        'meeting.meetingRating',
        'meeting.meetingRatedBy',
        'meeting.meetingRatedAt',
        'meeting.assignedTo',
        'meeting.createdBy',
        'meeting.solarStoreId',
        'meeting.meetingCategory',
      ])
      .distinctOn([
        'COALESCE(meeting.meetingGroupId, meeting.id)',
      ])
      .where(
        'COALESCE(meeting.meetingGroupId, meeting.id) IN (:...groupIds)',
        { groupIds },
      )
      .orderBy(
        'COALESCE(meeting.meetingGroupId, meeting.id)',
        'ASC',
      )
      .addOrderBy('meeting.updatedAt', 'DESC')
      .addOrderBy('meeting.createdAt', 'DESC')
      .addOrderBy('meeting.id', 'DESC')
      .getMany();

  const linkedMeetingMap = new Map(
    linkedMeetings.map((meeting) => [
      meeting.id,
      meeting.meetingGroupId || meeting.id,
    ]),
  );

  const latestMeetingMap = new Map(
    latestMeetings.map((meeting) => [
      meeting.meetingGroupId || meeting.id,
      meeting,
    ]),
  );

  const currentUserId =
    this.getCurrentUserId(user);

    const roles = this.getRoles(user);

  const activeSolarStoreIds = new Set<number>();

  if (roles.includes(UserRole.SOLAR_STORE)) {
    const stores = await this.meetingRepository.manager.query(
      `
        SELECT "id"
        FROM "solar_store"
        WHERE "linkedUserId" = $1
          AND "status" = 'ACTIVE'
          AND "isHidden" = false
      `,
      [currentUserId],
    );

    for (const store of stores) {
      activeSolarStoreIds.add(Number(store.id));
    }
  }

  return followups.map((item) => {
    const source = String(
      item.sourceModule || '',
    ).trim().toUpperCase();

    if (
      source !== 'MEETING' ||
      !item.meetingId
    ) {
      return item;
    }

    const groupId = linkedMeetingMap.get(
      Number(item.meetingId),
    );

    const meeting = groupId
      ? latestMeetingMap.get(groupId)
      : undefined;

    if (!meeting) {
      return item;
    }

    const isOwnMeeting =
      Number(meeting.assignedTo) === currentUserId ||
      Number(meeting.createdBy) === currentUserId;

        const canViewMeetingRating =
      roles.includes(UserRole.SOLAR_STORE)
        ? activeSolarStoreIds.has(
            Number(meeting.solarStoreId),
          )
        : roles.includes(UserRole.OWNER)
          ? true
          : roles.includes(UserRole.SOLAR_FRANCHISE) ||
              roles.includes(UserRole.LEAD_MANAGER)
            ? isOwnMeeting
            : roles.includes(UserRole.MARKETING_HEAD) ||
                roles.includes(UserRole.PROJECT_MANAGER) ||
                roles.includes(UserRole.MEETING_ASSISTANT)
              ? meeting.meetingCategory !== 'SOLARMITER'
              : isOwnMeeting;

    if (!canViewMeetingRating) {
      return item;
    }

    return {
      ...item,
      meeting: {
        id: meeting.id,
        meetingGroupId:
          meeting.meetingGroupId || meeting.id,
        meetingRating:
          meeting.meetingRating ?? null,
        meetingRatedBy:
          meeting.meetingRatedBy ?? null,
        meetingRatedAt:
          meeting.meetingRatedAt ?? null,
        assignedTo:
          meeting.assignedTo ?? null,
        createdBy:
          meeting.createdBy ?? null,
        solarStoreId:
          meeting.solarStoreId ?? null,
      },
    };
  });
}

  async findAll(
  user: any,
  page = 1,
  limit = 50,
  query: any = {},
) {
  const safePage =
    Number(page) > 0 ? Number(page) : 1;

  const safeLimit =
    Number(limit) > 0
      ? Math.min(Number(limit), 100)
      : 50;

  if (this.isProjectManager(user)) {
    return {
      data: [],
      total: 0,
      page: safePage,
      limit: safeLimit,
    };
  }

  const skip =
    (safePage - 1) * safeLimit;

  const qb =
    this.followUpRepository
      .createQueryBuilder('followUp')
      .leftJoinAndSelect(
        'followUp.lead',
        'lead',
      );

  /*
   * Role visibility is applied first.
   * All search, source, status and due filters
   * are then applied to the same query.
   */
  if (this.isSolarStore(user)) {
  const currentUserId = this.getCurrentUserId(user);

  qb.where(
    `"lead"."solarStoreId" IN (
      SELECT "store"."id"
      FROM "solar_store" "store"
      WHERE "store"."linkedUserId" = :currentUserId
        AND "store"."status" = :activeStoreStatus
        AND "store"."isHidden" = false
    )`,
    {
      currentUserId,
      activeStoreStatus: 'ACTIVE',
    },
  );
} else if (this.isMeetingAssistant(user)) {
  qb.where(
    'UPPER(followUp.sourceModule) = :meetingSourceModule',
    {
      meetingSourceModule: 'MEETING',
    },
  );
} else if (
  this.isOwnAssignedOnlyRole(user)
) {
    const currentUserId =
      this.getCurrentUserId(user);

    qb.where(
      new Brackets((roleQb) => {
        roleQb
          .where(
            'followUp.assignedTo = :currentUserId',
            {
              currentUserId,
            },
          )
          .orWhere(
            'followUp.createdBy = :currentUserId',
            {
              currentUserId,
            },
          )
          .orWhere(
            'lead.assignedTo = :currentUserId',
            {
              currentUserId,
            },
          )
          .orWhere(
            'lead.createdBy = :currentUserId',
            {
              currentUserId,
            },
          )
                    .orWhere(
            'lead.originTelecallerId = :currentUserId',
            {
              currentUserId,
            },
          );
      }),
    );
  } else if (!this.isBroadAccessRole(user)) {
    const currentUserId = this.getCurrentUserId(user);

    qb.andWhere(
      'lead.createdBy = :creatorUserId',
      { creatorUserId: currentUserId },
    );
  }

  this.applyFollowupFilters(
    qb,
    query,
  );

  const [data, total] =
    await qb
      .orderBy(
        'followUp.followUpDate',
        'ASC',
      )
      .addOrderBy(
        'followUp.id',
        'ASC',
      )
      .skip(skip)
      .take(safeLimit)
      .getManyAndCount();

    return {
    data: await this.attachMeetingRatings(data, user),
    total,
    page: safePage,
    limit: safeLimit,
  };
}

  async findToday(user: any) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);

  const end = new Date();
  end.setHours(23, 59, 59, 999);

  if (this.isProjectManager(user)) {
    return [];
  }

  if (this.isSolarStore(user)) {
    const currentUserId =
      this.getCurrentUserId(user);

    const data = await this.followUpRepository
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.lead', 'lead')
      .where(
        'followUp.followUpDate BETWEEN :start AND :end',
        { start, end },
      )
      .andWhere(
        `"lead"."solarStoreId" IN (
          SELECT "store"."id"
          FROM "solar_store" "store"
          WHERE "store"."linkedUserId" = :currentUserId
            AND "store"."status" = :activeStoreStatus
            AND "store"."isHidden" = false
        )`,
        {
          currentUserId,
          activeStoreStatus: 'ACTIVE',
        },
      )
      .orderBy('followUp.followUpDate', 'ASC')
      .getMany();

    return this.attachMeetingRatings(data, user);
  }

  if (this.isMeetingAssistant(user)) {
    const data = await this.followUpRepository.find({
      where: {
        sourceModule: 'MEETING',
        followUpDate: Between(start, end),
      },
      relations: ['lead'],
      order: { followUpDate: 'ASC' },
    });

    return this.attachMeetingRatings(data, user);
  }

  if (this.isOwnAssignedOnlyRole(user)) {
    const currentUserId =
      this.getCurrentUserId(user);

    const data = await this.followUpRepository
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.lead', 'lead')
      .where(
        'followUp.followUpDate BETWEEN :start AND :end',
        { start, end },
      )
      .andWhere(
        '(followUp.assignedTo = :currentUserId OR followUp.createdBy = :currentUserId OR lead.assignedTo = :currentUserId OR lead.createdBy = :currentUserId OR lead.originTelecallerId = :currentUserId)',
        { currentUserId },
      )
      .orderBy('followUp.followUpDate', 'ASC')
      .getMany();

    return this.attachMeetingRatings(data, user);
  }

  const data = await this.followUpRepository.find({
    where: {
      followUpDate: Between(start, end),
    },
    relations: ['lead'],
    order: { followUpDate: 'ASC' },
  });

  return this.attachMeetingRatings(data, user);
}

  async findOverdue(user: any, page = 1, limit = 20) {
  if (this.isProjectManager(user)) {
    return { data: [], total: 0, page, limit };
  }

  const safePage = Number(page) > 0 ? Number(page) : 1;
  const safeLimit = Number(limit) > 0 ? Math.min(Number(limit), 50) : 20;
  const skip = (safePage - 1) * safeLimit;

  const todayStart = new Date();
todayStart.setHours(0, 0, 0, 0);

const qb = this.followUpRepository
  .createQueryBuilder('followUp')
  .leftJoinAndSelect(
    'followUp.lead',
    'lead',
  )
  .where(
    'followUp.followUpDate < :todayStart',
    {
      todayStart,
    },
  )
  .andWhere(
    'followUp.status = :status',
    {
      status: FollowUpStatus.PENDING,
    },
  );

  if (this.isSolarStore(user)) {
  const currentUserId = this.getCurrentUserId(user);

  qb.andWhere(
    `"lead"."solarStoreId" IN (
      SELECT "store"."id"
      FROM "solar_store" "store"
      WHERE "store"."linkedUserId" = :currentUserId
        AND "store"."status" = :activeStoreStatus
        AND "store"."isHidden" = false
    )`,
    {
      currentUserId,
      activeStoreStatus: 'ACTIVE',
    },
  );
} else if (this.isMeetingAssistant(user)) {
  qb.andWhere('followUp.sourceModule = :sourceModule', {
    sourceModule: 'MEETING',
  });
} else if (this.isOwnAssignedOnlyRole(user)) {
    const currentUserId = this.getCurrentUserId(user);

    qb.andWhere(
      '(followUp.assignedTo = :currentUserId OR followUp.createdBy = :currentUserId OR lead.assignedTo = :currentUserId OR lead.createdBy = :currentUserId OR lead.originTelecallerId = :currentUserId)',
      { currentUserId },
    );
  }

  const [data, total] = await qb
    .orderBy('followUp.followUpDate', 'ASC')
    .skip(skip)
    .take(safeLimit)
    .getManyAndCount();

    return {
    data: await this.attachMeetingRatings(data, user),
    total,
    page: safePage,
    limit: safeLimit,
  };
}

    async findOne(id: number, user: any) {
    const followUp =
      await this.getAccessibleFollowUp(id, user);

    const [data] =
      await this.attachMeetingRatings(
        [followUp],
        user,
      );

    return data;
  }

  async update(id: number, data: Partial<FollowUp>, user: any) {
    const followUp = await this.getAccessibleFollowUp(id, user);

    const previousNote =
  String(followUp.note || '').trim();

const previousFollowupDate =
  new Date(followUp.followUpDate).getTime();

const previousFollowupStatus =
  followUp.status;

if (!this.canManageFollowups(user)) {
  throw new ForbiddenException(
    'You have read-only access to this follow-up',
  );
}

if (data.note !== undefined) {
      followUp.note = data.note;
    }

    if (data.followUpDate !== undefined) {
      followUp.followUpDate = new Date(data.followUpDate);
    }

        if (data.status !== undefined) {
      const previousStatus = followUp.status;

      if (
        data.status === FollowUpStatus.COMPLETED &&
        previousStatus !== FollowUpStatus.COMPLETED
      ) {
        followUp.completedBy = Number(user.id);
        followUp.completedAt = new Date();
      }

      if (
        data.status !== FollowUpStatus.COMPLETED &&
        previousStatus === FollowUpStatus.COMPLETED
      ) {
        followUp.completedBy = null;
        followUp.completedAt = null;
      }

      followUp.status = data.status;
    }

    if (this.isOwnAssignedOnlyRole(user) && data.assignedTo !== undefined) {
      delete data.assignedTo;
    }

  const followupActivityChanged =
  previousNote !==
    String(followUp.note || '').trim() ||

  previousFollowupDate !==
    new Date(
      followUp.followUpDate,
    ).getTime() ||

  previousFollowupStatus !==
    followUp.status;

const activityType =
  !followupActivityChanged
    ? null
    : followUp.status ===
        FollowUpStatus.COMPLETED &&
      previousFollowupStatus !==
        FollowUpStatus.COMPLETED
      ? 'MEETING_FOLLOWUP_COMPLETED'
      : 'MEETING_FOLLOWUP_UPDATED';

const updatedFollowUp =
  await this.saveFollowupWithActivityEvidence(
    followUp,

    activityType,

    user,
  );

if (activityType) {
  await this.recordMeetingFollowupActivity(
    updatedFollowUp,

    activityType,

    user,
  );
}

    if (data.followUpDate !== undefined) {
      await this.leadRepository
        .createQueryBuilder()
        .update(Lead)
        .set({ nextFollowUpDate: followUp.followUpDate })
        .where('id = :leadId', { leadId: followUp.leadId })
        .execute();
    }

    return updatedFollowUp;
  }

  async markCompleted(id: number, user: any) {
    const followUp = await this.getAccessibleFollowUp(id, user);

if (!this.canManageFollowups(user)) {
  throw new ForbiddenException(
    'You have read-only access to this follow-up',
  );
}

const wasAlreadyCompleted =
  followUp.status ===
  FollowUpStatus.COMPLETED;

    if (followUp.status !== FollowUpStatus.COMPLETED) {
      followUp.completedBy = Number(user.id);
      followUp.completedAt = new Date();
    }

    followUp.status = FollowUpStatus.COMPLETED;

   const savedFollowUp =
  await this.saveFollowupWithActivityEvidence(
    followUp,

    wasAlreadyCompleted
      ? null
      : 'MEETING_FOLLOWUP_COMPLETED',

    user,
  );

if (!wasAlreadyCompleted) {
  await this.recordMeetingFollowupActivity(
    savedFollowUp,
    'MEETING_FOLLOWUP_COMPLETED',
    user,
  );
}

return savedFollowUp;
  }

    async assignFiltered(
  body: {
    assignedTo: number;
    name?: string;
    phone?: string;
    leadPotential?: string;
    city?: string;
    zone?: string;
    limit?: number;
  },
  user: any,
) {
    if (!this.isOwner(user) && !this.isLeadManager(user) && !this.isTelecallingManager(user)) {
      throw new ForbiddenException(
        'Only owner, lead manager, or telecalling manager can bulk assign followups',
      );
    }


    const assignedTo = Number(body.assignedTo);
    const requestedLimit = Number(body.limit || 0);

    if (
      !Number.isSafeInteger(assignedTo) ||
      assignedTo <= 0 ||
      assignedTo > 2147483647
    ) {
      throw new BadRequestException(
        'Valid Lead Manager is required',
      );
    }

    if (
      !Number.isSafeInteger(requestedLimit) ||
      requestedLimit < 0
    ) {
      throw new BadRequestException(
        'Invalid assignment limit',
      );
    }

    const actorId = Number(
      user?.id ?? user?.sub,
    );

    const restrictedManager =
      this.isLeadManager(user) &&
      !this.isOwner(user);

    if (
      !Number.isSafeInteger(actorId) ||
      actorId <= 0
    ) {
      throw new ForbiddenException(
        'Authenticated user is required',
      );
    }

    return this.followUpRepository.manager
      .transaction(async (manager) => {
        const followupRepo =
          manager.getRepository(FollowUp);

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
          !target.roles?.includes(UserRole.LEAD_MANAGER)
        ) {
          throw new BadRequestException(
            'Selected user must be an active Lead Manager',
          );
        }

        const name = String(
          body.name || '',
        ).trim().toLowerCase();

        const phone = String(
          body.phone || '',
        ).trim().toLowerCase();

        const leadPotential = String(
          body.leadPotential || '',
        ).trim().toUpperCase();

        const city = String(
          body.city || '',
        ).trim().toLowerCase();

        const zone = String(
          body.zone || '',
        ).trim().toLowerCase();

        const qb = followupRepo
          .createQueryBuilder('followUp')
          .leftJoinAndSelect(
            'followUp.lead',
            'lead',
          )
          .where(
            'followUp.status = :pendingStatus',
            {
              pendingStatus:
                FollowUpStatus.PENDING,
            },
          );

        if (restrictedManager) {
          qb.andWhere(
            'followUp.assignedTo = :actorId',
            { actorId },
          );

          qb.andWhere(
            `(
              followUp."leadId" IS NULL
              OR (
                (
                  lead."assignedTo" = :actorId
                  OR lead."createdBy" = :actorId
                )
                AND EXISTS (
                  SELECT 1
                  FROM lead_category_manager mapping
                  WHERE mapping."categoryId" =
                    lead."categoryId"
                    AND mapping."userId" = :actorId
                    AND mapping."isActive" = true
                )
              )
            )`,
          );
        }

        if (name) {
          qb.andWhere(
            "LOWER(COALESCE(lead.name, '')) LIKE :name",
            { name: '%' + name + '%' },
          );
        }

        if (phone) {
          qb.andWhere(
            "LOWER(COALESCE(lead.phone, '')) LIKE :phone",
            { phone: '%' + phone + '%' },
          );
        }

        if (leadPotential) {
          qb.andWhere(
            "UPPER(COALESCE(lead.potential::text, '')) = :leadPotential",
            { leadPotential },
          );
        }

        if (city) {
          qb.andWhere(
            "LOWER(COALESCE(lead.city, '')) LIKE :city",
            { city: '%' + city + '%' },
          );
        }

        if (zone) {
          qb.andWhere(
            "LOWER(COALESCE(lead.zone, '')) LIKE :zone",
            { zone: '%' + zone + '%' },
          );
        }

        let matched = await qb
          .orderBy('followUp.followUpDate', 'ASC')
          .addOrderBy('followUp.id', 'ASC')
          .getMany();

        if (requestedLimit > 0) {
          matched = matched.slice(
            0,
            requestedLimit,
          );
        }

        if (!matched.length) {
          return {
            message:
              'No followups found for selected filters',
            updatedFollowups: 0,
            updatedLeads: 0,
          };
        }

        const leadIds = [
          ...new Set(
            matched
              .map((item) => Number(item.leadId))
              .filter(
                (id) =>
                  Number.isInteger(id) &&
                  id > 0,
              ),
          ),
        ].sort((a, b) => a - b);

        const followupIds = matched
          .map((item) => item.id)
          .sort((a, b) => a - b);

        // Always lock leads before followups.
        const lockedLeads = leadIds.length
          ? await manager
              .getRepository(Lead)
              .createQueryBuilder('lead')
              .where(
                'lead.id IN (:...leadIds)',
                { leadIds },
              )
              .orderBy('lead.id', 'ASC')
              .setLock('pessimistic_write')
              .getMany()
          : [];

        if (lockedLeads.length !== leadIds.length) {
          throw new BadRequestException(
            'Linked lead records changed. Refresh and try again.',
          );
        }

        const categoryIds = [
          ...new Set(
            lockedLeads
              .map((lead) => lead.categoryId)
              .filter(
                (id): id is number =>
                  id != null,
              ),
          ),
        ].sort((a, b) => a - b);

        for (const categoryId of categoryIds) {
          await manager
            .getRepository(LeadCategory)
            .findOne({
              where: { id: categoryId },
              lock: {
                mode: 'pessimistic_read',
              },
            });
        }

        if (restrictedManager && lockedLeads.length) {
          const mappings = categoryIds.length
            ? await manager
                .getRepository(LeadCategoryManager)
                .find({
                  where: {
                    categoryId: In(categoryIds),
                    userId: actorId,
                    isActive: true,
                  },
                })
            : [];

          const accessibleCategories = new Set(
            mappings.map(
              (mapping) => mapping.categoryId,
            ),
          );

          for (const lead of lockedLeads) {
            if (
              lead.categoryId == null ||
              !accessibleCategories.has(
                lead.categoryId,
              ) ||
              (
                lead.assignedTo !== actorId &&
                lead.createdBy !== actorId
              )
            ) {
              throw new ForbiddenException(
                'Linked lead is outside your category or ownership access',
              );
            }
          }
        }

        for (const categoryId of [
          ...new Set(
            lockedLeads.map(
              (lead) => lead.categoryId ?? null,
            ),
          ),
        ]) {
          await this.leadAssignmentService
            .getEligibleTarget(
              manager,
              assignedTo,
              categoryId,
              true,
            );
        }

        const lockedFollowups =
          await followupRepo
            .createQueryBuilder('followUp')
            .where(
              'followUp.id IN (:...followupIds)',
              { followupIds },
            )
            .orderBy('followUp.id', 'ASC')
            .setLock('pessimistic_write')
            .getMany();

        const previousFollowups = new Map(
          matched.map(
            (item) => [item.id, item],
          ),
        );

        if (
          lockedFollowups.length !== followupIds.length ||
          lockedFollowups.some((item) => {
            const previous =
              previousFollowups.get(item.id);

            return (
              !previous ||
              item.status !== FollowUpStatus.PENDING ||
              item.assignedTo !== previous.assignedTo ||
              item.leadId !== previous.leadId ||
              (
                restrictedManager &&
                item.assignedTo !== actorId
              )
            );
          })
        ) {
          throw new BadRequestException(
            'Followups changed. Refresh and try again.',
          );
        }

        const operationKey = randomUUID();

        let updatedLeads = 0;

        for (const lead of lockedLeads) {
          const result =
            await this.leadAssignmentService.assignLead(
              manager,
              lead.id,
              assignedTo,
              {
                assignmentType:
                  LeadAssignmentType.FOLLOWUP_ASSIGNMENT,
                actor: user,
                operationKey,
                expectedFromUserId:
                  lead.assignedTo ?? null,
                requireLeadManager: true,

                // Only the explicitly selected
                // followups are reassigned here.
                transferPendingFollowups: false,

                remarks:
                  'Ownership changed through filtered followup assignment',
              },
            );

          if (result.changed) {
            updatedLeads++;
          }
        }

        await followupRepo.update(
          followupIds,
          { assignedTo },
        );

        return {
          message:
            'Filtered followups assigned successfully',
          updatedFollowups: followupIds.length,
          updatedLeads,
          operationKey,
        };
      });
  }

  async getConvertToMeetingData(id: number, user: any) {
    const followUp = await this.getAccessibleFollowUp(id, user);

    return {
      followupId: followUp.id,
      leadId: followUp.leadId,
      assignedTo: followUp.assignedTo,
      followUpDate: followUp.followUpDate,
      note: followUp.note || '',
      lead: followUp.lead
        ? {
            id: followUp.lead.id,
            name: followUp.lead.name,
            phone: followUp.lead.phone,
            city: (followUp.lead as any).city || '',
            assignedTo: (followUp.lead as any).assignedTo,
            createdByName: (followUp.lead as any).createdByName || '',
          }
        : null,
    };
  }
async findByDate(date: string, user: any) {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);

  const end = new Date(date);
  end.setHours(23, 59, 59, 999);

  if (this.isProjectManager(user)) {
    return [];
  }

  if (this.isSolarStore(user)) {
    const currentUserId =
      this.getCurrentUserId(user);

    const data = await this.followUpRepository
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.lead', 'lead')
      .where(
        'followUp.followUpDate BETWEEN :start AND :end',
        { start, end },
      )
      .andWhere(
        `"lead"."solarStoreId" IN (
          SELECT "store"."id"
          FROM "solar_store" "store"
          WHERE "store"."linkedUserId" = :currentUserId
            AND "store"."status" = :activeStoreStatus
            AND "store"."isHidden" = false
        )`,
        {
          currentUserId,
          activeStoreStatus: 'ACTIVE',
        },
      )
      .orderBy('followUp.followUpDate', 'ASC')
      .getMany();

    return this.attachMeetingRatings(data, user);
  }

  if (this.isOwnAssignedOnlyRole(user)) {
    const currentUserId =
      this.getCurrentUserId(user);

    const data = await this.followUpRepository
      .createQueryBuilder('followUp')
      .leftJoinAndSelect('followUp.lead', 'lead')
      .where(
        'followUp.followUpDate BETWEEN :start AND :end',
        { start, end },
      )
      .andWhere(
        '(followUp.assignedTo = :currentUserId OR followUp.createdBy = :currentUserId OR lead.assignedTo = :currentUserId OR lead.createdBy = :currentUserId OR lead.originTelecallerId = :currentUserId)',
        { currentUserId },
      )
      .orderBy('followUp.followUpDate', 'ASC')
      .getMany();

    return this.attachMeetingRatings(data, user);
  }

  const data = await this.followUpRepository.find({
    where: {
      followUpDate: Between(start, end),
    },
    relations: ['lead'],
    order: { followUpDate: 'ASC' },
  });

  return this.attachMeetingRatings(data, user);
}

}