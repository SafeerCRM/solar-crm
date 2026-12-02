
'use client';

import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

const LATEST_VERSION_CODE = 3;
const LATEST_VERSION_NAME = '1.2';

const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.solarcrm.app';

const DISMISS_KEY = 'staff_app_update_v3_dismissed';

export default function StaffAppUpdateNotice() {
  const [updateAvailable, setUpdateAvailable] =
    useState(false);

  const [showPopup, setShowPopup] =
    useState(false);

  const [installedVersion, setInstalledVersion] =
    useState('');

  useEffect(() => {
    let active = true;

    const checkAppVersion = async () => {
      try {
        if (!Capacitor.isNativePlatform()) {
          return;
        }

        if (Capacitor.getPlatform() !== 'android') {
          return;
        }

        const appInfo = await App.getInfo();

        if (appInfo.id !== 'com.solarcrm.app') {
          return;
        }

        const versionCode = Number(appInfo.build);

        if (
          !Number.isInteger(versionCode) ||
          versionCode <= 0
        ) {
          return;
        }

        if (!active) {
          return;
        }

        const needsUpdate =
          versionCode < LATEST_VERSION_CODE;

        setUpdateAvailable(needsUpdate);

        setInstalledVersion(appInfo.version);

        if (!needsUpdate) {
          setShowPopup(false);
          return;
        }

        setShowPopup(
          sessionStorage.getItem(DISMISS_KEY) !== 'true',
        );
      } catch (error) {
        console.warn(
          'Unable to check Solar CRM app version:',
          error,
        );
      }
    };

    void checkAppVersion();

    const resumeListener = App.addListener(
      'appStateChange',
      ({ isActive }) => {
        if (isActive) {
          void checkAppVersion();
        }
      },
    ).catch(() => null);

    return () => {
      active = false;

      void resumeListener.then((listener) => {
        if (listener) {
          void listener.remove();
        }
      });
    };
  }, []);

  const dismissPopup = () => {
    sessionStorage.setItem(DISMISS_KEY, 'true');
    setShowPopup(false);
  };

  if (!updateAvailable) {
    return null;
  }

  return (
    <>
      {/* Persistent update banner */}
      <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="text-2xl">
              📲
            </span>

            <div>
              <p className="text-sm font-bold text-amber-900">
                App Update Available
              </p>

              <p className="mt-0.5 text-xs text-amber-800">
                Update Solar CRM to v{LATEST_VERSION_NAME}
                {' '}for instant meeting notifications.
              </p>
            </div>
          </div>

          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            Update Now
          </a>
        </div>
      </div>

      {/* Update notification popup */}
      {showPopup && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center overflow-y-auto bg-black/60 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="staff-update-title"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">

            <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-blue-100 text-4xl">
              📲
            </div>

            <h2
              id="staff-update-title"
              className="text-2xl font-bold text-gray-900"
            >
              New Update Available!
            </h2>

            <p className="mt-2 text-sm font-semibold text-blue-600">
              Solar CRM — Version {LATEST_VERSION_NAME}
            </p>

            <p className="mt-3 text-sm leading-relaxed text-gray-600">
              Please update your Solar CRM application
              from Google Play to enjoy the latest
              features and improvements.
            </p>

            <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-4 text-left">
              <p className="mb-3 text-sm font-bold text-blue-900">
                What's New
              </p>

              <div className="space-y-3 text-sm text-gray-700">
                <p>
                  ✓ Instant meeting assignment notifications
                </p>

                <p>
                  ✓ Notifications even when the app is
                  closed normally
                </p>

                <p>
                  ✓ Open meetings directly from
                  notifications
                </p>
              </div>
            </div>

            <div className="mt-4 text-xs text-gray-500">
              Installed: v{installedVersion}
              {' · '}
              Latest: v{LATEST_VERSION_NAME}
            </div>

            <a
              href={PLAY_STORE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 block w-full rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white shadow-md transition hover:bg-blue-700"
            >
              Update from Google Play
            </a>

            <button
              type="button"
              onClick={dismissPopup}
              className="mt-3 w-full rounded-xl px-4 py-3 text-sm font-semibold text-gray-500 hover:bg-gray-100"
            >
              Remind Me Later
            </button>
          </div>
        </div>
      )}
    </>
  );
}
