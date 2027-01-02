import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { User, UserRole } from '../users/user.entity';

import {
  ProjectExecutionActivity,
  ProjectExecutionActivityStatus,
  ProjectExecutionActivityType,
} from '../project/project-execution-activity.entity';

import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
  WhatsappMessageType,
  WhatsappRecipientType,
} from './whatsapp-message.entity';

import {
  WhatsappAutomation,
  WhatsappAutomationTriggerType,
} from './whatsapp-automation.entity';

import { WhatsappAutomationAudit } from './whatsapp-automation-audit.entity';

import {
  ProjectCustomerConfirmation,
  ProjectCustomerConfirmationStatus,
} from '../project/project-customer-confirmation.entity';

import {
  ProjectCustomerConfirmationHistory,
  ProjectCustomerConfirmationEventType,
} from '../project/project-customer-confirmation-history.entity';


export interface WhatsappSendContext {
  recipientType?: WhatsappRecipientType;
  recipientName?: string;
  automationKey?: string;
  referenceType?: string;
  referenceId?: string | number;
  deduplicationKey?: string;
  flowToken?: string;
}


interface WhatsappAutomationDefinition {
  automationKey: string;
  name: string;
  triggerType: WhatsappAutomationTriggerType;
  recipientType: WhatsappRecipientType;
  templateName: string;
  templateLanguage: string;
  triggerOffsetMinutes?: number | null;
  repeatAfterMinutes?: number | null;
  maxRepeatCount?: number | null;
  description: string;
}

export interface WhatsappAutomationExecution {
  automationKey: string;

  recipientPhone: string;
  recipientName?: string | null;

  referenceType: string;
  referenceId: string | number;

  occurrenceKey?: string;

  flowToken?: string;

  components?: Record<string, unknown>[];

  document?: {
    filename: string;
    generateBuffer: () => Promise<Buffer>;
  };
}

@Injectable()
export class WhatsappService
  implements OnModuleInit
{

  private readonly defaultAutomations: WhatsappAutomationDefinition[] = [

    {
      automationKey: 'CUSTOMER_SITE_VISIT_FEEDBACK',
      name: 'Customer Site Visit Feedback',
      triggerType: WhatsappAutomationTriggerType.EVENT,
      recipientType: WhatsappRecipientType.CUSTOMER,
      templateName: 'customer_site_visit_feedback_hi',
      templateLanguage: 'hi',
      triggerOffsetMinutes: null,
      repeatAfterMinutes: null,
      maxRepeatCount: null,
      description:
        'Request customer satisfaction feedback after a completed site visit and collect the reason for dissatisfaction.',
    },


    {
      automationKey: 'CONTRACTOR_ASSIGNMENT_CONFIRMATION',
      name: 'Contractor Assignment Confirmation',
      triggerType: WhatsappAutomationTriggerType.EVENT,
      recipientType: WhatsappRecipientType.STAFF,
      templateName: 'contractor_assignment_confirmation_hi',
      templateLanguage: 'hi',
      triggerOffsetMinutes: null,
      repeatAfterMinutes: null,
      maxRepeatCount: null,
      description:
        'Notify contractors immediately when work is assigned, collect acceptance or rejection, and record the rejection reason.',
    },
    {
      automationKey: 'CONTRACTOR_SCHEDULED_WORK_REMINDER',
      name: 'Contractor Scheduled Work Reminder',
      triggerType: WhatsappAutomationTriggerType.UPCOMING,
      recipientType: WhatsappRecipientType.STAFF,
      templateName: 'contractor_scheduled_work_reminder_hi',
      templateLanguage: 'hi',
      triggerOffsetMinutes: 1440,
      repeatAfterMinutes: null,
      maxRepeatCount: null,
      description:
        'Remind contractors about accepted and active assignments before or on the scheduled work date.',
    },


  {
    automationKey: 'DEALER_COMPLAINT_RESOLUTION_FEEDBACK',
    name: 'Dealer Complaint Resolution Feedback',
    triggerType: WhatsappAutomationTriggerType.EVENT,
    recipientType: WhatsappRecipientType.DEALER,
    templateName: '_complaint_resolution_feedback_hi',
    templateLanguage: 'hi',
    triggerOffsetMinutes: null,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Request satisfaction feedback from dealers when their complaint is resolved, with an optional reason for dissatisfaction.',
  },


  {
    automationKey: 'STAFF_COMPLAINT_RESOLUTION_FEEDBACK',
    name: 'Staff Complaint Resolution Feedback',
    triggerType: WhatsappAutomationTriggerType.EVENT,
    recipientType: WhatsappRecipientType.STAFF,
    templateName: '_complaint_resolution_feedback_hi',
    templateLanguage: 'hi',
    triggerOffsetMinutes: null,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Request satisfaction feedback from staff when their complaint is resolved, with an optional reason for dissatisfaction.',
  },
  {
    automationKey: 'CUSTOMER_COMPLAINT_RESOLUTION_FEEDBACK',
    name: 'Customer Complaint Resolution Feedback',
    triggerType: WhatsappAutomationTriggerType.EVENT,
    recipientType: WhatsappRecipientType.CUSTOMER,
    templateName: '_complaint_resolution_feedback_hi',
    templateLanguage: 'hi',
    triggerOffsetMinutes: null,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Request satisfaction feedback from customers when their complaint is resolved, with an optional reason for dissatisfaction.',
  },

  {
    automationKey: 'CUSTOMER_PAYMENT_DUE',
    name: 'Customer Payment Due',
    triggerType: WhatsappAutomationTriggerType.UPCOMING,
    recipientType: WhatsappRecipientType.CUSTOMER,
    templateName: 'customer_payment_due',
    templateLanguage: 'en',
    triggerOffsetMinutes: 4320,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Send a WhatsApp reminder when a customer project payment is due.',
  },
  {
  automationKey: 'CUSTOMER_PROJECT_CONFIRMATION',
  name: 'Customer Project Confirmation',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_project_confirmation',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Request customer confirmation of agreed solar project details before physical installation begins.',
},

{
  automationKey: 'CUSTOMER_EXECUTION_RATING_REQUEST',
  name: 'Customer Execution Rating Request',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_execution_rating_request_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Request customer star ratings after structure work, panel installation, or inverter installation is completed.',
},

  {
    automationKey: 'CUSTOMER_PROJECT_UPDATE',
    name: 'Customer Project Update',
    triggerType: WhatsappAutomationTriggerType.EVENT,
    recipientType: WhatsappRecipientType.CUSTOMER,
    templateName: 'customer_project_update',
    templateLanguage: 'en',
    triggerOffsetMinutes: null,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Notify the customer when an important project stage changes.',
  },
  {
    automationKey: 'CUSTOMER_APPOINTMENT_REMINDER',
    name: 'Customer Appointment Reminder',
    triggerType: WhatsappAutomationTriggerType.UPCOMING,
    recipientType: WhatsappRecipientType.CUSTOMER,
    templateName: 'customer_appointment_reminder',
    templateLanguage: 'en',
    triggerOffsetMinutes: 1440,
    repeatAfterMinutes: null,
    maxRepeatCount: null,
    description:
      'Remind the customer before a scheduled meeting or site visit.',
  },
  {
  automationKey: 'MEETING_MANAGER_ASSIGNMENT',
  name: 'Meeting Manager Assignment',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.STAFF,
  templateName: 'meeting_manager_assignment_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify the assigned meeting manager when a meeting is newly assigned or reassigned.',
},
{
  automationKey:
    'MEETING_MANAGER_ASSIGNMENT_RESPONSE',

  name:
    'Meeting Manager Assignment - Accept / Reject',

  triggerType:
    WhatsappAutomationTriggerType.EVENT,

  recipientType:
    WhatsappRecipientType.STAFF,

  templateName:
    'meeting_manager_assignment_v2_hi',

  templateLanguage: 'hi',

  triggerOffsetMinutes: null,

  repeatAfterMinutes: null,

  maxRepeatCount: null,

  description:
    'Send meeting assignment notifications with Accept and Reject options, response deadline monitoring and assignment accountability.',
},
{
  automationKey: 'TRADING_DEALER_MEETING_REMINDER',
  name: 'Trading Dealer Meeting Reminder',
  triggerType: WhatsappAutomationTriggerType.UPCOMING,
  recipientType: WhatsappRecipientType.STAFF,
  templateName: 'trading_dealer_meeting_reminder_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: 0,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Remind the assigned trading manager about pending dealer meeting follow-ups scheduled for today and created before today.',
},
{
  automationKey: 'SOLAR_MITRA_WELCOME',
  name: 'Solar Mitra Welcome Message',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.STAFF,
  templateName: 'solar_mitra_welcome_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Welcome newly registered Solar Mitras with CRM login information, current referral reward, network incentive pool amount and the Solar CRM Play Store link.',
},
{
  automationKey: 'SOLAR_MITRA_PAYOUT_ELIGIBLE',
  name: 'Solar Mitra Direct Reward Eligible',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.STAFF,
  templateName: 'solar_mitra_payout_eligible_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify Solar Mitra when a direct project referral reward becomes eligible for payment.',
},
{
  automationKey: 'SOLAR_MITRA_PAYOUT_PAID',
  name: 'Solar Mitra Direct Reward Paid',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.STAFF,
  templateName: 'solar_mitra_payout_paid_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify Solar Mitra when a direct project referral reward is successfully marked as paid.',
},
{
  automationKey: 'DEALER_ORDER_PI',
  name: 'Dealer Order - Proforma Invoice',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.DEALER,
  templateName: 'dealer_order_pi_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Automatically send the generated Proforma Invoice PDF to the dealer on WhatsApp when a dealer order PI is successfully generated.',
},
{
  automationKey: 'LEAD_POST_CALL_MARKETING',
  name: 'Lead Post-Call Marketing',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'lead_post_call_marketing_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description: 'Send branded marketing information after an eligible connected lead call with customer consent.',
},
{
  automationKey: 'DEALER_ORDER_FEEDBACK',
  name: 'Dealer Order Satisfaction Feedback',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.DEALER,
  templateName: 'dealer_order_feedback_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Request dealer satisfaction feedback after the final invoice WhatsApp message is sent.',
},
{
  automationKey: 'DEALER_FINAL_INVOICE',
  name: 'Dealer - Final Invoice',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.DEALER,
  templateName: 'dealer_final_invoice_hi',
  templateLanguage: 'hi',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Automatically send the generated Final Invoice PDF to the dealer on WhatsApp after final invoice generation is successfully completed.',
},
  {
  automationKey: 'CUSTOMER_PAYMENT_RECEIVED',
  name: 'Customer Payment Received',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_payment_received',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Send confirmation to customer when a payment receipt becomes approved.',
},

{
  automationKey: 'CUSTOMER_AFTER_SALES_REQUEST',
  name: 'Customer After-Sales Request',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_after_sales_request',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify the customer when an after-sales service request is submitted.',
},
{
  automationKey: 'CUSTOMER_AFTER_SALES_STATUS',
  name: 'Customer After-Sales Status Update',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_after_sales_status',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify the customer when an after-sales service request changes status.',
},
{
  automationKey: 'CUSTOMER_AFTER_SALES_ASSIGNMENT',
  name: 'Customer After-Sales Technician Assignment',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_after_sales_assignment',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify the customer when a technician is assigned to an after-sales service request.',
},
{
  automationKey: 'CUSTOMER_AFTER_SALES_VISIT',
  name: 'Customer After-Sales Visit Scheduled',
  triggerType: WhatsappAutomationTriggerType.EVENT,
  recipientType: WhatsappRecipientType.CUSTOMER,
  templateName: 'customer_after_sales_visit',
  templateLanguage: 'en',
  triggerOffsetMinutes: null,
  repeatAfterMinutes: null,
  maxRepeatCount: null,
  description:
    'Notify the customer when an after-sales service visit is scheduled or rescheduled.',
},
];

  private readonly accessToken =
    process.env.WHATSAPP_ACCESS_TOKEN;

  private readonly phoneNumberId =
    process.env.WHATSAPP_PHONE_NUMBER_ID;

    private readonly testAccessToken =
  process.env.WHATSAPP_TEST_ACCESS_TOKEN;

private readonly testPhoneNumberId =
  process.env.WHATSAPP_TEST_PHONE_NUMBER_ID;

  private readonly sendMode =
  (process.env.WHATSAPP_SEND_MODE || 'PRODUCTION')
    .trim()
    .toUpperCase();

    private readonly automationsEnabled =
  (process.env.WHATSAPP_AUTOMATIONS_ENABLED || 'false')
    .trim()
    .toLowerCase() === 'true';

  private readonly graphApiVersion =
    process.env.WHATSAPP_GRAPH_API_VERSION || 'v23.0';

  constructor(

    private readonly dataSource: DataSource,

  @InjectRepository(WhatsappMessage)
  private readonly messageRepository: Repository<WhatsappMessage>,

  @InjectRepository(WhatsappAutomation)
  private readonly automationRepository: Repository<WhatsappAutomation>,

  @InjectRepository(User)
private readonly userRepository: Repository<User>,

  @InjectRepository(ProjectCustomerConfirmation)
private readonly projectCustomerConfirmationRepository:
  Repository<ProjectCustomerConfirmation>,

@InjectRepository(ProjectCustomerConfirmationHistory)
private readonly projectCustomerConfirmationHistoryRepository:
  Repository<ProjectCustomerConfirmationHistory>,
) {}

async onModuleInit() {
  await this.ensureDefaultAutomations();
}

async sendMeetingAssignmentRejectionPrompt(
  input: {
    attemptId: number;
    meetingId: number;
    managerPhone: string;
    managerName: string;
  },
): Promise<{
  sent: boolean;
  reason: string;
  whatsappLogId?: number;
  whatsappMessageId?: string;
  whatsappSentAt?: Date;
}> {
  const automationKey =
    'MEETING_MANAGER_ASSIGNMENT_RESPONSE';

  const referenceType =
    'MEETING_ASSIGNMENT_ATTEMPT';

  const attemptId =
    Number(input.attemptId);

  const meetingId =
    Number(input.meetingId);

  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0 ||
    !Number.isSafeInteger(meetingId) ||
    meetingId <= 0
  ) {
    return {
      sent: false,
      reason: 'INVALID_ASSIGNMENT_IDENTIFIERS',
    };
  }

  if (
    !this.automationsEnabled ||
    this.sendMode !== 'PRODUCTION'
  ) {
    return {
      sent: false,
      reason: 'WHATSAPP_AUTOMATION_UNAVAILABLE',
    };
  }

  const automation =
    await this.getAutomation(
      automationKey,
    );

  if (!automation?.isEnabled) {
    return {
      sent: false,
      reason: 'AUTOMATION_DISABLED',
    };
  }

  const recipientPhone =
    this.normalizePhone(
      input.managerPhone,
    );

  if (
    !/^91[6-9]\d{9}$/.test(
      recipientPhone,
    )
  ) {
    return {
      sent: false,
      reason: 'INVALID_MANAGER_PHONE',
    };
  }

  if (
    process.env
      .WHATSAPP_AUTOMATION_ROLLOUT_LOCK !==
    'RELEASED'
  ) {
    const allowedPhones = (
      process.env
        .WHATSAPP_AUTOMATION_ALLOWED_PHONES ||
      ''
    )
      .split(',')
      .map((phone) =>
        this.normalizePhone(
          phone.trim(),
        ),
      )
      .filter(Boolean);

    if (
      !allowedPhones.includes(
        recipientPhone,
      )
    ) {
      return {
        sent: false,
        reason:
          'RECIPIENT_NOT_ALLOWED_FOR_ROLLOUT',
      };
    }
  }

  const deduplicationKey = [
    automationKey,
    referenceType,
    String(attemptId),
    'rejection-reason-prompt',
  ].join(':');

  const recoverExistingPrompt =
    async () => {
      const log =
        await this.messageRepository.findOne({
          where: {
            deduplicationKey,
          },
        });

      if (!log) {
        return null;
      }

      if (
        log.direction !==
          WhatsappMessageDirection.OUTBOUND ||
        log.messageType !==
          WhatsappMessageType.TEXT ||
        log.automationKey !== automationKey ||
        log.referenceType !== referenceType ||
        String(log.referenceId) !==
          String(attemptId) ||
        log.recipientPhone !== recipientPhone
      ) {
        return {
          sent: false,
          reason:
            'REJECTION_PROMPT_LOG_MISMATCH',
        };
      }

      if (
        [
          WhatsappMessageStatus.SENT,
          WhatsappMessageStatus.DELIVERED,
          WhatsappMessageStatus.READ,
        ].includes(log.status) &&
        log.metaMessageId &&
        log.sentAt
      ) {
        return {
          sent: true,

          reason:
            'REJECTION_PROMPT_CONFIRMED',

          whatsappLogId:
            log.id,

          whatsappMessageId:
            log.metaMessageId,

          whatsappSentAt:
            log.sentAt,
        };
      }

      return {
        sent: false,

        reason:
          `EXISTING_REJECTION_PROMPT_${log.status}`,
      };
    };

  const existing =
    await recoverExistingPrompt();

  if (existing) {
    return existing;
  }

  const managerName =
    String(
      input.managerName ||
        'मीटिंग मैनेजर',
    )
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 100);

  const message = [
    `नमस्कार ${managerName},`,
    '',
    `मीटिंग ID: ${meetingId}`,
    '',
    'आपने इस मीटिंग को अस्वीकार करने का विकल्प चुना है।',
    '',
    'कृपया इसी संदेश पर Reply करके मीटिंग अस्वीकार करने का स्पष्ट कारण लिखें।',
    '',
    'कारण देना अनिवार्य है। कारण प्राप्त होने के बाद ही मीटिंग अस्वीकार मानी जाएगी।',
    '',
    'निर्धारित जवाब देने की समय सीमा अभी भी जारी है।',
    '',
    'धन्यवाद,',
    'Aditya Solars',
  ].join('\n');

  try {
    await this.sendTextMessage(
      recipientPhone,

      message,

      {
        recipientType:
          WhatsappRecipientType.STAFF,

        recipientName:
          managerName,

        automationKey,

        referenceType,

        referenceId:
          attemptId,

        deduplicationKey,
      },
    );

    const saved =
      await recoverExistingPrompt();

    return saved || {
      sent: false,

      reason:
        'REJECTION_PROMPT_LOG_NOT_CONFIRMED',
    };
  } catch (error: any) {
    const saved =
      await recoverExistingPrompt();

    if (saved) {
      return saved;
    }

    console.error(
      `[MEETING_REJECTION_PROMPT] Attempt ${attemptId}:`,
      error?.message || error,
    );

    return {
      sent: false,

      reason:
        'REJECTION_PROMPT_SEND_FAILED',
    };
  }
}

async sendMeetingManagerAssignmentResponse(
  meeting: {
  id: number;
  meetingGroupId?: number | null;
  assignedTo?: number | null;
    customerName?: string | null;
    mobile?: string | null;
    address?: string | null;
    gpsAddress?: string | null;
    scheduledAt?: Date | string | null;
    meetingRating?: number | null;
    meetingCategory?: string | null;
    notes?: string | null;
    solarStoreId?: number | null;
  },
   attempt: {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  managerUserId: number;
    managerPhone: string;
    isCurrentAssignment: boolean;
    responseStatus: string;
    settingsSnapshot: Record<string, any>;
  },
): Promise<{
  sent: boolean;
  reason: string;
  whatsappLogId?: number;
  whatsappMessageId?: string;
  whatsappSentAt?: Date;
  messageStatus?: WhatsappMessageStatus;
}> {
  const automationKey =
    'MEETING_MANAGER_ASSIGNMENT_RESPONSE';

  const referenceType =
    'MEETING_ASSIGNMENT_ATTEMPT';

  const attemptId = Number(attempt.id);

  const meetingId = Number(meeting.id);

  const managerId = Number(
    attempt.managerUserId,
  );

  if (
    !Number.isSafeInteger(attemptId) ||
    attemptId <= 0 ||
    !Number.isSafeInteger(meetingId) ||
    meetingId <= 0 ||
    !Number.isSafeInteger(managerId) ||
    managerId <= 0
  ) {
    return {
      sent: false,
      reason: 'INVALID_ASSIGNMENT_IDENTIFIERS',
    };
  }

 const meetingGroupId = Number(
  meeting.meetingGroupId ||
    meeting.id,
);

const assignmentGroupId = Number(
  attempt.meetingGroupId,
);

if (
  !Number.isSafeInteger(assignmentGroupId) ||
  assignmentGroupId <= 0 ||
  meetingGroupId !== assignmentGroupId ||
  Number(meeting.assignedTo) !== managerId ||
  !attempt.isCurrentAssignment ||
  attempt.responseStatus !== 'PENDING'
) {
  return {
    sent: false,
    reason: 'ASSIGNMENT_IS_NOT_CURRENT',
  };
}

  if (
    String(meeting.meetingCategory || '')
      .trim()
      .toUpperCase() !== 'COMPANY_MEETING' ||
    meeting.solarStoreId
  ) {
    return {
      sent: false,
      reason: 'MEETING_CATEGORY_EXCLUDED',
    };
  }

  if (
    attempt.settingsSnapshot
      ?.whatsappResponseEnabled !== true
  ) {
    return {
      sent: false,
      reason: 'ASSIGNMENT_WHATSAPP_DISABLED',
    };
  }

  const responseMinutes = Number(
    attempt.settingsSnapshot
      ?.responseDeadlineMinutes,
  );

  if (
    !Number.isSafeInteger(responseMinutes) ||
    responseMinutes < 1 ||
    responseMinutes > 10080
  ) {
    return {
      sent: false,
      reason: 'INVALID_RESPONSE_DURATION',
    };
  }

  const recipientPhone =
    this.normalizePhone(
      attempt.managerPhone,
    );

  if (
    !/^91[6-9]\d{9}$/.test(
      recipientPhone,
    )
  ) {
    return {
      sent: false,
      reason: 'INVALID_ASSIGNMENT_PHONE',
    };
  }

  const occurrenceKey = 'initial';

  const deduplicationKey = [
    automationKey,
    referenceType,
    String(attemptId),
    occurrenceKey,
  ].join(':');

  /*
   * Recover a previously sent notification
   * without sending it a second time.
   */
  const recoverExistingMessage =
    async () => {
      const log =
        await this.messageRepository.findOne({
          where: {
            deduplicationKey,
          },
        });

      if (!log) {
        return null;
      }

      if (
        log.automationKey !== automationKey ||
        log.referenceType !== referenceType ||
        String(log.referenceId) !==
          String(attemptId) ||
        log.recipientPhone !== recipientPhone ||
        log.templateName !==
          'meeting_manager_assignment_v2_hi' ||
        log.templateLanguage !== 'hi'
      ) {
        return {
          sent: false,
          reason: 'ASSIGNMENT_MESSAGE_LOG_MISMATCH',
        };
      }

      if (
        [
          'SENT',
          'DELIVERED',
          'READ',
        ].includes(String(log.status)) &&
        log.metaMessageId &&
        log.sentAt
      ) {
        return {
          sent: true,
          reason: 'ASSIGNMENT_MESSAGE_CONFIRMED',
          whatsappLogId: log.id,
          whatsappMessageId:
            log.metaMessageId,
          whatsappSentAt: log.sentAt,
          messageStatus: log.status,
        };
      }

      return {
        sent: false,
        reason:
          `EXISTING_ASSIGNMENT_MESSAGE_${log.status}`,
        whatsappLogId: log.id,
        messageStatus: log.status,
      };
    };

  const existingMessage =
    await recoverExistingMessage();

  if (existingMessage) {
    return existingMessage;
  }

  const manager =
    await this.userRepository.findOne({
      where: {
        id: managerId,
        isHidden: false,
      },

      select: [
        'id',
        'name',
        'roles',
        'mobileNumber',
        'isHidden',
      ],
    });

  if (
    !manager ||
    !manager.roles?.includes(
      UserRole.MEETING_MANAGER,
    )
  ) {
    return {
      sent: false,
      reason: 'INVALID_MEETING_MANAGER',
    };
  }

  if (
    this.normalizePhone(
      manager.mobileNumber || '',
    ) !== recipientPhone
  ) {
    return {
      sent: false,
      reason: 'MANAGER_PHONE_HAS_CHANGED',
    };
  }

  const cleanText = (
    value: unknown,
    fallback: string,
    maxLength: number,
  ): string => {
    const text =
      String(value ?? '')
        .replace(/\s+/g, ' ')
        .trim() || fallback;

    const characters =
      Array.from(text);

    return characters.length > maxLength
      ? `${characters
          .slice(0, maxLength - 3)
          .join('')}...`
      : text;
  };

  const scheduledAt =
    meeting.scheduledAt
      ? new Date(meeting.scheduledAt)
      : null;

  if (
    !scheduledAt ||
    !Number.isFinite(
      scheduledAt.getTime(),
    )
  ) {
    return {
      sent: false,
      reason: 'INVALID_MEETING_SCHEDULE',
    };
  }

  const timezone = String(
    attempt.settingsSnapshot?.timezone ||
      'Asia/Kolkata',
  );

  const meetingDate =
    new Intl.DateTimeFormat('hi-IN', {
      timeZone: timezone,
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(scheduledAt);

  const meetingTime =
    new Intl.DateTimeFormat('hi-IN', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(scheduledAt);

  const rating =
    Number(meeting.meetingRating);

  const ratingText =
    Number.isInteger(rating) &&
    rating >= 1 &&
    rating <= 10
      ? `${rating}/10`
      : 'रेटिंग उपलब्ध नहीं';

  const managerName = cleanText(
    manager.name,
    'मीटिंग मैनेजर',
    60,
  );

  const customerName = cleanText(
    meeting.customerName,
    'नाम उपलब्ध नहीं',
    60,
  );

  const customerMobile = cleanText(
    meeting.mobile,
    'मोबाइल उपलब्ध नहीं',
    25,
  );

  const customerAddress = cleanText(
    meeting.address,
    cleanText(
      meeting.gpsAddress,
      'पता उपलब्ध नहीं',
      120,
    ),
    120,
  );

  const notes = cleanText(
    meeting.notes,
    'नोट्स उपलब्ध नहीं',
    120,
  );

  const bodyValues = [
    managerName,
    String(meetingId),
    customerName,
    customerMobile,
    customerAddress,
    meetingDate,
    meetingTime,
    ratingText,
    notes,
    String(responseMinutes),
  ];

  try {
    const result =
      await this.executeAutomation({
        automationKey,

        recipientPhone,

        recipientName: managerName,

        referenceType,

        referenceId: attemptId,

        occurrenceKey,

        components: [
          {
            type: 'body',

            parameters:
              bodyValues.map(
                (text) => ({
                  type: 'text',
                  text,
                }),
              ),
          },

          {
            type: 'button',
            sub_type: 'url',
            index: '0',

            parameters: [
              {
                type: 'text',
                text: String(meetingId),
              },
            ],
          },

          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '1',

            parameters: [
              {
                type: 'payload',
                payload:
                  `MMA_ACCEPT:${attemptId}`,
              },
            ],
          },

          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '2',

            parameters: [
              {
                type: 'payload',
                payload:
                  `MMA_REJECT:${attemptId}`,
              },
            ],
          },
        ],
      });

    const savedMessage =
      await recoverExistingMessage();

    if (savedMessage) {
      return savedMessage;
    }

    return {
      sent: false,

      reason: result.sent
        ? 'ASSIGNMENT_MESSAGE_LOG_NOT_CONFIRMED'
        : result.reason ||
          'ASSIGNMENT_MESSAGE_NOT_SENT',
    };
  } catch (error: any) {
    /*
     * The API may have succeeded before
     * another part of processing failed.
     * Check the existing log before
     * reporting the notification failure.
     */
    const savedMessage =
      await recoverExistingMessage();

    if (savedMessage) {
      return savedMessage;
    }

    console.error(
      `[${automationKey}] Attempt ${attemptId}:`,
      error?.message || error,
    );

    return {
      sent: false,
      reason: 'ASSIGNMENT_WHATSAPP_SEND_FAILED',
    };
  }
}

async sendMeetingManagerAssignment(
  meeting: {
    id: number;
    assignedTo?: number | null;
    customerName?: string | null;
    mobile?: string | null;
    address?: string | null;
    gpsAddress?: string | null;
    scheduledAt?: Date | string | null;
    meetingRating?: number | null;
    meetingCategory?: string | null;
    notes?: string | null;
  },
  actorUserId: number,
  occurrenceKey: string,
) {
  try {
    const meetingId = Number(meeting.id);
    const managerId = Number(meeting.assignedTo || 0);

    if (
      !Number.isInteger(meetingId) ||
      meetingId <= 0 ||
      !Number.isInteger(managerId) ||
      managerId <= 0
    ) {
      return {
        sent: false,
        reason: 'INVALID_MEETING_ASSIGNMENT',
      };
    }

    if (
      String(meeting.meetingCategory || '')
        .trim()
        .toUpperCase() === 'SOLARMITER'
    ) {
      return {
        sent: false,
        reason: 'SOLAR_MITRA_MEETING_EXCLUDED',
      };
    }

    if (managerId === Number(actorUserId)) {
      return {
        sent: false,
        reason: 'SELF_ASSIGNMENT',
      };
    }

    const automation = await this.getAutomation(
      'MEETING_MANAGER_ASSIGNMENT',
    );

    if (!automation?.isEnabled) {
      return {
        sent: false,
        reason: 'AUTOMATION_DISABLED',
      };
    }

    const manager = await this.userRepository.findOne({
      where: {
        id: managerId,
        isHidden: false,
      },
      select: [
        'id',
        'name',
        'roles',
        'mobileNumber',
        'isHidden',
      ],
    });

    if (
      !manager ||
      !manager.roles?.includes(UserRole.MEETING_MANAGER)
    ) {
      return {
        sent: false,
        reason: 'INVALID_MEETING_MANAGER',
      };
    }

    const rawMobile = String(
      manager.mobileNumber || '',
    ).trim();

    if (!/^[6-9]\d{9}$/.test(rawMobile)) {
      console.warn(
        `[MEETING_MANAGER_ASSIGNMENT] Skipped meeting ${meetingId}: invalid or missing mobile for user ${managerId}`,
      );

      return {
        sent: false,
        reason: 'MANAGER_MOBILE_INVALID_OR_MISSING',
      };
    }

    const recipientPhone =
      this.normalizePhone(rawMobile);

    const cleanText = (
      value: unknown,
      fallback: string,
    ): string => {
      return (
        String(value ?? '')
          .replace(/\s+/g, ' ')
          .trim() || fallback
      );
    };

    const scheduledAt = meeting.scheduledAt
      ? new Date(meeting.scheduledAt)
      : null;

    if (
      !scheduledAt ||
      Number.isNaN(scheduledAt.getTime())
    ) {
      console.warn(
        `[MEETING_MANAGER_ASSIGNMENT] Skipped meeting ${meetingId}: invalid scheduled date`,
      );

      return {
        sent: false,
        reason: 'INVALID_MEETING_SCHEDULE',
      };
    }

    const meetingDate =
      new Intl.DateTimeFormat('hi-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }).format(scheduledAt);

    const meetingTime =
      new Intl.DateTimeFormat('hi-IN', {
        timeZone: 'Asia/Kolkata',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(scheduledAt);

    const rating = Number(meeting.meetingRating);

    const ratingText =
      Number.isInteger(rating) &&
      rating >= 1 &&
      rating <= 10
        ? `${rating}/10`
        : 'रेटिंग उपलब्ध नहीं';

    const managerName = cleanText(
      manager.name,
      'मीटिंग मैनेजर',
    );

    const customerName = cleanText(
      meeting.customerName,
      'नाम उपलब्ध नहीं',
    );

    const customerMobile = cleanText(
      meeting.mobile,
      'मोबाइल नंबर उपलब्ध नहीं',
    );

    const customerAddress = cleanText(
      meeting.address,
      cleanText(
        meeting.gpsAddress,
        'पता उपलब्ध नहीं',
      ),
    );

    const fullNotes = cleanText(
  meeting.notes,
  'नोट्स उपलब्ध नहीं',
);

const notesCharacters = Array.from(fullNotes);

const notes =
  notesCharacters.length > 300
    ? `${notesCharacters.slice(0, 297).join('')}...`
    : fullNotes;

    const result = await this.executeAutomation({
      automationKey: 'MEETING_MANAGER_ASSIGNMENT',

      recipientPhone,
      recipientName: managerName,

      referenceType: 'MEETING',
      referenceId: meetingId,

      occurrenceKey,

      components: [
        {
          type: 'body',
          parameters: [
            {
              type: 'text',
              text: managerName,
            },
            {
              type: 'text',
              text: String(meetingId),
            },
            {
              type: 'text',
              text: customerName,
            },
            {
              type: 'text',
              text: customerMobile,
            },
            {
              type: 'text',
              text: customerAddress,
            },
            {
              type: 'text',
              text: meetingDate,
            },
            {
              type: 'text',
              text: meetingTime,
            },
            {
              type: 'text',
              text: ratingText,
            },
            {
              type: 'text',
              text: notes,
            },
          ],
        },
        {
          type: 'button',
          sub_type: 'url',
          index: '0',
          parameters: [
            {
              type: 'text',
              text: String(meetingId),
            },
          ],
        },
      ],
    });

    if (!result.sent) {
      console.log(
        `[MEETING_MANAGER_ASSIGNMENT] Meeting ${meetingId}, user ${managerId}: ${result.reason}`,
      );
    }

    return result;
  } catch (error: any) {
    console.error(
      `[MEETING_MANAGER_ASSIGNMENT] Failed for meeting ${meeting?.id}:`,
      error?.response?.data ||
        error?.message ||
        error,
    );

    return {
      sent: false,
      reason: 'WHATSAPP_ASSIGNMENT_FAILED',
    };
  }
}

async getAutomationManagementMessages(query: {
  page?: string;
  limit?: string;
  direction?: string;
  status?: string;
  automationKey?: string;
  search?: string;
}) {
  const page = Math.max(
    1,
    Math.floor(Number(query.page) || 1),
  );

  const limit = Math.min(
    100,
    Math.max(1, Math.floor(Number(query.limit) || 20)),
  );

  const qb = this.messageRepository
    .createQueryBuilder('message');

  const allowedDirections = ['INBOUND', 'OUTBOUND'];

  if (
    query.direction &&
    allowedDirections.includes(query.direction)
  ) {
    qb.andWhere('message.direction = :direction', {
      direction: query.direction,
    });
  }

  const allowedStatuses = [
    'PENDING',
    'SENT',
    'DELIVERED',
    'READ',
    'FAILED',
    'RECEIVED',
    'SKIPPED',
  ];

  if (
    query.status &&
    allowedStatuses.includes(query.status)
  ) {
    qb.andWhere('message.status = :status', {
      status: query.status,
    });
  }

  if (query.automationKey?.trim()) {
    qb.andWhere('message.automationKey = :automationKey', {
      automationKey: query.automationKey.trim(),
    });
  }

  if (query.search?.trim()) {
    const search = `%${query.search.trim()}%`;

    qb.andWhere(
      `(
        message.recipientPhone ILIKE :search
        OR message.recipientName ILIKE :search
        OR message.referenceId ILIKE :search
        OR message.metaMessageId ILIKE :search
      )`,
      { search },
    );
  }

  const [messages, total] = await qb
    .orderBy('message.createdAt', 'DESC')
    .addOrderBy('message.id', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

    // Read-only customer identification for WhatsApp Message History.
// Resolve only the phone numbers on the current page.

const normalizeIndianPhone = (value: unknown): string | null => {
  const digits = String(value ?? '').replace(/\D/g, '');

  if (/^[6-9]\d{9}$/.test(digits)) {
    return digits;
  }

  if (/^91[6-9]\d{9}$/.test(digits)) {
    return digits.slice(2);
  }

  if (/^0[6-9]\d{9}$/.test(digits)) {
    return digits.slice(1);
  }

  return null;
};

const pagePhones = [
  ...new Set(
    messages
      .map((message) => normalizeIndianPhone(message.recipientPhone))
      .filter((phone): phone is string => phone !== null),
  ),
];

type MatchedCustomer = {
  id: number;
  customerName: string | null;
  mobile: string | null;
  alternateMobile: string | null;
};

type MatchedProject = {
  id: number;
  customerId: number | null;
  customerName: string | null;
  customerPhone: string | null;
  status: string;
};

const customerMatches = new Map<string, MatchedCustomer[]>();
const projectMatches = new Map<string, MatchedProject[]>();

if (pagePhones.length > 0) {
  const customers = await this.dataSource.query(
    `
    SELECT
      id,
      "customerName",
      mobile,
      "alternateMobile"
    FROM customer
    WHERE RIGHT(REGEXP_REPLACE(COALESCE(mobile, ''), '[^0-9]', '', 'g'), 10) = ANY($1)
       OR RIGHT(REGEXP_REPLACE(COALESCE("alternateMobile", ''), '[^0-9]', '', 'g'), 10) = ANY($1)
    `,
    [pagePhones],
  ) as MatchedCustomer[];

  const matchedCustomerIds = new Set<number>();

  for (const customer of customers) {
    for (const phoneValue of [
      customer.mobile,
      customer.alternateMobile,
    ]) {
      const phone = normalizeIndianPhone(phoneValue);

      if (!phone || !pagePhones.includes(phone)) continue;

      const existing = customerMatches.get(phone) ?? [];

      if (!existing.some((item) => item.id === customer.id)) {
        existing.push(customer);
        customerMatches.set(phone, existing);
      }

      matchedCustomerIds.add(customer.id);
    }
  }

  const projects = await this.dataSource.query(
    `
    SELECT
      id,
      "customerId",
      "customerName",
      "customerPhone",
      status::text AS status
    FROM project
    WHERE RIGHT(
      REGEXP_REPLACE(COALESCE("customerPhone", ''), '[^0-9]', '', 'g'),
      10
    ) = ANY($1)
    OR "customerId" = ANY($2::integer[])
    `,
    [pagePhones, [...matchedCustomerIds]],
  ) as MatchedProject[];

  for (const project of projects) {
    const projectPhone = normalizeIndianPhone(project.customerPhone);

    for (const phone of pagePhones) {
      const customersForPhone = customerMatches.get(phone) ?? [];

      const linkedByCustomer = customersForPhone.some(
        (customer) => customer.id === project.customerId,
      );

      if (projectPhone !== phone && !linkedByCustomer) continue;

      const existing = projectMatches.get(phone) ?? [];

      if (!existing.some((item) => item.id === project.id)) {
        existing.push(project);
        projectMatches.set(phone, existing);
      }
    }
  }
}

  return {
    data: messages.map((message) => ({
      id: message.id,
      direction: message.direction,
      recipientType: message.recipientType,
      recipientPhone: message.recipientPhone,
      recipientName: message.recipientName,
      matchedCustomers:
  customerMatches.get(
    normalizeIndianPhone(message.recipientPhone) ?? '',
  ) ?? [],

matchedProjects:
  projectMatches.get(
    normalizeIndianPhone(message.recipientPhone) ?? '',
  ) ?? [],
      messageType: message.messageType,
      templateName: message.templateName,
      messageBody: message.messageBody,
      status: message.status,
      automationKey: message.automationKey,
      referenceType: message.referenceType,
      referenceId: message.referenceId,
      errorCode: message.errorCode,
      errorMessage: message.errorMessage,
      createdAt: message.createdAt,
      sentAt: message.sentAt,
      deliveredAt: message.deliveredAt,
      readAt: message.readAt,
      failedAt: message.failedAt,
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

async getAutomationManagementAuditHistory(query: {
  page?: string;
  limit?: string;
  automationKey?: string;
}) {
  const page = Math.max(
    1,
    Math.floor(Number(query.page) || 1),
  );

  const limit = Math.min(
    100,
    Math.max(1, Math.floor(Number(query.limit) || 20)),
  );

  const qb = this.dataSource
    .getRepository(WhatsappAutomationAudit)
    .createQueryBuilder('audit');

  if (query.automationKey?.trim()) {
    qb.andWhere('audit.automationKey = :automationKey', {
      automationKey: query.automationKey.trim(),
    });
  }

  const [records, total] = await qb
    .orderBy('audit.createdAt', 'DESC')
    .addOrderBy('audit.id', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  return {
    data: records.map((record) => ({
      id: record.id,
      automationKey: record.automationKey,
      previousEnabled: record.previousEnabled,
      newEnabled: record.newEnabled,
      changedBy: record.changedBy,
      createdAt: record.createdAt,
    })),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

async getAutomationManagementOverview() {
  const automations = await this.automationRepository.find({
    order: {
      name: 'ASC',
    },
  });

  const statusCounts = await this.messageRepository
    .createQueryBuilder('message')
    .select('message.direction', 'direction')
    .addSelect('message.status', 'status')
    .addSelect('COUNT(*)', 'count')
    .groupBy('message.direction')
    .addGroupBy('message.status')
    .getRawMany<{
      direction: string;
      status: string;
      count: string;
    }>();

  const summary = {
    outbound: 0,
    inbound: 0,
    pending: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    failed: 0,
    received: 0,
    skipped: 0,
  };

  for (const row of statusCounts) {
    const count = Number(row.count) || 0;

    if (row.direction === 'OUTBOUND') {
      summary.outbound += count;
    }

    if (row.direction === 'INBOUND') {
      summary.inbound += count;
    }

    switch (row.status) {
      case 'PENDING':
        summary.pending += count;
        break;
      case 'SENT':
        summary.sent += count;
        break;
      case 'DELIVERED':
        summary.delivered += count;
        break;
      case 'READ':
        summary.read += count;
        break;
      case 'FAILED':
        summary.failed += count;
        break;
      case 'RECEIVED':
        summary.received += count;
        break;
      case 'SKIPPED':
        summary.skipped += count;
        break;
    }
  }

  return {
    configuration: {
      globalAutomationsEnabled: this.automationsEnabled,
      sendMode: this.sendMode,
      productionCredentialsConfigured: Boolean(
        this.accessToken && this.phoneNumberId,
      ),
      testCredentialsConfigured: Boolean(
        this.testAccessToken && this.testPhoneNumberId,
      ),
    },
    summary,
    automations: automations.map((automation) => ({
      id: automation.id,
      automationKey: automation.automationKey,
      name: automation.name,
      description: automation.description,
      triggerType: automation.triggerType,
      recipientType: automation.recipientType,
      isEnabled: automation.isEnabled,
      effectiveEnabled:
        this.automationsEnabled && automation.isEnabled,
      templateName: automation.templateName,
      templateLanguage: automation.templateLanguage,
      triggerOffsetMinutes: automation.triggerOffsetMinutes,
      repeatAfterMinutes: automation.repeatAfterMinutes,
      maxRepeatCount: automation.maxRepeatCount,
      marketingImageUrl:
        automation.automationKey === 'LEAD_POST_CALL_MARKETING'
          ? String(
              automation.configuration?.marketingImageUrl || '',
            )
          : null,
      updatedAt: automation.updatedAt,
    })),
  };
}


async updatePostCallMarketingImage(
  imageUrl: string,
  changedBy: number,
) {
  const value = String(imageUrl || '').trim();

  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    throw new BadRequestException('Valid HTTPS image URL is required');
  }

  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    value.length > 2048
  ) {
    throw new BadRequestException('Valid HTTPS image URL is required');
  }

  return this.dataSource.transaction(async (manager) => {
    const repository = manager.getRepository(WhatsappAutomation);

    const automation = await repository
      .createQueryBuilder('automation')
      .setLock('pessimistic_write')
      .where('automation.automationKey = :key', {
        key: 'LEAD_POST_CALL_MARKETING',
      })
      .getOne();

    if (!automation) {
      throw new NotFoundException('Marketing automation not found');
    }

    automation.configuration = {
      ...(automation.configuration || {}),
      marketingImageUrl: value,
      marketingImageUpdatedBy: changedBy,
      marketingImageUpdatedAt: new Date().toISOString(),
    };

    await repository.save(automation);

    return { marketingImageUrl: value };
  });
}

async updateAutomationManagementSetting(params: {
  automationKey: string;
  isEnabled: boolean;
  changedBy: number;
}) {
  const automationKey = String(params.automationKey || '').trim();

  if (!automationKey) {
    throw new BadRequestException('Automation key is required');
  }

  if (typeof params.isEnabled !== 'boolean') {
    throw new BadRequestException('isEnabled must be a boolean');
  }

  if (
    !Number.isSafeInteger(params.changedBy) ||
    params.changedBy <= 0
  ) {
    throw new BadRequestException('Valid OWNER ID is required');
  }

  return this.dataSource.transaction(async (manager) => {
    const automationRepository =
      manager.getRepository(WhatsappAutomation);

    const auditRepository =
      manager.getRepository(WhatsappAutomationAudit);

    // Lock this automation row to prevent concurrent updates
    // from producing incorrect audit history.
    const automation = await automationRepository
      .createQueryBuilder('automation')
      .setLock('pessimistic_write')
      .where('automation.automationKey = :automationKey', {
        automationKey,
      })
      .getOne();

    if (!automation) {
      throw new NotFoundException(
        'WhatsApp automation not found',
      );
    }

    if (
      automationKey === 'LEAD_POST_CALL_MARKETING' &&
      params.isEnabled &&
      !automation.configuration?.marketingImageUrl
    ) {
      throw new BadRequestException(
        'Configure the marketing image before enabling automation',
      );
    }

    // No actual status change: no audit entry required.
    if (automation.isEnabled === params.isEnabled) {
      return {
        automationKey: automation.automationKey,
        isEnabled: automation.isEnabled,
        effectiveEnabled:
          this.automationsEnabled && automation.isEnabled,
        globalAutomationsEnabled: this.automationsEnabled,
        updatedAt: automation.updatedAt,
        changed: false,
      };
    }

    const previousEnabled = automation.isEnabled;
    const changedAt = new Date();

    automation.isEnabled = params.isEnabled;

    // Preserve the existing latest-change metadata.
    automation.configuration = {
      ...(automation.configuration || {}),
      lastManagementChange: {
        previousEnabled,
        newEnabled: params.isEnabled,
        changedBy: params.changedBy,
        changedAt: changedAt.toISOString(),
      },
    };

    const saved = await automationRepository.save(automation);

    // Permanent audit record, in the same transaction.
    await auditRepository.save(
      auditRepository.create({
        automationKey: saved.automationKey,
        previousEnabled,
        newEnabled: saved.isEnabled,
        changedBy: params.changedBy,
        createdAt: changedAt,
      }),
    );

    return {
      automationKey: saved.automationKey,
      isEnabled: saved.isEnabled,
      effectiveEnabled:
        this.automationsEnabled && saved.isEnabled,
      globalAutomationsEnabled: this.automationsEnabled,
      updatedAt: saved.updatedAt,
      changed: true,
    };
  });
}

async getAutomation(
  automationKey: string,
): Promise<WhatsappAutomation | null> {
  if (!automationKey?.trim()) {
    return null;
  }

  return this.automationRepository.findOne({
    where: {
      automationKey: automationKey.trim(),
    },
  });
}

async isAutomationEnabled(
  automationKey: string,
): Promise<boolean> {
  const automation =
    await this.getAutomation(automationKey);

  return Boolean(
    automation &&
      automation.isEnabled,
  );
}

async ensureDefaultAutomations() {
  for (const definition of this.defaultAutomations) {
    const existing =
      await this.automationRepository.findOne({
        where: {
          automationKey: definition.automationKey,
        },
      });

    if (existing) {
      continue;
    }

    const automation =
      this.automationRepository.create({
        automationKey: definition.automationKey,
        name: definition.name,
        triggerType: definition.triggerType,
        recipientType: definition.recipientType,
        isEnabled: false,
        templateName: definition.templateName,
        templateLanguage:
          definition.templateLanguage,
        triggerOffsetMinutes:
          definition.triggerOffsetMinutes ?? null,
        repeatAfterMinutes:
          definition.repeatAfterMinutes ?? null,
        maxRepeatCount:
          definition.maxRepeatCount ?? null,
        configuration: null,
        description: definition.description,
      });

    await this.automationRepository.save(
      automation,
    );
  }
}


async sendPostCallMarketing(input: {
  customerName: string;
  customerPhone: string;
  callbackNumber: string;
  marketingConsent: boolean;
  sourceModule: 'LEAD' | 'TELECALLING';
  sourceId: number;
}) {
  const automationKey = 'LEAD_POST_CALL_MARKETING';

  if (input.marketingConsent !== true) {
    return { sent: false, reason: 'CONSENT_REQUIRED' };
  }

  // Telecalling integration reserved for future activation.
  if (input.sourceModule !== 'LEAD') {
    return { sent: false, reason: 'SOURCE_NOT_ENABLED' };
  }

  const rollout = this.checkAutomationRolloutRecipient(
    input.customerPhone,
  );

  if (
    !rollout.recipientAllowed ||
    !rollout.globalAutomationsEnabled ||
    rollout.sendMode !== 'PRODUCTION'
  ) {
    return { sent: false, reason: 'SENDING_NOT_ALLOWED' };
  }

  const automation = await this.getAutomation(automationKey);

  if (!automation?.isEnabled) {
    return { sent: false, reason: 'AUTOMATION_DISABLED' };
  }

  if (
    automation.templateName !== 'lead_post_call_marketing_hi' ||
    automation.templateLanguage !== 'hi'
  ) {
    return { sent: false, reason: 'TEMPLATE_MISMATCH' };
  }

  const normalizeIndianPhone = (value: string) => {
    const digits = String(value || '').replace(/\\D/g, '');

    if (/^[6-9][0-9]{9}$/.test(digits)) {
      return digits;
    }

    if (/^91[6-9][0-9]{9}$/.test(digits)) {
      return digits.slice(2);
    }

    return '';
  };

  const customerPhone = normalizeIndianPhone(input.customerPhone);
  const callbackNumber = normalizeIndianPhone(input.callbackNumber);

  if (!customerPhone || !callbackNumber) {
    return { sent: false, reason: 'INVALID_PHONE' };
  }

  const configuration = (automation.configuration || {}) as
    Record<string, unknown>;

  const imageUrl = String(
    configuration.marketingImageUrl || '',
  ).trim();

  if (!imageUrl || !imageUrl.startsWith('https://')) {
    return { sent: false, reason: 'MARKETING_IMAGE_NOT_CONFIGURED' };
  }

  const customerName =
    String(input.customerName || '')
      .replace(/\\s+/g, ' ')
      .trim() || 'ग्राहक';

  return this.executeAutomation({
    automationKey,
    recipientPhone: customerPhone,
    recipientName: customerName,
    referenceType: 'POST_CALL_MARKETING_PHONE',
    referenceId: customerPhone,
    occurrenceKey: 'first-connected-call',
    components: [
      {
        type: 'header',
        parameters: [
          {
            type: 'image',
            image: { link: imageUrl },
          },
        ],
      },
      {
        type: 'body',
        parameters: [
          { type: 'text', text: customerName },
          { type: 'text', text: callbackNumber },
        ],
      },
    ],
  });
}

async executeAutomation(
  input: WhatsappAutomationExecution,
) {

  if (!this.automationsEnabled) {
  return {
    sent: false,
    reason: 'AUTOMATIONS_DISABLED',
  };
}

  const automation =
    await this.getAutomation(input.automationKey);

  if (!automation) {
    return {
      sent: false,
      reason: 'AUTOMATION_NOT_FOUND',
    };
  }

  if (!automation.isEnabled) {
    return {
      sent: false,
      reason: 'AUTOMATION_DISABLED',
    };
  }

  const recipientPhone =
    this.normalizePhone(input.recipientPhone);

  if (!recipientPhone) {
    return {
      sent: false,
      reason: 'RECIPIENT_PHONE_MISSING',
    };
  }

    /*
   * Controlled WhatsApp automation testing.
   * When the allowlist is configured, only the
   * listed phone numbers can receive messages.
   *
   * In production, the allowlist is mandatory
   * while the rollout safety lock is enabled.
   */
  if (
    process.env.WHATSAPP_AUTOMATION_ROLLOUT_LOCK !==
    'RELEASED'
  ) {
    const allowedPhones = (
      process.env.WHATSAPP_AUTOMATION_ALLOWED_PHONES || ''
    )
      .split(',')
      .map((phone) => this.normalizePhone(phone.trim()))
      .filter(Boolean);

    if (
      !allowedPhones.includes(recipientPhone)
    ) {
      return {
        sent: false,
        reason: 'RECIPIENT_NOT_ALLOWED_FOR_ROLLOUT',
      };
    }
  }

  const deduplicationKey = [
    automation.automationKey,
    input.referenceType,
    String(input.referenceId),
    input.occurrenceKey || 'default',
  ].join(':');

  const existing =
    await this.messageRepository.findOne({
      where: {
        deduplicationKey,
      },
    });

  if (existing) {
    return {
      sent: false,
      reason: 'ALREADY_PROCESSED',
      messageId: existing.id,
      status: existing.status,
    };
  }

  if (!automation.templateName) {
    return {
      sent: false,
      reason: 'TEMPLATE_NOT_CONFIGURED',
    };
  }

  let templateName =
    automation.templateName;

  let templateLanguage =
    automation.templateLanguage || 'en';

  let components =
    input.components || [];

  if (
    automation.automationKey ===
    'CUSTOMER_SITE_VISIT_FEEDBACK'
  ) {
    if (this.sendMode !== 'PRODUCTION') {
      return {
        sent: false,
        reason: 'SITE_VISIT_FEEDBACK_PRODUCTION_REQUIRED',
      };
    }

    if (
      templateName !== 'customer_site_visit_feedback_hi' ||
      templateLanguage !== 'hi'
    ) {
      return {
        sent: false,
        reason: 'SITE_VISIT_FEEDBACK_TEMPLATE_MISMATCH',
      };
    }

    if (
      automation.recipientType !==
        WhatsappRecipientType.CUSTOMER ||
      input.referenceType !==
        'MEETING_SITE_VISIT_FEEDBACK' ||
      input.occurrenceKey !== 'site-visit-request' ||
      !Number.isSafeInteger(Number(input.referenceId)) ||
      Number(input.referenceId) <= 0
    ) {
      return {
        sent: false,
        reason: 'SITE_VISIT_FEEDBACK_INVALID_REFERENCE',
      };
    }

    const parts: any[] = components;

    const body = parts.find(
      (part) => part.type === 'body',
    );

    const validButton = (
      index: string,
      expectedPayload: string,
    ) => {
      const button = parts.find(
        (part) =>
          part.type === 'button' &&
          part.sub_type === 'quick_reply' &&
          String(part.index) === index,
      );

      return (
        button?.parameters?.length === 1 &&
        button.parameters[0]?.type === 'payload' &&
        button.parameters[0]?.payload === expectedPayload
      );
    };

    if (
      parts.length !== 3 ||
      body?.parameters?.length !== 3 ||
      !body.parameters.every(
        (parameter: any) =>
          parameter.type === 'text' &&
          typeof parameter.text === 'string' &&
          parameter.text.trim().length > 0,
      ) ||
      !validButton(
        '0',
        `MSVF_YES:${input.referenceId}`,
      ) ||
      !validButton(
        '1',
        `MSVF_NO:${input.referenceId}`,
      )
    ) {
      return {
        sent: false,
        reason: 'SITE_VISIT_FEEDBACK_INVALID_COMPONENTS',
      };
    }
  }


  if (
    [
      'STAFF_COMPLAINT_RESOLUTION_FEEDBACK',
      'CUSTOMER_COMPLAINT_RESOLUTION_FEEDBACK',
      'DEALER_COMPLAINT_RESOLUTION_FEEDBACK',
    ].includes(input.automationKey)
  ) {
    if (this.sendMode !== 'PRODUCTION') {
      return {
        sent: false,
        reason: 'COMPLAINT_FEEDBACK_TEMPLATE_REQUIRES_PRODUCTION',
      };
    }

    if (
      templateName !== '_complaint_resolution_feedback_hi' ||
      templateLanguage !== 'hi'
    ) {
      return {
        sent: false,
        reason: 'INVALID_COMPLAINT_FEEDBACK_TEMPLATE',
      };
    }
  }



    if (
  input.automationKey ===
  'MEETING_MANAGER_ASSIGNMENT_RESPONSE'
) {
  if (
    templateName !==
      'meeting_manager_assignment_v2_hi' ||
    templateLanguage !== 'hi'
  ) {
    return {
      sent: false,

      reason:
        'INVALID_MEETING_ASSIGNMENT_RESPONSE_TEMPLATE',
    };
  }

  const bodyComponent =
    components.find(
      (component) =>
        component.type === 'body',
    );

  const urlButton =
    components.find(
      (component) =>
        component.type === 'button' &&
        component.sub_type === 'url' &&
        String(component.index) === '0',
    );

  const acceptButton =
    components.find(
      (component) =>
        component.type === 'button' &&
        component.sub_type === 'quick_reply' &&
        String(component.index) === '1',
    );

  const rejectButton =
    components.find(
      (component) =>
        component.type === 'button' &&
        component.sub_type === 'quick_reply' &&
        String(component.index) === '2',
    );

  if (
    !bodyComponent ||
    !urlButton ||
    !acceptButton ||
    !rejectButton
  ) {
    return {
      sent: false,

      reason:
        'INVALID_MEETING_ASSIGNMENT_RESPONSE_COMPONENTS',
    };
  }
}

    // The Payment Received CTA template already includes ₹
// before its amount placeholder.
if (
  input.automationKey === 'CUSTOMER_PAYMENT_RECEIVED' &&
  templateName === 'customer_payment_received_cta_v2'
) {
  components = components.map((component) => {
    if (
      component.type !== 'body' ||
      !Array.isArray(component.parameters)
    ) {
      return component;
    }

    return {
      ...component,
      parameters: component.parameters.map(
        (parameter: any, index: number) => {
          if (
            index !== 1 ||
            parameter?.type !== 'text' ||
            typeof parameter.text !== 'string'
          ) {
            return parameter;
          }

          return {
            ...parameter,
            text: parameter.text.replace(/^₹\s*/, ''),
          };
        },
      ),
    };
  });
}


  // Require a Flow button with a matching token.
  if (
    input.automationKey ===
    'CUSTOMER_EXECUTION_RATING_REQUEST'
  ) {
    const flowButton = components.find(
      (component) =>
        component.type === 'button' &&
        component.sub_type === 'flow' &&
        component.index === '0',
    );

    const parameters = Array.isArray(
      flowButton?.parameters,
    )
      ? flowButton.parameters
      : [];

    const flowParameter = parameters.find(
      (parameter: any) =>
        parameter?.type === 'action' &&
        parameter?.action?.flow_token ===
          input.flowToken,
    );

    if (
      !input.flowToken ||
      !flowParameter
    ) {
      return {
        sent: false,
        reason: 'INVALID_FLOW_TEMPLATE_COMPONENTS',
      };
    }
  }


  /*
   * Meta test WABA does not contain the production
   * Aditya Solars templates.
   *
   * While WHATSAPP_SEND_MODE=TEST, use Meta's
   * approved test template but preserve the real
   * automationKey/reference/deduplication metadata
   * in whatsapp_message.
   */


  // WhatsApp Flow requires its actual approved Flow template.
  // Never substitute a normal test template for a Flow request.
  if (
    input.automationKey ===
      'CUSTOMER_EXECUTION_RATING_REQUEST' &&
    this.sendMode === 'TEST'
  ) {
    return {
      sent: false,
      reason: 'FLOW_TEMPLATE_UNAVAILABLE_IN_TEST_MODE',
    };
  }

  if (
  input.document &&
  this.sendMode !== 'PRODUCTION'
) {
  return {
    sent: false,
    reason:
      'DOCUMENT_TEMPLATE_UNAVAILABLE_OUTSIDE_PRODUCTION_MODE',
  };
}

/*
 * Meeting accountability requires the actual
 * approved assignment response template.
 *
 * Never substitute a generic test template
 * that does not contain response buttons.
 */
if (
  input.automationKey ===
    'MEETING_MANAGER_ASSIGNMENT_RESPONSE' &&
  this.sendMode !== 'PRODUCTION'
) {
  return {
    sent: false,

    reason:
      'MEETING_ASSIGNMENT_RESPONSE_TEMPLATE_UNAVAILABLE_OUTSIDE_PRODUCTION_MODE',
  };
}


  if (
    [
      'CONTRACTOR_ASSIGNMENT_CONFIRMATION',
      'CONTRACTOR_SCHEDULED_WORK_REMINDER',
    ].includes(input.automationKey)
  ) {
    if (this.sendMode !== 'PRODUCTION') {
      return {
        sent: false,
        reason: 'CONTRACTOR_TEMPLATE_REQUIRES_PRODUCTION',
      };
    }

    const isConfirmation =
      input.automationKey ===
      'CONTRACTOR_ASSIGNMENT_CONFIRMATION';

    const expectedTemplate = isConfirmation
      ? 'contractor_assignment_confirmation_hi'
      : 'contractor_scheduled_work_reminder_hi';

    if (
      templateName !== expectedTemplate ||
      templateLanguage !== 'hi'
    ) {
      return {
        sent: false,
        reason: 'INVALID_CONTRACTOR_TEMPLATE',
      };
    }

    const bodyComponent = components.find(
      (component) => component.type === 'body',
    );

    if (!bodyComponent) {
      return {
        sent: false,
        reason: 'CONTRACTOR_TEMPLATE_BODY_MISSING',
      };
    }

    if (isConfirmation) {
      const hasQuickReply = (index: string) =>
        components.some((component) => {
          if (
            component.type !== 'button' ||
            component.sub_type !== 'quick_reply' ||
            String(component.index) !== index
          ) {
            return false;
          }

          const parameters = component.parameters;

          return (
            Array.isArray(parameters) &&
            parameters.some(
              (parameter: any) =>
                parameter?.type === 'payload' &&
                typeof parameter.payload === 'string' &&
                parameter.payload.trim().length > 0,
            )
          );
        });

      if (!hasQuickReply('0') || !hasQuickReply('1')) {
        return {
          sent: false,
          reason: 'CONTRACTOR_CONFIRMATION_BUTTONS_MISSING',
        };
      }
    }
  }

  if (this.sendMode === 'TEST') {
    templateName =
      'jaspers_market_order_confirmation_v1';

    templateLanguage = 'en_US';

    components = [
      {
        type: 'body',
        parameters: [
          {
            type: 'text',
            text:
              input.recipientName ||
              'Aditya Solars Customer',
          },
          {
            type: 'text',
            text: String(input.referenceId),
          },
          {
            type: 'text',
            text: new Date().toLocaleDateString(
              'en-US',
              {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                timeZone: 'Asia/Kolkata',
              },
            ),
          },
        ],
      },
    ];
  }

  const result =
    await this.sendTemplateMessage(
      recipientPhone,
      templateName,
      templateLanguage,
      components,
      {
        recipientType:
          automation.recipientType as WhatsappRecipientType,
        recipientName:
          input.recipientName || undefined,
        automationKey:
          automation.automationKey,
        referenceType:
          input.referenceType,
        referenceId:
          input.referenceId,
          deduplicationKey,
        flowToken: input.flowToken,
      },
      input.document,
    );

  return {
    sent: true,
    automationKey:
      automation.automationKey,
    deduplicationKey,
    result,
  };
}

  checkAutomationRolloutRecipient(to: string) {
    const recipientPhone = this.normalizePhone(to);

    const rolloutLocked =
      process.env.WHATSAPP_AUTOMATION_ROLLOUT_LOCK !==
      'RELEASED';

    const allowedPhones = (
      process.env.WHATSAPP_AUTOMATION_ALLOWED_PHONES || ''
    )
      .split(',')
      .map((phone) => this.normalizePhone(phone.trim()))
      .filter(Boolean);

    const recipientAllowed =
      Boolean(recipientPhone) &&
      (!rolloutLocked ||
        allowedPhones.includes(recipientPhone));

    return {
      recipientPhone,
      rolloutLocked,
      recipientAllowed,
      globalAutomationsEnabled:
        this.automationsEnabled,
      sendMode: this.sendMode,
    };
  }

  private validateConfig() {
    if (!this.accessToken) {
      throw new Error(
        'WHATSAPP_ACCESS_TOKEN is not configured',
      );
    }

    if (!this.phoneNumberId) {
      throw new Error(
        'WHATSAPP_PHONE_NUMBER_ID is not configured',
      );
    }
  }


public generateExecutionRatingFlowToken(
  activityId: number,
): string {
  if (
    !Number.isSafeInteger(activityId) ||
    activityId <= 0
  ) {
    throw new BadRequestException(
      'Valid execution activity ID is required',
    );
  }

  return `execution_rating_${activityId}_${randomUUID()}`;
}


private async findExecutionRatingRequestByFlowToken(
  flowToken: string,
): Promise<WhatsappMessage | null> {
  if (
    !flowToken ||
    !/^execution_rating_[1-9]\d*_[0-9a-f-]{36}$/i.test(
      flowToken,
    )
  ) {
    return null;
  }

  return this.messageRepository
    .createQueryBuilder('message')
    .where('message.direction = :direction', {
      direction: WhatsappMessageDirection.OUTBOUND,
    })
    .andWhere('message.automationKey = :automationKey', {
      automationKey: 'CUSTOMER_EXECUTION_RATING_REQUEST',
    })
    .andWhere('message.referenceType = :referenceType', {
      referenceType: 'EXECUTION_ACTIVITY',
    })
    .andWhere(
      `message."templateParameters" ->> 'flowToken' = :flowToken`,
      { flowToken },
    )
    .getOne();
}


  private normalizePhone(phone: string): string {
  let digits = String(phone || '')
    .replace(/\D/g, '')
    .replace(/^0+/, '');

  if (!digits) {
    return '';
  }

  /*
   * CRM primarily stores Indian mobile numbers
   * in their normal 10-digit domestic format.
   *
   * Meta WhatsApp expects the recipient in
   * international format without the "+" sign.
   */
  if (/^[6-9]\d{9}$/.test(digits)) {
    digits = `91${digits}`;
  }

  /*
   * Also tolerate numbers entered as:
   * 091XXXXXXXXXX
   * after the leading zero has been removed.
   */
  if (/^91[6-9]\d{9}$/.test(digits)) {
    return digits;
  }

  return digits;
}

  private getMetaError(data: any) {
    return {
      errorCode:
        data?.error?.code !== undefined
          ? String(data.error.code)
          : null,

      errorMessage:
        data?.error?.message ||
        data?.error?.error_user_msg ||
        null,
    };
  }

  private async uploadPdfMedia(
  pdfBuffer: Buffer,
  filename: string,
): Promise<string> {
  if (this.sendMode !== 'PRODUCTION') {
    throw new Error(
      'WhatsApp PDF upload requires PRODUCTION mode',
    );
  }

  this.validateConfig();

  if (
    !Buffer.isBuffer(pdfBuffer) ||
    pdfBuffer.length === 0
  ) {
    throw new Error(
      'Valid PDF document buffer is required',
    );
  }

  if (
    pdfBuffer
      .subarray(0, 5)
      .toString('ascii') !== '%PDF-'
  ) {
    throw new Error(
      'Invalid PDF document format',
    );
  }

  if (
    pdfBuffer.length >
    100 * 1024 * 1024
  ) {
    throw new Error(
      'PDF document exceeds WhatsApp media size limit',
    );
  }

  const safeFilename =
    String(filename || 'document.pdf')
      .replace(/[^a-zA-Z0-9._-]/g, '_');

  const finalFilename =
    safeFilename.toLowerCase().endsWith('.pdf')
      ? safeFilename
      : `${safeFilename}.pdf`;

  const formData = new FormData();

  formData.append(
    'messaging_product',
    'whatsapp',
  );

  formData.append(
    'type',
    'application/pdf',
  );

  formData.append(
    'file',
    new Blob(
      [new Uint8Array(pdfBuffer)],
      {
        type: 'application/pdf',
      },
    ),
    finalFilename,
  );

  const response = await fetch(
    `https://graph.facebook.com/${this.graphApiVersion}/${this.phoneNumberId}/media`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
      },
      body: formData,
      signal: AbortSignal.timeout(60000),
    },
  );

  const data: any =
    await response.json();

  if (!response.ok) {
    const metaError =
      this.getMetaError(data);

    throw new Error(
      metaError.errorMessage ||
        `WhatsApp PDF upload failed with status ${response.status}`,
    );
  }

  const mediaId =
    String(data?.id || '').trim();

  if (!mediaId) {
    throw new Error(
      'WhatsApp PDF upload did not return a media ID',
    );
  }

  return mediaId;
}

  private async callMessagesApi(
    payload: Record<string, unknown>,
  ) {
    this.validateConfig();

    const response = await fetch(
      `https://graph.facebook.com/${this.graphApiVersion}/${this.phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      },
    );

    const data = await response.json();

    return {
      ok: response.ok,
      status: response.status,
      data,
    };
  }

  private async callTestMessagesApi(
  payload: Record<string, unknown>,
) {
  if (!this.testAccessToken) {
    throw new Error(
      'WHATSAPP_TEST_ACCESS_TOKEN is not configured',
    );
  }

  if (!this.testPhoneNumberId) {
    throw new Error(
      'WHATSAPP_TEST_PHONE_NUMBER_ID is not configured',
    );
  }

  const response = await fetch(
    `https://graph.facebook.com/${this.graphApiVersion}/${this.testPhoneNumberId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.testAccessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    },
  );

  const data = await response.json();

  return {
    ok: response.ok,
    status: response.status,
    data,
  };
}

private async callConfiguredMessagesApi(
  payload: Record<string, unknown>,
) {
  if (this.sendMode === 'TEST') {
    return this.callTestMessagesApi(payload);
  }

  return this.callMessagesApi(payload);
}

  async sendTextMessage(
    to: string,
    message: string,
    context: WhatsappSendContext = {},
  ) {
    const recipientPhone = this.normalizePhone(to);

    if (!recipientPhone) {
      throw new Error(
        'WhatsApp recipient phone is required',
      );
    }

    if (!message?.trim()) {
      throw new Error(
        'WhatsApp message body is required',
      );
    }

    const log = this.messageRepository.create({
      direction: WhatsappMessageDirection.OUTBOUND,
      recipientType: context.recipientType || null,
      recipientPhone,
      recipientName: context.recipientName || null,
      messageType: WhatsappMessageType.TEXT,
      templateName: null,
      templateLanguage: null,
      messageBody: message.trim(),
      templateParameters: null,
      metaMessageId: null,
      status: WhatsappMessageStatus.PENDING,
      automationKey: context.automationKey || null,
      referenceType: context.referenceType || null,
      referenceId:
        context.referenceId !== undefined &&
        context.referenceId !== null
          ? String(context.referenceId)
          : null,
      deduplicationKey:
        context.deduplicationKey || null,
      errorCode: null,
      errorMessage: null,
      metaPayload: null,
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
    });

    await this.messageRepository.save(log);

    try {
      const result = await this.callMessagesApi({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientPhone,
        type: 'text',
        text: {
          preview_url: false,
          body: message.trim(),
        },
      });

      if (!result.ok) {
        const metaError =
          this.getMetaError(result.data);

        log.status = WhatsappMessageStatus.FAILED;
        log.errorCode = metaError.errorCode;
        log.errorMessage =
          metaError.errorMessage ||
          `WhatsApp API request failed with status ${result.status}`;
        log.metaPayload = result.data;
        log.failedAt = new Date();

        await this.messageRepository.save(log);

        console.error(
          'WhatsApp send failed:',
          result.data,
        );

        throw new Error(
  log.errorMessage ||
    'WhatsApp API request failed',
);
      }

      log.status = WhatsappMessageStatus.SENT;
      log.metaMessageId =
        result.data?.messages?.[0]?.id || null;
      log.metaPayload = result.data;
      log.sentAt = new Date();

      await this.messageRepository.save(log);

      return result.data;
    } catch (error) {
      if (
        log.status !== WhatsappMessageStatus.FAILED
      ) {
        log.status = WhatsappMessageStatus.FAILED;
        log.errorMessage =
          error instanceof Error
            ? error.message
            : 'Unknown WhatsApp send error';
        log.failedAt = new Date();

        await this.messageRepository.save(log);
      }

      throw error;
    }
  }


  async sendTemplateMessage(
    to: string,
    templateName: string,
    languageCode = 'en',
    components: Record<string, unknown>[] = [],
    context: WhatsappSendContext = {},
    document?: {
      filename: string;
      generateBuffer: () => Promise<Buffer>;
    },
  ) {
    const recipientPhone = this.normalizePhone(to);

    if (!recipientPhone) {
      throw new Error(
        'WhatsApp recipient phone is required',
      );
    }

    if (!templateName?.trim()) {
      throw new Error(
        'WhatsApp template name is required',
      );
    }

    const log = this.messageRepository.create({
      direction: WhatsappMessageDirection.OUTBOUND,
      recipientType: context.recipientType || null,
      recipientPhone,
      recipientName: context.recipientName || null,
      messageType: WhatsappMessageType.TEMPLATE,
      templateName: templateName.trim(),
      templateLanguage: languageCode,
      messageBody: null,
      
templateParameters: {
  components,
  ...(context.flowToken
    ? { flowToken: context.flowToken }
    : {}),
},

      metaMessageId: null,
      status: WhatsappMessageStatus.PENDING,
      automationKey: context.automationKey || null,
      referenceType: context.referenceType || null,
      referenceId:
        context.referenceId !== undefined &&
        context.referenceId !== null
          ? String(context.referenceId)
          : null,
      deduplicationKey:
        context.deduplicationKey || null,
      errorCode: null,
      errorMessage: null,
      metaPayload: null,
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
    });

    try {
  await this.messageRepository.save(log);
} catch (error: any) {
  if (
    error?.code === '23505' &&
    context.deduplicationKey
  ) {
    throw new Error(
      `WHATSAPP_DUPLICATE_AUTOMATION:${context.deduplicationKey}`,
    );
  }

  throw error;
}

        try {
      if (document) {
        if (this.sendMode !== 'PRODUCTION') {
          throw new Error(
            'WhatsApp document templates require PRODUCTION mode',
          );
        }

        if (
          components.some(
            (component) =>
              component.type === 'header',
          )
        ) {
          throw new Error(
            'Document template already contains a header component',
          );
        }

        const pdfBuffer =
          await document.generateBuffer();

        const safeFilename =
          String(
            document.filename ||
              'document.pdf',
          ).replace(
            /[^a-zA-Z0-9._-]/g,
            '_',
          );

        const finalFilename =
          safeFilename
            .toLowerCase()
            .endsWith('.pdf')
            ? safeFilename
            : `${safeFilename}.pdf`;

        const mediaId =
          await this.uploadPdfMedia(
            pdfBuffer,
            finalFilename,
          );

        components = [
          {
            type: 'header',
            parameters: [
              {
                type: 'document',
                document: {
                  id: mediaId,
                  filename: finalFilename,
                },
              },
            ],
          },
          ...components,
        ];

        log.templateParameters = {
          ...log.templateParameters,
          components,
        };

        await this.messageRepository.save(
          log,
        );
      }

      const template: Record<string, unknown> = {
        name: templateName.trim(),
        language: {
          code: languageCode,
        },
      };

      if (components.length > 0) {
        template.components = components;
      }

      const result = await this.callConfiguredMessagesApi({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientPhone,
        type: 'template',
        template,
      });

      if (!result.ok) {
        const metaError =
          this.getMetaError(result.data);

        log.status = WhatsappMessageStatus.FAILED;
        log.errorCode = metaError.errorCode;
        log.errorMessage =
          metaError.errorMessage ||
          `WhatsApp API request failed with status ${result.status}`;
        log.metaPayload = result.data;
        log.failedAt = new Date();

        await this.messageRepository.save(log);

        console.error(
          'WhatsApp template send failed:',
          result.data,
        );

        throw new Error(
  log.errorMessage ||
    'WhatsApp template API request failed',
);
      }

      log.status = WhatsappMessageStatus.SENT;
      log.metaMessageId =
        result.data?.messages?.[0]?.id || null;
      log.metaPayload = result.data;
      log.sentAt = new Date();

      await this.messageRepository.save(log);

      return result.data;
    } catch (error) {
      if (
        log.status !== WhatsappMessageStatus.FAILED
      ) {
        log.status = WhatsappMessageStatus.FAILED;
        log.errorMessage =
          error instanceof Error
            ? error.message
            : 'Unknown WhatsApp template send error';
        log.failedAt = new Date();

        await this.messageRepository.save(log);
      }

      throw error;
    }
  }

  async sendProductionTemplateTest(
  to: string,
  templateName: string,
) {

  const allowedTemplates = [
  'customer_payment_reminder_cta_v2',
  'customer_project_update_cta_v2',
  'customer_payment_received_cta_v2',
  'customer_execution_schedule_cta_v2',
];

if (!allowedTemplates.includes(templateName)) {
  throw new BadRequestException(
    'Template is not authorized for production testing',
  );
}
  // This method is intentionally independent of
  // WHATSAPP_SEND_MODE and automation switches.
  const recipientPhone = this.normalizePhone(to);

  if (!/^91[6-9]\d{9}$/.test(recipientPhone)) {
    throw new BadRequestException(
      'A valid Indian WhatsApp number is required',
    );
  }

  // Prevent accidental use after controlled testing.
  if (
    process.env.WHATSAPP_PRODUCTION_TEST_ENABLED !== 'true'
  ) {
    throw new BadRequestException(
      'Production WhatsApp testing is disabled',
    );
  }

  const allowedPhone = (
  process.env.WHATSAPP_PRODUCTION_TEST_PHONE || ''
).replace(/\D/g, '');

if (
  !allowedPhone ||
  recipientPhone !== allowedPhone
) {
  throw new BadRequestException(
    'Recipient is not the authorized production test number',
  );
}

return this.sendProductionTemplateTestRequest(
  recipientPhone,
  templateName,
);
}

private async sendProductionTemplateTestRequest(
  recipientPhone: string,
  templateName: string,
) {
  const testDate = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
}).format(new Date());

const bodyParametersByTemplate: Record<string, string[]> = {
  customer_payment_reminder_cta_v2: [
    'Test Customer',
    '1,000',
    testDate,
  ],
  customer_project_update_cta_v2: [
    'Test Customer',
    'Test project update - no actual project changes',
    testDate,
  ],
  customer_payment_received_cta_v2: [
    'Test Customer',
    '1,000',
    testDate,
  ],
  customer_execution_schedule_cta_v2: [
    'Test Customer',
    'Test installation schedule',
    testDate,
  ],
};

const parameters = bodyParametersByTemplate[templateName];

if (!parameters) {
  throw new BadRequestException(
    'Unsupported production test template',
  );
}

const components = [
  {
    type: 'body',
    parameters: parameters.map((text) => ({
      type: 'text',
      text,
    })),
  },
];

  const log = this.messageRepository.create({
    direction: WhatsappMessageDirection.OUTBOUND,
    recipientType: WhatsappRecipientType.CUSTOMER,
    recipientPhone,
    recipientName: 'Production Test',
    messageType: WhatsappMessageType.TEMPLATE,
    templateName,
    templateLanguage: 'en',
    messageBody: null,
    templateParameters: { components },
    metaMessageId: null,
    status: WhatsappMessageStatus.PENDING,
    automationKey: null,
    referenceType: 'PRODUCTION_TEST',
    referenceId: null,
    deduplicationKey: null,
    errorCode: null,
    errorMessage: null,
    metaPayload: null,
    sentAt: null,
    deliveredAt: null,
    readAt: null,
    failedAt: null,
  });

  await this.messageRepository.save(log);

  try {
    const result = await this.callMessagesApi({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: recipientPhone,
      type: 'template',
      template: {
  name: templateName,
  language: { code: 'en' },
  components,
},
    });

    if (!result.ok) {
      const metaError = this.getMetaError(result.data);

      log.status = WhatsappMessageStatus.FAILED;
      log.errorCode = metaError.errorCode;
      log.errorMessage =
        metaError.errorMessage ||
        `Meta API failed with status ${result.status}`;
      log.metaPayload = result.data;
      log.failedAt = new Date();

      await this.messageRepository.save(log);

      throw new BadRequestException(log.errorMessage);
    }

    log.status = WhatsappMessageStatus.SENT;
    log.metaMessageId =
      result.data?.messages?.[0]?.id || null;
    log.metaPayload = result.data;
    log.sentAt = new Date();

    await this.messageRepository.save(log);

    return {
  success: true,
  templateName,
  recipientPhone,
  metaMessageId: log.metaMessageId,
  logId: log.id,
};
  } catch (error) {
    if (log.status !== WhatsappMessageStatus.FAILED) {
      log.status = WhatsappMessageStatus.FAILED;
      log.errorMessage =
        error instanceof Error
          ? error.message
          : 'Unknown production test error';
      log.failedAt = new Date();

      await this.messageRepository.save(log);
    }

    throw error;
  }
}


async sendTestTemplateMessage(to: string) {
  const recipientPhone = this.normalizePhone(to);

  if (!recipientPhone) {
    throw new Error(
      'WhatsApp recipient phone is required',
    );
  }

  const result = await this.callTestMessagesApi({
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: recipientPhone,
    type: 'template',
    template: {
      name: 'jaspers_market_order_confirmation_v1',
      language: {
        code: 'en_US',
      },
      components: [
        {
          type: 'body',
          parameters: [
            {
              type: 'text',
              text: 'John Doe',
            },
            {
              type: 'text',
              text: '123456',
            },
            {
              type: 'text',
              text: 'Oct 5, 2026',
            },
          ],
        },
      ],
    },
  });

  if (!result.ok) {
    console.error(
      'WhatsApp TEST template send failed:',
      result.data,
    );

    throw new Error(
      result.data?.error?.message ||
        `WhatsApp TEST API request failed with status ${result.status}`,
    );
  }

  return result.data;
}

    async recordIncomingMessage(params: {
    from: string;
    messageId: string;
    messageType: string;
    messageBody?: string | null;
    payload?: Record<string, unknown> | null;
  }) {
    const recipientPhone =
      this.normalizePhone(params.from);

    if (!recipientPhone) {
      return;
    }

    if (params.messageId) {
      const existing =
        await this.messageRepository.findOne({
          where: {
            metaMessageId: params.messageId,
          },
        });

      if (existing) {
        return existing;
      }
    }

    const deduplicationKey = params.messageId
      ? `WHATSAPP_INBOUND:${params.messageId}`
      : null;

    const log = this.messageRepository.create({
      direction: WhatsappMessageDirection.INBOUND,
      recipientType: null,
      recipientPhone,
      recipientName: null,
      messageType:
        params.messageType === 'text'
          ? WhatsappMessageType.TEXT
          : WhatsappMessageType.TEXT,
      templateName: null,
      templateLanguage: null,
      messageBody:
        params.messageBody || null,
      templateParameters: null,
      metaMessageId:
        params.messageId || null,
      status: WhatsappMessageStatus.RECEIVED,
      automationKey: null,
      referenceType: null,
      referenceId: null,
      deduplicationKey,
      errorCode: null,
      errorMessage: null,
      metaPayload:
        params.payload || null,
      sentAt: null,
      deliveredAt: null,
      readAt: null,
      failedAt: null,
    });

    try {
      return await this.messageRepository.save(log);
    } catch (error: any) {
      if (
        error?.code === '23505' &&
        error?.constraint ===
          'uq_whatsapp_message_deduplication_key' &&
        deduplicationKey
      ) {
        const existing =
          await this.messageRepository.findOne({
            where: {
              deduplicationKey,
              direction: WhatsappMessageDirection.INBOUND,
              metaMessageId: params.messageId,
            },
          });

        if (existing) {
          return existing;
        }
      }

      throw error;
    }
  }

  async getCustomerExecutionRatings(query: {
  page?: string;
  limit?: string;
  rating?: string;
  activityType?: string;
}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

  const qb = this.messageRepository
    .createQueryBuilder('message')
    .where('message.direction = :direction', {
      direction: WhatsappMessageDirection.INBOUND,
    })
    .andWhere('message.automationKey = :automationKey', {
      automationKey: 'CUSTOMER_EXECUTION_RATING',
    })
    .andWhere('message.referenceType = :referenceType', {
      referenceType: 'EXECUTION_ACTIVITY',
    })
    .andWhere('message.messageBody IN (:...ratings)', {
      ratings: ['1', '2', '3', '4', '5'],
    });

  if (/^[1-5]$/.test(String(query.rating || ''))) {
    qb.andWhere('message.messageBody = :rating', {
      rating: String(query.rating),
    });
  }

  qb.innerJoin(
  'project_execution_activity',
  'activity',
  'activity.id = CAST(message.referenceId AS integer)',
);

qb.andWhere('activity.activityType IN (:...allowedTypes)', {
  allowedTypes: [
    'STRUCTURE_WORK',
    'PANEL_INSTALLED',
    'INVERTER_INSTALLED',
  ],
});

if (
  [
    'STRUCTURE_WORK',
    'PANEL_INSTALLED',
    'INVERTER_INSTALLED',
  ].includes(String(query.activityType || ''))
) {
  qb.andWhere('activity.activityType = :activityType', {
    activityType: query.activityType,
  });
}

  const [messages, total] = await qb
    .orderBy('message.createdAt', 'DESC')
    .skip((page - 1) * limit)
    .take(limit)
    .getManyAndCount();

  const activityIds = [
  ...new Set(
    messages
      .map((message) => Number(message.referenceId))
      .filter((id) => Number.isSafeInteger(id) && id > 0),
  ),
];

const activities = activityIds.length
  ? await this.dataSource.query(
      `
      SELECT id, "projectId", "activityType"
      FROM project_execution_activity
      WHERE id = ANY($1::integer[])
      `,
      [activityIds],
    )
  : [];

const projectIds = [
  ...new Set(
    activities.map((activity: any) => Number(activity.projectId)),
  ),
];

const projects = projectIds.length
  ? await this.dataSource.query(
      `
      SELECT
        id,
        "customerName",
        "customerPhone",
        "electricityKNumber",
        "projectOwnerId",
        "projectOwnerName",
        "projectOwnerRole"
      FROM project
      WHERE id = ANY($1::integer[])
      `,
      [projectIds],
    )
  : [];

const activityMap = new Map<number, any>(
  activities.map((activity: any) => [
    Number(activity.id),
    activity,
  ]),
);

const projectMap = new Map<number, any>(
  projects.map((project: any) => [
    Number(project.id),
    project,
  ]),
);

return {
  data: messages.map((message) => {
    const activityId = Number(message.referenceId);
    const activity = activityMap.get(activityId);
    const project = activity
      ? projectMap.get(Number(activity.projectId))
      : null;

    let feedback: string | null = null;

    const payload = message.metaPayload as {
      type?: string;
      interactive?: {
        type?: string;
        nfm_reply?: {
          response_json?: unknown;
        };
      };
    } | null | undefined;

    if (
      payload?.type === 'interactive' &&
      payload?.interactive?.type === 'nfm_reply'
    ) {
      try {
        const responseJson =
          payload.interactive.nfm_reply?.response_json;

        const parsed =
          typeof responseJson === 'string'
            ? JSON.parse(responseJson)
            : responseJson;

        if (
          parsed &&
          typeof parsed === 'object' &&
          !Array.isArray(parsed) &&
          typeof parsed.feedback === 'string'
        ) {
          feedback =
            parsed.feedback.trim().slice(0, 2000) || null;
        }
      } catch {
        // Keep historical ratings readable even if
        // the stored Flow response cannot be parsed.
      }
    }

    return {
      id: message.id,
      activityId,
      activityType: activity?.activityType || null,
      projectId: project?.id || null,
      customerName: project?.customerName || '',
      customerPhone: project?.customerPhone || '',
      kNumber: project?.electricityKNumber || '',
      projectOwnerId: project?.projectOwnerId || null,
      projectOwnerName: project?.projectOwnerName || '',
      projectOwnerRole: project?.projectOwnerRole || '',
      rating: Number(message.messageBody),
      feedback,
      submittedAt: message.createdAt,
    };
  }),
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit),
};
}


async processCustomerExecutionRatingReply(params: {
  from: string;
  messageId: string;
  messageBody: string | null;
  payload: Record<string, any>;
}): Promise<void> {
  
const isFlowReply =
  params.payload?.type === 'interactive' &&
  params.payload?.interactive?.type === 'nfm_reply';

let flowResponse: Record<string, unknown> | null = null;

if (isFlowReply) {
  const responseJson =
    params.payload?.interactive?.nfm_reply?.response_json;

  try {
    const parsed =
      typeof responseJson === 'string'
        ? JSON.parse(responseJson)
        : responseJson;

    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed)
    ) {
      flowResponse = parsed as Record<string, unknown>;
    }
  } catch {
    return;
  }
}

const response = isFlowReply
  ? String(flowResponse?.rating ?? '').trim()
  : String(params.messageBody || '').trim();

// Accept only ratings from 1 to 5.
if (!/^[1-5]$/.test(response)) {
  return;
}

const feedback = isFlowReply
  ? String(flowResponse?.feedback ?? '').trim().slice(0, 2000)
  : '';


  const phone = this.normalizePhone(params.from);
  const incomingMessageId = String(params.messageId || '').trim();
  const originalMessageId = String(
    params.payload?.context?.id || '',
  ).trim();

  let verifiedFlowRequest: WhatsappMessage | null = null;


if (isFlowReply) {
  const flowToken = String(
    flowResponse?.flow_token ?? '',
  ).trim();

  if (!flowToken || !phone || !incomingMessageId) {
    return;
  }

  const flowRequest =
    await this.findExecutionRatingRequestByFlowToken(
      flowToken,
    );

  if (
    !flowRequest ||
    flowRequest.recipientPhone !== phone ||
    ![
      WhatsappMessageStatus.SENT,
      WhatsappMessageStatus.DELIVERED,
      WhatsappMessageStatus.READ,
    ].includes(flowRequest.status)
  ) {
    return;
  }

  
const flowActivityId = Number(flowRequest.referenceId);

if (
  !Number.isSafeInteger(flowActivityId) ||
  flowActivityId <= 0
) {
  return;
}

const allowedFlowTypes = [
  'STRUCTURE_WORK',
  'PANEL_INSTALLED',
  'INVERTER_INSTALLED',
];

const flowOccurrenceKey = String(
  flowRequest.deduplicationKey || '',
).split(':').slice(3).join(':');

const validFlowMilestone = allowedFlowTypes.some(
  (type) =>
    flowOccurrenceKey ===
    `execution-${type}-${flowActivityId}`,
);

if (!validFlowMilestone) {
  return;
}

verifiedFlowRequest = flowRequest;

}


  
  // A standalone rating must never be assigned automatically.
  if (!phone || !incomingMessageId) {
    return;
  }

  // Flow replies use the previously verified token.
  // Numeric replies must reference an original WhatsApp message.
  if (!isFlowReply && !originalMessageId) {
    return;
  }

  const outgoing = isFlowReply
    ? verifiedFlowRequest
    : await this.messageRepository.findOne({
        where: {
          metaMessageId: originalMessageId,
          direction: WhatsappMessageDirection.OUTBOUND,
          automationKey: 'CUSTOMER_PROJECT_UPDATE',
          referenceType: 'EXECUTION_ACTIVITY',
          recipientPhone: phone,
        },
      });

  if (!outgoing) {
    return;
  }


  if (
    ![
      WhatsappMessageStatus.SENT,
      WhatsappMessageStatus.DELIVERED,
      WhatsappMessageStatus.READ,
    ].includes(outgoing.status)
  ) {
    return;
  }

  const activityId = Number(outgoing.referenceId);

  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return;
  }

  // Only the three execution activities with scheduling automation.
  const allowedActivityTypes = [
    'STRUCTURE_WORK',
    'PANEL_INSTALLED',
    'INVERTER_INSTALLED',
  ];

  const occurrenceKey = String(
    outgoing.deduplicationKey || '',
  ).split(':').slice(3).join(':');

  
const allowed = allowedActivityTypes.some((type) => {
  const expectedOccurrenceKey =
    `execution-${type}-${activityId}`;

  return occurrenceKey === expectedOccurrenceKey;
});


  if (!allowed) {
    return;
  }


  // Verify the actual execution activity in the database.
  const activityRepository =
    this.messageRepository.manager.getRepository(
      ProjectExecutionActivity,
    );

  const executionActivity =
    await activityRepository.findOne({
      where: { id: activityId },
    });

  if (!executionActivity) {
    return;
  }

  const permittedActivityTypes = [
    ProjectExecutionActivityType.STRUCTURE_WORK,
    ProjectExecutionActivityType.PANEL_INSTALLED,
    ProjectExecutionActivityType.INVERTER_INSTALLED,
  ];

  if (
    !permittedActivityTypes.includes(
      executionActivity.activityType,
    ) ||
    executionActivity.status !==
      ProjectExecutionActivityStatus.COMPLETED
  ) {
    return;
  }

  // The outgoing request must match the activity's actual type.
  if (
    occurrenceKey !==
    `execution-${executionActivity.activityType}-${activityId}`
  ) {
    return;
  }


  await this.messageRepository.manager.transaction(
    async (manager) => {
      // Serialize feedback processing for this activity.
      await manager.query(
        'SELECT pg_advisory_xact_lock($1, $2)',
        [87421, activityId],
      );

      const messages = manager.getRepository(WhatsappMessage);

      const alreadyRated = await messages.findOne({
        where: {
          direction: WhatsappMessageDirection.INBOUND,
          automationKey: 'CUSTOMER_EXECUTION_RATING',
          referenceType: 'EXECUTION_ACTIVITY',
          referenceId: String(activityId),
        },
      });

      if (alreadyRated) {
        return;
      }

      const incoming = await messages.findOne({
        where: {
          metaMessageId: incomingMessageId,
          direction: WhatsappMessageDirection.INBOUND,
          recipientPhone: phone,
        },
      });

      if (!incoming || incoming.automationKey) {
        return;
      }

      
incoming.automationKey = 'CUSTOMER_EXECUTION_RATING';
incoming.referenceType = 'EXECUTION_ACTIVITY';
incoming.referenceId = String(activityId);

// Store the numeric rating in the existing report-compatible field.
incoming.messageBody = response;

// Preserve the complete original WhatsApp payload.
// For Flow submissions, this includes the optional feedback.
incoming.metaPayload = params.payload;

await messages.save(incoming);


      console.log('Customer execution activity rating recorded:', {
        activityId,
        rating: Number(response),
        messageId: incomingMessageId,
      });
    },
  );
}


  async processCustomerProjectConfirmationReply(params: {
  from: string;
  messageId: string;
  messageBody: string | null;
  payload: Record<string, any>;
}): Promise<void> {
  const response = String(params.messageBody || '')
    .trim()
    .toUpperCase();

  if (response !== 'YES' && response !== 'CORRECTION') {
    return;
  }

  const incomingMessageId = String(params.messageId || '').trim();
  const phone = this.normalizePhone(params.from);

  const originalMessageId = String(
    params.payload?.context?.id || '',
  ).trim();

  // Never accept a generic YES without a reply
  // referencing the original confirmation message.
  if (!phone || !incomingMessageId || !originalMessageId) {
    return;
  }

  // Verify the original message was sent by this CRM
  // specifically for project confirmation.
  const outgoingMessage = await this.messageRepository.findOne({
    where: {
      metaMessageId: originalMessageId,
      direction: WhatsappMessageDirection.OUTBOUND,
      automationKey: 'CUSTOMER_PROJECT_CONFIRMATION',
      recipientPhone: phone,
    },
  });

  if (!outgoingMessage || outgoingMessage.referenceType !== 'PROJECT') {
    return;
  }

  if (
    ![
      WhatsappMessageStatus.SENT,
      WhatsappMessageStatus.DELIVERED,
      WhatsappMessageStatus.READ,
    ].includes(outgoingMessage.status)
  ) {
    return;
  }

  const projectId = Number(outgoingMessage.referenceId);

  if (!Number.isSafeInteger(projectId) || projectId <= 0) {
    return;
  }

  const nextStatus =
    response === 'YES'
      ? ProjectCustomerConfirmationStatus.CONFIRMED
      : ProjectCustomerConfirmationStatus.CORRECTION_REQUESTED;

  const phoneVariants = [
  phone,
  phone.startsWith('91') && phone.length === 12
    ? phone.slice(2)
    : phone,
  `0${phone}`,
];

const processed = await this.projectCustomerConfirmationRepository.manager.transaction(
  async (manager) => {
    const confirmationRepository =
      manager.getRepository(ProjectCustomerConfirmation);

    const historyRepository =
      manager.getRepository(ProjectCustomerConfirmationHistory);

    // Only one response can transition a pending request.
    const result = await confirmationRepository
      .createQueryBuilder()
      .update(ProjectCustomerConfirmation)
      .set({
        status: nextStatus,
        responseMessageId: incomingMessageId,
        responseText: response,
        respondedAt: new Date(),
      })
      .where('"projectId" = :projectId', { projectId })
      .andWhere('"status" = :pending', {
        pending: ProjectCustomerConfirmationStatus.PENDING,
      })
      .andWhere('"requestMessageId" = :originalMessageId', {
        originalMessageId,
      })
      .andWhere('"requestedAt" IS NOT NULL')
      .andWhere(
        `REGEXP_REPLACE("customerPhone", '[^0-9]', '', 'g') IN (:...phoneVariants)`,
        { phoneVariants },
      )
      .execute();

    if (result.affected !== 1) {
      return false;
    }

    const confirmation = await confirmationRepository.findOne({
      where: { projectId },
    });

    if (!confirmation) {
      throw new Error(
        `Confirmation record missing after update for project ${projectId}`,
      );
    }

    const eventType =
      response === 'YES'
        ? ProjectCustomerConfirmationEventType.CUSTOMER_CONFIRMED
        : ProjectCustomerConfirmationEventType.CORRECTION_REQUESTED;

    await historyRepository.save(
      historyRepository.create({
        projectId,
        confirmationId: confirmation.id,
        eventType,
        previousStatus:
          ProjectCustomerConfirmationStatus.PENDING,
        newStatus: nextStatus,
        requestMessageId: originalMessageId,
        responseMessageId: incomingMessageId,
        responseText: response,
        customerPhone: confirmation.customerPhone,
        projectSnapshot: confirmation.projectSnapshot,
        performedBy: null,
        remarks: null,
      }),
    );

    return true;
  },
);

if (processed) {
  console.log('Customer project confirmation response:', {
    projectId,
    status: nextStatus,
    messageId: incomingMessageId,
  });
}
}

 async updateMessageStatus(params: {
  messageId: string;
  status: string;
  payload?: Record<string, unknown> | null;
}) {
  if (!params.messageId) {
    return;
  }

  const status = String(
    params.status || '',
  ).toLowerCase();

  if (
    ![
      'sent',
      'delivered',
      'read',
      'failed',
    ].includes(status)
  ) {
    return;
  }

  return this.messageRepository.manager
    .transaction(async (tx) => {
      const repository =
        tx.getRepository(WhatsappMessage);

      const log =
        await repository.findOne({
          where: {
            metaMessageId:
              params.messageId,

            direction:
              WhatsappMessageDirection.OUTBOUND,
          },

          lock: {
            mode: 'pessimistic_write',
          },
        });

      if (!log) {
        console.warn(
          'WhatsApp status received for unknown message:',
          params.messageId,
        );

        return;
      }

      const rawTimestamp =
        Number(
          params.payload?.timestamp || 0,
        );

      const eventAt =
        Number.isFinite(rawTimestamp) &&
        rawTimestamp > 0 &&
        rawTimestamp * 1000 <=
          Date.now() + 60000
          ? new Date(rawTimestamp * 1000)
          : new Date();

      const earliestDate = (
        existing: Date | null,
        incoming: Date,
      ): Date => {
        if (!existing) {
          return incoming;
        }

        return new Date(existing).getTime() <=
          incoming.getTime()
          ? existing
          : incoming;
      };

      let updatePayload = false;

      /*
       * SENT
       *
       * Never downgrade a delivered,
       * read or failed message.
       */
      if (status === 'sent') {
        log.sentAt = earliestDate(
          log.sentAt,
          eventAt,
        );

        if (
          log.status ===
            WhatsappMessageStatus.PENDING ||
          log.status ===
            WhatsappMessageStatus.SENT
        ) {
          log.status =
            WhatsappMessageStatus.SENT;

          updatePayload = true;
        }
      }

      /*
       * DELIVERED
       *
       * Preserve READ status and the
       * earliest known delivery timestamp.
       */
      if (status === 'delivered') {
        log.deliveredAt = earliestDate(
          log.deliveredAt,
          eventAt,
        );

        if (
          log.status !==
          WhatsappMessageStatus.READ
        ) {
          log.status =
            WhatsappMessageStatus.DELIVERED;

          updatePayload = true;
        }

        log.errorCode = null;
        log.errorMessage = null;
      }

      /*
       * READ
       *
       * Reading a message also confirms
       * that it was delivered.
       */
      if (status === 'read') {
        log.status =
          WhatsappMessageStatus.READ;

        log.deliveredAt = earliestDate(
          log.deliveredAt,
          eventAt,
        );

        log.readAt = earliestDate(
          log.readAt,
          eventAt,
        );

        log.errorCode = null;
        log.errorMessage = null;

        updatePayload = true;
      }

      /*
       * FAILED
       *
       * Never overwrite confirmed
       * delivery or read evidence.
       */
      if (status === 'failed') {
        if (
          log.status ===
            WhatsappMessageStatus.DELIVERED ||
          log.status ===
            WhatsappMessageStatus.READ ||
          log.deliveredAt ||
          log.readAt
        ) {
          return log;
        }

        log.status =
          WhatsappMessageStatus.FAILED;

        log.failedAt = earliestDate(
          log.failedAt,
          eventAt,
        );

        const payload: any =
          params.payload;

        const error =
          payload?.errors?.[0] ||
          payload?.error ||
          null;

        if (error?.code !== undefined) {
          log.errorCode =
            String(error.code);
        }

        if (
          error?.message ||
          error?.title
        ) {
          log.errorMessage =
            error.message ||
            error.title;
        }

        updatePayload = true;
      }

      if (
        updatePayload &&
        params.payload
      ) {
        log.metaPayload =
          params.payload;
      }

      return repository.save(log);
    });
}
}