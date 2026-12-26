import { DealerManpowerModule } from '../dealer-manpower/dealer-manpower.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { DealerService } from './dealer.service';
import { DealerController } from './dealer.controller';

import { Dealer } from './dealer.entity';
import { DealerComplaint } from './dealer-complaint.entity';
import { DealerCompanyBankDetail } from './dealer-company-bank-detail.entity';

import { ProjectMaterialMaster } from '../project/project-material-master.entity';
import { ProjectStockItem } from '../project/project-stock-item.entity';
import { ProjectDealerOrder } from '../project/project-dealer-order.entity';
import { ProjectDealerOrderItem } from '../project/project-dealer-order-item.entity';
import { ProjectDealerPayment } from '../project/project-dealer-payment.entity';
import { ProjectDealerComment } from '../project/project-dealer-comment.entity';
import { ProjectDealerNotification } from '../project/project-dealer-notification.entity';
import { ProjectDealerMonthlyRequirement } from '../project/project-dealer-monthly-requirement.entity';
import { User } from '../users/user.entity';
import { DealerAuthController } from './dealer-auth.controller';
import { ProjectProformaInvoice } from '../project/project-proforma-invoice.entity';
import { ProjectProformaInvoiceItem } from '../project/project-proforma-invoice-item.entity';
import { ProjectFinalInvoice } from '../project/project-final-invoice.entity';
import { ProjectFinalInvoiceItem } from '../project/project-final-invoice-item.entity';
import { ProjectModule } from '../project/project.module';
import { StaffMember } from '../staff/staff-member.entity';
import { DealerPortalCompanySetting } from './dealer-portal-company-setting.entity';
import { DealerDeliverySetting } from './dealer-delivery-setting.entity';
import { DealerKit } from './dealer-kit.entity';
import { DealerKitItem } from './dealer-kit-item.entity';
import { PortalPolicy } from './portal-policy.entity';
import {
  ProjectVendorCompany,
} from '../project/project-vendor-company.entity';
import {
  ProjectInsurancePlan,
} from '../project/project-insurance-plan.entity';

import {
  ProjectInsuranceRequest,
} from '../project/project-insurance-request.entity';

import {
  ProjectInsuranceRequestDocument,
} from '../project/project-insurance-request-document.entity';

import {
  ProjectInsurance,
} from '../project/project-insurance.entity';

import {
  ProjectInsuranceDocument,
} from '../project/project-insurance-document.entity';

import { DealerAnnouncement } from './dealer-announcement.entity';

import { PortalDeviceToken } from '../customer-portal/portal-device-token.entity';
import { PushNotificationModule } from '../push-notification/push-notification.module';
import { PaymentModule } from '../payment/payment.module';
import {
  DealerPaymentLaunchController,
} from './dealer-payment-launch.controller';

@Module({
  imports: [
    DealerManpowerModule,
    WhatsappModule,
    TypeOrmModule.forFeature([
      Dealer,
      DealerComplaint,
      DealerCompanyBankDetail,
      ProjectMaterialMaster,
      ProjectStockItem,
      ProjectDealerOrder,
      ProjectDealerOrderItem,
      ProjectDealerPayment,
      ProjectDealerComment,
      ProjectDealerNotification,
      ProjectDealerMonthlyRequirement,
      User,
      ProjectVendorCompany,
      ProjectProformaInvoice,
ProjectProformaInvoiceItem,
ProjectFinalInvoice,
ProjectFinalInvoiceItem,
StaffMember,
DealerPortalCompanySetting,
DealerDeliverySetting,
DealerKit,
PortalPolicy,
DealerKitItem,
ProjectInsurancePlan,
ProjectInsuranceRequest,
ProjectInsuranceRequestDocument,
ProjectInsurance,
ProjectInsuranceDocument,
DealerAnnouncement,
PortalDeviceToken,
    ]),
        ProjectModule,
PushNotificationModule,
PaymentModule,
  ],
  providers: [DealerService],
  controllers: [DealerController, DealerAuthController, DealerPaymentLaunchController],
})
export class DealerModule {}