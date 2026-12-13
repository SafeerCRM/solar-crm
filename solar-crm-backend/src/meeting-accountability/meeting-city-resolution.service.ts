import {
  Injectable,
} from '@nestjs/common';

import {
  MeetingCityConfigurationService,
} from './meeting-city-configuration.service';

export interface MeetingCityResolutionInput {
  address?: string | null;
  gpsAddress?: string | null;
  leadCity?: string | null;
  leadAddress?: string | null;
  contactCity?: string | null;
  manualCity?: string | null;
}

export interface MeetingCityMatch {
  cityKey: string;
  matchedValue: string;
  source: string;
  matchType: string;
}

export interface MeetingCityResolutionResult {
  status:
    | 'RESOLVED'
    | 'AMBIGUOUS'
    | 'NOT_FOUND'
    | 'INVALID_MANUAL_CITY';

  cityKey: string | null;

  source: string | null;

  matches: MeetingCityMatch[];

  candidateCities: string[];

  remarks: string | null;
}

@Injectable()
export class MeetingCityResolutionService {
  constructor(
    private readonly cityConfigurationService:
      MeetingCityConfigurationService,
  ) {}

  private normalize(value: unknown): string {
    return this.cityConfigurationService
      .normalizeCity(value);
  }

  private containsPhrase(
    text: string,
    phrase: string,
  ): boolean {
    if (!text || !phrase) {
      return false;
    }

    return ` ${text} `.includes(
      ` ${phrase} `,
    );
  }

  async resolveCity(
    input: MeetingCityResolutionInput,
  ): Promise<MeetingCityResolutionResult> {
    const configuration =
      await this.cityConfigurationService
        .getConfiguration();

    const configuredCities = new Set<string>(
      configuration.cities.map(
        (city) => city.cityKey,
      ),
    );

    const lookup = new Map<
      string,
      Set<string>
    >();

    const addLookup = (
      value: string,
      cityKey: string,
    ) => {
      const normalized =
        this.normalize(value);

      if (!normalized || !cityKey) {
        return;
      }

      const existing =
        lookup.get(normalized) ||
        new Set<string>();

      existing.add(cityKey);

      lookup.set(normalized, existing);
    };

    for (const cityKey of configuredCities) {
      addLookup(cityKey, cityKey);
    }

    for (const alias of configuration.aliases) {
      if (!alias.isActive) {
        continue;
      }

      addLookup(
        alias.aliasKey,
        alias.cityKey,
      );
    }

    const manualCity =
      this.normalize(input.manualCity);

    if (manualCity) {
      const candidates = [
        ...(lookup.get(manualCity) || []),
      ];

      if (candidates.length !== 1) {
        return {
          status: 'INVALID_MANUAL_CITY',
          cityKey: null,
          source: 'MANUAL',
          matches: [],
          candidateCities: candidates,
          remarks:
            'Selected city is invalid or ambiguous',
        };
      }

      return {
        status: 'RESOLVED',
        cityKey: candidates[0],
        source: 'MANUAL',
        matches: [
          {
            cityKey: candidates[0],
            matchedValue: manualCity,
            source: 'MANUAL',
            matchType: 'EXACT',
          },
        ],
        candidateCities: candidates,
        remarks: null,
      };
    }

    const matches: MeetingCityMatch[] = [];

    const addMatch = (
      cityKey: string,
      matchedValue: string,
      source: string,
      matchType: string,
    ) => {
      const alreadyExists = matches.some(
        (match) =>
          match.cityKey === cityKey &&
          match.matchedValue === matchedValue &&
          match.source === source &&
          match.matchType === matchType,
      );

      if (!alreadyExists) {
        matches.push({
          cityKey,
          matchedValue,
          source,
          matchType,
        });
      }
    };

    // Structured city fields are matched exactly.
    const structuredSources = [
      {
        source: 'LEAD_CITY',
        value: input.leadCity,
      },
      {
        source: 'CONTACT_CITY',
        value: input.contactCity,
      },
    ];

    for (const item of structuredSources) {
      const value =
        this.normalize(item.value);

      if (!value) {
        continue;
      }

      const cities =
        lookup.get(value);

      if (!cities) {
        continue;
      }

      for (const cityKey of cities) {
        addMatch(
          cityKey,
          value,
          item.source,
          'EXACT',
        );
      }
    }

    // Free-text address fields use whole-phrase
    // matching rather than substring matching.
    const addressSources = [
      {
        source: 'MEETING_ADDRESS',
        value: input.address,
      },
      {
        source: 'GPS_ADDRESS',
        value: input.gpsAddress,
      },
      {
        source: 'LEAD_ADDRESS',
        value: input.leadAddress,
      },
    ];

    const lookupEntries = [...lookup.entries()]
      .sort(
        (a, b) =>
          b[0].length - a[0].length,
      );

    for (const item of addressSources) {
      const value =
        this.normalize(item.value);

      if (!value) {
        continue;
      }

      const matchedPhrases: Array<{
        phrase: string;
        cities: Set<string>;
      }> = [];

      for (const [
        phrase,
        cities,
      ] of lookupEntries) {
        if (
          !this.containsPhrase(
            value,
            phrase,
          )
        ) {
          continue;
        }

        // Avoid counting a shorter phrase
        // separately when it is already part
        // of a longer configured locality
        // mapped to the same city.
        const coveredByLongerPhrase =
          matchedPhrases.some(
            (existing) =>
              existing.phrase.length >
                phrase.length &&
              this.containsPhrase(
                existing.phrase,
                phrase,
              ) &&
              [...cities].every(
                (cityKey) =>
                  existing.cities.has(
                    cityKey,
                  ),
              ),
          );

        if (coveredByLongerPhrase) {
          continue;
        }

        matchedPhrases.push({
          phrase,
          cities,
        });

        for (const cityKey of cities) {
          addMatch(
            cityKey,
            phrase,
            item.source,
            value === phrase
              ? 'EXACT'
              : 'ADDRESS_PHRASE',
          );
        }
      }
    }

    const candidateCities = [
      ...new Set(
        matches.map(
          (match) => match.cityKey,
        ),
      ),
    ].sort();

    if (candidateCities.length === 0) {
      return {
        status: 'NOT_FOUND',
        cityKey: null,
        source: null,
        matches,
        candidateCities,
        remarks:
          'City could not be identified from available CRM data',
      };
    }

    if (candidateCities.length > 1) {
      return {
        status: 'AMBIGUOUS',
        cityKey: null,
        source: null,
        matches,
        candidateCities,
        remarks:
          'Multiple serving cities matched. Manual confirmation is required',
      };
    }

    const cityKey = candidateCities[0];

    const sourcePriority = [
      'LEAD_CITY',
      'CONTACT_CITY',
      'MEETING_ADDRESS',
      'GPS_ADDRESS',
      'LEAD_ADDRESS',
    ];

    const source =
      sourcePriority.find(
        (item) =>
          matches.some(
            (match) =>
              match.source === item &&
              match.cityKey === cityKey,
          ),
      ) || null;

    return {
      status: 'RESOLVED',
      cityKey,
      source,
      matches,
      candidateCities,
      remarks: null,
    };
  }
}