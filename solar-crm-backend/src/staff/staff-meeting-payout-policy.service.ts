import {
  Injectable,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  Repository,
  LessThanOrEqual,
} from 'typeorm';

import {
  StaffMeetingPayoutPolicy,
  MeetingPayoutCategory,
  MeetingPayoutProjectMilestone,
  MeetingPayoutSalaryMode,
  MeetingPayoutMonthBasis,
} from './staff-meeting-payout-policy.entity';

@Injectable()
export class StaffMeetingPayoutPolicyService {
  constructor(
    @InjectRepository(StaffMeetingPayoutPolicy)
    private readonly repository:
      Repository<StaffMeetingPayoutPolicy>,
  ) {}

  private getCurrentMonth(): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(new Date());

    const year = parts.find(
      (part) => part.type === 'year',
    )?.value;

    const month = parts.find(
      (part) => part.type === 'month',
    )?.value;

    return `${year}-${month}-01`;
  }

  private normalizeMonth(value: unknown): string {
    const input = String(value || '').trim();

    const normalized =
      /^\d{4}-\d{2}$/.test(input)
        ? `${input}-01`
        : input;

    if (
      !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(
        normalized,
      )
    ) {
      throw new BadRequestException(
        'Select a valid effective month',
      );
    }

    return normalized;
  }

  private numberValue(
    value: unknown,
    label: string,
    maximum: number,
    integer = false,
    decimals = 2,
  ): number {
    if (
      value === null ||
      value === undefined ||
      typeof value === 'boolean' ||
      !['string', 'number'].includes(typeof value) ||
      String(value).trim() === ''
    ) {
      throw new BadRequestException(
        `${label} is required`,
      );
    }

    const result = Number(value);

    if (
      !Number.isFinite(result) ||
      result < 0 ||
      result > maximum ||
      (integer && !Number.isInteger(result))
    ) {
      throw new BadRequestException(
        `Invalid ${label}`,
      );
    }

    return integer
      ? result
      : Number(result.toFixed(decimals));
  }

  private enumValue<T extends string>(
    value: unknown,
    allowed: T[],
    label: string,
  ): T {
    const normalized = String(
      value || '',
    ).trim().toUpperCase() as T;

    if (!allowed.includes(normalized)) {
      throw new BadRequestException(
        `Invalid ${label}`,
      );
    }

    return normalized;
  }

  private normalizeCategories(
    input: unknown,
  ): MeetingPayoutCategory[] {
    if (!Array.isArray(input) || input.length > 100) {
      throw new BadRequestException(
        'Invalid payout categories',
      );
    }

    const ids = new Set<string>();
    const names = new Set<string>();

    const categories = input.map(
      (item, index): MeetingPayoutCategory => {
        if (!item || typeof item !== 'object') {
          throw new BadRequestException(
            'Invalid category',
          );
        }

        const id = String(
          item.id || `CATEGORY_${index + 1}`,
        ).trim();

        const name = String(
          item.name || '',
        ).trim();

        if (
          !name ||
          name.length > 100 ||
          !id ||
          id.length > 100
        ) {
          throw new BadRequestException(
            'Invalid category name or identifier',
          );
        }

        if (
          ids.has(id) ||
          names.has(name.toLowerCase())
        ) {
          throw new BadRequestException(
            'Duplicate payout category',
          );
        }

        ids.add(id);
        names.add(name.toLowerCase());

        const minimumProjects = this.numberValue(
          item.minimumProjects,
          `${name}: minimum projects`,
          1000000,
          true,
        );

        const maximumProjects =
          item.maximumProjects === null ||
          item.maximumProjects === undefined ||
          item.maximumProjects === ''
            ? null
            : this.numberValue(
                item.maximumProjects,
                `${name}: maximum projects`,
                1000000,
                true,
              );

        if (
          maximumProjects !== null &&
          maximumProjects < minimumProjects
        ) {
          throw new BadRequestException(
            `${name}: maximum projects cannot be less than minimum projects`,
          );
        }

        if (typeof item.isEnabled !== 'boolean') {
          throw new BadRequestException(
            `${name}: invalid enabled status`,
          );
        }

        return {
          id,
          name,
          minimumProjects,
          maximumProjects,

          amountPerMeeting: this.numberValue(
            item.amountPerMeeting,
            `${name}: amount per meeting`,
            10000000,
          ),

          amountPerProject: this.numberValue(
            item.amountPerProject ?? 0,
            `${name}: amount per project`,
            10000000,
          ),

          maximumPayableMeetings:
            item.maximumPayableMeetings === null ||
            item.maximumPayableMeetings === undefined ||
            item.maximumPayableMeetings === ''
              ? null
              : this.numberValue(
                  item.maximumPayableMeetings,
                  `${name}: maximum payable meetings`,
                  1000000,
                  true,
                ),

          isEnabled: item.isEnabled,
        };
      },
    );

    const enabled = categories
      .filter((item) => item.isEnabled)
      .sort(
        (a, b) =>
          a.minimumProjects - b.minimumProjects,
      );

    for (let index = 1; index < enabled.length; index++) {
      const previous = enabled[index - 1];
      const current = enabled[index];

      if (
        previous.maximumProjects === null ||
        current.minimumProjects <=
          previous.maximumProjects
      ) {
        throw new BadRequestException(
          `Overlapping project ranges: ${previous.name} and ${current.name}`,
        );
      }
    }

    return categories.sort(
      (a, b) =>
        a.minimumProjects - b.minimumProjects,
    );
  }

  async getEffectivePolicy(
    month: string,
  ): Promise<StaffMeetingPayoutPolicy | null> {
    const effectiveMonth =
      this.normalizeMonth(month);

    return this.repository.findOne({
      where: {
        effectiveMonth:
          LessThanOrEqual(effectiveMonth),
      },
      order: {
        effectiveMonth: 'DESC',
        id: 'DESC',
      },
    });
  }

  async getPolicyOverview() {
    const currentMonth = this.getCurrentMonth();

    const history = await this.repository.find({
      order: {
        effectiveMonth: 'DESC',
        id: 'DESC',
      },
    });

    const currentPolicy =
      await this.getEffectivePolicy(currentMonth);

    return {
      currentMonth,
      currentPolicy,
      scheduledPolicies: history.filter(
        (item) =>
          item.effectiveMonth > currentMonth,
      ),
      history,
    };
  }

  async savePolicy(body: any, user: any) {
    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    if (!roles.includes('OWNER')) {
      throw new ForbiddenException(
        'Only Owner can configure meeting payouts',
      );
    }

    const effectiveMonth = this.normalizeMonth(
      body?.effectiveMonth,
    );

    if (effectiveMonth <= this.getCurrentMonth()) {
      throw new BadRequestException(
        'Payout policy changes must start from a future month',
      );
    }

    if (typeof body?.isEnabled !== 'boolean') {
      throw new BadRequestException(
        'Invalid policy enabled status',
      );
    }

    const minimumQualifyingProjects =
      this.numberValue(
        body.minimumQualifyingProjects,
        'minimum qualifying projects',
        1000000,
        true,
      );

    const projectMilestone = this.enumValue(
      body.projectMilestone,
      Object.values(MeetingPayoutProjectMilestone),
      'project milestone',
    );

    const minimumPaymentPercentage =
      this.numberValue(
        body.minimumPaymentPercentage,
        'payment percentage',
        100,
        false,
        4,
      );

    if (
      projectMilestone ===
        MeetingPayoutProjectMilestone.PAYMENT_THRESHOLD &&
      minimumPaymentPercentage <= 0
    ) {
      throw new BadRequestException(
        'Payment threshold must be greater than zero',
      );
    }

    const salaryMode =
      MeetingPayoutSalaryMode.PAYOUT_ONLY;

    if (
      body.salaryMode !== undefined &&
      body.salaryMode !== salaryMode
    ) {
      throw new BadRequestException(
        'Meeting Managers are eligible for meeting and project payout only. Basic salary is not applicable under this policy.',
      );
    }

    const meetingMonthBasis = this.enumValue(
      body.meetingMonthBasis,
      Object.values(MeetingPayoutMonthBasis),
      'meeting month basis',
    );

    if (!Array.isArray(body.eligibleVerificationStatuses)) {
      throw new BadRequestException(
        'Select eligible verification statuses',
      );
    }

    const eligibleVerificationStatuses =
      Array.from(
        new Set<string>(
          body.eligibleVerificationStatuses.map(
            (status: unknown) =>
              this.enumValue(
                status,
                ['INTERESTED', 'NOT_INTERESTED', 'FAKE'],
                'verification status',
              ),
          ),
        ),
      );

    const categories = this.normalizeCategories(
      body.categories,
    );

    if (body.isEnabled) {
      if (!eligibleVerificationStatuses.length) {
        throw new BadRequestException(
          'Select at least one eligible verification status',
        );
      }

      const enabled = categories.filter(
        (item) => item.isEnabled,
      );

      if (!enabled.length) {
        throw new BadRequestException(
          'Configure at least one enabled category',
        );
      }

      // Every eligible project count must match
      // exactly one enabled category.

      let nextRequired = minimumQualifyingProjects;
      let unlimited = false;

      for (const category of enabled) {
        if (
          category.maximumProjects !== null &&
          category.maximumProjects < nextRequired
        ) {
          continue;
        }

        if (
          category.minimumProjects > nextRequired
        ) {
          throw new BadRequestException(
            `Missing category for ${nextRequired} qualifying projects`,
          );
        }

        if (category.maximumProjects === null) {
          unlimited = true;
          break;
        }

        nextRequired =
          category.maximumProjects + 1;
      }

      if (!unlimited) {
        throw new BadRequestException(
          'The highest enabled category must have an unlimited maximum project count',
        );
      }
    }

    const createdBy = Number(
      user?.id ?? user?.sub,
    );

    if (
      !Number.isSafeInteger(createdBy) ||
      createdBy <= 0
    ) {
      throw new ForbiddenException(
        'Invalid policy creator',
      );
    }

    const createdByName = String(
      user?.name || user?.email || '',
    ).slice(0, 255);

    return this.repository.manager.transaction(
      async (manager) => {
        await manager.query(
          'SELECT pg_advisory_xact_lock($1::integer)',
          [73126],
        );

        if (
          effectiveMonth <= this.getCurrentMonth()
        ) {
          throw new BadRequestException(
            'Effective month must be in the future',
          );
        }

        const repository = manager.getRepository(
          StaffMeetingPayoutPolicy,
        );

        const existing = await repository.findOne({
          where: { effectiveMonth },
        });

        if (
          existing &&
          Number(body?.replacePolicyId || 0) !== existing.id
        ) {
          throw new ConflictException(
            'A policy already exists for this month. Open the scheduled policy to edit it.',
          );
        }

        if (!existing && body?.replacePolicyId) {
          throw new ConflictException(
            'Scheduled policy no longer matches the selected month',
          );
        }

        return repository.save(
          repository.create({
            ...(existing || {}),
            isEnabled: body.isEnabled,
            effectiveMonth,
            minimumQualifyingProjects,
            projectMilestone,
            minimumPaymentPercentage,
            eligibleVerificationStatuses,
            salaryMode,
            meetingMonthBasis,
            categories,
            createdBy,
            createdByName,
            remarks:
              String(body.remarks || '').trim() ||
              null,
          }),
        );
      },
    );
  }
}
