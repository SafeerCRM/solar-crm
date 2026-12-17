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

  providers: [WhatsappService, ComplaintResolutionFeedbackService],

  exports: [WhatsappService, ComplaintResolutionFeedbackService],
})
export class WhatsappModule {}