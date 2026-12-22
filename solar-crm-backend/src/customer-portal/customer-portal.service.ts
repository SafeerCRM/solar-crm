import { ComplaintResolutionFeedbackService } from '../whatsapp/complaint-resolution-feedback.service';
import { ComplaintFeedbackType } from '../whatsapp/complaint-resolution-feedback.entity';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,

} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Customer } from '../customer/customer.entity';
import { User, UserRole } from '../users/user.entity';
import { Project } from '../project/project.entity';
import { CustomerComplaint } from './customer-complaint.entity';
import { CustomerReferral } from './customer-referral.entity';
import { CustomerPaymentReceipt } from './customer-payment-receipt.entity';
import { CustomerWorkDateRequest } from './customer-work-date-request.entity';
import { CustomerNotification, CustomerNotificationType } from './customer-notification.entity';
import {
  CustomerAnnouncement,
  CustomerAnnouncementAudienceType,
  CustomerAnnouncementPublishType,
} from './customer-announcement.entity';

import {
  CustomerAnnouncementDelivery,
} from './customer-announcement-delivery.entity';
import { CustomerCleaningReminder } from './customer-cleaning-reminder.entity';
import { CustomerCleaningSetting } from './customer-cleaning-setting.entity';
import {
  CustomerCleaningCheckout,
  CustomerCleaningCheckoutStatus,
} from './customer-cleaning-checkout.entity';
import * as jwt from 'jsonwebtoken';
import {
  CustomerComplaintAttachment,
  CustomerComplaintAttachmentPurpose,
} from './customer-complaint-attachment.entity';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';
import { ProjectExecutionActivity } from '../project/project-execution-activity.entity';
import { ProjectPaymentInstallment } from '../project/project-payment-installment.entity';
import { ProjectDocument } from '../project/project-document.entity';
import { StaffMember } from '../staff/staff-member.entity';
import {
  CustomerComplaintActivity,
  CustomerComplaintActivityType,
} from './customer-complaint-activity.entity';
import { DealerCompanyBankDetail } from '../dealer/dealer-company-bank-detail.entity';
import {
  PortalPolicy,
  PortalPolicyType,
} from '../dealer/portal-policy.entity';
import {
  CustomerPaymentReceiptActivity,
  CustomerPaymentReceiptActivityType,
} from './customer-payment-receipt-activity.entity';
import { CustomerAfterSalesService } from './customer-after-sales-service.entity';
import {
  CustomerAfterSalesRequest,
  CustomerAfterSalesRequestStatus,
  CustomerAfterSalesPaymentStatus,
} from './customer-after-sales-request.entity';
import {
  CustomerAfterSalesCheckout,
  CustomerAfterSalesCheckoutStatus,
} from './customer-after-sales-checkout.entity';
import { CustomerAfterSalesRequestActivity } from './customer-after-sales-request-activity.entity';
import {
  CustomerAfterSalesRequestProof,
  CustomerAfterSalesProofType,
} from './customer-after-sales-request-proof.entity';
import { CustomerAfterSalesRequestRating } from './customer-after-sales-request-rating.entity';
import { CustomerReferralActivity } from './customer-referral-activity.entity';
import { LeadsService } from '../leads/leads.service';
import { MeetingService } from '../meeting/meeting.service';
import { CustomerReferralStatus } from './customer-referral.entity';
import { TelecallingContact, ContactStatus } from '../telecalling/telecalling-contact.entity';
import {
  Lead,
  LeadStatus,
  LeadPotential,
} from '../leads/lead.entity';
import { LeadCategory } from '../leads/lead-category.entity';
import { Meeting } from '../meeting/meeting.entity';
import {
  ProjectInsurancePlan,
} from '../project/project-insurance-plan.entity';

import {
  ProjectInsurance,
} from '../project/project-insurance.entity';

import {
  ProjectInsuranceDocument,
} from '../project/project-insurance-document.entity';

import {
  ProjectInsuranceRequest,
  ProjectInsuranceRequestStatus,
  ProjectInsuranceRequestType,
  ProjectInsuranceRequestSource,
ProjectInsurancePaymentStatus,
} from '../project/project-insurance-request.entity';

import {
  PortalDeviceToken,
  PortalDeviceType,
  PortalDevicePlatform,
} from './portal-device-token.entity';

import { PushNotificationService } from '../push-notification/push-notification.service';
import { IciciPaymentService } from '../payment/icici-payment.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  IciciMerchantAccount,
  IciciPaymentPurpose,
} from '../payment/icici-payment-transaction.entity';

@Injectable()
export class CustomerPortalService {
  constructor(
    @InjectRepository(Customer)
    private readonly customerRepository: Repository<Customer>,

    @InjectRepository(Project)
    private readonly projectRepository: Repository<Project>,

    @InjectRepository(ProjectInsurancePlan)
private readonly projectInsurancePlanRepository:
  Repository<ProjectInsurancePlan>,

@InjectRepository(ProjectInsurance)
private readonly projectInsuranceRepository:
  Repository<ProjectInsurance>,

@InjectRepository(ProjectInsuranceDocument)
private readonly projectInsuranceDocumentRepository:
  Repository<ProjectInsuranceDocument>,

@InjectRepository(ProjectInsuranceRequest)
private readonly projectInsuranceRequestRepository:
  Repository<ProjectInsuranceRequest>,

    @InjectRepository(ProjectDocument)
private readonly projectDocumentRepository: Repository<ProjectDocument>,

    @InjectRepository(ProjectPaymentInstallment)
private readonly paymentInstallmentRepository: Repository<ProjectPaymentInstallment>,

    @InjectRepository(ProjectExecutionActivity)
private readonly executionActivityRepository: Repository<ProjectExecutionActivity>,

    @InjectRepository(CustomerComplaint)
    private readonly complaintRepository: Repository<CustomerComplaint>,

    @InjectRepository(CustomerComplaintActivity)
private readonly complaintActivityRepository: Repository<CustomerComplaintActivity>,

    @InjectRepository(CustomerComplaintAttachment)
private readonly complaintAttachmentRepository: Repository<CustomerComplaintAttachment>,

    @InjectRepository(CustomerReferral)
    private readonly referralRepository: Repository<CustomerReferral>,

    @InjectRepository(CustomerPaymentReceipt)
    private readonly paymentReceiptRepository: Repository<CustomerPaymentReceipt>,

    @InjectRepository(CustomerPaymentReceiptActivity)
private readonly paymentReceiptActivityRepository: Repository<CustomerPaymentReceiptActivity>,

    @InjectRepository(CustomerWorkDateRequest)
    private readonly workDateRequestRepository: Repository<CustomerWorkDateRequest>,

    @InjectRepository(CustomerNotification)
private readonly notificationRepository:
  Repository<CustomerNotification>,

@InjectRepository(CustomerAnnouncement)
private readonly customerAnnouncementRepository:
  Repository<CustomerAnnouncement>,

@InjectRepository(CustomerAnnouncementDelivery)
private readonly customerAnnouncementDeliveryRepository:
  Repository<CustomerAnnouncementDelivery>,

@InjectRepository(CustomerCleaningReminder)
private readonly cleaningReminderRepository:
  Repository<CustomerCleaningReminder>,

@InjectRepository(CustomerCleaningSetting)
private readonly cleaningSettingRepository:
  Repository<CustomerCleaningSetting>,

@InjectRepository(CustomerCleaningCheckout)
private readonly cleaningCheckoutRepository:
  Repository<CustomerCleaningCheckout>,

@InjectRepository(DealerCompanyBankDetail)
private readonly companyBankDetailRepository: Repository<DealerCompanyBankDetail>,

@InjectRepository(PortalPolicy)
private readonly portalPolicyRepository: Repository<PortalPolicy>,

@InjectRepository(CustomerAfterSalesService)
private readonly afterSalesServiceRepository: Repository<CustomerAfterSalesService>,

@InjectRepository(CustomerAfterSalesRequest)
private readonly afterSalesRequestRepository: Repository<CustomerAfterSalesRequest>,

@InjectRepository(CustomerAfterSalesCheckout)
private readonly afterSalesCheckoutRepository:
  Repository<CustomerAfterSalesCheckout>,

@InjectRepository(CustomerAfterSalesRequestActivity)
private readonly afterSalesRequestActivityRepository: Repository<CustomerAfterSalesRequestActivity>,

@InjectRepository(CustomerAfterSalesRequestProof)
private readonly afterSalesRequestProofRepository: Repository<CustomerAfterSalesRequestProof>,

@InjectRepository(CustomerAfterSalesRequestRating)
private readonly afterSalesRequestRatingRepository: Repository<CustomerAfterSalesRequestRating>,

@InjectRepository(CustomerReferralActivity)
private readonly referralActivityRepository: Repository<CustomerReferralActivity>,

@InjectRepository(PortalDeviceToken)
private readonly portalDeviceTokenRepository: Repository<PortalDeviceToken>,

    @InjectRepository(StaffMember)
private readonly staffMemberRepository: Repository<StaffMember>,

@InjectRepository(TelecallingContact)
private readonly telecallingContactRepository: Repository<TelecallingContact>,

@InjectRepository(Lead)
private readonly leadRepository: Repository<Lead>,

@InjectRepository(Meeting)
private readonly meetingRepository: Repository<Meeting>,

private readonly leadService: LeadsService,
private readonly meetingService: MeetingService,
private readonly pushNotificationService: PushNotificationService,
private readonly iciciPaymentService: IciciPaymentService,
private readonly whatsappService: WhatsappService,
private readonly complaintFeedbackService: ComplaintResolutionFeedbackService,
) {}

private async getCustomerInstallmentPaymentDetails(
  customerId: number,
  installmentId: number,
) {
  const normalizedCustomerId =
    Number(customerId);

  const normalizedInstallmentId =
    Number(installmentId);

  if (
    !Number.isInteger(normalizedCustomerId) ||
    normalizedCustomerId <= 0 ||
    !Number.isInteger(normalizedInstallmentId) ||
    normalizedInstallmentId <= 0
  ) {
    throw new BadRequestException(
      'Invalid customer payment reference',
    );
  }

  const installment =
    await this.paymentInstallmentRepository.findOne({
      where: {
        id: normalizedInstallmentId,
        isHidden: false,
      } as any,
    });

  if (!installment) {
    throw new NotFoundException(
      'Payment installment not found',
    );
  }

  if (
    String(installment.status || '') ===
    'CANCELLED'
  ) {
    throw new BadRequestException(
      'Cancelled installment cannot be paid',
    );
  }

  if (
    String(
      installment.approvalStatus ||
      '',
    ) === 'REJECTED'
  ) {
    throw new BadRequestException(
      'Rejected installment cannot be paid',
    );
  }

  /*
   * Security boundary:
   *
   * Never trust project/customer ownership
   * from the browser. Resolve the project
   * through the installment and then verify
   * that it belongs to the authenticated
   * Customer Portal customer.
   */
  const project =
    await this.projectRepository.findOne({
      where: {
        id: Number(
          installment.projectId,
        ),
        customerId:
          normalizedCustomerId,
        isHidden: false,
      } as any,
    });

  if (!project) {
    throw new NotFoundException(
      'Customer project not found',
    );
  }

  const installmentAmount =
    Number(
      installment.amount || 0,
    );

  const paidAmount =
    Number(
      installment.paidAmount || 0,
    );

  if (
    !Number.isFinite(
      installmentAmount,
    ) ||
    installmentAmount <= 0
  ) {
    throw new BadRequestException(
      'Installment amount is not configured',
    );
  }

  /*
   * Recalculate from amount - paidAmount
   * rather than trusting a stale
   * pendingAmount column.
   */
  const pendingAmount =
    Math.max(
      installmentAmount -
        paidAmount,
      0,
    );

  if (
    pendingAmount <= 0 ||
    String(
      installment.status || '',
    ) === 'PAID'
  ) {
    throw new BadRequestException(
      'No pending payment for this installment',
    );
  }

  return {
    project,
    installment,
    installmentAmount,
    paidAmount,
    pendingAmount,
  };
}

async validateCustomerInstallmentPaymentLaunch(
  customerId: number,
  installmentId: number,
) {
  const details =
    await this
      .getCustomerInstallmentPaymentDetails(
        customerId,
        installmentId,
      );

  return {
    installmentId:
      Number(
        details.installment.id,
      ),

    projectId:
      Number(
        details.project.id,
      ),

    pendingAmount:
      Number(
        details.pendingAmount,
      ),
  };
}

async initiateCustomerInstallmentPayment(
  customerId: number,
  installmentId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const source =
    String(
      paymentSource || 'WEB',
    )
      .trim()
      .toUpperCase();

  if (
    source !== 'APP' &&
    source !== 'WEB'
  ) {
    throw new BadRequestException(
      'Invalid payment source',
    );
  }

  /*
   * Re-read the installment immediately
   * before ICICI initiation.
   *
   * This makes the gateway amount
   * server-authoritative even if another
   * payment was recorded after the launch
   * token was issued.
   */
  const details =
    await this
      .getCustomerInstallmentPaymentDetails(
        customerId,
        installmentId,
      );

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: Number(customerId),
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  return this.iciciPaymentService
  .initiateCustomerPayment({
      merchantAccount:
        IciciMerchantAccount.SOLARS,

      purpose:
        IciciPaymentPurpose
          .CUSTOMER_PAYMENT,

      /*
       * CUSTOMER_PAYMENT referenceId now
       * means ProjectPaymentInstallment.id.
       */
      referenceId:
  Number(
    details.installment.id,
  ),

/*
 * Authenticated Customer Portal
 * identity. This is persisted on the
 * gateway transaction and later used
 * during settlement verification.
 */
customerId:
  Number(customerId),

/*
 * Customer cannot choose or modify
 * this amount. It comes from the
 * current CRM installment state.
 */
amount:
        Number(
          details.pendingAmount,
        ),

      customerName:
        String(
          (customer as any).name ||
          (details.project as any)
            ?.customerName ||
          '',
        ).trim() ||
        undefined,

      customerEmail:
        String(
          (customer as any).email ||
          '',
        ).trim() ||
        undefined,

      customerMobile:
        String(
          (customer as any).phone ||
          (customer as any).mobile ||
          '',
        ).trim() ||
        undefined,

      returnUrl,

      businessSettlementType:
        'CUSTOMER_PAYMENT',

      paymentSource:
        source as
          | 'APP'
          | 'WEB',
    });
}

  async getCustomerDashboard(customerId: number) {
    const customer = await this.customerRepository.findOne({
      where: { id: customerId, isHidden: false },
    });

    if (!customer) {
      throw new NotFoundException('Customer not found');
    }

    const projects = await this.projectRepository.find({
      where: { customerId, isHidden: false },
      order: { createdAt: 'DESC' },
    });

    const hasActiveProject = projects.some(
  (project: any) => project.status !== 'COMPLETED',
);

const hasCompletedProject = projects.some(
  (project: any) => project.status === 'COMPLETED',
);

const customerPortalMode = hasActiveProject
  ? 'PROJECT_ACTIVE'
  : hasCompletedProject
    ? 'AFTER_SALES'
    : 'NO_PROJECT';

    const portalExperience =
  customerPortalMode === 'AFTER_SALES'
    ? {
        mode: customerPortalMode,
        title: 'After-Sales Support',
        subtitle:
          'Cleaning, complaints, referrals and support after project completion',
          hero: {
  badge: 'After-Sales / Support Customer',
  message:
    'Your installation is complete. You can continue using this portal for cleaning, complaints, referrals and support.',
},
          quickActions: {
  complaints: false,
  payments: true,
  referrals: true,
},

sectionLabels: {
  projectTracker: {
    title: 'Project Summary',
    text:
      'View completed project details, documents, payment history and service information.',
  },
},
        enabledSections: {
          projectTracker: false,
          workCalendar: false,
          payments: true,
          documents: true,
          complaints: false,
          cleaning: true,
          afterSalesServices: true,
          insurance: true,
          referrals: true,
          policies: true,
          staffDirectory: true,
        },
      }
    : customerPortalMode === 'PROJECT_ACTIVE'
      ? {
          mode: customerPortalMode,
          title: 'Customer Services',
          subtitle: 'Everything related to your solar plant in one place',
          hero: {
  badge: 'Project Active Customer',
  message:
    'Track your solar project, payments, documents, work schedule and support updates from one place.',
},
          quickActions: {
  complaints: true,
  payments: true,
  referrals: true,
},

sectionLabels: {
  projectTracker: {
    title: 'Project Timeline',
    text:
      'Track approval, installation, subsidy, electricity and completion progress.',
  },
},
          enabledSections: {
            projectTracker: true,
            workCalendar: true,
            payments: true,
            documents: true,
            complaints: true,
            cleaning: true,
            afterSalesServices: false,
            insurance: false,
            referrals: true,
            policies: true,
            staffDirectory: true,
          },
        }
      : {
          mode: customerPortalMode,
          title: 'Customer Portal',
          subtitle: 'Customer services and support',
          hero: {
  badge: 'Customer Portal',
  message:
    'Use this portal for customer support, referrals, policies and available services.',
},
          quickActions: {
  complaints: true,
  payments: true,
  referrals: true,
},

sectionLabels: {
  projectTracker: {
    title: 'Project Timeline',
    text: 'Project details will appear here once linked.',
  },
},
          enabledSections: {
            projectTracker: false,
            workCalendar: false,
            payments: false,
            documents: true,
            complaints: true,
            cleaning: false,
            afterSalesServices: false,
            insurance: false,
            referrals: true,
            policies: true,
            staffDirectory: true,
          },
        };

    const projectIds = projects.map((project) => project.id);

    const customerDocuments = projectIds.length
  ? await this.projectDocumentRepository
      .createQueryBuilder('document')
      .where('document.projectId IN (:...projectIds)', { projectIds })
      .andWhere('document.visibleToCustomer = true')
      .orderBy('document.createdAt', 'DESC')
      .getMany()
  : [];

    const paymentInstallments = projectIds.length
  ? await this.paymentInstallmentRepository
      .createQueryBuilder('installment')
      .where('installment.projectId IN (:...projectIds)', { projectIds })
      .andWhere('installment.isHidden = false')
      .orderBy('installment.dueDate', 'ASC')
      .addOrderBy('installment.createdAt', 'ASC')
      .getMany()
  : [];

const projectTotalAmount = projects.reduce((sum, project: any) => {
  const projectAmount =
    Number(project.finalCost || 0) ||
    Number(project.netAmount || 0) ||
    Number(project.projectCost || 0);

  return sum + projectAmount;
}, 0);

const validPaymentInstallments = paymentInstallments.filter((item: any) => {
  if (item.isHidden) return false;
  if (item.status === 'CANCELLED') return false;
  if (item.approvalStatus === 'REJECTED') return false;

  return true;
});

const paidAmount = validPaymentInstallments
  .filter((item: any) => item.approvalStatus === 'APPROVED')
  .reduce(
    (sum, item: any) => sum + Number(item.paidAmount || 0),
    0,
  );

const scheduledAmount = validPaymentInstallments.reduce(
  (sum, item: any) => sum + Number(item.amount || 0),
  0,
);

const paymentSummary = {
  totalAmount: projectTotalAmount,
  paidAmount,
  pendingAmount: Math.max(projectTotalAmount - paidAmount, 0),
  scheduledAmount,
  remainingToSchedule: Math.max(projectTotalAmount - scheduledAmount, 0),
  totalInstallments: paymentInstallments.length,
  pendingInstallments: validPaymentInstallments.filter(
    (item: any) => item.status !== 'PAID',
  ).length,
};

const executionActivities = projectIds.length
  ? await this.executionActivityRepository
      .createQueryBuilder('activity')
      .where('activity.projectId IN (:...projectIds)', { projectIds })
      .orderBy('activity.scheduledDate', 'ASC')
      .addOrderBy('activity.createdAt', 'DESC')
      .getMany()
  : [];

const executionActivitiesByProject = projectIds.reduce(
  (acc: any, projectId: number) => {
    acc[projectId] = executionActivities.filter(
      (activity) => activity.projectId === projectId,
    );
    return acc;
  },
  {},
);

    const complaints = await this.complaintRepository.find({
  where: { customerId, isHidden: false },
  order: { createdAt: 'DESC' },
  take: 10,
});

const complaintIds = complaints.map((item) => item.id);

const complaintAttachments = complaintIds.length
  ? await this.complaintAttachmentRepository
      .createQueryBuilder('attachment')
      .where('attachment.complaintId IN (:...complaintIds)', {
        complaintIds,
      })
      .orderBy('attachment.createdAt', 'DESC')
      .getMany()
  : [];

const complaintsWithAttachments = complaints.map((complaint) => ({
  ...complaint,
  attachments: complaintAttachments.filter(
    (attachment) => attachment.complaintId === complaint.id,
  ),
}));

const notifications = await this.notificationRepository.find({
  where: { customerId },
  order: { createdAt: 'DESC' },
  take: 10,
});

const referrals = await this.referralRepository.find({
  where: { customerId, isHidden: false },
  order: { createdAt: 'DESC' },
  take: 10,
});

const referralsWithProgress = await Promise.all(
  referrals.map((item: any) =>
    this.buildReferralProgressSnapshot(item),
  ),
);

const paymentReceipts = await this.paymentReceiptRepository.find({
  where: { customerId, isHidden: false },
  order: { createdAt: 'DESC' },
  take: 10,
});

const workDateRequests = await this.workDateRequestRepository.find({
  where: { customerId, isHidden: false },
  order: { createdAt: 'DESC' },
  take: 10,
});

const cleaningReminders = await this.cleaningReminderRepository.find({
  where: { customerId },
  order: { cleaningDate: 'DESC' },
  take: 10,
});

const customerPaymentDetails =
  await this.companyBankDetailRepository.find({
    where: {
      isActive: true,
      isHidden: false,
      visibleToCustomer: true,
    } as any,
    order: { createdAt: 'DESC' } as any,
  });

    return {
  customer,
  projects,
  customerPortalMode,
hasActiveProject,
hasCompletedProject,
portalExperience,
  complaints: complaintsWithAttachments,
  notifications,
  totalProjects: projects.length,
  openComplaints: complaintsWithAttachments.filter(
    (c) => c.status !== 'CLOSED',
  ).length,
  unreadNotifications: notifications.filter(
    (n) => !n.isRead,
  ).length,
  referrals: referralsWithProgress,
paymentReceipts,
workDateRequests,
cleaningReminders,
totalReferrals: referrals.length,
pendingPaymentReceipts: paymentReceipts.filter(
  (item) => item.status === 'SUBMITTED',
).length,
pendingWorkDateRequests: workDateRequests.filter(
  (item) => item.status === 'PENDING',
).length,
upcomingCleaningReminders: cleaningReminders.filter(
  (item) => item.status === 'PENDING',
).length,
executionActivities,
executionActivitiesByProject,
upcomingExecutionActivities: executionActivities.filter(
  (activity) =>
    activity.scheduledDate &&
    activity.status !== 'COMPLETED' &&
    activity.status !== 'CANCELLED',
).slice(0, 10),
paymentInstallments: validPaymentInstallments,
paymentSummary,
customerDocuments,
totalCustomerDocuments: customerDocuments.length,
customerPaymentDetails,
};
  }

  async createComplaint(body: any, user: any) {
    const project = await this.projectRepository.findOne({
      where: { id: Number(body.projectId), isHidden: false },
    });

    if (!project) {
      throw new NotFoundException('Project not found');
    }

    const complaint = this.complaintRepository.create({
      customerId: Number(project.customerId || body.customerId),
      customerCode: project.customerCode || body.customerCode || '',
      customerName: project.customerName || body.customerName || '',
      customerPhone: project.customerPhone || body.customerPhone || '',
      projectId: project.id,
      projectName: project.customerName || '',
      branchName: project.branchName || '',
      projectOwnerId: project.projectOwnerId,
      projectOwnerName: project.projectOwnerName,
      subject: body.subject || 'OTHER',
      complaintText: body.complaintText || body.message || '',
      createdBy: user?.id || null,
      createdByName: user?.name || user?.email || '',
      createdByRole: Array.isArray(user?.roles) ? user.roles.join(', ') : '',
    });

    const savedComplaint = await this.complaintRepository.save(complaint);

const attachments = Array.isArray(body.attachments) ? body.attachments : [];

for (const attachment of attachments) {
  if (!attachment?.fileUrl) continue;

  const complaintAttachment = this.complaintAttachmentRepository.create({
  complaintId: savedComplaint.id,
  fileUrl: attachment.fileUrl,
  fileName: attachment.fileName || '',
  fileSize: attachment.fileSize
    ? Number(attachment.fileSize)
    : undefined,

  purpose:
    CustomerComplaintAttachmentPurpose.CUSTOMER_ATTACHMENT,

  mimeType: attachment.mimeType || '',
  remarks: '',

  uploadedBy: user?.id || null,
  uploadedByName:
    user?.name ||
    user?.customerName ||
    user?.email ||
    '',

  uploadedByRole: Array.isArray(user?.roles)
    ? user.roles.join(', ')
    : 'CUSTOMER',
});

  await this.complaintAttachmentRepository.save(complaintAttachment);
}

await this.addComplaintActivity(
  {
    complaintId: savedComplaint.id,
    customerId: savedComplaint.customerId,
    customerCode: savedComplaint.customerCode,
    projectId: savedComplaint.projectId,
    activityType: CustomerComplaintActivityType.COMPLAINT_CREATED,
    activityTitle: 'Complaint Created',
    activityDescription: savedComplaint.complaintText || '',
    newValue: savedComplaint.status,
  },
  user,
);

if (attachments.length > 0) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType: CustomerComplaintActivityType.ATTACHMENT_UPLOADED,
      activityTitle: 'Attachments Uploaded',
      activityDescription: `${attachments.length} attachment(s) uploaded by customer.`,
      newValue: String(attachments.length),
    },
    user,
  );
}

return {
  ...savedComplaint,
  attachments: await this.complaintAttachmentRepository.find({
    where: { complaintId: savedComplaint.id },
    order: { createdAt: 'DESC' },
  }),
};
  }

  async addComplaintWorkProof(
  complaintId: number,
  body: any,
  user: any,
) {
  const complaint =
    await this.complaintRepository.findOne({
      where: {
        id: complaintId,
        isHidden: false,
      } as any,
    });

  if (!complaint) {
    throw new NotFoundException(
      'Complaint not found',
    );
  }

  const fileUrl = String(
    body?.fileUrl || '',
  ).trim();

  if (!fileUrl) {
    throw new BadRequestException(
      'Proof file is required',
    );
  }

  const allowedPurposes = [
    CustomerComplaintAttachmentPurpose.BEFORE_PHOTO,
    CustomerComplaintAttachmentPurpose.AFTER_PHOTO,
    CustomerComplaintAttachmentPurpose.COMPLETION_PHOTO,
    CustomerComplaintAttachmentPurpose.OTHER,
  ];

  const requestedPurpose =
    String(
      body?.purpose ||
        body?.proofType ||
        CustomerComplaintAttachmentPurpose.OTHER,
    ).trim() as CustomerComplaintAttachmentPurpose;

  if (!allowedPurposes.includes(requestedPurpose)) {
    throw new BadRequestException(
      'Invalid complaint proof type',
    );
  }

  const proof =
    this.complaintAttachmentRepository.create({
      complaintId: complaint.id,

      fileUrl,
      fileName: String(
        body?.fileName || 'complaint-proof',
      ).trim(),

      fileSize:
        body?.fileSize !== undefined &&
        body?.fileSize !== null
          ? Number(body.fileSize)
          : undefined,

      mimeType: String(
        body?.mimeType || '',
      ).trim(),

      purpose: requestedPurpose,

      remarks: String(
        body?.remarks || '',
      ).trim(),

      uploadedBy: user?.id || null,

      uploadedByName:
        user?.name ||
        user?.email ||
        '',

      uploadedByRole: Array.isArray(user?.roles)
        ? user.roles.join(', ')
        : '',
    });

  const savedProof =
    await this.complaintAttachmentRepository.save(
      proof,
    );

  await this.addComplaintActivity(
    {
      complaintId: complaint.id,
      customerId: complaint.customerId,
      customerCode: complaint.customerCode,
      projectId: complaint.projectId,

      activityType:
        CustomerComplaintActivityType.ATTACHMENT_UPLOADED,

      activityTitle: 'Work Proof Uploaded',

      activityDescription: `${
        String(requestedPurpose)
          .replace(/_/g, ' ')
          .toLowerCase()
      } uploaded by ${
        savedProof.uploadedByName || 'staff'
      }${
        savedProof.remarks
          ? ` — ${savedProof.remarks}`
          : ''
      }.`,

      newValue: String(requestedPurpose),
    },
    user,
  );

  return {
    message:
      'Complaint work proof uploaded successfully',
    proof: savedProof,
  };
}

async listComplaintWorkProofs(
  complaintId: number,
) {
  const complaint =
    await this.complaintRepository.findOne({
      where: { id: complaintId },
    });

  if (!complaint) {
    throw new NotFoundException(
      'Complaint not found',
    );
  }

  return this.complaintAttachmentRepository.find({
    where: {
      complaintId,
    },
    order: {
      createdAt: 'DESC',
    },
  });
}

async getManagementSummary() {
  const [
    openComplaints,
    pendingReceipts,
    pendingWorkRequests,
    pendingCleaning,
    afterSalesRequests,
    pendingReferrals,
  ] = await Promise.all([
    this.complaintRepository.count({
      where: {
        isHidden: false,
        status: 'OPEN',
      } as any,
    }),

    this.paymentReceiptRepository.count({
      where: {
        isHidden: false,
        status: 'SUBMITTED',
      } as any,
    }),

    this.workDateRequestRepository.count({
      where: {
        isHidden: false,
        status: 'PENDING',
      } as any,
    }),

    this.cleaningReminderRepository.count({
      where: {
        isHidden: false,
        status: 'PENDING',
      } as any,
    }),

    this.afterSalesRequestRepository.count({
      where: {
        isHidden: false,
        status: CustomerAfterSalesRequestStatus.NEW,
      } as any,
    }),

    this.referralRepository.count({
      where: {
        isHidden: false,
        status: CustomerReferralStatus.REFERRED,
      } as any,
    }),
  ]);

  return {
    openComplaints,
    pendingReceipts,
    pendingWorkRequests,
    pendingCleaning,
    afterSalesRequests,
    pendingReferrals,
  };
}

  async listComplaints(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(Number(query?.limit || 20), 100);
  const skip = (page - 1) * limit;

  const qb = this.complaintRepository
  .createQueryBuilder('complaint')
  .leftJoin(
  Project,
  'project',
  'project.id = complaint.projectId',
)
.addSelect('project.status', 'projectStatus')
.addSelect('project.address', 'projectAddress')
.addSelect('project.gpsAddress', 'projectGpsAddress')
.addSelect('project.gpsLatitude', 'projectGpsLatitude')
.addSelect('project.gpsLongitude', 'projectGpsLongitude')
  .orderBy(
    'complaint.createdAt',
    'DESC',
  );

if (query?.showHidden === 'true') {
  qb.where('complaint.isHidden = true');
} else {
  qb.where('complaint.isHidden = false');
}

  if (query?.customerId) {
    qb.andWhere('complaint.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.projectId) {
    qb.andWhere('complaint.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.projectStage === 'COMPLETED') {
  qb.andWhere('project.status = :completedStatus', {
    completedStatus: 'COMPLETED',
  });
}

if (query?.projectStage === 'IN_PROGRESS') {
  qb.andWhere(
    '(project.status IS NULL OR project.status != :completedStatus)',
    {
      completedStatus: 'COMPLETED',
    },
  );
}

  if (query?.branchName) {
    qb.andWhere('LOWER(complaint.branchName) LIKE :branchName', {
      branchName: `%${String(query.branchName).toLowerCase()}%`,
    });
  }

  if (query?.projectOwnerId) {
    qb.andWhere('complaint.projectOwnerId = :projectOwnerId', {
      projectOwnerId: Number(query.projectOwnerId),
    });
  }

  if (query?.projectOwnerName) {
    qb.andWhere('LOWER(complaint.projectOwnerName) LIKE :projectOwnerName', {
      projectOwnerName: `%${String(query.projectOwnerName).toLowerCase()}%`,
    });
  }

  if (query?.customerSearch) {
    const search = `%${String(query.customerSearch).toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(complaint.customerName) LIKE :search
      OR LOWER(complaint.customerPhone) LIKE :search
      OR LOWER(complaint.customerCode) LIKE :search
      `,
      { search },
    );
  }

  if (query?.subject) {
    qb.andWhere('complaint.subject = :subject', {
      subject: query.subject,
    });
  }

  if (query?.status) {
    qb.andWhere('complaint.status = :status', {
      status: query.status,
    });
  }

  if (query?.fromDate) {
    qb.andWhere('complaint.createdAt >= :fromDate', {
      fromDate: new Date(query.fromDate),
    });
  }

  if (query?.toDate) {
    const endDate = new Date(query.toDate);
    endDate.setHours(23, 59, 59, 999);

    qb.andWhere('complaint.createdAt <= :toDate', {
      toDate: endDate,
    });
  }

  if (query?.serviceFromDate) {
    qb.andWhere('complaint.serviceDate >= :serviceFromDate', {
      serviceFromDate: new Date(query.serviceFromDate),
    });
  }

  if (query?.serviceToDate) {
    const serviceEndDate = new Date(query.serviceToDate);
    serviceEndDate.setHours(23, 59, 59, 999);

    qb.andWhere('complaint.serviceDate <= :serviceToDate', {
      serviceToDate: serviceEndDate,
    });
  }

  this.complaintFeedbackService.applyFeedbackFilter(
    qb,
    ComplaintFeedbackType.CUSTOMER,
    query?.feedbackStatus,
  );

  qb.skip(skip).take(limit);

  const rawAndEntities = await qb.getRawAndEntities();
const data = rawAndEntities.entities.map(
  (item: any, index: number) => ({
    ...item,

    projectStatus:
      rawAndEntities.raw[index]?.projectStatus || '',

    projectAddress:
      rawAndEntities.raw[index]?.projectAddress || '',

    projectGpsAddress:
      rawAndEntities.raw[index]?.projectGpsAddress || '',

    projectGpsLatitude:
      rawAndEntities.raw[index]?.projectGpsLatitude || null,

    projectGpsLongitude:
      rawAndEntities.raw[index]?.projectGpsLongitude || null,
  }),
);
const total = await qb.getCount();

const complaintIds = data.map((item) => item.id);

const attachments = complaintIds.length
  ? await this.complaintAttachmentRepository
      .createQueryBuilder('attachment')
      .where('attachment.complaintId IN (:...complaintIds)', {
        complaintIds,
      })
      .orderBy('attachment.createdAt', 'DESC')
      .getMany()
  : [];

const dataWithAttachments = data.map((complaint) => ({
  ...complaint,
  attachments: attachments.filter(
    (attachment) => attachment.complaintId === complaint.id,
  ),
}));

return {
  data: await this.complaintFeedbackService.attachFeedbackHistory(
    ComplaintFeedbackType.CUSTOMER,
    dataWithAttachments,
  ),
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit) || 1,
};
}

async hideComplaint(
  id: number,
  body: any,
  user: any,
) {
  const complaint =
    await this.complaintRepository.findOne({
      where: { id },
    });

  if (!complaint) {
    throw new NotFoundException(
      'Complaint not found',
    );
  }

  complaint.isHidden = true;

  const savedComplaint =
    await this.complaintRepository.save(
      complaint,
    );

  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode:
        savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType:
        CustomerComplaintActivityType.STATUS_CHANGED,
      activityTitle: 'Complaint Hidden',
      activityDescription:
        String(
          body?.reason ||
            body?.hiddenReason ||
            'Complaint hidden by admin',
        ).trim(),
      oldValue: 'VISIBLE',
      newValue: 'HIDDEN',
    },
    user,
  );

  return {
    message: 'Complaint hidden successfully',
    complaint: savedComplaint,
  };
}

async restoreComplaint(
  id: number,
  body: any,
  user: any,
) {
  const complaint =
    await this.complaintRepository.findOne({
      where: { id },
    });

  if (!complaint) {
    throw new NotFoundException(
      'Complaint not found',
    );
  }

  complaint.isHidden = false;

  const savedComplaint =
    await this.complaintRepository.save(
      complaint,
    );

  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode:
        savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType:
        CustomerComplaintActivityType.STATUS_CHANGED,
      activityTitle: 'Complaint Restored',
      activityDescription:
        String(
          body?.reason ||
            body?.restoreReason ||
            'Complaint restored by admin',
        ).trim(),
      oldValue: 'HIDDEN',
      newValue: 'VISIBLE',
    },
    user,
  );

  return {
    message:
      'Complaint restored successfully',
    complaint: savedComplaint,
  };
}

async listPortalPoliciesForCustomer() {
  return this.portalPolicyRepository.find({
    where: {
      portalType: PortalPolicyType.CUSTOMER,
      visibleToCustomer: true,
      isActive: true,
      isHidden: false,
    } as any,
    order: {
      sortOrder: 'ASC',
      createdAt: 'DESC',
    } as any,
  });
}

async listAfterSalesServices(query: any) {
  const qb = this.afterSalesServiceRepository
    .createQueryBuilder('service')
    .orderBy('service.sortOrder', 'ASC')
    .addOrderBy('service.createdAt', 'DESC');

  if (query?.showHidden === 'true') {
    qb.where('1 = 1');
  } else {
    qb.where('service.isHidden = false');
  }

  if (query?.customerVisible === 'true') {
    qb.andWhere('service.isActive = true');
    qb.andWhere('service.isHidden = false');
  }

  return qb.getMany();
}

async saveAfterSalesService(body: any, user: any) {
  const serviceName = String(body?.serviceName || '').trim();

  if (!serviceName) {
    throw new BadRequestException('Service name is required');
  }

  const service = body?.id
    ? await this.afterSalesServiceRepository.findOne({
        where: { id: Number(body.id) },
      })
    : this.afterSalesServiceRepository.create();

  if (!service) {
    throw new NotFoundException('Service not found');
  }

  service.serviceName = serviceName;
  service.category = String(body?.category || '').trim();
  service.price = Number(body?.price || 0);
  service.isPaidService = body?.isPaidService !== false;
  service.description = String(body?.description || '').trim();
  service.estimatedVisitTime = String(body?.estimatedVisitTime || '').trim();
  service.isActive = body?.isActive !== false;
  service.sortOrder = Number(body?.sortOrder || 0);

  return this.afterSalesServiceRepository.save(service);
}

async hideAfterSalesService(id: number, body: any, user: any) {
  const service = await this.afterSalesServiceRepository.findOne({
    where: { id },
  });

  if (!service) {
    throw new NotFoundException('Service not found');
  }

  service.isHidden = true;
  service.hiddenReason = String(body?.reason || body?.hiddenReason || '').trim();
  service.hiddenBy = user?.id || user?.userId || null;
  service.hiddenByName = user?.name || user?.email || '';
  service.hiddenAt = new Date();

  return this.afterSalesServiceRepository.save(service);
}

async restoreAfterSalesService(id: number) {
  const service = await this.afterSalesServiceRepository.findOne({
    where: { id },
  });

  if (!service) {
    throw new NotFoundException('Service not found');
  }

  service.isHidden = false;
  service.hiddenReason = '';
  service.hiddenBy = undefined as any;
  service.hiddenByName = '';
  service.hiddenAt = undefined as any;

  return this.afterSalesServiceRepository.save(service);
}

async listAfterSalesRequests(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(Number(query?.limit || 20), 100);
  const skip = (page - 1) * limit;

  const qb = this.afterSalesRequestRepository
  .createQueryBuilder('request')
  .leftJoin(
    Project,
    'project',
    'project.id = request.projectId',
  )
  .addSelect('project.address', 'projectAddress')
.addSelect('project.gpsAddress', 'projectGpsAddress')
.addSelect('project.gpsLatitude', 'projectGpsLatitude')
.addSelect('project.gpsLongitude', 'projectGpsLongitude')
  .where('request.isHidden = false')
  .orderBy('request.createdAt', 'DESC');

  if (query?.customerId) {
    qb.andWhere('request.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.projectId) {
    qb.andWhere('request.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.serviceId) {
    qb.andWhere('request.serviceId = :serviceId', {
      serviceId: Number(query.serviceId),
    });
  }

  if (query?.status) {
    qb.andWhere('request.status = :status', {
      status: query.status,
    });
  }

  if (query?.customerSearch) {
    const search = `%${String(query.customerSearch).toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(request.customerName) LIKE :search
      OR LOWER(request.customerCode) LIKE :search
      OR LOWER(request.customerPhone) LIKE :search
      `,
      { search },
    );
  }

  qb.skip(skip).take(limit);

  const rawAndEntities = await qb.getRawAndEntities();

const data = rawAndEntities.entities.map(
  (item: any, index: number) => {
    const raw = rawAndEntities.raw[index] || {};

    return {
      ...item,

      projectAddress:
        raw.projectAddress || '',

      projectGpsAddress:
        raw.projectGpsAddress || '',

      projectGpsLatitude:
        raw.projectGpsLatitude ?? null,

      projectGpsLongitude:
        raw.projectGpsLongitude ?? null,
    };
  },
);

const total = await qb.getCount();

const requestIds = data.map((item) => item.id);

const ratings = requestIds.length
  ? await this.afterSalesRequestRatingRepository
      .createQueryBuilder('rating')
      .where('rating.requestId IN (:...requestIds)', {
        requestIds,
      })
      .getMany()
  : [];

  const customerAttachments =
  requestIds.length
    ? await this
        .afterSalesRequestProofRepository
        .createQueryBuilder('proof')
        .where(
          'proof.requestId IN (:...requestIds)',
          {
            requestIds,
          },
        )
        .andWhere(
          'proof.proofType IN (:...customerProofTypes)',
          {
            customerProofTypes: [
              CustomerAfterSalesProofType
                .CUSTOMER_PHOTO,

              CustomerAfterSalesProofType
                .CUSTOMER_AUDIO,
            ],
          },
        )
        .orderBy(
          'proof.createdAt',
          'DESC',
        )
        .getMany()
    : [];

const dataWithRatings =
  data.map((request) => ({
    ...request,

    rating:
      ratings.find(
        (rating) =>
          rating.requestId ===
          request.id,
      ) || null,

    customerAttachments:
      customerAttachments.filter(
        (attachment) =>
          attachment.requestId ===
          request.id,
      ),
  }));

return {
  data: dataWithRatings,
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit) || 1,
};
}

private async addAfterSalesRequestActivity(
  requestId: number,
  activityType: string,
  activityTitle: string,
  activityDescription?: string,
  user?: any,
) {
  await this.afterSalesRequestActivityRepository.save({
    requestId,
    activityType,
    activityTitle,
    activityDescription: activityDescription || '',
    performedBy: user?.id || user?.userId || null,
    performedByName: user?.name || user?.email || 'System',
  });
}

async prepareAfterSalesRequestFromCustomer(
  customerId: number,
  body: any,
) {
  const serviceId = Number(
    body?.serviceId || 0,
  );

  if (!serviceId) {
    throw new BadRequestException(
      'Service is required',
    );
  }

  const service =
    await this.afterSalesServiceRepository.findOne({
      where: {
        id: serviceId,
        isHidden: false,
        isActive: true,
      } as any,
    });

  if (!service) {
    throw new NotFoundException(
      'Service not available',
    );
  }

  const servicePrice =
    Number(service.price || 0);

  /*
   * Free service:
   * preserve the existing workflow exactly.
   * The actual After-Sales request is created
   * immediately.
   */
  if (
    !service.isPaidService ||
    servicePrice <= 0
  ) {
    const request =
      await this.createAfterSalesRequestFromCustomer(
        customerId,
        body,
      );

    return {
      requiresPayment: false,
      request,
    };
  }

  /*
   * Paid service:
   * create only the private checkout.
   * No CustomerAfterSalesRequest exists yet.
   */
  const checkout =
    await this.createAfterSalesCheckoutFromCustomer(
      customerId,
      body,
    );

  return {
    requiresPayment: true,
    checkout,
  };
}

async createAfterSalesCheckoutFromCustomer(
  customerId: number,
  body: any,
) {
  const serviceId = Number(
    body?.serviceId || 0,
  );

  if (!serviceId) {
    throw new BadRequestException(
      'Service is required',
    );
  }

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: customerId,
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  const service =
    await this.afterSalesServiceRepository.findOne({
      where: {
        id: serviceId,
        isHidden: false,
        isActive: true,
      } as any,
    });

  if (!service) {
    throw new NotFoundException(
      'Service not available',
    );
  }

  const servicePrice =
    Number(service.price || 0);

  if (
    !service.isPaidService ||
    !Number.isFinite(servicePrice) ||
    servicePrice <= 0
  ) {
    throw new BadRequestException(
      'This service does not require online payment',
    );
  }

  const projects =
    await this.projectRepository.find({
      where: {
        customerId,
        isHidden: false,
      } as any,
      order: {
        createdAt: 'DESC',
      },
    });

  let selectedProject: any = null;

  if (body?.projectId) {
    selectedProject =
      projects.find(
        (project: any) =>
          Number(project.id) ===
          Number(body.projectId),
      ) || null;

    if (!selectedProject) {
      throw new BadRequestException(
        'Selected project does not belong to this customer',
      );
    }
  } else {
    selectedProject =
      projects[0] || null;
  }

  const attachments =
    Array.isArray(body?.attachments)
      ? body.attachments
      : [];

  const checkout =
  new CustomerAfterSalesCheckout();

checkout.customerId =
  Number(customer.id);

checkout.customerName =
  customer.customerName || '';

checkout.customerPhone =
  customer.mobile ||
  customer.alternateMobile ||
  '';

checkout.customerCode =
  customer.customerCode || '';

checkout.projectId =
  selectedProject?.id || null;

checkout.projectName =
  (selectedProject as any)
    ?.projectName ||
  selectedProject?.customerName ||
  '';

checkout.projectAddress =
  selectedProject?.address || '';

checkout.branchName =
  selectedProject?.branchName ||
  customer.branchName ||
  '';

  checkout.projectOwnerId =
  selectedProject?.projectOwnerId ||
  null;

checkout.projectOwnerName =
  selectedProject?.projectOwnerName ||
  '';

checkout.serviceId =
  Number(service.id);

checkout.serviceName =
  service.serviceName;

checkout.serviceCategory =
  service.category || '';

checkout.servicePrice =
  servicePrice;

checkout.preferredDate =
  body?.preferredDate
    ? new Date(
        body.preferredDate,
      )
    : null;

checkout.customerRemarks =
  String(
    body?.customerRemarks || '',
  ).trim();

checkout.customerAttachments =
  attachments;

checkout.status =
  CustomerAfterSalesCheckoutStatus.PENDING;

checkout.createdRequestId =
  null;

checkout.gatewayOrderId =
  null;

checkout.paidAt =
  null;

checkout.completedAt =
  null;

  const savedCheckout =
    await this.afterSalesCheckoutRepository.save(
      checkout,
    );

  return {
    checkoutId:
      Number(savedCheckout.id),

    serviceId:
      Number(savedCheckout.serviceId),

    serviceName:
      savedCheckout.serviceName,

    payableAmount:
      Number(
        savedCheckout.servicePrice,
      ),

    status:
      savedCheckout.status,
  };
}


async createAfterSalesRequestFromCustomer(customerId: number, body: any) {
  const serviceId = Number(body?.serviceId || 0);

  if (!serviceId) {
    throw new BadRequestException('Service is required');
  }

  const customer = await this.customerRepository.findOne({
    where: {
      id: customerId,
      isHidden: false,
    } as any,
  });

  if (!customer) {
    throw new NotFoundException('Customer not found');
  }

  const service = await this.afterSalesServiceRepository.findOne({
    where: {
      id: serviceId,
      isHidden: false,
      isActive: true,
    } as any,
  });

  if (!service) {
    throw new NotFoundException('Service not available');
  }

  const attachments =
  Array.isArray(body?.attachments)
    ? body.attachments
    : [];

const customerPhotos =
  attachments.filter(
    (attachment: any) =>
      String(
        attachment?.mimeType || '',
      ).startsWith('image/') ||
      String(
        attachment?.attachmentType || '',
      ) === 'IMAGE',
  );

if (
  !service.isPaidService &&
  customerPhotos.length === 0
) {
  throw new BadRequestException(
    'At least one photo is required for a free service request',
  );
}

  const projects = await this.projectRepository.find({
    where: {
      customerId,
      isHidden: false,
    } as any,
    order: {
      createdAt: 'DESC',
    },
  });

  const selectedProject =
    body?.projectId
      ? projects.find(
          (project: any) =>
            Number(project.id) === Number(body.projectId),
        )
      : projects[0];

  const request: any = new CustomerAfterSalesRequest();

request.customerId = customer.id;
request.customerCode = customer.customerCode;
request.customerName = customer.customerName;
request.customerPhone = customer.mobile || customer.alternateMobile || '';

request.projectId = selectedProject?.id || null;
request.projectName =
  (selectedProject as any)?.projectName ||
  selectedProject?.customerName ||
  '';
request.branchName = selectedProject?.branchName || customer.branchName || '';
request.projectOwnerId = selectedProject?.projectOwnerId || null;
request.projectOwnerName = selectedProject?.projectOwnerName || '';

request.serviceId = service.id;
request.serviceName = service.serviceName;
request.serviceCategory = service.category;
request.servicePrice = Number(service.price || 0);
request.isPaidService = service.isPaidService;

request.paymentStatus =
  service.isPaidService &&
  Number(service.price || 0) > 0
    ? CustomerAfterSalesPaymentStatus.PENDING
    : CustomerAfterSalesPaymentStatus.NOT_REQUIRED;

request.preferredDate = body?.preferredDate
  ? new Date(body.preferredDate)
  : null;

request.customerRemarks = String(body?.customerRemarks || '').trim();
request.status = CustomerAfterSalesRequestStatus.NEW;

  const savedRequest =
  await this.afterSalesRequestRepository.save(request);

  for (const attachment of attachments) {
  if (!attachment?.fileUrl) {
    continue;
  }

  const mimeType =
    String(
      attachment.mimeType || '',
    );

  const isImage =
    mimeType.startsWith('image/') ||
    attachment.attachmentType ===
      'IMAGE';

  const isAudio =
    mimeType.startsWith('audio/') ||
    mimeType === 'video/webm' ||
    attachment.attachmentType ===
      'AUDIO';

  if (!isImage && !isAudio) {
    continue;
  }

  await this
    .afterSalesRequestProofRepository
    .save(
      this
        .afterSalesRequestProofRepository
        .create({
          requestId:
            savedRequest.id,

          proofType:
            isImage
              ? CustomerAfterSalesProofType
                  .CUSTOMER_PHOTO
              : CustomerAfterSalesProofType
                  .CUSTOMER_AUDIO,

          fileUrl:
            String(
              attachment.fileUrl,
            ),

          fileName:
            String(
              attachment.fileName ||
                '',
            ),

          mimeType,

          remarks: '',

          uploadedBy:
            customer.id,

          uploadedByName:
            customer.customerName ||
            customer.customerCode ||
            'Customer',
        }),
    );
}

await this.addAfterSalesRequestActivity(
  savedRequest.id,
  'REQUEST_CREATED',
  'Service Request Created',
  `Customer requested "${savedRequest.serviceName}".`,
);

if (attachments.length > 0) {
  await this
    .addAfterSalesRequestActivity(
      savedRequest.id,
      'CUSTOMER_ATTACHMENTS_UPLOADED',
      'Customer Attachments Uploaded',
      `${attachments.length} attachment(s) uploaded by customer.`,
    );
}

await this.notifyAfterSalesCustomer(
  savedRequest,
  'Service Request Submitted',
  `Your request for ${savedRequest.serviceName} has been submitted.`,
);

// WhatsApp automation: After-Sales request submitted.
// WhatsApp failure must not interrupt request creation.
try {
  await this.whatsappService.executeAutomation({
    automationKey: 'CUSTOMER_AFTER_SALES_REQUEST',

    recipientPhone: savedRequest.customerPhone || '',
    recipientName: savedRequest.customerName || '',

    referenceType: 'AFTER_SALES_REQUEST',
    referenceId: savedRequest.id,

    occurrenceKey: 'REQUEST_CREATED',

    components: [
      {
        type: 'body',
        parameters: [
          {
            type: 'text',
            text: savedRequest.customerName || 'Customer',
          },
          {
            type: 'text',
            text: String(savedRequest.id),
          },
          {
            type: 'text',
            text: savedRequest.serviceName || 'Service',
          },
        ],
      },
    ],
  });
} catch (error) {
  console.error(
    'After-Sales WhatsApp request notification failed:',
    savedRequest.id,
    error,
  );
}

return savedRequest;
}


async updateAfterSalesRequest(id: number, body: any, user: any) {
  const request = await this.afterSalesRequestRepository.findOne({
    where: { id },
  });

  if (!request) {
    throw new NotFoundException('After-sales request not found');
  }

  const oldStatus = request.status;
  const oldAssignedTo = request.assignedTo;
  const oldAssignedToName = request.assignedToName || '';
  const oldVisitDate = request.scheduledVisitAt
    ? new Date(request.scheduledVisitAt).toISOString().slice(0, 10)
    : '';
  const oldVisitTime = request.scheduledVisitTime || '';

  if (body?.status) {
    request.status = body.status;
  }

  if (body?.assignedTo !== undefined && body.assignedTo !== '') {
    request.assignedTo = Number(body.assignedTo);
  }

  if (body?.assignedToName !== undefined) {
    request.assignedToName =
      String(body.assignedToName || '').trim() ||
      request.assignedToName;
  }

  if (body?.assignedToRole) {
    request.assignedToRole = String(body.assignedToRole).trim();
  }

  request.adminRemarks =
    String(body?.adminRemarks || '').trim() || request.adminRemarks;

  request.completionRemarks =
    String(body?.completionRemarks || '').trim() ||
    request.completionRemarks;

  if (
    request.status === CustomerAfterSalesRequestStatus.COMPLETED &&
    oldStatus !== CustomerAfterSalesRequestStatus.COMPLETED
  ) {
    request.completedAt = new Date();
    request.completedBy = user?.id || user?.userId || null;
    request.completedByName = user?.name || user?.email || '';
  }

  if (body?.scheduledVisitDate) {
    request.scheduledVisitAt = new Date(body.scheduledVisitDate);
  }

  if (body?.scheduledVisitTime !== undefined) {
    request.scheduledVisitTime =
      String(body.scheduledVisitTime || '').trim();
  }

  const newVisitDate = request.scheduledVisitAt
    ? new Date(request.scheduledVisitAt).toISOString().slice(0, 10)
    : '';
  const newVisitTime = request.scheduledVisitTime || '';

  // Customer-friendly Indian date and time for WhatsApp.
const whatsappVisitDate = newVisitDate
  ? `${newVisitDate.slice(8, 10)}/${newVisitDate.slice(5, 7)}/${newVisitDate.slice(0, 4)}`
  : 'तारीख तय नहीं';

const whatsappVisitTime = (() => {
  const match = /^(\d{1,2}):(\d{2})$/.exec(newVisitTime.trim());

  if (!match) {
    return newVisitTime || 'समय तय नहीं';
  }

  const hours = Number(match[1]);
  const minutes = Number(match[2]);

  if (hours > 23 || minutes > 59) {
    return newVisitTime;
  }

  const period = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;

  return `${String(displayHours).padStart(2, '0')}:${match[2]} ${period}`;
})();

  // Customer-friendly Hindi labels for WhatsApp notifications.
// Database status values remain unchanged.
const afterSalesStatusHindi: Record<string, string> = {
  NEW: 'नया अनुरोध',
  APPROVED: 'अनुरोध स्वीकृत',
  ASSIGNED: 'तकनीशियन नियुक्त',
  IN_PROGRESS: 'सर्विस का कार्य जारी है',
  COMPLETED: 'सर्विस पूरी हो गई',
  REJECTED: 'अनुरोध अस्वीकृत',
  CANCELLED: 'अनुरोध रद्द',
};

  const statusChanged = oldStatus !== request.status;

  const assignmentChanged =
    oldAssignedTo !== request.assignedTo ||
    oldAssignedToName !== (request.assignedToName || '');

  const visitChanged =
    oldVisitDate !== newVisitDate ||
    oldVisitTime !== newVisitTime;

  // Persist changes before creating activities or notifications.
  const savedRequest =
    await this.afterSalesRequestRepository.save(request);

    // Unique identifier for this successful update.
// Allows genuine repeated events to generate new WhatsApp messages.
const updateOccurrenceId = `${Date.now()}-${Math.random()
  .toString(36)
  .slice(2, 10)}`;

  const sendAfterSalesWhatsapp = async (
    automationKey: string,
    occurrenceKey: string,
    parameters: string[],
  ) => {
    try {
      await this.whatsappService.executeAutomation({
        automationKey,
        recipientPhone: savedRequest.customerPhone || '',
        recipientName: savedRequest.customerName || '',
        referenceType: 'AFTER_SALES_REQUEST',
        referenceId: savedRequest.id,
        occurrenceKey,
        components: [
          {
            type: 'body',
            parameters: parameters.map((value) => ({
              type: 'text',
              text: value || '-',
            })),
          },
        ],
      });
    } catch (error) {
      console.error(
        'After-Sales WhatsApp automation failed:',
        automationKey,
        savedRequest.id,
        error,
      );
    }
  };

  if (statusChanged) {
    await this.addAfterSalesRequestActivity(
      savedRequest.id,
      'STATUS_CHANGED',
      `Status changed to ${savedRequest.status}`,
      body?.adminRemarks || '',
      user,
    );

    await this.notifyAfterSalesCustomer(
      savedRequest,
      'Service Request Updated',
      `Your ${savedRequest.serviceName} request is now ${savedRequest.status}.`,
    );

    await sendAfterSalesWhatsapp(
  'CUSTOMER_AFTER_SALES_STATUS',
  `STATUS:${updateOccurrenceId}`,
  [
    savedRequest.customerName || 'Customer',
    String(savedRequest.id),
    savedRequest.serviceName || 'Service',
    afterSalesStatusHindi[savedRequest.status] ||
      String(savedRequest.status),
  ],
);
  }


// Retrieve the assigned technician's contact details
// from the existing Staff Directory.
let technicianContactName =
  savedRequest.assignedToName || '';

let technicianContactPhone = '';

if (assignmentChanged && savedRequest.assignedTo) {
  const technicianStaff =
  await this.staffMemberRepository.findOne({
    where: {
      linkedUserId: savedRequest.assignedTo,
      isActive: true,
      isHidden: false,
    },
  });

  if (technicianStaff) {
    technicianContactName = String(
      technicianStaff.publicDisplayName ||
      technicianStaff.fullName ||
      savedRequest.assignedToName ||
      '',
    ).trim();

    // Priority: Public phone → Mobile → Alternate mobile
    technicianContactPhone = String(
      technicianStaff.publicPhone ||
      technicianStaff.mobile ||
      technicianStaff.alternateMobile ||
      '',
    ).trim();
  }
}


  if (assignmentChanged && savedRequest.assignedToName) {
    await this.addAfterSalesRequestActivity(
      savedRequest.id,
      'ASSIGNED',
      `Assigned to ${savedRequest.assignedToName}`,
      '',
      user,
    );

    await this.notifyAfterSalesCustomer(
      savedRequest,
      'Technician Assigned',
      `${savedRequest.assignedToName} has been assigned for your ${savedRequest.serviceName} request.`,
    );

    await sendAfterSalesWhatsapp(
  'CUSTOMER_AFTER_SALES_ASSIGNMENT',
  `ASSIGNED:${updateOccurrenceId}`,
  [
    savedRequest.customerName || 'Customer',
    String(savedRequest.id),
    savedRequest.serviceName || 'Service',
    technicianContactName,
    technicianContactPhone || 'उपलब्ध नहीं',
  ],
);
  }

  if (visitChanged && (newVisitDate || newVisitTime)) {
    const visitDescription =
      `${newVisitDate} ${newVisitTime}`.trim();

    await this.addAfterSalesRequestActivity(
      savedRequest.id,
      'VISIT_SCHEDULED',
      'Visit Scheduled',
      visitDescription,
      user,
    );

    await this.notifyAfterSalesCustomer(
      savedRequest,
      'Visit Scheduled',
      `Visit scheduled for ${savedRequest.serviceName}: ${visitDescription}`,
    );

    await sendAfterSalesWhatsapp(
  'CUSTOMER_AFTER_SALES_VISIT',
  `VISIT:${updateOccurrenceId}`,
  [
    savedRequest.customerName || 'Customer',
    String(savedRequest.id),
    savedRequest.serviceName || 'Service',
    whatsappVisitDate,
    whatsappVisitTime,
  ],
);
  }

  return savedRequest;
}


async getAfterSalesRequestActivities(requestId: number) {
  return this.afterSalesRequestActivityRepository.find({
    where: { requestId },
    order: { createdAt: 'DESC' },
  });
}

async listAfterSalesRequestProofs(requestId: number) {
  return this.afterSalesRequestProofRepository.find({
    where: { requestId },
    order: { createdAt: 'DESC' },
  });
}

async addAfterSalesRequestProof(
  requestId: number,
  body: any,
  user: any,
) {
  const request = await this.afterSalesRequestRepository.findOne({
    where: { id: requestId },
  });

  if (!request) {
    throw new NotFoundException('After-sales request not found');
  }

  if (!body?.fileUrl) {
    throw new BadRequestException('File URL is required');
  }

  const proof = this.afterSalesRequestProofRepository.create({
    requestId,
    proofType:
      body?.proofType || CustomerAfterSalesProofType.OTHER,
    fileUrl: String(body.fileUrl || ''),
    fileName: String(body.fileName || ''),
    mimeType: String(body.mimeType || ''),
    remarks: String(body.remarks || ''),
    uploadedBy: user?.id || user?.userId || null,
    uploadedByName: user?.name || user?.email || '',
  });

  const savedProof =
    await this.afterSalesRequestProofRepository.save(proof);

  await this.addAfterSalesRequestActivity(
    requestId,
    'PROOF_UPLOADED',
    `Proof uploaded: ${savedProof.proofType}`,
    savedProof.remarks || savedProof.fileName || '',
    user,
  );

  return savedProof;
}

async submitAfterSalesRequestRating(
  customerId: number,
  requestId: number,
  body: any,
) {
  const request = await this.afterSalesRequestRepository.findOne({
    where: {
      id: requestId,
      customerId,
    } as any,
  });

  if (!request) {
    throw new NotFoundException('Service request not found');
  }

  if (request.status !== CustomerAfterSalesRequestStatus.COMPLETED) {
    throw new BadRequestException('Rating allowed only after completion');
  }

  const existing = await this.afterSalesRequestRatingRepository.findOne({
    where: {
      requestId,
      customerId,
    } as any,
  });

  if (existing) {
    throw new BadRequestException('Rating already submitted');
  }

  const rating = Number(body?.rating || 0);

  if (rating < 1 || rating > 5) {
    throw new BadRequestException('Rating must be between 1 and 5');
  }

  const saved = await this.afterSalesRequestRatingRepository.save({
    requestId,
    customerId,
    rating,
    feedback: String(body?.feedback || '').trim(),
    wouldRecommend: body?.wouldRecommend !== false,
  });

  await this.addAfterSalesRequestActivity(
    requestId,
    'RATING_SUBMITTED',
    `Customer submitted ${rating} star rating`,
    saved.feedback || '',
  );

  return saved;
}

private async notifyAfterSalesCustomer(
  request: any,
  title: string,
  message: string,
) {
  return this.createCustomerNotification({
    customerId: request.customerId,
    customerCode: request.customerCode,
    projectId: request.projectId,
    notificationType: 'AFTER_SALES_SERVICE',
    title,
    message,
    relatedEntityType: 'AFTER_SALES_REQUEST',
    relatedEntityId: request.id,
  });
}

  async updateComplaint(id: number, body: any, user: any) {
    const {
      savedComplaint,
      feedbackId,
      oldStatus,
      oldAssignedToName,
      oldServiceDate,
      oldStaffRemarks,
      oldResolutionNote,
    } = await this.complaintRepository.manager.transaction(
      async (manager) => {
        const repository = manager.getRepository(CustomerComplaint);

        const complaint = await repository.findOne({
          lock: { mode: 'pessimistic_write' },
      where: { id },
    });

    if (!complaint) {
      throw new NotFoundException('Complaint not found');
    }

    const oldStatus = complaint.status;
const oldAssignedToName = complaint.assignedToName;
const oldServiceDate = complaint.serviceDate;
const oldStaffRemarks = complaint.staffRemarks;
const oldResolutionNote = complaint.resolutionNote;

    complaint.status = body.status || complaint.status;
    complaint.assignedTo = body.assignedTo ? Number(body.assignedTo) : complaint.assignedTo;
    complaint.assignedToName = body.assignedToName || complaint.assignedToName;
    complaint.serviceDate = body.serviceDate ? new Date(body.serviceDate) : complaint.serviceDate;
    complaint.staffRemarks = body.staffRemarks || complaint.staffRemarks;
    complaint.resolutionNote = body.resolutionNote || complaint.resolutionNote;

    if (body.status === 'CLOSED') {
      complaint.closedAt = new Date();
      complaint.closedBy = user?.id || null;
      complaint.closedByName = user?.name || user?.email || '';
    }

    const savedComplaint = await repository.save(complaint);

    let feedbackId: number | null = null;

    if (
      oldStatus !== 'RESOLVED' &&
      savedComplaint.status === 'RESOLVED' &&
      !savedComplaint.isHidden
    ) {
      feedbackId =
        await this.complaintFeedbackService.createResolutionFeedback(
          manager,
          {
            complaintType: ComplaintFeedbackType.CUSTOMER,
            complaintId: savedComplaint.id,
            recipientId: savedComplaint.customerId,
            recipientName: savedComplaint.customerName,
            recipientPhone: savedComplaint.customerPhone,
            resolvedBy: user?.id || user?.userId || user?.sub || null,
            resolvedByName: user?.name || user?.email || null,
            resolvedAt: new Date(),
          },
        );
    }

    return {
      savedComplaint,
      feedbackId,
      oldStatus,
      oldAssignedToName,
      oldServiceDate,
      oldStaffRemarks,
      oldResolutionNote,
    };
      },
    );

    await this.complaintFeedbackService.dispatchResolutionFeedback(
      feedbackId,
    );

    if (oldStatus !== savedComplaint.status) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType:
        savedComplaint.status === 'CLOSED'
          ? CustomerComplaintActivityType.CLOSED
          : savedComplaint.status === 'REJECTED'
            ? CustomerComplaintActivityType.REJECTED
            : CustomerComplaintActivityType.STATUS_CHANGED,
      activityTitle: 'Status Updated',
      activityDescription: `Complaint status changed from ${oldStatus} to ${savedComplaint.status}.`,
      oldValue: oldStatus,
      newValue: savedComplaint.status,
    },
    user,
  );
}

if (oldAssignedToName !== savedComplaint.assignedToName) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType: CustomerComplaintActivityType.ASSIGNED,
      activityTitle: 'Complaint Assigned',
      activityDescription: `Assigned to ${savedComplaint.assignedToName || '-'}.`,
      oldValue: oldAssignedToName || '',
      newValue: savedComplaint.assignedToName || '',
    },
    user,
  );
}

if (
  String(oldServiceDate || '') !==
  String(savedComplaint.serviceDate || '')
) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType: CustomerComplaintActivityType.SERVICE_SCHEDULED,
      activityTitle: 'Service Scheduled',
      activityDescription: savedComplaint.serviceDate
        ? `Service scheduled for ${savedComplaint.serviceDate}.`
        : 'Service date updated.',
      oldValue: oldServiceDate ? String(oldServiceDate) : '',
      newValue: savedComplaint.serviceDate
        ? String(savedComplaint.serviceDate)
        : '',
    },
    user,
  );
}

if (oldStaffRemarks !== savedComplaint.staffRemarks) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType: CustomerComplaintActivityType.STAFF_REMARK_ADDED,
      activityTitle: 'Staff Remark Added',
      activityDescription: savedComplaint.staffRemarks || '',
      oldValue: oldStaffRemarks || '',
      newValue: savedComplaint.staffRemarks || '',
    },
    user,
  );
}

if (oldResolutionNote !== savedComplaint.resolutionNote) {
  await this.addComplaintActivity(
    {
      complaintId: savedComplaint.id,
      customerId: savedComplaint.customerId,
      customerCode: savedComplaint.customerCode,
      projectId: savedComplaint.projectId,
      activityType: CustomerComplaintActivityType.RESOLUTION_ADDED,
      activityTitle: 'Resolution Added',
      activityDescription: savedComplaint.resolutionNote || '',
      oldValue: oldResolutionNote || '',
      newValue: savedComplaint.resolutionNote || '',
    },
    user,
  );
}

await this.createCustomerNotification({
  customerId: savedComplaint.customerId,
  customerCode: savedComplaint.customerCode,
  projectId: savedComplaint.projectId,
  notificationType: 'COMPLAINT_UPDATE',
  title: 'Complaint Updated',
  message: `Your complaint #${savedComplaint.id} status is now ${savedComplaint.status}.`,
  relatedEntityType: 'CUSTOMER_COMPLAINT',
  relatedEntityId: savedComplaint.id,
});

return savedComplaint;
  }

  async getComplaintActivities(complaintId: number) {
  return this.complaintActivityRepository.find({
    where: { complaintId },
    order: { createdAt: 'ASC' },
  });
}

  async createReferral(
    body: any,
    options: {
      fromCustomerPortal?: boolean;
      actor?: any;
    } = {},
  ) {
    const customerId = Number(body?.customerId);

    if (
      !Number.isSafeInteger(customerId) ||
      customerId <= 0 ||
      customerId > 2147483647
    ) {
      throw new BadRequestException(
        'Valid customer is required',
      );
    }

    const referredName = String(
      body?.referredName || '',
    ).trim();

    const rawPhone = String(
      body?.referredPhone || '',
    ).trim();

    const digits = rawPhone.replace(/\D/g, '');

    const validPhoneFormat =
      /^\+?[0-9\s()-]+$/.test(rawPhone) &&
      (
        digits.length === 10 ||
        (
          digits.length === 12 &&
          digits.startsWith('91')
        ) ||
        (
          digits.length === 11 &&
          digits.startsWith('0')
        )
      );

    if (!referredName) {
      throw new BadRequestException(
        'Referred customer name is required',
      );
    }

    if (!validPhoneFormat) {
      throw new BadRequestException(
        'Valid 10 digit referred customer phone is required',
      );
    }

    const referredPhone = digits.slice(-10);

    const referredCity = String(
      body?.referredCity || '',
    ).trim();

    const referredAddress = String(
      body?.referredAddress || '',
    ).trim();

    const remarks = String(
      body?.remarks || '',
    ).trim();

    return this.referralRepository.manager.transaction(
      async (manager) => {
        const customer = await manager
          .getRepository(Customer)
          .findOne({
            where: {
              id: customerId,
              isHidden: false,
            },
          });

        if (!customer) {
          throw new NotFoundException(
            'Customer not found',
          );
        }

        if (
          options.fromCustomerPortal &&
          !customer.isPortalEnabled
        ) {
          throw new UnauthorizedException(
            'Customer portal access is disabled',
          );
        }

        const customerPhone = String(
          customer.mobile || '',
        )
          .replace(/\D/g, '')
          .slice(-10);

        if (
          customerPhone &&
          customerPhone === referredPhone
        ) {
          throw new BadRequestException(
            'Customer cannot refer their own mobile number',
          );
        }

        // Follow the same lock order as other
        // CRM lead creation workflows.
        await manager.query(
          `SELECT pg_advisory_xact_lock(
            hashtext($1),
            hashtext($2)
          )`,
          ['CRM_LEAD_PHONE', referredPhone],
        );

        const existingReferral = await manager
          .getRepository(CustomerReferral)
          .createQueryBuilder('referral')
          .where(
            `RIGHT(
              REGEXP_REPLACE(
                COALESCE(referral."referredPhone", ''),
                '[^0-9]',
                '',
                'g'
              ),
              10
            ) = :phone`,
            { phone: referredPhone },
          )
          .getOne();

        if (existingReferral) {
          throw new BadRequestException(
            'A customer referral already exists for this number',
          );
        }

        const category = await manager
          .getRepository(LeadCategory)
          .findOne({
            where: {
              code: 'CUSTOMER_REFERENCE',
            },
          });

        if (
          !category ||
          !category.isActive ||
          !category.allowCrmWorkflow
        ) {
          throw new BadRequestException(
            'Customer Reference lead category is unavailable',
          );
        }

        const actorId = Number(
          options.actor?.id ||
          options.actor?.userId ||
          0,
        );

        const actorName = options.fromCustomerPortal
          ? 'Customer Referral'
          : String(
              options.actor?.name ||
              options.actor?.email ||
              'Customer Referral',
            );

        const lead =
          await this.leadService
            .createLeadWithDuplicateProtection(
              {
                name: referredName,
                phone: referredPhone,
                city: referredCity,
                address: referredAddress,

                source: 'CUSTOMER_REFERRAL',

                status: LeadStatus.NEW,
                potential: LeadPotential.LOW,
                potentialPercentage: 15,

                remarks:
                  `Customer referral from ${
                    customer.customerName
                  } (${customer.customerCode}).\n\n${remarks}`,

                createdBy:
                  !options.fromCustomerPortal &&
                  Number.isSafeInteger(actorId) &&
                  actorId > 0
                    ? actorId
                    : undefined,

                createdByName: actorName,
              },
              undefined,
              undefined,
              manager,
              {
                categoryId: category.id,
                entryMode: 'CRM',
                preserveExplicitAssignment: false,
              },
            );

        const referralRepository =
          manager.getRepository(CustomerReferral);

        const referral = referralRepository.create({
          customerId: customer.id,
          customerCode: customer.customerCode,
          referrerName: customer.customerName,
          referrerPhone: customer.mobile,

          referredName,
          referredPhone,
          referredCity,
          referredAddress,
          remarks,

          status: CustomerReferralStatus.LEAD_CREATED,

          linkedLeadId: lead.id,

          assignedTo: lead.assignedTo || undefined,
          assignedToName:
            lead.leadManagerName || undefined,
          assignedToRole:
            lead.leadManagerRole || undefined,
          assignedAt:
            lead.assignedTo ? new Date() : undefined,

          rewardAmount: 5000,
          rewardPaid: false,
          isHidden: false,
        });

        const savedReferral =
          await referralRepository.save(referral);

        const activityRepository =
          manager.getRepository(
            CustomerReferralActivity,
          );

        await activityRepository.save([
          {
            referralId: savedReferral.id,
            activityType: 'REFERRAL_CREATED',
            activityTitle: 'Referral Submitted',
            activityDescription:
              `Referral submitted for ${referredName}.`,
            performedBy:
              !options.fromCustomerPortal &&
              actorId > 0
                ? actorId
                : undefined,
            performedByName:
              options.fromCustomerPortal
                ? customer.customerName
                : actorName,
          },
          {
            referralId: savedReferral.id,
            activityType: 'LEAD_CREATED',
            activityTitle: 'Lead Created',
            activityDescription:
              `Lead #${lead.id} created automatically from customer referral.`,
            performedByName: 'System',
          },
        ]);

        if (lead.assignedTo) {
          await activityRepository.save({
            referralId: savedReferral.id,
            activityType: 'ASSIGNED',
            activityTitle: 'Referral Assigned',
            activityDescription:
              `Automatically assigned to ${
                lead.leadManagerName ||
                lead.assignedTo
              }.`,
            performedByName: 'System',
          });
        }

        return savedReferral;
      },
    );
  }

async assignReferral(
  id: number,
  body: any,
  user: any,
) {
  const referral = await this.referralRepository.findOne({
    where: { id },
  });

  if (!referral) {
    throw new NotFoundException('Referral not found');
  }

  // Referrals already converted into CRM leads
  // must be assigned through the Leads module.
  // Do not create or reactivate a Telecalling Contact.
  if (referral.linkedLeadId) {
    throw new BadRequestException(
      'This referral is already linked to a CRM lead. Manage its assignment from the Leads module.',
    );
  }

  if (!body?.assignedTo) {
    throw new BadRequestException(
      'Assigned user is required',
    );
  }

  referral.assignedTo = Number(body.assignedTo);
  referral.assignedToName = String(
    body.assignedToName || '',
  ).trim();
  referral.assignedToRole = String(
    body.assignedToRole || '',
  ).trim();
  referral.assignedAt = new Date();

  const savedReferral =
    await this.referralRepository.save(referral);

    const existingContact =
  await this.telecallingContactRepository.findOne({
    where: {
      sourceModule: 'CUSTOMER_REFERRAL',
      sourceReferralId: savedReferral.id,
    } as any,
  });

if (!existingContact) {
  const contact: any = new TelecallingContact();

  Object.assign(contact, {
    name: savedReferral.referredName,
    phone: savedReferral.referredPhone,
    city: savedReferral.referredCity || '',
    address: savedReferral.referredAddress || '',
    assignedTo: savedReferral.assignedTo,
    assignedToName: savedReferral.assignedToName,
    status: ContactStatus.NEW,
    stage: 'TELECALLING',
    hasCalled: false,
    convertedToLead: false,
    isInStorage: false,
    remarks: savedReferral.remarks || '',
    sourceModule: 'CUSTOMER_REFERRAL',
    sourceReferralId: savedReferral.id,
    referralCustomerCode: savedReferral.customerCode || '',
    referralReferrerName: savedReferral.referrerName || '',
    referralReferrerPhone: savedReferral.referrerPhone || '',
    referralRemarks: savedReferral.remarks || '',
  });

  await this.telecallingContactRepository.save(contact);
} else {
  existingContact.assignedTo = savedReferral.assignedTo;
  existingContact.assignedToName = savedReferral.assignedToName;
  existingContact.isInStorage = false;
  existingContact.stage = 'TELECALLING';

  await this.telecallingContactRepository.save(existingContact);
}

  await this.addReferralActivity(
    savedReferral.id,
    'ASSIGNED',
    'Referral Assigned',
    `Assigned to ${savedReferral.assignedToName}`,
    user,
  );

  await this.createCustomerNotification({
    customerId: savedReferral.customerId,
    customerCode: savedReferral.customerCode,
    notificationType: 'CUSTOMER_REFERRAL',
    title: 'Referral Assigned',
    message: `Your referral for ${savedReferral.referredName} has been assigned to our team.`,
    relatedEntityType: 'CUSTOMER_REFERRAL',
    relatedEntityId: savedReferral.id,
  });

  return savedReferral;
}

  async createWorkDateRequest(body: any) {
    const request = this.workDateRequestRepository.create({
      ...body,
      customerId: Number(body.customerId),
      projectId: Number(body.projectId),
      requestedWorkDate: new Date(body.requestedWorkDate),
      currentWorkDate: body.currentWorkDate ? new Date(body.currentWorkDate) : undefined,
    });

    return this.workDateRequestRepository.save(request);
  }

  async createPaymentReceipt(body: any) {
  const receiptUrl = String(
    body?.receiptUrl || '',
  ).trim();

  const receiptFileName = String(
    body?.receiptFileName || '',
  ).trim();

  if (!receiptUrl || !receiptFileName) {
    throw new BadRequestException(
      'Payment receipt document is required.',
    );
  }

  const receipt = new CustomerPaymentReceipt();

  Object.assign(receipt, {
  ...body,
  customerId: Number(body.customerId),
  projectId: Number(body.projectId),
  amount: Number(body.amount || 0),
  paymentDate: body.paymentDate ? new Date(body.paymentDate) : undefined,
});

const savedReceipt = await this.paymentReceiptRepository.save(receipt);

  await this.addPaymentReceiptActivity({
    receiptId: savedReceipt.id,
    customerId: savedReceipt.customerId,
    projectId: savedReceipt.projectId,
    activityType: CustomerPaymentReceiptActivityType.RECEIPT_UPLOADED,
    activityTitle: 'Payment Receipt Uploaded',
    activityDescription: `Receipt of ₹${Number(
      savedReceipt.amount || 0,
    ).toLocaleString('en-IN')} submitted for verification.`,
    newValue: savedReceipt.status || 'SUBMITTED',
    performedByName: savedReceipt.customerName || 'Customer',
    performedByRole: 'CUSTOMER',
  });

  return savedReceipt;
}

  async customerLogin(username: string, password: string) {
  const loginUsername = String(username || '').trim();
  const loginPassword = String(password || '').trim();

  if (!loginUsername || !loginPassword) {
    throw new UnauthorizedException('Username and password are required');
  }

  const customer = await this.customerRepository.findOne({
    where: [
      { portalUsername: loginUsername, isPortalEnabled: true, isHidden: false },
      { mobile: loginUsername, isPortalEnabled: true, isHidden: false },
      { electricityKNumber: loginUsername, isPortalEnabled: true, isHidden: false },
    ] as any,
  });

  if (!customer) {
    throw new UnauthorizedException('Customer portal access not found');
  }

  const expectedPassword =
    customer.portalPassword ||
    customer.mobile ||
    customer.electricityKNumber ||
    customer.customerCode;

  if (loginPassword !== expectedPassword) {
    throw new UnauthorizedException('Invalid customer password');
  }

  (customer as any).lastPortalLoginAt = new Date();
  await this.customerRepository.save(customer);

  const access_token = jwt.sign(
    {
      sub: customer.id,
      customerId: customer.id,
      customerCode: customer.customerCode,
      roleType: 'CUSTOMER_PORTAL',
      roles: ['CUSTOMER'],
    },
    'mysecretkey',
    { expiresIn: '7d' },
  );

  return {
    access_token,
    customer: {
      id: customer.id,
      customerCode: customer.customerCode,
      customerName: customer.customerName,
      mobile: customer.mobile,
      email: customer.email,
      electricityKNumber: customer.electricityKNumber,
    },
  };
}

async changeCustomerPortalPassword(customerId: number, body: any) {
  const currentPassword = String(body?.currentPassword || '').trim();
  const newPassword = String(body?.newPassword || '').trim();
  const confirmPassword = String(body?.confirmPassword || '').trim();

  if (!currentPassword || !newPassword || !confirmPassword) {
    throw new BadRequestException(
      'Current password, new password and confirm password are required',
    );
  }

  if (newPassword.length < 4) {
    throw new BadRequestException('New password must be at least 4 characters');
  }

  if (newPassword !== confirmPassword) {
    throw new BadRequestException('New password and confirm password do not match');
  }

  const customer = await this.customerRepository.findOne({
    where: {
      id: customerId,
      isPortalEnabled: true,
      isHidden: false,
    } as any,
  });

  if (!customer) {
    throw new NotFoundException('Customer portal access not found');
  }

  const expectedPassword =
    customer.portalPassword ||
    customer.mobile ||
    customer.electricityKNumber ||
    customer.customerCode;

  if (currentPassword !== expectedPassword) {
    throw new UnauthorizedException('Current password is incorrect');
  }

  customer.portalPassword = newPassword;

  await this.customerRepository.save(customer);

  return {
    success: true,
    message: 'Password changed successfully',
  };
}


async registerCustomerDeviceToken(
  customerId: number,
  body: {
    fcmToken?: string;
    platform?: string;
    deviceId?: string;
  },
) {
  const fcmToken = String(body?.fcmToken || '').trim();

  if (!fcmToken) {
    throw new BadRequestException('FCM token is required');
  }

  const platform = String(body?.platform || '')
    .trim()
    .toUpperCase();

  if (platform !== 'ANDROID' && platform !== 'IOS') {
    throw new BadRequestException(
      'Platform must be ANDROID or IOS',
    );
  }

  await this.portalDeviceTokenRepository.upsert(
    {
      portalType: PortalDeviceType.CUSTOMER,
      portalUserId: customerId,
      platform: platform as PortalDevicePlatform,
      fcmToken,
      deviceId: body?.deviceId
        ? String(body.deviceId)
        : null,
      isActive: true,
      lastRegisteredAt: new Date(),
    },
    ['fcmToken'],
  );

  return this.portalDeviceTokenRepository.findOneOrFail({
    where: { fcmToken },
  });
}


async sendCustomerTestPush(
  customerId: number,
) {
  const deviceToken =
    await this.portalDeviceTokenRepository.findOne({
      where: {
        portalType: PortalDeviceType.CUSTOMER,
        portalUserId: customerId,
        isActive: true,
      },
      order: {
        lastRegisteredAt: 'DESC',
      },
    });

  if (!deviceToken) {
    throw new NotFoundException(
      'No active push notification device found',
    );
  }

  const messageId =
    await this.pushNotificationService.sendToToken(
      deviceToken.fcmToken,
      'Aditya Solars',
      'Push notification test successful.',
    );

  return {
    success: true,
    message: 'Test push notification sent',
    messageId,
  };
}

async uploadComplaintAttachments(files: any[], user: any) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new BadRequestException('At least one complaint attachment is required');
  }

  const uploadedFiles: any[] = [];

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'video/webm',
  ];

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  for (const file of files) {
    if (!file) continue;

    const mimeType = String(file.mimetype || '');
    const isImage = mimeType.startsWith('image/');
    const isAudio =
      mimeType.startsWith('audio/') ||
      mimeType === 'video/webm';

    if (!allowedTypes.includes(mimeType)) {
      throw new BadRequestException(
        'Only JPG, PNG, WEBP photos and MP3, WAV, WEBM, OGG audio files are allowed',
      );
    }

    const maxImageSize = 5 * 1024 * 1024;
    const maxAudioSize = 15 * 1024 * 1024;

    if (isImage && file.size > maxImageSize) {
      throw new BadRequestException('Complaint photo must be less than 5 MB');
    }

    if (isAudio && file.size > maxAudioSize) {
      throw new BadRequestException('Complaint audio must be less than 15 MB');
    }

    const originalName = String(file.originalname || 'complaint-attachment');
    const extension = originalName.includes('.')
      ? originalName.split('.').pop()
      : mimeType.split('/')[1] || 'file';

    const safeExtension = String(extension || 'file').replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

    const folder = isImage
      ? 'customer-complaints'
      : 'customer-complaint-audio';

    const filePath = `${folder}/customer-${
      user?.id || 'unknown'
    }/${Date.now()}-${randomUUID()}.${safeExtension}`;

    const uploadResult = await supabase.storage
      .from(bucket)
      .upload(filePath, file.buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadResult.error) {
      throw new BadRequestException(uploadResult.error.message);
    }

    const publicUrlResult = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    uploadedFiles.push({
      fileUrl: publicUrlResult.data.publicUrl,
      fileName: originalName,
      fileSize: file.size,
      filePath,
      mimeType,
      attachmentType: isImage ? 'IMAGE' : 'AUDIO',
    });
  }

  return {
    message: `${uploadedFiles.length} complaint attachment(s) uploaded successfully`,
    attachments: uploadedFiles,
  };
}

async uploadAfterSalesAttachments(
  files: any[],
  user: any,
) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new BadRequestException(
      'At least one after-sales attachment is required',
    );
  }

  const uploadedFiles: any[] = [];

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/webm',
    'audio/ogg',
    'audio/mp4',
    'video/webm',
  ];

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET ||
    'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase = createClient(
    supabaseUrl,
    serviceKey,
  );

  for (const file of files) {
    if (!file) continue;

    const mimeType = String(file.mimetype || '');

    const isImage =
      mimeType.startsWith('image/');

    const isAudio =
      mimeType.startsWith('audio/') ||
      mimeType === 'video/webm';

    if (!allowedTypes.includes(mimeType)) {
      throw new BadRequestException(
        'Only JPG, PNG, WEBP photos and MP3, WAV, WEBM, OGG audio files are allowed',
      );
    }

    const maxImageSize =
      5 * 1024 * 1024;

    const maxAudioSize =
      15 * 1024 * 1024;

    if (
      isImage &&
      file.size > maxImageSize
    ) {
      throw new BadRequestException(
        'After-sales photo must be less than 5 MB',
      );
    }

    if (
      isAudio &&
      file.size > maxAudioSize
    ) {
      throw new BadRequestException(
        'After-sales audio must be less than 15 MB',
      );
    }

    const originalName = String(
      file.originalname ||
        'after-sales-attachment',
    );

    const extension =
      originalName.includes('.')
        ? originalName.split('.').pop()
        : mimeType.split('/')[1] || 'file';

    const safeExtension = String(
      extension || 'file',
    ).replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

    const folder = isImage
      ? 'customer-after-sales'
      : 'customer-after-sales-audio';

    const filePath =
      `${folder}/customer-${
        user?.id || 'unknown'
      }/${Date.now()}-${randomUUID()}.${safeExtension}`;

    const uploadResult =
      await supabase.storage
        .from(bucket)
        .upload(
          filePath,
          file.buffer,
          {
            contentType: mimeType,
            upsert: false,
          },
        );

    if (uploadResult.error) {
      throw new BadRequestException(
        uploadResult.error.message,
      );
    }

    const publicUrlResult =
      supabase.storage
        .from(bucket)
        .getPublicUrl(filePath);

    uploadedFiles.push({
      fileUrl:
        publicUrlResult.data.publicUrl,

      fileName:
        originalName,

      fileSize:
        file.size,

      filePath,

      mimeType,

      attachmentType:
        isImage
          ? 'IMAGE'
          : 'AUDIO',
    });
  }

  return {
    message:
      `${uploadedFiles.length} after-sales attachment(s) uploaded successfully`,

    attachments:
      uploadedFiles,
  };
}

async listWorkDateRequests(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(Number(query?.limit || 20), 100);
  const skip = (page - 1) * limit;

  const qb = this.workDateRequestRepository
    .createQueryBuilder('request')
.leftJoin(Project, 'project', 'project.id = request.projectId')
.addSelect('project.status', 'projectStatus')
.addSelect('project.address', 'projectAddress')
.addSelect('project.gpsAddress', 'projectGpsAddress')
.addSelect('project.gpsLatitude', 'projectGpsLatitude')
.addSelect('project.gpsLongitude', 'projectGpsLongitude')
.where('request.isHidden = false')
    .orderBy('request.createdAt', 'DESC');

  if (query?.customerId) {
    qb.andWhere('request.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.projectId) {
    qb.andWhere('request.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.projectStage === 'COMPLETED') {
  qb.andWhere('project.status = :completedStatus', {
    completedStatus: 'COMPLETED',
  });
}

if (query?.projectStage === 'IN_PROGRESS') {
  qb.andWhere(
    '(project.status IS NULL OR project.status != :completedStatus)',
    {
      completedStatus: 'COMPLETED',
    },
  );
}

  if (query?.status) {
    qb.andWhere('request.status = :status', {
      status: query.status,
    });
  }

  if (query?.branchName) {
    qb.andWhere('LOWER(request.branchName) LIKE :branchName', {
      branchName: `%${String(query.branchName).toLowerCase()}%`,
    });
  }

  if (query?.customerSearch) {
    const search = `%${String(query.customerSearch).toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(request.customerName) LIKE :search
      OR LOWER(request.customerCode) LIKE :search
      `,
      { search },
    );
  }

  qb.skip(skip).take(limit);

  const rawAndEntities = await qb.getRawAndEntities();

const data = rawAndEntities.entities.map(
  (item: any, index: number) => {
    const raw = rawAndEntities.raw[index] || {};

    return {
      ...item,

      projectStatus: raw.projectStatus || '',

      projectAddress: raw.projectAddress || '',

      projectGpsAddress: raw.projectGpsAddress || '',

      projectGpsLatitude:
        raw.projectGpsLatitude ?? null,

      projectGpsLongitude:
        raw.projectGpsLongitude ?? null,
    };
  },
);

const total = await qb.getCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updateWorkDateRequest(id: number, body: any, user: any) {
  const request = await this.workDateRequestRepository.findOne({
    where: { id },
  });

  if (!request) {
    throw new NotFoundException('Work date request not found');
  }

  request.status = body.status || request.status;
  request.approvalRemarks = body.approvalRemarks || request.approvalRemarks;

  if (
    body.status === 'APPROVED' ||
    body.status === 'REJECTED' ||
    body.status === 'RESCHEDULED'
  ) {
    request.approvedBy = user?.id || null;
    request.approvedByName = user?.name || user?.email || '';
    request.approvedAt = new Date();
  }

  const savedRequest = await this.workDateRequestRepository.save(request);

await this.createCustomerNotification({
  customerId: savedRequest.customerId,
  customerCode: savedRequest.customerCode,
  projectId: savedRequest.projectId,
  notificationType: 'WORK_REMINDER',
  title: 'Work Date Request Updated',
  message: `Your work date request #${savedRequest.id} is now ${savedRequest.status}.`,
  relatedEntityType: 'WORK_DATE_REQUEST',
  relatedEntityId: savedRequest.id,
});

return savedRequest;
}

async uploadPaymentReceipts(files: any[], user: any) {
  if (!Array.isArray(files) || files.length === 0) {
    throw new BadRequestException('At least one payment receipt is required');
  }

  const uploadedFiles: any[] = [];

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/pdf',
  ];

  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const bucket =
    process.env.SUPABASE_PROJECT_DOCUMENTS_BUCKET || 'project-documents';

  if (!supabaseUrl || !serviceKey) {
    throw new BadRequestException('Supabase storage is not configured');
  }

  const supabase = createClient(supabaseUrl, serviceKey);

  for (const file of files) {
    if (!file) continue;

    const mimeType = String(file.mimetype || '');

    if (!allowedTypes.includes(mimeType)) {
      throw new BadRequestException(
        'Only JPG, PNG, WEBP and PDF receipts are allowed',
      );
    }

    const maxSize = 5 * 1024 * 1024;

    if (file.size > maxSize) {
      throw new BadRequestException('Receipt file must be less than 5 MB');
    }

    const originalName = String(file.originalname || 'payment-receipt');
    const extension = originalName.includes('.')
      ? originalName.split('.').pop()
      : mimeType.split('/')[1] || 'file';

    const safeExtension = String(extension || 'file').replace(
      /[^a-zA-Z0-9]/g,
      '',
    );

    const filePath = `customer-payment-receipts/customer-${
      user?.id || 'unknown'
    }/${Date.now()}-${randomUUID()}.${safeExtension}`;

    const uploadResult = await supabase.storage
      .from(bucket)
      .upload(filePath, file.buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadResult.error) {
      throw new BadRequestException(uploadResult.error.message);
    }

    const publicUrlResult = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    uploadedFiles.push({
      fileUrl: publicUrlResult.data.publicUrl,
      fileName: originalName,
      fileSize: file.size,
      filePath,
      mimeType,
    });
  }

  return {
    message: `${uploadedFiles.length} receipt file(s) uploaded successfully`,
    receipts: uploadedFiles,
  };
}

async listPaymentReceipts(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(Number(query?.limit || 20), 100);
  const skip = (page - 1) * limit;

  const qb = this.paymentReceiptRepository
    .createQueryBuilder('receipt')
.leftJoin(Project, 'project', 'project.id = receipt.projectId')
.addSelect('project.status', 'projectStatus')
.where('receipt.isHidden = false')
    .orderBy('receipt.createdAt', 'DESC');

  if (query?.customerId) {
    qb.andWhere('receipt.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.projectId) {
    qb.andWhere('receipt.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.projectStage === 'COMPLETED') {
  qb.andWhere('project.status = :completedStatus', {
    completedStatus: 'COMPLETED',
  });
}

if (query?.projectStage === 'IN_PROGRESS') {
  qb.andWhere(
    '(project.status IS NULL OR project.status != :completedStatus)',
    {
      completedStatus: 'COMPLETED',
    },
  );
}

  if (query?.status) {
    qb.andWhere('receipt.status = :status', {
      status: query.status,
    });
  }

  if (query?.paymentMode) {
    qb.andWhere('receipt.paymentMode = :paymentMode', {
      paymentMode: query.paymentMode,
    });
  }

  if (query?.branchName) {
    qb.andWhere('LOWER(receipt.branchName) LIKE :branchName', {
      branchName: `%${String(query.branchName).toLowerCase()}%`,
    });
  }

  if (query?.customerSearch) {
    const search = `%${String(query.customerSearch).toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(receipt.customerName) LIKE :search
      OR LOWER(receipt.customerCode) LIKE :search
      `,
      { search },
    );
  }

  if (query?.fromDate) {
    qb.andWhere('receipt.createdAt >= :fromDate', {
      fromDate: new Date(query.fromDate),
    });
  }

  if (query?.toDate) {
    const endDate = new Date(query.toDate);
    endDate.setHours(23, 59, 59, 999);

    qb.andWhere('receipt.createdAt <= :toDate', {
      toDate: endDate,
    });
  }

  qb.skip(skip).take(limit);

  const rawAndEntities = await qb.getRawAndEntities();
const data = rawAndEntities.entities.map((item: any, index: number) => ({
  ...item,
  projectStatus: rawAndEntities.raw[index]?.projectStatus || '',
}));
const total = await qb.getCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updatePaymentReceipt(id: number, body: any, user: any) {
  const receipt = await this.paymentReceiptRepository.findOne({
    where: { id },
  });

  if (!receipt) {
    throw new NotFoundException('Payment receipt not found');
  }

  const oldStatus = receipt.status;
  const oldRemarks = receipt.verificationRemarks;

  receipt.status = body.status || receipt.status;
  receipt.verificationRemarks =
    body.verificationRemarks || receipt.verificationRemarks;

  if (body.status === 'VERIFIED' || body.status === 'REJECTED') {
    receipt.verifiedBy = user?.id || null;
    receipt.verifiedByName = user?.name || user?.email || '';
    receipt.verifiedAt = new Date();
  }

  const savedReceipt = await this.paymentReceiptRepository.save(receipt);

  if (oldStatus !== savedReceipt.status) {
    await this.addPaymentReceiptActivity(
      {
        receiptId: savedReceipt.id,
        customerId: savedReceipt.customerId,
        projectId: savedReceipt.projectId,
        activityType:
          savedReceipt.status === 'VERIFIED'
            ? CustomerPaymentReceiptActivityType.VERIFIED
            : savedReceipt.status === 'REJECTED'
              ? CustomerPaymentReceiptActivityType.REJECTED
              : CustomerPaymentReceiptActivityType.STATUS_CHANGED,
        activityTitle:
          savedReceipt.status === 'VERIFIED'
            ? 'Payment Receipt Verified'
            : savedReceipt.status === 'REJECTED'
              ? 'Payment Receipt Rejected'
              : 'Payment Receipt Status Updated',
        activityDescription: `Receipt status changed from ${oldStatus} to ${savedReceipt.status}.`,
        oldValue: oldStatus,
        newValue: savedReceipt.status,
      },
      user,
    );
  }

  if (oldRemarks !== savedReceipt.verificationRemarks) {
    await this.addPaymentReceiptActivity(
      {
        receiptId: savedReceipt.id,
        customerId: savedReceipt.customerId,
        projectId: savedReceipt.projectId,
        activityType: CustomerPaymentReceiptActivityType.PAYMENT_UPDATED,
        activityTitle: 'Verification Remark Updated',
        activityDescription: savedReceipt.verificationRemarks || '',
        oldValue: oldRemarks || '',
        newValue: savedReceipt.verificationRemarks || '',
      },
      user,
    );
  }

  await this.createCustomerNotification({
    customerId: savedReceipt.customerId,
    customerCode: savedReceipt.customerCode,
    projectId: savedReceipt.projectId,
    notificationType: 'PAYMENT_REMINDER',
    title: 'Payment Receipt Updated',
    message: `Your payment receipt #${savedReceipt.id} is now ${savedReceipt.status}.`,
    relatedEntityType: 'PAYMENT_RECEIPT',
    relatedEntityId: savedReceipt.id,
  });

  return savedReceipt;
}

async listReferrals(query: any) {
  // PERFORMANCE TIMING START
  const referralStartedAt = Date.now();

  const referralTiming = (stage: string) => {
    console.log(
      `[REFERRAL PERF] ${stage}: ${Date.now() - referralStartedAt}ms`,
    );
  };

  const requestedPage = Number(query?.page);
  const requestedLimit = Number(query?.limit);

  const page =
    Number.isInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

  const limit =
    Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 100)
      : 20;

  const skip = (page - 1) * limit;

  const status = String(query?.status || '').trim();

const showHidden = String(query?.showHidden || 'ACTIVE')
  .trim()
  .toUpperCase();

const qb = this.referralRepository
  .createQueryBuilder('referral')
  .orderBy('referral.createdAt', 'DESC');

if (showHidden === 'HIDDEN') {
  qb.where('referral.isHidden = true');
} else if (showHidden === 'ALL') {
  // Include active and hidden referrals.
} else {
  qb.where('referral.isHidden = false');
}

  if (query?.customerId) {
    qb.andWhere('referral.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.search) {
    const search = `%${String(query.search).toLowerCase()}%`;

    qb.andWhere(
      `(
        LOWER(referral.referrerName) LIKE :search
        OR LOWER(referral.referrerPhone) LIKE :search
        OR LOWER(referral.referredName) LIKE :search
        OR LOWER(referral.referredPhone) LIKE :search
        OR LOWER(referral.customerCode) LIKE :search
      )`,
      { search },
    );
  }

  if (query?.city) {
    qb.andWhere(
      'LOWER(referral.referredCity) LIKE :city',
      {
        city: `%${String(query.city).toLowerCase()}%`,
      },
    );
  }

  // FAST PATH:
  // No calculated-status filter.
  // Fetch and count using PostgreSQL pagination first.
  if (!status) {
    const [rawReferrals, total] = await qb
      .clone()
      .skip(skip)
      .take(limit)
      .getManyAndCount();

    // PERFORMANCE LOG 1
    referralTiming(
      `Pagination completed, records=${rawReferrals.length}`,
    );

    const data: any[] = [];

    for (
      let index = 0;
      index < rawReferrals.length;
      index += 100
    ) {
      const batch = rawReferrals.slice(
        index,
        index + 100,
      );

      const results =
        await this.buildReferralProgressSnapshotsBulk(batch);

      data.push(...results);
    }

    // PERFORMANCE LOG 2
    referralTiming('Bulk progress completed');

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  // STATUS FILTER:
  // Status is dynamically calculated using CRM progress.
  // Preserve exact filtering and pagination semantics.
  const rawReferrals = await qb.getMany();

  // PERFORMANCE LOG 3
  referralTiming(
    `Status candidates loaded, records=${rawReferrals.length}`,
  );

  const filtered: any[] = [];

  for (
    let index = 0;
    index < rawReferrals.length;
    index += 100
  ) {
    const batch = rawReferrals.slice(
      index,
      index + 100,
    );

    const results =
      await this.buildReferralProgressSnapshotsBulk(batch);

    for (const item of results) {
      if (item.status === status) {
        filtered.push(item);
      }
    }
  }

  // PERFORMANCE LOG 4
  referralTiming(
    `Status filtering completed, matches=${filtered.length}`,
  );

  const total = filtered.length;

  return {
    data: filtered.slice(skip, skip + limit),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async setReferralHidden(id: number, isHidden: boolean) {
  const referral = await this.referralRepository.findOne({
    where: { id },
  });

  if (!referral) {
    throw new NotFoundException('Referral not found');
  }

  referral.isHidden = isHidden;

  return this.referralRepository.save(referral);
}

async updateReferral(id: number, body: any, user: any) {
  const referral = await this.referralRepository.findOne({
    where: { id },
  });

  if (!referral) {
    throw new NotFoundException('Referral not found');
  }

  referral.status = body.status || referral.status;
  referral.linkedLeadId = body.linkedLeadId
    ? Number(body.linkedLeadId)
    : referral.linkedLeadId;
  referral.linkedMeetingId = body.linkedMeetingId
    ? Number(body.linkedMeetingId)
    : referral.linkedMeetingId;
  referral.linkedProjectId = body.linkedProjectId
    ? Number(body.linkedProjectId)
    : referral.linkedProjectId;
  referral.rewardAmount = body.rewardAmount
    ? Number(body.rewardAmount)
    : referral.rewardAmount;
  referral.remarks = body.remarks || referral.remarks;

  if (body.status === 'REWARD_PAID' || body.rewardPaid === true) {
    referral.rewardPaid = true;
    referral.rewardPaidAt = new Date();
    referral.rewardPaidBy = user?.id || null;
    referral.rewardPaidByName = user?.name || user?.email || '';
  }

  const savedReferral = await this.referralRepository.save(referral);

await this.createCustomerNotification({
  customerId: savedReferral.customerId,
  customerCode: savedReferral.customerCode,
  notificationType: 'GENERAL',
  title: 'Referral Updated',
  message: `Your referral for ${savedReferral.referredName} is now ${savedReferral.status}.`,
  relatedEntityType: 'CUSTOMER_REFERRAL',
  relatedEntityId: savedReferral.id,
});

return savedReferral;
}

private async buildReferralProgressSnapshotsBulk(
  referrals: any[],
): Promise<any[]> {
  if (!referrals.length) return [];

  const unique = (values: any[]) =>
    [...new Set(values.filter(
      (value) =>
        value !== null &&
        value !== undefined &&
        value !== '',
    ))];

  const ids = unique(referrals.map((r) => Number(r.id)));
  const phones = unique(
    referrals.map((r) => String(r.referredPhone || '').trim()),
  );
  const leadIds = unique(
    referrals.map((r) => Number(r.linkedLeadId || 0)),
  ).filter(Boolean);
  const meetingIds = unique(
    referrals.map((r) => Number(r.linkedMeetingId || 0)),
  ).filter(Boolean);
  const projectIds = unique(
    referrals.map((r) => Number(r.linkedProjectId || 0)),
  ).filter(Boolean);

  // Retrieve matching contacts and linked leads in bulk.
  const [contacts, linkedLeads, phoneLeads, linkedMeetings, linkedProjects, phoneProjects] =
    await Promise.all([
      this.telecallingContactRepository
        .createQueryBuilder('c')
        .where(
          '(c.sourceModule = :source AND c.sourceReferralId IN (:...ids))' +
          (phones.length ? ' OR c.phone IN (:...phones)' : ''),
          {
            source: 'CUSTOMER_REFERRAL',
            ids,
            ...(phones.length ? { phones } : {}),
          },
        )
        .orderBy('c.updatedAt', 'DESC')
        .addOrderBy('c.id', 'DESC')
        .getMany(),

      leadIds.length
        ? this.leadRepository
            .createQueryBuilder('l')
            .where('l.id IN (:...leadIds)', { leadIds })
            .getMany()
        : Promise.resolve([]),

      phones.length
        ? this.leadRepository
            .createQueryBuilder('l')
            .where('l.phone IN (:...phones)', { phones })
            .orderBy('l.createdAt', 'DESC')
            .addOrderBy('l.id', 'DESC')
            .getMany()
        : Promise.resolve([]),

      meetingIds.length
        ? this.meetingRepository
            .createQueryBuilder('m')
            .where('m.id IN (:...meetingIds)', { meetingIds })
            .getMany()
        : Promise.resolve([]),

      projectIds.length
        ? this.projectRepository
            .createQueryBuilder('p')
            .where('p.id IN (:...projectIds)', { projectIds })
            .andWhere('p.isHidden = false')
            .getMany()
        : Promise.resolve([]),

      phones.length
        ? this.projectRepository
            .createQueryBuilder('p')
            .where('p.customerPhone IN (:...phones)', { phones })
            .andWhere('p.isHidden = false')
            .orderBy('p.createdAt', 'DESC')
            .addOrderBy('p.id', 'DESC')
            .getMany()
        : Promise.resolve([]),
    ]);

  const firstBy = (
    rows: any[],
    key: (row: any) => any,
  ) => {
    const map = new Map<any, any>();

    for (const row of rows) {
      const value = key(row);
      if (value !== null && value !== undefined && !map.has(value)) {
        map.set(value, row);
      }
    }

    return map;
  };

  const contactsByReferral = firstBy(
    contacts.filter(
      (c: any) => c.sourceModule === 'CUSTOMER_REFERRAL',
    ),
    (c: any) => Number(c.sourceReferralId),
  );

  const contactsByPhone = firstBy(
    contacts,
    (c: any) => String(c.phone || ''),
  );

  const leadsById = firstBy(
    linkedLeads,
    (l: any) => Number(l.id),
  );

  const leadsByPhone = firstBy(
    phoneLeads,
    (l: any) => String(l.phone || ''),
  );

  const meetingsById = firstBy(
    linkedMeetings,
    (m: any) => Number(m.id),
  );

  const projectsById = firstBy(
    linkedProjects,
    (p: any) => Number(p.id),
  );

  const projectsByPhone = firstBy(
    phoneProjects,
    (p: any) => String(p.customerPhone || ''),
  );

  // Resolve the lead selected for each referral.
  const selectedLeads = referrals.map((r) => {
    const phone = String(r.referredPhone || '').trim();

    return (
      leadsById.get(Number(r.linkedLeadId)) ||
      (phone ? leadsByPhone.get(phone) : null) ||
      null
    );
  });

  // Fetch current assignees in one query.
  const assignedUserIds = unique(
    selectedLeads
      .map((lead: any) => Number(lead?.assignedTo || 0))
      .filter((id: number) => id > 0),
  );

  const assignedUsers = assignedUserIds.length
    ? await this.referralRepository.manager
        .getRepository(User)
        .createQueryBuilder('u')
        .select(['u.id', 'u.name', 'u.roles'])
        .where('u.id IN (:...assignedUserIds)', {
          assignedUserIds,
        })
        .getMany()
    : [];

  const assignedUsersById = firstBy(
    assignedUsers,
    (u: any) => Number(u.id),
  );

  const selectedLeadIds = unique(
    selectedLeads.map((l: any) => Number(l?.id || 0)),
  ).filter(Boolean);

  // Meetings are matched by linked ID first,
  // then by the resolved lead.
  const leadMeetings = selectedLeadIds.length
    ? await this.meetingRepository
        .createQueryBuilder('m')
        .where('m.leadId IN (:...selectedLeadIds)', {
          selectedLeadIds,
        })
        .orderBy('m.createdAt', 'DESC')
        .addOrderBy('m.id', 'DESC')
        .getMany()
    : [];

  const meetingsByLead = firstBy(
    leadMeetings,
    (m: any) => Number(m.leadId),
  );

  return referrals.map((referral, index) => {
    const phone = String(referral.referredPhone || '').trim();

    const referralContact = contactsByReferral.get(
      Number(referral.id),
    );

    const phoneContact = phone
      ? contactsByPhone.get(phone)
      : null;

    // Match the newest contact, as the original
    // findOne query ordered by updatedAt DESC.
    const contact =
      referralContact && phoneContact
        ? new Date(referralContact.updatedAt).getTime() >=
          new Date(phoneContact.updatedAt).getTime()
          ? referralContact
          : phoneContact
        : referralContact || phoneContact || null;

    const lead = selectedLeads[index];

    const useCurrentLeadAssignment =
      Boolean(referral.linkedLeadId) &&
      Number(lead?.id) === Number(referral.linkedLeadId);

    const currentAssignee = useCurrentLeadAssignment
      ? assignedUsersById.get(Number(lead?.assignedTo))
      : null;

    const currentAssignment = useCurrentLeadAssignment
      ? {
          assignedTo: lead?.assignedTo || null,
          assignedToName: currentAssignee?.name || '',
          assignedToRole:
            currentAssignee?.roles?.includes(UserRole.LEAD_MANAGER)
              ? 'LEAD_MANAGER'
              : currentAssignee?.roles?.[0] || '',
        }
      : {
          assignedTo: referral.assignedTo,
          assignedToName:
            referral.assignedToName ||
            contact?.assignedToName ||
            '',
          assignedToRole: referral.assignedToRole,
        };


    const meeting =
      meetingsById.get(Number(referral.linkedMeetingId)) ||
      (lead?.id
        ? meetingsByLead.get(Number(lead.id))
        : null) ||
      null;

    const project =
      projectsById.get(Number(referral.linkedProjectId)) ||
      (phone ? projectsByPhone.get(phone) : null) ||
      null;

    let calculatedStatus = referral.status || 'REFERRED';

    if (contact) calculatedStatus = 'CONTACTED';
    if (lead) calculatedStatus = 'LEAD_CREATED';

    if (meeting) {
      calculatedStatus =
        meeting.status === 'COMPLETED'
          ? 'MEETING_DONE'
          : 'MEETING_SCHEDULED';
    }

    if (project) {
      calculatedStatus =
        project.status === 'COMPLETED'
          ? 'PROJECT_COMPLETED'
          : 'PROJECT_CREATED';
    }

    if (
      referral.rewardPaid ||
      referral.status === 'REWARD_PAID'
    ) {
      calculatedStatus = 'REWARD_PAID';
    }

    return {
      ...referral,
      ...currentAssignment,
      status: calculatedStatus,
      calculatedStatus,
      crmProgress: {
        contactId: contact?.id || null,
        leadId: lead?.id || referral.linkedLeadId || null,
        meetingId: meeting?.id || referral.linkedMeetingId || null,
        projectId: project?.id || referral.linkedProjectId || null,
        projectStatus: project?.status || '',
        assignedToName: currentAssignment.assignedToName,
      },
    };
  });
}

private async buildReferralProgressSnapshot(referral: any) {
  const phone = String(referral?.referredPhone || '').trim();

  const contact =
    await this.telecallingContactRepository.findOne({
      where: [
        {
          sourceModule: 'CUSTOMER_REFERRAL',
          sourceReferralId: referral.id,
        } as any,
        phone ? ({ phone } as any) : ({} as any),
      ],
      order: {
        updatedAt: 'DESC',
      } as any,
    });

  let lead: any = null;

  if (referral.linkedLeadId) {
    lead = await this.leadRepository.findOne({
      where: { id: Number(referral.linkedLeadId) },
    });
  }

  if (!lead && phone) {
    lead = await this.leadRepository
      .createQueryBuilder('lead')
      .where('lead.phone = :phone', { phone })
      .orderBy('lead.createdAt', 'DESC')
      .getOne();
  }

  const useCurrentLeadAssignment =
    Boolean(referral.linkedLeadId) &&
    Number(lead?.id) === Number(referral.linkedLeadId);

  const currentAssignee =
    useCurrentLeadAssignment && lead?.assignedTo
      ? await this.referralRepository.manager
          .getRepository(User)
          .findOne({
            where: { id: Number(lead.assignedTo) },
            select: {
              id: true,
              name: true,
              roles: true,
            },
          })
      : null;

  const currentAssignment = useCurrentLeadAssignment
    ? {
        assignedTo: lead?.assignedTo || null,
        assignedToName: currentAssignee?.name || '',
        assignedToRole:
          currentAssignee?.roles?.includes(UserRole.LEAD_MANAGER)
            ? 'LEAD_MANAGER'
            : currentAssignee?.roles?.[0] || '',
      }
    : {
        assignedTo: referral.assignedTo,
        assignedToName:
          referral.assignedToName ||
          contact?.assignedToName ||
          '',
        assignedToRole: referral.assignedToRole,
      };

  let meeting: any = null;

  if (referral.linkedMeetingId) {
    meeting = await this.meetingRepository.findOne({
      where: { id: Number(referral.linkedMeetingId) },
    });
  }

  if (!meeting && lead?.id) {
    meeting = await this.meetingRepository
      .createQueryBuilder('meeting')
      .where('meeting.leadId = :leadId', {
        leadId: Number(lead.id),
      })
      .orderBy('meeting.createdAt', 'DESC')
      .getOne();
  }

  let project: any = null;

  if (referral.linkedProjectId) {
    project = await this.projectRepository.findOne({
      where: {
        id: Number(referral.linkedProjectId),
        isHidden: false,
      } as any,
    });
  }

  if (!project && phone) {
    project = await this.projectRepository
      .createQueryBuilder('project')
      .where('project.isHidden = false')
      .andWhere('project.customerPhone = :phone', { phone })
      .orderBy('project.createdAt', 'DESC')
      .getOne();
  }

  let calculatedStatus = referral.status || 'REFERRED';

  if (contact) {
    calculatedStatus = 'CONTACTED';
  }

  if (lead) {
    calculatedStatus = 'LEAD_CREATED';
  }

  if (meeting) {
    calculatedStatus =
      meeting.status === 'COMPLETED'
        ? 'MEETING_DONE'
        : 'MEETING_SCHEDULED';
  }

  if (project) {
    calculatedStatus =
      project.status === 'COMPLETED'
        ? 'PROJECT_COMPLETED'
        : 'PROJECT_CREATED';
  }

  if (referral.rewardPaid || referral.status === 'REWARD_PAID') {
    calculatedStatus = 'REWARD_PAID';
  }

  return {
    ...referral,
    ...currentAssignment,
    status: calculatedStatus,
    calculatedStatus,
    crmProgress: {
      contactId: contact?.id || null,
      leadId: lead?.id || referral.linkedLeadId || null,
      meetingId: meeting?.id || referral.linkedMeetingId || null,
      projectId: project?.id || referral.linkedProjectId || null,
      projectStatus: project?.status || '',
      assignedToName: currentAssignment.assignedToName,
    },
  };
}

async convertReferralToLead(id: number, user: any) {
    const savedReferral =
      await this.referralRepository.manager.transaction(
        async (manager) => {
          const referralRepository =
            manager.getRepository(CustomerReferral);

          const referral =
            await referralRepository.findOne({
              where: { id },
              lock: {
                mode: 'pessimistic_write',
              },
            });

          if (!referral) {
            throw new NotFoundException(
              'Referral not found',
            );
          }

          if (referral.linkedLeadId) {
            throw new BadRequestException(
              'Lead already created for this referral',
            );
          }

          if (
            referral.rewardPaid ||
            referral.status === CustomerReferralStatus.REWARD_PAID ||
            referral.linkedProjectId ||
            referral.linkedMeetingId ||
            [
              CustomerReferralStatus.PROJECT_CREATED,
              CustomerReferralStatus.PROJECT_COMPLETED,
              CustomerReferralStatus.REWARD_PAYABLE,
              CustomerReferralStatus.MEETING_SCHEDULED,
              CustomerReferralStatus.MEETING_DONE,
              CustomerReferralStatus.REJECTED,
            ].includes(referral.status)
          ) {
            throw new BadRequestException(
              'This referral requires historical record review before conversion',
            );
          }

          if (referral.isHidden) {
            throw new BadRequestException(
              'Hidden referral cannot be converted',
            );
          }

          const rawPhone = String(
            referral.referredPhone || '',
          ).trim();

          const digits = rawPhone.replace(/\D/g, '');

          const validPhoneFormat =
            /^\+?[0-9\s()-]+$/.test(rawPhone) &&
            (
              digits.length === 10 ||
              (
                digits.length === 12 &&
                digits.startsWith('91')
              ) ||
              (
                digits.length === 11 &&
                digits.startsWith('0')
              )
            );

          if (!validPhoneFormat) {
            throw new BadRequestException(
              'Valid 10 digit customer phone is required',
            );
          }

          const phone = digits.slice(-10);

          if (!String(referral.referredName || '').trim()) {
            throw new BadRequestException(
              'Referred customer name is required',
            );
          }

          await manager.query(
            `SELECT pg_advisory_xact_lock(
              hashtext($1),
              hashtext($2)
            )`,
            ['CRM_LEAD_PHONE', phone],
          );

          // Historical duplicate referrals require
          // ownership reconciliation before conversion.
          const duplicateReferral =
            await referralRepository
              .createQueryBuilder('r')
              .where('r.id <> :id', { id: referral.id })
              .andWhere(
                `RIGHT(
                  REGEXP_REPLACE(
                    COALESCE(r."referredPhone", ''),
                    '[^0-9]',
                    '',
                    'g'
                  ),
                  10
                ) = :phone`,
                { phone },
              )
              .getOne();

          if (duplicateReferral) {
            throw new BadRequestException(
              'Duplicate historical referrals require ownership review before conversion',
            );
          }

          // Do not create a fresh lead when an
          // existing project already matches the phone.
          const existingProject = await manager
            .getRepository(Project)
            .createQueryBuilder('p')
            .where('p.isHidden = false')
            .andWhere(
              `RIGHT(
                REGEXP_REPLACE(
                  COALESCE(p."customerPhone", ''),
                  '[^0-9]',
                  '',
                  'g'
                ),
                10
              ) = :phone`,
              { phone },
            )
            .getOne();

          if (existingProject) {
            throw new BadRequestException(
              'An existing project matches this referral. Review historical attribution before conversion.',
            );
          }

          const category = await manager
            .getRepository(LeadCategory)
            .findOne({
              where: {
                code: 'CUSTOMER_REFERENCE',
              },
            });

          if (
            !category ||
            !category.isActive ||
            !category.allowCrmWorkflow
          ) {
            throw new BadRequestException(
              'Customer Reference lead category is unavailable',
            );
          }

          const actorId = Number(
            user?.id || user?.userId || 0,
          );

          const actorName = String(
            user?.name || user?.email || 'System',
          );

          const lead =
            await this.leadService
              .createLeadWithDuplicateProtection(
                {
                  name: referral.referredName,
                  phone,
                  city: referral.referredCity || '',
                  address: referral.referredAddress || '',

                  source: 'CUSTOMER_REFERRAL',

                  remarks:
                    `Customer referral from ${
                      referral.referrerName ||
                      referral.customerCode ||
                      '-'
                    }.\n\n${referral.remarks || ''}`,

                  status: LeadStatus.NEW,
                  potential: LeadPotential.LOW,
                  potentialPercentage: 15,

                  createdBy:
                    Number.isSafeInteger(actorId) &&
                    actorId > 0
                      ? actorId
                      : undefined,

                  createdByName: actorName,
                },
                undefined,
                undefined,
                manager,
                {
                  categoryId: category.id,
                  entryMode: 'CRM',
                  preserveExplicitAssignment: false,
                },
              );

          referral.linkedLeadId = lead.id;
          referral.status =
            CustomerReferralStatus.LEAD_CREATED;

          const saved =
            await referralRepository.save(referral);

          await manager
            .getRepository(CustomerReferralActivity)
            .save({
              referralId: saved.id,
              activityType: 'LEAD_CREATED',
              activityTitle: 'Lead Created',
              activityDescription:
                `Lead #${lead.id} created from historical referral.`,
              performedBy:
                actorId > 0 ? actorId : undefined,
              performedByName: actorName,
            });

          return saved;
        },
      );

    // Notifications run only after the database
    // transaction has committed successfully.
    try {
      await this.createCustomerNotification({
        customerId: savedReferral.customerId,
        customerCode: savedReferral.customerCode,
        notificationType: 'CUSTOMER_REFERRAL',
        title: 'Referral Converted to Lead',
        message:
          `Your referral for ${savedReferral.referredName} has been converted to a lead.`,
        relatedEntityType: 'CUSTOMER_REFERRAL',
        relatedEntityId: savedReferral.id,
      });
    } catch (error) {
      console.error(
        'Referral conversion notification failed',
        {
          referralId: savedReferral.id,
          errorType:
            error instanceof Error
              ? error.name
              : 'UnknownError',
        },
      );
    }

    return savedReferral;
  }

private async addReferralActivity(
  referralId: number,
  activityType: string,
  activityTitle: string,
  activityDescription?: string,
  user?: any,
) {
  return this.referralActivityRepository.save({
    referralId,
    activityType,
    activityTitle,
    activityDescription: activityDescription || '',
    performedBy: user?.id || user?.userId || null,
    performedByName: user?.name || user?.email || 'System',
  });
}

async getReferralActivities(referralId: number) {
  const referral = await this.referralRepository.findOne({
    where: { id: referralId },
  });

  if (!referral) {
    throw new NotFoundException('Referral not found');
  }

  const savedActivities =
    await this.referralActivityRepository.find({
      where: { referralId },
      order: { createdAt: 'DESC' },
    });

  const snapshot =
    await this.buildReferralProgressSnapshot(referral);

  const autoActivities: any[] = [];

  if (snapshot.crmProgress?.leadId) {
    autoActivities.push({
      id: `auto-lead-${snapshot.crmProgress.leadId}`,
      referralId,
      activityType: 'LEAD_CREATED_AUTO',
      activityTitle: 'Lead Created',
      activityDescription: `Lead #${snapshot.crmProgress.leadId} found in CRM.`,
      performedByName: 'System',
      createdAt: referral.updatedAt || referral.createdAt,
    });
  }

  if (snapshot.crmProgress?.meetingId) {
    autoActivities.push({
      id: `auto-meeting-${snapshot.crmProgress.meetingId}`,
      referralId,
      activityType: 'MEETING_UPDATED_AUTO',
      activityTitle:
        snapshot.status === 'MEETING_DONE' ||
        ['PROJECT_CREATED', 'PROJECT_COMPLETED', 'REWARD_PAID'].includes(
          snapshot.status,
        )
          ? 'Meeting Completed'
          : 'Meeting Scheduled',
      activityDescription: `Meeting #${snapshot.crmProgress.meetingId} found in CRM.`,
      performedByName: 'System',
      createdAt: referral.updatedAt || referral.createdAt,
    });
  }

  if (snapshot.crmProgress?.projectId) {
    autoActivities.push({
      id: `auto-project-${snapshot.crmProgress.projectId}`,
      referralId,
      activityType: 'PROJECT_UPDATED_AUTO',
      activityTitle:
        snapshot.status === 'PROJECT_COMPLETED' ||
        snapshot.status === 'REWARD_PAID'
          ? 'Project Completed'
          : 'Project Created',
      activityDescription: `Project #${snapshot.crmProgress.projectId} found in CRM.`,
      performedByName: 'System',
      createdAt: referral.updatedAt || referral.createdAt,
    });
  }

  return [...autoActivities, ...savedActivities].sort(
    (a: any, b: any) =>
      new Date(b.createdAt).getTime() -
      new Date(a.createdAt).getTime(),
  );
}

async createCustomerNotification(body: any) {
  if (!body?.customerId) {
    return null;
  }

  const notification = this.notificationRepository.create({
  customerId: Number(body.customerId),
  customerCode: body.customerCode || '',
  projectId: body.projectId ? Number(body.projectId) : null,
  notificationType: body.notificationType || 'GENERAL',
  title: body.title || 'Notification',
  message: body.message || '',
  relatedEntityType: body.relatedEntityType || '',
  relatedEntityId: body.relatedEntityId ? Number(body.relatedEntityId) : null,
} as any);

  return this.notificationRepository.save(notification);
}

async markNotificationRead(id: number, customerId: number) {
  const notification = await this.notificationRepository.findOne({
    where: { id, customerId },
  });

  if (!notification) {
    throw new NotFoundException('Notification not found');
  }

  notification.isRead = true;
  notification.readAt = new Date();

  return this.notificationRepository.save(notification);
}

async getCustomerDocuments(customerId: number, query: any) {
  const customer = await this.customerRepository.findOne({
    where: { id: customerId, isHidden: false },
  });

  if (!customer) {
    throw new NotFoundException('Customer not found');
  }

  const projects = await this.projectRepository.find({
    where: { customerId, isHidden: false },
  });

  const projectIds = projects.map((project) => project.id);

  if (!projectIds.length) {
    return {
      data: [],
      total: 0,
    };
  }

  const qb = this.projectDocumentRepository
    .createQueryBuilder('document')
    .where('document.projectId IN (:...projectIds)', { projectIds })
    .andWhere('document.visibleToCustomer = true')
    .orderBy('document.createdAt', 'DESC');

  if (query?.projectId) {
    qb.andWhere('document.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.department) {
    qb.andWhere('document.department = :department', {
      department: query.department,
    });
  }

  if (query?.documentType) {
    qb.andWhere('document.documentType = :documentType', {
      documentType: query.documentType,
    });
  }

  const data = await qb.getMany();

  return {
    data,
    total: data.length,
  };
}

async getCustomerStaffDirectory() {
  return this.staffMemberRepository.find({
    where: {
      visibleToCustomer: true,
      isActive: true,
      isHidden: false,
    } as any,
    order: {
      department: 'ASC',
      fullName: 'ASC',
    } as any,
  });
}

async getCleaningSetting() {
  let setting = await this.cleaningSettingRepository.findOne({
    where: {},
    order: { id: 'ASC' },
  });

  if (!setting) {
    setting = this.cleaningSettingRepository.create({
      serviceCharge: 500,
      isPaymentRequired: true,
    });

    setting = await this.cleaningSettingRepository.save(setting);
  }

  return setting;
}

async updateCleaningSetting(body: any) {
  const serviceCharge = Number(body?.serviceCharge);

  if (!Number.isFinite(serviceCharge) || serviceCharge < 0) {
    throw new BadRequestException(
      'Cleaning service charge must be a valid amount',
    );
  }

  let setting = await this.cleaningSettingRepository.findOne({
    where: {},
    order: { id: 'ASC' },
  });

  if (!setting) {
    setting = this.cleaningSettingRepository.create();
  }

  setting.serviceCharge = serviceCharge;

/*
 * Customer-raised Cleaning Requests always
 * require payment. Only the charge is
 * configurable by Owner.
 */
setting.isPaymentRequired = true;

return this.cleaningSettingRepository.save(setting);
}

async prepareCleaningRequestFromCustomer(
  customerId: number,
  body: any,
) {
  const numericCustomerId = Number(customerId);
  const projectId = Number(body?.projectId || 0);
  const cleaningDateValue = String(
    body?.cleaningDate || '',
  ).trim();

  if (
    !Number.isInteger(numericCustomerId) ||
    numericCustomerId <= 0
  ) {
    throw new BadRequestException(
      'Customer is required',
    );
  }

  if (
    !Number.isInteger(projectId) ||
    projectId <= 0
  ) {
    throw new BadRequestException(
      'Project is required',
    );
  }

  if (!cleaningDateValue) {
    throw new BadRequestException(
      'Cleaning date is required',
    );
  }

  const cleaningDate =
    new Date(cleaningDateValue);

  if (
    Number.isNaN(cleaningDate.getTime())
  ) {
    throw new BadRequestException(
      'Cleaning date is invalid',
    );
  }

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: numericCustomerId,
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  /*
   * Security:
   * Never trust projectId/projectName supplied by
   * the Customer Portal. The selected project must
   * belong to the authenticated customer.
   */
  const project =
    await this.projectRepository.findOne({
      where: {
        id: projectId,
        customerId: numericCustomerId,
        isHidden: false,
      } as any,
    });

  if (!project) {
    throw new NotFoundException(
      'Project not found for customer',
    );
  }

  const setting =
    await this.getCleaningSetting();

  const serviceCharge =
    Number(setting.serviceCharge);

  if (
    !setting.isPaymentRequired ||
    !Number.isFinite(serviceCharge) ||
    serviceCharge <= 0
  ) {
    throw new BadRequestException(
      'Cleaning payment configuration is invalid',
    );
  }

  const checkout =
    this.cleaningCheckoutRepository.create({
      customerId: customer.id,
      customerCode:
        customer.customerCode || '',
      customerName:
        customer.customerName || '',
      projectId: project.id,
      projectName:
        (project as any).projectName ||
        project.customerName ||
        '',
      cleaningDate,
      remarks: String(
        body?.remarks || '',
      ).trim(),
      serviceCharge,
      status:
        CustomerCleaningCheckoutStatus.PENDING,
      createdReminderId: null,
      gatewayOrderId: null,
      paidAt: null,
      completedAt: null,
    });

  const savedCheckout =
    await this.cleaningCheckoutRepository.save(
      checkout,
    );

  return {
    checkoutId: Number(
      savedCheckout.id,
    ),
    projectId: Number(
      savedCheckout.projectId,
    ),
    projectName:
      savedCheckout.projectName,
    cleaningDate:
      savedCheckout.cleaningDate,
    payableAmount: Number(
      savedCheckout.serviceCharge,
    ),
    status:
      savedCheckout.status,
  };
}

async createCleaningReminder(body: any) {
  const reminder = this.cleaningReminderRepository.create({
    customerId: Number(body.customerId),
    customerCode: body.customerCode || '',
    projectId: Number(body.projectId),
    projectName: body.projectName || '',
    cleaningDate: new Date(body.cleaningDate),
    nextCleaningDate: body.nextCleaningDate
      ? new Date(body.nextCleaningDate)
      : undefined,
    status: body.status || 'PENDING',
    remarks: body.remarks || '',
  });

  return this.cleaningReminderRepository.save(reminder);
}

async listCleaningReminders(query: any) {
  const page = Number(query?.page || 1);
  const limit = Math.min(Number(query?.limit || 20), 100);
  const skip = (page - 1) * limit;

  const qb = this.cleaningReminderRepository
  .createQueryBuilder('cleaning')
  .leftJoin(
    Project,
    'project',
    'project.id = cleaning.projectId',
  )
  .addSelect('project.status', 'projectStatus')
.addSelect('project.address', 'projectAddress')
.addSelect('project.gpsAddress', 'projectGpsAddress')
.addSelect('project.gpsLatitude', 'projectGpsLatitude')
.addSelect('project.gpsLongitude', 'projectGpsLongitude')
  .orderBy(
    'cleaning.cleaningDate',
    'DESC',
  );

  if (query?.showHidden === 'true') {
    qb.where('1 = 1');
  } else {
    qb.where('cleaning.isHidden = false');
  }

  if (query?.customerId) {
    qb.andWhere('cleaning.customerId = :customerId', {
      customerId: Number(query.customerId),
    });
  }

  if (query?.projectId) {
    qb.andWhere('cleaning.projectId = :projectId', {
      projectId: Number(query.projectId),
    });
  }

  if (query?.projectStage === 'COMPLETED') {
  qb.andWhere('project.status = :completedStatus', {
    completedStatus: 'COMPLETED',
  });
}

if (query?.projectStage === 'IN_PROGRESS') {
  qb.andWhere(
    '(project.status IS NULL OR project.status != :completedStatus)',
    {
      completedStatus: 'COMPLETED',
    },
  );
}

  if (query?.status) {
    qb.andWhere('cleaning.status = :status', {
      status: query.status,
    });
  }

  if (query?.customerSearch) {
    const search = `%${String(query.customerSearch).toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(cleaning.customerCode) LIKE :search
      OR LOWER(cleaning.projectName) LIKE :search
      `,
      { search },
    );
  }

  if (query?.fromDate) {
    qb.andWhere('cleaning.cleaningDate >= :fromDate', {
      fromDate: new Date(query.fromDate),
    });
  }

  if (query?.toDate) {
    const endDate = new Date(query.toDate);
    endDate.setHours(23, 59, 59, 999);

    qb.andWhere('cleaning.cleaningDate <= :toDate', {
      toDate: endDate,
    });
  }

  qb.skip(skip).take(limit);

  const rawAndEntities =
  await qb.getRawAndEntities();

const data =
  rawAndEntities.entities.map(
    (item: any, index: number) => {
      const raw =
        rawAndEntities.raw[index] || {};

      return {
        ...item,

        projectStatus:
          raw.projectStatus || '',

        projectAddress:
          raw.projectAddress || '',

        projectGpsAddress:
          raw.projectGpsAddress || '',

        projectGpsLatitude:
          raw.projectGpsLatitude ?? null,

        projectGpsLongitude:
          raw.projectGpsLongitude ?? null,
      };
    },
  );

const total = await qb.getCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
  };
}

async updateCleaningReminder(id: number, body: any, user: any) {
  const reminder = await this.cleaningReminderRepository.findOne({
    where: { id },
  });

  if (!reminder) {
    throw new NotFoundException('Cleaning reminder not found');
  }

  reminder.status = body.status || reminder.status;
  reminder.cleaningDate = body.cleaningDate
    ? new Date(body.cleaningDate)
    : reminder.cleaningDate;
  reminder.nextCleaningDate = body.nextCleaningDate
    ? new Date(body.nextCleaningDate)
    : reminder.nextCleaningDate;
  reminder.remarks = body.remarks || reminder.remarks;

  if (body.status === 'COMPLETED') {
    reminder.completedBy = user?.id || null;
    reminder.completedByName = user?.name || user?.email || '';
    reminder.completedAt = new Date();
  }

  const saved = await this.cleaningReminderRepository.save(reminder);

  await this.createCustomerNotification({
    customerId: saved.customerId,
    customerCode: saved.customerCode,
    projectId: saved.projectId,
    notificationType: 'CLEANING_REMINDER',
    title: 'Cleaning Schedule Updated',
    message: `Your cleaning schedule is now ${saved.status}.`,
    relatedEntityType: 'CLEANING_REMINDER',
    relatedEntityId: saved.id,
  });

  return saved;
}

async hideCleaningReminder(id: number, body: any, user: any) {
  const reminder = await this.cleaningReminderRepository.findOne({
    where: { id },
  });

  if (!reminder) {
    throw new NotFoundException('Cleaning reminder not found');
  }

  (reminder as any).isHidden = true;
  (reminder as any).hiddenReason = body?.hiddenReason || body?.reason || '';
  (reminder as any).hiddenAt = new Date();
  (reminder as any).hiddenBy = user?.id || null;
  (reminder as any).hiddenByName = user?.name || user?.email || '';

  return this.cleaningReminderRepository.save(reminder);
}

async restoreCleaningReminder(id: number, body: any, user: any) {
  const reminder = await this.cleaningReminderRepository.findOne({
    where: { id },
  });

  if (!reminder) {
    throw new NotFoundException('Cleaning reminder not found');
  }

  (reminder as any).isHidden = false;
  (reminder as any).hiddenReason = '';
  (reminder as any).hiddenAt = null;
  (reminder as any).hiddenBy = null;
  (reminder as any).hiddenByName = '';

  return this.cleaningReminderRepository.save(reminder);
}

async addComplaintActivity(body: any, user?: any) {
  if (!body?.complaintId) {
    return null;
  }

  const activity = this.complaintActivityRepository.create({
    complaintId: Number(body.complaintId),
    customerId: body.customerId ? Number(body.customerId) : null,
    customerCode: body.customerCode || '',
    projectId: body.projectId ? Number(body.projectId) : null,
    activityType: body.activityType,
    activityTitle: body.activityTitle || 'Complaint Update',
    activityDescription: body.activityDescription || '',
    performedBy: user?.id || body.performedBy || null,
    performedByName:
      user?.name || user?.email || body.performedByName || '',
    performedByRole: Array.isArray(user?.roles)
      ? user.roles.join(', ')
      : body.performedByRole || '',
    oldValue: body.oldValue || '',
    newValue: body.newValue || '',
  } as any);

  return this.complaintActivityRepository.save(activity);
}

async getCustomerComplaintActivities(
  complaintId: number,
  customerId: number,
) {
  const complaint = await this.complaintRepository.findOne({
    where: {
      id: complaintId,
      customerId,
      isHidden: false,
    },
  });

  if (!complaint) {
    throw new NotFoundException('Complaint not found');
  }

  return this.complaintActivityRepository.find({
    where: { complaintId },
    order: { createdAt: 'ASC' },
  });
}

async markAllCustomerNotificationsRead(customerId: number) {
  const notifications = await this.notificationRepository.find({
    where: {
      customerId,
      isRead: false,
    },
  });

  for (const notification of notifications) {
    notification.isRead = true;
    notification.readAt = new Date();
  }

  await this.notificationRepository.save(notifications);

  return {
    message: 'All notifications marked as read',
    updated: notifications.length,
  };
}

async addPaymentReceiptActivity(body: any, user?: any) {
  if (!body?.receiptId) {
    return null;
  }

  const activity = this.paymentReceiptActivityRepository.create({
    receiptId: Number(body.receiptId),
    customerId: body.customerId ? Number(body.customerId) : null,
    projectId: body.projectId ? Number(body.projectId) : null,
    activityType: body.activityType,
    activityTitle: body.activityTitle || 'Payment Receipt Update',
    activityDescription: body.activityDescription || '',
    performedBy: user?.id || body.performedBy || null,
    performedByName:
      user?.name || user?.email || body.performedByName || '',
    performedByRole: Array.isArray(user?.roles)
      ? user.roles.join(', ')
      : body.performedByRole || '',
    oldValue: body.oldValue || '',
    newValue: body.newValue || '',
  } as any);

  return this.paymentReceiptActivityRepository.save(activity);
}

async getCustomerPaymentReceiptActivities(
  receiptId: number,
  customerId: number,
) {
  const receipt = await this.paymentReceiptRepository.findOne({
    where: {
      id: receiptId,
      customerId,
      isHidden: false,
    } as any,
  });

  if (!receipt) {
    throw new NotFoundException('Payment receipt not found');
  }

  return this.paymentReceiptActivityRepository.find({
    where: { receiptId },
    order: { createdAt: 'ASC' },
  });
}

async updateProjectSiteLocation(
  customerId: number,
  projectId: number,
  body: any,
) {
  const project = await this.projectRepository.findOne({
    where: {
      id: projectId,
      customerId,
      isHidden: false,
    },
  });

  if (!project) {
    throw new NotFoundException(
      'Project not found or access denied',
    );
  }

  const gpsLatitude = Number(body.gpsLatitude);
  const gpsLongitude = Number(body.gpsLongitude);

  if (
    !Number.isFinite(gpsLatitude) ||
    !Number.isFinite(gpsLongitude)
  ) {
    throw new BadRequestException(
      'Valid GPS latitude and longitude are required',
    );
  }

  project.address = String(
    body.address || '',
  ).trim();

  project.gpsAddress = String(
    body.gpsAddress || '',
  ).trim();

  project.gpsLatitude = gpsLatitude;
  project.gpsLongitude = gpsLongitude;

  project.locationUpdatedBy = customerId;

  project.locationUpdatedByName =
    project.customerName ||
    project.customerCode ||
    'Customer';

  project.locationUpdatedByRole =
    'CUSTOMER';

  project.locationUpdatedAt =
    new Date();

  await this.projectRepository.save(project);

  return {
    success: true,
    message:
      'Project site location updated successfully.',
    project,
  };
}

private getPortalCustomerId(
  user: any,
) {
  const customerId =
    Number(
      user?.customerId ||
        user?.id ||
        user?.sub ||
        0,
    );

  if (
    !Number.isInteger(
      customerId,
    ) ||
    customerId <= 0
  ) {
    throw new UnauthorizedException(
      'Invalid customer session',
    );
  }

  return customerId;
}

private async getCustomerCompletedProject(
  customerId: number,
  projectId?: number,
) {
  const query =
    this.projectRepository
      .createQueryBuilder(
        'project',
      )
      .where(
        '"project"."customerId" = :customerId',
        {
          customerId,
        },
      )
      .andWhere(
        '"project"."isHidden" = false',
      )
      .andWhere(
        '"project"."status" = :completedStatus',
        {
          completedStatus:
            'COMPLETED',
        },
      );

  if (projectId) {
    query.andWhere(
      '"project"."id" = :projectId',
      {
        projectId,
      },
    );
  }

  query.orderBy(
    '"project"."createdAt"',
    'DESC',
  );

  const project =
    await query.getOne();

  if (!project) {
    throw new BadRequestException(
      'Insurance is available only for your completed projects',
    );
  }

  return project;
}

async getMyInsuranceOverview(
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  const projects =
    await this.projectRepository.find({
      where: {
        customerId,
        isHidden: false,
      } as any,

      order: {
        createdAt:
          'DESC',
      },
    });

  const completedProjects =
    projects.filter(
      (project: any) =>
        project.status ===
        'COMPLETED',
    );

  if (
    completedProjects.length ===
    0
  ) {
    return {
      eligible: false,

      message:
        'Insurance becomes available after project completion.',

      projects: [],

      activeInsurance: [],

      history: [],

      pendingRequests: [],
    };
  }

  const projectIds =
    completedProjects.map(
      (project) =>
        Number(
          project.id,
        ),
    );

  const insurance =
    await this
      .projectInsuranceRepository
      .createQueryBuilder(
        'insurance',
      )
      .where(
        '"insurance"."customerId" = :customerId',
        {
          customerId,
        },
      )
      .andWhere(
        '"insurance"."projectId" IN (:...projectIds)',
        {
          projectIds,
        },
      )
      .andWhere(
        '"insurance"."isHidden" = false',
      )
      .orderBy(
        '"insurance"."startDate"',
        'DESC',
      )
      .addOrderBy(
        '"insurance"."id"',
        'DESC',
      )
      .getMany();

  const pendingRequests =
    await this
      .projectInsuranceRequestRepository
      .createQueryBuilder(
        'request',
      )
      .where(
        '"request"."customerId" = :customerId',
        {
          customerId,
        },
      )
      .andWhere(
        '"request"."projectId" IN (:...projectIds)',
        {
          projectIds,
        },
      )
      .andWhere(
        '"request"."isHidden" = false',
      )
      .andWhere(
        '"request"."status" IN (:...statuses)',
        {
          statuses: [
            ProjectInsuranceRequestStatus
              .PENDING,

            ProjectInsuranceRequestStatus
              .APPROVED,
          ],
        },
      )
      .orderBy(
        '"request"."requestedAt"',
        'DESC',
      )
      .getMany();

  const activeInsurance =
    insurance.filter(
      (item) =>
        item.status ===
          'ACTIVE' ||
        item.status ===
          'RENEWAL_REQUESTED',
    );

  return {
    eligible: true,

    projects:
      completedProjects,

    activeInsurance,

    history:
      insurance,

    pendingRequests,
  };
}

async getMyAvailableInsurancePlans(
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  await this
    .getCustomerCompletedProject(
      customerId,
    );

  return this
    .projectInsurancePlanRepository
    .createQueryBuilder(
      'plan',
    )
    .where(
      '"plan"."isHidden" = false',
    )
    .andWhere(
      '"plan"."isActive" = true',
    )
    .orderBy(
      '"plan"."companyName"',
      'ASC',
    )
    .addOrderBy(
      '"plan"."durationMonths"',
      'ASC',
    )
    .getMany();
}

async getMyInsuranceDocuments(
  insuranceId: number,
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  const insurance =
    await this
      .projectInsuranceRepository
      .findOne({
        where: {
          id:
            insuranceId,

          customerId,

          isHidden:
            false,
        } as any,
      });

  if (!insurance) {
    throw new NotFoundException(
      'Insurance record not found',
    );
  }

  await this
    .getCustomerCompletedProject(
      customerId,
      Number(
        insurance.projectId,
      ),
    );

  return this
    .projectInsuranceDocumentRepository
    .find({
      where: {
        insuranceId:
          insurance.id,

        visibleToCustomer:
          true,

        isHidden:
          false,
      } as any,

      order: {
        createdAt:
          'DESC',
      },
    });
}

private async getCustomerInsurancePaymentDetails(
  customerId: number,
  requestId: number,
) {
  const normalizedCustomerId =
    Number(customerId);

  const normalizedRequestId =
    Number(requestId);

  if (
    !Number.isInteger(normalizedCustomerId) ||
    normalizedCustomerId <= 0 ||
    !Number.isInteger(normalizedRequestId) ||
    normalizedRequestId <= 0
  ) {
    throw new BadRequestException(
      'Invalid insurance payment reference',
    );
  }

  const request =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          id: normalizedRequestId,
          customerId:
            normalizedCustomerId,
          source:
            ProjectInsuranceRequestSource
              .CUSTOMER,
          isHidden: false,
        } as any,
      });

  if (!request) {
    throw new NotFoundException(
      'Insurance request not found',
    );
  }

  if (
    request.status ===
      ProjectInsuranceRequestStatus.REJECTED ||
    request.status ===
      ProjectInsuranceRequestStatus.CANCELLED
  ) {
    throw new BadRequestException(
      'This insurance request cannot be paid',
    );
  }

  if (
    request.paymentStatus ===
      ProjectInsurancePaymentStatus.PAID
  ) {
    throw new BadRequestException(
      'Insurance payment has already been completed',
    );
  }

  const payableAmount =
    Number(
      request.payableAmount || 0,
    );

  if (
    !Number.isFinite(payableAmount) ||
    payableAmount <= 0
  ) {
    throw new BadRequestException(
      'Insurance request has no payable amount',
    );
  }

  return {
    request,
    payableAmount,
  };
}

private async getCustomerAfterSalesPaymentDetails(
  customerId: number,
  requestId: number,
) {
  const normalizedCustomerId = Number(customerId);
  const normalizedRequestId = Number(requestId);

  if (
    !Number.isInteger(normalizedCustomerId) ||
    normalizedCustomerId <= 0 ||
    !Number.isInteger(normalizedRequestId) ||
    normalizedRequestId <= 0
  ) {
    throw new BadRequestException(
      'Invalid after-sales payment reference',
    );
  }

  const request =
    await this.afterSalesRequestRepository.findOne({
      where: {
        id: normalizedRequestId,
        customerId: normalizedCustomerId,
        isHidden: false,
      } as any,
    });

  if (!request) {
    throw new NotFoundException(
      'After-sales service request not found',
    );
  }

  if (!request.isPaidService) {
    throw new BadRequestException(
      'This after-sales service does not require payment',
    );
  }

  if (
    request.status ===
      CustomerAfterSalesRequestStatus.REJECTED ||
    request.status ===
      CustomerAfterSalesRequestStatus.CANCELLED
  ) {
    throw new BadRequestException(
      'This after-sales service request is not payable',
    );
  }

  if (
    request.paymentStatus ===
    CustomerAfterSalesPaymentStatus.PAID
  ) {
    throw new BadRequestException(
      'After-sales payment has already been completed',
    );
  }

  if (
    request.paymentStatus ===
    CustomerAfterSalesPaymentStatus.REFUNDED
  ) {
    throw new BadRequestException(
      'This after-sales payment has already been refunded',
    );
  }

  const payableAmount =
    Number(request.servicePrice || 0);

  if (
    !Number.isFinite(payableAmount) ||
    payableAmount <= 0
  ) {
    throw new BadRequestException(
      'After-sales request has no payable amount',
    );
  }

  return {
    request,
    payableAmount,
  };
}

async validateCustomerAfterSalesCheckoutPaymentLaunch(
  customerId: number,
  checkoutId: number,
) {
  const normalizedCustomerId =
    Number(customerId);

  const normalizedCheckoutId =
    Number(checkoutId);

  if (
    !Number.isInteger(normalizedCustomerId) ||
    normalizedCustomerId <= 0 ||
    !Number.isInteger(normalizedCheckoutId) ||
    normalizedCheckoutId <= 0
  ) {
    throw new BadRequestException(
      'Invalid after-sales checkout',
    );
  }

  const checkout =
    await this.afterSalesCheckoutRepository.findOne({
      where: {
        id: normalizedCheckoutId,
        customerId: normalizedCustomerId,
      } as any,
    });

  if (!checkout) {
    throw new NotFoundException(
      'After-sales checkout not found',
    );
  }

  if (
    checkout.status ===
      CustomerAfterSalesCheckoutStatus.COMPLETED ||
    checkout.createdRequestId
  ) {
    throw new BadRequestException(
      'After-sales request has already been submitted',
    );
  }

  if (
    checkout.status ===
    CustomerAfterSalesCheckoutStatus.CANCELLED
  ) {
    throw new BadRequestException(
      'After-sales checkout has been cancelled',
    );
  }

  const payableAmount =
    Number(checkout.servicePrice || 0);

  if (
    !Number.isFinite(payableAmount) ||
    payableAmount <= 0
  ) {
    throw new BadRequestException(
      'After-sales checkout has no payable amount',
    );
  }

  return {
    checkoutId:
      Number(checkout.id),

    customerId:
      Number(checkout.customerId),

    payableAmount,

    checkout,
  };
}

async validateCustomerAfterSalesPaymentLaunch(
  customerId: number,
  requestId: number,
) {
  const details =
    await this.getCustomerAfterSalesPaymentDetails(
      customerId,
      requestId,
    );

  return {
    requestId: Number(details.request.id),
    payableAmount: Number(details.payableAmount),
  };
}

async validateCustomerCleaningCheckoutPaymentLaunch(
  customerId: number,
  checkoutId: number,
) {
  const normalizedCustomerId =
    Number(customerId);

  const normalizedCheckoutId =
    Number(checkoutId);

  if (
    !Number.isInteger(normalizedCustomerId) ||
    normalizedCustomerId <= 0 ||
    !Number.isInteger(normalizedCheckoutId) ||
    normalizedCheckoutId <= 0
  ) {
    throw new BadRequestException(
      'Invalid cleaning checkout',
    );
  }

  const checkout =
    await this.cleaningCheckoutRepository.findOne({
      where: {
        id: normalizedCheckoutId,
        customerId: normalizedCustomerId,
      } as any,
    });

  if (!checkout) {
    throw new NotFoundException(
      'Cleaning checkout not found',
    );
  }

  if (
    checkout.status ===
      CustomerCleaningCheckoutStatus.COMPLETED
  ) {
    throw new BadRequestException(
      'Cleaning checkout is already completed',
    );
  }

  if (
    checkout.status ===
      CustomerCleaningCheckoutStatus.CANCELLED
  ) {
    throw new BadRequestException(
      'Cleaning checkout has been cancelled',
    );
  }

  const payableAmount =
    Number(checkout.serviceCharge || 0);

  if (
    !Number.isFinite(payableAmount) ||
    payableAmount <= 0
  ) {
    throw new BadRequestException(
      'Cleaning checkout has no payable amount',
    );
  }

  return {
    checkoutId:
      Number(checkout.id),

    customerId:
      Number(checkout.customerId),

    payableAmount,

    checkout,
  };
}

async initiateCustomerCleaningCheckoutPayment(
  customerId: number,
  checkoutId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const source =
    String(
      paymentSource || 'WEB',
    )
      .trim()
      .toUpperCase();

  if (
    source !== 'APP' &&
    source !== 'WEB'
  ) {
    throw new BadRequestException(
      'Invalid payment source',
    );
  }

  const details =
    await this
      .validateCustomerCleaningCheckoutPaymentLaunch(
        customerId,
        checkoutId,
      );

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: Number(customerId),
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  return this.iciciPaymentService
    .initiateCustomerCleaningPayment({
      merchantAccount:
        IciciMerchantAccount.SOLARS,

      purpose:
        IciciPaymentPurpose
          .CUSTOMER_CLEANING,

      referenceId:
        Number(details.checkoutId),

      customerId:
        Number(customerId),

      amount:
        Number(
          details.payableAmount,
        ),

      customerName:
        String(
          customer.customerName ||
          customer.customerCode ||
          `Customer ${customerId}`,
        ),

      returnUrl,

      paymentSource:
        source as
          | 'APP'
          | 'WEB',
    });
}

async initiateCustomerAfterSalesCheckoutPayment(
  customerId: number,
  checkoutId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const source =
    String(
      paymentSource || 'WEB',
    )
      .trim()
      .toUpperCase();

  if (
    source !== 'APP' &&
    source !== 'WEB'
  ) {
    throw new BadRequestException(
      'Invalid payment source',
    );
  }

  /*
   * Re-read the checkout immediately before
   * ICICI initiation.
   *
   * servicePrice was snapshotted server-side
   * when the customer prepared the request.
   */
  const details =
    await this
      .validateCustomerAfterSalesCheckoutPaymentLaunch(
        customerId,
        checkoutId,
      );

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: Number(customerId),
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  return this.iciciPaymentService
    .initiateCustomerAfterSalesPayment({
      merchantAccount:
        IciciMerchantAccount.SOLARS,

      purpose:
        IciciPaymentPurpose
          .CUSTOMER_AFTER_SALES,

      /*
       * New After-Sales flow:
       * referenceId is checkout.id.
       */
      referenceId:
        Number(details.checkoutId),

      customerId:
        Number(customerId),

      amount:
        Number(
          details.payableAmount,
        ),

      customerName:
        String(
          customer.customerName ||
          customer.customerCode ||
          `Customer ${customerId}`,
        ),

      returnUrl,

      paymentSource:
        source as
          | 'APP'
          | 'WEB',

      afterSalesFlow:
  'CHECKOUT',
    });
}

async initiateCustomerAfterSalesPayment(
  customerId: number,
  requestId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const source =
    String(
      paymentSource || 'WEB',
    )
      .trim()
      .toUpperCase();

  if (
    source !== 'APP' &&
    source !== 'WEB'
  ) {
    throw new BadRequestException(
      'Invalid payment source',
    );
  }

  /*
   * Re-read immediately before ICICI
   * initiation.
   *
   * CustomerAfterSalesRequest.servicePrice
   * is the authoritative snapshotted amount.
   */
  const details =
    await this
      .getCustomerAfterSalesPaymentDetails(
        customerId,
        requestId,
      );

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: Number(customerId),
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  return this.iciciPaymentService
    .initiateCustomerAfterSalesPayment({
      merchantAccount:
        IciciMerchantAccount.SOLARS,

      purpose:
        IciciPaymentPurpose
          .CUSTOMER_AFTER_SALES,

      /*
       * CUSTOMER_AFTER_SALES referenceId means
       * CustomerAfterSalesRequest.id.
       */
      referenceId:
        Number(details.request.id),

      customerId:
        Number(customerId),

      /*
       * Customer cannot choose this amount.
       * It comes from the request snapshot.
       */
      amount:
        Number(
          details.payableAmount,
        ),

      customerName:
        String(
          (customer as any).name ||
          (customer as any).customerName ||
          details.request.customerName ||
          '',
        ).trim() ||
        'Customer',

      returnUrl,

      paymentSource:
        source as
          | 'APP'
          | 'WEB',
    });
}

async validateCustomerInsurancePaymentLaunch(
  customerId: number,
  requestId: number,
) {
  const details =
    await this
      .getCustomerInsurancePaymentDetails(
        customerId,
        requestId,
      );

  return {
    requestId:
      Number(details.request.id),

    payableAmount:
      Number(details.payableAmount),
  };
}

async initiateCustomerInsurancePayment(
  customerId: number,
  requestId: number,
  returnUrl: string,
  paymentSource: 'APP' | 'WEB' = 'WEB',
) {
  const source =
    String(
      paymentSource || 'WEB',
    )
      .trim()
      .toUpperCase();

  if (
    source !== 'APP' &&
    source !== 'WEB'
  ) {
    throw new BadRequestException(
      'Invalid payment source',
    );
  }

  /*
   * Re-read immediately before ICICI
   * initiation. The request snapshot is
   * authoritative for the payable amount.
   */
  const details =
    await this
      .getCustomerInsurancePaymentDetails(
        customerId,
        requestId,
      );

  const customer =
    await this.customerRepository.findOne({
      where: {
        id: Number(customerId),
        isHidden: false,
      } as any,
    });

  if (!customer) {
    throw new NotFoundException(
      'Customer not found',
    );
  }

  return this.iciciPaymentService
    .initiateCustomerInsurancePayment({
      merchantAccount:
        IciciMerchantAccount.SOLARS,

      purpose:
        IciciPaymentPurpose
          .CUSTOMER_INSURANCE,

      /*
       * CUSTOMER_INSURANCE referenceId means
       * ProjectInsuranceRequest.id.
       */
      referenceId:
        Number(details.request.id),

      customerId:
        Number(customerId),

      /*
       * Customer cannot choose this amount.
       * It is the price snapshot stored when
       * the insurance request was created.
       */
      amount:
        Number(
          details.payableAmount,
        ),

      customerName:
        String(
          (customer as any).name ||
          (details.request as any)
            ?.customerName ||
          '',
        ).trim() ||
        undefined,

      customerEmail:
        String(
          (customer as any).email ||
          (details.request as any)
            ?.customerEmail ||
          '',
        ).trim() ||
        undefined,

      customerMobile:
        String(
          (customer as any).phone ||
          (customer as any).mobile ||
          (details.request as any)
            ?.customerPhone ||
          '',
        ).trim() ||
        undefined,

      returnUrl,

      businessSettlementType:
        'CUSTOMER_INSURANCE',

      paymentSource:
        source as
          | 'APP'
          | 'WEB',
    });
}

async createMyInsuranceRequest(
  body: any,
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  const projectId =
    Number(
      body?.projectId ||
        0,
    );

  const project =
    await this
      .getCustomerCompletedProject(
        customerId,
        projectId,
      );

  const insurancePlanId =
    Number(
      body?.insurancePlanId ||
        0,
    );

  if (!insurancePlanId) {
    throw new BadRequestException(
      'Please select an insurance plan',
    );
  }

  const plan =
    await this
      .projectInsurancePlanRepository
      .findOne({
        where: {
          id:
            insurancePlanId,

          isHidden:
            false,

          isActive:
            true,
        } as any,
      });

  if (!plan) {
    throw new NotFoundException(
      'Insurance plan is not available',
    );
  }

  const existingRequest =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          projectId:
            project.id,

          customerId,

          requestType:
            ProjectInsuranceRequestType
              .NEW,

          status:
            ProjectInsuranceRequestStatus
              .PENDING,

          isHidden:
            false,
        } as any,
      });

  if (existingRequest) {
    throw new BadRequestException(
      'A pending insurance request already exists for this project',
    );
  }

  const request =
  this
    .projectInsuranceRequestRepository
    .create({
      projectId:
        project.id,

      customerId,

      source:
        ProjectInsuranceRequestSource
          .CUSTOMER,

      payableAmount:
        Number(
          plan.price || 0,
        ),

      paymentStatus:
        ProjectInsurancePaymentStatus
          .PENDING,

      customerCode:
          (project as any)
            .customerCode ||
          undefined,

        customerName:
          (project as any)
            .customerName ||
          undefined,

        customerPhone:
          (project as any)
            .customerPhone ||
          undefined,

        insurancePlanId:
          plan.id,

        requestType:
          ProjectInsuranceRequestType
            .NEW,

        status:
          ProjectInsuranceRequestStatus
            .PENDING,

        customerRemarks:
          String(
            body
              ?.customerRemarks ||
              body?.remarks ||
              '',
          ).trim() ||
          undefined,

        isHidden:
          false,
      });

  const saved =
    await this
      .projectInsuranceRequestRepository
      .save(
        request,
      );

  await this
    .notificationRepository
    .save(
      this
        .notificationRepository
        .create({
          customerId,

          customerCode:
            (project as any)
              .customerCode ||
            '',

          projectId:
            project.id,

          notificationType:
            'INSURANCE_REQUEST',

          title:
            'Insurance Request Submitted',

          message:
            `Your request for ${plan.companyName} ${plan.policyName} has been submitted successfully.`,

          relatedEntityType:
            'PROJECT_INSURANCE_REQUEST',

          relatedEntityId:
            saved.id,
        } as any),
    );

  return {
    message:
      'Insurance request submitted successfully',

    request:
      saved,
  };
}

async createMyInsuranceRenewalRequest(
  insuranceId: number,
  body: any,
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  const insurance =
    await this
      .projectInsuranceRepository
      .findOne({
        where: {
          id:
            insuranceId,

          customerId,

          isHidden:
            false,
        } as any,
      });

  if (!insurance) {
    throw new NotFoundException(
      'Insurance record not found',
    );
  }

  const project =
    await this
      .getCustomerCompletedProject(
        customerId,

        Number(
          insurance.projectId,
        ),
      );

  const selectedPlanId =
    Number(
      body?.insurancePlanId ||
        insurance.insurancePlanId ||
        0,
    );

  let selectedPlan:
  ProjectInsurancePlan | null =
  null;

if (
  selectedPlanId
) {
  selectedPlan =
    await this
      .projectInsurancePlanRepository
      .findOne({
        where: {
          id:
            selectedPlanId,

          isHidden:
            false,

          isActive:
            true,
        } as any,
      });

  if (!selectedPlan) {
    throw new NotFoundException(
      'Selected insurance plan is not available',
    );
  }
}

  const duplicate =
    await this
      .projectInsuranceRequestRepository
      .findOne({
        where: {
          projectId:
            project.id,

          customerId,

          existingInsuranceId:
            insurance.id,

          requestType:
            ProjectInsuranceRequestType
              .RENEWAL,

          status:
            ProjectInsuranceRequestStatus
              .PENDING,

          isHidden:
            false,
        } as any,
      });

  if (duplicate) {
    throw new BadRequestException(
      'A renewal request is already pending for this policy',
    );
  }

  const request =
  this
    .projectInsuranceRequestRepository
    .create({
      projectId:
        project.id,

      customerId,

      source:
        ProjectInsuranceRequestSource
          .CUSTOMER,

      payableAmount:
        Number(
          selectedPlan?.price ||
            insurance.policyCost ||
            0,
        ),

      paymentStatus:
        ProjectInsurancePaymentStatus
          .PENDING,

      customerCode:
          insurance.customerCode ||
          undefined,

        customerName:
          insurance.customerName ||
          undefined,

        customerPhone:
          insurance.customerPhone ||
          undefined,

        insurancePlanId:
          selectedPlanId ||
          undefined,

        existingInsuranceId:
          insurance.id,

        requestType:
          ProjectInsuranceRequestType
            .RENEWAL,

        status:
          ProjectInsuranceRequestStatus
            .PENDING,

        customerRemarks:
          String(
            body
              ?.customerRemarks ||
              body?.remarks ||
              '',
          ).trim() ||
          undefined,

        isHidden:
          false,
      });

  const saved =
    await this
      .projectInsuranceRequestRepository
      .save(
        request,
      );

  /*
   * Make the policy visibly show
   * that renewal has been requested.
   */
  if (
    insurance.status ===
    'ACTIVE'
  ) {
    (insurance as any)
      .status =
      'RENEWAL_REQUESTED';

    await this
      .projectInsuranceRepository
      .save(
        insurance,
      );
  }

  await this
    .notificationRepository
    .save(
      this
        .notificationRepository
        .create({
          customerId,

          customerCode:
            insurance.customerCode ||
            '',

          projectId:
            project.id,

          notificationType:
            'INSURANCE_RENEWAL_REQUEST',

          title:
            'Insurance Renewal Requested',

          message:
            'Your insurance renewal request has been submitted successfully.',

          relatedEntityType:
            'PROJECT_INSURANCE_REQUEST',

          relatedEntityId:
            saved.id,
        } as any),
    );

  return {
    message:
      'Insurance renewal request submitted successfully',

    request:
      saved,
  };
}

async uploadMyInsuranceDocuments(
  insuranceId: number,
  files: any[],
  body: any,
  user: any,
) {
  const customerId =
    this.getPortalCustomerId(
      user,
    );

  if (
    !Array.isArray(files) ||
    files.length === 0
  ) {
    throw new BadRequestException(
      'Please select at least one insurance document',
    );
  }

  const insurance =
    await this.projectInsuranceRepository.findOne({
      where: {
        id: insuranceId,
        customerId,
        isHidden: false,
      } as any,
    });

  if (!insurance) {
    throw new NotFoundException(
      'Insurance record not found',
    );
  }

  /*
   * Confirms:
   * 1. project belongs to logged-in customer
   * 2. project is COMPLETED
   */
  await this.getCustomerCompletedProject(
    customerId,
    Number(
      insurance.projectId,
    ),
  );

  const allowedTypes = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
  ];

  const maximumSize =
    12 * 1024 * 1024;

  const requestedType =
    String(
      body?.documentType ||
        'OTHER',
    )
      .trim()
      .toUpperCase();

  /*
   * Customer should not upload files
   * pretending to be an insurer-issued
   * POLICY / INVOICE.
   *
   * Staff can still upload those from CRM.
   */
  const allowedCustomerDocumentTypes = [
    'CLAIM_DOCUMENT',
    'RENEWAL_DOCUMENT',
    'OTHER',
  ];

  if (
    !allowedCustomerDocumentTypes.includes(
      requestedType,
    )
  ) {
    throw new BadRequestException(
      'Invalid customer insurance document type',
    );
  }

  const supabaseUrl =
    process.env.SUPABASE_URL;

  const serviceKey =
    process.env
      .SUPABASE_SERVICE_ROLE_KEY;

  const bucket =
    process.env
      .SUPABASE_PROJECT_DOCUMENTS_BUCKET ||
    'project-documents';

  if (
    !supabaseUrl ||
    !serviceKey
  ) {
    throw new BadRequestException(
      'Supabase storage is not configured',
    );
  }

  const supabase =
    createClient(
      supabaseUrl,
      serviceKey,
    );

  const savedDocuments: any[] =
    [];

  for (
    const file of files
  ) {
    if (!file) {
      continue;
    }

    const mimeType =
      String(
        file.mimetype ||
          '',
      );

    if (
      !allowedTypes.includes(
        mimeType,
      )
    ) {
      throw new BadRequestException(
        'Only PDF, JPG, PNG and WEBP files are allowed',
      );
    }

    if (
      Number(
        file.size || 0,
      ) > maximumSize
    ) {
      throw new BadRequestException(
        'Each insurance document must be less than 12 MB',
      );
    }

    const originalName =
      String(
        file.originalname ||
          'insurance-document',
      );

    const extension =
      originalName.includes(
        '.',
      )
        ? originalName
            .split('.')
            .pop()
        : mimeType
            .split('/')[1] ||
          'file';

    const safeExtension =
      String(
        extension ||
          'file',
      ).replace(
        /[^a-zA-Z0-9]/g,
        '',
      );

    const filePath =
      `insurance/project-${insurance.projectId}/insurance-${insurance.id}/customer-${customerId}/${Date.now()}-${randomUUID()}.${safeExtension}`;

    const uploadResult =
      await supabase.storage
        .from(bucket)
        .upload(
          filePath,
          file.buffer,
          {
            contentType:
              mimeType,

            upsert:
              false,
          },
        );

    if (
      uploadResult.error
    ) {
      throw new BadRequestException(
        uploadResult
          .error.message,
      );
    }

    const publicUrlResult =
      supabase.storage
        .from(bucket)
        .getPublicUrl(
          filePath,
        );

    const document =
      this
        .projectInsuranceDocumentRepository
        .create({
          insuranceId:
            insurance.id,

          documentType:
            requestedType as any,

          fileName:
            originalName,

          fileUrl:
            publicUrlResult
              .data.publicUrl,

          mimeType,

          fileSize:
            Number(
              file.size || 0,
            ),

          /*
           * Customer obviously needs to
           * continue seeing their upload.
           */
          visibleToCustomer:
            true,

          isHidden:
            false,

          uploadedBy:
            customerId,

          uploadedByName:
            `Customer Portal${
              insurance.customerName
                ? ` - ${insurance.customerName}`
                : ''
            }`,
        } as any);

    const saved =
      await this
        .projectInsuranceDocumentRepository
        .save(
          document,
        );

    savedDocuments.push(
      saved,
    );
  }

  return {
    message:
      `${savedDocuments.length} insurance document(s) uploaded successfully`,

    documents:
      savedDocuments,
  };
}

async createCustomerAnnouncement(
  body: any,
  user: any,
) {
  const title =
    String(
      body?.title || '',
    ).trim();

  const message =
    String(
      body?.message || '',
    ).trim();

  if (!title) {
    throw new BadRequestException(
      'Announcement title is required',
    );
  }

  if (!message) {
    throw new BadRequestException(
      'Announcement message is required',
    );
  }

  const audienceType =
    String(
      body?.audienceType ||
        CustomerAnnouncementAudienceType.ALL,
    ).trim() as CustomerAnnouncementAudienceType;

  if (
    !Object.values(
      CustomerAnnouncementAudienceType,
    ).includes(
      audienceType,
    )
  ) {
    throw new BadRequestException(
      'Invalid customer announcement audience',
    );
  }

  const publishType =
    String(
      body?.publishType ||
        CustomerAnnouncementPublishType.NOW,
    ).trim() as CustomerAnnouncementPublishType;

  if (
    !Object.values(
      CustomerAnnouncementPublishType,
    ).includes(
      publishType,
    )
  ) {
    throw new BadRequestException(
      'Invalid publish type',
    );
  }

  const cities =
    Array.isArray(body?.cities)
      ? body.cities
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : [];

  const branches =
    Array.isArray(body?.branches)
      ? body.branches
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : [];

  const projectStatuses =
    Array.isArray(
      body?.projectStatuses,
    )
      ? body.projectStatuses
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : [];

  const specificCustomerIds =
    Array.isArray(
      body?.specificCustomerIds,
    )
      ? body.specificCustomerIds
          .map((item: any) =>
            Number(item),
          )
          .filter(
            (item: number) =>
              Number.isInteger(item) &&
              item > 0,
          )
      : [];

  if (
    audienceType ===
      CustomerAnnouncementAudienceType.SPECIFIC_CUSTOMERS &&
    specificCustomerIds.length === 0
  ) {
    throw new BadRequestException(
      'Please select at least one customer',
    );
  }

  let publishAt: Date | undefined =
    undefined;

  if (
    publishType ===
    CustomerAnnouncementPublishType.SCHEDULED
  ) {
    if (!body?.publishAt) {
      throw new BadRequestException(
        'Publish date and time are required',
      );
    }

    publishAt =
      new Date(
        body.publishAt,
      );

    if (
      Number.isNaN(
        publishAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid publish date and time',
      );
    }
  } else {
    publishAt =
      new Date();
  }

  let expiresAt: Date | undefined =
    undefined;

  if (body?.expiresAt) {
    expiresAt =
      new Date(
        body.expiresAt,
      );

    if (
      Number.isNaN(
        expiresAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid expiry date and time',
      );
    }
  }

  const announcement =
    this.customerAnnouncementRepository.create({
      title,
      message,
      audienceType,
      cities,
      branches,
      projectStatuses,
      specificCustomerIds,
      popupRequired:
        body?.popupRequired !== false,
      pushRequired:
        body?.pushRequired !== false,
      publishType,
publishAt,

publishedAt:
  publishType ===
  CustomerAnnouncementPublishType.NOW
    ? new Date()
    : undefined,

expiresAt,
      isActive: true,
      isHidden: false,

      createdBy:
        user?.id ||
        user?.userId ||
        null,

      createdByName:
        user?.name ||
        user?.email ||
        '',

      createdByRole:
        Array.isArray(
          user?.roles,
        )
          ? user.roles.join(', ')
          : String(
              user?.role ||
                '',
            ),
    });

  const savedAnnouncement =
    await this.customerAnnouncementRepository.save(
      announcement,
    );

  const recipients =
    await this.resolveCustomerAnnouncementRecipients(
      savedAnnouncement,
    );

  if (
  publishType ===
  CustomerAnnouncementPublishType.NOW
) {
  await this.deliverCustomerAnnouncementNotifications(
    savedAnnouncement,
    recipients,
  );
}

  return {
    message:
      publishType ===
      CustomerAnnouncementPublishType.NOW
        ? 'Customer announcement published successfully'
        : 'Customer announcement scheduled successfully',

    announcement:
      savedAnnouncement,

    recipientCount:
      recipients.length,
  };
}

private async resolveCustomerAnnouncementRecipients(
  announcement: CustomerAnnouncement,
) {
  const qb =
    this.customerRepository
      .createQueryBuilder(
        'customer',
      )
      .where(
        'customer.isHidden = false',
      )
      .andWhere(
        'customer.isPortalEnabled = true',
      );

  if (
    announcement
      .audienceType ===
    CustomerAnnouncementAudienceType.SPECIFIC_CUSTOMERS
  ) {
    if (
      !Array.isArray(
        announcement.specificCustomerIds,
      ) ||
      announcement.specificCustomerIds.length === 0
    ) {
      return [];
    }

    qb.andWhere(
      'customer.id IN (:...specificCustomerIds)',
      {
        specificCustomerIds:
          announcement.specificCustomerIds,
      },
    );
  }

  if (
    Array.isArray(
      announcement.cities,
    ) &&
    announcement.cities.length > 0
  ) {
    qb.andWhere(
      'LOWER(customer.city) IN (:...cities)',
      {
        cities:
          announcement.cities.map(
            (city) =>
              String(city)
                .trim()
                .toLowerCase(),
          ),
      },
    );
  }

  if (
    Array.isArray(
      announcement.branches,
    ) &&
    announcement.branches.length > 0
  ) {
    qb.andWhere(
      'LOWER(customer.branchName) IN (:...branches)',
      {
        branches:
          announcement.branches.map(
            (branch) =>
              String(branch)
                .trim()
                .toLowerCase(),
          ),
      },
    );
  }

  const customers =
    await qb.getMany();

  if (
    announcement.audienceType ===
      CustomerAnnouncementAudienceType.ALL ||
    announcement.audienceType ===
      CustomerAnnouncementAudienceType.SPECIFIC_CUSTOMERS
  ) {
    return this.filterCustomersByProjectStatus(
      customers,
      announcement.projectStatuses,
    );
  }

  const customerIds =
    customers.map(
      (customer) =>
        Number(
          customer.id,
        ),
    );

  if (
    customerIds.length === 0
  ) {
    return [];
  }

  const projects =
    await this.projectRepository
      .createQueryBuilder(
        'project',
      )
      .where(
        'project.customerId IN (:...customerIds)',
        {
          customerIds,
        },
      )
      .andWhere(
        'project.isHidden = false',
      )
      .orderBy(
        'project.createdAt',
        'DESC',
      )
      .getMany();

  const projectMap =
    new Map<
      number,
      Project[]
    >();

  for (
    const project of projects
  ) {
    const customerId =
      Number(
        project.customerId,
      );

    if (
      !projectMap.has(
        customerId,
      )
    ) {
      projectMap.set(
        customerId,
        [],
      );
    }

    projectMap
      .get(customerId)!
      .push(project);
  }

  const filteredCustomers =
    customers.filter(
      (customer) => {
        const customerProjects =
          projectMap.get(
            Number(
              customer.id,
            ),
          ) || [];

        const hasActiveProject =
          customerProjects.some(
            (project: any) =>
              project.status !==
              'COMPLETED',
          );

        const hasCompletedProject =
          customerProjects.some(
            (project: any) =>
              project.status ===
              'COMPLETED',
          );

        if (
          announcement
            .audienceType ===
          CustomerAnnouncementAudienceType.RUNNING_PROJECT
        ) {
          return hasActiveProject;
        }

        if (
          announcement
            .audienceType ===
          CustomerAnnouncementAudienceType.AFTER_SALES
        ) {
          return (
            !hasActiveProject &&
            hasCompletedProject
          );
        }

        if (
          announcement
            .audienceType ===
          CustomerAnnouncementAudienceType.WITHOUT_PROJECT
        ) {
          return (
            customerProjects.length ===
            0
          );
        }

        return false;
      },
    );

  return this.filterCustomersByProjectStatus(
    filteredCustomers,
    announcement.projectStatuses,
    projectMap,
  );
}

@Cron('0 * * * * *')
async publishDueCustomerAnnouncements() {
  const now = new Date();

  const announcements =
    await this.customerAnnouncementRepository
      .createQueryBuilder('announcement')
      .where(
        'announcement.publishType = :publishType',
        {
          publishType:
            CustomerAnnouncementPublishType.SCHEDULED,
        },
      )
      .andWhere(
        'announcement.publishAt IS NOT NULL',
      )
      .andWhere(
        'announcement.publishAt <= :now',
        {
          now,
        },
      )
      .andWhere(
        'announcement.publishedAt IS NULL',
      )
      .andWhere(
        'announcement.isActive = true',
      )
      .andWhere(
        'announcement.isHidden = false',
      )
      .andWhere(
        `
        (
          announcement.expiresAt IS NULL
          OR announcement.expiresAt > :now
        )
        `,
        {
          now,
        },
      )
      .orderBy(
        'announcement.publishAt',
        'ASC',
      )
      .getMany();

  for (
    const announcement of announcements
  ) {
    try {
      const recipients =
        await this.resolveCustomerAnnouncementRecipients(
          announcement,
        );

      await this.deliverCustomerAnnouncementNotifications(
  announcement,
  recipients,
);

      announcement.publishedAt =
        new Date();

      await this.customerAnnouncementRepository.save(
        announcement,
      );

      console.log(
        `Customer announcement ${announcement.id} published to ${recipients.length} recipient(s)`,
      );
    } catch (error) {
      console.error(
        `Failed to publish customer announcement ${announcement.id}:`,
        error,
      );
    }
  }
}

private async filterCustomersByProjectStatus(
  customers: Customer[],
  projectStatuses?: string[],
  existingProjectMap?: Map<
    number,
    Project[]
  >,
) {
  if (
    !Array.isArray(
      projectStatuses,
    ) ||
    projectStatuses.length === 0
  ) {
    return customers;
  }

  const customerIds =
    customers.map(
      (customer) =>
        Number(
          customer.id,
        ),
    );

  if (
    customerIds.length === 0
  ) {
    return [];
  }

  let projectMap =
    existingProjectMap;

  if (!projectMap) {
    const projects =
      await this.projectRepository
        .createQueryBuilder(
          'project',
        )
        .where(
          'project.customerId IN (:...customerIds)',
          {
            customerIds,
          },
        )
        .andWhere(
          'project.isHidden = false',
        )
        .getMany();

    projectMap =
      new Map<
        number,
        Project[]
      >();

    for (
      const project of projects
    ) {
      const customerId =
        Number(
          project.customerId,
        );

      if (
        !projectMap.has(
          customerId,
        )
      ) {
        projectMap.set(
          customerId,
          [],
        );
      }

      projectMap
        .get(customerId)!
        .push(project);
    }
  }

  const allowedStatuses =
    projectStatuses.map(
      (status) =>
        String(status)
          .trim()
          .toUpperCase(),
    );

  return customers.filter(
    (customer) => {
      const customerProjects =
        projectMap?.get(
          Number(
            customer.id,
          ),
        ) || [];

      return customerProjects.some(
        (project: any) =>
          allowedStatuses.includes(
            String(
              project.status ||
                '',
            ).toUpperCase(),
          ),
      );
    },
  );
}

private async createCustomerAnnouncementDelivery(
  announcement: CustomerAnnouncement,
  customer: Customer,
) {
  const existing =
    await this.customerAnnouncementDeliveryRepository.findOne({
      where: {
        announcementId:
          announcement.id,
        customerId:
          customer.id,
      },
    });

  if (existing) {
    return existing;
  }

  const project =
    await this.projectRepository.findOne({
      where: {
        customerId:
          customer.id,
        isHidden:
          false,
      } as any,

      order: {
        createdAt:
          'DESC',
      } as any,
    });

  const delivery =
    this.customerAnnouncementDeliveryRepository.create({
      announcementId:
        announcement.id,

      customerId:
        customer.id,

      projectId:
        project?.id ||
        undefined,

      pushSent:
        false,

      deliveredAt:
        new Date(),
    });

  const savedDelivery =
    await this.customerAnnouncementDeliveryRepository.save(
      delivery,
    );

  await this.createCustomerNotification({
    customerId:
      customer.id,

    customerCode:
      customer.customerCode ||
      '',

    projectId:
      project?.id ||
      null,

    notificationType:
      'GENERAL',

    title:
      announcement.title,

    message:
      announcement.message,

    relatedEntityType:
      'CUSTOMER_ANNOUNCEMENT',

    relatedEntityId:
      announcement.id,
  });

  return savedDelivery;
}

private async deliverCustomerAnnouncementNotifications(
  announcement: CustomerAnnouncement,
  customers: Customer[],
) {
  if (customers.length === 0) {
    return;
  }

  const customerIds =
    customers.map(
      (customer) =>
        Number(customer.id),
    );

    const activeDeviceTokens =
  await this.portalDeviceTokenRepository
    .createQueryBuilder(
      'deviceToken',
    )
    .where(
      'deviceToken.portalType = :portalType',
      {
        portalType:
          PortalDeviceType.CUSTOMER,
      },
    )
    .andWhere(
      'deviceToken.portalUserId IN (:...customerIds)',
      {
        customerIds,
      },
    )
    .andWhere(
      'deviceToken.isActive = true',
    )
    .getMany();

const deviceTokensByCustomer =
  new Map<
    number,
    PortalDeviceToken[]
  >();

for (
  const deviceToken of activeDeviceTokens
) {
  const customerId =
    Number(
      deviceToken.portalUserId,
    );

  const existingTokens =
    deviceTokensByCustomer.get(
      customerId,
    ) || [];

  existingTokens.push(
    deviceToken,
  );

  deviceTokensByCustomer.set(
    customerId,
    existingTokens,
  );
}

  /*
   * Fetch existing deliveries once.
   * This preserves duplicate protection
   * without one query per customer.
   */
  const existingDeliveries =
    await this
      .customerAnnouncementDeliveryRepository
      .createQueryBuilder('delivery')
      .where(
        'delivery.announcementId = :announcementId',
        {
          announcementId:
            announcement.id,
        },
      )
      .andWhere(
        'delivery.customerId IN (:...customerIds)',
        {
          customerIds,
        },
      )
      .getMany();

  const existingCustomerIds =
    new Set(
      existingDeliveries.map(
        (delivery) =>
          Number(
            delivery.customerId,
          ),
      ),
    );

  const pendingCustomers =
    customers.filter(
      (customer) =>
        !existingCustomerIds.has(
          Number(customer.id),
        ),
    );

  if (
    pendingCustomers.length === 0
  ) {
    return;
  }

  const pendingCustomerIds =
    pendingCustomers.map(
      (customer) =>
        Number(customer.id),
    );

  /*
   * Fetch all projects in one query.
   * Ordering lets us keep only the latest
   * project for each customer.
   */
  const projects =
    await this.projectRepository
      .createQueryBuilder('project')
      .where(
        'project.customerId IN (:...customerIds)',
        {
          customerIds:
            pendingCustomerIds,
        },
      )
      .andWhere(
        'project.isHidden = false',
      )
      .orderBy(
        'project.customerId',
        'ASC',
      )
      .addOrderBy(
        'project.createdAt',
        'DESC',
      )
      .getMany();

  const latestProjectByCustomer =
    new Map<number, Project>();

  for (const project of projects) {
    const customerId =
      Number(
        project.customerId,
      );

    if (
      !latestProjectByCustomer.has(
        customerId,
      )
    ) {
      latestProjectByCustomer.set(
        customerId,
        project,
      );
    }
  }

  /*
   * Process writes in moderate chunks.
   * This avoids thousands of concurrent
   * DB operations.
   */
  const chunkSize = 250;

  for (
    let index = 0;
    index < pendingCustomers.length;
    index += chunkSize
  ) {
    const chunk =
      pendingCustomers.slice(
        index,
        index + chunkSize,
      );

    const now =
      new Date();

    const deliveries =
      chunk.map(
        (customer) => {
          const project =
            latestProjectByCustomer.get(
              Number(customer.id),
            );

          return this
            .customerAnnouncementDeliveryRepository
            .create({
              announcementId:
                announcement.id,

              customerId:
                customer.id,

              projectId:
                project?.id ||
                undefined,

              pushSent:
                false,

              deliveredAt:
                now,
            });
        },
      );

    await this
      .customerAnnouncementDeliveryRepository
      .save(
        deliveries,
        {
          chunk: 250,
        },
      );

    const notifications: CustomerNotification[] =
  chunk.map(
    (customer) => {
      const project =
        latestProjectByCustomer.get(
          Number(customer.id),
        );

      const notification =
  new CustomerNotification();

notification.customerId =
  customer.id;

notification.customerCode =
  customer.customerCode ||
  '';

notification.projectId =
  project?.id ||
  0;

notification.notificationType =
  CustomerNotificationType.GENERAL;

notification.title =
  announcement.title;

notification.message =
  announcement.message;

notification.relatedEntityType =
  'CUSTOMER_ANNOUNCEMENT';

notification.relatedEntityId =
  announcement.id;

return notification;
    },
  );

    await this
      .notificationRepository
      .save(
        notifications,
        {
          chunk: 250,
        },
      );

      if (
  announcement.pushRequired
) {
  const pushSuccessfulCustomerIds:
    number[] = [];

  for (const customer of chunk) {
    const customerTokens =
      deviceTokensByCustomer.get(
        Number(customer.id),
      ) || [];

    if (
      customerTokens.length === 0
    ) {
      continue;
    }

    let customerPushSent =
      false;

    for (
      const deviceToken of customerTokens
    ) {
      try {
        await this.pushNotificationService.sendToToken(
          deviceToken.fcmToken,
          announcement.title,
          announcement.message,
          {
            relatedEntityType:
              'CUSTOMER_ANNOUNCEMENT',
            relatedEntityId:
              String(
                announcement.id,
              ),
          },
        );

        customerPushSent =
          true;
      } catch (error) {
        console.error(
          `Failed to send customer announcement push for announcement ${announcement.id}, customer ${customer.id}:`,
          error,
        );
      }
    }

    if (customerPushSent) {
      pushSuccessfulCustomerIds.push(
        Number(customer.id),
      );
    }
  }

  if (
    pushSuccessfulCustomerIds.length >
    0
  ) {
    await this
      .customerAnnouncementDeliveryRepository
      .createQueryBuilder()
      .update(
        CustomerAnnouncementDelivery,
      )
      .set({
        pushSent:
          true,
        pushSentAt:
          new Date(),
      })
      .where(
        'announcementId = :announcementId',
        {
          announcementId:
            announcement.id,
        },
      )
      .andWhere(
        'customerId IN (:...customerIds)',
        {
          customerIds:
            pushSuccessfulCustomerIds,
        },
      )
      .execute();
  }
}
  }
}

async listCustomerAnnouncements(
  query: any,
) {
  const page =
    Math.max(
      Number(
        query?.page || 1,
      ),
      1,
    );

  const limit =
    Math.min(
      Math.max(
        Number(
          query?.limit || 20,
        ),
        1,
      ),
      100,
    );

  const skip =
    (page - 1) *
    limit;

  const qb =
    this.customerAnnouncementRepository
      .createQueryBuilder(
        'announcement',
      )
      .orderBy(
        'announcement.createdAt',
        'DESC',
      );

  if (
    query?.showHidden ===
    'true'
  ) {
    qb.where(
      'announcement.isHidden = true',
    );
  } else {
    qb.where(
      'announcement.isHidden = false',
    );
  }

  if (query?.audienceType) {
    qb.andWhere(
      'announcement.audienceType = :audienceType',
      {
        audienceType:
          query.audienceType,
      },
    );
  }

  if (query?.publishType) {
    qb.andWhere(
      'announcement.publishType = :publishType',
      {
        publishType:
          query.publishType,
      },
    );
  }

  if (query?.search) {
    const search =
      `%${String(
        query.search,
      )
        .trim()
        .toLowerCase()}%`;

    qb.andWhere(
      `
      LOWER(announcement.title)
        LIKE :search
      OR LOWER(announcement.message)
        LIKE :search
      `,
      {
        search,
      },
    );
  }

  qb.skip(skip)
    .take(limit);

  const [
    data,
    total,
  ] =
    await qb.getManyAndCount();

  return {
    data,
    total,
    page,
    limit,
    totalPages:
      Math.ceil(
        total / limit,
      ) || 1,
  };
}

async updateCustomerAnnouncement(
  id: number,
  body: any,
) {
  const announcement =
    await this.customerAnnouncementRepository.findOne({
      where: {
        id,
        isHidden: false,
      },
    });

  if (!announcement) {
    throw new NotFoundException(
      'Customer announcement not found',
    );
  }

  if (announcement.publishedAt) {
    throw new BadRequestException(
      'Published announcements cannot be edited',
    );
  }

  const title =
    String(
      body?.title ?? announcement.title,
    ).trim();

  const message =
    String(
      body?.message ?? announcement.message,
    ).trim();

  if (!title) {
    throw new BadRequestException(
      'Announcement title is required',
    );
  }

  if (!message) {
    throw new BadRequestException(
      'Announcement message is required',
    );
  }

  const audienceType =
    String(
      body?.audienceType ??
        announcement.audienceType,
    ).trim() as CustomerAnnouncementAudienceType;

  if (
    !Object.values(
      CustomerAnnouncementAudienceType,
    ).includes(audienceType)
  ) {
    throw new BadRequestException(
      'Invalid customer announcement audience',
    );
  }

  const cities =
    Array.isArray(body?.cities)
      ? body.cities
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : announcement.cities || [];

  const branches =
    Array.isArray(body?.branches)
      ? body.branches
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : announcement.branches || [];

  const projectStatuses =
    Array.isArray(body?.projectStatuses)
      ? body.projectStatuses
          .map((item: any) =>
            String(item || '').trim(),
          )
          .filter(Boolean)
      : announcement.projectStatuses || [];

  const specificCustomerIds =
    Array.isArray(
      body?.specificCustomerIds,
    )
      ? body.specificCustomerIds
          .map((item: any) =>
            Number(item),
          )
          .filter(
            (item: number) =>
              Number.isInteger(item) &&
              item > 0,
          )
      : announcement.specificCustomerIds || [];

  if (
    audienceType ===
      CustomerAnnouncementAudienceType.SPECIFIC_CUSTOMERS &&
    specificCustomerIds.length === 0
  ) {
    throw new BadRequestException(
      'Please select at least one customer',
    );
  }

  let publishAt =
    announcement.publishAt;

  if (body?.publishAt !== undefined) {
    if (!body.publishAt) {
      throw new BadRequestException(
        'Publish date and time are required',
      );
    }

    publishAt =
      new Date(
        body.publishAt,
      );

    if (
      Number.isNaN(
        publishAt.getTime(),
      )
    ) {
      throw new BadRequestException(
        'Invalid publish date and time',
      );
    }

    if (
      publishAt.getTime() <=
      Date.now()
    ) {
      throw new BadRequestException(
        'Scheduled publish time must be in the future',
      );
    }
  }

  announcement.title =
    title;

  announcement.message =
    message;

  announcement.audienceType =
    audienceType;

  announcement.cities =
    cities;

  announcement.branches =
    branches;

  announcement.projectStatuses =
    projectStatuses;

  announcement.specificCustomerIds =
    specificCustomerIds;

  announcement.popupRequired =
    body?.popupRequired !== undefined
      ? body.popupRequired !== false
      : announcement.popupRequired;

  announcement.pushRequired =
    body?.pushRequired !== undefined
      ? body.pushRequired !== false
      : announcement.pushRequired;

  announcement.publishAt =
    publishAt;

  return this.customerAnnouncementRepository.save(
    announcement,
  );
}

async hideCustomerAnnouncement(
  id: number,
) {
  const announcement =
    await this.customerAnnouncementRepository.findOne({
      where: {
        id,
      },
    });

  if (!announcement) {
    throw new NotFoundException(
      'Customer announcement not found',
    );
  }

  if (announcement.isHidden) {
    return {
      message:
        'Customer announcement is already hidden',
      announcement,
    };
  }

  announcement.isHidden =
    true;

  announcement.isActive =
    false;

  const savedAnnouncement =
    await this.customerAnnouncementRepository.save(
      announcement,
    );

  return {
    message:
      'Customer announcement hidden successfully',

    announcement:
      savedAnnouncement,
  };
}
}