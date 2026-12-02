
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { FollowupService } from './followup.service';
import { FollowupController } from './followup.controller';
import { FollowUp } from './follow-up.entity';

import { Lead } from '../leads/lead.entity';
import { Meeting } from '../meeting/meeting.entity';

import {
  PushNotificationModule,
} from '../push-notification/push-notification.module';

import {
  MeetingFollowupReminderService,
} from './meeting-followup-reminder.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FollowUp,
      Lead,
      Meeting,
    ]),
    PushNotificationModule,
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
