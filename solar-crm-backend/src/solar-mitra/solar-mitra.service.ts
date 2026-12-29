import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import * as jwt from 'jsonwebtoken';
import { InjectRepository } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  Repository,
} from 'typeorm';
import {
  randomBytes,
  randomUUID,
} from 'crypto';
import * as bcrypt from 'bcrypt';

import { createClient } from '@supabase/supabase-js';


import {
  User,
  UserRole,
} from '../users/user.entity';

import {
  SolarMitra,
  SolarMitraStatus,
  SolarMitraInterestStatus,
  SolarMitraPrintingStatus,
  SolarMitraPosterVerificationStatus,
  SolarMitraShopStatus,
  SolarMitraApprovalStatus,
} from './solar-mitra.entity';

import {
  SolarMitraSetting,
  SolarMitraPayoutQualificationType,
} from './solar-mitra-setting.entity';

import {
  SolarMitraReferral,
  SolarMitraReferralSourceType,
  SolarMitraReferralStatus,
} from './solar-mitra-referral.entity';

import { LeadsService } from '../leads/leads.service';
import { Lead } from '../leads/lead.entity';

import {
  SolarMitraPayout,
  SolarMitraPayoutStatus,
} from './solar-mitra-payout.entity';

import {
  SolarMitraCreatorPayout,
  SolarMitraCreatorPayoutStatus,
} from './solar-mitra-creator-payout.entity';

import {
  SolarMitraMeeting,
  SolarMitraMeetingStatus,
} from './solar-mitra-meeting.entity';

import {
  SolarMitraMeetingDocument,
} from './solar-mitra-meeting-document.entity';

import { SolarMitraNetworkRate } from './solar-mitra-network-rate.entity';

import { SolarMitraNetworkService } from './solar-mitra-network.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';


@Injectable()
export class SolarMitraService {
  constructor(
  @InjectRepository(SolarMitra)
  private readonly solarMitraRepository: Repository<SolarMitra>,

  @InjectRepository(SolarMitraReferral)
  private readonly referralRepository: Repository<SolarMitraReferral>,

  @InjectRepository(SolarMitraSetting)
  private readonly settingRepository: Repository<SolarMitraSetting>,

  @InjectRepository(SolarMitraPayout)
private readonly payoutRepository:
  Repository<SolarMitraPayout>,

  @InjectRepository(SolarMitraCreatorPayout)
  private readonly creatorPayoutRepository:
    Repository<SolarMitraCreatorPayout>,

  @InjectRepository(SolarMitraMeeting)
private readonly meetingRepository:
  Repository<SolarMitraMeeting>,

@InjectRepository(SolarMitraMeetingDocument)
private readonly meetingDocumentRepository:
  Repository<SolarMitraMeetingDocument>,

  private readonly solarMitraNetworkService: SolarMitraNetworkService,

private readonly leadsService: LeadsService,

private readonly dataSource: DataSource,

private readonly whatsappService: WhatsappService,
) {}

  private normalizePhone(value: any): string {
    const digits = String(value || '').replace(/\D/g, '');

    if (digits.length > 10) {
      return digits.slice(-10);
    }

    return digits;
  }

  private async uploadMitraImage(
  file: any,
  folder: string,
  userId: number,
) {
  if (!file) {
    throw new BadRequestException(
      'Image is required',
    );
  }

  const mimeType = String(
    file.mimetype || '',
  ).toLowerCase();

  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  };

  const extension = extensions[mimeType];

  if (!extension) {
    throw new BadRequestException(
      'Only JPG, PNG and WEBP images are allowed',
    );
  }

  if (
    !file.buffer ||
    file.size > 10 * 1024 * 1024
  ) {
    throw new BadRequestException(
      'Image must be less than 10 MB',
    );
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET ||
    'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(
    supabaseUrl,
    serviceKey,
  );

  const filePath =
    `solar-mitra/${folder}/` +
    `user-${userId}/` +
    `${Date.now()}-${randomUUID()}.${extension}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(filePath, file.buffer, {
      contentType: mimeType,
      upsert: false,
    });

  if (error) {
    throw new BadRequestException(
      error.message,
    );
  }

  const { data } = supabase.storage
    .from(bucket)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

async uploadMyPaymentQr(
  userId: number,
  file: any,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  const fileUrl =
    await this.uploadMitraImage(
      file,
      'payment-qr',
      userId,
    );

  mitra.paymentQrCodeUrl = fileUrl;

  await this.solarMitraRepository.save(
    mitra,
  );

  return {
    message: 'Payment QR uploaded successfully',
    fileUrl,
  };
}

async uploadPosterInstallationPhoto(
  mitraId: number,
  file: any,
  userId: number,
  photoSlot: number = 1,
) {
  if (![1, 2].includes(photoSlot)) {
    throw new BadRequestException(
      'Photo slot must be 1 or 2',
    );
  }

  const mitra =
    await this.getSolarMitra(mitraId);

  const fileUrl =
    await this.uploadMitraImage(
      file,
      'poster-installation',
      userId,
    );

  if (photoSlot === 1) {
  mitra.qrPosterInstallationPhotoUrl =
    fileUrl;
} else {
  mitra.qrPosterInstallationPhotoUrl2 =
    fileUrl;
}

// Both required photos must exist before verification can begin.
const hasBothPosterPhotos = Boolean(
  mitra.qrPosterInstallationPhotoUrl?.trim() &&
  mitra.qrPosterInstallationPhotoUrl2?.trim(),
);

// Any new or replacement photo invalidates previous verification.
mitra.posterVerificationStatus = hasBothPosterPhotos
  ? SolarMitraPosterVerificationStatus.PENDING_VERIFICATION
  : SolarMitraPosterVerificationStatus.NOT_ATTACHED;

// Clear previous verification details.
mitra.posterVerifiedAt = null;
mitra.posterVerifiedBy = null;
mitra.posterVerifiedByName = null;
mitra.posterVerificationRemarks = null;

await this.solarMitraRepository.save(
  mitra,
);

  return {
    message: `Poster installation photo ${photoSlot} uploaded successfully`,
    photoSlot,
    fileUrl,
  };
}

  async uploadShopPhoto(
  file: any,
  user: any,
) {
  if (!file) {
    throw new BadRequestException(
      'Shop photo is required',
    );
  }

  const mimeType = String(
    file.mimetype || '',
  );

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  if (!allowedTypes.includes(mimeType)) {
    throw new BadRequestException(
      'Only JPG, PNG, and WEBP images are allowed',
    );
  }

  const maxSize =
    10 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new BadRequestException(
      'Shop photo must be less than 10 MB',
    );
  }

  const supabaseUrl =
    process.env.SUPABASE_URL;

  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env
      .SUPABASE_PROJECT_DOCUMENTS_BUCKET ||
    'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(
    supabaseUrl,
    serviceKey,
  );

  const originalName = String(
    file.originalname || 'shop-photo',
  );

  const extension =
    originalName.includes('.')
      ? originalName.split('.').pop()
      : mimeType.split('/')[1] || 'jpg';

  const safeExtension = String(
    extension || 'jpg',
  ).replace(
    /[^a-zA-Z0-9]/g,
    '',
  );

  const filePath =
    `solar-mitra/shop-photos/` +
    `user-${user?.id || 'unknown'}/` +
    `${Date.now()}-${randomUUID()}.` +
    `${safeExtension}`;

  const uploadResult =
    await supabase.storage
      .from(bucket)
      .upload(
        filePath,
        file.buffer,
        {
          contentType: mimeType,
          upsert: false,
        },
      );

  if (uploadResult.error) {
    throw new BadRequestException(
      uploadResult.error.message,
    );
  }

  const publicUrlResult =
    supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

  const fileUrl =
    publicUrlResult.data.publicUrl;

  return {
    message:
      'Shop photo uploaded successfully',
    fileUrl,
    filePath,
  };
}

  private async generatePublicReferralToken(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const token = randomBytes(24).toString('hex');

      const existing =
        await this.solarMitraRepository.findOne({
          where: {
            publicReferralToken: token,
          },
        });

      if (!existing) {
        return token;
      }
    }

    throw new BadRequestException(
      'Unable to generate Solar Mitra referral token',
    );
  }

  async solarMitraLogin(
  username: string,
  password: string,
) {
  const loginUsername =
    String(username || '').trim();

  const loginPassword =
    String(password || '');

  if (
    !loginUsername ||
    !loginPassword.trim()
  ) {
    throw new UnauthorizedException(
      'Username and password are required',
    );
  }

  const mitras =
    await this.solarMitraRepository
      .createQueryBuilder('mitra')
      .where(
        'mitra."isHidden" = false',
      )
      .andWhere(
        'mitra.status = :activeStatus',
        {
          activeStatus:
            SolarMitraStatus.ACTIVE,
        },
      )
      .andWhere(
        `(
          LOWER(
            TRIM(
              COALESCE(
                mitra.email,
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
              mitra."primaryPhone",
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
        )`,
        {
          loginUsername,
        },
      )
      .orderBy(
        'mitra.id',
        'ASC',
      )
      .getMany();

  if (!mitras.length) {
    throw new UnauthorizedException(
      'Solar Mitra portal access not found',
    );
  }

  if (mitras.length > 1) {
    throw new UnauthorizedException(
      'Multiple active Solar Mitra accounts match this login. Please contact admin.',
    );
  }

  const mitra =
    mitras[0];

  if (!mitra.portalPassword) {
    throw new UnauthorizedException(
      'Solar Mitra portal access is not enabled',
    );
  }

  if (
    loginPassword !==
    mitra.portalPassword
  ) {
    throw new UnauthorizedException(
      'Invalid Solar Mitra password',
    );
  }

  const access_token =
    jwt.sign(
      {
        sub: mitra.id,

        solarMitraId:
          mitra.id,

        solarMitraName:
          mitra.name,

        roleType:
          'SOLAR_MITRA_PORTAL',

        roles: [
          'SOLAR_MITRA',
        ],
      },
      'mysecretkey',
      {
        expiresIn: '7d',
      },
    );

  return {
    access_token,

    solarMitra: {
      id: mitra.id,
      name: mitra.name,
      businessName:
        mitra.businessName,
      primaryPhone:
        mitra.primaryPhone,
      secondaryPhone:
        mitra.secondaryPhone,
      email:
        mitra.email,
      address:
        mitra.address,
      area:
        mitra.area,
      city:
        mitra.city,
      state:
        mitra.state,
      shopPhotoUrl:
        mitra.shopPhotoUrl,
    },
  };
}

verifySolarMitraToken(
  token: string,
) {
  if (!token) {
    throw new UnauthorizedException(
      'Solar Mitra token missing',
    );
  }

  try {
    const payload: any =
      jwt.verify(
        token,
        'mysecretkey',
      );

    if (
      !payload?.solarMitraId ||
      payload?.roleType !==
        'SOLAR_MITRA_PORTAL'
    ) {
      throw new UnauthorizedException(
        'Invalid Solar Mitra token',
      );
    }

    return payload;
  } catch (error) {
    if (
      error instanceof
      UnauthorizedException
    ) {
      throw error;
    }

    throw new UnauthorizedException(
      'Invalid or expired Solar Mitra token',
    );
  }
}

async getSolarMitraPortalProfile(
  solarMitraId: number,
) {
  const mitra =
    await this.solarMitraRepository.findOne({
      where: {
        id: Number(solarMitraId),
        isHidden: false,
        status: SolarMitraStatus.ACTIVE,
      },
    });

  if (!mitra) {
    throw new UnauthorizedException(
      'Solar Mitra portal access not found',
    );
  }

  return {
    id: mitra.id,
    name: mitra.name,
    businessName:
      mitra.businessName,
    primaryPhone:
      mitra.primaryPhone,
    secondaryPhone:
      mitra.secondaryPhone,
    email:
      mitra.email,
    address:
      mitra.address,
    area:
      mitra.area,
    city:
      mitra.city,
    state:
      mitra.state,
    gpsLatitude:
      mitra.gpsLatitude,
    gpsLongitude:
      mitra.gpsLongitude,
    gpsAddress:
      mitra.gpsAddress,
    shopPhotoUrl:
      mitra.shopPhotoUrl,
  };
}

private buildPortalPayoutInfo(
  payout?: SolarMitraPayout | null,
) {
  if (!payout) {
    return null;
  }

  return {
    payoutAmount:
      payout.payoutAmount,

    requiredPaymentPercentage:
      payout.requiredProjectPaymentPercentage,

    qualifyingPaymentPercentage:
      payout.qualifyingPaymentPercentage,

    status:
      payout.status,

    eligibleAt:
      payout.eligibleAt,

    paidAt:
      payout.paidAt,

    paymentMode:
      payout.paymentMode,

    paymentReference:
      payout.paymentReference,
  };
}

async listSolarMitraPortalReferrals(
  solarMitraId: number,
) {
  const referrals =
    await this.referralRepository.find({
      where: {
        solarMitraId:
          Number(solarMitraId),
        isHidden: false,
      },
      order: {
        createdAt: 'DESC',
      },
    });

  const referralIds =
  referrals.map(
    (referral) =>
      Number(referral.id),
  );

const payouts =
  referralIds.length
    ? await this.payoutRepository
        .createQueryBuilder('payout')
        .where(
          'payout."referralId" IN (:...referralIds)',
          {
            referralIds,
          },
        )
        .getMany()
    : [];

const payoutsByReferralId =
  new Map<number, SolarMitraPayout[]>();

for (const payout of payouts) {
  const referralId = Number(
    payout.referralId,
  );

  const existing =
    payoutsByReferralId.get(referralId) || [];

  existing.push(payout);

  payoutsByReferralId.set(
    referralId,
    existing,
  );
}

return referrals.map(
  (referral) => ({
    id: referral.id,

    customerName:
      referral.customerName,

    customerPhone:
      referral.customerPhone,

    alternatePhone:
      referral.alternatePhone,

    customerAddress:
      referral.customerAddress,

    customerArea:
      referral.customerArea,

    customerCity:
      referral.customerCity,

    remarks:
      referral.remarks,

    sourceType:
      referral.sourceType,

    status:
      referral.status,

    linkedLeadId:
      referral.linkedLeadId,

    linkedMeetingId:
      referral.linkedMeetingId,

    linkedProjectId:
      referral.linkedProjectId,

    payoutAmount:
      referral.payoutAmountSnapshot,

    requiredPaymentPercentage:
      referral
        .requiredPaymentPercentageSnapshot,

    payoutTermsSnapshottedAt:
      referral.payoutTermsSnapshottedAt,


payout:
  this.buildPortalPayoutInfo(
    payoutsByReferralId.get(
      Number(referral.id),
    )?.[0],
  ),

payouts:
  (
    payoutsByReferralId.get(
      Number(referral.id),
    ) || []
  ).map((payout) => ({
    id: payout.id,
    projectId: payout.projectId,
    ...this.buildPortalPayoutInfo(payout),
  })),

totalProjectPayouts:
  (
    payoutsByReferralId.get(
      Number(referral.id),
    ) || []
  ).length,


    createdAt:
      referral.createdAt,

    updatedAt:
      referral.updatedAt,
  }),
);
}

async getSolarMitraPortalReferral(
  solarMitraId: number,
  referralId: number,
) {
  const referral =
    await this.referralRepository.findOne({
      where: {
        id: Number(referralId),

        /*
         * Critical ownership condition.
         */
        solarMitraId:
          Number(solarMitraId),

        isHidden: false,
      },
    });

  if (!referral) {
    throw new NotFoundException(
      'Solar Mitra referral not found',
    );
  }

  const payouts =
  await this.payoutRepository.find({
    where: {
      referralId: referral.id,
    },
    order: {
      createdAt: 'ASC',
    },
  });

  return {
    id: referral.id,

    customerName:
      referral.customerName,

    customerPhone:
      referral.customerPhone,

    alternatePhone:
      referral.alternatePhone,

    customerAddress:
      referral.customerAddress,

    customerArea:
      referral.customerArea,

    customerCity:
      referral.customerCity,

    customerGpsAddress:
      referral.customerGpsAddress,

    remarks:
      referral.remarks,

    sourceType:
      referral.sourceType,

    status:
      referral.status,

    linkedLeadId:
      referral.linkedLeadId,

    linkedMeetingId:
      referral.linkedMeetingId,

    linkedProjectId:
      referral.linkedProjectId,

    payoutAmount:
      referral.payoutAmountSnapshot,

    requiredPaymentPercentage:
      referral
        .requiredPaymentPercentageSnapshot,

    payoutTermsSnapshottedAt:
      referral.payoutTermsSnapshottedAt,

      payout:
  this.buildPortalPayoutInfo(
    payouts[0],
  ),

payouts:
  payouts.map((payout) => ({
    id: payout.id,
    projectId: payout.projectId,
    ...this.buildPortalPayoutInfo(payout),
  })),

totalProjectPayouts:
  payouts.length,

    createdAt:
      referral.createdAt,

    updatedAt:
      referral.updatedAt,
  };
}

private async sendSolarMitraWelcomeWhatsapp(
  mitra: SolarMitra,
): Promise<void> {
  try {
    const automationKey = 'SOLAR_MITRA_WELCOME';

    const enabled =
      await this.whatsappService.isAutomationEnabled(
        automationKey,
      );

    if (!enabled) {
      return;
    }

    const mitraId = Number(mitra.id);

    const phone = this.normalizePhone(
      mitra.primaryPhone,
    );

    const name = String(mitra.name || '')
      .replace(/\s+/g, ' ')
      .trim();

    const email = String(mitra.email || '').trim();

    if (
      !Number.isInteger(mitraId) ||
      mitraId <= 0 ||
      !/^[6-9]\d{9}$/.test(phone) ||
      !name ||
      !email
    ) {
      console.warn(
        `[SOLAR_MITRA_WELCOME] Skipped Solar Mitra ${mitraId}: invalid or missing recipient details`,
      );

      return;
    }

    const settings =
      await this.settingRepository.findOne({
        where: {
          isActive: true,
        },
        order: {
          id: 'DESC',
        },
      });

    if (!settings) {
      console.warn(
        `[SOLAR_MITRA_WELCOME] Skipped Solar Mitra ${mitraId}: active settings not found`,
      );

      return;
    }

    const directReward = Number(
      mitra.payoutAmountOverride ??
        settings.defaultPayoutAmount,
    );

    const networkPoolAmount = Number(
      settings.networkPoolAmount,
    );

    if (
      !Number.isFinite(directReward) ||
      directReward < 0 ||
      !Number.isFinite(networkPoolAmount) ||
      networkPoolAmount < 0
    ) {
      console.warn(
        `[SOLAR_MITRA_WELCOME] Skipped Solar Mitra ${mitraId}: invalid reward settings`,
      );

      return;
    }

    const formatAmount = (amount: number) =>
      amount.toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

    const result =
      await this.whatsappService.executeAutomation({
        automationKey,

        recipientPhone: phone,

        recipientName: name,

        referenceType: 'SOLAR_MITRA',

        referenceId: mitraId,

        occurrenceKey: 'created',

        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: name,
              },
              {
                type: 'text',
                text: email,
              },
              {
                type: 'text',
                text: formatAmount(directReward),
              },
              {
                type: 'text',
                text: formatAmount(networkPoolAmount),
              },
            ],
          },
        ],
      });

    if (result.sent) {
      console.log(
        `[SOLAR_MITRA_WELCOME] Message submitted successfully for Solar Mitra ${mitraId}`,
      );
    } else {
      console.log(
        `[SOLAR_MITRA_WELCOME] Solar Mitra ${mitraId}: ${result.reason}`,
      );
    }
  } catch {
    console.error(
      `[SOLAR_MITRA_WELCOME] Failed for Solar Mitra ${mitra?.id}`,
    );
  }
}

private validateShopPhotoGps(
  body: any,
): void {
  const latitude = body?.gpsLatitude;
  const longitude = body?.gpsLongitude;

  const isValidCoordinate = (
    value: any,
    limit: number,
  ): boolean => {
    if (
      value === null ||
      value === undefined ||
      !['number', 'string'].includes(
        typeof value,
      ) ||
      String(value).trim() === ''
    ) {
      return false;
    }

    const numericValue = Number(value);

    return (
      Number.isFinite(numericValue) &&
      Math.abs(numericValue) <= limit
    );
  };

  if (
    !isValidCoordinate(latitude, 90) ||
    !isValidCoordinate(longitude, 180)
  ) {
    throw new BadRequestException(
      'Valid GPS coordinates are required for the shop photo.',
    );
  }

  if (
    typeof body?.gpsAddress !== 'string' ||
    !body.gpsAddress.trim()
  ) {
    throw new BadRequestException(
      'GPS geographical address is required for the shop photo.',
    );
  }
}

async createSolarMitra(
  body: any,
  user: any,
  fromMeetingConversion = false,
) {

  body = { ...body };

delete body.collectionStatus;
delete body.collectionUpdatedAt;
delete body.collectionUpdatedBy;
delete body.collectionUpdatedByName;
delete body.collectionCollectorUserId;
delete body.collectionCollectorName;
delete body.collectionCollectorType;

if (
  !fromMeetingConversion &&
  String(body?.shopPhotoUrl || '').trim()
) {
  this.validateShopPhotoGps(body);
}

  const roles: UserRole[] =
    Array.isArray(user?.roles)
      ? user.roles
      : [];

  const isSolarMitraAssistant =
  roles.includes(
    UserRole.SOLAR_MITRA_ASSISTANT,
  ) &&
  !roles.includes(UserRole.OWNER) &&
  !roles.includes(UserRole.FRANCHISE_HEAD) &&
  !roles.includes(UserRole.MARKETING_HEAD);

  if (isSolarMitraAssistant) {
    body = { ...body };

    delete body.payoutAmountOverride;
    delete body.requiredPaymentPercentageOverride;
    delete body.franchiseManagerId;
    delete body.franchiseManagerName;
  }

    const canAssignFranchiseManager =
  roles.includes(UserRole.OWNER) ||
  roles.includes(UserRole.FRANCHISE_HEAD) ||
  roles.includes(UserRole.MARKETING_HEAD);

  const isFranchiseManager =
  roles.includes(UserRole.FRANCHISE_MANAGER) &&
  !roles.includes(UserRole.OWNER) &&
  !roles.includes(UserRole.FRANCHISE_HEAD) &&
  !roles.includes(UserRole.MARKETING_HEAD);

  if (!canAssignFranchiseManager) {
    body = { ...body };

    if (isFranchiseManager) {
      body.franchiseManagerId = Number(user.id);
      body.franchiseManagerName =
        String(user.name || '').trim();
    } else {
      delete body.franchiseManagerId;
      delete body.franchiseManagerName;
    }
  }

  const name =
  String(body?.name || '').trim();

const businessName =
  String(body?.businessName || '')
    .trim()
    .toUpperCase();

if (!businessName) {
  throw new BadRequestException(
    'Business / Shop Name is required',
  );
}

body = {
  ...body,
  businessName,
};

const shopStatus =
  String(body?.shopStatus || '').trim();

if (
  shopStatus !== SolarMitraShopStatus.WITH_SHOP &&
  shopStatus !== SolarMitraShopStatus.WITHOUT_SHOP
) {
  throw new BadRequestException(
    'Please select Shop Status: With Shop or Without Shop',
  );
}

const primaryPhone =
  this.normalizePhone(
    body?.primaryPhone,
  );

  if (!name) {
    throw new BadRequestException(
      'Solar Mitra name is required',
    );
  }

  if (primaryPhone.length !== 10) {
    throw new BadRequestException(
      'Valid 10 digit primary phone is required',
    );
  }

  const emailPrefix =
  (businessName || name)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 50) || 'solarmitra';

let email = `${emailPrefix}@example.com`;

const password = primaryPhone;

  const secondaryPhone =
    body?.secondaryPhone
      ? this.normalizePhone(
          body.secondaryPhone,
        )
      : null;

  if (
    secondaryPhone &&
    secondaryPhone.length !== 10
  ) {
    throw new BadRequestException(
      'Valid 10 digit secondary phone is required',
    );
  }

  const existingMitra =
    await this.solarMitraRepository
      .createQueryBuilder('mitra')
      .where(
        `RIGHT(
          REGEXP_REPLACE(
            COALESCE(mitra."primaryPhone", ''),
            '[^0-9]',
            '',
            'g'
          ),
          10
        ) = :phone`,
        {
          phone: primaryPhone,
        },
      )
      .andWhere(
        'mitra."isHidden" = false',
      )
      .getOne();

  if (existingMitra) {
    throw new BadRequestException(
      'Solar Mitra with this phone already exists',
    );
  }


  const publicReferralToken =
    await this.generatePublicReferralToken();

  const savedMitra = await this.dataSource.transaction(
    async (manager) => {
      const userRepository =
        manager.getRepository(User);

      const mitraRepository =
        manager.getRepository(SolarMitra);

        await manager.query(
  'SELECT pg_advisory_xact_lock($1, $2)',
  [72611003, 0],
);

let emailSuffix = 1;

while (
  await userRepository.findOne({
    where: { email },
  })
) {
  email = `${emailPrefix}${emailSuffix}@example.com`;
  emailSuffix++;
}

      const hashedPassword =
        await bcrypt.hash(
          password,
          10,
        );

      const linkedUser =
        userRepository.create({
          name,
          email,
          password: hashedPassword,
          roles: [
            UserRole.SOLAR_MITRA,
          ],
        });

      const savedUser =
        await userRepository.save(
          linkedUser,
        );

      const mitra =
  mitraRepository.create({
    name,

    businessName:
      String(
        body?.businessName || '',
      ).trim() || null,

    shopStatus:
      shopStatus as SolarMitraShopStatus,

    primaryPhone,

          secondaryPhone,

          email,

          address:
            String(
              body?.address || '',
            ).trim() || null,

          area:
            String(
              body?.area || '',
            ).trim() || null,

          city:
            String(
              body?.city || '',
            ).trim() || null,

          state:
            String(
              body?.state || '',
            ).trim() || null,

          gpsLatitude:
            body?.gpsLatitude !== undefined &&
            body?.gpsLatitude !== null &&
            body?.gpsLatitude !== ''
              ? Number(
                  body.gpsLatitude,
                )
              : null,

          gpsLongitude:
            body?.gpsLongitude !== undefined &&
            body?.gpsLongitude !== null &&
            body?.gpsLongitude !== ''
              ? Number(
                  body.gpsLongitude,
                )
              : null,

          gpsAddress:
            String(
              body?.gpsAddress || '',
            ).trim() || null,

                    shopPhotoUrl:
            String(
              body?.shopPhotoUrl || '',
            ).trim() || null,

          qrPosterInstallationPhotoUrl:
            String(
              body?.qrPosterInstallationPhotoUrl || '',
            ).trim() || null,

          linkedUserId:
            savedUser.id,

          portalPassword:
            undefined,

          publicReferralToken,

          status:
            SolarMitraStatus.ACTIVE,

          payoutAmountOverride:
            body?.payoutAmountOverride !==
              undefined &&
            body?.payoutAmountOverride !==
              null &&
            body?.payoutAmountOverride !== ''
              ? Number(
                  body.payoutAmountOverride,
                )
              : null,

          requiredPaymentPercentageOverride:
            body
              ?.requiredPaymentPercentageOverride !==
                undefined &&
            body
              ?.requiredPaymentPercentageOverride !==
                null &&
            body
              ?.requiredPaymentPercentageOverride !==
                ''
              ? Number(
                  body
                    .requiredPaymentPercentageOverride,
                )
              : null,

          franchiseManagerId:
            body?.franchiseManagerId
              ? Number(
                  body.franchiseManagerId,
                )
              : null,

          franchiseManagerName:
            String(
              body?.franchiseManagerName ||
                '',
            ).trim() || null,

          createdBy:
  user?.id
    ? Number(user.id)
    : null,

createdByName:
  String(
    user?.name || '',
  ).trim() || null,

createdByRole:
  Array.isArray(user?.roles) &&
  user.roles.length > 0
    ? user.roles.includes(
        UserRole.SOLAR_MITRA_ASSISTANT,
      )
      ? UserRole.SOLAR_MITRA_ASSISTANT
      : String(user.roles[0])
    : null,

updatedBy:
            user?.id
              ? Number(user.id)
              : null,

          updatedByName:
            String(
              user?.name || '',
            ).trim() || null,
        } as Partial<SolarMitra>);

            return mitraRepository.save(
        mitra,
      );
    },
  );

  await this.sendSolarMitraWelcomeWhatsapp(
    savedMitra,
  );

  return savedMitra;
}

  async listSolarMitras(query: any) {
    const qb =
      this.solarMitraRepository
        .createQueryBuilder('mitra')
        .where('mitra."isHidden" = false');

    const search =
      String(query?.search || '').trim();

    if (search) {
      qb.andWhere(
        `(
          LOWER(mitra.name) LIKE LOWER(:search)
          OR LOWER(
            COALESCE(mitra."businessName", '')
          ) LIKE LOWER(:search)
          OR LOWER(
            COALESCE(mitra.city, '')
          ) LIKE LOWER(:search)
          OR LOWER(
            COALESCE(mitra.area, '')
          ) LIKE LOWER(:search)
          OR mitra."primaryPhone" LIKE :search
          OR COALESCE(
            mitra."secondaryPhone",
            ''
          ) LIKE :search
        )`,
        {
          search: `%${search}%`,
        },
      );
    }

    if (query?.status) {
      qb.andWhere(
        'mitra.status = :status',
        {
          status: query.status,
        },
      );
    }

    const interestStatus =
  String(query?.interestStatus || '')
    .trim()
    .toUpperCase();

if (interestStatus) {
  if (
    ![
      'PENDING',
      'INTERESTED',
      'NOT_INTERESTED',
    ].includes(interestStatus)
  ) {
    throw new BadRequestException(
      'Invalid interest status filter',
    );
  }

  qb.andWhere(
    'mitra."interestStatus" = :interestStatus',
    { interestStatus },
  );
}

const approvalStatus =
  String(query?.approvalStatus || '')
    .trim()
    .toUpperCase();

if (approvalStatus) {
  if (
    ![
      SolarMitraApprovalStatus.PENDING,
      SolarMitraApprovalStatus.APPROVED,
      SolarMitraApprovalStatus.REJECTED,
    ].includes(
      approvalStatus as SolarMitraApprovalStatus,
    )
  ) {
    throw new BadRequestException(
      'Invalid Solar Mitra approval status filter',
    );
  }

  qb.andWhere(
    'mitra."approvalStatus" = :approvalStatus',
    { approvalStatus },
  );
}

const printingStatus =
  String(query?.printingStatus || '')
    .trim()
    .toUpperCase();

if (printingStatus) {
  if (
    !['PRINTED', 'UNPRINTED'].includes(
      printingStatus,
    )
  ) {
    throw new BadRequestException(
      'Invalid printing status filter',
    );
  }

  qb.andWhere(
    'mitra."printingStatus" = :printingStatus',
    { printingStatus },
  );
}

    if (query?.city) {
      qb.andWhere(
        'LOWER(mitra.city) = LOWER(:city)',
        {
          city: String(query.city).trim(),
        },
      );
    }

    if (query?.franchiseManagerId) {
      qb.andWhere(
        'mitra."franchiseManagerId" = :managerId',
        {
          managerId: Number(
            query.franchiseManagerId,
          ),
        },
      );
    }

    if (query?.createdBy) {
  qb.andWhere(
    'mitra."createdBy" = :createdBy',
    {
      createdBy: Number(
        query.createdBy,
      ),
    },
  );
}

    qb.orderBy(
      'mitra."createdAt"',
      'DESC',
    );

    return qb.getMany();
  }

  async getSolarMitra(id: number) {
    const mitra =
      await this.solarMitraRepository.findOne({
        where: {
          id: Number(id),
          isHidden: false,
        },
      });

    if (!mitra) {
      throw new NotFoundException(
        'Solar Mitra not found',
      );
    }

    return mitra;
  }

  async updateSolarMitraInterestStatus(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.interestStatus || '',
  ).trim().toUpperCase();

  if (
    ![
      SolarMitraInterestStatus.INTERESTED,
      SolarMitraInterestStatus.NOT_INTERESTED,
    ].includes(status as SolarMitraInterestStatus)
  ) {
    throw new BadRequestException(
      'Interest status must be INTERESTED or NOT_INTERESTED',
    );
  }

  const reason = String(
  body?.interestReason || '',
).trim();

if (
  status === SolarMitraInterestStatus.NOT_INTERESTED &&
  !reason
) {
  throw new BadRequestException(
    'Reason is required when marking a Solar Mitra as Not Interested',
  );
}

if (reason.length > 2000) {
  throw new BadRequestException(
    'Calling verification reason cannot exceed 2000 characters',
  );
}

const mitra = await this.getSolarMitra(mitraId);

mitra.interestStatus =
  status as SolarMitraInterestStatus;

mitra.interestReason =
  status === SolarMitraInterestStatus.NOT_INTERESTED
    ? reason
    : null;

  mitra.interestUpdatedAt = new Date();

  mitra.interestUpdatedBy = Number(user.id);

  mitra.interestUpdatedByName =
  String(user?.name || '').trim();

  await this.solarMitraRepository.save(mitra);

  return {
    message: 'Solar Mitra interest status updated successfully',
    id: mitra.id,
    interestStatus: mitra.interestStatus,
interestReason: mitra.interestReason,
interestUpdatedAt: mitra.interestUpdatedAt,
    interestUpdatedBy: mitra.interestUpdatedBy,
    interestUpdatedByName: mitra.interestUpdatedByName,
  };
}

async updateSolarMitraApprovalStatus(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.approvalStatus || '',
  ).trim().toUpperCase();

  if (
    ![
      SolarMitraApprovalStatus.APPROVED,
      SolarMitraApprovalStatus.REJECTED,
    ].includes(status as SolarMitraApprovalStatus)
  ) {
    throw new BadRequestException(
      'Approval status must be APPROVED or REJECTED',
    );
  }

  const reason = String(
    body?.approvalReason || '',
  ).trim();

  if (
    status === SolarMitraApprovalStatus.REJECTED &&
    !reason
  ) {
    throw new BadRequestException(
      'Rejection reason is required',
    );
  }

  if (reason.length > 2000) {
    throw new BadRequestException(
      'Approval reason cannot exceed 2000 characters',
    );
  }

  return this.dataSource.transaction(
    async (manager) => {
      const repository =
        manager.getRepository(SolarMitra);

      const mitra = await repository.findOne({
        where: { id: mitraId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!mitra) {
        throw new NotFoundException(
          'Solar Mitra not found',
        );
      }

      if (
        mitra.interestStatus !==
        SolarMitraInterestStatus.INTERESTED
      ) {
        throw new BadRequestException(
          'Only interested Solar Mitras can be approved or rejected',
        );
      }

      if (
        mitra.approvalStatus !==
        SolarMitraApprovalStatus.PENDING
      ) {
        throw new BadRequestException(
          'Only pending Solar Mitras can be reviewed',
        );
      }

      mitra.approvalStatus =
        status as SolarMitraApprovalStatus;

      mitra.approvalReason =
        status === SolarMitraApprovalStatus.REJECTED
          ? reason
          : null;

      mitra.approvalUpdatedAt = new Date();
      mitra.approvalUpdatedBy = Number(user.id);
      mitra.approvalUpdatedByName =
        String(user?.name || '').trim();

      const saved = await repository.save(mitra);

      return {
        message:
          status === SolarMitraApprovalStatus.APPROVED
            ? 'Solar Mitra approved successfully'
            : 'Solar Mitra rejected successfully',
        id: saved.id,
        approvalStatus: saved.approvalStatus,
        approvalReason: saved.approvalReason,
        approvalUpdatedAt: saved.approvalUpdatedAt,
        approvalUpdatedBy: saved.approvalUpdatedBy,
        approvalUpdatedByName:
          saved.approvalUpdatedByName,
      };
    },
  );
}

private async isCreatorPayoutEligible(
  mitra: SolarMitra,
  manager: EntityManager = this.dataSource.manager,
): Promise<boolean> {

  if (
  mitra.status !== SolarMitraStatus.ACTIVE ||
  mitra.isHidden
) {
  return false;
}

  if (
    mitra.posterVerificationStatus !==
    SolarMitraPosterVerificationStatus.ATTACHED
  ) {
    return false;
  }

  if (!mitra.createdBy) {
    return false;
  }

  if (
    mitra.createdByRole ===
    UserRole.SOLAR_MITRA_ASSISTANT
  ) {
    return false;
  }

  const creator = await manager
  .getRepository(User)
  .findOne({
    where: {
      id: Number(mitra.createdBy),
    },
  });

  if (!creator) {
    return false;
  }

  const creatorRoles = Array.isArray(creator.roles)
    ? creator.roles
    : [];

  if (
    creatorRoles.includes(
      UserRole.SOLAR_MITRA_ASSISTANT,
    )
  ) {
    return false;
  }

  return true;
}

private async ensureCreatorPayout(
  mitra: SolarMitra,
): Promise<SolarMitraCreatorPayout | null> {
  return this.dataSource.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(
          manager,
        );

      const mitraRepository =
        manager.getRepository(SolarMitra);

      const payoutRepository =
        manager.getRepository(
          SolarMitraCreatorPayout,
        );

      const currentMitra =
        await mitraRepository.findOne({
          where: {
            id: mitra.id,
          },
          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!currentMitra) {
        return null;
      }

      const existing =
        await payoutRepository.findOne({
          where: {
            solarMitraId: currentMitra.id,
          },
        });

      /*
       * Never recreate or overwrite an existing
       * payout, including PAID and CANCELLED.
       */
      if (existing) {
        return existing;
      }

      const eligible =
        await this.isCreatorPayoutEligible(
          currentMitra,
          manager,
        );

      if (!eligible) {
        return null;
      }

      const settings =
        await this.getOrCreateSettings();

      const amount = Number(
        settings.creatorPayoutAmount ?? 0,
      );

      if (
        !Number.isFinite(amount) ||
        amount <= 0
      ) {
        return null;
      }

      const payout =
        payoutRepository.create({
          solarMitraId:
            currentMitra.id,

          solarMitraName:
            currentMitra.name,

          creatorId:
            Number(currentMitra.createdBy),

          creatorName:
            currentMitra.createdByName ?? null,

          creatorRole:
            currentMitra.createdByRole ?? null,

          payoutAmount:
            amount,

          status:
            SolarMitraCreatorPayoutStatus.ELIGIBLE,

          eligibleAt:
            currentMitra.posterVerifiedAt ??
            new Date(),
        });

      await payoutRepository
        .createQueryBuilder()
        .insert()
        .values(payout)
        .orIgnore()
        .execute();

      return payoutRepository.findOne({
        where: {
          solarMitraId: currentMitra.id,
        },
      });
    },
  );
}

async updateSolarMitraPosterVerification(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.posterVerificationStatus || '',
  )
    .trim()
    .toUpperCase();

  if (
    ![
      SolarMitraPosterVerificationStatus.ATTACHED,
      SolarMitraPosterVerificationStatus.REJECTED,
    ].includes(
      status as SolarMitraPosterVerificationStatus,
    )
  ) {
    throw new BadRequestException(
      'Verification status must be ATTACHED or REJECTED',
    );
  }

  const remarks = String(
    body?.remarks || '',
  ).trim();

  if (
    status ===
      SolarMitraPosterVerificationStatus.REJECTED &&
    !remarks
  ) {
    throw new BadRequestException(
      'Remarks are required when rejecting poster verification',
    );
  }

  /*
   * Preserve existing Solar Mitra lookup validation.
   */
  await this.getSolarMitra(mitraId);

  const mitra =
    await this.dataSource.transaction(
      async (manager) => {
        await this.solarMitraNetworkService
          .lockNetworkFinancialOperations(
            manager,
          );

        const mitraRepository =
          manager.getRepository(SolarMitra);

        const currentMitra =
          await mitraRepository.findOne({
            where: {
              id: mitraId,
            },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        if (!currentMitra) {
          throw new NotFoundException(
            'Solar Mitra not found',
          );
        }

        if (currentMitra.isHidden) {
          throw new BadRequestException(
            'Hidden Solar Mitra cannot be verified',
          );
        }

        if (
          currentMitra.posterVerificationStatus ===
          SolarMitraPosterVerificationStatus.REJECTED
        ) {
          throw new BadRequestException(
            'This poster proof was rejected. Upload a new installation photo before verification.',
          );
        }

        if (
          currentMitra.posterVerificationStatus ===
          SolarMitraPosterVerificationStatus.ATTACHED
        ) {
          throw new BadRequestException(
            'This QR poster installation is already verified.',
          );
        }

        if (
          currentMitra.posterVerificationStatus !==
          SolarMitraPosterVerificationStatus.PENDING_VERIFICATION
        ) {
          throw new BadRequestException(
            'Only pending poster installation proofs can be verified.',
          );
        }

        const hasBothPosterPhotos = Boolean(
          currentMitra
            .qrPosterInstallationPhotoUrl
            ?.trim() &&
          currentMitra
            .qrPosterInstallationPhotoUrl2
            ?.trim(),
        );

        if (!hasBothPosterPhotos) {
          throw new BadRequestException(
            'Both Poster Photo and QR Photo must be uploaded before verification.',
          );
        }

        currentMitra.posterVerificationStatus =
          status as SolarMitraPosterVerificationStatus;

        currentMitra.posterVerifiedAt =
          new Date();

        currentMitra.posterVerifiedBy =
          Number(user.id);

        currentMitra.posterVerifiedByName =
          String(
            user?.name || '',
          ).trim();

        currentMitra.posterVerificationRemarks =
          remarks || null;

        return mitraRepository.save(
          currentMitra,
        );
      },
    );

  /*
   * Generate Creator incentive only after the
   * poster verification transaction commits.
   */
  if (
    status ===
    SolarMitraPosterVerificationStatus.ATTACHED
  ) {
    try {
      await this.ensureCreatorPayout(mitra);
    } catch (error) {
      console.error(
        'Creator Payout generation failed after poster approval',
        {
          solarMitraId: mitra.id,
          error,
        },
      );
    }
  }

  return {
    message:
      status ===
      SolarMitraPosterVerificationStatus.ATTACHED
        ? 'QR poster installation verified successfully'
        : 'QR poster installation proof rejected',

    id: mitra.id,

    posterVerificationStatus:
      mitra.posterVerificationStatus,

    posterVerifiedAt:
      mitra.posterVerifiedAt,

    posterVerifiedBy:
      mitra.posterVerifiedBy,

    posterVerifiedByName:
      mitra.posterVerifiedByName,

    posterVerificationRemarks:
      mitra.posterVerificationRemarks,
  };
}

async updateSolarMitraShopStatus(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.shopStatus || '',
  ).trim().toUpperCase();

  if (
    status !== SolarMitraShopStatus.WITH_SHOP &&
    status !== SolarMitraShopStatus.WITHOUT_SHOP
  ) {
    throw new BadRequestException(
      'Shop Status must be WITH_SHOP or WITHOUT_SHOP',
    );
  }

  const mitra =
    await this.getSolarMitra(mitraId);

  mitra.shopStatus =
    status as SolarMitraShopStatus;

  await this.solarMitraRepository.save(mitra);

  return {
    message:
      'Solar Mitra Shop Status updated successfully',
    id: mitra.id,
    shopStatus: mitra.shopStatus,
  };
}


async updateSolarMitraBulkPrintingStatus(
  body: any,
  user: any,
) {
  const format = String(body?.format || '')
    .trim()
    .toUpperCase();

  if (!['POSTER', 'STANDEE'].includes(format)) {
    throw new BadRequestException(
      'Format must be POSTER or STANDEE',
    );
  }

  const status = String(body?.printingStatus || '')
    .trim()
    .toUpperCase();

  if (
    status !== SolarMitraPrintingStatus.PRINTED &&
    status !== SolarMitraPrintingStatus.UNPRINTED
  ) {
    throw new BadRequestException(
      'Printing status must be PRINTED or UNPRINTED',
    );
  }

  const ids = body?.mitraIds;

  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    ids.length > 1000 ||
    ids.some(
      (id: unknown) =>
        typeof id !== 'number' ||
        !Number.isSafeInteger(id) ||
        id <= 0,
    )
  ) {
    throw new BadRequestException(
      'mitraIds must contain 1 to 1000 positive integer IDs',
    );
  }

  const uniqueIds = [...new Set(ids)] as number[];

  const statusField =
    format === 'POSTER'
      ? 'posterPrintingStatus'
      : 'standeePrintingStatus';

  const updatedAtField =
    format === 'POSTER'
      ? 'posterPrintingUpdatedAt'
      : 'standeePrintingUpdatedAt';

  const updatedByField =
    format === 'POSTER'
      ? 'posterPrintingUpdatedBy'
      : 'standeePrintingUpdatedBy';

  const updatedByNameField =
    format === 'POSTER'
      ? 'posterPrintingUpdatedByName'
      : 'standeePrintingUpdatedByName';

  const result = await this.solarMitraRepository
    .createQueryBuilder()
    .update(SolarMitra)
    .set({
      [statusField]: status,
      [updatedAtField]: new Date(),
      [updatedByField]: Number(user.id),
      [updatedByNameField]: String(
        user?.name || '',
      ).trim(),
    })
    .where('id IN (:...ids)', {
      ids: uniqueIds,
    })
    .execute();

  return {
    message: 'Bulk printing status updated successfully',
    format,
    printingStatus: status,
    requestedCount: uniqueIds.length,
    updatedCount: result.affected ?? 0,
  };
}

async getCollectionCollectorOptions() {
  const users = await this.dataSource
    .getRepository(User)
    .find({
      select: {
        id: true,
        name: true,
        roles: true,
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
    .filter((user) =>
      Array.isArray(user.roles) &&
      user.roles.some(
        (role) => role !== UserRole.SOLAR_MITRA,
      ),
    )
    .map((user) => ({
      id: user.id,
      name: user.name,
    }));
}

async updateSolarMitraCollectionStatus(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.collectionStatus || '',
  ).trim().toUpperCase();

  if (
    status !== 'COLLECTED' &&
    status !== 'NOT_COLLECTED' &&
    status !== 'NOT_MARKED'
  ) {
    throw new BadRequestException(
      'Collection status must be COLLECTED, NOT_COLLECTED or NOT_MARKED',
    );
  }

  const mitra = await this.getSolarMitra(mitraId);

  let collectionCollectorUserId: number | null = null;
  let collectionCollectorName: string | null = null;
  let collectionCollectorType:
    | 'CRM_USER'
    | 'MANUAL'
    | null = null;

  if (status === 'COLLECTED') {
    const collectorType = String(
      body?.collectionCollectorType || '',
    ).trim().toUpperCase();

    if (collectorType === 'CRM_USER') {
      const collectorUserId = Number(
        body?.collectionCollectorUserId,
      );

      if (
        !Number.isInteger(collectorUserId) ||
        collectorUserId <= 0
      ) {
        throw new BadRequestException(
          'Please select the user who collected the material',
        );
      }

      const collector = await this.dataSource
        .getRepository(User)
        .findOne({
          where: {
            id: collectorUserId,
            isHidden: false,
          },
        });

      if (
  !collector ||
  !Array.isArray(collector.roles) ||
  !collector.roles.some(
    (role) => role !== UserRole.SOLAR_MITRA,
  )
) {
  throw new BadRequestException(
    'Please select an active CRM user',
  );
}

      collectionCollectorUserId = collector.id;
      collectionCollectorName = collector.name;
      collectionCollectorType = 'CRM_USER';

    } else if (collectorType === 'MANUAL') {
      const collectorName = String(
        body?.collectionCollectorName || '',
      ).trim().replace(/\s+/g, ' ');

      if (
        !collectorName ||
        collectorName.length > 150
      ) {
        throw new BadRequestException(
          'Please enter a valid collector name (maximum 150 characters)',
        );
      }

      collectionCollectorName = collectorName;
      collectionCollectorType = 'MANUAL';

    } else {
      throw new BadRequestException(
        'Please select or enter the person who collected the material',
      );
    }
  }

  const collectionUpdatedAt = new Date();
  const collectionUpdatedBy = Number(user.id);
  const collectionUpdatedByName =
    String(user?.name || '').trim();

  const collectionDetails: Partial<SolarMitra> = {
    collectionStatus: status,
    collectionCollectorUserId,
    collectionCollectorName,
    collectionCollectorType,
    collectionUpdatedAt,
    collectionUpdatedBy,
    collectionUpdatedByName,
  };

  await this.solarMitraRepository.update(
    mitra.id,
    collectionDetails,
  );

  return {
    message:
      'Solar Mitra collection status updated successfully',
    id: mitra.id,
    ...collectionDetails,
  };
}

async updateSolarMitraPrintingStatus(
  mitraId: number,
  body: any,
  user: any,
) {
  const status = String(
    body?.printingStatus || '',
  ).trim().toUpperCase();

  if (
    ![
      SolarMitraPrintingStatus.PRINTED,
      SolarMitraPrintingStatus.UNPRINTED,
    ].includes(status as SolarMitraPrintingStatus)
  ) {
    throw new BadRequestException(
      'Printing status must be PRINTED or UNPRINTED',
    );
  }

  const mitra = await this.getSolarMitra(mitraId);

  mitra.printingStatus =
    status as SolarMitraPrintingStatus;

  mitra.printingUpdatedAt = new Date();

  mitra.printingUpdatedBy = Number(user.id);

  mitra.printingUpdatedByName =
    String(user?.name || '').trim();

  await this.solarMitraRepository.save(mitra);

  return {
    message:
      'Solar Mitra printing status updated successfully',
    id: mitra.id,
    printingStatus: mitra.printingStatus,
    printingUpdatedAt: mitra.printingUpdatedAt,
    printingUpdatedBy: mitra.printingUpdatedBy,
    printingUpdatedByName:
      mitra.printingUpdatedByName,
  };
}

  async getSolarMitraByLinkedUserId(
  userId: number,
) {
  const normalizedUserId =
    Number(userId);

  if (
    !Number.isInteger(normalizedUserId) ||
    normalizedUserId <= 0
  ) {
    throw new NotFoundException(
      'Solar Mitra profile not found',
    );
  }

  const mitra =
    await this.solarMitraRepository.findOne({
      where: {
        linkedUserId: normalizedUserId,
        isHidden: false,
      },
    });

  if (!mitra) {
    throw new NotFoundException(
      'Solar Mitra profile not found',
    );
  }

  return mitra;
}

async updateMyPaymentDetails(
  userId: number,
  body: any,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  if (
    body?.bankAccountNumber !== undefined
  ) {
    const accountNumber = String(
      body.bankAccountNumber ?? '',
    ).trim();

    if (
      accountNumber &&
      !/^[0-9]{6,20}$/.test(accountNumber)
    ) {
      throw new BadRequestException(
        'Enter a valid bank account number',
      );
    }

    mitra.bankAccountNumber =
      accountNumber;
  }

  if (
    body?.bankIfscCode !== undefined
  ) {
    const ifsc = String(
      body.bankIfscCode ?? '',
    ).trim().toUpperCase();

    if (
      ifsc &&
      !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)
    ) {
      throw new BadRequestException(
        'Enter a valid IFSC code',
      );
    }

    mitra.bankIfscCode = ifsc;
  }

  // Payment QR is handled separately by
  // an authenticated image-upload endpoint.

  await this.solarMitraRepository.save(
    mitra,
  );

  return this.getMySolarMitraProfile(
    userId,
  );
}

async getMySolarMitraProfile(
  userId: number,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  return {
    id: mitra.id,
    name: mitra.name,
    businessName:
      mitra.businessName || null,
    primaryPhone:
      mitra.primaryPhone,
    secondaryPhone:
      mitra.secondaryPhone || null,
    email:
      mitra.email || null,
    address:
      mitra.address || null,
    area:
      mitra.area || null,
    city:
      mitra.city || null,
    state:
      mitra.state || null,
    gpsLatitude:
      mitra.gpsLatitude ?? null,
    gpsLongitude:
      mitra.gpsLongitude ?? null,
    gpsAddress:
      mitra.gpsAddress || null,
        shopPhotoUrl:
      mitra.shopPhotoUrl || null,

    bankAccountNumber:
      mitra.bankAccountNumber || null,

    bankIfscCode:
      mitra.bankIfscCode || null,

    paymentQrCodeUrl:
      mitra.paymentQrCodeUrl || null,

    qrPosterInstallationPhotoUrl:
      mitra.qrPosterInstallationPhotoUrl || null,

      qrPosterInstallationPhotoUrl2:
  mitra.qrPosterInstallationPhotoUrl2 || null,

    publicReferralToken:
      mitra.publicReferralToken,
    status:
      mitra.status,
  };
}

  async updateSolarMitra(
  id: number,
  body: any,
  user: any,
) {

  body = { ...body };

delete body.collectionStatus;
delete body.collectionUpdatedAt;
delete body.collectionUpdatedBy;
delete body.collectionUpdatedByName;
delete body.collectionCollectorUserId;
delete body.collectionCollectorName;
delete body.collectionCollectorType;

  const roles: UserRole[] =
    Array.isArray(user?.roles)
      ? user.roles
      : [];

  const isSolarMitraAssistant =
  roles.includes(
    UserRole.SOLAR_MITRA_ASSISTANT,
  ) &&
  !roles.includes(UserRole.OWNER) &&
  !roles.includes(UserRole.FRANCHISE_HEAD) &&
  !roles.includes(UserRole.MARKETING_HEAD);

  if (isSolarMitraAssistant) {
    body = { ...body };

    delete body.payoutAmountOverride;
    delete body.requiredPaymentPercentageOverride;
    delete body.franchiseManagerId;
    delete body.franchiseManagerName;
  }

    const canAssignFranchiseManager =
  roles.includes(UserRole.OWNER) ||
  roles.includes(UserRole.FRANCHISE_HEAD) ||
  roles.includes(UserRole.MARKETING_HEAD);

  if (!canAssignFranchiseManager) {
    body = { ...body };

    delete body.franchiseManagerId;
    delete body.franchiseManagerName;
  }

  const mitra =
    await this.getSolarMitra(id);

    const isSolarMitraOnly =
  roles.includes(UserRole.SOLAR_MITRA) &&
  roles.every(
    (role) => role === UserRole.SOLAR_MITRA,
  );

if (isSolarMitraOnly) {
  if (
    Number(mitra.createdBy) !== Number(user.id) ||
    mitra.isHidden
  ) {
    throw new ForbiddenException(
      'You can only update Solar Mitras created by you',
    );
  }

  const allowedFields = [
    'name',
    'businessName',
    'secondaryPhone',
    'address',
    'area',
    'city',
    'state',
    'shopStatus',
    'shopPhotoUrl',
    'gpsLatitude',
    'gpsLongitude',
    'gpsAddress',
  ];

  body = Object.fromEntries(
    Object.entries(body || {}).filter(
      ([key]) => allowedFields.includes(key),
    ),
  );
}

if (body?.shopPhotoUrl !== undefined) {
  const previousPhotoUrl = String(
    mitra.shopPhotoUrl || '',
  ).trim();

  const requestedPhotoUrl = String(
    body.shopPhotoUrl || '',
  ).trim();

  if (
    requestedPhotoUrl !== previousPhotoUrl
  ) {
    if (requestedPhotoUrl) {
      this.validateShopPhotoGps(body);
    } else {
      body.shopPhotoUrl = null;
      body.gpsLatitude = null;
      body.gpsLongitude = null;
      body.gpsAddress = null;
    }
  }
}

  /*
   * Prepare login-account changes separately from
   * ordinary Solar Mitra profile changes.
   */
  const requestedName =
  body?.name !== undefined
    ? String(body.name || '').trim()
    : mitra.name;

if (!requestedName) {
  throw new BadRequestException(
    'Solar Mitra name is required',
  );
}

if (body?.businessName !== undefined) {
  const businessName =
    String(body.businessName || '')
      .trim()
      .toUpperCase();

  if (!businessName) {
    throw new BadRequestException(
      'Business / Shop Name is required',
    );
  }

  body = {
    ...body,
    businessName,
  };
}

if (body?.shopStatus !== undefined) {
  const shopStatus =
    String(body.shopStatus || '').trim();

  if (
    shopStatus !== SolarMitraShopStatus.WITH_SHOP &&
    shopStatus !== SolarMitraShopStatus.WITHOUT_SHOP &&
    shopStatus !== SolarMitraShopStatus.NOT_SET
  ) {
    throw new BadRequestException(
      'Invalid Shop Status. Select With Shop or Without Shop.',
    );
  }

  body = {
    ...body,
    shopStatus,
  };
}

  const requestedEmail =
    body?.email !== undefined
      ? String(body.email || '')
          .trim()
          .toLowerCase()
      : String(mitra.email || '')
          .trim()
          .toLowerCase();

  if (!requestedEmail) {
    throw new BadRequestException(
      'Email is required for Solar Mitra login',
    );
  }

  const requestedPassword =
    String(
      body?.password ||
      body?.portalPassword ||
      '',
    ).trim();

  if (
    requestedPassword &&
    requestedPassword.length < 4
  ) {
    throw new BadRequestException(
      'Password must be at least 4 characters',
    );
  }

  /*
   * Validate primary phone before entering the
   * transaction.
   */
  let requestedPrimaryPhone =
    mitra.primaryPhone;

  if (body?.primaryPhone !== undefined) {
    requestedPrimaryPhone =
      this.normalizePhone(
        body.primaryPhone,
      );

    if (
      requestedPrimaryPhone.length !== 10
    ) {
      throw new BadRequestException(
        'Valid 10 digit primary phone is required',
      );
    }

    const existing =
      await this.solarMitraRepository
        .createQueryBuilder('other')
        .where(
          `RIGHT(
            REGEXP_REPLACE(
              COALESCE(
                other."primaryPhone",
                ''
              ),
              '[^0-9]',
              '',
              'g'
            ),
            10
          ) = :phone`,
          {
            phone:
              requestedPrimaryPhone,
          },
        )
        .andWhere(
          'other."isHidden" = false',
        )
        .andWhere(
          'other.id != :id',
          {
            id: mitra.id,
          },
        )
        .getOne();

    if (existing) {
      throw new BadRequestException(
        'Solar Mitra with this phone already exists',
      );
    }
  }

  let requestedSecondaryPhone:
    string | null =
      (mitra as any).secondaryPhone ||
      null;

  if (
    body?.secondaryPhone !== undefined
  ) {
    requestedSecondaryPhone =
      body.secondaryPhone
        ? this.normalizePhone(
            body.secondaryPhone,
          )
        : null;

    if (
      requestedSecondaryPhone &&
      requestedSecondaryPhone.length !== 10
    ) {
      throw new BadRequestException(
        'Valid 10 digit secondary phone is required',
      );
    }
  }

  /*
   * Validate payout percentage before making
   * either profile or login-account changes.
   */
  let requestedPaymentPercentage:
    number | null =
      (mitra as any)
        .requiredPaymentPercentageOverride ??
      null;

  if (
    body
      ?.requiredPaymentPercentageOverride !==
    undefined
  ) {
    const value =
      body
        .requiredPaymentPercentageOverride;

    requestedPaymentPercentage =
      value !== null &&
      value !== ''
        ? Number(value)
        : null;

    if (
      requestedPaymentPercentage !==
        null &&
      (
        !Number.isFinite(
          requestedPaymentPercentage,
        ) ||
        requestedPaymentPercentage < 0 ||
        requestedPaymentPercentage > 100
      )
    ) {
      throw new BadRequestException(
        'Project payment percentage must be between 0 and 100',
      );
    }
  }

  /*
   * Validate status before the transaction.
   */
  let requestedStatus =
    mitra.status;

  if (body?.status !== undefined) {
    requestedStatus =
      String(
        body.status || '',
      ).trim() as SolarMitraStatus;

    if (
      !Object.values(
        SolarMitraStatus,
      ).includes(requestedStatus)
    ) {
      throw new BadRequestException(
        'Invalid Solar Mitra status',
      );
    }
  }

  /*
   * If this Mitra already has a CRM User,
   * protect against changing the email to one
   * belonging to another CRM user.
   *
   * If it is an older Mitra without linkedUserId,
   * the same check prevents us from silently
   * taking over somebody else's CRM account.
   */
  const emailOwner =
    await this.dataSource
      .getRepository(User)
      .findOne({
        where: {
          email: requestedEmail,
        },
      });

  if (
    emailOwner &&
    (
      !mitra.linkedUserId ||
      emailOwner.id !==
        Number(mitra.linkedUserId)
    )
  ) {
    throw new BadRequestException(
      'User with this email already exists',
    );
  }

  /*
   * Older Solar Mitra records may pre-date the
   * CRM User linkage.
   *
   * We can create their CRM login during edit,
   * but only when a password has been supplied.
   */
  if (
    !mitra.linkedUserId &&
    !requestedPassword
  ) {
    throw new BadRequestException(
      'Password is required to create CRM login for this Solar Mitra',
    );
  }

  return this.dataSource.transaction(
  async (manager) => {
    await this.solarMitraNetworkService
      .lockNetworkFinancialOperations(
        manager,
      );

    const userRepository =
      manager.getRepository(User);

      const mitraRepository =
        manager.getRepository(
          SolarMitra,
        );

      const transactionalMitra =
  await mitraRepository.findOne({
    where: {
      id: mitra.id,
    },
    lock: {
      mode: 'pessimistic_write',
    },
  });

      if (!transactionalMitra) {
        throw new NotFoundException(
          'Solar Mitra not found',
        );
      }

      /*
       * Existing linked CRM User:
       * synchronize name/email and optionally
       * password.
       */
      if (
        transactionalMitra.linkedUserId
      ) {
        const linkedUser =
          await userRepository.findOne({
            where: {
              id: Number(
                transactionalMitra
                  .linkedUserId,
              ),
            },
          });

        if (!linkedUser) {
          throw new NotFoundException(
            'Linked Solar Mitra CRM user not found',
          );
        }

        if (body?.name !== undefined) {
          linkedUser.name = requestedName;
        }

        if (body?.email !== undefined) {
          linkedUser.email = requestedEmail;
        }

        /*
         * Keep this account as a Solar Mitra.
         * Do not replace other roles if any were
         * intentionally added later.
         */
        const currentRoles =
          Array.isArray(
            linkedUser.roles,
          )
            ? linkedUser.roles
            : [];

        if (
          !currentRoles.includes(
            UserRole.SOLAR_MITRA,
          )
        ) {
          linkedUser.roles = [
            ...currentRoles,
            UserRole.SOLAR_MITRA,
          ];
        }

        if (requestedPassword) {
          linkedUser.password =
            await bcrypt.hash(
              requestedPassword,
              10,
            );
        }

        await userRepository.save(
          linkedUser,
        );
      } else {
        /*
         * Legacy Solar Mitra:
         * create its normal CRM User now and
         * permanently link the profile.
         */
        const hashedPassword =
          await bcrypt.hash(
            requestedPassword,
            10,
          );

        const linkedUser =
          userRepository.create({
            name: requestedName,
            email: requestedEmail,
            password: hashedPassword,
            roles: [
              UserRole.SOLAR_MITRA,
            ],
          });

        const savedUser =
          await userRepository.save(
            linkedUser,
          );

        transactionalMitra.linkedUserId =
          savedUser.id;
      }

      if (body?.name !== undefined) {
        transactionalMitra.name = requestedName;
      }

if (body?.shopStatus !== undefined) {
  transactionalMitra.shopStatus =
    body.shopStatus as SolarMitraShopStatus;
}

if (body?.primaryPhone !== undefined) {
        transactionalMitra.primaryPhone =
          requestedPrimaryPhone;
      }

      if (body?.secondaryPhone !== undefined) {
        (transactionalMitra as any).secondaryPhone =
          requestedSecondaryPhone;
      }

      /*
       * Login email and profile email stay
       * synchronized.
       */
      if (body?.email !== undefined) {
        transactionalMitra.email = requestedEmail;
      }

      const nullableTextFields = [
        'businessName',
        'address',
        'area',
        'city',
        'state',
        'gpsAddress',
        'shopPhotoUrl',
        'qrPosterInstallationPhotoUrl',
        'franchiseManagerName',
      ];

      for (
        const field of nullableTextFields
      ) {
        if (
          body?.[field] !== undefined
        ) {
          (transactionalMitra as any)[
            field
          ] =
            String(
              body[field] || '',
            ).trim() || null;
        }
      }

      if (
        body?.gpsLatitude !== undefined
      ) {
        (transactionalMitra as any)
          .gpsLatitude =
          body.gpsLatitude !== null &&
          body.gpsLatitude !== ''
            ? Number(
                body.gpsLatitude,
              )
            : null;
      }

      if (
        body?.gpsLongitude !== undefined
      ) {
        (transactionalMitra as any)
          .gpsLongitude =
          body.gpsLongitude !== null &&
          body.gpsLongitude !== ''
            ? Number(
                body.gpsLongitude,
              )
            : null;
      }

      if (
        body?.payoutAmountOverride !==
        undefined
      ) {
        const value =
          body.payoutAmountOverride;

        (transactionalMitra as any)
          .payoutAmountOverride =
          value !== null &&
          value !== ''
            ? Number(value)
            : null;
      }

      if (body?.requiredPaymentPercentageOverride !== undefined) {
        (transactionalMitra as any)
          .requiredPaymentPercentageOverride =
          requestedPaymentPercentage;
      }

      if (
        body?.franchiseManagerId !==
        undefined
      ) {
        (transactionalMitra as any)
          .franchiseManagerId =
          body.franchiseManagerId
            ? Number(
                body.franchiseManagerId,
              )
            : null;
      }

            /*
       * A rejected Solar Mitra can be submitted
       * for another review after correcting
       * relevant profile details.
       *
       * Do not reset approval for ordinary
       * updates or approved Solar Mitras.
       */
      const reviewFields = [
        'name',
        'businessName',
        'primaryPhone',
        'secondaryPhone',
        'address',
        'area',
        'city',
        'state',
        'shopStatus',
        'shopPhotoUrl',
        'gpsLatitude',
        'gpsLongitude',
        'gpsAddress',
      ];

      const hasCorrectedReviewDetails =
        reviewFields.some((field) => {
          if (body?.[field] === undefined) {
            return false;
          }

          const previousValue =
            (mitra as any)[field];

          const updatedValue =
            (transactionalMitra as any)[field];

          return String(previousValue ?? '') !==
            String(updatedValue ?? '');
        });

      if (
        transactionalMitra.approvalStatus ===
          SolarMitraApprovalStatus.REJECTED &&
        transactionalMitra.interestStatus ===
          SolarMitraInterestStatus.INTERESTED &&
        hasCorrectedReviewDetails
      ) {
        transactionalMitra.approvalStatus =
          SolarMitraApprovalStatus.PENDING;

        transactionalMitra.approvalResubmittedAt =
          new Date();

        /*
         * Preserve the previous rejection
         * reason and reviewer information
         * until a new decision is made.
         */
      }

      if (body?.status !== undefined) {
  transactionalMitra.status =
    requestedStatus;
}

      /*
       * portalPassword is legacy only.
       * Never persist a real password here.
       */
      (transactionalMitra as any)
        .portalPassword = null;

      (transactionalMitra as any)
        .updatedBy =
        user?.id
          ? Number(user.id)
          : null;

      (transactionalMitra as any)
        .updatedByName =
        String(
          user?.name || '',
        ).trim() || null;

      const savedMitra =
  await mitraRepository.save(
    transactionalMitra,
  );

if (
  savedMitra.status === SolarMitraStatus.INACTIVE ||
  savedMitra.status === SolarMitraStatus.BLOCKED
) {
  await manager
    .getRepository(SolarMitraCreatorPayout)
    .update(
      {
        solarMitraId: savedMitra.id,
        status: SolarMitraCreatorPayoutStatus.ELIGIBLE,
      },
      {
        status:
          SolarMitraCreatorPayoutStatus.CANCELLED,

        cancelledAt: new Date(),

        cancelledBy:
          Number(
            user?.id ||
            user?.userId ||
            user?.sub ||
            0,
          ) || null,

        cancelledByName:
          String(
            user?.name ||
            user?.email ||
            '',
          ).trim() || null,

        cancellationReason:
          `Solar Mitra status changed to ${savedMitra.status}`,
      },
    );
}

return savedMitra;
    },
  );
}

  async getPublicSolarMitraByToken(
  token: string,
) {
  const normalizedToken =
    String(token || '').trim();

  if (!normalizedToken) {
    throw new NotFoundException(
      'Solar Mitra referral link not found',
    );
  }

  const mitra =
    await this.solarMitraRepository.findOne({
      where: {
        publicReferralToken:
          normalizedToken,
        isHidden: false,
        status: SolarMitraStatus.ACTIVE,
      },
    });

  if (!mitra) {
    throw new NotFoundException(
      'Solar Mitra referral link not found',
    );
  }

  return mitra;
}

async getPublicReferralPage(
  token: string,
) {
  const mitra =
    await this.getPublicSolarMitraByToken(
      token,
    );

  /*
   * Return only information suitable for the
   * public referral page.
   *
   * Never return portalPassword, payout settings,
   * internal manager IDs or other CRM fields.
   */
  return {
    solarMitraName: mitra.name,
    businessName:
      mitra.businessName || null,
    area:
      mitra.area || null,
    city:
      mitra.city || null,
  };
}

async createPublicQrReferral(
  token: string,
  body: any,
) {
  const mitra =
    await this.getPublicSolarMitraByToken(
      token,
    );

  return this.createReferralForMitra(
    mitra.id,
    body,
    SolarMitraReferralSourceType.PUBLIC_QR,
    {
      id: null,
      name: null,
      type: 'PUBLIC_QR',
    },
  );
}

  async createReferralForMitra(
  solarMitraId: number,
  body: any,
  sourceType:
    SolarMitraReferralSourceType =
      SolarMitraReferralSourceType.MITRA_PORTAL,
  submittedBy?: {
    id?: number | null;
    name?: string | null;
    type?: string | null;
  },
) {
  const mitra =
    await this.solarMitraRepository.findOne({
      where: {
        id: Number(solarMitraId),
        isHidden: false,
      },
    });

  if (!mitra) {
    throw new NotFoundException(
      'Solar Mitra not found',
    );
  }

  if (mitra.status !== SolarMitraStatus.ACTIVE) {
    throw new BadRequestException(
      'Solar Mitra is not active',
    );
  }

  const customerName =
    String(body?.customerName || '').trim();

  const customerPhone =
    this.normalizePhone(body?.customerPhone);

  if (!customerName) {
    throw new BadRequestException(
      'Customer name is required',
    );
  }

  if (customerPhone.length !== 10) {
    throw new BadRequestException(
      'Valid 10 digit customer phone is required',
    );
  }

  /*
 * Prevent duplicate Solar Mitra attribution for the same
 * customer phone.
 *
 * A valid Solar Mitra referral creates its CRM Lead
 * immediately below. There is no separate referral
 * approval/conversion stage.
 */


  const alternatePhone =
    body?.alternatePhone
      ? this.normalizePhone(body.alternatePhone)
      : null;

  if (
    alternatePhone &&
    alternatePhone.length !== 10
  ) {
    throw new BadRequestException(
      'Valid 10 digit alternate phone is required',
    );
  }

  const referral =
    this.referralRepository.create({
      solarMitraId: mitra.id,

      solarMitraName: mitra.name,

      solarMitraBusinessName:
        mitra.businessName || null,

      solarMitraPhone:
        mitra.primaryPhone || null,

      solarMitraAddress:
        mitra.address || null,

      solarMitraArea:
        mitra.area || null,

      solarMitraCity:
        mitra.city || null,

      customerName,

      customerPhone,

      alternatePhone,

      customerAddress:
        String(
          body?.customerAddress || '',
        ).trim() || null,

      customerArea:
        String(
          body?.customerArea || '',
        ).trim() || null,

      customerCity:
        String(
          body?.customerCity || '',
        ).trim() || null,

      customerGpsLatitude:
        body?.customerGpsLatitude !== undefined &&
        body?.customerGpsLatitude !== null &&
        body?.customerGpsLatitude !== ''
          ? Number(body.customerGpsLatitude)
          : null,

      customerGpsLongitude:
        body?.customerGpsLongitude !== undefined &&
        body?.customerGpsLongitude !== null &&
        body?.customerGpsLongitude !== ''
          ? Number(body.customerGpsLongitude)
          : null,

      customerGpsAddress:
        String(
          body?.customerGpsAddress || '',
        ).trim() || null,

      remarks:
        String(body?.remarks || '').trim() ||
        null,

      sourceType,

      status:
        SolarMitraReferralStatus.SUBMITTED,

      submittedBy:
        submittedBy?.id
          ? Number(submittedBy.id)
          : null,

      submittedByName:
        String(
          submittedBy?.name || '',
        ).trim() || null,

      submittedByType:
        String(
          submittedBy?.type || '',
        ).trim() || null,
    } as Partial<SolarMitraReferral>);


  /*
   * Create the Solar Mitra referral and its CRM Lead
   * within the same database transaction.
   *
   * If any operation fails, both records roll back.
   */

return this.dataSource.transaction(
  async (manager) => {
    /*
     * Serialize Solar Mitra referral creation
     * for the same customer phone.
     */
    await manager.query(
      `SELECT pg_advisory_xact_lock(
        hashtext($1),
        hashtext($2)
      )`,
      ['CRM_LEAD_PHONE', customerPhone],
    );

    const existingReferral = await manager
      .getRepository(SolarMitraReferral)
      .createQueryBuilder('referral')
      .where(
        `RIGHT(
          REGEXP_REPLACE(
            COALESCE(referral."customerPhone", ''),
            '[^0-9]',
            '',
            'g'
          ),
          10
        ) = :phone`,
        { phone: customerPhone },
      )
      .andWhere(
        'referral."isHidden" = false',
      )
      .andWhere(
        'referral.status != :rejectedStatus',
        {
          rejectedStatus:
            SolarMitraReferralStatus.REJECTED,
        },
      )
      .getOne();

    if (existingReferral) {
      throw new BadRequestException(
        'Lead with this number already exists.',
      );
    }

    const savedReferral = await manager

        .getRepository(SolarMitraReferral)
        .save(referral);

      const leadData: Partial<Lead> = {
        name: savedReferral.customerName,
        phone: savedReferral.customerPhone,
        alternatePhone:
          savedReferral.alternatePhone || undefined,
        address:
          savedReferral.customerAddress || undefined,
        city:
          savedReferral.customerCity || undefined,
        source: 'SOLAR_MITRA',
        remarks:
          savedReferral.remarks || undefined,

        assignedTo: undefined,
        createdBy: undefined,
        createdByName: 'Solar Mitra Referral',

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
        potentialPercentage: 15,
      };

      const lead = await this.leadsService
        .createLeadWithDuplicateProtection(
          leadData,
          undefined,
          undefined,
          manager,
        );

      savedReferral.linkedLeadId = lead.id;

      savedReferral.status =
        SolarMitraReferralStatus.LEAD_CREATED;

      /*
       * Snapshot the applicable payout terms
       * when the referral successfully enters CRM.
       */
      const setting =
       await this.getOrCreateSettings(manager);

      savedReferral.payoutAmountSnapshot =
        mitra.payoutAmountOverride !== null &&
        mitra.payoutAmountOverride !== undefined
          ? Number(mitra.payoutAmountOverride)
          : Number(setting.defaultPayoutAmount);

      savedReferral.requiredPaymentPercentageSnapshot =
        mitra.requiredPaymentPercentageOverride !== null &&
        mitra.requiredPaymentPercentageOverride !== undefined
          ? Number(
              mitra.requiredPaymentPercentageOverride,
            )
          : Number(
              setting.requiredProjectPaymentPercentage,
            );

      savedReferral.payoutTermsSnapshottedAt =
        new Date();

      return manager
        .getRepository(SolarMitraReferral)
        .save(savedReferral);
    },
  );
}



private buildCreatorPerformanceRecord(
  record: any,
  allowedFields: string[],
) {
  const result: Record<string, any> = {
    customerDetailsRestricted: true,
  };

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(record, field)) {
      result[field] = record[field];
    }
  }

  return result;
}

sanitizeReferralForCreator(referral: any) {
  return {
    ...this.buildCreatorPerformanceRecord(referral, [
      'id',
      'solarMitraId',
      'solarMitraName',
      'solarMitraBusinessName',
      'solarMitraPhone',
      'solarMitraAddress',
      'solarMitraArea',
      'solarMitraCity',
      'sourceType',
      'status',
      'payoutAmountSnapshot',
      'requiredPaymentPercentageSnapshot',
      'payoutTermsSnapshottedAt',
      'createdAt',
      'updatedAt',
    ]),
    hasLinkedLead: Boolean(referral.linkedLeadId),
    hasLinkedMeeting: Boolean(referral.linkedMeetingId),
    hasLinkedProject: Boolean(referral.linkedProjectId),
  };
}

sanitizePayoutForCreator(payout: any) {
  return this.buildCreatorPerformanceRecord(payout, [
    'id',
    'solarMitraId',
    'solarMitraName',
    'solarMitraBusinessName',
    'referralId',
    'payoutAmount',
    'requiredProjectPaymentPercentage',
    'qualifyingPaymentPercentage',
    'status',
    'eligibleAt',
    'paidAt',
    'cancelledAt',
    'recoveryAmount',
    'recoveredAmount',
    'recoveredAt',
    'recoveryDeductedAmount',
    'netPaidAmount',
    'createdAt',
    'updatedAt',
  ]);
}

async getReferralCountSummary(
  allowedMitraIds?: number[],
) {
  if (
    allowedMitraIds !== undefined &&
    allowedMitraIds.length === 0
  ) {
    return { totalReferrals: 0 };
  }

  const qb = this.referralRepository
    .createQueryBuilder('referral')
    .where('referral."isHidden" = false');

  if (allowedMitraIds !== undefined) {
    qb.andWhere(
      'referral."solarMitraId" IN (:...allowedMitraIds)',
      { allowedMitraIds },
    );
  }

  const totalReferrals = await qb.getCount();

  return { totalReferrals };
}

async getMyReferralCountSummary(
  userId: number,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(userId);

  return this.getReferralCountSummary([
    Number(mitra.id),
  ]);
}

async listReferrals(query: any, creatorRestricted = false) {
  const qb =
    this.referralRepository
      .createQueryBuilder('referral')
      .where(
        'referral."isHidden" = false',
      );

  const search =
    String(query?.search || '').trim();

  if (search && creatorRestricted) {
    qb.andWhere(
      `(LOWER(COALESCE(referral."solarMitraName", ''))
          LIKE LOWER(:search) OR LOWER(COALESCE(referral."solarMitraBusinessName", ''))
          LIKE LOWER(:search) OR LOWER(COALESCE(referral."solarMitraPhone", ''))
          LIKE LOWER(:search) OR LOWER(COALESCE(referral."solarMitraCity", ''))
          LIKE LOWER(:search) OR LOWER(COALESCE(referral."solarMitraArea", ''))
          LIKE LOWER(:search))`,
      { search: `%${search}%` },
    );
  } else if (search) {
    qb.andWhere(
      `(
        LOWER(
          referral."customerName"
        ) LIKE LOWER(:search)

        OR referral."customerPhone"
          LIKE :search

        OR LOWER(
          COALESCE(
            referral."customerCity",
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          referral."solarMitraName"
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            referral."solarMitraBusinessName",
            ''
          )
        ) LIKE LOWER(:search)

        OR COALESCE(
          referral."solarMitraPhone",
          ''
        ) LIKE :search

        OR LOWER(
          COALESCE(
            referral."solarMitraCity",
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            referral."solarMitraArea",
            ''
          )
        ) LIKE LOWER(:search)
      )`,
      {
        search: `%${search}%`,
      },
    );
  }

  if (query?.status) {
    qb.andWhere(
      'referral.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query?.solarMitraId) {
    qb.andWhere(
      'referral."solarMitraId" = :solarMitraId',
      {
        solarMitraId:
          Number(query.solarMitraId),
      },
    );
  }

  if (!creatorRestricted && query?.linkedProjectId) {
    qb.andWhere(
      'referral."linkedProjectId" = :projectId',
      {
        projectId:
          Number(query.linkedProjectId),
      },
    );
  }

  qb.orderBy(
    'referral."createdAt"',
    'DESC',
  );

  return qb.getMany();
}

async getReferral(id: number) {
  const referral =
    await this.referralRepository.findOne({
      where: {
        id: Number(id),
        isHidden: false,
      },
    });

  if (!referral) {
    throw new NotFoundException(
      'Solar Mitra referral not found',
    );
  }

  return referral;
}

async generateCreatorPayoutReconciliation(query: any) {
  return this.dataSource.transaction(
    'SERIALIZABLE',
    async (manager) => {
      const settings = await manager
        .getRepository(SolarMitraSetting)
        .findOne({
          where: { isActive: true },
          order: { id: 'DESC' },
        });

      if (!settings) {
        throw new BadRequestException(
          'Active Solar Mitra settings not found',
        );
      }

      const payoutAmount = Number(
        settings.creatorPayoutAmount ?? 0,
      );

      const expectedAmount = Number(
        query?.expectedPayoutAmount,
      );

      const expectedEligibleCount = Number(
        query?.expectedEligibleCount,
      );

      if (
        !Number.isFinite(payoutAmount) ||
        payoutAmount <= 0
      ) {
        throw new BadRequestException(
          'Configure a Creator Payout amount greater than zero',
        );
      }

      if (
        !Number.isFinite(expectedAmount) ||
        expectedAmount <= 0 ||
        !Number.isSafeInteger(expectedEligibleCount) ||
        expectedEligibleCount <= 0
      ) {
        throw new BadRequestException(
          'A valid reconciliation preview is required',
        );
      }

      if (expectedAmount !== payoutAmount) {
        throw new BadRequestException(
          'Creator Payout amount changed. Refresh the preview.',
        );
      }

      const candidates = await this
        .buildCreatorPayoutReconciliationQuery(
          query,
          manager,
        )
        .getMany();

      const eligibleMitras: SolarMitra[] = [];
      let excludedCount = 0;

      for (const mitra of candidates) {
        const eligible =
          await this.isCreatorPayoutEligible(
            mitra,
            manager,
          );

        if (eligible) {
          eligibleMitras.push(mitra);
        } else {
          excludedCount++;
        }
      }

      if (
        eligibleMitras.length !== expectedEligibleCount
      ) {
        throw new BadRequestException(
          'Eligible payout count changed. Refresh the preview.',
        );
      }

      const createdPayoutIds: number[] = [];

      for (const mitra of eligibleMitras) {
        const result = await manager
          .createQueryBuilder()
          .insert()
          .into(SolarMitraCreatorPayout)
          .values({
            solarMitraId: mitra.id,
            solarMitraName: mitra.name,
            creatorId: Number(mitra.createdBy),
            creatorName: mitra.createdByName ?? null,
            creatorRole: mitra.createdByRole ?? null,
            payoutAmount,
            status:
              SolarMitraCreatorPayoutStatus.ELIGIBLE,
            eligibleAt:
              mitra.posterVerifiedAt ?? new Date(),
          })
          .orIgnore()
          .returning(['id'])
          .execute();

        const insertedId = Number(
          result.raw?.[0]?.id,
        );

        if (
          !Number.isSafeInteger(insertedId) ||
          insertedId <= 0
        ) {
          throw new BadRequestException(
            `Creator Payout for Solar Mitra ${mitra.id} was not inserted. Refresh the preview.`,
          );
        }

        createdPayoutIds.push(insertedId);
      }

      const createdCount = createdPayoutIds.length;

      return {
        message:
          'Historical Creator Payout reconciliation completed',
        creationMonth: query?.creationMonth || null,
        posterApprovalMonth:
          query?.posterApprovalMonth || null,
        creatorId: query?.creatorId || null,
        configuredPayoutAmount: payoutAmount,
        totalCandidates: candidates.length,
        createdCount,
        excludedCount,
        skippedCount: 0,
        createdTotalAmount:
          Math.round(createdCount * payoutAmount * 100) /
          100,
        createdPayoutIds,
      };
    },
  );
}

async previewCreatorPayoutReconciliation(query: any) {
  const settings = await this.getOrCreateSettings();

  const payoutAmount = Number(
    settings.creatorPayoutAmount ?? 0,
  );

  const candidates = await this
    .buildCreatorPayoutReconciliationQuery(query)
    .getMany();

  let eligibleCount = 0;
  let excludedCount = 0;

  const eligibleRecords: {
    solarMitraId: number;
    solarMitraName: string;
    creatorId: number;
    creatorName: string | null;
    posterVerifiedAt: Date | null;
  }[] = [];

  for (const mitra of candidates) {
    const eligible = await this.isCreatorPayoutEligible(
      mitra,
    );

    if (!eligible) {
      excludedCount++;
      continue;
    }

    eligibleCount++;

    eligibleRecords.push({
      solarMitraId: mitra.id,
      solarMitraName: mitra.name,
      creatorId: Number(mitra.createdBy),
      creatorName: mitra.createdByName ?? null,
      posterVerifiedAt: mitra.posterVerifiedAt ?? null,
    });
  }

  return {
    creationMonth: query?.creationMonth || null,
    posterApprovalMonth:
      query?.posterApprovalMonth || null,
    creatorId: query?.creatorId || null,

    configuredPayoutAmount: payoutAmount,

    totalCandidates: candidates.length,
    eligibleCount,
    excludedCount,

    estimatedTotalAmount:
      Math.round(
        eligibleCount * payoutAmount * 100,
      ) / 100,

    canGenerate:
      payoutAmount > 0 && eligibleCount > 0,

    records: eligibleRecords,
  };
}

private buildCreatorPayoutReconciliationQuery(
  query: any,
  manager: EntityManager = this.dataSource.manager,
) {
  const qb = manager
    .getRepository(SolarMitra)
    .createQueryBuilder('mitra')
    .leftJoin(
      SolarMitraCreatorPayout,
      'creatorPayout',
      '"creatorPayout"."solarMitraId" = "mitra"."id"',
    )
    .where('mitra."isHidden" = false')
    .andWhere('mitra."posterVerificationStatus" = :status', {
      status: SolarMitraPosterVerificationStatus.ATTACHED,
    })
    .andWhere('mitra."createdBy" IS NOT NULL')
    .andWhere('creatorPayout.id IS NULL');

  const applyMonth = (
    value: any,
    column: string,
    prefix: string,
  ) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    const month = String(value).trim();

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new BadRequestException(
        `${prefix} must be YYYY-MM`,
      );
    }

    const [year, monthNumber] = month.split('-').map(Number);

    const from = `${month}-01`;
    const to =
      monthNumber === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(monthNumber + 1).padStart(2, '0')}-01`;

    qb.andWhere(`${column} >= :${prefix}From`, {
      [`${prefix}From`]: from,
    });

    qb.andWhere(`${column} < :${prefix}To`, {
      [`${prefix}To`]: to,
    });
  };

  applyMonth(
    query?.creationMonth,
    'mitra."createdAt"',
    'creation',
  );

  applyMonth(
    query?.posterApprovalMonth,
    'mitra."posterVerifiedAt"',
    'poster',
  );

  if (query?.creatorId) {
    const creatorId = Number(query.creatorId);

    if (!Number.isSafeInteger(creatorId) || creatorId <= 0) {
      throw new BadRequestException('Invalid creator ID');
    }

    qb.andWhere('mitra."createdBy" = :creatorId', {
      creatorId,
    });
  }

  return qb.orderBy('mitra.id', 'ASC');
}

async listCreatorPayouts(query: any) {
  const qb = this.creatorPayoutRepository
    .createQueryBuilder('payout')
    .innerJoin(
      SolarMitra,
      'mitra',
      'mitra.id = payout."solarMitraId"',
    )
    .addSelect('mitra.createdAt', 'mitraCreatedAt')
    .addSelect('mitra.posterVerifiedAt', 'posterApprovedAt');

  const search = String(query?.search || '').trim();

  if (search) {
    qb.andWhere(
      `(
        LOWER(payout."solarMitraName") LIKE LOWER(:search)
        OR LOWER(COALESCE(payout."creatorName", ''))
          LIKE LOWER(:search)
      )`,
      { search: `%${search}%` },
    );
  }

  if (query?.status) {
    const status = String(query.status).trim().toUpperCase();

    if (
      !Object.values(SolarMitraCreatorPayoutStatus)
        .includes(status as SolarMitraCreatorPayoutStatus)
    ) {
      throw new BadRequestException('Invalid creator payout status');
    }

    qb.andWhere('payout.status = :status', { status });
  }

  if (query?.creatorId) {
    const creatorId = Number(query.creatorId);

    if (!Number.isSafeInteger(creatorId) || creatorId <= 0) {
      throw new BadRequestException('Invalid creator ID');
    }

    qb.andWhere('payout."creatorId" = :creatorId', { creatorId });
  }

  if (query?.solarMitraId) {
    const solarMitraId = Number(query.solarMitraId);

    if (!Number.isSafeInteger(solarMitraId) || solarMitraId <= 0) {
      throw new BadRequestException('Invalid Solar Mitra ID');
    }

    qb.andWhere(
      'payout."solarMitraId" = :solarMitraId',
      { solarMitraId },
    );
  }

  const applyMonthFilter = (
    value: any,
    column: string,
    prefix: string,
  ) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    const month = String(value).trim();

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new BadRequestException(
        `${prefix} must be in YYYY-MM format`,
      );
    }

    const [year, monthNumber] = month.split('-').map(Number);

    const from = `${month}-01`;

    const nextMonth =
      monthNumber === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(monthNumber + 1).padStart(2, '0')}-01`;

    qb.andWhere(`${column} >= :${prefix}From`, {
      [`${prefix}From`]: from,
    });

    qb.andWhere(`${column} < :${prefix}To`, {
      [`${prefix}To`]: nextMonth,
    });
  };

  applyMonthFilter(
    query?.creationMonth,
    'mitra."createdAt"',
    'creation',
  );

  applyMonthFilter(
    query?.posterApprovalMonth,
    'mitra."posterVerifiedAt"',
    'poster',
  );

  qb.orderBy('payout."eligibleAt"', 'DESC')
    .addOrderBy('payout.id', 'DESC');

  const { entities, raw } = await qb.getRawAndEntities();

  return entities.map((payout, index) => ({
    ...payout,
    mitraCreatedAt: raw[index]?.mitraCreatedAt ?? null,
    posterApprovedAt: raw[index]?.posterApprovedAt ?? null,
  }));
}

async listPayouts(query: any, creatorRestricted = false) {
  const qb =
    this.payoutRepository
      .createQueryBuilder('payout');

  const search =
    String(query?.search || '').trim();

  if (search && creatorRestricted) {
    qb.andWhere(
      `(LOWER(COALESCE(payout."solarMitraName", ''))
          LIKE LOWER(:search) OR LOWER(COALESCE(payout."solarMitraBusinessName", ''))
          LIKE LOWER(:search))`,
      { search: `%${search}%` },
    );
  } else if (search) {
    qb.andWhere(
      `(
        LOWER(
          COALESCE(
            payout."solarMitraName",
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            payout."solarMitraBusinessName",
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            payout."customerName",
            ''
          )
        ) LIKE LOWER(:search)

        OR COALESCE(
          payout."customerPhone",
          ''
        ) LIKE :search
      )`,
      {
        search: `%${search}%`,
      },
    );
  }

  if (query?.status) {
    qb.andWhere(
      'payout.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query?.solarMitraId) {
    qb.andWhere(
      'payout."solarMitraId" = :solarMitraId',
      {
        solarMitraId:
          Number(query.solarMitraId),
      },
    );
  }

  if (!creatorRestricted && query?.projectId) {
    qb.andWhere(
      'payout."projectId" = :projectId',
      {
        projectId:
          Number(query.projectId),
      },
    );
  }

  qb.orderBy(
    'payout."createdAt"',
    'DESC',
  );

  return qb.getMany();
}

async getPayoutPaymentDetails(
  payoutId: number,
) {
  const payout =
    await this.getPayout(payoutId);

  const mitra =
    await this.solarMitraRepository.findOne({
      where: {
        id: Number(payout.solarMitraId),
      },
    });

  if (!mitra) {
    throw new NotFoundException(
      'Solar Mitra not found for this payout',
    );
  }

  return {
    payoutId: payout.id,
    solarMitraId: mitra.id,
    solarMitraName: mitra.name,
    solarMitraBusinessName:
      mitra.businessName || null,
    payoutAmount: payout.payoutAmount,
    payoutStatus: payout.status,
    bankAccountNumber:
      mitra.bankAccountNumber || null,
    bankIfscCode:
      mitra.bankIfscCode || null,
    paymentQrCodeUrl:
      mitra.paymentQrCodeUrl || null,
  };
}

async getPayout(id: number) {
  const payout =
    await this.payoutRepository.findOne({
      where: {
        id: Number(id),
      },
    });

  if (!payout) {
    throw new NotFoundException(
      'Solar Mitra payout not found',
    );
  }

  return payout;
}

async createMyReferral(
  userId: number,
  body: any,
  user: any,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  return this.createReferralForMitra(
    mitra.id,
    body,
    SolarMitraReferralSourceType.MITRA_PORTAL,
    {
      id: userId,
      name:
        String(user?.name || '').trim() ||
        mitra.name,
      type: 'SOLAR_MITRA',
    },
  );
}

async listMyReferrals(
  userId: number,
  query: any,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  /*
   * Reuse the normal referral filtering,
   * but force solarMitraId from the authenticated
   * CRM account.
   *
   * A query-string solarMitraId supplied by the
   * caller can never override this value.
   */
  return this.listReferrals({
    ...query,
    solarMitraId: mitra.id,
  });
}

async getMyReferral(
  userId: number,
  referralId: number,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  const referral =
    await this.referralRepository.findOne({
      where: {
        id: Number(referralId),
        solarMitraId: mitra.id,
        isHidden: false,
      },
    });

  if (!referral) {
    throw new NotFoundException(
      'Solar Mitra referral not found',
    );
  }

  return referral;
}

async listMyPayouts(
  userId: number,
  query: any,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  /*
   * Same ownership rule as referrals:
   * never trust solarMitraId from the request.
   */
  return this.listPayouts({
    ...query,
    solarMitraId: mitra.id,
  });
}

async getMyPayout(
  userId: number,
  payoutId: number,
) {
  const mitra =
    await this.getSolarMitraByLinkedUserId(
      userId,
    );

  const payout =
    await this.payoutRepository.findOne({
      where: {
        id: Number(payoutId),
        solarMitraId: mitra.id,
      },
    });

  if (!payout) {
    throw new NotFoundException(
      'Solar Mitra payout not found',
    );
  }

  return payout;
}

private async assertCreatorPayoutStillEligible(
  manager: EntityManager,
  payout: SolarMitraCreatorPayout,
): Promise<void> {
  const mitra =
    await manager.getRepository(SolarMitra)
      .findOne({
        where: {
          id: payout.solarMitraId,
        },
        lock: {
          mode: 'pessimistic_write',
        },
      });

  if (!mitra) {
    throw new BadRequestException(
      'Associated Solar Mitra not found',
    );
  }

  if (
    Number(mitra.createdBy) !==
    Number(payout.creatorId)
  ) {
    throw new BadRequestException(
      'Creator Payout beneficiary does not match the original creator',
    );
  }

  const eligible =
    await this.isCreatorPayoutEligible(
      mitra,
      manager,
    );

  if (!eligible) {
    throw new BadRequestException(
      'Associated Solar Mitra no longer qualifies for Creator Payout',
    );
  }
}

async previewCreatorSettlement(
  id: number,
  user: any,
) {
  const roles: UserRole[] =
    Array.isArray(user?.roles)
      ? user.roles
      : [];

  if (
    !roles.includes(UserRole.OWNER) &&
    !roles.includes(UserRole.ACCOUNT_MANAGER)
  ) {
    throw new UnauthorizedException(
      'Only Owner or Account Manager can settle Creator Payouts',
    );
  }

  const payoutId = Number(id);

  if (
    !Number.isSafeInteger(payoutId) ||
    payoutId <= 0 ||
    payoutId > 2147483647
  ) {
    throw new BadRequestException(
      'Valid Creator Payout ID is required',
    );
  }

  return this.dataSource.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(
          manager,
        );

      const payout = await manager.findOne(
        SolarMitraCreatorPayout,
        {
          where: {
            id: payoutId,
          },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payout) {
        throw new NotFoundException(
          'Creator Payout not found',
        );
      }

      if (payout.payrollId != null) {
        throw new BadRequestException(
          `Creator Payout is linked to Payroll #${payout.payrollId} and cannot be paid manually`,
        );
      }

      if (
        payout.status !==
          SolarMitraCreatorPayoutStatus.ELIGIBLE ||
        payout.paidAt
      ) {
        throw new BadRequestException(
          'Creator Payout is already paid or is not eligible',
        );
      }

     await this.assertCreatorPayoutStillEligible(
  manager,
  payout,
);

await this.solarMitraNetworkService
  .assertManualIncentiveSettlementAllowed(
    manager,
    Number(payout.creatorId),
  );

      const settlement =
        await this.solarMitraNetworkService
          .calculateIncentiveSettlementPreview(
            manager,
            Number(payout.creatorId),
            payout.payoutAmount,
          );

      return {
        category: 'CREATOR',

        payoutId:
          payout.id,

        solarMitraId:
          payout.solarMitraId,

        solarMitraName:
          payout.solarMitraName,

        beneficiaryUserId:
          payout.creatorId,

        beneficiaryName:
          payout.creatorName,

        ...settlement,
      };
    },
  );
}

async markCreatorPayoutPaid(
  id: number,
  body: any,
  user: any,
) {

    if (
    process.env.SOLAR_MITRA_NETWORK_ENABLED !== 'true'
  ) {
    throw new BadRequestException(
      'Incentive settlements are temporarily unavailable during system activation.',
    );
  }

  const roles: UserRole[] =
    Array.isArray(user?.roles) ? user.roles : [];

  if (
    !roles.includes(UserRole.OWNER) &&
    !roles.includes(UserRole.ACCOUNT_MANAGER)
  ) {
    throw new UnauthorizedException(
      'Only Owner or Account Manager can pay Creator Payouts',
    );
  }

  const payoutId = Number(id);

  if (
    !Number.isSafeInteger(payoutId) ||
    payoutId <= 0 ||
    payoutId > 2147483647
  ) {
    throw new BadRequestException(
      'Valid Creator Payout ID is required',
    );
  }

  const expectedNetPayableAmount = String(
    body?.expectedNetPayableAmount ?? '',
  ).trim();

  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(
      expectedNetPayableAmount,
    )
  ) {
    throw new BadRequestException(
      'Valid expected net payable amount is required',
    );
  }

  const expectedNetPaise = Math.round(
    Number(expectedNetPayableAmount) * 100,
  );

  const paymentMode = String(
    body?.paymentMode || '',
  ).trim();

  const paymentReference = String(
    body?.paymentReference || '',
  ).trim();

  const paymentRemarks = String(
    body?.paymentRemarks || '',
  ).trim();

  return this.dataSource.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payoutRepo =
        manager.getRepository(
          SolarMitraCreatorPayout,
        );

      const payout = await payoutRepo.findOne({
        where: { id: payoutId },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!payout) {
        throw new NotFoundException(
          'Creator Payout not found',
        );
      }

      if (payout.payrollId != null) {
        throw new BadRequestException(
          `Creator Payout is linked to Payroll #${payout.payrollId} and cannot be paid manually`,
        );
      }

      if (
        payout.status !==
          SolarMitraCreatorPayoutStatus.ELIGIBLE ||
        payout.paidAt
      ) {
        throw new BadRequestException(
          'Creator Payout is already paid or is not eligible',
        );
      }

     await this.assertCreatorPayoutStillEligible(
  manager,
  payout,
);

await this.solarMitraNetworkService
  .assertManualIncentiveSettlementAllowed(
    manager,
    Number(payout.creatorId),
  );

      const settlement =
        await this.solarMitraNetworkService
          .applyIncentiveRecovery(
            manager,
            {
              category: 'CREATOR',
              payoutId: payout.id,
              beneficiaryUserId:
                Number(payout.creatorId),
              payoutAmount:
                payout.payoutAmount,
            },
            'MANUAL',
            user,
          );

      const actualNetPaise = Math.round(
        Number(settlement.netPayableAmount) * 100,
      );

      if (
        actualNetPaise !== expectedNetPaise
      ) {
        throw new BadRequestException(
          'Net payable amount has changed. Refresh the settlement preview before proceeding.',
        );
      }

      if (
        actualNetPaise > 0 &&
        (
          !paymentMode ||
          !paymentReference ||
          ['RECOVERY_ADJUSTMENT', 'PAYROLL']
            .includes(paymentMode.toUpperCase())
        )
      ) {
        throw new BadRequestException(
          'Valid payment mode and transaction reference are required',
        );
      }

      payout.status =
        SolarMitraCreatorPayoutStatus.PAID;

      payout.paidAt = new Date();

      payout.paidBy = Number(user.id);

      payout.paidByName = String(
        user.name || '',
      ).trim();

      payout.recoveryDeductedAmount =
        Number(
          settlement.recoveryDeductedAmount,
        );

      payout.netPaidAmount =
        Number(
          settlement.netPayableAmount,
        );

      payout.paymentMode =
        actualNetPaise > 0
          ? paymentMode
          : 'RECOVERY_ADJUSTMENT';

      payout.paymentReference =
        actualNetPaise > 0
          ? paymentReference
          : `RECOVERY-CREATOR-${payout.id}`;

      payout.paymentRemarks =
        paymentRemarks || null;

      return payoutRepo.save(payout);
    },
  );
}

async previewProjectSettlement(
  id: number,
  user: any,
) {
  const roles: UserRole[] =
    Array.isArray(user?.roles)
      ? user.roles
      : [];

  if (
    !roles.includes(UserRole.OWNER) &&
    !roles.includes(UserRole.ACCOUNT_MANAGER)
  ) {
    throw new UnauthorizedException(
      'Only Owner or Account Manager can settle Solar Mitra payouts',
    );
  }

  const payoutId = Number(id);

  if (
    !Number.isSafeInteger(payoutId) ||
    payoutId <= 0 ||
    payoutId > 2147483647
  ) {
    throw new BadRequestException(
      'Valid Solar Mitra payout ID is required',
    );
  }

  return this.dataSource.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(
          manager,
        );

      const payout = await manager.findOne(
        SolarMitraPayout,
        {
          where: {
            id: payoutId,
          },
          lock: {
            mode: 'pessimistic_write',
          },
        },
      );

      if (!payout) {
        throw new NotFoundException(
          'Solar Mitra payout not found',
        );
      }

      if (payout.payrollId != null) {
        throw new BadRequestException(
          `Solar Mitra payout is linked to Payroll #${payout.payrollId} and cannot be paid manually`,
        );
      }

      if (
        payout.status !==
          SolarMitraPayoutStatus.ELIGIBLE ||
        payout.paidAt
      ) {
        throw new BadRequestException(
          'Only an unpaid and eligible Solar Mitra payout can be settled',
        );
      }

      if (!payout.projectId) {
        throw new BadRequestException(
          'Solar Mitra payout has no associated Project',
        );
      }

      const projectRows = await manager.query(
        `
          SELECT
            id,
            status,
            "ownerApprovalStatus"
          FROM public.project
          WHERE id = $1
        `,
        [payout.projectId],
      );

      const project = projectRows[0];

      if (
        !project ||
        project.ownerApprovalStatus !== 'APPROVED' ||
        ['CANCELLED', 'REJECTED'].includes(
          project.status,
        )
      ) {
        throw new BadRequestException(
          'Associated Project is not eligible for incentive settlement',
        );
      }

      const solarMitra = await manager.findOne(
        SolarMitra,
        {
          where: {
            id: payout.solarMitraId,
          },
        },
      );

      const beneficiaryUserId = Number(
        solarMitra?.linkedUserId || 0,
      );

      if (
        !solarMitra ||
        !Number.isSafeInteger(beneficiaryUserId) ||
        beneficiaryUserId <= 0
      ) {
        throw new BadRequestException(
          'Solar Mitra payout has no valid linked beneficiary',
        );
      }

      await this.solarMitraNetworkService
  .assertManualIncentiveSettlementAllowed(
    manager,
    beneficiaryUserId,
  );

      const settlement =
        await this.solarMitraNetworkService
          .calculateIncentiveSettlementPreview(
            manager,
            beneficiaryUserId,
            payout.payoutAmount,
          );

      return {
        category: 'PROJECT',

        payoutId:
          payout.id,

        projectId:
          payout.projectId,

        solarMitraId:
          payout.solarMitraId,

        solarMitraName:
          payout.solarMitraName,

        beneficiaryUserId,

        beneficiaryName:
          solarMitra.name,

        ...settlement,
      };
    },
  );
}

private async sendSolarMitraPayoutPaidWhatsapp(
  payout: SolarMitraPayout,
): Promise<void> {
  try {
    const automationKey =
      'SOLAR_MITRA_PAYOUT_PAID';

    const enabled =
      await this.whatsappService.isAutomationEnabled(
        automationKey,
      );

    if (!enabled) {
      return;
    }

    if (
      payout.status !== SolarMitraPayoutStatus.PAID ||
      !payout.paidAt
    ) {
      return;
    }

    const mitra =
      await this.solarMitraRepository.findOne({
        where: {
          id: payout.solarMitraId,
        },
      });

    if (!mitra) {
      return;
    }

    const phone = this.normalizePhone(
      mitra.primaryPhone,
    );

    const name = String(
      mitra.name || '',
    )
      .replace(/\s+/g, ' ')
      .trim();

    const customerName = String(
      payout.customerName || '',
    )
      .replace(/\s+/g, ' ')
      .trim();

    const amount = Number(
      payout.netPaidAmount ??
        payout.payoutAmount,
    );

    const paidAt = new Date(
      payout.paidAt,
    );

    if (
      !/^[6-9]\d{9}$/.test(phone) ||
      !name ||
      !customerName ||
      !payout.projectId ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      Number.isNaN(paidAt.getTime())
    ) {
      console.warn(
        `[SOLAR_MITRA_PAYOUT_PAID] Invalid details or no payable amount for payout ${payout.id}`,
      );

      return;
    }

    const formattedAmount =
      amount.toLocaleString('en-IN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

    const formattedDate =
      new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      })
        .format(paidAt)
        .replace(/\//g, '-');

    const result =
      await this.whatsappService.executeAutomation({
        automationKey,

        recipientPhone: phone,

        recipientName: name,

        referenceType: 'SOLAR_MITRA_PAYOUT',

        referenceId: payout.id,

        occurrenceKey: 'paid',

        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: name,
              },
              {
                type: 'text',
                text: String(payout.projectId),
              },
              {
                type: 'text',
                text: customerName,
              },
              {
                type: 'text',
                text: formattedAmount,
              },
              {
                type: 'text',
                text: formattedDate,
              },
            ],
          },
        ],
      });

    if (result.sent) {
      console.log(
        `[SOLAR_MITRA_PAYOUT_PAID] Message submitted for payout ${payout.id}`,
      );
    } else {
      console.log(
        `[SOLAR_MITRA_PAYOUT_PAID] Payout ${payout.id}: ${result.reason}`,
      );
    }
  } catch {
    console.error(
      `[SOLAR_MITRA_PAYOUT_PAID] Failed for payout ${payout.id}`,
    );
  }
}

async markPayoutPaid(
  id: number,
  body: any,
  user: any,
) {

    if (
    process.env.SOLAR_MITRA_NETWORK_ENABLED !== 'true'
  ) {
    throw new BadRequestException(
      'Incentive settlements are temporarily unavailable during system activation.',
    );
  }
  
  const roles: UserRole[] =
    Array.isArray(user?.roles) ? user.roles : [];

  if (
    !roles.includes(UserRole.OWNER) &&
    !roles.includes(UserRole.ACCOUNT_MANAGER)
  ) {
    throw new UnauthorizedException(
      'Only Owner or Account Manager can pay Solar Mitra payouts',
    );
  }

  const payoutId = Number(id);

  if (
    !Number.isSafeInteger(payoutId) ||
    payoutId <= 0 ||
    payoutId > 2147483647
  ) {
    throw new BadRequestException(
      'Valid Solar Mitra payout ID is required',
    );
  }

  const expectedNetPayableAmount = String(
    body?.expectedNetPayableAmount ?? '',
  ).trim();

  if (
    !/^\d{1,10}(\.\d{1,2})?$/.test(
      expectedNetPayableAmount,
    )
  ) {
    throw new BadRequestException(
      'Valid expected net payable amount is required',
    );
  }

  const expectedNetPaise = Math.round(
    Number(expectedNetPayableAmount) * 100,
  );

  const paymentMode = String(
    body?.paymentMode || '',
  ).trim();

  const paymentReference = String(
    body?.paymentReference || '',
  ).trim();

  const paymentRemarks = String(
    body?.paymentRemarks || '',
  ).trim();

    const paidPayout = await this.dataSource.transaction(
    async (manager) => {
      await this.solarMitraNetworkService
        .lockNetworkFinancialOperations(manager);

      const payoutRepo =
        manager.getRepository(
          SolarMitraPayout,
        );

      const referralRepo =
        manager.getRepository(
          SolarMitraReferral,
        );

      const payout = await payoutRepo.findOne({
        where: { id: payoutId },
        lock: {
          mode: 'pessimistic_write',
        },
      });

      if (!payout) {
        throw new NotFoundException(
          'Solar Mitra payout not found',
        );
      }

      if (payout.payrollId != null) {
        throw new BadRequestException(
          `Solar Mitra payout is linked to Payroll #${payout.payrollId} and cannot be paid manually`,
        );
      }

      if (
        payout.status !==
          SolarMitraPayoutStatus.ELIGIBLE ||
        payout.paidAt
      ) {
        throw new BadRequestException(
          'Only an unpaid and eligible Solar Mitra payout can be marked as paid',
        );
      }

      /*
       * Verify that the associated Project
       * is still valid and Owner-approved.
       */

      if (!payout.projectId) {
        throw new BadRequestException(
          'Solar Mitra payout has no associated Project',
        );
      }

      const projectRows = await manager.query(
        `
          SELECT
            id,
            status,
            "ownerApprovalStatus"
          FROM public.project
          WHERE id = $1
        `,
        [payout.projectId],
      );

      const project = projectRows[0];

      if (
        !project ||
        project.ownerApprovalStatus !== 'APPROVED' ||
        ['CANCELLED', 'REJECTED'].includes(
          project.status,
        )
      ) {
        throw new BadRequestException(
          'Associated Project is not eligible for incentive settlement',
        );
      }

      /*
       * Resolve the actual incentive beneficiary
       * from the linked Solar Mitra user.
       */

      const solarMitra = await manager.findOne(
        SolarMitra,
        {
          where: {
            id: payout.solarMitraId,
          },
        },
      );

      const beneficiaryUserId = Number(
        solarMitra?.linkedUserId || 0,
      );

      if (
        !solarMitra ||
        !Number.isSafeInteger(beneficiaryUserId) ||
        beneficiaryUserId <= 0
      ) {
        throw new BadRequestException(
          'Solar Mitra payout has no valid linked beneficiary',
        );
      }

      /*
       * Preserve network pool generation
       * before marking the direct payout PAID.
       */

      await this.solarMitraNetworkService
  .assertManualIncentiveSettlementAllowed(
    manager,
    beneficiaryUserId,
  );

      await this.solarMitraNetworkService
        .generateForProject(
          Number(payout.projectId),
          manager,
        );

      const settlement =
        await this.solarMitraNetworkService
          .applyIncentiveRecovery(
            manager,
            {
              category: 'PROJECT',
              payoutId: payout.id,
              beneficiaryUserId,
              payoutAmount:
                payout.payoutAmount,
            },
            'MANUAL',
            user,
          );

      const actualNetPaise = Math.round(
        Number(settlement.netPayableAmount) * 100,
      );

      if (
        actualNetPaise !== expectedNetPaise
      ) {
        throw new BadRequestException(
          'Net payable amount has changed. Refresh the settlement preview before proceeding.',
        );
      }

      if (
        actualNetPaise > 0 &&
        (
          !paymentMode ||
          !paymentReference ||
          ['RECOVERY_ADJUSTMENT', 'PAYROLL']
            .includes(paymentMode.toUpperCase())
        )
      ) {
        throw new BadRequestException(
          'Valid payment mode and transaction reference are required',
        );
      }

      payout.status =
        SolarMitraPayoutStatus.PAID;

      payout.paidAt = new Date();

      payout.paidBy = Number(
        user?.id ||
        user?.userId ||
        user?.sub ||
        0,
      );

      payout.paidByName = String(
        user?.name ||
        user?.email ||
        '',
      ).trim();

      payout.recoveryDeductedAmount =
        Number(
          settlement.recoveryDeductedAmount,
        );

      payout.netPaidAmount =
        Number(
          settlement.netPayableAmount,
        );

      payout.paymentMode =
        actualNetPaise > 0
          ? paymentMode
          : 'RECOVERY_ADJUSTMENT';

      payout.paymentReference =
        actualNetPaise > 0
          ? paymentReference
          : `RECOVERY-PROJECT-${payout.id}`;

      payout.paymentRemarks =
        paymentRemarks;

      const savedPayout =
        await payoutRepo.save(payout);

      /*
       * Preserve existing referral-level
       * status behaviour.
       */

      await referralRepo.update(
        {
          id: payout.referralId,
          isHidden: false,
        },
        {
          status:
            SolarMitraReferralStatus.PAYOUT_PAID,
        },
      );

        return savedPayout;
    },
  );

  await this.sendSolarMitraPayoutPaidWhatsapp(
    paidPayout,
  );

  return paidPayout;
}


async createMeeting(
  body: any,
  user: any,
) {
  const name =
    String(body?.name || '').trim();

  const primaryPhone =
    this.normalizePhone(
      body?.primaryPhone,
    );

  if (!name) {
    throw new BadRequestException(
      'Name is required',
    );
  }

  if (primaryPhone.length !== 10) {
    throw new BadRequestException(
      'Valid 10 digit primary phone is required',
    );
  }

  const meetingDateTime =
    body?.meetingDateTime
      ? new Date(body.meetingDateTime)
      : null;

  if (
    !meetingDateTime ||
    Number.isNaN(
      meetingDateTime.getTime(),
    )
  ) {
    throw new BadRequestException(
      'Valid meeting date and time is required',
    );
  }

  const status =
    body?.status ||
    SolarMitraMeetingStatus.SCHEDULED;

  if (
    !Object.values(
      SolarMitraMeetingStatus,
    ).includes(status)
  ) {
    throw new BadRequestException(
      'Invalid meeting status',
    );
  }

  const nextFollowUpAt =
    body?.nextFollowUpAt
      ? new Date(body.nextFollowUpAt)
      : null;

  if (
    nextFollowUpAt &&
    Number.isNaN(
      nextFollowUpAt.getTime(),
    )
  ) {
    throw new BadRequestException(
      'Invalid next follow-up date and time',
    );
  }

  const photoUrls =
    Array.isArray(body?.photoUrls)
      ? body.photoUrls
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : [];

  if (photoUrls.length > 2) {
    throw new BadRequestException(
      'Maximum two meeting photos are allowed',
    );
  }

  let solarMitra:
    | SolarMitra
    | null = null;

  if (body?.solarMitraId) {
    solarMitra =
      await this.getSolarMitra(
        Number(body.solarMitraId),
      );
  }

  const meeting =
    this.meetingRepository.create({
      solarMitraId:
        solarMitra?.id || null,

      solarMitraName:
        solarMitra?.name || null,

      name,

      primaryPhone,

      businessName:
        String(
          body?.businessName || '',
        ).trim() || null,

      area:
        String(
          body?.area || '',
        ).trim() || null,

      city:
        String(
          body?.city || '',
        ).trim() || null,

      address:
        String(
          body?.address || '',
        ).trim() || null,

      gpsLatitude:
        body?.gpsLatitude !== undefined &&
        body?.gpsLatitude !== null &&
        body?.gpsLatitude !== ''
          ? Number(body.gpsLatitude)
          : null,

      gpsLongitude:
        body?.gpsLongitude !== undefined &&
        body?.gpsLongitude !== null &&
        body?.gpsLongitude !== ''
          ? Number(body.gpsLongitude)
          : null,

      gpsAddress:
        String(
          body?.gpsAddress || '',
        ).trim() || null,

      photoUrls,

      audioUrl:
        String(
          body?.audioUrl || '',
        ).trim() || null,

      status,

      meetingDateTime,

      notes:
        String(
          body?.notes || '',
        ).trim() || null,

      nextFollowUpAt,

      franchiseManagerId:
        Number(user?.id),

      franchiseManagerName:
        String(
          user?.name || '',
        ).trim(),

      convertedToSolarMitra:
        Boolean(solarMitra),

      convertedAt:
        solarMitra
          ? new Date()
          : null,

      createdBy:
        user?.id
          ? Number(user.id)
          : null,

      createdByName:
        String(
          user?.name || '',
        ).trim() || null,

      updatedBy:
        user?.id
          ? Number(user.id)
          : null,

      updatedByName:
        String(
          user?.name || '',
        ).trim() || null,
    } as Partial<SolarMitraMeeting>);

  return this.meetingRepository.save(
    meeting,
  );
}


async listMeetings(
  query: any,
  franchiseManagerId?: number,
  createdBy?: number,
) {
  const qb =
    this.meetingRepository
      .createQueryBuilder('meeting')
      .where(
        'meeting."isHidden" = false',
      );

  if (franchiseManagerId) {
    qb.andWhere(
      'meeting."franchiseManagerId" = :franchiseManagerId',
      {
        franchiseManagerId:
          Number(franchiseManagerId),
      },
    );
  }

  if (createdBy) {
  qb.andWhere(
    'meeting."createdBy" = :createdBy',
    {
      createdBy:
        Number(createdBy),
    },
  );
}

  const search =
    String(query?.search || '').trim();

  if (search) {
    qb.andWhere(
      `(
        LOWER(meeting.name)
          LIKE LOWER(:search)

        OR meeting."primaryPhone"
          LIKE :search

        OR LOWER(
          COALESCE(
            meeting."businessName",
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            meeting.area,
            ''
          )
        ) LIKE LOWER(:search)

        OR LOWER(
          COALESCE(
            meeting.city,
            ''
          )
        ) LIKE LOWER(:search)
      )`,
      {
        search: `%${search}%`,
      },
    );
  }

  if (query?.status) {
    qb.andWhere(
      'meeting.status = :status',
      {
        status: query.status,
      },
    );
  }

  if (query?.solarMitraId) {
    qb.andWhere(
      'meeting."solarMitraId" = :solarMitraId',
      {
        solarMitraId:
          Number(
            query.solarMitraId,
          ),
      },
    );
  }

  if (
    query?.convertedToSolarMitra ===
      'true' ||
    query?.convertedToSolarMitra ===
      true
  ) {
    qb.andWhere(
      'meeting."convertedToSolarMitra" = true',
    );
  }

  if (
    query?.convertedToSolarMitra ===
      'false' ||
    query?.convertedToSolarMitra ===
      false
  ) {
    qb.andWhere(
      'meeting."convertedToSolarMitra" = false',
    );
  }

  qb.orderBy(
    'meeting."meetingDateTime"',
    'DESC',
  );

  return qb.getMany();
}


async getMeeting(id: number) {
  const meeting =
    await this.meetingRepository.findOne({
      where: {
        id: Number(id),
        isHidden: false,
      },
    });

  if (!meeting) {
    throw new NotFoundException(
      'Solar Mitra meeting not found',
    );
  }

  const documents =
    await this.meetingDocumentRepository.find({
      where: {
        meetingId: meeting.id,
        isHidden: false,
      },
      order: {
        createdAt: 'DESC',
      },
    });

  return {
    ...meeting,
    documents,
  };
}


async updateMeeting(
  id: number,
  body: any,
  user: any,
) {
  const existing =
    await this.meetingRepository.findOne({
      where: {
        id: Number(id),
        isHidden: false,
      },
    });

  if (!existing) {
    throw new NotFoundException(
      'Solar Mitra meeting not found',
    );
  }

  if (body?.name !== undefined) {
    const name =
      String(body.name || '').trim();

    if (!name) {
      throw new BadRequestException(
        'Name is required',
      );
    }

    existing.name = name;
  }

  if (
    body?.primaryPhone !== undefined
  ) {
    const phone =
      this.normalizePhone(
        body.primaryPhone,
      );

    if (phone.length !== 10) {
      throw new BadRequestException(
        'Valid 10 digit primary phone is required',
      );
    }

    existing.primaryPhone = phone;
  }

  if (
    body?.businessName !== undefined
  ) {
    existing.businessName =
      String(
        body.businessName || '',
      ).trim() || null;
  }

  if (body?.area !== undefined) {
    existing.area =
      String(
        body.area || '',
      ).trim() || null;
  }

  if (body?.city !== undefined) {
    existing.city =
      String(
        body.city || '',
      ).trim() || null;
  }

  if (body?.address !== undefined) {
    existing.address =
      String(
        body.address || '',
      ).trim() || null;
  }

  if (
    body?.gpsLatitude !== undefined
  ) {
    existing.gpsLatitude =
      body.gpsLatitude === null ||
      body.gpsLatitude === ''
        ? null
        : Number(
            body.gpsLatitude,
          );
  }

  if (
    body?.gpsLongitude !== undefined
  ) {
    existing.gpsLongitude =
      body.gpsLongitude === null ||
      body.gpsLongitude === ''
        ? null
        : Number(
            body.gpsLongitude,
          );
  }

  if (
    body?.gpsAddress !== undefined
  ) {
    existing.gpsAddress =
      String(
        body.gpsAddress || '',
      ).trim() || null;
  }

  if (body?.photoUrls !== undefined) {
    const photoUrls =
      Array.isArray(body.photoUrls)
        ? body.photoUrls
            .map((item: any) =>
              String(item || '').trim(),
            )
            .filter(Boolean)
        : [];

    if (photoUrls.length > 2) {
      throw new BadRequestException(
        'Maximum two meeting photos are allowed',
      );
    }

    existing.photoUrls =
      photoUrls;
  }

  if (body?.audioUrl !== undefined) {
    existing.audioUrl =
      String(
        body.audioUrl || '',
      ).trim() || null;
  }

  if (body?.status !== undefined) {
    if (
      !Object.values(
        SolarMitraMeetingStatus,
      ).includes(body.status)
    ) {
      throw new BadRequestException(
        'Invalid meeting status',
      );
    }

    existing.status =
      body.status;
  }

  if (
    body?.meetingDateTime !== undefined
  ) {
    const meetingDateTime =
      new Date(
        body.meetingDateTime,
      );

    if (
      Number.isNaN(
        meetingDateTime.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid meeting date and time',
      );
    }

    existing.meetingDateTime =
      meetingDateTime;
  }

  if (body?.notes !== undefined) {
    existing.notes =
      String(
        body.notes || '',
      ).trim() || null;
  }

  if (
    body?.nextFollowUpAt !== undefined
  ) {
    if (
      body.nextFollowUpAt === null ||
      body.nextFollowUpAt === ''
    ) {
      existing.nextFollowUpAt =
        null;
    } else {
      const nextFollowUpAt =
        new Date(
          body.nextFollowUpAt,
        );

      if (
        Number.isNaN(
          nextFollowUpAt.getTime(),
        )
      ) {
        throw new BadRequestException(
          'Invalid next follow-up date and time',
        );
      }

      existing.nextFollowUpAt =
        nextFollowUpAt;
    }
  }

  existing.updatedBy =
    user?.id
      ? Number(user.id)
      : null;

  existing.updatedByName =
    String(
      user?.name || '',
    ).trim() || null;

  return this.meetingRepository.save(
    existing,
  );
}

async convertMeetingToSolarMitra(
  meetingId: number,
  body: any,
  user: any,
) {
  const meeting =
    await this.meetingRepository.findOne({
      where: {
        id: Number(meetingId),
        isHidden: false,
      },
    });

  if (!meeting) {
    throw new NotFoundException(
      'Solar Mitra meeting not found',
    );
  }

  if (
    meeting.convertedToSolarMitra ||
    meeting.solarMitraId
  ) {
    throw new BadRequestException(
      'This meeting has already been converted to a Solar Mitra',
    );
  }


  /*
   * Meeting data is the default.
   * The final conversion form may send corrected
   * values for these fields before creation.
   */
  const createBody = {
    name:
      String(
        body?.name ??
          meeting.name ??
          '',
      ).trim(),

    primaryPhone:
      String(
        body?.primaryPhone ??
          meeting.primaryPhone ??
          '',
      ).trim(),

    businessName:
      String(
        body?.businessName ??
          meeting.businessName ??
          '',
      ).trim(),

      shopStatus:
  String(
    body?.shopStatus || '',
  ).trim(),

    area:
      String(
        body?.area ??
          meeting.area ??
          '',
      ).trim(),

    city:
      String(
        body?.city ??
          meeting.city ??
          '',
      ).trim(),

    address:
      String(
        body?.address ??
          meeting.address ??
          '',
      ).trim(),

    gpsLatitude:
      body?.gpsLatitude ??
      meeting.gpsLatitude,

    gpsLongitude:
      body?.gpsLongitude ??
      meeting.gpsLongitude,

    gpsAddress:
      String(
        body?.gpsAddress ??
          meeting.gpsAddress ??
          '',
      ).trim(),

    /*
     * SolarMitra currently has one shopPhotoUrl.
     * Use the first meeting photo by default.
     */
    shopPhotoUrl:
      String(
        body?.shopPhotoUrl ??
          meeting.photoUrls?.[0] ??
          '',
      ).trim(),


    /*
     * Conversion belongs to the Franchise Manager
     * responsible for this meeting.
     */
    franchiseManagerId:
      Number(
        meeting.franchiseManagerId,
      ),

    franchiseManagerName:
      String(
        meeting.franchiseManagerName ||
          '',
      ).trim(),
  };

  const solarMitra =
  await this.createSolarMitra(
    createBody,
    user,
    true,
  );

  meeting.solarMitraId =
    Number(solarMitra.id);

  meeting.solarMitraName =
    String(
      solarMitra.name || '',
    ).trim();

  meeting.convertedToSolarMitra =
    true;

  meeting.convertedAt =
    new Date();

  meeting.convertedBy =
    user?.id
      ? Number(user.id)
      : null;

  meeting.convertedByName =
    String(
      user?.name || '',
    ).trim() || null;

  meeting.updatedBy =
    user?.id
      ? Number(user.id)
      : null;

  meeting.updatedByName =
    String(
      user?.name || '',
    ).trim() || null;

  const savedMeeting =
    await this.meetingRepository.save(
      meeting,
    );

  return {
    message:
      'Solar Mitra created successfully',

    solarMitra,

    meeting: savedMeeting,
  };
}

private async uploadMeetingFile(
  file: any,
  user: any,
  folder: string,
  allowedTypes: string[],
  maxSize: number,
) {
  if (!file) {
    throw new BadRequestException(
      'File is required',
    );
  }

  const mimeType =
    String(
      file.mimetype || '',
    );

  if (
    !allowedTypes.includes(
      mimeType,
    )
  ) {
    throw new BadRequestException(
      'Unsupported file type',
    );
  }

  if (file.size > maxSize) {
    throw new BadRequestException(
      'File exceeds allowed size',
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
        'meeting-file',
    );

  const extension =
    originalName.includes('.')
      ? originalName
          .split('.')
          .pop()
      : 'bin';

  const safeExtension =
    String(
      extension || 'bin',
    ).replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

  const filePath =
    `solar-mitra/meetings/${folder}/` +
    `user-${user?.id || 'unknown'}/` +
    `${Date.now()}-${randomUUID()}.` +
    `${safeExtension}`;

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
      uploadResult.error.message,
    );
  }

  const publicUrlResult =
    supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

  return {
    fileUrl:
      publicUrlResult.data.publicUrl,
    filePath,
    fileName:
      originalName,
    mimeType,
  };
}

async uploadMeetingPhoto(
  file: any,
  user: any,
) {
  return this.uploadMeetingFile(
    file,
    user,
    'photos',
    [
      'image/jpeg',
      'image/png',
      'image/webp',
    ],
    10 * 1024 * 1024,
  );
}


async uploadMeetingAudio(
  file: any,
  user: any,
) {
  return this.uploadMeetingFile(
    file,
    user,
    'audio',
    [
      'audio/mpeg',
      'audio/mp4',
      'audio/m4a',
      'audio/x-m4a',
      'audio/wav',
      'audio/webm',
      'audio/ogg',
    ],
    25 * 1024 * 1024,
  );
}


async uploadMeetingDocument(
  meetingId: number,
  file: any,
  documentName: any,
  user: any,
) {
  await this.getMeeting(
    meetingId,
  );

  const uploaded =
    await this.uploadMeetingFile(
      file,
      user,
      'documents',
      [
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
      ],
      20 * 1024 * 1024,
    );

  const document =
    this.meetingDocumentRepository.create({
      meetingId:
        Number(meetingId),

      documentName:
        String(
          documentName || '',
        ).trim() || null,

      fileUrl:
        uploaded.fileUrl,

      fileName:
        uploaded.fileName,

      mimeType:
        uploaded.mimeType,

      uploadedBy:
        user?.id
          ? Number(user.id)
          : null,

      uploadedByName:
        String(
          user?.name || '',
        ).trim() || null,
    });

  return this
    .meetingDocumentRepository
    .save(document);
}


async getOrCreateSettings(
  manager?: EntityManager,
) {
  const repository = manager
    ? manager.getRepository(SolarMitraSetting)
    : this.settingRepository;

  let setting = await repository.findOne({
    where: {
      isActive: true,
    },
    order: {
      id: 'DESC',
    },
  });

  if (setting) {
    return setting;
  }

  setting = repository.create({
    defaultPayoutAmount: 5000,
    payoutQualificationType:
      SolarMitraPayoutQualificationType
        .PROJECT_PAYMENT_PERCENTAGE,
    requiredProjectPaymentPercentage: 20,
    isActive: true,
  });

  return repository.save(setting);
}


  async updateSettings(
  body: any,
  user: any,
) {
  return this.dataSource.transaction(
    async (manager) => {
      await manager.query(
        'SELECT pg_advisory_xact_lock($1)',
        [72611001],
      );

      const setting =
        await this.getOrCreateSettings(
          manager,
        );

      const payoutAmount =
        Number(body?.defaultPayoutAmount);

      const requiredPercentage =
        Number(
          body?.requiredProjectPaymentPercentage,
        );

      const creatorPayoutAmount =
        body?.creatorPayoutAmount === undefined
          ? Number(setting.creatorPayoutAmount ?? 0)
          : Number(body.creatorPayoutAmount);

      const previousNetworkPoolAmount =
        Number(setting.networkPoolAmount ?? 1000);

      const networkPoolAmount =
        body?.networkPoolAmount === undefined
          ? previousNetworkPoolAmount
          : Number(body.networkPoolAmount);

      if (
        body?.creatorPayoutAmount !== undefined &&
        (
          body.creatorPayoutAmount === null ||
          String(body.creatorPayoutAmount).trim() === ''
        )
      ) {
        throw new BadRequestException(
          'Valid creator payout amount is required',
        );
      }

      if (
        !Number.isFinite(creatorPayoutAmount) ||
        creatorPayoutAmount < 0
      ) {
        throw new BadRequestException(
          'Creator payout amount must be zero or greater',
        );
      }

      if (
        !Number.isFinite(payoutAmount) ||
        payoutAmount < 0
      ) {
        throw new BadRequestException(
          'Valid payout amount is required',
        );
      }

      if (
        !Number.isFinite(requiredPercentage) ||
        requiredPercentage < 0 ||
        requiredPercentage > 100
      ) {
        throw new BadRequestException(
          'Project payment percentage must be between 0 and 100',
        );
      }

      if (
        body?.networkPoolAmount !== undefined &&
        (
          body.networkPoolAmount === null ||
          String(body.networkPoolAmount).trim() === '' ||
          !['string', 'number'].includes(
            typeof body.networkPoolAmount,
          )
        )
      ) {
        throw new BadRequestException(
          'Valid network pool amount is required',
        );
      }

      if (
        !Number.isFinite(networkPoolAmount) ||
        networkPoolAmount < 0 ||
        networkPoolAmount > 9999999999.99 ||
        Math.abs(
          networkPoolAmount -
          Number(networkPoolAmount.toFixed(2)),
        ) > 0.00000001
      ) {
        throw new BadRequestException(
          'Network pool amount must be a valid non-negative amount with up to two decimal places',
        );
      }

      const updatedBy =
        user?.id ? Number(user.id) : null;

      const updatedByName =
        String(user?.name || '').trim() || null;

      setting.defaultPayoutAmount =
        payoutAmount;

      setting.creatorPayoutAmount =
        creatorPayoutAmount;

      setting.requiredProjectPaymentPercentage =
        requiredPercentage;

      setting.networkPoolAmount =
        networkPoolAmount.toFixed(2);

      setting.payoutQualificationType =
        SolarMitraPayoutQualificationType
          .PROJECT_PAYMENT_PERCENTAGE;

      setting.updatedBy =
        updatedBy;

      setting.updatedByName =
        updatedByName;

      if (
        networkPoolAmount !==
          previousNetworkPoolAmount
      ) {
        const rate = manager.create(
          SolarMitraNetworkRate,
          {
            poolAmount:
              networkPoolAmount.toFixed(2),

            effectiveFrom:
              new Date(),

            createdBy:
              updatedBy,

            createdByName:
              updatedByName,
          },
        );

        await manager.save(
          SolarMitraNetworkRate,
          rate,
        );
      }

      return manager.save(
        SolarMitraSetting,
        setting,
      );
    },
  );
}
}