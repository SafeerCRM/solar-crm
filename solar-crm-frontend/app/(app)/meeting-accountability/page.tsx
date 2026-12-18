'use client';

import { useEffect, useState } from 'react';
import SettingsTab from './components/SettingsTab';
import CityPriorityTab from './components/CityPriorityTab';
import GeographicalAssignmentTab from './components/GeographicalAssignmentTab';
import OverviewTab from './components/OverviewTab';
import AssignmentsTab from './components/AssignmentsTab';
import UnresolvedTab from './components/UnresolvedTab';
import RejectionReviewTab from './components/RejectionReviewTab';
import PenaltiesTab from './components/PenaltiesTab';
import PerformanceTab from './components/PerformanceTab';

type AccountabilityTab =
  | 'OVERVIEW'
  | 'ASSIGNMENTS'
  | 'UNRESOLVED'
  | 'REJECTION_REVIEW'
  | 'PENALTIES'
  | 'PERFORMANCE'
  | 'CITY_PRIORITY'
  | 'GEOGRAPHICAL_ASSIGNMENT'
  | 'SETTINGS';

const TABS: {
  key: AccountabilityTab;
  label: string;
  ownerOnly?: boolean;
}[] = [
  {
    key: 'OVERVIEW',
    label: 'Overview',
  },
  {
    key: 'ASSIGNMENTS',
    label: 'Assignment Tracking',
  },
  {
    key: 'UNRESOLVED',
    label: 'Unresolved Assignments',
  },
  {
    key: 'REJECTION_REVIEW',
    label: 'Rejection Review',
  },
  {
    key: 'PENALTIES',
    label: 'Penalties',
    ownerOnly: true,
  },
  {
    key: 'PERFORMANCE',
    label: 'Performance & Ratings',
  },
  {
    key: 'CITY_PRIORITY',
    label: 'City Priority',
  },
  {
    key: 'GEOGRAPHICAL_ASSIGNMENT',
    label: 'Geographical Assignment',
  },
  {
    key: 'SETTINGS',
    label: 'Settings',
  },
];

export default function MeetingAccountabilityPage() {
  const [activeTab, setActiveTab] =
    useState<AccountabilityTab>('OVERVIEW');

    const [currentUserRoles, setCurrentUserRoles] =
  useState<string[]>([]);

const [authReady, setAuthReady] =
  useState(false);

useEffect(() => {
  try {
    const storedUser =
      localStorage.getItem('user');

    if (storedUser) {
      const parsed = JSON.parse(storedUser);

      setCurrentUserRoles(
        Array.isArray(parsed?.roles)
          ? parsed.roles
          : [],
      );
    }
  } catch (error) {
    console.error(
      'Unable to read current user roles',
      error,
    );
  } finally {
    setAuthReady(true);
  }
}, []);

const isOwner =
  currentUserRoles.includes('OWNER');

const canAccess =
  isOwner ||
  currentUserRoles.includes('MARKETING_HEAD') ||
  currentUserRoles.includes('MEETING_ASSISTANT');

if (!authReady) {
  return (
    <div className="p-6 text-sm text-slate-500">
      Loading Meeting Manager Accountability...
    </div>
  );
}

if (!canAccess) {
  return (
    <div className="p-6">
      <div className="rounded-xl border border-red-200 bg-red-50 p-5">
        <h2 className="font-semibold text-red-700">
          Access Restricted
        </h2>

        <p className="mt-2 text-sm text-red-600">
          You do not have permission to access
          Meeting Manager Accountability.
        </p>
      </div>
    </div>
  );
}

  return (
    <div className="min-h-screen space-y-5 p-3 sm:p-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
          Meeting Manager Accountability
        </h1>

        <p className="mt-2 text-sm text-slate-500">
          Manage meeting assignments, response
          deadlines, daily activity, performance,
          city priorities and accountability rules.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="flex min-w-max gap-2">
          {TABS.filter(
  (tab) => !tab.ownerOnly || isOwner,
).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setActiveTab(tab.key)
              }
              className={`whitespace-nowrap rounded-xl px-4 py-3 text-sm font-semibold transition ${
                activeTab === tab.key
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

  {activeTab === 'OVERVIEW' ? (
  <OverviewTab />
) : activeTab === 'ASSIGNMENTS' ? (
  <AssignmentsTab />
) : activeTab === 'UNRESOLVED' ? (
  <UnresolvedTab />
) : activeTab === 'REJECTION_REVIEW' ? (
  <RejectionReviewTab />
) : activeTab === 'PENALTIES' && isOwner ? (
  <PenaltiesTab />
) : activeTab === 'PERFORMANCE' ? (

  <PerformanceTab />

) : activeTab === 'SETTINGS' ? (
  <SettingsTab isOwner={isOwner} />
) : activeTab === 'GEOGRAPHICAL_ASSIGNMENT' ? (
  <GeographicalAssignmentTab isOwner={isOwner} />
) : activeTab === 'CITY_PRIORITY' ? (
  <CityPriorityTab isOwner={isOwner} />
) : (
  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <h2 className="text-lg font-semibold text-slate-900">
      {
        TABS.find(
          (tab) => tab.key === activeTab,
        )?.label
      }
    </h2>

    <p className="mt-2 text-sm text-slate-500">
      Module configuration in progress.
    </p>
  </div>
)}
    </div>
  );
}