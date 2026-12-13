import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingAccountabilityDeadlineService,
} from './meeting-accountability-deadline.service';

export interface MeetingPerformancePeriodInput {
  period?: string;
  fromDate?: string;
  toDate?: string;
}

@Injectable()
export class MeetingPerformancePeriodService {
  constructor(
    private readonly deadlineService:
      MeetingAccountabilityDeadlineService,
  ) {}

  private parseDate(value: string): Date {
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) {
      throw new BadRequestException(
        'Date must be in YYYY-MM-DD format',
      );
    }

    const date = new Date(
      `${value}T00:00:00.000Z`,
    );

    if (
      !Number.isFinite(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    ) {
      throw new BadRequestException(
        'Invalid performance date',
      );
    }

    return date;
  }

  private formatDate(date: Date): string {
    return date.toISOString().slice(0, 10);
  }

  private addDays(
    date: Date,
    days: number,
  ): Date {
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth(),
        date.getUTCDate() + days,
      ),
    );
  }

  private monthStart(
    date: Date,
    offset = 0,
  ): Date {
    return new Date(
      Date.UTC(
        date.getUTCFullYear(),
        date.getUTCMonth() + offset,
        1,
      ),
    );
  }

  private calculateMonthEquivalent(
    start: Date,
    endExclusive: Date,
  ): number {
    let cursor = new Date(start);
    let equivalent = 0;

    const dayMs = 86400000;

    while (
      cursor.getTime() <
      endExclusive.getTime()
    ) {
      const currentMonthStart =
        this.monthStart(cursor);

      const nextMonthStart =
        this.monthStart(cursor, 1);

      const segmentEnd = new Date(
        Math.min(
          nextMonthStart.getTime(),
          endExclusive.getTime(),
        ),
      );

      const daysInMonth =
        (
          nextMonthStart.getTime() -
          currentMonthStart.getTime()
        ) / dayMs;

      const includedDays =
        (
          segmentEnd.getTime() -
          cursor.getTime()
        ) / dayMs;

      equivalent +=
        includedDays / daysInMonth;

      cursor = segmentEnd;
    }

    return equivalent;
  }

  resolvePeriod(
    settings: MeetingAccountabilitySettings,
    input: MeetingPerformancePeriodInput = {},
    now: Date = new Date(),
  ) {
    const timezone = settings.timezone;

    const period = String(
      input.period ||
      settings.ratingPeriod ||
      'CURRENT_MONTH',
    )
      .trim()
      .toUpperCase();

    const today = this.parseDate(
      this.deadlineService.getIncidentDate(
        now,
        timezone,
      ),
    );

    let start: Date;
    let endExclusive: Date;

    switch (period) {
      case 'CURRENT_MONTH':
        start = this.monthStart(today);

        endExclusive =
          this.monthStart(today, 1);

        break;

      case 'PREVIOUS_MONTH':
        start = this.monthStart(today, -1);

        endExclusive =
          this.monthStart(today);

        break;

      case 'ROLLING_30_DAYS':
        start = this.addDays(today, -29);

        endExclusive =
          this.addDays(today, 1);

        break;

      case 'ROLLING_90_DAYS':
        start = this.addDays(today, -89);

        endExclusive =
          this.addDays(today, 1);

        break;

      case 'CUSTOM':
        if (
          !input.fromDate ||
          !input.toDate
        ) {
          throw new BadRequestException(
            'Custom period requires fromDate and toDate',
          );
        }

        start =
          this.parseDate(input.fromDate);

        endExclusive = this.addDays(
          this.parseDate(input.toDate),
          1,
        );

        break;

      default:
        throw new BadRequestException(
          'Invalid performance rating period',
        );
    }

    if (
      endExclusive.getTime() <=
      start.getTime()
    ) {
      throw new BadRequestException(
        'Performance end date must not be before start date',
      );
    }

    const numberOfDays =
      (
        endExclusive.getTime() -
        start.getTime()
      ) / 86400000;

    if (numberOfDays > 3660) {
      throw new BadRequestException(
        'Performance date range is too large',
      );
    }

    const fromDate =
      this.formatDate(start);

    const toDate = this.formatDate(
      this.addDays(endExclusive, -1),
    );

    const endExclusiveDate =
      this.formatDate(endExclusive);

    const periodStart =
      this.deadlineService.getLocalDayStart(
        fromDate,
        timezone,
      );

    const periodEnd =
      this.deadlineService.getLocalDayStart(
        endExclusiveDate,
        timezone,
      );

    const monthEquivalent =
      this.calculateMonthEquivalent(
        start,
        endExclusive,
      );

    const monthlyMeetingTarget =
      Number(settings.monthlyMeetingTarget);

    const monthlyOrderTarget =
      Number(settings.monthlyOrderTarget);

    if (
      !Number.isSafeInteger(
        monthlyMeetingTarget,
      ) ||
      monthlyMeetingTarget < 0 ||
      !Number.isSafeInteger(
        monthlyOrderTarget,
      ) ||
      monthlyOrderTarget < 0
    ) {
      throw new BadRequestException(
        'Invalid configured monthly targets',
      );
    }

    const meetingTarget = Math.max(0, Math.ceil(
      monthlyMeetingTarget *
      monthEquivalent - 0.00000001,
    ));

    const orderTarget = Math.max(0, Math.ceil(
      monthlyOrderTarget *
      monthEquivalent - 0.00000001,
    ));

    return {
      period,
      timezone,

      fromDate,
      toDate,
      endExclusiveDate,

      periodStart,
      periodEnd,

      numberOfDays,

      monthEquivalent:
        Math.round(
          monthEquivalent * 1000000,
        ) / 1000000,

      monthlyMeetingTarget,
      monthlyOrderTarget,

      meetingTarget,
      orderTarget,

      targetCalculationMethod:
        'CALENDAR_MONTH_PRORATED',
    };
  }
}