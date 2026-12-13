import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { randomUUID } from 'crypto';

import { Meeting } from '../meeting/meeting.entity';
import { UserRole } from '../users/user.entity';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingActivityEvent,
} from './meeting-activity-event.entity';

@Injectable()
export class MeetingActivityEventService {
  async lockActivityConfiguration(
    tx: EntityManager,
  ): Promise<boolean> {
    const settings = await tx
      .getRepository(
        MeetingAccountabilitySettings,
      )
      .findOne({
        where: { id: 1 },

        lock: {
          mode: 'pessimistic_read',
        },
      });

    return settings?.isEnabled === true;
  }

  async lockMeetingActivityGroup(
    tx: EntityManager,
    meetingId: number,
  ): Promise<void> {
    if (!tx.queryRunner?.isTransactionActive) {
      throw new Error(
        'Meeting activity locking requires an active transaction',
      );
    }

    if (
      !Number.isSafeInteger(meetingId) ||
      meetingId <= 0
    ) {
      return;
    }

    const meeting = await tx
      .getRepository(Meeting)
      .findOne({
        where: { id: meetingId },
      });

    if (!meeting) {
      return;
    }

    const meetingGroupId = Number(
      meeting.meetingGroupId || meeting.id,
    );

    if (
      !Number.isSafeInteger(meetingGroupId) ||
      meetingGroupId <= 0
    ) {
      throw new Error(
        'Invalid meeting activity group identity',
      );
    }

    // Serialize evidence persistence with assignment
    // changes and inactivity settlement.
    await tx.query(
      `
        SELECT pg_advisory_xact_lock(
          hashtextextended($1::text, 0)
        )
      `,
      [
        `MEETING_ACCOUNTABILITY_GROUP:${meetingGroupId}`,
      ],
    );
  }

  async recordEvent(
    tx: EntityManager,
    input: {
      meetingId: number;
      activityType: string;
      referenceType: string;
      referenceId: number | string;
    },
    user: any,
  ): Promise<MeetingActivityEvent | null> {
    if (!tx.queryRunner?.isTransactionActive) {
      throw new Error(
        'Meeting activity evidence requires an active transaction',
      );
    }

    const userId = Number(
      user?.id ??
      user?.userId ??
      user?.sub,
    );

    const roles = Array.isArray(user?.roles)
      ? user.roles
      : user?.role
        ? [user.role]
        : [];

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0 ||
      !roles.includes(UserRole.MEETING_MANAGER)
    ) {
      return null;
    }

    const meetingId = Number(
      input.meetingId,
    );

    if (
      !Number.isSafeInteger(meetingId) ||
      meetingId <= 0
    ) {
      return null;
    }

    const meetingRepo =
      tx.getRepository(Meeting);

    const meeting =
      await meetingRepo.findOne({
        where: {
          id: meetingId,
        },
      });

    if (!meeting) {
      return null;
    }

    const meetingGroupId = Number(
      meeting.meetingGroupId ||
      meeting.id,
    );

    const latestMeeting =
      await meetingRepo
        .createQueryBuilder('m')
        .where(
          'COALESCE(m."meetingGroupId", m.id) = :meetingGroupId',
          { meetingGroupId },
        )
        .orderBy('m.id', 'DESC')
        .getOne();

    if (
      !latestMeeting ||
      Number(latestMeeting.assignedTo) !== userId
    ) {
      return null;
    }

    const eventRepo =
      tx.getRepository(
        MeetingActivityEvent,
      );

    const event =
      eventRepo.create({
        eventKey: randomUUID(),

        meetingId,

        meetingGroupId,

        managerUserId: userId,

        managerName: String(
          user?.name ||
          user?.email ||
          latestMeeting.assignedToName ||
          `User ${userId}`,
        ).slice(0, 255),

        activityType:
          String(input.activityType)
            .slice(0, 80),

        referenceType:
          String(input.referenceType)
            .slice(0, 80),

        referenceId:
          String(input.referenceId)
            .slice(0, 100),

        activityAt: new Date(),

        assignmentAttemptId: null,

        processedAt: null,

        processingResult: null,

        processingError: null,
      });

    return eventRepo.save(event);
  }
}