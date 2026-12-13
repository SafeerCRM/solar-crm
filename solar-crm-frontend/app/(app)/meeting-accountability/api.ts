import axios from 'axios';

import {
  getAuthHeaders,
} from '@/lib/authHeaders';

const backendUrl =
  process.env.NEXT_PUBLIC_API_BASE_URL;

export const accountabilityApi =
  axios.create({
    baseURL:
      `${backendUrl}/meeting-accountability`,
  });

accountabilityApi.interceptors.request.use(
  (config) => {
    const headers = getAuthHeaders();

    for (const [key, value] of Object.entries(headers)) {
      config.headers.set(key, value);
    }

    return config;
  },
);

export function getAccountabilityError(
  error: unknown,
): string {
  if (axios.isAxiosError(error)) {
    const message =
      error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    return error.message ||
      'Unable to complete the request';
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Something went wrong. Please try again.';
}