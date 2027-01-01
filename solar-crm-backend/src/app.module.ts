import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

import { AppController } from './app.controller';
import { AppService } from './app.service';

import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { LeadsModule } from './leads/leads.module';
import { TelecallingModule } from './telecalling/telecalling.module';
import { FollowupModule } from './followup/followup.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { MastersModule } from './masters/masters.module';
import { ProjectModule } from './project/project.module';
import { CalculatorModule } from './calculator/calculator.module';
import { VendorModule } from './vendor/vendor.module';
import { MeetingModule } from './meeting/meeting.module';
import { ScheduleModule } from '@nestjs/schedule';
import { ProposalModule } from './proposal/proposal.module';
import { CustomerModule } from './customer/customer.module';
import { StaffComplaintModule } from './staff-complaint/staff-complaint.module';
import { CustomerPortalModule } from './customer-portal/customer-portal.module';
import { DealerModule } from './dealer/dealer.module';
import { StaffModule } from './staff/staff.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AppSettingsModule } from './app-settings/app-settings.module';
import { StaffLocationModule } from './staff-location/staff-location.module';
import { PushNotificationModule } from './push-notification/push-notification.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { PaymentModule } from './payment/payment.module';
import { SolarMitraModule } from './solar-mitra/solar-mitra.module';
import { SolarStoreModule } from './solar-store/solar-store.module';
import { LegalModule } from './legal/legal.module';
import { ProjectDisputeModule } from './project-dispute/project-dispute.module';
import {
  MeetingAccountabilityModule,
} from './meeting-accountability/meeting-accountability.module';

import { DealerManpowerModule } from './dealer-manpower/dealer-manpower.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),

    TypeOrmModule.forRoot({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false,
  },
  autoLoadEntities: true,
  synchronize: false,
}),
    ScheduleModule.forRoot(),
    AuthModule,
    UsersModule,
    LeadsModule,
    TelecallingModule,
    FollowupModule,
    DashboardModule,
    AnalyticsModule,
    MastersModule,
    ProjectModule,
    CalculatorModule,
    VendorModule,
    MeetingModule,
    ProposalModule,
    CustomerModule,
    StaffComplaintModule,
    StaffModule,
    CustomerPortalModule,
    DealerModule,
    DealerManpowerModule,
    AppSettingsModule,
    StaffLocationModule,
    PushNotificationModule,
WhatsappModule,
PaymentModule,
SolarMitraModule,
SolarStoreModule,
LegalModule,
ProjectDisputeModule,
MeetingAccountabilityModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}