'use client';

import { useCallback, useEffect, useState } from 'react';
import { getAuthHeaders } from '@/lib/authHeaders';
import type {
  MeetingSchedulingConfiguration,
} from './MeetingLocationSelect';

export default function useMeetingSchedulingLocations() {
  const [configuration, setConfiguration] =
    useState<MeetingSchedulingConfiguration | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/meeting-accountability/geography/scheduling-locations`,
        {
          headers: getAuthHeaders(),
          cache: 'no-store',
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          'Unable to load meeting service locations',
        );
      }

      if (
        typeof data?.required !== 'boolean' ||
        !Array.isArray(data?.locations)
      ) {
        throw new Error(
          'Invalid meeting location configuration',
        );
      }

      setConfiguration(data);
    } catch (err) {
      setConfiguration(null);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load meeting service locations',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  return {
    configuration,
    loading,
    error,
    reload,
  };
}
