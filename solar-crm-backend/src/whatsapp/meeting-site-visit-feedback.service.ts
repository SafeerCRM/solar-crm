import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

import {
  Meeting,
  MeetingStatus,
  MeetingType,
} from '../meeting/meeting.entity';

import {
  MeetingSiteVisitFeedback,
  SiteVisitFeedbackStatus,
  SiteVisitFeedbackRequestStatus,
} from './meeting-site-visit-feedback.entity';

import { WhatsappService } from './whatsapp.service';
import {
  WhatsappMessage,
  WhatsappMessageDirection,
  WhatsappMessageType,
  WhatsappRecipientType,
} from './whatsapp-message.entity';

import { WhatsappAutomation } from './whatsapp-automation.entity';

@Injectable()
export class MeetingSiteVisitFeedbackService {
  private readonly logger = new Logger(
    MeetingSiteVisitFeedbackService.name,
  );

  private readonly automationKey =
    'CUSTOMER_SITE_VISIT_FEEDBACK';

  private readonly referenceType =
    'MEETING_SITE_VISIT_FEEDBACK';

  constructor(
    private readonly dataSource: DataSource,
    private readonly whatsappService: WhatsappService,
  ) {}

  private cleanText(
    value: unknown,
    fallback: string,
  ): string {
    const text = String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim();

    return Array.from(text || fallback)
      .slice(0, 100)
      .join('');
  }

  private formatDate(value: Date): string {
    return new Intl.DateTimeFormat('hi-IN', {
      timeZone: 'Asia/Kolkata',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(value);
  }

  async prepareCompletion(
    tx: EntityManager,
    meeting: Meeting,
    previousMeeting: Meeting | null,
    user: any,
  ): Promise<MeetingSiteVisitFeedback | null> {
    if (!tx.queryRunner?.isTransactionActive) {
      throw new Error(
        'Site visit feedback preparation requires a transaction',
      );
    }

    try {
      return await tx.transaction(
        (nestedTx) => this.prepareCompletionInternal(
          nestedTx,
          meeting,
          previousMeeting,
          user,
        ),
      );
    } catch (error: unknown) {
      this.logger.error(
        `Site visit feedback preparation failed for meeting ${meeting.id}: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );

      return null;
    }
  }

  private async prepareCompletionInternal(
    tx: EntityManager,
    meeting: Meeting,
    previousMeeting: Meeting | null,
    user: any,
  ): Promise<MeetingSiteVisitFeedback | null> {
      if (!tx.queryRunner?.isTransactionActive) {
        throw new Error(
          'Site visit feedback preparation requires a transaction',
        );
      }
      const roles = Array.isArray(user?.roles)
        ? user.roles
        : [user?.role].filter(Boolean);

      const actorId = Number(user?.id ?? user?.sub);

      if (
        !roles.includes('MEETING_MANAGER') ||
        !Number.isSafeInteger(actorId) ||
        actorId <= 0 ||
        Number(meeting.assignedTo) !== actorId ||
        meeting.meetingType !== MeetingType.SITE_VISIT ||
        meeting.status !== MeetingStatus.COMPLETED ||
        previousMeeting?.status === MeetingStatus.COMPLETED ||
        !String(meeting.gpsPhotoUrl || '').trim()
      ) {
        return null;
      }

      const automation =
        await tx.getRepository(WhatsappAutomation).findOne({
          where: {
            automationKey: this.automationKey,
          },
        });

      if (!automation?.isEnabled) {
        return null;
      }

      const rollout =
        this.whatsappService.checkAutomationRolloutRecipient(
          String(meeting.mobile || ''),
        );

      if (
        !rollout.globalAutomationsEnabled ||
        rollout.sendMode !== 'PRODUCTION' ||
        !rollout.recipientAllowed ||
        !/^91[6-9]\d{9}$/.test(
          rollout.recipientPhone || '',
        )
      ) {
        return null;
      }

      const groupId = Number(
        meeting.meetingGroupId || meeting.id,
      );

      const sourceId = Number(
        previousMeeting?.id || meeting.id,
      );

      const meetingRepository =
        tx.getRepository(Meeting);

      await tx.query(
        `SELECT pg_advisory_xact_lock(
          hashtextextended($1::text, 0)
        )`,
        [`MEETING_ACCOUNTABILITY_GROUP:${groupId}`],
      );

          const latest = await meetingRepository
            .createQueryBuilder('m')
            .where(
              'COALESCE(m."meetingGroupId", m.id) = :groupId',
              { groupId },
            )
            .orderBy('m.id', 'DESC')
            .getOne();

          if (
            !latest ||
            latest.id !== meeting.id ||
            latest.status !== MeetingStatus.COMPLETED ||
            latest.meetingType !== MeetingType.SITE_VISIT ||
            Number(latest.assignedTo) !== actorId
          ) {
            return null;
          }

          // Validate the actual immediately preceding version.
          const predecessor = await meetingRepository
            .createQueryBuilder('m')
            .where(
              'COALESCE(m."meetingGroupId", m.id) = :groupId',
              { groupId },
            )
            .andWhere('m.id < :meetingId', {
              meetingId: meeting.id,
            })
            .orderBy('m.id', 'DESC')
            .getOne();

          if (previousMeeting) {
            if (
              !predecessor ||
              predecessor.id !== sourceId ||
              predecessor.status === MeetingStatus.COMPLETED
            ) {
              return null;
            }
          } else if (predecessor) {
            return null;
          }

          const repository = tx.getRepository(
            MeetingSiteVisitFeedback,
          );

          const existing = await repository.findOne({
            where: [
              { meetingId: meeting.id },
              {
                meetingGroupId: groupId,
                sourceMeetingId: sourceId,
              },
            ],
          });

          if (existing) {
            return null;
          }

          // Feedback history remains available even when
          // a completed meeting is rescheduled in place.
          const previousFeedback = await repository.findOne({
            where: {
              meetingGroupId: groupId,
            },
            order: {
              completedAt: 'DESC',
              id: 'DESC',
            },
          });

          if (previousFeedback) {
            const previousSchedule = previousFeedback.scheduledAt
              ? new Date(previousFeedback.scheduledAt).getTime()
              : NaN;

            const currentSchedule =
              new Date(latest.scheduledAt).getTime();

            if (
              !Number.isFinite(previousSchedule) ||
              !Number.isFinite(currentSchedule) ||
              currentSchedule === previousSchedule
            ) {
              return null;
            }

            const explicitReschedule = await meetingRepository
              .createQueryBuilder('m')
              .where(
                'COALESCE(m."meetingGroupId", m.id) = :groupId',
                { groupId },
              )
              .andWhere(
                'm.id >= :previousId AND m.id < :meetingId',
                {
                  previousId: previousFeedback.meetingId,
                  meetingId: latest.id,
                },
              )
              .andWhere('m.status = :status', {
                status: MeetingStatus.RESCHEDULED,
              })
              .andWhere(
                'm."scheduledAt" = :schedule',
                { schedule: latest.scheduledAt },
              )
              .andWhere(
                'm."updatedAt" > :completedAt',
                {
                  completedAt: previousFeedback.completedAt,
                },
              )
              .getOne();

            if (!explicitReschedule) {
              return null;
            }
          }

          // Do not treat ordinary reopening or editing
          // of a completed meeting as another site visit.
          const priorCompletion = await meetingRepository
            .createQueryBuilder('m')
            .where(
              'COALESCE(m."meetingGroupId", m.id) = :groupId',
              { groupId },
            )
            .andWhere('m.id < :meetingId', {
              meetingId: meeting.id,
            })
            .andWhere('m.status IN (:...statuses)', {
              statuses: [
                MeetingStatus.COMPLETED,
                MeetingStatus.CONVERTED_TO_PROJECT,
              ],
            })
            .andWhere('m."meetingType" = :type', {
              type: MeetingType.SITE_VISIT,
            })
            .orderBy('m.id', 'DESC')
            .getOne();

          if (priorCompletion) {
            const reschedule = await meetingRepository
              .createQueryBuilder('m')
              .where(
                'COALESCE(m."meetingGroupId", m.id) = :groupId',
                { groupId },
              )
              .andWhere(
                'm.id > :previousId AND m.id < :meetingId',
                {
                  previousId: priorCompletion.id,
                  meetingId: meeting.id,
                },
              )
              .andWhere('m.status = :status', {
                status: MeetingStatus.RESCHEDULED,
              })
              .andWhere(
                'm."scheduledAt" IS DISTINCT FROM :oldSchedule',
                {
                  oldSchedule: priorCompletion.scheduledAt,
                },
              )
              .getOne();

            if (
              !reschedule ||
              new Date(latest.scheduledAt).getTime() ===
                new Date(
                  priorCompletion.scheduledAt,
                ).getTime()
            ) {
              return null;
            }
          }

          return repository.save(
            repository.create({
              meetingId: latest.id,
              meetingGroupId: groupId,
              sourceMeetingId: sourceId,

              recipientName: this.cleanText(
                latest.customerName,
                'ग्राहक',
              ),

              recipientPhone: rollout.recipientPhone,

              meetingManagerId: actorId,

              meetingManagerName: this.cleanText(
                latest.assignedToName,
                'आदित्य सोलर्स प्रतिनिधि',
              ),

              completedBy: actorId,

              completedByName: this.cleanText(
                latest.updatedByName ||
                  latest.assignedToName,
                'Meeting Manager',
              ),

              completedAt: latest.createdAt,
              scheduledAt: latest.scheduledAt,

              feedbackStatus:
                SiteVisitFeedbackStatus.PENDING,

              requestStatus:
                SiteVisitFeedbackRequestStatus.PENDING,
            }),
          );
  }

  async dispatchPendingFeedback(
    feedbackId: number,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(
      MeetingSiteVisitFeedback,
    );

    try {
      const claim = await repository.update(
        {
          id: feedbackId,
          requestStatus:
            SiteVisitFeedbackRequestStatus.PENDING,
          feedbackStatus:
            SiteVisitFeedbackStatus.PENDING,
        },
        {
          requestStatus:
            SiteVisitFeedbackRequestStatus.PROCESSING,
        },
      );

      if (claim.affected !== 1) {
        return;
      }

      const feedback = await repository.findOne({
        where: { id: feedbackId },
      });

      if (feedback) {
        await this.sendFeedbackRequest(feedback);
      }
    } catch (error: unknown) {
      this.logger.error(
        `Site visit feedback dispatch ${feedbackId}: ${
          error instanceof Error
            ? error.message
            : String(error)
        }`,
      );
    }
  }

  private async sendFeedbackRequest(
    feedback: MeetingSiteVisitFeedback,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(
      MeetingSiteVisitFeedback,
    );

    const deduplicationKey = [
      this.automationKey,
      this.referenceType,
      String(feedback.id),
      'site-visit-request',
    ].join(':');


    // Feedback is intended for a recent site visit.
    if (
      Date.now() - feedback.completedAt.getTime() >=
      24 * 60 * 60 * 1000
    ) {
      await repository.update(
        {
          id: feedback.id,
          requestStatus:
            SiteVisitFeedbackRequestStatus.PROCESSING,
        },
        {
          requestStatus:
            SiteVisitFeedbackRequestStatus.SKIPPED,
          errorMessage:
            'SITE_VISIT_FEEDBACK_REQUEST_EXPIRED',
        },
      );

      return;
    }

    const latest = await this.dataSource
      .getRepository(Meeting)
      .createQueryBuilder('m')
      .where(
        'COALESCE(m."meetingGroupId", m.id) = :groupId',
        { groupId: feedback.meetingGroupId },
      )
      .orderBy('m.id', 'DESC')
      .getOne();

    const rollout =
      this.whatsappService.checkAutomationRolloutRecipient(
        String(latest?.mobile || ''),
      );

    const automation =
      await this.whatsappService.getAutomation(
        this.automationKey,
      );

    if (
      !latest ||
      latest.id !== feedback.meetingId ||
      latest.status !== MeetingStatus.COMPLETED ||
      latest.meetingType !== MeetingType.SITE_VISIT ||
      Number(latest.assignedTo) !== feedback.meetingManagerId ||
      !String(latest.gpsPhotoUrl || '').trim() ||
      rollout.recipientPhone !== feedback.recipientPhone ||
      !rollout.recipientAllowed ||
      !rollout.globalAutomationsEnabled ||
      rollout.sendMode !== 'PRODUCTION' ||
      !automation?.isEnabled
    ) {
      await repository.update(
        {
          id: feedback.id,
          requestStatus:
            SiteVisitFeedbackRequestStatus.PROCESSING,
        },
        {
          requestStatus:
            SiteVisitFeedbackRequestStatus.SKIPPED,
          errorMessage:
            'SITE_VISIT_PRE_SEND_VALIDATION_CHANGED',
        },
      );

      return;
    }

    let failureReason: string | null = null;

    try {
      const result =
        await this.whatsappService.executeAutomation({
          automationKey: this.automationKey,

          recipientPhone: feedback.recipientPhone || '',

          recipientName:
            feedback.recipientName ?? undefined,

          referenceType: this.referenceType,
          referenceId: feedback.id,
          occurrenceKey: 'site-visit-request',

          components: [
            {
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  text: feedback.recipientName || 'ग्राहक',
                },
                {
                  type: 'text',
                  text:
                    feedback.meetingManagerName ||
                    'आदित्य सोलर्स प्रतिनिधि',
                },
                {
                  type: 'text',
                  text: this.formatDate(
                    feedback.completedAt,
                  ),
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
                  payload: `MSVF_YES:${feedback.id}`,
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
                  payload: `MSVF_NO:${feedback.id}`,
                },
              ],
            },
          ],
        });

      if (!result.sent && 'reason' in result) {
        failureReason = String(result.reason);
      }
    } catch (error: unknown) {
      failureReason =
        error instanceof Error
          ? error.message
          : String(error);
    }

    const message = await this.dataSource
      .getRepository(WhatsappMessage)
      .findOne({
        where: { deduplicationKey },
      });

    if (
      message?.metaMessageId &&
      message.direction === WhatsappMessageDirection.OUTBOUND &&
      message.messageType === WhatsappMessageType.TEMPLATE &&
      message.recipientType === WhatsappRecipientType.CUSTOMER &&
      message.automationKey === this.automationKey &&
      message.referenceType === this.referenceType &&
      message.referenceId === String(feedback.id) &&
      message.templateName === 'customer_site_visit_feedback_hi' &&
      message.templateLanguage === 'hi' &&
      message.recipientPhone === feedback.recipientPhone &&
      ['SENT', 'DELIVERED', 'READ'].includes(
        message.status,
      )
    ) {
      await repository.update(
        {
          id: feedback.id,
          requestStatus:
            SiteVisitFeedbackRequestStatus.PROCESSING,
        },
        {
          requestStatus:
            SiteVisitFeedbackRequestStatus.SENT,

          requestMessageId: message.metaMessageId,

          requestedAt:
            message.sentAt || message.createdAt,

          errorMessage: null,
        },
      );

      return;
    }

    await repository.update(
      {
        id: feedback.id,
        requestStatus:
          SiteVisitFeedbackRequestStatus.PROCESSING,
      },
      {
        requestStatus:
          SiteVisitFeedbackRequestStatus.FAILED,

        errorMessage:
          message?.errorMessage ||
          failureReason ||
          'WHATSAPP_MESSAGE_ID_UNAVAILABLE',
      },
    );
  }
}
