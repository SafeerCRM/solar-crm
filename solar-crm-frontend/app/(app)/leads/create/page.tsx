'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';

type ManualLeadCategory = {
  id: number;
  code: string;
  name: string;
  autoAssignmentEnabled: boolean;
};

export default function CreateLeadPage() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('');
  const [zone, setZone] = useState('');
  const [status, setStatus] = useState('');
  const [electricityBill, setElectricityBill] = useState('');
  const [potential, setPotential] = useState('MEDIUM');
const [leadRating, setLeadRating] = useState('');
const [leadManagers, setLeadManagers] = useState<any[]>([]);
const [assignedTo, setAssignedTo] = useState('');

const [loadingManagers, setLoadingManagers] =
  useState(false);

const [managerError, setManagerError] =
  useState('');

const [
  loadedManagerCategoryId,
  setLoadedManagerCategoryId,
] = useState('');



const [manualCategories, setManualCategories] =
  useState<ManualLeadCategory[]>([]);

const [categoryId, setCategoryId] = useState('');

const [loadingCategories, setLoadingCategories] =
  useState(true);

const [categoryError, setCategoryError] =
  useState('');

const selectedCategory = manualCategories.find(
  (category) => String(category.id) === categoryId,
);

const automaticAssignment =
  selectedCategory?.autoAssignmentEnabled === true;


const [message, setMessage] = useState('');
const [loading, setLoading] = useState(false);

const fetchManualCategories = async () => {
  try {
    setLoadingCategories(true);
    setCategoryError('');

    const token = localStorage.getItem('token');

    const res = await fetch(
      `${process.env.NEXT_PUBLIC_API_BASE_URL}/lead-category-options/manual`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    if (!res.ok) {
      throw new Error('Failed to load categories');
    }

    const data = await res.json();

    setManualCategories(
      Array.isArray(data) ? data : [],
    );
  } catch {
    setManualCategories([]);
    setCategoryError(
      'Unable to load lead categories. Please try again.',
    );
  } finally {
    setLoadingCategories(false);
  }
};

useEffect(() => {
  fetchManualCategories();
}, []);

const managerOptionsReady =
  automaticAssignment ||
  (
    loadedManagerCategoryId === categoryId &&
    !loadingManagers &&
    !managerError
  );

useEffect(() => {
  let cancelled = false;

  setAssignedTo('');
  setLeadManagers([]);
  setManagerError('');
  setLoadedManagerCategoryId('');

  if (!categoryId || automaticAssignment) {
    setLoadingManagers(false);
    return;
  }

  setLoadingManagers(true);

  const loadManagers = async () => {
    try {
      const token = localStorage.getItem('token');

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/lead-category-options/${categoryId}/managers`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!res.ok) {
        throw new Error(
          'Unable to load category managers',
        );
      }

      const data = await res.json();

      if (cancelled) return;

      setLeadManagers(
        Array.isArray(data) ? data : [],
      );

      setLoadedManagerCategoryId(categoryId);

    } catch {
      if (!cancelled) {
        setManagerError(
          'Unable to load managers for this category. Reselect the category or refresh the page.',
        );
      }
    } finally {
      if (!cancelled) {
        setLoadingManagers(false);
      }
    }
  };

  void loadManagers();

  return () => {
    cancelled = true;
  };
}, [categoryId, automaticAssignment]);




  const handleCreateLead = async (e: FormEvent) => {
    e.preventDefault();

    if (!selectedCategory) {
      setMessage('Please select a lead category.');
      return;
    }

    if (!managerOptionsReady) {
      setMessage(
        'Please wait until category manager options are loaded.',
      );
      return;
    }

    if (
      !automaticAssignment &&
      leadManagers.length > 0 &&
      !assignedTo
    ) {
      setMessage('Please select a Lead Manager.');
      return;
    }

    setLoading(true);
    setMessage('');

    try {
      const token = localStorage.getItem('token');

      const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL}/leads`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
  name,
  phone,
  email,
  city,
  zone,
  status: status || 'NEW',
  electricityBill: electricityBill ? Number(electricityBill) : undefined,
    potential,
  leadRating: leadRating ? Number(leadRating) : null,
  categoryId: Number(categoryId),

  assignedTo:
    !automaticAssignment && assignedTo
      ? Number(assignedTo)
      : undefined,
}),
      });

      const data = await res.json();

      if (!res.ok) {
        setMessage(data.message || 'Failed to create lead');
        setLoading(false);
        return;
      }

      setMessage('Lead created successfully');

      setTimeout(() => {
        window.location.href = '/leads';
      }, 1000);
    } catch (error) {
      setMessage('Something went wrong while creating lead');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex items-center justify-between rounded-2xl bg-white p-6 shadow">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Create Lead</h1>
          <p className="mt-1 text-gray-500">Add a new lead to the system</p>
        </div>

        <Link
          href="/leads"
          className="rounded-xl bg-gray-200 px-4 py-2 font-medium text-gray-700 hover:bg-gray-300"
        >
          Back to Leads
        </Link>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <form className="space-y-5" onSubmit={handleCreateLead}>
          
          {/* NAME */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Lead Name
            </label>
            <input
              type="text"
              placeholder="Enter lead name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
              required
            />
          </div>

          {/* PHONE */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Phone
            </label>
            <input
              type="text"
              placeholder="Enter phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
              required
            />
          </div>

          {/* EMAIL */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              type="email"
              placeholder="Enter email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
            />
          </div>

          {/* CITY → MANUAL */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              City
            </label>
            <input
              type="text"
              placeholder="Enter city manually"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
            />
          </div>

          {/* ZONE → MANUAL */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Zone
            </label>
            <input
              type="text"
              placeholder="Enter zone manually"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
            />
          </div>


          {/* LEAD CATEGORY */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Lead Category
            </label>

            <select
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setAssignedTo('');
              }}
              disabled={loadingCategories}
              required
              className="w-full rounded-xl border bg-white px-4 py-3"
            >
              <option value="">
                {loadingCategories
                  ? 'Loading categories...'
                  : 'Select Lead Category'}
              </option>

              {manualCategories.map((category) => (
                <option
                  key={category.id}
                  value={category.id}
                >
                  {category.name}
                </option>
              ))}
            </select>

            {categoryError && (
              <div className="mt-2 text-sm text-red-600">
                {categoryError}

                <button
                  type="button"
                  onClick={fetchManualCategories}
                  className="ml-2 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            )}
          </div>

          {selectedCategory && (
            automaticAssignment ? (
              <div className="rounded-xl border border-green-200 bg-green-50 p-4">
                <p className="text-sm font-semibold text-green-800">
                  Automatic Lead Manager Assignment
                </p>

                <p className="mt-1 text-sm text-green-700">
                  CRM will assign this lead according to the
                  category manager settings.
                </p>
              </div>
            ) : (
              <div>
                <label className="mb-2 block text-sm font-medium text-gray-700">
                  Assign to Lead Manager
                </label>

                <select
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full rounded-xl border px-4 py-3"
                  required={leadManagers.length > 0}
                  disabled={!managerOptionsReady}
                >
                  <option value="">
                    {loadingManagers
                      ? 'Loading category managers...'
                      : leadManagers.length
                        ? 'Select Lead Manager'
                        : 'No configured Lead Managers'}
                  </option>

                  {leadManagers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>

                {managerError && (
                  <p className="mt-2 text-xs text-red-600">
                    {managerError}
                  </p>
                )}

                {managerOptionsReady &&
                  !leadManagers.length && (
                    <p className="mt-2 text-xs text-amber-700">
                      No Lead Managers are configured for this
                      category. CRM will follow the existing
                      assignment rules.
                    </p>
                  )}

              </div>
            )
          )}

          {/* STATUS */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Status
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
            >
              <option value="">Select status</option>
              <option value="NEW">NEW</option>
              <option value="CONTACTED">CONTACTED</option>
              <option value="INTERESTED">INTERESTED</option>
              <option value="SITE_VISIT">SITE_VISIT</option>
              <option value="QUOTATION">QUOTATION</option>
              <option value="NEGOTIATION">NEGOTIATION</option>
              <option value="WON">WON</option>
              <option value="LOST">LOST</option>
            </select>
          </div>

                    {/* ELECTRICITY BILL */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Electricity Bill (INR)
            </label>
            <input
              type="number"
              placeholder="Enter electricity bill amount"
              value={electricityBill}
              onChange={(e) => setElectricityBill(e.target.value)}
              className="w-full rounded-xl border px-4 py-3"
            />
          </div>

                    {/* POTENTIAL */}
          <div>
            <label className="mb-2 block text-sm font-medium text-gray-700">
              Lead Potential
            </label>

            <div className="flex gap-2">
              {['LOW', 'MEDIUM', 'HIGH'].map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setPotential(value)}
                  className={`flex-1 rounded-xl px-4 py-3 text-sm font-medium ${
                    potential === value
                      ? value === 'HIGH'
                        ? 'bg-green-600 text-white'
                        : value === 'MEDIUM'
                        ? 'bg-yellow-500 text-white'
                        : 'bg-red-600 text-white'
                      : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

                    {/* LEAD RATING */}
          <div>
            <label
              htmlFor="leadRating"
              className="mb-2 block text-sm font-medium text-gray-700"
            >
              Lead Rating (1–10)
            </label>

            <select
              id="leadRating"
              value={leadRating}
              onChange={(e) => setLeadRating(e.target.value)}
              className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3"
            >
              <option value="">Not Rated</option>

              {Array.from({ length: 10 }, (_, i) => i + 1).map(
                (rating) => (
                  <option key={rating} value={rating}>
                    {rating}/10
                  </option>
                ),
              )}
            </select>

            <p className="mt-1 text-xs text-gray-500">
              Optional — rate the quality or potential of this lead.
            </p>
          </div>

          {message && (
            <p className="text-sm text-center text-red-600">{message}</p>
          )}

          <button
            type="submit"
            disabled={loading || loadingCategories || !selectedCategory || !managerOptionsReady}
            className="rounded-xl bg-blue-600 px-6 py-3 text-white"
          >
            {loading ? 'Creating...' : 'Create Lead'}
          </button>
        </form>
      </div>
    </div>
  );
}