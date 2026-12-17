'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import SearchableSelect from '../../meeting-accountability/components/SearchableSelect';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type LocationOption = {
  code: number;
  name: string;
};

type Geography = {
  stateCode: string;
  districtCode: string;
  tehsilCode: string;
};

type LocationDetails = {
  stateCode?: number | null;
  stateName?: string | null;
  districtCode?: number | null;
  districtName?: string | null;
  tehsilName?: string | null;
};

type Branch = LocationDetails & {
  id: number;
  name: string;
  code?: string | null;
  city?: string | null;
  address?: string | null;
  isActive: boolean;
  locationTehsilCode?: number | null;
};

type ServiceLocation = LocationDetails & {
  id: number;
  tehsilCode: number;
  isActive: boolean;
};

type BranchForm = {
  name: string;
  code: string;
  city: string;
  address: string;
  isActive: boolean;
};

const emptyGeography = (): Geography => ({
  stateCode: '',
  districtCode: '',
  tehsilCode: '',
});

const emptyBranch = (): BranchForm => ({
  name: '',
  code: '',
  city: '',
  address: '',
  isActive: true,
});

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50';

const cardClass =
  'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5';

function authConfig() {
  const token = localStorage.getItem('token');

  return {
    headers: token
      ? { Authorization: `Bearer ${token}` }
      : {},
  };
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    if (error.response?.status === 403) {
      return 'You do not have permission to perform this action.';
    }
  }

  return 'Unable to complete the request. Please try again.';
}

function useLocationOptions(
  endpoint: string,
  enabled: boolean,
) {
  const [options, setOptions] =
    useState<LocationOption[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [loadedEndpoint, setLoadedEndpoint] =
    useState('');

  useEffect(() => {
    let cancelled = false;

    setOptions([]);
    setError('');
    setLoadedEndpoint('');

    if (!enabled) {
      setLoading(false);
      return;
    }

    setLoading(true);

    axios
      .get(
        `${API_BASE_URL}/project/location-master/${endpoint}`,
        authConfig(),
      )
      .then((res) => {
        if (!cancelled) {
          setOptions(
            Array.isArray(res.data) ? res.data : [],
          );
          setLoadedEndpoint(endpoint);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [endpoint, enabled, retry]);

  return {
    options:
      loadedEndpoint === endpoint ? options : [],
    loading:
      enabled &&
      (loading || (!error && loadedEndpoint !== endpoint)),
    error,
    retry: () => setRetry((v) => v + 1),
  };
}

function GeographySelect({
  value,
  onChange,
  disabled = false,
  filterMode = false,
}: {
  value: Geography;
  onChange: (value: Geography) => void;
  disabled?: boolean;
  filterMode?: boolean;
}) {
  const states = useLocationOptions('states', true);

  const districts = useLocationOptions(
    `districts?stateCode=${encodeURIComponent(value.stateCode)}`,
    Boolean(value.stateCode),
  );

  const tehsils = useLocationOptions(
    `tehsils?districtCode=${encodeURIComponent(value.districtCode)}`,
    Boolean(value.districtCode),
  );

  const fields = [
    {
      key: 'stateCode' as const,
      label: 'State',
      source: states,
      disabled: false,
      change: (stateCode: string) =>
        onChange({
          stateCode,
          districtCode: '',
          tehsilCode: '',
        }),
    },
    {
      key: 'districtCode' as const,
      label: 'District',
      source: districts,
      disabled: !value.stateCode,
      change: (districtCode: string) =>
        onChange({
          ...value,
          districtCode,
          tehsilCode: '',
        }),
    },
    {
      key: 'tehsilCode' as const,
      label: 'Tehsil',
      source: tehsils,
      disabled: !value.districtCode,
      change: (tehsilCode: string) =>
        onChange({ ...value, tehsilCode }),
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-3">
      {fields.map((field) => (
        <div key={field.key} className="min-w-0">
          <p className="mb-1.5 text-xs font-semibold text-slate-600">
            {field.label}
          </p>

          <SearchableSelect
            value={value[field.key]}
            onChange={field.change}
            options={field.source.options.map((item) => ({
              value: String(item.code),
              label: item.name,
              searchText: String(item.code),
            }))}
            placeholder={
              filterMode
                ? `All ${field.label}s`
                : `Select ${field.label}`
            }
            searchPlaceholder={`Search ${field.label.toLowerCase()}...`}
            ariaLabel={field.label}
            loading={field.source.loading}
            disabled={
              disabled ||
              field.disabled ||
              Boolean(field.source.error)
            }
            allowClear
          />

          {field.source.error && !field.disabled && (
            <div className="mt-1 text-xs text-red-600">
              Unable to load {field.label.toLowerCase()}s.
              <button
                type="button"
                className="ml-2 font-semibold underline"
                onClick={field.source.retry}
              >
                Retry
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function Stat({
  label,
  value,
  color = 'text-slate-900',
}: {
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold text-slate-500">
        {label}
      </p>
      <p className={`mt-2 text-2xl font-bold ${color}`}>
        {value}
      </p>
    </div>
  );
}

function StatusBadge({ active }: { active: boolean }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        active
          ? 'bg-emerald-50 text-emerald-700'
          : 'bg-slate-100 text-slate-600'
      }`}
    >
      {active ? 'Active' : 'Inactive'}
    </span>
  );
}

function locationLabel(row: LocationDetails) {
  return [
    row.tehsilName,
    row.districtName,
    row.stateName,
  ]
    .filter(Boolean)
    .join(' / ');
}

function matchesGeography(
  row: LocationDetails,
  tehsilCode: number | null | undefined,
  filter: Geography,
) {
  return (
    (!filter.stateCode ||
      String(row.stateCode) === filter.stateCode) &&
    (!filter.districtCode ||
      String(row.districtCode) === filter.districtCode) &&
    (!filter.tehsilCode ||
      String(tehsilCode) === filter.tehsilCode)
  );
}

export default function BranchSettingsPage() {
  const [tab, setTab] =
    useState<'branches' | 'locations'>('branches');

  const [branches, setBranches] = useState<Branch[]>([]);
  const [locations, setLocations] =
    useState<ServiceLocation[]>([]);

  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [branchEditor, setBranchEditor] = useState(false);
  const [editingId, setEditingId] =
    useState<number | null>(null);

  const [branchForm, setBranchForm] =
    useState<BranchForm>(emptyBranch);

  const [branchGeo, setBranchGeo] =
    useState<Geography>(emptyGeography);

  const [locationEditor, setLocationEditor] =
    useState(false);

  const [serviceGeo, setServiceGeo] =
    useState<Geography>(emptyGeography);

  const [branchSearch, setBranchSearch] = useState('');
  const [branchStatus, setBranchStatus] = useState('ALL');
  const [mappingStatus, setMappingStatus] = useState('ALL');

  const [branchFilterGeo, setBranchFilterGeo] =
    useState<Geography>(emptyGeography);

  const [locationSearch, setLocationSearch] = useState('');
  const [locationStatus, setLocationStatus] =
    useState('ALL');

  const [locationFilterGeo, setLocationFilterGeo] =
    useState<Geography>(emptyGeography);

  async function refreshData() {
    setLoading(true);
    setError('');

    try {
      const [branchRes, locationRes] = await Promise.all([
        axios.get(
          `${API_BASE_URL}/project/branch-settings`,
          authConfig(),
        ),
        axios.get(
          `${API_BASE_URL}/project/service-locations`,
          authConfig(),
        ),
      ]);

      setBranches(
        Array.isArray(branchRes.data)
          ? branchRes.data
          : [],
      );

      setLocations(
        Array.isArray(locationRes.data)
          ? locationRes.data
          : [],
      );

      setLoaded(true);
    } catch (err) {
      setError(errorMessage(err));
      setLoaded(false);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshData();
  }, []);

  function openNewBranch() {
    setEditingId(null);
    setBranchForm(emptyBranch());
    setBranchGeo(emptyGeography());
    setBranchEditor(true);
    setError('');
    setSuccess('');
  }

  function editBranch(branch: Branch) {
    setEditingId(branch.id);

    setBranchForm({
      name: branch.name,
      code: branch.code || '',
      city: branch.city || '',
      address: branch.address || '',
      isActive: branch.isActive === true,
    });

    setBranchGeo({
      stateCode: String(branch.stateCode ?? ''),
      districtCode: String(branch.districtCode ?? ''),
      tehsilCode: String(branch.locationTehsilCode ?? ''),
    });

    setBranchEditor(true);
    setError('');
    setSuccess('');

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function saveBranch() {
    if (saving) return;

    setError('');
    setSuccess('');

    if (!branchForm.name.trim()) {
      setError('Branch name is required.');
      return;
    }

    if (
      (branchGeo.stateCode || branchGeo.districtCode) &&
      !branchGeo.tehsilCode
    ) {
      setError('Please complete the geographical selection.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        ...branchForm,
        name: branchForm.name.trim(),
        locationTehsilCode: branchGeo.tehsilCode
          ? Number(branchGeo.tehsilCode)
          : null,
      };

      if (editingId !== null) {
        await axios.patch(
          `${API_BASE_URL}/project/branch-settings/${editingId}`,
          payload,
          authConfig(),
        );
      } else {
        await axios.post(
          `${API_BASE_URL}/project/branch`,
          payload,
          authConfig(),
        );
      }

      setSuccess(
        editingId !== null
          ? 'Branch updated successfully.'
          : 'Branch added successfully.',
      );

      setBranchEditor(false);
      setEditingId(null);
      await refreshData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleBranch(branch: Branch) {
    if (saving) return;

    const nextStatus = !branch.isActive;

    if (
      !window.confirm(
        `${nextStatus ? 'Activate' : 'Deactivate'} ${branch.name}? Existing records will be retained.`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.patch(
        `${API_BASE_URL}/project/branch-settings/${branch.id}`,
        { isActive: nextStatus },
        authConfig(),
      );

      setSuccess(
        `Branch ${nextStatus ? 'activated' : 'deactivated'} successfully.`,
      );

      await refreshData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const existingServiceLocation = locations.find(
    (row) =>
      String(row.tehsilCode) === serviceGeo.tehsilCode,
  );

  async function saveServiceLocation() {
    if (saving) return;

    setError('');
    setSuccess('');

    if (!serviceGeo.tehsilCode) {
      setError('Please select a state, district and tehsil.');
      return;
    }

    if (existingServiceLocation?.isActive) {
      setError('This service location is already active.');
      return;
    }

    setSaving(true);

    try {
      await axios.post(
        `${API_BASE_URL}/project/service-locations`,
        { tehsilCode: Number(serviceGeo.tehsilCode) },
        authConfig(),
      );

      setSuccess(
        existingServiceLocation
          ? 'Service location reactivated successfully.'
          : 'Service location added successfully.',
      );

      setLocationEditor(false);
      setServiceGeo(emptyGeography());
      await refreshData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function toggleServiceLocation(
    location: ServiceLocation,
  ) {
    if (saving) return;

    const nextStatus = !location.isActive;

    if (
      !window.confirm(
        `${nextStatus ? 'Activate' : 'Deactivate'} service location ${location.tehsilName}?`,
      )
    ) {
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.patch(
        `${API_BASE_URL}/project/service-locations/${location.id}`,
        { isActive: nextStatus },
        authConfig(),
      );

      setSuccess(
        `Service location ${nextStatus ? 'activated' : 'deactivated'} successfully.`,
      );

      await refreshData();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const mappedCount = branches.filter(
    (row) => row.locationTehsilCode != null,
  ).length;

  const activeBranchCount = branches.filter(
    (row) => row.isActive === true,
  ).length;

  const activeLocationCount = locations.filter(
    (row) => row.isActive === true,
  ).length;

  const filteredBranches = branches.filter((row) => {
    const search = [
      row.name,
      row.code,
      row.city,
      row.address,
      locationLabel(row),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return (
      search.includes(branchSearch.trim().toLowerCase()) &&
      (branchStatus === 'ALL' ||
        (branchStatus === 'ACTIVE'
          ? row.isActive === true
          : row.isActive !== true)) &&
      (mappingStatus === 'ALL' ||
        (mappingStatus === 'MAPPED'
          ? row.locationTehsilCode != null
          : row.locationTehsilCode == null)) &&
      matchesGeography(
        row,
        row.locationTehsilCode,
        branchFilterGeo,
      )
    );
  });

  const filteredLocations = locations.filter((row) => {
    return (
      locationLabel(row)
        .toLowerCase()
        .includes(locationSearch.trim().toLowerCase()) &&
      (locationStatus === 'ALL' ||
        (locationStatus === 'ACTIVE'
          ? row.isActive === true
          : row.isActive !== true)) &&
      matchesGeography(
        row,
        row.tehsilCode,
        locationFilterGeo,
      )
    );
  });

  return (
    <div className="mx-auto max-w-7xl space-y-5 pb-10 text-slate-800">
      <div className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              Branch Settings
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Manage company offices and geographical service coverage.
            </p>
          </div>

          <button
            type="button"
            className={secondaryButton}
            disabled={loading || saving}
            onClick={() => void refreshData()}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          {([
            ['branches', 'Company Branches'],
            ['locations', 'Service Locations'],
          ] as const).map(([key, label]) => (
            <button
              type="button"
              key={key}
              disabled={saving}
              onClick={() => {
                setTab(key);
                setError('');
                setSuccess('');
              }}
              className={`rounded-lg px-2 py-3 text-sm font-semibold ${
                tab === key
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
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
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          {success}
        </div>
      )}

      {loading && !loaded ? (
        <div className={cardClass}>
          Loading Branch Settings...
        </div>
      ) : !loaded ? (
        <div className={cardClass}>
          <p className="mb-3 text-sm text-slate-600">
            Branch Settings could not be loaded.
          </p>
          <button
            className={secondaryButton}
            onClick={() => void refreshData()}
          >
            Retry
          </button>
        </div>
      ) : tab === 'branches' ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Stat label="Total Branches" value={branches.length} />
            <Stat label="Active" value={activeBranchCount} color="text-emerald-700" />
            <Stat label="Inactive" value={branches.length - activeBranchCount} />
            <Stat label="Mapped" value={mappedCount} color="text-blue-700" />
            <Stat label="Unmapped" value={branches.length - mappedCount} color="text-amber-700" />
          </div>

          <div className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">
                  Company Branches
                </h2>
                <p className="text-sm text-slate-500">
                  Actual company offices and their geographical mapping.
                </p>
              </div>

              <button
                type="button"
                className={primaryButton}
                disabled={saving || loading}
                onClick={openNewBranch}
              >
                + Add Branch
              </button>
            </div>

            {branchEditor && (
              <div className="mt-5 space-y-4 rounded-2xl border border-blue-200 bg-slate-50 p-4">
                <h3 className="font-bold">
                  {editingId !== null
                    ? `Edit Branch #${editingId}`
                    : 'Add Company Branch'}
                </h3>

                <div className="grid gap-3 sm:grid-cols-2">
                  {([
                    ['name', 'Branch Name *'],
                    ['code', 'Branch Code'],
                    ['city', 'City / Town'],
                    ['address', 'Address'],
                  ] as const).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                        {label}
                      </span>

                      <input
                        className={inputClass}
                        value={branchForm[field]}
                        disabled={saving}
                        onChange={(e) =>
                          setBranchForm((previous) => ({
                            ...previous,
                            [field]: e.target.value,
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>

                <div>
                  <h4 className="mb-2 text-sm font-bold">
                    Geographical Mapping
                  </h4>

                  <GeographySelect
                    value={branchGeo}
                    onChange={setBranchGeo}
                    disabled={saving}
                  />

                  <p className="mt-2 text-xs text-slate-500">
                    Existing city and address values are retained independently of geographical mapping.
                  </p>
                </div>

                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={branchForm.isActive}
                    disabled={saving}
                    onChange={(e) =>
                      setBranchForm((previous) => ({
                        ...previous,
                        isActive: e.target.checked,
                      }))
                    }
                  />
                  Active branch
                </label>

                <div className="flex flex-wrap gap-2">
                  <button
                    className={primaryButton}
                    disabled={saving || loading}
                    onClick={() => void saveBranch()}
                  >
                    {saving
                      ? 'Saving...'
                      : editingId !== null
                        ? 'Save Changes'
                        : 'Create Branch'}
                  </button>

                  <button
                    className={secondaryButton}
                    disabled={saving}
                    onClick={() => setBranchEditor(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className={`${cardClass} space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">Filter Branches</h2>
              <button
                className="text-sm font-semibold text-blue-600"
                onClick={() => {
                  setBranchSearch('');
                  setBranchStatus('ALL');
                  setMappingStatus('ALL');
                  setBranchFilterGeo(emptyGeography());
                }}
              >
                Clear Filters
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <input
                className={inputClass}
                placeholder="Search branch, city, code..."
                value={branchSearch}
                onChange={(e) => setBranchSearch(e.target.value)}
              />

              <select
                className={inputClass}
                value={branchStatus}
                onChange={(e) => setBranchStatus(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>

              <select
                className={inputClass}
                value={mappingStatus}
                onChange={(e) => setMappingStatus(e.target.value)}
              >
                <option value="ALL">All Mapping Statuses</option>
                <option value="MAPPED">Mapped</option>
                <option value="UNMAPPED">Unmapped</option>
              </select>
            </div>

            <GeographySelect
              value={branchFilterGeo}
              onChange={setBranchFilterGeo}
              filterMode
            />
          </div>

          <div className={`${cardClass} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">
                Branch Register
              </h2>
              <span className="text-sm text-slate-500">
                Showing {filteredBranches.length} of {branches.length}
              </span>
            </div>

            {filteredBranches.map((branch) => (
              <div
                key={branch.id}
                className="flex flex-col gap-4 rounded-xl border border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="break-words font-bold">
                      {branch.name}
                    </h3>

                    <StatusBadge active={branch.isActive === true} />

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        branch.locationTehsilCode != null
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {branch.locationTehsilCode != null
                        ? 'Mapped'
                        : 'Unmapped'}
                    </span>
                  </div>

                  <p className="mt-1 text-xs text-slate-500">
                    ID: {branch.id} · Code: {branch.code || '—'} · City: {branch.city || '—'}
                  </p>

                  {branch.address && (
                    <p className="mt-1 break-words text-sm text-slate-600">
                      {branch.address}
                    </p>
                  )}

                  <p className="mt-2 break-words text-sm font-medium text-slate-700">
                    {locationLabel(branch) || 'Geographical location not configured'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    className={secondaryButton}
                    disabled={saving || loading}
                    onClick={() => editBranch(branch)}
                  >
                    Edit / Map
                  </button>

                  <button
                    className={secondaryButton}
                    disabled={saving || loading || branchEditor}
                    onClick={() => void toggleBranch(branch)}
                  >
                    {branch.isActive ? 'Deactivate' : 'Activate'}
                  </button>
                </div>
              </div>
            ))}

            {filteredBranches.length === 0 && (
              <p className="py-8 text-center text-sm text-slate-500">
                No branches match the selected filters.
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Configured Locations" value={locations.length} />
            <Stat label="Active Locations" value={activeLocationCount} color="text-emerald-700" />
            <Stat label="Inactive Locations" value={locations.length - activeLocationCount} />
          </div>

          <div className={cardClass}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">
                  Service Locations
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Configure areas where the company provides services, independently of office branches.
                </p>
              </div>

              <button
                className={primaryButton}
                disabled={saving || loading}
                onClick={() => {
                  setServiceGeo(emptyGeography());
                  setLocationEditor(true);
                  setError('');
                  setSuccess('');
                }}
              >
                + Add Service Location
              </button>
            </div>

            {locationEditor && (
              <div className="mt-5 space-y-4 rounded-2xl border border-blue-200 bg-slate-50 p-4">
                <h3 className="font-bold">
                  Configure Service Location
                </h3>

                <GeographySelect
                  value={serviceGeo}
                  onChange={setServiceGeo}
                  disabled={saving}
                />

                {existingServiceLocation && (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                    {existingServiceLocation.isActive
                      ? 'This location is already configured and active.'
                      : 'This location already exists but is inactive. Saving will reactivate it.'}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    className={primaryButton}
                    disabled={
                      saving ||
                      loading ||
                      !serviceGeo.tehsilCode ||
                      existingServiceLocation?.isActive === true
                    }
                    onClick={() => void saveServiceLocation()}
                  >
                    {saving
                      ? 'Saving...'
                      : existingServiceLocation
                        ? 'Reactivate Location'
                        : 'Add Service Location'}
                  </button>

                  <button
                    className={secondaryButton}
                    disabled={saving}
                    onClick={() => setLocationEditor(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className={`${cardClass} space-y-4`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">
                Filter Service Locations
              </h2>
              <button
                className="text-sm font-semibold text-blue-600"
                onClick={() => {
                  setLocationSearch('');
                  setLocationStatus('ALL');
                  setLocationFilterGeo(emptyGeography());
                }}
              >
                Clear Filters
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <input
                className={inputClass}
                placeholder="Search state, district, tehsil..."
                value={locationSearch}
                onChange={(e) => setLocationSearch(e.target.value)}
              />

              <select
                className={inputClass}
                value={locationStatus}
                onChange={(e) => setLocationStatus(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>

            <GeographySelect
              value={locationFilterGeo}
              onChange={setLocationFilterGeo}
              filterMode
            />
          </div>

          <div className={`${cardClass} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold">
                Service Location Register
              </h2>
              <span className="text-sm text-slate-500">
                Showing {filteredLocations.length} of {locations.length}
              </span>
            </div>

            {filteredLocations.map((location) => (
              <div
                key={location.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold">
                      {location.tehsilName}
                    </h3>
                    <StatusBadge active={location.isActive} />
                  </div>

                  <p className="mt-1 text-sm text-slate-600">
                    {location.districtName} / {location.stateName}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Location ID: {location.id} · Tehsil Code: {location.tehsilCode}
                  </p>
                </div>

                <button
                  className={secondaryButton}
                  disabled={saving || loading}
                  onClick={() => void toggleServiceLocation(location)}
                >
                  {location.isActive ? 'Deactivate' : 'Activate'}
                </button>
              </div>
            ))}

            {filteredLocations.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-300 py-10 text-center">
                <p className="font-semibold text-slate-700">
                  {locations.length === 0
                    ? 'No service locations configured'
                    : 'No matching service locations'}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {locations.length === 0
                    ? 'Add a service location to begin configuring coverage.'
                    : 'Try changing or clearing the selected filters.'}
                </p>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
