'use client';

import SearchableSelect from '../../(app)/meeting-accountability/components/SearchableSelect';

export type MeetingSchedulingLocation = {
  serviceLocationId: number;
  placeId: number | null;
  placeName: string | null;
  tehsilName: string;
  districtName: string;
  stateName: string;
  eligibleManagerCount: number;
};

export type MeetingSchedulingConfiguration = {
  required: boolean;
  locations: MeetingSchedulingLocation[];
};

export function meetingLocationKey(
  location: MeetingSchedulingLocation,
): string {
  return `${location.serviceLocationId}:${location.placeId ?? 0}`;
}

type Props = {
  configuration: MeetingSchedulingConfiguration | null;
  value: string;
  onChange: (value: string) => void;
  loading?: boolean;
  error?: string;
  disabled?: boolean;
  onRetry?: () => void;
};

export default function MeetingLocationSelect({
  configuration,
  value,
  onChange,
  loading = false,
  error = '',
  disabled = false,
  onRetry,
}: Props) {
  const required = configuration?.required === true;
  const locations = configuration?.locations ?? [];

  const options = locations.map((location) => ({
    value: meetingLocationKey(location),
    label: location.placeName || location.tehsilName,
    description: [
      location.placeName ? location.tehsilName : '',
      location.districtName,
      location.stateName,
    ].filter(Boolean).join(', '),
    searchText: [
      location.placeName,
      location.tehsilName,
      location.districtName,
      location.stateName,
    ].filter(Boolean).join(' '),
  }));

  const selected = locations.find(
    (location) => meetingLocationKey(location) === value,
  );

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div>
        <label className="block text-sm font-semibold text-slate-800">
          Meeting Service Location
          {required && (
            <span className="ml-1 text-red-600">*</span>
          )}
        </label>

        <p className="mt-1 text-xs text-slate-500">
          Select the location where the customer meeting
          will take place.
        </p>
      </div>

      <SearchableSelect
        options={options}
        value={value}
        onChange={onChange}
        placeholder="Select meeting location"
        searchPlaceholder="Search city, tehsil, district or state..."
        emptyLabel="No matching configured locations found."
        loading={loading}
        disabled={disabled || !!error || !configuration}
        allowClear={!required}
        ariaLabel="Meeting service location"
      />

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}

          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 block font-semibold underline"
            >
              Retry loading locations
            </button>
          )}
        </div>
      )}

      {!loading && !error && configuration &&
        locations.length === 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            No assignment-ready service locations are configured.
            {required
              ? ' Contact management before scheduling this meeting.'
              : ' Existing manual scheduling remains available.'}
          </div>
        )}

      {value && !selected && configuration && !loading && (
        <p className="text-xs font-medium text-red-600">
          The selected location is no longer available.
          Please select another location.
        </p>
      )}

      {selected && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
          <p className="font-semibold">
            Confirmed service location
          </p>

          <p className="mt-1">
            {[
              selected.placeName,
              selected.tehsilName,
              selected.districtName,
              selected.stateName,
            ].filter(Boolean).join(', ')}
          </p>

          {required && (
            <p className="mt-2">
              The Meeting Manager will be assigned automatically
              according to the configured location priority.
            </p>
          )}
        </div>
      )}

      {!required && configuration && (
        <p className="text-xs text-slate-500">
          Location selection is currently optional.
        </p>
      )}
    </div>
  );
}
