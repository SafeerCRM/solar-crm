import { StaffComplaint } from '../staff-complaint/staff-complaint.entity';
import { CustomerComplaint } from '../customer-portal/customer-complaint.entity';
import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository, IsNull, In, SelectQueryBuilder, ObjectLiteral } from 'typeorm';
import {
  WhatsappMessage,
  WhatsappRecipientType,
} from './whatsapp-message.entity';
import { Dealer } from '../dealer/dealer.entity';
import { DealerComplaint } from '../dealer/dealer-complaint.entity';
import { User } from '../users/user.entity';

import { WhatsappService } from './whatsapp.service';

import {
  ComplaintResolutionFeedback,
  ComplaintFeedbackType,
  ComplaintFeedbackStatus,
  ComplaintFeedbackRequestStatus,
} from './complaint-resolution-feedback.entity';

@Injectable()
export class ComplaintResolutionFeedbackService {
  private readonly logger = new Logger(
    ComplaintResolutionFeedbackService.name,
  );

  constructor(
    @InjectRepository(ComplaintResolutionFeedback)
    private readonly feedbackRepository:
      Repository<ComplaintResolutionFeedback>,

    private readonly whatsappService: WhatsappService,
  ) {}


  // Caller must hold a pessimistic write lock on the complaint
  // and use the same transaction manager for the status update.
  async createResolutionFeedback(
    manager: EntityManager,
    input: {
      complaintType: ComplaintFeedbackType;
      complaintId: number;
      recipientId: number | null;
      recipientName?: string | null;
      recipientPhone?: string | null;
      resolvedBy?: number | null;
      resolvedByName?: string | null;
      resolvedAt?: Date;
    },
  ): Promise<number> {
    const repository = manager.getRepository(
      ComplaintResolutionFeedback,
    );

    let recipientName = input.recipientName || null;
    let recipientPhone = input.recipientPhone || null;

    if (
      input.complaintType === ComplaintFeedbackType.STAFF &&
      input.recipientId
    ) {
      const staff = await manager.getRepository(User).findOne({
        where: {
          id: input.recipientId,
          isHidden: false,
        },
      });

      recipientName = staff?.name || recipientName;
      recipientPhone = staff?.mobileNumber || null;
    }

    if (input.complaintType === ComplaintFeedbackType.DEALER) {
      const dealer = input.recipientId
        ? await manager.getRepository(Dealer).findOne({
            where: {
              id: input.recipientId,
              isHidden: false,
            },
          })
        : null;

      recipientName = dealer?.dealerName || recipientName;
      recipientPhone = dealer?.phone || null;
    }

    const previous = await repository.findOne({
      where: {
        complaintType: input.complaintType,
        complaintId: input.complaintId,
      },
      order: {
        resolutionCycle: 'DESC',
      },
    });

    const feedback = repository.create({
      complaintType: input.complaintType,
      complaintId: input.complaintId,
      recipientId: input.recipientId,
      recipientName,
      recipientPhone,
      resolutionCycle: (previous?.resolutionCycle || 0) + 1,
      resolvedBy: input.resolvedBy || null,
      resolvedByName: input.resolvedByName || null,
      resolvedAt: input.resolvedAt || new Date(),
      requestStatus: ComplaintFeedbackRequestStatus.PENDING,
    });

    const saved = await repository.save(feedback);

    return saved.id;
  }


  applyFeedbackFilter<T extends ObjectLiteral>(
    query: SelectQueryBuilder<T>,
    complaintType: ComplaintFeedbackType,
    filter?: string,
  ): void {
    const value = String(filter || '').trim().toUpperCase();

    if (!value || value === 'ALL') {
      return;
    }

    const latest = `
      SELECT f."id"
      FROM "complaint_resolution_feedback" f
      WHERE f."complaintType" = :resolutionFeedbackType
        AND f."complaintId" = ${query.alias}."id"
      ORDER BY f."resolutionCycle" DESC
      LIMIT 1
    `;

    const current = `
      SELECT 1
      FROM "complaint_resolution_feedback" cf
      WHERE cf."id" = (${latest})
    `;

    const params = {
      resolutionFeedbackType: complaintType,
    };

    const resolvedCondition =
      complaintType === ComplaintFeedbackType.STAFF
        ? `${query.alias}."status" = 'RESOLVED'`
        : `${query.alias}."status" IN ('RESOLVED', 'CLOSED')`;

    switch (value) {
      case 'SATISFIED':
      case 'NOT_SATISFIED':
        query.andWhere(
          `(${resolvedCondition}) AND EXISTS (
            ${current}
            AND cf."feedbackStatus" = :resolutionFeedbackStatus
          )`,
          {
            ...params,
            resolutionFeedbackStatus: value,
          },
        );
        break;

      case 'AWAITING_RESPONSE':
        query.andWhere(
          `(${resolvedCondition}) AND EXISTS (
            ${current}
            AND cf."feedbackStatus" = 'PENDING'
            AND cf."requestStatus" = 'SENT'
          )`,
          params,
        );
        break;

      case 'NOT_SENT':
        query.andWhere(
          `(${resolvedCondition}) AND EXISTS (
            ${current}
            AND cf."feedbackStatus" = 'PENDING'
            AND cf."requestStatus" IN ('FAILED', 'SKIPPED')
          )`,
          params,
        );
        break;

      case 'REQUEST_PENDING':
        query.andWhere(
          `(${resolvedCondition}) AND EXISTS (
            ${current}
            AND cf."feedbackStatus" = 'PENDING'
            AND cf."requestStatus" = 'PENDING'
          )`,
          params,
        );
        break;

      case 'NO_FEEDBACK':
        query.andWhere(
          `NOT EXISTS (${current})`,
          params,
        );
        break;
    }
  }

  async attachFeedbackHistory<
    T extends { id: number; status: string },
  >(
    complaintType: ComplaintFeedbackType,
    complaints: T[],
  ) {
    if (!complaints.length) {
      return [];
    }

    const records = await this.feedbackRepository.find({
      where: {
        complaintType,
        complaintId: In(
          complaints.map((complaint) => complaint.id),
        ),
      },
      order: {
        resolutionCycle: 'DESC',
      },
    });

    const grouped = new Map<number, any[]>();

    for (const record of records) {
      const history = grouped.get(record.complaintId) || [];

      history.push({
        id: record.id,
        resolutionCycle: record.resolutionCycle,
        feedbackStatus: record.feedbackStatus,
        requestStatus: record.requestStatus,
        feedbackReason: record.feedbackReason,
        resolvedByName: record.resolvedByName,
        resolvedAt: record.resolvedAt,
        requestedAt: record.requestedAt,
        respondedAt: record.respondedAt,
        reasonRequestedAt: record.reasonRequestedAt,
        reasonReceivedAt: record.reasonReceivedAt,
        reasonPromptFailed: Boolean(
          record.errorMessage?.startsWith(
            'REASON_REQUEST_FAILED:',
          ),
        ),
      });

      grouped.set(record.complaintId, history);
    }

    return complaints.map((complaint) => {
      const feedbackHistory =
        grouped.get(complaint.id) || [];

      const currentlyResolved =
        complaintType === ComplaintFeedbackType.STAFF
          ? complaint.status === 'RESOLVED'
          : ['RESOLVED', 'CLOSED'].includes(
              complaint.status,
            );

      return {
        ...complaint,
        resolutionFeedback: currentlyResolved
          ? feedbackHistory[0] || null
          : null,
        resolutionFeedbackHistory: feedbackHistory,
      };
    });
  }

  async dispatchResolutionFeedback(feedbackId: number | null) {
    if (!feedbackId) {
      return;
    }

    try {
      await this.sendFeedbackRequest(feedbackId);
    } catch (error) {
      this.logger.error(
        `Unable to dispatch complaint feedback ${feedbackId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }
  }




  private async isCurrentResolution(
    feedback: ComplaintResolutionFeedback,
    manager?: EntityManager,
  ): Promise<boolean> {
    const db = manager || this.feedbackRepository.manager;

    const lock = manager
      ? { mode: 'pessimistic_write' as const }
      : undefined;

    if (feedback.complaintType === ComplaintFeedbackType.STAFF) {
      const complaint = await db
        .getRepository(StaffComplaint)
        .findOne({
          where: {
            id: feedback.complaintId,
            isHidden: false,
          },
          lock,
        });

      if (complaint?.status !== 'RESOLVED') {
        return false;
      }
    } else if (
      feedback.complaintType === ComplaintFeedbackType.DEALER
    ) {
      const complaint = await db
        .getRepository(DealerComplaint)
        .findOne({
          where: {
            id: feedback.complaintId,
          },
          lock,
        });

      if (
        !complaint ||
        complaint.dealerId !== feedback.recipientId ||
        !['RESOLVED', 'CLOSED'].includes(complaint.status)
      ) {
        return false;
      }

    } else {
      const complaint = await db
        .getRepository(CustomerComplaint)
        .findOne({
          where: {
            id: feedback.complaintId,
            isHidden: false,
          },
          lock,
        });

      if (
        !complaint ||
        !['RESOLVED', 'CLOSED'].includes(complaint.status)
      ) {
        return false;
      }
    }

    const latest = await db
      .getRepository(ComplaintResolutionFeedback)
      .findOne({
        where: {
          complaintType: feedback.complaintType,
          complaintId: feedback.complaintId,
        },
        order: {
          resolutionCycle: 'DESC',
        },
      });

    return latest?.id === feedback.id;
  }

  async handleIncomingMessage(message: any): Promise<void> {
    const incomingId = String(message?.id || '').trim();
    const contextId = String(message?.context?.id || '').trim();

    const phone =
      this.whatsappService.checkAutomationRolloutRecipient(
        String(message?.from || ''),
      ).recipientPhone;

    if (!incomingId || !contextId || !phone) {
      return;
    }

    const payload = String(
      message?.button?.payload ||
      message?.interactive?.button_reply?.id ||
      '',
    ).trim();

    const match = payload.match(
      /^COMPLAINT_FEEDBACK_(YES|NO)_([1-9][0-9]*)$/,
    );

    if (match) {
      const feedbackId = Number(match[2]);

      if (!Number.isSafeInteger(feedbackId)) {
        return;
      }

      const feedback = await this.feedbackRepository.findOne({
        where: {
          id: feedbackId,
          recipientPhone: phone,
        },
      });

      if (!feedback) {
        return;
      }

      const automationKey =
        `${feedback.complaintType}_COMPLAINT_RESOLUTION_FEEDBACK`;

      const outbound = await this.feedbackRepository.manager
        .getRepository(WhatsappMessage)
        .createQueryBuilder('message')
        .where('message.metaMessageId = :contextId', {
          contextId,
        })
        .andWhere('message.direction = :direction', {
          direction: 'OUTBOUND',
        })
        .andWhere('message.recipientPhone = :phone', {
          phone,
        })
        .andWhere('message.automationKey = :automationKey', {
          automationKey,
        })
        .andWhere('message.referenceType = :referenceType', {
          referenceType: 'COMPLAINT_RESOLUTION_FEEDBACK',
        })
        .andWhere('message.referenceId = :referenceId', {
          referenceId: String(feedback.id),
        })
        .andWhere('message.status IN (:...statuses)', {
          statuses: ['SENT', 'DELIVERED', 'READ'],
        })
        .getOne();

      if (!outbound) {
        return;
      }

      if (
        feedback.requestMessageId &&
        feedback.requestMessageId !== contextId
      ) {
        return;
      }

      if (!(await this.isCurrentResolution(feedback))) {
        return;
      }

      const satisfied = match[1] === 'YES';

      const updated = await this.feedbackRepository.manager.transaction(
        async (manager) => {
          if (!(await this.isCurrentResolution(feedback, manager))) {
            return null;
          }

          return manager
            .getRepository(ComplaintResolutionFeedback)
            .update(
        {
          id: feedback.id,
          recipientPhone: phone,
          feedbackStatus: ComplaintFeedbackStatus.PENDING,
          responseMessageId: IsNull(),
        },
        {
          feedbackStatus: satisfied
            ? ComplaintFeedbackStatus.SATISFIED
            : ComplaintFeedbackStatus.NOT_SATISFIED,
          requestStatus: ComplaintFeedbackRequestStatus.SENT,
          requestMessageId: contextId,
          requestedAt: outbound.sentAt || outbound.createdAt,
          responseMessageId: incomingId,
          respondedAt: new Date(),
          errorMessage: null,
        },
      );

        },
      );

      if (!updated?.affected) {
        return;
      }

      if (!satisfied) {
        await this.sendOptionalReasonPrompt(feedback);
      }

      return;
    }

    if (message?.type !== 'text') {
      return;
    }

    const reason = String(message?.text?.body || '').trim();

    if (!reason) {
      return;
    }

    let feedback = await this.feedbackRepository.findOne({
      where: {
        recipientPhone: phone,
        reasonRequestMessageId: contextId,
        feedbackStatus: ComplaintFeedbackStatus.NOT_SATISFIED,
      },
    });

    if (!feedback) {
      const outbound = await this.feedbackRepository.manager
        .getRepository(WhatsappMessage)
        .createQueryBuilder('message')
        .where('message.metaMessageId = :contextId', {
          contextId,
        })
        .andWhere('message.recipientPhone = :phone', {
          phone,
        })
        .andWhere('message.direction = :direction', {
          direction: 'OUTBOUND',
        })
        .andWhere('message.automationKey = :key', {
          key: 'COMPLAINT_FEEDBACK_REASON_REQUEST',
        })
        .andWhere('message.referenceType = :referenceType', {
          referenceType: 'COMPLAINT_RESOLUTION_FEEDBACK',
        })
        .andWhere('message.status IN (:...statuses)', {
          statuses: ['SENT', 'DELIVERED', 'READ'],
        })
        .getOne();

      if (!outbound) {
        return;
      }

      const feedbackId = Number(outbound.referenceId);

      if (
        !Number.isSafeInteger(feedbackId) ||
        feedbackId <= 0
      ) {
        return;
      }

      feedback = await this.feedbackRepository.findOne({
        where: {
          id: feedbackId,
          recipientPhone: phone,
          feedbackStatus: ComplaintFeedbackStatus.NOT_SATISFIED,
        },
      });

      if (
        !feedback ||
        (
          feedback.reasonRequestMessageId &&
          feedback.reasonRequestMessageId !== contextId
        )
      ) {
        return;
      }

      await this.feedbackRepository.update(feedback.id, {
        reasonRequestMessageId: contextId,
        reasonRequestedAt: outbound.sentAt || outbound.createdAt,
      });
    }

    const reasonFeedback = feedback;

    await this.feedbackRepository.manager.transaction(
      async (manager) => {
        if (
          !(await this.isCurrentResolution(reasonFeedback, manager))
        ) {
          return;
        }

        await manager
          .getRepository(ComplaintResolutionFeedback)
          .update(
      {
        id: feedback.id,
        recipientPhone: phone,
        feedbackStatus: ComplaintFeedbackStatus.NOT_SATISFIED,
        reasonMessageId: IsNull(),
      },
      {
        feedbackReason: reason,
        reasonMessageId: incomingId,
        reasonReceivedAt: new Date(),
      },
    );
      },
    );
  }

  private async sendOptionalReasonPrompt(
    feedback: ComplaintResolutionFeedback,
  ): Promise<void> {
    if (!(await this.isCurrentResolution(feedback))) {
      return;
    }

    const phone = feedback.recipientPhone || '';

    const rollout =
      this.whatsappService.checkAutomationRolloutRecipient(phone);

    if (
      !rollout.globalAutomationsEnabled ||
      rollout.sendMode !== 'PRODUCTION' ||
      !rollout.recipientAllowed ||
      !rollout.recipientPhone
    ) {
      return;
    }

    const message = [
      'आपकी प्रतिक्रिया के लिए धन्यवाद।',
      '',
      'शिकायत क्रमांक: ' + feedback.complaintId,
      '',
      'यदि आप चाहें, तो कृपया बताएं कि आप शिकायत के समाधान से संतुष्ट क्यों नहीं हैं।',
      '',
      'कारण बताना वैकल्पिक है।',
      'कृपया इसी संदेश पर Reply करके अपना कारण लिखें।',
      '',
      'टीम आदित्य सोलर्स',
    ].join('\n');

    try {
      const result = await this.whatsappService.sendTextMessage(
        phone,
        message,
        {
          recipientType: WhatsappRecipientType[feedback.complaintType],
          recipientName: feedback.recipientName ?? undefined,
          automationKey: 'COMPLAINT_FEEDBACK_REASON_REQUEST',
          referenceType: 'COMPLAINT_RESOLUTION_FEEDBACK',
          referenceId: feedback.id,
          deduplicationKey:
            'COMPLAINT_FEEDBACK_REASON_REQUEST:' + feedback.id,
        },
      );

      const messageId = result?.messages?.[0]?.id;

      if (!messageId) {
        throw new Error('REASON_REQUEST_MESSAGE_ID_MISSING');
      }

      await this.feedbackRepository.update(feedback.id, {
        reasonRequestMessageId: messageId,
        reasonRequestedAt: new Date(),
      });
    } catch (error) {
      await this.feedbackRepository.update(feedback.id, {
        errorMessage:
          'REASON_REQUEST_FAILED: ' +
          (error instanceof Error ? error.message : 'UNKNOWN_ERROR'),
      });

      this.logger.error(
        'Complaint reason prompt failed: ' + feedback.id,
      );
    }
  }


  private async recoverRequestFromLog(
    feedback: ComplaintResolutionFeedback,
    automationKey: string,
  ): Promise<boolean> {
    const deduplicationKey = [
      automationKey,
      'COMPLAINT_RESOLUTION_FEEDBACK',
      String(feedback.id),
      'resolution-request',
    ].join(':');

    const log = await this.feedbackRepository.manager
      .getRepository(WhatsappMessage)
      .findOne({
        where: {
          deduplicationKey,
        },
      });

    if (!log) {
      return false;
    }

    if (
      ['SENT', 'DELIVERED', 'READ'].includes(log.status) &&
      log.metaMessageId
    ) {
      await this.feedbackRepository.update(feedback.id, {
        requestStatus: ComplaintFeedbackRequestStatus.SENT,
        requestMessageId: log.metaMessageId,
        requestedAt: log.sentAt || log.createdAt,
        recipientPhone: log.recipientPhone,
        errorMessage: null,
      });

      return true;
    }

    if (log.status === 'FAILED') {
      await this.feedbackRepository.update(
        {
          id: feedback.id,
          requestStatus: ComplaintFeedbackRequestStatus.PENDING,
        },
        {
          requestStatus: ComplaintFeedbackRequestStatus.FAILED,
          errorMessage:
            log.errorMessage || 'WHATSAPP_REQUEST_FAILED',
        },
      );
    }

    // Never resend an existing request automatically.
    return true;
  }

  async sendFeedbackRequest(feedbackId: number) {
    const feedback = await this.feedbackRepository.findOne({
      where: { id: feedbackId },
    });

    if (
      !feedback ||
      feedback.requestStatus !==
        ComplaintFeedbackRequestStatus.PENDING
    ) {
      return;
    }

    const automationKey =
      `${feedback.complaintType}_COMPLAINT_RESOLUTION_FEEDBACK`;

    try {
      if (
        await this.recoverRequestFromLog(
          feedback,
          automationKey,
        )
      ) {
        return;
      }

      if (!(await this.isCurrentResolution(feedback))) {
        await this.feedbackRepository.update(
          {
            id: feedback.id,
            requestStatus: ComplaintFeedbackRequestStatus.PENDING,
          },
          {
            requestStatus: ComplaintFeedbackRequestStatus.SKIPPED,
            errorMessage: 'RESOLUTION_NO_LONGER_CURRENT',
          },
        );

        return;
      }

      const rollout =
        this.whatsappService.checkAutomationRolloutRecipient(
          feedback.recipientPhone || '',
        );

      if (!rollout.recipientPhone) {
        await this.feedbackRepository.update(feedback.id, {
          requestStatus: ComplaintFeedbackRequestStatus.SKIPPED,
          errorMessage: 'RECIPIENT_PHONE_MISSING',
        });

        return;
      }

      await this.feedbackRepository.update(feedback.id, {
        recipientPhone: rollout.recipientPhone,
      });

      const result = await this.whatsappService.executeAutomation({
        automationKey,
        recipientPhone: rollout.recipientPhone,
        recipientName: feedback.recipientName ?? undefined,
        referenceType: 'COMPLAINT_RESOLUTION_FEEDBACK',
        referenceId: feedback.id,
        occurrenceKey: 'resolution-request',
        components: [
          {
            type: 'body',
            parameters: [
              {
                type: 'text',
                text: feedback.recipientName?.trim() || 'महोदय',
              },
              {
                type: 'text',
                text: String(feedback.complaintId),
              },
            ],
          },
          {
            type: 'button',
            sub_type: 'quick_reply',
            index: '0',
            parameters: [
              {
                type: 'payload',
                payload: `COMPLAINT_FEEDBACK_YES_${feedback.id}`,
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
                payload: `COMPLAINT_FEEDBACK_NO_${feedback.id}`,
              },
            ],
          },
        ],
      });

      if (!result.sent) {
        if (result.reason === 'ALREADY_PROCESSED') {
          await this.recoverRequestFromLog(
            feedback,
            automationKey,
          );

          return;
        }

        await this.feedbackRepository.update(
          {
            id: feedback.id,
            requestStatus: ComplaintFeedbackRequestStatus.PENDING,
          },
          {
            requestStatus: ComplaintFeedbackRequestStatus.SKIPPED,
            errorMessage: result.reason || 'REQUEST_SKIPPED',
          },
        );

        return;
      }

      const metaMessageId = result.result?.messages?.[0]?.id;

      if (!metaMessageId) {
        throw new Error('WHATSAPP_MESSAGE_ID_MISSING');
      }

      await this.feedbackRepository.update(feedback.id, {
        requestStatus: ComplaintFeedbackRequestStatus.SENT,
        requestMessageId: metaMessageId,
        requestedAt: new Date(),
        errorMessage: null,
      });
    } catch (error) {
      if (
        await this.recoverRequestFromLog(
          feedback,
          automationKey,
        )
      ) {
        return;
      }

      await this.feedbackRepository.update(
        {
          id: feedback.id,
          requestStatus: ComplaintFeedbackRequestStatus.PENDING,
        },
        {
          requestStatus: ComplaintFeedbackRequestStatus.FAILED,
          errorMessage:
            error instanceof Error
              ? error.message
              : 'COMPLAINT_FEEDBACK_SEND_FAILED',
        },
      );

      this.logger.error(
        `Complaint feedback request failed: ${feedback.id}`,
      );
    }
  }
}
