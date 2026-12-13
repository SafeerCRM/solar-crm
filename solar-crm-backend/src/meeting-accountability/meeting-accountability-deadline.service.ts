import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

interface LocalDate {
  year: number;
  month: number;
  day: number;
}

interface LocalDateTime extends LocalDate {
  hour: number;
  minute: number;
  second: number;
}

@Injectable()
export class MeetingAccountabilityDeadlineService {
  private getLocalParts(
    date: Date,
    timezone: string,
  ): LocalDateTime {
    if (
      !(date instanceof Date) ||
      !Number.isFinite(date.getTime())
    ) {
      throw new BadRequestException(
        'Invalid deadline calculation date',
      );
    }

    const formatter =
      new Intl.DateTimeFormat('en-GB', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      });

    const parts =
      formatter.formatToParts(date);

    const values: Record<string, number> = {};

    for (const part of parts) {
      if (part.type !== 'literal') {
        values[part.type] =
          Number(part.value);
      }
    }

    return {
      year: values.year,
      month: values.month,
      day: values.day,
      hour: values.hour,
      minute: values.minute,
      second: values.second,
    };
  }

  private getLocalDate(
    date: Date,
    timezone: string,
  ): LocalDate {
    const parts =
      this.getLocalParts(date, timezone);

    return {
      year: parts.year,
      month: parts.month,
      day: parts.day,
    };
  }

  private parseTime(value: string) {
    if (
      !/^([01]\d|2[0-3]):[0-5]\d$/.test(
        value,
      )
    ) {
      throw new BadRequestException(
        'Invalid configured time',
      );
    }

    const [hour, minute] =
      value.split(':').map(Number);

    return { hour, minute };
  }

  private localTimeToDate(
    localDate: LocalDate,
    time: string,
    timezone: string,
  ): Date {
    const { hour, minute } =
      this.parseTime(time);

    const target = Date.UTC(
      localDate.year,
      localDate.month - 1,
      localDate.day,
      hour,
      minute,
      0,
      0,
    );

    let timestamp = target;

    for (let index = 0; index < 6; index++) {
      const actual = this.getLocalParts(
        new Date(timestamp),
        timezone,
      );

      const actualAsUtc = Date.UTC(
        actual.year,
        actual.month - 1,
        actual.day,
        actual.hour,
        actual.minute,
        actual.second,
        0,
      );

      const difference =
        target - actualAsUtc;

      if (difference === 0) {
        return new Date(timestamp);
      }

      timestamp += difference;
    }

    throw new BadRequestException(
      'Unable to resolve configured local time',
    );
  }

  private addLocalDays(
    localDate: LocalDate,
    days: number,
  ): LocalDate {
    const date = new Date(
      Date.UTC(
        localDate.year,
        localDate.month - 1,
        localDate.day + days,
      ),
    );

    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
    };
  }

  private getWeekday(
    localDate: LocalDate,
  ): number {
    return new Date(
      Date.UTC(
        localDate.year,
        localDate.month - 1,
        localDate.day,
      ),
    ).getUTCDay();
  }

  private validateWorkingSettings(
    settings: MeetingAccountabilitySettings,
  ): void {
    this.parseTime(
      settings.workingStartTime,
    );

    this.parseTime(
      settings.workingEndTime,
    );

    if (
      settings.workingStartTime >=
      settings.workingEndTime
    ) {
      throw new BadRequestException(
        'Working end time must be after working start time',
      );
    }

    if (
      !Array.isArray(settings.workingDays) ||
      settings.workingDays.length === 0 ||
      settings.workingDays.some(
        (day) =>
          !Number.isInteger(day) ||
          day < 0 ||
          day > 6,
      )
    ) {
      throw new BadRequestException(
        'Invalid configured working days',
      );
    }
  }

  calculateResponseDeadline(
    whatsappSentAt: Date,
    settings: MeetingAccountabilitySettings,
  ): Date {
    this.validateWorkingSettings(settings);

    const timezone = settings.timezone;

    const deadlineMinutes = Number(
      settings.responseDeadlineMinutes,
    );

    if (
      !Number.isSafeInteger(deadlineMinutes) ||
      deadlineMinutes <= 0 ||
      deadlineMinutes > 10080
    ) {
      throw new BadRequestException(
        'Response deadline must be between 1 and 10080 minutes',
      );
    }

    let remainingMs =
      deadlineMinutes * 60 * 1000;

    let localDate = this.getLocalDate(
      whatsappSentAt,
      timezone,
    );

    let cursor =
      whatsappSentAt.getTime();

    for (
      let iteration = 0;
      iteration < 100000;
      iteration++
    ) {
      const weekday =
        this.getWeekday(localDate);

      if (
        !settings.workingDays.includes(
          weekday,
        )
      ) {
        localDate = this.addLocalDays(
          localDate,
          1,
        );

        continue;
      }

      const workingStart =
        this.localTimeToDate(
          localDate,
          settings.workingStartTime,
          timezone,
        ).getTime();

      const workingEnd =
        this.localTimeToDate(
          localDate,
          settings.workingEndTime,
          timezone,
        ).getTime();

      if (workingEnd <= workingStart) {
        throw new BadRequestException(
          'Invalid working-hours interval',
        );
      }

      const effectiveStart = Math.max(
        cursor,
        workingStart,
      );

      if (effectiveStart >= workingEnd) {
        localDate = this.addLocalDays(
          localDate,
          1,
        );

        continue;
      }

      const availableMs =
        workingEnd - effectiveStart;

      if (remainingMs <= availableMs) {
        return new Date(
          effectiveStart + remainingMs,
        );
      }

      remainingMs -= availableMs;

      cursor = workingEnd;

      localDate = this.addLocalDays(
        localDate,
        1,
      );
    }

    throw new BadRequestException(
      'Unable to calculate response deadline within supported range',
    );
  }

  calculateActivityDeadline(
    acceptedAt: Date,
    settings: MeetingAccountabilitySettings,
  ): Date {
    const timezone = settings.timezone;

    const localDate = this.getLocalDate(
      acceptedAt,
      timezone,
    );

    return this.localTimeToDate(
      localDate,
      settings.activityDeadlineTime,
      timezone,
    );
  }

  isWithinWorkingHours(
    date: Date,
    settings: MeetingAccountabilitySettings,
  ): boolean {
    this.validateWorkingSettings(settings);

    const timezone = settings.timezone;

    const localDate = this.getLocalDate(
      date,
      timezone,
    );

    if (
      !settings.workingDays.includes(
        this.getWeekday(localDate),
      )
    ) {
      return false;
    }

    const workingStart =
      this.localTimeToDate(
        localDate,
        settings.workingStartTime,
        timezone,
      );

    const workingEnd =
      this.localTimeToDate(
        localDate,
        settings.workingEndTime,
        timezone,
      );

    return (
      date.getTime() >=
        workingStart.getTime() &&
      date.getTime() <
        workingEnd.getTime()
    );
  }

  getLocalDayStart(
  date: string,
  timezone: string,
): Date {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date)
  ) {
    throw new BadRequestException(
      'Date must be in YYYY-MM-DD format',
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
      'Invalid calendar date',
    );
  }

  return this.localTimeToDate(
    {
      year: parsed.getUTCFullYear(),
      month: parsed.getUTCMonth() + 1,
      day: parsed.getUTCDate(),
    },
    '00:00',
    timezone,
  );
}

  getIncidentDate(
    date: Date,
    timezone: string,
  ): string {
    const localDate = this.getLocalDate(
      date,
      timezone,
    );

    return [
      String(localDate.year),
      String(localDate.month).padStart(
        2,
        '0',
      ),
      String(localDate.day).padStart(
        2,
        '0',
      ),
    ].join('-');
  }

  getPayrollMonth(
    date: Date,
    timezone: string,
  ): string {
    return this.getIncidentDate(
      date,
      timezone,
    ).slice(0, 7);
  }

  isDeadlineReached(
    deadline: Date,
    now: Date = new Date(),
  ): boolean {
    return (
      now.getTime() >= deadline.getTime()
    );
  }
}