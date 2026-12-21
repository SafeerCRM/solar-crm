import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';

import { User } from '../users/user.entity';
import { StaffMember } from '../staff/staff-member.entity';

import {
  MeetingCityPriority,
} from './meeting-city-priority.entity';

import {
  MeetingCityAlias,
} from './meeting-city-alias.entity';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

@Injectable()
export class MeetingCityConfigurationService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository:
      Repository<User>,

    @InjectRepository(StaffMember)
    private readonly staffRepository:
      Repository<StaffMember>,

    @InjectRepository(MeetingCityPriority)
    private readonly priorityRepository:
      Repository<MeetingCityPriority>,

    @InjectRepository(MeetingCityAlias)
    private readonly aliasRepository:
      Repository<MeetingCityAlias>,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,
  ) {}

  normalizeCity(value: unknown): string {
    return String(value ?? '')
      .normalize('NFKC')
      .toUpperCase()
      .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private assertOwner(user: any): void {
    if (
      !Array.isArray(user?.roles) ||
      !user.roles.includes('OWNER')
    ) {
      throw new ForbiddenException(
        'Only Owner can modify city configuration',
      );
    }
  }

  private getActor(user: any) {
    const id = Number(
      user?.id ||
      user?.userId ||
      user?.sub,
    );

    return {
      updatedBy:
        Number.isSafeInteger(id) && id > 0
          ? id
          : null,

      updatedByName:
        String(
          user?.name ||
          user?.email ||
          '',
        ).slice(0, 255) || null,
    };
  }

  private validateCity(value: unknown): string {
    const cityKey = this.normalizeCity(value);

    if (!cityKey || cityKey.length > 150) {
      throw new BadRequestException(
        'Valid city is required',
      );
    }

    return cityKey;
  }

  async getManagers(tx?: EntityManager) {
    const users = await (tx ? tx.getRepository(User) : this.userRepository)
      .createQueryBuilder('u')
      .where('u."isHidden" = false')
      .andWhere(
        `:role = ANY(string_to_array(u.roles, ','))`,
        { role: 'MEETING_MANAGER' },
      )
      .orderBy('u.name', 'ASC')
      .getMany();

    const staff = await (tx ? tx.getRepository(StaffMember) : this.staffRepository)
      .createQueryBuilder('s')
      .where('s."isActive" = true')
      .andWhere('s."isHidden" = false')
      .andWhere('s."linkedUserId" IS NOT NULL')
      .getMany();

    const staffByUser = new Map<
      number,
      StaffMember[]
    >();

    for (const member of staff) {
      const userId = Number(member.linkedUserId);

      if (!userId) continue;

      const existing =
        staffByUser.get(userId) || [];

      existing.push(member);

      staffByUser.set(userId, existing);
    }

    const priorities =
      await (tx ? tx.getRepository(MeetingCityPriority) : this.priorityRepository).find({
        where: { isActive: true },
        order: {
          cityKey: 'ASC',
          priority: 'ASC',
        },
      });

    const aliases =
      await (tx ? tx.getRepository(MeetingCityAlias) : this.aliasRepository).find({
        where: { isActive: true },
      });

    const aliasMap = new Map(
      aliases.map((alias) => [
        alias.aliasKey,
        alias.cityKey,
      ]),
    );

    return users.map((user) => {
      const userId = Number(user.id);

      const servingCity =
        String(user.servingCity || '').trim();

      const rawCityKey =
        this.normalizeCity(servingCity);

      const cityKey =
        aliasMap.get(rawCityKey) ||
        rawCityKey;

      const mobileNumber =
        String(user.mobileNumber || '').trim();

      const linkedStaff =
        staffByUser.get(userId) || [];

      const managerPriorities =
        priorities
          .filter(
            (item) =>
              Number(item.managerUserId) ===
              userId,
          )
          .map((item) => ({
            cityKey: item.cityKey,
            priority: item.priority,
          }));

      const issues: string[] = [];

      if (!cityKey) {
        issues.push('SERVING_CITY_MISSING');
      }

      if (!/^[6-9]\d{9}$/.test(mobileNumber)) {
        issues.push('INVALID_MOBILE_NUMBER');
      }

      if (linkedStaff.length === 0) {
        issues.push('ACTIVE_STAFF_NOT_LINKED');
      }

      if (linkedStaff.length > 1) {
        issues.push(
          'MULTIPLE_ACTIVE_STAFF_RECORDS',
        );
      }

      return {
        userId,
        managerName: user.name,
        servingCity,
        cityKey,
        mobileNumber,

        staffId:
          linkedStaff.length === 1
            ? linkedStaff[0].id
            : null,

        staffRole:
          linkedStaff.length === 1
            ? linkedStaff[0].staffRole
            : null,

        activeStaffCount:
          linkedStaff.length,

        priorities: managerPriorities,

        isConfigured:
          managerPriorities.length > 0,

        isReady: issues.length === 0,

        issues,
      };
    });
  }

  async getConfiguration(tx?: EntityManager) {
    const managers = await this.getManagers(tx);

    const priorities =
      await (tx ? tx.getRepository(MeetingCityPriority) : this.priorityRepository).find({
        order: {
          cityKey: 'ASC',
          priority: 'ASC',
          id: 'ASC',
        },
      });

    const aliases =
      await (tx ? tx.getRepository(MeetingCityAlias) : this.aliasRepository).find({
        order: {
          cityKey: 'ASC',
          aliasName: 'ASC',
        },
      });

    const roundRobinRows: Array<{
      cityKey: string;
      roundRobinLimit: number;
      updatedByName: string | null;
      updatedAt: Date | null;
    }> = await (
      tx || this.priorityRepository.manager
    ).query(`
      SELECT
        city_key AS "cityKey",
        round_robin_limit AS "roundRobinLimit",
        updated_by_name AS "updatedByName",
        updated_at AS "updatedAt"
      FROM public.meeting_city_round_robin_config
    `);

    const roundRobinMap = new Map(
      roundRobinRows.map((row) => [
        row.cityKey,
        row,
      ]),
    );

    const readyManagerIds = new Set(
      managers
        .filter((manager) => manager.isReady && manager.staffId)
        .map((manager) => manager.userId),
    );

    const cityKeys = new Set<string>();

    for (const manager of managers) {
      if (manager.cityKey) {
        cityKeys.add(manager.cityKey);
      }
    }

    for (const priority of priorities) {
      cityKeys.add(priority.cityKey);
    }

    for (const alias of aliases) {
      cityKeys.add(alias.cityKey);
    }

    const cities = [...cityKeys]
      .sort()
      .map((cityKey) => {
        const cityPriorities =
          priorities.filter(
            (item) =>
              item.cityKey === cityKey &&
              item.isActive,
          );

        const cityManagers =
          managers.filter(
            (manager) =>
              manager.cityKey === cityKey ||
              cityPriorities.some(
                (item) =>
                  item.managerUserId ===
                  manager.userId,
              ),
          );

        return {
          cityKey,

          totalManagers:
            cityManagers.length,

          readyManagers:
            cityManagers.filter(
              (manager) => manager.isReady,
            ).length,

          configuredManagers:
            cityPriorities.length,

          roundRobin: (() => {
            const saved = roundRobinMap.get(cityKey);

            const roundRobinLimit =
              saved?.roundRobinLimit ?? 3;

            const eligiblePriorities = cityPriorities
              .filter((item) =>
                readyManagerIds.has(item.managerUserId),
              )
              .sort(
                (a, b) =>
                  a.priority - b.priority ||
                  a.id - b.id,
              );

            const rotationPool = eligiblePriorities.slice(
              0,
              roundRobinLimit,
            );

            const overflowPool = eligiblePriorities.slice(
              roundRobinLimit,
            );

            return {
              roundRobinLimit,

              eligibleManagerCount:
                eligiblePriorities.length,

              effectivePoolSize:
                rotationPool.length,

              overflowManagerCount:
                overflowPool.length,

              rotationManagerUserIds:
                rotationPool.map(
                  (item) => item.managerUserId,
                ),

              overflowManagerUserIds:
                overflowPool.map(
                  (item) => item.managerUserId,
                ),

              updatedByName:
                saved?.updatedByName ?? null,

              updatedAt:
                saved?.updatedAt ?? null,

              resetTimezone: 'Asia/Kolkata',

              resetTime: '00:00',
            };
          })(),

          priorities: cityPriorities,

          managers: cityManagers,

          aliases: aliases.filter(
            (alias) =>
              alias.cityKey === cityKey,
          ),
        };
      });

    return {
      summary: {
        totalManagers: managers.length,

        readyManagers:
          managers.filter(
            (manager) => manager.isReady,
          ).length,

        incompleteManagers:
          managers.filter(
            (manager) => !manager.isReady,
          ).length,

        configuredManagers:
          managers.filter(
            (manager) =>
              manager.isConfigured,
          ).length,

        totalCities: cities.length,
      },

      managers,
      cities,
      priorities,
      aliases,
    };
  }

  async saveCityPriority(
    body: Record<string, any>,
    user: any,
  ) {
    this.assertOwner(user);

    const cityKey =
      this.validateCity(body?.cityKey);

    if (
      !Array.isArray(body?.managerUserIds)
    ) {
      throw new BadRequestException(
        'managerUserIds must be an array',
      );
    }

    const managerUserIds: number[] =
      body.managerUserIds.map(
        (value: any) => {
          if (
            typeof value !== 'number' &&
            typeof value !== 'string'
          ) {
            throw new BadRequestException(
              'Invalid manager user ID',
            );
          }

          const id = Number(value);

          if (
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            id > 2147483647
          ) {
            throw new BadRequestException(
              'Invalid manager user ID',
            );
          }

          return id;
        },
      );

    if (
      new Set(managerUserIds).size !==
      managerUserIds.length
    ) {
      throw new BadRequestException(
        'Duplicate managers are not allowed',
      );
    }

    await this.settingsService.getSettings();

    const actor = this.getActor(user);

    await this.priorityRepository.manager.transaction(
      async (tx) => {
        // Serialize configuration updates.
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        const userRepo =
          tx.getRepository(User);

        const priorityRepo =
          tx.getRepository(
            MeetingCityPriority,
          );

        if (managerUserIds.length > 0) {
          const validUsers =
            await userRepo
              .createQueryBuilder('u')
              .where(
                'u.id IN (:...managerUserIds)',
                { managerUserIds },
              )
              .andWhere(
                'u."isHidden" = false',
              )
              .andWhere(
                `:role = ANY(string_to_array(u.roles, ','))`,
                { role: 'MEETING_MANAGER' },
              )
              .getMany();

          if (
            validUsers.length !==
            managerUserIds.length
          ) {
            throw new BadRequestException(
              'One or more selected users are not valid Meeting Managers',
            );
          }
        }

        const existing =
          await priorityRepo.find({
            where: { cityKey },
          });

        const existingByManager =
          new Map(
            existing.map((item) => [
              item.managerUserId,
              item,
            ]),
          );

        for (const item of existing) {
          if (
            !managerUserIds.includes(
              item.managerUserId,
            )
          ) {
            item.isActive = false;

            Object.assign(item, actor);

            await priorityRepo.save(item);
          }
        }

        for (
          let index = 0;
          index < managerUserIds.length;
          index++
        ) {
          const managerUserId =
            managerUserIds[index];

          const item =
            existingByManager.get(
              managerUserId,
            ) ||
            priorityRepo.create({
              cityKey,
              managerUserId,
            });

          item.priority = index + 1;
          item.isActive = true;

          Object.assign(item, actor);

          await priorityRepo.save(item);
        }
      },
    );

    return this.getConfiguration();
  }

  async saveCityRoundRobin(
    body: Record<string, any>,
    user: any,
  ) {
    this.assertOwner(user);

    const cityKey =
      this.validateCity(body?.cityKey);

    const rawLimit = body?.roundRobinLimit;

    if (
      typeof rawLimit !== 'number' &&
      typeof rawLimit !== 'string'
    ) {
      throw new BadRequestException(
        'Valid round-robin limit is required',
      );
    }

    if (
      typeof rawLimit === 'string' &&
      !/^\\d+$/.test(rawLimit.trim())
    ) {
      throw new BadRequestException(
        'Round-robin limit must be a positive integer',
      );
    }

    const roundRobinLimit = Number(rawLimit);

    if (
      !Number.isSafeInteger(roundRobinLimit) ||
      roundRobinLimit < 1 ||
      roundRobinLimit > 2147483647
    ) {
      throw new BadRequestException(
        'Round-robin limit must be a positive integer',
      );
    }

    await this.settingsService.getSettings();

    const actor = this.getActor(user);

    await this.priorityRepository.manager.transaction(
      async (tx) => {
        // Serialize with city priority changes and assignments.
        await tx
          .getRepository(MeetingAccountabilitySettings)
          .findOneOrFail({
            where: { id: 1 },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        const configuredCount = await tx
          .getRepository(MeetingCityPriority)
          .count({
            where: {
              cityKey,
              isActive: true,
            },
          });

        if (configuredCount === 0) {
          throw new BadRequestException(
            'Configure Meeting Manager priorities for this city first',
          );
        }

        if (roundRobinLimit > configuredCount) {
          throw new BadRequestException(
            `Round-robin limit cannot exceed the ${configuredCount} configured managers`,
          );
        }

        await tx.query(
          `
            INSERT INTO public.meeting_city_round_robin_config (
              city_key,
              round_robin_limit,
              updated_by,
              updated_by_name
            )
            VALUES ($1, $2, $3, $4)

            ON CONFLICT (city_key)
            DO UPDATE SET
              round_robin_limit =
                EXCLUDED.round_robin_limit,

              updated_by =
                EXCLUDED.updated_by,

              updated_by_name =
                EXCLUDED.updated_by_name,

              updated_at = now()
          `,
          [
            cityKey,
            roundRobinLimit,
            actor.updatedBy,
            actor.updatedByName,
          ],
        );
      },
    );

    return this.getConfiguration();
  }

  async saveCityAlias(
    body: Record<string, any>,
    user: any,
  ) {
    this.assertOwner(user);

    const cityKey =
      this.validateCity(body?.cityKey);

    const aliasName =
      String(body?.aliasName ?? '').trim();

    const aliasKey =
      this.normalizeCity(aliasName);

    if (
      !aliasName ||
      !aliasKey ||
      aliasName.length > 255 ||
      aliasKey.length > 255
    ) {
      throw new BadRequestException(
        'Valid city alias is required',
      );
    }

    if (aliasKey === cityKey) {
      throw new BadRequestException(
        'Alias and city cannot be identical',
      );
    }

    if (
      body.isActive !== undefined &&
      typeof body.isActive !== 'boolean'
    ) {
      throw new BadRequestException(
        'isActive must be boolean',
      );
    }

    await this.settingsService.getSettings();

    const actor = this.getActor(user);

    await this.aliasRepository.manager.transaction(
      async (tx) => {
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        const repo =
          tx.getRepository(MeetingCityAlias);

        const existing =
          await repo.findOne({
            where: { aliasKey },
          });

        if (
          existing &&
          existing.cityKey !== cityKey
        ) {
          throw new BadRequestException(
            `Alias is already mapped to ${existing.cityKey}`,
          );
        }

        const item =
          existing ||
          repo.create({
            aliasKey,
          });

        item.cityKey = cityKey;
        item.aliasName = aliasName;

        item.isActive =
          body.isActive === undefined
            ? true
            : body.isActive;

        Object.assign(item, actor);

        await repo.save(item);
      },
    );

    return this.getConfiguration();
  }

  async disableCityAlias(
    id: number,
    user: any,
  ) {
    this.assertOwner(user);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0
    ) {
      throw new BadRequestException(
        'Invalid alias ID',
      );
    }

    await this.settingsService.getSettings();

    await this.aliasRepository.manager.transaction(
      async (tx) => {
        await tx
          .getRepository(
            MeetingAccountabilitySettings,
          )
          .findOneOrFail({
            where: { id: 1 },
            lock: {
              mode: 'pessimistic_write',
            },
          });

        const repo =
          tx.getRepository(MeetingCityAlias);

        const alias = await repo.findOne({
          where: { id },
        });

        if (!alias) {
          throw new BadRequestException(
            'City alias not found',
          );
        }

        alias.isActive = false;

        Object.assign(
          alias,
          this.getActor(user),
        );

        await repo.save(alias);
      },
    );

    return this.getConfiguration();
  }

  async getReadiness() {
    const configuration =
      await this.getConfiguration();

    const managerMap = new Map(
      configuration.managers.map(
        (manager) => [
          manager.userId,
          manager,
        ],
      ),
    );

    const activePriorities =
      configuration.priorities.filter(
        (item) => item.isActive,
      );

    const blockingIssues: Array<{
      cityKey: string;
      managerUserId: number;
      managerName: string | null;
      issues: string[];
    }> = [];

    for (const priority of activePriorities) {
      const manager =
        managerMap.get(
          priority.managerUserId,
        );

      if (!manager || !manager.isReady) {
        blockingIssues.push({
          cityKey: priority.cityKey,

          managerUserId:
            priority.managerUserId,

          managerName:
            manager?.managerName || null,

          issues:
            manager?.issues ||
            ['INVALID_MEETING_MANAGER'],
        });
      }
    }

    return {
      isReady:
        activePriorities.length > 0 &&
        blockingIssues.length === 0,

      hasConfiguredPriority:
        activePriorities.length > 0,

      totalConfiguredAssignments:
        activePriorities.length,

      blockingIssues,

      unconfiguredManagers:
        configuration.managers.filter(
          (manager) =>
            !manager.isConfigured,
        ),

      summary: configuration.summary,
    };
  }
}