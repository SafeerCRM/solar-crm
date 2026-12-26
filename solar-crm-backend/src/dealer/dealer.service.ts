import { ComplaintResolutionFeedbackService } from '../whatsapp/complaint-resolution-feedback.service';
import { ComplaintFeedbackType } from '../whatsapp/complaint-resolution-feedback.entity';
import {
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as jwt from 'jsonwebtoken';
import { getDealerJwtSecret } from './dealer-jwt.config';

import { Dealer } from './dealer.entity';
import { ProjectDealerOrder } from '../project/project-dealer-order.entity';
import { ProjectDealerPayment } from '../project/project-dealer-payment.entity';
import { ProjectDealerNotification } from '../project/project-dealer-notification.entity';
import { ProjectDealerMonthlyRequirement } from '../project/project-dealer-monthly-requirement.entity';
import { ProjectMaterialMaster } from '../project/project-material-master.entity';
import { ProjectStockItem } from '../project/project-stock-item.entity';
import { DealerCompanyBankDetail } from './dealer-company-bank-detail.entity';
import { User } from '../users/user.entity';
import {
  ProjectDealerOrderStatus,
  ProjectDealerPaymentType,
  ProjectDealerDeliveryMode,
} from '../project/project-dealer-order.entity';
import { ProjectDealerOrderItem } from '../project/project-dealer-order-item.entity';
import { BadRequestException } from '@nestjs/common';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { DealerComplaint } from './dealer-complaint.entity';
import { ProjectDealerComment } from '../project/project-dealer-comment.entity';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  ProjectProformaInvoice,
  ProjectProformaInvoiceStatus,
} from '../project/project-proforma-invoice.entity';
import { ProjectProformaInvoiceItem } from '../project/project-proforma-invoice-item.entity';
import {
  ProjectFinalInvoice,
  ProjectFinalInvoiceStatus,
} from '../project/project-final-invoice.entity';
import { ProjectFinalInvoiceItem } from '../project/project-final-invoice-item.entity';
import { ProjectService } from '../project/project.service';
import {
  ProjectLedgerEntryType,
  ProjectLedgerSourceType,
} from '../project/project-party-ledger.entity';
import { StaffMember } from '../staff/staff-member.entity';
import { DealerPortalCompanySetting } from './dealer-portal-company-setting.entity';
import { DealerDeliverySetting } from './dealer-delivery-setting.entity';
import { DealerKit } from './dealer-kit.entity';
import { DealerKitItem } from './dealer-kit-item.entity';
import {
  PortalDocumentType,
  PortalPolicy,
  PortalPolicyLanguage,
  PortalPolicyType,
} from './portal-policy.entity';

import {
  ProjectVendorCompany,
} from '../project/project-vendor-company.entity';

import { FinancialBankAccount } from '../project/financial-bank-account.entity';

import type { EntityManager } from 'typeorm';

import {
  ProjectInsurancePlan,
} from '../project/project-insurance-plan.entity';

import {
  ProjectInsurancePaymentStatus,
  ProjectInsuranceRequest,
  ProjectInsuranceRequestSource,
  ProjectInsuranceRequestStatus,
  ProjectInsuranceRequestType,
} from '../project/project-insurance-request.entity';

import {
  ProjectInsuranceRequestDocument,
  ProjectInsuranceRequestDocumentType,
} from '../project/project-insurance-request-document.entity';

import {
  ProjectInsurance,
  ProjectInsuranceSource,
} from '../project/project-insurance.entity';

import {
  ProjectInsuranceDocument,
} from '../project/project-insurance-document.entity';

import {
  DealerAnnouncement,
  DealerAnnouncementAudienceType,
  DealerAnnouncementPublishType,
} from './dealer-announcement.entity';

import {
  PortalDeviceToken,
  PortalDeviceType,
  PortalDevicePlatform,
} from '../customer-portal/portal-device-token.entity';
import { PushNotificationService } from '../push-notification/push-notification.service';
import { IciciPaymentService } from '../payment/icici-payment.service';
import {
  IciciMerchantAccount,
  IciciPaymentPurpose,
} from '../payment/icici-payment-transaction.entity';


@Injectable()
export class DealerService {
  constructor(
    private readonly complaintFeedbackService: ComplaintResolutionFeedbackService,

    @InjectRepository(Dealer)
    private readonly dealerRepository: Repository<Dealer>,

        @InjectRepository(DealerCompanyBankDetail)
    private readonly bankDetailRepository: Repository<DealerCompanyBankDetail>,

        @InjectRepository(DealerComplaint)
    private readonly dealerComplaintRepository: Repository<DealerComplaint>,

        @InjectRepository(User)
    private readonly userRepository: Repository<User>,

        @InjectRepository(ProjectMaterialMaster)
    private readonly materialRepository: Repository<ProjectMaterialMaster>,

    @InjectRepository(ProjectStockItem)
    private readonly stockRepository: Repository<ProjectStockItem>,

    @InjectRepository(ProjectDealerOrder)
    private readonly dealerOrderRepository: Repository<ProjectDealerOrder>,

        @InjectRepository(ProjectDealerOrderItem)
    private readonly dealerOrderItemRepository: Repository<ProjectDealerOrderItem>,

    @InjectRepository(ProjectDealerPayment)
    private readonly dealerPaymentRepository: Repository<ProjectDealerPayment>,

        @InjectRepository(ProjectDealerComment)
    private readonly dealerCommentRepository: Repository<ProjectDealerComment>,

    @InjectRepository(ProjectDealerNotification)
    private readonly dealerNotificationRepository: Repository<ProjectDealerNotification>,

    @InjectRepository(ProjectDealerMonthlyRequirement)
    private readonly dealerMonthlyRequirementRepository: Repository<ProjectDealerMonthlyRequirement>,

        @InjectRepository(ProjectProformaInvoice)
    private readonly proformaInvoiceRepository: Repository<ProjectProformaInvoice>,

    @InjectRepository(ProjectProformaInvoiceItem)
    private readonly proformaInvoiceItemRepository: Repository<ProjectProformaInvoiceItem>,

        @InjectRepository(ProjectFinalInvoice)
    private readonly finalInvoiceRepository: Repository<ProjectFinalInvoice>,

    @InjectRepository(ProjectFinalInvoiceItem)
    private readonly finalInvoiceItemRepository: Repository<ProjectFinalInvoiceItem>,

    @InjectRepository(
  ProjectVendorCompany,
)
private readonly projectVendorCompanyRepository:
  Repository<ProjectVendorCompany>,

    @InjectRepository(StaffMember)
private readonly staffMemberRepository: Repository<StaffMember>,

@InjectRepository(DealerPortalCompanySetting)
private readonly portalCompanySettingRepository: Repository<DealerPortalCompanySetting>,

@InjectRepository(DealerKit)
private readonly dealerKitRepository: Repository<DealerKit>,

@InjectRepository(DealerKitItem)
private readonly dealerKitItemRepository: Repository<DealerKitItem>,

@InjectRepository(DealerDeliverySetting)
private readonly deliverySettingRepository: Repository<DealerDeliverySetting>,

@InjectRepository(PortalPolicy)
private readonly portalPolicyRepository: Repository<PortalPolicy>,

@InjectRepository(ProjectInsurancePlan)
private readonly projectInsurancePlanRepository:
  Repository<ProjectInsurancePlan>,

@InjectRepository(ProjectInsuranceRequest)
private readonly projectInsuranceRequestRepository:
  Repository<ProjectInsuranceRequest>,

@InjectRepository(ProjectInsuranceRequestDocument)
private readonly projectInsuranceRequestDocumentRepository:
  Repository<ProjectInsuranceRequestDocument>,

  @InjectRepository(ProjectInsurance)
private readonly projectInsuranceRepository:
  Repository<ProjectInsurance>,

  @InjectRepository(ProjectInsuranceDocument)
private readonly projectInsuranceDocumentRepository:
  Repository<ProjectInsuranceDocument>,

  @InjectRepository(DealerAnnouncement)
private readonly dealerAnnouncementRepository: Repository<DealerAnnouncement>,

@InjectRepository(PortalDeviceToken)
private readonly portalDeviceTokenRepository: Repository<PortalDeviceToken>,

   private readonly projectService: ProjectService,
private readonly pushNotificationService: PushNotificationService,
private readonly iciciPaymentService: IciciPaymentService,
  ) {}

  private async getAdityaTradingBillingEntity() {
  const company =
    await this
      .projectVendorCompanyRepository
      .createQueryBuilder(
        'company',
      )
      .where(
        'company.isHidden = false',
      )
      .andWhere(
        'company.isActive = true',
      )
      .andWhere(
        'company.isBillingEntity = true',
      )
      .andWhere(
        'UPPER(TRIM(company.billingEntityCode)) = :code',
        {
          code:
            'ADITYA_TRADING',
        },
      )
      .getOne();

  if (
    !company
  ) {
    throw new BadRequestException(
      'Aditya Trading billing entity is not configured',
    );
  }

  return company;
}

  healthCheck() {
    return {
      success: true,
      message: 'Dealer module is active',
    };
  }

  async listPortalPolicies(query: any) {
  const showHidden = query?.showHidden === 'true';
  const portalType =
    query?.portalType === PortalPolicyType.DEALER ||
    query?.portalType === PortalPolicyType.STAFF
      ? query.portalType
      : PortalPolicyType.CUSTOMER;

  const qb = this.portalPolicyRepository
    .createQueryBuilder('policy')
    .where('policy.portalType = :portalType', { portalType })
    .orderBy('policy.sortOrder', 'ASC')
    .addOrderBy('policy.createdAt', 'DESC');

  if (!showHidden) {
    qb.andWhere('policy.isHidden = false');
  }

  return qb.getMany();
}

async savePortalPolicy(body: any, user: any) {
  const title = String(body?.title || '').trim();

  if (!title) {
    throw new BadRequestException('Policy title is required');
  }

  let policy: PortalPolicy | null = null;

  if (body?.id) {
    policy = await this.portalPolicyRepository.findOne({
      where: { id: Number(body.id) },
    });
  }

  if (!policy) {
    policy = this.portalPolicyRepository.create();
  }

  policy.portalType =
    body?.portalType === PortalPolicyType.DEALER ||
    body?.portalType === PortalPolicyType.STAFF
      ? body.portalType
      : PortalPolicyType.CUSTOMER;

  policy.title = title;

  policy.language =
    body?.language === PortalPolicyLanguage.ENGLISH
      ? PortalPolicyLanguage.ENGLISH
      : PortalPolicyLanguage.HINDI;

      policy.documentType =
  body?.documentType === PortalDocumentType.WARRANTY ||
  body?.documentType === PortalDocumentType.MANUAL ||
  body?.documentType === PortalDocumentType.GUIDE ||
  body?.documentType === PortalDocumentType.AGREEMENT ||
  body?.documentType === PortalDocumentType.OTHER
    ? body.documentType
    : PortalDocumentType.POLICY;

  policy.content = body?.content || '';
  policy.pdfUrl = body?.pdfUrl || '';
  policy.visibleToCustomer = body?.visibleToCustomer !== false;
  policy.isActive = body?.isActive !== false;
  policy.sortOrder = Number(body?.sortOrder || 0);

  return this.portalPolicyRepository.save(policy);
}

async hidePortalPolicy(id: number, body: any, user: any) {
  const policy = await this.portalPolicyRepository.findOne({
    where: { id },
  });

  if (!policy) {
    throw new NotFoundException('Policy not found');
  }

  policy.isHidden = true;
  policy.hiddenReason = body?.reason || body?.hiddenReason || '';
  policy.hiddenAt = new Date();
  policy.hiddenBy = user?.id || user?.userId || null;
  policy.hiddenByName = user?.name || user?.email || '';

  return this.portalPolicyRepository.save(policy);
}

async restorePortalPolicy(id: number) {
  const policy = await this.portalPolicyRepository.findOne({
    where: { id },
  });

  if (!policy) {
    throw new NotFoundException('Policy not found');
  }

  policy.isHidden = false;
  policy.hiddenReason = '';
  (policy as any).hiddenAt = null;
  (policy as any).hiddenBy = null;
  policy.hiddenByName = '';

  return this.portalPolicyRepository.save(policy);
}

async listPortalPoliciesForCustomer() {
  return this.portalPolicyRepository.find({
    where: {
      portalType: PortalPolicyType.CUSTOMER,
      visibleToCustomer: true,
      isActive: true,
      isHidden: false,
    } as any,
    order: {
      sortOrder: 'ASC',
      createdAt: 'DESC',
    } as any,
  });
}

async listPortalPoliciesForDealer() {
  return this.portalPolicyRepository.find({
    where: {
      portalType: PortalPolicyType.DEALER,
      visibleToCustomer: true,
      isActive: true,
      isHidden: false,
    } as any,
    order: {
      sortOrder: 'ASC',
      createdAt: 'DESC',
    } as any,
  });
}

  async dealerLogin(username: string, password: string) {
    const loginUsername = String(username || '').trim();
    const loginPassword = String(password || '');

    if (!loginUsername || !loginPassword.trim()) {
      throw new UnauthorizedException('Username and password are required');
    }

    const dealers =
  await this.dealerRepository
    .createQueryBuilder('dealer')
    .where(
      'dealer.isHidden = false',
    )
    .andWhere(
      'dealer.status = :activeStatus',
      {
        activeStatus:
          'ACTIVE',
      },
    )
    .andWhere(
      `(
        LOWER(
          TRIM(
            COALESCE(
              dealer.email,
              ''
            )
          )
        ) =
        LOWER(
          TRIM(
            :loginUsername
          )
        )

        OR

        REGEXP_REPLACE(
          COALESCE(
            dealer.phone,
            ''
          ),
          '[^0-9]',
          '',
          'g'
        ) =
        REGEXP_REPLACE(
          :loginUsername,
          '[^0-9]',
          '',
          'g'
        )

        OR

        UPPER(
          TRIM(
            COALESCE(
              dealer.gstNumber,
              ''
            )
          )
        ) =
        UPPER(
          TRIM(
            :loginUsername
          )
        )
      )`,
      {
        loginUsername,
      },
    )
    .orderBy(
      'dealer.id',
      'ASC',
    )
    .getMany();

if (!dealers.length) {
  throw new UnauthorizedException(
    'Dealer portal access not found',
  );
}

if (dealers.length > 1) {
  throw new UnauthorizedException(
    'Multiple active dealer portal accounts match this login. Please contact admin.',
  );
}

const dealer =
  dealers[0];

    const expectedPassword =
      (dealer as any).portalPassword ||
      dealer.phone ||
      dealer.gstNumber ||
      String(dealer.id);

    if (loginPassword !== expectedPassword) {
      throw new UnauthorizedException('Invalid dealer password');
    }

    const access_token = jwt.sign(
  {
    sub: dealer.id,

    /*
     * Portal account identity.
     */
    dealerId:
      dealer.id,

    /*
     * Canonical Trading / business identity.
     */
    projectVendorId:
      dealer.projectVendorId || null,

    dealerName:
      dealer.dealerName,

    roleType:
      'DEALER_PORTAL',

    roles: [
      'DEALER',
    ],
  },
      getDealerJwtSecret(),
      { expiresIn: '7d' },
    );

    return {
      access_token,
      dealer: {
        id: dealer.id,
        projectVendorId:
  dealer.projectVendorId || null,
        dealerName: dealer.dealerName,
        firmName: dealer.firmName,
        phone: dealer.phone,
        email: dealer.email,
        gstNumber: dealer.gstNumber,
        branchName: dealer.branchName,
        city: dealer.city,
        creditEnabled: dealer.creditEnabled,
        creditLimit: dealer.creditLimit,
        creditDays: dealer.creditDays,
      },
    };
  }

  async updateDealerPortalPassword(
  id: number,
  body: any,
) {
  const newPassword = String(
    body?.portalPassword || '',
  );

  if (!newPassword.trim()) {
    throw new BadRequestException(
      'Password is required',
    );
  }

  if (newPassword.length < 4) {
    throw new BadRequestException(
      'Password must be at least 4 characters',
    );
  }

  const phone = String(
    body?.phone || '',
  ).trim();

  const gstNumber = String(
    body?.gstNumber || '',
  ).trim();

  const email = String(
    body?.email || '',
  ).trim();

  if (
    !phone &&
    !gstNumber &&
    !email
  ) {
    throw new BadRequestException(
      'Dealer phone, GST number or email is required',
    );
  }

  const qb =
    this.dealerRepository
      .createQueryBuilder(
        'dealer',
      )
      .where(
        'dealer.isHidden = false',
      );

  const matches: string[] = [];
  const params: any = {};

  if (phone) {
    matches.push(`
      REGEXP_REPLACE(
        COALESCE(dealer.phone, ''),
        '[^0-9]',
        '',
        'g'
      ) =
      REGEXP_REPLACE(
        :phone,
        '[^0-9]',
        '',
        'g'
      )
    `);

    params.phone =
      phone;
  }

  if (gstNumber) {
    matches.push(`
      UPPER(
        TRIM(
          COALESCE(
            dealer.gstNumber,
            ''
          )
        )
      ) =
      UPPER(
        TRIM(
          :gstNumber
        )
      )
    `);

    params.gstNumber =
      gstNumber;
  }

  if (email) {
    matches.push(`
      LOWER(
        TRIM(
          COALESCE(
            dealer.email,
            ''
          )
        )
      ) =
      LOWER(
        TRIM(
          :email
        )
      )
    `);

    params.email =
      email;
  }

  qb.andWhere(
    `(${matches.join(' OR ')})`,
    params,
  );

  const dealers =
    await qb
      .orderBy(
        'dealer.id',
        'ASC',
      )
      .getMany();

  if (!dealers.length) {
    throw new NotFoundException(
      'Matching dealer portal account not found',
    );
  }

  if (dealers.length > 1) {
    throw new BadRequestException(
      'Multiple dealer portal accounts match this dealer. Please resolve duplicate dealer records first.',
    );
  }

  const dealer =
    dealers[0];

  (dealer as any)
    .portalPassword =
    newPassword;

  return this.dealerRepository.save(
    dealer,
  );
}

async registerDealerDeviceToken(
  dealerId: number,
  body: {
    fcmToken?: string;
    platform?: string;
    deviceId?: string;
  },
) {
  const fcmToken = String(
    body?.fcmToken || '',
  ).trim();

  if (!fcmToken) {
    throw new BadRequestException(
      'FCM token is required',
    );
  }

  const platform = String(
    body?.platform || '',
  )
    .trim()
    .toUpperCase();

  if (
    platform !== 'ANDROID' &&
    platform !== 'IOS'
  ) {
    throw new BadRequestException(
      'Platform must be ANDROID or IOS',
    );
  }

  const existing =
    await this.portalDeviceTokenRepository.findOne({
      where: {
        fcmToken,
      },
    });

  if (existing) {
    existing.portalType =
      PortalDeviceType.DEALER;

    existing.portalUserId =
      dealerId;

    existing.platform =
      platform as PortalDevicePlatform;

    existing.deviceId =
      body?.deviceId
        ? String(body.deviceId)
        : null;

    existing.isActive = true;

    existing.lastRegisteredAt =
      new Date();

    return this.portalDeviceTokenRepository.save(
      existing,
    );
  }

  const token =
    this.portalDeviceTokenRepository.create({
      portalType:
        PortalDeviceType.DEALER,

      portalUserId: dealerId,

      platform:
        platform as PortalDevicePlatform,

      fcmToken,

      deviceId:
        body?.deviceId
          ? String(body.deviceId)
          : null,

      isActive: true,

      lastRegisteredAt:
        new Date(),
    });

  return this.portalDeviceTokenRepository.save(
    token,
  );
}

async getDealerDeliverySetting() {
  let setting = await this.deliverySettingRepository.findOne({
    where: { isActive: true },
    order: { id: 'ASC' } as any,
  });

  if (!setting) {
    setting = this.deliverySettingRepository.create({
      officeName: 'Main Office',
      officeAddress: '',
      baseKm: 0,
      baseCharge: 0,
      perKmCharge: 0,
      minimumCharge: 0,
      isActive: true,
    });

    setting = await this.deliverySettingRepository.save(setting);
  }

  return setting;
}

async saveDealerDeliverySetting(body: any) {
  let setting = await this.deliverySettingRepository.findOne({
    where: { isActive: true },
    order: { id: 'ASC' } as any,
  });

  if (!setting) {
    setting = this.deliverySettingRepository.create({
      isActive: true,
    });
  }

  setting.officeName = body.officeName || '';
  setting.officeAddress = body.officeAddress || '';
  setting.warehouseAddress = body.warehouseAddress || '';
setting.warehouseLatitude = Number(body.warehouseLatitude || 0);
setting.warehouseLongitude = Number(body.warehouseLongitude || 0);
setting.autoDeliveryChargeEnabled =
  body.autoDeliveryChargeEnabled !== false;
  setting.baseKm = Number(body.baseKm || 0);
  setting.baseCharge = Number(body.baseCharge || 0);
  setting.perKmCharge = Number(body.perKmCharge || 0);
  setting.minimumCharge = Number(body.minimumCharge || 0);
  setting.isActive = true;

  return this.deliverySettingRepository.save(setting);
}

calculateDealerDeliveryCharge(distanceKm: number, setting: any) {
  const distance = Math.max(Number(distanceKm || 0), 0);
  const baseKm = Math.max(Number(setting?.baseKm || 0), 0);
  const baseCharge = Math.max(Number(setting?.baseCharge || 0), 0);
  const perKmCharge = Math.max(Number(setting?.perKmCharge || 0), 0);
  const minimumCharge = Math.max(Number(setting?.minimumCharge || 0), 0);

  const extraKm = Math.max(distance - baseKm, 0);
  const calculatedCharge = baseCharge + extraKm * perKmCharge;

  return Math.max(calculatedCharge, minimumCharge);
}

async listDealerKits(query: any) {
  const showHidden = query?.showHidden === 'true';

  const where: any = {};

  if (!showHidden) {
    where.isHidden = false;
  }

  const kits = await this.dealerKitRepository.find({
    where,
    order: {
      createdAt: 'DESC',
    } as any,
  });

  if (!kits.length) {
    return [];
  }

  const kitIds = kits.map((kit) => kit.id);

  const items = await this.dealerKitItemRepository
    .createQueryBuilder('item')
    .where('item.kitId IN (:...kitIds)', {
      kitIds,
    })
    .orderBy('item.kitId', 'ASC')
    .addOrderBy('item.sortOrder', 'ASC')
    .addOrderBy('item.id', 'ASC')
    .getMany();

  const itemsByKitId = new Map<number, DealerKitItem[]>();

  for (const item of items) {
    const existingItems =
      itemsByKitId.get(item.kitId) || [];

    existingItems.push(item);
    itemsByKitId.set(item.kitId, existingItems);
  }

  return kits.map((kit) => ({
    ...kit,
    items: itemsByKitId.get(kit.id) || [],
  }));
}

async listDealerKitsForPortal() {
  const kits = await this.dealerKitRepository.find({
    where: {
      isHidden: false,
      isAvailable: true,
    } as any,
    order: {
      createdAt: 'DESC',
    } as any,
  });

  if (!kits.length) {
    return [];
  }

  const kitIds = kits.map((kit) => kit.id);

  const items = await this.dealerKitItemRepository
    .createQueryBuilder('item')
    .where('item.kitId IN (:...kitIds)', {
      kitIds,
    })
    .orderBy('item.kitId', 'ASC')
    .addOrderBy('item.sortOrder', 'ASC')
    .addOrderBy('item.id', 'ASC')
    .getMany();

  const itemsByKitId = new Map<number, DealerKitItem[]>();

  for (const item of items) {
    const existingItems =
      itemsByKitId.get(item.kitId) || [];

    existingItems.push(item);
    itemsByKitId.set(item.kitId, existingItems);
  }

  return kits.map((kit) => ({
    ...kit,
    items: itemsByKitId.get(kit.id) || [],
  }));
}

async uploadDealerKitImage(
  file: any,
) {
  if (!file) {
    throw new BadRequestException(
      'Kit image is required',
    );
  }

  const mimeType = String(
    file.mimetype || '',
  )
    .trim()
    .toLowerCase();

  const allowedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ];

  if (
    !allowedTypes.includes(
      mimeType,
    )
  ) {
    throw new BadRequestException(
      'Only JPG, JPEG, PNG and WEBP kit images are allowed',
    );
  }

  const maxSize =
    5 * 1024 * 1024;

  if (
    Number(file.size || 0) >
    maxSize
  ) {
    throw new BadRequestException(
      'Kit image must be less than 5 MB after compression',
    );
  }

  const supabaseUrl =
    process.env.SUPABASE_URL;

  const serviceKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env
      .SUPABASE_PROJECT_DOCUMENTS_BUCKET ||
    'project-documents';

  if (
    !supabaseUrl ||
    !serviceKey
  ) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase =
    createClient(
      supabaseUrl,
      serviceKey,
    );

  const originalName =
    String(
      file.originalname ||
        'kit-image',
    );

  const extension =
    originalName.includes('.')
      ? originalName
          .split('.')
          .pop()
          ?.toLowerCase()
      : mimeType.split('/')[1] ||
        'jpg';

  const safeExtension =
    String(
      extension || 'jpg',
    ).replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

  const filePath =
    `dealer-kit-images/${Date.now()}-${randomUUID()}.${safeExtension}`;

  const uploadResult =
    await supabase.storage
      .from(bucket)
      .upload(
        filePath,
        file.buffer,
        {
          contentType:
            mimeType,
          upsert: false,
        },
      );

  if (uploadResult.error) {
    throw new BadRequestException(
      uploadResult.error
        .message,
    );
  }

  const publicUrlResult =
    supabase.storage
      .from(bucket)
      .getPublicUrl(
        filePath,
      );

  return {
    message:
      'Kit image uploaded successfully',

    imageUrl:
      publicUrlResult.data
        .publicUrl,

    filePath,
  };
}

async saveDealerKit(body: any, user: any) {
  if (!String(body?.kitName || '').trim()) {
    throw new BadRequestException('Kit name is required');
  }

  let kit: any = null;

  if (body?.id) {
    kit = await this.dealerKitRepository.findOne({
      where: { id: Number(body.id) },
    });
  }

  if (!kit) {
    kit = this.dealerKitRepository.create({
      createdBy: user?.id || user?.userId || null,
      createdByName: user?.name || user?.email || '',
    });
  }

  kit.kitName = String(body.kitName || '').trim();
kit.shortDescription = String(
  body.shortDescription || '',
).trim();

kit.displayBrand = String(
  body.displayBrand || '',
).trim();

kit.displayCapacity = String(
  body.displayCapacity || '',
).trim();

/*
 * Structured dealer-portal filters.
 * These fields are separate from displayBrand
 * so filtering never depends on marketing text.
 */
kit.panelBrand = String(
  body.panelBrand || '',
).trim();

kit.inverterBrand = String(
  body.inverterBrand || '',
).trim();

kit.batteryBrand = String(
  body.batteryBrand || '',
).trim();

kit.imageUrl = String(
  body.imageUrl || '',
).trim();

kit.sellingPrice = Number(
  body.sellingPrice || 0,
);
  kit.gstPercent = Number(body.gstPercent || 0);
  kit.gstMode =
  body.gstMode === 'INCLUDING' ? 'INCLUDING' : 'EXCLUDING';
  kit.isAvailable = body.isAvailable !== false;

  const savedKit = await this.dealerKitRepository.save(kit);

  await this.dealerKitItemRepository.delete({
    kitId: savedKit.id,
  });

  const items = Array.isArray(body.items) ? body.items : [];

  for (let index = 0; index < items.length; index += 1) {
    const item = items[index];

    if (
      !String(item?.material || '').trim() &&
      !String(item?.brandSizeType || '').trim() &&
      !String(item?.quantity || '').trim()
    ) {
      continue;
    }

    await this.dealerKitItemRepository.save(
      this.dealerKitItemRepository.create({
        kitId: savedKit.id,
        material: item.material || '',
        brandSizeType: item.brandSizeType || '',
        quantity: item.quantity || '',
        sortOrder: index,
      }),
    );
  }

  return this.getDealerKitById(savedKit.id);
}

async getDealerKitById(id: number) {
  const kit = await this.dealerKitRepository.findOne({
    where: { id },
  });

  if (!kit) {
    throw new NotFoundException('Dealer kit not found');
  }

  const items = await this.dealerKitItemRepository.find({
    where: { kitId: kit.id },
    order: { sortOrder: 'ASC', id: 'ASC' } as any,
  });

  return {
    ...kit,
    items,
  };
}

async hideDealerKit(id: number, body: any, user: any) {
  const kit = await this.dealerKitRepository.findOne({
    where: { id },
  });

  if (!kit) {
    throw new NotFoundException('Dealer kit not found');
  }

  kit.isHidden = true;
  kit.hiddenReason = body?.reason || '';
  kit.hiddenAt = new Date();
  kit.hiddenBy = user?.id || user?.userId || null;
  kit.hiddenByName = user?.name || user?.email || '';

  return this.dealerKitRepository.save(kit);
}

async restoreDealerKit(id: number) {
  const kit = await this.dealerKitRepository.findOne({
    where: { id },
  });

  if (!kit) {
    throw new NotFoundException('Dealer kit not found');
  }

  kit.isHidden = false;
  kit.hiddenReason = '';
  (kit as any).hiddenAt = null;
(kit as any).hiddenBy = null;
  kit.hiddenByName = '';

  return this.dealerKitRepository.save(kit);
}

async toggleDealerKitAvailability(id: number, body: any) {
  const kit = await this.dealerKitRepository.findOne({
    where: { id },
  });

  if (!kit) {
    throw new NotFoundException('Dealer kit not found');
  }

  kit.isAvailable = body?.isAvailable === true;

  return this.dealerKitRepository.save(kit);
}

private async getDealerIdentity(
  dealerId: number,
) {
  const dealer =
    await this.dealerRepository.findOne({
      where: {
        id: dealerId,
        isHidden: false,
      },
    });

  if (!dealer) {
    throw new NotFoundException(
      'Dealer not found',
    );
  }

  const portalDealerId =
    Number(
      dealer.id,
    );

  const projectVendorId =
    Number(
      dealer.projectVendorId ||
        0,
    );

  /*
   * SECURITY / IDENTITY RULE
   *
   * If the portal Dealer is linked to a
   * ProjectVendor, business records must
   * use ONLY the canonical ProjectVendor.id.
   *
   * Never blindly search both:
   *
   *   Dealer.id
   *   ProjectVendor.id
   *
   * because the two numeric namespaces
   * can collide with unrelated dealers.
   *
   * Unmapped legacy portal dealers can
   * temporarily continue using Dealer.id.
   */
  const businessDealerIds =
    projectVendorId > 0
      ? [
          projectVendorId,
        ]
      : [
          portalDealerId,
        ];

  return {
    dealer,

    portalDealerId,

    projectVendorId:
      projectVendorId ||
      null,

    businessDealerIds,
  };
}

private async resolvePortalDealerFromBusinessDealerId(
  businessDealerId: number,
) {
  const resolvedId =
    Number(
      businessDealerId || 0,
    );

  if (!resolvedId) {
    return null;
  }

  return this.dealerRepository
    .createQueryBuilder('dealer')
    .where(
      'dealer.isHidden = false',
    )
    .andWhere(
      `(
        dealer.projectVendorId = :projectVendorId
        OR dealer.id = :legacyDealerId
      )`,
      {
        projectVendorId:
          resolvedId,

        legacyDealerId:
          resolvedId,
      },
    )
    .orderBy(
      `
      CASE
        WHEN dealer.projectVendorId = :preferredProjectVendorId
        THEN 0
        ELSE 1
      END
      `,
      'ASC',
    )
    .setParameter(
      'preferredProjectVendorId',
      resolvedId,
    )
    .addOrderBy(
      'dealer.id',
      'ASC',
    )
    .getOne();
}

  async getDealerDashboard(
  dealerId: number,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

  const recentOrders =
    await this.dealerOrderRepository
      .createQueryBuilder('order')
      .where(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .orderBy(
        'order.createdAt',
        'DESC',
      )
      .take(10)
      .getMany();

      const orderSummary =
  await this.dealerOrderRepository
    .createQueryBuilder('order')
    .select(
      'COUNT(order.id)',
      'totalOrders',
    )
    .addSelect(
      'COALESCE(SUM(order.totalAmount), 0)',
      'totalOrderValue',
    )
    .addSelect(
      'COALESCE(SUM(order.pendingAmount), 0)',
      'pendingAmount',
    )
    .where(
      'order.dealerId IN (:...dealerIds)',
      {
        dealerIds:
          identity.businessDealerIds,
      },
    )
    .andWhere(
      'order.isHidden = false',
    )
    .getRawOne();

  /*
   * Payments can historically use either
   * dealer ID namespace.
   */
  const recentPayments =
    await this.dealerPaymentRepository
      .createQueryBuilder('payment')
      .where(
        'payment.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .orderBy(
        'payment.createdAt',
        'DESC',
      )
      .take(10)
      .getMany();

  /*
   * Notifications are portal-account data.
   * Keep Dealer.id here.
   */
  const notifications =
    await this.dealerNotificationRepository.find({
      where: {
        dealerId:
          identity.portalDealerId,
      },
      order: {
        createdAt:
          'DESC',
      },
      take: 10,
    });

  const monthlyRequirements =
    await this
      .dealerMonthlyRequirementRepository
      .createQueryBuilder(
        'requirement',
      )
      .where(
        'requirement.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'requirement.isHidden = false',
      )
      .orderBy(
        'requirement.createdAt',
        'DESC',
      )
      .take(10)
      .getMany();

  const totalOrders =
  Number(
    orderSummary?.totalOrders ||
      0,
  );

const totalOrderValue =
  Number(
    orderSummary?.totalOrderValue ||
      0,
  );

const pendingAmount =
  Number(
    orderSummary?.pendingAmount ||
      0,
  );

  return {
    dealer,
    recentOrders,
    recentPayments,
    notifications,
    monthlyRequirements,
    totalOrders,
    totalOrderValue,
    pendingAmount,

    unreadNotifications:
      notifications.filter(
        (item) =>
          item.status ===
          'UNREAD',
      ).length,
  };
}

    async getDealerStock() {
    const stockItems = await this.stockRepository.find({
  where: {
    isHidden: false,
    dealerVisible: true,
  },
  order: {
    materialName: 'ASC',
    branchName: 'ASC',
  },
});

    const materialIds = stockItems.map((item) => item.materialId);

    const materials = materialIds.length
      ? await this.materialRepository
          .createQueryBuilder('material')
          .where('material.id IN (:...materialIds)', { materialIds })
          .andWhere('material.isActive = true')
          .getMany()
      : [];

    const materialMap = new Map(
      materials.map((material) => [material.id, material]),
    );

    return stockItems
      .map((stock) => {
        const material = materialMap.get(stock.materialId);

        if (!material) return null;

        const sellingRateWithoutGst = Number(
          material.sellingRate || material.rate || 0,
        );
        const gstPercent = Number(material.gstPercent || 0);
        const sellingRateWithGst =
          sellingRateWithoutGst +
          (sellingRateWithoutGst * gstPercent) / 100;

          const actualAvailableQuantity =
  Math.max(
    Number(
      stock.currentQuantity || 0,
    ) -
      Number(
        stock.reservedQuantity || 0,
      ),
    0,
  );

const configuredDealerQuantity =
  (stock as any)
    .dealerDisplayQuantity;

const dealerAvailableQuantity =
  configuredDealerQuantity === null ||
  configuredDealerQuantity ===
    undefined
    ? actualAvailableQuantity
    : Math.max(
        Number(
          configuredDealerQuantity ||
            0,
        ),
        0,
      );

        return {
  materialId: material.id,
  materialName: material.name,

  /*
   * Existing technical category is preserved.
   */
  category: material.category,

  /*
   * New clean grouping used only by the
   * dealer stock and order interfaces.
   */
  dealerCategory:
    String(
      (material as any).dealerCategory || '',
    )
      .trim()
      .toUpperCase(),

  /*
 * Legacy panel dealer rate.
 * Preserved for backward compatibility.
 */
ratePerWatt: Number(
  (material as any).ratePerWatt || 0,
),

/*
 * Generic dealer rate.
 *
 * New materials use dealerUnitRate.
 * Existing panels can continue falling back
 * to ratePerWatt until their data is migrated.
 */
dealerUnitRate: Number(
  (material as any).dealerUnitRate ||
    (material as any).ratePerWatt ||
    0,
),

/*
 * Unit against which dealerUnitRate applies.
 * Examples: WATT, KGS, MTR, PCS, NOS.
 */
dealerRateUnit: String(
  material.unit ||
    (
      String(
        (material as any).dealerCategory || '',
      )
        .trim()
        .toUpperCase() === 'PANELS'
        ? 'WATT'
        : 'UNIT'
    ),
).trim(),

brand: material.brand,

imageUrl:
  String(
    (material as any).imageUrl || '',
  ).trim(),

warranty:
  String(
    (material as any).warranty || '',
  ).trim(),

unit: material.unit,
hsnCode: material.hsnCode,
          branchId: stock.branchId,
branchName: stock.branchName,

availableQuantity:
  dealerAvailableQuantity,

actualAvailableQuantity,

sellingRateWithoutGst,
gstPercent,
sellingRateWithGst,
        };
      })
      .filter(Boolean);
  }

    async generateDealerProformaInvoice(orderId: number, user: any) {
    const order = await this.dealerOrderRepository.findOne({
      where: { id: orderId, isHidden: false },
    });

    if (!order) {
      throw new NotFoundException('Dealer order not found');
    }

    const orderItems = await this.dealerOrderItemRepository.find({
      where: { dealerOrderId: order.id },
      order: { createdAt: 'ASC' },
    });

    if (!orderItems.length) {
      throw new BadRequestException('Dealer order has no items');
    }

    const tradingCompany =
  await this
    .getAdityaTradingBillingEntity();

    const invoice = new ProjectProformaInvoice();

    invoice.projectId = 0;
    invoice.invoiceType = 'DEALER';
    invoice.sellerCompanyId =
  Number(
    tradingCompany.id,
  );

invoice.sellerCompanyCode =
  String(
    tradingCompany
      .billingEntityCode ||
      '',
  );

invoice.sellerCompanyName =
  String(
    tradingCompany
      .companyName ||
      '',
  );

invoice.sellerLegalName =
  String(
    tradingCompany
      .legalName ||
      tradingCompany
        .companyName ||
      '',
  );

invoice.sellerGstNumber =
  String(
    tradingCompany
      .gstNumber ||
      '',
  );

invoice.sellerAddress =
  String(
    tradingCompany
      .address ||
      '',
  );

invoice.sellerCity =
  String(
    tradingCompany
      .city ||
      '',
  );

invoice.sellerState =
  String(
    tradingCompany
      .state ||
      '',
  );

invoice.sellerStateCode =
  String(
    tradingCompany
      .stateCode ||
      '',
  );

invoice.sellerPinCode =
  String(
    tradingCompany
      .pinCode ||
      '',
  );

invoice.sellerPhone =
  String(
    tradingCompany
      .phone ||
      '',
  );

invoice.sellerEmail =
  String(
    tradingCompany
      .email ||
      '',
  );

invoice.sellerLogoUrl =
  String(
    tradingCompany
      .logoUrl ||
      '',
  );
    invoice.dealerId = order.dealerId;
    invoice.dealerName = order.dealerName;
    invoice.dealerPhone = order.dealerPhone;
    invoice.dealerGstNumber = order.dealerGstNumber;
    invoice.dealerAddress = order.dealerAddress;
    invoice.invoiceNumber = `DPI-${order.id}`;
    invoice.status = ProjectProformaInvoiceStatus.SENT;
    invoice.subtotalAmount = Number(order.subtotalAmount || 0);
    invoice.discountAmount = Number(order.discountAmount || 0);
    invoice.gstAmount = Number(order.gstAmount || 0);
    invoice.totalAmount = Number(order.totalAmount || 0);
    invoice.invoiceDate = new Date();
    invoice.validUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    invoice.remarks = order.remarks || '';
    invoice.createdBy = user?.id || null;
    invoice.createdByName = user?.name || user?.email || 'Dealer Portal';
    invoice.createdByRole = Array.isArray(user?.roles)
      ? user.roles.join(', ')
      : 'DEALER';

    const savedInvoice = await this.proformaInvoiceRepository.save(invoice);

    for (const item of orderItems) {
      const invoiceItem = this.proformaInvoiceItemRepository.create({
        proformaInvoiceId: savedInvoice.id,
        materialId: item.materialId || 0,
        itemName: item.materialName,
        category: item.category,
        brand: item.brand,
        unit: item.unit,
        hsnCode: item.hsnCode,
        quantity: Number(item.quantity || 0),
        sellingRate: Number(item.sellingRate || 0),
        gstPercent: Number(item.gstPercent || 0),
        discountAmount: Number(item.discountAmount || 0),
        subtotalAmount: Number(item.subtotalAmount || 0),
        gstAmount: Number(item.gstAmount || 0),
        totalAmount: Number(item.totalAmount || 0),
        remarks: item.remarks || '',
      } as any);

      await this.proformaInvoiceItemRepository.save(invoiceItem);
    }

    order.status = ProjectDealerOrderStatus.SUBMITTED;
    await this.dealerOrderRepository.save(order);

    const portalDealer =
  await this.resolvePortalDealerFromBusinessDealerId(
    Number(
      order.dealerId,
    ),
  );

if (portalDealer) {
  const notification =
    this.dealerNotificationRepository
      .create({
        dealerId:
          portalDealer.id,

        dealerName:
          portalDealer.dealerName,

        title:
          'Proforma Invoice Generated',

        message:
          `Proforma Invoice ${savedInvoice.invoiceNumber} generated for order ${order.orderNumber}.`,

        notificationType:
          'DEALER_PI_GENERATED',

        createdBy:
          user?.id ||
          user?.userId ||
          null,

        createdByName:
          user?.name ||
          user?.email ||
          '',
      });

  await this
    .dealerNotificationRepository
    .save(
      notification,
    );
}

        await this.projectService.sendDealerInvoiceWhatsapp(
      Number(order.id),
      Number(savedInvoice.id),
      'PI',
    );

    return {
      invoice: savedInvoice,
      message: 'Dealer Proforma Invoice generated successfully',
    };
  }

    async getBankDetails() {
  const bankDetails = await this.bankDetailRepository.find({
  where: {
    isActive: true,
    isHidden: false,
    visibleToDealer: true,
  } as any,
  order: { createdAt: 'DESC' } as any,
});

  const setting = await this.getPortalCompanySetting();

  return {
    companyName: setting.companyName || '',
    email: setting.email || '',
    phone1: setting.phone1 || '',
    phone2: setting.phone2 || '',
    gstin: setting.gstin || '',
    website: setting.website || '',
    logoUrl: setting.logoUrl || '',
    bankDetails,
  };
}

  async getPortalCompanySetting() {
  let setting = await this.portalCompanySettingRepository.findOne({
    where: {},
    order: { id: 'ASC' } as any,
  });

  if (!setting) {
    setting = this.portalCompanySettingRepository.create({
      companyName: '',
      email: '',
      phone1: '',
      phone2: '',
      gstin: '',
      website: '',
      logoUrl: '',
    });

    setting = await this.portalCompanySettingRepository.save(setting);
  }

  return setting;
}

async savePortalCompanySetting(body: any) {
  let setting = await this.portalCompanySettingRepository.findOne({
    where: {},
    order: { id: 'ASC' } as any,
  });

  if (!setting) {
    setting = this.portalCompanySettingRepository.create();
  }

  setting.companyName = body.companyName || '';
  setting.email = body.email || '';
  setting.phone1 = body.phone1 || '';
  setting.phone2 = body.phone2 || '';
  setting.gstin = body.gstin || '';
  setting.website = body.website || '';
  setting.logoUrl = body.logoUrl || '';

  return this.portalCompanySettingRepository.save(setting);
}

    async getDealerStaffContacts() {
  return this.staffMemberRepository.find({
    where: {
      visibleToDealer: true,
      isActive: true,
      isHidden: false,
    } as any,
    order: {
      department: 'ASC',
      fullName: 'ASC',
    } as any,
  });
}

    async createDealerOrder(
  dealerId: number,
  body: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

  if (
    !identity.projectVendorId
  ) {
    throw new BadRequestException(
      'Dealer portal account is not linked to Trading dealer master. Please contact admin.',
    );
  }

  const canonicalDealerId =
    identity.projectVendorId;

    const items = Array.isArray(body.items) ? body.items : [];

    if (!items.length) {
      throw new NotFoundException('At least one kit or material is required');
    }

    const paymentType = body.paymentType || ProjectDealerPaymentType.CASH;


if (
  body.deliveryMode === 'DELIVERY' &&
  !String(body.deliveryAddress || '').trim()
) {
  throw new BadRequestException(
    'Delivery address is required',
  );
}

    const deliveryMode =
  body.deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? ProjectDealerDeliveryMode.DELIVERY
    : ProjectDealerDeliveryMode.SELF_COLLECTION;

const deliveryAddress =
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? String(body.deliveryAddress || '').trim()
    : '';

let deliveryLatitude =
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? Number(body.deliveryLatitude || 0)
    : 0;

let deliveryLongitude =
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? Number(body.deliveryLongitude || 0)
    : 0;

const deliveryGpsUrl =
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? String(body.deliveryGpsUrl || '').trim()
    : '';

const deliveryLocationSource =
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY
    ? String(body.deliveryLocationSource || '').trim()
    : '';

if (
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY &&
  (!deliveryLatitude || !deliveryLongitude) &&
  deliveryGpsUrl
) {
  const extracted = this.extractCoordinatesFromGpsUrl(deliveryGpsUrl);

  deliveryLatitude = extracted.latitude;
  deliveryLongitude = extracted.longitude;
}

let deliveryDistanceKm = 0;
let autoDeliveryDistanceKm = 0;
let autoDeliveryCharge = 0;
let deliveryCharge = 0;

if (
  deliveryMode === ProjectDealerDeliveryMode.DELIVERY &&
  deliveryLatitude &&
  deliveryLongitude
) {
  const deliverySetting = await this.deliverySettingRepository.findOne({
    where: {},
    order: { id: 'DESC' } as any,
  });

  if (
    deliverySetting &&
    (deliverySetting as any).autoDeliveryChargeEnabled !== false &&
    Number((deliverySetting as any).warehouseLatitude || 0) &&
    Number((deliverySetting as any).warehouseLongitude || 0)
  ) {
    autoDeliveryDistanceKm = this.calculateDistanceKm(
      Number((deliverySetting as any).warehouseLatitude || 0),
      Number((deliverySetting as any).warehouseLongitude || 0),
      deliveryLatitude,
      deliveryLongitude,
    );

    autoDeliveryCharge = this.calculateDeliveryChargeFromSetting(
      autoDeliveryDistanceKm,
      deliverySetting,
    );

    deliveryDistanceKm = autoDeliveryDistanceKm;
    deliveryCharge = autoDeliveryCharge;
  }
}

    if (
      paymentType === ProjectDealerPaymentType.CREDIT &&
      !dealer.creditEnabled
    ) {
      throw new UnauthorizedException(
        'Credit facility is not enabled for this dealer',
      );
    }

    const order = new ProjectDealerOrder();

order.dealerId =
  canonicalDealerId;
order.dealerName = dealer.dealerName;
order.dealerPhone = dealer.phone;
order.dealerGstNumber = dealer.gstNumber;
order.dealerAddress = dealer.address;
order.branchName = dealer.branchName;
order.status = ProjectDealerOrderStatus.SUBMITTED;
order.paymentType = paymentType;
order.deliveryMode = deliveryMode;
order.deliveryAddress = deliveryAddress;
order.deliveryDistanceKm = deliveryDistanceKm;
order.deliveryCharge = deliveryCharge;
order.deliveryLatitude = deliveryLatitude;
order.deliveryLongitude = deliveryLongitude;
order.deliveryGpsUrl = deliveryGpsUrl;
order.deliveryLocationSource = deliveryLocationSource;
order.autoDeliveryDistanceKm = autoDeliveryDistanceKm;
order.autoDeliveryCharge = autoDeliveryCharge;
if (paymentType === ProjectDealerPaymentType.CREDIT && body.creditDueDate) {
  order.creditDueDate = new Date(body.creditDueDate);
}

if (body.expectedDeliveryAt) {
  order.expectedDeliveryAt = new Date(body.expectedDeliveryAt);
}
order.assignedStaffName = body.pickupStaffName || '';
order.assignedStaffPhone = body.pickupStaffPhone || '';
order.remarks = body.remarks || '';
order.createdBy = dealer.id;
order.createdByName = dealer.dealerName;

    const savedOrder = await this.dealerOrderRepository.save(order);

    savedOrder.orderNumber = `DO-${savedOrder.id}`;
    await this.dealerOrderRepository.save(savedOrder);

    let subtotalAmount = 0;
    let gstAmount = 0;
    let totalAmount = 0;
    let discountAmount = 0;

    for (const item of items) {
  const itemType = String(item.itemType || 'MATERIAL').toUpperCase();
  const quantity = Number(item.quantity || 0);

  if (quantity <= 0) {
    continue;
  }

  if (itemType === 'KIT') {
    const kitId = Number(item.kitId || 0);

    if (!kitId) {
      continue;
    }

    const kit = await this.dealerKitRepository.findOne({
      where: {
        id: kitId,
        isHidden: false,
        isAvailable: true,
      } as any,
    });

    if (!kit) {
      continue;
    }

    const kitItems = await this.dealerKitItemRepository.find({
      where: { kitId: kit.id },
      order: { sortOrder: 'ASC', id: 'ASC' } as any,
    });

    const kitPrice = Number(kit.sellingPrice || 0);
const gstPercent = Number(kit.gstPercent || 0);
const gstMode = String((kit as any).gstMode || 'EXCLUDING');
const itemDiscount = Number(item.discountAmount || 0);

let sellingRate = kitPrice;
let itemSubtotal = quantity * kitPrice;
let itemGst = 0;
let itemTotal = 0;

if (gstMode === 'INCLUDING' && gstPercent > 0) {
  const totalIncludingGst = Math.max(itemSubtotal - itemDiscount, 0);
  const taxable = totalIncludingGst / (1 + gstPercent / 100);

  itemGst = totalIncludingGst - taxable;
  itemSubtotal = taxable + itemDiscount;
  sellingRate = kitPrice / (1 + gstPercent / 100);
  itemTotal = totalIncludingGst;
} else {
  const taxable = Math.max(itemSubtotal - itemDiscount, 0);
  itemGst = (taxable * gstPercent) / 100;
  itemTotal = taxable + itemGst;
}

    subtotalAmount += itemSubtotal;
    discountAmount += itemDiscount;
    gstAmount += itemGst;
    totalAmount += itemTotal;

    const kitSpecification = kitItems
      .map(
        (row) =>
          `${row.material || '-'} | ${row.brandSizeType || '-'} | Qty: ${
            row.quantity || '-'
          }`,
      )
      .join('\n');

    const orderItem = this.dealerOrderItemRepository.create({
      dealerOrderId: savedOrder.id,
      itemType: 'KIT',
      kitId: kit.id,
      kitSpecification,
      materialId: null,
      materialName: kit.kitName,
      category: 'KIT',
      brand: kit.displayBrand || '',
      unit: 'KIT',
      hsnCode: '',
      quantity,
      pendingQuantity: quantity,
      sellingRate,
      gstPercent,
      discountAmount: itemDiscount,
      subtotalAmount: itemSubtotal,
      gstAmount: itemGst,
      totalAmount: itemTotal,
      stockAvailableQuantity: 0,
      remarks:
  item.remarks ||
  `${kit.shortDescription || kit.displayCapacity || ''}${
    gstMode === 'INCLUDING' ? ' | GST Included' : ' | GST Extra'
  }`,
    } as any);

    await this.dealerOrderItemRepository.save(orderItem);
    continue;
  }

  const materialId = Number(item.materialId || 0);

  if (!materialId) {
    continue;
  }

  const material = await this.materialRepository.findOne({
    where: { id: materialId, isActive: true },
  });

  if (!material) {
    continue;
  }

  const stockItems = await this.stockRepository.find({
    where: {
      materialId,
      isHidden: false,
    },
  });

  const availableQuantity = stockItems.reduce(
    (sum, stock) =>
      sum +
      Math.max(
        Number(stock.currentQuantity || 0) -
          Number(stock.reservedQuantity || 0),
        0,
      ),
    0,
  );

  const sellingRate = Number(material.sellingRate || material.rate || 0);
  const gstPercent = Number(material.gstPercent || 0);
  const itemDiscount = Number(item.discountAmount || 0);

  const itemSubtotal = quantity * sellingRate;
  const itemGst = ((itemSubtotal - itemDiscount) * gstPercent) / 100;
  const itemTotal = itemSubtotal - itemDiscount + itemGst;

  subtotalAmount += itemSubtotal;
  discountAmount += itemDiscount;
  gstAmount += itemGst;
  totalAmount += itemTotal;

  const orderItem = this.dealerOrderItemRepository.create({
    dealerOrderId: savedOrder.id,
    itemType: 'MATERIAL',
    kitId: null,
    kitSpecification: '',
    materialId: material.id,
    materialName: material.name,
    category: material.category,
    brand: material.brand,
    unit: material.unit,
    hsnCode: material.hsnCode,
    quantity,
    pendingQuantity: quantity,
    sellingRate,
    gstPercent,
    discountAmount: itemDiscount,
    subtotalAmount: itemSubtotal,
    gstAmount: itemGst,
    totalAmount: itemTotal,
    stockAvailableQuantity: availableQuantity,
    remarks: item.remarks || '',
  } as any);

  await this.dealerOrderItemRepository.save(orderItem);
}

    savedOrder.subtotalAmount = subtotalAmount;
    savedOrder.discountAmount = discountAmount;
    savedOrder.gstAmount = gstAmount;
    savedOrder.deliveryCharge = deliveryCharge;
savedOrder.totalAmount = totalAmount + deliveryCharge;
savedOrder.paidAmount = 0;
savedOrder.pendingAmount = savedOrder.totalAmount;

    await this.dealerOrderRepository.save(savedOrder);

    const notification = this.dealerNotificationRepository.create({
      dealerId: dealer.id,
      dealerName: dealer.dealerName,
      title: 'Order Submitted',
      message: `Your dealer order ${savedOrder.orderNumber} has been submitted successfully.`,
      notificationType: 'DEALER_ORDER',
      createdBy: dealer.id,
      createdByName: dealer.dealerName,
    });

    await this.dealerNotificationRepository.save(notification);

    const piResult = await this.generateDealerProformaInvoice(savedOrder.id, {
  id: dealer.id,
  name: dealer.dealerName,
  roles: ['DEALER'],
});

return {
  order: savedOrder,
  proformaInvoice: piResult.invoice,
  message: 'Dealer order submitted and Proforma Invoice generated successfully',
};
  }

    async listDealerOrders(
  dealerId: number,
  query: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const page =
    Number(query?.page || 1);

  const limit =
    Math.min(
      Number(
        query?.limit || 20,
      ),
      100,
    );

  const skip =
    (page - 1) * limit;

  const qb =
    this.dealerOrderRepository
      .createQueryBuilder(
        'order',
      )
      .where(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .orderBy(
        'order.createdAt',
        'DESC',
      );

  if (
    query?.status
  ) {
    qb.andWhere(
      'order.status = :status',
      {
        status:
          query.status,
      },
    );
  }

  if (
    query?.paymentType
  ) {
    qb.andWhere(
      'order.paymentType = :paymentType',
      {
        paymentType:
          query.paymentType,
      },
    );
  }

  const [
    data,
    total,
  ] =
    await qb
      .skip(skip)
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

  async getDealerOrderDetail(
  dealerId: number,
  orderId: number,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const order =
    await this.dealerOrderRepository
      .createQueryBuilder(
        'order',
      )
      .where(
        'order.id = :orderId',
        {
          orderId,
        },
      )
      .andWhere(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .getOne();

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  const items =
    await this
      .dealerOrderItemRepository
      .find({
        where: {
          dealerOrderId:
            order.id,
        },

        order: {
          createdAt:
            'ASC',
        },
      });

  /*
   * Order ownership was already verified.
   *
   * Do not filter payment.dealerId here,
   * because legacy payments can also use
   * the old portal Dealer.id namespace.
   */
  const payments =
    await this
      .dealerPaymentRepository
      .find({
        where: {
          dealerOrderId:
            order.id,
        },

        order: {
          createdAt:
            'DESC',
        },
      });

  return {
    order,
    items,
    payments,
  };
}

  async getDealerOrderDocumentsForPortal(
  dealerId: number,
  orderId: number,
) {
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  return this.projectService
    .listDealerOrderDocumentsForPortal(
      Number(
        detail.order.dealerId,
      ),
      orderId,
    );
}

async uploadDealerOrderDocumentForPortal(
  dealerId: number,
  orderId: number,
  file: any,
  body: any,
  user: any,
) {
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  const order =
    detail.order;

  return this.projectService
    .uploadDealerOrderDocumentForPortal(
      Number(
        order.dealerId,
      ),
      file,
      {
        ...body,

        dealerOrderId:
          order.id,
      },
      {
        ...user,

        /*
         * Keep portal user identity
         * as the actor.
         */
        id:
          dealerId,

        dealerName:
          user?.dealerName ||
          order.dealerName ||
          '',

        roles: [
          'DEALER',
        ],
      },
    );
}

async getDealerOrderDocumentSuggestionsForPortal(
  dealerId: number,
  orderId: number,
  query: any,
) {
  /*
   * First verify that this order
   * belongs to this logged-in dealer.
   */
  await this.getDealerOrderDetail(
    dealerId,
    orderId,
  );

  return this.projectService
    .getDealerOrderDocumentSuggestions(
      query,
    );
}

async updateDealerOrderDocumentForPortal(
  dealerId: number,
  orderId: number,
  documentId: number,
  body: any,
  user: any,
) {
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  const order =
    detail.order;

  const result =
    await this.projectService
      .listDealerOrderDocumentsForPortal(
        Number(
          order.dealerId,
        ),
        order.id,
      );

  const documents =
    Array.isArray(
      result?.documents,
    )
      ? result.documents
      : [];

  const document =
    documents.find(
      (item: any) =>
        Number(item.id) ===
        Number(documentId),
    );

  if (!document) {
    throw new NotFoundException(
      'Dealer order document not found',
    );
  }

  return this.projectService
    .updateDealerOrderDocumentMetadata(
      documentId,
      body,
      {
        ...user,

        /*
         * Actor remains portal dealer.
         */
        id:
          dealerId,

        dealerName:
          user?.dealerName ||
          order.dealerName ||
          '',

        roles: [
          'DEALER',
        ],
      },
    );
}

  async updateDealerOrderDelivery(orderId: number, body: any) {
  const order = await this.dealerOrderRepository.findOne({
    where: {
      id: orderId,
      isHidden: false,
    },
  });

  if (!order) {
    throw new NotFoundException('Dealer order not found');
  }

  const oldDeliveryCharge = Number(order.deliveryCharge || 0);
  const currentTotal = Number(order.totalAmount || 0);
  const currentPending = Number(order.pendingAmount || 0);

  let deliveryDistanceKm = Number(
    body?.deliveryDistanceKm ??
      order.deliveryDistanceKm ??
      order.autoDeliveryDistanceKm ??
      0,
  );

  if (deliveryDistanceKm < 0) {
    throw new BadRequestException('Distance cannot be negative');
  }

  let deliveryLatitude = Number(
    body?.deliveryLatitude ?? order.deliveryLatitude ?? 0,
  );

  let deliveryLongitude = Number(
    body?.deliveryLongitude ?? order.deliveryLongitude ?? 0,
  );

  const deliveryGpsUrl = String(
    body?.deliveryGpsUrl ?? order.deliveryGpsUrl ?? '',
  ).trim();

  if ((!deliveryLatitude || !deliveryLongitude) && deliveryGpsUrl) {
    const extracted = this.extractCoordinatesFromGpsUrl(deliveryGpsUrl);
    deliveryLatitude = extracted.latitude;
    deliveryLongitude = extracted.longitude;
  }

  const deliverySetting = await this.getDealerDeliverySetting();

  let autoDeliveryDistanceKm = Number(order.autoDeliveryDistanceKm || 0);
  let autoDeliveryCharge = Number(order.autoDeliveryCharge || 0);

  if (
    deliveryLatitude &&
    deliveryLongitude &&
    Number((deliverySetting as any)?.warehouseLatitude || 0) &&
    Number((deliverySetting as any)?.warehouseLongitude || 0)
  ) {
    autoDeliveryDistanceKm = this.calculateDistanceKm(
      Number((deliverySetting as any).warehouseLatitude || 0),
      Number((deliverySetting as any).warehouseLongitude || 0),
      deliveryLatitude,
      deliveryLongitude,
    );

    autoDeliveryCharge = this.calculateDeliveryChargeFromSetting(
      autoDeliveryDistanceKm,
      deliverySetting,
    );

    deliveryDistanceKm = autoDeliveryDistanceKm;
  }

  const manualDeliveryChargeProvided =
    body?.deliveryCharge !== undefined &&
    body?.deliveryCharge !== null &&
    body?.deliveryCharge !== '';

  const deliveryCharge = manualDeliveryChargeProvided
    ? Number(body.deliveryCharge || 0)
    : autoDeliveryCharge > 0
      ? autoDeliveryCharge
      : this.calculateDealerDeliveryCharge(
          deliveryDistanceKm,
          deliverySetting,
        );

  if (deliveryCharge < 0) {
    throw new BadRequestException('Delivery charge cannot be negative');
  }

  order.deliveryDistanceKm = deliveryDistanceKm;
  order.deliveryLatitude = deliveryLatitude;
  order.deliveryLongitude = deliveryLongitude;
  order.deliveryGpsUrl = deliveryGpsUrl;
  order.deliveryLocationSource =
    body?.deliveryLocationSource ||
    order.deliveryLocationSource ||
    '';
  order.autoDeliveryDistanceKm = autoDeliveryDistanceKm;
  order.autoDeliveryCharge = autoDeliveryCharge;
  order.deliveryCharge = deliveryCharge;

  order.totalAmount =
    currentTotal - oldDeliveryCharge + deliveryCharge;

  order.pendingAmount = Math.max(
    currentPending - oldDeliveryCharge + deliveryCharge,
    0,
  );

  return this.dealerOrderRepository.save(order);
}

private async recalculateDealerOrderPaymentFromApprovedPayments(
  orderId: number,
) {
  const order = await this.dealerOrderRepository.findOne({
    where: {
      id: orderId,
      isHidden: false,
    },
  });

  if (!order) {
    return null;
  }

  const approvedPayments = await this.dealerPaymentRepository.find({
    where: {
      dealerOrderId: order.id,
      status: 'APPROVED' as any,
    },
  });

  const paidAmount = approvedPayments.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0,
  );

  order.paidAmount = paidAmount;
  order.pendingAmount = Math.max(
    Number(order.totalAmount || 0) - paidAmount,
    0,
  );

  return this.dealerOrderRepository.save(order);
}

    async createDealerPayment(
  dealerId: number,
  body: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

    /*
 * Every NEW payment is shared business data,
 * so it must use ProjectVendor.id.
 */
if (
  !identity.projectVendorId
) {
  throw new BadRequestException(
    'Dealer portal account is not linked to Trading dealer master. Please contact admin.',
  );
}

  const orderId =
    Number(
      body.dealerOrderId || 0,
    );

  if (!orderId) {
    throw new NotFoundException(
      'Dealer order is required',
    );
  }

  const order =
    await this.dealerOrderRepository
      .createQueryBuilder(
        'order',
      )
      .where(
        'order.id = :orderId',
        {
          orderId,
        },
      )
      .andWhere(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .getOne();

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  const amount =
    Number(
      body.amount || 0,
    );

  if (amount <= 0) {
    throw new NotFoundException(
      'Payment amount is required',
    );
  }

  const payment =
    this.dealerPaymentRepository.create({
      dealerOrderId:
        order.id,

      /*
 * Canonical business identity.
 *
 * Even if this is a historical order whose
 * dealerId still contains old Dealer.id,
 * every NEW payment must use ProjectVendor.id.
 */
dealerId:
  identity.projectVendorId,

      dealerName:
        dealer.dealerName,

      amount,

      paymentMode:
        body.paymentMode ||
        order.paymentType ||
        'ONLINE',

      transactionId:
        body.transactionId || '',

      receiptUrl:
        body.receiptUrl || '',

      remarks:
        body.remarks || '',

      status:
        'SUBMITTED' as any,

      /*
       * Creator is still portal Dealer.
       */
      createdBy:
        dealer.id,

      createdByName:
        dealer.dealerName,
    });

  const savedPayment =
    await this
      .dealerPaymentRepository
      .save(payment);

  /*
   * Notification belongs to
   * portal Dealer identity.
   *
   * Do NOT change this to
   * order.dealerId.
   */
  const notification =
    this.dealerNotificationRepository
      .create({
        dealerId:
          dealer.id,

        dealerName:
          dealer.dealerName,

        title:
          'Payment Submitted',

        message:
          `Payment of ₹${amount} submitted for order ${order.orderNumber}.`,

        notificationType:
          'DEALER_PAYMENT',

        createdBy:
          dealer.id,

        createdByName:
          dealer.dealerName,
      });

  await this
    .dealerNotificationRepository
    .save(notification);

  return {
    payment:
      savedPayment,

    order,

    message:
      'Payment submitted successfully',
  };
}

    async uploadDealerPaymentReceipts(files: any[], user: any) {
    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestException('At least one payment receipt is required');
    }

    const uploadedFiles: any[] = [];

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ];

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket =
      process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

    if (!supabaseUrl || !serviceKey) {
      throw new BadRequestException('Supabase storage is not configured');
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    for (const file of files) {
      if (!file) continue;

      const mimeType = String(file.mimetype || '');

      if (!allowedTypes.includes(mimeType)) {
        throw new BadRequestException(
          'Only JPG, PNG, WEBP and PDF receipts are allowed',
        );
      }

      const maxSize = 5 * 1024 * 1024;

      if (file.size > maxSize) {
        throw new BadRequestException('Receipt file must be less than 5 MB');
      }

      const originalName = String(file.originalname || 'dealer-payment-receipt');
      const extension = originalName.includes('.')
        ? originalName.split('.').pop()
        : mimeType.split('/')[1] || 'file';

      const safeExtension = String(extension || 'file').replace(
        /[^a-zA-Z0-9]/g,
        '',
      );

      const filePath = `dealer-payment-receipts/dealer-${
        user?.id || 'unknown'
      }/${Date.now()}-${randomUUID()}.${safeExtension}`;

      const uploadResult = await supabase.storage
        .from(bucket)
        .upload(filePath, file.buffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadResult.error) {
        throw new BadRequestException(uploadResult.error.message);
      }

      const publicUrlResult = supabase.storage
        .from(bucket)
        .getPublicUrl(filePath);

      uploadedFiles.push({
        fileUrl: publicUrlResult.data.publicUrl,
        fileName: originalName,
        fileSize: file.size,
        filePath,
        mimeType,
      });
    }

    return {
      message: `${uploadedFiles.length} dealer payment receipt file(s) uploaded successfully`,
      receipts: uploadedFiles,
    };
  }

    async createDealerComplaint(dealerId: number, body: any, user: any) {
    const dealer = await this.dealerRepository.findOne({
      where: { id: dealerId, isHidden: false },
    });

    if (!dealer) {
      throw new NotFoundException('Dealer not found');
    }

    const complaint = this.dealerComplaintRepository.create({
      dealerId: dealer.id,
      dealerOrderId: body.dealerOrderId ? Number(body.dealerOrderId) : null,
      subject: body.subject || 'Dealer Complaint',
      description: body.description || body.complaintText || '',
      photoUrls: Array.isArray(body.photoUrls) ? body.photoUrls : [],
      createdBy: user?.id || dealer.id,
      createdByName: user?.name || dealer.dealerName,
      createdByRole: 'DEALER',
    } as any);

    return this.dealerComplaintRepository.save(complaint);
  }

  async listDealerComplaints(dealerId: number, query: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(Number(query?.limit || 20), 100);
    const skip = (page - 1) * limit;

    const qb = this.dealerComplaintRepository
      .createQueryBuilder('complaint')
      .where('complaint.dealerId = :dealerId', { dealerId })
      .orderBy('complaint.createdAt', 'DESC');

    if (query?.status) {
      qb.andWhere('complaint.status = :status', {
        status: query.status,
      });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async uploadDealerComplaintPhotos(files: any[], user: any) {
    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestException('At least one complaint photo is required');
    }

    const uploadedFiles: any[] = [];
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket =
      process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

    if (!supabaseUrl || !serviceKey) {
      throw new BadRequestException('Supabase storage is not configured');
    }

    const supabase = createClient(supabaseUrl, serviceKey);

    for (const file of files) {
      if (!file) continue;

      const mimeType = String(file.mimetype || '');

      if (!allowedTypes.includes(mimeType)) {
        throw new BadRequestException('Only JPG, PNG, and WEBP photos are allowed');
      }

      const maxSize = 5 * 1024 * 1024;

      if (file.size > maxSize) {
        throw new BadRequestException('Complaint photo must be less than 5 MB');
      }

      const originalName = String(file.originalname || 'dealer-complaint-photo');
      const extension = originalName.includes('.')
        ? originalName.split('.').pop()
        : mimeType.split('/')[1] || 'jpg';

      const safeExtension = String(extension || 'jpg').replace(
        /[^a-zA-Z0-9]/g,
        '',
      );

      const filePath = `dealer-complaints/dealer-${
        user?.id || 'unknown'
      }/${Date.now()}-${randomUUID()}.${safeExtension}`;

      const uploadResult = await supabase.storage
        .from(bucket)
        .upload(filePath, file.buffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (uploadResult.error) {
        throw new BadRequestException(uploadResult.error.message);
      }

      const publicUrlResult = supabase.storage
        .from(bucket)
        .getPublicUrl(filePath);

      uploadedFiles.push({
        fileUrl: publicUrlResult.data.publicUrl,
        fileName: originalName,
        fileSize: file.size,
        filePath,
      });
    }

    return {
      message: `${uploadedFiles.length} dealer complaint photo(s) uploaded successfully`,
      photos: uploadedFiles,
    };
  }

  async uploadPortalPolicyPdf(file: any, user: any) {
  if (!file) {
    throw new BadRequestException('PDF file is required');
  }

  const mimeType = String(file.mimetype || '');

  if (mimeType !== 'application/pdf') {
    throw new BadRequestException('Only PDF files are allowed');
  }

  const maxSize = 8 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new BadRequestException('PDF file must be less than 8 MB');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  const originalName = String(file.originalname || 'portal-document.pdf');
  const filePath = `portal-documents/${Date.now()}-${randomUUID()}.pdf`;

  const uploadResult = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (uploadResult.error) {
    throw new BadRequestException(uploadResult.error.message);
  }

  const publicUrlResult = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath);

  return {
    fileUrl: publicUrlResult.data.publicUrl,
    fileName: originalName,
    fileSize: file.size,
    filePath,
    mimeType,
    uploadedBy: user?.id || null,
  };
}

async uploadPortalAssetImage(file: any, user: any) {
  if (!file) {
    throw new BadRequestException('Image file is required');
  }

  const allowedTypes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ];

  if (!allowedTypes.includes(file.mimetype)) {
    throw new BadRequestException(
      'Only JPG, PNG, or WEBP image files are allowed',
    );
  }

  const maxSize = 5 * 1024 * 1024;

  if (Number(file.size || 0) > maxSize) {
    throw new BadRequestException('Image size must be less than 5 MB');
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket =
  process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

  if (!supabaseUrl || !supabaseKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  const extension =
    file.originalname?.split('.').pop()?.toLowerCase() || 'jpg';

  const filePath = `portal-assets/${Date.now()}-${randomUUID()}.${extension}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) {
    throw new BadRequestException(
      error.message || 'Failed to upload image',
    );
  }

  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath);

  return {
    fileUrl: data.publicUrl,
    filePath,
    uploadedBy: user?.id || user?.userId || null,
    uploadedByName: user?.name || user?.email || '',
  };
}

    async createDealerOrderComment(
  dealerId: number,
  orderId: number,
  body: any,
  user: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

  const order =
    await this.dealerOrderRepository
      .createQueryBuilder('order')
      .where(
        'order.id = :orderId',
        {
          orderId,
        },
      )
      .andWhere(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .getOne();

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  const commentText =
    String(
      body.comment || '',
    ).trim();

  if (!commentText) {
    throw new NotFoundException(
      'Comment is required',
    );
  }

  const comment =
    this.dealerCommentRepository.create({
      dealerOrderId:
        order.id,

      /*
       * Comment follows the same business
       * identity stored on the order.
       */
      dealerId:
        order.dealerId,

      dealerName:
        dealer.dealerName,

      comment:
        commentText,

      commentType:
        body.commentType ||
        'DEALER_COMMENT',

      /*
       * Actor remains the portal Dealer.
       */
      createdBy:
        user?.id ||
        dealer.id,

      createdByName:
        user?.name ||
        dealer.dealerName,

      createdByRole:
        'DEALER',
    });

  const savedComment =
    await this
      .dealerCommentRepository
      .save(comment);

  /*
   * Notification stays on the
   * portal Dealer identity.
   */
  const notification =
    this.dealerNotificationRepository
      .create({
        dealerId:
          dealer.id,

        dealerName:
          dealer.dealerName,

        title:
          'Comment Added',

        message:
          `A comment was added on order ${order.orderNumber}.`,

        notificationType:
          'DEALER_ORDER_COMMENT',

        createdBy:
          dealer.id,

        createdByName:
          dealer.dealerName,
      });

  await this
    .dealerNotificationRepository
    .save(notification);

  return savedComment;
}

  async listDealerOrderComments(
  dealerId: number,
  orderId: number,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const order =
    await this.dealerOrderRepository
      .createQueryBuilder('order')
      .where(
        'order.id = :orderId',
        {
          orderId,
        },
      )
      .andWhere(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .getOne();

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  /*
   * Ownership is already verified
   * through the order.
   *
   * Do not filter comments again
   * by dealerId because historical
   * comments may use the old namespace.
   */
  return this.dealerCommentRepository
    .find({
      where: {
        dealerOrderId:
          order.id,
      },

      order: {
        createdAt:
          'ASC',
      },
    });
}

    async listDealerNotifications(dealerId: number, query: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(Number(query?.limit || 20), 100);
    const skip = (page - 1) * limit;

    const qb = this.dealerNotificationRepository
      .createQueryBuilder('notification')
      .where('notification.dealerId = :dealerId', { dealerId })
      .orderBy('notification.createdAt', 'DESC');

    if (query?.status) {
      qb.andWhere('notification.status = :status', {
        status: query.status,
      });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async markDealerNotificationRead(dealerId: number, notificationId: number) {
    const notification = await this.dealerNotificationRepository.findOne({
      where: {
        id: notificationId,
        dealerId,
      },
    });

    if (!notification) {
      throw new NotFoundException('Dealer notification not found');
    }

    notification.status = 'READ' as any;

    return this.dealerNotificationRepository.save(notification);
  }

    async createMonthlyRequirement(
  dealerId: number,
  body: any,
  user: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

  /*
   * New shared business records should
   * always use ProjectVendor.id.
   */
  if (
    !identity.projectVendorId
  ) {
    throw new BadRequestException(
      'Dealer portal account is not linked to Trading dealer master. Please contact admin.',
    );
  }

  const materialId =
    Number(
      body.materialId || 0,
    );

  const expectedQuantity =
    Number(
      body.expectedQuantity || 0,
    );

  if (!materialId) {
    throw new NotFoundException(
      'Material is required',
    );
  }

  if (
    expectedQuantity <= 0
  ) {
    throw new NotFoundException(
      'Expected quantity is required',
    );
  }

  const material =
    await this.materialRepository.findOne({
      where: {
        id:
          materialId,

        isActive:
          true,
      },
    });

  if (!material) {
    throw new NotFoundException(
      'Material not found',
    );
  }

  const requirement =
    this.dealerMonthlyRequirementRepository
      .create({
        /*
         * Canonical business identity.
         */
        dealerId:
          identity.projectVendorId,

        dealerName:
          dealer.dealerName,

        materialId:
          material.id,

        materialName:
          material.name,

        category:
          material.category,

        brand:
          material.brand,

        unit:
          material.unit,

        requirementMonth:
          body.requirementMonth ||
          `${new Date().getFullYear()}-${String(
            new Date().getMonth() +
              1,
          ).padStart(2, '0')}`,

        expectedQuantity,

        remarks:
          body.remarks || '',

        /*
         * Creator remains portal Dealer.
         */
        createdBy:
          user?.id ||
          dealer.id,

        createdByName:
          user?.name ||
          dealer.dealerName,
      });

  return this
    .dealerMonthlyRequirementRepository
    .save(
      requirement,
    );
}

  async listMonthlyRequirements(
  dealerId: number,
  query: any,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const page =
    Number(
      query?.page || 1,
    );

  const limit =
    Math.min(
      Number(
        query?.limit || 20,
      ),
      100,
    );

  const skip =
    (page - 1) * limit;

  const qb =
    this.dealerMonthlyRequirementRepository
      .createQueryBuilder(
        'requirement',
      )
      .where(
        'requirement.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'requirement.isHidden = false',
      )
      .orderBy(
        'requirement.createdAt',
        'DESC',
      );

  if (
    query?.requirementMonth
  ) {
    qb.andWhere(
      'requirement.requirementMonth = :requirementMonth',
      {
        requirementMonth:
          query.requirementMonth,
      },
    );
  }

  const [
    data,
    total,
  ] =
    await qb
      .skip(skip)
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

    async updateDealerOrderStatus(orderId: number, body: any, user: any) {
    const order = await this.dealerOrderRepository.findOne({
      where: { id: orderId, isHidden: false },
    });

    if (!order) {
      throw new NotFoundException('Dealer order not found');
    }

    if (body.status) {
      order.status = body.status;
    }

    if (body.expectedDeliveryAt) {
      order.expectedDeliveryAt = new Date(body.expectedDeliveryAt);
    }

    if (body.adminRemarks !== undefined) {
      order.adminRemarks = body.adminRemarks || '';
    }

    if (body.status === 'DELIVERED') {
      order.deliveredAt = new Date();
    }

    const savedOrder =
  await this.dealerOrderRepository.save(
    order,
  );

/*
 * Resolve the portal Dealer account.
 *
 * New orders store ProjectVendor.id in order.dealerId,
 * but notifications must use Dealer.id.
 */
const portalDealer =
  await this.resolvePortalDealerFromBusinessDealerId(
    Number(
      savedOrder.dealerId,
    ),
  );

if (portalDealer) {
  const notification =
    this.dealerNotificationRepository
      .create({
        dealerId:
          portalDealer.id,

        dealerName:
          portalDealer.dealerName,

        title:
          'Order Status Updated',

        message:
          `Your order ${savedOrder.orderNumber} status is now ${savedOrder.status}.`,

        notificationType:
          'DEALER_ORDER_STATUS',

        createdBy:
          user?.id ||
          user?.userId ||
          null,

        createdByName:
          user?.name ||
          user?.email ||
          '',
      });

  await this
    .dealerNotificationRepository
    .save(
      notification,
    );
}

return savedOrder;
  }

  async updateDealerOrderItem(
  orderId: number,
  itemId: number,
  body: any,
  user: any,
) {
  const order = await this.dealerOrderRepository.findOne({
    where: { id: orderId, isHidden: false },
  });

  if (!order) {
    throw new NotFoundException('Dealer order not found');
  }

  const item = await this.dealerOrderItemRepository.findOne({
    where: {
      id: itemId,
      dealerOrderId: order.id,
    },
  });

  if (!item) {
    throw new NotFoundException('Dealer order item not found');
  }

  const acceptedQuantity =
    body.acceptedQuantity !== undefined
      ? Number(body.acceptedQuantity || 0)
      : Number(item.acceptedQuantity || 0);

  if (acceptedQuantity < 0) {
    throw new BadRequestException('Accepted quantity cannot be negative');
  }

  if (acceptedQuantity > Number(item.quantity || 0)) {
    throw new BadRequestException(
      'Accepted quantity cannot be greater than ordered quantity',
    );
  }

  const discountAmount =
    body.discountAmount !== undefined
      ? Number(body.discountAmount || 0)
      : Number(item.discountAmount || 0);

  if (discountAmount < 0) {
    throw new BadRequestException('Discount cannot be negative');
  }

  item.acceptedQuantity = acceptedQuantity;
  item.pendingQuantity = Math.max(
    Number(item.quantity || 0) - acceptedQuantity,
    0,
  );

  item.discountAmount = discountAmount;

  const baseQuantity =
    acceptedQuantity > 0
      ? acceptedQuantity
      : Number(item.quantity || 0);

  const subtotalAmount =
    baseQuantity * Number(item.sellingRate || 0);

  const taxableAmount = Math.max(
    subtotalAmount - discountAmount,
    0,
  );

  const gstAmount =
    (taxableAmount * Number(item.gstPercent || 0)) / 100;

  item.subtotalAmount = subtotalAmount;
  item.gstAmount = gstAmount;
  item.totalAmount = taxableAmount + gstAmount;

  if (body.reservedQuantity !== undefined) {
    item.reservedQuantity = Number(body.reservedQuantity || 0);
  }

  if (body.dispatchedQuantity !== undefined) {
    item.dispatchedQuantity = Number(body.dispatchedQuantity || 0);
  }

  if (body.remarks !== undefined) {
    item.remarks = body.remarks || '';
  }

  await this.dealerOrderItemRepository.save(item);

  const items = await this.dealerOrderItemRepository.find({
    where: { dealerOrderId: order.id },
  });

  const totalOrdered = items.reduce(
    (sum, row) => sum + Number(row.quantity || 0),
    0,
  );

  const totalAccepted = items.reduce(
    (sum, row) => sum + Number(row.acceptedQuantity || 0),
    0,
  );

  const subtotalAmountTotal = items.reduce(
    (sum, row) => sum + Number(row.subtotalAmount || 0),
    0,
  );

  const discountAmountTotal = items.reduce(
    (sum, row) => sum + Number(row.discountAmount || 0),
    0,
  );

  const gstAmountTotal = items.reduce(
    (sum, row) => sum + Number(row.gstAmount || 0),
    0,
  );

  const itemsTotalAmount = items.reduce(
    (sum, row) => sum + Number(row.totalAmount || 0),
    0,
  );

  order.subtotalAmount = subtotalAmountTotal;
  order.discountAmount = discountAmountTotal;
  order.gstAmount = gstAmountTotal;
  order.totalAmount =
    itemsTotalAmount + Number(order.deliveryCharge || 0);
  order.pendingAmount = Math.max(
    Number(order.totalAmount || 0) -
      Number(order.paidAmount || 0),
    0,
  );

  if (totalAccepted <= 0) {
    order.status = 'STOCK_OUT' as any;
  } else if (totalAccepted < totalOrdered) {
    order.status = 'PARTIALLY_ACCEPTED' as any;
  } else {
    order.status = 'ACCEPTED' as any;
  }

  await this.dealerOrderRepository.save(order);

  const portalDealer =
  await this.resolvePortalDealerFromBusinessDealerId(
    Number(
      order.dealerId,
    ),
  );

if (portalDealer) {
  const notification =
    this.dealerNotificationRepository.create({
      dealerId:
        portalDealer.id,

      dealerName:
        portalDealer.dealerName,

      title:
        'Order Item Updated',

      message:
        `Order item updated in order ${order.orderNumber}.`,

      notificationType:
        'DEALER_ORDER_ITEM',

      createdBy:
        user?.id ||
        user?.userId ||
        null,

      createdByName:
        user?.name ||
        user?.email ||
        '',
    });

  await this
    .dealerNotificationRepository
    .save(
      notification,
    );
}

  return {
    order,
    item,
    items,
  };
}

    async approveDealerPayment(
  paymentId: number,
  body: any,
  user: any,
) {
  const payment =
    await this.dealerPaymentRepository.findOne({
      where: {
        id: paymentId,
      },
    });

  if (!payment) {
    throw new NotFoundException(
      'Dealer payment not found',
    );
  }

  const order =
    await this.dealerOrderRepository.findOne({
      where: {
        id:
          payment.dealerOrderId,

        isHidden:
          false,
      },
    });

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  payment.status =
    body.status ||
    'APPROVED';

  payment.approvalNote =
    body.approvalNote ||
    payment.approvalNote;

  payment.approvedBy =
    user?.id ||
    null;

  payment.approvedByName =
    user?.name ||
    user?.email ||
    '';

  payment.approvedAt =
    new Date();

  const savedPayment =
    await this.dealerPaymentRepository.save(
      payment,
    );

  /*
   * Resolve the portal dealer here,
   * OUTSIDE the APPROVED block.
   *
   * This is needed both for:
   * 1. canonical ledger party ID
   * 2. portal notification
   */
  const portalDealer =
    await this.resolvePortalDealerFromBusinessDealerId(
      Number(
        order.dealerId,
      ),
    );

  const canonicalDealerId =
    Number(
      portalDealer?.projectVendorId ||
      order.dealerId ||
      0,
    );

  if (
    savedPayment.status ===
    'APPROVED'
  ) {
    await this
      .recalculateDealerOrderPaymentFromApprovedPayments(
        order.id,
      );

    await this.projectService
      .postFinanceLedgerEntry({
        partyId:
          canonicalDealerId ||
          null,

        partyName:
          savedPayment.dealerName ||
          order.dealerName ||
          `Dealer #${canonicalDealerId}`,

        partyType:
          'DEALER',

        projectId:
          null,

        entryType:
          ProjectLedgerEntryType.CREDIT,

        sourceType:
          ProjectLedgerSourceType.CUSTOMER_PAYMENT,

        sourceId:
          savedPayment.id,

        amount:
          Number(
            savedPayment.amount ||
            0,
          ),

        remarks:
          `Dealer payment approved - Order ${
            order.orderNumber ||
            order.id
          }`,

        user,
      });
  }

  if (portalDealer) {
    const notification =
      this.dealerNotificationRepository
        .create({
          dealerId:
            portalDealer.id,

          dealerName:
            portalDealer.dealerName,

          title:
            'Payment Updated',

          message:
            `Your payment for order ${order.orderNumber} is now ${savedPayment.status}.`,

          notificationType:
            'DEALER_PAYMENT_STATUS',

          createdBy:
            user?.id ||
            user?.userId ||
            null,

          createdByName:
            user?.name ||
            user?.email ||
            '',
        });

    await this
      .dealerNotificationRepository
      .save(
        notification,
      );
  }

  return {
    payment:
      savedPayment,

    order,
  };
}

  @Cron('0 * * * * *')
async publishDueDealerAnnouncements() {
  const now =
    new Date();

  const announcements =
    await this
      .dealerAnnouncementRepository
      .createQueryBuilder(
        'announcement',
      )
      .where(
        'announcement.publishType = :publishType',
        {
          publishType:
            DealerAnnouncementPublishType.SCHEDULED,
        },
      )
      .andWhere(
        'announcement.publishAt IS NOT NULL',
      )
      .andWhere(
        'announcement.publishAt <= :now',
        {
          now,
        },
      )
      .andWhere(
        'announcement.publishedAt IS NULL',
      )
      .andWhere(
        'announcement.isActive = true',
      )
      .andWhere(
        'announcement.isHidden = false',
      )
      .andWhere(
        `
        (
          announcement.expiresAt IS NULL
          OR announcement.expiresAt > :now
        )
        `,
        {
          now,
        },
      )
      .orderBy(
        'announcement.publishAt',
        'ASC',
      )
      .getMany();

  for (
    const announcement
    of announcements
  ) {
    try {
      const recipients =
        await this
          .resolveDealerAnnouncementRecipients(
            announcement,
          );

      await this.deliverDealerAnnouncementNotifications(
  announcement,
  recipients,
);

      announcement.publishedAt =
        new Date();

      await this
        .dealerAnnouncementRepository
        .save(
          announcement,
        );

      console.log(
        `Dealer announcement ${announcement.id} published to ${recipients.length} recipient(s)`,
      );
    } catch (error) {
      console.error(
        `Failed to publish dealer announcement ${announcement.id}:`,
        error,
      );
    }
  }
}

    @Cron(CronExpression.EVERY_DAY_AT_9AM)
  async sendDealerCreditOverdueReminders() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const overdueOrders = await this.dealerOrderRepository
      .createQueryBuilder('order')
      .where('order.isHidden = false')
      .andWhere('order.paymentType = :paymentType', {
        paymentType: ProjectDealerPaymentType.CREDIT,
      })
      .andWhere('order.pendingAmount > 0')
      .andWhere('order.creditDueDate IS NOT NULL')
      .andWhere('order.creditDueDate < :today', { today })
      .getMany();

    for (const order of overdueOrders) {
        const portalDealer =
  await this.resolvePortalDealerFromBusinessDealerId(
    Number(
      order.dealerId,
    ),
  );

if (!portalDealer) {
  continue;
}
      const alreadySentToday =
        await this.dealerNotificationRepository
          .createQueryBuilder('notification')
          .where('notification.dealerId = :dealerId', {
            dealerId:
  portalDealer.id,
          })
          .andWhere('notification.notificationType = :type', {
            type: 'CREDIT_OVERDUE_REMINDER',
          })
          .andWhere('notification.message LIKE :orderText', {
            orderText: `%${order.orderNumber}%`,
          })
          .andWhere('notification.createdAt >= :today', { today })
          .getOne();

      if (alreadySentToday) {
        continue;
      }

      const notification = this.dealerNotificationRepository.create({
        dealerId:
  portalDealer.id,

dealerName:
  portalDealer.dealerName,
        title: 'Credit Payment Overdue',
        message: `Credit payment for order ${order.orderNumber} is overdue. Pending amount: ₹${Number(
          order.pendingAmount || 0,
        ).toFixed(2)}.`,
        notificationType: 'CREDIT_OVERDUE_REMINDER',
        createdByName: 'System',
      });

      await this.dealerNotificationRepository.save(notification);
    }

    return {
      checkedAt: new Date(),
      overdueCount: overdueOrders.length,
    };
  }

    async listInternalDealerOrders(query: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(Number(query?.limit || 20), 100);
    const skip = (page - 1) * limit;

    const qb = this.dealerOrderRepository
      .createQueryBuilder('order')
      .where('order.isHidden = false')
      .orderBy('order.createdAt', 'DESC');

    if (query?.dealerId) {
  const identity =
    await this.getDealerIdentity(
      Number(
        query.dealerId,
      ),
    );

  qb.andWhere(
    'order.dealerId IN (:...dealerIds)',
    {
      dealerIds:
        identity.businessDealerIds,
    },
  );
}

    if (query?.dealerSearch) {
      const search = `%${String(query.dealerSearch).toLowerCase()}%`;

      qb.andWhere(
        `
        LOWER(order.dealerName) LIKE :search
        OR LOWER(order.dealerPhone) LIKE :search
        OR LOWER(order.dealerGstNumber) LIKE :search
        `,
        { search },
      );
    }

    if (query?.branchName) {
      qb.andWhere('LOWER(order.branchName) LIKE :branchName', {
        branchName: `%${String(query.branchName).toLowerCase()}%`,
      });
    }

    if (query?.status) {
      qb.andWhere('order.status = :status', { status: query.status });
    }

    if (query?.paymentType) {
      qb.andWhere('order.paymentType = :paymentType', {
        paymentType: query.paymentType,
      });
    }

    if (query?.fromDate) {
      qb.andWhere('order.createdAt >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }

    if (query?.toDate) {
      const endDate = new Date(query.toDate);
      endDate.setHours(23, 59, 59, 999);

      qb.andWhere('order.createdAt <= :toDate', {
        toDate: endDate,
      });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getInternalDealerOrderDetail(orderId: number) {
    const order = await this.dealerOrderRepository.findOne({
      where: {
        id: orderId,
        isHidden: false,
      },
    });

    if (!order) {
      throw new NotFoundException('Dealer order not found');
    }

    const items = await this.dealerOrderItemRepository.find({
      where: { dealerOrderId: order.id },
      order: { createdAt: 'ASC' },
    });

    const payments =
  await this.dealerPaymentRepository.find({
    where: {
      dealerOrderId:
        order.id,
    },

    order: {
      createdAt:
        'DESC',
    },
  });

    const comments = await this.dealerCommentRepository.find({
      where: { dealerOrderId: order.id },
      order: { createdAt: 'ASC' },
    });

    return {
      order,
      items,
      payments,
      comments,
    };
  }

  async listInternalDealerPayments(query: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(Number(query?.limit || 20), 100);
    const skip = (page - 1) * limit;

    const qb = this.dealerPaymentRepository
      .createQueryBuilder('payment')
      .orderBy('payment.createdAt', 'DESC');

    if (query?.dealerId) {
  const identity =
    await this.getDealerIdentity(
      Number(
        query.dealerId,
      ),
    );

  qb.andWhere(
    'payment.dealerId IN (:...dealerIds)',
    {
      dealerIds:
        identity.businessDealerIds,
    },
  );
}

    if (query?.dealerSearch) {
      const search = `%${String(query.dealerSearch).toLowerCase()}%`;

      qb.andWhere('LOWER(payment.dealerName) LIKE :search', { search });
    }

    if (query?.dealerOrderId) {
      qb.andWhere('payment.dealerOrderId = :dealerOrderId', {
        dealerOrderId: Number(query.dealerOrderId),
      });
    }

    if (query?.status) {
      qb.andWhere('payment.status = :status', {
        status: query.status,
      });
    }

    if (query?.paymentMode) {
      qb.andWhere('payment.paymentMode = :paymentMode', {
        paymentMode: query.paymentMode,
      });
    }

    if (query?.fromDate) {
      qb.andWhere('payment.createdAt >= :fromDate', {
        fromDate: new Date(query.fromDate),
      });
    }

    if (query?.toDate) {
      const endDate = new Date(query.toDate);
      endDate.setHours(23, 59, 59, 999);

      qb.andWhere('payment.createdAt <= :toDate', {
        toDate: endDate,
      });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

    async createDealer(body: any, user: any) {
  const dealerName = String(
    body.dealerName || body.vendorName || '',
  ).trim();

  if (!dealerName) {
    throw new BadRequestException('Dealer name is required');
  }

  const phone = String(body.phone || '').trim();
  const email = String(body.email || '').trim();
  const gstNumber = String(body.gstNumber || '').trim();

  let dealer: Dealer | null = null;

  if (
  phone ||
  email ||
  gstNumber
) {
  const conditions: string[] =
    [];

  const params: any =
    {};

  if (phone) {
    conditions.push(`
      REGEXP_REPLACE(
        COALESCE(
          dealer.phone,
          ''
        ),
        '[^0-9]',
        '',
        'g'
      ) =
      REGEXP_REPLACE(
        :phone,
        '[^0-9]',
        '',
        'g'
      )
    `);

    params.phone =
      phone;
  }

  if (email) {
    conditions.push(`
      LOWER(
        TRIM(
          COALESCE(
            dealer.email,
            ''
          )
        )
      ) =
      LOWER(
        TRIM(
          :email
        )
      )
    `);

    params.email =
      email;
  }

  if (gstNumber) {
    conditions.push(`
      UPPER(
        TRIM(
          COALESCE(
            dealer.gstNumber,
            ''
          )
        )
      ) =
      UPPER(
        TRIM(
          :gstNumber
        )
      )
    `);

    params.gstNumber =
      gstNumber;
  }

  const matchedDealers =
    await this.dealerRepository
      .createQueryBuilder(
        'dealer',
      )
      .where(
        `(${conditions.join(
          ' OR ',
        )})`,
        params,
      )
      .orderBy(
        'dealer.id',
        'ASC',
      )
      .getMany();

  if (
    matchedDealers.length > 1
  ) {
    throw new BadRequestException(
      'Multiple dealer portal accounts match this phone, email or GST number. Please resolve duplicate dealer records first.',
    );
  }

  dealer =
    matchedDealers[0] ||
    null;
}

  if (!dealer) {
    dealer = this.dealerRepository.create();
  }

  dealer.dealerName = dealerName;
  dealer.firmName = body.firmName || dealerName;
  dealer.phone = phone || dealer.phone || '';
  dealer.email = email || dealer.email || '';
  dealer.gstNumber = gstNumber || dealer.gstNumber || '';
  dealer.branchName = body.branchName || body.city || dealer.branchName || '';
  dealer.city = body.city || dealer.city || '';
  dealer.address = body.address || dealer.address || '';
  dealer.creditEnabled = Boolean(body.creditEnabled);
  dealer.creditLimit = Number(body.creditLimit || 0);
  dealer.creditDays = Number(body.creditDays || 0);
  dealer.status = body.status || 'ACTIVE';
  dealer.isHidden = false;

  if (!(dealer as any).portalPassword) {
    (dealer as any).portalPassword =
      String(body.portalPassword || '').trim() ||
      phone ||
      gstNumber ||
      '1234';
  }

  return this.dealerRepository.save(dealer);
}

  async listDealers(query: any) {
    const page = Number(query?.page || 1);
    const limit = Math.min(Number(query?.limit || 20), 100);
    const skip = (page - 1) * limit;
    const includeHidden = query?.includeHidden === 'true';

    const qb = this.dealerRepository
      .createQueryBuilder('dealer')
      .orderBy('dealer.createdAt', 'DESC');

    if (!includeHidden) {
      qb.where('dealer.isHidden = false');
    } else {
      qb.where('1=1');
    }

    if (query?.search) {
      const search = `%${String(query.search).toLowerCase()}%`;

      qb.andWhere(
        `
        LOWER(dealer.dealerName) LIKE :search
        OR LOWER(dealer.firmName) LIKE :search
        OR LOWER(dealer.phone) LIKE :search
        OR LOWER(dealer.gstNumber) LIKE :search
        OR LOWER(dealer.city) LIKE :search
        `,
        { search },
      );
    }

    if (query?.branchName) {
      qb.andWhere('LOWER(dealer.branchName) LIKE :branchName', {
        branchName: `%${String(query.branchName).toLowerCase()}%`,
      });
    }

    if (query?.status) {
      qb.andWhere('dealer.status = :status', { status: query.status });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  async getDealer(id: number) {
    const dealer = await this.dealerRepository.findOne({
      where: { id },
    });

    if (!dealer) {
      throw new NotFoundException('Dealer not found');
    }

    return dealer;
  }

  async updateDealer(id: number, body: any, user: any) {
    const dealer = await this.dealerRepository.findOne({
      where: { id },
    });

    if (!dealer) {
      throw new NotFoundException('Dealer not found');
    }

    dealer.dealerName = body.dealerName ?? dealer.dealerName;
    dealer.firmName = body.firmName ?? dealer.firmName;
    dealer.phone = body.phone ?? dealer.phone;
    dealer.email = body.email ?? dealer.email;
    dealer.gstNumber = body.gstNumber ?? dealer.gstNumber;
    dealer.branchName = body.branchName ?? dealer.branchName;
    dealer.city = body.city ?? dealer.city;
    dealer.address = body.address ?? dealer.address;
    dealer.creditEnabled =
      body.creditEnabled !== undefined
        ? Boolean(body.creditEnabled)
        : dealer.creditEnabled;
    dealer.creditLimit =
      body.creditLimit !== undefined
        ? Number(body.creditLimit || 0)
        : dealer.creditLimit;
    dealer.creditDays =
      body.creditDays !== undefined
        ? Number(body.creditDays || 0)
        : dealer.creditDays;
    dealer.status = body.status ?? dealer.status;

    return this.dealerRepository.save(dealer);
  }

  async hideDealer(id: number, body: any, user: any) {
    const dealer = await this.dealerRepository.findOne({
      where: { id },
    });

    if (!dealer) {
      throw new NotFoundException('Dealer not found');
    }

    dealer.isHidden = true;
    dealer.hiddenAt = new Date();
    dealer.hiddenBy = user?.id || null;
    dealer.hiddenByName = user?.name || user?.email || '';
    dealer.hiddenReason = body.hiddenReason || body.reason || '';

    return this.dealerRepository.save(dealer);
  }

  async restoreDealer(id: number, body: any, user: any) {
    const dealer = await this.dealerRepository.findOne({
      where: { id },
    });

    if (!dealer) {
      throw new NotFoundException('Dealer not found');
    }

    dealer.isHidden = false;
    dealer.restoredAt = new Date();
    dealer.restoredBy = user?.id || null;
    dealer.restoredByName = user?.name || user?.email || '';
    dealer.restoreReason = body.restoreReason || body.reason || '';

    return this.dealerRepository.save(dealer);
  }

  private applyOfficialBankAccountConfiguration(
  detail: DealerCompanyBankDetail,
  body: any,
  user: any,
) {
  const hasCompanyId =
    body?.companyId !== undefined;

  const hasOfficialFlag =
    body?.isOfficialCompanyAccount !== undefined;

  const currentCompanyId =
    detail.companyId ?? null;

  const currentOfficialFlag =
    detail.isOfficialCompanyAccount === true;

  let nextCompanyId = currentCompanyId;

  let nextOfficialFlag = currentOfficialFlag;

  if (hasCompanyId) {
    if (
      body.companyId === null ||
      body.companyId === ''
    ) {
      nextCompanyId = null;
    } else {
      const parsedCompanyId = Number(
        body.companyId,
      );

      if (
        !Number.isInteger(parsedCompanyId) ||
        parsedCompanyId <= 0
      ) {
        throw new BadRequestException(
          'Invalid company ID',
        );
      }

      nextCompanyId = parsedCompanyId;
    }
  }

  if (hasOfficialFlag) {
    if (
      typeof body.isOfficialCompanyAccount !==
      'boolean'
    ) {
      throw new BadRequestException(
        'Official company account must be true or false',
      );
    }

    nextOfficialFlag =
      body.isOfficialCompanyAccount;
  }

  const configurationChanged =
    nextCompanyId !== currentCompanyId ||
    nextOfficialFlag !== currentOfficialFlag;

  const role = String(
    user?.role || '',
  ).trim().toUpperCase();

  if (
    configurationChanged &&
    role !== 'OWNER'
  ) {
    throw new ForbiddenException(
      'Only OWNER can change official financial account configuration',
    );
  }

  if (
    nextOfficialFlag &&
    nextCompanyId == null
  ) {
    throw new BadRequestException(
      'Select a company for the official bank account',
    );
  }

  detail.companyId = nextCompanyId;

  detail.isOfficialCompanyAccount =
    nextOfficialFlag;
}

private validateOfficialBankAccountIdentityChange(
  detail: DealerCompanyBankDetail,
  body: any,
  user: any,
) {
  if (!detail.isOfficialCompanyAccount) {
    return;
  }

  const normalizeAccountNumber = (
    value: any,
  ) =>
    String(value || '').replace(/\s+/g, '');

  const normalizeText = (
    value: any,
  ) =>
    String(value || '').trim().toUpperCase();

  const accountNumberChanged =
    body?.accountNumber !== undefined &&
    normalizeAccountNumber(
      body.accountNumber,
    ) !==
      normalizeAccountNumber(
        detail.accountNumber,
      );

  const ifscChanged =
    body?.ifsc !== undefined &&
    normalizeText(body.ifsc) !==
      normalizeText(detail.ifsc);

  const accountHolderChanged =
    body?.accountName !== undefined &&
    normalizeText(body.accountName) !==
      normalizeText(detail.accountName);

  const bankNameChanged =
    body?.bankName !== undefined &&
    normalizeText(body.bankName) !==
      normalizeText(detail.bankName);

  const upiIdChanged =
    body?.upiId !== undefined &&
    normalizeText(body.upiId) !==
      normalizeText(detail.upiId);

  const activeStatusChanged =
    body?.isActive !== undefined &&
    body.isActive !== detail.isActive;

  const qrCodeChanged =
  body?.qrCodeUrl !== undefined &&
  String(body.qrCodeUrl ?? '').trim() !==
    String(detail.qrCodeUrl ?? '').trim();

const identityChanged =
  accountNumberChanged ||
  ifscChanged ||
  accountHolderChanged ||
  bankNameChanged ||
  upiIdChanged ||
  qrCodeChanged ||
  activeStatusChanged;

  const role = String(
    user?.role || '',
  ).trim().toUpperCase();

  if (
    identityChanged &&
    role !== 'OWNER'
  ) {
    throw new ForbiddenException(
      'Only OWNER can modify official company bank account details or status',
    );
  }
}

private getFinancialBankDetailSignature(
  detail: DealerCompanyBankDetail,
): string {
  return JSON.stringify({
    companyId: detail.companyId ?? null,

    isOfficialCompanyAccount:
      detail.isOfficialCompanyAccount === true,

    accountNumber: String(
      detail.accountNumber ?? '',
    ).replace(/\s+/g, ''),

    accountName: String(
      detail.accountName ?? '',
    ).trim(),

    bankName: String(
      detail.bankName ?? '',
    ).trim(),

    ifsc: String(
      detail.ifsc ?? '',
    ).trim().toUpperCase(),

    upiId: String(
      detail.upiId ?? '',
    ).trim(),

    isActive: detail.isActive === true,

    isHidden: detail.isHidden === true,
  });
}

  private async syncOfficialFinancialBankAccount(
  manager: EntityManager,
  detail: DealerCompanyBankDetail,
  user?: any,
) {
  const financialRepository =
    manager.getRepository(FinancialBankAccount);

  const companyRepository =
    manager.getRepository(ProjectVendorCompany);

  const linkedAccounts =
    await financialRepository.find({
      where: {
        sourceBankDetailId: detail.id,
      },
    });

  /*
   * Removing official designation must not
   * delete historical financial accounts.
   */
  if (!detail.isOfficialCompanyAccount) {
    for (const account of linkedAccounts) {
      account.isActive = false;

      if (user?.id != null) {
        account.updatedBy = Number(user.id);
      }

      if (user?.name) {
        account.updatedByName = String(user.name);
      }

      await financialRepository.save(account);
    }

    return;
  }

  const companyId = Number(detail.companyId);

  if (
    !Number.isInteger(companyId) ||
    companyId <= 0
  ) {
    throw new BadRequestException(
      'Select a valid company for the official bank account',
    );
  }

  const company = await companyRepository.findOne({
    where: {
      id: companyId,
    },
  });

  if (!company) {
    throw new NotFoundException(
      'Selected company not found',
    );
  }

  if (!company.isActive || company.isHidden) {
    throw new BadRequestException(
      'Selected company is not active',
    );
  }

  const accountNumber = String(
    detail.accountNumber || '',
  ).replace(/\s+/g, '');

  const accountHolderName = String(
    detail.accountName || '',
  ).trim();

  const bankName = String(
    detail.bankName || '',
  ).trim();

  const ifsc = String(
    detail.ifsc || '',
  ).trim().toUpperCase();

  const upiId = String(
    detail.upiId || '',
  ).trim();

  if (!accountNumber || !/^\d+$/.test(accountNumber)) {
    throw new BadRequestException(
      'A valid bank account number is required',
    );
  }

  if (!accountHolderName) {
    throw new BadRequestException(
      'Account holder name is required',
    );
  }

  if (!bankName) {
    throw new BadRequestException(
      'Bank name is required',
    );
  }

  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
    throw new BadRequestException(
      'A valid IFSC code is required',
    );
  }

  /*
   * Serialize financial account synchronization
   * to prevent concurrent duplicate registration.
   */

  /*
   * Match the permanent financial identity,
   * independently of the portal record ID.
   */
  let financialAccount =
    await financialRepository.findOne({
      where: {
        companyId,
        accountNumber,
      },
    });

  /*
   * Prevent another portal record from taking
   * ownership of an already linked account.
   */
  if (
    financialAccount &&
    financialAccount.sourceBankDetailId != null &&
    financialAccount.sourceBankDetailId !== detail.id
  ) {
    throw new BadRequestException(
      'This official bank account is already registered in Company Bank Details',
    );
  }

  /*
   * Do not allow the same bank account to be
   * registered under a different company.
   */
  const conflictingAccounts = await manager.query(
    `
      SELECT id
      FROM financial_bank_account
      WHERE "companyId" <> $1
        AND "accountNumber" = $2
        AND UPPER(TRIM(ifsc)) = $3
      LIMIT 1
    `,
    [
      companyId,
      accountNumber,
      ifsc,
    ],
  );

  if (conflictingAccounts.length > 0) {
    throw new BadRequestException(
      'This bank account is already associated with another company',
    );
  }

  if (
    financialAccount &&
    financialAccount.ifsc &&
    financialAccount.ifsc.trim().toUpperCase() !== ifsc
  ) {
    throw new BadRequestException(
      'The IFSC differs from the registered financial account. Account identity requires review.',
    );
  }

  /*
   * Register the selected company for
   * financial reporting automatically.
   */
  if (!company.isFinancialEntity) {
    await companyRepository.update(
      companyId,
      {
        isFinancialEntity: true,
      },
    );
  }

  /*
   * Preserve older account identities if
   * the portal account number is replaced.
   */
  for (const account of linkedAccounts) {
    if (
      financialAccount &&
      account.id === financialAccount.id
    ) {
      continue;
    }

    account.isActive = false;

    if (user?.id != null) {
      account.updatedBy = Number(user.id);
    }

    if (user?.name) {
      account.updatedByName = String(user.name);
    }

    await financialRepository.save(account);
  }

  const displayName = [
    company.companyName,
    bankName,
    accountNumber.slice(-4),
  ].join(' - ');

  if (!financialAccount) {
    financialAccount = financialRepository.create({
      companyId,
      accountNumber,
      sourceBankDetailId: detail.id,
    });

    if (user?.id != null) {
      financialAccount.createdBy = Number(user.id);
    }

    if (user?.name) {
      financialAccount.createdByName =
        String(user.name);
    }
  }

  financialAccount.displayName = displayName;
  financialAccount.bankName = bankName;
  financialAccount.accountHolderName =
    accountHolderName;

  financialAccount.ifsc = ifsc;
  financialAccount.upiId = upiId;

  financialAccount.sourceBankDetailId =
    detail.id;

  /*
   * Customer and Dealer visibility flags
   * deliberately have no financial impact.
   */
  financialAccount.isActive =
    detail.isActive && !detail.isHidden;

  if (user?.id != null) {
    financialAccount.updatedBy = Number(user.id);
  }

  if (user?.name) {
    financialAccount.updatedByName =
      String(user.name);
  }

  await financialRepository.save(
    financialAccount,
  );
}

   async createBankDetail(body: any, user: any) {
  return this.bankDetailRepository.manager.transaction(
    async (manager) => {
      await manager.query(`
        SELECT pg_advisory_xact_lock(417129, 1)
      `);

      const repository =
        manager.getRepository(
          DealerCompanyBankDetail,
        );

      const accountName = String(
        body.accountName || '',
      ).trim();

      if (!accountName) {
        throw new BadRequestException(
          'Account name is required',
        );
      }

      const bankDetail = repository.create({
        accountName,

        bankName: body.bankName || '',

        accountNumber:
          body.accountNumber || '',

        ifsc: body.ifsc || '',

        upiId: body.upiId || '',

        qrCodeUrl: body.qrCodeUrl || '',

        isActive:
          body.isActive !== undefined
            ? Boolean(body.isActive)
            : true,

        visibleToDealer:
          body.visibleToDealer !== undefined
            ? Boolean(body.visibleToDealer)
            : true,

        visibleToCustomer:
          body.visibleToCustomer !== undefined
            ? Boolean(body.visibleToCustomer)
            : false,

        isHidden: false,

        companyId: null,

        isOfficialCompanyAccount: false,
      });

      this.applyOfficialBankAccountConfiguration(
        bankDetail,
        body,
        user,
      );

      const savedDetail =
        await repository.save(bankDetail);

      await this.syncOfficialFinancialBankAccount(
        manager,
        savedDetail,
        user,
      );

      return savedDetail;
    },
  );
}

  async listBankDetails() {
  return this.bankDetailRepository.find({
    where: { isHidden: false } as any,
    order: { createdAt: 'DESC' },
  });
}

  async updateBankDetail(
  id: number,
  body: any,
  user: any,
) {
  return this.bankDetailRepository.manager.transaction(
    async (manager) => {
      await manager.query(`
        SELECT pg_advisory_xact_lock(417129, 1)
      `);

      const repository =
        manager.getRepository(
          DealerCompanyBankDetail,
        );

      const bankDetail =
        await repository.findOne({
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!bankDetail) {
        throw new NotFoundException(
          'Bank detail not found',
        );
      }

      const previousFinancialSignature =
  this.getFinancialBankDetailSignature(
    bankDetail,
  );

      this.validateOfficialBankAccountIdentityChange(
        bankDetail,
        body,
        user,
      );

      this.applyOfficialBankAccountConfiguration(
        bankDetail,
        body,
        user,
      );

      bankDetail.accountName =
        body.accountName ??
        bankDetail.accountName;

      bankDetail.bankName =
        body.bankName ??
        bankDetail.bankName;

      bankDetail.accountNumber =
        body.accountNumber ??
        bankDetail.accountNumber;

      bankDetail.ifsc =
        body.ifsc ??
        bankDetail.ifsc;

      bankDetail.upiId =
        body.upiId ??
        bankDetail.upiId;

      bankDetail.qrCodeUrl =
        body.qrCodeUrl ??
        bankDetail.qrCodeUrl;

      bankDetail.isActive =
        body.isActive !== undefined
          ? Boolean(body.isActive)
          : bankDetail.isActive;

      bankDetail.visibleToDealer =
        body.visibleToDealer !== undefined
          ? Boolean(body.visibleToDealer)
          : bankDetail.visibleToDealer;

      bankDetail.visibleToCustomer =
        body.visibleToCustomer !== undefined
          ? Boolean(body.visibleToCustomer)
          : bankDetail.visibleToCustomer;

      const savedDetail =
        await repository.save(bankDetail);

      if (
  previousFinancialSignature !==
  this.getFinancialBankDetailSignature(
    savedDetail,
  )
) {
  await this.syncOfficialFinancialBankAccount(
    manager,
    savedDetail,
    user,
  );
}

      return savedDetail;
    },
  );
}

  async listCompanyBankDetails(query: any) {
  const showInactive = query?.showInactive === 'true';
  const showHidden = query?.showHidden === 'true';

  const where: any = {};

  if (!showInactive) {
    where.isActive = true;
  }

  if (!showHidden) {
    where.isHidden = false;
  }

  return this.bankDetailRepository.find({
    where,
    order: { createdAt: 'DESC' } as any,
  });
}

async saveCompanyBankDetail(
  body: any,
  user?: any,
) {
  return this.bankDetailRepository.manager.transaction(
    async (manager) => {
      await manager.query(`
        SELECT pg_advisory_xact_lock(417129, 1)
      `);

      const repository =
        manager.getRepository(
          DealerCompanyBankDetail,
        );

      let detail: DealerCompanyBankDetail;

      if (body?.id) {
        const existing =
          await repository.findOne({
            where: {
              id: Number(body.id),
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!existing) {
          throw new NotFoundException(
            'Bank detail not found',
          );
        }

        detail = existing;
      } else {
        detail = repository.create({
          companyId: null,
          isOfficialCompanyAccount: false,
          isActive: true,
          visibleToDealer: true,
          visibleToCustomer: false,
          isHidden: false,
        });
      }

      const isNewBankDetail = !detail.id;

const previousFinancialSignature =
  this.getFinancialBankDetailSignature(
    detail,
  );

      const effectiveBody = {
        ...body,

        accountName:
          body.accountName ??
          detail.accountName ??
          '',

        bankName:
          body.bankName ??
          detail.bankName ??
          '',

        accountNumber:
          body.accountNumber ??
          detail.accountNumber ??
          '',

        ifsc:
          body.ifsc ??
          detail.ifsc ??
          '',

        upiId:
          body.upiId ??
          detail.upiId ??
          '',

        isActive:
          body.isActive !== undefined
            ? Boolean(body.isActive)
            : detail.isActive,
      };

      this.validateOfficialBankAccountIdentityChange(
        detail,
        effectiveBody,
        user,
      );

      this.applyOfficialBankAccountConfiguration(
        detail,
        body,
        user,
      );

      if (
        detail.isOfficialCompanyAccount &&
        detail.isHidden &&
        String(user?.role || '')
          .trim()
          .toUpperCase() !== 'OWNER'
      ) {
        throw new ForbiddenException(
          'Only OWNER can restore an official company bank account',
        );
      }

      detail.accountName =
        effectiveBody.accountName;

      detail.bankName =
        effectiveBody.bankName;

      detail.accountNumber =
        effectiveBody.accountNumber;

      detail.ifsc =
        effectiveBody.ifsc;

      detail.upiId =
        effectiveBody.upiId;

      detail.qrCodeUrl =
        body.qrCodeUrl ??
        detail.qrCodeUrl ??
        '';

      detail.isActive =
        effectiveBody.isActive;

      detail.visibleToDealer =
        body.visibleToDealer !== undefined
          ? Boolean(body.visibleToDealer)
          : detail.visibleToDealer;

      detail.visibleToCustomer =
        body.visibleToCustomer !== undefined
          ? Boolean(body.visibleToCustomer)
          : detail.visibleToCustomer;

      detail.isHidden = false;

      const savedDetail =
        await repository.save(detail);

     if (
  isNewBankDetail ||
  previousFinancialSignature !==
    this.getFinancialBankDetailSignature(
      savedDetail,
    )
) {
  await this.syncOfficialFinancialBankAccount(
    manager,
    savedDetail,
    user,
  );
}

      return savedDetail;
    },
  );
}

private async setCompanyBankDetailActiveStatus(
  id: number,
  isActive: boolean,
  user: any,
) {
  return this.bankDetailRepository.manager.transaction(
    async (manager) => {
      await manager.query(`
        SELECT pg_advisory_xact_lock(417129, 1)
      `);

      const repository =
        manager.getRepository(
          DealerCompanyBankDetail,
        );

      const detail =
        await repository.findOne({
          where: { id },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!detail) {
        throw new NotFoundException(
          'Bank detail not found',
        );
      }

      const previousFinancialSignature =
  this.getFinancialBankDetailSignature(
    detail,
  );

      this.validateOfficialBankAccountIdentityChange(
        detail,
        { isActive },
        user,
      );

      detail.isActive = isActive;

      const savedDetail =
        await repository.save(detail);

     if (
  previousFinancialSignature !==
  this.getFinancialBankDetailSignature(
    savedDetail,
  )
) {
  await this.syncOfficialFinancialBankAccount(
    manager,
    savedDetail,
    user,
  );
}

      return savedDetail;
    },
  );
}

async activateCompanyBankDetail(
  id: number,
  user: any,
) {
  return this.setCompanyBankDetailActiveStatus(
    id,
    true,
    user,
  );
}

async deactivateCompanyBankDetail(
  id: number,
  user: any,
) {
  return this.setCompanyBankDetailActiveStatus(
    id,
    false,
    user,
  );
}

async getCustomerVisibleCompanyBankDetails() {
  return this.bankDetailRepository.find({
    where: {
      isActive: true,
      isHidden: false,
      visibleToCustomer: true,
    } as any,
    order: { createdAt: 'DESC' } as any,
  });
}

    async listInternalDealerComplaints(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(
    Number(query?.limit || 20),
    100,
  );
  const skip = (page - 1) * limit;

  const qb =
    this.dealerComplaintRepository
      .createQueryBuilder('complaint')

      /*
       * Dealer complaint stores dealerId,
       * while dealer name/city live in Dealer.
       *
       * Join Dealer here so Trading UI gets
       * the current dealer information.
       */
      .leftJoin(
        Dealer,
        'dealer',
        'dealer.id = complaint.dealerId',
      )

      .select([
        'complaint',
      ])

      .addSelect(
        'dealer.dealerName',
        'dealerName',
      )

      .addSelect(
        'dealer.city',
        'dealerCity',
      )

      .orderBy(
        'complaint.createdAt',
        'DESC',
      );

  /*
   * Exact dealer filter.
   */
  if (query?.dealerId) {
    qb.andWhere(
      'complaint.dealerId = :dealerId',
      {
        dealerId: Number(
          query.dealerId,
        ),
      },
    );
  }

  /*
   * City filter.
   *
   * Case-insensitive exact match after trim,
   * so KOTA / Kota / kota behave consistently.
   */
  if (query?.city) {
    qb.andWhere(
      `
      LOWER(TRIM(COALESCE(dealer.city, ''))) =
      LOWER(TRIM(:city))
      `,
      {
        city: String(
          query.city,
        ).trim(),
      },
    );
  }

  if (query?.dealerOrderId) {
    qb.andWhere(
      'complaint.dealerOrderId = :dealerOrderId',
      {
        dealerOrderId: Number(
          query.dealerOrderId,
        ),
      },
    );
  }

  if (query?.status) {
    qb.andWhere(
      'complaint.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query?.search) {
    const search =
      `%${String(
        query.search,
      )
        .trim()
        .toLowerCase()}%`;

    qb.andWhere(
      `
      (
        LOWER(COALESCE(complaint.subject, '')) LIKE :search
        OR
        LOWER(COALESCE(complaint.description, '')) LIKE :search
        OR
        LOWER(COALESCE(dealer.dealerName, '')) LIKE :search
        OR
        LOWER(COALESCE(dealer.city, '')) LIKE :search
      )
      `,
      {
        search,
      },
    );
  }

  /*
   * getRawAndEntities is required because
   * dealerName/dealerCity are selected from
   * the joined Dealer table, not Complaint.
   */
  this.complaintFeedbackService.applyFeedbackFilter(
    qb,
    ComplaintFeedbackType.DEALER,
    query?.feedbackStatus,
  );

  const total =
    await qb.getCount();

  const result =
    await qb
      .skip(skip)
      .take(limit)
      .getRawAndEntities();

  const data =
    result.entities.map(
      (complaint: any, index: number) => {
        const raw =
          result.raw[index] || {};

        return {
          ...complaint,

          dealerName:
            raw.dealerName ||
            '',

          dealerCity:
            raw.dealerCity ||
            '',
        };
      },
    );

  const feedbackData =
    await this.complaintFeedbackService.attachFeedbackHistory(
      ComplaintFeedbackType.DEALER,
      data,
    );

  return {
    data: feedbackData,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

  async updateInternalDealerComplaint(id: number, body: any, user: any) {
    const { savedComplaint, feedbackId } =
      await this.dealerComplaintRepository.manager.transaction(
        async (manager) => {
          const repository = manager.getRepository(DealerComplaint);

          const complaint = await repository.findOne({
            where: { id },
            lock: { mode: 'pessimistic_write' },
          });

          if (!complaint) {
            throw new NotFoundException('Dealer complaint not found');
          }

          const oldStatus = complaint.status;

          complaint.status = body.status || complaint.status;

          if (body.adminRemarks !== undefined) {
            complaint.adminRemarks = body.adminRemarks || '';
          }

          if (
            body.adminRemarks !== undefined ||
            oldStatus !== complaint.status
          ) {
            complaint.lastResponseBy = user?.id || null;
            complaint.lastResponseByName =
              user?.name || user?.email || '';
            complaint.lastResponseAt = new Date();
          }

          const savedComplaint = await repository.save(complaint);

          let feedbackId: number | null = null;

          if (
            oldStatus !== 'RESOLVED' &&
            savedComplaint.status === 'RESOLVED'
          ) {
            feedbackId =
              await this.complaintFeedbackService.createResolutionFeedback(
                manager,
                {
                  complaintType: ComplaintFeedbackType.DEALER,
                  complaintId: savedComplaint.id,
                  recipientId: savedComplaint.dealerId,
                  resolvedBy: user?.id || user?.userId || user?.sub || null,
                  resolvedByName: user?.name || user?.email || null,
                  resolvedAt: new Date(),
                },
              );
          }

          return { savedComplaint, feedbackId };
        },
      );

    await this.complaintFeedbackService.dispatchResolutionFeedback(
      feedbackId,
    );

    const dealer = await this.dealerRepository.findOne({
      where: { id: savedComplaint.dealerId },
    });

    if (dealer) {
      const notification = this.dealerNotificationRepository.create({
        dealerId: dealer.id,
        dealerName: dealer.dealerName,
        title: 'Complaint Updated',
        message: `Your complaint #${savedComplaint.id} status is now ${savedComplaint.status}.${
  savedComplaint.adminRemarks
    ? ` Response: ${savedComplaint.adminRemarks}`
    : ''
}`,
        notificationType: 'DEALER_COMPLAINT_STATUS',
        createdBy: user?.id || null,
        createdByName: user?.name || user?.email || '',
      });

      await this.dealerNotificationRepository.save(notification);
    }

    return savedComplaint;
  }

    async generateDealerFinalInvoice(orderId: number, user: any) {
    const order = await this.dealerOrderRepository.findOne({
      where: { id: orderId, isHidden: false },
    });

    if (!order) {
      throw new NotFoundException('Dealer order not found');
    }

    const orderItems = await this.dealerOrderItemRepository.find({
      where: { dealerOrderId: order.id },
      order: { createdAt: 'ASC' },
    });

    const acceptedItems = orderItems.filter(
      (item) => Number(item.acceptedQuantity || 0) > 0,
    );

    if (!acceptedItems.length) {
      throw new BadRequestException(
        'No accepted material found for final invoice',
      );
    }

    let subtotalAmount = 0;
    let discountAmount = 0;
    let gstAmount = 0;
    let totalAmount = 0;

    const invoice = new ProjectFinalInvoice();

    invoice.projectId = 0;
    invoice.invoiceType = 'DEALER';
    invoice.dealerId = order.dealerId;
    invoice.dealerName = order.dealerName;
    invoice.dealerPhone = order.dealerPhone;
    invoice.dealerGstNumber = order.dealerGstNumber;
    invoice.dealerAddress = order.dealerAddress;
    invoice.invoiceNumber = `DINV-${order.id}`;
    invoice.status = ProjectFinalInvoiceStatus.GENERATED;
    invoice.invoiceDate = new Date();
    invoice.dueDate = order.creditDueDate || null;
    invoice.remarks = order.remarks || '';
    invoice.createdBy = user?.id || null;
    invoice.createdByName = user?.name || user?.email || '';
    invoice.createdByRole = Array.isArray(user?.roles)
      ? user.roles.join(', ')
      : '';

    const savedInvoice = await this.finalInvoiceRepository.save(invoice);

    for (const item of acceptedItems) {
      const acceptedQuantity = Number(item.acceptedQuantity || 0);
      const finalRate = Number(item.sellingRate || 0);
      const itemDiscount = Number(item.discountAmount || 0);
      const itemSubtotal = acceptedQuantity * finalRate;
      const itemGst =
        ((itemSubtotal - itemDiscount) * Number(item.gstPercent || 0)) / 100;
      const itemTotal = itemSubtotal - itemDiscount + itemGst;

      subtotalAmount += itemSubtotal;
      discountAmount += itemDiscount;
      gstAmount += itemGst;
      totalAmount += itemTotal;

      const invoiceItem = this.finalInvoiceItemRepository.create({
        finalInvoiceId: savedInvoice.id,
        materialId: item.materialId,
        itemName: item.materialName,
        category: item.category,
        brand: item.brand,
        unit: item.unit,
        hsnCode: item.hsnCode,
        quantity: acceptedQuantity,
        finalRate,
        gstPercent: Number(item.gstPercent || 0),
        discountAmount: itemDiscount,
        subtotalAmount: itemSubtotal,
        gstAmount: itemGst,
        totalAmount: itemTotal,
        remarks: item.remarks || '',
      } as any);

      await this.finalInvoiceItemRepository.save(invoiceItem);
    }

    if (
  order.deliveryMode === 'DELIVERY' &&
  Number(order.deliveryCharge || 0) <= 0
) {
  throw new BadRequestException(
    'Please confirm delivery charge before generating final invoice',
  );
}

const deliveryCharge = Number(order.deliveryCharge || 0);

if (deliveryCharge > 0) {
  subtotalAmount += deliveryCharge;
  totalAmount += deliveryCharge;

  const deliveryItem = this.finalInvoiceItemRepository.create({
    finalInvoiceId: savedInvoice.id,
    materialId: 0,
    itemName: `Delivery Charge (${Number(order.deliveryDistanceKm || 0)} KM)`,
    category: 'DELIVERY',
    brand: '',
    unit: 'SERVICE',
    hsnCode: '',
    quantity: 1,
    finalRate: deliveryCharge,
    gstPercent: 0,
    discountAmount: 0,
    subtotalAmount: deliveryCharge,
    gstAmount: 0,
    totalAmount: deliveryCharge,
    remarks: order.deliveryAddress || '',
  } as any);

  await this.finalInvoiceItemRepository.save(deliveryItem);
}

    savedInvoice.subtotalAmount = subtotalAmount;
    savedInvoice.discountAmount = discountAmount;
    savedInvoice.gstAmount = gstAmount;
    savedInvoice.totalAmount = totalAmount;
    savedInvoice.paidAmount = Number(order.paidAmount || 0);
    savedInvoice.pendingAmount = Math.max(
      totalAmount - Number(order.paidAmount || 0),
      0,
    );

    await this.finalInvoiceRepository.save(savedInvoice);

    order.totalAmount = totalAmount;
    order.pendingAmount = Math.max(totalAmount - Number(order.paidAmount || 0), 0);

    await this.dealerOrderRepository.save(order);

    const portalDealer =
  await this.resolvePortalDealerFromBusinessDealerId(
    Number(
      order.dealerId,
    ),
  );

if (portalDealer) {
  const notification =
    this.dealerNotificationRepository
      .create({
        /*
         * Notification always belongs
         * to portal Dealer.id.
         */
        dealerId:
          portalDealer.id,

        dealerName:
          portalDealer.dealerName,

        title:
          'Final Invoice Generated',

        message:
          `Final Invoice ${savedInvoice.invoiceNumber} generated for order ${order.orderNumber}.`,

        notificationType:
          'DEALER_FINAL_INVOICE_GENERATED',

        createdBy:
          user?.id ||
          user?.userId ||
          null,

        createdByName:
          user?.name ||
          user?.email ||
          '',
      });

  await this
    .dealerNotificationRepository
    .save(
      notification,
    );
}

        await this.projectService.sendDealerInvoiceWhatsapp(
      Number(order.id),
      Number(savedInvoice.id),
      'FINAL',
    );

    return {
      invoice: savedInvoice,
      message: 'Dealer Final Invoice generated successfully',
    };
  }

    async getDealerOrderProformaInvoice(
  dealerId: number,
  orderId: number,
) {
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  const order =
    detail.order;

  const invoice =
    await this.proformaInvoiceRepository
      .createQueryBuilder('invoice')
      .where(
        'invoice.invoiceType = :invoiceType',
        {
          invoiceType:
            'DEALER',
        },
      )
      .andWhere(
        'invoice.isHidden = false',
      )
      .andWhere(
        'invoice.dealerId = :dealerId',
        {
          dealerId:
            Number(
              order.dealerId,
            ),
        },
      )
      .andWhere(
        `(
          invoice.invoiceNumber = :invoiceNumber
          OR invoice.remarks LIKE :remarks
        )`,
        {
          invoiceNumber:
            `DPI-${order.id}`,

          remarks:
            `%Generated from dealer order ${
              order.orderNumber ||
              `DO-${order.id}`
            }%`,
        },
      )
      .orderBy(
        'invoice.createdAt',
        'DESC',
      )
      .getOne();

  if (!invoice) {
    throw new NotFoundException(
      'Dealer Proforma Invoice not found',
    );
  }

  const items =
    await this.proformaInvoiceItemRepository
      .find({
        where: {
          proformaInvoiceId:
            invoice.id,
        } as any,

        order: {
          createdAt:
            'ASC',
        } as any,
      });

  return {
    order,
    invoice,
    items,
  };
}

  async getDealerOrderFinalInvoice(
  dealerId: number,
  orderId: number,
) {
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  const order =
    detail.order;

  const orderText =
    order.orderNumber ||
    `DO-${order.id}`;

  const searchText =
    `Generated from dealer order ${orderText}`;

  const invoice =
    await this.finalInvoiceRepository
      .createQueryBuilder(
        'invoice',
      )
      .where(
        'invoice.invoiceType = :invoiceType',
        {
          invoiceType:
            'DEALER',
        },
      )
      .andWhere(
        'invoice.isHidden = false',
      )
      .andWhere(
        `(
          invoice.dealerId = :dealerId
          OR
          (
            NULLIF(
              TRIM(
                COALESCE(
                  invoice.dealerPhone,
                  ''
                )
              ),
              ''
            ) IS NOT NULL

            AND

            TRIM(
              COALESCE(
                invoice.dealerPhone,
                ''
              )
            )
            =
            TRIM(
              :dealerPhone
            )
          )
          OR
          (
            NULLIF(
              UPPER(
                TRIM(
                  COALESCE(
                    invoice.dealerGstNumber,
                    ''
                  )
                )
              ),
              ''
            ) IS NOT NULL

            AND

            UPPER(
              TRIM(
                COALESCE(
                  invoice.dealerGstNumber,
                  ''
                )
              )
            )
            =
            UPPER(
              TRIM(
                :dealerGstNumber
              )
            )
          )
        )`,
        {
          dealerId:
            Number(
              order.dealerId,
            ),

          dealerPhone:
            String(
              order.dealerPhone ||
              '',
            ).trim(),

          dealerGstNumber:
            String(
              order.dealerGstNumber ||
              '',
            ).trim(),
        },
      )
      .andWhere(
        `(
          invoice.invoiceNumber = :legacyInvoiceNumber
          OR invoice.remarks LIKE :remarks
        )`,
        {
          legacyInvoiceNumber:
            `DINV-${order.id}`,

          remarks:
            `%${searchText}%`,
        },
      )
      .orderBy(
        'invoice.createdAt',
        'DESC',
      )
      .getOne();

  if (!invoice) {
    throw new NotFoundException(
      'Dealer Final Invoice not found',
    );
  }

  const items =
    await this.finalInvoiceItemRepository
      .find({
        where: {
          finalInvoiceId:
            invoice.id,
        } as any,

        order: {
          createdAt:
            'ASC',
        } as any,
      });

  return {
    order,
    invoice,
    items,
  };
}

    async getDealerAnalytics(
  dealerId: number,
) {
  const identity =
    await this.getDealerIdentity(
      dealerId,
    );

  const dealer =
    identity.dealer;

  const orders =
    await this.dealerOrderRepository
      .createQueryBuilder('order')
      .where(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .orderBy(
        'order.createdAt',
        'DESC',
      )
      .getMany();

  const orderIds =
    orders.map(
      (order) =>
        Number(order.id),
    );

  /*
   * Prefer relationship through order.
   *
   * This avoids losing old payments whose
   * dealerId used the previous namespace.
   */
  const payments =
    orderIds.length
      ? await this.dealerPaymentRepository
          .createQueryBuilder(
            'payment',
          )
          .where(
            'payment.dealerOrderId IN (:...orderIds)',
            {
              orderIds,
            },
          )
          .orderBy(
            'payment.createdAt',
            'DESC',
          )
          .getMany()
      : [];

  const monthlyRequirements =
    await this
      .dealerMonthlyRequirementRepository
      .createQueryBuilder(
        'requirement',
      )
      .where(
        'requirement.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'requirement.isHidden = false',
      )
      .orderBy(
        'requirement.createdAt',
        'DESC',
      )
      .getMany();

  const totalOrderValue =
    orders.reduce(
      (sum, order) =>
        sum +
        Number(
          order.totalAmount || 0,
        ),
      0,
    );

  const paidAmount =
    orders.reduce(
      (sum, order) =>
        sum +
        Number(
          order.paidAmount || 0,
        ),
      0,
    );

  const pendingAmount =
    orders.reduce(
      (sum, order) =>
        sum +
        Number(
          order.pendingAmount || 0,
        ),
      0,
    );

  const creditPendingAmount =
    orders
      .filter(
        (order) =>
          order.paymentType ===
          ProjectDealerPaymentType.CREDIT,
      )
      .reduce(
        (sum, order) =>
          sum +
          Number(
            order.pendingAmount || 0,
          ),
        0,
      );

  const ordersByStatus =
    orders.reduce(
      (
        acc: any,
        order: any,
      ) => {
        acc[order.status] =
          (
            acc[
              order.status
            ] || 0
          ) + 1;

        return acc;
      },
      {},
    );

  const paymentsByStatus =
    payments.reduce(
      (
        acc: any,
        payment: any,
      ) => {
        acc[payment.status] =
          (
            acc[
              payment.status
            ] || 0
          ) + 1;

        return acc;
      },
      {},
    );

  const monthlyRequirementSummary =
    monthlyRequirements.reduce(
      (
        acc: any,
        item: any,
      ) => {
        const key =
          item.requirementMonth ||
          'UNKNOWN';

        if (!acc[key]) {
          acc[key] = {
            requirementMonth:
              key,

            totalMaterials:
              0,

            totalExpectedQuantity:
              0,
          };
        }

        acc[key].totalMaterials +=
          1;

        acc[key]
          .totalExpectedQuantity +=
          Number(
            item.expectedQuantity ||
              0,
          );

        return acc;
      },
      {},
    );

  return {
    dealer,

    totalOrders:
      orders.length,

    totalOrderValue,

    paidAmount,

    pendingAmount,

    creditPendingAmount,

    totalPayments:
      payments.length,

    totalMonthlyRequirements:
      monthlyRequirements.length,

    ordersByStatus,

    paymentsByStatus,

    monthlyRequirementSummary:
      Object.values(
        monthlyRequirementSummary,
      ),

    recentOrders:
      orders.slice(
        0,
        10,
      ),

    recentPayments:
      payments.slice(
        0,
        10,
      ),
  };
}

      async generateDealerProformaInvoicePdf(
  dealerId: number,
  invoiceId: number,
  res: any,
) {
  const portalDealer =
    await this
      .dealerRepository
      .findOne({
        where: {
          id:
            Number(
              dealerId,
            ),
          isHidden:
            false,
        },
      });

  if (!portalDealer) {
    throw new UnauthorizedException(
      'Dealer portal access not found',
    );
  }

  const invoiceData: any =
    await this
      .projectService
      .getProformaInvoiceById(
        invoiceId,
      );

  if (!invoiceData?.id) {
    throw new NotFoundException(
      'Proforma invoice not found',
    );
  }

  const portalPhone =
    String(
      portalDealer.phone ||
        '',
    ).trim();

  const portalGst =
    String(
      portalDealer.gstNumber ||
        '',
    ).trim();

  const invoicePhone =
    String(
      invoiceData.dealerPhone ||
        '',
    ).trim();

  const invoiceGst =
    String(
      invoiceData.dealerGstNumber ||
        '',
    ).trim();

  const phoneMatches =
    Boolean(
      portalPhone &&
        invoicePhone,
    ) &&
    portalPhone ===
      invoicePhone;

  const gstMatches =
    Boolean(
      portalGst &&
        invoiceGst,
    ) &&
    portalGst
      .toUpperCase() ===
      invoiceGst
        .toUpperCase();

  if (
    !phoneMatches &&
    !gstMatches
  ) {
    throw new UnauthorizedException(
      'This invoice does not belong to dealer',
    );
  }

  return this
    .projectService
    .generateProformaInvoicePdf(
      invoiceId,
      res,
    );
}

  async generateDealerFinalInvoicePdf(
  dealerId: number,
  invoiceId: number,
  res: any,
) {
  const portalDealer =
    await this
      .dealerRepository
      .findOne({
        where: {
          id:
            Number(
              dealerId,
            ),
          isHidden:
            false,
        },
      });

  if (!portalDealer) {
    throw new UnauthorizedException(
      'Dealer portal access not found',
    );
  }

  const invoiceData: any =
    await this
      .projectService
      .getFinalInvoiceById(
        invoiceId,
      );

  if (!invoiceData?.id) {
    throw new NotFoundException(
      'Final invoice not found',
    );
  }

  const portalPhone =
    String(
      portalDealer.phone ||
        '',
    ).trim();

  const portalGst =
    String(
      portalDealer.gstNumber ||
        '',
    ).trim();

  const invoicePhone =
    String(
      invoiceData.dealerPhone ||
        '',
    ).trim();

  const invoiceGst =
    String(
      invoiceData.dealerGstNumber ||
        '',
    ).trim();

  const phoneMatches =
    Boolean(
      portalPhone &&
        invoicePhone,
    ) &&
    portalPhone ===
      invoicePhone;

  const gstMatches =
    Boolean(
      portalGst &&
        invoiceGst,
    ) &&
    portalGst
      .toUpperCase() ===
      invoiceGst
        .toUpperCase();

  if (
    !phoneMatches &&
    !gstMatches
  ) {
    throw new UnauthorizedException(
      'This invoice does not belong to dealer',
    );
  }

  return this
    .projectService
    .generateFinalInvoicePdf(
      invoiceId,
      res,
    );
}

        async getDealerOrderInvoicesForPortal(
  dealerId: number,
  orderId: number,
) {
  /*
   * First verify that this logged-in portal dealer
   * owns the order using our legacy + canonical
   * compatibility logic.
   */
  const detail =
    await this.getDealerOrderDetail(
      dealerId,
      orderId,
    );

  const order =
    detail.order;

  /*
   * IMPORTANT:
   * Use the dealer ID actually stored on this order.
   *
   * Old order:
   *   order.dealerId = Dealer.id
   *
   * New order:
   *   order.dealerId = ProjectVendor.id
   */
  const orderDealerId =
    Number(
      order.dealerId,
    );

  const orderText =
    order.orderNumber ||
    `DO-${order.id}`;

  const searchText =
    `Generated from dealer order ${orderText}`;

  const proformaInvoices =
    await this.proformaInvoiceRepository
      .createQueryBuilder('pi')
      .where(
        'pi.dealerId = :dealerId',
        {
          dealerId:
            orderDealerId,
        },
      )
      .andWhere(
        'pi.invoiceType = :invoiceType',
        {
          invoiceType:
            'DEALER',
        },
      )
      .andWhere(
        'pi.isHidden = false',
      )
      .andWhere(
        `(
          pi.invoiceNumber = :invoiceNumber
          OR pi.remarks LIKE :remarks
        )`,
        {
          invoiceNumber:
            `DPI-${order.id}`,

          remarks:
            `%${searchText}%`,
        },
      )
      .orderBy(
        'pi.createdAt',
        'DESC',
      )
      .getMany();

  const finalInvoices =
    await this.finalInvoiceRepository
      .createQueryBuilder(
        'invoice',
      )
      .where(
        'invoice.invoiceType = :invoiceType',
        {
          invoiceType:
            'DEALER',
        },
      )
      .andWhere(
        'invoice.isHidden = false',
      )
      .andWhere(
  `(
    invoice.invoiceNumber = :invoiceNumber
    OR invoice.remarks LIKE :remarks
  )`,
  {
    invoiceNumber:
      `DINV-${order.id}`,

    remarks:
      `%${searchText}%`,
  },
)
      .andWhere(
        `(
          invoice.dealerId = :dealerId
          OR
          (
            NULLIF(
              TRIM(
                COALESCE(
                  invoice.dealerPhone,
                  ''
                )
              ),
              ''
            ) IS NOT NULL

            AND

            TRIM(
              COALESCE(
                invoice.dealerPhone,
                ''
              )
            )
            =
            TRIM(
              :dealerPhone
            )
          )
          OR
          (
            NULLIF(
              UPPER(
                TRIM(
                  COALESCE(
                    invoice.dealerGstNumber,
                    ''
                  )
                )
              ),
              ''
            ) IS NOT NULL

            AND

            UPPER(
              TRIM(
                COALESCE(
                  invoice.dealerGstNumber,
                  ''
                )
              )
            )
            =
            UPPER(
              TRIM(
                :dealerGstNumber
              )
            )
          )
        )`,
        {
          dealerId:
            orderDealerId,

          dealerPhone:
            String(
              order.dealerPhone ||
              '',
            ).trim(),

          dealerGstNumber:
            String(
              order.dealerGstNumber ||
              '',
            ).trim(),
        },
      )
      .orderBy(
        'invoice.createdAt',
        'DESC',
      )
      .getMany();

  return {
    proformaInvoices,
    finalInvoices,
  };
}

async initiateDealerOrderIciciPayment(
  dealerId: number,
  orderId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  /*
   * Portal identity comes only from JWT dealerId.
   */
  const identity =
    await this.getDealerIdentity(
      Number(dealerId),
    );

  const dealer =
    identity.dealer;

  /*
   * Every NEW shared dealer payment must use
   * canonical ProjectVendor.id.
   *
   * This matches createDealerPayment().
   */
  if (
    !identity.projectVendorId
  ) {
    throw new BadRequestException(
      'Dealer portal account is not linked to Trading dealer master. Please contact admin.',
    );
  }

  const resolvedOrderId =
    Number(orderId || 0);

  if (
    !Number.isInteger(
      resolvedOrderId,
    ) ||
    resolvedOrderId <= 0
  ) {
    throw new BadRequestException(
      'Valid dealer order is required',
    );
  }

  /*
   * SECURITY:
   *
   * Order must belong to this dealer's
   * canonical business identity.
   */
  const order =
    await this.dealerOrderRepository
      .createQueryBuilder(
        'order',
      )
      .where(
        'order.id = :orderId',
        {
          orderId:
            resolvedOrderId,
        },
      )
      .andWhere(
        'order.dealerId IN (:...dealerIds)',
        {
          dealerIds:
            identity.businessDealerIds,
        },
      )
      .andWhere(
        'order.isHidden = false',
      )
      .getOne();

  if (!order) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  /*
   * Recalculate from APPROVED business
   * payment records before deciding how
   * much the dealer still owes.
   *
   * Never trust a frontend amount.
   */
  const recalculatedOrder =
    await this
      .recalculateDealerOrderPaymentFromApprovedPayments(
        order.id,
      );

  if (!recalculatedOrder) {
    throw new NotFoundException(
      'Dealer order not found',
    );
  }

  const pendingAmount =
    Number(
      recalculatedOrder
        .pendingAmount ||
        0,
    );

  if (
    !Number.isFinite(
      pendingAmount,
    ) ||
    pendingAmount <= 0
  ) {
    throw new BadRequestException(
      'This dealer order has no pending payment',
    );
  }

  /*
   * Current business rule:
   *
   * NO CREDIT / FULL CURRENT OUTSTANDING
   * PAYMENT.
   *
   * Dealer cannot choose the amount.
   *
   * If partial online payments are allowed
   * later, this is the policy point we can
   * change without redesigning settlement.
   */
  const amount =
    Math.round(
      pendingAmount * 100,
    ) / 100;

  const resolvedReturnUrl =
    String(
      returnUrl || '',
    ).trim();

  if (
    !resolvedReturnUrl ||
    !/^https:\/\//i.test(
      resolvedReturnUrl,
    )
  ) {
    throw new BadRequestException(
      'ICICI payment return URL is not configured',
    );
  }

  return this.iciciPaymentService
  .initiateDealerOrderPayment({
      merchantAccount:
        IciciMerchantAccount.TRADING,

      purpose:
        IciciPaymentPurpose.DEALER_ORDER,

      /*
       * THIS is now the genuine business
       * reference: ProjectDealerOrder.id.
       */
      referenceId:
        recalculatedOrder.id,

      /*
       * Generic transaction keeps portal
       * Dealer.id for authenticated ownership.
       *
       * Settlement resolves it back to
       * canonical ProjectVendor.id.
       */
      dealerId:
        identity.portalDealerId,

      amount,

      customerName:
        dealer.dealerName ||
        recalculatedOrder.dealerName ||
        'Dealer',

      customerEmail:
        dealer.email ||
        undefined,

      customerMobile:
        dealer.phone ||
        undefined,

      returnUrl:
        resolvedReturnUrl,

      /*
       * CRITICAL settlement marker.
       *
       * Old ₹1 test transactions do not have
       * this marker and therefore cannot
       * settle against an order.
       */
            businessSettlementType:
        'DEALER_ORDER',

      paymentSource,
    });
}


async listDealerInsurancePlans() {
  return this
    .projectInsurancePlanRepository
    .createQueryBuilder('plan')
    .where(
      '"plan"."isHidden" = false',
    )
    .andWhere(
      '"plan"."isActive" = true',
    )
    .orderBy(
      '"plan"."companyName"',
      'ASC',
    )
    .addOrderBy(
      '"plan"."policyName"',
      'ASC',
    )
    .addOrderBy(
      '"plan"."durationMonths"',
      'ASC',
    )
    .getMany();
}

async createDealerInsuranceRequest(
  dealerId: number,
  body: any,
) {
  const dealer =
    await this
      .dealerRepository
      .findOne({
        where: {
          id:
            dealerId,

          isHidden:
            false,
        },
      });

  if (!dealer) {
    throw new NotFoundException(
      'Dealer not found',
    );
  }

  const insurancePlanId =
    Number(
      body?.insurancePlanId ||
        0,
    );

  if (!insurancePlanId) {
    throw new BadRequestException(
      'Please select an insurance plan',
    );
  }

  const plan =
    await this
      .projectInsurancePlanRepository
      .findOne({
        where: {
          id:
            insurancePlanId,

          isActive:
            true,

          isHidden:
            false,
        } as any,
      });

  if (!plan) {
    throw new NotFoundException(
      'Selected insurance plan is not available',
    );
  }

  const customerName =
    String(
      body?.customerName ||
        '',
    ).trim();

  const customerEmail =
    String(
      body?.customerEmail ||
        '',
    ).trim();

  const aadhaarLinkedMobile =
    String(
      body?.aadhaarLinkedMobile ||
        '',
    )
      .replace(/\s+/g, '')
      .trim();

  const customerPhone =
    String(
      body?.customerPhone ||
        aadhaarLinkedMobile ||
        '',
    )
      .replace(/\s+/g, '')
      .trim();

  if (!customerName) {
    throw new BadRequestException(
      'Customer name is required',
    );
  }

  if (!customerEmail) {
    throw new BadRequestException(
      'Email ID is required',
    );
  }

  if (!aadhaarLinkedMobile) {
    throw new BadRequestException(
      'Aadhaar-linked mobile number is required',
    );
  }

  /*
   * Keep validation practical.
   * We are not assuming an Indian-only regex
   * beyond requiring a usable number.
   */
  if (
    aadhaarLinkedMobile.length <
    10
  ) {
    throw new BadRequestException(
      'Please enter a valid Aadhaar-linked mobile number',
    );
  }

  const duplicate =
    await this
      .projectInsuranceRequestRepository
      .createQueryBuilder(
        'request',
      )
      .where(
        '"request"."dealerId" = :dealerId',
        {
          dealerId,
        },
      )
      .andWhere(
        '"request"."source" = :source',
        {
          source:
            ProjectInsuranceRequestSource
              .DEALER,
        },
      )
      .andWhere(
        '"request"."aadhaarLinkedMobile" = :aadhaarLinkedMobile',
        {
          aadhaarLinkedMobile,
        },
      )
      .andWhere(
        '"request"."insurancePlanId" = :insurancePlanId',
        {
          insurancePlanId:
            plan.id,
        },
      )
      .andWhere(
        '"request"."status" IN (:...statuses)',
        {
          statuses: [
            ProjectInsuranceRequestStatus
              .PENDING,

            ProjectInsuranceRequestStatus
              .APPROVED,
          ],
        },
      )
      .andWhere(
        '"request"."isHidden" = false',
      )
      .getOne();

  if (duplicate) {
    throw new BadRequestException(
      'An active insurance application already exists for this customer and plan',
    );
  }

  const request =
    this
      .projectInsuranceRequestRepository
      .create({
        projectId:
          undefined,

        customerId:
          undefined,

        source:
          ProjectInsuranceRequestSource
            .DEALER,

        dealerId:
          dealer.id,

        dealerName:
          dealer.dealerName,

        customerCode:
          undefined,

        customerName,

        customerPhone:
          customerPhone ||
          aadhaarLinkedMobile,

        customerEmail,

        aadhaarLinkedMobile,

        installationAddress:
          String(
            body
              ?.installationAddress ||
              '',
          ).trim() ||
          undefined,

        city:
          String(
            body?.city ||
              dealer.city ||
              '',
          ).trim() ||
          undefined,

        insurancePlanId:
          plan.id,

        existingInsuranceId:
          undefined,

        requestType:
          ProjectInsuranceRequestType
            .NEW,

        status:
          ProjectInsuranceRequestStatus
            .PENDING,

        /*
         * Snapshot plan price now.
         */
        payableAmount:
          Number(
            plan.price ||
              0,
          ),

        /*
         * Gateway is not integrated yet.
         */
        paymentStatus:
          ProjectInsurancePaymentStatus
            .PENDING,

        customerRemarks:
          String(
            body
              ?.customerRemarks ||
              body?.remarks ||
              '',
          ).trim() ||
          undefined,

        isHidden:
          false,
      });

  const saved =
    await this
      .projectInsuranceRequestRepository
      .save(
        request,
      );

  return {
    message:
      'Insurance application created successfully',

    request:
      saved,

    plan: {
      id:
        plan.id,

      companyName:
        plan.companyName,

      policyName:
        plan.policyName,

      durationMonths:
        plan.durationMonths,

      coverageAmount:
        plan.coverageAmount,

      payableAmount:
        Number(
          saved.payableAmount ||
            0,
        ),
    },

    requiredDocuments: [
      ProjectInsuranceRequestDocumentType
        .AADHAAR_CARD,

      ProjectInsuranceRequestDocumentType
        .PAN_CARD,

      ProjectInsuranceRequestDocumentType
        .PROJECT_INVOICE,
    ],
  };
}

async initiateDealerInsurancePayment(
  dealerId: number,
  requestId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const request =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          id:
            Number(
              requestId,
            ),

          dealerId:
            Number(
              dealerId,
            ),

          source:
            ProjectInsuranceRequestSource
              .DEALER,

          isHidden:
            false,
        } as any,
      });

  if (!request) {
    throw new NotFoundException(
      'Insurance application not found',
    );
  }

  if (
    request.requestType !==
    ProjectInsuranceRequestType.NEW
  ) {
    throw new BadRequestException(
      'Dealer insurance payment is only available for new insurance applications',
    );
  }

  if (
    request.status ===
      ProjectInsuranceRequestStatus.REJECTED ||
    request.status ===
      ProjectInsuranceRequestStatus.COMPLETED
  ) {
    throw new BadRequestException(
      'This insurance application is not payable',
    );
  }

  if (
    request.paymentStatus ===
    ProjectInsurancePaymentStatus.PAID
  ) {
    throw new BadRequestException(
      'Insurance payment has already been completed',
    );
  }

  const readiness =
    await this
      .getDealerInsuranceRequestReadiness(
        Number(
          dealerId,
        ),
        Number(
          request.id,
        ),
      );

  if (
    !readiness.readyForPayment
  ) {
    throw new BadRequestException(
      'Complete all required customer details and documents before payment',
    );
  }

  const amount =
    Number(
      request.payableAmount ||
        0,
    );

  if (
    !Number.isFinite(
      amount,
    ) ||
    amount <= 0
  ) {
    throw new BadRequestException(
      'Insurance payable amount is invalid',
    );
  }

  const payment =
    await this
      .iciciPaymentService
      .initiateDealerInsurancePayment({
        merchantAccount:
  IciciMerchantAccount
    .TRADING,

        purpose:
          IciciPaymentPurpose
            .DEALER_INSURANCE,

        referenceId:
          Number(
            request.id,
          ),

        dealerId:
          Number(
            dealerId,
          ),

        amount,

        customerName:
          String(
            request.customerName ||
              'Customer',
          ).trim(),

        customerEmail:
          String(
            request.customerEmail ||
              '',
          ).trim() ||
          undefined,

        customerMobile:
          String(
            request
              .aadhaarLinkedMobile ||
              request.customerPhone ||
              '',
          ).trim() ||
          undefined,

                returnUrl,

        paymentSource,
      });

  request.paymentStatus =
    ProjectInsurancePaymentStatus
      .INITIATED;

  request.gatewayOrderId =
    String(
      payment
        ?.merchantTxnNo ||
        '',
    ).trim() ||
    undefined;

  await this
    .projectInsuranceRequestRepository
    .save(
      request,
    );

  return {
    message:
      'Insurance payment initiated successfully',

    requestId:
      request.id,

    payableAmount:
      amount,

    paymentStatus:
      request.paymentStatus,

    payment,
  };
}

async uploadDealerInsuranceRequestDocument(
  dealerId: number,
  requestId: number,
  file: any,
  body: any,
  user: any,
) {
  if (!file) {
    throw new BadRequestException(
      'Document file is required',
    );
  }

  const request =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          id:
            requestId,

          dealerId,

          source:
            ProjectInsuranceRequestSource
              .DEALER,

          isHidden:
            false,
        } as any,
      });

  if (!request) {
    throw new NotFoundException(
      'Insurance application not found',
    );
  }

  if (
    request.status ===
      ProjectInsuranceRequestStatus
        .COMPLETED ||
    request.status ===
      ProjectInsuranceRequestStatus
        .CANCELLED
  ) {
    throw new BadRequestException(
      'Documents cannot be changed for this insurance application',
    );
  }

  const documentType =
    String(
      body?.documentType ||
        '',
    )
      .trim()
      .toUpperCase() as
      ProjectInsuranceRequestDocumentType;

  const allowedDocumentTypes = [
    ProjectInsuranceRequestDocumentType
      .AADHAAR_CARD,

    ProjectInsuranceRequestDocumentType
      .PAN_CARD,

    ProjectInsuranceRequestDocumentType
      .PROJECT_INVOICE,

    ProjectInsuranceRequestDocumentType
      .OTHER,
  ];

  if (
    !allowedDocumentTypes.includes(
      documentType,
    )
  ) {
    throw new BadRequestException(
      'Invalid insurance document type',
    );
  }

  const mimeType =
    String(
      file.mimetype ||
        '',
    );

  const allowedMimeTypes = [
    'application/pdf',
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
  ];

  if (
    !allowedMimeTypes.includes(
      mimeType,
    )
  ) {
    throw new BadRequestException(
      'Only PDF, JPG, PNG and WEBP documents are allowed',
    );
  }

  const maxSize =
    8 *
    1024 *
    1024;

  if (
    Number(
      file.size ||
        0,
    ) >
    maxSize
  ) {
    throw new BadRequestException(
      'Insurance document must be less than 8 MB',
    );
  }

  const supabaseUrl =
    process.env
      .SUPABASE_URL;

  const serviceKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
  process.env
    .SUPABASE_INSURANCE_KYC_BUCKET ||
  'insurance-kyc';

  if (
    !supabaseUrl ||
    !serviceKey
  ) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase =
    createClient(
      supabaseUrl,
      serviceKey,
    );

  const originalName =
    String(
      file.originalname ||
        'insurance-document',
    );

  const extension =
    originalName.includes('.')
      ? originalName
          .split('.')
          .pop()
      : mimeType
          .split('/')
          .pop() ||
        'file';

  const safeExtension =
    String(
      extension ||
        'file',
    ).replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

  const filePath =
    `dealer-insurance/dealer-${dealerId}/request-${request.id}/${Date.now()}-${randomUUID()}.${safeExtension}`;

  const uploadResult =
    await supabase.storage
      .from(
        bucket,
      )
      .upload(
        filePath,
        file.buffer,
        {
          contentType:
            mimeType,

          upsert:
            false,
        },
      );

  if (
    uploadResult.error
  ) {
    throw new BadRequestException(
      uploadResult
        .error
        .message,
    );
  }


  /*
   * Aadhaar, PAN and project invoice
   * are single required document slots.
   *
   * Re-upload hides the previous copy
   * rather than deleting history.
   */
  if (
    documentType !==
    ProjectInsuranceRequestDocumentType
      .OTHER
  ) {
    await this
      .projectInsuranceRequestDocumentRepository
      .createQueryBuilder()
      .update(
        ProjectInsuranceRequestDocument,
      )
      .set({
        isHidden:
          true,
      })
      .where(
        '"insuranceRequestId" = :requestId',
        {
          requestId:
            request.id,
        },
      )
      .andWhere(
        '"documentType" = :documentType',
        {
          documentType,
        },
      )
      .andWhere(
        '"isHidden" = false',
      )
      .execute();
  }

  const document =
    this
      .projectInsuranceRequestDocumentRepository
      .create({
        insuranceRequestId:
          request.id,

        documentType,

        fileName:
          originalName,

        /*
 * For private KYC documents this field
 * stores the Supabase object path,
 * NOT a permanent public URL.
 *
 * A temporary signed URL is generated
 * only when an authorized user opens
 * the insurance application.
 */
fileUrl:
  filePath,

        mimeType,

        fileSize:
          Number(
            file.size ||
              0,
          ),

        isHidden:
          false,

        uploadedBy:
          Number(
            user?.id ||
              dealerId,
          ),

        uploadedByName:
          user?.name ||
          request.dealerName ||
          'Dealer',

        uploadedByRole:
          'DEALER',
      });

  const saved =
    await this
      .projectInsuranceRequestDocumentRepository
      .save(
        document,
      );

  const readiness =
    await this
      .getDealerInsuranceRequestReadiness(
        dealerId,
        request.id,
      );

  return {
    message:
      'Insurance document uploaded successfully',

    document:
      saved,

    readiness,
  };
}

private async getDealerInsuranceRequestReadiness(
  dealerId: number,
  requestId: number,
) {
  const request =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          id:
            requestId,

          dealerId,

          source:
            ProjectInsuranceRequestSource
              .DEALER,

          isHidden:
            false,
        } as any,
      });

  if (!request) {
    throw new NotFoundException(
      'Insurance application not found',
    );
  }

  const documents =
    await this
      .projectInsuranceRequestDocumentRepository
      .find({
        where: {
          insuranceRequestId:
            request.id,

          isHidden:
            false,
        } as any,

        order: {
          createdAt:
            'DESC',
        } as any,
      });

  const documentTypes =
    new Set(
      documents.map(
        (document) =>
          document.documentType,
      ),
    );

  const aadhaarUploaded =
    documentTypes.has(
      ProjectInsuranceRequestDocumentType
        .AADHAAR_CARD,
    );

  const panUploaded =
    documentTypes.has(
      ProjectInsuranceRequestDocumentType
        .PAN_CARD,
    );

  const invoiceUploaded =
    documentTypes.has(
      ProjectInsuranceRequestDocumentType
        .PROJECT_INVOICE,
    );

  const detailsComplete =
    Boolean(
      String(
        request.customerName ||
          '',
      ).trim() &&
        String(
          request.customerEmail ||
            '',
        ).trim() &&
        String(
          request
            .aadhaarLinkedMobile ||
            '',
        ).trim() &&
        request.insurancePlanId,
    );

  const documentsComplete =
    aadhaarUploaded &&
    panUploaded &&
    invoiceUploaded;

  const paymentComplete =
    request.paymentStatus ===
    ProjectInsurancePaymentStatus
      .PAID;

  return {
    detailsComplete,

    documentsComplete,

    paymentComplete,

    readyForPayment:
      detailsComplete &&
      documentsComplete,

    readyForProcessing:
      detailsComplete &&
      documentsComplete &&
      paymentComplete,

    documents: {
      aadhaarCard:
        aadhaarUploaded,

      panCard:
        panUploaded,

      projectInvoice:
        invoiceUploaded,
    },
  };
}

private async createDealerInsuranceKycSignedUrl(
  storedValue: string,
) {
  const value =
    String(
      storedValue ||
        '',
    ).trim();

  if (!value) {
    return '';
  }

  /*
   * Backward compatibility:
   *
   * Old development records may already
   * contain a full public URL because the
   * first implementation used getPublicUrl().
   *
   * Do not try to sign those as storage paths.
   */
  if (
    /^https?:\/\//i.test(
      value,
    )
  ) {
    return value;
  }

  const supabaseUrl =
    process.env
      .SUPABASE_URL;

  const serviceKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env
      .SUPABASE_INSURANCE_KYC_BUCKET ||
    'insurance-kyc';

  if (
    !supabaseUrl ||
    !serviceKey
  ) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase =
    createClient(
      supabaseUrl,
      serviceKey,
    );

  /*
   * Signed URL valid for 10 minutes.
   */
  const signed =
    await supabase.storage
      .from(
        bucket,
      )
      .createSignedUrl(
        value,
        60 * 10,
      );

  if (
    signed.error ||
    !signed.data?.signedUrl
  ) {
    throw new BadRequestException(
      signed.error?.message ||
        'Unable to open insurance document',
    );
  }

  return signed.data.signedUrl;
}

private async createDealerInsurancePolicyDocumentSignedUrl(
  storedValue: string,
) {
  const value =
    String(
      storedValue ||
        '',
    ).trim();

  if (!value) {
    return '';
  }

  /*
   * Backward compatibility only.
   * Older records may already contain
   * complete URLs.
   */
  if (
    value.startsWith(
      'http://',
    ) ||
    value.startsWith(
      'https://',
    )
  ) {
    return value;
  }

  const supabaseUrl =
    process.env
      .SUPABASE_URL;

  const serviceKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env
      .SUPABASE_INSURANCE_POLICY_BUCKET ||
    'insurance-policy-documents';

  if (
    !supabaseUrl ||
    !serviceKey
  ) {
    throw new BadRequestException(
      'Insurance policy storage is not configured',
    );
  }

  const supabase =
    createClient(
      supabaseUrl,
      serviceKey,
    );

  const {
    data,
    error,
  } =
    await supabase
      .storage
      .from(
        bucket,
      )
      .createSignedUrl(
        value,
        600,
      );

  if (
    error ||
    !data?.signedUrl
  ) {
    throw new BadRequestException(
      'Unable to access insurance policy document',
    );
  }

  return data.signedUrl;
}

async listDealerInsuranceRequests(
  dealerId: number,
  query: any = {},
) {
  const page =
    Math.max(
      Number(
        query?.page ||
          1,
      ),
      1,
    );

  const limit =
    Math.min(
      Math.max(
        Number(
          query?.limit ||
            20,
        ),
        1,
      ),
      100,
    );

  const skip =
    (page - 1) *
    limit;

  const qb =
    this
      .projectInsuranceRequestRepository
      .createQueryBuilder(
        'request',
      )
      .where(
        '"request"."dealerId" = :dealerId',
        {
          dealerId,
        },
      )
      .andWhere(
        '"request"."source" = :source',
        {
          source:
            ProjectInsuranceRequestSource
              .DEALER,
        },
      )
      .andWhere(
        '"request"."isHidden" = false',
      );

  if (
    query?.status
  ) {
    qb.andWhere(
      '"request"."status" = :status',
      {
        status:
          String(
            query.status,
          )
            .trim()
            .toUpperCase(),
      },
    );
  }

  if (
    query?.paymentStatus
  ) {
    qb.andWhere(
      '"request"."paymentStatus" = :paymentStatus',
      {
        paymentStatus:
          String(
            query.paymentStatus,
          )
            .trim()
            .toUpperCase(),
      },
    );
  }

  qb
    .orderBy(
      '"request"."requestedAt"',
      'DESC',
    )
    .addOrderBy(
      '"request"."id"',
      'DESC',
    )
    .skip(
      skip,
    )
    .take(
      limit,
    );

  const [
    data,
    total,
  ] =
    await qb
      .getManyAndCount();

  return {
    data,

    pagination: {
      page,
      limit,
      total,

      totalPages:
        Math.ceil(
          total /
            limit,
        ) ||
        1,
    },
  };
}

async listDealerInsurancePolicies(
  dealerId: number,
  query: any = {},
) {
  const page =
    Math.max(
      Number(
        query?.page ||
          1,
      ),
      1,
    );

  const limit =
    Math.min(
      Math.max(
        Number(
          query?.limit ||
            20,
        ),
        1,
      ),
      100,
    );

  const skip =
    (page - 1) *
    limit;

  const qb =
    this
      .projectInsuranceRepository
      .createQueryBuilder(
        'insurance',
      )
      .where(
        '"insurance"."dealerId" = :dealerId',
        {
          dealerId,
        },
      )
      .andWhere(
        '"insurance"."source" = :source',
        {
          source:
            ProjectInsuranceSource.DEALER,
        },
      )
      .andWhere(
        '"insurance"."isHidden" = false',
      );

  if (
    query?.status
  ) {
    qb.andWhere(
      '"insurance"."status" = :status',
      {
        status:
          String(
            query.status,
          )
            .trim()
            .toUpperCase(),
      },
    );
  }

  if (
    query?.search
  ) {
    const search =
      `%${String(
        query.search,
      )
        .trim()
        .toLowerCase()}%`;

    qb.andWhere(
      `(
        LOWER(
          COALESCE(
            "insurance"."customerName",
            ''
          )
        ) LIKE :search

        OR LOWER(
          COALESCE(
            "insurance"."customerPhone",
            ''
          )
        ) LIKE :search

        OR LOWER(
          COALESCE(
            "insurance"."companyName",
            ''
          )
        ) LIKE :search

        OR LOWER(
          COALESCE(
            "insurance"."policyName",
            ''
          )
        ) LIKE :search

        OR LOWER(
          COALESCE(
            "insurance"."policyNumber",
            ''
          )
        ) LIKE :search
      )`,
      {
        search,
      },
    );
  }

  qb
    .orderBy(
      '"insurance"."createdAt"',
      'DESC',
    )
    .addOrderBy(
      '"insurance"."id"',
      'DESC',
    )
    .skip(
      skip,
    )
    .take(
      limit,
    );

  const [
    data,
    total,
  ] =
    await qb
      .getManyAndCount();

  return {
    data,

    pagination: {
      page,
      limit,
      total,

      totalPages:
        Math.ceil(
          total /
            limit,
        ) ||
        1,
    },
  };
}

async getDealerInsurancePolicyDocuments(
  dealerId: number,
  insuranceId: number,
) {
  const insurance =
    await this
      .projectInsuranceRepository
      .findOne({
        where: {
          id:
            insuranceId,

          dealerId,

          source:
            ProjectInsuranceSource.DEALER,

          isHidden:
            false,
        } as any,
      });

  if (!insurance) {
    throw new NotFoundException(
      'Insurance policy not found',
    );
  }

  const documents =
    await this
      .projectInsuranceDocumentRepository
      .find({
        where: {
          insuranceId:
            insurance.id,

          visibleToCustomer:
            true,

          isHidden:
            false,
        } as any,

        order: {
          createdAt:
            'DESC',
        },
      });

  const safeDocuments =
    await Promise.all(
      documents.map(
        async (
          document,
        ) => ({
          ...document,

          fileUrl:
            await this
              .createDealerInsurancePolicyDocumentSignedUrl(
                document.fileUrl,
              ),
        }),
      ),
    );

  return {
    insurance,

    documents:
      safeDocuments,
  };
}

async getDealerInsuranceRequestDetail(
  dealerId: number,
  requestId: number,
) {
  const request =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          id:
            requestId,

          dealerId,

          source:
            ProjectInsuranceRequestSource
              .DEALER,

          isHidden:
            false,
        } as any,
      });

  if (!request) {
    throw new NotFoundException(
      'Insurance application not found',
    );
  }

  const plan =
    request.insurancePlanId
      ? await this
          .projectInsurancePlanRepository
          .findOne({
            where: {
              id:
                request
                  .insurancePlanId,
            } as any,
          })
      : null;

  const documents =
    await this
      .projectInsuranceRequestDocumentRepository
      .find({
        where: {
          insuranceRequestId:
            request.id,

          isHidden:
            false,
        } as any,

        order: {
          createdAt:
            'DESC',
        } as any,
      });

      const safeDocuments =
  await Promise.all(
    documents.map(
      async (
        document,
      ) => ({
        ...document,

        /*
         * Never expose the permanent
         * private storage path as the
         * clickable frontend URL.
         */
        fileUrl:
          await this
            .createDealerInsuranceKycSignedUrl(
              document.fileUrl,
            ),
      }),
    ),
  );

  const policy =
  await this
    .projectInsuranceRepository
    .findOne({
      where: {
        insuranceRequestId:
          request.id,

        dealerId,

        source:
          ProjectInsuranceSource.DEALER,

        isHidden:
          false,
      } as any,
    });

    let policyDocuments:
  any[] = [];

if (
  policy?.id
) {
  const policyDocumentResult =
    await this
      .getDealerInsurancePolicyDocuments(
        dealerId,
        Number(
          policy.id,
        ),
      );

  policyDocuments =
    policyDocumentResult
      .documents ||
    [];
}

  const readiness =
    await this
      .getDealerInsuranceRequestReadiness(
        dealerId,
        request.id,
      );

  return {
  request,

  plan,

  documents:
    safeDocuments,

  readiness,

  policy,

  policyDocuments,
};
}

private calculateDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
) {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Number((earthRadiusKm * c).toFixed(2));
}

private extractCoordinatesFromGpsUrl(value: string) {
  const text = String(value || '').trim();

  if (!text) {
    return { latitude: 0, longitude: 0 };
  }

  const qMatch = text.match(/[?&]q=(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);

  if (qMatch) {
    return {
      latitude: Number(qMatch[1]),
      longitude: Number(qMatch[3]),
    };
  }

  const atMatch = text.match(/@(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);

  if (atMatch) {
    return {
      latitude: Number(atMatch[1]),
      longitude: Number(atMatch[3]),
    };
  }

  const plainMatch = text.match(/(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)/);

  if (plainMatch) {
    return {
      latitude: Number(plainMatch[1]),
      longitude: Number(plainMatch[3]),
    };
  }

  return { latitude: 0, longitude: 0 };
}

private calculateDeliveryChargeFromSetting(
  distanceKm: number,
  setting: any,
) {
  const baseKm = Number(setting?.baseKm || 0);
  const baseCharge = Number(setting?.baseCharge || 0);
  const perKmCharge = Number(setting?.perKmCharge || 0);

  if (distanceKm <= 0) {
    return 0;
  }

  if (distanceKm <= baseKm) {
    return baseCharge;
  }

  const extraKm = distanceKm - baseKm;

  return Math.round(baseCharge + extraKm * perKmCharge);
}

async createDealerAnnouncement(
  body: any,
  user: any,
) {
  const title = String(
    body?.title || '',
  ).trim();

  const message = String(
    body?.message || '',
  ).trim();

  if (!title) {
    throw new BadRequestException(
      'Announcement title is required',
    );
  }

  if (!message) {
    throw new BadRequestException(
      'Announcement message is required',
    );
  }

  const audienceType =
    String(
      body?.audienceType ||
        DealerAnnouncementAudienceType.ALL_DEALERS,
    ) as DealerAnnouncementAudienceType;

  if (
    !Object.values(
      DealerAnnouncementAudienceType,
    ).includes(audienceType)
  ) {
    throw new BadRequestException(
      'Invalid announcement audience type',
    );
  }

  const publishType =
    String(
      body?.publishType ||
        DealerAnnouncementPublishType.NOW,
    ) as DealerAnnouncementPublishType;

  if (
    !Object.values(
      DealerAnnouncementPublishType,
    ).includes(publishType)
  ) {
    throw new BadRequestException(
      'Invalid announcement publish type',
    );
  }

  const specificDealerIds = Array.isArray(
    body?.specificDealerIds,
  )
    ? body.specificDealerIds
        .map((id: any) =>
          Number(id),
        )
        .filter(
          (id: number) =>
            Number.isInteger(id) &&
            id > 0,
        )
    : [];

  if (
    audienceType ===
      DealerAnnouncementAudienceType.SPECIFIC_DEALERS &&
    specificDealerIds.length === 0
  ) {
    throw new BadRequestException(
      'At least one dealer is required for specific dealer announcement',
    );
  }

  let publishAt: Date;

  if (
    publishType ===
    DealerAnnouncementPublishType.SCHEDULED
  ) {
    if (!body?.publishAt) {
      throw new BadRequestException(
        'Publish date and time is required',
      );
    }

    publishAt = new Date(
      body.publishAt,
    );

    if (
      Number.isNaN(
        publishAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid publish date and time',
      );
    }

    if (
      publishAt.getTime() <=
      Date.now()
    ) {
      throw new BadRequestException(
        'Scheduled publish time must be in the future',
      );
    }
  } else {
    publishAt = new Date();
  }

  let expiresAt:
    | Date
    | null = null;

  if (body?.expiresAt) {
    expiresAt = new Date(
      body.expiresAt,
    );

    if (
      Number.isNaN(
        expiresAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid expiry date and time',
      );
    }
  }

  const announcement =
    this.dealerAnnouncementRepository.create({
      title,
      message,

      audienceType,

      specificDealerIds:
        audienceType ===
        DealerAnnouncementAudienceType.SPECIFIC_DEALERS
          ? specificDealerIds
          : null,

      popupRequired:
        body?.popupRequired !== false,

      pushRequired:
        body?.pushRequired !== false,

      publishType,

      publishAt,

      publishedAt:
        publishType ===
        DealerAnnouncementPublishType.NOW
          ? new Date()
          : null,

      expiresAt,

      isActive: true,
      isHidden: false,

      createdBy:
        user?.id
          ? Number(user.id)
          : null,

      createdByName:
        user?.name ||
        user?.fullName ||
        user?.username ||
        null,

      createdByRole:
        user?.role
          ? String(user.role)
          : null,
    });

  const savedAnnouncement =
  await this.dealerAnnouncementRepository.save(
    announcement,
  );

let recipientCount = 0;

if (
  publishType ===
  DealerAnnouncementPublishType.NOW
) {
  const recipients =
    await this.resolveDealerAnnouncementRecipients(
      savedAnnouncement,
    );

  recipientCount =
    recipients.length;

  await this.deliverDealerAnnouncementNotifications(
  savedAnnouncement,
  recipients,
);
}

return {
  message:
    publishType ===
    DealerAnnouncementPublishType.NOW
      ? 'Dealer announcement created successfully'
      : 'Dealer announcement scheduled successfully',

  announcement:
    savedAnnouncement,

  recipientCount,
};
}

async listDealerAnnouncements(
  query: any,
) {
  const page =
    Math.max(
      Number(query?.page || 1),
      1,
    );

  const limit =
    Math.min(
      Math.max(
        Number(query?.limit || 20),
        1,
      ),
      100,
    );

  const skip =
    (page - 1) * limit;

  const showHidden =
    query?.showHidden === 'true';

  const qb =
    this.dealerAnnouncementRepository
      .createQueryBuilder(
        'announcement',
      );

  if (showHidden) {
    qb.where(
      'announcement.isHidden = true',
    );
  } else {
    qb.where(
      'announcement.isHidden = false',
    );
  }

  if (query?.audienceType) {
    qb.andWhere(
      'announcement.audienceType = :audienceType',
      {
        audienceType:
          query.audienceType,
      },
    );
  }

  if (query?.publishType) {
    qb.andWhere(
      'announcement.publishType = :publishType',
      {
        publishType:
          query.publishType,
      },
    );
  }

  if (query?.search) {
    const search =
      `%${String(
        query.search,
      )
        .trim()
        .toLowerCase()}%`;

    qb.andWhere(
      `
      (
        LOWER(announcement.title) LIKE :search
        OR
        LOWER(announcement.message) LIKE :search
      )
      `,
      {
        search,
      },
    );
  }

  const [
    data,
    total,
  ] =
    await qb
      .orderBy(
        'announcement.createdAt',
        'DESC',
      )
      .skip(skip)
      .take(limit)
      .getManyAndCount();

  return {
    data,
    total,
    page,
    limit,

    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

async updateDealerAnnouncement(
  id: number,
  body: any,
) {
  const announcement =
    await this.dealerAnnouncementRepository.findOne({
      where: {
        id,
      },
    });

  if (!announcement) {
    throw new NotFoundException(
      'Dealer announcement not found',
    );
  }

  if (announcement.isHidden) {
    throw new BadRequestException(
      'Hidden announcement cannot be edited',
    );
  }

  if (announcement.publishedAt) {
    throw new BadRequestException(
      'Published announcement cannot be edited',
    );
  }

  if (
    announcement.publishType !==
    DealerAnnouncementPublishType.SCHEDULED
  ) {
    throw new BadRequestException(
      'Only scheduled announcements can be edited',
    );
  }

  const title =
    String(
      body?.title ?? announcement.title,
    ).trim();

  const message =
    String(
      body?.message ?? announcement.message,
    ).trim();

  if (!title) {
    throw new BadRequestException(
      'Announcement title is required',
    );
  }

  if (!message) {
    throw new BadRequestException(
      'Announcement message is required',
    );
  }

  const audienceType =
    String(
      body?.audienceType ??
        announcement.audienceType,
    ) as DealerAnnouncementAudienceType;

  if (
    !Object.values(
      DealerAnnouncementAudienceType,
    ).includes(
      audienceType,
    )
  ) {
    throw new BadRequestException(
      'Invalid announcement audience type',
    );
  }

  const specificDealerIds =
    Array.isArray(
      body?.specificDealerIds,
    )
      ? body.specificDealerIds
          .map(
            (dealerId: any) =>
              Number(dealerId),
          )
          .filter(
            (dealerId: number) =>
              Number.isInteger(
                dealerId,
              ) &&
              dealerId > 0,
          )
      : (
          announcement.specificDealerIds ||
          []
        );

  if (
    audienceType ===
      DealerAnnouncementAudienceType.SPECIFIC_DEALERS &&
    specificDealerIds.length === 0
  ) {
    throw new BadRequestException(
      'At least one dealer is required for specific dealer announcement',
    );
  }

  const publishAt =
    body?.publishAt
      ? new Date(
          body.publishAt,
        )
      : announcement.publishAt;

  if (
    !publishAt ||
    Number.isNaN(
      publishAt.getTime(),
    )
  ) {
    throw new BadRequestException(
      'Valid publish date and time is required',
    );
  }

  if (
    publishAt.getTime() <=
    Date.now()
  ) {
    throw new BadRequestException(
      'Scheduled publish time must be in the future',
    );
  }

  let expiresAt =
    announcement.expiresAt;

  if (
    body?.expiresAt !==
    undefined
  ) {
    expiresAt =
      body.expiresAt
        ? new Date(
            body.expiresAt,
          )
        : null;

    if (
      expiresAt &&
      Number.isNaN(
        expiresAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid expiry date and time',
      );
    }
  }

  announcement.title =
    title;

  announcement.message =
    message;

  announcement.audienceType =
    audienceType;

  announcement.specificDealerIds =
    audienceType ===
    DealerAnnouncementAudienceType.SPECIFIC_DEALERS
      ? specificDealerIds
      : null;

  announcement.publishAt =
    publishAt;

  announcement.expiresAt =
    expiresAt;

  if (
    body?.popupRequired !==
    undefined
  ) {
    announcement.popupRequired =
      body.popupRequired !== false;
  }

  if (
    body?.pushRequired !==
    undefined
  ) {
    announcement.pushRequired =
      body.pushRequired !== false;
  }

  const saved =
    await this.dealerAnnouncementRepository.save(
      announcement,
    );

  return {
    message:
      'Dealer announcement updated successfully',

    announcement:
      saved,
  };
}

async hideDealerAnnouncement(
  id: number,
) {
  const announcement =
    await this.dealerAnnouncementRepository.findOne({
      where: {
        id,
      },
    });

  if (!announcement) {
    throw new NotFoundException(
      'Dealer announcement not found',
    );
  }

  if (announcement.isHidden) {
    return {
      message:
        'Dealer announcement is already hidden',

      announcement,
    };
  }

  announcement.isHidden =
    true;

  announcement.isActive =
    false;

  const saved =
    await this.dealerAnnouncementRepository.save(
      announcement,
    );

  return {
    message:
      'Dealer announcement hidden successfully',

    announcement:
      saved,
  };
}

private async resolveDealerAnnouncementRecipients(
  announcement: DealerAnnouncement,
) {
  const query =
    this.dealerRepository
      .createQueryBuilder('dealer');

  /*
   * Keep only usable dealer accounts.
   *
   * We are intentionally not touching
   * ProjectDealerNotification here.
   */
  query.where(
    'dealer.isHidden = false',
  );

  if (
    announcement.audienceType ===
    DealerAnnouncementAudienceType.SPECIFIC_DEALERS
  ) {
    const dealerIds =
      (
        announcement.specificDealerIds ||
        []
      )
        .map((id) =>
          Number(id),
        )
        .filter(
          (id) =>
            Number.isInteger(id) &&
            id > 0,
        );

    if (
      dealerIds.length === 0
    ) {
      return [];
    }

    query.andWhere(
      'dealer.id IN (:...dealerIds)',
      {
        dealerIds,
      },
    );
  }

  return query
    .orderBy(
      'dealer.id',
      'ASC',
    )
    .getMany();
}

private async createDealerAnnouncementNotification(
  announcement: DealerAnnouncement,
  dealer: Dealer,
) {
  const notification =
    this.dealerNotificationRepository.create({
      dealerId:
        dealer.id,

      dealerName:
        dealer.dealerName,

      title:
        announcement.title,

      message:
        announcement.message,

      notificationType:
        'ANNOUNCEMENT',

      createdBy:
  announcement.createdBy ||
  undefined,

      createdByName:
        announcement.createdByName ||
        'System',
    });

  return this.dealerNotificationRepository.save(
    notification,
  );
}

private async deliverDealerAnnouncementNotifications(
  announcement: DealerAnnouncement,
  dealers: Dealer[],
) {
  const batchSize = 25;

  const dealerIds =
  dealers
    .map((dealer) =>
      Number(dealer.id),
    )
    .filter(
      (id) =>
        Number.isInteger(id) &&
        id > 0,
    );

const activeDeviceTokens =
  dealerIds.length > 0
    ? await this.portalDeviceTokenRepository
        .createQueryBuilder(
          'deviceToken',
        )
        .where(
          'deviceToken.portalType = :portalType',
          {
            portalType:
              PortalDeviceType.DEALER,
          },
        )
        .andWhere(
          'deviceToken.portalUserId IN (:...dealerIds)',
          {
            dealerIds,
          },
        )
        .andWhere(
          'deviceToken.isActive = true',
        )
        .getMany()
    : [];

const deviceTokensByDealer =
  new Map<
    number,
    PortalDeviceToken[]
  >();

for (
  const deviceToken
  of activeDeviceTokens
) {
  const dealerId =
    Number(
      deviceToken.portalUserId,
    );

  const existingTokens =
    deviceTokensByDealer.get(
      dealerId,
    ) || [];

  existingTokens.push(
    deviceToken,
  );

  deviceTokensByDealer.set(
    dealerId,
    existingTokens,
  );
}

  for (
    let index = 0;
    index < dealers.length;
    index += batchSize
  ) {
    const batch =
      dealers.slice(
        index,
        index + batchSize,
      );

    await Promise.all(
  batch.map(
    async (dealer) => {
      // Inbox notification remains the source of truth.
      await this.createDealerAnnouncementNotification(
        announcement,
        dealer,
      );

      if (
        !announcement.pushRequired
      ) {
        return;
      }

      const deviceTokens =
        deviceTokensByDealer.get(
          Number(dealer.id),
        ) || [];

      for (
        const deviceToken
        of deviceTokens
      ) {
        try {
          await this.pushNotificationService.sendToToken(
            deviceToken.fcmToken,
            announcement.title,
            announcement.message,
            {
              relatedEntityType:
                'DEALER_ANNOUNCEMENT',

              relatedEntityId:
                String(
                  announcement.id,
                ),
            },
          );
        } catch (error) {
          console.error(
            `Failed to send dealer announcement push to dealer ${dealer.id}`,
            error,
          );
        }
      }
    },
  ),
);
  }
}
}