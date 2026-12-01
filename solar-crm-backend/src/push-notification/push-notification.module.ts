import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AuthModule } from '../auth/auth.module';

import { User } from '../users/user.entity';

import {
  PortalDeviceToken,
} from '../customer-portal/portal-device-token.entity';

import {
  PushNotificationService,
} from './push-notification.service';

import {
  StaffDeviceTokenService,
} from './staff-device-token.service';

import {
  StaffDeviceTokenController,
} from './staff-device-token.controller';

import {
  StaffPushNotificationService,
} from './staff-push-notification.service';

import { StaffPushDelivery } from './staff-push-delivery.entity';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      PortalDeviceToken,
      User,
      StaffPushDelivery,
    ]),
  ],

  controllers: [
    StaffDeviceTokenController,
  ],

  providers: [
    PushNotificationService,
    StaffDeviceTokenService,
    StaffPushNotificationService,
  ],

  exports: [
    PushNotificationService,
    StaffDeviceTokenService,
    StaffPushNotificationService,
  ],
})
export class PushNotificationModule {}