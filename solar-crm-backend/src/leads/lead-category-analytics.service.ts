import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { DataSource } from 'typeorm';

import { LeadCategory } from './lead-category.entity';

import {
  User,
  UserRole,
} from '../users/user.entity';

@Injectable()
export class LeadCategoryAnalyticsService {
  constructor(
    private readonly dataSource: DataSource,
  ) {}

  private validateDate(
    value: unknown,
    field: string,
  ): string {
    if (
      typeof value !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw new BadRequestException(
        `Valid ${field} is required`,
      );
    }

    const parsed = new Date(
      `${value}T00:00:00Z`,
    );

    if (
      Number.isNaN(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(
        `Invalid ${field}`,
      );
    }

    return value;
  }

  async getReport(query: Record<string, any>) {
    const fromDate = this.validateDate(
      query.fromDate,
      'from date',
    );

    const toDate = this.validateDate(
      query.toDate,
      'to date',
    );

    if (fromDate > toDate) {
      throw new BadRequestException(
        'From date cannot be greater than To date',
      );
    }

    const start = new Date(
      `${fromDate}T00:00:00+05:30`,
    );

    const endExclusive = new Date(
      new Date(
        `${toDate}T00:00:00+05:30`,
      ).getTime() + 86400000,
    );

    let categoryId: number | null = null;

    if (
      query.categoryId !== undefined &&
      query.categoryId !== ''
    ) {
      categoryId = Number(query.categoryId);

      if (
        !Number.isSafeInteger(categoryId) ||
        categoryId <= 0 ||
        categoryId > 2147483647
      ) {
        throw new BadRequestException(
          'Invalid category filter',
        );
      }
    }

    return this.dataSource.transaction(
      'REPEATABLE READ',
      async (manager) => {
        await manager.query(
          `SET TRANSACTION READ ONLY`,
        );

        await manager.query(
          `SET LOCAL TIME ZONE 'UTC'`,
        );

        const categories = await manager
          .getRepository(LeadCategory)
          .find({
            order: {
              displayOrder: 'ASC',
              id: 'ASC',
            },
          });

        if (
          categoryId !== null &&
          !categories.some(
            (category) => category.id === categoryId,
          )
        ) {
          throw new BadRequestException(
            'Selected category does not exist',
          );
        }

        const users = await manager
          .getRepository(User)
          .find({
            select: {
              id: true,
              name: true,
              roles: true,
              isHidden: true,
            },
          });

        const currentManagers = users.filter(
          (user) =>
            !user.isHidden &&
            user.roles?.includes(
              UserRole.LEAD_MANAGER,
            ),
        );

        const currentManagerIds = currentManagers.map(
          (user) => user.id,
        );

        const userMap = new Map(
          users.map(
            (user) => [user.id, user],
          ),
        );

        const categoryRows = await manager.query(
          `
          WITH cohort AS (
            SELECT
              l.id,
              l."categoryId",
              l."assignedTo",
              COALESCE(
                l."isArchived", false
              ) AS archived
            FROM lead l
            WHERE l."createdAt" >= $1
              AND l."createdAt" < $2
              AND (
                $3::integer IS NULL OR
                l."categoryId" = $3
              )
          ),

          meeting_reached AS (
            SELECT DISTINCT
              m."leadId"
            FROM meetings m
            INNER JOIN cohort c
              ON c.id = m."leadId"
            WHERE m."createdAt" <= CURRENT_TIMESTAMP
          ),

          project_links AS (
            SELECT
              p.id,
              COALESCE(
                p."leadId",
                m."leadId"
              ) AS "leadId"
            FROM project p
            LEFT JOIN meetings m
              ON m.id = p."meetingId"
            WHERE COALESCE(
              p."isHidden", false
            ) = false
              AND p."createdAt" <= CURRENT_TIMESTAMP
          ),

          project_counts AS (
            SELECT
              pl."leadId",
              COUNT(*)::integer AS projects
            FROM project_links pl
            INNER JOIN cohort c
              ON c.id = pl."leadId"
            GROUP BY pl."leadId"
          )

          SELECT
            c."categoryId",

            COUNT(*)::integer AS "totalLeads",

            COUNT(*) FILTER (
              WHERE NOT c.archived
            )::integer AS "activeLeads",

            COUNT(*) FILTER (
              WHERE c.archived
            )::integer AS "archivedLeads",

            COUNT(*) FILTER (
              WHERE c."assignedTo" IS NOT NULL
            )::integer AS "assignedLeads",

            COUNT(*) FILTER (
              WHERE c."assignedTo" IS NULL
            )::integer AS "unassignedLeads",

            COUNT(*) FILTER (
              WHERE mr."leadId" IS NOT NULL
            )::integer AS "meetingLeads",

            COUNT(*) FILTER (
              WHERE pc."leadId" IS NOT NULL
            )::integer AS "projectLeads",

            SUM(
              COALESCE(pc.projects, 0)
            )::integer AS "totalProjects"

          FROM cohort c

          LEFT JOIN meeting_reached mr
            ON mr."leadId" = c.id

          LEFT JOIN project_counts pc
            ON pc."leadId" = c.id

          GROUP BY c."categoryId"
          `,
          [
            start.toISOString(),
            endExclusive.toISOString(),
            categoryId,
          ],
        );

        const categoryMap = new Map<number, any>(
          categoryRows.map(
            (row: any) => [
              Number(row.categoryId || 0),
              row,
            ],
          ),
        );

        const categoryReport = categories
          .filter(
            (category) =>
              categoryId === null ||
              category.id === categoryId,
          )
          .map((category) => {
            const row =
              categoryMap.get(category.id) || {};

            const totalLeads = Number(
              row.totalLeads || 0,
            );

            const meetingLeads = Number(
              row.meetingLeads || 0,
            );

            const projectLeads = Number(
              row.projectLeads || 0,
            );

            return {
              categoryId: category.id,
              categoryCode: category.code,
              categoryName: category.name,
              isActive: category.isActive,

              totalLeads,
              meetingLeads,
              projectLeads,

              activeLeads:
                Number(row.activeLeads || 0),

              archivedLeads:
                Number(row.archivedLeads || 0),

              assignedLeads:
                Number(row.assignedLeads || 0),

              unassignedLeads:
                Number(row.unassignedLeads || 0),

              totalProjects:
                Number(row.totalProjects || 0),

              meetingConversionRate:
                totalLeads
                  ? Number(
                      (
                        meetingLeads /
                        totalLeads * 100
                      ).toFixed(2),
                    )
                  : 0,

              projectConversionRate:
                totalLeads
                  ? Number(
                      (
                        projectLeads /
                        totalLeads * 100
                      ).toFixed(2),
                    )
                  : 0,
            };
          });

        // Preserve reporting for missing category IDs
        // rather than silently dropping historical leads.
        const knownIds = new Set(
          categories.map(
            (category) => category.id,
          ),
        );

        for (const row of categoryRows) {
          const id = Number(row.categoryId || 0);

          if (knownIds.has(id)) continue;

          const totalLeads = Number(
            row.totalLeads || 0,
          );

          const meetingLeads = Number(
            row.meetingLeads || 0,
          );

          const projectLeads = Number(
            row.projectLeads || 0,
          );

          categoryReport.push({
            categoryId: id,
            categoryCode: 'MISSING_CATEGORY',
            categoryName: id
              ? `Unknown Category #${id}`
              : 'Without Category',
            isActive: false,

            totalLeads,
            meetingLeads,
            projectLeads,

            activeLeads:
              Number(row.activeLeads || 0),

            archivedLeads:
              Number(row.archivedLeads || 0),

            assignedLeads:
              Number(row.assignedLeads || 0),

            unassignedLeads:
              Number(row.unassignedLeads || 0),

            totalProjects:
              Number(row.totalProjects || 0),

            meetingConversionRate:
              totalLeads
                ? Number(
                    (
                      meetingLeads /
                      totalLeads * 100
                    ).toFixed(2),
                  )
                : 0,

            projectConversionRate:
              totalLeads
                ? Number(
                    (
                      projectLeads /
                      totalLeads * 100
                    ).toFixed(2),
                  )
                : 0,
          });
        }

        const managerRows = await manager.query(
          `
          WITH scoped_leads AS (
            SELECT
              l.id,
              l."assignedTo",
              l."createdBy",
              l."createdAt",
              COALESCE(
                l."isArchived", false
              ) AS archived
            FROM lead l
            WHERE (
              $3::integer IS NULL OR
              l."categoryId" = $3
            )
          ),

          workload AS (
            SELECT
              "assignedTo" AS "managerId",
              COUNT(*)::integer
                AS "currentActiveLeads"
            FROM scoped_leads
            WHERE NOT archived
              AND "assignedTo" IS NOT NULL
            GROUP BY "assignedTo"
          ),

          created_activity AS (
            SELECT
              "createdBy" AS "managerId",
              COUNT(*)::integer
                AS "leadsCreated"
            FROM scoped_leads
            WHERE "createdAt" >= $1
              AND "createdAt" < $2
              AND "createdBy" IS NOT NULL
            GROUP BY "createdBy"
          ),

          received_activity AS (
            SELECT
              h."toUserId" AS "managerId",
              COUNT(DISTINCT h."leadId")::integer
                AS "leadsReceived",
              COUNT(*)::integer
                AS "assignmentEvents"
            FROM lead_assignment_history h
            WHERE h."createdAt" >= $1
              AND h."createdAt" < $2
              AND h."toUserId" IS NOT NULL
              AND (
                $3::integer IS NULL OR
                h."categoryId" = $3
              )
            GROUP BY h."toUserId"
          ),

          transferred_activity AS (
            SELECT
              h."fromUserId" AS "managerId",
              COUNT(DISTINCT h."leadId")::integer
                AS "leadsTransferredOut"
            FROM lead_assignment_history h
            WHERE h."createdAt" >= $1
              AND h."createdAt" < $2
              AND h."fromUserId" IS NOT NULL
              AND (
                $3::integer IS NULL OR
                h."categoryId" = $3
              )
            GROUP BY h."fromUserId"
          ),

          call_activity AS (
            SELECT
              c."telecallerId" AS "managerId",
              COUNT(*)::integer
                AS "callsLogged",
              COUNT(DISTINCT c."leadId")::integer
                AS "leadsCalled"
            FROM call_log c
            INNER JOIN scoped_leads l
              ON l.id = c."leadId"
            WHERE c."createdAt" >= $1
              AND c."createdAt" < $2
              AND c."telecallerId" IS NOT NULL
            GROUP BY c."telecallerId"
          ),

          followup_activity AS (
            SELECT
              f."completedBy" AS "managerId",
              COUNT(*)::integer
                AS "followupsCompleted"
            FROM follow_up f
            INNER JOIN scoped_leads l
              ON l.id = f."leadId"
            WHERE f."completedAt" >= $1
              AND f."completedAt" < $2
              AND f."completedBy" IS NOT NULL
            GROUP BY f."completedBy"
          ),

          meeting_activity AS (
            SELECT
              COALESCE(
                m."leadManagerId", 0
              ) AS "managerId",

              COUNT(*)::integer
                AS "meetingsAttributed",

              COUNT(DISTINCT m."leadId")::integer
                AS "meetingLeads"

            FROM meetings m
            INNER JOIN scoped_leads l
              ON l.id = m."leadId"
            WHERE m."createdAt" >= $1
              AND m."createdAt" < $2

            GROUP BY COALESCE(
              m."leadManagerId", 0
            )
          ),

          project_activity AS (
            SELECT
              COALESCE(
                p."leadManagerId", 0
              ) AS "managerId",

              COUNT(*)::integer
                AS "projectsAttributed",

              COUNT(DISTINCT l.id)::integer
                AS "projectLeads"

            FROM project p

            LEFT JOIN meetings m
              ON m.id = p."meetingId"

            INNER JOIN scoped_leads l
              ON l.id = COALESCE(
                p."leadId",
                m."leadId"
              )

            WHERE p."createdAt" >= $1
              AND p."createdAt" < $2
              AND COALESCE(
                p."isHidden", false
              ) = false

            GROUP BY COALESCE(
              p."leadManagerId", 0
            )
          ),

          manager_ids AS (
            SELECT unnest(
              $4::integer[]
            ) AS "managerId"

            UNION

            SELECT "managerId"
            FROM meeting_activity

            UNION

            SELECT "managerId"
            FROM project_activity
          )

          SELECT
            ids."managerId",

            COALESCE(
              w."currentActiveLeads", 0
            ) AS "currentActiveLeads",

            COALESCE(
              cr."leadsCreated", 0
            ) AS "leadsCreated",

            COALESCE(
              r."leadsReceived", 0
            ) AS "leadsReceived",

            COALESCE(
              r."assignmentEvents", 0
            ) AS "assignmentEvents",

            COALESCE(
              t."leadsTransferredOut", 0
            ) AS "leadsTransferredOut",

            COALESCE(
              c."callsLogged", 0
            ) AS "callsLogged",

            COALESCE(
              c."leadsCalled", 0
            ) AS "leadsCalled",

            COALESCE(
              f."followupsCompleted", 0
            ) AS "followupsCompleted",

            COALESCE(
              m."meetingsAttributed", 0
            ) AS "meetingsAttributed",

            COALESCE(
              m."meetingLeads", 0
            ) AS "meetingLeads",

            COALESCE(
              p."projectsAttributed", 0
            ) AS "projectsAttributed",

            COALESCE(
              p."projectLeads", 0
            ) AS "projectLeads"

          FROM manager_ids ids

          LEFT JOIN workload w
            USING ("managerId")

          LEFT JOIN created_activity cr
            USING ("managerId")

          LEFT JOIN received_activity r
            USING ("managerId")

          LEFT JOIN transferred_activity t
            USING ("managerId")

          LEFT JOIN call_activity c
            USING ("managerId")

          LEFT JOIN followup_activity f
            USING ("managerId")

          LEFT JOIN meeting_activity m
            USING ("managerId")

          LEFT JOIN project_activity p
            USING ("managerId")

          ORDER BY
            "projectsAttributed" DESC,
            "meetingsAttributed" DESC,
            ids."managerId" ASC
          `,
          [
            start.toISOString(),
            endExclusive.toISOString(),
            categoryId,
            currentManagerIds,
          ],
        );

        const managerReport = managerRows.map(
          (row: any) => {
            const id = Number(row.managerId);

            const user = userMap.get(id);

            return {
              managerId: id,

              managerName:
                id === 0
                  ? 'Unattributed'
                  : user?.name ||
                    `User #${id}`,

              isCurrentLeadManager:
                currentManagerIds.includes(id),

              currentActiveLeads:
                Number(row.currentActiveLeads || 0),

              leadsCreated:
                Number(row.leadsCreated || 0),

              leadsReceived:
                Number(row.leadsReceived || 0),

              assignmentEvents:
                Number(row.assignmentEvents || 0),

              leadsTransferredOut:
                Number(row.leadsTransferredOut || 0),

              callsLogged:
                Number(row.callsLogged || 0),

              leadsCalled:
                Number(row.leadsCalled || 0),

              followupsCompleted:
                Number(row.followupsCompleted || 0),

              meetingsAttributed:
                Number(row.meetingsAttributed || 0),

              meetingLeads:
                Number(row.meetingLeads || 0),

              projectsAttributed:
                Number(row.projectsAttributed || 0),

              projectLeads:
                Number(row.projectLeads || 0),
            };
          },
        );

        const summary = categoryReport.reduce(
          (result, category) => ({
            totalLeads:
              result.totalLeads +
              category.totalLeads,

            meetingLeads:
              result.meetingLeads +
              category.meetingLeads,

            projectLeads:
              result.projectLeads +
              category.projectLeads,

            totalProjects:
              result.totalProjects +
              category.totalProjects,

            unassignedLeads:
              result.unassignedLeads +
              category.unassignedLeads,
          }),
          {
            totalLeads: 0,
            meetingLeads: 0,
            projectLeads: 0,
            totalProjects: 0,
            unassignedLeads: 0,
          },
        );

        const coverage = await manager.query(
          `
          SELECT MIN("createdAt") AS "historyAvailableSince"
          FROM lead_assignment_history
          `,
        );

        return {
          fromDate,
          toDate,
          categoryId,

          timezone: 'Asia/Kolkata',

          generatedAt: new Date().toISOString(),

          assignmentHistoryAvailableSince:
            coverage[0]?.historyAvailableSince || null,

          summary: {
            ...summary,

            projectConversionRate:
              summary.totalLeads
                ? Number(
                    (
                      summary.projectLeads /
                      summary.totalLeads * 100
                    ).toFixed(2),
                  )
                : 0,
          },

          categories: categoryReport,

          managers: managerReport.filter(
            (item: any) => item.managerId !== 0,
          ),

          unattributed:
            managerReport.find(
              (item: any) => item.managerId === 0,
            ) || null,
        };
      },
    );
  }
}
