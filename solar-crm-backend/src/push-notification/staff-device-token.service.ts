import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  PortalDeviceToken,
  PortalDeviceType,
  PortalDevicePlatform,
} from '../customer-portal/portal-device-token.entity';

@Injectable()
export class StaffDeviceTokenService {
  constructor(
    @InjectRepository(PortalDeviceToken)
    private readonly deviceTokenRepository:
      Repository<PortalDeviceToken>,
  ) {}

  async register(
    userId: number,
    body: {
      fcmToken?: string;
      platform?: string;
      deviceId?: string | null;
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

    const deviceId = body?.deviceId
      ? String(body.deviceId).trim()
      : null;

    if (deviceId && deviceId.length > 255) {
      throw new BadRequestException(
        'Invalid device ID',
      );
    }

    const result = await this.deviceTokenRepository
      .createQueryBuilder()
      .insert()
      .into(PortalDeviceToken)
      .values({
        portalType: PortalDeviceType.STAFF,
        portalUserId: userId,
        platform: platform as PortalDevicePlatform,
        fcmToken,
        deviceId,
        isActive: true,
        lastRegisteredAt: new Date(),
      })
      .onConflict(`
        ("fcmToken") DO UPDATE SET
          "portalUserId" = EXCLUDED."portalUserId",
          "platform" = EXCLUDED."platform",
          "deviceId" = EXCLUDED."deviceId",
          "isActive" = true,
          "lastRegisteredAt" = CURRENT_TIMESTAMP,
          "updatedAt" = CURRENT_TIMESTAMP
        WHERE "portal_device_token"."portalType" = 'STAFF'
      `)
      .returning(['id'])
      .execute();

    if (!result.raw?.length) {
      throw new ConflictException(
        'Device token belongs to another application',
      );
    }

    return {
      success: true,
      message: 'Staff device registered successfully',
    };
  }

  async unregister(
    userId: number,
    body: {
      fcmToken?: string;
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

    await this.deviceTokenRepository.update(
      {
        portalType: PortalDeviceType.STAFF,
        portalUserId: userId,
        fcmToken,
      },
      {
        isActive: false,
      },
    );

    return {
      success: true,
      message: 'Staff device unregistered successfully',
    };
  }
}