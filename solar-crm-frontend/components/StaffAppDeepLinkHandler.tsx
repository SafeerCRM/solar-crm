"use client";

import { useEffect } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "next/navigation";

let lastHandledUrl = "";
let lastHandledAt = 0;
let lastProcessedLaunchUrl = "";

export default function StaffAppDeepLinkHandler() {
  const router = useRouter();

  useEffect(() => {
    if (
      !Capacitor.isNativePlatform() ||
      Capacitor.getPlatform() !== "android"
    ) {
      return;
    }

    let cancelled = false;

    let listenerHandle: Awaited<
      ReturnType<typeof App.addListener>
    > | null = null;

    const handleDeepLink = (url: string) => {
      if (cancelled) return;

      let parsedUrl: URL;

      try {
        parsedUrl = new URL(url);
      } catch {
        return;
      }

      if (
        parsedUrl.origin !==
        "https://solar-crm-frontend.vercel.app"
      ) {
        return;
      }

      const destination = parsedUrl.pathname;

      const isAllowedRoute =
        /^\/(meeting|trading-meeting)\/[1-9]\d*$/.test(
          destination,
        );

      if (!isAllowedRoute) {
        return;
      }

      const now = Date.now();

      if (
        url === lastHandledUrl &&
        now - lastHandledAt < 5000
      ) {
        return;
      }

      lastHandledUrl = url;
      lastHandledAt = now;

      const token =
        localStorage.getItem("token") ||
        localStorage.getItem("authToken") ||
        localStorage.getItem("accessToken") ||
        sessionStorage.getItem("token");

      const user = localStorage.getItem("user");

      const target =
        token && user
          ? destination
          : `/?next=${encodeURIComponent(destination)}`;

      const currentUrl =
        window.location.pathname +
        window.location.search;

      if (currentUrl === target) {
        return;
      }

      router.replace(target);
    };

    const initializeStaffDeepLinks = async () => {
      try {
        const info = await App.getInfo();

        if (
          cancelled ||
          info.id !== "com.solarcrm.app"
        ) {
          return;
        }

        const handle = await App.addListener(
          "appUrlOpen",
          ({ url }) => {
            handleDeepLink(url);
          },
        );

        if (cancelled) {
          await handle.remove();
          return;
        }

        listenerHandle = handle;

        const launchResult = await App.getLaunchUrl();

        if (
          !cancelled &&
          launchResult?.url &&
          launchResult.url !== lastProcessedLaunchUrl
        ) {
          lastProcessedLaunchUrl = launchResult.url;

          handleDeepLink(launchResult.url);
        }
      } catch (error) {
        console.error(
          "Staff App deep-link initialization failed:",
          error,
        );
      }
    };

    void initializeStaffDeepLinks();

    return () => {
      cancelled = true;

      if (listenerHandle) {
        void listenerHandle.remove();
      }
    };
  }, [router]);

  return null;
}