import { MeetingGeographyService } from './meeting-geography.service';

import {
  Module,
  forwardRef,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingCityPriority,
} from './meeting-city-priority.entity';

import {
  MeetingCityAlias,
} from './meeting-city-alias.entity';

import {
  MeetingAssignmentAttempt,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentHistory,
} from './meeting-assignment-history.entity';

import {
  MeetingAccountabilityPenalty,
} from './meeting-accountability-penalty.entity';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingAccountabilityController,
} from './meeting-accountability.controller';

import { User } from '../users/user.entity';

import {
  StaffMember,
} from '../staff/staff-member.entity';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

import {
  MeetingCityResolutionService,
} from './meeting-city-resolution.service';

import {
  MeetingAccountabilityDeadlineService,
} from './meeting-accountability-deadline.service';

import {
  Meeting,
} from '../meeting/meeting.entity';

import {
  Lead,
} from '../leads/lead.entity';

import {
  MeetingAssignmentService,
} from './meeting-assignment.service';

import {
  MeetingAccountabilityPenaltyService,
} from './meeting-accountability-penalty.service';

import {
  StaffPenalty,
} from '../staff/staff-penalty.entity';

import {
  PenaltyRule,
} from '../staff/penalty-rule.entity';

import {
  MeetingStaffPenaltyLinkageService,
} from './meeting-staff-penalty-linkage.service';

import {
  StaffPayroll,
} from '../staff/staff-payroll.entity';

import {
  WhatsappModule,
} from '../whatsapp/whatsapp.module';

import {
  MeetingAssignmentNotificationService,
} from './meeting-assignment-notification.service';

import {
  MeetingAssignmentWhatsappResponseService,
} from './meeting-assignment-whatsapp-response.service';

import {
  WhatsappMessage,
} from '../whatsapp/whatsapp-message.entity';

import {
  MeetingAssignmentDeliveryService,
} from './meeting-assignment-delivery.service';

import {
  MeetingAssignmentRecoveryService,
} from './meeting-assignment-recovery.service';

import {
  MeetingIncomingResponseRecoveryService,
} from './meeting-incoming-response-recovery.service';

import {
  MeetingAccountabilitySchedulerService,
} from './meeting-accountability-scheduler.service';

import {
  MeetingActivityEvent,
} from './meeting-activity-event.entity';

import {
  MeetingActivityEventService,
} from './meeting-activity-event.service';

import {
  MeetingPerformanceService,
} from './meeting-performance.service';

import {
  MeetingPerformancePeriodService,
} from './meeting-performance-period.service';

import {
  MeetingPerformanceDataService,
} from './meeting-performance-data.service';

import { Project } from '../project/project.entity';

import {
  MeetingPerformanceReportService,
} from './meeting-performance-report.service';

import {
  MeetingAccountabilityDashboardService,
} from './meeting-accountability-dashboard.service';

@Module({
  imports: [
    forwardRef(() => WhatsappModule),

    TypeOrmModule.forFeature([
      MeetingAccountabilitySettings,
      MeetingCityPriority,
      MeetingCityAlias,
      MeetingAssignmentAttempt,
      MeetingAssignmentHistory,
      MeetingAccountabilityPenalty,
      MeetingActivityEvent,
      User,
StaffMember,
StaffPenalty,
PenaltyRule,
StaffPayroll,
Meeting,
Project,
Lead,
WhatsappMessage,
    ]),
  ],

  controllers: [
    MeetingAccountabilityController,
  ],

providers: [
    MeetingGeographyService,
  MeetingAccountabilitySettingsService,
  MeetingCityConfigurationService,
  MeetingCityResolutionService,
  MeetingAccountabilityDeadlineService,
  MeetingAssignmentService,
  MeetingAccountabilityPenaltyService,
  MeetingStaffPenaltyLinkageService,
  MeetingAssignmentNotificationService,
  MeetingAssignmentWhatsappResponseService,
  MeetingAssignmentDeliveryService,
  MeetingAssignmentRecoveryService,
  MeetingIncomingResponseRecoveryService,
  MeetingAccountabilitySchedulerService,
  MeetingActivityEventService,
  MeetingPerformanceService,
  MeetingPerformancePeriodService,
  MeetingPerformanceDataService,
  MeetingPerformanceReportService,
  MeetingAccountabilityDashboardService,
],

exports: [
    MeetingGeographyService,
  MeetingAccountabilitySettingsService,
  MeetingCityConfigurationService,
  MeetingCityResolutionService,
  MeetingAccountabilityDeadlineService,
  MeetingAssignmentService,
  MeetingAccountabilityPenaltyService,
  MeetingStaffPenaltyLinkageService,
  MeetingAssignmentNotificationService,
  MeetingAssignmentWhatsappResponseService,
  MeetingAssignmentDeliveryService,
  MeetingAssignmentRecoveryService,
  MeetingIncomingResponseRecoveryService,
  MeetingActivityEventService,
  MeetingPerformanceService,
  MeetingPerformancePeriodService,
  MeetingPerformanceDataService,
  MeetingPerformanceReportService,
  MeetingAccountabilityDashboardService,
],
})
export class MeetingAccountabilityModule {}