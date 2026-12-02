
import {
  Injectable,
  Logger,
} from '@nestjs/common';

import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import {
  FollowUp,
  FollowUpStatus,
} from './follow-up.entity';

import { Meeting } from '../meeting/meeting.entity';

import {
  StaffPushNotificationService,
} from '../push-notification/staff-push-notification.service';

@Injectable()
export class MeetingFollowupReminderService {
  private readonly logger = new Logger(
    MeetingFollowupReminderService.name,
  );

  constructor(
    @InjectRepository(FollowUp)
    private readonly followUpRepository:
      Repository<FollowUp>,

    @InjectRepository(Meeting)
    private readonly meetingRepository:
      Repository<Meeting>,

    private readonly staffPushNotificationService:
      StaffPushNotificationService,
  ) {}

  @Cron('0 0 9 * * *', {
    name: 'meeting-followup-push-reminder',
    timeZone: 'Asia/Kolkata',
    waitForCompletion: true,
  })
  async handleMeetingFollowupReminderCron() {
    try {
      const now = new Date();

      const dateParts =
        new Intl.DateTimeFormat('en-GB', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(now);

      const getPart = (type: string) =>
        dateParts.find(
          (part) => part.type === type,
        )?.value;

      const dateKey =
        `${getPart('year')}-` +
        `${getPart('month')}-` +
        `${getPart('day')}`;

      const start = new Date(
        `${dateKey}T00:00:00+05:30`,
      );

      const end = new Date(
        start.getTime() +
        24 * 60 * 60 * 1000,
      );

      const startUTC = start
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

      const endUTC = end
        .toISOString()
        .slice(0, 19)
        .replace('T', ' ');

      const followUps =
        await this.followUpRepository
          .createQueryBuilder('followUp')
          .where(
            'followUp.sourceModule = :sourceModule',
            {
              sourceModule: 'MEETING',
            },
          )
          .andWhere(
            'followUp.meetingId IS NOT NULL',
          )
          .andWhere(
            'followUp.meetingId > 0',
          )
          .andWhere(
            'followUp.tradingMeetingId IS NULL',
          )
          .andWhere(
            'followUp.status = :status',
            {
              status: FollowUpStatus.PENDING,
            },
          )
          .andWhere(
            'followUp.followUpDate >= CAST(:start AS timestamp)',
            {
              start: startUTC,
            },
          )
          .andWhere(
            'followUp.followUpDate < CAST(:end AS timestamp)',
            {
              end: endUTC,
            },
          )
          .orderBy(
            'followUp.followUpDate',
            'ASC',
          )
          .getMany();

      this.logger.log(
        `Meeting follow-up reminders for ${dateKey}: ` +
        `${followUps.length} pending follow-ups found`,
      );

      let processed = 0;
      let skipped = 0;

      for (const candidate of followUps) {
        try {
          const followUp =
            await this.followUpRepository
              .createQueryBuilder('followUp')
              .where(
                'followUp.id = :id',
                { id: candidate.id },
              )
              .andWhere(
                'followUp.status = :status',
                {
                  status:
                    FollowUpStatus.PENDING,
                },
              )
              .andWhere(
                'followUp.sourceModule = :sourceModule',
                {
                  sourceModule: 'MEETING',
                },
              )
              .andWhere(
                'followUp.tradingMeetingId IS NULL',
              )
              .andWhere(
                'followUp.followUpDate >= CAST(:start AS timestamp)',
                { start: startUTC },
              )
              .andWhere(
                'followUp.followUpDate < CAST(:end AS timestamp)',
                { end: endUTC },
              )
              .getOne();

          if (!followUp) {
            skipped++;
            continue;
          }

          const managerId = Number(
            followUp.assignedTo ||
            followUp.createdBy ||
            0,
          );

          const meetingId = Number(
            followUp.meetingId || 0,
          );

          if (
            !Number.isInteger(managerId) ||
            managerId <= 0 ||
            !Number.isInteger(meetingId) ||
            meetingId <= 0
          ) {
            skipped++;
            continue;
          }

          const meeting =
            await this.meetingRepository.findOne({
              where: {
                id: meetingId,
              },
              select: ['id'],
            });

          if (!meeting) {
            skipped++;

            this.logger.warn(
              `Follow-up ${followUp.id}: ` +
              `Linked meeting ${meetingId} not found`,
            );

            continue;
          }

          await this.staffPushNotificationService
            .sendMeetingFollowupReminder({
              id: followUp.id,
              meetingId,
              createdBy: followUp.createdBy,
              assignedTo: followUp.assignedTo,
              followUpDate: followUp.followUpDate,
            });

          processed++;
        } catch (error: any) {
          skipped++;

          this.logger.warn(
            `Follow-up ${candidate.id}: ` +
            `${error?.message || 'Unknown error'}`,
          );
        }
      }

      this.logger.log(
        `Meeting follow-up reminder processing completed ` +
        `for ${dateKey}. ` +
        `Processed: ${processed}, skipped: ${skipped}`,
      );
    } catch (error: any) {
      this.logger.error(
        `Meeting follow-up reminder cron failed: ` +
        `${error?.message || 'Unknown error'}`,
      );
    }
  }
}
