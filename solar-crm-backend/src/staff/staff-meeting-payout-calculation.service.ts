import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { MeetingVerification } from '../meeting/meeting-verification.entity';

import {
  MeetingPerformanceDataService,
} from '../meeting-accountability/meeting-performance-data.service';

import {
  StaffMeetingPayoutPolicyService,
} from './staff-meeting-payout-policy.service';

import {
  MeetingPayoutMonthBasis,
} from './staff-meeting-payout-policy.entity';

@Injectable()
export class StaffMeetingPayoutCalculationService {
  constructor(
    @InjectRepository(MeetingVerification)
    private readonly verificationRepository:
      Repository<MeetingVerification>,

    private readonly policyService:
      StaffMeetingPayoutPolicyService,

    private readonly performanceDataService:
      MeetingPerformanceDataService,
  ) {}

  getMonthRange(month: string) {
    const normalized = String(month || '').trim();

    if (
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(normalized)
    ) {
      throw new BadRequestException(
        'Month must be in YYYY-MM format',
      );
    }

    const [year, monthNumber] =
      normalized.split('-').map(Number);

    if (year < 2000 || year > 2100) {
      throw new BadRequestException(
        'Invalid payroll year',
      );
    }

    // All payout months follow Asia/Kolkata.

    const offset = 330 * 60 * 1000;

    return {
      month: normalized,

      periodStart: new Date(
        Date.UTC(year, monthNumber - 1, 1) -
          offset,
      ),

      periodEnd: new Date(
        Date.UTC(year, monthNumber, 1) -
          offset,
      ),
    };
  }

  private roundMoney(value: number): number {
    return Math.round(
      (value + Number.EPSILON) * 100,
    ) / 100;
  }

  async calculate(
    payrollMonth: string,
    linkedUserId: number,
  ) {
    const userId = Number(linkedUserId);

    if (
      !Number.isSafeInteger(userId) ||
      userId <= 0
    ) {
      throw new BadRequestException(
        'Invalid Meeting Manager user',
      );
    }

    const {
      month,
      periodStart,
      periodEnd,
    } = this.getMonthRange(payrollMonth);

    const policy =
      await this.policyService.getEffectivePolicy(
        month,
      );

    if (!policy?.isEnabled) {
      return null;
    }

    const projectMetrics =
      await this.performanceDataService
        .getProjectMetrics(
          [userId],
          periodStart,
          periodEnd,
          Number(policy.minimumPaymentPercentage),
          true,
        );

    const metrics = projectMetrics.get(userId);

    const milestoneCounts = {
      CREATED:
        metrics?.createdOrders || 0,

      APPROVED:
        metrics?.approvedOrders || 0,

      PAYMENT_THRESHOLD:
        metrics?.paymentQualifiedOrders || 0,

      INSTALLATION_COMPLETED:
        metrics?.installationCompletedOrders || 0,

      GENERATION_STARTED:
        metrics?.generationStartedOrders || 0,

      PROJECT_COMPLETED:
        metrics?.projectCompletedOrders || 0,

      FULL_PAYMENT_COMPLETED:
        metrics?.fullPaymentCompletedOrders || 0,

      PROJECT_AND_PAYMENT_COMPLETED:
        metrics?.projectAndPaymentCompletedOrders || 0,
    };

    const qualifyingProjects = Number(
      milestoneCounts[policy.projectMilestone] || 0,
    );

    /*
     * One meeting group represents one meeting.
     *
     * First verification date determines the
     * verification month.
     *
     * Latest verification determines its status.
     *
     * Corrections do not create another meeting.
     */

    const rows = await this.verificationRepository.query(
      `
      WITH first_verification AS (
        SELECT DISTINCT ON (v."meetingGroupId")
          v."meetingGroupId",
          v."meetingId",
          v."managerUserId",
          v."verifiedAt" AS "firstVerifiedAt"
        FROM meeting_verification v
        ORDER BY
          v."meetingGroupId",
          v.id ASC
      ),

      latest_verification AS (
        SELECT DISTINCT ON (v."meetingGroupId")
          v."meetingGroupId",
          v.id AS "verificationId",
          v.status,
          v."verifiedAt",
          v."verifiedByName"
        FROM meeting_verification v
        ORDER BY
          v."meetingGroupId",
          v.id DESC
      )

      SELECT
        first."meetingGroupId",
        first."meetingId",
        first."managerUserId",
        first."firstVerifiedAt",
        latest."verificationId",
        latest.status,
        latest."verifiedAt",
        latest."verifiedByName",
        meeting."customerName" AS "customerName",
          meeting."createdAt" AT TIME ZONE 'UTC' AS "completedAt"

      FROM first_verification first

      INNER JOIN latest_verification latest
        ON latest."meetingGroupId" =
           first."meetingGroupId"

      INNER JOIN meetings meeting
        ON meeting.id = first."meetingId"

      WHERE first."managerUserId" = $1

        AND meeting.status = 'COMPLETED'

        AND NOT EXISTS (
          SELECT 1
          FROM staff_meeting_payout_settlement settlement
          WHERE settlement."meetingGroupId" =
                first."meetingGroupId"
            AND settlement."settlementStatus"
                IN ('RESERVED', 'PAID')
        )


        AND (
          CASE
            WHEN $2 = 'VERIFICATION_MONTH'
            THEN first."firstVerifiedAt"

            ELSE meeting."createdAt"
              AT TIME ZONE 'UTC'
          END
        ) >= $3::timestamptz

        AND (
          CASE
            WHEN $2 = 'VERIFICATION_MONTH'
            THEN first."firstVerifiedAt"

            ELSE meeting."createdAt"
              AT TIME ZONE 'UTC'
          END
        ) < $4::timestamptz

      ORDER BY
        first."firstVerifiedAt" ASC,
        first."meetingGroupId" ASC
      `,
      [
        userId,
        policy.meetingMonthBasis,
        periodStart.toISOString(),
        periodEnd.toISOString(),
      ],
    );

    const qualifyingProjectIds =
      metrics?.qualifyingProjectIds?.[
        policy.projectMilestone
      ] || [];

    if (
      qualifyingProjectIds.length !== qualifyingProjects
    ) {
      throw new BadRequestException(
        'Project qualification records do not match project count',
      );
    }

    const projectDetails =
      qualifyingProjectIds.length > 0
        ? await this.verificationRepository.query(
            `
            SELECT
              id AS "projectId",
              "customerName",
              city
            FROM project
            WHERE id = ANY($1::integer[])
            ORDER BY id ASC
            `,
            [qualifyingProjectIds],
          )
        : [];

    const settledProjects =
      qualifyingProjectIds.length > 0
        ? await this.verificationRepository.query(
            `
            SELECT "projectId"
            FROM staff_meeting_project_payout_settlement
            WHERE "projectId" = ANY($1::integer[])
              AND "settlementStatus"
                  IN ('RESERVED', 'PAID')
            `,
            [qualifyingProjectIds],
          )
        : [];

    const settledProjectIds = new Set<number>(
      settledProjects.map(
        (row: any) => Number(row.projectId),
      ),
    );

    const availableProjectIds =
      qualifyingProjectIds.filter(
        (id) => !settledProjectIds.has(id),
      );

    const verificationCounts = {
      INTERESTED: 0,
      NOT_INTERESTED: 0,
      FAKE: 0,
    };

    for (const row of rows) {
      const status =
        row.status as keyof typeof verificationCounts;

      if (status in verificationCounts) {
        verificationCounts[status]++;
      }
    }

    const eligibleMeetings = rows.filter(
      (row: any) =>
        policy.eligibleVerificationStatuses
          .includes(row.status),
    );

    const minimumProjectsMet =
      qualifyingProjects >=
        policy.minimumQualifyingProjects;

    const category = minimumProjectsMet
      ? policy.categories.find(
          (item) =>
            item.isEnabled &&
            qualifyingProjects >=
              item.minimumProjects &&
            (
              item.maximumProjects === null ||
              qualifyingProjects <=
                item.maximumProjects
            ),
        )
      : undefined;

    if (minimumProjectsMet && !category) {
      throw new BadRequestException(
        'No payout category matches the qualifying project count',
      );
    }

    const eligibilityMet =
      minimumProjectsMet && !!category;

    const payableMeetings =
      eligibilityMet && Number(category?.amountPerMeeting || 0) > 0
      ? Math.min(
          eligibleMeetings.length,
          category?.maximumPayableMeetings ??
            eligibleMeetings.length,
        )
      : 0;

    const amountPerMeeting = Number(
      category?.amountPerMeeting || 0,
    );

    const amountPerProject = Number(
      category?.amountPerProject || 0,
    );

    const meetingPayout = this.roundMoney(
      payableMeetings * amountPerMeeting,
    );

    const projectIncentive = eligibilityMet
      ? this.roundMoney(
          availableProjectIds.length * amountPerProject,
        )
      : 0;

    const totalPayout = this.roundMoney(
      meetingPayout + projectIncentive,
    );

    return {
      payrollMonth: month,
      linkedUserId: userId,

      periodStart: periodStart.toISOString(),
      periodEnd: periodEnd.toISOString(),

      policyId: policy.id,
      policyEffectiveMonth: policy.effectiveMonth,

      eligibilityMet,

      eligibilityReason: eligibilityMet
        ? `Eligible under ${category?.name}`
        : `Minimum ${policy.minimumQualifyingProjects} qualifying projects required`,

      qualifyingProjects,

      minimumQualifyingProjects:
        policy.minimumQualifyingProjects,

      projectMilestone: policy.projectMilestone,

      minimumPaymentPercentage:
        Number(policy.minimumPaymentPercentage),

      milestoneCounts,

      category: category || null,

      meetingMonthBasis:
        policy.meetingMonthBasis,

      salaryMode: policy.salaryMode,

      totalVerifiedMeetings: rows.length,

      verificationCounts,

      eligibleVerificationStatuses:
        policy.eligibleVerificationStatuses,

      eligibleMeetings: eligibleMeetings.length,

      payableMeetings,

      amountPerMeeting,
      amountPerProject,

      meetingPayout,
      projectIncentive,
      totalPayout,

      qualifyingProjectIds,

      projectDetails,

      previouslySettledProjects:
        settledProjectIds.size,

      payableProjects:
        eligibilityMet && amountPerProject > 0
          ? availableProjectIds.length
          : 0,

      payableProjectIds:
        eligibilityMet && amountPerProject > 0
          ? availableProjectIds
          : [],

      payableMeetingGroupIds:
        eligibleMeetings
          .slice(0, payableMeetings)
          .map((row: any) =>
            Number(row.meetingGroupId),
          ),

      meetingDetails: rows.map((row: any) => ({
        ...row,

        isEligible:
          policy.eligibleVerificationStatuses
            .includes(row.status),
      })),

      policySnapshot: policy,

      calculatedAt: new Date().toISOString(),
    };
  }
}
