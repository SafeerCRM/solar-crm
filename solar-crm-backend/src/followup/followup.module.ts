
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { FollowupService } from './followup.service';
import { FollowupController } from './followup.controller';
import { FollowUp } from './follow-up.entity';

import { Lead } from '../leads/lead.entity';
import { LeadsModule } from '../leads/leads.module';
import { Meeting } from '../meeting/meeting.entity';

import {
  PushNotificationModule,
} from '../push-notification/push-notification.module';

import {
  MeetingFollowupReminderService,
} from './meeting-followup-reminder.service';

import {
  MeetingAccountabilityModule,
} from '../meeting-accountability/meeting-accountability.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FollowUp,
      Lead,
      Meeting,
    ]),
    LeadsModule,
    PushNotificationModule,
    MeetingAccountabilityModule,
  ],
  controllers: [
    FollowupController,
  ],
  providers: [
    FollowupService,
    MeetingFollowupReminderService,
  ],
})
export class FollowupModule {}
