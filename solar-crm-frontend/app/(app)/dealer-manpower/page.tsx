'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const STATUSES = [
  'PENDING',
  'APPROVED',
  'RECRUITING',
  'PARTIALLY_FILLED',
  'FILLED',
  'ON_HOLD',
  'REJECTED',
  'CANCELLED',
];

const TRANSITIONS: Record<string, string[]> = {
  PENDING: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['RECRUITING', 'ON_HOLD', 'CANCELLED'],
  RECRUITING: ['ON_HOLD', 'CANCELLED'],
  ON_HOLD: ['RECRUITING', 'CANCELLED'],
};

const STATUS_COLORS: Record<string, string> = {
  PENDING: 'bg-amber-100 text-amber-800',
  APPROVED: 'bg-blue-100 text-blue-800',
  RECRUITING: 'bg-indigo-100 text-indigo-800',
  PARTIALLY_FILLED: 'bg-cyan-100 text-cyan-800',
  FILLED: 'bg-green-100 text-green-800',
  ON_HOLD: 'bg-orange-100 text-orange-800',
  REJECTED: 'bg-red-100 text-red-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

const EMPTY_FORM = {
  dealerId: '',
  designation: '',
  department: '',
  vacancies: '1',
  employmentModel: 'RECRUITMENT',
  employmentType: 'FULL_TIME',
  workCity: '',
  workAddress: '',
  experienceRequired: '',
  qualificationRequired: '',
  jobDescription: '',
  minimumSalary: '',
  maximumSalary: '',
  expectedJoiningDate: '',
  dealerRemarks: '',
  internalRemarks: '',
};

type Dealer = {
  id: number;
  dealerName: string;
  firmName?: string;
  city?: string;
  branchName?: string;
};

type Requirement = {
  id: number;
  dealerId: number;
  dealer?: Dealer;
  designation: string;
  department?: string;
  vacancies: number;
  employmentModel: string;
  employmentType: string;
  workCity?: string;
  workAddress?: string;
  experienceRequired?: string;
  qualificationRequired?: string;
  jobDescription?: string;
  minimumSalary?: number | string | null;
  maximumSalary?: number | string | null;
  expectedJoiningDate?: string;
  dealerRemarks?: string;
  internalRemarks?: string;
  statusRemarks?: string;
  status: string;
  source: string;
  createdByName?: string;
  createdAt: string;
  history?: any[];
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const buttonClass =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50';

function label(value: string) {
  return String(value || '').replace(/_/g, ' ');
}

function money(value: any) {
  if (value === null || value === undefined || value === '') {
    return 'Not specified';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function dateTime(value?: string) {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
  });
}

function errorMessage(error: any) {
  const message = error?.response?.data?.message;

  return Array.isArray(message)
    ? message.join(', ')
    : message || error?.message || 'Something went wrong';
}

function Field({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-semibold text-slate-700">
        {title}
      </span>
      {children}
    </label>
  );
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
        STATUS_COLORS[status] || 'bg-slate-100 text-slate-700'
      }`}
    >
      {label(status)}
    </span>
  );
}

export default function DealerManpowerPage() {
  const [items, setItems] = useState<Requirement[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [model, setModel] = useState('');

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    employmentModel: '',
  });

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [roles, setRoles] = useState<string[]>([]);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });

  const [dealerSearch, setDealerSearch] = useState('');
  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [dealerLoading, setDealerLoading] = useState(false);
  const [selectedDealer, setSelectedDealer] = useState<Dealer | null>(null);

  const [detail, setDetail] = useState<Requirement | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [nextStatus, setNextStatus] = useState('');
  const [remarks, setRemarks] = useState('');

  const canUpdateStatus = roles.some((role) =>
    ['OWNER', 'HR_MANAGER', 'TRADING_HEAD'].includes(role)
  );

  useEffect(() => {
    try {
      const token = getAuthHeaders().Authorization?.split(' ')[1];

      if (token) {
        const part = token.split('.')[1]
          .replace(/-/g, '+')
          .replace(/_/g, '/');

        const payload = JSON.parse(
          atob(part.padEnd(Math.ceil(part.length / 4) * 4, '='))
        );

        setRoles(Array.isArray(payload.roles) ? payload.roles : []);
      }
    } catch {
      setRoles([]);
    }
  }, []);

  const loadRequirements = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const res = await axios.get(`${API}/dealer-manpower/requirements`, {
        headers: getAuthHeaders(),
        params: {
          page,
          limit: 20,
          search: filters.search || undefined,
          status: filters.status || undefined,
          employmentModel: filters.employmentModel || undefined,
        },
      });

      setItems(res.data.data || []);
      setTotal(res.data.total || 0);
      setTotalPages(res.data.totalPages || 1);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  const loadCounts = useCallback(async () => {
    try {
      const keys = ['ALL', 'PENDING', 'RECRUITING', 'FILLED'];

      const results = await Promise.all(
        keys.map(async (key) => {
          const res = await axios.get(
            `${API}/dealer-manpower/requirements`,
            {
              headers: getAuthHeaders(),
              params: {
                limit: 1,
                status: key === 'ALL' ? undefined : key,
              },
            }
          );

          return [key, Number(res.data.total || 0)] as const;
        })
      );

      setCounts(Object.fromEntries(results));
    } catch {
      setCounts({});
    }
  }, []);

  useEffect(() => {
    void loadRequirements();
  }, [loadRequirements]);

  useEffect(() => {
    void loadCounts();
  }, [loadCounts]);

  useEffect(() => {
    if (!showForm || selectedDealer) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setDealerLoading(true);

      try {
        const res = await axios.get(
          `${API}/dealer-manpower/dealer-options`,
          {
            headers: getAuthHeaders(),
            params: { search: dealerSearch },
            signal: controller.signal,
          }
        );

        setDealers(res.data || []);
      } catch (err) {
        if (!axios.isCancel(err)) {
          setError(errorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setDealerLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [dealerSearch, showForm, selectedDealer]);

  function updateForm(key: keyof typeof EMPTY_FORM, value: string) {
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  function openForm() {
    setError('');
    setSuccess('');
    setForm({ ...EMPTY_FORM });
    setSelectedDealer(null);
    setDealerSearch('');
    setDealers([]);
    setShowForm(true);
  }

  function applyFilters() {
    setPage(1);
    setFilters({
      search: search.trim(),
      status,
      employmentModel: model,
    });
  }

  function clearFilters() {
    setSearch('');
    setStatus('');
    setModel('');
    setPage(1);
    setFilters({
      search: '',
      status: '',
      employmentModel: '',
    });
  }

  async function createRequirement(e: React.FormEvent) {
    e.preventDefault();

    if (saving) return;

    if (!form.dealerId) {
      setError('Please select a dealer');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.post(
        `${API}/dealer-manpower/requirements`,
        {
          ...form,
          dealerId: Number(form.dealerId),
          vacancies: Number(form.vacancies),
          minimumSalary: form.minimumSalary === ''
            ? null : Number(form.minimumSalary),
          maximumSalary: form.maximumSalary === ''
            ? null : Number(form.maximumSalary),
        },
        { headers: getAuthHeaders() }
      );

      setShowForm(false);
      setSuccess('Manpower requirement created successfully');
      clearFilters();
      void loadCounts();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    setDetailLoading(true);
    setError('');
    setNextStatus('');
    setRemarks('');

    try {
      const res = await axios.get(
        `${API}/dealer-manpower/requirements/${id}`,
        { headers: getAuthHeaders() }
      );

      setDetail(res.data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  }

  async function updateStatus() {
    if (!detail || !nextStatus || saving) return;

    if (
      ['REJECTED', 'CANCELLED', 'ON_HOLD'].includes(nextStatus) &&
      !remarks.trim()
    ) {
      setError('Remarks are required for this status');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.patch(
        `${API}/dealer-manpower/requirements/${detail.id}/status`,
        { status: nextStatus, remarks },
        { headers: getAuthHeaders() }
      );

      setSuccess('Requirement status updated successfully');

      await openDetail(detail.id);
      await loadRequirements();
      void loadCounts();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const summaryCards = [
    { key: 'ALL', title: 'Total Requirements', color: 'text-slate-900' },
    { key: 'PENDING', title: 'Pending Approval', color: 'text-amber-600' },
    { key: 'RECRUITING', title: 'Recruiting', color: 'text-indigo-600' },
    { key: 'FILLED', title: 'Fulfilled', color: 'text-green-600' },
  ];

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 md:p-6">
      <div className="mx-auto max-w-7xl space-y-6">

        <section className="rounded-2xl bg-gradient-to-r from-slate-900 to-blue-900 p-6 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-blue-200">
                Dealer Services
              </p>
              <h1 className="mt-2 text-2xl font-bold md:text-3xl">
                Dealer Manpower
              </h1>
              <p className="mt-2 text-sm text-slate-200">
                Manage dealer recruitment and outsourced staffing requirements.
              </p>
            </div>

            <button
              onClick={openForm}
              className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-900 shadow-sm hover:bg-blue-50"
            >
              + New Requirement
            </button>
          </div>
        </section>

        {error && !showForm && !detail && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
            {success}
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summaryCards.map((card) => (
            <button
              key={card.key}
              onClick={() => {
                const value = card.key === 'ALL' ? '' : card.key;
                setStatus(value);
                setSearch('');
                setModel('');
                setPage(1);
                setFilters({
                  search: '',
                  status: value,
                  employmentModel: '',
                });
              }}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:border-blue-400"
            >
              <p className="text-xs font-semibold text-slate-500 md:text-sm">
                {card.title}
              </p>
              <p className={`mt-3 text-3xl font-bold ${card.color}`}>
                {counts[card.key] ?? '—'}
              </p>
            </button>
          ))}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-bold">Search & Filters</h2>

          <div className="grid gap-3 md:grid-cols-3">
            <input
              className={inputClass}
              placeholder="Dealer, firm, designation or city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') applyFilters();
              }}
            />

            <select
              className={inputClass}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="">All Statuses</option>
              {STATUSES.map((value) => (
                <option key={value} value={value}>{label(value)}</option>
              ))}
            </select>

            <select
              className={inputClass}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="">All Employment Models</option>
              <option value="RECRUITMENT">Recruitment</option>
              <option value="OUTSOURCING">Outsourcing</option>
            </select>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={applyFilters} className={buttonClass}>
              Apply Filters
            </button>

            <button
              onClick={clearFilters}
              className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold"
            >
              Clear Filters
            </button>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold">Requirements</h2>
            <span className="text-sm text-slate-500">
              {total} records
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl bg-white p-10 text-center text-slate-500">
              Loading requirements...
            </div>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <h3 className="font-bold">No requirements found</h3>
              <p className="mt-2 text-sm text-slate-500">
                Create a requirement or change the applied filters.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {items.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-blue-600">
                        MP-{String(item.id).padStart(6, '0')}
                      </p>
                      <h3 className="mt-1 text-lg font-bold">
                        {item.designation}
                      </h3>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>

                  <div className="mt-4 rounded-xl bg-slate-50 p-3">
                    <p className="font-semibold">
                      {item.dealer?.dealerName || 'Dealer unavailable'}
                    </p>
                    <p className="text-sm text-slate-500">
                      {[item.dealer?.firmName, item.dealer?.city]
                        .filter(Boolean).join(' · ')}
                    </p>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-slate-500">Employment Model</p>
                      <p className="font-semibold">{label(item.employmentModel)}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Vacancies</p>
                      <p className="font-semibold">{item.vacancies}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Monthly Salary Range</p>
                      <p className="font-semibold">
                        {money(item.minimumSalary)} – {money(item.maximumSalary)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Work City</p>
                      <p className="font-semibold">{item.workCity || '—'}</p>
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <span className="text-xs text-slate-500">
                      {dateTime(item.createdAt)}
                    </span>
                    <button
                      onClick={() => openDetail(item.id)}
                      disabled={detailLoading}
                      className={buttonClass}
                    >
                      View Requirement
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border bg-white p-3">
            <button
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => p - 1)}
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>

            <span className="text-sm">
              Page {page} of {totalPages}
            </span>

            <button
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border px-3 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </section>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="New manpower requirement"
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-bold">New Manpower Requirement</h2>
                <p className="text-sm text-slate-500">
                  Enter the dealer's staffing requirements.
                </p>
              </div>
              <button
                disabled={saving}
                onClick={() => { setShowForm(false); setError(''); }}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>

            <form onSubmit={createRequirement} className="space-y-5 p-5">
              {error && (
                <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <Field title="Select Dealer *">
                {selectedDealer ? (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
                    <div>
                      <p className="font-bold">{selectedDealer.dealerName}</p>
                      <p className="text-xs text-slate-600">
                        {[selectedDealer.firmName, selectedDealer.city]
                          .filter(Boolean).join(' · ')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDealer(null);
                        updateForm('dealerId', '');
                        setDealerSearch('');
                      }}
                      className="text-sm font-semibold text-blue-700"
                    >
                      Change
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      className={inputClass}
                      placeholder="Search dealer name, firm, city or phone"
                      value={dealerSearch}
                      onChange={(e) => setDealerSearch(e.target.value)}
                    />

                    <div className="max-h-48 overflow-y-auto rounded-xl border">
                      {dealerLoading ? (
                        <p className="p-3 text-sm text-slate-500">
                          Searching dealers...
                        </p>
                      ) : dealers.length === 0 ? (
                        <p className="p-3 text-sm text-slate-500">
                          No dealers found
                        </p>
                      ) : dealers.map((dealer) => (
                        <button
                          type="button"
                          key={dealer.id}
                          onClick={() => {
                            setSelectedDealer(dealer);
                            setForm((previous) => ({
                              ...previous,
                              dealerId: String(dealer.id),
                              workCity: previous.workCity || dealer.city || '',
                            }));
                          }}
                          className="block w-full border-b p-3 text-left hover:bg-blue-50"
                        >
                          <p className="text-sm font-bold">{dealer.dealerName}</p>
                          <p className="text-xs text-slate-500">
                            {[dealer.firmName, dealer.city, dealer.branchName]
                              .filter(Boolean).join(' · ')}
                          </p>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                {[
                  {
                    value: 'RECRUITMENT',
                    title: 'Recruitment',
                    description: 'Dealer employs and pays the selected staff.',
                  },
                  {
                    value: 'OUTSOURCING',
                    title: 'Outsourcing',
                    description: 'Aditya Solars employs staff and supplies them to the dealer.',
                  },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => updateForm('employmentModel', option.value)}
                    className={`rounded-xl border-2 p-4 text-left ${
                      form.employmentModel === option.value
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-slate-200'
                    }`}
                  >
                    <p className="font-bold">{option.title}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      {option.description}
                    </p>
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field title="Designation *">
                  <input
                    required
                    maxLength={150}
                    className={inputClass}
                    value={form.designation}
                    onChange={(e) => updateForm('designation', e.target.value)}
                    placeholder="e.g. Sales Executive"
                  />
                </Field>

                <Field title="Department">
                  <input
                    maxLength={150}
                    className={inputClass}
                    value={form.department}
                    onChange={(e) => updateForm('department', e.target.value)}
                  />
                </Field>

                <Field title="Number of Vacancies *">
                  <input
                    required
                    type="number"
                    min="1"
                    max="10000"
                    className={inputClass}
                    value={form.vacancies}
                    onChange={(e) => updateForm('vacancies', e.target.value)}
                  />
                </Field>

                <Field title="Employment Type">
                  <select
                    className={inputClass}
                    value={form.employmentType}
                    onChange={(e) => updateForm('employmentType', e.target.value)}
                  >
                    {['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERN'].map((value) => (
                      <option key={value} value={value}>{label(value)}</option>
                    ))}
                  </select>
                </Field>

                <Field title="Minimum Monthly Salary (₹)">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={inputClass}
                    value={form.minimumSalary}
                    onChange={(e) => updateForm('minimumSalary', e.target.value)}
                  />
                </Field>

                <Field title="Maximum Monthly Salary (₹)">
                  <input
                    type="number"
                    min={form.minimumSalary || '0'}
                    step="0.01"
                    className={inputClass}
                    value={form.maximumSalary}
                    onChange={(e) => updateForm('maximumSalary', e.target.value)}
                  />
                </Field>

                <Field title="Work City">
                  <input
                    maxLength={150}
                    className={inputClass}
                    value={form.workCity}
                    onChange={(e) => updateForm('workCity', e.target.value)}
                  />
                </Field>

                <Field title="Expected Joining Date">
                  <input
                    type="date"
                    className={inputClass}
                    value={form.expectedJoiningDate}
                    onChange={(e) => updateForm('expectedJoiningDate', e.target.value)}
                  />
                </Field>

                <Field title="Experience Required">
                  <input
                    className={inputClass}
                    value={form.experienceRequired}
                    onChange={(e) => updateForm('experienceRequired', e.target.value)}
                  />
                </Field>

                <Field title="Qualification Required">
                  <input
                    className={inputClass}
                    value={form.qualificationRequired}
                    onChange={(e) => updateForm('qualificationRequired', e.target.value)}
                  />
                </Field>
              </div>

              {([
                ['workAddress', 'Work Address'],
                ['jobDescription', 'Job Description'],
                ['dealerRemarks', 'Dealer Remarks'],
                ['internalRemarks', 'Internal Remarks'],
              ] as const).map(([key, title]) => (
                <Field key={key} title={title}>
                  <textarea
                    rows={3}
                    className={inputClass}
                    value={form[key]}
                    onChange={(e) => updateForm(key, e.target.value)}
                  />
                </Field>
              ))}

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setShowForm(false)}
                  className="rounded-xl border px-4 py-2.5 text-sm font-semibold"
                >
                  Cancel
                </button>
                <button type="submit" disabled={saving} className={buttonClass}>
                  {saving ? 'Creating...' : 'Create Requirement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Requirement details"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b bg-white p-5">
              <div>
                <p className="text-xs font-bold text-blue-600">
                  MP-{String(detail.id).padStart(6, '0')}
                </p>
                <h2 className="mt-1 text-xl font-bold">{detail.designation}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {detail.dealer?.dealerName} · {detail.dealer?.firmName}
                </p>
                <div className="mt-2">
                  <StatusBadge status={detail.status} />
                </div>
              </div>

              <button
                disabled={saving}
                onClick={() => { setDetail(null); setError(''); }}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>

            <div className="space-y-6 p-5">
              {error && (
                <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm">
                {[
                  ['Employment Model', label(detail.employmentModel)],
                  ['Employment Type', label(detail.employmentType)],
                  ['Vacancies', detail.vacancies],
                  ['Department', detail.department],
                  ['Minimum Salary', money(detail.minimumSalary)],
                  ['Maximum Salary', money(detail.maximumSalary)],
                  ['Work City', detail.workCity],
                  ['Expected Joining', detail.expectedJoiningDate],
                  ['Experience', detail.experienceRequired],
                  ['Qualification', detail.qualificationRequired],
                  ['Source', label(detail.source)],
                  ['Created By', detail.createdByName],
                  ['Created At', dateTime(detail.createdAt)],
                ].map(([title, value]) => (
                  <div key={title}>
                    <p className="text-xs text-slate-500">{title}</p>
                    <p className="mt-1 break-words font-semibold">{value || '—'}</p>
                  </div>
                ))}
              </div>

              {[
                ['Work Address', detail.workAddress],
                ['Job Description', detail.jobDescription],
                ['Dealer Remarks', detail.dealerRemarks],
                ['Internal Remarks', detail.internalRemarks],
                ['Status Remarks', detail.statusRemarks],
              ].map(([title, value]) => value && (
                <div key={title}>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">
                    {value}
                  </p>
                </div>
              ))}

              {canUpdateStatus && (TRANSITIONS[detail.status] || []).length > 0 && (
                <section className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <h3 className="font-bold">Update Requirement Status</h3>

                  <select
                    className={inputClass}
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                  >
                    <option value="">Select next status</option>
                    {TRANSITIONS[detail.status].map((value) => (
                      <option key={value} value={value}>{label(value)}</option>
                    ))}
                  </select>

                  <textarea
                    rows={3}
                    className={inputClass}
                    placeholder="Enter remarks"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />

                  <button
                    disabled={!nextStatus || saving}
                    onClick={updateStatus}
                    className={buttonClass}
                  >
                    {saving ? 'Updating...' : 'Update Status'}
                  </button>
                </section>
              )}

              <section>
                <h3 className="mb-4 font-bold">Status History</h3>

                <div className="space-y-3">
                  {(detail.history || []).map((entry) => (
                    <div
                      key={entry.id}
                      className="border-l-2 border-blue-300 pl-4"
                    >
                      <div className="rounded-xl border bg-slate-50 p-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {entry.previousStatus && (
                            <>
                              <StatusBadge status={entry.previousStatus} />
                              <span className="text-slate-400">→</span>
                            </>
                          )}
                          <StatusBadge status={entry.newStatus} />
                        </div>
                        <p className="mt-2 text-xs text-slate-500">
                          {entry.actorName || entry.actorType} · {dateTime(entry.createdAt)}
                        </p>
                        {entry.remarks && (
                          <p className="mt-2 whitespace-pre-wrap text-sm">
                            {entry.remarks}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
