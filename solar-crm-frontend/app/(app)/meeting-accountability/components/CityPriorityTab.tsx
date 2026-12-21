'use client';

import { useEffect, useState } from 'react';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type Manager = {
  userId: number;
  managerName: string;
  servingCity: string;
  cityKey: string;
  mobileNumber: string;
  staffId: number | null;
  staffRole: string | null;
  activeStaffCount: number;
  priorities: {
    cityKey: string;
    priority: number;
  }[];
  isConfigured: boolean;
  isReady: boolean;
  issues: string[];
};

type Priority = {
  id: number;
  cityKey: string;
  managerUserId: number;
  priority: number;
  isActive: boolean;
};

type CityAlias = {
  id: number;
  cityKey: string;
  aliasName: string;
  aliasKey: string;
  isActive: boolean;
};

type RoundRobinConfiguration = {
  roundRobinLimit: number;
  eligibleManagerCount: number;
  effectivePoolSize: number;
  overflowManagerCount: number;
  rotationManagerUserIds: number[];
  overflowManagerUserIds: number[];
  updatedByName: string | null;
  updatedAt: string | null;
  resetTimezone: string;
  resetTime: string;
};

type City = {
  roundRobin?: RoundRobinConfiguration;
  cityKey: string;
  totalManagers: number;
  readyManagers: number;
  configuredManagers: number;
  priorities: Priority[];
  managers: Manager[];
  aliases: CityAlias[];
};

type Summary = {
  totalManagers: number;
  readyManagers: number;
  incompleteManagers: number;
  configuredManagers: number;
  totalCities: number;
};

type Configuration = {
  summary: Summary;
  managers: Manager[];
  cities: City[];
  priorities: Priority[];
  aliases: CityAlias[];
};

type Readiness = {
  isReady: boolean;
  hasConfiguredPriority: boolean;
  totalConfiguredAssignments: number;
  blockingIssues: {
    cityKey: string;
    managerUserId: number;
    managerName: string | null;
    issues: string[];
  }[];
  unconfiguredManagers: Manager[];
  summary: Summary;
};

type View =
  | 'PRIORITY'
  | 'MANAGERS'
  | 'ALIASES'
  | 'READINESS';

const ISSUE_LABELS: Record<string, string> = {
  SERVING_CITY_MISSING:
    'Serving city missing',

  INVALID_MOBILE_NUMBER:
    'Missing or invalid mobile number',

  ACTIVE_STAFF_NOT_LINKED:
    'Active staff record not linked',

  MULTIPLE_ACTIVE_STAFF_RECORDS:
    'Multiple active staff records',

  INVALID_MEETING_MANAGER:
    'Invalid or unavailable Meeting Manager',
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40';

function normalizeCity(value: string) {
  return value
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getCityQueue(
  configuration: Configuration,
  cityKey: string,
): number[] {
  return configuration.priorities
    .filter(
      (item) =>
        item.cityKey === cityKey &&
        item.isActive,
    )
    .sort(
      (a, b) => a.priority - b.priority,
    )
    .map((item) => item.managerUserId);
}

function Status({
  ready,
}: {
  ready: boolean;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        ready
          ? 'bg-green-100 text-green-700'
          : 'bg-amber-100 text-amber-800'
      }`}
    >
      {ready ? 'Ready' : 'Incomplete'}
    </span>
  );
}

function Issues({
  issues,
}: {
  issues: string[];
}) {
  if (!issues.length) return null;

  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {issues.map((issue) => (
        <span
          key={issue}
          className="rounded-lg bg-amber-50 px-2 py-1 text-xs text-amber-800"
        >
          {ISSUE_LABELS[issue] || issue}
        </span>
      ))}
    </div>
  );
}

function ManagerDetails({
  manager,
}: {
  manager: Manager;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-slate-900">
          {manager.managerName}
        </span>

        <Status ready={manager.isReady} />
      </div>

      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>User ID: {manager.userId}</span>

        <span>
          City: {manager.servingCity || 'Missing'}
        </span>

        <span>
          Mobile: {manager.mobileNumber || 'Missing'}
        </span>

        <span>
          Staff ID: {manager.staffId ?? 'Not linked'}
        </span>

        <span>
          Staff Role: {manager.staffRole || '—'}
        </span>
      </div>

      {manager.staffRole &&
        manager.staffRole !== 'MEETING_MANAGER' && (
          <p className="mt-2 text-xs text-amber-700">
            Linked staff role differs from
            MEETING_MANAGER. Review the staff profile.
          </p>
        )}

      <Issues issues={manager.issues} />
    </div>
  );
}

export default function CityPriorityTab({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [configuration, setConfiguration] =
    useState<Configuration | null>(null);

  const [readiness, setReadiness] =
    useState<Readiness | null>(null);

  const [view, setView] =
    useState<View>('PRIORITY');

  const [selectedCity, setSelectedCity] =
    useState('');

  const [queue, setQueue] =
    useState<number[]>([]);

  const [newCity, setNewCity] =
    useState('');

  const [aliasName, setAliasName] =
    useState('');

  const [aliasCity, setAliasCity] =
    useState('');

  const [managerSearch, setManagerSearch] =
    useState('');

  const [managerCityFilter, setManagerCityFilter] =
    useState('ALL');

  const [readinessFilter, setReadinessFilter] =
    useState('ALL');

  const [configuredFilter, setConfiguredFilter] =
    useState('ALL');

  const [loading, setLoading] =
    useState(true);

  const [saving, setSaving] =
    useState(false);

  const [error, setError] =
    useState('');

  const [success, setSuccess] =
    useState('');

  const [readinessError, setReadinessError] =
    useState('');

  const [roundRobinDraft, setRoundRobinDraft] =
    useState<string | null>(null);

  const [roundRobinSearch, setRoundRobinSearch] =
    useState('');

  const savedRoundRobin = configuration?.cities.find(
    (city) => city.cityKey === selectedCity,
  )?.roundRobin;

  const savedRoundRobinLimit =
    savedRoundRobin?.roundRobinLimit ?? 3;

  const roundRobinLimit = Number(
    roundRobinDraft ?? savedRoundRobinLimit,
  );

  const hasRoundRobinChanges =
    roundRobinDraft !== null &&
    roundRobinLimit !== savedRoundRobinLimit;

  const savedQueue = configuration
    ? getCityQueue(configuration, selectedCity)
    : [];

  const hasChanges =
    JSON.stringify(queue) !==
    JSON.stringify(savedQueue);

  const refreshReadiness = async () => {
    setReadinessError('');

    try {
      const response =
        await accountabilityApi.get<Readiness>(
          '/readiness',
        );

      setReadiness(response.data);
    } catch (err) {
      setReadiness(null);

      setReadinessError(
        getAccountabilityError(err),
      );
    }
  };

  const applyConfiguration = (
    data: Configuration,
    preferredCity?: string,
  ) => {
    const city =
      preferredCity ||
      data.cities[0]?.cityKey ||
      '';

    setRoundRobinDraft(null);
    setRoundRobinSearch('');
    setConfiguration(data);
    setSelectedCity(city);
    setQueue(getCityQueue(data, city));
    setAliasCity(city);
  };

  const loadConfiguration = async (
    preferredCity?: string,
  ) => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.get<Configuration>(
          '/city-configuration',
        );

      applyConfiguration(
        response.data,
        preferredCity,
      );

      await refreshReadiness();
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfiguration();
  }, []);

  const confirmDiscard = () => {
    return (
      (!hasChanges && !hasRoundRobinChanges) ||
      window.confirm(
        'Discard unsaved priority or round-robin changes?',
      )
    );
  };

  const changeCity = (city: string) => {
    if (!configuration || saving) return;

    if (!confirmDiscard()) return;

    setRoundRobinDraft(null);
    setRoundRobinSearch('');

    setSelectedCity(city);
    setQueue(getCityQueue(configuration, city));
    setAliasCity(city);
    setError('');
    setSuccess('');
  };

  const changeView = (nextView: View) => {
    if (saving || nextView === view) return;

    if (!confirmDiscard()) return;

    if (hasChanges) {
      setQueue(savedQueue);
    }

    setRoundRobinDraft(null);
    setRoundRobinSearch('');
    setView(nextView);
    setError('');
    setSuccess('');
  };

  const selectNewCity = () => {
    if (!isOwner || saving) return;

    const cityKey = normalizeCity(newCity);

    if (!cityKey || cityKey.length > 150) {
      setError('Enter a valid city name.');
      return;
    }

    if (!confirmDiscard()) return;

    setRoundRobinDraft(null);
    setRoundRobinSearch('');
    setSelectedCity(cityKey);

    setQueue(
      configuration
        ? getCityQueue(configuration, cityKey)
        : [],
    );

    setAliasCity(cityKey);
    setNewCity('');
    setError('');
    setSuccess('');
  };

  const addManager = (managerId: number) => {
    if (!isOwner || saving) return;

    setQueue((previous) =>
      previous.includes(managerId)
        ? previous
        : [...previous, managerId],
    );

    setSuccess('');
    setError('');
  };

  const removeManager = (managerId: number) => {
    if (!isOwner || saving) return;

    setQueue((previous) =>
      previous.filter(
        (id) => id !== managerId,
      ),
    );

    setSuccess('');
    setError('');
  };

  const moveManager = (
    index: number,
    direction: -1 | 1,
  ) => {
    if (!isOwner || saving) return;

    setQueue((previous) => {
      const nextIndex = index + direction;

      if (
        nextIndex < 0 ||
        nextIndex >= previous.length
      ) {
        return previous;
      }

      const next = [...previous];

      [next[index], next[nextIndex]] = [
        next[nextIndex],
        next[index],
      ];

      return next;
    });

    setSuccess('');
    setError('');
  };

  const savePriority = async () => {
    if (
      !isOwner ||
      saving ||
      !selectedCity ||
      !hasChanges
    ) {
      return;
    }

    if (hasRoundRobinChanges) {
      setError(
        'Reset unsaved round-robin changes before saving the priority order.',
      );
      return;
    }

    const confirmation =
      queue.length === 0
        ? `Remove all active priority assignments for ${selectedCity}?`
        : `Save the priority order of ${queue.length} manager(s) for ${selectedCity}?`;

    if (!window.confirm(confirmation)) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.put<Configuration>(
          '/city-priority',
          {
            cityKey: selectedCity,
            managerUserIds: queue,
          },
        );

      applyConfiguration(
        response.data,
        selectedCity,
      );

      setSuccess(
        'City priority saved successfully.',
      );

      await refreshReadiness();
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveRoundRobin = async () => {
    if (
      !isOwner ||
      saving ||
      !selectedCity ||
      !savedRoundRobin ||
      !hasRoundRobinChanges
    ) {
      return;
    }

    if (hasChanges) {
      setError(
        'Save or reset priority changes before changing the round-robin limit.',
      );
      return;
    }

    if (
      !Number.isSafeInteger(roundRobinLimit) ||
      roundRobinLimit < 1 ||
      roundRobinLimit > savedQueue.length
    ) {
      setError(
        'Select a valid round-robin limit within the configured manager count.',
      );
      return;
    }

    if (
      !window.confirm(
        `Save daily rotation limit of ${roundRobinLimit} for ${selectedCity}?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.put<Configuration>(
          '/city-round-robin',
          {
            cityKey: selectedCity,
            roundRobinLimit,
          },
        );

      applyConfiguration(
        response.data,
        selectedCity,
      );

      setSuccess(
        'Daily round-robin settings saved successfully.',
      );

      await refreshReadiness();
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveAlias = async (
    existingAlias?: CityAlias,
  ) => {
    if (!isOwner || saving) return;

    const cityKey = normalizeCity(
      existingAlias?.cityKey || aliasCity,
    );

    const name = (
      existingAlias?.aliasName || aliasName
    ).trim();

    const aliasKey = normalizeCity(name);

    if (
      !cityKey ||
      cityKey.length > 150 ||
      !aliasKey ||
      name.length > 255 ||
      aliasKey.length > 255
    ) {
      setError(
        'Enter a valid city and alias name.',
      );

      return;
    }

    if (cityKey === aliasKey) {
      setError(
        'Alias and city cannot be identical.',
      );

      return;
    }

    if (!confirmDiscard()) return;

    if (
      !window.confirm(
        `Map "${name}" to "${cityKey}"?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.put<Configuration>(
          '/city-alias',
          {
            cityKey,
            aliasName: name,
            isActive: true,
          },
        );

      applyConfiguration(
        response.data,
        selectedCity || cityKey,
      );

      setAliasName('');
      setAliasCity(cityKey);

      setSuccess(
        'City alias saved successfully.',
      );

      await refreshReadiness();
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setSaving(false);
    }
  };

  const disableAlias = async (
    alias: CityAlias,
  ) => {
    if (!isOwner || saving) return;

    if (!confirmDiscard()) return;

    if (
      !window.confirm(
        `Disable city alias "${alias.aliasName}"?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response =
        await accountabilityApi.delete<Configuration>(
          `/city-alias/${alias.id}`,
        );

      applyConfiguration(
        response.data,
        selectedCity,
      );

      setSuccess(
        'City alias disabled successfully.',
      );

      await refreshReadiness();
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500">
        Loading city configuration...
      </div>
    );
  }

  if (!configuration) {
    return (
      <div className="space-y-4 rounded-2xl border bg-white p-5">
        <p className="text-sm text-red-600">
          {error || 'Unable to load city configuration.'}
        </p>

        <button
          type="button"
          className={primaryButton}
          onClick={() =>
            void loadConfiguration()
          }
        >
          Retry
        </button>
      </div>
    );
  }

  const managerMap = new Map(
    configuration.managers.map(
      (manager) => [
        manager.userId,
        manager,
      ],
    ),
  );

  const cityOptions = [
    ...new Set(
      [
        ...configuration.cities.map(
          (city) => city.cityKey,
        ),
        selectedCity,
      ].filter(Boolean),
    ),
  ].sort();

  const selectedCityDetails =
    configuration.cities.find(
      (city) =>
        city.cityKey === selectedCity,
    );

  const roundRobinPriorities = [
    ...(selectedCityDetails?.priorities ?? []),
  ]
    .filter((item) => item.isActive)
    .sort(
      (a, b) =>
        a.priority - b.priority ||
        a.id - b.id,
    );

  const eligibleRoundRobinIds = new Set([
    ...(savedRoundRobin?.rotationManagerUserIds ?? []),
    ...(savedRoundRobin?.overflowManagerUserIds ?? []),
  ]);

  const eligibleRoundRobinPriorities =
    roundRobinPriorities.filter(
      (item) =>
        eligibleRoundRobinIds.has(item.managerUserId),
    );

  const previewRotationIds = new Set(
    eligibleRoundRobinPriorities
      .slice(0, roundRobinLimit)
      .map((item) => item.managerUserId),
  );

  const previewOverflowIds = new Set(
    eligibleRoundRobinPriorities
      .slice(roundRobinLimit)
      .map((item) => item.managerUserId),
  );

  const ineligibleRoundRobinCount =
    roundRobinPriorities.length -
    eligibleRoundRobinPriorities.length;

  const roundRobinLimitOptions = Array.from(
    new Set([
      ...Array.from(
        { length: roundRobinPriorities.length },
        (_, index) => index + 1,
      ),
      savedRoundRobinLimit,
    ]),
  ).sort((a, b) => a - b);

  const visibleRoundRobinPriorities =
    roundRobinPriorities.filter((item) => {
      const manager = managerMap.get(
        item.managerUserId,
      );

      const search =
        roundRobinSearch.trim().toLowerCase();

      return (
        !search ||
        String(manager?.managerName ?? '')
          .toLowerCase()
          .includes(search) ||
        String(item.managerUserId).includes(search)
      );
    });

  const availableManagers =
    configuration.managers.filter(
      (manager) =>
        manager.cityKey === selectedCity &&
        !queue.includes(manager.userId),
    );

  const filteredManagers =
    configuration.managers.filter(
      (manager) => {
        const search =
          managerSearch.trim().toLowerCase();

        const matchesSearch =
          !search ||
          [
            manager.managerName,
            manager.mobileNumber,
            manager.servingCity,
            String(manager.userId),
            String(manager.staffId ?? ''),
          ].some((value) =>
            String(value || '')
              .toLowerCase()
              .includes(search),
          );

        const matchesCity =
          managerCityFilter === 'ALL' ||
          (
            managerCityFilter === 'MISSING'
              ? !manager.cityKey
              : manager.cityKey === managerCityFilter
          );

        const matchesReadiness =
          readinessFilter === 'ALL' ||
          (
            readinessFilter === 'READY'
              ? manager.isReady
              : !manager.isReady
          );

        const matchesConfigured =
          configuredFilter === 'ALL' ||
          (
            configuredFilter === 'CONFIGURED'
              ? manager.isConfigured
              : !manager.isConfigured
          );

        return (
          matchesSearch &&
          matchesCity &&
          matchesReadiness &&
          matchesConfigured
        );
      },
    );

  const queueIssues = queue.filter(
    (id) => {
      const manager = managerMap.get(id);

      return (
        !manager ||
        !manager.isReady ||
        manager.cityKey !== selectedCity
      );
    },
  );

  const summaryCards = [
    {
      label: 'Total Managers',
      value: configuration.summary.totalManagers,
      color: 'text-slate-900',
    },
    {
      label: 'Ready Managers',
      value: configuration.summary.readyManagers,
      color: 'text-green-700',
    },
    {
      label: 'Incomplete Managers',
      value: configuration.summary.incompleteManagers,
      color: 'text-amber-700',
    },
    {
      label: 'Configured Managers',
      value: configuration.summary.configuredManagers,
      color: 'text-blue-700',
    },
    {
      label: 'Total Cities',
      value: configuration.summary.totalCities,
      color: 'text-slate-900',
    },
  ];

  const views: {
    key: View;
    label: string;
  }[] = [
    {
      key: 'PRIORITY',
      label: 'City Priority',
    },
    {
      key: 'MANAGERS',
      label: 'All Managers',
    },
    {
      key: 'ALIASES',
      label: 'City Aliases',
    },
    {
      key: 'READINESS',
      label: 'Readiness Report',
    },
  ];

  return (
    <div className="space-y-5">

      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-white p-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            City Priority & Manager Readiness
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Configure city-wise assignment order,
            aliases and manager eligibility.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isOwner && (
            <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">
              Read Only
            </span>
          )}

          <button
            type="button"
            disabled={saving}
            className={secondaryButton}
            onClick={() => {
              if (confirmDiscard()) {
                void loadConfiguration(
                  selectedCity,
                );
              }
            }}
          >
            Refresh
          </button>
        </div>
      </div>

      {/* Summary */}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {summaryCards.map((item) => (
          <div
            key={item.label}
            className="rounded-2xl border bg-white p-4 shadow-sm"
          >
            <div className="text-xs font-medium text-slate-500">
              {item.label}
            </div>

            <div
              className={`mt-2 text-2xl font-bold ${item.color}`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Internal tabs */}

      <div className="overflow-x-auto rounded-2xl border bg-white p-2">
        <div className="flex min-w-max gap-2">
          {views.map((item) => (
            <button
              key={item.key}
              type="button"
              disabled={saving}
              onClick={() =>
                changeView(item.key)
              }
              className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${
                view === item.key
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700"
        >
          {success}
        </div>
      )}

      {/* City priority */}

      {view === 'PRIORITY' && (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border bg-white p-5">
            <h3 className="font-bold text-slate-900">
              Select City
            </h3>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Existing City
                </label>

                <select
                  className={inputClass}
                  value={selectedCity}
                  disabled={saving}
                  onChange={(event) =>
                    changeCity(event.target.value)
                  }
                >
                  <option value="">
                    Select City
                  </option>

                  {cityOptions.map((city) => (
                    <option
                      key={city}
                      value={city}
                    >
                      {city}
                    </option>
                  ))}
                </select>
              </div>

              {isOwner && (
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Select New City
                  </label>

                  <div className="flex gap-2">
                    <input
                      className={inputClass}
                      placeholder="Enter city name"
                      value={newCity}
                      maxLength={150}
                      disabled={saving}
                      onChange={(event) =>
                        setNewCity(event.target.value)
                      }
                    />

                    <button
                      type="button"
                      disabled={saving}
                      className={secondaryButton}
                      onClick={selectNewCity}
                    >
                      Select
                    </button>
                  </div>
                </div>
              )}
            </div>

            {selectedCity && (
              <div className="flex flex-wrap gap-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                <span>
                  Managers:
                  {' '}
                  <strong>
                    {selectedCityDetails?.totalManagers ?? 0}
                  </strong>
                </span>

                <span>
                  Ready:
                  {' '}
                  <strong>
                    {selectedCityDetails?.readyManagers ?? 0}
                  </strong>
                </span>

                <span>
                  Current queue:
                  {' '}
                  <strong>{queue.length}</strong>
                </span>
              </div>
            )}
          </section>

          {selectedCity && (
            <>

              {/* Daily round-robin settings */}

              <section className="space-y-5 rounded-2xl border bg-white p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      Daily Round Robin — {selectedCity}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      Distribute new automatic meetings among
                      the highest eligible priority managers.
                    </p>
                  </div>

                  <span className="rounded-lg bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                    Daily reset: 12:00 AM IST
                  </span>
                </div>

                {!savedRoundRobin ? (
                  <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                    Round-robin configuration is unavailable
                    for this city. Save its priorities first
                    or refresh the configuration.
                  </div>
                ) : (
                  <>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="daily-round-robin-limit"
                          className="mb-1.5 block text-sm font-semibold text-slate-700"
                        >
                          Managers in Daily Rotation
                        </label>

                        <select
                          id="daily-round-robin-limit"
                          className={inputClass}
                          value={roundRobinLimit}
                          disabled={
                            !isOwner ||
                            saving ||
                            hasChanges ||
                            roundRobinPriorities.length === 0
                          }
                          onChange={(event) => {
                            setRoundRobinDraft(
                              event.target.value,
                            );
                            setError('');
                            setSuccess('');
                          }}
                        >
                          {roundRobinLimitOptions.map(
                            (limit) => (
                              <option
                                key={limit}
                                value={limit}
                                disabled={
                                  limit >
                                  roundRobinPriorities.length
                                }
                              >
                                Top {limit} eligible manager(s)
                                {limit >
                                roundRobinPriorities.length
                                  ? ' — saved limit'
                                  : ''}
                              </option>
                            ),
                          )}
                        </select>

                        <p className="mt-2 text-xs text-slate-500">
                          The actual pool is limited to
                          managers who are currently eligible.
                        </p>
                      </div>

                      <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                        <p>
                          Saved limit:{' '}
                          <strong>
                            {savedRoundRobinLimit}
                          </strong>
                        </p>

                        <p className="mt-1">
                          Updated by:{' '}
                          {savedRoundRobin.updatedByName ||
                            'Default configuration'}
                        </p>

                        {savedRoundRobin.updatedAt && (
                          <p className="mt-1 text-xs">
                            {new Date(
                              savedRoundRobin.updatedAt,
                            ).toLocaleString('en-IN', {
                              timeZone: 'Asia/Kolkata',
                            })}{' '}IST
                          </p>
                        )}
                      </div>
                    </div>

                    {hasChanges && (
                      <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
                        Save or reset priority changes first.
                        This preview uses the saved priority order.
                      </p>
                    )}

                    {hasRoundRobinChanges && (
                      <p className="text-sm font-semibold text-amber-700">
                        Unsaved round-robin preview
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                      {[
                        {
                          label: 'Configured',
                          value: roundRobinPriorities.length,
                          color: 'text-slate-900',
                        },
                        {
                          label: 'Rotation Pool',
                          value: previewRotationIds.size,
                          color: 'text-green-700',
                        },
                        {
                          label: 'Overflow Pool',
                          value: previewOverflowIds.size,
                          color: 'text-blue-700',
                        },
                        {
                          label: 'Ineligible',
                          value: ineligibleRoundRobinCount,
                          color: 'text-amber-700',
                        },
                      ].map((item) => (
                        <div
                          key={item.label}
                          className="rounded-xl border p-4"
                        >
                          <p className="text-xs font-medium text-slate-500">
                            {item.label}
                          </p>
                          <p className={`mt-2 text-2xl font-bold ${item.color}`}>
                            {item.value}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3">
                      <input
                        className={inputClass}
                        placeholder="Search configured manager by name or ID"
                        aria-label="Search round-robin managers"
                        value={roundRobinSearch}
                        onChange={(event) =>
                          setRoundRobinSearch(
                            event.target.value,
                          )
                        }
                      />

                      {visibleRoundRobinPriorities.length === 0 && (
                        <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                          No matching configured managers.
                        </p>
                      )}

                      {visibleRoundRobinPriorities.map(
                        (item) => {
                          const manager = managerMap.get(
                            item.managerUserId,
                          );

                          const isRotation =
                            previewRotationIds.has(
                              item.managerUserId,
                            );

                          const isOverflow =
                            previewOverflowIds.has(
                              item.managerUserId,
                            );

                          return (
                            <div
                              key={item.id}
                              className="flex flex-wrap items-center gap-3 rounded-xl border p-3"
                            >
                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 font-bold text-slate-700">
                                #{item.priority}
                              </div>

                              <div className="min-w-[140px] flex-1">
                                <p className="font-semibold text-slate-900">
                                  {manager?.managerName ||
                                    `Unavailable manager #${item.managerUserId}`}
                                </p>

                                <p className="mt-1 text-xs text-slate-500">
                                  User ID: {item.managerUserId}
                                </p>

                                {!isRotation &&
                                  !isOverflow &&
                                  manager && (
                                    <Issues
                                      issues={manager.issues}
                                    />
                                  )}
                              </div>

                              <span
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                  isRotation
                                    ? 'bg-green-100 text-green-800'
                                    : isOverflow
                                      ? 'bg-blue-100 text-blue-800'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {isRotation
                                  ? 'Rotation Pool'
                                  : isOverflow
                                    ? 'Overflow Pool'
                                    : 'Ineligible'}
                              </span>
                            </div>
                          );
                        },
                      )}
                    </div>

                    <div className="space-y-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                      <p className="font-semibold text-slate-800">
                        How daily rotation works
                      </p>

                      <p>
                        New automatic meetings rotate through
                        the eligible rotation pool. Each city
                        maintains its own daily sequence.
                      </p>

                      <p>
                        If a manager rejects or cannot accept,
                        forwarding continues through the saved
                        rotation queue before reaching overflow
                        managers in priority order.
                      </p>

                      <p>
                        Manual assignments and forwarding do not
                        advance the daily rotation sequence.
                      </p>

                      <p>
                        Changes to the effective rotation pool
                        restart its sequence. Existing assignment
                        queues remain unchanged.
                      </p>

                      <p className="text-xs text-slate-500">
                        Saving these settings does not activate
                        meeting automation or WhatsApp messages.
                      </p>
                    </div>

                    {isOwner && (
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          className={secondaryButton}
                          disabled={
                            saving ||
                            !hasRoundRobinChanges
                          }
                          onClick={() => {
                            setRoundRobinDraft(null);
                            setError('');
                            setSuccess('');
                          }}
                        >
                          Reset Limit
                        </button>

                        <button
                          type="button"
                          className={primaryButton}
                          disabled={
                            saving ||
                            hasChanges ||
                            !hasRoundRobinChanges ||
                            !Number.isSafeInteger(
                              roundRobinLimit,
                            ) ||
                            roundRobinLimit < 1 ||
                            roundRobinLimit >
                              roundRobinPriorities.length
                          }
                          onClick={() =>
                            void saveRoundRobin()
                          }
                        >
                          {saving
                            ? 'Saving...'
                            : 'Save Round Robin Settings'}
                        </button>
                      </div>
                    )}
                  </>
                )}
              </section>


              <section className="space-y-4 rounded-2xl border bg-white p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900">
                      Assignment Priority — {selectedCity}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      The highest eligible priority receives the first
                      new automatic assignment of the day.
                      Subsequent meetings rotate through the
                      configured daily rotation pool.
                    </p>
                  </div>

                  {hasChanges && (
                    <span className="text-xs font-semibold text-amber-700">
                      Unsaved Changes
                    </span>
                  )}
                </div>

                {queueIssues.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    {queueIssues.length} manager(s)
                    in this queue require attention.
                    Ineligible managers may be skipped
                    during automatic assignment.
                  </div>
                )}

                {queue.length === 0 && (
                  <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
                    No managers configured for this city.
                  </div>
                )}

                {queue.map((managerId, index) => {
                  const manager =
                    managerMap.get(managerId);

                  return (
                    <div
                      key={managerId}
                      className="flex flex-wrap items-start gap-3 rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-lg font-bold text-blue-700">
                        {index + 1}
                      </div>

                      <div className="min-w-[180px] flex-1">
                        {manager ? (
                          <ManagerDetails
                            manager={manager}
                          />
                        ) : (
                          <div className="text-sm font-semibold text-red-600">
                            Unavailable Manager #{managerId}
                          </div>
                        )}

                        {manager &&
                          manager.cityKey !== selectedCity && (
                            <p className="mt-2 text-xs text-amber-700">
                              Manager serving city differs
                              from this priority city.
                            </p>
                          )}

                        {index === 0 && (
                          <p className="mt-2 text-xs font-semibold text-blue-700">
                            First Priority
                          </p>
                        )}

                        {index === queue.length - 1 && (
                          <p className="mt-1 text-xs font-semibold text-slate-600">
                            Final configured priority
                          </p>
                        )}
                      </div>

                      {isOwner && (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            title="Move up"
                            aria-label="Move up"
                            disabled={
                              saving || index === 0
                            }
                            className={secondaryButton}
                            onClick={() =>
                              moveManager(index, -1)
                            }
                          >
                            ↑
                          </button>

                          <button
                            type="button"
                            title="Move down"
                            aria-label="Move down"
                            disabled={
                              saving ||
                              index === queue.length - 1
                            }
                            className={secondaryButton}
                            onClick={() =>
                              moveManager(index, 1)
                            }
                          >
                            ↓
                          </button>

                          <button
                            type="button"
                            disabled={saving}
                            className="rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                            onClick={() =>
                              removeManager(managerId)
                            }
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  If all eligible managers reject
                  or fail to respond, the final
                  eligible manager retains the
                  assignment.
                </div>

                {isOwner && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      disabled={
                        saving || !hasChanges
                      }
                      className={secondaryButton}
                      onClick={() => {
                        setQueue(savedQueue);
                        setError('');
                        setSuccess('');
                      }}
                    >
                      Reset Changes
                    </button>

                    <button
                      type="button"
                      disabled={
                        saving || !hasChanges
                      }
                      className={primaryButton}
                      onClick={() =>
                        void savePriority()
                      }
                    >
                      {saving
                        ? 'Saving...'
                        : 'Save Priority Order'}
                    </button>
                  </div>
                )}
              </section>

              {/* Available managers */}

              <section className="space-y-4 rounded-2xl border bg-white p-5">
                <div>
                  <h3 className="font-bold text-slate-900">
                    Available Managers — {selectedCity}
                  </h3>

                  <p className="mt-1 text-sm text-slate-500">
                    Managers whose serving city matches
                    this city and who are not currently
                    in the priority queue.
                  </p>
                </div>

                {availableManagers.length === 0 && (
                  <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                    No additional managers available.
                  </p>
                )}

                {availableManagers.map((manager) => (
                  <div
                    key={manager.userId}
                    className="flex flex-wrap items-center gap-3 rounded-xl border p-4"
                  >
                    <ManagerDetails
                      manager={manager}
                    />

                    {isOwner && (
                      <button
                        type="button"
                        disabled={saving}
                        className={secondaryButton}
                        onClick={() =>
                          addManager(manager.userId)
                        }
                      >
                        + Add to Priority
                      </button>
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
        </div>
      )}

      {/* All managers */}

      {view === 'MANAGERS' && (
        <section className="space-y-4 rounded-2xl border bg-white p-5">
          <div>
            <h3 className="font-bold text-slate-900">
              All Meeting Managers
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Review serving cities, mobile numbers,
              staff mappings and configured priorities.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <input
              className={inputClass}
              placeholder="Search name, mobile or ID"
              value={managerSearch}
              onChange={(event) =>
                setManagerSearch(event.target.value)
              }
            />

            <select
              className={inputClass}
              value={managerCityFilter}
              onChange={(event) =>
                setManagerCityFilter(
                  event.target.value,
                )
              }
            >
              <option value="ALL">
                All Cities
              </option>

              <option value="MISSING">
                Serving City Missing
              </option>

              {cityOptions.map((city) => (
                <option
                  key={city}
                  value={city}
                >
                  {city}
                </option>
              ))}
            </select>

            <select
              className={inputClass}
              value={readinessFilter}
              onChange={(event) =>
                setReadinessFilter(
                  event.target.value,
                )
              }
            >
              <option value="ALL">
                All Readiness Statuses
              </option>

              <option value="READY">
                Ready
              </option>

              <option value="INCOMPLETE">
                Incomplete
              </option>
            </select>

            <select
              className={inputClass}
              value={configuredFilter}
              onChange={(event) =>
                setConfiguredFilter(
                  event.target.value,
                )
              }
            >
              <option value="ALL">
                All Configuration Statuses
              </option>

              <option value="CONFIGURED">
                Configured
              </option>

              <option value="UNCONFIGURED">
                Not Configured
              </option>
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-slate-500">
              Showing {filteredManagers.length} of
              {' '}{configuration.managers.length}
              {' '}managers
            </p>

            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                setManagerSearch('');
                setManagerCityFilter('ALL');
                setReadinessFilter('ALL');
                setConfiguredFilter('ALL');
              }}
            >
              Clear Filters
            </button>
          </div>

          {filteredManagers.length === 0 && (
            <p className="rounded-xl bg-slate-50 p-5 text-sm text-slate-500">
              No matching managers found.
            </p>
          )}

          {filteredManagers.map((manager) => (
            <div
              key={manager.userId}
              className="space-y-3 rounded-xl border p-4"
            >
              <ManagerDetails
                manager={manager}
              />

              <div className="flex flex-wrap gap-2">
                {manager.priorities.length > 0
                  ? manager.priorities.map(
                      (priority) => (
                        <span
                          key={priority.cityKey}
                          className="rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700"
                        >
                          {priority.cityKey}
                          {' '}— Priority {priority.priority}
                        </span>
                      ),
                    )
                  : (
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs text-slate-600">
                      Priority Not Configured
                    </span>
                  )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* City aliases */}

      {view === 'ALIASES' && (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border bg-white p-5">
            <h3 className="font-bold text-slate-900">
              City Alias Configuration
            </h3>

            <p className="text-sm text-slate-500">
              Map alternative city names, spellings
              and Hindi names to the same city.
            </p>

            <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
              Example: कोटा → KOTA.
              An alias helps identify the correct city
              from existing CRM information.
            </div>

            {isOwner && (
              <div className="grid items-end gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Main City
                  </label>

                  <input
                    className={inputClass}
                    list="accountability-city-options"
                    placeholder="KOTA"
                    maxLength={150}
                    value={aliasCity}
                    disabled={saving}
                    onChange={(event) =>
                      setAliasCity(event.target.value)
                    }
                  />

                  <datalist id="accountability-city-options">
                    {cityOptions.map((city) => (
                      <option
                        key={city}
                        value={city}
                      />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Alternative City Name
                  </label>

                  <input
                    className={inputClass}
                    placeholder="कोटा"
                    maxLength={255}
                    value={aliasName}
                    disabled={saving}
                    onChange={(event) =>
                      setAliasName(event.target.value)
                    }
                  />
                </div>

                <button
                  type="button"
                  className={primaryButton}
                  disabled={
                    saving ||
                    !aliasCity.trim() ||
                    !aliasName.trim()
                  }
                  onClick={() =>
                    void saveAlias()
                  }
                >
                  {saving
                    ? 'Saving...'
                    : 'Add City Alias'}
                </button>
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-2xl border bg-white p-5">
            <h3 className="font-bold text-slate-900">
              Configured City Aliases
            </h3>

            <div className="flex flex-wrap gap-3 text-sm text-slate-500">
              <span>
                Active:
                {' '}
                {configuration.aliases.filter(
                  (alias) => alias.isActive,
                ).length}
              </span>

              <span>
                Inactive:
                {' '}
                {configuration.aliases.filter(
                  (alias) => !alias.isActive,
                ).length}
              </span>
            </div>

            {configuration.aliases.length === 0 && (
              <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
                No city aliases configured.
              </p>
            )}

            {configuration.aliases.map((alias) => (
              <div
                key={alias.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
              >
                <div>
                  <div className="font-semibold text-slate-900">
                    {alias.aliasName}
                    {' → '}
                    {alias.cityKey}
                  </div>

                  <div className="mt-1 text-xs text-slate-500">
                    Normalized alias: {alias.aliasKey}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                      alias.isActive
                        ? 'bg-green-100 text-green-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {alias.isActive
                      ? 'Active'
                      : 'Inactive'}
                  </span>

                  {isOwner && (
                    <button
                      type="button"
                      disabled={saving}
                      className={secondaryButton}
                      onClick={() => {
                        if (alias.isActive) {
                          void disableAlias(alias);
                        } else {
                          void saveAlias(alias);
                        }
                      }}
                    >
                      {alias.isActive
                        ? 'Disable'
                        : 'Reactivate'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </section>
        </div>
      )}

      {/* Readiness report */}

      {view === 'READINESS' && (
        <div className="space-y-5">
          <section className="space-y-4 rounded-2xl border bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-slate-900">
                Assignment Readiness Report
              </h3>

              <button
                type="button"
                disabled={saving}
                className={secondaryButton}
                onClick={() =>
                  void refreshReadiness()
                }
              >
                Refresh Report
              </button>
            </div>

            {readinessError && (
              <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                {readinessError}
              </p>
            )}

            {readiness && (
              <>
                <div
                  className={`rounded-xl border p-4 ${
                    readiness.isReady
                      ? 'border-green-200 bg-green-50 text-green-800'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  <div className="font-semibold">
                    {readiness.isReady
                      ? 'Configured Managers Ready'
                      : 'Configuration Requires Attention'}
                  </div>

                  <p className="mt-1 text-sm">
                    {readiness.isReady
                      ? 'Active priority assignments passed the backend manager readiness checks.'
                      : 'Review the configured priorities and blocking issues before activation.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {[
                    {
                      label: 'Configured Assignments',
                      value:
                        readiness.totalConfiguredAssignments,
                    },
                    {
                      label: 'Blocking Issues',
                      value:
                        readiness.blockingIssues.length,
                    },
                    {
                      label: 'Unconfigured Managers',
                      value:
                        readiness.unconfiguredManagers.length,
                    },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl border p-4"
                    >
                      <p className="text-xs text-slate-500">
                        {item.label}
                      </p>

                      <p className="mt-2 text-xl font-bold text-slate-900">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>

                {!readiness.hasConfiguredPriority && (
                  <p className="text-sm text-amber-700">
                    No active city priority has
                    been configured.
                  </p>
                )}

                <p className="text-xs text-slate-500">
                  Manager readiness is not a
                  confirmation that WhatsApp,
                  payroll or automation has been
                  activated.
                </p>
              </>
            )}
          </section>

          {readiness && (
            <>
              <section className="space-y-3 rounded-2xl border bg-white p-5">
                <h3 className="font-bold text-slate-900">
                  Blocking Issues
                </h3>

                {readiness.blockingIssues.length === 0 && (
                  <p className="text-sm text-slate-500">
                    No blocking issues reported
                    for active priority assignments.
                  </p>
                )}

                {readiness.blockingIssues.map(
                  (item) => (
                    <div
                      key={`${item.cityKey}-${item.managerUserId}`}
                      className="rounded-xl border p-4"
                    >
                      <div className="font-semibold text-slate-900">
                        {item.managerName ||
                          `Manager #${item.managerUserId}`}
                      </div>

                      <p className="mt-1 text-xs text-slate-500">
                        City: {item.cityKey}
                        {' '}| User ID: {item.managerUserId}
                      </p>

                      <Issues issues={item.issues} />
                    </div>
                  ),
                )}
              </section>

              <section className="space-y-3 rounded-2xl border bg-white p-5">
                <h3 className="font-bold text-slate-900">
                  Managers Without Priority
                </h3>

                <p className="text-sm text-slate-500">
                  These managers do not currently
                  have an active priority assignment.
                </p>

                {readiness.unconfiguredManagers.length === 0 && (
                  <p className="text-sm text-slate-500">
                    All managers have configured
                    priorities.
                  </p>
                )}

                {readiness.unconfiguredManagers.map(
                  (manager) => (
                    <div
                      key={manager.userId}
                      className="rounded-xl border p-4"
                    >
                      <ManagerDetails
                        manager={manager}
                      />
                    </div>
                  ),
                )}
              </section>
            </>
          )}
        </div>
      )}
    </div>
  );
}