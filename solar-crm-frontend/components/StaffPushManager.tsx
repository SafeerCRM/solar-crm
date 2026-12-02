'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { PushNotifications } from '@capacitor/push-notifications';
import type { PluginListenerHandle } from '@capacitor/core';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

const STAFF_FCM_TOKEN_KEY =
  'staff_fcm_token';

let logoutInProgress = false;

let registrationQueue: Promise<void> =
  Promise.resolve();

async function isStaffNativeApp() {
  if (!Capacitor.isNativePlatform()) {
    return false;
  }

  const appInfo = await App.getInfo();

  return (
    appInfo.id === 'com.solarcrm.app'
  );
}

async function sendDeviceRequest(
  action: 'register' | 'unregister',
  authToken: string,
  fcmToken: string,
) {
  if (!API_BASE_URL) {
    throw new Error(
      'API base URL unavailable',
    );
  }

  const controller = new AbortController();

  const timeout = setTimeout(
    () => controller.abort(),
    5000,
  );

  try {
    const response = await fetch(
      `${API_BASE_URL}/push-notification/staff/${action}`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fcmToken,
          ...(action === 'register'
            ? {
                platform:
                  Capacitor.getPlatform() === 'ios'
                    ? 'IOS'
                    : 'ANDROID',
                deviceId: null,
              }
            : {}),
        }),
        signal: controller.signal,
      },
    );

    if (!response.ok) {
      throw new Error(
        `Staff push ${action} failed: ${response.status}`,
      );
    }
  } finally {
    clearTimeout(timeout);
  }
}

export async function unregisterStaffPushDevice() {
  logoutInProgress = true;

  try {
    if (!(await isStaffNativeApp())) {
      return;
    }

    await registrationQueue.catch(() => {});

    const authToken =
      localStorage.getItem('token');

    const fcmToken =
      localStorage.getItem(
        STAFF_FCM_TOKEN_KEY,
      );

    if (authToken && fcmToken) {
      try {
        await sendDeviceRequest(
          'unregister',
          authToken,
          fcmToken,
        );
      } catch (error) {
        console.warn(
          'Staff push deregistration failed',
          error,
        );
      }
    }

    try {
      await PushNotifications.unregister();
    } catch (error) {
      console.warn(
        'Native push unregister failed',
        error,
      );
    }

    try {
      await PushNotifications
        .removeAllDeliveredNotifications();
    } catch (error) {
      console.warn(
        'Unable to clear staff notifications',
        error,
      );
    }

    localStorage.removeItem(
      STAFF_FCM_TOKEN_KEY,
    );
  } catch (error) {
    console.warn(
      'Staff push logout cleanup failed',
      error,
    );
  }
}

export default function StaffPushManager() {
  useEffect(() => {
    let disposed = false;

    logoutInProgress = false;

    const listeners:
      PluginListenerHandle[] = [];

    const addHandle = async (
      promise: Promise<PluginListenerHandle>,
    ) => {
      const handle = await promise;

      if (disposed) {
        await handle.remove();
      } else {
        listeners.push(handle);
      }
    };

    const setupPush = async () => {
      try {
        if (!(await isStaffNativeApp())) {
          return;
        }

        if (disposed || logoutInProgress) {
          return;
        }

        const authToken =
          localStorage.getItem('token');

        if (!authToken) {
          return;
        }

        let permission =
          await PushNotifications
            .checkPermissions();

        if (
          permission.receive === 'prompt' ||
          permission.receive ===
            'prompt-with-rationale'
        ) {
          permission =
            await PushNotifications
              .requestPermissions();
        }

        if (
          disposed ||
          logoutInProgress ||
          permission.receive !== 'granted'
        ) {
          return;
        }

        await addHandle(
          PushNotifications.addListener(
            'registration',
            (token) => {
              if (
                disposed ||
                logoutInProgress
              ) {
                return;
              }

              registrationQueue =
                registrationQueue
                  .catch(() => {})
                  .then(async () => {
                    if (
                      disposed ||
                      logoutInProgress ||
                      localStorage.getItem(
                        'token',
                      ) !== authToken
                    ) {
                      return;
                    }

                    const previousToken =
                      localStorage.getItem(
                        STAFF_FCM_TOKEN_KEY,
                      );

                    localStorage.setItem(
                      STAFF_FCM_TOKEN_KEY,
                      token.value,
                    );

                    if (
                      previousToken &&
                      previousToken !== token.value
                    ) {
                      try {
                        await sendDeviceRequest(
                          'unregister',
                          authToken,
                          previousToken,
                        );
                      } catch (error) {
                        console.warn(
                          'Previous staff token cleanup failed',
                          error,
                        );
                      }
                    }

                    if (
                      disposed ||
                      logoutInProgress ||
                      localStorage.getItem(
                        'token',
                      ) !== authToken
                    ) {
                      return;
                    }

                    await sendDeviceRequest(
                      'register',
                      authToken,
                      token.value,
                    );
                  })
                  .catch((error) => {
                    console.error(
                      'Staff push registration failed',
                      error,
                    );
                  });
            },
          ),
        );

        await addHandle(
          PushNotifications.addListener(
            'registrationError',
            () => {
              console.warn(
                'Native staff push registration failed',
              );
            },
          ),
        );

        await addHandle(
          PushNotifications.addListener(
            'pushNotificationActionPerformed',
            (action) => {
              if (
                disposed ||
                logoutInProgress ||
                localStorage.getItem(
                  'token',
                ) !== authToken
              ) {
                return;
              }

              const data =
                action.notification.data || {};

              if (
  data.relatedEntityType !== 'MEETING' ||
  ![
    'MEETING_MANAGER_ASSIGNMENT',
    'MEETING_FOLLOWUP_REMINDER',
  ].includes(data.eventType)
) {
  return;
}

              try {
                const storedUser =
                  JSON.parse(
                    localStorage.getItem(
                      'user',
                    ) || '{}',
                  );

                const currentUserId =
                  Number(
                    storedUser.id ||
                    storedUser.userId ||
                    0,
                  );

                const recipientUserId =
                  Number(
                    data.recipientUserId,
                  );

                const meetingId =
                  Number(
                    data.relatedEntityId,
                  );

                  const followUpId =
  Number(data.followUpId || 0);

                if (
                  !currentUserId ||
                  currentUserId !==
                    recipientUserId ||
                  !Number.isInteger(
                    meetingId,
                  ) ||
                  meetingId <= 0
                ) {
                  return;
                }

                if (
  data.eventType ===
  'MEETING_FOLLOWUP_REMINDER'
) {
  if (
    !Number.isInteger(followUpId) ||
    followUpId <= 0
  ) {
    return;
  }

  window.location.href =
    `/followup/${followUpId}`;

  return;
}

window.location.href =
  `/meeting/${meetingId}`;
              } catch {
                console.warn(
                  'Unable to open meeting notification',
                );
              }
            },
          ),
        );

        await addHandle(
          PushNotifications.addListener(
            'pushNotificationReceived',
            () => {
              console.info(
                'Staff push notification received',
              );
            },
          ),
        );

        if (
          !disposed &&
          !logoutInProgress
        ) {
          await PushNotifications.register();
        }
      } catch (error) {
        console.error(
          'Staff push setup failed',
          error,
        );
      }
    };

    void setupPush();

    return () => {
      disposed = true;

      for (const listener of listeners) {
        void listener.remove();
      }
    };
  }, []);

  return null;
}