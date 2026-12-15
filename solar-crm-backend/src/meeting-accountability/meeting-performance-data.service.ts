import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import {
  InjectRepository,
} from '@nestjs/typeorm';

import {
  Repository,
} from 'typeorm';

import {
  Meeting,
  MeetingCategory,
  MeetingStatus,
  MeetingType,
} from '../meeting/meeting.entity';

import {
  MeetingAssignmentAttempt,
} from './meeting-assignment-attempt.entity';

import {
  Project,
  ProjectStatus,
  ProjectApprovalStatus,
} from '../project/project.entity';

import {
  MEETING_PERFORMANCE_PAYMENT_DATE_SQL,
} from './meeting-performance-payment.util';

@Injectable()
export class MeetingPerformanceDataService {
  constructor(
    @InjectRepository(Meeting)
    private readonly meetingRepository:
      Repository<Meeting>,

    @InjectRepository(MeetingAssignmentAttempt)
    private readonly attemptRepository:
      Repository<MeetingAssignmentAttempt>,

      @InjectRepository(Project)
private readonly projectRepository:
  Repository<Project>,
  ) {}

  private validateManagerIds(
    managerUserIds: number[],
  ): number[] {
    if (!Array.isArray(managerUserIds)) {
      throw new BadRequestException(
        'Invalid Meeting Manager IDs',
      );
    }

    const ids = Array.from(
      new Set(
        managerUserIds.map(Number),
      ),
    );

    if (
      ids.some(
        (id) =>
          !Number.isSafeInteger(id) ||
          id <= 0,
      )
    ) {
      throw new BadRequestException(
        'Invalid Meeting Manager ID',
      );
    }

    return ids;
  }

  private validatePeriod(
    periodStart: Date,
    periodEnd: Date,
  ): void {
    if (
      !(periodStart instanceof Date) ||
      !(periodEnd instanceof Date) ||
      !Number.isFinite(periodStart.getTime()) ||
      !Number.isFinite(periodEnd.getTime()) ||
      periodEnd.getTime() <=
        periodStart.getTime()
    ) {
      throw new BadRequestException(
        'Invalid performance period',
      );
    }
  }

  async getMeetingMetrics(
    managerUserIds: number[],
    periodStart: Date,
    periodEnd: Date,
  ) {
    const managerIds =
      this.validateManagerIds(
        managerUserIds,
      );

    this.validatePeriod(
      periodStart,
      periodEnd,
    );

    const metrics = new Map<
      number,
      {
        assignedMeetings: number;
        completedMeetings: number;
        trackedAssignedMeetings: number;
        historicalAssignedMeetings: number;
      }
    >();

    for (const managerId of managerIds) {
      metrics.set(managerId, {
        assignedMeetings: 0,
        completedMeetings: 0,
        trackedAssignedMeetings: 0,
        historicalAssignedMeetings: 0,
      });
    }

    if (managerIds.length === 0) {
      return metrics;
    }

    /*
     * Accountability assignments.
     *
     * Count a meeting group only once for
     * each manager during the selected period.
     */
    const trackedAssignments =
      await this.attemptRepository
        .createQueryBuilder('attempt')
        .select(
          'attempt."managerUserId"',
          'managerUserId',
        )
        .addSelect(
          'COUNT(DISTINCT attempt."meetingGroupId")',
          'count',
        )
        .where(
          'attempt."managerUserId" IN (:...managerIds)',
          { managerIds },
        )
        .andWhere(
          'attempt."assignedAt" >= CAST(:periodStart AS timestamptz)',
          { periodStart: periodStart.toISOString() },
        )
        .andWhere(
          'attempt."assignedAt" < CAST(:periodEnd AS timestamptz)',
          { periodEnd: periodEnd.toISOString() },
        )
        .groupBy(
          'attempt."managerUserId"',
        )
        .getRawMany<{
          managerUserId: number;
          count: string;
        }>();

    for (const row of trackedAssignments) {
      const managerMetrics =
        metrics.get(
          Number(row.managerUserId),
        );

      if (managerMetrics) {
        managerMetrics.trackedAssignedMeetings =
          Number(row.count || 0);
      }
    }

    /*
     * Historical meeting assignments.
     *
     * Use the latest surviving meeting version.
     * Exclude groups already counted through
     * accountability history for this manager.
     */
    const historicalAssignments =
      await this.meetingRepository
        .createQueryBuilder('meeting')
        .select(
          'meeting."assignedTo"',
          'managerUserId',
        )
        .addSelect(
          `
          COUNT(
            DISTINCT COALESCE(
              meeting."meetingGroupId",
              meeting.id
            )
          )
          `,
          'count',
        )
        .where(
          'meeting."assignedTo" IN (:...managerIds)',
          { managerIds },
        )
        .andWhere(
          'meeting."meetingCategory" = :category',
          {
            category:
              MeetingCategory.COMPANY_MEETING,
          },
        )
        .andWhere(
          'meeting."solarStoreId" IS NULL',
        )
        .andWhere(
          'meeting.status != :cancelled',
          {
            cancelled:
              MeetingStatus.CANCELLED,
          },
        )
        .andWhere(
          'meeting."scheduledAt" >= (CAST(:periodStart AS timestamptz) AT TIME ZONE \'UTC\')',
          { periodStart: periodStart.toISOString() },
        )
        .andWhere(
          'meeting."scheduledAt" < (CAST(:periodEnd AS timestamptz) AT TIME ZONE \'UTC\')',
          { periodEnd: periodEnd.toISOString() },
        )
        .andWhere(`
          NOT EXISTS (
            SELECT 1
            FROM meetings newer

            WHERE COALESCE(
              newer."meetingGroupId",
              newer.id
            ) = COALESCE(
              meeting."meetingGroupId",
              meeting.id
            )

            AND newer.id > meeting.id
          )
        `)
        .andWhere(`
          NOT EXISTS (
            SELECT 1
            FROM meeting_assignment_attempt attempt

            WHERE attempt."meetingGroupId" =
              COALESCE(
                meeting."meetingGroupId",
                meeting.id
              )

            AND attempt."managerUserId" =
              meeting."assignedTo"

            AND attempt."assignedAt" >= CAST(:periodStart AS timestamptz)

            AND attempt."assignedAt" < CAST(:periodEnd AS timestamptz)
          )
        `)
        .groupBy(
          'meeting."assignedTo"',
        )
        .getRawMany<{
          managerUserId: number;
          count: string;
        }>();

    for (const row of historicalAssignments) {
      const managerMetrics =
        metrics.get(
          Number(row.managerUserId),
        );

      if (managerMetrics) {
        managerMetrics.historicalAssignedMeetings =
          Number(row.count || 0);
      }
    }

    /*
     * Completed GPS site visits.
     *
     * Find the first valid completion version
     * of each meeting group.
     *
     * A later conversion to project must not
     * erase an already completed site visit.
     */
    const completedMeetings =
      await this.meetingRepository
        .createQueryBuilder('meeting')
        .select(
          'meeting."assignedTo"',
          'managerUserId',
        )
        .addSelect(
          `
          COUNT(
            DISTINCT COALESCE(
              meeting."meetingGroupId",
              meeting.id
            )
          )
          `,
          'count',
        )
        .where(
          'meeting."assignedTo" IN (:...managerIds)',
          { managerIds },
        )
        .andWhere(
          'meeting."meetingCategory" = :category',
          {
            category:
              MeetingCategory.COMPANY_MEETING,
          },
        )
        .andWhere(
          'meeting."solarStoreId" IS NULL',
        )
        .andWhere(
          'meeting."meetingType" = :meetingType',
          {
            meetingType:
              MeetingType.SITE_VISIT,
          },
        )
        .andWhere(
          'meeting.status = :completedStatus',
          {
            completedStatus:
              MeetingStatus.COMPLETED,
          },
        )
        .andWhere(`
          NULLIF(
            TRIM(
              COALESCE(
                meeting."gpsPhotoUrl",
                ''
              )
            ),
            ''
          ) IS NOT NULL
        `)
        .andWhere(
          'meeting."createdAt" >= (CAST(:periodStart AS timestamptz) AT TIME ZONE \'UTC\')',
          { periodStart: periodStart.toISOString() },
        )
        .andWhere(
          'meeting."createdAt" < (CAST(:periodEnd AS timestamptz) AT TIME ZONE \'UTC\')',
          { periodEnd: periodEnd.toISOString() },
        )
        .andWhere(`
          NOT EXISTS (
            SELECT 1
            FROM meetings earlier

            WHERE COALESCE(
              earlier."meetingGroupId",
              earlier.id
            ) = COALESCE(
              meeting."meetingGroupId",
              meeting.id
            )

            AND earlier.id < meeting.id

            AND earlier.status =
              :completedStatus

            AND earlier."meetingType" =
              :meetingType

            AND earlier."meetingCategory" =
              :category

            AND earlier."solarStoreId" IS NULL

            AND NULLIF(
              TRIM(
                COALESCE(
                  earlier."gpsPhotoUrl",
                  ''
                )
              ),
              ''
            ) IS NOT NULL
          )
        `)
        .groupBy(
          'meeting."assignedTo"',
        )
        .getRawMany<{
          managerUserId: number;
          count: string;
        }>();

    for (const row of completedMeetings) {
      const managerMetrics =
        metrics.get(
          Number(row.managerUserId),
        );

      if (managerMetrics) {
        managerMetrics.completedMeetings =
          Number(row.count || 0);
      }
    }

    for (const managerMetrics of metrics.values()) {
      managerMetrics.assignedMeetings =
        managerMetrics.trackedAssignedMeetings +
        managerMetrics.historicalAssignedMeetings;
    }

    return metrics;
  }

  private getExecutionMilestoneDateSql(
  milestone: 'INVERTER_INSTALLED' | 'GENERATION_STARTED',
): string {
  return `
    COALESCE(
      (
        SELECT MIN(event."achievedAt")

        FROM project_timeline_events event

        WHERE event."projectId" = project.id

        AND event.module = 'EXECUTION'

        AND event.milestone = '${milestone}'
      ),
      (
        SELECT MIN(activity."completedDate")

        FROM project_execution_activity activity

        WHERE activity."projectId" = project.id

        AND activity."activityType" = '${milestone}'

        AND activity.status = 'COMPLETED'

        AND activity."completedDate" IS NOT NULL
      )
    )
  `;
}

async getProjectMetrics(
  managerUserIds: number[],
  periodStart: Date,
  periodEnd: Date,
  minimumPaymentPercentage: number,
  includeProjectIds = false,
) {
  const managerIds =
    this.validateManagerIds(
      managerUserIds,
    );

  this.validatePeriod(
    periodStart,
    periodEnd,
  );

  const paymentPercentage =
    Number(minimumPaymentPercentage);

  if (
    !Number.isFinite(paymentPercentage) ||
    paymentPercentage < 0 ||
    paymentPercentage > 100
  ) {
    throw new BadRequestException(
      'Invalid project payment qualification percentage',
    );
  }

  const metrics = new Map<
    number,
    {
      createdOrders: number;
      approvedOrders: number;
      paymentQualifiedOrders: number;
      installationCompletedOrders: number;
      generationStartedOrders: number;
      projectCompletedOrders: number;
      fullPaymentCompletedOrders: number;
      projectAndPaymentCompletedOrders: number;
      qualifyingProjectIds?: Record<string, number[]>;
    }
  >();

  for (const managerId of managerIds) {
    metrics.set(managerId, {
      createdOrders: 0,
      approvedOrders: 0,
      paymentQualifiedOrders: 0,
      installationCompletedOrders: 0,
      generationStartedOrders: 0,
      projectCompletedOrders: 0,
      fullPaymentCompletedOrders: 0,
      projectAndPaymentCompletedOrders: 0,
      ...(includeProjectIds
        ? { qualifyingProjectIds: {} }
        : {}),
    });
  }

  if (managerIds.length === 0) {
    return metrics;
  }

  /*
   * Attribute each project to one manager.
   */
  const managerAttributionSql = `
    CASE
      WHEN COALESCE(
        project."meetingManagerId",
        0
      ) > 0

      THEN project."meetingManagerId"

      WHEN project."leadId" IS NULL

        AND project."meetingId" IS NULL

      THEN project."projectOwnerId"

      ELSE NULL
    END
  `;

  /*
   * Existing payment qualification logic.
   */
  const paymentThresholdDateSql =
    paymentPercentage > 0
      ? MEETING_PERFORMANCE_PAYMENT_DATE_SQL
      : 'NULL::timestamp';

  /*
   * Reuse the same calculation for 100%
   * payment qualification.
   */
  const fullPaymentDateSql =
    MEETING_PERFORMANCE_PAYMENT_DATE_SQL
      .replace(
        /:minimumProjectPaymentFraction\b/g,
        '1.00',
      );

  /*
   * Installation completion follows the
   * existing production timeline rule.
   */
  const installationDateSql =
    this.getExecutionMilestoneDateSql(
      'INVERTER_INSTALLED',
    );

  const generationDateSql =
    this.getExecutionMilestoneDateSql(
      'GENERATION_STARTED',
    );

  /*
   * Actual project completion requires
   * both COMPLETED status and a date.
   */
  const projectCompletionDateSql = `
    CASE
      WHEN project.status = 'COMPLETED'

      THEN project."actualCompletionDate"

      ELSE NULL
    END
  `;

  /*
   * Approved projects only for approved
   * and payment-qualified order metrics.
   */
  const approvedDateSql = `
    CASE
      WHEN project."ownerApprovalStatus" =
        'APPROVED'

      THEN project."ownerApprovedAt"

      ELSE NULL
    END
  `;

  /*
   * Calculate milestone dates once in
   * the project data query.
   */
  const projectQuery =
    this.projectRepository
      .createQueryBuilder('project')

      .select(
        'project.id',
        'projectId',
      )

      .addSelect(
        managerAttributionSql,
        'managerUserId',
      )

      .addSelect(
        'project."createdAt"',
        'createdDate',
      )

      .addSelect(
        approvedDateSql,
        'approvedDate',
      )

      .addSelect(
        `
        CASE
          WHEN project."ownerApprovalStatus" =
            'APPROVED'

          THEN ${paymentThresholdDateSql}

          ELSE NULL
        END
        `,
        'paymentThresholdDate',
      )

      .addSelect(
        installationDateSql,
        'installationDate',
      )

      .addSelect(
        generationDateSql,
        'generationDate',
      )

      .addSelect(
        projectCompletionDateSql,
        'projectCompletionDate',
      )

      .addSelect(
        `
        CASE
          WHEN project."ownerApprovalStatus" =
            'APPROVED'

          THEN ${fullPaymentDateSql}

          ELSE NULL
        END
        `,
        'fullPaymentDate',
      )

      .where(
        `(${managerAttributionSql})
          IN (:...managerIds)`,
        { managerIds },
      )

      .andWhere(
        'COALESCE(project."isHidden", false) = false',
      )

      .andWhere(
        'COALESCE(project."isLegacyProject", false) = false',
      )

      .andWhere(
        'project."solarStoreId" IS NULL',
      )

      .andWhere(
        'project.status NOT IN (:...excludedStatuses)',
        {
          excludedStatuses: [
            ProjectStatus.CANCELLED,
            ProjectStatus.REJECTED,
          ],
        },
      )

      .andWhere(`
        NOT EXISTS (
          SELECT 1

          FROM meetings source_meeting

          WHERE source_meeting.id =
            project."meetingId"

          AND (
            source_meeting."meetingCategory"
              <> :companyMeetingCategory

            OR source_meeting."solarStoreId"
              IS NOT NULL
          )
        )
      `)

      .setParameter(
        'companyMeetingCategory',
        MeetingCategory.COMPANY_MEETING,
      )

      .andWhere(
        'project."ownerApprovalStatus" IS DISTINCT FROM :rejectedApprovalStatus',
        {
          rejectedApprovalStatus:
            ProjectApprovalStatus.REJECTED,
        },
      )

      .andWhere(
        'project."createdAt" < (CAST(:periodEnd AS timestamptz) AT TIME ZONE \'UTC\')',
        { periodEnd: periodEnd.toISOString() },
      );

  if (paymentPercentage > 0) {
    projectQuery.setParameter(
      'minimumProjectPaymentFraction',
      paymentPercentage / 100,
    );
  }

  /*
   * Aggregate all eight metrics using
   * their respective milestone dates.
   */
  const combinedCompletionDateSql = `
    CASE
      WHEN result."projectCompletionDate"
        IS NOT NULL

      AND result."fullPaymentDate"
        IS NOT NULL

      THEN GREATEST(
        result."projectCompletionDate",
        result."fullPaymentDate"
      )

      ELSE NULL
    END
  `;

  const countWithinPeriod = (
    dateSql: string,
  ): string => `
    COUNT(*) FILTER (
      WHERE (${dateSql}) >= (CAST(:periodStart AS timestamptz) AT TIME ZONE 'UTC')

      AND (${dateSql}) < (CAST(:periodEnd AS timestamptz) AT TIME ZONE 'UTC')
    )
  `;

  const projectIdFields = {
    CREATED: 'result."createdDate"',
    APPROVED: 'result."approvedDate"',
    PAYMENT_THRESHOLD: 'result."paymentThresholdDate"',
    INSTALLATION_COMPLETED: 'result."installationDate"',
    GENERATION_STARTED: 'result."generationDate"',
    PROJECT_COMPLETED: 'result."projectCompletionDate"',
    FULL_PAYMENT_COMPLETED: 'result."fullPaymentDate"',
    PROJECT_AND_PAYMENT_COMPLETED: combinedCompletionDateSql,
  };

  const aggregateQuery =
    this.projectRepository.manager
      .createQueryBuilder()

      .select(
        'result."managerUserId"',
        'managerUserId',
      )

      .addSelect(
        countWithinPeriod(
          'result."createdDate"',
        ),
        'createdOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."approvedDate"',
        ),
        'approvedOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."paymentThresholdDate"',
        ),
        'paymentQualifiedOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."installationDate"',
        ),
        'installationCompletedOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."generationDate"',
        ),
        'generationStartedOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."projectCompletionDate"',
        ),
        'projectCompletedOrders',
      )

      .addSelect(
        countWithinPeriod(
          'result."fullPaymentDate"',
        ),
        'fullPaymentCompletedOrders',
      )

      .addSelect(
        countWithinPeriod(
          combinedCompletionDateSql,
        ),
        'projectAndPaymentCompletedOrders',
      )

      .from(
        `(${projectQuery.getQuery()})`,
        'result',
      )

      .setParameters(
        projectQuery.getParameters(),
      )

      .setParameter(
        'periodStart',
        periodStart.toISOString(),
      )

      .setParameter(
        'periodEnd',
        periodEnd.toISOString(),
      )

      .groupBy(
        'result."managerUserId"',
      )

      ;

  if (includeProjectIds) {
    for (const [key, dateSql] of Object.entries(projectIdFields)) {
      aggregateQuery.addSelect(
        `COALESCE(
          ARRAY_AGG(
            DISTINCT result."projectId"
            ORDER BY result."projectId"
          ) FILTER (
            WHERE (${dateSql}) >=
              (CAST(:periodStart AS timestamptz) AT TIME ZONE 'UTC')
            AND (${dateSql}) <
              (CAST(:periodEnd AS timestamptz) AT TIME ZONE 'UTC')
          ),
          ARRAY[]::integer[]
        )`,
        `ids_${key}`,
      );
    }
  }

  const rows = await aggregateQuery.getRawMany();

  for (const row of rows) {
    const managerMetrics =
      metrics.get(
        Number(row.managerUserId),
      );

    if (!managerMetrics) {
      continue;
    }

    if (includeProjectIds) {
      managerMetrics.qualifyingProjectIds =
        Object.fromEntries(
          Object.keys(projectIdFields).map((key) => [
            key,
            (row[`ids_${key}`] || []).map(Number),
          ]),
        );
    }

    managerMetrics.createdOrders =
      Number(row.createdOrders || 0);

    managerMetrics.approvedOrders =
      Number(row.approvedOrders || 0);

    managerMetrics.paymentQualifiedOrders =
      Number(
        row.paymentQualifiedOrders || 0,
      );

    managerMetrics.installationCompletedOrders =
      Number(
        row.installationCompletedOrders || 0,
      );

    managerMetrics.generationStartedOrders =
      Number(
        row.generationStartedOrders || 0,
      );

    managerMetrics.projectCompletedOrders =
      Number(
        row.projectCompletedOrders || 0,
      );

    managerMetrics.fullPaymentCompletedOrders =
      Number(
        row.fullPaymentCompletedOrders || 0,
      );

    managerMetrics.projectAndPaymentCompletedOrders =
      Number(
        row.projectAndPaymentCompletedOrders || 0,
      );
  }

  return metrics;
}
}