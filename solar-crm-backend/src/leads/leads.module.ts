import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeadsService } from './leads.service';
import { LeadAssignmentService } from './lead-assignment.service';
import { LeadsController } from './leads.controller';
import { LeadCategoryService } from './lead-category.service';
import { LeadCategoryController } from './lead-category.controller';
import { LeadCategoryOptionsController } from './lead-category-options.controller';
import { LeadCategoryAnalyticsController } from './lead-category-analytics.controller';
import { LeadCategoryAnalyticsService } from './lead-category-analytics.service';
import { LeadIntegrationReceipt } from './lead-integration-receipt.entity';
import { LeadIntegrationService } from './lead-integration.service';
import { LeadIntegrationController } from './lead-integration.controller';


import { LeadCategoryManagerService } from './lead-category-manager.service';
import { LeadCategoryRoutingService } from './lead-category-routing.service';
import { LeadCategoryManagerController } from './lead-category-manager.controller';
import { Lead } from './lead.entity';
import { LeadAssignmentHistory } from './lead-assignment-history.entity';
import { LeadCategory } from './lead-category.entity';
import { LeadCategoryManager } from './lead-category-manager.entity';

import { FollowUp } from '../followup/follow-up.entity';
import { CallLog } from '../telecalling/call-log.entity';
import { LeadNote } from './lead-note.entity';
import { LeadStorage } from './lead-storage.entity';
import { User } from '../users/user.entity';
import { SolarStore } from '../solar-store/solar-store.entity';

@Module({
  imports: [
    WhatsappModule,
    TypeOrmModule.forFeature([
      LeadAssignmentHistory,
      LeadIntegrationReceipt,
      LeadCategory,
      LeadCategoryManager,
  Lead,
  User,
  FollowUp,
  CallLog,
  LeadNote,
  LeadStorage,
  SolarStore,
]),
  ],
  controllers: [
    LeadsController,
    LeadCategoryController,
    LeadCategoryOptionsController,
    LeadCategoryAnalyticsController,
    LeadIntegrationController,
    LeadCategoryManagerController,
  ],
  providers: [
    LeadAssignmentService,
    LeadsService,
    LeadCategoryService,
    LeadCategoryManagerService,
    LeadCategoryRoutingService,
    LeadCategoryAnalyticsService,
    LeadIntegrationService,
  ],
  exports: [
    LeadAssignmentService,
    LeadsService,
    LeadCategoryService,
    LeadCategoryManagerService,
    LeadCategoryRoutingService,
  ],
})
export class LeadsModule {}
