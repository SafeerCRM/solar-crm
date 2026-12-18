'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';
import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';
import SearchableSelect from './SearchableSelect';

type ServiceLocation = {
  id: number;
  tehsilCode: number;
  tehsilName: string;
  districtName: string;
  stateName: string;
  isActive: boolean;
};

type Mapping = {
  id: number;
  serviceLocationId: number;
  placeId: number | null;
  placeName: string | null;
  cityKey: string;
  isActive: boolean;
  serviceLocationActive: boolean;
  placeActive: boolean | null;
  tehsilName: string;
  districtName: string;
  stateName: string;
  eligibleManagerCount: number;
  isReady: boolean;
  updatedByName: string | null;
  updatedAt: string;
};

type Manager = {
  userId: number;
  managerName: string;
  servingCity: string;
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

type Configuration = {
  managers: Manager[];
  priorities: Priority[];
};

type StatusFilter =
  | 'ALL'
  | 'READY'
  | 'NOT_READY'
  | 'INACTIVE'
  | 'UNMAPPED';

const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function locationLabel(location: {
  tehsilName: string;
  districtName: string;
  stateName: string;
}) {
  return [
    location.tehsilName,
    location.districtName,
    location.stateName,
  ].filter(Boolean).join(', ');
}

function MappingStatus({ mapping }: { mapping: Mapping }) {
  const inactive =
    !mapping.isActive ||
    !mapping.serviceLocationActive ||
    (mapping.placeId !== null && !mapping.placeActive);

  const label = inactive
    ? 'Inactive'
    : mapping.isReady
      ? 'Ready'
      : 'Not Ready';

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        inactive
          ? 'bg-slate-100 text-slate-600'
          : mapping.isReady
            ? 'bg-green-100 text-green-700'
            : 'bg-amber-100 text-amber-800'
      }`}
    >
      {label}
    </span>
  );
}

export default function GeographicalAssignmentTab({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [locations, setLocations] =
    useState<ServiceLocation[]>([]);

  const [mappings, setMappings] =
    useState<Mapping[]>([]);

  const [configuration, setConfiguration] =
    useState<Configuration | null>(null);

  const [serviceLocationId, setServiceLocationId] =
    useState('');

  const [cityKey, setCityKey] = useState('');

  const [search, setSearch] = useState('');

  const [statusFilter, setStatusFilter] =
    useState<StatusFilter>('ALL');

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadData = async () => {
    setLoading(true);
    setError('');

    try {
      const [mappingResponse, configResponse, locationResponse] =
        await Promise.all([
          accountabilityApi.get<Mapping[]>(
            '/geography/mappings',
          ),

          accountabilityApi.get<Configuration>(
            '/city-configuration',
          ),

          isOwner
            ? axios.get<ServiceLocation[]>(
                `${process.env.NEXT_PUBLIC_API_BASE_URL}/project/service-locations`,
                { headers: getAuthHeaders() },
              )
            : Promise.resolve({ data: [] as ServiceLocation[] }),
        ]);

      setMappings(mappingResponse.data);
      setConfiguration(configResponse.data);
      setLocations(locationResponse.data);

      return true;
    } catch (err) {
      setError(getAccountabilityError(err));
      setConfiguration(null);
      return false;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [isOwner]);

  const managerMap = new Map(
    (configuration?.managers || []).map(
      (manager) => [manager.userId, manager],
    ),
  );

  const activePriorities =
    (configuration?.priorities || []).filter(
      (priority) => priority.isActive,
    );

  const cityKeys = [
    ...new Set(
      activePriorities.map((priority) => priority.cityKey),
    ),
  ].sort();

  const getQueue = (key: string) =>
    activePriorities
      .filter((priority) => priority.cityKey === key)
      .sort(
        (a, b) =>
          a.priority - b.priority || a.id - b.id,
      );

  const readyCount = (key: string) =>
    new Set(
      getQueue(key)
        .filter(
          (priority) =>
            managerMap.get(priority.managerUserId)?.isReady,
        )
        .map((priority) => priority.managerUserId),
    ).size;

  const baseMappings = mappings.filter(
    (mapping) => mapping.placeId === null,
  );

  const mappingByLocation = new Map(
    baseMappings.map(
      (mapping) => [mapping.serviceLocationId, mapping],
    ),
  );

  const selectedLocation = locations.find(
    (location) => String(location.id) === serviceLocationId,
  );

  const selectedMapping = selectedLocation
    ? mappingByLocation.get(selectedLocation.id)
    : undefined;

  const activeLocations = locations.filter(
    (location) => location.isActive,
  );

  const unmappedLocations = activeLocations.filter(
    (location) => !mappingByLocation.has(location.id),
  );

  const changeLocation = (value: string) => {
    setServiceLocationId(value);

    const existing = mappingByLocation.get(Number(value));

    setCityKey(existing?.cityKey || '');
    setError('');
    setSuccess('');
  };

  const saveMapping = async (
    locationId: number,
    assignmentCity: string,
    isActive: boolean,
    placeId: number | null = null,
  ) => {
    if (!isOwner || saving) return;

    if (!assignmentCity.trim()) {
      setError('Select an assignment city.');
      return;
    }

    const location = locations.find(
      (item) => item.id === locationId,
    );

    const existing = mappings.find(
      (item) =>
        item.serviceLocationId === locationId &&
        item.placeId === placeId,
    );

    const label = existing?.placeName
      ? `${existing.placeName}, ${locationLabel(existing)}`
      : location
        ? locationLabel(location)
        : existing
          ? locationLabel(existing)
          : `Service Location ${locationId}`;

    const confirmation = isActive
      ? `Save assignment mapping: ${label} → ${assignmentCity}?`
      : `Deactivate the assignment mapping for ${label}?`;

    if (!window.confirm(confirmation)) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await accountabilityApi.put('/geography/mappings', {
        serviceLocationId: locationId,
        placeId,
        cityKey: assignmentCity,
        isActive,
      });

      const refreshed = await loadData();

      if (refreshed) {
        setSuccess(
          isActive
            ? 'Geographical mapping saved successfully.'
            : 'Geographical mapping deactivated successfully.',
        );

        setServiceLocationId('');
        setCityKey('');
      } else {
        setSuccess(
          'Mapping saved. Refresh the page to verify its latest status.',
        );
      }
    } catch (err) {
      setError(getAccountabilityError(err));
    } finally {
      setSaving(false);
    }
  };

  const query = search.trim().toLowerCase();

  const filteredMappings = mappings.filter((mapping) => {
    const matchesSearch =
      !query ||
      [
        locationLabel(mapping),
        mapping.placeName || '',
        mapping.cityKey,
      ].some((value) =>
        value.toLowerCase().includes(query),
      );

    const inactive =
      !mapping.isActive ||
      !mapping.serviceLocationActive ||
      (mapping.placeId !== null && !mapping.placeActive);

    const matchesStatus =
      statusFilter === 'ALL' ||
      (statusFilter === 'READY' && mapping.isReady) ||
      (statusFilter === 'NOT_READY' &&
        !inactive &&
        !mapping.isReady) ||
      (statusFilter === 'INACTIVE' && inactive);

    return matchesSearch && matchesStatus;
  });

  const filteredUnmapped = unmappedLocations.filter(
    (location) =>
      (!query ||
        locationLabel(location).toLowerCase().includes(query)) &&
      (statusFilter === 'ALL' || statusFilter === 'UNMAPPED'),
  );

  const summary = [
    ...(isOwner
      ? [
          {
            label: 'Active Service Locations',
            value: activeLocations.length,
          },
          {
            label: 'Unmapped Locations',
            value: unmappedLocations.length,
          },
        ]
      : []),

    {
      label: 'Configured Mappings',
      value: mappings.length,
    },
    {
      label: 'Ready Mappings',
      value: mappings.filter((item) => item.isReady).length,
    },
    {
      label: 'Not Ready / Inactive',
      value: mappings.filter((item) => !item.isReady).length,
    },
  ];

  if (loading) {
    return (
      <div className={`${cardClass} py-10 text-center text-sm text-slate-500`}>
        Loading geographical assignment configuration...
      </div>
    );
  }

  if (!configuration) {
    return (
      <div className={`${cardClass} space-y-4`}>
        <p role="alert" className="text-sm text-red-600">
          {error || 'Unable to load geographical configuration.'}
        </p>

        <button
          type="button"
          className={primaryButton}
          onClick={() => void loadData()}
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Geographical Assignment
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Connect standardized Service Locations to existing
              Meeting Manager priority queues.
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
                setSuccess('');
                void loadData();
              }}
            >
              Refresh
            </button>
          </div>
        </div>

        <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
          Service Locations are maintained in Branch Settings.
          Manager assignment order is maintained in City Priority.
          This page connects the two without changing historical
          meetings or enabling accountability automation.
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {summary.map((item) => (
          <div key={item.label} className={cardClass}>
            <p className="text-xs font-medium text-slate-500">
              {item.label}
            </p>

            <p className="mt-2 text-2xl font-bold text-slate-900">
              {item.value}
            </p>
          </div>
        ))}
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

      {isOwner && (
        <section className={`${cardClass} space-y-4`}>
          <div>
            <h3 className="font-bold text-slate-900">
              Configure Service Location Mapping
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              Select the geographical area and its assignment city.
              Existing mappings are automatically loaded for editing.
            </p>
          </div>

          {activeLocations.length === 0 && (
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              No active Service Locations. Add or activate a location
              in Branch Settings first.
            </div>
          )}

          {cityKeys.length === 0 && (
            <div className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
              No active city priority queues. Configure City Priority
              before creating geographical mappings.
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Service Location
              </label>

              <SearchableSelect
                options={activeLocations.map((location) => ({
                  value: String(location.id),
                  label: location.tehsilName,
                  description: `${location.districtName}, ${location.stateName}`,
                  searchText: locationLabel(location),
                }))}
                value={serviceLocationId}
                onChange={changeLocation}
                placeholder="Select service location"
                searchPlaceholder="Search tehsil, district or state"
                emptyLabel="No matching service locations"
                ariaLabel="Service Location"
                disabled={saving}
                allowClear
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Meeting Manager Assignment City
              </label>

              <SearchableSelect
                options={[
                  ...new Set([
                    ...cityKeys,
                    ...(cityKey ? [cityKey] : []),
                  ]),
                ].sort().map((key) => ({
                  value: key,
                  label: key,
                  description: `${getQueue(key).length} configured, ${readyCount(key)} eligible`,
                }))}
                value={cityKey}
                onChange={(value) => {
                  setCityKey(value);
                  setError('');
                  setSuccess('');
                }}
                placeholder="Select assignment city"
                searchPlaceholder="Search configured city"
                emptyLabel="No matching assignment cities"
                ariaLabel="Assignment City"
                disabled={saving || !selectedLocation}
                allowClear
              />
            </div>
          </div>

          {selectedMapping && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
              <span className="text-slate-600">
                Existing mapping:
              </span>

              <strong>{selectedMapping.cityKey}</strong>

              <MappingStatus mapping={selectedMapping} />
            </div>
          )}

          {cityKey && (
            <div className="space-y-3 rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold text-slate-900">
                  Assignment Queue — {cityKey}
                </h4>

                <span className="text-sm text-slate-500">
                  {readyCount(cityKey)} eligible manager(s)
                </span>
              </div>

              {readyCount(cityKey) === 0 && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  No eligible manager is available. This mapping
                  will not be available for standardized scheduling
                  until manager readiness is resolved.
                </p>
              )}

              {getQueue(cityKey).map((priority) => {
                const manager = managerMap.get(
                  priority.managerUserId,
                );

                return (
                  <div
                    key={priority.id}
                    className="flex items-start gap-3 rounded-xl border p-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 font-bold text-blue-700">
                      {priority.priority}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-slate-900">
                        {manager?.managerName ||
                          `Unavailable Manager #${priority.managerUserId}`}
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Serving city: {manager?.servingCity || 'Missing'}
                      </p>

                      {!!manager?.issues.length && (
                        <p className="mt-1 text-xs text-amber-700">
                          {manager.issues.join(', ')}
                        </p>
                      )}
                    </div>

                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        manager?.isReady
                          ? 'bg-green-100 text-green-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {manager?.isReady ? 'Eligible' : 'Not Ready'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className={secondaryButton}
              disabled={saving}
              onClick={() => changeLocation('')}
            >
              Clear Selection
            </button>

            <button
              type="button"
              className={primaryButton}
              disabled={
                saving ||
                !selectedLocation?.isActive ||
                !cityKeys.includes(cityKey)
              }
              onClick={() => {
                if (selectedLocation) {
                  void saveMapping(
                    selectedLocation.id,
                    cityKey,
                    true,
                  );
                }
              }}
            >
              {saving
                ? 'Saving...'
                : selectedMapping
                  ? 'Update Mapping'
                  : 'Save Mapping'}
            </button>
          </div>
        </section>
      )}

      <section className={`${cardClass} space-y-4`}>
        <div>
          <h3 className="font-bold text-slate-900">
            Service Location Assignment Directory
          </h3>

          <p className="mt-1 text-sm text-slate-500">
            Review configured mappings and locations requiring setup.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <input
            className={inputClass}
            placeholder="Search location or assignment city"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />

          <select
            className={inputClass}
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(event.target.value as StatusFilter)
            }
          >
            <option value="ALL">All Statuses</option>
            <option value="READY">Ready</option>
            <option value="NOT_READY">Not Ready</option>
            <option value="INACTIVE">Inactive</option>
            {isOwner && (
              <option value="UNMAPPED">Unmapped</option>
            )}
          </select>
        </div>

        <p className="text-sm text-slate-500">
          Showing {filteredMappings.length} mapping(s)
          {isOwner &&
            ` and ${filteredUnmapped.length} unmapped location(s)`}
        </p>

        {filteredMappings.length === 0 &&
          filteredUnmapped.length === 0 && (
            <div className="rounded-xl border border-dashed p-6 text-center text-sm text-slate-500">
              No matching geographical mappings or locations.
            </div>
          )}

        {filteredMappings.map((mapping) => (
          <div
            key={mapping.id}
            className="space-y-3 rounded-xl border border-slate-200 p-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">
                  {mapping.placeName || mapping.tehsilName}
                </p>

                <p className="mt-1 text-xs text-slate-500">
                  {locationLabel(mapping)}
                </p>
              </div>

              <MappingStatus mapping={mapping} />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
              <div>
                <p className="text-xs text-slate-500">
                  Assignment City
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {mapping.cityKey}
                </p>
              </div>

              <div>
                <p className="text-xs text-slate-500">
                  Eligible Managers
                </p>
                <p className="mt-1 text-sm font-bold text-slate-900">
                  {mapping.eligibleManagerCount}
                </p>
              </div>
            </div>

            {!mapping.serviceLocationActive && (
              <p className="text-xs text-amber-700">
                Service Location is inactive in Branch Settings.
              </p>
            )}

            {mapping.isActive &&
              mapping.serviceLocationActive &&
              !mapping.isReady && (
                <p className="text-xs text-amber-700">
                  Review manager eligibility and geographical
                  configuration before using this mapping.
                </p>
              )}

            <p className="text-xs text-slate-500">
              Updated by: {mapping.updatedByName || '—'}
              {mapping.updatedAt &&
                ` · ${new Date(mapping.updatedAt).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                })}`}
            </p>

            {isOwner && (
              <div className="flex flex-wrap justify-end gap-2">
                {mapping.placeId === null &&
                  mapping.serviceLocationActive && (
                    <button
                      type="button"
                      className={secondaryButton}
                      disabled={saving}
                      onClick={() => {
                        changeLocation(
                          String(mapping.serviceLocationId),
                        );
                      }}
                    >
                      Edit Mapping
                    </button>
                  )}

                <button
                  type="button"
                  className={
                    mapping.isActive
                      ? 'rounded-xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50'
                      : primaryButton
                  }
                  disabled={
                    saving ||
                    (!mapping.isActive &&
                      (!mapping.serviceLocationActive ||
                        !cityKeys.includes(mapping.cityKey) ||
                        (mapping.placeId !== null &&
                          !mapping.placeActive)))
                  }
                  onClick={() =>
                    void saveMapping(
                      mapping.serviceLocationId,
                      mapping.cityKey,
                      !mapping.isActive,
                      mapping.placeId,
                    )
                  }
                >
                  {mapping.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            )}
          </div>
        ))}

        {isOwner &&
          filteredUnmapped.map((location) => (
            <div
              key={location.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 p-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-900">
                    {location.tehsilName}
                  </p>

                  <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800">
                    Unmapped
                  </span>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {location.districtName}, {location.stateName}
                </p>
              </div>

              <button
                type="button"
                className={secondaryButton}
                disabled={saving}
                onClick={() => changeLocation(String(location.id))}
              >
                Configure Mapping
              </button>
            </div>
          ))}
      </section>
    </div>
  );
}
