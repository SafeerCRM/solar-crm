import {
  Injectable,
  Logger,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  PortalDeviceToken,
  PortalDeviceType,
} from '../customer-portal/portal-device-token.entity';

import {
  User,
  UserRole,
} from '../users/user.entity';

import {
  PushNotificationService,
} from './push-notification.service';

import {
  StaffPushDelivery,
  StaffPushDeliveryStatus,
} from './staff-push-delivery.entity';

@Injectable()
export class StaffPushNotificationService {
  private readonly logger = new Logger(
    StaffPushNotificationService.name,
  );

  constructor(
    @InjectRepository(PortalDeviceToken)
    private readonly deviceTokenRepository:
      Repository<PortalDeviceToken>,

    @InjectRepository(User)
    private readonly userRepository:
      Repository<User>,

      @InjectRepository(StaffPushDelivery)
private readonly deliveryRepository:
  Repository<StaffPushDelivery>,

    private readonly pushNotificationService:
      PushNotificationService,
  ) {}

  async sendMeetingManagerAssignment(
    meeting: {
      id: number;
      assignedTo?: number | null;
      customerName?: string | null;
      address?: string | null;
      gpsAddress?: string | null;
      scheduledAt?: Date | string | null;
      meetingCategory?: string | null;
      status?: string | null;
    },
    actorUserId: number,
    occurrenceKey: string,
  ) {
    try {
      const meetingId = Number(meeting.id);

      const managerId = Number(
        meeting.assignedTo || 0,
      );

      if (
        !Number.isInteger(meetingId) ||
        meetingId <= 0 ||
        !Number.isInteger(managerId) ||
        managerId <= 0
      ) {
        return;
      }

      if (
        String(meeting.status || '')
          .trim()
          .toUpperCase() !== 'SCHEDULED'
      ) {
        return;
      }

      if (
        String(meeting.meetingCategory || '')
          .trim()
          .toUpperCase() === 'SOLARMITER'
      ) {
        return;
      }

      if (
        managerId === Number(actorUserId)
      ) {
        return;
      }

      const scheduledAt = meeting.scheduledAt
        ? new Date(meeting.scheduledAt)
        : null;

      if (
        !scheduledAt ||
        Number.isNaN(scheduledAt.getTime())
      ) {
        return;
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
            'isHidden',
          ],
        });

      if (
        !manager ||
        !manager.roles?.includes(
          UserRole.MEETING_MANAGER,
        )
      ) {
        return;
      }

      const devices =
        await this.deviceTokenRepository.find({
          where: {
            portalType: PortalDeviceType.STAFF,
            portalUserId: managerId,
            isActive: true,
          },
        });

      if (!devices.length) {
        this.logger.log(
          `Meeting ${meetingId}: No active staff push device for user ${managerId}`,
        );

        return;
      }

      const meetingDate =
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(scheduledAt);

      const meetingTime =
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }).format(scheduledAt);

      const title = 'New Meeting Assigned';

      const body =
        `A meeting has been assigned to you for ` +
        `${meetingDate} at ${meetingTime}. ` +
        `Tap to view details.`;

      const data: Record<string, string> = {
        relatedEntityType: 'MEETING',
        relatedEntityId: String(meetingId),
        eventType: 'MEETING_MANAGER_ASSIGNMENT',
        recipientUserId: String(managerId),
        occurrenceKey: String(occurrenceKey),
      };

      for (const device of devices) {
  let deliveryId: number | null = null;

  try {
    const deduplicationKey = [
      'MEETING_MANAGER_ASSIGNMENT',
      meetingId,
      managerId,
      device.id,
      occurrenceKey,
    ].join(':');

    const reservation =
      await this.deliveryRepository
        .createQueryBuilder()
        .insert()
        .into(StaffPushDelivery)
        .values({
          eventType:
            'MEETING_MANAGER_ASSIGNMENT',
          referenceId: meetingId,
          recipientUserId: managerId,
          deviceTokenId: device.id,
          occurrenceKey: String(occurrenceKey),
          deduplicationKey,
          status:
            StaffPushDeliveryStatus.PENDING,
        })
        .onConflict(
          '("deduplicationKey") DO NOTHING',
        )
        .returning(['id'])
        .execute();

    if (!reservation.raw?.length) {
      this.logger.log(
        `Meeting ${meetingId}: Duplicate push skipped for user ${managerId}, device ${device.id}`,
      );

      continue;
    }

    deliveryId = Number(
      reservation.raw[0].id,
    );

    const activeDevice =
      await this.deviceTokenRepository.findOne({
        where: {
          id: device.id,
          portalType: PortalDeviceType.STAFF,
          portalUserId: managerId,
          fcmToken: device.fcmToken,
          isActive: true,
        },
      });

    if (!activeDevice) {
      await this.deliveryRepository.update(
        deliveryId,
        {
          status:
            StaffPushDeliveryStatus.SKIPPED,
          errorMessage:
            'Device no longer active for recipient',
        },
      );

      continue;
    }

    const messageId =
      await this.pushNotificationService.sendToToken(
        activeDevice.fcmToken,
        title,
        body,
        data,
      );

    if (!messageId) {
      await this.deliveryRepository.update(
        deliveryId,
        {
          status:
            StaffPushDeliveryStatus.SKIPPED,
          errorMessage:
            'Firebase push service unavailable',
        },
      );

      continue;
    }

    await this.deliveryRepository.update(
      deliveryId,
      {
        status:
          StaffPushDeliveryStatus.SENT,
        firebaseMessageId: messageId,
        sentAt: new Date(),
        errorMessage: null,
      },
    );

    this.logger.log(
      `Meeting ${meetingId}: Push sent to staff user ${managerId}, device ${device.id}`,
    );
  } catch (error: any) {
    const errorCode = String(
      error?.code || '',
    );

    try {
      if (deliveryId) {
        await this.deliveryRepository.update(
          {
            id: deliveryId,
            status:
              StaffPushDeliveryStatus.PENDING,
          },
          {
            status:
              StaffPushDeliveryStatus.FAILED,
            errorMessage:
              errorCode ||
              'PUSH_DELIVERY_ERROR',
          },
        );
      }
    } catch {
      this.logger.warn(
        `Meeting ${meetingId}: Unable to update push delivery status`,
      );
    }

    if (
      errorCode ===
        'messaging/registration-token-not-registered' ||
      errorCode ===
        'messaging/invalid-registration-token'
    ) {
      try {
        const deactivateQuery =
  this.deviceTokenRepository
    .createQueryBuilder()
    .update(PortalDeviceToken)
    .set({
      isActive: false,
    })
    .where('id = :id', {
      id: device.id,
    })
    .andWhere('"portalType" = :portalType', {
      portalType: PortalDeviceType.STAFF,
    })
    .andWhere('"portalUserId" = :managerId', {
      managerId,
    })
    .andWhere('"fcmToken" = :fcmToken', {
      fcmToken: device.fcmToken,
    })
    .andWhere('"isActive" = true');

if (device.lastRegisteredAt) {
  const registeredAt = device.lastRegisteredAt
    .toISOString()
    .slice(0, 23)
    .replace('T', ' ');

  deactivateQuery.andWhere(
    `DATE_TRUNC('milliseconds', "lastRegisteredAt")
      = CAST(:registeredAt AS timestamp)`,
    { registeredAt },
  );
} else {
  deactivateQuery.andWhere(
    '"lastRegisteredAt" IS NULL',
  );
}

const result = await deactivateQuery.execute();

this.logger.log(
  `Staff device ${device.id}: Invalid token cleanup affected ${result.affected ?? 0} row(s)`,
);
      } catch {
        this.logger.warn(
          `Unable to deactivate staff device ${device.id}`,
        );
      }
    }

    this.logger.warn(
      `Meeting ${meetingId}: Push failed for staff user ${managerId}, device ${device.id}: ${errorCode || 'UNKNOWN_ERROR'}`,
    );
  }
}
    } catch (error: any) {
      this.logger.error(
        `Meeting assignment push failed: ${error?.message || 'Unknown error'}`,
      );
    }
  }


 async sendMeetingFollowupReminder(followUp: {
  id: number;
  meetingId: number;
  createdBy: number;
  assignedTo?: number | null;
  followUpDate: Date | string;
}) {
  const followUpId = Number(followUp.id);
  const meetingId = Number(followUp.meetingId);

  const managerId = Number(
    followUp.assignedTo ||
    followUp.createdBy ||
    0,
  );

    try {
      if (
        !Number.isInteger(followUpId) ||
        followUpId <= 0 ||
        !Number.isInteger(meetingId) ||
        meetingId <= 0 ||
        !Number.isInteger(managerId) ||
        managerId <= 0
      ) {
        return;
      }

      const scheduledAt = new Date(
        followUp.followUpDate,
      );

      if (Number.isNaN(scheduledAt.getTime())) {
        return;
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
            'isHidden',
          ],
        });

      if (
        !manager ||
        !manager.roles?.includes(
          UserRole.MEETING_MANAGER,
        )
      ) {
        return;
      }

      const devices =
        await this.deviceTokenRepository.find({
          where: {
            portalType: PortalDeviceType.STAFF,
            portalUserId: managerId,
            isActive: true,
          },
        });

      if (!devices.length) {
        this.logger.log(
          `Follow-up ${followUpId}: No active staff push device for user ${managerId}`,
        );

        return;
      }

      const dateParts =
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(scheduledAt);

      const getPart = (type: string) =>
        dateParts.find(
          (part) => part.type === type,
        )?.value;

      const dateKey =
        `${getPart('year')}-${getPart('month')}-${getPart('day')}`;

      const displayDate =
        new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(scheduledAt);

      const occurrenceKey =
        `followup-${followUpId}-${dateKey}`;

      const eventType =
        'MEETING_FOLLOWUP_REMINDER';

      const title =
        'Meeting Follow-up Due Today';

      const body =
        `You have a meeting follow-up scheduled for today, ` +
        `${displayDate}. Tap to view meeting details.`;

      const data: Record<string, string> = {
        relatedEntityType: 'MEETING',
        relatedEntityId: String(meetingId),
        eventType,
        recipientUserId: String(managerId),
        followUpId: String(followUpId),
        occurrenceKey,
      };

      for (const device of devices) {
        let deliveryId: number | null = null;

        try {
          const deduplicationKey = [
            eventType,
            followUpId,
            managerId,
            device.id,
            occurrenceKey,
          ].join(':');

          const reservation =
            await this.deliveryRepository
              .createQueryBuilder()
              .insert()
              .into(StaffPushDelivery)
              .values({
                eventType,
                referenceId: meetingId,
                recipientUserId: managerId,
                deviceTokenId: device.id,
                occurrenceKey,
                deduplicationKey,
                status:
                  StaffPushDeliveryStatus.PENDING,
              })
              .onConflict(
                '("deduplicationKey") DO NOTHING',
              )
              .returning(['id'])
              .execute();

          if (!reservation.raw?.length) {
            continue;
          }

          deliveryId = Number(
            reservation.raw[0].id,
          );

          const activeDevice =
            await this.deviceTokenRepository.findOne({
              where: {
                id: device.id,
                portalType: PortalDeviceType.STAFF,
                portalUserId: managerId,
                fcmToken: device.fcmToken,
                isActive: true,
              },
            });

          if (!activeDevice) {
            await this.deliveryRepository.update(
              deliveryId,
              {
                status:
                  StaffPushDeliveryStatus.SKIPPED,
                errorMessage:
                  'Device no longer active for recipient',
              },
            );

            continue;
          }

          const messageId =
            await this.pushNotificationService.sendToToken(
              activeDevice.fcmToken,
              title,
              body,
              data,
            );

          if (!messageId) {
            await this.deliveryRepository.update(
              deliveryId,
              {
                status:
                  StaffPushDeliveryStatus.SKIPPED,
                errorMessage:
                  'Firebase push service unavailable',
              },
            );

            continue;
          }

          await this.deliveryRepository.update(
            deliveryId,
            {
              status:
                StaffPushDeliveryStatus.SENT,
              firebaseMessageId: messageId,
              sentAt: new Date(),
              errorMessage: null,
            },
          );

          this.logger.log(
            `Follow-up ${followUpId}: Reminder sent to user ${managerId}, device ${device.id}`,
          );
        } catch (error: any) {
          const errorCode = String(
            error?.code || '',
          );

          try {
            if (deliveryId) {
              await this.deliveryRepository.update(
                {
                  id: deliveryId,
                  status:
                    StaffPushDeliveryStatus.PENDING,
                },
                {
                  status:
                    StaffPushDeliveryStatus.FAILED,
                  errorMessage:
                    errorCode ||
                    'PUSH_DELIVERY_ERROR',
                },
              );
            }
          } catch {
            this.logger.warn(
              `Follow-up ${followUpId}: Unable to update delivery status`,
            );
          }

          if (
            errorCode ===
              'messaging/registration-token-not-registered' ||
            errorCode ===
              'messaging/invalid-registration-token'
          ) {
            try {
             const deactivateQuery =
  this.deviceTokenRepository
    .createQueryBuilder()
    .update(PortalDeviceToken)
    .set({
      isActive: false,
    })
    .where('id = :id', {
      id: device.id,
    })
    .andWhere('"portalType" = :portalType', {
      portalType: PortalDeviceType.STAFF,
    })
    .andWhere('"portalUserId" = :managerId', {
      managerId,
    })
    .andWhere('"fcmToken" = :fcmToken', {
      fcmToken: device.fcmToken,
    })
    .andWhere('"isActive" = true');

if (device.lastRegisteredAt) {
  const registeredAt = device.lastRegisteredAt
    .toISOString()
    .slice(0, 23)
    .replace('T', ' ');

  deactivateQuery.andWhere(
    `DATE_TRUNC('milliseconds', "lastRegisteredAt")
      = CAST(:registeredAt AS timestamp)`,
    { registeredAt },
  );
} else {
  deactivateQuery.andWhere(
    '"lastRegisteredAt" IS NULL',
  );
}

const result = await deactivateQuery.execute();

this.logger.log(
  `Staff device ${device.id}: Invalid token cleanup affected ${result.affected ?? 0} row(s)`,
);
            } catch {
              this.logger.warn(
                `Unable to deactivate staff device ${device.id}`,
              );
            }
          }

          this.logger.warn(
            `Follow-up ${followUpId}: Reminder failed for user ${managerId}, device ${device.id}: ${errorCode || 'UNKNOWN_ERROR'}`,
          );
        }
      }
    } catch (error: any) {
      this.logger.error(
        `Meeting follow-up reminder failed: ${error?.message || 'Unknown error'}`,
      );
    }
  }

}