import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { SolarMitra } from './solar-mitra.entity';
import { SolarMitraReferral } from './solar-mitra-referral.entity';
import { SolarMitraSetting } from './solar-mitra-setting.entity';
import { SolarMitraPayout } from './solar-mitra-payout.entity';
import { SolarMitraCreatorPayout } from './solar-mitra-creator-payout.entity';
import { SolarMitraService } from './solar-mitra.service';

import {
  SolarMitraController,
} from './solar-mitra.controller';

import {
  SolarMitraPublicController,
} from './solar-mitra-public.controller';

import {
  SolarMitraPortalController,
} from './solar-mitra-portal.controller';

import { LeadsModule } from '../leads/leads.module';


import { User } from '../users/user.entity';

import {
  SolarMitraMeeting,
} from './solar-mitra-meeting.entity';

import {
  SolarMitraMeetingDocument,
} from './solar-mitra-meeting-document.entity';

import { SolarMitraNetworkModule } from './solar-mitra-network.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { SolarMitraUserPermission } from './solar-mitra-user-permission.entity';
import { SolarMitraPermissionService } from './solar-mitra-permission.service';


@Module({
  imports: [
    TypeOrmModule.forFeature([
  SolarMitra,
  SolarMitraReferral,
  SolarMitraSetting,
  SolarMitraPayout,
  SolarMitraCreatorPayout,
  SolarMitraMeeting,
SolarMitraMeetingDocument,
  User,
  SolarMitraUserPermission,
]),
    LeadsModule,
    SolarMitraNetworkModule,
    WhatsappModule,

  ],
  controllers: [
  SolarMitraController,
  SolarMitraPublicController,
  SolarMitraPortalController,
],
  providers: [
  SolarMitraService,
  SolarMitraPermissionService,
],
  exports: [SolarMitraService],
})
export class SolarMitraModule {}