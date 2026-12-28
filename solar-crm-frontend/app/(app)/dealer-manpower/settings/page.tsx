'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

type HiringService = {
  id: number;
  name: string;
  description: string | null;
  hiringCharge: number | string;
  displayOrder: number;
  isActive: boolean;
};

const EMPTY_FORM = {
  name: '',
  description: '',
  hiringCharge: '',
  displayOrder: '0',
  isActive: true,
};

function money(value: number | string) {
  return Number(value).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });
}

function errorMessage(error: any) {
  const message = error?.response?.data?.message;

  return Array.isArray(message)
    ? message.join(', ')
    : message || 'Unable to complete the request';
}

export default function HiringServiceSettings() {
  const [items, setItems] = useState<HiringService[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const [paymentPolicy, setPaymentPolicy] = useState<{
    allowOfflinePayments: boolean;
  } | null>(null);

  const [policySaving, setPolicySaving] = useState(false);
  const [policyError, setPolicyError] = useState('');
  const [isOwner, setIsOwner] = useState(false);

  async function loadPaymentPolicy() {
    try {
      const res = await axios.get(
        `${API}/dealer-manpower/payment-settings`,
        { headers: getAuthHeaders() },
      );

      setPaymentPolicy(res.data);
      setPolicyError('');
    } catch (err) {
      setPolicyError(errorMessage(err));
    }
  }

  useEffect(() => {
    try {
      const token =
        getAuthHeaders().Authorization?.split(' ')[1];

      if (token) {
        const part = token.split('.')[1]
          .replace(/-/g, '+')
          .replace(/_/g, '/');

        const payload = JSON.parse(
          atob(
            part.padEnd(
              Math.ceil(part.length / 4) * 4,
              '=',
            ),
          ),
        );

        setIsOwner(
          Array.isArray(payload.roles) &&
          payload.roles.includes('OWNER'),
        );
      }
    } catch {
      setIsOwner(false);
    }

    void loadPaymentPolicy();
  }, []);

  async function savePaymentPolicy(
    allowOfflinePayments: boolean,
  ) {
    if (!isOwner || policySaving || !paymentPolicy) return;

    if (
      allowOfflinePayments &&
      !window.confirm(
        'Allow OWNER to record verified offline advance payments for dealer hiring services?',
      )
    ) return;

    setPolicySaving(true);
    setPolicyError('');

    try {
      const res = await axios.patch(
        `${API}/dealer-manpower/payment-settings`,
        { allowOfflinePayments },
        { headers: getAuthHeaders() },
      );

      setPaymentPolicy(res.data);
      setSuccess('Manpower payment policy updated');
    } catch (err) {
      setPolicyError(errorMessage(err));
    } finally {
      setPolicySaving(false);
    }
  }

  async function loadServices() {
    setLoading(true);

    try {
      const res = await axios.get(
        `${API}/dealer-manpower/services/settings`,
        { headers: getAuthHeaders() },
      );

      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadServices();
  }, []);

  function openForm(item?: HiringService) {
    setError('');
    setSuccess('');
    setEditingId(item?.id ?? null);

    setForm(item ? {
      name: item.name,
      description: item.description || '',
      hiringCharge: String(item.hiringCharge),
      displayOrder: String(item.displayOrder),
      isActive: item.isActive,
    } : { ...EMPTY_FORM });

    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();

    if (saving) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        hiringCharge: Number(form.hiringCharge),
        displayOrder: Number(form.displayOrder),
        isActive: form.isActive,
      };

      if (editingId !== null) {
        await axios.patch(
          `${API}/dealer-manpower/services/${editingId}`,
          payload,
          { headers: getAuthHeaders() },
        );
      } else {
        await axios.post(
          `${API}/dealer-manpower/services`,
          payload,
          { headers: getAuthHeaders() },
        );
      }

      setSuccess(
        editingId !== null
          ? 'Hiring service updated'
          : 'Hiring service created',
      );

      setShowForm(false);
      await loadServices();

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const activeCount = items.filter(
    item => item.isActive,
  ).length;

  const filtered = items.filter(item => {
    const text =
      `${item.name} ${item.description || ''}`.toLowerCase();

    return text.includes(search.trim().toLowerCase()) &&
      (
        filter === 'ALL' ||
        (filter === 'ACTIVE' && item.isActive) ||
        (filter === 'INACTIVE' && !item.isActive)
      );
  });

  const inputClass =
    'w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-gray-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">

      <Link
        href="/dealer-manpower"
        className="inline-block text-sm font-semibold text-emerald-700"
      >
        ← Back to Dealer Manpower
      </Link>

      <section className="rounded-2xl bg-gradient-to-r from-emerald-900 to-emerald-700 p-6 text-white">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-emerald-200">
              Dealer Manpower
            </p>

            <h1 className="mt-1 text-2xl font-bold">
              Hiring Service Settings
            </h1>

            <p className="mt-2 text-sm text-emerald-100">
              Configure available recruitment services and
              one-time hiring charges per candidate.
            </p>
          </div>

          <button
            onClick={() => openForm()}
            className="rounded-xl bg-white px-4 py-3 font-bold text-emerald-800"
          >
            + Add Hiring Service
          </button>
        </div>
      </section>

      <section className="rounded-2xl border bg-white p-5">
        <h2 className="text-lg font-bold text-gray-900">
          Payment Settings
        </h2>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs text-gray-500">
              Advance Payment Required
            </p>
            <p className="text-xl font-bold text-emerald-700">
              100%
            </p>
          </div>

          <div className="rounded-xl bg-gray-50 p-3">
            <p className="text-xs text-gray-500">
              Online Payment Gateway
            </p>
            <p className="font-bold text-gray-900">
              ICICI · Aditya Trading
            </p>
          </div>
        </div>

        {policyError && (
          <p className="mt-3 text-sm text-red-700">
            {policyError}
          </p>
        )}

        {paymentPolicy ? (
          <>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4">
              <div>
                <p className="font-bold text-gray-900">
                  {paymentPolicy.allowOfflinePayments
                    ? 'Online + Offline Payments'
                    : 'Online Payments Only'}
                </p>

                <p className="mt-1 text-sm text-gray-500">
                  {paymentPolicy.allowOfflinePayments
                    ? 'OWNER may record confirmed offline advance payments.'
                    : 'New hiring requests require verified ICICI payments.'}
                </p>
              </div>

              {isOwner && (
                <button
                  disabled={policySaving}
                  onClick={() => savePaymentPolicy(
                    !paymentPolicy.allowOfflinePayments,
                  )}
                  className="rounded-xl border px-4 py-3 text-sm font-bold text-gray-800 disabled:opacity-50"
                >
                  {policySaving
                    ? 'Saving...'
                    : paymentPolicy.allowOfflinePayments
                      ? 'Switch to Online Only'
                      : 'Allow Offline Payments'}
                </button>
              )}
            </div>
          </>
        ) : (
          <p className="mt-3 text-sm text-gray-500">
            Payment settings unavailable or loading.
          </p>
        )}

        <p className="mt-3 text-xs text-gray-500">
          This setting affects manpower services only.
          Dealer orders and insurance payments are unchanged.
        </p>
      </section>

      <section className="grid grid-cols-3 gap-3">
        {[
          ['Total Services', items.length, 'ALL'],
          ['Active Services', activeCount, 'ACTIVE'],
          ['Inactive Services', items.length - activeCount, 'INACTIVE'],
        ].map(([label, count, value]) => (
          <button
            key={String(value)}
            onClick={() => setFilter(String(value))}
            className={`rounded-xl border p-4 text-left ${
              filter === value
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-gray-200 bg-white'
            }`}
          >
            <p className="text-xs text-gray-500 md:text-sm">
              {label}
            </p>

            <p className="mt-1 text-2xl font-bold text-gray-900">
              {loading ? '—' : count}
            </p>
          </button>
        ))}
      </section>

      {!showForm && error && (
        <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">
          {success}
        </div>
      )}

      <section className="rounded-2xl border bg-white p-4">
        <input
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search hiring services..."
          className={inputClass}
        />
      </section>

      {loading ? (
        <p className="p-8 text-center text-gray-500">
          Loading hiring services...
        </p>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border bg-white p-10 text-center">
          <h2 className="font-bold text-gray-800">
            No hiring services found
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Add a service or change the selected filters.
          </p>
        </div>
      ) : (
        <section className="grid gap-4 md:grid-cols-2">
          {filtered.map(item => (
            <article
              key={item.id}
              className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-gray-900">
                    {item.name}
                  </h2>

                  <p className="mt-1 text-sm text-gray-500">
                    {item.description || 'No description provided'}
                  </p>
                </div>

                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  item.isActive
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-gray-100 text-gray-600'
                }`}>
                  {item.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="mt-5 flex items-end justify-between gap-3 border-t pt-4">
                <div>
                  <p className="text-xs text-gray-500">
                    One-time hiring charge
                  </p>

                  <p className="text-2xl font-bold text-emerald-700">
                    {money(item.hiringCharge)}
                  </p>

                  <p className="text-xs text-gray-500">
                    Per candidate · Order {item.displayOrder}
                  </p>
                </div>

                <button
                  onClick={() => openForm(item)}
                  className="rounded-lg border px-4 py-2 text-sm font-semibold text-gray-700"
                >
                  Edit Service
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Hiring service form"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b p-5">
              <h2 className="text-lg font-bold text-gray-900">
                {editingId !== null
                  ? 'Edit Hiring Service'
                  : 'Add Hiring Service'}
              </h2>

              <button
                disabled={saving}
                onClick={() => setShowForm(false)}
                className="text-xl text-gray-500"
                aria-label="Close"
              >
                ×
              </button>
            </div>

            <form onSubmit={save} className="space-y-4 p-5">
              {error && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </p>
              )}

              <label className="block space-y-1">
                <span className="text-sm font-semibold">
                  Service / Designation Name
                </span>

                <input
                  required
                  maxLength={150}
                  value={form.name}
                  onChange={e => setForm({
                    ...form, name: e.target.value,
                  })}
                  placeholder="e.g. Meeting Manager"
                  className={inputClass}
                />
              </label>

              <label className="block space-y-1">
                <span className="text-sm font-semibold">
                  Service Description
                </span>

                <textarea
                  rows={3}
                  maxLength={5000}
                  value={form.description}
                  onChange={e => setForm({
                    ...form, description: e.target.value,
                  })}
                  className={inputClass}
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-sm font-semibold">
                    Hiring Charge (₹)
                  </span>

                  <input
                    required
                    type="number"
                    min="0"
                    max="9999999999.99"
                    step="0.01"
                    value={form.hiringCharge}
                    onChange={e => setForm({
                      ...form, hiringCharge: e.target.value,
                    })}
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-sm font-semibold">
                    Display Order
                  </span>

                  <input
                    required
                    type="number"
                    min="0"
                    max="2147483647"
                    step="1"
                    value={form.displayOrder}
                    onChange={e => setForm({
                      ...form, displayOrder: e.target.value,
                    })}
                    className={inputClass}
                  />
                </label>
              </div>

              <label className="flex items-center gap-3 rounded-xl border p-3">
                <input
                  type="checkbox"
                  checked={form.isActive}
                  onChange={e => setForm({
                    ...form, isActive: e.target.checked,
                  })}
                />

                <div>
                  <p className="text-sm font-semibold">
                    Active Hiring Service
                  </p>

                  <p className="text-xs text-gray-500">
                    Available for new dealer requirements
                  </p>
                </div>
              </label>

              <p className="rounded-xl bg-blue-50 p-3 text-xs text-blue-800">
                Price changes apply only to future requests.
                Existing hiring charges remain unchanged.
              </p>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border px-4 py-2.5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-emerald-700 px-5 py-2.5 font-bold text-white disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Service'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </main>
  );
}
