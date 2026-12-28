import { Injectable, Logger } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { DealerOrderFeedback } from './dealer-order-feedback.entity';
import { WhatsappService } from './whatsapp.service';
import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageStatus,
  WhatsappMessageType,
  WhatsappRecipientType,
} from './whatsapp-message.entity';

const KEY = 'DEALER_ORDER_FEEDBACK';
const REASON_KEY = 'DEALER_ORDER_FEEDBACK_REASON_REQUEST';
const REF = 'DEALER_ORDER_FEEDBACK';

@Injectable()
export class DealerOrderFeedbackService {
  private readonly logger = new Logger(
    DealerOrderFeedbackService.name,
  );

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
  ) {}

  private get repository() {
    return this.dataSource.getRepository(DealerOrderFeedback);
  }

  private get messages() {
    return this.dataSource.getRepository(WhatsappMessage);
  }

  private errorText(error: unknown): string {
    return error instanceof Error
      ? error.message
      : String(error);
  }

  private async canSend(phone: string) {
    const rollout =
      this.whatsappService.checkAutomationRolloutRecipient(phone);

    return (
      rollout.recipientAllowed &&
      rollout.globalAutomationsEnabled &&
      rollout.sendMode === 'PRODUCTION' &&
      await this.whatsappService.isAutomationEnabled(KEY)
    );
  }

  async requestFeedback(input: {
    orderId: number;
    invoiceId: number;
    dealerId: number;
    orderNumber: string;
    recipientName: string;
    recipientPhone: string;
  }): Promise<void> {
    let feedback: DealerOrderFeedback | undefined;

    try {
      const rollout =
        this.whatsappService.checkAutomationRolloutRecipient(
          input.recipientPhone,
        );

      if (
        !/^91[6-9]\d{9}$/.test(rollout.recipientPhone) ||
        !(await this.canSend(input.recipientPhone))
      ) {
        return;
      }

      if (await this.repository.findOne({
        where: { orderId: input.orderId },
      })) {
        return;
      }

      feedback = await this.repository.save(
        this.repository.create({
          ...input,
          recipientPhone: rollout.recipientPhone,
          feedbackStatus: 'PENDING',
          requestStatus: 'PENDING',
        }),
      );

      const result =
        await this.whatsappService.executeAutomation({
          automationKey: KEY,
          recipientPhone: feedback.recipientPhone,
          recipientName: feedback.recipientName,
          referenceType: REF,
          referenceId: feedback.id,
          occurrenceKey: 'feedback-request',
          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: feedback.recipientName,
                },
                {
                  type: 'text',
                  text: feedback.orderNumber,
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
                  payload: `DOF_YES:${feedback.id}`,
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
                  payload: `DOF_NO:${feedback.id}`,
                },
              ],
            },
          ],
        });

      const log = await this.messages.findOne({
        where: {
          direction: WhatsappMessageDirection.OUTBOUND,
          automationKey: KEY,
          referenceType: REF,
          referenceId: String(feedback.id),
          recipientPhone: feedback.recipientPhone,
          recipientType: WhatsappRecipientType.DEALER,
          messageType: WhatsappMessageType.TEMPLATE,
          templateName: 'dealer_order_feedback_hi',
          templateLanguage: 'hi',
          status: In([
            WhatsappMessageStatus.SENT,
            WhatsappMessageStatus.DELIVERED,
            WhatsappMessageStatus.READ,
          ]),
        },
      });

      if (log?.metaMessageId) {
        await this.repository.update(feedback.id, {
          requestStatus: 'SENT',
          requestMessageId: log.metaMessageId,
          requestedAt: log.sentAt || log.createdAt,
          errorMessage: null,
        });
      } else {
        await this.repository.update(
          { id: feedback.id, requestStatus: 'PENDING' },
          {
            requestStatus: 'FAILED',
            errorMessage: result.sent
              ? 'WHATSAPP_MESSAGE_ID_UNAVAILABLE'
              : String(result.reason || 'SEND_FAILED'),
          },
        );
      }
    } catch (error) {
      if (feedback) {
        await this.repository.update(
          { id: feedback.id, requestStatus: 'PENDING' },
          {
            requestStatus: 'FAILED',
            errorMessage: this.errorText(error),
          },
        );
      }

      this.logger.error(
        `Dealer feedback request failed for order ${input.orderId}: ${this.errorText(error)}`,
      );
    }
  }

  async handleIncomingMessage(message: any): Promise<void> {
    const messageId = String(message?.id || '').trim();
    const contextId = String(message?.context?.id || '').trim();

    const phone =
      this.whatsappService.checkAutomationRolloutRecipient(
        String(message?.from || ''),
      ).recipientPhone;

    const timestamp = Number(message?.timestamp);
    const receivedAt = new Date(timestamp * 1000);

    if (
      !messageId ||
      !contextId ||
      !/^91[6-9]\d{9}$/.test(phone) ||
      !Number.isSafeInteger(timestamp) ||
      timestamp <= 0 ||
      receivedAt.getTime() > Date.now() + 300000
    ) {
      return;
    }

    const payload = String(
      message?.button?.payload ||
      message?.interactive?.button_reply?.id ||
      '',
    );

    const match = /^(DOF_YES|DOF_NO):([1-9]\d*)$/.exec(payload);

    if (match) {
      const id = Number(match[2]);

      if (!Number.isSafeInteger(id)) return;

      const feedback = await this.repository.findOne({
        where: {
          id,
          recipientPhone: phone,
          requestMessageId: contextId,
          requestStatus: 'SENT',
        },
      });

      if (
        !feedback ||
        !feedback.requestedAt ||
        timestamp < Math.floor(feedback.requestedAt.getTime() / 1000)
      ) {
        return;
      }

      const satisfied = match[1] === 'DOF_YES';

      const updated = await this.repository.update(
        {
          id,
          feedbackStatus: 'PENDING',
          requestMessageId: contextId,
          recipientPhone: phone,
        },
        {
          feedbackStatus: satisfied
            ? 'SATISFIED'
            : 'NOT_SATISFIED_REASON_PENDING',
          responseMessageId: messageId,
          respondedAt: receivedAt,
        },
      );

      if (updated.affected === 1 && !satisfied) {
        await this.sendReasonPrompt(feedback, receivedAt);
      }

      return;
    }

    if (message?.type !== 'text') return;

    const reason = String(message?.text?.body || '').trim();

    if (!reason || reason.length > 5000) return;

    const feedback = await this.repository.findOne({
      where: {
        recipientPhone: phone,
        reasonRequestMessageId: contextId,
        feedbackStatus: 'NOT_SATISFIED_REASON_PENDING',
      },
    });

    if (
      !feedback ||
      !feedback.reasonRequestedAt ||
      timestamp <
        Math.floor(feedback.reasonRequestedAt.getTime() / 1000)
    ) {
      return;
    }

    await this.repository.update(
      {
        id: feedback.id,
        feedbackStatus: 'NOT_SATISFIED_REASON_PENDING',
        reasonRequestMessageId: contextId,
        recipientPhone: phone,
      },
      {
        feedbackStatus: 'NOT_SATISFIED',
        feedbackReason: reason,
        reasonMessageId: messageId,
        reasonReceivedAt: receivedAt,
        errorMessage: null,
      },
    );
  }

  private async sendReasonPrompt(
    feedback: DealerOrderFeedback,
    respondedAt: Date,
  ): Promise<void> {
    try {
      if (
        !(await this.canSend(feedback.recipientPhone)) ||
        Date.now() - respondedAt.getTime() >= 86400000
      ) {
        throw new Error('REASON_REQUEST_NOT_ALLOWED');
      }

      const text = [
        'हमें खेद है कि आप हमारी सेवाओं से संतुष्ट नहीं हैं।',
        '',
        'कृपया अपनी असंतुष्टि का कारण बताएं, ताकि हम अपनी सेवाओं में सुधार कर सकें।',
        '',
        'कृपया इसी संदेश पर Reply करके अपना कारण लिखें।',
        '',
        'धन्यवाद,',
        'टीम Aditya Solars',
      ].join('\n');

      const result = await this.whatsappService.sendTextMessage(
        feedback.recipientPhone,
        text,
        {
          recipientType: WhatsappRecipientType.DEALER,
          recipientName: feedback.recipientName,
          automationKey: REASON_KEY,
          referenceType: REF,
          referenceId: feedback.id,
          deduplicationKey:
            `${REASON_KEY}:${REF}:${feedback.id}:reason-request`,
        },
      );

      const messageId = result?.messages?.[0]?.id;

      if (!messageId) {
        throw new Error('REASON_MESSAGE_ID_UNAVAILABLE');
      }

      await this.repository.update(
        {
          id: feedback.id,
          feedbackStatus: 'NOT_SATISFIED_REASON_PENDING',
        },
        {
          reasonRequestMessageId: messageId,
          reasonRequestedAt: new Date(),
          errorMessage: null,
        },
      );
    } catch (error) {
      await this.repository.update(
        {
          id: feedback.id,
          feedbackStatus: 'NOT_SATISFIED_REASON_PENDING',
        },
        {
          errorMessage: this.errorText(error),
        },
      );

      this.logger.error(
        `Dealer feedback reason request failed: ${this.errorText(error)}`,
      );
    }
  }

  private serialize(feedback: DealerOrderFeedback) {
    const status =
      feedback.feedbackStatus !== 'PENDING'
        ? feedback.feedbackStatus
        : feedback.requestStatus === 'SENT'
          ? 'AWAITING_RESPONSE'
          : ['FAILED', 'SKIPPED'].includes(feedback.requestStatus)
            ? 'NOT_SENT'
            : 'REQUEST_PENDING';

    return {
      id: feedback.id,
      orderId: feedback.orderId,
      invoiceId: feedback.invoiceId,
      status,
      feedbackStatus: feedback.feedbackStatus,
      requestStatus: feedback.requestStatus,
      feedbackReason: feedback.feedbackReason,
      requestedAt: feedback.requestedAt,
      respondedAt: feedback.respondedAt,
      reasonRequestedAt: feedback.reasonRequestedAt,
      reasonReceivedAt: feedback.reasonReceivedAt,
      hasError: Boolean(feedback.errorMessage),
    };
  }

  async getFeedbackMap(orderIds: number[]) {
    if (!orderIds.length) {
      return new Map<number, ReturnType<typeof this.serialize>>();
    }

    const rows = await this.repository.find({
      where: { orderId: In(orderIds) },
    });

    return new Map(
      rows.map(row => [row.orderId, this.serialize(row)]),
    );
  }
}
