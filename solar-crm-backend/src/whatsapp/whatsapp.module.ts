import { DealerOrderFeedbackService } from './dealer-order-feedback.service';
import { DealerOrderFeedback } from './dealer-order-feedback.entity';
import { MeetingSiteVisitFeedbackRecoveryService } from './meeting-site-visit-feedback-recovery.service';
import { MeetingSiteVisitFeedbackResponseService } from './meeting-site-visit-feedback-response.service';
import { MeetingSiteVisitFeedbackService } from './meeting-site-visit-feedback.service';
import { MeetingSiteVisitFeedback } from './meeting-site-visit-feedback.entity';
import { ContractorWhatsappRecoveryService } from './contractor-whatsapp-recovery.service';
import { ContractorReminderSchedulerService } from './contractor-reminder-scheduler.service';
import { ContractorReminderSettingsService } from './contractor-reminder-settings.service';
import { ContractorAssignmentWhatsappResponseService } from './contractor-assignment-whatsapp-response.service';
import { ContractorAssignmentWhatsappService } from './contractor-assignment-whatsapp.service';
import { ProjectContractorWhatsappConfirmation } from './project-contractor-whatsapp-confirmation.entity';
import { ComplaintResolutionFeedbackService } from './complaint-resolution-feedback.service';
import { ComplaintResolutionFeedback } from './complaint-resolution-feedback.entity';
import {
  Module,
  forwardRef,
} from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { WhatsappController } from './whatsapp.controller';
import { WhatsappService } from './whatsapp.service';
import { WhatsappMessage } from './whatsapp-message.entity';
import { WhatsappAutomation } from './whatsapp-automation.entity';
import { WhatsappAutomationAudit } from './whatsapp-automation-audit.entity';
import { ProjectCustomerConfirmation } from '../project/project-customer-confirmation.entity';
import { ProjectCustomerConfirmationHistory } from '../project/project-customer-confirmation-history.entity';
import { ProjectExecutionActivity } from '../project/project-execution-activity.entity';
import { User } from '../users/user.entity';
import {
  MeetingAccountabilityModule,
} from '../meeting-accountability/meeting-accountability.module';

@Module({
  imports: [
    forwardRef(() => MeetingAccountabilityModule),
    TypeOrmModule.forFeature([
      DealerOrderFeedback,
      MeetingSiteVisitFeedback,
      ProjectContractorWhatsappConfirmation,
      ComplaintResolutionFeedback,
  WhatsappMessage,
  WhatsappAutomation,
  WhatsappAutomationAudit,
  User,
    ProjectCustomerConfirmation,
  ProjectCustomerConfirmationHistory,
  ProjectExecutionActivity,
]),
  ],

  controllers: [WhatsappController],

  providers: [DealerOrderFeedbackService, MeetingSiteVisitFeedbackRecoveryService, MeetingSiteVisitFeedbackResponseService, MeetingSiteVisitFeedbackService, ContractorWhatsappRecoveryService, ContractorReminderSchedulerService, ContractorReminderSettingsService, ContractorAssignmentWhatsappResponseService, ContractorAssignmentWhatsappService, WhatsappService, ComplaintResolutionFeedbackService],

  exports: [DealerOrderFeedbackService, MeetingSiteVisitFeedbackService, ContractorAssignmentWhatsappService, WhatsappService, ComplaintResolutionFeedbackService],
})
export class WhatsappModule {}