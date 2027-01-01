import { MeetingSiteVisitFeedback } from '../whatsapp/meeting-site-visit-feedback.entity';

import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
  SelectQueryBuilder,
} from 'typeorm';

import {
  MeetingAssignmentAttempt,
  MeetingAssignmentResponseStatus,
  MeetingAssignmentActivityStatus,
  MeetingRejectionReviewStatus,
} from './meeting-assignment-attempt.entity';

import {
  MeetingAssignmentHistory,
  MeetingAssignmentHistoryEvent,
} from './meeting-assignment-history.entity';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingAccountabilityDeadlineService,
} from './meeting-accountability-deadline.service';

@Injectable()
export class MeetingAccountabilityDashboardService {
  constructor(
    @InjectRepository(MeetingAssignmentAttempt)
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

    @InjectRepository(MeetingAssignmentHistory)
    private readonly historyRepository:
      Repository<MeetingAssignmentHistory>,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,

    private readonly deadlineService:
      MeetingAccountabilityDeadlineService,
  ) {}

  private positiveInteger(
    value: unknown,
    field: string,
  ): number {
    const parsed = Number(value);

    if (
      !Number.isSafeInteger(parsed) ||
      parsed <= 0
    ) {
      throw new BadRequestException(
        `Invalid ${field}`,
      );
    }

    return parsed;
  }

  private getPagination(
    filters: Record<string, any>,
  ) {
    const page = this.positiveInteger(
      filters.page ?? 1,
      'page',
    );

    const limit = Math.min(
      this.positiveInteger(
        filters.limit ?? 25,
        'limit',
      ),
      100,
    );

    const offset = (page - 1) * limit;

    if (!Number.isSafeInteger(offset)) {
      throw new BadRequestException(
        'Invalid pagination offset',
      );
    }

    return {
      page,
      limit,
      offset,
    };
  }

  private validateDate(
    value: unknown,
    field: string,
  ): string {
    const date = String(value || '').trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException(
        `Invalid ${field}`,
      );
    }

    const parsed = new Date(
      `${date}T00:00:00.000Z`,
    );

    if (
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date
    ) {
      throw new BadRequestException(
        `Invalid ${field}`,
      );
    }

    return date;
  }

  private async applyDateFilters<T extends
    MeetingAssignmentAttempt |
    MeetingAssignmentHistory
  >(
    query: SelectQueryBuilder<T>,
    dateColumn: string,
    filters: Record<string, any>,
  ) {
    if (!filters.fromDate && !filters.toDate) {
      return;
    }

    const settings =
      await this.settingsService.getSettings();

    const fromDate = filters.fromDate
      ? this.validateDate(
          filters.fromDate,
          'fromDate',
        )
      : null;

    const toDate = filters.toDate
      ? this.validateDate(
          filters.toDate,
          'toDate',
        )
      : null;

    if (
      fromDate &&
      toDate &&
      fromDate > toDate
    ) {
      throw new BadRequestException(
        'From date must not be after to date',
      );
    }

    /*
     * Convert timestamps to the configured
     * local calendar date.
     */
    const localDateSql = `
      (
        ${dateColumn}
        AT TIME ZONE :dashboardTimezone
      )::date
    `;

    query.setParameter(
      'dashboardTimezone',
      settings.timezone,
    );

    if (fromDate) {
      query.andWhere(
        `${localDateSql} >= CAST(:dashboardFromDate AS date)`,
        {
          dashboardFromDate: fromDate,
        },
      );
    }

    if (toDate) {
      query.andWhere(
        `${localDateSql} <= CAST(:dashboardToDate AS date)`,
        {
          dashboardToDate: toDate,
        },
      );
    }
  }

  private async buildAssignmentQuery(
    filters: Record<string, any> = {},
  ) {
    const query =
      this.attemptRepository
        .createQueryBuilder('attempt')
        .where('1 = 1');

    if (filters.managerUserId) {
      query.andWhere(
        'attempt."managerUserId" = :managerUserId',
        {
          managerUserId:
            this.positiveInteger(
              filters.managerUserId,
              'managerUserId',
            ),
        },
      );
    }

    if (filters.meetingGroupId) {
      query.andWhere(
        'attempt."meetingGroupId" = :meetingGroupId',
        {
          meetingGroupId:
            this.positiveInteger(
              filters.meetingGroupId,
              'meetingGroupId',
            ),
        },
      );
    }

    if (filters.meetingId) {
      query.andWhere(
        'attempt."meetingId" = :meetingId',
        {
          meetingId:
            this.positiveInteger(
              filters.meetingId,
              'meetingId',
            ),
        },
      );
    }

    if (
      filters.cityKey &&
      filters.cityKey !== 'ALL'
    ) {
      query.andWhere(
        'attempt."cityKey" = :cityKey',
        {
          cityKey:
            String(filters.cityKey)
              .trim()
              .toUpperCase(),
        },
      );
    }

    const statusFilters = [
      {
        field: 'responseStatus',
        values: Object.values(
          MeetingAssignmentResponseStatus,
        ),
      },
      {
        field: 'activityStatus',
        values: Object.values(
          MeetingAssignmentActivityStatus,
        ),
      },
      {
        field: 'rejectionReviewStatus',
        values: Object.values(
          MeetingRejectionReviewStatus,
        ),
      },
    ];

    for (const item of statusFilters) {
      const rawValue =
        filters[item.field];

      if (!rawValue || rawValue === 'ALL') {
        continue;
      }

      const value =
        String(rawValue)
          .trim()
          .toUpperCase();

      const allowedValues:
        readonly string[] = item.values;

      if (!allowedValues.includes(value)) {
        throw new BadRequestException(
          `Invalid ${item.field}`,
        );
      }

      query.andWhere(
        `attempt."${item.field}" = :${item.field}`,
        {
          [item.field]: value,
        },
      );
    }

    const booleanFilters = [
      'isCurrentAssignment',
      'isForcedRetention',
      'isLastManager',
    ];

    for (const field of booleanFilters) {
      const value = filters[field];

      if (
        value === undefined ||
        value === null ||
        value === '' ||
        value === 'ALL'
      ) {
        continue;
      }

      if (
        ![true, false, 'true', 'false']
          .includes(value)
      ) {
        throw new BadRequestException(
          `Invalid ${field}`,
        );
      }

      query.andWhere(
        `attempt."${field}" = :${field}`,
        {
          [field]:
            value === true ||
            value === 'true',
        },
      );
    }

    const search = String(
      filters.search || '',
    ).trim();

    if (search) {
      if (search.length > 150) {
        throw new BadRequestException(
          'Search value is too long',
        );
      }

      query.andWhere(
        `
        (
          attempt."managerName"
            ILIKE :dashboardSearch

          OR attempt."managerPhone"
            ILIKE :dashboardSearch

          OR attempt."cityKey"
            ILIKE :dashboardSearch

          OR CAST(
            attempt."meetingId" AS text
          ) ILIKE :dashboardSearch

          OR CAST(
            attempt."meetingGroupId" AS text
          ) ILIKE :dashboardSearch

          OR EXISTS (
            SELECT 1

            FROM meetings search_meeting

            WHERE search_meeting.id = (
              SELECT MAX(latest_meeting.id)

              FROM meetings latest_meeting

              WHERE COALESCE(
                latest_meeting."meetingGroupId",
                latest_meeting.id
              ) = attempt."meetingGroupId"
            )

            AND (
              search_meeting."customerName"
                ILIKE :dashboardSearch

              OR search_meeting.mobile
                ILIKE :dashboardSearch

              OR search_meeting.address
                ILIKE :dashboardSearch
            )
          )
        )
        `,
        {
          dashboardSearch: `%${search}%`,
        },
      );
    }

    await this.applyDateFilters(
      query,
      'attempt."assignedAt"',
      filters,
    );

    return query;
  }

  private serializeAttempt(
    attempt: MeetingAssignmentAttempt,
  ) {
    /*
     * Internal WhatsApp identifiers and
     * configuration snapshots are not
     * required by the dashboard.
     */
    const {
      settingsSnapshot,
      priorityQueueSnapshot,
      whatsappMessageId,
      responseWhatsappMessageId,
      rejectionRequestMessageId,
      rejectionReasonPromptMessageId,
      rejectionReasonMessageId,
      ...data
    } = attempt;

    return data;
  }

  private async attachMeetingDetails(
    attempts: MeetingAssignmentAttempt[],
  ) {
    const groupIds = [
      ...new Set(
        attempts.map(
          (attempt) =>
            attempt.meetingGroupId,
        ),
      ),
    ];

    if (groupIds.length === 0) {
      return [];
    }

    const meetings =
      await this.attemptRepository.manager.query(
        `
        SELECT DISTINCT ON (
          COALESCE(
            meeting."meetingGroupId",
            meeting.id
          )
        )
          COALESCE(
            meeting."meetingGroupId",
            meeting.id
          ) AS "meetingGroupId",

          meeting.id,

          meeting."customerName",

          meeting.mobile,

          meeting.address,

          meeting."scheduledAt",

          meeting.status,

          meeting."meetingType",

          meeting."assignedTo",

          meeting."assignedToName",

          meeting."convertToProject"

        FROM meetings meeting

        WHERE COALESCE(
          meeting."meetingGroupId",
          meeting.id
        ) = ANY($1::integer[])

        ORDER BY
          COALESCE(
            meeting."meetingGroupId",
            meeting.id
          ),
          meeting.id DESC
        `,
        [groupIds],
      );

    const meetingMap = new Map(
      meetings.map((meeting: any) => [
        Number(meeting.meetingGroupId),
        meeting,
      ]),
    );

    return attempts.map((attempt) => ({
      ...this.serializeAttempt(attempt),

      meeting:
        meetingMap.get(
          attempt.meetingGroupId,
        ) || null,
    }));
  }


  private async attachCustomerSiteVisitFeedback<
    T extends {
      meetingGroupId: number;
      meeting?: {
        meetingType?: string;
        status?: string;
      } | null;
    },
  >(rows: T[], user: any) {

    const roles: string[] = Array.isArray(user?.roles)
      ? user.roles
      : [];

    const canViewFeedback =
      roles.includes('OWNER') ||
      (
        !roles.includes('SOLAR_FRANCHISE') &&
        !roles.includes('SOLAR_STORE') &&
        (
          roles.includes('MARKETING_HEAD') ||
          roles.includes('MEETING_ASSISTANT')
        )
      );

    if (!canViewFeedback || rows.length === 0) {
      return rows;
    }

    const groupIds = [
      ...new Set(
        rows
          .map((row) => Number(row.meetingGroupId))
          .filter(
            (id) => Number.isSafeInteger(id) && id > 0,
          ),
      ),
    ];

    if (!groupIds.length) {
      return rows;
    }

    const feedbackRows = await this.attemptRepository
      .manager
      .getRepository(MeetingSiteVisitFeedback)
      .createQueryBuilder('feedback')
      .where(
        'feedback."meetingGroupId" IN (:...groupIds)',
        { groupIds },
      )
      .distinctOn(['feedback.meetingGroupId'])
      .orderBy('feedback.meetingGroupId', 'ASC')
      .addOrderBy('feedback.completedAt', 'DESC')
      .addOrderBy('feedback.id', 'DESC')
      .getMany();

    const feedbackMap = new Map(
      feedbackRows.map((feedback) => {

        let status: string = feedback.feedbackStatus;

        if (status === 'PENDING') {
          if (feedback.requestStatus === 'SENT') {
            status = 'AWAITING_RESPONSE';
          } else if (
            ['FAILED', 'SKIPPED'].includes(
              feedback.requestStatus,
            )
          ) {
            status = 'NOT_SENT';
          } else {
            status = 'REQUEST_PENDING';
          }
        }

        return [
          Number(feedback.meetingGroupId),
          {
            id: feedback.id,
            meetingId: feedback.meetingId,
            meetingGroupId: feedback.meetingGroupId,
            meetingManagerId: feedback.meetingManagerId,
            meetingManagerName: feedback.meetingManagerName,
            recipientName: feedback.recipientName,
            completedAt: feedback.completedAt,
            scheduledAt: feedback.scheduledAt,
            status,
            feedbackStatus: feedback.feedbackStatus,
            requestStatus: feedback.requestStatus,
            feedbackReason: feedback.feedbackReason,
            requestedAt: feedback.requestedAt,
            respondedAt: feedback.respondedAt,
            reasonRequestedAt: feedback.reasonRequestedAt,
            reasonReceivedAt: feedback.reasonReceivedAt,
          },
        ] as const;
      }),
    );

    return rows.map((row) => {

      const feedback =
        feedbackMap.get(Number(row.meetingGroupId)) || null;

      const isCompletedSiteVisit =
        row.meeting?.meetingType === 'SITE_VISIT' &&
        ['COMPLETED', 'CONVERTED_TO_PROJECT'].includes(
          row.meeting?.status || '',
        );

      if (!feedback && !isCompletedSiteVisit) {
        return row;
      }

      return {
        ...row,
        customerFeedback: feedback,
        customerFeedbackStatus:
          feedback?.status || 'NO_FEEDBACK',
      };
    });
  }

  async getAssignments(
    filters: Record<string, any> = {},
    user?: any,
  ) {
    const pagination =
      this.getPagination(filters);

    const query =
      await this.buildAssignmentQuery(
        filters,
      );

    const [attempts, total] =
      await query
        .orderBy(
          'attempt.assignedAt',
          'DESC',
        )
        .addOrderBy(
          'attempt.id',
          'DESC',
        )
        .skip(pagination.offset)
        .take(pagination.limit)
        .getManyAndCount();

    const data =
      await this.attachMeetingDetails(
        attempts,
      );

    const report = {
      data,
      total,

      page: pagination.page,

      limit: pagination.limit,

      totalPages: Math.ceil(
        total / pagination.limit,
      ),
    };
    return {
      ...report,
      data: await this.attachCustomerSiteVisitFeedback(
        report.data,
        user,
      ),
    };
  }

  async getOverview(
    filters: Record<string, any> = {},
  ) {
    const query =
      await this.buildAssignmentQuery(
        filters,
      );

    const counts: Array<{
      key: string;
      condition: string;
    }> = [
      {
        key: 'pendingResponses',
        condition:
          `attempt."responseStatus" = 'PENDING'`,
      },
      {
        key: 'acceptedAssignments',
        condition:
          `attempt."responseStatus" = 'ACCEPTED'`,
      },
      {
        key: 'rejectedAssignments',
        condition:
          `attempt."responseStatus" = 'REJECTED'`,
      },
      {
        key: 'timedOutAssignments',
        condition:
          `attempt."responseStatus" = 'TIMED_OUT'`,
      },
      {
        key: 'notificationFailedAssignments',
        condition:
          `attempt."responseStatus" = 'NOTIFICATION_FAILED'`,
      },
      {
        key: 'cancelledAssignments',
        condition:
          `attempt."responseStatus" = 'CANCELLED'`,
      },
      {
        key: 'supersededAssignments',
        condition:
          `attempt."responseStatus" = 'SUPERSEDED'`,
      },
      {
        key: 'currentAssignments',
        condition:
          `attempt."isCurrentAssignment" = true`,
      },
      {
        key: 'forcedRetentions',
        condition:
          `attempt."isForcedRetention" = true`,
      },
      {
        key: 'forwardedAssignments',
        condition:
          `attempt."attemptNumber" > 1`,
      },
      {
        key: 'pendingRejectionReasons',
        condition: `
          attempt."responseStatus" = 'PENDING'
          AND attempt."rejectionReasonRequestedAt"
            IS NOT NULL
        `,
      },
      {
        key: 'pendingRejectionReviews',
        condition:
          `attempt."rejectionReviewStatus" = 'PENDING'`,
      },
      {
        key: 'approvedRejectionReasons',
        condition:
          `attempt."rejectionReviewStatus" = 'APPROVED'`,
      },
      {
        key: 'invalidRejectionReasons',
        condition:
          `attempt."rejectionReviewStatus" = 'REJECTED'`,
      },
      {
        key: 'pendingActivities',
        condition:
          `attempt."activityStatus" = 'PENDING'`,
      },
      {
        key: 'completedActivities',
        condition:
          `attempt."activityStatus" = 'COMPLETED'`,
      },
      {
        key: 'missedActivities',
        condition:
          `attempt."activityStatus" = 'MISSED'`,
      },
      {
        key: 'whatsappSent',
        condition:
          `attempt."whatsappSentAt" IS NOT NULL`,
      },
      {
        key: 'whatsappDelivered',
        condition:
          `attempt."whatsappDeliveredAt" IS NOT NULL`,
      },
      {
        key: 'notificationIssues',
        condition: `
          attempt."responseStatus" = 'PENDING'
          AND (
            attempt."notificationFailedAt"
              IS NOT NULL
            OR attempt."rejectionPromptFailureReason"
              IS NOT NULL
          )
        `,
      },
    ];

    query
      .select(
        'COUNT(*)',
        'totalAssignments',
      )
      .addSelect(
        'COUNT(DISTINCT attempt."meetingGroupId")',
        'uniqueMeetings',
      )
      .addSelect(
        'COUNT(DISTINCT attempt."assignmentCycleId")',
        'assignmentCycles',
      );

    for (const item of counts) {
      query.addSelect(
        `COUNT(*) FILTER (
          WHERE ${item.condition}
        )`,
        item.key,
      );
    }

    const raw =
      await query.getRawOne();

    const summary =
      Object.fromEntries(
        Object.entries(raw || {})
          .map(([key, value]) => [
            key,
            Number(value || 0),
          ]),
      );

    return {
      generatedAt: new Date(),
      summary,
    };
  }

  async getUnresolvedAssignments(
  filters: Record<string, any> = {},
) {
  const pagination =
    this.getPagination(filters);

  const query =
    this.historyRepository
      .createQueryBuilder('history')
      .where(
        'history."eventType" = :eventType',
        {
          eventType:
            MeetingAssignmentHistoryEvent
              .CITY_RESOLUTION_REQUIRED,
        },
      );

  /*
   * Only the latest resolution failure
   * for each meeting group.
   */
  query.andWhere(`
    NOT EXISTS (
      SELECT 1
      FROM meeting_assignment_history newer
      WHERE newer."meetingGroupId" =
        history."meetingGroupId"
      AND newer."eventType" =
        'CITY_RESOLUTION_REQUIRED'
      AND newer.id > history.id
    )
  `);

  /*
   * Exclude failures subsequently resolved
   * through a successful assignment.
   */
  query.andWhere(`
    NOT EXISTS (
      SELECT 1
      FROM meeting_assignment_history resolved
      WHERE resolved."meetingGroupId" =
        history."meetingGroupId"
      AND resolved."eventType" = 'ASSIGNED'
      AND resolved.id > history.id
    )
  `);

  /*
   * Exclude meetings already having
   * a current accountability assignment.
   */
  query.andWhere(`
    NOT EXISTS (
      SELECT 1
      FROM meeting_assignment_attempt attempt
      WHERE attempt."meetingGroupId" =
        history."meetingGroupId"
      AND attempt."isCurrentAssignment" = true
    )
  `);

  /*
   * Only include existing, eligible
   * company meetings.
   *
   * Deleted, cancelled, converted,
   * Solar Mitra and Solar Store meetings
   * must not appear in this queue.
   */
  query.andWhere(`
    EXISTS (
      SELECT 1
      FROM meetings meeting
      WHERE COALESCE(
        meeting."meetingGroupId",
        meeting.id
      ) = history."meetingGroupId"

      AND meeting.id = (
        SELECT MAX(latest.id)
        FROM meetings latest
        WHERE COALESCE(
          latest."meetingGroupId",
          latest.id
        ) = history."meetingGroupId"
      )

      AND meeting."meetingCategory" =
        'COMPANY_MEETING'

      AND meeting.status = 'SCHEDULED'

      AND meeting."solarStoreId" IS NULL

      AND COALESCE(
        meeting."convertToProject",
        false
      ) = false
    )
  `);

  const issueTypeSql = `
    CASE
      WHEN history.metadata
        -> 'resolution'
        ->> 'status' = 'AMBIGUOUS'
      THEN 'AMBIGUOUS_CITY'

      WHEN history.metadata
        -> 'resolution'
        ->> 'status' = 'INVALID_MANUAL_CITY'
      THEN 'INVALID_MANUAL_CITY'

      WHEN history.metadata
        -> 'resolution' IS NOT NULL
      THEN 'CITY_NOT_RESOLVED'

      ELSE 'NO_ELIGIBLE_MANAGER'
    END
  `;

  if (
    filters.issueType &&
    filters.issueType !== 'ALL'
  ) {
    const issueType =
      String(filters.issueType)
        .trim()
        .toUpperCase();

    const allowedIssueTypes = [
      'AMBIGUOUS_CITY',
      'INVALID_MANUAL_CITY',
      'CITY_NOT_RESOLVED',
      'NO_ELIGIBLE_MANAGER',
    ];

    if (!allowedIssueTypes.includes(issueType)) {
      throw new BadRequestException(
        'Invalid assignment issue type',
      );
    }

    query.andWhere(
      `(${issueTypeSql}) = :issueType`,
      { issueType },
    );
  }

  if (
    filters.cityKey &&
    filters.cityKey !== 'ALL'
  ) {
    query.andWhere(
      `
      UPPER(
        COALESCE(
          history.metadata ->> 'cityKey',
          history.metadata
            -> 'resolution'
            ->> 'cityKey',
          ''
        )
      ) = :cityKey
      `,
      {
        cityKey: String(filters.cityKey)
          .trim()
          .toUpperCase(),
      },
    );
  }

  if (filters.meetingGroupId) {
    query.andWhere(
      'history."meetingGroupId" = :groupId',
      {
        groupId: this.positiveInteger(
          filters.meetingGroupId,
          'meetingGroupId',
        ),
      },
    );
  }

  await this.applyDateFilters(
    query,
    'history."createdAt"',
    filters,
  );

  /*
   * Summary across all filtered issues,
   * before pagination.
   */
  const summaryRows =
    await query
      .clone()
      .select(issueTypeSql, 'issueType')
      .addSelect('COUNT(*)', 'count')
      .groupBy(issueTypeSql)
      .getRawMany();

  const summary = {
    totalUnresolved: 0,
    ambiguousCity: 0,
    invalidManualCity: 0,
    cityNotResolved: 0,
    noEligibleManager: 0,
  };

  for (const row of summaryRows) {
    const count = Number(row.count || 0);

    summary.totalUnresolved += count;

    switch (row.issueType) {
      case 'AMBIGUOUS_CITY':
        summary.ambiguousCity += count;
        break;

      case 'INVALID_MANUAL_CITY':
        summary.invalidManualCity += count;
        break;

      case 'CITY_NOT_RESOLVED':
        summary.cityNotResolved += count;
        break;

      case 'NO_ELIGIBLE_MANAGER':
        summary.noEligibleManager += count;
        break;
    }
  }

  const [events, total] =
    await query
      .orderBy(
        'history.createdAt',
        'DESC',
      )
      .addOrderBy(
        'history.id',
        'DESC',
      )
      .skip(pagination.offset)
      .take(pagination.limit)
      .getManyAndCount();

  const groupIds = [
    ...new Set(
      events.map(
        (event) => event.meetingGroupId,
      ),
    ),
  ];

  const meetings =
    groupIds.length > 0
      ? await this.historyRepository.manager.query(
          `
          SELECT DISTINCT ON (
            COALESCE(
              meeting."meetingGroupId",
              meeting.id
            )
          )
            COALESCE(
              meeting."meetingGroupId",
              meeting.id
            ) AS "meetingGroupId",

            meeting.id,
            meeting."customerName",
            meeting.mobile,
            meeting.address,
            meeting."gpsAddress",
            meeting."scheduledAt",
            meeting.status,
            meeting."assignedTo",
            meeting."assignedToName"

          FROM meetings meeting

          WHERE COALESCE(
            meeting."meetingGroupId",
            meeting.id
          ) = ANY($1::integer[])

          ORDER BY
            COALESCE(
              meeting."meetingGroupId",
              meeting.id
            ),
            meeting.id DESC
          `,
          [groupIds],
        )
      : [];

  const meetingMap = new Map(
    meetings.map((meeting: any) => [
      Number(meeting.meetingGroupId),
      meeting,
    ]),
  );

  const data = events.map((event) => {
    const metadata =
      event.metadata || {};

    const resolution =
      metadata.resolution || null;

    let issueType = 'NO_ELIGIBLE_MANAGER';

    if (resolution) {
      switch (resolution.status) {
        case 'AMBIGUOUS':
          issueType = 'AMBIGUOUS_CITY';
          break;

        case 'INVALID_MANUAL_CITY':
          issueType = 'INVALID_MANUAL_CITY';
          break;

        default:
          issueType = 'CITY_NOT_RESOLVED';
          break;
      }
    }

    return {
      id: event.id,

      meetingId: event.meetingId,

      meetingGroupId:
        event.meetingGroupId,

      issueType,

      cityKey:
        metadata.cityKey ||
        resolution?.cityKey ||
        null,

      candidateCities:
        resolution?.candidateCities || [],

      excludedManagers:
        metadata.excludedManagers || [],

      remarks: event.remarks,

      reportedAt: event.createdAt,

      meeting:
        meetingMap.get(
          event.meetingGroupId,
        ) || null,
    };
  });

  return {
    summary,

    data,

    total,

    page: pagination.page,

    limit: pagination.limit,

    totalPages: Math.ceil(
      total / pagination.limit,
    ),
  };
}

  async getAssignmentHistory(
    meetingGroupId: number,
    filters: Record<string, any> = {},
  ) {
    const groupId =
      this.positiveInteger(
        meetingGroupId,
        'meetingGroupId',
      );

    const pagination =
      this.getPagination(filters);

    const query =
      this.historyRepository
        .createQueryBuilder('history')
        .where(
          'history."meetingGroupId" = :groupId',
          { groupId },
        );

    if (
      filters.eventType &&
      filters.eventType !== 'ALL'
    ) {
      const eventType =
        String(filters.eventType)
          .trim()
          .toUpperCase();

      const allowedEvents:
        readonly string[] =
          Object.values(
            MeetingAssignmentHistoryEvent,
          );

      if (!allowedEvents.includes(eventType)) {
        throw new BadRequestException(
          'Invalid history event type',
        );
      }

      query.andWhere(
        'history."eventType" = :eventType',
        { eventType },
      );
    }

    await this.applyDateFilters(
      query,
      'history."createdAt"',
      filters,
    );

    const [data, total] =
      await query
        .orderBy(
          'history.createdAt',
          'DESC',
        )
        .addOrderBy(
          'history.id',
          'DESC',
        )
        .skip(pagination.offset)
        .take(pagination.limit)
        .getManyAndCount();

    return {
      meetingGroupId: groupId,

      data: data.map((event) => {
        const { metadata, ...visible } =
          event;

        return visible;
      }),

      total,

      page: pagination.page,

      limit: pagination.limit,

      totalPages: Math.ceil(
        total / pagination.limit,
      ),
    };
  }
}