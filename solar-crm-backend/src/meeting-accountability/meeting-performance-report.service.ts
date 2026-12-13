import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

import {
  MeetingPerformancePeriodService,
  MeetingPerformancePeriodInput,
} from './meeting-performance-period.service';

import {
  MeetingPerformanceDataService,
} from './meeting-performance-data.service';

import {
  MeetingPerformanceService,
} from './meeting-performance.service';

@Injectable()
export class MeetingPerformanceReportService {
  constructor(
    private readonly settingsService:
      MeetingAccountabilitySettingsService,

    private readonly cityConfigurationService:
      MeetingCityConfigurationService,

    private readonly periodService:
      MeetingPerformancePeriodService,

    private readonly dataService:
      MeetingPerformanceDataService,

    private readonly performanceService:
      MeetingPerformanceService,
  ) {}

  async getPerformanceReport(
    input: MeetingPerformancePeriodInput = {},
  ) {
    const settings =
      await this.settingsService.getSettings();

    const period =
      this.periodService.resolvePeriod(
        settings,
        input,
      );

    const configuration =
      await this.cityConfigurationService
        .getConfiguration();

    const managers =
      configuration.managers;

    const managerUserIds =
      managers.map(
        (manager) => manager.userId,
      );

    /*
     * Fetch actual CRM meeting and project
     * performance in batches for all managers.
     */
    const [
      meetingMetrics,
      projectMetrics,
    ] = await Promise.all([
      this.dataService.getMeetingMetrics(
        managerUserIds,
        period.periodStart,
        period.periodEnd,
      ),

      this.dataService.getProjectMetrics(
        managerUserIds,
        period.periodStart,
        period.periodEnd,
        Number(
          settings.orderPaymentThresholdPercentage,
        ),
      ),
    ]);

    const rows = managers.map(
      (manager) => {
        const meetings =
          meetingMetrics.get(
            manager.userId,
          );

        const projects =
          projectMetrics.get(
            manager.userId,
          );

        /*
         * Both data resolvers initialize
         * zero metrics for every manager.
         *
         * A missing entry is an unexpected
         * reporting error, not zero activity.
         */
        if (!meetings || !projects) {
          throw new InternalServerErrorException(
            `Performance metrics unavailable for manager ${manager.userId}`,
          );
        }

        const performance =
          this.performanceService
            .calculatePerformance(
              {
                ...meetings,
                ...projects,

                meetingTarget:
                  period.meetingTarget,

                orderTarget:
                  period.orderTarget,
              },
              settings,
            );

        const cityPriorities =
          configuration.priorities
            .filter(
              (priority) =>
                priority.isActive &&
                priority.managerUserId ===
                  manager.userId,
            )
            .map((priority) => ({
              cityKey:
                priority.cityKey,

              priority:
                priority.priority,
            }));

        return {
          manager,

          cityPriorities,

          trackedAssignedMeetings:
            meetings.trackedAssignedMeetings,

          historicalAssignedMeetings:
            meetings.historicalAssignedMeetings,

          ...performance,
        };
      },
    );

    /*
     * Report ranking is display-only.
     *
     * It must never modify the client's
     * configured assignment priorities.
     */
    rows.sort((a, b) => {
      if (
        a.totalScore === null &&
        b.totalScore !== null
      ) {
        return 1;
      }

      if (
        a.totalScore !== null &&
        b.totalScore === null
      ) {
        return -1;
      }

      return (
        (b.totalScore ?? 0) -
          (a.totalScore ?? 0) ||

        a.manager.userId -
          b.manager.userId
      );
    });

    const ratedManagers =
      rows.filter(
        (row) =>
          row.ratingAvailable &&
          row.starRating !== null,
      );

    const averageStarRating =
      ratedManagers.length > 0
        ? Math.round(
            (
              ratedManagers.reduce(
                (total, row) =>
                  total +
                  Number(row.starRating),
                0,
              ) /
              ratedManagers.length
            ) * 100,
          ) / 100
        : null;

    return {
      generatedAt: new Date(),

      ratingEnabled:
        settings.performanceRatingEnabled,

      period,

      configuration: {
        meetingCalculationMode:
          settings.meetingCalculationMode,

        orderCalculationMode:
          settings.orderCalculationMode,

        orderQualificationMode:
          settings.orderQualificationMode,

        orderPaymentThresholdPercentage:
          Number(
            settings.orderPaymentThresholdPercentage,
          ),

        meetingWeight:
          Number(settings.meetingWeight),

        orderWeight:
          Number(settings.orderWeight),

        monthlyMeetingTarget:
          settings.monthlyMeetingTarget,

        monthlyOrderTarget:
          settings.monthlyOrderTarget,

        ratingPeriod:
          settings.ratingPeriod,
      },

      summary: {
        totalManagers:
          rows.length,

        readyManagers:
          configuration.summary.readyManagers,

        incompleteManagers:
          configuration.summary.incompleteManagers,

        configuredManagers:
          configuration.summary.configuredManagers,

        ratedManagers:
          ratedManagers.length,

        unratedManagers:
          rows.length -
          ratedManagers.length,

        averageStarRating,

        totalAssignedMeetings:
          rows.reduce(
            (total, row) =>
              total +
              row.metrics.assignedMeetings,
            0,
          ),

        totalCompletedMeetings:
          rows.reduce(
            (total, row) =>
              total +
              row.metrics.completedMeetings,
            0,
          ),

        totalQualifyingOrders:
          rows.reduce(
            (total, row) =>
              total +
              row.metrics.qualifyingOrders,
            0,
          ),
      },

      data: rows,
    };
  }
}