'use client';

import {
  useRef,
  useState,
} from 'react';

import {
  reverseGeocodeShopLocation,
} from '@/lib/solar-mitra/gpsShopPhoto';

type Props = {
  latitude?: string | number | null;
  longitude?: string | number | null;
  address?: string | null;
};

export default function RecordedGpsLocation(
  props: Props,
) {
  const locationKey = JSON.stringify([
    props.latitude,
    props.longitude,
    props.address,
  ]);

  return (
    <LocationDetails
      key={locationKey}
      {...props}
    />
  );
}

function LocationDetails({
  latitude,
  longitude,
  address,
}: Props) {
  const busyRef = useRef(false);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState('');

  const [resolvedAddress, setResolvedAddress] =
    useState('');

  const [resolvedLocality, setResolvedLocality] =
    useState('');

  const lat = Number(latitude);
  const lng = Number(longitude);

  const hasValidCoordinates =
    latitude != null &&
    longitude != null &&
    String(latitude).trim() !== '' &&
    String(longitude).trim() !== '' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    !(lat === 0 && lng === 0);

  const savedAddress =
    String(address || '').trim();

  const isCoordinatesOnly =
    /^[+-]?\d+(\.\d+)?\s*,\s*[+-]?\d+(\.\d+)?$/
      .test(savedAddress);

  const hasSavedGeographicalAddress =
    Boolean(savedAddress) &&
    !isCoordinatesOnly;

  const displayedAddress =
    resolvedAddress ||
    (
      hasSavedGeographicalAddress
        ? savedAddress
        : ''
    );

  const fetchGpsAddress = async () => {
    if (
      !hasValidCoordinates ||
      busyRef.current ||
      resolvedAddress
    ) {
      return;
    }

    busyRef.current = true;
    setLoading(true);
    setError('');

    try {
      const result =
        await reverseGeocodeShopLocation(
          lat,
          lng,
        );

      setResolvedAddress(result.address);
      setResolvedLocality(result.locality);
    } catch (err: any) {
      setError(
        err?.name === 'AbortError'
          ? 'Location lookup timed out. Please retry.'
          : err?.message ||
            'Unable to fetch geographical address.',
      );
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  };

  if (!hasValidCoordinates) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
        No valid GPS coordinates are
        available for this Solar Mitra.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
        <p className="text-xs font-black text-emerald-800">
          📍 Recorded GPS Location
        </p>

        {displayedAddress ? (
          <p className="mt-2 break-words text-sm leading-relaxed text-gray-800">
            {displayedAddress}
          </p>
        ) : (
          <p className="mt-2 text-xs leading-relaxed text-emerald-800">
            GPS coordinates are available.
            Fetch the geographical address
            to verify this recorded location.
          </p>
        )}

        {resolvedLocality && (
          <div className="mt-3 border-t border-emerald-200 pt-2">
            <p className="text-[11px] font-bold uppercase text-emerald-700">
              Area / Locality
            </p>

            <p className="mt-1 text-sm font-semibold text-gray-800">
              {resolvedLocality}
            </p>
          </div>
        )}

        {resolvedAddress && (
          <div className="mt-3 space-y-1 border-t border-emerald-200 pt-2">
            <p className="text-xs text-emerald-700">
              Address fetched from previously
              recorded GPS coordinates.
            </p>

            <p className="text-[11px] text-gray-500">
              For verification only.
              No saved information has
              been changed.
            </p>

            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[10px] text-gray-500 underline"
            >
              Address data: © OpenStreetMap contributors
            </a>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
          <p className="text-[11px] font-bold uppercase text-gray-500">
            Latitude
          </p>

          <p className="mt-1 break-all text-xs font-bold text-gray-900">
            {lat.toFixed(6)}
          </p>
        </div>

        <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
          <p className="text-[11px] font-bold uppercase text-gray-500">
            Longitude
          </p>

          <p className="mt-1 break-all text-xs font-bold text-gray-900">
            {lng.toFixed(6)}
          </p>
        </div>
      </div>

      {!resolvedAddress && (
        <button
          type="button"
          disabled={loading}
          onClick={fetchGpsAddress}
          className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-3 py-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loading && (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          )}

          {loading
            ? 'Fetching GPS Address...'
            : hasSavedGeographicalAddress
              ? '📍 Verify GPS Address'
              : '📍 Fetch GPS Address'}
        </button>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700"
        >
          {error}
        </div>
      )}

      <a
        href={`https://www.google.com/maps?q=${encodeURIComponent(
          `${lat},${lng}`,
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        className="flex w-full items-center justify-center rounded-xl border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs font-bold text-blue-700"
      >
        📍 View Location on Map
      </a>
    </div>
  );
}