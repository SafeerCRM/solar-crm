import { StaffInspectionIncentivePolicy } from '../staff/staff-inspection-incentive-policy.entity';
import { StaffInspectionIncentive } from '../staff/staff-inspection-incentive.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Project } from './project.entity';
import { ProjectDocument } from './project-document.entity';
import { ProjectComment } from './project-comment.entity';
import { ProjectService } from './project.service';
import { ProjectController } from './project.controller';
import { CalculatorModule } from '../calculator/calculator.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { ProjectMaterialMaster } from './project-material-master.entity';
import { ProjectMaterialRequest } from './project-material-request.entity';
import { ProjectMaterialRequestItem } from './project-material-request-item.entity';
import { ProjectBranch } from './project-branch.entity';
import { ProjectLoanDetail } from './project-loan-detail.entity';
import { ProjectSubsidyDetail } from './project-subsidy-detail.entity';
import { ProjectElectricityDetail } from './project-electricity-detail.entity';
import { ProjectElectricityWork } from './project-electricity-work.entity';
import { ProjectSolarExtension } from './project-solar-extension.entity';
import { ProjectExecutionActivity } from './project-execution-activity.entity';
import { ProjectExecutionProof } from './project-execution-proof.entity';
import { ProjectExecutionReminder } from './project-execution-reminder.entity';
import { ProjectExecutionReminderUserState } from './project-execution-reminder-user-state.entity';
import { ProjectPaymentInstallment } from './project-payment-installment.entity';
import { ProjectPaymentReminderUserState } from './project-payment-reminder-user-state.entity';
import { ProjectReminderUserState } from './project-reminder-user-state.entity';
import { ProjectEditHistory } from './project-edit-history.entity';
import { ProjectVendor } from './project-vendor.entity';
import { ProjectVendorCompany } from './project-vendor-company.entity';
import { ProjectVendorBill } from './project-vendor-bill.entity';
import { ProjectVendorDocument } from './project-vendor-document.entity';
import { ProjectVendorPayment } from './project-vendor-payment.entity';
import { ProjectVendorPaymentReceipt } from './project-vendor-payment-receipt.entity';
import { ProjectPurchaseOrder } from './project-purchase-order.entity';
import { ProjectPurchaseOrderItem } from './project-purchase-order-item.entity';
import { ProjectProformaInvoice } from './project-proforma-invoice.entity';
import { ProjectProformaInvoiceItem } from './project-proforma-invoice-item.entity';
import { ProjectFinalInvoice } from './project-final-invoice.entity';
import { ProjectFinalInvoiceItem } from './project-final-invoice-item.entity';
import { ProjectPartyLedger } from './project-party-ledger.entity';
import { ProjectContractorAssignment } from './project-contractor-assignment.entity';
import { ProjectContractorProof } from './project-contractor-proof.entity';

import { ProjectContractorRemainingMaterial } from './project-contractor-remaining-material.entity';

import { ProjectContractor } from './project-contractor.entity';
import { ProjectContractorComment } from './project-contractor-comment.entity';
import { ProjectLoanCoApplicant } from './project-loan-co-applicant.entity';
import { ProjectAccountExpense } from './project-account-expense.entity';
import { ProjectStockItem } from './project-stock-item.entity';
import { ProjectStockMovement } from './project-stock-movement.entity';
import { ProjectRework } from './project-rework.entity';
import { ProjectReworkMaterial } from './project-rework-material.entity';
import { ProjectReworkExpense } from './project-rework-expense.entity';
import { ProjectReworkPayment } from './project-rework-payment.entity';
import { ProjectStockFile } from './project-stock-file.entity';
import { ProjectConsumption } from './project-consumption.entity';
import { ProjectCustomerUpdate } from './project-customer-update.entity';
import { ProjectDealerOrder } from './project-dealer-order.entity';
import { ProjectDealerOrderItem } from './project-dealer-order-item.entity';
import { ProjectDealerPayment } from './project-dealer-payment.entity';
import { ProjectDealerComment } from './project-dealer-comment.entity';
import { ProjectDealerNotification } from './project-dealer-notification.entity';
import { ProjectDealerMonthlyRequirement } from './project-dealer-monthly-requirement.entity';
import { ProjectTradingMeeting } from './project-trading-meeting.entity';
import { FollowUp } from '../followup/follow-up.entity';
import { ProjectCleaningAssignment } from './project-cleaning-assignment.entity';
import { ProjectContractorRescheduleRequest } from './project-contractor-reschedule-request.entity';
import { CustomerNotification } from '../customer-portal/customer-notification.entity';
import { ProjectFranchisePayoutRequest } from './project-franchise-payout-request.entity';
import { Dealer } from '../dealer/dealer.entity';
import { ProjectPaymentReceipt } from './project-payment-receipt.entity';
import { Lead } from '../leads/lead.entity';
import { Meeting } from '../meeting/meeting.entity';
import { SolarStore } from '../solar-store/solar-store.entity';
import { CallLog } from '../telecalling/call-log.entity';
import { TelecallingContact } from '../telecalling/telecalling-contact.entity';
import { User } from '../users/user.entity';
import { ProjectEpcCustomerInvoice } from './project-epc-customer-invoice.entity';
import { ProjectEpcCustomerInvoiceItem } from './project-epc-customer-invoice-item.entity';
import {
  ProjectInspection,
} from './project-inspection.entity';

import {
  ProjectInspectionDefect,
} from './project-inspection-defect.entity';

import {
  ProjectInspectionPhoto,
} from './project-inspection-photo.entity';

import {
  ProjectInspectionRemainingMaterial,
} from './project-inspection-remaining-material.entity';

import {
  GlobalDocumentVault,
} from './global-document-vault.entity';

import { ProjectInsurancePlan } from './project-insurance-plan.entity';
import { ProjectInsurance } from './project-insurance.entity';
import { ProjectInsuranceDocument } from './project-insurance-document.entity';
import { ProjectInsuranceRequest } from './project-insurance-request.entity';
import { ProjectInsuranceReminderLog } from './project-insurance-reminder-log.entity';
import { ProjectDealerOrderDocument } from './project-dealer-order-document.entity';
import {
  ProjectTimelineRule,
} from './project-timeline-rule.entity';

import {
  ProjectTimelineEvent,
} from './project-timeline-event.entity';

import {
  ProjectTimelineDelayNote,
} from './project-timeline-delay-note.entity';

import {
  ProjectTimelineDelayProof,
} from './project-timeline-delay-proof.entity';

import {
  ProjectInsuranceRequestDocument,
} from './project-insurance-request-document.entity';

import { StaffMember } from '../staff/staff-member.entity';

import { ProjectStaffNotification } from './project-staff-notification.entity';
import { ProjectNotificationGateway } from './project-notification.gateway';
import { JwtModule } from '@nestjs/jwt';
import { ProjectStaffNotificationService } from './project-staff-notification.service';
import {
  SolarMitraReferral,
} from '../solar-mitra/solar-mitra-referral.entity';
import {
  SolarMitraPayout,
} from '../solar-mitra/solar-mitra-payout.entity';

import {
  ProjectContractorSlaBatch,
  ProjectContractorSlaWork,
  ProjectContractorSlaDelay,
  ProjectContractorSlaPenalty,
  ProjectContractorSlaSetting,
} from './project-contractor-sla.entity';
import { ProjectContractorSlaPenaltyAdjustment } from './project-contractor-sla-penalty-adjustment.entity';
import { ProjectContractorPaymentSettlement } from './project-contractor-payment-settlement.entity';
import { ProjectContractorPenaltyAllocation } from './project-contractor-penalty-allocation.entity';
import { ProjectCustomerConfirmation } from './project-customer-confirmation.entity';
import { ProjectCustomerConfirmationHistory } from './project-customer-confirmation-history.entity';
import { SolarMitraNetworkModule } from '../solar-mitra/solar-mitra-network.module';
import { FinancialBankAccount } from './financial-bank-account.entity';
import { FinancialTransactionMapping } from './financial-transaction-mapping.entity';
import { FinancialTransactionMappingHistory } from './financial-transaction-mapping-history.entity';

@Module({
    imports: [
    SolarMitraNetworkModule,
    TypeOrmModule.forFeature([Project,
      StaffInspectionIncentivePolicy,
      StaffInspectionIncentive,
     ProjectInspection,
ProjectInspectionDefect,
ProjectInspectionPhoto,
ProjectInspectionRemainingMaterial,
 GlobalDocumentVault,
ProjectInsurancePlan,
ProjectInsurance,
ProjectInsuranceDocument,
ProjectInsuranceRequest,
ProjectInsuranceRequestDocument,
ProjectInsuranceReminderLog, ProjectDocument, CustomerNotification, ProjectComment, ProjectMaterialMaster, ProjectMaterialRequest,
ProjectMaterialRequestItem, ProjectBranch, ProjectLoanDetail, ProjectSubsidyDetail, ProjectElectricityDetail, ProjectElectricityWork, ProjectSolarExtension, ProjectExecutionActivity, ProjectExecutionProof, ProjectExecutionReminder, ProjectExecutionReminderUserState, ProjectPaymentInstallment, ProjectPaymentReminderUserState, ProjectReminderUserState, ProjectEditHistory,
 ProjectVendor,
ProjectVendorCompany,
ProjectVendorBill,
ProjectVendorDocument,
ProjectVendorPayment,
ProjectVendorPaymentReceipt,
ProjectPurchaseOrder,
ProjectStockItem,
ProjectStockMovement,
ProjectStockFile,

ProjectRework,
ProjectReworkMaterial,
ProjectReworkExpense,
ProjectReworkPayment,

ProjectPurchaseOrderItem, ProjectProformaInvoice,
ProjectProformaInvoiceItem, ProjectFinalInvoice, ProjectFinalInvoiceItem, ProjectEpcCustomerInvoice,
ProjectEpcCustomerInvoiceItem, ProjectPartyLedger, ProjectContractorAssignment, ProjectContractorSlaBatch,
ProjectContractorSlaWork,
ProjectContractorSlaDelay,
ProjectContractorSlaPenalty,
ProjectContractorSlaPenaltyAdjustment,
ProjectContractorPaymentSettlement,
ProjectContractorPenaltyAllocation,
ProjectContractorSlaSetting,
ProjectContractorProof, ProjectContractorRemainingMaterial, ProjectCleaningAssignment, ProjectContractor, ProjectContractorComment, ProjectContractorRescheduleRequest, ProjectLoanCoApplicant, ProjectAccountExpense, ProjectConsumption, ProjectCustomerUpdate, ProjectDealerOrder,
ProjectDealerOrderItem,
ProjectDealerOrderDocument,
ProjectDealerPayment,
ProjectDealerComment, ProjectDealerNotification,
ProjectDealerMonthlyRequirement, ProjectTradingMeeting, FollowUp, ProjectFranchisePayoutRequest, Dealer, ProjectPaymentReceipt, Lead, SolarMitraReferral, SolarMitraPayout,
Meeting,
SolarStore,
FinancialBankAccount,
FinancialTransactionMapping,
FinancialTransactionMappingHistory,
CallLog,
TelecallingContact,
ProjectTimelineRule,
ProjectTimelineEvent,
ProjectTimelineDelayNote,
ProjectTimelineDelayProof, User, StaffMember, ProjectStaffNotification, ProjectCustomerConfirmation,
ProjectCustomerConfirmationHistory,]),
    JwtModule.register({
    secret: process.env.JWT_SECRET,
  }),

  CalculatorModule,
WhatsappModule,
],
  controllers: [
  ProjectController,
],

providers: [
  ProjectService,
  ProjectNotificationGateway,
  ProjectStaffNotificationService,
],

exports: [
  ProjectService,
  ProjectNotificationGateway,
  ProjectStaffNotificationService,
],
})
export class ProjectModule {}