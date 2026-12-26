'use client';

import { useEffect, useState, useRef } from 'react';
import type { FormEvent } from 'react';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

type HiringService = {
  id: number;
  name: string;
  description: string | null;
  hiringCharge: number | string;
};

type HiringRequest = {
  id: number;
  serviceName: string;
  designation: string;
  vacancies: number;
  workCity?: string;
  dealerRemarks?: string;
  hiringChargePerCandidate: number | string;
  totalHiringCharge: number | string;
  status: string;
  createdAt: string;
};

const EMPTY_FORM = {
  vacancies: '1',
  employmentType: 'FULL_TIME',
  workCity: '',
  workAddress: '',
  minimumSalary: '',
  maximumSalary: '',
  expectedJoiningDate: '',
  dealerRemarks: '',
};

const STATUS_LABELS: Record<string, string> = {
  PENDING: 'Request Received',
  APPROVED: 'Approved',
  RECRUITING: 'Finding Candidates',
  PARTIALLY_FILLED: 'Partially Fulfilled',
  FILLED: 'Fulfilled',
  ON_HOLD: 'On Hold',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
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

function money(value: number | string) {
  return Number(value).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  });
}

async function request(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem('dealer_token');

  if (!token) {
    window.location.href = '/dealer-login';
    throw new Error('Please log in');
  }

  const res = await fetch(
    `${API}/dealer-auth/manpower/${path}`,
    {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
        Authorization: `Bearer ${token}`,
      },
      cache: 'no-store',
    },
  );

  if (res.status === 401) {
    localStorage.removeItem('dealer_token');
    localStorage.removeItem('dealer');
    window.location.href = '/dealer-login';
    throw new Error('Session expired');
  }

  const data = await res.json();

  if (!res.ok) {
    throw new Error(
      Array.isArray(data.message)
        ? data.message.join(', ')
        : data.message || 'Unable to complete request',
    );
  }

  return data;
}

export default function DealerManpowerPage() {
  const [tab, setTab] =
    useState<'SERVICES' | 'REQUESTS'>('SERVICES');

  const [services, setServices] = useState<HiringService[]>([]);
  const [requests, setRequests] = useState<HiringRequest[]>([]);

  const [selected, setSelected] =
    useState<HiringService | null>(null);

  const [form, setForm] = useState({ ...EMPTY_FORM });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const submitLock = useRef(false);
  const clientRequestId = useRef<string | null>(null);
  const submittedPayload = useRef<string | null>(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalRequests, setTotalRequests] = useState(0);

  async function loadServices() {
    setLoading(true);
    setError('');

    try {
      const data = await request('services');
      setServices(Array.isArray(data) ? data : []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function loadRequests(pageNumber = 1) {
    setLoading(true);
    setError('');

    try {
      const data = await request(
        `requirements?page=${pageNumber}&limit=10`,
      );

      setRequests(Array.isArray(data.data) ? data.data : []);
      setPage(Number(data.page || 1));
      setTotalPages(Number(data.totalPages || 1));
      setTotalRequests(Number(data.total || 0));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadServices();
  }, []);

  function changeTab(value: 'SERVICES' | 'REQUESTS') {
    setTab(value);
    setError('');
    setSuccess('');

    if (value === 'SERVICES') {
      void loadServices();
    } else {
      void loadRequests(1);
    }
  }

  function openRequest(item: HiringService) {
    clientRequestId.current = crypto.randomUUID();
    submittedPayload.current = null;

    setError('');
    setSuccess('');

    let city = '';

    try {
      const dealer = JSON.parse(
        localStorage.getItem('dealer') || '{}',
      );

      city = dealer.city || '';
    } catch {}

    setForm({
      ...EMPTY_FORM,
      workCity: city,
    });

    setSelected(item);
  }

  function updateForm(
    key: keyof typeof EMPTY_FORM,
    value: string,
  ) {
    setForm(previous => ({
      ...previous,
      [key]: value,
    }));
  }

  async function submitRequest(e: FormEvent) {
    e.preventDefault();

    if (!selected || submitLock.current) return;

    const vacancies = Number(form.vacancies);

    if (
      !Number.isInteger(vacancies) ||
      vacancies < 1 ||
      vacancies > 10000
    ) {
      setError('Please enter a valid number of candidates');
      return;
    }

    if (
      form.minimumSalary !== '' &&
      form.maximumSalary !== '' &&
      Number(form.minimumSalary) > Number(form.maximumSalary)
    ) {
      setError('Minimum salary cannot exceed maximum salary');
      return;
    }

    const payload = JSON.stringify({
      ...form,
      serviceId: selected.id,
      expectedHiringCharge: Number(selected.hiringCharge),
      vacancies,
      minimumSalary: form.minimumSalary === ''
        ? null : Number(form.minimumSalary),
      maximumSalary: form.maximumSalary === ''
        ? null : Number(form.maximumSalary),
      expectedJoiningDate: form.expectedJoiningDate || null,
    });

    if (
      submittedPayload.current !== null &&
      submittedPayload.current !== payload
    ) {
      setError(
        'The previous submission may already have been received. Restore the original details and retry, or check My Requests before creating another request.',
      );
      return;
    }

    submittedPayload.current = payload;

    if (!clientRequestId.current) {
      clientRequestId.current = crypto.randomUUID();
    }

    submitLock.current = true;
    setSaving(true);
    setError('');

    try {
      const data = await request('requirements', {
        method: 'POST',
        body: JSON.stringify({
          ...JSON.parse(payload),
          clientRequestId: clientRequestId.current,
        }),
      });

      clientRequestId.current = null;
      submittedPayload.current = null;

      setSelected(null);
      setForm({ ...EMPTY_FORM });
      setTab('REQUESTS');

      setSuccess(
        `Hiring request MP-${String(data.id).padStart(6, '0')} submitted successfully.`,
      );

      await loadRequests(1);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      submitLock.current = false;
      setSaving(false);
    }
  }

  const filteredServices = services.filter(item =>
    `${item.name} ${item.description || ''}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );

  const totalCharge =
    Number(selected?.hiringCharge || 0) *
    Math.max(0, Number(form.vacancies) || 0);

  const inputClass =
    'w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-900 outline-none focus:border-orange-500';

  return (
    <main className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl space-y-5 px-4 py-6">

        <header className="rounded-[2rem] border border-white/10 bg-white/10 p-5 shadow-xl">

          <a
            href="/dealer-portal"
            className="text-sm font-bold text-orange-300"
          >
            ← Back to Dashboard
          </a>

          <div className="mt-4 text-3xl">👥</div>

          <h1 className="mt-2 text-3xl font-black">
            Manpower Services
          </h1>

          <p className="mt-2 text-sm text-white/70">
            Find suitable staff for your business through
            Aditya Solars recruitment services.
          </p>

          <div className="mt-4 rounded-xl bg-orange-500/10 p-3 text-xs text-orange-200">
            One-time hiring charges. Staff salary and employment
            remain your responsibility.
          </div>
        </header>

        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/10 p-2">
          {([
            ['SERVICES', 'Available Services'],
            ['REQUESTS', 'My Requests'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              disabled={loading || saving}
              onClick={() => changeTab(value)}
              className={`rounded-xl px-3 py-3 text-sm font-bold ${
                tab === value
                  ? 'bg-orange-400 text-slate-950'
                  : 'text-white/80'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {error && !selected && (
          <div role="alert" className="rounded-xl bg-red-100 p-4 text-sm text-red-800">
            {error}
            <button
              onClick={() => changeTab(tab)}
              className="ml-2 font-bold underline"
            >
              Retry
            </button>
          </div>
        )}

        {success && (
          <div className="rounded-xl bg-green-100 p-4 text-sm font-semibold text-green-800">
            {success}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl bg-white/10 p-8 text-center">
            Loading manpower services...
          </div>
        ) : tab === 'SERVICES' ? (
          <section className="space-y-4">

            <input
              className={inputClass}
              placeholder="Search hiring services..."
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            {filteredServices.length === 0 ? (
              <div className="rounded-2xl bg-white/10 p-8 text-center">
                <p className="font-bold">No services available</p>
                <p className="mt-2 text-sm text-white/60">
                  Please check again later.
                </p>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {filteredServices.map(item => (
                  <article
                    key={item.id}
                    className="rounded-[1.5rem] bg-white p-5 text-slate-900 shadow-xl"
                  >
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-orange-100 p-3 text-2xl">
                        👤
                      </div>

                      <div>
                        <h2 className="text-lg font-black">
                          {item.name}
                        </h2>
                        <p className="text-xs text-slate-500">
                          Recruitment Service
                        </p>
                      </div>
                    </div>

                    {item.description && (
                      <p className="mt-4 whitespace-pre-wrap text-sm text-slate-600">
                        {item.description}
                      </p>
                    )}

                    <div className="mt-5 border-t pt-4">
                      <p className="text-xs text-slate-500">
                        Hiring charge per candidate
                      </p>

                      <p className="mt-1 text-3xl font-black text-emerald-700">
                        {money(item.hiringCharge)}
                      </p>

                      <p className="text-xs text-slate-500">
                        One-time service charge
                      </p>
                    </div>

                    <button
                      onClick={() => openRequest(item)}
                      className="mt-5 w-full rounded-xl bg-orange-400 px-4 py-3 font-black text-slate-950"
                    >
                      Raise Hiring Request
                    </button>
                  </article>
                ))}
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">
                My Hiring Requests ({totalRequests})
              </h2>

              <button
                onClick={() => loadRequests(page)}
                className="text-sm font-bold text-orange-300"
              >
                Refresh
              </button>
            </div>

            {requests.length === 0 ? (
              <div className="rounded-2xl bg-white/10 p-8 text-center">
                No hiring requests yet.
              </div>
            ) : requests.map(item => (
              <article
                key={item.id}
                className="rounded-2xl bg-white p-5 text-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      MP-{String(item.id).padStart(6, '0')}
                    </p>

                    <h2 className="mt-1 text-lg font-black">
                      {item.serviceName || item.designation}
                    </h2>
                  </div>

                  <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                    STATUS_COLORS[item.status] || 'bg-slate-100'
                  }`}>
                    {STATUS_LABELS[item.status] || item.status}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                  <div>
                    <p className="text-xs text-slate-500">Candidates</p>
                    <p className="font-bold">{item.vacancies}</p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Work City</p>
                    <p className="font-bold">{item.workCity || '—'}</p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Per Candidate</p>
                    <p className="font-bold">
                      {money(item.hiringChargePerCandidate)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-slate-500">Total Hiring Charge</p>
                    <p className="font-black text-emerald-700">
                      {money(item.totalHiringCharge)}
                    </p>
                  </div>
                </div>

                {item.dealerRemarks && (
                  <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">
                    {item.dealerRemarks}
                  </p>
                )}

                <p className="mt-4 text-xs text-slate-500">
                  Requested on {new Date(item.createdAt).toLocaleDateString('en-IN')}
                </p>
              </article>
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-between gap-3">
                <button
                  disabled={page <= 1}
                  onClick={() => loadRequests(page - 1)}
                  className="rounded-xl bg-white/10 px-4 py-2 disabled:opacity-40"
                >
                  Previous
                </button>

                <span className="text-sm">
                  {page} / {totalPages}
                </span>

                <button
                  disabled={page >= totalPages}
                  onClick={() => loadRequests(page + 1)}
                  className="rounded-xl bg-white/10 px-4 py-2 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </section>
        )}

        {selected && (
          <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4">
            <section
              role="dialog"
              aria-modal="true"
              aria-label="Hiring request"
              className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-3xl bg-white text-slate-900 sm:rounded-3xl"
            >
              <header className="sticky top-0 z-10 flex items-start justify-between border-b bg-white p-5">
                <div>
                  <p className="text-xs text-slate-500">Hiring Request</p>
                  <h2 className="text-xl font-black">{selected.name}</h2>
                </div>

                <button
                  disabled={saving}
                  onClick={() => {
                    setSelected(null);
                    setError('');
                  }}
                  aria-label="Close"
                  className="text-2xl text-slate-500"
                >
                  ×
                </button>
              </header>

              <form onSubmit={submitRequest} className="space-y-4 p-5">
                {error && (
                  <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                    {error}
                  </div>
                )}

                <label className="block space-y-1">
                  <span className="text-sm font-bold">
                    Number of Candidates *
                  </span>
                  <input
                    required
                    type="number"
                    min="1"
                    max="10000"
                    step="1"
                    value={form.vacancies}
                    onChange={e => updateForm('vacancies', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-sm font-bold">Employment Type</span>
                  <select
                    value={form.employmentType}
                    onChange={e => updateForm('employmentType', e.target.value)}
                    className={inputClass}
                  >
                    <option value="FULL_TIME">Full Time</option>
                    <option value="PART_TIME">Part Time</option>
                    <option value="CONTRACT">Contract</option>
                    <option value="INTERN">Intern</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-sm font-bold">Work City *</span>
                  <input
                    required
                    maxLength={150}
                    value={form.workCity}
                    onChange={e => updateForm('workCity', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-sm font-bold">Work Address</span>
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={form.workAddress}
                    onChange={e => updateForm('workAddress', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {([
                    ['minimumSalary', 'Min. Monthly Salary'],
                    ['maximumSalary', 'Max. Monthly Salary'],
                  ] as const).map(([key, label]) => (
                    <label key={key} className="block space-y-1">
                      <span className="text-xs font-bold">{label}</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={form[key]}
                        onChange={e => updateForm(key, e.target.value)}
                        className={inputClass}
                      />
                    </label>
                  ))}
                </div>

                <label className="block space-y-1">
                  <span className="text-sm font-bold">Expected Joining Date</span>
                  <input
                    type="date"
                    value={form.expectedJoiningDate}
                    onChange={e => updateForm('expectedJoiningDate', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-sm font-bold">
                    Additional Requirements
                  </span>
                  <textarea
                    rows={3}
                    maxLength={5000}
                    placeholder="Experience, qualifications or other requirements..."
                    value={form.dealerRemarks}
                    onChange={e => updateForm('dealerRemarks', e.target.value)}
                    className={inputClass}
                  />
                </label>

                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <p className="text-sm font-bold text-emerald-800">
                    Hiring Charge Summary
                  </p>

                  <div className="mt-3 flex justify-between gap-3 text-sm">
                    <span>Per candidate</span>
                    <span className="font-bold">
                      {money(selected.hiringCharge)}
                    </span>
                  </div>

                  <div className="mt-2 flex justify-between text-sm">
                    <span>Candidates</span>
                    <span className="font-bold">{form.vacancies}</span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-emerald-200 pt-3">
                    <span className="font-bold">Total Hiring Charge</span>
                    <span className="text-xl font-black text-emerald-800">
                      {money(totalCharge)}
                    </span>
                  </div>

                  <p className="mt-3 text-xs text-slate-600">
                    Candidate salary is separate.
                    Submitting this request does not collect payment.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full rounded-xl bg-orange-400 px-4 py-4 font-black text-slate-950 disabled:opacity-50"
                >
                  {saving ? 'Submitting...' : 'Confirm Hiring Request'}
                </button>
              </form>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
