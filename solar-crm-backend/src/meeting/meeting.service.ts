import {
  MeetingSiteVisitFeedback,
} from '../whatsapp/meeting-site-visit-feedback.entity';
import { MeetingType } from './meeting.entity';
import { MeetingSiteVisitFeedbackService } from '../whatsapp/meeting-site-visit-feedback.service';
import { MeetingGeographyService } from '../meeting-accountability/meeting-geography.service';

import {
  MeetingVerification,
  MeetingVerificationStatus,
} from './meeting-verification.entity';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Inject,
  forwardRef,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  EntityManager,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { createClient } from '@supabase/supabase-js';
import {
  randomUUID,
  createHmac,
  timingSafeEqual,
} from 'crypto';
import {
  Meeting,
  MeetingCategory,
  MeetingStatus,
} from './meeting.entity';
import { FollowUp } from '../followup/follow-up.entity';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { User, UserRole } from '../users/user.entity';
import { Lead } from '../leads/lead.entity';
import { SolarStore, SolarStoreStatus } from '../solar-store/solar-store.entity';
import { ProjectService } from '../project/project.service';
import { MeetingReviewRemark } from './meeting-review-remark.entity';
import {
  SolarMitraReferral,
  SolarMitraReferralStatus,
} from '../solar-mitra/solar-mitra-referral.entity';

import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StaffMember } from '../staff/staff-member.entity';
import { Cron } from '@nestjs/schedule';
import { StaffPushNotificationService } from '../push-notification/staff-push-notification.service';
import {
  MeetingAssignmentService,
} from '../meeting-accountability/meeting-assignment.service';

import {
  MeetingActivityEventService,
} from '../meeting-accountability/meeting-activity-event.service';

import {
  MeetingAssignmentNotificationService,
} from '../meeting-accountability/meeting-assignment-notification.service';

@Injectable()
export class MeetingService {

  private readonly accountabilityLogger =
  new Logger('MeetingAccountability');

  private createMeetingContactToken(meeting: Meeting): string {
  const secret = process.env.MEETING_CONTACT_LINK_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'MEETING_CONTACT_LINK_SECRET is not configured securely',
    );
  }

  const scheduledAt = new Date(meeting.scheduledAt).getTime();

  if (!Number.isFinite(scheduledAt)) {
    throw new Error('Invalid meeting schedule');
  }

  // Valid until 24 hours after the scheduled appointment.
  const expiresAt = scheduledAt + 24 * 60 * 60 * 1000;

  const payload = Buffer.from(
    JSON.stringify({
      id: meeting.id,
      scheduledAt,
      expiresAt,
    }),
  ).toString('base64url');

  const signature = createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');

  return `${payload}.${signature}`;
}

async getPublicMeetingManagerContact(token: string) {
  const secret = process.env.MEETING_CONTACT_LINK_SECRET;

  if (!secret || secret.length < 32) {
    throw new NotFoundException('Contact link unavailable');
  }

  if (
    !token ||
    token.length > 1024 ||
    !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)
  ) {
    throw new NotFoundException('Invalid contact link');
  }

  const [payload, signature] = token.split('.');

  const expectedSignature = createHmac('sha256', secret)
    .update(payload)
    .digest();

  const providedSignature = Buffer.from(
    signature,
    'base64url',
  );

  if (
    providedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(providedSignature, expectedSignature)
  ) {
    throw new NotFoundException('Invalid contact link');
  }

  let data: {
    id: number;
    scheduledAt: number;
    expiresAt: number;
  };

  try {
    data = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    );
  } catch {
    throw new NotFoundException('Invalid contact link');
  }

  if (
    !Number.isSafeInteger(data.id) ||
    data.id <= 0 ||
    !Number.isFinite(data.scheduledAt) ||
    !Number.isFinite(data.expiresAt) ||
    Date.now() > data.expiresAt
  ) {
    throw new NotFoundException('Contact link expired or invalid');
  }

  const meeting = await this.meetingRepository.findOne({
    where: { id: data.id },
  });

  if (
    !meeting ||
    ![
      MeetingStatus.SCHEDULED,
      MeetingStatus.RESCHEDULED,
    ].includes(meeting.status) ||
    new Date(meeting.scheduledAt).getTime() !== data.scheduledAt
  ) {
    throw new NotFoundException('Appointment is no longer available');
  }

  /*
 * Reject older meeting versions when a newer
 * record exists in the same meeting group.
 */
if (meeting.meetingGroupId != null) {
  const newerMeeting = await this.meetingRepository
    .createQueryBuilder('newer')
    .where(
      'newer.meetingGroupId = :groupId',
      { groupId: meeting.meetingGroupId },
    )
    .andWhere('newer.id != :currentMeetingId', {
  currentMeetingId: meeting.id,
})
    .andWhere(
      `(
        newer.createdAt > :createdAt
        OR (
          newer.createdAt = :createdAt
          AND newer.id > :meetingId
        )
      )`,
      {
        createdAt: meeting.createdAt,
        meetingId: meeting.id,
      },
    )
    .getOne();

  if (newerMeeting) {
    throw new NotFoundException(
      'Appointment link is no longer valid',
    );
  }
}

  const managerId = Number(meeting.assignedTo || 0);

  const staffMember =
    managerId > 0
      ? await this.staffMemberRepository.findOne({
          where: {
            linkedUserId: managerId,
            isActive: true,
          },
          order: { id: 'DESC' },
        })
      : null;

  const managerName =
    String(meeting.assignedToName || '').trim() ||
    String(staffMember?.fullName || '').trim() ||
    'Aditya Solars Team';

  const managerPhone =
    String(staffMember?.mobile || '').replace(/[^\d+]/g, '');

  return {
    managerName,
    managerPhone: /^\+?\d{10,15}$/.test(managerPhone)
      ? managerPhone
      : null,
  };
}
  constructor(
    private readonly meetingGeographyService: MeetingGeographyService,

   @InjectRepository(Meeting)
  private readonly meetingRepository: Repository<Meeting>,

  @InjectRepository(User)
  private readonly userRepository: Repository<User>,

  @InjectRepository(Lead)
private readonly leadRepository: Repository<Lead>,

@InjectRepository(SolarStore)
private readonly solarStoreRepository: Repository<SolarStore>,

@InjectRepository(StaffMember)
private readonly staffMemberRepository: Repository<StaffMember>,

  @InjectRepository(MeetingVerification)
  private readonly meetingVerificationRepository:
    Repository<MeetingVerification>,

  @InjectRepository(MeetingReviewRemark)
  private readonly meetingReviewRemarkRepository:
    Repository<MeetingReviewRemark>,

    @InjectRepository(SolarMitraReferral)
private readonly solarMitraReferralRepository:
  Repository<SolarMitraReferral>,

  @Inject(forwardRef(() => ProjectService))
  private readonly projectService: ProjectService,

  private readonly whatsappService: WhatsappService,

  private readonly meetingSiteVisitFeedbackService:
    MeetingSiteVisitFeedbackService,

  private readonly staffPushNotificationService:
  StaffPushNotificationService,

  @Inject(forwardRef(() => MeetingAssignmentService))
private readonly meetingAssignmentService:
  MeetingAssignmentService,

  private readonly meetingActivityEventService:
  MeetingActivityEventService,

  private readonly meetingAssignmentNotificationService:
  MeetingAssignmentNotificationService,
) {}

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

  private getCurrentUserId(user: any): number {
    return Number(user?.id ?? user?.sub);
  }

    normalizeMeetingRating(value: any): number | null {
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
        'Meeting rating must be a whole number between 1 and 10',
      );
    }

    const numericValue = Number(value);

    if (
      !Number.isInteger(numericValue) ||
      numericValue < 1 ||
      numericValue > 10
    ) {
      throw new BadRequestException(
        'Meeting rating must be a whole number between 1 and 10',
      );
    }

    return numericValue;
  }

  private getCurrentUserName(user: any): string {
    return user?.name || user?.email || 'Unknown User';
  }

  private isOwner(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.OWNER]);
  }

  private isLeadManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.LEAD_MANAGER]);
  }

  private isTelecallingManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.TELECALLING_MANAGER]);
  }

  private isTelecallingAssistant(user: any): boolean {
  return this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any]);
}

private isSolarFranchise(user: any): boolean {
  return this.hasAnyRole(user, ['SOLAR_FRANCHISE' as any]);
}

private isSolarStore(user: any): boolean {
  return this.hasAnyRole(user, [UserRole.SOLAR_STORE]);
}

private async getAuthenticatedSolarStore(
  user: any,
): Promise<SolarStore> {
  if (!this.isSolarStore(user)) {
    throw new ForbiddenException(
      'Solar Store access is required',
    );
  }

  const currentUserId = this.getCurrentUserId(user);

  if (!Number.isInteger(currentUserId) || currentUserId <= 0) {
    throw new ForbiddenException(
      'Invalid Solar Store user',
    );
  }

  const store = await this.solarStoreRepository.findOne({
    where: {
      linkedUserId: currentUserId,
    },
  });

  if (
    !store ||
    store.status !== 'ACTIVE' ||
    store.isHidden
  ) {
    throw new ForbiddenException(
      'Solar Store is inactive, blocked, or unavailable',
    );
  }

  return store;
}

  private isMarketingHead(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.MARKETING_HEAD]);
  }

  private isMeetingManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.MEETING_MANAGER]);
  }

  private isMeetingAssistant(user: any): boolean {
  return this.hasAnyRole(user, [UserRole.MEETING_ASSISTANT]);
}

  private canModifyMeeting(meeting: Meeting, user: any): boolean {
  const currentUserId = this.getCurrentUserId(user);

  if (this.isSolarStore(user)) {
  const currentUserId = this.getCurrentUserId(user);

  return (
    Number.isInteger(currentUserId) &&
    currentUserId > 0 &&
    Number(meeting.solarStoreId) > 0 &&
    Number(meeting.createdBy) === currentUserId
  );
}

if (this.isOwner(user)) return true;

if (this.isSolarFranchise(user)) {
    return (
      Number(meeting.createdBy) === currentUserId ||
      Number(meeting.assignedTo) === currentUserId
    );
  }

  if (this.isMeetingAssistant(user)) return true;

  if (this.isMeetingManager(user) && meeting.assignedTo === currentUserId) {
    return true;
  }

  return false;
}

private assertCanModifyMeeting(meeting: Meeting, user: any) {
  if (!this.canModifyMeeting(meeting, user)) {
    throw new ForbiddenException(
      'You can view this meeting, but only the assigned meeting manager or owner can modify it',
    );
  }
}

  private isProjectManager(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.PROJECT_MANAGER]);
  }

  private isProjectExecutive(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.PROJECT_EXECUTIVE]);
  }

  private isTelecaller(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.TELECALLER]);
  }

  private isLeadExecutive(user: any): boolean {
    return this.hasAnyRole(user, [UserRole.LEAD_EXECUTIVE]);
  }

  private isBroadMeetingAccessRole(user: any): boolean {
    return (
  this.isOwner(user) ||
  this.isMarketingHead(user) ||
  this.isProjectManager(user) ||
  this.isMeetingAssistant(user)
);
  }

  private isOwnMeetingRole(user: any): boolean {
  return (
    this.hasAnyRole(user, [
      UserRole.MEETING_MANAGER,
      UserRole.PROJECT_EXECUTIVE,
      UserRole.TELECALLER,
      UserRole.LEAD_EXECUTIVE,
      UserRole.LEAD_MANAGER,
    ]) ||
    this.isTelecallingAssistant(user) ||
    this.isSolarFranchise(user)
  );
}

private normalizeMeetingMobile(value: any): string {
  const digits = String(value || '')
    .replace(/[^0-9]/g, '');

  if (!digits) {
    return '';
  }

  /*
   * Indian numbers may arrive as:
   * 9876543210
   * 919876543210
   * 09876543210
   *
   * The final 10 digits identify the actual mobile number.
   */
  return digits.length > 10
    ? digits.slice(-10)
    : digits;
}

private assertNoGeographicalOverride(
    payload: any,
  ): void {

    const protectedFields = [
      'locationServiceId',
      'locationPlaceId',
      'locationCityKey',
    ];

    const attemptedOverride =
      protectedFields.some(
        (field) =>
          Object.prototype.hasOwnProperty.call(
            payload || {},
            field,
          ),
      );

    if (attemptedOverride) {
      throw new BadRequestException(
        'Confirmed meeting location cannot be changed through ordinary meeting updates.',
      );
    }
  }

  private async assertNoDuplicateMeetingMobile(
  mobile: any,
  tx?: EntityManager,
): Promise<void> {
  const normalizedMobile =
    this.normalizeMeetingMobile(mobile);

  if (!normalizedMobile) {
    return;
  }

  if (tx) {
    await tx.query(
      `SELECT pg_advisory_xact_lock(
        hashtext($1::text)::bigint
      )`,
      [`telecalling-meeting:${normalizedMobile}`],
    );
  }

  const existingMeeting =
    await (
      tx
        ? tx.getRepository(Meeting)
        : this.meetingRepository
    )
      .createQueryBuilder('meeting')
      .where(
        `
          RIGHT(
            REGEXP_REPLACE(
              COALESCE(meeting.mobile, ''),
              '[^0-9]',
              '',
              'g'
            ),
            10
          ) = :normalizedMobile
        `,
        {
          normalizedMobile,
        },
      )
      .orderBy(
        'meeting.updatedAt',
        'DESC',
      )
      .addOrderBy(
        'meeting.id',
        'DESC',
      )
      .getOne();

  if (!existingMeeting) {
    return;
  }

  throw new BadRequestException(
    [
      `A meeting already exists for mobile number ${normalizedMobile}.`,
      `Meeting ID: ${existingMeeting.id}.`,
      `Customer: ${existingMeeting.customerName || '-'}.`,
      `Status: ${existingMeeting.status || '-'}.`,
      `Assigned To: ${
        existingMeeting.assignedToName ||
        existingMeeting.assignedTo ||
        'Unassigned'
      }.`,
      'Please open the existing meeting instead of creating a duplicate.',
    ].join(' '),
  );
}

  private normalizeDecimal(value: any): number | undefined {
    if (value === undefined || value === null || value === '') {
      return undefined;
    }

    const numericValue = Number(value);

    if (Number.isNaN(numericValue)) {
      return undefined;
    }

    return numericValue;
  }

  private applyRoleVisibility(qb: any, user: any) {
  const currentUserId = this.getCurrentUserId(user);

  if (this.isSolarStore(user)) {
  qb.andWhere(
    `"meeting"."solarStoreId" IN (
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

  return qb;
}

if (this.isOwner(user)) {
  return qb;
}

if (this.isSolarFranchise(user)) {
    qb.andWhere(
      '(meeting.assignedTo = :currentUserId OR meeting.createdBy = :currentUserId)',
      { currentUserId },
    );
    return qb;
  }

  if (this.isLeadManager(user)) {
    qb.andWhere(
      '(meeting.assignedTo = :currentUserId OR meeting.createdBy = :currentUserId)',
      { currentUserId },
    );
    return qb;
  }

  if (this.isBroadMeetingAccessRole(user)) {
    qb.andWhere(
      `(meeting.meetingCategory IS NULL OR meeting.meetingCategory != :solarMiterCategory)`,
      { solarMiterCategory: MeetingCategory.SOLARMITER },
    );
    return qb;
  }

  if (this.isOwnMeetingRole(user)) {
    qb.andWhere(
      '(meeting.assignedTo = :currentUserId OR meeting.createdBy = :currentUserId)',
      { currentUserId },
    );
  }

  return qb;
}

  private getMeetingGroupKey(meeting: Meeting): number {
    return meeting.meetingGroupId || meeting.id;
  }

  private pickLatestMeetings(meetings: Meeting[]): Meeting[] {
    const latestMap = new Map<number, Meeting>();

    for (const meeting of meetings) {
      const key = this.getMeetingGroupKey(meeting);
      const existing = latestMap.get(key);

      if (!existing) {
        latestMap.set(key, meeting);
        continue;
      }

      const meetingUpdatedAt = new Date(meeting.updatedAt).getTime();
      const existingUpdatedAt = new Date(existing.updatedAt).getTime();

      if (meetingUpdatedAt > existingUpdatedAt) {
        latestMap.set(key, meeting);
        continue;
      }

      if (
        meetingUpdatedAt === existingUpdatedAt &&
        new Date(meeting.createdAt).getTime() > new Date(existing.createdAt).getTime()
      ) {
        latestMap.set(key, meeting);
      }
    }

    return Array.from(latestMap.values()).sort(
      (a, b) =>
        new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
    );
  }

  private async getAccessibleMeeting(id: number, user: any): Promise<Meeting> {
    const meeting = await this.meetingRepository.findOne({
      where: { id },
    });

    if (!meeting) {
      throw new NotFoundException(`Meeting with ID ${id} not found`);
    }

    if (this.isSolarStore(user)) {
  const store = await this.getAuthenticatedSolarStore(user);

  if (
    meeting.solarStoreId === null ||
    meeting.solarStoreId === undefined ||
    Number(meeting.solarStoreId) !== Number(store.id)
  ) {
    throw new ForbiddenException(
      'You can only access meetings belonging to your Solar Store',
    );
  }

  return meeting;
}

if (this.isOwner(user)) {
  return meeting;
}

if (this.isSolarFranchise(user)) {
  const currentUserId = this.getCurrentUserId(user);

  if (
    Number(meeting.assignedTo) !== currentUserId &&
    Number(meeting.createdBy) !== currentUserId
  ) {
    throw new ForbiddenException(
      'You can only access your own franchise meetings',
    );
  }

  return meeting;
}

if (this.isBroadMeetingAccessRole(user)) {
  if (meeting.meetingCategory === MeetingCategory.SOLARMITER) {
    throw new ForbiddenException(
      'Solar Franchise meetings are visible only to owner and the franchise user',
    );
  }

  return meeting;
}

    if (this.isOwnMeetingRole(user)) {
      const currentUserId = this.getCurrentUserId(user);

      if (
        meeting.assignedTo !== currentUserId &&
        meeting.createdBy !== currentUserId
      ) {
        throw new ForbiddenException(
          'You can only access your own related meetings',
        );
      }

      return meeting;
    }

    return meeting;
  }

  private async recordSavedMeetingActivity(
  meeting: Meeting,
  activityType: string,
  user: any,
): Promise<void> {
  if (
    Number(meeting.assignedTo) !==
    this.getCurrentUserId(user)
  ) {
    return;
  }

  try {
    await this.meetingAssignmentService
      .recordMeetingActivity(
        {
          meetingId: meeting.id,

          activityType,

          referenceType: 'MEETING',

          referenceId: meeting.id,

          activityAt: new Date(),
        },
        user,
      );
  } catch (error: unknown) {
    this.accountabilityLogger.error(
      `Meeting ${meeting.id} activity recording failed: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`,
    );
  }
}

private getMeetingActivityType(
  previous: Meeting,
  current: Meeting,
): string | null {
  if (
    Number(previous.assignedTo) !==
    Number(current.assignedTo)
  ) {
    return null;
  }

  if (
    previous.status !== current.status
  ) {
    return `MEETING_STATUS_${current.status}`;
  }

  if (
    new Date(previous.scheduledAt).getTime() !==
    new Date(current.scheduledAt).getTime()
  ) {
    return 'MEETING_RESCHEDULED';
  }

  if (
    String(previous.gpsPhotoUrl || '') !==
      String(current.gpsPhotoUrl || '') &&
    current.gpsPhotoUrl
  ) {
    return 'MEETING_GPS_PHOTO_ADDED';
  }

  if (
    String(previous.audioUrl || '') !==
      String(current.audioUrl || '') &&
    current.audioUrl
  ) {
    return 'MEETING_AUDIO_ADDED';
  }

  const fields = [
    'notes',
    'reason',
    'outcome',
    'nextAction',
    'managerRemarks',
    'siteObservation',
    'customerName',
    'mobile',
    'address',
    'gpsAddress',
    'gpsLatitude',
    'gpsLongitude',
    'meetingType',
    'panelGivenToCustomerKw',
    'panelOffered',
    'inverterCapacityKw',
    'inverterOffered',
    'structureKw',
    'structureOffered',
    'proposedSystemKw',
    'meetingCount',
    'convertToProject',
  ] as const;

  const hasChanged = fields.some(
    (field) =>
      String(previous[field] ?? '').trim() !==
      String(current[field] ?? '').trim(),
  );

  return hasChanged
    ? 'MEETING_DETAILS_UPDATED'
    : null;
}

  private async buildMeetingVersion(
    baseMeeting: Meeting,
    updates: Partial<Meeting>,
    user: any,
  ): Promise<Meeting> {
    const currentUserId = this.getCurrentUserId(user);
    const currentUserName = this.getCurrentUserName(user);

    const version = this.meetingRepository.create({

  locationServiceId:
    baseMeeting.locationServiceId ?? null,

  locationPlaceId:
    baseMeeting.locationPlaceId ?? null,

  locationCityKey:
    baseMeeting.locationCityKey ?? null,


  solarStoreId: baseMeeting.solarStoreId ?? null,
  solarStoreName: baseMeeting.solarStoreName ?? null,

  leadId: baseMeeting.leadId,
  followupId: updates.followupId ?? baseMeeting.followupId,
      customerName: updates.customerName ?? baseMeeting.customerName,
      mobile: updates.mobile ?? baseMeeting.mobile,
      address: updates.address ?? baseMeeting.address,
      scheduledAt: updates.scheduledAt ?? baseMeeting.scheduledAt,
      assignedTo: updates.assignedTo ?? baseMeeting.assignedTo,
      assignedToName: updates.assignedToName ?? baseMeeting.assignedToName,
      meetingType: updates.meetingType ?? baseMeeting.meetingType,
      meetingCategory: updates.meetingCategory ?? baseMeeting.meetingCategory,
           status: updates.status ?? baseMeeting.status,

      meetingRating:
        updates.meetingRating !== undefined
          ? updates.meetingRating
          : baseMeeting.meetingRating ?? null,

      meetingRatedBy:
        updates.meetingRatedBy !== undefined
          ? updates.meetingRatedBy
          : baseMeeting.meetingRatedBy ?? null,

      meetingRatedAt:
        updates.meetingRatedAt !== undefined
          ? updates.meetingRatedAt
          : baseMeeting.meetingRatedAt ?? null,

      notes: updates.notes ?? baseMeeting.notes,
      reason: updates.reason ?? baseMeeting.reason,
      outcome: updates.outcome ?? baseMeeting.outcome,
      nextAction: updates.nextAction ?? baseMeeting.nextAction,
      managerRemarks: updates.managerRemarks ?? baseMeeting.managerRemarks,
      siteObservation: updates.siteObservation ?? baseMeeting.siteObservation,
      gpsLatitude:
        updates.gpsLatitude !== undefined
          ? updates.gpsLatitude
          : baseMeeting.gpsLatitude,
      gpsLongitude:
        updates.gpsLongitude !== undefined
          ? updates.gpsLongitude
          : baseMeeting.gpsLongitude,
      gpsAddress: updates.gpsAddress ?? baseMeeting.gpsAddress,
      gpsPhotoUrl:
  (updates as any).gpsPhotoUrl !== undefined
    ? (updates as any).gpsPhotoUrl
    : (baseMeeting as any).gpsPhotoUrl,

audioUrl:
  (updates as any).audioUrl !== undefined
    ? (updates as any).audioUrl
    : (baseMeeting as any).audioUrl,
      panelGivenToCustomerKw:
  updates.panelGivenToCustomerKw !== undefined
    ? updates.panelGivenToCustomerKw
    : baseMeeting.panelGivenToCustomerKw,

panelOffered:
  updates.panelOffered !== undefined
    ? updates.panelOffered
    : baseMeeting.panelOffered,

inverterCapacityKw:
  updates.inverterCapacityKw !== undefined
    ? updates.inverterCapacityKw
    : baseMeeting.inverterCapacityKw,

inverterOffered:
  updates.inverterOffered !== undefined
    ? updates.inverterOffered
    : baseMeeting.inverterOffered,

structureKw:
  updates.structureKw !== undefined
    ? updates.structureKw
    : baseMeeting.structureKw,

structureOffered:
  updates.structureOffered !== undefined
    ? updates.structureOffered
    : baseMeeting.structureOffered,

proposedSystemKw:
  updates.proposedSystemKw !== undefined
    ? updates.proposedSystemKw
    : baseMeeting.proposedSystemKw,
      meetingCount:
        updates.meetingCount !== undefined
          ? updates.meetingCount
          : baseMeeting.meetingCount,
      convertToProject:
        updates.convertToProject !== undefined
          ? updates.convertToProject
          : baseMeeting.convertToProject,
      createdBy: baseMeeting.createdBy,
      createdByName: baseMeeting.createdByName,
      updatedBy: currentUserId,
      updatedByName: currentUserName,
      meetingGroupId: baseMeeting.meetingGroupId || baseMeeting.id,
    });

    const expectedActivityType =
  this.getMeetingActivityType(
    baseMeeting,
    version,
  );

const shouldTrackActivity =
  !!expectedActivityType &&
  Number(version.assignedTo) ===
    currentUserId;

    const shouldSynchronizeAssignment =
  baseMeeting.meetingCategory ===
    MeetingCategory.COMPANY_MEETING &&

  !baseMeeting.solarStoreId &&

  (
    Number(baseMeeting.assignedTo || 0) !==
      Number(version.assignedTo || 0) ||

    version.meetingCategory !==
      MeetingCategory.COMPANY_MEETING ||

    version.status ===
      MeetingStatus.CANCELLED ||

    !!version.convertToProject
  );

const shouldPrepareSiteVisitFeedback =
  version.status === MeetingStatus.COMPLETED &&
  version.meetingType === MeetingType.SITE_VISIT &&
  baseMeeting.status !== MeetingStatus.COMPLETED &&
  Number(version.assignedTo) === currentUserId &&
  this.getRoles(user).includes('MEETING_MANAGER') &&
  !!String(version.gpsPhotoUrl || '').trim();

let siteVisitFeedbackId: number | null = null;

let assignmentNotificationAttemptId:
  number | null = null;

const savedVersion =
  (
    shouldTrackActivity ||
    shouldSynchronizeAssignment ||
    shouldPrepareSiteVisitFeedback
  )
    ? await this.meetingRepository.manager
        .transaction(async (tx) => {
          const trackingEnabled =
            await this.meetingActivityEventService
              .lockActivityConfiguration(tx);

              if (
  shouldPrepareSiteVisitFeedback ||
  (
    trackingEnabled &&
    baseMeeting.meetingCategory ===
      MeetingCategory.COMPANY_MEETING &&
    !baseMeeting.solarStoreId
  )
) {
  await this.meetingAssignmentService
  .lockMeetingForVersionUpdate(
    tx,
    baseMeeting,
  );
}

if (
  trackingEnabled &&
  shouldSynchronizeAssignment
) {
  await this.meetingAssignmentService
    .settleMeetingVersionBeforeSave(
      tx,
      baseMeeting,
      version,
    );
}

const saved =
  await tx
    .getRepository(Meeting)
    .save(version);

          const activityType =
            this.getMeetingActivityType(
              baseMeeting,
              saved,
            );

          if (
            trackingEnabled &&
            activityType
          ) {
            await this.meetingActivityEventService
              .recordEvent(
                tx,
                {
                  meetingId: saved.id,

                  activityType,

                  referenceType: 'MEETING',

                  referenceId: saved.id,
                },
                user,
              );
          }

          if (
  trackingEnabled &&
  shouldSynchronizeAssignment
) {
  const assignmentResult =
    await this.meetingAssignmentService
      .synchronizeMeetingVersionAssignment(
        tx,

        baseMeeting,

        saved,

        user,
      );

  if (
    assignmentResult.notificationRequired &&
    assignmentResult.attemptId
  ) {
    assignmentNotificationAttemptId =
      assignmentResult.attemptId;
  }
}

          if (shouldPrepareSiteVisitFeedback) {
            const feedback =
              await this.meetingSiteVisitFeedbackService
                .prepareCompletion(
                  tx,
                  saved,
                  baseMeeting,
                  user,
                );

            siteVisitFeedbackId = feedback?.id ?? null;
          }

          return saved;
        })
    : await this.meetingRepository.save(
        version,
      );

if (siteVisitFeedbackId !== null) {
  await this.meetingSiteVisitFeedbackService
    .dispatchPendingFeedback(siteVisitFeedbackId);
}

const activityType =
  this.getMeetingActivityType(
    baseMeeting,
    savedVersion,
  );

if (activityType) {
  await this.recordSavedMeetingActivity(
    savedVersion,
    activityType,
    user,
  );
}

if (assignmentNotificationAttemptId !== null) {
  try {
    await this.meetingAssignmentNotificationService
      .notifyAssignment(
        assignmentNotificationAttemptId,
      );
  } catch (error: unknown) {
    this.accountabilityLogger.error(
      `Meeting version ${savedVersion.id} assignment notification failed: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`,
    );
  }
}

return savedVersion;
  }

  async uploadMeetingProof(file: any, user: any) {
  if (!file) {
    throw new BadRequestException('Proof file is required');
  }

  const mimeType = String(file.mimetype || '');

  const isImage = mimeType.startsWith('image/');
  const isAudio = mimeType.startsWith('audio/');

  if (!isImage && !isAudio) {
    throw new BadRequestException('Only image or audio files are allowed');
  }

  const maxSize = 20 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new BadRequestException('Proof file must be less than 20 MB');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_CALL_RECORDINGS_BUCKET || 'call-recordings';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const extension = file.originalname.split('.').pop();

  const filePath = `meeting-proofs/user-${user?.id}/${Date.now()}.${extension}`;

  const uploadResult = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: mimeType,
    });

  if (uploadResult.error) {
    throw new BadRequestException(uploadResult.error.message);
  }

  const publicUrl = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath).data.publicUrl;

  return {
    fileUrl: publicUrl,
  };
}

    async create(createMeetingDto: CreateMeetingDto, user: any): Promise<Meeting> {
  const currentUserId = this.getCurrentUserId(user);
const currentUserName = this.getCurrentUserName(user);

const meetingRating = this.normalizeMeetingRating(
  createMeetingDto.meetingRating,
);

let verifiedSolarStore: SolarStore | null = null;

if (this.isSolarStore(user)) {
  verifiedSolarStore =
    await this.getAuthenticatedSolarStore(user);

  const requestedLeadId = (createMeetingDto as any).leadId;

  if (
    requestedLeadId !== undefined &&
    requestedLeadId !== null &&
    requestedLeadId !== ''
  ) {
    const leadId = Number(requestedLeadId);

    if (!Number.isInteger(leadId) || leadId <= 0) {
      throw new BadRequestException('Invalid lead ID');
    }

    const lead = await this.leadRepository.findOne({
      where: { id: leadId },
    });

    if (
      !lead ||
      Number(lead.solarStoreId) !== verifiedSolarStore.id
    ) {
      throw new ForbiddenException(
        'This lead does not belong to your Solar Store',
      );
    }
  }
}



    const cleanNotes = String(createMeetingDto.notes || '').trim();

if (!cleanNotes) {
  throw new BadRequestException(
    'Meeting notes are required',
  );
}

createMeetingDto.notes = cleanNotes;

const cleanAddress = String((createMeetingDto as any).address || '').trim();
const cleanGpsAddress = String((createMeetingDto as any).gpsAddress || '').trim();

if (!cleanAddress && !cleanGpsAddress) {
  throw new BadRequestException(
    'Meeting address is required. Please capture GPS location or enter address manually.',
  );
}

(createMeetingDto as any).address = cleanAddress || cleanGpsAddress;
(createMeetingDto as any).gpsAddress = cleanGpsAddress || cleanAddress;

    const assignedTo =
      this.isOwnMeetingRole(user) && !(createMeetingDto as any).assignedTo
        ? currentUserId
        : (createMeetingDto as any).assignedTo;

    const assignedToName =
      this.isOwnMeetingRole(user) && !(createMeetingDto as any).assignedToName
        ? currentUserName
        : (createMeetingDto as any).assignedToName;

    let existingMeetingCount = 0;

    if (
      (createMeetingDto as any).leadId !== undefined &&
      (createMeetingDto as any).leadId !== null &&
      (createMeetingDto as any).leadId !== ''
    ) {
      existingMeetingCount = await this.meetingRepository.count({
        where: { leadId: Number((createMeetingDto as any).leadId) },
      });
    }

    let inheritedSolarStoreId: number | null = null;
let inheritedSolarStoreName: string | null = null;

const requestedLeadId = (createMeetingDto as any).leadId;

if (
  !verifiedSolarStore &&
  requestedLeadId !== undefined &&
  requestedLeadId !== null &&
  requestedLeadId !== ''
) {
  const leadId = Number(requestedLeadId);

  if (Number.isInteger(leadId) && leadId > 0) {
    const sourceLead = await this.leadRepository.findOne({
      where: { id: leadId },
    });

    if (sourceLead?.solarStoreId) {
      inheritedSolarStoreId = sourceLead.solarStoreId;
      inheritedSolarStoreName =
        sourceLead.solarStoreName || null;
    }
  }
}

// For a fresh meeting assigned by OWNER to a Solar Store,
// resolve the linked store without overwriting lead attribution.
if (
  !verifiedSolarStore &&
  !inheritedSolarStoreId &&
  Array.isArray(user?.roles) &&
  user.roles.includes('OWNER') &&
  assignedTo
) {
  const targetStore =
    await this.solarStoreRepository.findOne({
      where: {
        linkedUserId: Number(assignedTo),
        status: SolarStoreStatus.ACTIVE,
        isHidden: false,
      },
    });

  if (targetStore) {
    inheritedSolarStoreId = targetStore.id;
    inheritedSolarStoreName = targetStore.name;
  }
}


const effectiveMeetingCategory =
  this.isSolarFranchise(user)
    ? MeetingCategory.SOLARMITER
    : createMeetingDto.meetingCategory ||
      MeetingCategory.COMPANY_MEETING;

const effectiveMeetingStatus =
  createMeetingDto.status ||
  MeetingStatus.SCHEDULED;

const geographyEligible =
  effectiveMeetingCategory ===
    MeetingCategory.COMPANY_MEETING &&
  effectiveMeetingStatus ===
    MeetingStatus.SCHEDULED &&
  !verifiedSolarStore &&
  !inheritedSolarStoreId &&
  !Boolean((createMeetingDto as any).convertToProject);

const creationResult =
  await this.meetingRepository.manager.transaction(
    async (tx) => {

      await this.meetingActivityEventService
        .lockActivityConfiguration(tx);

      await this.assertNoDuplicateMeetingMobile(
        (createMeetingDto as any).mobile,
        tx,
      );

      const meetingRepository =
        tx.getRepository(Meeting);

      const geographyRequired =
  geographyEligible &&
  await this.meetingGeographyService
    .isGeographyRequired(tx);

const geography =
  geographyEligible
    ? await this.meetingGeographyService
        .resolveMeetingLocation(
          {
            locationServiceId:
              createMeetingDto.locationServiceId,

            locationPlaceId:
              createMeetingDto.locationPlaceId,
          },
          {
            required: geographyRequired,
            tx,
          },
        )
    : null;

const meetingData: Partial<Meeting> = {
  ...(createMeetingDto as any),

  locationServiceId:
    geography?.locationServiceId ?? null,

  locationPlaceId:
    geography?.locationPlaceId ?? null,

  locationCityKey:
    geography?.locationCityKey ?? null,



  meetingRating,

  meetingRatedBy:
    meetingRating !== null
      ? currentUserId
      : null,

  meetingRatedAt:
    meetingRating !== null
      ? new Date()
      : null,

  solarStoreId: verifiedSolarStore
    ? verifiedSolarStore.id
    : inheritedSolarStoreId,

  solarStoreName: verifiedSolarStore
    ? verifiedSolarStore.name
    : inheritedSolarStoreName,

  leadId:
        (createMeetingDto as any).leadId !== undefined &&
        (createMeetingDto as any).leadId !== null &&
        (createMeetingDto as any).leadId !== ''
          ? Number((createMeetingDto as any).leadId)
          : undefined,
      followupId:
        (createMeetingDto as any).followupId !== undefined &&
        (createMeetingDto as any).followupId !== null &&
        (createMeetingDto as any).followupId !== ''
          ? Number((createMeetingDto as any).followupId)
          : undefined,
      scheduledAt: new Date((createMeetingDto as any).scheduledAt),
      assignedTo:
        assignedTo !== undefined && assignedTo !== null && assignedTo !== ''
          ? Number(assignedTo)
          : undefined,
      assignedToName,
      meetingCategory: this.isSolarFranchise(user)
  ? MeetingCategory.SOLARMITER
  : (createMeetingDto as any).meetingCategory ||
    MeetingCategory.COMPANY_MEETING,
      panelGivenToCustomerKw: this.normalizeDecimal(
        (createMeetingDto as any).panelGivenToCustomerKw,
      ),
      inverterCapacityKw: this.normalizeDecimal(
        (createMeetingDto as any).inverterCapacityKw,
      ),
      structureKw: this.normalizeDecimal(
        (createMeetingDto as any).structureKw,
      ),
      proposedSystemKw: this.normalizeDecimal(
        (createMeetingDto as any).proposedSystemKw,
      ),
      meetingCount:
        (createMeetingDto as any).meetingCount !== undefined &&
        (createMeetingDto as any).meetingCount !== null &&
        (createMeetingDto as any).meetingCount !== ''
          ? Number((createMeetingDto as any).meetingCount)
          : existingMeetingCount + 1,
      convertToProject: Boolean((createMeetingDto as any).convertToProject),
      createdBy: currentUserId,
      createdByName: currentUserName,
      updatedBy: currentUserId,
      updatedByName: currentUserName,
      solarMiterName: this.isSolarFranchise(user)
  ? currentUserName
  : (createMeetingDto as any).solarMiterName,

solarMiterPhone: this.isSolarFranchise(user)
  ? String((user as any)?.phone || '')
  : (createMeetingDto as any).solarMiterPhone,
    };

    let meeting = meetingRepository.create(meetingData) as Meeting;
    meeting = (await meetingRepository.save(meeting)) as Meeting;

    if (!meeting.meetingGroupId) {
      meeting.meetingGroupId = meeting.id;
      meeting = (await meetingRepository.save(meeting)) as Meeting;
    }

    await this.syncSolarMitraMeetingLink(meeting, tx);

    let assignmentHandled = false;
      let assignmentAttemptId: number | null = null;

      if (geographyEligible) {

        const assignmentResult =
          await this.meetingAssignmentService
            .startAssignmentCycle(
              meeting.id,
              user,
              {
                assignmentSource: 'MEETING_CREATED',
                consumeRoundRobinPosition: true,
              },
              tx,
            );

        if (
          geographyRequired &&
          !assignmentResult.handled
        ) {
          throw new BadRequestException(
            'Automatic geographical assignment could not be completed. Please review the location and Meeting Manager configuration.',
          );
        }

        if (assignmentResult.handled) {

          assignmentHandled = true;

          meeting =
            await meetingRepository.findOneOrFail({
              where: { id: meeting.id },
            });

          if (
            'notificationRequired' in assignmentResult &&
            assignmentResult.notificationRequired &&
            'attempt' in assignmentResult &&
            assignmentResult.attempt
          ) {
            assignmentAttemptId =
              assignmentResult.attempt.id;
          }
        }
      }

      const siteVisitFeedback =
        await this.meetingSiteVisitFeedbackService
          .prepareCompletion(
            tx,
            meeting,
            null,
            user,
          );

      return {
        meeting,
        assignmentHandled,
        assignmentAttemptId,
        siteVisitFeedbackId:
          siteVisitFeedback?.id ?? null,
      };
    },
  );

// Database transaction has committed successfully.

const meeting = creationResult.meeting;

if (creationResult.siteVisitFeedbackId !== null) {
  await this.meetingSiteVisitFeedbackService
    .dispatchPendingFeedback(
      creationResult.siteVisitFeedbackId,
    );
}


if (creationResult.assignmentAttemptId !== null) {

  try {
    await this.meetingAssignmentNotificationService
      .notifyAssignment(
        creationResult.assignmentAttemptId,
      );
  } catch (error: unknown) {
    this.accountabilityLogger.error(
      `Assignment ${creationResult.assignmentAttemptId} notification failed: ${
        error instanceof Error
          ? error.message
          : String(error)
      }`,
    );
  }
}

// Notify the final assigned Meeting Manager
// after successful meeting creation.

if (
  meeting.status === MeetingStatus.SCHEDULED &&

  Number(meeting.assignedTo || 0) > 0 &&

  Number(meeting.assignedTo) !== currentUserId
) {
  /*
   * The accountability engine sends its own
   * Accept / Reject WhatsApp notification.
   *
   * Do not send the legacy WhatsApp message
   * when the new assignment engine handled it.
   */
  if (!creationResult.assignmentHandled) {
    void this.whatsappService
      .sendMeetingManagerAssignment(
        meeting,

        currentUserId,

        `created-${meeting.id}`,
      );
  }

  /*
   * Preserve the existing staff app
   * push notification.
   */
  void this.staffPushNotificationService
    .sendMeetingManagerAssignment(
      meeting,

      currentUserId,

      `created-${meeting.id}`,
    );
}

return meeting;
  }

  private canViewSiteVisitFeedback(user: any): boolean {
    return (
      this.isOwner(user) ||
      (
        !this.isSolarStore(user) &&
        !this.isSolarFranchise(user) &&
        (
          this.isBroadMeetingAccessRole(user) ||
          this.isMeetingManager(user)
        )
      )
    );
  }

  private siteVisitFeedbackManagerScope(user: any): number | null {
    if (this.isBroadMeetingAccessRole(user)) {
      return null;
    }

    return this.getCurrentUserId(user);
  }

  private serializeSiteVisitFeedback(
    feedback: MeetingSiteVisitFeedback,
  ) {
    let status: string = feedback.feedbackStatus;

    if (status === 'PENDING') {
      if (feedback.requestStatus === 'SENT') {
        status = 'AWAITING_RESPONSE';
      } else if (
        ['FAILED', 'SKIPPED'].includes(feedback.requestStatus)
      ) {
        status = 'NOT_SENT';
      } else {
        status = 'REQUEST_PENDING';
      }
    }

    return {
      id: feedback.id,
      meetingId: feedback.meetingId,
      meetingGroupId: feedback.meetingGroupId,
      meetingManagerId: feedback.meetingManagerId,
      meetingManagerName: feedback.meetingManagerName,
      recipientName: feedback.recipientName,
      completedAt: feedback.completedAt,
      scheduledAt: feedback.scheduledAt,
      status,
      feedbackStatus: feedback.feedbackStatus,
      requestStatus: feedback.requestStatus,
      feedbackReason: feedback.feedbackReason,
      requestedAt: feedback.requestedAt,
      respondedAt: feedback.respondedAt,
      reasonRequestedAt: feedback.reasonRequestedAt,
      reasonReceivedAt: feedback.reasonReceivedAt,
      errorMessage: feedback.errorMessage,
      reasonErrorMessage: feedback.reasonErrorMessage,
    };
  }

  private async loadSiteVisitFeedback(
    groupIds: number[],
    user: any,
    latestOnly = true,
  ) {
    if (
      !this.canViewSiteVisitFeedback(user) ||
      !groupIds.length
    ) {
      return [];
    }

    const qb = this.meetingRepository.manager
      .getRepository(MeetingSiteVisitFeedback)
      .createQueryBuilder('feedback')
      .where(
        'feedback."meetingGroupId" IN (:...groupIds)',
        { groupIds },
      );

    const managerId =
      this.siteVisitFeedbackManagerScope(user);

    if (managerId !== null) {
      qb.andWhere(
        'feedback."meetingManagerId" = :feedbackManagerId',
        { feedbackManagerId: managerId },
      );
    }

    if (latestOnly) {
      qb.distinctOn(['feedback.meetingGroupId']);
    }

    return qb
      .orderBy('feedback.meetingGroupId', 'ASC')
      .addOrderBy('feedback.completedAt', 'DESC')
      .addOrderBy('feedback.id', 'DESC')
      .getMany();
  }

  private buildMeetingListQuery(
  query: any,
  user: any,
): SelectQueryBuilder<Meeting> {
  const qb =
    this.meetingRepository.createQueryBuilder(
      'meeting',
    );

  this.applyRoleVisibility(qb, user);

  const includeHistory =
    String(
      query?.includeHistory || 'false',
    ) === 'true';

  const latestOnly =
    String(
      query?.latestOnly || 'true',
    ) !== 'false';

    const hasPendingAgeFilter =
  (
    query?.pendingFromDays !== undefined &&
    query?.pendingFromDays !== null &&
    String(query.pendingFromDays).trim() !== ''
  ) ||
  (
    query?.pendingToDays !== undefined &&
    query?.pendingToDays !== null &&
    String(query.pendingToDays).trim() !== ''
  );

  /*
   * Preserve the existing Follow-up section flow.
   *
   * When followupId is supplied, do not apply
   * WITHOUT/WITH filtering because the caller is
   * requesting one specific follow-up meeting.
   */
  if (!includeHistory && !query?.followupId) {
    const requestedFollowUpFilter =
  hasPendingAgeFilter
    ? 'WITHOUT'
    : String(
        query?.followUpFilter ||
          'WITHOUT',
      )
        .trim()
        .toUpperCase();

    const allowedFollowUpFilters = [
      'WITHOUT',
      'WITH',
      'ALL',
    ];

    /*
     * Only OWNER may inspect meetings that already
     * have follow-ups or combine both categories.
     *
     * Every other role keeps the current
     * WITHOUT-follow-up behaviour.
     */
    const followUpFilter =
      this.isOwner(user) &&
      allowedFollowUpFilters.includes(
        requestedFollowUpFilter,
      )
        ? requestedFollowUpFilter
        : 'WITHOUT';

    if (followUpFilter !== 'ALL') {
      qb.andWhere((subQueryBuilder) => {
        const followUpExistsSubQuery =
          subQueryBuilder
            .subQuery()
            .select('1')
            .from(
              FollowUp,
              'existingFollowUp',
            )
            .innerJoin(
              Meeting,
              'followUpMeeting',
              `"followUpMeeting"."id" =
                "existingFollowUp"."meetingId"`,
            )
            .where(
              `"existingFollowUp"."meetingId"
                IS NOT NULL`,
            )
            .andWhere(`
              COALESCE(
                "followUpMeeting"."meetingGroupId",
                "followUpMeeting"."id"
              ) = COALESCE(
                "meeting"."meetingGroupId",
                "meeting"."id"
              )
            `)
            .getQuery();

        if (followUpFilter === 'WITH') {
          return `EXISTS ${followUpExistsSubQuery}`;
        }

        return `NOT EXISTS ${followUpExistsSubQuery}`;
      });
    }
  }

  /*
   * Select only the newest record from every meeting
   * group before pagination and counting.
   *
   * This replaces the old behaviour where records
   * were grouped only after one page had already
   * been loaded.
   */
  if (!includeHistory && latestOnly) {
    qb.andWhere((subQueryBuilder) => {
      const newerMeetingSubQuery =
        subQueryBuilder
          .subQuery()
          .select('1')
          .from(Meeting, 'newerMeeting')
          .where(`
            COALESCE(
              "newerMeeting"."meetingGroupId",
              "newerMeeting"."id"
            ) = COALESCE(
              "meeting"."meetingGroupId",
              "meeting"."id"
            )
          `)
          .andWhere(`
            (
              "newerMeeting"."updatedAt" >
                "meeting"."updatedAt"

              OR (
                "newerMeeting"."updatedAt" =
                  "meeting"."updatedAt"
                AND "newerMeeting"."createdAt" >
                  "meeting"."createdAt"
              )

              OR (
                "newerMeeting"."updatedAt" =
                  "meeting"."updatedAt"
                AND "newerMeeting"."createdAt" =
                  "meeting"."createdAt"
                AND "newerMeeting"."id" >
                  "meeting"."id"
              )
            )
          `)
          .getQuery();

      return `NOT EXISTS ${newerMeetingSubQuery}`;
    });
  }


  // Customer site visit feedback filters.
  const customerFeedbackFilter = String(
    query?.customerFeedbackStatus || 'ALL',
  ).trim().toUpperCase();

  if (customerFeedbackFilter !== 'ALL') {
    if (!this.canViewSiteVisitFeedback(user)) {
      throw new ForbiddenException(
        'You cannot access customer site visit feedback',
      );
    }

    const allowedFilters = [
      'SATISFIED',
      'NOT_SATISFIED',
      'NOT_SATISFIED_REASON_PENDING',
      'AWAITING_RESPONSE',
      'NOT_SENT',
      'REQUEST_PENDING',
      'NO_FEEDBACK',
    ];

    if (!allowedFilters.includes(customerFeedbackFilter)) {
      throw new BadRequestException(
        'Invalid customer feedback filter',
      );
    }

    const managerId =
      this.siteVisitFeedbackManagerScope(user);

    const managerScope = managerId !== null
      ? 'AND f."meetingManagerId" = :feedbackManagerId'
      : '';

    if (managerId !== null) {
      qb.setParameter('feedbackManagerId', managerId);
    }

    const latestFeedbackStatusSql = `
      (
        SELECT CASE
          WHEN f."feedbackStatus" <> 'PENDING'
            THEN f."feedbackStatus"
          WHEN f."requestStatus" = 'SENT'
            THEN 'AWAITING_RESPONSE'
          WHEN f."requestStatus" IN ('FAILED', 'SKIPPED')
            THEN 'NOT_SENT'
          ELSE 'REQUEST_PENDING'
        END
        FROM "meeting_site_visit_feedback" f
        WHERE f."meetingGroupId" = COALESCE(
          "meeting"."meetingGroupId",
          "meeting"."id"
        )
        ${managerScope}
        ORDER BY f."completedAt" DESC, f.id DESC
        LIMIT 1
      )
    `;

    if (customerFeedbackFilter === 'NO_FEEDBACK') {
      qb.andWhere(
        `${latestFeedbackStatusSql} IS NULL`,
      );

      qb.andWhere(`
        EXISTS (
          SELECT 1 FROM "meetings" visited
          WHERE COALESCE(
            visited."meetingGroupId", visited.id
          ) = COALESCE(
            "meeting"."meetingGroupId", "meeting"."id"
          )
          AND visited."meetingType" = 'SITE_VISIT'
          AND visited.status IN (
            'COMPLETED', 'CONVERTED_TO_PROJECT'
          )
        )
      `);
    } else if (customerFeedbackFilter === 'NOT_SATISFIED') {
      qb.andWhere(`
        ${latestFeedbackStatusSql} IN (
          'NOT_SATISFIED',
          'NOT_SATISFIED_REASON_PENDING'
        )
      `);
    } else {
      qb.andWhere(
        `${latestFeedbackStatusSql} = :customerFeedbackFilter`,
        { customerFeedbackFilter },
      );
    }
  }

  // Meeting Verification filters
  const verificationFilter = String(
    query?.verificationStatus || 'ALL',
  ).trim().toUpperCase();

  const verificationStatusSql = `
    (
      SELECT verification.status
      FROM "meeting_verification" verification
      WHERE verification."meetingGroupId" =
        COALESCE(
          "meeting"."meetingGroupId",
          "meeting"."id"
        )
      ORDER BY verification.id DESC
      LIMIT 1
    )
  `;

  if (verificationFilter !== 'ALL') {
    if (
      !this.isOwner(user) &&
      !this.isMeetingAssistant(user)
    ) {
      throw new ForbiddenException(
        'You cannot filter meeting verification',
      );
    }

    if (verificationFilter === 'PENDING_VERIFICATION') {
      qb.andWhere(`${verificationStatusSql} IS NULL`);

      qb.andWhere(`
        EXISTS (
          SELECT 1
          FROM "meetings" completed
          WHERE COALESCE(
            completed."meetingGroupId",
            completed.id
          ) = COALESCE(
            "meeting"."meetingGroupId",
            "meeting"."id"
          )
          AND completed.status = 'COMPLETED'
        )
      `);
    } else if (
      Object.values(MeetingVerificationStatus).includes(
        verificationFilter as MeetingVerificationStatus,
      )
    ) {
      qb.andWhere(
        `${verificationStatusSql} = :verificationFilter`,
        { verificationFilter },
      );
    } else {
      throw new BadRequestException(
        'Invalid verification filter',
      );
    }
  }

  // Meeting Rating filters
  const ratingFrom = this.normalizeMeetingRating(
    query?.ratingFrom,
  );

  const ratingTo = this.normalizeMeetingRating(
    query?.ratingTo,
  );

  const ratingStatus = String(
    query?.ratingStatus || 'ALL',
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
    qb.andWhere(
      'meeting.meetingRating IS NULL',
    );
  } else {
    if (ratingStatus === 'RATED') {
      qb.andWhere(
        'meeting.meetingRating IS NOT NULL',
      );
    }

    if (ratingFrom !== null) {
      qb.andWhere(
        'meeting.meetingRating >= :ratingFrom',
        { ratingFrom },
      );
    }

    if (ratingTo !== null) {
      qb.andWhere(
        'meeting.meetingRating <= :ratingTo',
        { ratingTo },
      );
    }
  }

  if (query?.status) {
    qb.andWhere(
      'meeting.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query?.meetingType) {
    qb.andWhere(
      'meeting.meetingType = :meetingType',
      {
        meetingType: query.meetingType,
      },
    );
  }

  if (query?.meetingCategory) {
    qb.andWhere(
      `meeting.meetingCategory =
        :meetingCategory`,
      {
        meetingCategory:
          query.meetingCategory,
      },
    );
  }

  if (query?.assignedTo) {
    qb.andWhere(
      'meeting.assignedTo = :assignedTo',
      {
        assignedTo: Number(
          query.assignedTo,
        ),
      },
    );
  }

  if (query?.assignedToName) {
  qb.andWhere(
    `"meeting"."assignedToName"
      ILIKE :assignedToName`,
    {
      assignedToName: `%${String(
        query.assignedToName,
      ).trim()}%`,
    },
  );
}

  if (query?.leadId) {
    qb.andWhere(
      'meeting.leadId = :leadId',
      {
        leadId: Number(query.leadId),
      },
    );
  }

  if (query?.followupId) {
    qb.andWhere(
      'meeting.followupId = :followupId',
      {
        followupId: Number(
          query.followupId,
        ),
      },
    );
  }

  if (query?.mobile) {
    qb.andWhere(
      'meeting.mobile ILIKE :mobile',
      {
        mobile: `%${String(
          query.mobile,
        ).trim()}%`,
      },
    );
  }

  if (query?.customerName) {
  qb.andWhere(
    `"meeting"."customerName" ILIKE :customerName`,
    {
      customerName: `%${String(
        query.customerName,
      ).trim()}%`,
    },
  );
}

  if (query?.location) {
  qb.andWhere(
    `(
      "meeting"."address" ILIKE :location
      OR "meeting"."gpsAddress" ILIKE :location
    )`,
    {
      location: `%${String(
        query.location,
      ).trim()}%`,
    },
  );
}

  if (query?.fromDate) {
    qb.andWhere(
      'meeting.scheduledAt >= :fromDate',
      {
        fromDate: query.fromDate,
      },
    );
  }

  if (query?.toDate) {
    qb.andWhere(
      'meeting.scheduledAt <= :toDate',
      {
        toDate: query.toDate,
      },
    );
  }

  if (query?.month) {
    qb.andWhere(
      `TO_CHAR(
        meeting.scheduledAt,
        'YYYY-MM'
      ) = :month`,
      {
        month: query.month,
      },
    );
  }

  const pendingAgeDaysSql = `
  (
    CURRENT_DATE -
    (
      SELECT MIN(
        "pendingMeeting"."createdAt"::date
      )
      FROM "meeting" "pendingMeeting"
      WHERE COALESCE(
        "pendingMeeting"."meetingGroupId",
        "pendingMeeting"."id"
      ) = COALESCE(
        "meeting"."meetingGroupId",
        "meeting"."id"
      )
    )
  )
`;

if (
  query?.pendingFromDays !== undefined &&
  query?.pendingFromDays !== null &&
  String(
    query.pendingFromDays,
  ).trim() !== ''
) {
  const pendingFromDays = Number(
    query.pendingFromDays,
  );

  if (
    !Number.isNaN(pendingFromDays) &&
    pendingFromDays >= 0
  ) {
    qb.andWhere(
      `${pendingAgeDaysSql} >= :pendingFromDays`,
      {
        pendingFromDays,
      },
    );
  }
}

if (
  query?.pendingToDays !== undefined &&
  query?.pendingToDays !== null &&
  String(
    query.pendingToDays,
  ).trim() !== ''
) {
  const pendingToDays = Number(
    query.pendingToDays,
  );

  if (
    !Number.isNaN(pendingToDays) &&
    pendingToDays >= 0
  ) {
    qb.andWhere(
      `${pendingAgeDaysSql} <= :pendingToDays`,
      {
        pendingToDays,
      },
    );
  }
}

return qb;
}

private applyMeetingListSorting(
  qb: SelectQueryBuilder<Meeting>,
  query: any,
): SelectQueryBuilder<Meeting> {
  const ratingSort = String(
    query?.ratingSort || '',
  )
    .trim()
    .toUpperCase();

  if (
    ratingSort === 'ASC' ||
    ratingSort === 'DESC'
  ) {
    return qb
      .orderBy(
        'meeting.meetingRating',
        ratingSort === 'ASC' ? 'ASC' : 'DESC',
        'NULLS LAST',
      )
      .addOrderBy(
        'meeting.scheduledAt',
        'DESC',
      )
      .addOrderBy(
        'meeting.updatedAt',
        'DESC',
      )
      .addOrderBy(
        'meeting.id',
        'DESC',
      );
  }

  return qb
    .orderBy(
      'meeting.scheduledAt',
      'DESC',
    )
    .addOrderBy(
      'meeting.updatedAt',
      'DESC',
    )
    .addOrderBy(
      'meeting.id',
      'DESC',
    );
}

  async findAll(
  query: any,
  user: any,
): Promise<{
  data: Meeting[];
  total: number;
  page: number;
  limit: number;
}> {
  const page = Math.max(
    Number(query?.page || 1),
    1,
  );

  const limit = Math.min(
    Math.max(
      Number(query?.limit || 50),
      1,
    ),
    200,
  );

  const skip = (page - 1) * limit;

  const qb = this.buildMeetingListQuery(
    query,
    user,
  );

    const [data, total] =
    await this.applyMeetingListSorting(
      qb,
      query,
    )
      .skip(skip)
      .take(limit)
      .getManyAndCount();

const groupIds = Array.from(
  new Set(
    data.map((meeting) =>
      Number(
        meeting.meetingGroupId ||
          meeting.id,
      ),
    ),
  ),
).filter(
  (groupId) =>
    groupId &&
    !Number.isNaN(groupId),
);

const pendingAgeMap = new Map<
  number,
  {
    pendingSince: string | null;
    pendingDays: number;
  }
>();

if (groupIds.length > 0) {
  const pendingRows =
    await this.meetingRepository
      .createQueryBuilder(
        'pendingMeeting',
      )
      .select(
        `
          COALESCE(
            "pendingMeeting"."meetingGroupId",
            "pendingMeeting"."id"
          )
        `,
        'groupId',
      )
      .addSelect(
        `
          MIN(
            "pendingMeeting"."createdAt"
          )
        `,
        'pendingSince',
      )
      .addSelect(
        `
          CURRENT_DATE -
          MIN(
            "pendingMeeting"."createdAt"::date
          )
        `,
        'pendingDays',
      )
      .where(
        `
          COALESCE(
            "pendingMeeting"."meetingGroupId",
            "pendingMeeting"."id"
          ) IN (:...groupIds)
        `,
        {
          groupIds,
        },
      )
      .groupBy(
        `
          COALESCE(
            "pendingMeeting"."meetingGroupId",
            "pendingMeeting"."id"
          )
        `,
      )
      .getRawMany();

  for (const row of pendingRows) {
    const groupId = Number(
      row.groupId,
    );

    if (
      !groupId ||
      Number.isNaN(groupId)
    ) {
      continue;
    }

    pendingAgeMap.set(
      groupId,
      {
        pendingSince:
          row.pendingSince || null,

        pendingDays: Math.max(
          Number(
            row.pendingDays || 0,
          ),
          0,
        ),
      },
    );
  }
}


const verificationMap = new Map<number, string>();
const completedGroupIds = new Set<number>();

const canViewVerification =
  this.isOwner(user) ||
  this.isMeetingAssistant(user);

if (canViewVerification && groupIds.length > 0) {
  const verificationRows =
    await this.meetingVerificationRepository
      .createQueryBuilder('verification')
      .distinctOn(['verification.meetingGroupId'])
      .select(
        'verification.meetingGroupId',
        'groupId',
      )
      .addSelect(
        'verification.status',
        'status',
      )
      .where(
        'verification.meetingGroupId IN (:...groupIds)',
        { groupIds },
      )
      .orderBy(
        'verification.meetingGroupId',
        'ASC',
      )
      .addOrderBy('verification.id', 'DESC')
      .getRawMany();

  for (const row of verificationRows) {
    verificationMap.set(
      Number(row.groupId),
      row.status,
    );
  }

  const completedRows =
    await this.meetingRepository
      .createQueryBuilder('completed')
      .select(
        'COALESCE(completed."meetingGroupId", completed.id)',
        'groupId',
      )
      .distinct(true)
      .where(
        'COALESCE(completed."meetingGroupId", completed.id) IN (:...groupIds)',
        { groupIds },
      )
      .andWhere(
        'completed.status = :completedStatus',
        { completedStatus: 'COMPLETED' },
      )
      .getRawMany();

  for (const row of completedRows) {
    completedGroupIds.add(Number(row.groupId));
  }
}

const canViewCustomerFeedback =
  this.canViewSiteVisitFeedback(user);

const customerFeedbackRows =
  await this.loadSiteVisitFeedback(groupIds, user);

const customerFeedbackMap = new Map(
  customerFeedbackRows.map((feedback) => [
    feedback.meetingGroupId,
    this.serializeSiteVisitFeedback(feedback),
  ]),
);

const dataWithPendingAge = data.map(
  (meeting) => {
    const groupId = Number(
      meeting.meetingGroupId ||
        meeting.id,
    );

    const pendingInfo =
      pendingAgeMap.get(groupId);

    return {
      ...meeting,

...(canViewCustomerFeedback
        ? {
            customerFeedback:
              customerFeedbackMap.get(groupId) || null,
            customerFeedbackStatus:
              customerFeedbackMap.get(groupId)?.status ||
              'NO_FEEDBACK',
          }
        : {}),

      ...(canViewVerification
        ? {
            verificationStatus:
              verificationMap.get(groupId) ||
              (
                completedGroupIds.has(groupId)
                  ? 'PENDING_VERIFICATION'
                  : null
              ),
          }
        : {}),
      pendingSince:
        pendingInfo?.pendingSince ||
        null,

      pendingDays:
        pendingInfo?.pendingDays ??
        0,
    };
  },
);

return {
  data: dataWithPendingAge,
  total,
  page,
  limit,
};
}

async exportCsv(
  filters: any,
  user: any,
): Promise<string> {
  if (!this.isOwner(user)) {
    throw new ForbiddenException(
      'Only owner can export meetings',
    );
  }

   const qb = this
    .buildMeetingListQuery(filters, user)
    .select([
      'meeting.id',
      'meeting.customerName',
      'meeting.mobile',
      'meeting.address',
      'meeting.gpsAddress',
      'meeting.scheduledAt',
      'meeting.updatedAt',
      'meeting.meetingRating',
    ]);

  const meetings =
    await this.applyMeetingListSorting(
      qb,
      filters,
    ).getMany();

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
    'Meeting Rating',
  ];

  const rows = meetings.map((meeting) => {
    /*
     * Meeting currently stores address/gpsAddress
     * rather than a separate city field.
     *
     * Therefore the best available meeting
     * location is exported under City.
     */
    const city =
      String(
        meeting.gpsAddress ||
          meeting.address ||
          '',
      ).trim();

        return [
      meeting.customerName || '',
      meeting.mobile || '',
      city,
      meeting.meetingRating ?? 'Not Rated',
    ]
      .map(escapeCsv)
      .join(',');
  });

  return `\uFEFF${[
    headers.join(','),
    ...rows,
  ].join('\n')}`;
}

  async findOne(id: number, user: any): Promise<Meeting> {
    return this.getAccessibleMeeting(id, user);
  }

  async getDetail(id: number, user: any) {
    const meeting = await this.getAccessibleMeeting(id, user);
    const groupId = meeting.meetingGroupId || meeting.id;

    const history = await this.meetingRepository.find({
  where: this.isSolarStore(user)
    ? [
        {
          meetingGroupId: groupId,
          solarStoreId: Number(meeting.solarStoreId),
        },
        {
          id: groupId,
          solarStoreId: Number(meeting.solarStoreId),
        },
      ]
    : [{ meetingGroupId: groupId }, { id: groupId }],
    order: {
    updatedAt: 'DESC',
    createdAt: 'DESC',
    id: 'DESC',
  },
});

        const latestMeeting = history[0] || meeting;

    const meetingRatedByUser =
      latestMeeting.meetingRatedBy
        ? await this.userRepository.findOne({
            where: {
              id: Number(latestMeeting.meetingRatedBy),
            },
          })
        : null;

    const canViewCustomerFeedback =
      this.canViewSiteVisitFeedback(user);

    const customerFeedbackHistory =
      canViewCustomerFeedback
        ? (
            await this.loadSiteVisitFeedback(
              [Number(groupId)],
              user,
              false,
            )
          ).map((feedback) =>
            this.serializeSiteVisitFeedback(feedback),
          )
        : [];

    return {
      ...(canViewCustomerFeedback
        ? {
            customerFeedback:
              customerFeedbackHistory[0] || null,
            customerFeedbackHistory,
          }
        : {}),
      latestMeeting: {
        ...latestMeeting,

        meetingRatedByName:
          meetingRatedByUser?.name ||
          (
            latestMeeting.meetingRatedBy
              ? `User #${latestMeeting.meetingRatedBy}`
              : null
          ),
      },
      history,
    };
  }


  async getMeetingVerification(
    id: number,
    user: any,
  ) {
    if (
      !this.isMeetingAssistant(user) &&
      !this.isOwner(user)
    ) {
      throw new ForbiddenException(
        'You cannot access meeting verification',
      );
    }

    const meeting =
      await this.getAccessibleMeeting(id, user);

    const meetingGroupId =
      meeting.meetingGroupId || meeting.id;

    const history =
      await this.meetingVerificationRepository.find({
        where: { meetingGroupId },
        order: { id: 'DESC' },
      });

    return {
      meetingGroupId,
      status: history[0]?.status || 'PENDING_VERIFICATION',
      latest: history[0] || null,
      history,
    };
  }

  async saveMeetingVerification(
    id: number,
    body: any,
    user: any,
  ) {
    if (
      !this.isMeetingAssistant(user) &&
      !this.isOwner(user)
    ) {
      throw new ForbiddenException(
        'Only Meeting Assistant or Owner can verify meetings',
      );
    }

    const meeting =
      await this.getAccessibleMeeting(id, user);

    const status = String(
      body?.status || '',
    ).trim().toUpperCase() as MeetingVerificationStatus;

    if (
      !Object.values(
        MeetingVerificationStatus,
      ).includes(status)
    ) {
      throw new BadRequestException(
        'Invalid meeting verification status',
      );
    }

    const meetingGroupId =
      meeting.meetingGroupId || meeting.id;

    return this.meetingVerificationRepository.manager.transaction(
      async (manager) => {
        const repository =
          manager.getRepository(MeetingVerification);

        // Serialize verification changes for this meeting group.
        await manager.query(
          'SELECT pg_advisory_xact_lock($1::integer, $2::integer)',
          [73125, meetingGroupId],
        );

        const completedMeeting =
          await manager.getRepository(Meeting)
            .createQueryBuilder('meeting')
            .where(
              'COALESCE(meeting."meetingGroupId", meeting.id) = :meetingGroupId',
              { meetingGroupId },
            )
            .andWhere(
              'meeting.status = :completed',
              { completed: 'COMPLETED' },
            )
            .orderBy('meeting.id', 'ASC')
            .getOne();

        if (!completedMeeting) {
          throw new BadRequestException(
            'Only completed meetings can be verified',
          );
        }

        const managerUserId = Number(
          completedMeeting.assignedTo || 0,
        );

        const verifiedBy = Number(
          this.getCurrentUserId(user) || 0,
        );

        if (
          !Number.isSafeInteger(managerUserId) ||
          managerUserId <= 0
        ) {
          throw new BadRequestException(
            'Completed meeting has no assigned manager',
          );
        }

        if (
          !Number.isSafeInteger(verifiedBy) ||
          verifiedBy <= 0 ||
          verifiedBy === managerUserId
        ) {
          throw new ForbiddenException(
            'Invalid verifier or self-verification',
          );
        }

        const remarks =
          String(body?.remarks || '').trim() || null;

        const latest = await repository.findOne({
          where: { meetingGroupId },
          order: { id: 'DESC' },
        });

        // Repeated identical submissions are idempotent.
        if (
          latest &&
          latest.status === status &&
          latest.remarks === remarks &&
          latest.meetingId === completedMeeting.id
        ) {
          return latest;
        }

        return repository.save(
          repository.create({
            meetingId: completedMeeting.id,
            meetingGroupId,
            managerUserId,
            status,
            remarks,
            verifiedBy,
            verifiedByName:
              this.getCurrentUserName(user) || '',
            verifiedAt: new Date(),
          }),
        );
      },
    );
  }

async addReviewRemark(
  id: number,
  body: any,
  user: any,
) {
  const meeting =
    await this.getAccessibleMeeting(
      id,
      user,
    );

  if (
    !this.isMeetingAssistant(user) &&
    !this.isOwner(user) &&
    !this.isMarketingHead(user)
  ) {
    throw new ForbiddenException(
      'Only meeting assistant, owner, or marketing head can add review remarks',
    );
  }

  const remark = String(
    body?.remark || '',
  ).trim();

  if (!remark) {
    throw new BadRequestException(
      'Review remark is required',
    );
  }

  const meetingGroupId =
    meeting.meetingGroupId ||
    meeting.id;

  const reviewRemark =
    this.meetingReviewRemarkRepository.create({
      meetingId: meeting.id,
      meetingGroupId,
      remark,
      createdBy:
        this.getCurrentUserId(user),
      createdByName:
        this.getCurrentUserName(user),
      createdByRole:
        this.getRoles(user).join(', '),
    });

  return this.meetingReviewRemarkRepository.save(
    reviewRemark,
  );
}

async getReviewRemarks(
  id: number,
  user: any,
) {
  const meeting =
    await this.getAccessibleMeeting(
      id,
      user,
    );

  const meetingGroupId =
    meeting.meetingGroupId ||
    meeting.id;

  return this.meetingReviewRemarkRepository
    .createQueryBuilder('reviewRemark')
    .where(
      `(
        reviewRemark.meetingGroupId = :meetingGroupId
        OR reviewRemark.meetingId = :meetingId
      )`,
      {
        meetingGroupId,
        meetingId: meeting.id,
      },
    )
    .andWhere(
  this.isSolarStore(user)
    ? `EXISTS (
        SELECT 1
        FROM "meetings" "linkedMeeting"
        WHERE "linkedMeeting"."id" = "reviewRemark"."meetingId"
          AND "linkedMeeting"."solarStoreId" = :solarStoreId
      )`
    : '1 = 1',
  this.isSolarStore(user)
    ? { solarStoreId: Number(meeting.solarStoreId) }
    : {},
)
.orderBy(
  'reviewRemark.createdAt',
  'DESC',
)
.getMany();
}

  async reassignMeeting(
  id: number,
  body: {
    assignedTo: number;
    assignedToName: string;
    scope?: 'single' | 'group';
  },
  user: any,
) {
  if (!this.isOwner(user) && !this.isMarketingHead(user)) {
    throw new ForbiddenException(
      'Only owner or marketing head can reassign meetings',
    );
  }

  const meeting = await this.getAccessibleMeeting(id, user);

  const assignedTo = Number(body.assignedTo);
  const assignedToName = String(body.assignedToName || '').trim();

  if (!assignedTo || Number.isNaN(assignedTo)) {
    throw new BadRequestException('Valid meeting manager is required');
  }

  if (!assignedToName) {
    throw new BadRequestException('Meeting manager name is required');
  }

  const currentUserId = this.getCurrentUserId(user);
  const currentUserName = this.getCurrentUserName(user);

  const scope = body.scope === 'single' ? 'single' : 'group';

  const accountabilityResult =
  await this.meetingAssignmentService
    .reassignMeetingWithAccountability(
      id,

      assignedTo,

      assignedToName,

      scope,

      user,
    );

if (accountabilityResult.handled === true) {
  const reassignedMeeting =
    await this.meetingRepository
      .findOneOrFail({
        where: {
          id,
        },
      });

  const occurrenceKey =
    `accountability-reassigned-${id}-${accountabilityResult.previousAssignedTo}-${assignedTo}-${Date.now()}`;

  if (
    'notificationRequired' in
      accountabilityResult &&

    accountabilityResult.notificationRequired &&

    'attemptId' in
      accountabilityResult &&

    accountabilityResult.attemptId
  ) {
    try {
      await this.meetingAssignmentNotificationService
        .notifyAssignment(
          accountabilityResult.attemptId,
        );
    } catch (error: unknown) {
      this.accountabilityLogger.error(
        `Reassigned meeting ${id} notification failed: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    }
  } else if (
    assignedTo !== currentUserId
  ) {
    void this.whatsappService
      .sendMeetingManagerAssignment(
        reassignedMeeting,

        currentUserId,

        occurrenceKey,
      );
  }

  /*
   * Preserve existing staff application
   * push notification behaviour.
   */
  if (assignedTo !== currentUserId) {
    void this.staffPushNotificationService
      .sendMeetingManagerAssignment(
        reassignedMeeting,

        currentUserId,

        occurrenceKey,
      );
  }

  return {
    message:
      scope === 'single'
        ? 'Meeting reassigned successfully'
        : 'Meeting group reassigned successfully',

    scope,

    groupId:
      accountabilityResult.meetingGroupId,

    assignedTo:
      accountabilityResult.assignedTo,

    assignedToName:
      accountabilityResult.assignedToName,
  };
}

  if (scope === 'single') {
  const previousAssignedTo = Number(
    meeting.assignedTo || 0,
  );

  const assignmentChanged =
    previousAssignedTo !== assignedTo;

  await this.meetingRepository.update(meeting.id, {
    assignedTo,
    assignedToName,
    updatedBy: currentUserId,
    updatedByName: currentUserName,
  });

  if (
    assignmentChanged &&
    assignedTo !== currentUserId
  ) {
    const occurrenceKey =
  `reassigned-${previousAssignedTo}-${assignedTo}-${Date.now()}`;

void this.whatsappService.sendMeetingManagerAssignment(
  {
    ...meeting,
    assignedTo,
  },
  currentUserId,
  occurrenceKey,
);

void this.staffPushNotificationService.sendMeetingManagerAssignment(
  {
    ...meeting,
    assignedTo,
  },
  currentUserId,
  occurrenceKey,
);
  }

  return {
    message: 'Meeting reassigned successfully',
    scope,
    assignedTo,
    assignedToName,
  };
}

 const groupId = meeting.meetingGroupId || meeting.id;

// Capture the latest meeting before group reassignment.
const latestMeetingBefore =
  await this.meetingRepository.findOne({
    where: [
      { meetingGroupId: groupId },
      { id: groupId },
    ],
    order: {
      updatedAt: 'DESC',
      createdAt: 'DESC',
      id: 'DESC',
    },
  });

const previousAssignedTo = Number(
  latestMeetingBefore?.assignedTo || 0,
);

const assignmentChanged =
  !!latestMeetingBefore &&
  previousAssignedTo !== assignedTo;

// Preserve existing group reassignment behaviour.
await this.meetingRepository
  .createQueryBuilder()
  .update(Meeting)
  .set({
    assignedTo,
    assignedToName,
    updatedBy: currentUserId,
    updatedByName: currentUserName,
  })
  .where(
    'meetingGroupId = :groupId OR id = :groupId',
    { groupId },
  )
  .execute();

// Notify only once for the meeting group.
if (
  assignmentChanged &&
  assignedTo !== currentUserId
) {
  const latestMeetingAfter =
    await this.meetingRepository.findOne({
      where: [
        { meetingGroupId: groupId },
        { id: groupId },
      ],
      order: {
        updatedAt: 'DESC',
        createdAt: 'DESC',
        id: 'DESC',
      },
    }).catch(() => null);

  if (
    latestMeetingAfter &&
    Number(latestMeetingAfter.assignedTo) === assignedTo
  ) {
    const occurrenceKey =
  `group-reassigned-${groupId}-${previousAssignedTo}-${assignedTo}-${Date.now()}`;

void this.whatsappService.sendMeetingManagerAssignment(
  latestMeetingAfter,
  currentUserId,
  occurrenceKey,
);

void this.staffPushNotificationService.sendMeetingManagerAssignment(
  latestMeetingAfter,
  currentUserId,
  occurrenceKey,
);
  }
}

return {
  message: 'Meeting group reassigned successfully',
  scope,
  groupId,
  assignedTo,
  assignedToName,
};
}

async bulkReassignMeetings(
  body: {
    assignedTo: number;
    assignedToName: string;
    filters?: any;
  },
  user: any,
) {
  if (
    !this.isOwner(user) &&
    !this.isMarketingHead(user)
  ) {
    throw new ForbiddenException(
      'Only owner or marketing head can bulk reassign meetings',
    );
  }

  const assignedTo = Number(body.assignedTo);
  const assignedToName = String(
    body.assignedToName || '',
  ).trim();

  const filters = body.filters || {};

  if (
    !Number.isInteger(assignedTo) ||
    assignedTo <= 0
  ) {
    throw new BadRequestException(
      'Valid meeting manager is required',
    );
  }

  if (!assignedToName) {
    throw new BadRequestException(
      'Meeting manager name is required',
    );
  }

  const ratingStatus = String(
    filters.ratingStatus || 'ALL',
  ).trim().toUpperCase();

  if (
    !['ALL', 'RATED', 'UNRATED'].includes(
      ratingStatus,
    )
  ) {
    throw new BadRequestException(
      'Invalid rating status',
    );
  }

  const ratingFrom =
    ratingStatus === 'UNRATED'
      ? null
      : this.normalizeMeetingRating(
          filters.ratingFrom,
        );

  const ratingTo =
    ratingStatus === 'UNRATED'
      ? null
      : this.normalizeMeetingRating(
          filters.ratingTo,
        );

  if (
    ratingFrom !== null &&
    ratingTo !== null &&
    ratingFrom > ratingTo
  ) {
    throw new BadRequestException(
      'Rating From cannot be greater than Rating To',
    );
  }

  const cleanFilter = (value: any) =>
    String(value ?? '').trim();

  const pendingFromDays = cleanFilter(
    filters.pendingFromDays,
  );

  const pendingToDays = cleanFilter(
    filters.pendingToDays,
  );

  for (const value of [
    pendingFromDays,
    pendingToDays,
  ]) {
    if (
      value !== '' &&
      (
        !Number.isInteger(Number(value)) ||
        Number(value) < 0
      )
    ) {
      throw new BadRequestException(
        'Invalid pending days filter',
      );
    }
  }

  if (
    pendingFromDays !== '' &&
    pendingToDays !== '' &&
    Number(pendingFromDays) >
      Number(pendingToDays)
  ) {
    throw new BadRequestException(
      'Pending From Days cannot be greater than Pending To Days',
    );
  }

  const safeFilters = {
    assignedTo: cleanFilter(
      filters.assignedTo,
    ),
    assignedToName: cleanFilter(
      filters.assignedToName,
    ),
    status: cleanFilter(filters.status),
    meetingCategory: cleanFilter(
      filters.meetingCategory,
    ),
    month: cleanFilter(filters.month),
    customerName: cleanFilter(
      filters.customerName,
    ),
    mobile: cleanFilter(filters.mobile),
    location: cleanFilter(filters.location),

    pendingFromDays,
    pendingToDays,

    followUpFilter: cleanFilter(
      filters.followUpFilter || 'WITHOUT',
    ).toUpperCase(),

    ratingFrom,
    ratingTo,
    ratingStatus,

    includeHistory: 'false',
    latestOnly: 'true',
  };

  const hasAnyFilter =
    !!safeFilters.assignedTo ||
    !!safeFilters.assignedToName ||
    !!safeFilters.status ||
    !!safeFilters.meetingCategory ||
    !!safeFilters.month ||
    !!safeFilters.customerName ||
    !!safeFilters.mobile ||
    !!safeFilters.location ||
    pendingFromDays !== '' ||
    pendingToDays !== '' ||
    ratingFrom !== null ||
    ratingTo !== null ||
    ratingStatus === 'RATED' ||
    ratingStatus === 'UNRATED';

  if (!hasAnyFilter) {
    throw new BadRequestException(
      'Please apply at least one filter before bulk assigning meetings',
    );
  }

 const matchingMeetingsQuery =
  this.buildMeetingListQuery(
    safeFilters,
    user,
  ).select('meeting.id', 'id');

  const result =
  await this.meetingRepository.manager
    .transaction(async (tx) => {
      const trackingEnabled =
        await this.meetingActivityEventService
          .lockActivityConfiguration(tx);

      const meetingRepo =
        tx.getRepository(Meeting);

      const updateData = {
        assignedTo,

        assignedToName,

        updatedBy:
          this.getCurrentUserId(user),

        updatedByName:
          this.getCurrentUserName(user),
      };

      /*
       * Preserve the original bulk update
       * when accountability is disabled.
       */
      if (!trackingEnabled) {
        return meetingRepo
          .createQueryBuilder()
          .update(Meeting)
          .set(updateData)
          .where(
            `"id" IN (${matchingMeetingsQuery.getQuery()})`,
          )
          .setParameters(
            matchingMeetingsQuery.getParameters(),
          )
          .execute();
      }

      /*
       * Capture the exact records selected
       * by the existing CRM filters.
       */
      const matchingRows =
        await tx
          .createQueryBuilder()
          .select(
            'matched.id',
            'id',
          )
          .from(
            `(${matchingMeetingsQuery.getQuery()})`,
            'matched',
          )
          .setParameters(
            matchingMeetingsQuery.getParameters(),
          )
          .getRawMany<{
            id: number;
          }>();

      const meetingIds = [
        ...new Set(
          matchingRows
            .map((row) => Number(row.id))
            .filter(
              (id) =>
                Number.isSafeInteger(id) &&
                id > 0,
            ),
        ),
      ];

      if (meetingIds.length === 0) {
        return {
          affected: 0,
        };
      }

      await this.meetingAssignmentService
        .synchronizeBulkReassignment(
          tx,

          meetingIds,

          assignedTo,

          assignedToName,

          user,
        );

      /*
       * Update only the originally
       * selected meeting records.
       */
      return meetingRepo
        .createQueryBuilder()
        .update(Meeting)
        .set(updateData)
        .where(
          '"id" = ANY(:meetingIds)',
          { meetingIds },
        )
        .execute();
    });

  return {
    message:
      'Filtered meetings reassigned successfully',
    affected: result.affected || 0,
    assignedTo,
    assignedToName,
  };
}

  async update(
    id: number,
    updateMeetingDto: UpdateMeetingDto,
    user: any,
  ): Promise<Meeting> {
      const existingMeeting = await this.getAccessibleMeeting(id, user);

this.assertCanModifyMeeting(existingMeeting, user);

this.assertNoGeographicalOverride(updateMeetingDto);

const requestedMeetingRating =
  updateMeetingDto.meetingRating !== undefined
    ? this.normalizeMeetingRating(
        updateMeetingDto.meetingRating,
      )
    : undefined;

const isRatingOnlyUpdate =
  requestedMeetingRating !== undefined &&
  Object.keys(updateMeetingDto).filter(
    (key) =>
      key !== 'meetingRating' &&
      (updateMeetingDto as any)[key] !== undefined,
  ).length === 0;

if (isRatingOnlyUpdate) {
  if (
    (existingMeeting.meetingRating ?? null) ===
    requestedMeetingRating
  ) {
    return existingMeeting;
  }

  const ratingUpdate = {
    meetingRating: requestedMeetingRating ?? null,
    meetingRatedBy: this.getCurrentUserId(user),
    meetingRatedAt: new Date(),

    // Preserve the existing meeting version order.
    updatedAt: existingMeeting.updatedAt,
  };

  await this.meetingRepository.update(
    existingMeeting.id,
    ratingUpdate,
  );

  return {
    ...existingMeeting,
    ...ratingUpdate,
  };
}

if (this.isSolarStore(user)) {
  const requestedLeadId = (updateMeetingDto as any).leadId;

  if (
    requestedLeadId !== undefined &&
    requestedLeadId !== null &&
    Number(requestedLeadId) !== Number(existingMeeting.leadId)
  ) {
    throw new ForbiddenException(
      'Solar Store cannot change the lead linked to an existing meeting',
    );
  }
}

if (
  updateMeetingDto.scheduledAt &&
  new Date(updateMeetingDto.scheduledAt as any).getTime() !==
    new Date(existingMeeting.scheduledAt).getTime()
) {
  throw new BadRequestException(
    'Meeting schedule cannot be changed directly. Please use Reschedule action.',
  );
}

const hasContext =
  !!String(updateMeetingDto.notes || '').trim() ||
  !!String(updateMeetingDto.managerRemarks || '').trim() ||
  !!String((updateMeetingDto as any).siteObservation || '').trim() ||
  !!String((updateMeetingDto as any).reason || '').trim() ||
  !!String((updateMeetingDto as any).outcome || '').trim();

if (!hasContext) {
  throw new BadRequestException(
    'Please add notes, remarks, observation, reason, or outcome before saving details',
  );
}

const currentUserId = this.getCurrentUserId(user);

    let assignedTo = (updateMeetingDto as any).assignedTo;
    let assignedToName = (updateMeetingDto as any).assignedToName;

    if (this.isSolarStore(user)) {
  assignedTo = existingMeeting.assignedTo;
  assignedToName = existingMeeting.assignedToName;
} else if (this.isOwnMeetingRole(user)) {
  assignedTo = existingMeeting.assignedTo || currentUserId;
  assignedToName =
    existingMeeting.assignedToName || this.getCurrentUserName(user);
}

       const version = await this.buildMeetingVersion(
  existingMeeting,
  {
    ...updateMeetingDto,

    meetingRating:
      requestedMeetingRating !== undefined
        ? requestedMeetingRating
        : existingMeeting.meetingRating ?? null,

    meetingRatedBy:
      requestedMeetingRating !== undefined &&
      requestedMeetingRating !==
        (existingMeeting.meetingRating ?? null)
        ? currentUserId
        : existingMeeting.meetingRatedBy ?? null,

    meetingRatedAt:
      requestedMeetingRating !== undefined &&
      requestedMeetingRating !==
        (existingMeeting.meetingRating ?? null)
        ? new Date()
        : existingMeeting.meetingRatedAt ?? null,

    solarStoreId: existingMeeting.solarStoreId ?? null,
    solarStoreName: existingMeeting.solarStoreName ?? null,

    scheduledAt: updateMeetingDto.scheduledAt
          ? new Date(updateMeetingDto.scheduledAt as any)
          : existingMeeting.scheduledAt,
        assignedTo,
        assignedToName,
        meetingCategory:
          (updateMeetingDto as any).meetingCategory ||
          existingMeeting.meetingCategory,
        panelGivenToCustomerKw:
          (updateMeetingDto as any).panelGivenToCustomerKw !== undefined
            ? this.normalizeDecimal((updateMeetingDto as any).panelGivenToCustomerKw)
            : existingMeeting.panelGivenToCustomerKw,
        inverterCapacityKw:
          (updateMeetingDto as any).inverterCapacityKw !== undefined
            ? this.normalizeDecimal((updateMeetingDto as any).inverterCapacityKw)
            : existingMeeting.inverterCapacityKw,
        structureKw:
          (updateMeetingDto as any).structureKw !== undefined
            ? this.normalizeDecimal((updateMeetingDto as any).structureKw)
            : existingMeeting.structureKw,
        proposedSystemKw:
          (updateMeetingDto as any).proposedSystemKw !== undefined
            ? this.normalizeDecimal((updateMeetingDto as any).proposedSystemKw)
            : existingMeeting.proposedSystemKw,
        meetingCount:
          (updateMeetingDto as any).meetingCount !== undefined
            ? Number((updateMeetingDto as any).meetingCount)
            : existingMeeting.meetingCount,
        convertToProject:
          (updateMeetingDto as any).convertToProject !== undefined
            ? Boolean((updateMeetingDto as any).convertToProject)
            : existingMeeting.convertToProject,
      } as any,
      user,
    );

    // Notify the new Meeting Manager only when
// the assigned manager has genuinely changed.
const previousAssignedTo = Number(
  existingMeeting.assignedTo || 0,
);

const newAssignedTo = Number(
  version.assignedTo || 0,
);

if (
  newAssignedTo > 0 &&
  newAssignedTo !== previousAssignedTo &&
  newAssignedTo !== currentUserId
) {
  let useLegacyNotification = true;

  if (
    version.meetingCategory ===
      MeetingCategory.COMPANY_MEETING &&

    !version.solarStoreId
  ) {
    try {
      const hasAccountabilityAssignment =
        await this.meetingAssignmentService
          .hasMeetingVersionAssignment(
            version.id,
            newAssignedTo,
          );

      useLegacyNotification =
        !hasAccountabilityAssignment;
    } catch (error: unknown) {
      useLegacyNotification = false;

      this.accountabilityLogger.error(
        `Meeting ${version.id} assignment notification verification failed: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    }
  }

  if (useLegacyNotification) {
    void this.whatsappService
      .sendMeetingManagerAssignment(
        version,
        currentUserId,
        `edited-assignment-${version.id}`,
      );
  }

  void this.staffPushNotificationService
    .sendMeetingManagerAssignment(
      version,
      currentUserId,
      `edited-assignment-${version.id}`,
    );
}

return version;
  }

  private async syncSolarMitraMeetingLink(
  meeting: Meeting,
  tx?: EntityManager,
) {
  const leadId =
    Number(meeting?.leadId || 0);

  if (!leadId) {
    return;
  }

  const referralRepository = tx
    ? tx.getRepository(SolarMitraReferral)
    : this.solarMitraReferralRepository;

  const referral =
    await referralRepository.findOne({
      where: {
        linkedLeadId: leadId,
        isHidden: false,
      },
      order: {
        id: 'DESC',
      },
    });

  if (!referral) {
    return;
  }

  referral.linkedMeetingId =
    meeting.id;

  if (
    referral.status ===
      SolarMitraReferralStatus.LEAD_CREATED ||
    referral.status ===
      SolarMitraReferralStatus.SUBMITTED
  ) {
    referral.status =
      SolarMitraReferralStatus
        .MEETING_SCHEDULED;
  }

  await referralRepository.save(
    referral,
  );
}

  private async createProjectFromMeetingIfNeeded(
  meeting: Meeting,
  user: any,
) {
  if (!meeting.convertToProject) {
    return null;
  }

  const existingProjects =
    await this.projectService.findAll(
      {
        page: 1,
        limit: 1,
        search: '',
        status: '',
        branch: '',
        owner: '',
      },
      {
        ...user,
        roles: ['OWNER'],
      },
    );

  const alreadyCreated =
    existingProjects.data.find(
      (project: any) =>
        Number(project.meetingId) ===
        Number(meeting.id),
    );

  if (alreadyCreated) {
    return alreadyCreated;
  }

  return this.projectService.create(
    {
      meetingId: meeting.id,
      leadId: meeting.leadId || undefined,
      customerName: meeting.customerName || '',
      customerPhone: meeting.mobile || '',
      city: '',
      zone: '',
      projectType: 'CASH' as any,
      remarks:
        meeting.notes ||
        meeting.managerRemarks ||
        meeting.siteObservation ||
        '',
      status: 'PENDING_APPROVAL' as any,
    },
    user,
  );
}

  async applyAction(
  id: number,
  actionData: {
  status: MeetingStatus | string;
  reason?: string;
  outcome?: string;
  nextAction?: string;
  managerRemarks?: string;
  notes?: string;
  siteObservation?: string;
  convertToProject?: boolean;
  newScheduledAt?: string;
gpsPhotoUrl?: string;
audioUrl?: string;

panelGivenToCustomerKw?: number;
panelOffered?: string;

inverterCapacityKw?: number;
inverterOffered?: string;

structureKw?: number;
structureOffered?: string;

proposedSystemKw?: number;
},
  user: any,
): Promise<Meeting> {
  const existingMeeting = await this.getAccessibleMeeting(id, user);

this.assertCanModifyMeeting(existingMeeting, user);

this.assertNoGeographicalOverride(actionData);

const hasContext =
  !!String(actionData.notes || '').trim() ||
  !!String(actionData.managerRemarks || '').trim() ||
  !!String(actionData.siteObservation || '').trim() ||
  !!String(actionData.reason || '').trim() ||
  !!String(actionData.outcome || '').trim();

if (!hasContext) {
  throw new BadRequestException(
    'Please add notes, remarks, observation, reason, or outcome before saving action',
  );
}

if (actionData.status === MeetingStatus.CONVERTED_TO_PROJECT) {
  const hasMeetingAddress =
    String(existingMeeting.address || '').trim() ||
    String(existingMeeting.gpsAddress || '').trim();

  if (!hasMeetingAddress) {
    throw new BadRequestException(
      'Meeting address is required before converting to project.',
    );
  }

  actionData.convertToProject = true;
}

const actionStatus = String(actionData.status || '');

const isCompletedSiteVisit =
  actionStatus === MeetingStatus.COMPLETED &&
  existingMeeting.meetingType === 'SITE_VISIT';

if (isCompletedSiteVisit && !actionData.gpsPhotoUrl) {
  throw new BadRequestException(
    'GPS/Site photo is required before completing a site visit',
  );
}

if (
  actionStatus === MeetingStatus.CANCELLED &&
  !String(actionData.reason || actionData.managerRemarks || '').trim()
) {
  throw new BadRequestException(
    'Reason or manager remarks are required before cancelling meeting',
  );
}

if (
  actionStatus === MeetingStatus.ON_HOLD &&
  !String(actionData.reason || actionData.managerRemarks || '').trim()
) {
  throw new BadRequestException(
    'Reason or manager remarks are required before putting meeting on hold',
  );
}

if (
  actionStatus === MeetingStatus.CNR &&
  !String(actionData.reason || actionData.managerRemarks || '').trim()
) {
  throw new BadRequestException(
    'Reason or manager remarks are required before marking CNR',
  );
}

if (actionData.status === MeetingStatus.RESCHEDULED) {

  const previousMeeting = {
  ...existingMeeting,
};

    if (!actionData.newScheduledAt) {
      throw new BadRequestException(
        'New scheduled date/time is required for rescheduling',
      );
    }

    if (!actionData.gpsPhotoUrl && !actionData.audioUrl) {
      throw new BadRequestException(
        'GPS photo or audio recording is required for rescheduling',
      );
    }

    existingMeeting.status = MeetingStatus.RESCHEDULED;

existingMeeting.scheduledAt = new Date(actionData.newScheduledAt);

existingMeeting.reason = actionData.reason || existingMeeting.reason;
existingMeeting.outcome = actionData.outcome || existingMeeting.outcome;
existingMeeting.nextAction = actionData.nextAction || existingMeeting.nextAction;
existingMeeting.managerRemarks =
  actionData.managerRemarks || existingMeeting.managerRemarks;
existingMeeting.notes = actionData.notes ?? existingMeeting.notes;

if (actionData.panelGivenToCustomerKw !== undefined) {
  existingMeeting.panelGivenToCustomerKw =
    this.normalizeDecimal(
      actionData.panelGivenToCustomerKw,
    );
}

if (actionData.panelOffered !== undefined) {
  existingMeeting.panelOffered =
    String(actionData.panelOffered).trim();
}

if (actionData.inverterCapacityKw !== undefined) {
  existingMeeting.inverterCapacityKw =
    this.normalizeDecimal(
      actionData.inverterCapacityKw,
    );
}

if (actionData.inverterOffered !== undefined) {
  existingMeeting.inverterOffered =
    String(actionData.inverterOffered).trim();
}

if (actionData.structureKw !== undefined) {
  existingMeeting.structureKw =
    this.normalizeDecimal(
      actionData.structureKw,
    );
}

if (actionData.structureOffered !== undefined) {
  existingMeeting.structureOffered =
    String(actionData.structureOffered).trim();
}

if (actionData.proposedSystemKw !== undefined) {
  existingMeeting.proposedSystemKw =
    this.normalizeDecimal(
      actionData.proposedSystemKw,
    );
}

(existingMeeting as any).gpsPhotoUrl =
  actionData.gpsPhotoUrl || (existingMeeting as any).gpsPhotoUrl;

(existingMeeting as any).audioUrl =
  actionData.audioUrl || (existingMeeting as any).audioUrl;

existingMeeting.updatedBy = this.getCurrentUserId(user);
existingMeeting.updatedByName = this.getCurrentUserName(user);

const expectedActivityType =
  this.getMeetingActivityType(
    previousMeeting,
    existingMeeting,
  );

const shouldTrackActivity =
  !!expectedActivityType &&
  Number(existingMeeting.assignedTo) ===
    this.getCurrentUserId(user);

const savedMeeting =
  shouldTrackActivity
    ? await this.meetingRepository.manager
        .transaction(async (tx) => {
          const trackingEnabled =
            await this.meetingActivityEventService
              .lockActivityConfiguration(tx);

          // Validate the original meeting before saving activity.
          // Use the same group lock order as assignment operations.
          if (
            trackingEnabled &&
            previousMeeting.meetingCategory ===
              MeetingCategory.COMPANY_MEETING &&
            !previousMeeting.solarStoreId
          ) {
            await this.meetingAssignmentService
              .lockMeetingForVersionUpdate(
                tx,
                previousMeeting,
              );
          }

          const saved =
            await tx
              .getRepository(Meeting)
              .save(existingMeeting);

          const activityType =
            this.getMeetingActivityType(
              previousMeeting,
              saved,
            );

          if (
            trackingEnabled &&
            activityType
          ) {
            await this.meetingActivityEventService
              .recordEvent(
                tx,
                {
                  meetingId: saved.id,

                  activityType,

                  referenceType: 'MEETING',

                  referenceId: saved.id,
                },
                user,
              );
          }

          return saved;
        })
    : await this.meetingRepository.save(
        existingMeeting,
      );

const activityType =
  this.getMeetingActivityType(
    previousMeeting,
    savedMeeting,
  );

if (activityType) {
  await this.recordSavedMeetingActivity(
    savedMeeting,
    activityType,
    user,
  );
}

return savedMeeting;
  }

  const updatedMeeting =
  await this.buildMeetingVersion(
    existingMeeting,
    {
      status: actionData.status as MeetingStatus,
      reason: actionData.reason,
      outcome: actionData.outcome,
      nextAction: actionData.nextAction,
      managerRemarks: actionData.managerRemarks,
      notes:
        actionData.notes ??
        existingMeeting.notes,
      gpsPhotoUrl: actionData.gpsPhotoUrl,
      audioUrl: actionData.audioUrl,
      convertToProject:
        actionData.convertToProject !== undefined
          ? Boolean(actionData.convertToProject)
          : existingMeeting.convertToProject,
    } as any,
    user,
  );

// Project creation is handled from frontend project create form
// after meeting prefill, so incomplete projects are not created here.

return updatedMeeting;
}

  async updateStatus(
    id: number,
    payload: any,
    user: any,
  ): Promise<Meeting> {
    if (typeof payload === 'string') {
      return this.applyAction(
        id,
        {
          status: payload,
        },
        user,
      );
    }

    return this.applyAction(
      id,
      {
        status: payload?.status,
        reason: payload?.reason,
        outcome: payload?.outcome,
        nextAction: payload?.nextAction,
        managerRemarks: payload?.managerRemarks,
        notes: payload?.notes,
        convertToProject: payload?.convertToProject,
      },
      user,
    );
  }

  async processCustomerAppointmentReminderWhatsapp() {
  const automation = await this.whatsappService.getAutomation(
    'CUSTOMER_APPOINTMENT_REMINDER',
  );

  if (!automation) {
    return {
      processed: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: 'AUTOMATION_NOT_FOUND',
    };
  }

  if (!automation.isEnabled) {
    return {
      processed: 0,
      sent: 0,
      skipped: 0,
      failed: 0,
      reason: 'AUTOMATION_DISABLED',
    };
  }

  const useMeetingManagerCallButton =
  automation.templateName ===
  'customer_appointment_reminder_call_v2';

  const offsetMinutes = Math.max(
    Number(automation.triggerOffsetMinutes || 0),
    0,
  );

  /*
   * Appointment reminders are currently configured as a
   * day-based reminder (1440 minutes = 1 day).
   *
   * We deliberately use calendar dates in Asia/Kolkata rather
   * than "exactly 24 hours from cron execution", because meetings
   * may be scheduled at any time during the target day.
   */
  const offsetDays = Math.floor(
    offsetMinutes / (24 * 60),
  );

  const getIndiaDateString = (
  date: Date,
): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const getPart = (type: string) =>
    parts.find((part) => part.type === type)?.value || '';

  return `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
};

  const now = new Date();

  /*
   * Convert the current instant to an India calendar date first.
   * Then calculate the target calendar date.
   */
  const todayIndia = getIndiaDateString(now);

  const [
    todayYear,
    todayMonth,
    todayDay,
  ] = todayIndia.split('-').map(Number);

  const targetDateBase = new Date(
    Date.UTC(
      todayYear,
      todayMonth - 1,
      todayDay + offsetDays,
      12,
      0,
      0,
    ),
  );

  const targetDateIndia =
    getIndiaDateString(targetDateBase);

    /*
 * Meeting scheduledAt values are stored as UTC-equivalent
 * timestamps without timezone.
 *
 * Convert the target IST calendar day into UTC boundaries
 * before querying PostgreSQL.
 */
const targetDayStartUtc = new Date(
  `${targetDateIndia}T00:00:00+05:30`,
);

const targetDayEndUtc = new Date(
  targetDayStartUtc.getTime() +
    24 * 60 * 60 * 1000,
);

const startOfDayUtc =
  targetDayStartUtc.toISOString().slice(0, 19).replace('T', ' ');

const endOfDayUtc =
  targetDayEndUtc.toISOString().slice(0, 19).replace('T', ' ');

  /*
   * scheduledAt is timestamp without timezone in the current
   * meeting model. Query the target calendar day directly.
   *
   * We include SCHEDULED and RESCHEDULED because your existing
   * reschedule workflow keeps the same record and changes its
   * status to RESCHEDULED.
   */
  const meetings = await this.meetingRepository
    .createQueryBuilder('meeting')
    .where(
      'meeting.status IN (:...statuses)',
      {
        statuses: [
          MeetingStatus.SCHEDULED,
          MeetingStatus.RESCHEDULED,
        ],
      },
    )
    .andWhere(
  'meeting.scheduledAt >= :startOfDay',
  {
    startOfDay: startOfDayUtc,
  },
)
.andWhere(
  'meeting.scheduledAt < :endOfDay',
  {
    endOfDay: endOfDayUtc,
  },
)

/*
 * Only the latest version of each meeting group can
 * generate an appointment reminder.
 *
 * This prevents an older scheduled/rescheduled version
 * from sending after a newer version has been created.
 *
 * Meetings without a meetingGroupId remain eligible.
 */
.andWhere(`
  (
    meeting."meetingGroupId" IS NULL
    OR NOT EXISTS (
      SELECT 1
      FROM "meetings" newer_meeting
      WHERE newer_meeting."meetingGroupId" = meeting."meetingGroupId"
        AND (
          newer_meeting."createdAt" > meeting."createdAt"
          OR (
            newer_meeting."createdAt" = meeting."createdAt"
            AND newer_meeting."id" > meeting."id"
          )
        )
    )
  )
`)
.orderBy(
  'meeting.scheduledAt',
  'ASC',
)

.getMany();

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  for (const meeting of meetings) {
    try {
      const customerPhone =
        String(meeting.mobile || '').trim();

      if (!customerPhone) {
        skipped += 1;
        continue;
      }

      const customerName =
        String(
          meeting.customerName || 'Customer',
        ).trim() || 'Customer';

        /*
 * Retrieve the assigned Meeting Manager's
 * name and mobile number for the existing
 * appointment reminder.
 *
 * The meeting creator is not automatically
 * treated as the assigned Meeting Manager.
 */
const assignedMeetingManagerId =
  Number(meeting.assignedTo || 0);

let meetingManagerName =
  String(meeting.assignedToName || '').trim();

let meetingManagerPhone = '';

if (assignedMeetingManagerId > 0) {
  const staffMember =
  await this.staffMemberRepository.findOne({
    where: {
      linkedUserId: assignedMeetingManagerId,
      isActive: true,
    },
    order: {
      id: 'DESC',
    },
  });

  if (staffMember) {
    meetingManagerName =
      meetingManagerName ||
      String(staffMember.fullName || '').trim();

    meetingManagerPhone =
      String(staffMember.mobile || '').trim();
  }
}

/*
 * Keep both template variables non-empty
 * so missing staff details do not prevent
 * the appointment reminder from being sent.
 */
meetingManagerName =
  meetingManagerName || 'Aditya Solars Team';

meetingManagerPhone =
  meetingManagerPhone || 'Contact Aditya Solars Office';

      /*
 * Meeting scheduledAt is stored as a timestamp
 * without timezone. Preserve its wall-clock
 * date/time without shifting it to another zone.
 */
/*
 * scheduledAt is stored as PostgreSQL
 * timestamp without time zone.
 *
 * TypeORM/pg returns a Date object. Its UTC
 * components preserve the stored wall-clock
 * values when parsed in a UTC environment.
 */
const rawScheduledAt = meeting.scheduledAt;

if (!rawScheduledAt) {
  skipped += 1;
  continue;
}

const scheduledAt = new Date(rawScheduledAt);

if (Number.isNaN(scheduledAt.getTime())) {
  skipped += 1;
  continue;
}

const appointmentDate =
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(scheduledAt);

const appointmentTime =
  new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(scheduledAt);

      const appointmentType =
        meeting.meetingType ===
        'SITE_VISIT'
          ? 'Site Visit'
          : meeting.meetingType ===
              'OFFICE_MEETING'
            ? 'Office Meeting'
            : meeting.meetingType ===
                'PHONE_DISCUSSION'
              ? 'Phone Discussion'
              : meeting.meetingType ===
                  'VIDEO_MEETING'
                ? 'Video Meeting'
                : 'Appointment';

                const meetingContactToken =
  useMeetingManagerCallButton
    ? this.createMeetingContactToken(meeting)
    : null;

      const result =
        await this.whatsappService.executeAutomation(
          {
            automationKey:
              'CUSTOMER_APPOINTMENT_REMINDER',

            recipientPhone:
              customerPhone,

            recipientName:
              customerName,

            referenceType:
              'MEETING',

            referenceId:
              meeting.id,

            /*
             * Including scheduledAt is important.
             *
             * If a meeting is rescheduled after a reminder was
             * already sent, the new appointment gets a new
             * occurrence key and can receive its new reminder.
             */
            occurrenceKey:
              `appointment-${new Date(
                meeting.scheduledAt,
              ).toISOString()}`,

            components: [
  {
    type: 'body',
    parameters: [
      {
        type: 'text',
        text: customerName,
      },
      {
        type: 'text',
        text: appointmentDate,
      },
      {
        type: 'text',
        text: appointmentTime,
      },
      {
        type: 'text',
        text: appointmentType,
      },
      ...(
  (
    useMeetingManagerCallButton ||
    automation.templateName ===
      'customer_appointment_reminder_hi'
  )
    ? [
        {
          type: 'text',
          text: meetingManagerName,
        },
        {
          type: 'text',
          text: meetingManagerPhone,
        },
      ]
    : []
),
    ],
  },
  ...(meetingContactToken
  ? [
      {
        type: 'button',
        sub_type: 'url',
        index: '0',
        parameters: [
          {
            type: 'text',
            text: meetingContactToken,
          },
        ],
      },
    ]
  : []),
],
          },
        );

      if (result.sent) {
        sent += 1;
      } else {
        skipped += 1;
      }
    } catch (error: any) {
      failed += 1;

      console.error(
        `Customer appointment WhatsApp failed for meeting ${meeting.id}:`,
        error?.response?.data ||
          error?.message ||
          error,
      );
    }
  }

  return {
    processed: meetings.length,
    sent,
    skipped,
    failed,
    targetDate: targetDateIndia,
    triggerOffsetMinutes:
      offsetMinutes,
    triggerOffsetDays:
      offsetDays,
  };
}

@Cron('0 0 9 * * *', {
  name: 'customer-appointment-reminder-whatsapp',
  timeZone: 'Asia/Kolkata',
  waitForCompletion: true,
})
async handleCustomerAppointmentReminderWhatsappCron() {
  try {
    const result =
      await this.processCustomerAppointmentReminderWhatsapp();

    console.log(
      `Customer appointment WhatsApp cron completed: ${JSON.stringify(result)}`,
    );
  } catch (error: any) {
    console.error(
      'Customer appointment WhatsApp cron failed:',
      error?.stack ||
        error?.message ||
        error,
    );
  }
}

  async remove(id: number, user: any): Promise<{ message: string }> {
    const existingMeeting = await this.getAccessibleMeeting(id, user);

this.assertCanModifyMeeting(existingMeeting, user);

let assignmentNotificationAttemptId:
  number | null = null;

if (
  existingMeeting.meetingCategory ===
    MeetingCategory.COMPANY_MEETING &&
  !existingMeeting.solarStoreId
) {
  assignmentNotificationAttemptId =
    await this.meetingRepository.manager
      .transaction(async (tx) => {
        const trackingEnabled =
  await this.meetingActivityEventService
    .lockActivityConfiguration(tx);

if (trackingEnabled) {
  await this.meetingAssignmentService
    .lockMeetingForDeletion(
      tx,
      id,
    );
}

// Revalidate the requested record inside
// the deletion transaction.
        const lockedMeeting =
          await tx
            .getRepository(Meeting)
            .findOneOrFail({
              where: { id },
              lock: {
                mode: 'pessimistic_write',
              },
            });

        this.assertCanModifyMeeting(
          lockedMeeting,
          user,
        );

        const reconciliation =
          trackingEnabled
            ? await this.meetingAssignmentService
                .synchronizeMeetingDeletion(
                  tx,
                  id,
                  user,
                )
            : null;

        await tx
          .getRepository(Meeting)
          .delete(id);

        if (
          !reconciliation?.restartAssignment ||
          !reconciliation.survivingMeetingId ||
          !reconciliation.survivingManagerUserId
        ) {
          return null;
        }

        const assignment =
          await this.meetingAssignmentService
            .startAssignmentCycle(
              reconciliation.survivingMeetingId,
              user,
              {
                preferredManagerUserId:
                  reconciliation.survivingManagerUserId,

                assignmentSource:
                  'MEETING_DELETION_RESTORED_ASSIGNMENT',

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
          assignment.attempt
        ) {
          return assignment.attempt.id;
        }

        if (assignment.handled) {
          throw new BadRequestException(
            'Unexpected existing assignment during meeting deletion. Please refresh and retry.',
          );
        }

        // Preserve the surviving meeting's existing
        // ownership if accountability routing is
        // unavailable.
        return null;
      });
} else {
  await this.meetingRepository.delete(id);
}

if (assignmentNotificationAttemptId) {
  try {
    await this.meetingAssignmentNotificationService
      .notifyAssignment(
        assignmentNotificationAttemptId,
      );
  } catch (error: any) {
    this.accountabilityLogger.error(
      `Restored assignment notification failed for attempt ${assignmentNotificationAttemptId}: ${error?.message || error}`,
    );
  }
}

    return {
      message: `Meeting with ID ${id} deleted successfully`,
    };
  }
}
