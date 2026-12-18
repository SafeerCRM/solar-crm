import {
  Injectable,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';

import { DataSource, EntityManager } from 'typeorm';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

import {
  MeetingAccountabilitySettingsService,
} from './meeting-accountability-settings.service';

@Injectable()
export class MeetingGeographyService {
  constructor(
    private readonly dataSource: DataSource,

    private readonly cityConfigurationService:
      MeetingCityConfigurationService,

    private readonly settingsService:
      MeetingAccountabilitySettingsService,
  ) {}

  private parseId(
    value: unknown,
    label: string,
    optional = false,
  ): number | null {
    if (
      value === null ||
      value === undefined ||
      value === ''
    ) {
      if (optional) return null;

      throw new BadRequestException(
        `${label} is required`,
      );
    }

    if (
      typeof value !== 'number' &&
      typeof value !== 'string'
    ) {
      throw new BadRequestException(
        `Invalid ${label}`,
      );
    }

    const id = Number(value);

    if (
      !Number.isSafeInteger(id) ||
      id <= 0 ||
      id > 2147483647
    ) {
      throw new BadRequestException(
        `Invalid ${label}`,
      );
    }

    return id;
  }

  async isGeographyRequired(tx?: EntityManager): Promise<boolean> {
    const settings =
      tx
        ? await tx
            .getRepository(MeetingAccountabilitySettings)
            .findOne({
              where: { id: 1 },
              lock: { mode: 'pessimistic_read' },
            })
        : await this.settingsService.getSettings();

    return (
      settings?.isEnabled === true &&
      settings.autoAssignmentEnabled === true &&
      settings.whatsappResponseEnabled === true
    );
  }

  private async validateLocation(
    serviceLocationId: number,
    placeId: number | null,
    tx?: EntityManager,
    requireActive = true,
  ) {
    const locations = await (tx ?? this.dataSource.manager).query(
      `
      SELECT
        sl.id,
        sl.tehsil_code AS "tehsilCode",
        t.name AS "tehsilName",
        d.name AS "districtName",
        s.name AS "stateName"
      FROM public.crm_service_location sl
      JOIN public.crm_location_tehsil t
        ON t.code = sl.tehsil_code
      JOIN public.crm_location_district d
        ON d.code = t.district_code
      JOIN public.crm_location_state s
        ON s.code = d.state_code
      WHERE sl.id = $1
        AND ($2::boolean = false OR sl.is_active = true)
      ${tx ? 'FOR SHARE OF sl' : ''}
      `,
      [serviceLocationId, requireActive],
    );

    const location = locations[0];

    if (!location) {
      throw new BadRequestException(
        'Selected service location is invalid or inactive',
      );
    }

    let place: any = null;

    if (placeId !== null) {
      const places = await (tx ?? this.dataSource.manager).query(
        `
        SELECT id, name, place_type AS "placeType"
        FROM public.crm_location_place
        WHERE id = $1
          AND tehsil_code = $2
          AND ($3::boolean = false OR is_active = true)
        ${tx ? 'FOR SHARE' : ''}
        `,
        [placeId, location.tehsilCode, requireActive],
      );

      place = places[0];

      if (!place) {
        throw new BadRequestException(
          'Selected city or town does not belong to this service location',
        );
      }
    }

    return { location, place };
  }

  async getMappings() {
    const mappings = await this.dataSource.query(
      `
      SELECT
        m.id,
        m.service_location_id AS "serviceLocationId",
        m.place_id AS "placeId",
        m.city_key AS "cityKey",
        m.is_active AS "isActive",
        sl.is_active AS "serviceLocationActive",
        p.is_active AS "placeActive",
        p.tehsil_code AS "placeTehsilCode",
        p.name AS "placeName",
        t.code AS "tehsilCode",
        t.name AS "tehsilName",
        d.code AS "districtCode",
        d.name AS "districtName",
        s.code AS "stateCode",
        s.name AS "stateName",
        m.updated_by_name AS "updatedByName",
        m.updated_at AS "updatedAt"
      FROM public.meeting_service_location_mapping m
      JOIN public.crm_service_location sl
        ON sl.id = m.service_location_id
      JOIN public.crm_location_tehsil t
        ON t.code = sl.tehsil_code
      JOIN public.crm_location_district d
        ON d.code = t.district_code
      JOIN public.crm_location_state s
        ON s.code = d.state_code
      LEFT JOIN public.crm_location_place p
        ON p.id = m.place_id
      ORDER BY
        s.name,
        d.name,
        t.name,
        p.name NULLS FIRST,
        m.id
      `,
    );

    const configuration =
      await this.cityConfigurationService
        .getConfiguration();

    const readyManagers = new Set(
      configuration.managers
        .filter((manager) => manager.isReady)
        .map((manager) => Number(manager.userId)),
    );

    return mappings.map((mapping: any) => {
      const eligibleManagerCount =
        configuration.priorities.filter(
          (priority) =>
            priority.isActive &&
            priority.cityKey === mapping.cityKey &&
            readyManagers.has(
              Number(priority.managerUserId),
            ),
        ).length;

      return {
        ...mapping,
        eligibleManagerCount,
        isReady:
          mapping.isActive === true &&
          mapping.serviceLocationActive === true &&
          (
            mapping.placeId === null ||
            (
              mapping.placeActive === true &&
              Number(mapping.placeTehsilCode) ===
                Number(mapping.tehsilCode)
            )
          ) &&
          eligibleManagerCount > 0,
      };
    });
  }

  async getSchedulingLocations() {
    const required =
      await this.isGeographyRequired();

    const mappings = await this.getMappings();

    return {
      required,
      locations: mappings
        .filter((mapping: any) => mapping.isReady)
        .map((mapping: any) => ({
          serviceLocationId:
            mapping.serviceLocationId,
          placeId: mapping.placeId,
          placeName: mapping.placeName,
          tehsilName: mapping.tehsilName,
          districtName: mapping.districtName,
          stateName: mapping.stateName,
          eligibleManagerCount:
            mapping.eligibleManagerCount,
        })),
    };
  }

  async saveMapping(body: any, user: any) {
    if (
      !Array.isArray(user?.roles) ||
      !user.roles.includes('OWNER')
    ) {
      throw new ForbiddenException(
        'Only Owner can modify geographical mappings',
      );
    }

    const serviceLocationId = this.parseId(
      body?.serviceLocationId,
      'Service location',
    )!;

    const placeId = this.parseId(
      body?.placeId,
      'City or town',
      true,
    );

    const cityKey =
      this.cityConfigurationService.normalizeCity(
        body?.cityKey,
      );

    if (!cityKey || cityKey.length > 150) {
      throw new BadRequestException(
        'Valid assignment city is required',
      );
    }

    if (
      body?.isActive !== undefined &&
      typeof body.isActive !== 'boolean'
    ) {
      throw new BadRequestException(
        'Invalid active status',
      );
    }

    const isActive = body?.isActive !== false;

    await this.settingsService.getSettings();

    return this.dataSource.transaction(async (tx) => {

      await tx
        .getRepository(MeetingAccountabilitySettings)
        .findOneOrFail({
          where: { id: 1 },
          lock: { mode: 'pessimistic_write' },
        });


    await this.validateLocation(
      serviceLocationId,
      placeId,
      tx,
      isActive,
    );

    if (isActive) {

      const configuration =
        await this.cityConfigurationService
          .getConfiguration(tx);

      const hasPriority =
        configuration.priorities.some(
          (priority) =>
            priority.cityKey === cityKey &&
            priority.isActive,
        );

      if (!hasPriority) {
        throw new BadRequestException(
          'Configure Meeting Manager priority for this city first',
        );
      }
    }

    const actorId = Number(
      user?.id || user?.userId || user?.sub,
    );

    const updatedBy =
      Number.isSafeInteger(actorId) && actorId > 0
        ? actorId
        : null;

    const updatedByName = String(
      user?.name || user?.email || '',
    ).slice(0, 255) || null;

    const conflictTarget =
      placeId === null
        ? '(service_location_id) WHERE place_id IS NULL'
        : '(service_location_id, place_id) WHERE place_id IS NOT NULL';

    const rows = await tx.query(
      `
      INSERT INTO public.meeting_service_location_mapping (
        service_location_id,
        place_id,
        city_key,
        is_active,
        updated_by,
        updated_by_name
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT ${conflictTarget}
      DO UPDATE SET
        city_key = EXCLUDED.city_key,
        is_active = EXCLUDED.is_active,
        updated_by = EXCLUDED.updated_by,
        updated_by_name = EXCLUDED.updated_by_name,
        updated_at = now()
      RETURNING
        id,
        service_location_id AS "serviceLocationId",
        place_id AS "placeId",
        city_key AS "cityKey",
        is_active AS "isActive"
      `,
      [
        serviceLocationId,
        placeId,
        cityKey,
        isActive,
        updatedBy,
        updatedByName,
      ],
    );

    return rows[0];
    });
  }

  async resolveMeetingLocation(
    input: {
      locationServiceId?: unknown;
      locationPlaceId?: unknown;
    },
    options: {
      required?: boolean;
      preferredManagerUserId?: number;
      tx?: EntityManager;
    } = {},
  ) {
    const required =
      options.required ??
      await this.isGeographyRequired(options.tx);

    const serviceLocationId = this.parseId(
      input?.locationServiceId,
      'Service location',
      !required,
    );

    const placeId = this.parseId(
      input?.locationPlaceId,
      'City or town',
      true,
    );

    if (serviceLocationId === null) {
      if (placeId !== null) {
        throw new BadRequestException(
          'Select a service location first',
        );
      }

      return null;
    }

    await this.validateLocation(
      serviceLocationId,
      placeId,
      options.tx,
    );

    const rows = await (options.tx ?? this.dataSource.manager).query(
      `
      SELECT
        id,
        city_key AS "cityKey"
      FROM public.meeting_service_location_mapping
      WHERE service_location_id = $1
        AND place_id IS NOT DISTINCT FROM $2::integer
        AND is_active = true
      ${options.tx ? 'FOR SHARE' : ''}
      `,
      [serviceLocationId, placeId],
    );

    const mapping = rows[0];

    if (!mapping) {
      throw new BadRequestException(
        'No active meeting assignment mapping exists for this location',
      );
    }

    const configuration =
      await this.cityConfigurationService
        .getConfiguration(options.tx);

    const readyManagers = new Set(
      configuration.managers
        .filter((manager) => manager.isReady)
        .map((manager) => Number(manager.userId)),
    );

    const eligiblePriorities =
      configuration.priorities
        .filter(
          (priority) =>
            priority.isActive &&
            priority.cityKey === mapping.cityKey &&
            readyManagers.has(
              Number(priority.managerUserId),
            ),
        )
        .sort(
          (a, b) => a.priority - b.priority,
        );

    if (!eligiblePriorities.length) {
      throw new BadRequestException(
        'No eligible Meeting Manager is configured for this location. Please contact management.',
      );
    }

    const preferredManagerUserId =
      options.preferredManagerUserId;

    if (
      preferredManagerUserId !== undefined &&
      !eligiblePriorities.some(
        (priority) =>
          Number(priority.managerUserId) ===
          preferredManagerUserId,
      )
    ) {
      throw new BadRequestException(
        'Selected Meeting Manager is not eligible for this location',
      );
    }

    return {
      locationServiceId: serviceLocationId,
      locationPlaceId: placeId,
      locationCityKey: mapping.cityKey,
      eligibleManagerUserIds:
        eligiblePriorities.map(
          (priority) =>
            Number(priority.managerUserId),
        ),
    };
  }
}
