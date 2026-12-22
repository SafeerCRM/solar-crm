import { LeadCategory } from '../leads/lead-category.entity';
import { MeetingGeographyService } from '../meeting-accountability/meeting-geography.service';

import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import * as XLSX from 'xlsx';
import {
  CallDirection,
  CallLog,
  CallProvider,
  CallReviewStatus,
} from './call-log.entity';
import { Lead, LeadStatus } from '../leads/lead.entity';
import {
  FollowUp,
  FollowUpStatus,
  FollowUpType,
} from '../followup/follow-up.entity';
import {
  ContactStatus,
  TelecallingContact,
} from './telecalling-contact.entity';
import { User } from '../users/user.entity';
import { ContactCallHistory } from './contact-call-history.entity';
import { ContactNote } from './contact-note.entity';
import { UserRole } from '../users/user.entity';
import {
  Meeting,
  MeetingCategory,
  MeetingStatus,
} from '../meeting/meeting.entity';
import { Cron } from '@nestjs/schedule';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { LeadsService } from '../leads/leads.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { StaffPushNotificationService } from '../push-notification/staff-push-notification.service';
import { MeetingAssignmentService } from '../meeting-accountability/meeting-assignment.service';
import { MeetingAssignmentNotificationService } from '../meeting-accountability/meeting-assignment-notification.service';
import { MeetingActivityEventService } from '../meeting-accountability/meeting-activity-event.service';

type RecycleContactFilters = {
  fromTelecallerId: number;

  name?: string;
  phone?: string;
  city?: string;
  zone?: string;

  contactStatus?: string;
  callStatus?: string;
  sourceModule?: string;

  hasCalled?: string;

  recycleDays?: number;
};

type StorageAssignmentFilters = {
  name?: string;
  phone?: string;
  city?: string;
  zone?: string;

  contactStatus?: string;
  callStatus?: string;
  sourceModule?: string;

  hasCalled?: string;
};

type StorageAssignmentRequest = StorageAssignmentFilters & {
  mode: 'SELECTED' | 'FILTERED';
  assignedTo: number;

  contactIds?: number[];
  count?: number;
};

@Injectable()
export class TelecallingService {
  constructor(
    private readonly meetingGeographyService: MeetingGeographyService,

    @InjectRepository(CallLog)
    private readonly callLogRepository: Repository<CallLog>,
    @InjectRepository(TelecallingContact)
private readonly telecallingContactRepository: Repository<TelecallingContact>,
@InjectRepository(Meeting)
private readonly meetingRepository: Repository<Meeting>,

    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,

    @InjectRepository(FollowUp)
    private readonly followUpRepository: Repository<FollowUp>,

    @InjectRepository(TelecallingContact)
    private readonly contactRepository: Repository<TelecallingContact>,

    @InjectRepository(User)
    private readonly userRepository: Repository<User>,

    @InjectRepository(ContactCallHistory)
    private readonly contactCallHistoryRepository: Repository<ContactCallHistory>,

    @InjectRepository(ContactNote)
    private readonly contactNoteRepository: Repository<ContactNote>,

    private readonly leadsService: LeadsService,

    private readonly whatsappService: WhatsappService,

   private readonly staffPushNotificationService:
  StaffPushNotificationService,

private readonly meetingAssignmentService:
  MeetingAssignmentService,

private readonly meetingAssignmentNotificationService:
  MeetingAssignmentNotificationService,

private readonly meetingActivityEventService:
  MeetingActivityEventService,

) {}

  private getRoles(user: any): string[] {
    if (Array.isArray(user?.roles)) return user.roles;
    if (user?.role) return [user.role];
    return [];
  }

  private hasAnyRole(user: any, allowedRoles: string[]): boolean {
    const roles = this.getRoles(user);
    return allowedRoles.some((role) => roles.includes(role));
  }

  private hasRole(user: any, role: string): boolean {
    if (Array.isArray(user?.roles)) {
      return user.roles.includes(role);
    }
    return user?.role === role;
  }

  private normalizeHeader(value: string): string {
    return String(value || '')
      .trim()
      .toLowerCase()
      .replace(/[\s_.-]+/g, '');
  }

  private normalizePhone(value: any): string {
    const digits = String(value || '').replace(/\D/g, '');
    if (!digits) return '';
    return digits.slice(-10);
  }

  private normalizeLeadPotential(value?: string): string | undefined {
    const normalized = String(value || '').trim().toUpperCase();
    if (!normalized) return undefined;

    if (normalized === 'LOW' || normalized === 'MEDIUM' || normalized === 'HIGH') {
      return normalized;
    }

    return undefined;
  }

  private getMappedValue(
    row: Record<string, any>,
    aliases: string[],
  ): string {
    const normalizedRow: Record<string, any> = {};

    Object.keys(row || {}).forEach((key) => {
      normalizedRow[this.normalizeHeader(key)] = row[key];
    });

    for (const alias of aliases) {
      const normalizedAlias = this.normalizeHeader(alias);
      const value = normalizedRow[normalizedAlias];

      if (
        value !== undefined &&
        value !== null &&
        String(value).trim() !== ''
      ) {
        return String(value).trim();
      }
    }

    return '';
  }

  private getContactLocationLabel(
    contact: Partial<TelecallingContact> & {
      address?: string;
      location?: string;
    },
  ): string {
    return String(
      contact?.city ||
        (contact as any)?.address ||
        (contact as any)?.location ||
        '',
    ).trim();
  }

  private normalizeCallStatus(value?: string): string {
    const normalized = String(value || '').trim().toUpperCase();
    return normalized || 'CONNECTED';
  }

  private isStageProgressionValid(current: string | undefined, next: string): boolean {
  const order = ['TELECALLING', 'REVIEW', 'LEAD', 'MEETING', 'PROJECT'];
  const currentStage = current || 'TELECALLING';

  return order.indexOf(next) >= order.indexOf(currentStage);
}

  private applyViewRestrictionsToContactQuery(
  qb: any,
  user: any,
  normalizedView: string,
) {
  // ✅ TELECALLER → only assigned active contacts
  if (this.hasAnyRole(user, ['TELECALLER'])) {
    qb.where('contact.assignedTo = :assignedTo', { assignedTo: user.id });
qb.andWhere('contact.isInStorage = false');
qb.andWhere(`contact.stage = :stage`, {
  stage: 'TELECALLING',
});
return;
  }

  // ✅ TELECALLING ASSISTANT → only review assigned contacts
  if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
    qb.where('contact.reviewAssignedTo = :reviewAssignedTo', {
  reviewAssignedTo: user.id,
});
qb.andWhere('contact.isInStorage = false');
qb.andWhere(`COALESCE(contact.stage, 'TELECALLING') = :stage`, {
  stage: 'REVIEW',
});
return;
  }

  // ✅ STORAGE VIEW
  if (normalizedView === 'storage') {
    if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
      throw new ForbiddenException(
        'Only owner or telecalling manager can view storage contacts',
      );
    }

    qb.where('contact.isInStorage = true');
    return;
  }

  // ✅ DEFAULT ACTIVE
  qb.where('contact.isInStorage = false');
qb.andWhere(`COALESCE(contact.stage, 'TELECALLING') = :stage`, {
  stage: 'TELECALLING',
});
}

  private async getAccessibleContact(id: number, user: any) {
    const contact = await this.contactRepository.findOne({
      where: { id },
    });

    if (!contact) {
      throw new NotFoundException('Telecalling contact not found');
    }

    if (this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
      return contact;
    }

    if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
      if (contact.reviewAssignedTo !== user.id) {
        throw new ForbiddenException(
          'You can only access your assigned review contacts',
        );
      }
      return contact;
    }

    if (this.hasAnyRole(user, ['TELECALLER'])) {
      if (contact.assignedTo !== user.id) {
        throw new ForbiddenException(
          'You can only access your assigned contacts',
        );
      }
      return contact;
    }

    throw new ForbiddenException('You do not have access to this contact');
  }


  async uploadCallRecording(
  file: any,
  body: {
    contactId?: string;
    callLogId?: string;
    historyId?: string;
  },
  user: any,
) {
  if (!file) {
    throw new BadRequestException('Recording file is required');
  }

  const mimeType = String(file.mimetype || '');

  if (!mimeType.startsWith('audio/')) {
    throw new BadRequestException('Only audio files are allowed');
  }

  const maxSize = 15 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new BadRequestException('Recording file must be less than 15 MB');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_CALL_RECORDINGS_BUCKET || 'call-recordings';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const contactId = body?.contactId ? Number(body.contactId) : undefined;
  const callLogId = body?.callLogId ? Number(body.callLogId) : undefined;
  const historyId = body?.historyId ? Number(body.historyId) : undefined;

  if (contactId) {
    await this.getAccessibleContact(contactId, user);
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const originalName = String(file.originalname || 'recording');
  const extension = originalName.includes('.')
    ? originalName.split('.').pop()
    : mimeType.split('/')[1] || 'audio';

  const safeExtension = String(extension || 'audio').replace(
    /[^a-zA-Z0-9]/g,
    '',
  );

  const filePath = `recordings/user-${user?.id || 'unknown'}/${Date.now()}-${randomUUID()}.${safeExtension}`;

  const uploadResult = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (uploadResult.error) {
    throw new BadRequestException(uploadResult.error.message);
  }

  const publicUrlResult = supabase.storage.from(bucket).getPublicUrl(filePath);
  const recordingUrl = publicUrlResult.data.publicUrl;

  if (callLogId) {
    await this.callLogRepository.update(callLogId, {
      recordingUrl,
    });
  }

  if (historyId) {
    await this.contactCallHistoryRepository.query(
      `UPDATE contact_call_history SET "recordingUrl" = $1 WHERE id = $2`,
      [recordingUrl, historyId],
    );
  }

  return {
    message: 'Recording uploaded successfully',
    recordingUrl,
    filePath,
  };
}

  async create(data: Partial<CallLog>) {
    const log = this.callLogRepository.create({
      ...data,
      callStatus: this.normalizeCallStatus(data.callStatus),
      reviewStatus: data.reviewStatus || CallReviewStatus.PENDING,
      providerName: data.providerName || CallProvider.MANUAL,
      callDirection: data.callDirection || CallDirection.OUTBOUND,
      disposition: data.disposition || data.callStatus || undefined,
      leadPotential: this.normalizeLeadPotential((data as any).leadPotential),
    });

    const savedLog = await this.callLogRepository.save(log);

    if (!data.leadId) {
      return savedLog;
    }

    const lead = await this.leadRepository.findOne({
      where: { id: data.leadId },
    });

    if (!lead) {
      return savedLog;
    }

    if (data.callStatus === 'INTERESTED') {
      lead.status = LeadStatus.INTERESTED;
    } else if (data.callStatus === 'NOT_INTERESTED') {
      lead.status = LeadStatus.LOST;
    } else if (
      data.callStatus === 'CALLBACK' ||
      data.callStatus === 'CONNECTED' ||
      data.callStatus === 'CNR' ||
      data.callStatus === 'PROPOSAL_SENT'
    ) {
      lead.status = LeadStatus.CONTACTED;
    }

        if (data.nextFollowUpDate) {
      lead.nextFollowUpDate = data.nextFollowUpDate;
    }

    if (data.callNotes) {
      lead.remarks = data.callNotes;
    }

    if (!lead.assignedTo && data.telecallerId) {
      lead.assignedTo = data.telecallerId;
    }

    await this.leadRepository.save(lead);

        if (data.nextFollowUpDate && data.telecallerId) {
      const followUp = this.followUpRepository.create({
  leadId: data.leadId,
  contactId:
  data.contactId !== undefined && data.contactId !== null
    ? Number(data.contactId)
    : undefined,
customerName: (data as any).customerName || undefined,
customerPhone: (data as any).customerPhone || undefined,
  assignedTo: data.telecallerId,
        createdBy: data.telecallerId,
        createdByName: data.telecallerId
          ? `User ${data.telecallerId}`
          : 'Unknown User',
        sourceModule: 'TELECALLING',
        sourceStage: 'LEAD_CALL',
        followUpType:
          data.callStatus === 'CALLBACK'
            ? FollowUpType.CALLBACK
            : data.callStatus === 'INTERESTED'
            ? FollowUpType.CALL
            : FollowUpType.GENERAL,
        note:
          data.callNotes ||
          (data.callStatus === 'INTERESTED'
            ? 'Interested follow-up created from telecalling'
            : data.callStatus === 'CALLBACK'
            ? 'Callback follow-up created from telecalling'
            : 'Follow-up created from telecalling reminder'),
        followUpDate: data.nextFollowUpDate,
        status: FollowUpStatus.PENDING,
      });

      await this.followUpRepository.save(followUp);
    }

    return savedLog;
  }

  async findAll() {
  return this.callLogRepository.find({
    order: { createdAt: 'DESC' },
    take: 100, // 🔥 safety limit
  });
}

  async findByLead(leadId: number) {
    return this.callLogRepository.find({
      where: { leadId },
      order: { createdAt: 'DESC' },
    });
  }

  async getNeverCalled() {
  return this.leadRepository
    .createQueryBuilder('lead')
    .where((qb) => {
      const subQuery = qb
        .subQuery()
        .select('1')
        .from(CallLog, 'call')
        .where('call.leadId = lead.id')
        .getQuery();

      return `NOT EXISTS ${subQuery}`;
    })
    .orderBy('lead.createdAt', 'DESC')
    .take(100)
    .getMany();
}

  async getByCallStatus(callStatus: string) {
    return this.callLogRepository.find({
      where: { callStatus },
      order: { createdAt: 'DESC' },
    });
  }

  async getTodayFollowUps() {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const end = new Date();
    end.setHours(23, 59, 59, 999);

    return this.followUpRepository.find({
      where: {
        followUpDate: Between(start, end),
        status: In([FollowUpStatus.PENDING]),
      },
      order: { followUpDate: 'ASC' },
    });
  }

    async getByTelecaller(
    telecallerId: number,
    filters: {
      page?: number;
      limit?: number;
      name?: string;
      phone?: string;
      city?: string;
      callResult?: string;
      leadPotential?: string;
    } = {},
  ) {
    const page = Number(filters.page) > 0 ? Number(filters.page) : 1;
    const limit =
      Number(filters.limit) > 0 ? Math.min(Number(filters.limit), 100) : 50;

    const skip = (page - 1) * limit;

    const normalizedName = String(filters.name || '').trim().toLowerCase();
    const normalizedPhone = String(filters.phone || '').trim().toLowerCase();
    const normalizedCity = String(filters.city || '').trim().toLowerCase();
    const normalizedCallResult = String(filters.callResult || '').trim().toUpperCase();
    const normalizedLeadPotential = String(filters.leadPotential || '')
      .trim()
      .toUpperCase();

    const qb = this.callLogRepository
  .createQueryBuilder('call')
  .leftJoinAndSelect('call.lead', 'lead')
  .leftJoin(TelecallingContact, 'contact', 'contact.id = call.contactId')
  .addSelect([
    'contact.id',
    'contact.name',
    'contact.phone',
    'contact.city',
    'contact.zone',
    'contact.address',
    'contact.location',
  ])
  .where(
  `(
    (call.contactId IS NOT NULL AND contact.assignedTo = :telecallerId)
    OR
    (call.contactId IS NULL AND call.telecallerId = :telecallerId)
  )`,
  { telecallerId },
)
.andWhere(`COALESCE(contact.stage, 'TELECALLING') = :stage`, {
  stage: 'TELECALLING',
})
.orderBy('call.createdAt', 'DESC');

    if (normalizedCallResult) {
  qb.andWhere(
    `(UPPER(COALESCE(call.disposition, '')) = :callResult OR UPPER(COALESCE(call.callStatus, '')) = :callResult)`,
    { callResult: normalizedCallResult },
  );
}

    if (normalizedLeadPotential) {
      qb.andWhere(`UPPER(COALESCE(call.leadPotential, '')) = :leadPotential`, {
        leadPotential: normalizedLeadPotential,
      });
    }

    if (normalizedName) {
  qb.andWhere(
    `(
      LOWER(COALESCE(lead.name, '')) LIKE :name
      OR LOWER(COALESCE(contact.name, '')) LIKE :name
    )`,
    { name: `%${normalizedName}%` },
  );
}

    if (normalizedPhone) {
  qb.andWhere(
    `(
      LOWER(COALESCE(lead.phone, '')) LIKE :phone
      OR LOWER(COALESCE(contact.phone, '')) LIKE :phone
    )`,
    { phone: `%${normalizedPhone}%` },
  );
}

    if (normalizedCity) {
  qb.andWhere(
    `(
      LOWER(COALESCE(lead.city, '')) LIKE :city
      OR LOWER(COALESCE(lead.zone, '')) LIKE :city
      OR LOWER(COALESCE(contact.city, '')) LIKE :city
      OR LOWER(COALESCE(contact.zone, '')) LIKE :city
      OR LOWER(COALESCE(contact.address, '')) LIKE :city
      OR LOWER(COALESCE(contact.location, '')) LIKE :city
    )`,
    { city: `%${normalizedCity}%` },
  );
}

    const rawCalls = await qb.getMany();

// 🔥 LIMIT TO 3 PER CONTACT
const map = new Map<number, any[]>();

for (const call of rawCalls) {
  if (!call.contactId) continue;

  if (!map.has(call.contactId)) {
    map.set(call.contactId, []);
  }

  const arr = map.get(call.contactId)!;

  if (arr.length < 3) {
    arr.push(call);
  }
}

const limitedCalls = Array.from(map.values()).flat();

// ✅ Manual pagination AFTER limiting
const total = limitedCalls.length;
const paginated = limitedCalls.slice(skip, skip + limit);

return {
  data: paginated,
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit) || 1,
};
  }

  async getNeverCalledByTelecaller(telecallerId: number) {
    const visibleLeads = await this.leadRepository
      .createQueryBuilder('lead')
      .where('(lead.assignedTo = :assignedTo OR lead.assignedTo IS NULL)', {
        assignedTo: telecallerId,
      })
      .orderBy('lead.createdAt', 'DESC')
      .getMany();

    if (visibleLeads.length === 0) {
      return [];
    }

    const logs = await this.callLogRepository.find({
      where: { telecallerId },
      select: ['leadId'],
    });

    const calledLeadIds = logs.map((log) => log.leadId);

    if (calledLeadIds.length === 0) {
      return visibleLeads;
    }

    return visibleLeads.filter((lead) => !calledLeadIds.includes(lead.id));
  }

  async getByCallStatusAndTelecaller(callStatus: string, telecallerId: number) {
    return this.callLogRepository.find({
      where: { callStatus, telecallerId },
      order: { createdAt: 'DESC' },
    });
  }

  async getTodayFollowUpsByTelecaller(telecallerId: number) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);

    const end = new Date();
    end.setHours(23, 59, 59, 999);

    return this.followUpRepository.find({
      where: {
        assignedTo: telecallerId,
        followUpDate: Between(start, end),
        status: In([FollowUpStatus.PENDING]),
      },
      order: { followUpDate: 'ASC' },
    });
  }

  async findByLeadProtected(leadId: number, user: any) {
    const lead = await this.leadRepository.findOne({
      where: { id: leadId },
    });

    if (!lead) {
      throw new NotFoundException('Lead not found');
    }

    if (this.hasAnyRole(user, ['TELECALLER'])) {
      if (
        lead.assignedTo !== null &&
        lead.assignedTo !== undefined &&
        lead.assignedTo !== user.id
      ) {
        throw new ForbiddenException(
          'You can only access your available or assigned leads',
        );
      }
    }

    if (this.hasAnyRole(user, ['PROJECT_MANAGER'])) {
      const allowedStatuses = [
        LeadStatus.INTERESTED,
        LeadStatus.SITE_VISIT,
        LeadStatus.QUOTATION,
        LeadStatus.NEGOTIATION,
        LeadStatus.WON,
      ];

      if (!allowedStatuses.includes(lead.status)) {
        throw new ForbiddenException(
          'You can only access qualified pipeline leads',
        );
      }
    }

    return this.findByLead(leadId);
  }

  async reviewCall(
    callId: number,
    data: { reviewStatus: CallReviewStatus; reviewNotes?: string },
    user: any,
  ) {
    if (
      !this.hasAnyRole(user, [
        'OWNER',
        'PROJECT_MANAGER',
        'TELECALLING_MANAGER',
        'TELECALLING_ASSISTANT' as any,
      ])
    ) {
      throw new ForbiddenException(
        'Only owner, telecalling manager, project manager, or telecalling assistant can review call recordings',
      );
    }

    const callLog = await this.callLogRepository.findOne({
      where: { id: callId },
    });

    if (!callLog) {
      throw new NotFoundException('Call log not found');
    }

    if (this.hasRole(user, 'TELECALLING_ASSISTANT' as any)) {
      if (callLog.reviewAssignedTo !== user.id) {
        throw new ForbiddenException('You can only review assigned calls');
      }
    }

    callLog.reviewStatus = data.reviewStatus;
    callLog.reviewNotes = data.reviewNotes || '';

    return this.callLogRepository.save(callLog);
  }

   async getReviewQueue(
  user: any,
  filters: {
    page?: number;
    limit?: number;
    name?: string;
    phone?: string;
    city?: string;
        telecallerName?: string;
    callResult?: string;
    leadPotential?: string;
  } = {},
) {
  const page = Number(filters.page) > 0 ? Number(filters.page) : 1;
  const limit =
    Number(filters.limit) > 0 ? Math.min(Number(filters.limit), 100) : 50;

  const skip = (page - 1) * limit;

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 30);

  const now = new Date();

  const qb = this.callLogRepository
  .createQueryBuilder('call')
  .leftJoin('call.lead', 'lead')
.addSelect(['lead.id', 'lead.name', 'lead.phone', 'lead.city'])
  .leftJoin(TelecallingContact, 'contact', 'contact.id = call.contactId')
.addSelect([
  'contact.id',
  'contact.name',
  'contact.phone',
  'contact.city'
])
  .leftJoin(User, 'telecaller', 'telecaller.id = call.telecallerId') // ✅ NEW
    .where('call.createdAt BETWEEN :cutoff AND :now', { cutoff, now })
.andWhere(`UPPER(COALESCE(call.callStatus, '')) <> 'INITIATED'`)
.andWhere('(contact.convertedToLead IS NULL OR contact.convertedToLead = false)')
.andWhere(`COALESCE(contact.stage, 'TELECALLING') = :stage`, {
  stage: 'REVIEW',
})
.orderBy('call.createdAt', 'DESC');

  if (this.hasRole(user, 'TELECALLING_ASSISTANT' as any)) {
    qb.andWhere('call.reviewAssignedTo = :reviewAssignedTo', {
      reviewAssignedTo: user.id,
    });
  } else if (
    !this.hasAnyRole(user, [
      'OWNER',
      'PROJECT_MANAGER',
      'TELECALLING_MANAGER',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner, telecalling manager, project manager, or assistant can access',
    );
  }

  const normalizedName = String(filters.name || '').trim().toLowerCase();
  const normalizedPhone = String(filters.phone || '').trim().toLowerCase();
  const normalizedCity = String(filters.city || '').trim().toLowerCase();
    const normalizedTelecallerName = String(filters.telecallerName || '').trim().toLowerCase();
  const normalizedCallResult = String(filters.callResult || '').trim().toUpperCase();
  const normalizedLeadPotential = String(filters.leadPotential || '')
    .trim()
    .toUpperCase();

  if (normalizedCallResult) {
  qb.andWhere(
    `(UPPER(COALESCE(call.disposition, '')) = :callResult OR UPPER(COALESCE(call.callStatus, '')) = :callResult)`,
    { callResult: normalizedCallResult },
  );
}

  if (normalizedLeadPotential) {
    qb.andWhere('UPPER(COALESCE(call.leadPotential, \'\')) = :leadPotential', {
      leadPotential: normalizedLeadPotential,
    });
  }

  if (normalizedName) {
    qb.andWhere(
      `(
        LOWER(COALESCE(lead.name, '')) LIKE :name
        OR LOWER(COALESCE(contact.name, '')) LIKE :name
      )`,
      { name: `%${normalizedName}%` },
    );
  }

  if (normalizedPhone) {
    qb.andWhere(
      `(
        LOWER(COALESCE(lead.phone, '')) LIKE :phone
        OR LOWER(COALESCE(contact.phone, '')) LIKE :phone
      )`,
      { phone: `%${normalizedPhone}%` },
    );
  }

  if (normalizedCity) {
    qb.andWhere(
      `(
        LOWER(COALESCE(lead.city, '')) LIKE :city
        OR LOWER(COALESCE(contact.city, '')) LIKE :city
        OR LOWER(COALESCE(contact.address, '')) LIKE :city
        OR LOWER(COALESCE(contact.location, '')) LIKE :city
      )`,
      { city: `%${normalizedCity}%` },
    );
  }

    if (normalizedTelecallerName) {

    const telecallerRows = await this.userRepository
      .createQueryBuilder('user')
      .select(['user.id', 'user.name'])
      .where(`LOWER(COALESCE(user.name, '')) LIKE :telecallerName`, {
        telecallerName: `%${normalizedTelecallerName}%`,
      })
      .getMany();

    const telecallerIds = telecallerRows.map((user) => Number(user.id)).filter(Boolean);

    if (!telecallerIds.length) {
      return {
        data: [],
        total: 0,
        page,
        limit,
        totalPages: 1,
      };
    }

    qb.andWhere('call.telecallerId IN (:...telecallerIds)', {
      telecallerIds,
    });
  }

    const rawRows = await qb.getMany();

// 🔥 LIMIT TO 3 PER CONTACT
const map = new Map<number, any[]>();

for (const row of rawRows) {
  if (!row.contactId) continue;

  if (!map.has(row.contactId)) {
    map.set(row.contactId, []);
  }

  const arr = map.get(row.contactId)!;

  if (arr.length < 3) {
    arr.push(row);
  }
}

const limitedRows = Array.from(map.values()).flat();

// ✅ Manual pagination
const total = limitedRows.length;
const rows = limitedRows.slice(skip, skip + limit);

  const telecallerIds = Array.from(
    new Set(
      rows
        .map((call: any) => Number(call.telecallerId))
        .filter((id) => Number.isInteger(id) && id > 0),
    ),
  );

  const telecallers = telecallerIds.length
    ? await this.userRepository.find({
        where: { id: In(telecallerIds) },
        select: ['id', 'name'],
      })
    : [];

  const telecallerMap = new Map(
    telecallers.map((user) => [Number(user.id), user.name]),
  );

  const data = rows.map((call: any) => ({
  ...call,
  telecallerName: call.telecallerId
    ? telecallerMap.get(Number(call.telecallerId)) || `User ${call.telecallerId}`
    : '',
  assignedDate: call.createdAt,
  contactAssignedToName: call.contact?.assignedToName || '',

  // ✅ ALWAYS RETURN LATEST RECORDING
  recordingUrl:
    call.recordingUrl ||
    call.contact?.recordingUrl ||
    null,
}));

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

  async getPerformance() {
    return this.callLogRepository
      .createQueryBuilder('call')
      .select('call.telecallerId', 'telecallerId')
      .addSelect('COUNT(*)', 'totalCalls')
      .addSelect(
        `SUM(CASE WHEN call.callStatus = 'INTERESTED' THEN 1 ELSE 0 END)`,
        'interested',
      )
      .groupBy('call.telecallerId')
      .getRawMany();
  }
       async getTodayPerformance() {
  const now = new Date();

const indiaDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
}).format(now);

const start = new Date(`${indiaDate}T00:00:00+05:30`);
const end = new Date(`${indiaDate}T23:59:59.999+05:30`);

  const data = await this.callLogRepository
    .createQueryBuilder('call')
    .leftJoin(User, 'user', 'user.id = call.telecallerId') // ✅ ADD
    .select('call.telecallerId', 'telecallerId')
    .addSelect('user.name', 'telecallerName') // ✅ ADD
    .addSelect('COUNT(*)', 'totalCalls')
    .addSelect(
      `SUM(CASE WHEN call.callStatus = 'INTERESTED' THEN 1 ELSE 0 END)`,
      'interested'
    )

    .addSelect((subQuery) => {
  return subQuery
    .select('COUNT(*)')
    .from(Meeting, 'meeting')
    .where('meeting.createdBy = call.telecallerId')
    .andWhere('meeting.updatedAt BETWEEN :start AND :end');
}, 'meetingsScheduledToday')

    .where('call.createdAt BETWEEN :start AND :end', { start, end })
.andWhere(`user.roles LIKE :telecallerRole`, {
  telecallerRole: '%TELECALLER%',
})
.groupBy('call.telecallerId')
    .addGroupBy('user.name') // ✅ IMPORTANT
    .getRawMany();

  return data;
}


  async importContacts(file: any, user: any) {
    if (!file) {
      throw new BadRequestException('CSV or Excel file is required');
    }

    if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
      throw new ForbiddenException(
        'Only owner or telecalling manager can import telecalling contacts',
      );
    }

    const fileName = String(file.originalname || '').toLowerCase();
    const isCsv = fileName.endsWith('.csv');
    const isXlsx = fileName.endsWith('.xlsx');
    const isXls = fileName.endsWith('.xls');

    if (!isCsv && !isXlsx && !isXls) {
      throw new BadRequestException(
        'Only CSV, XLSX, or XLS files are supported',
      );
    }

    let workbook: XLSX.WorkBook;

    try {
      if (isCsv) {
        workbook = XLSX.read(file.buffer.toString('utf-8'), { type: 'string' });
      } else {
        workbook = XLSX.read(file.buffer, { type: 'buffer' });
      }
    } catch {
      throw new BadRequestException('Unable to read uploaded file');
    }

    const firstSheetName = workbook.SheetNames[0];

    if (!firstSheetName) {
      throw new BadRequestException(
        'Uploaded file does not contain any sheet/data',
      );
    }

    const worksheet = workbook.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, any>>(worksheet, {
      defval: '',
    });

    if (!rows.length) {
      throw new BadRequestException('Uploaded file is empty');
    }

    const candidateRows = rows.map((row) => {
      const name = this.getMappedValue(row, [
        'name',
        'full_name',
        'fullname',
        'customer_name',
        'customername',
      ]);

      const phone = this.normalizePhone(
        this.getMappedValue(row, [
          'phone',
          'phone_number',
          'phonenumber',
          'phone no',
          'phoneno',
          'call',
          'mobile',
          'mobile_number',
          'mobilenumber',
          'contact_number',
          'contactnumber',
        ]),
      );

      const city = this.getMappedValue(row, ['city', 'town', 'area', 'district']);

const zone = this.getMappedValue(row, [
  'zone',
  'region',
  'area_zone',
  'zone_name',
]);

const address = this.getMappedValue(row, ['address', 'full_address']);
const location = this.getMappedValue(row, ['location', 'site_location', 'place']);

      return {
  name: (name || phone || '').trim(),
  phone,
  city: city ? String(city).trim() : undefined,
  zone: zone ? String(zone).trim() : undefined,
  address: address ? String(address).trim() : undefined,
  location: location ? String(location).trim() : undefined,
};
    });

    const validRows = candidateRows.filter((row) => !!row.phone);

    if (!validRows.length) {
      throw new BadRequestException(
        'No valid rows found. File must contain at least phone/mobile/call column values.',
      );
    }

    const uploadedPhones = Array.from(
      new Set(validRows.map((row) => row.phone).filter(Boolean)),
    );

    const existingContacts = uploadedPhones.length
      ? await this.contactRepository.find({
          where: {
            phone: In(uploadedPhones),
          },
          select: ['phone'],
        })
      : [];

    const existingPhones = new Set(existingContacts.map((c) => c.phone));
    const seenInFile = new Set<string>();

    const toInsert: Partial<TelecallingContact>[] = [];
    let skippedCount = 0;

    for (const row of validRows) {
      if (!row.phone) {
        skippedCount++;
        continue;
      }

      if (seenInFile.has(row.phone)) {
        skippedCount++;
        continue;
      }

      if (existingPhones.has(row.phone)) {
        skippedCount++;
        continue;
      }

      seenInFile.add(row.phone);

      toInsert.push({
        name: row.name || row.phone,
        phone: row.phone,
        city: row.city,
        address: row.address,
        location: row.location,
        importedBy: user.id,
        importedByName: user.name,
        status: ContactStatus.NEW,
        convertedToLead: false,
        isInStorage: true,
      });
    }

    if (!toInsert.length) {
      return {
        message: 'No new contacts were imported',
        importedCount: 0,
        skippedCount,
        totalRows: rows.length,
      };
    }

    const chunkSize = 2000;

    for (let i = 0; i < toInsert.length; i += chunkSize) {
      const chunk = toInsert.slice(i, i + chunkSize);
      await this.contactRepository.insert(chunk);
    }

    return {
      message: 'Telecalling contacts imported successfully',
      importedCount: toInsert.length,
      skippedCount,
      totalRows: rows.length,
    };
  }

    async getContacts(
  user: any,
  page = 1,
  limit = 50,
  view = 'active',
  locationFilter = '',
  nameFilter = '',
  phoneFilter = '',
) {
    const safePage =
      Number.isFinite(Number(page)) && Number(page) > 0 ? Number(page) : 1;

    const safeLimit =
      Number.isFinite(Number(limit)) && Number(limit) > 0
        ? Math.min(Number(limit), 200)
        : 50;

    const skip = (safePage - 1) * safeLimit;
    const normalizedView = String(view || 'active').toLowerCase();
const normalizedFilter = String(locationFilter || '').trim().toLowerCase();
const normalizedNameFilter = String(nameFilter || '').trim().toLowerCase();
const normalizedPhoneFilter = String(phoneFilter || '').trim();

    const qb = this.contactRepository
      .createQueryBuilder('contact')
      .orderBy('contact.createdAt', 'DESC')
      .skip(skip)
      .take(safeLimit);

    this.applyViewRestrictionsToContactQuery(qb, user, normalizedView);

    if (normalizedFilter) {
      qb.andWhere(
        `(
          LOWER(COALESCE(contact.city, '')) LIKE :filter
          OR LOWER(COALESCE(contact.zone, '')) LIKE :filter
          OR LOWER(COALESCE(contact.address, '')) LIKE :filter
          OR LOWER(COALESCE(contact.location, '')) LIKE :filter
        )`,
        { filter: `%${normalizedFilter}%` },
      );
    }

    if (normalizedNameFilter) {
  qb.andWhere(
    `LOWER(COALESCE(contact.name, '')) LIKE :nameFilter`,
    { nameFilter: `%${normalizedNameFilter}%` },
  );
}

if (normalizedPhoneFilter) {
  qb.andWhere(
    `COALESCE(contact.phone, '') LIKE :phoneFilter`,
    { phoneFilter: `%${normalizedPhoneFilter}%` },
  );
}

    // Active Contacts should contain only fresh, uncalled contacts.
// Previously called reassigned contacts remain accessible in History.
if (
  normalizedView !== 'storage' &&
  !this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])
) {
  qb.andWhere('contact.hasCalled = false');
}

    const data = await qb.getMany();

let total = 0;

if (safePage === 1) {
  total = data.length < safeLimit ? data.length : safeLimit + 1;
} else {
  total = skip + data.length;
}

return {
  data,
  total,
  page: safePage,
  limit: safeLimit,
  totalPages: data.length < safeLimit ? safePage : safePage + 1,
};
  }

async getCnrRecallContacts(
  user: any,
  page = 1,
  limit = 50,
  locationFilter = '',
  sortOrder = 'OLDEST',
) {
  const safePage =
    Number.isFinite(Number(page)) && Number(page) > 0
      ? Number(page)
      : 1;

  const safeLimit =
    Number.isFinite(Number(limit)) && Number(limit) > 0
      ? Math.min(Number(limit), 100)
      : 50;

  const skip = (safePage - 1) * safeLimit;

  const normalizedFilter = String(
    locationFilter || '',
  )
    .trim()
    .toLowerCase();

  const normalizedSortOrder =
    String(sortOrder || 'OLDEST').toUpperCase() ===
    'NEWEST'
      ? 'NEWEST'
      : 'OLDEST';

  const sortDirection: 'ASC' | 'DESC' =
    normalizedSortOrder === 'NEWEST'
      ? 'DESC'
      : 'ASC';

  const qb = this.contactRepository
    .createQueryBuilder('contact')
    .where('contact.isInStorage = false')
    .andWhere(
      `COALESCE(contact.stage, 'TELECALLING') = :stage`,
      {
        stage: 'TELECALLING',
      },
    );

  if (this.hasAnyRole(user, ['TELECALLER'])) {
    qb.andWhere(
      'contact.assignedTo = :assignedTo',
      {
        assignedTo: user.id,
      },
    );
  } else if (
    !this.hasAnyRole(user, [
      'OWNER',
      'TELECALLING_MANAGER',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner, telecalling manager, or telecaller can access CNR recall queue',
    );
  }

  if (normalizedFilter) {
    qb.andWhere(
      `(
        LOWER(COALESCE(contact.city, '')) LIKE :filter
        OR LOWER(COALESCE(contact.zone, '')) LIKE :filter
        OR LOWER(COALESCE(contact.address, '')) LIKE :filter
        OR LOWER(COALESCE(contact.location, '')) LIKE :filter
      )`,
      {
        filter: `%${normalizedFilter}%`,
      },
    );
  }

  qb.andWhere((subQb) => {
    const latestStatusSubQuery = subQb
      .subQuery()
      .select(
        `UPPER(
          COALESCE(
            call."disposition",
            call."callStatus",
            ''
          )
        )`,
      )
      .from(CallLog, 'call')
      .where(
        'call."contactId" = contact.id',
      )
      .andWhere(
        `UPPER(
          COALESCE(
            call."callStatus",
            ''
          )
        ) <> 'INITIATED'`,
      )
      .orderBy(
        'call."createdAt"',
        'DESC',
      )
      .limit(1)
      .getQuery();

    return `${latestStatusSubQuery} = 'CNR'`;
  });

  const latestCallAtSubQuery = qb
    .subQuery()
    .select('call_order."createdAt"')
    .from(CallLog, 'call_order')
    .where(
      'call_order."contactId" = contact.id',
    )
    .andWhere(
      `UPPER(
        COALESCE(
          call_order."callStatus",
          ''
        )
      ) <> 'INITIATED'`,
    )
    .orderBy(
      'call_order."createdAt"',
      'DESC',
    )
    .limit(1)
    .getQuery();

  const [data, total] = await qb
    .orderBy(
      `(${latestCallAtSubQuery})`,
      sortDirection,
    )
    .addOrderBy(
      'contact.id',
      sortDirection,
    )
    .skip(skip)
    .take(safeLimit)
    .getManyAndCount();

  return {
    data,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages:
      Math.ceil(total / safeLimit) || 1,
    sortOrder: normalizedSortOrder,
  };
}

async getCnrRecallContactIdsForAutoCall(
  user: any,
  locationFilter = '',
  sortOrder = 'OLDEST',
) {
  const normalizedFilter = String(
    locationFilter || '',
  )
    .trim()
    .toLowerCase();

  const normalizedSortOrder =
    String(sortOrder || 'OLDEST').toUpperCase() ===
    'NEWEST'
      ? 'NEWEST'
      : 'OLDEST';

  const sortDirection: 'ASC' | 'DESC' =
    normalizedSortOrder === 'NEWEST'
      ? 'DESC'
      : 'ASC';

  const qb = this.contactRepository
    .createQueryBuilder('contact')
    .where('contact.isInStorage = false')
    .andWhere(
      `COALESCE(contact.stage, 'TELECALLING') = :stage`,
      {
        stage: 'TELECALLING',
      },
    );

  if (this.hasAnyRole(user, ['TELECALLER'])) {
    qb.andWhere(
      'contact.assignedTo = :assignedTo',
      {
        assignedTo: user.id,
      },
    );
  } else if (
    !this.hasAnyRole(user, [
      'OWNER',
      'TELECALLING_MANAGER',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner, telecalling manager, or telecaller can access CNR recall auto call queue',
    );
  }

  if (normalizedFilter) {
    qb.andWhere(
      `(
        LOWER(COALESCE(contact.city, '')) LIKE :filter
        OR LOWER(COALESCE(contact.zone, '')) LIKE :filter
        OR LOWER(COALESCE(contact.address, '')) LIKE :filter
        OR LOWER(COALESCE(contact.location, '')) LIKE :filter
      )`,
      {
        filter: `%${normalizedFilter}%`,
      },
    );
  }

  qb.andWhere((subQb) => {
    const latestStatusSubQuery = subQb
      .subQuery()
      .select(
        `UPPER(
          COALESCE(
            call."disposition",
            call."callStatus",
            ''
          )
        )`,
      )
      .from(CallLog, 'call')
      .where(
        'call."contactId" = contact.id',
      )
      .andWhere(
        `UPPER(
          COALESCE(
            call."callStatus",
            ''
          )
        ) <> 'INITIATED'`,
      )
      .orderBy(
        'call."createdAt"',
        'DESC',
      )
      .limit(1)
      .getQuery();

    return `${latestStatusSubQuery} = 'CNR'`;
  });

  const latestCallAtSubQuery = qb
    .subQuery()
    .select('call_order."createdAt"')
    .from(CallLog, 'call_order')
    .where(
      'call_order."contactId" = contact.id',
    )
    .andWhere(
      `UPPER(
        COALESCE(
          call_order."callStatus",
          ''
        )
      ) <> 'INITIATED'`,
    )
    .orderBy(
      'call_order."createdAt"',
      'DESC',
    )
    .limit(1)
    .getQuery();

  return qb
    .orderBy(
      `(${latestCallAtSubQuery})`,
      sortDirection,
    )
    .addOrderBy(
      'contact.id',
      sortDirection,
    )
    .getMany();
}


    async getAllContactIdsForAutoCall(
    user: any,
    view: string,
    locationFilter: string,
  ) {
    const normalizedView = String(view || 'active').toLowerCase();
    const normalizedFilter = String(locationFilter || '').trim().toLowerCase();

    const qb = this.contactRepository
      .createQueryBuilder('contact')
      .orderBy('contact.createdAt', 'DESC');

    this.applyViewRestrictionsToContactQuery(qb, user, normalizedView);

    if (normalizedFilter) {
      qb.andWhere(
        `(
          LOWER(COALESCE(contact.city, '')) LIKE :filter
          OR LOWER(COALESCE(contact.zone, '')) LIKE :filter
          OR LOWER(COALESCE(contact.address, '')) LIKE :filter
          OR LOWER(COALESCE(contact.location, '')) LIKE :filter
        )`,
        { filter: `%${normalizedFilter}%` },
      );
    }

    // Exclude contacts that already have any completed/saved quick call outcome.
    // We keep contacts that only have INITIATED logs, because client asked to remove
    // from autocall queue only after a saved outcome.
    qb.andWhere('contact.hasCalled = false');

    qb.andWhere(`COALESCE(contact.phone, '') <> ''`);

const contacts = await qb
  .select([
    'contact.id',
    'contact.name',
    'contact.phone',
    'contact.city',
    'contact.zone',
    'contact.address',
    'contact.location',
  ])
  .take(150)
  .getMany();

return contacts;
  }

  async getContactFilterOptions(user: any) {
    const qb = this.contactRepository
      .createQueryBuilder('contact')
      .select(['contact.city', 'contact.address', 'contact.location'])
      .orderBy('contact.createdAt', 'DESC');

    if (this.hasAnyRole(user, ['TELECALLER'])) {
      qb.where('contact.assignedTo = :assignedTo', { assignedTo: user.id });
      qb.andWhere('contact.isInStorage = :isInStorage', { isInStorage: false });
    }

    if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
      qb.where('contact.reviewAssignedTo = :reviewAssignedTo', {
        reviewAssignedTo: user.id,
      });
      qb.andWhere('contact.isInStorage = :isInStorage', { isInStorage: false });
    }

    const contacts = await qb.getMany();
    const uniqueValues = new Set<string>();

    for (const contact of contacts) {
      const label = this.getContactLocationLabel(contact);
      if (label) {
        uniqueValues.add(label);
      }
    }

    return Array.from(uniqueValues).sort((a, b) => a.localeCompare(b));
  }

  async getFilteredContactsCount(
    locationFilter: string,
    view: string,
    user: any,
  ) {
    if (
      !this.hasAnyRole(user, [
        'OWNER',
        'TELECALLING_MANAGER',
        'TELECALLING_ASSISTANT' as any,
      ])
    ) {
      throw new ForbiddenException(
        'Only owner, telecalling manager, or telecalling assistant can view filtered contact count',
      );
    }

    const normalizedView = String(view || 'active').toLowerCase();
    const normalizedFilter = String(locationFilter || '').trim().toLowerCase();

    const qb = this.contactRepository
      .createQueryBuilder('contact')
      .orderBy('contact.createdAt', 'DESC');

    if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
      qb.where('contact.reviewAssignedTo = :reviewAssignedTo', {
        reviewAssignedTo: user.id,
      });
      qb.andWhere('contact.isInStorage = :isInStorage', { isInStorage: false });
    } else {
      this.applyViewRestrictionsToContactQuery(qb, user, normalizedView);
    }

    const totalCount = await qb.getCount();

    if (!normalizedFilter) {
      return {
        totalCount,
        filteredCount: totalCount,
      };
    }

    const filteredQb = this.contactRepository
      .createQueryBuilder('contact')
      .orderBy('contact.createdAt', 'DESC');

    if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
      filteredQb.where('contact.reviewAssignedTo = :reviewAssignedTo', {
        reviewAssignedTo: user.id,
      });
      filteredQb.andWhere('contact.isInStorage = :isInStorage', {
        isInStorage: false,
      });
    } else {
      this.applyViewRestrictionsToContactQuery(filteredQb, user, normalizedView);
    }

    filteredQb.andWhere(
      `(
        LOWER(COALESCE(contact.city, '')) LIKE :filter
        OR LOWER(COALESCE(contact.address, '')) LIKE :filter
        OR LOWER(COALESCE(contact.location, '')) LIKE :filter
      )`,
      { filter: `%${normalizedFilter}%` },
    );

    const filteredCount = await filteredQb.getCount();

    return {
      totalCount,
      filteredCount,
    };
  }

  async getContactById(id: number, user: any) {
    return this.getAccessibleContact(id, user);
  }

    async getLatestContactSummaries(contactIds: number[], user: any) {
    const uniqueIds = Array.from(
      new Set(
        (Array.isArray(contactIds) ? contactIds : [])
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    );

    if (!uniqueIds.length) {
      return [];
    }

    const contactQb = this.contactRepository
      .createQueryBuilder('contact')
      .where('contact.id IN (:...ids)', { ids: uniqueIds });

    if (this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER', 'PROJECT_MANAGER'])) {
      // full access for these roles
    } else if (this.hasAnyRole(user, ['TELECALLING_ASSISTANT' as any])) {
      contactQb.andWhere('contact.reviewAssignedTo = :reviewAssignedTo', {
        reviewAssignedTo: user.id,
      });
    } else if (this.hasAnyRole(user, ['TELECALLER'])) {
      contactQb.andWhere('contact.assignedTo = :assignedTo', {
        assignedTo: user.id,
      });
    } else {
      throw new ForbiddenException('You do not have access to contact summaries');
    }

    const contacts = await contactQb.getMany();

    if (!contacts.length) {
      return [];
    }

    const accessibleIds = contacts.map((contact) => contact.id);

    const latestCallHistoryRows = await this.contactCallHistoryRepository
      .createQueryBuilder('history')
      .where('history.contactId IN (:...ids)', { ids: accessibleIds })
      .orderBy('history.contactId', 'ASC')
      .addOrderBy('history.updatedAt', 'DESC')
      .addOrderBy('history.createdAt', 'DESC')
      .getMany();

    const latestHistoryMap = new Map<number, ContactCallHistory>();

    for (const row of latestCallHistoryRows) {
      if (!latestHistoryMap.has(row.contactId)) {
        latestHistoryMap.set(row.contactId, row);
      }
    }

    const latestCallLogRows = await this.callLogRepository
      .createQueryBuilder('call')
      .where('call.contactId IN (:...ids)', { ids: accessibleIds })
      .andWhere(`UPPER(COALESCE(call.callStatus, '')) <> 'INITIATED'`)
      .orderBy('call.contactId', 'ASC')
      .addOrderBy('call.providerUpdatedAt', 'DESC')
      .addOrderBy('call.createdAt', 'DESC')
      .getMany();

    const latestCallLogMap = new Map<number, CallLog>();

    for (const row of latestCallLogRows) {
      if (!row.contactId) continue;
      if (!latestCallLogMap.has(row.contactId)) {
        latestCallLogMap.set(row.contactId, row);
      }
    }

    return contacts.map((contact) => {
      const latestHistory = latestHistoryMap.get(contact.id);
      const latestCallLog = latestCallLogMap.get(contact.id);

      return {
        contact: {
          id: contact.id,
          name: contact.name,
          phone: contact.phone,
          city: contact.city,
          address: contact.address,
          location: contact.location,
          convertedToLead: contact.convertedToLead,
          reviewAssignedTo: contact.reviewAssignedTo,
          reviewAssignedToName: contact.reviewAssignedToName,
        },
        latestCall: {
          callStatus:
            latestHistory?.callStatus ||
            latestCallLog?.disposition ||
            latestCallLog?.callStatus ||
            '',
          notes:
            latestHistory?.notes ||
            latestCallLog?.callNotes ||
            '',
          nextFollowUpDate: latestHistory?.nextFollowUpDate
            ? latestHistory.nextFollowUpDate.toISOString()
            : latestCallLog?.nextFollowUpDate
            ? new Date(latestCallLog.nextFollowUpDate).toISOString()
            : undefined,
          updatedAt: latestHistory?.updatedAt
            ? latestHistory.updatedAt.toISOString()
            : latestHistory?.createdAt
            ? latestHistory.createdAt.toISOString()
            : latestCallLog?.providerUpdatedAt
            ? new Date(latestCallLog.providerUpdatedAt).toISOString()
            : latestCallLog?.createdAt
            ? new Date(latestCallLog.createdAt).toISOString()
            : undefined,
          recordingUrl:
  (latestHistory as any)?.recordingUrl ||
  latestCallLog?.recordingUrl ||
  undefined,
        },
      };
    });
  }

  async getContactWorkHistory(id: number, user: any) {
    const history = await this.getContactWorkHistoryDetails(
      id,
      user,
    );

    const normalizedPhone = this.normalizePhone(
      history.contact.phone,
    );

    const existingMeeting = /^\d{10}$/.test(normalizedPhone)
      ? await this.meetingRepository
          .createQueryBuilder('meeting')
          .where(
            `RIGHT(
              REGEXP_REPLACE(
                COALESCE(meeting.mobile, ''),
                '[^0-9]',
                '',
                'g'
              ),
              10
            ) = :normalizedMobile`,
            {
              normalizedMobile: normalizedPhone,
            },
          )
          .orderBy('meeting.updatedAt', 'DESC')
          .addOrderBy('meeting.createdAt', 'DESC')
          .addOrderBy('meeting.id', 'DESC')
          .getOne()
      : null;

    return {
      ...history,
      meetingConversion: {
        hasExistingMeeting: !!existingMeeting,
        isBlocked: !!existingMeeting && (
          !!existingMeeting.convertToProject ||
          ['COMPLETED', 'CONVERTED_TO_PROJECT'].includes(
            String(existingMeeting.status),
          )
        ),
      },
    };
  }

  private async getContactWorkHistoryDetails(id: number, user: any) {
    const contact = await this.getAccessibleContact(id, user);

    const [notesRaw, callHistoryRaw] = await Promise.all([
      this.contactNoteRepository.find({
  where: { contactId: id },
  select: {
    id: true,
    contactId: true,
    note: true,
    createdByName: true,
    createdAt: true,
    updatedAt: true,
  },
  order: { createdAt: 'DESC' },
}),
this.contactCallHistoryRepository.find({
  where: { contactId: id },
  select: {
    id: true,
    contactId: true,
    calledByName: true,
    callStatus: true,
    notes: true,
    nextFollowUpDate: true,
    createdAt: true,
    updatedAt: true,
  },
  order: { createdAt: 'DESC' },
}),
    ]);

    const notes = Array.isArray(notesRaw) ? notesRaw : [];
    const callHistory = Array.isArray(callHistoryRaw) ? callHistoryRaw : [];

    const timeline: Array<{
      type: 'CONTACT_CREATED' | 'CONTACT_NOTE' | 'CONTACT_CALL';
      timestamp: Date;
      title: string;
      description: string;
      noteId?: number;
      callHistoryId?: number;
      meta?: Record<string, any>;
    }> = [];

    timeline.push({
      type: 'CONTACT_CREATED',
      timestamp: contact?.createdAt || new Date(),
      title: 'Contact Created',
      description: `Contact imported by ${contact?.importedByName || 'Unknown User'}`,
      
    });

    for (const note of notes) {
      if (!note) continue;

      timeline.push({
        type: 'CONTACT_NOTE',
        timestamp: note.updatedAt || note.createdAt || new Date(),
        title: `Note by ${note.createdByName || 'Unknown User'}`,
        description: note.note || '',
        noteId: note.id,
        meta: {
          createdBy: note.createdByName || '-',
          createdAt: note.createdAt,
          updatedAt: note.updatedAt,
        },
      });
    }

    for (const call of callHistory) {
      if (!call) continue;

      timeline.push({
        type: 'CONTACT_CALL',
        timestamp: call.updatedAt || call.createdAt || new Date(),
        title: `Call ${call.callStatus || 'CONNECTED'}`,
        description: call.notes || 'Call entry recorded',
        callHistoryId: call.id,
        meta: {
  calledBy: call.calledByName || '-',
  callStatus: call.callStatus || '-',
  recordingUrl: (call as any).recordingUrl || null,
  nextFollowUpDate: call.nextFollowUpDate || null,
  createdAt: call.createdAt,
  updatedAt: call.updatedAt,
},
      });
    }

    timeline.sort(
      (a, b) =>
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    );

    return {
      contact,
      timeline,
    };
  }

  async addContactNote(id: number, note: string, user: any) {
    const contact = await this.getAccessibleContact(id, user);

    if (!note || !String(note).trim()) {
      throw new BadRequestException('Note is required');
    }

    const item = this.contactNoteRepository.create({
      contactId: contact.id,
      note: String(note).trim(),
      createdBy: user.id,
      createdByName: user.name,
    });

    return this.contactNoteRepository.save(item);
  }

  async updateContactNote(
    id: number,
    noteId: number,
    note: string,
    user: any,
  ) {
    await this.getAccessibleContact(id, user);

    if (!note || !String(note).trim()) {
      throw new BadRequestException('Note is required');
    }

    const existingNote = await this.contactNoteRepository.findOne({
      where: { id: noteId, contactId: id },
    });

    if (!existingNote) {
      throw new NotFoundException('Contact note not found');
    }

    existingNote.note = String(note).trim();
    return this.contactNoteRepository.save(existingNote);
  }

  async addContactCallHistory(
  id: number,
  body: {
    callStatus?: string;
    notes?: string;
    recordingUrl?: string;
    nextFollowUpDate?: string;
  },
  user: any,
) {
  const contact = await this.getAccessibleContact(id, user);

  if (!body.notes || !String(body.notes).trim()) {
  throw new BadRequestException('Call notes are required');
}

  const item = new ContactCallHistory();

  item.contactId = contact.id;
  item.calledBy = user.id;
  item.calledByName = user.name;
  item.callStatus = body.callStatus || 'CONNECTED';
  item.notes = body.notes || '';
  (item as any).recordingUrl = body.recordingUrl || undefined;
  item.nextFollowUpDate = body.nextFollowUpDate
    ? new Date(body.nextFollowUpDate)
    : null;

  const savedItem = await this.contactCallHistoryRepository.save(item);

  const contactUpdatePayload: any = {
  remarks: item.notes,
  hasCalled: true,
};

if (
  [
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'NOT_INTERESTED',
    'CALLBACK',
    'CNR',
    'NO_RESPONSE',
    'PROPOSAL_SENT',
    'CONVERTED',
  ].includes(String(item.callStatus || '').toUpperCase())
) {
  contactUpdatePayload.status = String(item.callStatus || '').toUpperCase();
}

await this.contactRepository.update(contact.id, {
  remarks: item.notes,
  hasCalled: true,

  ...(contact.reassignedForCallingAt &&
  !contact.reassignedCallingCompletedAt
    ? {
        reassignedCallingCompletedAt: new Date(),
      }
    : {}),
});

  // ✅ Keep latest call_log synced with contact call history.
// This makes status filters fast and consistent with displayed status.
const latestCallLog = await this.callLogRepository.findOne({
  where: {
    contactId: contact.id,
    telecallerId: user.id,
  },
  order: { createdAt: 'DESC' },
});

if (latestCallLog) {
  await this.callLogRepository.update(latestCallLog.id, {
    callStatus: savedItem.callStatus,
    disposition: savedItem.callStatus,
    callNotes: savedItem.notes,
    nextFollowUpDate: savedItem.nextFollowUpDate || null,
    recordingUrl:
      body.recordingUrl ||
      latestCallLog.recordingUrl ||
      null,
    providerUpdatedAt: new Date(),
  });
} else {
  const newCallLog = this.callLogRepository.create({
    contactId: contact.id,
    telecallerId: user.id,
    callStatus: savedItem.callStatus,
    disposition: savedItem.callStatus,
    callNotes: savedItem.notes,
    nextFollowUpDate: savedItem.nextFollowUpDate || null,
    recordingUrl: body.recordingUrl || null,
    providerName: CallProvider.MANUAL,
    callDirection: CallDirection.OUTBOUND,
    reviewStatus: CallReviewStatus.PENDING,
    reviewAssignedTo: contact.reviewAssignedTo || null,
    reviewAssignedToName:
      contact.reviewAssignedToName || null,
    receiverNumber: contact.phone || null,
    providerUpdatedAt: new Date(),
  });

  await this.callLogRepository.save(newCallLog);
}

  return savedItem;
}

  async updateContactCallHistory(
    id: number,
    historyId: number,
    body: {
      callStatus?: string;
      notes?: string;
      nextFollowUpDate?: string;
    },
    user: any,
  ) {
    await this.getAccessibleContact(id, user);

    const existingHistory = await this.contactCallHistoryRepository.findOne({
      where: { id: historyId, contactId: id },
    });

    if (!existingHistory) {
      throw new NotFoundException('Contact call history not found');
    }

    if (body.callStatus !== undefined) {
      existingHistory.callStatus = body.callStatus || 'CONNECTED';
    }

    if (body.notes !== undefined) {
      existingHistory.notes = body.notes || '';
    }

    if (body.nextFollowUpDate !== undefined) {
      existingHistory.nextFollowUpDate = body.nextFollowUpDate
        ? new Date(body.nextFollowUpDate)
        : undefined;
    }

    const savedHistory = await this.contactCallHistoryRepository.save(existingHistory);

const contactUpdatePayload: any = {
  remarks: savedHistory.notes,
  hasCalled: true,
};

if (
  [
    'NEW',
    'CONTACTED',
    'INTERESTED',
    'NOT_INTERESTED',
    'CALLBACK',
    'CNR',
    'NO_RESPONSE',
    'PROPOSAL_SENT',
    'CONVERTED',
  ].includes(String(savedHistory.callStatus || '').toUpperCase())
) {
  contactUpdatePayload.status = String(savedHistory.callStatus || '').toUpperCase();
}

await this.contactRepository.update(id, {
  remarks: savedHistory.notes,
  hasCalled: true,
} as any);

// ✅ Keep latest call_log synced with edited contact call history.
// This keeps status filters matching what is displayed.
const latestCallLog = await this.callLogRepository.findOne({
  where: { contactId: id },
  order: { createdAt: 'DESC' },
});

if (latestCallLog) {
  await this.callLogRepository.update(latestCallLog.id, {
    callStatus: savedHistory.callStatus,
    disposition: savedHistory.callStatus,
    callNotes: savedHistory.notes,
    nextFollowUpDate: savedHistory.nextFollowUpDate || null,
    providerUpdatedAt: new Date(),
  });
}

return savedHistory;
  }

  async startQuickContactCall(
    id: number,
    body: {
      providerName?: CallProvider | string;
      callerNumber?: string;
      receiverNumber?: string;
      providerCallId?: string;
      notes?: string;
    },
    user: any,
  ) {
    const contact = await this.getAccessibleContact(id, user);

    const providerName = String(
      body?.providerName || CallProvider.TEL_LINK,
    ).toUpperCase() as CallProvider;

    const log = this.callLogRepository.create({
      contactId: contact.id,
      telecallerId: user.id,
      callStatus: 'INITIATED',
      disposition: 'INITIATED',
      callNotes: body?.notes || '',
      providerName,
      providerCallId: body?.providerCallId || undefined,
      callDirection: CallDirection.OUTBOUND,
      callerNumber: body?.callerNumber || undefined,
      receiverNumber: body?.receiverNumber || contact.phone || undefined,
      reviewStatus: CallReviewStatus.PENDING,
      reviewAssignedTo: contact.reviewAssignedTo || undefined,
      reviewAssignedToName: contact.reviewAssignedToName || undefined,
    });

    const savedLog = await this.callLogRepository.save(log);

    return {
      message: 'Quick call started successfully',
      callLog: savedLog,
      contact: {
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
      },
    };
  }

  async completeQuickContactCall(
    id: number,
    body: {
      callLogId?: number;
      callStatus?: string;
      disposition?: string;
      callNotes?: string;
      nextFollowUpDate?: string;
      recordingUrl?: string;
      providerName?: CallProvider | string;
      providerCallId?: string;
      durationInSeconds?: number;
      callerNumber?: string;
      receiverNumber?: string;
      leadPotential?: string;
    },
    user: any,
  ) {
    const contact = await this.getAccessibleContact(id, user);

    const normalizedStatus = this.normalizeCallStatus(
      body.callStatus || body.disposition || 'CONNECTED',
    );

    let callLog: CallLog | null = null;

    if (body.callLogId) {
      callLog = await this.callLogRepository.findOne({
        where: {
          id: Number(body.callLogId),
          contactId: contact.id,
        },
      });
    }

    if (!callLog) {
      callLog = this.callLogRepository.create({
        contactId: contact.id,
        telecallerId: user.id,
        providerName: CallProvider.TEL_LINK,
        callDirection: CallDirection.OUTBOUND,
        reviewStatus: CallReviewStatus.PENDING,
      });
    }

    callLog.callStatus = normalizedStatus;
    callLog.disposition = String(
      body.disposition || body.callStatus || normalizedStatus,
    ).toUpperCase();
    callLog.callNotes = body.callNotes || '';
    callLog.nextFollowUpDate = body.nextFollowUpDate
      ? new Date(body.nextFollowUpDate)
      : undefined;
    callLog.recordingUrl = body.recordingUrl || undefined;
    callLog.providerName = String(
      body.providerName || callLog.providerName || CallProvider.TEL_LINK,
    ).toUpperCase() as CallProvider;
    callLog.providerCallId =
      body.providerCallId || callLog.providerCallId || undefined;
    callLog.durationInSeconds =
      body.durationInSeconds !== undefined && body.durationInSeconds !== null
        ? Number(body.durationInSeconds)
        : callLog.durationInSeconds || undefined;
    callLog.callerNumber =
      body.callerNumber || callLog.callerNumber || undefined;
    callLog.receiverNumber =
      body.receiverNumber || callLog.receiverNumber || contact.phone || undefined;
    callLog.providerUpdatedAt = new Date();
    callLog.reviewAssignedTo = contact.reviewAssignedTo || undefined;
    callLog.reviewAssignedToName = contact.reviewAssignedToName || undefined;
    callLog.leadPotential = this.normalizeLeadPotential(body.leadPotential);

    const savedLog = await this.callLogRepository.save(callLog);

const historyItem = this.contactCallHistoryRepository.create({
  contactId: contact.id,
  calledBy: user.id,
  calledByName: user.name,
  callStatus: normalizedStatus,
  notes: body.callNotes || '',
  recordingUrl: body.recordingUrl || undefined,
  nextFollowUpDate: body.nextFollowUpDate
    ? new Date(body.nextFollowUpDate)
    : undefined,
} as any);

// 🚀 PARALLEL EXECUTION
await this.contactCallHistoryRepository.save(historyItem);

    // ✅ CREATE FOLLOWUP IF REMINDER EXISTS
// ✅ CREATE FOLLOWUP IF REMINDER EXISTS
    // ✅ CREATE FOLLOWUP IF REMINDER EXISTS
    if (body.nextFollowUpDate) {
      try {
        const followUp = this.followUpRepository.create({
  contactId: contact.id,
  customerName: contact.name,
  customerPhone: contact.phone,

  assignedTo: user?.id,
  createdBy: user?.id,
  createdByName: user?.name || user?.email || 'Unknown User',

  sourceModule: 'TELECALLING',
  sourceStage: 'QUICK_CALL',

  followUpType:
    normalizedStatus === 'CALLBACK'
      ? FollowUpType.CALLBACK
      : normalizedStatus === 'INTERESTED'
      ? FollowUpType.CALL
      : FollowUpType.GENERAL,

  note:
    body.callNotes ||
    'Follow-up created from telecalling reminder',

  followUpDate: new Date(body.nextFollowUpDate),

  status: FollowUpStatus.PENDING,
});

        await this.followUpRepository.save(followUp);
      } catch (err) {
        console.error('Followup creation failed:', err);
      }
    }

    const existingRemarks = String(contact.remarks || '').trim();
const summaryNote =
  normalizedStatus === 'INTERESTED'
    ? `Quick call marked interested by ${user.name}`
    : normalizedStatus === 'NOT_INTERESTED'
    ? `Quick call marked not interested by ${user.name}`
    : normalizedStatus === 'PROPOSAL_SENT'
    ? `Quick call marked proposal sent by ${user.name}`
    : `Quick call updated by ${user.name} (${normalizedStatus})`;

const updatedRemarks = existingRemarks
  ? `${existingRemarks}\n${summaryNote}`
  : summaryNote;

// 🚀 FAST UPDATE (no full entity save)
await this.contactRepository.update(contact.id, {
  remarks: updatedRemarks,
  hasCalled: true,

  ...(contact.reassignedForCallingAt &&
  !contact.reassignedCallingCompletedAt
    ? {
        reassignedCallingCompletedAt: new Date(),
      }
    : {}),
});

    return {
      message:
        normalizedStatus === 'INTERESTED'
          ? 'Call saved. Open contact for notes, follow-up, and lead conversion.'
          : normalizedStatus === 'NOT_INTERESTED'
          ? 'Call saved as not interested. Contact remains available for future follow-up.'
          : normalizedStatus === 'PROPOSAL_SENT'
          ? 'Call saved as proposal sent. Contact remains available for further action.'
          : 'Quick call completed successfully',
      callLog: savedLog,
      contact: {
        id: contact.id,
        name: contact.name,
        phone: contact.phone,
        assignedTo: contact.assignedTo,
        assignedToName: contact.assignedToName,
        reviewAssignedTo: contact.reviewAssignedTo,
        reviewAssignedToName: contact.reviewAssignedToName,
      },
      nextAction:
        normalizedStatus === 'INTERESTED' ? 'OPEN_CONTACT' : 'STAY_ON_LIST',
    };
  }

  async assignContact(id: number, assignedTo: number, user: any) {
    if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
      throw new ForbiddenException(
        'Only owner or telecalling manager can assign telecalling contacts',
      );
    }

    const contact = await this.contactRepository.findOne({
      where: { id },
    });

    if (!contact) {
      throw new NotFoundException('Telecalling contact not found');
    }

    const assignedUser = await this.userRepository.findOne({
      where: { id: assignedTo },
    });

    if (!assignedUser) {
      throw new NotFoundException('Assigned user not found');
    }

    contact.assignedTo = assignedUser.id;
    contact.assignedToName = assignedUser.name;
    contact.isInStorage = false;

    return this.contactRepository.save(contact);
  }

  async assignContactForReview(
  id: number,
  assignedTo: number,
  user: any,
  note?: string,
) {
    if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER', 'TELECALLER'])) {
      throw new ForbiddenException(
        'Only owner, telecalling manager, or telecaller can assign for assistant review',
      );
    }

    const contact = await this.contactRepository.findOne({
      where: { id },
    });

    if (!contact) {
      throw new NotFoundException('Contact not found');
    }

    if (this.hasRole(user, 'TELECALLER') && contact.assignedTo !== user.id) {
      throw new ForbiddenException(
        'You can only assign your own active contact for assistant review',
      );
    }

    const cleanNote = String(note || '').trim();

if (!cleanNote) {
  throw new BadRequestException(
    'Note is required before assigning contact to telecalling assistant',
  );
}

await this.contactNoteRepository.save(
  this.contactNoteRepository.create({
    contactId: contact.id,
    note: cleanNote,
    createdBy: user.id,
    createdByName: user.name || user.email || 'Unknown User',
  } as any),
);

    const assignedUser = await this.userRepository.findOne({
      where: { id: assignedTo },
    });

    if (!assignedUser) {
      throw new NotFoundException('User not found');
    }

    const targetRoles: UserRole[] = Array.isArray(assignedUser.roles)
  ? (assignedUser.roles as UserRole[])
  : [];
    if (!targetRoles.includes('TELECALLING_ASSISTANT' as any)) {
      throw new BadRequestException(
        'Selected user must have TELECALLING_ASSISTANT role',
      );
    }

    contact.reviewAssignedTo = assignedUser.id;
contact.reviewAssignedToName = assignedUser.name;

if (this.isStageProgressionValid((contact as any).stage, 'REVIEW')) {
  (contact as any).stage = 'REVIEW';
}

console.log(`Stage change check: contact ${contact.id} → ${(contact as any).stage}`);

await this.contactRepository.save(contact);

    const latestCall = await this.callLogRepository.findOne({
      where: { contactId: id },
      order: { createdAt: 'DESC' },
    });

    if (latestCall) {
      latestCall.reviewAssignedTo = assignedUser.id;
      latestCall.reviewAssignedToName = assignedUser.name;
      await this.callLogRepository.save(latestCall);
    }

    return {
      message: 'Assigned to telecalling assistant successfully',
      reviewAssignedTo: assignedUser.id,
      reviewAssignedToName: assignedUser.name,
    };
  }

  async assignLatestContactsByFilter(
  locationFilter: string,
  assignCount: number,
  assignedTo: number,
  view: string,
  user: any,
) {
  if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
    throw new ForbiddenException(
      'Only owner or telecalling manager can assign filtered contacts',
    );
  }

  const normalizedFilter = String(locationFilter || '').trim().toLowerCase();
  const normalizedView = String(view || 'active').toLowerCase();
  const safeAssignCount = Number(assignCount);

  if (!safeAssignCount || Number.isNaN(safeAssignCount) || safeAssignCount <= 0) {
    throw new BadRequestException('Valid assign count is required');
  }

  if (!assignedTo || Number.isNaN(Number(assignedTo))) {
    throw new BadRequestException('Assigned user is required');
  }

  const assignedUser = await this.userRepository.findOne({
    where: { id: Number(assignedTo) },
  });

  if (!assignedUser) {
    throw new NotFoundException('Assigned user not found');
  }

  const qb = this.contactRepository
    .createQueryBuilder('contact')
    .select('contact.id', 'id')
    .orderBy('contact.createdAt', 'DESC')
    .take(safeAssignCount);

  this.applyViewRestrictionsToContactQuery(qb, user, normalizedView);

  if (normalizedFilter) {
    qb.andWhere(
      `(
        LOWER(COALESCE(contact.city, '')) LIKE :filter
        OR LOWER(COALESCE(contact.zone, '')) LIKE :filter
        OR LOWER(COALESCE(contact.address, '')) LIKE :filter
        OR LOWER(COALESCE(contact.location, '')) LIKE :filter
      )`,
      { filter: `%${normalizedFilter}%` },
    );
  }

  if (normalizedView !== 'storage') {
    qb.andWhere('contact.hasCalled = false');
  }

  const selectedRows = await qb.getRawMany();
  const ids = selectedRows
    .map((row: any) => Number(row.id))
    .filter((id: number) => Number.isInteger(id) && id > 0);

  if (!ids.length) {
    throw new NotFoundException('No contacts available for the given filter');
  }

  const updatePayload: Partial<TelecallingContact> = {
  assignedTo: assignedUser.id,
  assignedToName: assignedUser.name, // 🔥 IMPORTANT FIX
};

  if (normalizedView === 'storage') {
    updatePayload.isInStorage = false;
  }

  const result = await this.contactRepository
    .createQueryBuilder()
    .update(TelecallingContact)
    .set(updatePayload)
    .where('id IN (:...ids)', { ids })
    .execute();

  const updatedCount = result.affected || 0;

  return {
    message:
      normalizedView === 'storage'
        ? 'Latest filtered storage contacts assigned successfully'
        : 'Latest filtered active contacts reassigned successfully',
    assignedTo: assignedUser.id,
    assignedToName: assignedUser.name,
    requestedCount: safeAssignCount,
    matchedCount: ids.length,
    updatedCount,
    view: normalizedView,
  };
}

  async bulkAssignContacts(
    contactIds: number[],
    assignedTo: number,
    user: any,
  ) {
    if (!this.hasAnyRole(user, ['OWNER', 'TELECALLING_MANAGER'])) {
      throw new ForbiddenException(
        'Only owner or telecalling manager can bulk assign telecalling contacts',
      );
    }

    if (!Array.isArray(contactIds) || contactIds.length === 0) {
      throw new BadRequestException('Please select at least one contact');
    }

    if (!assignedTo || Number.isNaN(Number(assignedTo))) {
      throw new BadRequestException('Assigned user is required');
    }

    const uniqueIds = Array.from(
      new Set(
        contactIds
          .map((id) => Number(id))
          .filter((id) => Number.isInteger(id) && id > 0),
      ),
    );

    if (!uniqueIds.length) {
      throw new BadRequestException('No valid contact ids provided');
    }

    const assignedUser = await this.userRepository.findOne({
      where: { id: assignedTo },
    });

    if (!assignedUser) {
      throw new NotFoundException('Assigned user not found');
    }

    const result = await this.contactRepository
      .createQueryBuilder()
      .update(TelecallingContact)
      .set({
        assignedTo: assignedUser.id,
        assignedToName: assignedUser.name,
        isInStorage: false,
      })
      .where('id IN (:...ids)', { ids: uniqueIds })
      .execute();

    const updatedCount = result.affected || 0;

    if (!updatedCount) {
      throw new NotFoundException('No telecalling contacts found');
    }

    return {
      message: 'Telecalling contacts assigned successfully',
      assignedTo: assignedUser.id,
      assignedToName: assignedUser.name,
      requestedCount: uniqueIds.length,
      updatedCount,
    };
  }

  async convertContactToLead(
  id: number,
  leadManagerId: number,
  potentialPercentage: number,
  user: any,
  note?: string,
  leadRating?: number | null,
) {
  return this.contactRepository.manager.transaction(
  async (manager) => {
    const contactRepository = manager.getRepository(
      this.contactRepository.target,
    );

    const contactNoteRepository = manager.getRepository(
      this.contactNoteRepository.target,
    );

    const leadRepository = manager.getRepository(
      this.leadRepository.target,
    );

    const contact = await contactRepository.findOne({
      where: { id },
      lock: {
        mode: 'pessimistic_write',
      },
    });

  if (!contact) {
    throw new NotFoundException('Telecalling contact not found');
  }

  if (this.hasRole(user, 'TELECALLING_ASSISTANT' as any)) {
    if (contact.reviewAssignedTo !== user.id) {
      throw new ForbiddenException('Not allowed to convert this contact');
    }
  }

  const cleanNote = String(note || '').trim();

if (!cleanNote) {
  throw new BadRequestException(
    'Note is required before converting contact to lead',
  );
}

  const normalizedPhone = this.normalizePhone(contact.phone);

  if (!/^\d{10}$/.test(normalizedPhone)) {
    throw new BadRequestException(
      'Valid 10 digit customer phone is required',
    );
  }

  // Match the central lead creation lock order:
  // customer phone first, category second.
  await manager.query(
    `SELECT pg_advisory_xact_lock(
      hashtext($1),
      hashtext($2)
    )`,
    ['CRM_LEAD_PHONE', normalizedPhone],
  );

  const telecallingCategory = await manager
    .getRepository(LeadCategory)
    .findOne({
      where: { code: 'TELECALLING' },
      lock: { mode: 'pessimistic_write' },
    });

  if (!telecallingCategory) {
    throw new BadRequestException(
      'Telecalling lead category is unavailable',
    );
  }

  const automaticAssignment =
    telecallingCategory.isActive &&
    telecallingCategory.autoAssignmentEnabled;

  let leadManager: User | null = null;

  if (!automaticAssignment) {
    const selectedManagerId = Number(leadManagerId);

    if (
      !Number.isSafeInteger(selectedManagerId) ||
      selectedManagerId <= 0 ||
      selectedManagerId > 2147483647
    ) {
      throw new BadRequestException(
        'Lead manager is required',
      );
    }

    leadManager = await manager
      .getRepository(User)
      .findOne({
        where: { id: selectedManagerId },
      });

    if (!leadManager || leadManager.isHidden) {
      throw new BadRequestException(
        'Selected Lead Manager is not available',
      );
    }

    if (
      !leadManager.roles?.includes(
        UserRole.LEAD_MANAGER,
      )
    ) {
      throw new BadRequestException(
        'Selected user must have LEAD_MANAGER role',
      );
    }
  }

  if (contact.convertedToLead) {
    throw new BadRequestException('This contact is already converted to lead');
  }



  const existingLead = await leadRepository.findOne({
  where: { phone: normalizedPhone },
});

  if (existingLead) {
    throw new BadRequestException(
      'Lead with this phone already exists in lead CRM',
    );
  }

   const normalizedLeadRating =
    this.leadsService.normalizeLeadRating(leadRating);

  const latestContext = await this.getLatestContactContext(contact.id);
const finalLeadRemarks = latestContext
  ? `${latestContext}\n${cleanNote}`
  : cleanNote;

  const lead = leadRepository.create({
    name: contact.name,
    phone: normalizedPhone,
    city: contact.city,
    address: contact.address || contact.location || contact.city || '',
    source: 'TELECALLING',
    assignedTo: leadManager?.id,
    createdBy: user.id,
    createdByName: user.name,
    originTelecallerId: contact.assignedTo,
    originTelecallerName:
      contact.assignedToName || `User ${contact.assignedTo || ''}`,
        status: LeadStatus.NEW,
    potentialPercentage: potentialPercentage || 50,

    leadRating: normalizedLeadRating,
    leadRatedBy:
      normalizedLeadRating !== null
        ? Number(user.id ?? user.sub)
        : null,
    leadRatedAt:
      normalizedLeadRating !== null
        ? new Date()
        : null,

    remarks: finalLeadRemarks,
  } as Partial<Lead>);

  const savedLead =
  await this.leadsService.createLeadWithDuplicateProtection(
    lead,
    undefined,
    undefined,
    manager,
    {
      preserveExplicitAssignment: false,
    },
  );

  const actualAssignedManager = savedLead.assignedTo
    ? await manager.getRepository(
        this.userRepository.target,
      ).findOne({
        where: {
          id: savedLead.assignedTo,
        },
      })
    : null;

  const actualAssignedManagerName =
    actualAssignedManager?.name ||
    (
      savedLead.assignedTo
        ? `User ${savedLead.assignedTo}`
        : 'Unassigned - Owner attention required'
    );

  contact.convertedToLead = true;
contact.status = ContactStatus.CONVERTED;
contact.phone = normalizedPhone;

if (this.isStageProgressionValid((contact as any).stage, 'LEAD')) {
  (contact as any).stage = 'LEAD';
}

console.log(`Stage change check: contact ${contact.id} → ${(contact as any).stage}`);
  contact.remarks = contact.remarks
    ? `${contact.remarks}\nConverted to lead by ${user.name} and assigned to ${actualAssignedManagerName}`
    : `Converted to lead by ${user.name} and assigned to ${actualAssignedManagerName}`;

   await contactNoteRepository.save(
  contactNoteRepository.create({
    contactId: contact.id,
    note: cleanNote,
    createdBy: user.id,
    createdByName: user.name || user.email || 'Unknown User',
  } as any),
);

await contactRepository.save(contact);

      return {
      message: 'Contact converted to lead successfully',
      lead: savedLead,
      assignedTo: savedLead.assignedTo ?? null,
      assignedToName: actualAssignedManagerName,
    };
  },
);
}

 async convertContactToMeeting(
  id: number,
  meetingManagerId: number,
  user: any,
  note?: string,
  meetingRating?: number | null,
  scheduledAt?: string,
  locationServiceId?: unknown,
  locationPlaceId?: unknown,
) {
  let normalizedMeetingRating: number | undefined;

  if (
    meetingRating !== undefined &&
    meetingRating !== null
  ) {
    if (
      typeof meetingRating !== 'number' ||
      !Number.isInteger(meetingRating) ||
      meetingRating < 1 ||
      meetingRating > 10
    ) {
      throw new BadRequestException(
        'Meeting rating must be a whole number between 1 and 10',
      );
    }

    normalizedMeetingRating = meetingRating;
  }

  const transactionResult =
  await this.contactRepository.manager.transaction(
  async (manager) => {
    const trackingEnabled =
  await this.meetingActivityEventService
    .lockActivityConfiguration(manager);
    const contactRepository = manager.getRepository(
      this.contactRepository.target,
    );

    const contactNoteRepository = manager.getRepository(
      this.contactNoteRepository.target,
    );


    const meetingRepository = manager.getRepository(
      this.meetingRepository.target,
    );

    const contact = await contactRepository.findOne({
      where: { id },
      lock: {
        mode: 'pessimistic_write',
      },
    });

  if (!contact) {
    throw new NotFoundException('Telecalling contact not found');
  }

  if (this.hasRole(user, 'TELECALLING_ASSISTANT' as any)) {
    if (contact.reviewAssignedTo !== user.id) {
      throw new ForbiddenException('Not allowed to convert this contact');
    }
  }

  const cleanNote = String(note || '').trim();

if (!cleanNote) {
  throw new BadRequestException(
    'Note is required before converting contact to meeting',
  );
}



  const normalizedPhone = this.normalizePhone(contact.phone);

  if (!/^\d{10}$/.test(normalizedPhone)) {
  throw new BadRequestException(
    'A valid customer mobile number is required',
  );
}

await manager.query(
  `SELECT pg_advisory_xact_lock(
    hashtext($1::text)::bigint
  )`,
  [`telecalling-meeting:${normalizedPhone}`],
);

  const latestContext = await this.getLatestContactContext(contact.id);
const finalMeetingNotes = latestContext
  ? `${latestContext}\n${cleanNote}`
  : cleanNote;

  const existingMeeting = await meetingRepository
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
      normalizedMobile: normalizedPhone,
    },
  )
  .orderBy('meeting.updatedAt', 'DESC')
  .addOrderBy('meeting.createdAt', 'DESC')
  .addOrderBy('meeting.id', 'DESC')
  .getOne();

  if (
  existingMeeting &&
  (
    existingMeeting.convertToProject ||
    ['COMPLETED', 'CONVERTED_TO_PROJECT'].includes(
      String(existingMeeting.status),
    )
  )
) {
  throw new BadRequestException(
    `Meeting ID ${existingMeeting.id} is already completed or converted to a project. Please open the existing meeting.`,
  );
}


const geographyRequired = !existingMeeting
  ? await this.meetingGeographyService
      .isGeographyRequired(manager)
  : false;

const geography = !existingMeeting
  ? await this.meetingGeographyService
      .resolveMeetingLocation(
        {
          locationServiceId,
          locationPlaceId,
        },
        {
          required: geographyRequired,
          tx: manager,
        },
      )
  : null;

// New automatic assignments use the configured priority queue.
// Existing meetings and disabled automation retain manual selection.
const effectiveMeetingManagerId = geographyRequired
  ? Number(geography?.eligibleManagerUserIds?.[0])
  : Number(meetingManagerId);

if (
  !Number.isSafeInteger(effectiveMeetingManagerId) ||
  effectiveMeetingManagerId <= 0
) {
  throw new BadRequestException(
    geographyRequired
      ? 'No eligible Meeting Manager is available for the selected location'
      : 'Meeting manager is required',
  );
}

const meetingManager = await manager
  .getRepository(this.userRepository.target)
  .findOne({
    where: {
      id: effectiveMeetingManagerId,
    },
  });

if (!meetingManager) {
  throw new NotFoundException('Meeting manager not found');
}

const managerRoles: UserRole[] = Array.isArray(meetingManager.roles)
  ? (meetingManager.roles as UserRole[])
  : [];

if (!managerRoles.includes(UserRole.MEETING_MANAGER)) {
  throw new BadRequestException(
    'Selected user must have MEETING_MANAGER role',
  );
}

let notificationMeetingId: number | null = null;


let accountabilityHandled = false;

let accountabilityAttemptId: number | null = null;

let finalMeetingManagerId = meetingManager.id;

let finalMeetingManagerName = meetingManager.name;

const previousAssignedTo = Number(
  existingMeeting?.assignedTo || 0,
);

const assignmentChanged =
  !existingMeeting ||
  previousAssignedTo !== Number(meetingManager.id);

if (existingMeeting) {

  notificationMeetingId = existingMeeting.id;

  // Protect ownership even when the selected manager
  // appears unchanged before acquiring the group lock.
  if (
    trackingEnabled &&
    existingMeeting.meetingCategory ===
      MeetingCategory.COMPANY_MEETING &&
    !existingMeeting.solarStoreId
  ) {
    await this.meetingAssignmentService
      .lockMeetingForVersionUpdate(
        manager,
        existingMeeting,
      );
  }

  if (
    trackingEnabled &&
    assignmentChanged &&
    existingMeeting.meetingCategory ===
      MeetingCategory.COMPANY_MEETING &&
    !existingMeeting.solarStoreId
  ) {
    const proposedMeeting =
      meetingRepository.create({
        ...existingMeeting,
        assignedTo: meetingManager.id,
        assignedToName: meetingManager.name,
      });

    await this.meetingAssignmentService
      .settleMeetingVersionBeforeSave(
        manager,
        existingMeeting,
        proposedMeeting,
      );
  }

    await meetingRepository.update(existingMeeting.id, {
      ...(
        normalizedMeetingRating !== undefined &&
        normalizedMeetingRating !==
          (existingMeeting.meetingRating ?? null)
          ? {
              meetingRating: normalizedMeetingRating,
              meetingRatedBy: user.id,
              meetingRatedAt: new Date(),
            }
          : {}
      ),

      assignedTo: meetingManager.id,
      assignedToName: meetingManager.name,
      notes: `Reassigned from telecalling contact by ${user.name}\n\nLatest Context:\n${finalMeetingNotes}`,


} as any);

if (
  trackingEnabled &&
  assignmentChanged &&
  existingMeeting.meetingCategory ===
    MeetingCategory.COMPANY_MEETING &&
  !existingMeeting.solarStoreId
) {
  const updatedMeeting =
    await meetingRepository.findOneOrFail({
      where: {
        id: existingMeeting.id,
      },
    });

  const assignmentResult =
    await this.meetingAssignmentService
      .synchronizeMeetingVersionAssignment(
        manager,
        existingMeeting,
        updatedMeeting,
        user,
      );

  if (
    assignmentResult.notificationRequired &&
    assignmentResult.attemptId
  ) {
    accountabilityHandled = true;

    accountabilityAttemptId =
      assignmentResult.attemptId;
  }

  const finalMeeting =
    await meetingRepository.findOneOrFail({
      where: {
        id: existingMeeting.id,
      },
    });

  finalMeetingManagerId =
    Number(finalMeeting.assignedTo);

  finalMeetingManagerName =
    finalMeeting.assignedToName ||
    meetingManager.name;
}

} else {
    if (
      typeof scheduledAt !== 'string' ||
      !scheduledAt.trim()
    ) {
      throw new BadRequestException(
        'Meeting appointment date and time are required',
      );
    }

    const appointmentValue = scheduledAt.trim();

    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(
        appointmentValue,
      )
    ) {
      throw new BadRequestException(
        'Invalid meeting appointment date and time',
      );
    }

    const appointmentDate = new Date(
      appointmentValue,
    );

    if (
      Number.isNaN(appointmentDate.getTime()) ||
      appointmentDate.toISOString() !== appointmentValue
    ) {
      throw new BadRequestException(
        'Invalid meeting appointment date and time',
      );
    }




const savedMeeting = await meetingRepository.save({

      locationServiceId:
        geography?.locationServiceId ?? null,

      locationPlaceId:
        geography?.locationPlaceId ?? null,

      locationCityKey:
        geography?.locationCityKey ?? null,


     leadId: null,

      meetingRating:
        normalizedMeetingRating ?? null,

      meetingRatedBy:
        normalizedMeetingRating !== undefined
          ? user.id
          : null,

      meetingRatedAt:
        normalizedMeetingRating !== undefined
          ? new Date()
          : null,

      customerName: contact.name || 'Unknown',
      mobile: normalizedPhone,
      address: contact.address || contact.location || contact.city || '',
      assignedTo: meetingManager.id,
      assignedToName: meetingManager.name,
      meetingCategory: 'COMPANY_MEETING',
      status: 'SCHEDULED',
      notes: `Converted from telecalling contact by ${user.name}\n\nLatest Context:\n${finalMeetingNotes}`,
      scheduledAt: appointmentValue,
            createdBy: user.id,
      createdByName: user.name,
    } as any);

    notificationMeetingId = savedMeeting.id;

if (trackingEnabled || geographyRequired) {
  const assignmentResult =
    await this.meetingAssignmentService
      .startAssignmentCycle(
        savedMeeting.id,
        user,
        {
          assignmentSource:
            'TELECALLING_CONVERSION',

          consumeRoundRobinPosition: true,

          contactCity:
            contact.city || undefined,
        },
        manager,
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
    accountabilityHandled = true;

    if (
      'notificationRequired' in assignmentResult &&
      assignmentResult.notificationRequired &&
      'attempt' in assignmentResult &&
      assignmentResult.attempt
    ) {
      accountabilityAttemptId =
        assignmentResult.attempt.id;
    }

    const finalMeeting =
      await meetingRepository.findOneOrFail({
        where: {
          id: savedMeeting.id,
        },
      });

    finalMeetingManagerId =
      Number(finalMeeting.assignedTo);

    finalMeetingManagerName =
      finalMeeting.assignedToName ||
      meetingManager.name;
  }
}

}

  const nextStage = this.isStageProgressionValid(
    (contact as any).stage,
    'MEETING',
  )
    ? 'MEETING'
    : (contact as any).stage;

  console.log(`Stage change check: contact ${contact.id} → ${nextStage}`);

  const updatedContactRemarks = contact.remarks
    ? `${contact.remarks}\nConverted/reassigned to meeting by ${user.name}`
    : `Converted/reassigned to meeting by ${user.name}`;

 await contactRepository.update(contact.id, {
    convertedToLead: true,
    status: ContactStatus.CONVERTED,
    phone: normalizedPhone,
    stage: nextStage,
    remarks: updatedContactRemarks,
  } as any);

  await contactNoteRepository.save(
  contactNoteRepository.create({
    contactId: contact.id,
    note: cleanNote,
    createdBy: user.id,
    createdByName: user.name || user.email || 'Unknown User',
  } as any),
);

     return {
  response: {
    message: existingMeeting
      ? 'Meeting reassigned successfully'
      : 'Contact converted to meeting successfully',
    meetingManagerId: finalMeetingManagerId,
meetingManagerName: finalMeetingManagerName,
    leadId: existingMeeting?.leadId ?? null,
meetingId: notificationMeetingId,
  },

 notificationMeetingId,

assignmentChanged:
  !existingMeeting ||
  previousAssignedTo !== finalMeetingManagerId,

previousAssignedTo,

isNewMeeting: !existingMeeting,

accountabilityHandled,

accountabilityAttemptId,
};
  },
);

// The database transaction has successfully committed.

if (
  transactionResult.accountabilityAttemptId !== null
) {
  try {
    await this.meetingAssignmentNotificationService
      .notifyAssignment(
        transactionResult.accountabilityAttemptId,
      );
  } catch (error) {
    console.error(
      '[MEETING_ACCOUNTABILITY] Telecalling assignment notification failed:',
      error,
    );
  }
}

if (
  transactionResult.assignmentChanged &&
  transactionResult.notificationMeetingId &&
  Number(transactionResult.response.meetingManagerId) !==
    Number(user.id)
) {
  try {
    const notificationMeeting =
      await this.meetingRepository.findOne({
        where: {
          id: transactionResult.notificationMeetingId,
        },
      });

    if (
      notificationMeeting &&
      Number(notificationMeeting.assignedTo) ===
        Number(transactionResult.response.meetingManagerId)
    ) {
      const occurrenceKey =
        transactionResult.isNewMeeting
          ? `created-${notificationMeeting.id}`
          : `telecalling-reassigned-${transactionResult.previousAssignedTo}-${notificationMeeting.assignedTo}-${randomUUID()}`;

     if (!transactionResult.accountabilityHandled) {
  void this.whatsappService.sendMeetingManagerAssignment(
    notificationMeeting,
    Number(user.id),
    occurrenceKey,
  );
}

      void this.staffPushNotificationService.sendMeetingManagerAssignment(
  notificationMeeting,
  Number(user.id),
  occurrenceKey,
);
    }
  } catch (error) {
    console.error(
      '[MEETING_MANAGER_ASSIGNMENT] Telecalling notification preparation failed:',
      error,
    );
  }
}

// Preserve the original API response.
return transactionResult.response;
}

private validateStorageAssignmentAccess(user: any) {
  if (
    !this.hasAnyRole(user, [
      'OWNER',
      'TELECALLING_MANAGER',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner or telecalling manager can manage storage assignment',
    );
  }
}

private normalizeStorageText(
  value?: string,
): string {
  return String(value || '')
    .trim()
    .toLowerCase();
}

private normalizeStorageUpperText(
  value?: string,
): string {
  return String(value || '')
    .trim()
    .toUpperCase();
}

private async validateStorageAssignmentTelecaller(
  userId: number,
): Promise<User> {
  const normalizedUserId = Number(userId);

  if (
    !Number.isInteger(normalizedUserId) ||
    normalizedUserId <= 0
  ) {
    throw new BadRequestException(
      'Destination telecaller is required',
    );
  }

  const telecaller =
    await this.userRepository.findOne({
      where: {
        id: normalizedUserId,
      },
    });

  if (!telecaller) {
    throw new NotFoundException(
      'Destination telecaller not found',
    );
  }

  const roles: UserRole[] =
    Array.isArray(telecaller.roles)
      ? (telecaller.roles as UserRole[])
      : [];

  if (
    !roles.includes(
      UserRole.TELECALLER,
    )
  ) {
    throw new BadRequestException(
      'Destination user must have TELECALLER role',
    );
  }

  if ((telecaller as any).isHidden === true) {
    throw new BadRequestException(
      'Destination telecaller is hidden',
    );
  }

  return telecaller;
}

private buildLatestStorageCallSubQuery() {
  return this.contactCallHistoryRepository
    .createQueryBuilder('history')
    .select([
      `DISTINCT ON (history."contactId")
       history."contactId" AS "contactId"`,

      `history.id AS "historyId"`,

      `history."callStatus"
       AS "callStatus"`,

      `history.notes AS "notes"`,

      `history."calledBy"
       AS "calledBy"`,

      `history."calledByName"
       AS "calledByName"`,

      `COALESCE(
        history."updatedAt",
        history."createdAt"
      ) AS "latestCallAt"`,
    ])
    .where(
      `UPPER(
        COALESCE(
          history."callStatus",
          ''
        )
      ) <> 'INITIATED'`,
    )
    .orderBy(
      `history."contactId"`,
      'ASC',
    )
    .addOrderBy(
      `COALESCE(
        history."updatedAt",
        history."createdAt"
      )`,
      'DESC',
    )
    .addOrderBy(
      'history.id',
      'DESC',
    );
}

private applyStorageAssignmentFilters(
  qb: any,
  filters: StorageAssignmentFilters,
) {
  const name =
    this.normalizeStorageText(
      filters.name,
    );

  const phone =
    this.normalizeStorageText(
      filters.phone,
    );

  const city =
    this.normalizeStorageText(
      filters.city,
    );

  const zone =
    this.normalizeStorageText(
      filters.zone,
    );

  const contactStatus =
    this.normalizeStorageUpperText(
      filters.contactStatus,
    );

  const callStatus =
    this.normalizeStorageUpperText(
      filters.callStatus,
    );

  const sourceModule =
    this.normalizeStorageUpperText(
      filters.sourceModule,
    );

  const hasCalled =
    this.normalizeStorageText(
      filters.hasCalled,
    );

  if (name) {
    qb.andWhere(
      `LOWER(
        COALESCE(
          contact.name,
          ''
        )
      ) LIKE :storageName`,
      {
        storageName: `%${name}%`,
      },
    );
  }

  if (phone) {
    qb.andWhere(
      `LOWER(
        COALESCE(
          contact.phone,
          ''
        )
      ) LIKE :storagePhone`,
      {
        storagePhone: `%${phone}%`,
      },
    );
  }

  if (city) {
    qb.andWhere(
      `(
        LOWER(
          COALESCE(
            contact.city,
            ''
          )
        ) LIKE :storageCity
        OR LOWER(
          COALESCE(
            contact.address,
            ''
          )
        ) LIKE :storageCity
        OR LOWER(
          COALESCE(
            contact.location,
            ''
          )
        ) LIKE :storageCity
      )`,
      {
        storageCity: `%${city}%`,
      },
    );
  }

  if (zone) {
    qb.andWhere(
      `LOWER(
        COALESCE(
          contact.zone,
          ''
        )
      ) LIKE :storageZone`,
      {
        storageZone: `%${zone}%`,
      },
    );
  }

  if (contactStatus) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          CAST(
            contact.status AS TEXT
          ),
          ''
        )
      ) = :storageContactStatus`,
      {
        storageContactStatus:
          contactStatus,
      },
    );
  }

  if (sourceModule) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          contact."sourceModule",
          ''
        )
      ) LIKE :storageSourceModule`,
      {
        storageSourceModule:
          `%${sourceModule}%`,
      },
    );
  }

  if (callStatus) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          latest_call."callStatus",
          ''
        )
      ) = :storageCallStatus`,
      {
        storageCallStatus:
          callStatus,
      },
    );
  }

  if (
    hasCalled === 'true' ||
    hasCalled === 'yes' ||
    hasCalled === 'called'
  ) {
    qb.andWhere(
      `latest_call."historyId"
        IS NOT NULL`,
    );
  }

  if (
    hasCalled === 'false' ||
    hasCalled === 'no' ||
    hasCalled === 'not_called' ||
    hasCalled === 'not-called'
  ) {
    qb.andWhere(
      `latest_call."historyId"
        IS NULL`,
    );
  }

  return qb;
}

private buildStorageAssignmentContactsQuery(
  filters: StorageAssignmentFilters,
  source:
    | 'STORAGE'
    | 'ACTIVE',
) {
  const latestCallSubQuery =
    this.buildLatestStorageCallSubQuery();

  const qb =
    this.contactRepository
      .createQueryBuilder('contact')
      .leftJoin(
        `(${latestCallSubQuery.getQuery()})`,
        'latest_call',
        `latest_call."contactId" =
          contact.id`,
      )
      .setParameters(
        latestCallSubQuery.getParameters(),
      );

  if (source === 'STORAGE') {
    qb.where(
      'contact.isInStorage = true',
    );

    qb.andWhere(
      `COALESCE(
        contact.convertedToLead,
        false
      ) = false`,
    );
  } else {
    qb.where(
      'contact.isInStorage = false',
    );

    qb.andWhere(
      'contact.assignedTo IS NOT NULL',
    );

    qb.andWhere(
      `COALESCE(
        contact.convertedToLead,
        false
      ) = false`,
    );

    qb.andWhere(
      `COALESCE(
        contact.stage,
        'TELECALLING'
      ) = :storageActiveStage`,
      {
        storageActiveStage:
          'TELECALLING',
      },
    );
  }

  this.applyStorageAssignmentFilters(
    qb,
    filters,
  );

  return qb;
}

async getStorageAssignmentPreview(
  user: any,
  filters: StorageAssignmentFilters & {
    page?: number;
    limit?: number;
  },
) {
  this.validateStorageAssignmentAccess(
    user,
  );

  const page =
    Number(filters.page) > 0
      ? Number(filters.page)
      : 1;

  const limit =
    Number(filters.limit) > 0
      ? Math.min(
          Number(filters.limit),
          100,
        )
      : 50;

  const skip =
    (page - 1) * limit;

  const countQuery =
    this.buildStorageAssignmentContactsQuery(
      filters,
      'STORAGE',
    );

  const total =
    await countQuery.getCount();

  const dataQuery =
    this.buildStorageAssignmentContactsQuery(
      filters,
      'STORAGE',
    );

  const data =
    await dataQuery
      .select([
        'contact.id AS "id"',
        'contact.name AS "name"',
        'contact.phone AS "phone"',
        'contact.city AS "city"',
        'contact.zone AS "zone"',
        'contact.address AS "address"',
        'contact.location AS "location"',
        'contact.status AS "status"',
        `contact."sourceModule"
          AS "sourceModule"`,
        `contact."importedByName"
          AS "importedByName"`,
        `contact."createdAt"
          AS "createdAt"`,
        `contact."updatedAt"
          AS "updatedAt"`,
        `latest_call."latestCallAt"
          AS "latestCallAt"`,
        `latest_call."callStatus"
          AS "latestCallStatus"`,
        `latest_call."notes"
          AS "latestCallNotes"`,
        `latest_call."calledByName"
          AS "latestCalledByName"`,
      ])
      .orderBy(
        'contact.createdAt',
        'DESC',
      )
      .addOrderBy(
        'contact.id',
        'DESC',
      )
      .offset(skip)
      .limit(limit)
      .getRawMany();

  return {
    data,
    total,
    page,
    limit,

    totalPages: Math.max(
      1,
      Math.ceil(total / limit),
    ),
  };
}

async getStorageAssignmentWorkload(
  user: any,
  filters: StorageAssignmentFilters,
) {
  this.validateStorageAssignmentAccess(
    user,
  );

  const telecallers =
    await this.userRepository
      .createQueryBuilder('user')
      .select([
        'user.id',
        'user.name',
      ])
      .where(
        'user.isHidden = false',
      )
      .andWhere(
        `CAST(
          user.roles AS TEXT
        ) LIKE :telecallerRole`,
        {
          telecallerRole:
            '%TELECALLER%',
        },
      )
      .orderBy(
        'user.name',
        'ASC',
      )
      .getMany();

  if (!telecallers.length) {
    return {
      storageMatchingContacts: 0,
      data: [],
    };
  }

  const telecallerIds =
    telecallers
      .map((item) =>
        Number(item.id),
      )
      .filter(
        (id) =>
          Number.isInteger(id) &&
          id > 0,
      );

  const totalActiveRows =
    await this.contactRepository
      .createQueryBuilder('contact')
      .select(
        'contact.assignedTo',
        'telecallerId',
      )
      .addSelect(
        'COUNT(contact.id)',
        'totalActiveContacts',
      )
      .where(
        'contact.assignedTo IN (:...telecallerIds)',
        {
          telecallerIds,
        },
      )
      .andWhere(
        'contact.isInStorage = false',
      )
      .andWhere(
        `COALESCE(
          contact.convertedToLead,
          false
        ) = false`,
      )
      .andWhere(
        `COALESCE(
          contact.stage,
          'TELECALLING'
        ) = :workloadStage`,
        {
          workloadStage:
            'TELECALLING',
        },
      )
      .groupBy(
        'contact.assignedTo',
      )
      .getRawMany();

  const matchingActiveQuery =
    this.buildStorageAssignmentContactsQuery(
      filters,
      'ACTIVE',
    );

  matchingActiveQuery.andWhere(
    'contact.assignedTo IN (:...matchingTelecallerIds)',
    {
      matchingTelecallerIds:
        telecallerIds,
    },
  );

  const matchingActiveRows =
    await matchingActiveQuery
      .select(
        'contact.assignedTo',
        'telecallerId',
      )
      .addSelect(
        'COUNT(contact.id)',
        'matchingContacts',
      )
      .groupBy(
        'contact.assignedTo',
      )
      .getRawMany();

  const storageMatchingContacts =
    await this
      .buildStorageAssignmentContactsQuery(
        filters,
        'STORAGE',
      )
      .getCount();

  const totalActiveMap =
    new Map<number, number>(
      totalActiveRows.map(
        (row: any) => [
          Number(row.telecallerId),
          Number(
            row.totalActiveContacts ||
              0,
          ),
        ],
      ),
    );

  const matchingMap =
    new Map<number, number>(
      matchingActiveRows.map(
        (row: any) => [
          Number(row.telecallerId),
          Number(
            row.matchingContacts ||
              0,
          ),
        ],
      ),
    );

  return {
    storageMatchingContacts,

    data: telecallers.map(
      (telecaller) => ({
        telecallerId:
          Number(telecaller.id),

        telecallerName:
          telecaller.name || '',

        totalActiveContacts:
          totalActiveMap.get(
            Number(telecaller.id),
          ) || 0,

        matchingContacts:
          matchingMap.get(
            Number(telecaller.id),
          ) || 0,
      }),
    ),
  };
}

async assignStorageContacts(
  body: StorageAssignmentRequest,
  user: any,
) {
  this.validateStorageAssignmentAccess(
    user,
  );

  const mode =
    String(body?.mode || '')
      .trim()
      .toUpperCase();

  if (
    mode !== 'SELECTED' &&
    mode !== 'FILTERED'
  ) {
    throw new BadRequestException(
      'Assignment mode must be SELECTED or FILTERED',
    );
  }

  const assignedUser =
    await this
      .validateStorageAssignmentTelecaller(
        Number(body?.assignedTo),
      );

  let requestedIds: number[] = [];

  if (mode === 'SELECTED') {
    requestedIds =
      Array.from(
        new Set(
          (
            Array.isArray(
              body?.contactIds,
            )
              ? body.contactIds
              : []
          )
            .map((id) =>
              Number(id),
            )
            .filter(
              (id) =>
                Number.isInteger(id) &&
                id > 0,
            ),
        ),
      );

    if (!requestedIds.length) {
      throw new BadRequestException(
        'Select at least one storage contact',
      );
    }

    if (
      requestedIds.length > 5000
    ) {
      throw new BadRequestException(
        'A maximum of 5000 contacts can be assigned in one operation',
      );
    }
  } else {
    const requestedCount =
      Number(body?.count);

    if (
      !Number.isInteger(
        requestedCount,
      ) ||
      requestedCount <= 0
    ) {
      throw new BadRequestException(
        'Enter a valid whole-number assignment count',
      );
    }

    if (requestedCount > 5000) {
      throw new BadRequestException(
        'A maximum of 5000 contacts can be assigned in one operation',
      );
    }

    const idsQuery =
      this.buildStorageAssignmentContactsQuery(
        body,
        'STORAGE',
      );

    const selectedRows =
      await idsQuery
        .select(
          'contact.id',
          'id',
        )
        .orderBy(
          'contact.createdAt',
          'DESC',
        )
        .addOrderBy(
          'contact.id',
          'DESC',
        )
        .limit(requestedCount)
        .getRawMany();

    requestedIds =
      selectedRows
        .map((row: any) =>
          Number(row.id),
        )
        .filter(
          (id: number) =>
            Number.isInteger(id) &&
            id > 0,
        );

    if (!requestedIds.length) {
      throw new NotFoundException(
        'No storage contacts match the selected filters',
      );
    }

    if (
      requestedIds.length <
      requestedCount
    ) {
      throw new BadRequestException(
        `Only ${requestedIds.length} contact(s) currently match the selected filters`,
      );
    }
  }

  const assignmentResult =
    await this.contactRepository
      .createQueryBuilder()
      .update(
        TelecallingContact,
      )
      .set({
        assignedTo:
          assignedUser.id,

        assignedToName:
          assignedUser.name,

        isInStorage:
          false,

        stage:
          'TELECALLING' as any,

        reviewAssignedTo:
          null as any,

        reviewAssignedToName:
          null as any,
      })
      .where(
        'id IN (:...requestedIds)',
        {
          requestedIds,
        },
      )
      .andWhere(
        '"isInStorage" = true',
      )
      .andWhere(
        `COALESCE(
          "convertedToLead",
          false
        ) = false`,
      )
      .execute();

  const assignedCount =
    Number(
      assignmentResult.affected ||
        0,
    );

  if (!assignedCount) {
    throw new BadRequestException(
      'The selected contacts are no longer available in storage',
    );
  }

  return {
    message:
      `${assignedCount} contact(s) assigned to ${assignedUser.name} successfully`,

    assignedCount,

    requestedCount:
      requestedIds.length,

    assignedTo:
      assignedUser.id,

    assignedToName:
      assignedUser.name,

    skippedCount:
      Math.max(
        requestedIds.length -
          assignedCount,
        0,
      ),
  };
}

/* ✅ ADD THIS METHOD ABOVE transferContacts */
async getTelecallerContactCount(
  userId: number,
) {
  const normalizedUserId =
    Number(userId);

  if (
    !Number.isInteger(
      normalizedUserId,
    ) ||
    normalizedUserId <= 0
  ) {
    throw new BadRequestException(
      'Valid telecaller ID is required',
    );
  }

  const count =
    await this
      .telecallingContactRepository
      .createQueryBuilder('contact')
      .where(
        'contact.assignedTo = :userId',
        {
          userId:
            normalizedUserId,
        },
      )
      .andWhere(
        'contact.isInStorage = false',
      )
      .andWhere(
        `COALESCE(
          contact.convertedToLead,
          false
        ) = false`,
      )
      .andWhere(
        `COALESCE(
          contact.stage,
          'TELECALLING'
        ) = :stage`,
        {
          stage: 'TELECALLING',
        },
      )
      .getCount();

  return {
    count,
  };
}

async reassignSelectedContacts(
  body: {
    fromTelecallerId: number;
    toTelecallerId: number;
    contactIds: number[];
  },
  user: any,
) {
  if (
    !this.hasAnyRole(user, [
      'OWNER',
      'TELECALLING_MANAGER',
      'TELECALLING_ASSISTANT',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner, telecalling manager, or telecalling assistant can reassign contacts',
    );
  }

  const fromTelecallerId = Number(
    body?.fromTelecallerId,
  );

  const toTelecallerId = Number(
    body?.toTelecallerId,
  );

  const contactIds = Array.from(
    new Set(
      (Array.isArray(body?.contactIds)
        ? body.contactIds
        : []
      )
        .map((id) => Number(id))
        .filter(
          (id) =>
            Number.isInteger(id) &&
            id > 0,
        ),
    ),
  );

  if (
    !fromTelecallerId ||
    Number.isNaN(fromTelecallerId)
  ) {
    throw new BadRequestException(
      'From telecaller is required',
    );
  }

  if (
    !toTelecallerId ||
    Number.isNaN(toTelecallerId)
  ) {
    throw new BadRequestException(
      'To telecaller is required',
    );
  }

  if (fromTelecallerId === toTelecallerId) {
    throw new BadRequestException(
      'From and To telecaller cannot be the same',
    );
  }

  if (!contactIds.length) {
    throw new BadRequestException(
      'Select at least one contact',
    );
  }

  const [fromTelecaller, toTelecaller] =
    await Promise.all([
      this.userRepository.findOne({
        where: {
          id: fromTelecallerId,
        },
      }),

      this.userRepository.findOne({
        where: {
          id: toTelecallerId,
        },
      }),
    ]);

  if (!fromTelecaller) {
    throw new NotFoundException(
      'From telecaller not found',
    );
  }

  if (!toTelecaller) {
    throw new NotFoundException(
      'To telecaller not found',
    );
  }

  const fromRoles: UserRole[] =
    Array.isArray(fromTelecaller.roles)
      ? (fromTelecaller.roles as UserRole[])
      : [];

  const toRoles: UserRole[] =
    Array.isArray(toTelecaller.roles)
      ? (toTelecaller.roles as UserRole[])
      : [];

  if (
    !fromRoles.includes(
      UserRole.TELECALLER,
    )
  ) {
    throw new BadRequestException(
      'Selected From user must have TELECALLER role',
    );
  }

  if (
    !toRoles.includes(
      UserRole.TELECALLER,
    )
  ) {
    throw new BadRequestException(
      'Selected To user must have TELECALLER role',
    );
  }

  /*
   * Security and data-safety check:
   * only contacts that are still assigned to the
   * selected From telecaller can be transferred.
   */
  const eligibleContacts =
    await this.contactRepository
      .createQueryBuilder('contact')
      .select(['contact.id'])
      .where(
        'contact.id IN (:...contactIds)',
        {
          contactIds,
        },
      )
      .andWhere(
        'contact.assignedTo = :fromTelecallerId',
        {
          fromTelecallerId,
        },
      )
      .getMany();

  const eligibleContactIds =
    eligibleContacts.map(
      (contact) => Number(contact.id),
    );

  if (!eligibleContactIds.length) {
    throw new BadRequestException(
      'None of the selected contacts are currently assigned to the From telecaller',
    );
  }

  if (
    eligibleContactIds.length !==
    contactIds.length
  ) {
    throw new BadRequestException(
      'Some selected contacts are no longer assigned to the From telecaller. Refresh the list and try again.',
    );
  }

  const result =
    await this.contactRepository
      .createQueryBuilder()
      .update(TelecallingContact)
      .set({
  assignedTo: toTelecaller.id,
  assignedToName: toTelecaller.name,
  reassignedForCallingAt: () => 'CURRENT_TIMESTAMP',
  reassignedCallingCompletedAt: null,
})
      .where(
        'id IN (:...eligibleContactIds)',
        {
          eligibleContactIds,
        },
      )
      .andWhere(
        '"assignedTo" = :fromTelecallerId',
        {
          fromTelecallerId,
        },
      )
      .execute();

  const transferredCount =
    result.affected || 0;

  if (
    transferredCount !==
    eligibleContactIds.length
  ) {
    throw new BadRequestException(
      'Contact assignments changed during transfer. Refresh the list before trying again.',
    );
  }

  return {
    message: `${transferredCount} contacts reassigned successfully`,
    transferredCount,
    fromTelecallerId:
      fromTelecaller.id,
    fromTelecallerName:
      fromTelecaller.name,
    toTelecallerId:
      toTelecaller.id,
    toTelecallerName:
      toTelecaller.name,
  };
}

  async transferContacts(body: {
  fromUserId: number;
  toUserId: number;
  count?: number;
  city?: string;
}) {
  const { fromUserId, toUserId, count, city } = body;

  if (!fromUserId || !toUserId) {
    return { message: 'Both users are required' };
  }

  const toUser = await this.userRepository.findOne({
    where: { id: toUserId },
  });

  if (!toUser) {
    return { message: 'Target user not found' };
  }

  const query = this.telecallingContactRepository
    .createQueryBuilder('contact')
    .where('contact.assignedTo = :fromUserId', { fromUserId })
    .andWhere('contact.isInStorage = false');

  if (city) {
    query.andWhere(
      `(LOWER(contact.city) LIKE :city OR LOWER(contact.zone) LIKE :city OR LOWER(contact.location) LIKE :city)`,
      { city: `%${city.toLowerCase()}%` },
    );
  }

  query.orderBy('contact.createdAt', 'DESC');

  if (count && count > 0) {
    query.take(count);
  }

  const contacts = await query.getMany();

  if (!contacts.length) {
    return { message: 'No contacts found for selected filter' };
  }

  await this.telecallingContactRepository.update(
  contacts.map((c) => c.id),
  {
    assignedTo: toUserId,
    assignedToName: toUser.name,
    reassignedForCallingAt: new Date(),
    reassignedCallingCompletedAt: null,
  },
);

  return {
    message: `Transferred ${contacts.length} filtered contacts`,
    count: contacts.length,
  };
}

@Cron('0 3 * * *') // runs daily at 3 AM
  async cleanupOldCallLogs() {
    try {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 30);

      const result = await this.callLogRepository
        .createQueryBuilder()
        .delete()
        .where('createdAt < :cutoff', { cutoff })
        .execute();

      console.log(
        `🧹 Cleanup: deleted ${result.affected || 0} old call logs`,
      );
    } catch (error) {
      console.error('Cleanup failed:', error);
    }
  }

  @Cron('*/5 1-5 * * *', {
  timeZone: 'Asia/Kolkata',
})
async cleanupExpiredTelecallingContacts() {
  if (
    process.env.TELECALLING_CONTACT_CLEANUP_ENABLED !== 'true'
  ) {
    return;
  }

  const dryRun =
    process.env.TELECALLING_CONTACT_CLEANUP_DRY_RUN !== 'false';

  const batchSize = 1000;

  const eligibilityCondition = `
    c."stage" = 'TELECALLING'
    AND c."status"::text = 'NEW'
    AND c."hasCalled" = true
    AND c."isInStorage" = false
    AND c."convertedToLead" = false

    AND EXISTS (
      SELECT 1
      FROM public.contact_call_history h
      WHERE h."contactId" = c.id
        AND UPPER(
          TRIM(COALESCE(h."callStatus", ''))
        ) NOT IN ('INITIATED', '')
        AND h."createdAt" <=
          NOW() - INTERVAL '90 days'
    )

    AND NOT EXISTS (
      SELECT 1
      FROM public.contact_call_history h
      WHERE h."contactId" = c.id
        AND h."createdAt" >
          NOW() - INTERVAL '90 days'
    )

    AND NOT EXISTS (
      SELECT 1
      FROM public.follow_up f
      WHERE f."contactId" = c.id
    )

    AND NOT EXISTS (
      SELECT 1
      FROM public.call_log cl
      WHERE cl."contactId" = c.id
    )
  `;

  try {
    if (dryRun) {
      const result = await this.contactRepository.query(`
        SELECT COUNT(*) AS eligible_contacts
        FROM public.telecalling_contact c
        WHERE ${eligibilityCondition}
      `);

      const eligibleContacts = Number(
        result[0]?.eligible_contacts || 0,
      );

      console.log(
        `[Telecalling Cleanup] DRY RUN: ${eligibleContacts} eligible contacts. No data deleted.`,
      );

      return;
    }

    const result =
      await this.contactRepository.manager.transaction(
        async (manager) => {
          await manager.query(`
            SET LOCAL lock_timeout = '5s'
          `);

          await manager.query(`
            SET LOCAL statement_timeout = '120s'
          `);

          const lockResult = await manager.query(`
            SELECT pg_try_advisory_xact_lock(
              9020261130::bigint
            ) AS acquired
          `);

          if (!lockResult[0]?.acquired) {
            return {
              skipped: true,
              contacts: 0,
              history: 0,
              notes: 0,
              recordings: 0,
            };
          }

          const candidates = await manager.query(`
            SELECT c.id
            FROM public.telecalling_contact c
            WHERE ${eligibilityCondition}
            ORDER BY c.id ASC
            LIMIT ${batchSize}
            FOR UPDATE OF c SKIP LOCKED
          `);

          const candidateIds = candidates.map(
            (row: { id: number }) => Number(row.id),
          );

          if (!candidateIds.length) {
            return {
              skipped: false,
              contacts: 0,
              history: 0,
              notes: 0,
              recordings: 0,
            };
          }

          await manager.query(
  `
    SELECT id
    FROM public.contact_call_history
    WHERE "contactId" = ANY($1::integer[])
    ORDER BY id
    FOR UPDATE
  `,
  [candidateIds],
);

await manager.query(
  `
    SELECT id
    FROM public.contact_note
    WHERE "contactId" = ANY($1::integer[])
    ORDER BY id
    FOR UPDATE
  `,
  [candidateIds],
);

          // Recheck eligibility after acquiring locks.
          const verified = await manager.query(
            `
              SELECT c.id
              FROM public.telecalling_contact c
              WHERE c.id = ANY($1::integer[])
                AND ${eligibilityCondition}
            `,
            [candidateIds],
          );

          const ids = verified.map(
            (row: { id: number }) => Number(row.id),
          );

          if (!ids.length) {
            return {
              skipped: false,
              contacts: 0,
              history: 0,
              notes: 0,
              recordings: 0,
            };
          }

          // Archive complete contact details.
const archivedContacts = await manager.query(
  `
    WITH inserted AS (
      INSERT INTO public.telecalling_contact_archive (
        "originalContactId",
        name,
        phone,
        city,
        zone,
        "assignedTo",
        "assignedToName",
        "lastCallAt",
        "contactData"
      )
      SELECT
        c.id,
        c.name,
        c.phone,
        c.city,
        c.zone,
        c."assignedTo",
        c."assignedToName",
        (
          SELECT MAX(h."createdAt")
          FROM public.contact_call_history h
          WHERE h."contactId" = c.id
            AND UPPER(
              TRIM(COALESCE(h."callStatus", ''))
            ) NOT IN ('INITIATED', '')
        ),
        jsonb_build_object(
  'address', c.address,
  'location', c.location,
  'kNo', c."kNo",
  'createdAt', c."createdAt"
)
      FROM public.telecalling_contact c
      WHERE c.id = ANY($1::integer[])
      RETURNING id
    )
    SELECT COUNT(*) AS total
    FROM inserted
  `,
  [ids],
);

if (
  Number(archivedContacts[0]?.total || 0) !==
  ids.length
) {
  throw new Error(
    'Contact archive count mismatch. Rolling back.',
  );
}


          // Preserve recording URLs before deleting records.
          const queued = await manager.query(
            `
              WITH inserted AS (
                INSERT INTO
                  public.telecalling_recording_cleanup_queue (
                    "contactId",
                    "recordingUrl"
                  )
                SELECT
                  recordings."contactId",
                  recordings."recordingUrl"
                FROM (
                  SELECT
                    r."contactId",
                    r."recordingUrl"
                  FROM
                    public.telecalling_recording_reference r
                  WHERE r."contactId" = ANY($1::integer[])

                  UNION

                  SELECT
                    h."contactId",
                    h."recordingUrl"
                  FROM public.contact_call_history h
                  WHERE h."contactId" = ANY($1::integer[])
                    AND COALESCE(
                      TRIM(h."recordingUrl"), ''
                    ) <> ''
                ) recordings
                ON CONFLICT (
                  "contactId",
                  "recordingUrl"
                ) DO NOTHING
                RETURNING id
              )
              SELECT COUNT(*) AS total
              FROM inserted
            `,
            [ids],
          );

          const deletedHistory = await manager.query(
            `
              WITH deleted AS (
                DELETE FROM public.contact_call_history
                WHERE "contactId" = ANY($1::integer[])
                RETURNING id
              )
              SELECT COUNT(*) AS total
              FROM deleted
            `,
            [ids],
          );

          const deletedNotes = await manager.query(
            `
              WITH deleted AS (
                DELETE FROM public.contact_note
                WHERE "contactId" = ANY($1::integer[])
                RETURNING id
              )
              SELECT COUNT(*) AS total
              FROM deleted
            `,
            [ids],
          );

          await manager.query(
            `
              DELETE FROM
                public.telecalling_recording_reference
              WHERE "contactId" = ANY($1::integer[])
            `,
            [ids],
          );

          const deletedContacts = await manager.query(
            `
              WITH deleted AS (
                DELETE FROM public.telecalling_contact
                WHERE id = ANY($1::integer[])
                RETURNING id
              )
              SELECT COUNT(*) AS total
              FROM deleted
            `,
            [ids],
          );

          const contactCount = Number(
            deletedContacts[0]?.total || 0,
          );

          if (contactCount !== ids.length) {
            throw new Error(
              'Contact cleanup count mismatch. Rolling back.',
            );
          }

          return {
            skipped: false,
            contacts: contactCount,
            history: Number(
              deletedHistory[0]?.total || 0,
            ),
            notes: Number(
              deletedNotes[0]?.total || 0,
            ),
            recordings: Number(
              queued[0]?.total || 0,
            ),
          };
        },
      );

    console.log(
      '[Telecalling Cleanup] Batch result:',
      JSON.stringify(result),
    );
  } catch (error) {
    console.error(
      '[Telecalling Cleanup] Failed:',
      error,
    );
  }
}

@Cron('30 4 * * *', {
  timeZone: 'Asia/Kolkata',
})
async cleanupArchivedTelecallingRecordings() {

  if (
  process.env.TELECALLING_RECORDING_CLEANUP_ENABLED !== 'true'
) {
  return;
}

  if (
    process.env.TELECALLING_CONTACT_CLEANUP_ENABLED !== 'true' ||
    process.env.TELECALLING_CONTACT_CLEANUP_DRY_RUN !== 'false'
  ) {
    return;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env.SUPABASE_CALL_RECORDINGS_BUCKET ||
    'call-recordings';

  if (!supabaseUrl || !serviceKey) {
    console.error(
      '[Recording Cleanup] Supabase configuration missing.',
    );
    return;
  }

  try {
    const supabase = createClient(
      supabaseUrl,
      serviceKey,
    );

    const expectedOrigin = new URL(supabaseUrl).origin;

    const expectedPrefix =
      `/storage/v1/object/public/${bucket}/`;

    const records = await this.contactRepository.query(`
      SELECT
        q.id,
        q."contactId",
        q."recordingUrl"
      FROM
        public.telecalling_recording_cleanup_queue q
      WHERE q."status" IN ('PENDING', 'FAILED', 'PROTECTED')
        AND EXISTS (
          SELECT 1
          FROM public.telecalling_contact_archive a
          WHERE a."originalContactId" = q."contactId"
        )
        AND (
          q."lastAttemptAt" IS NULL
          OR q."lastAttemptAt" <
            NOW() - INTERVAL '1 hour'
        )
      ORDER BY q.id ASC
      LIMIT 200
    `);

    let deleted = 0;
    let failed = 0;
    let protectedCount = 0;

    for (const record of records) {
      try {
        const recordingUrl = String(
          record.recordingUrl || '',
        );

        const url = new URL(recordingUrl);

        if (
          url.origin !== expectedOrigin ||
          !url.pathname.startsWith(expectedPrefix)
        ) {
          throw new Error(
            'Recording URL outside configured storage.',
          );
        }

        const filePath = decodeURIComponent(
          url.pathname.slice(expectedPrefix.length),
        );

        if (
          !/^recordings\/user-(?:\d+|unknown)\/\d+-[0-9a-fA-F-]{36}\.[a-zA-Z0-9]+$/.test(
            filePath,
          )
        ) {
          throw new Error(
            'Unexpected recording file path.',
          );
        }

        // Protect recordings still referenced elsewhere.
        const references =
          await this.contactRepository.query(
            `
              SELECT (
                EXISTS (
                  SELECT 1
                  FROM public.call_log
                  WHERE "recordingUrl" = $1
                )
                OR EXISTS (
                  SELECT 1
                  FROM public.contact_call_history
                  WHERE "recordingUrl" = $1
                )
                OR EXISTS (
                  SELECT 1
                  FROM
                    public.telecalling_recording_reference
                  WHERE "recordingUrl" = $1
                )
              ) AS referenced
            `,
            [recordingUrl],
          );

        if (references[0]?.referenced) {
          await this.contactRepository.query(
            `
              UPDATE
                public.telecalling_recording_cleanup_queue
              SET
                "status" = 'PROTECTED',
                "lastError" = 'Recording still referenced',
                "lastAttemptAt" = NOW()
              WHERE id = $1
            `,
            [record.id],
          );

          protectedCount++;
          continue;
        }

        const result = await supabase.storage
          .from(bucket)
          .remove([filePath]);

        if (result.error) {
          throw new Error(result.error.message);
        }

        await this.contactRepository.query(
          `
            DELETE FROM
              public.telecalling_recording_cleanup_queue
            WHERE id = $1
          `,
          [record.id],
        );

        deleted++;
      } catch (error) {
        failed++;

        const message =
          error instanceof Error
            ? error.message
            : String(error);

        await this.contactRepository.query(
          `
            UPDATE
              public.telecalling_recording_cleanup_queue
            SET
              "status" = 'FAILED',
              "attempts" = "attempts" + 1,
              "lastError" = $2,
              "lastAttemptAt" = NOW()
            WHERE id = $1
          `,
          [record.id, message],
        );
      }
    }

    console.log(
      '[Recording Cleanup]',
      JSON.stringify({
        processed: records.length,
        deleted,
        failed,
        protected: protectedCount,
      }),
    );
  } catch (error) {
    console.error(
      '[Recording Cleanup] Failed:',
      error,
    );
  }
}

    async updateContactName(id: number, name: string, user: any) {
    if (!name || !name.trim()) {
      throw new BadRequestException('Name is required');
    }

    const contact = await this.getAccessibleContact(id, user);

    contact.name = name.trim();

    await this.contactRepository.save(contact);

    await this.leadRepository
      .createQueryBuilder()
      .update(Lead)
      .set({ name: name.trim() })
      .where('phone = :phone', { phone: this.normalizePhone(contact.phone) })
      .execute();

    return {
      message: 'Contact name updated successfully',
    };
  }

  private normalizeRecycleText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase();
}

private normalizeRecycleUpperText(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toUpperCase();
}

private getRecycleDays(value: unknown): number | undefined {
  if (
    value === undefined ||
    value === null ||
    String(value).trim() === ''
  ) {
    return undefined;
  }

  const recycleDays = Number(value);

  const allowedDays = [
    30,
    60,
    90,
    120,
    150,
    180,
  ];

  if (
    !Number.isInteger(recycleDays) ||
    !allowedDays.includes(recycleDays)
  ) {
    throw new BadRequestException(
      'Recycle period must be 30, 60, 90, 120, 150, or 180 days',
    );
  }

  return recycleDays;
}

private validateRecycleManagementAccess(user: any) {
  if (
    !this.hasAnyRole(user, [
      'OWNER',
      'TELECALLING_MANAGER',
      'TELECALLING_ASSISTANT',
    ])
  ) {
    throw new ForbiddenException(
      'Only owner, telecalling manager, or telecalling assistant can recycle or reassign contacts',
    );
  }
}

private async validateRecycleTelecaller(
  userId: number,
  label: 'From' | 'To',
): Promise<User> {
  if (
    !Number.isInteger(userId) ||
    userId <= 0
  ) {
    throw new BadRequestException(
      `${label} telecaller is required`,
    );
  }

  const telecaller =
    await this.userRepository.findOne({
      where: {
        id: userId,
      },
    });

  if (!telecaller) {
    throw new NotFoundException(
      `${label} telecaller not found`,
    );
  }

  const roles: UserRole[] =
    Array.isArray(telecaller.roles)
      ? (telecaller.roles as UserRole[])
      : [];

  if (
    !roles.includes(
      UserRole.TELECALLER,
    )
  ) {
    throw new BadRequestException(
      `${label} user must have TELECALLER role`,
    );
  }

  if ((telecaller as any).isHidden === true) {
    throw new BadRequestException(
      `${label} telecaller is hidden`,
    );
  }

  return telecaller;
}

private buildRecycleEligibleContactsQuery(
  filters: RecycleContactFilters,
) {
  const fromTelecallerId = Number(
    filters.fromTelecallerId,
  );

  if (
    !Number.isInteger(fromTelecallerId) ||
    fromTelecallerId <= 0
  ) {
    throw new BadRequestException(
      'From telecaller is required',
    );
  }

  const name =
    this.normalizeRecycleText(
      filters.name,
    );

  const phone =
    this.normalizeRecycleText(
      filters.phone,
    );

  const city =
    this.normalizeRecycleText(
      filters.city,
    );

  const zone =
    this.normalizeRecycleText(
      filters.zone,
    );

  const contactStatus =
    this.normalizeRecycleUpperText(
      filters.contactStatus,
    );

  const callStatus =
    this.normalizeRecycleUpperText(
      filters.callStatus,
    );

  const sourceModule =
    this.normalizeRecycleUpperText(
      filters.sourceModule,
    );

  const hasCalled =
    this.normalizeRecycleText(
      filters.hasCalled,
    );

  const recycleDays =
    this.getRecycleDays(
      filters.recycleDays,
    );

  /*
   * This subquery obtains exactly one latest real
   * contact-call-history record per contact.
   *
   * It deliberately does not use contact.updatedAt
   * or contact.createdAt as a call date.
   */
  /*
 * Get exactly one latest real call-history row
 * per eligible contact of the selected telecaller.
 *
 * Important:
 * Previously PostgreSQL calculated the latest
 * history row for every contact in the entire
 * history table before filtering by telecaller.
 *
 * This version limits history processing to the
 * selected telecaller's currently eligible active
 * contacts first. Business rules remain unchanged.
 */
const latestCallSubQuery =
  this.contactCallHistoryRepository
    .createQueryBuilder('history')
    .innerJoin(
      TelecallingContact,
      'eligible_contact',
      `
        eligible_contact.id = history."contactId"
        AND eligible_contact."assignedTo" = :latestCallFromTelecallerId
        AND eligible_contact."isInStorage" = false
        AND COALESCE(
          eligible_contact."convertedToLead",
          false
        ) = false
        AND COALESCE(
          eligible_contact.stage,
          'TELECALLING'
        ) = :latestCallEligibleStage
      `,
    )
    .select([
      `DISTINCT ON (history."contactId")
       history."contactId" AS "contactId"`,

      `history.id AS "historyId"`,

      `history."callStatus"
       AS "callStatus"`,

      `history.notes
       AS "notes"`,

      `history."calledBy"
       AS "calledBy"`,

      `history."calledByName"
       AS "calledByName"`,

      `COALESCE(
        history."updatedAt",
        history."createdAt"
      ) AS "latestCallAt"`,
    ])
    .where(
      `UPPER(
        COALESCE(
          history."callStatus",
          ''
        )
      ) <> 'INITIATED'`,
    )
    .setParameters({
      latestCallFromTelecallerId:
        fromTelecallerId,

      latestCallEligibleStage:
        'TELECALLING',
    })
    .orderBy(
      `history."contactId"`,
      'ASC',
    )
    .addOrderBy(
      `COALESCE(
        history."updatedAt",
        history."createdAt"
      )`,
      'DESC',
    )
    .addOrderBy(
      'history.id',
      'DESC',
    );

  const qb =
    this.telecallingContactRepository
      .createQueryBuilder('contact')
      .leftJoin(
        `(${latestCallSubQuery.getQuery()})`,
        'latest_call',
        `latest_call."contactId" = contact.id`,
      )
      .setParameters(
        latestCallSubQuery.getParameters(),
      )
      .where(
        'contact.assignedTo = :fromTelecallerId',
        {
          fromTelecallerId,
        },
      )

      /*
       * Mandatory safety conditions for the
       * normal recycle/reassignment workspace.
       */
      .andWhere(
        'contact.isInStorage = false',
      )
      .andWhere(
        `COALESCE(
          contact.convertedToLead,
          false
        ) = false`,
      )
      .andWhere(
        `COALESCE(
          contact.stage,
          'TELECALLING'
        ) = :eligibleStage`,
        {
          eligibleStage: 'TELECALLING',
        },
      );

  /*
   * Apply every selected filter together.
   */

  if (name) {
    qb.andWhere(
      `LOWER(
        COALESCE(contact.name, '')
      ) LIKE :recycleName`,
      {
        recycleName: `%${name}%`,
      },
    );
  }

  if (phone) {
    qb.andWhere(
      `LOWER(
        COALESCE(contact.phone, '')
      ) LIKE :recyclePhone`,
      {
        recyclePhone: `%${phone}%`,
      },
    );
  }

  if (city) {
    qb.andWhere(
      `LOWER(
        TRIM(
          COALESCE(contact.city, '')
        )
      ) LIKE :recycleCity`,
      {
        recycleCity: `%${city}%`,
      },
    );
  }

  if (zone) {
    qb.andWhere(
      `LOWER(
        TRIM(
          COALESCE(contact.zone, '')
        )
      ) LIKE :recycleZone`,
      {
        recycleZone: `%${zone}%`,
      },
    );
  }

  if (contactStatus) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          contact.status::text,
          ''
        )
      ) = :recycleContactStatus`,
      {
        recycleContactStatus:
          contactStatus,
      },
    );
  }

  if (callStatus) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          latest_call."callStatus",
          ''
        )
      ) = :recycleCallStatus`,
      {
        recycleCallStatus:
          callStatus,
      },
    );
  }

  if (sourceModule) {
    qb.andWhere(
      `UPPER(
        COALESCE(
          contact.sourceModule,
          ''
        )
      ) = :recycleSourceModule`,
      {
        recycleSourceModule:
          sourceModule,
      },
    );
  }

  if (hasCalled === 'true') {
    qb.andWhere(
      `latest_call."contactId" IS NOT NULL`,
    );
  }

  if (hasCalled === 'false') {
    qb.andWhere(
      `latest_call."contactId" IS NULL`,
    );
  }

  /*
   * Recycling rule:
   *
   * - The latest real call must be at least
   *   the selected number of days old.
   * - It must not be older than 180 days.
   *
   * Example for 90 days:
   * latest call is between 90 and 180 days old.
   */
  if (recycleDays) {
    qb.andWhere(
      `latest_call."latestCallAt" IS NOT NULL`,
    );

    qb.andWhere(
      `latest_call."latestCallAt"
        <= (
          NOW() AT TIME ZONE
          'Asia/Kolkata'
        ) - (
          :recycleDays *
          INTERVAL '1 day'
        )`,
      {
        recycleDays,
      },
    );

    qb.andWhere(
      `latest_call."latestCallAt"
        >= (
          NOW() AT TIME ZONE
          'Asia/Kolkata'
        ) - INTERVAL '180 days'`,
    );
  }

  return qb;
}

async getRecycleContactPreview(
  user: any,
  filters: RecycleContactFilters & {
    page?: number;
    limit?: number;
  },
) {
  this.validateRecycleManagementAccess(
    user,
  );

  const fromTelecallerId = Number(
    filters.fromTelecallerId,
  );

  await this.validateRecycleTelecaller(
    fromTelecallerId,
    'From',
  );

  const page =
    Number(filters.page) > 0
      ? Number(filters.page)
      : 1;

  const limit =
    Number(filters.limit) > 0
      ? Math.min(
          Number(filters.limit),
          100,
        )
      : 50;

  const skip = (page - 1) * limit;

  /*
   * Count query and preview query use the exact
   * same shared filter builder.
   */
  const countQuery =
    this.buildRecycleEligibleContactsQuery(
      filters,
    );

  const total = await countQuery.getCount();

  const dataQuery =
    this.buildRecycleEligibleContactsQuery(
      filters,
    );

  const rawRows = await dataQuery
    .select([
      'contact.id AS "id"',
      'contact.name AS "name"',
      'contact.phone AS "phone"',
      'contact.city AS "city"',
      'contact.zone AS "zone"',
      'contact.status AS "status"',
      'contact.sourceModule AS "sourceModule"',
      'contact.assignedTo AS "assignedTo"',
      'contact.assignedToName AS "assignedToName"',
      `latest_call."latestCallAt"
        AS "latestCallAt"`,
      `latest_call."callStatus"
        AS "latestCallStatus"`,
      `latest_call."notes"
        AS "latestCallNotes"`,
      `latest_call."calledByName"
        AS "latestCalledByName"`,
    ])
    .orderBy(
      `latest_call."latestCallAt"`,
      'ASC',
      'NULLS LAST',
    )
    .addOrderBy(
      'contact.id',
      'ASC',
    )
    .offset(skip)
    .limit(limit)
    .getRawMany();

  return {
    data: rawRows,
    total,
    page,
    limit,
    totalPages: Math.max(
      1,
      Math.ceil(total / limit),
    ),
  };
}

async reassignFilteredRecycleContacts(
  body: RecycleContactFilters & {
    toTelecallerId: number;
    count: number;
  },
  user: any,
) {
  this.validateRecycleManagementAccess(
    user,
  );

  const fromTelecallerId = Number(
    body.fromTelecallerId,
  );

  const toTelecallerId = Number(
    body.toTelecallerId,
  );

  const requestedCount = Number(
    body.count,
  );

  if (
    fromTelecallerId ===
    toTelecallerId
  ) {
    throw new BadRequestException(
      'From and To telecaller cannot be the same',
    );
  }

  if (
    !Number.isInteger(requestedCount) ||
    requestedCount <= 0
  ) {
    throw new BadRequestException(
      'Transfer count must be a positive whole number',
    );
  }

  /*
   * Protect the database from an accidental
   * extremely large single request.
   *
   * Increase only when the client genuinely
   * needs more than this in one operation.
   */
  if (requestedCount > 10000) {
    throw new BadRequestException(
      'A maximum of 10,000 contacts can be transferred at once',
    );
  }

  const [
    fromTelecaller,
    toTelecaller,
  ] = await Promise.all([
    this.validateRecycleTelecaller(
      fromTelecallerId,
      'From',
    ),
    this.validateRecycleTelecaller(
      toTelecallerId,
      'To',
    ),
  ]);

  const candidateQuery =
    this.buildRecycleEligibleContactsQuery(
      body,
    );

  const candidateRows =
    await candidateQuery
      .select(
        'contact.id',
        'id',
      )
      .orderBy(
        `latest_call."latestCallAt"`,
        'ASC',
        'NULLS LAST',
      )
      .addOrderBy(
        'contact.id',
        'ASC',
      )
      .limit(requestedCount)
      .getRawMany<{
        id: string | number;
      }>();

  const contactIds = candidateRows
    .map((item) => Number(item.id))
    .filter(
      (id) =>
        Number.isInteger(id) &&
        id > 0,
    );

  if (!contactIds.length) {
    throw new NotFoundException(
      'No eligible contacts found for the selected filters',
    );
  }

  /*
   * Recheck core eligibility during UPDATE.
   * This protects against a contact being
   * converted or moved after preview but
   * before the transfer request.
   */
  const updateResult =
    await this.telecallingContactRepository
      .createQueryBuilder()
      .update(TelecallingContact)
      .set({
  assignedTo: toTelecaller.id,
  assignedToName: toTelecaller.name,

  reassignedForCallingAt: () => 'CURRENT_TIMESTAMP',
  reassignedCallingCompletedAt: null,
})
      .where(
        'id IN (:...contactIds)',
        {
          contactIds,
        },
      )
      .andWhere(
        'assignedTo = :fromTelecallerId',
        {
          fromTelecallerId,
        },
      )
      .andWhere(
        'isInStorage = false',
      )
      .andWhere(
        `COALESCE(
          "convertedToLead",
          false
        ) = false`,
      )
      .andWhere(
        `COALESCE(
          stage,
          'TELECALLING'
        ) = :eligibleStage`,
        {
          eligibleStage: 'TELECALLING',
        },
      )
      .execute();

  const transferredCount =
    updateResult.affected || 0;

  if (!transferredCount) {
    throw new BadRequestException(
      'The selected contacts are no longer eligible for transfer',
    );
  }

  return {
    message:
      `${transferredCount} contact(s) transferred from ` +
      `${fromTelecaller.name} to ${toTelecaller.name}.`,
    requestedCount,
    transferredCount,
    fromTelecallerId:
      fromTelecaller.id,
    fromTelecallerName:
      fromTelecaller.name,
    toTelecallerId:
      toTelecaller.id,
    toTelecallerName:
      toTelecaller.name,
  };
}

  private async getLatestContactContext(contactId: number): Promise<string> {
  const latestNote = await this.contactNoteRepository.findOne({
    where: { contactId },
    order: { createdAt: 'DESC' },
  });

  if (latestNote?.note?.trim()) {
    return latestNote.note.trim();
  }

  const latestCallHistory = await this.contactCallHistoryRepository.findOne({
    where: { contactId },
    order: { createdAt: 'DESC' },
  });

  if (latestCallHistory?.notes?.trim()) {
    return latestCallHistory.notes.trim();
  }

  return '';
}

async getContactHistory(
  user: any,
  filters: {
    page?: number;
    limit?: number;

    fromDate?: string;
    toDate?: string;

    mode?: 'history' | 'reassignment';

    telecallerId?: number;

    name?: string;
    phone?: string;
    city?: string;
    zone?: string;

    contactStatus?: string;
    callStatus?: string;
    stage?: string;
    sourceModule?: string;

    hasCalled?: string;
    convertedToLead?: string;
    storageState?: string;
  } = {},
) {
  const roles = this.getRoles(user);

  const isTelecaller = roles.includes('TELECALLER');

  const canViewAllTelecallers =
    roles.includes('OWNER') ||
    roles.includes('TELECALLING_MANAGER') ||
    roles.includes('TELECALLING_ASSISTANT');

  if (!isTelecaller && !canViewAllTelecallers) {
    throw new ForbiddenException(
      'You do not have access to telecalling contact history',
    );
  }

  const currentUserId = Number(
    user?.id ?? user?.userId ?? user?.sub,
  );

  const page =
    Number(filters.page) > 0
      ? Number(filters.page)
      : 1;

  const limit =
    Number(filters.limit) > 0
      ? Math.min(Number(filters.limit), 100)
      : 50;

  const skip = (page - 1) * limit;

  /*
   * The default history window is 30 days.
   * The maximum permitted window is 180 days.
   */
  const toDate = filters.toDate
    ? new Date(`${filters.toDate}T23:59:59.999`)
    : new Date();

  const fromDate = filters.fromDate
    ? new Date(`${filters.fromDate}T00:00:00.000`)
    : new Date(
        toDate.getTime() -
          29 * 24 * 60 * 60 * 1000,
      );

  if (
    Number.isNaN(fromDate.getTime()) ||
    Number.isNaN(toDate.getTime())
  ) {
    throw new BadRequestException(
      'Invalid history date range',
    );
  }

  if (fromDate.getTime() > toDate.getTime()) {
    throw new BadRequestException(
      'From date cannot be after to date',
    );
  }

  const requestedDays =
    Math.floor(
      (toDate.getTime() - fromDate.getTime()) /
        (24 * 60 * 60 * 1000),
    ) + 1;

  if (requestedDays > 180) {
    throw new BadRequestException(
      'Contact history can be viewed for a maximum of 180 days',
    );
  }

  const name = String(filters.name || '')
    .trim()
    .toLowerCase();

  const phone = String(filters.phone || '')
    .trim()
    .toLowerCase();

  const city = String(filters.city || '')
    .trim()
    .toLowerCase();

  const zone = String(filters.zone || '')
    .trim()
    .toLowerCase();

  const contactStatus = String(
    filters.contactStatus || '',
  )
    .trim()
    .toUpperCase();

  const callStatus = String(filters.callStatus || '')
    .trim()
    .toUpperCase();

  const stage = String(filters.stage || '')
    .trim()
    .toUpperCase();

  const sourceModule = String(
    filters.sourceModule || '',
  )
    .trim()
    .toUpperCase();

  const hasCalled = String(filters.hasCalled || '')
    .trim()
    .toLowerCase();

  const convertedToLead = String(
    filters.convertedToLead || '',
  )
    .trim()
    .toLowerCase();

  const storageState = String(
    filters.storageState || '',
  )
    .trim()
    .toUpperCase();

    const mode =
  filters.mode === 'reassignment'
    ? 'reassignment'
    : 'history';

  /*
   * Latest work date for the contact:
   *
   * 1. Latest contact-call-history activity
   * 2. Contact updatedAt
   * 3. Contact createdAt
   */
  const latestActivityExpression = `
    COALESCE(
      (
        SELECT COALESCE(
          history."updatedAt",
          history."createdAt"
        )
        FROM contact_call_history history
        WHERE history."contactId" = contact.id
        ORDER BY
          COALESCE(
            history."updatedAt",
            history."createdAt"
          ) DESC
        LIMIT 1
      ),
      contact."updatedAt",
      contact."createdAt"
    )
  `;

  const latestCallStatusExpression = `
    (
      SELECT UPPER(
        COALESCE(history."callStatus", '')
      )
      FROM contact_call_history history
      WHERE history."contactId" = contact.id
      ORDER BY
        COALESCE(
          history."updatedAt",
          history."createdAt"
        ) DESC
      LIMIT 1
    )
  `;

  const latestCallNotesExpression = `
    (
      SELECT COALESCE(history.notes, '')
      FROM contact_call_history history
      WHERE history."contactId" = contact.id
      ORDER BY
        COALESCE(
          history."updatedAt",
          history."createdAt"
        ) DESC
      LIMIT 1
    )
  `;

  const latestCalledByNameExpression = `
    (
      SELECT COALESCE(
        history."calledByName",
        ''
      )
      FROM contact_call_history history
      WHERE history."contactId" = contact.id
      ORDER BY
        COALESCE(
          history."updatedAt",
          history."createdAt"
        ) DESC
      LIMIT 1
    )
  `;

  const latestCalledByExpression = `
    (
      SELECT history."calledBy"
      FROM contact_call_history history
      WHERE history."contactId" = contact.id
      ORDER BY
        COALESCE(
          history."updatedAt",
          history."createdAt"
        ) DESC
      LIMIT 1
    )
  `;

  const qb = this.contactRepository
    .createQueryBuilder('contact')
    .addSelect(
      latestActivityExpression,
      'latestActivityAt',
    )
    .addSelect(
      latestCallStatusExpression,
      'latestCallStatus',
    )
    .addSelect(
      latestCallNotesExpression,
      'latestCallNotes',
    )
    .addSelect(
      latestCalledByNameExpression,
      'latestCalledByName',
    )
    .addSelect(
      latestCalledByExpression,
      'latestCalledBy',
    )
    .where('1 = 1');

if (mode === 'history') {
  qb.andWhere(
    `(
      ${latestActivityExpression} BETWEEN :fromDate AND :toDate
      OR (
        contact."hasCalled" = true
        AND contact."isInStorage" = false
        AND contact."stage" = 'TELECALLING'
        AND contact."reassignedForCallingAt" IS NOT NULL
        AND contact."reassignedCallingCompletedAt" IS NULL
      )
    )`,
    {
      fromDate,
      toDate,
    },
  );
}

  /*
   * A telecaller can never request another telecaller's contacts.
   */
  if (isTelecaller) {
    qb.andWhere(
      'contact.assignedTo = :visibleTelecallerId',
      {
        visibleTelecallerId: currentUserId,
      },
    );
  } else if (Number(filters.telecallerId) > 0) {
    qb.andWhere(
      'contact.assignedTo = :visibleTelecallerId',
      {
        visibleTelecallerId: Number(
          filters.telecallerId,
        ),
      },
    );
  }

  if (name) {
    qb.andWhere(
      `LOWER(COALESCE(contact.name, '')) LIKE :name`,
      {
        name: `%${name}%`,
      },
    );
  }

  if (phone) {
    qb.andWhere(
      `LOWER(COALESCE(contact.phone, '')) LIKE :phone`,
      {
        phone: `%${phone}%`,
      },
    );
  }

  if (city) {
    qb.andWhere(
      `LOWER(COALESCE(contact.city, '')) LIKE :city`,
      {
        city: `%${city}%`,
      },
    );
  }

  if (zone) {
    qb.andWhere(
      `LOWER(COALESCE(contact.zone, '')) LIKE :zone`,
      {
        zone: `%${zone}%`,
      },
    );
  }

  if (contactStatus) {
    qb.andWhere(
      `UPPER(COALESCE(contact.status, '')) = :contactStatus`,
      {
        contactStatus,
      },
    );
  }

  if (callStatus) {
    qb.andWhere(
      `${latestCallStatusExpression} = :callStatus`,
      {
        callStatus,
      },
    );
  }

  if (stage) {
    qb.andWhere(
      `UPPER(
        COALESCE(contact.stage, 'TELECALLING')
      ) = :stage`,
      {
        stage,
      },
    );
  }

  if (sourceModule) {
    qb.andWhere(
      `UPPER(
        COALESCE(contact.sourceModule, '')
      ) = :sourceModule`,
      {
        sourceModule,
      },
    );
  }

  if (hasCalled === 'true') {
    qb.andWhere('contact.hasCalled = true');
  }

  if (hasCalled === 'false') {
    qb.andWhere('contact.hasCalled = false');
  }

  if (convertedToLead === 'true') {
    qb.andWhere('contact.convertedToLead = true');
  }

  if (convertedToLead === 'false') {
    qb.andWhere('contact.convertedToLead = false');
  }

  if (storageState === 'ACTIVE') {
    qb.andWhere('contact.isInStorage = false');
  }

  if (storageState === 'STORAGE') {
    qb.andWhere('contact.isInStorage = true');
  }

  const total = await qb.getCount();

  const result = await qb
    .orderBy(latestActivityExpression, 'DESC')
    .addOrderBy('contact.id', 'DESC')
    .skip(skip)
    .take(limit)
    .getRawAndEntities();

  const data = result.entities.map(
    (contact, index) => {
      const raw = result.raw[index] || {};

      return {
        ...contact,

        latestActivityAt:
          raw.latestActivityAt || null,

        latestCallStatus:
          raw.latestCallStatus || '',

        latestCallNotes:
          raw.latestCallNotes || '',

        latestCalledBy:
          raw.latestCalledBy
            ? Number(raw.latestCalledBy)
            : null,

        latestCalledByName:
          raw.latestCalledByName || '',
      };
    },
  );

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(total / limit) || 1,

    filters: {
      fromDate:
        fromDate.toISOString(),

      toDate:
        toDate.toISOString(),

      maximumDays: 180,

      selectedTelecallerId: isTelecaller
        ? currentUserId
        : Number(filters.telecallerId) || null,
    },
  };
}
}

