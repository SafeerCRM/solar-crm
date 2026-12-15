'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import SiteInspectionIncentivePolicy from '../incentives/components/SiteInspectionIncentivePolicy';
import SiteInspectionIncentiveReport from '../incentives/components/SiteInspectionIncentiveReport';

export default function SiteInspectionIncentivesPage() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      const roles = Array.isArray(user.roles)
        ? user.roles
        : [];

      setAllowed(
        roles.includes('OWNER') ||
        roles.includes('HR_MANAGER'),
      );
    } catch {
      setAllowed(false);
    }
  }, []);

  if (allowed === null) {
    return (
      <div className="p-5 text-sm text-gray-500">
        Loading...
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border bg-white p-6 shadow">
        <h1 className="text-xl font-bold text-gray-800">
          Access Denied
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          You do not have permission to access Site Inspection Incentives.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-3 pb-8">
      <div className="rounded-2xl border bg-white p-5 shadow">
        <Link
          href="/hr-portal"
          className="inline-block text-sm font-semibold text-blue-600 hover:text-blue-800"
        >
          ← Back to HR Portal
        </Link>

        <h1 className="mt-3 text-2xl font-bold text-gray-800">
          Site Inspection Incentives
        </h1>

        <p className="mt-2 text-sm text-gray-500">
          Manage site inspection incentive policies, employee-wise
          earnings, payroll reservations and payment settlements.
        </p>
      </div>

      <SiteInspectionIncentivePolicy />

      <SiteInspectionIncentiveReport />
    </div>
  );
}
