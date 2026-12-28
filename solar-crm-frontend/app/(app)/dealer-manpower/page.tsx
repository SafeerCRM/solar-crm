'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import { getAuthHeaders } from '@/lib/authHeaders';
import ManpowerCandidates from './components/ManpowerCandidates';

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
  APPROVED: ['RECRUITING', 'FILLED', 'ON_HOLD', 'CANCELLED'],
  RECRUITING: ['FILLED', 'ON_HOLD', 'CANCELLED'],
  PARTIALLY_FILLED: ['FILLED'],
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

type HiringService = {
  id: number;
  name: string;
  description: string | null;
  hiringCharge: number | string;
  isActive: boolean;
};

const EMPTY_FORM = {
  dealerId: '',
  serviceId: '',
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

type HrManager = {
  id: number;
  name: string;
  servingCity?: string | null;
  isHidden?: boolean;
};

type ManpowerChange = {
  id: number;
  changeType: string;
  previousValues?: Record<string, any> | null;
  newValues?: Record<string, any> | null;
  actorName?: string;
  actorId: number;
  remarks?: string;
  createdAt: string;
};

type ManpowerPayment = {
  checkoutId: number;
  status: string;
  paidAmount: number;
  paymentMode?: string | null;
  paymentReference?: string | null;
  paidAt?: string | null;
  paymentRecordedByName?: string | null;
  paymentRemarks?: string | null;
};

type Requirement = {
  payment?: ManpowerPayment | null;
  serviceId?: number | null;
  serviceNameSnapshot?: string | null;
  hiringChargePerCandidate?: number | string | null;
  totalHiringCharge?: number | string | null;
  assignedHrUserId?: number | null;
  assignedHrManager?: HrManager | null;
  changeHistory?: ManpowerChange[];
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
  const [hrFilter, setHrFilter] = useState('');
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);

  const [hrManagers, setHrManagers] = useState<HrManager[]>([]);
  const [hrSearch, setHrSearch] = useState('');
  const [hrLoading, setHrLoading] = useState(false);
  const [hrOptionsError, setHrOptionsError] = useState('');
  const [selectedHrId, setSelectedHrId] = useState('');
  const [assignmentRemarks, setAssignmentRemarks] = useState('');

  const [editingRequirement, setEditingRequirement] =
    useState<Requirement | null>(null);

  const [editRemarks, setEditRemarks] = useState('');

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    employmentModel: '',
    assignedHrUserId: '',
  });

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [roles, setRoles] = useState<string[]>([]);

  const [paymentPolicy, setPaymentPolicy] = useState<{
    allowOfflinePayments: boolean;
  } | null>(null);

  const [offlineRequestId, setOfflineRequestId] =
    useState('');

  const [offlinePayment, setOfflinePayment] = useState({
    mode: 'BANK_TRANSFER',
    reference: '',
    amount: '',
    remarks: '',
    confirmed: false,
  });

  const canCreateOffline =
    roles.includes('OWNER') &&
    paymentPolicy?.allowOfflinePayments === true;

  useEffect(() => {
    axios.get(
      `${API}/dealer-manpower/payment-settings`,
      { headers: getAuthHeaders() },
    ).then(res => {
      setPaymentPolicy(res.data);
    }).catch(() => {
      setPaymentPolicy(null);
    });
  }, []);

  const [hiringServices, setHiringServices] =
    useState<HiringService[]>([]);

  const [serviceSearch, setServiceSearch] = useState('');
  const [servicesLoading, setServicesLoading] = useState(false);
  const [servicesError, setServicesError] = useState('');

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
        const id = Number(payload.sub);
        setCurrentUserId(Number.isInteger(id) && id > 0 ? id : null);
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
          assignedHrUserId: filters.assignedHrUserId || undefined,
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
    if (!showForm || selectedDealer || editingRequirement) return;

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
  }, [dealerSearch, showForm, selectedDealer, editingRequirement]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadHrManagers() {
      setHrLoading(true);
      setHrOptionsError('');

      try {
        const res = await axios.get(
          `${API}/dealer-manpower/hr-manager-options`,
          {
            headers: getAuthHeaders(),
            signal: controller.signal,
          }
        );

        setHrManagers(res.data || []);
      } catch (err) {
        if (!axios.isCancel(err)) {
          setHrOptionsError(errorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setHrLoading(false);
        }
      }
    }

    void loadHrManagers();

    return () => controller.abort();
  }, []);

  function canModifyRequirement(item: Requirement) {
    return canUpdateStatus && [
      'PENDING',
      'APPROVED',
      'RECRUITING',
      'ON_HOLD',
    ].includes(item.status);
  }

  function openEditForm(item: Requirement) {
    if (!canModifyRequirement(item)) return;

    const values = { ...EMPTY_FORM };

    for (const key of Object.keys(values) as (keyof typeof EMPTY_FORM)[]) {
      values[key] = String(item[key] ?? '');
    }

    setEditingRequirement(item);
    setEditRemarks('');
    setForm(values);
    setSelectedDealer(item.dealer || null);
    setError('');
    setSuccess('');
    setDetail(null);
    setShowForm(true);
  }

  function updateForm(key: keyof typeof EMPTY_FORM, value: string) {
    if (editingRequirement) {
      if (
        key === 'dealerId' ||
        key === 'employmentModel' ||
        key === 'serviceId'
      ) return;

      if (
        editingRequirement.serviceId &&
        ['designation', 'vacancies'].includes(key)
      ) return;

      if (
        key === 'vacancies' &&
        editingRequirement.status !== 'PENDING'
      ) return;
    }
    setForm((previous) => ({ ...previous, [key]: value }));
  }

  async function loadHiringServices() {
    setServicesLoading(true);
    setServicesError('');
    setHiringServices([]);

    try {
      const res = await axios.get(
        `${API}/dealer-manpower/services`,
        { headers: getAuthHeaders() },
      );

      setHiringServices(
        Array.isArray(res.data) ? res.data : [],
      );
    } catch (err) {
      setServicesError(errorMessage(err));
    } finally {
      setServicesLoading(false);
    }
  }

  function openForm() {
    if (!canCreateOffline) {
      setError(
        'New requirements must be raised through Dealer App advance payment.',
      );
      return;
    }

    setOfflineRequestId(crypto.randomUUID());

    setOfflinePayment({
      mode: 'BANK_TRANSFER',
      reference: '',
      amount: '',
      remarks: '',
      confirmed: false,
    });

    setServiceSearch('');
    void loadHiringServices();
    setEditingRequirement(null);
    setEditRemarks('');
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
      assignedHrUserId: hrFilter === 'ME'
        ? String(currentUserId || '')
        : hrFilter,
    });
  }

  function clearFilters() {
    setHrFilter('');
    setSearch('');
    setStatus('');
    setModel('');
    setPage(1);
    setFilters({
      search: '',
      status: '',
      employmentModel: '',
      assignedHrUserId: '',
    });
  }

  async function createRequirement(e: React.FormEvent) {
    e.preventDefault();

    if (saving) return;

    if (!editingRequirement) {
      if (!canCreateOffline) {
        setError('Offline manpower payments are not allowed');
        return;
      }

      if (
        !offlinePayment.reference.trim() ||
        !offlinePayment.confirmed
      ) {
        setError(
          'Provide the payment reference and confirm receipt of the advance payment.',
        );
        return;
      }

      if (
        !Number.isFinite(Number(offlinePayment.amount)) ||
        Number(offlinePayment.amount) <= 0 ||
        Math.round(Number(offlinePayment.amount) * 100) !==
          Math.round(hiringTotal * 100)
      ) {
        setError('Full advance payment is required');
        return;
      }
    }

    if (!form.dealerId) {
      setError('Please select a dealer');
      return;
    }

    if (
      !editingRequirement &&
      !hiringServices.some(
        item => String(item.id) === form.serviceId,
      )
    ) {
      setError('Please select an available hiring service');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const payload = {
        ...form,
        dealerId: Number(form.dealerId),
        serviceId: form.serviceId
          ? Number(form.serviceId) : null,
        vacancies: Number(form.vacancies),
        minimumSalary: form.minimumSalary === ''
          ? null : Number(form.minimumSalary),
        maximumSalary: form.maximumSalary === ''
          ? null : Number(form.maximumSalary),
      };

      if (editingRequirement) {
        const {
          dealerId,
          employmentModel,
          serviceId,
          ...editableFields
        } = payload;

        if (
          editingRequirement.status !== 'PENDING' &&
          !editRemarks.trim()
        ) {
          setError('Editing remarks are required after approval');
          return;
        }

        await axios.patch(
          `${API}/dealer-manpower/requirements/${editingRequirement.id}`,
          {
            ...editableFields,
            remarks: editRemarks.trim(),
          },
          { headers: getAuthHeaders() }
        );

        setShowForm(false);
        setEditingRequirement(null);
        setSuccess('Requirement updated successfully');

        await openDetail(editingRequirement.id);
        await loadRequirements();
      } else {
        await axios.post(
          `${API}/dealer-manpower/requirements`,
          {
            ...payload,
            clientRequestId: offlineRequestId,
            paymentMode: offlinePayment.mode,
            paymentReference: offlinePayment.reference.trim(),
            paidAmount: offlinePayment.amount,
            paymentRemarks: offlinePayment.remarks.trim(),
            expectedHiringCharge: Number(
              hiringServices.find(
                item => String(item.id) === form.serviceId,
              )?.hiringCharge,
            ),
          },
          { headers: getAuthHeaders() }
        );

        setShowForm(false);
        setSuccess('Manpower requirement created successfully');
        clearFilters();
        void loadRequirements();
      }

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
      setSelectedHrId(String(res.data.assignedHrUserId ?? ''));
      setAssignmentRemarks('');
      setHrSearch('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveHrAssignment() {
    if (!detail || saving || !canModifyRequirement(detail)) return;

    const nextId = selectedHrId ? Number(selectedHrId) : null;
    const previousId = detail.assignedHrUserId ?? null;

    if (nextId === previousId) return;

    if (previousId !== null && !assignmentRemarks.trim()) {
      setError('Remarks are required for reassignment or unassignment');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.patch(
        `${API}/dealer-manpower/requirements/${detail.id}/assignment`,
        {
          assignedHrUserId: nextId,
          remarks: assignmentRemarks.trim(),
        },
        { headers: getAuthHeaders() }
      );

      await openDetail(detail.id);
      await loadRequirements();

      setSuccess(
        nextId === null
          ? 'HR Manager unassigned successfully'
          : 'HR assignment updated successfully'
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus() {
    if (!detail || !nextStatus || saving) return;

    if (
      ['REJECTED', 'CANCELLED', 'ON_HOLD', 'FILLED'].includes(nextStatus) &&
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

  const selectedHiringService = hiringServices.find(
    item => String(item.id) === form.serviceId,
  );

  const filteredHiringServices = hiringServices.filter(
    item => `${item.name} ${item.description || ''}`
      .toLowerCase()
      .includes(serviceSearch.trim().toLowerCase()),
  );

  const hiringTotal =
    Number(selectedHiringService?.hiringCharge || 0) *
    Math.max(0, Number(form.vacancies) || 0);

  const hiringMoney = (value: number | string) =>
    Number(value).toLocaleString('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 2,
    });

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
                Manage dealer hiring services, recruitment requests and service fulfilment.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              {roles.includes('OWNER') && (
                <Link
                  href="/dealer-manpower/settings"
                  className="rounded-xl border border-white/40 px-4 py-3 text-sm font-bold text-white hover:bg-white/10"
                >
                  Hiring Service Settings
                </Link>
              )}

            {canCreateOffline ? (
              <button
                onClick={openForm}
                className="rounded-xl bg-white px-5 py-3 text-sm font-bold text-blue-900 shadow-sm hover:bg-blue-50"
              >
                + Record Paid Requirement
              </button>
            ) : (
              <div className="rounded-xl border border-white/20 px-4 py-3 text-sm text-blue-100">
                {paymentPolicy
                  ? paymentPolicy.allowOfflinePayments
                    ? 'Offline payment entry is restricted to OWNER'
                    : 'New requests through Dealer App — ICICI advance payment'
                  : 'Payment policy unavailable'}
              </div>
            )}
            </div>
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
                setHrFilter('');
                setPage(1);
                setFilters({
                  search: '',
                  status: value,
                  employmentModel: '',
                  assignedHrUserId: '',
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

          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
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

            <select
              className={inputClass}
              value={hrFilter}
              onChange={(e) => setHrFilter(e.target.value)}
              aria-label="Filter by HR Manager"
            >
              <option value="">All HR Assignments</option>
              {currentUserId && roles.includes('HR_MANAGER') && (
                <option value="ME">Assigned to Me</option>
              )}
              <option value="UNASSIGNED">Unassigned</option>
              {hrManagers.map((hr) => (
                <option key={hr.id} value={String(hr.id)}>
                  {hr.name}
                </option>
              ))}
            </select>
          </div>

          {hrOptionsError && (
            <p className="mt-2 text-sm text-red-600">{hrOptionsError}</p>
          )}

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
                      <p className="font-semibold">
                        {item.serviceId
                          ? 'Hiring Service'
                          : label(item.employmentModel)}
                      </p>

                      {item.totalHiringCharge != null && (
                        <p className="mt-1 font-bold text-emerald-700">
                          {hiringMoney(item.totalHiringCharge)}
                        </p>
                      )}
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

                  <div className={`mt-4 rounded-xl border p-3 ${
                    item.payment
                      ? 'border-emerald-200 bg-emerald-50'
                      : 'border-slate-200 bg-slate-50'
                  }`}>
                    <p className="text-xs font-semibold text-slate-600">
                      Advance Payment
                    </p>

                    <p className={`mt-1 font-bold ${
                      item.payment
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                    }`}>
                      {item.payment
                        ? money(item.payment.paidAmount) + ' Received'
                        : 'No payment record'}
                    </p>

                    {item.payment && (
                      <p className="mt-1 text-xs text-slate-500">
                        {item.payment.paymentMode === 'ONLINE'
                          ? 'ICICI · Aditya Trading'
                          : label(item.payment.paymentMode || '')}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 p-3">
                    <p className="text-xs font-semibold text-indigo-600">
                      Assigned HR Manager
                    </p>
                    <p className="mt-1 text-sm font-bold text-indigo-950">
                      {item.assignedHrManager?.name ||
                        (item.assignedHrUserId ? 'Manager unavailable' : 'Unassigned')}
                      {item.assignedHrManager?.isHidden ? ' (Inactive)' : ''}
                    </p>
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
            aria-label={editingRequirement ? 'Edit manpower requirement' : 'New manpower requirement'}
            className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-bold">
                  {editingRequirement ? 'Edit Manpower Requirement' : 'New Manpower Requirement'}
                </h2>
                <p className="text-sm text-slate-500">
                  {editingRequirement
                    ? `MP-${String(editingRequirement.id).padStart(6, '0')} · Changes will be recorded in history`
                    : "Enter the dealer's staffing requirements."}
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

              {editingRequirement ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold text-slate-500">Dealer · Locked</p>
                  <p className="mt-1 font-bold">
                    {editingRequirement.dealer?.dealerName || 'Dealer unavailable'}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {label(editingRequirement.employmentModel)} · Employment model locked
                  </p>
                  {editingRequirement.status !== 'PENDING' && (
                    <p className="mt-2 text-xs text-slate-500">
                      Vacancy count is locked after approval.
                    </p>
                  )}
                </div>
              ) : (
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
              )}

              {!editingRequirement && (
                <Field title="Select Hiring Service *">
                  <div className="space-y-3">
                    {servicesError && (
                      <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                        {servicesError}
                        <button
                          type="button"
                          onClick={loadHiringServices}
                          className="ml-3 font-bold underline"
                        >
                          Retry
                        </button>
                      </div>
                    )}

                    {selectedHiringService ? (
                      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="font-bold">
                              {selectedHiringService.name}
                            </p>
                            <p className="mt-1 text-sm text-slate-600">
                              {selectedHiringService.description}
                            </p>
                          </div>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => setForm(previous => ({
                              ...previous,
                              serviceId: '',
                              designation: '',
                            }))}
                            className="text-sm font-bold text-blue-700"
                          >
                            Change
                          </button>
                        </div>

                        <p className="mt-3 text-lg font-bold text-blue-800">
                          {hiringMoney(selectedHiringService.hiringCharge)}
                        </p>

                        <p className="text-xs text-slate-600">
                          One-time hiring charge per candidate
                        </p>
                      </div>
                    ) : (
                      <>
                        <input
                          className={inputClass}
                          value={serviceSearch}
                          onChange={e => setServiceSearch(e.target.value)}
                          placeholder="Search hiring services..."
                        />

                        <div className="max-h-64 overflow-y-auto rounded-xl border">
                          {servicesLoading ? (
                            <p className="p-4 text-sm text-slate-500">
                              Loading hiring services...
                            </p>
                          ) : filteredHiringServices.length === 0 ? (
                            <div className="p-4 text-sm text-slate-500">
                              No available hiring services found.
                              {roles.includes('OWNER') && (
                                <Link
                                  href="/dealer-manpower/settings"
                                  className="ml-2 font-bold text-blue-700"
                                >
                                  Manage Services
                                </Link>
                              )}
                            </div>
                          ) : filteredHiringServices.map(item => (
                            <button
                              key={item.id}
                              type="button"
                              disabled={saving}
                              onClick={() => setForm(previous => ({
                                ...previous,
                                serviceId: String(item.id),
                                designation: item.name,
                                employmentModel: 'RECRUITMENT',
                              }))}
                              className="flex w-full items-center justify-between gap-3 border-b p-4 text-left hover:bg-blue-50"
                            >
                              <div>
                                <p className="font-bold">{item.name}</p>
                                <p className="text-xs text-slate-500">
                                  {item.description}
                                </p>
                              </div>

                              <p className="whitespace-nowrap font-bold text-blue-700">
                                {hiringMoney(item.hiringCharge)}
                              </p>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                </Field>
              )}

              {editingRequirement?.serviceId && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <p className="text-xs font-semibold text-blue-700">
                    Agreed Hiring Charges · Locked
                  </p>

                  <p className="mt-1 font-bold">
                    {editingRequirement.serviceNameSnapshot}
                  </p>

                  <p className="mt-2 text-sm text-slate-600">
                    {hiringMoney(editingRequirement.hiringChargePerCandidate ?? 0)}
                    {' × '}
                    {editingRequirement.vacancies} candidate(s)
                  </p>

                  <p className="mt-1 text-xl font-bold text-blue-800">
                    {hiringMoney(editingRequirement.totalHiringCharge ?? 0)}
                  </p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field title="Designation *">
                  <input
                    required
                    maxLength={150}
                    className={inputClass}
                    disabled={
                      saving ||
                      !editingRequirement ||
                      !!editingRequirement.serviceId
                    }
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
                    disabled={
                      saving ||
                      (!!editingRequirement && (
                        !!editingRequirement.serviceId ||
                        editingRequirement.status !== 'PENDING'
                      ))
                    }
                    value={form.vacancies}
                    onChange={(e) => updateForm('vacancies', e.target.value)}
                  />
                </Field>

                {!editingRequirement && selectedHiringService && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:col-span-2">
                    <p className="text-xs font-semibold text-emerald-700">
                      Total Hiring Charge
                    </p>

                    <p className="mt-1 text-sm text-slate-600">
                      {hiringMoney(selectedHiringService.hiringCharge)}
                      {' × '}
                      {form.vacancies || '0'} candidate(s)
                    </p>

                    <p className="mt-1 text-2xl font-bold text-emerald-800">
                      {hiringMoney(hiringTotal)}
                    </p>

                    <p className="mt-2 text-xs text-slate-500">
                      One-time recruitment service charge.
                      Candidate salary is separate and payable by the dealer.
                    </p>
                  </div>
                )}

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

              {!editingRequirement && canCreateOffline && (
                <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                  <h3 className="font-bold text-emerald-900">
                    Record Received Advance Payment
                  </h3>

                  <p className="text-sm text-emerald-800">
                    Required advance: {hiringMoney(hiringTotal)}
                  </p>

                  <Field title="Payment Mode">
                    <select
                      className={inputClass}
                      value={offlinePayment.mode}
                      onChange={e => setOfflinePayment(previous => ({
                        ...previous,
                        mode: e.target.value,
                        confirmed: false,
                      }))}
                    >
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="UPI">UPI</option>
                      <option value="CASH">Cash</option>
                      <option value="CHEQUE">Cleared Cheque</option>
                    </select>
                  </Field>

                  <Field title="Payment / Receipt Reference *">
                    <input
                      required
                      maxLength={200}
                      className={inputClass}
                      value={offlinePayment.reference}
                      onChange={e => setOfflinePayment(previous => ({
                        ...previous,
                        reference: e.target.value,
                        confirmed: false,
                      }))}
                    />
                  </Field>

                  <Field title="Amount Received *">
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      className={inputClass}
                      value={offlinePayment.amount}
                      onChange={e => setOfflinePayment(previous => ({
                        ...previous,
                        amount: e.target.value,
                        confirmed: false,
                      }))}
                    />
                  </Field>

                  <Field title="Payment Remarks">
                    <textarea
                      rows={2}
                      className={inputClass}
                      value={offlinePayment.remarks}
                      onChange={e => setOfflinePayment(previous => ({
                        ...previous,
                        remarks: e.target.value,
                      }))}
                    />
                  </Field>

                  <label className="flex items-start gap-3 text-sm font-semibold text-emerald-900">
                    <input
                      required
                      type="checkbox"
                      checked={offlinePayment.confirmed}
                      onChange={e => setOfflinePayment(previous => ({
                        ...previous,
                        confirmed: e.target.checked,
                      }))}
                    />

                    I confirm the full advance has been received by
                    Aditya Trading. This is not an unpaid request.
                  </label>
                </section>
              )}

              {editingRequirement && (
                <Field title={editingRequirement.status === 'PENDING'
                  ? 'Editing Remarks'
                  : 'Editing Remarks *'}>
                  <textarea
                    className={inputClass}
                    rows={3}
                    value={editRemarks}
                    required={editingRequirement.status !== 'PENDING'}
                    onChange={(e) => setEditRemarks(e.target.value)}
                    placeholder="Reason for changing this requirement"
                  />
                </Field>
              )}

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
                  {saving
                    ? 'Saving...'
                    : editingRequirement ? 'Save Changes' : 'Record Payment & Create Request'}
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
              {success && (
                <div role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700">
                  {success}
                </div>
              )}
              {error && (
                <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 rounded-xl bg-slate-50 p-4 text-sm">
                {[
                  ['Employment Model', detail.serviceId
                    ? 'Hiring Service'
                    : label(detail.employmentModel)],
                  ['Hiring Charge Per Candidate',
                    detail.hiringChargePerCandidate != null
                      ? hiringMoney(detail.hiringChargePerCandidate)
                      : 'Not configured'],
                  ['Total Hiring Charge',
                    detail.totalHiringCharge != null
                      ? hiringMoney(detail.totalHiringCharge)
                      : 'Not configured'],
                  ['Advance Payment',
                    detail.payment
                      ? money(detail.payment.paidAmount) + ' Received'
                      : 'No payment record'],
                  ['Payment Mode',
                    detail.payment?.paymentMode === 'ONLINE'
                      ? 'ICICI (Aditya Trading)'
                      : label(detail.payment?.paymentMode || '')],
                  ['Payment Reference',
                    detail.payment?.paymentReference],
                  ['Payment Date',
                    dateTime(detail.payment?.paidAt || undefined)],
                  ['Payment Recorded By',
                    detail.payment?.paymentRecordedByName ||
                    (detail.payment?.paymentMode === 'ONLINE'
                      ? 'ICICI verified payment'
                      : '—')],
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
                ['Payment Remarks', detail.payment?.paymentRemarks],
              ].map(([title, value]) => value && (
                <div key={title}>
                  <h3 className="text-sm font-bold">{title}</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">
                    {value}
                  </p>
                </div>
              ))}

              <section className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-bold">HR Assignment</h3>
                    <p className="mt-1 text-sm text-slate-500">
                      Responsible HR Manager for this requirement
                    </p>
                  </div>

                  {canModifyRequirement(detail) && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => openEditForm(detail)}
                      className="rounded-xl border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700"
                    >
                      Edit Requirement
                    </button>
                  )}
                </div>

                <div className="rounded-xl border bg-white p-3">
                  <p className="text-xs text-slate-500">Currently assigned</p>
                  <p className="mt-1 font-bold">
                    {detail.assignedHrManager?.name ||
                      (detail.assignedHrUserId ? 'Manager unavailable' : 'Unassigned')}
                    {detail.assignedHrManager?.isHidden ? ' (Inactive)' : ''}
                  </p>
                </div>

                {canModifyRequirement(detail) && (
                  <>
                    <Field title="Search HR Manager">
                      <input
                        className={inputClass}
                        value={hrSearch}
                        onChange={(e) => setHrSearch(e.target.value)}
                        placeholder="Search by name or city"
                        disabled={saving}
                      />
                    </Field>

                    <div className="max-h-56 overflow-y-auto rounded-xl border bg-white">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => setSelectedHrId('')}
                        className={`block w-full border-b p-3 text-left text-sm ${
                          selectedHrId === '' ? 'bg-indigo-100 font-bold' : 'hover:bg-slate-50'
                        }`}
                      >
                        Unassigned
                      </button>

                      {hrLoading ? (
                        <p className="p-3 text-sm text-slate-500">Loading HR Managers...</p>
                      ) : hrManagers.filter((hr) =>
                        `${hr.name} ${hr.servingCity || ''}`
                          .toLowerCase().includes(hrSearch.trim().toLowerCase())
                      ).map((hr) => (
                        <button
                          type="button"
                          key={hr.id}
                          disabled={saving}
                          onClick={() => setSelectedHrId(String(hr.id))}
                          className={`block w-full border-b p-3 text-left ${
                            selectedHrId === String(hr.id)
                              ? 'bg-indigo-100'
                              : 'hover:bg-slate-50'
                          }`}
                        >
                          <p className="text-sm font-bold">{hr.name}</p>
                          <p className="text-xs text-slate-500">{hr.servingCity || 'City not specified'}</p>
                        </button>
                      ))}

                      {!hrLoading && !hrManagers.some((hr) =>
                        `${hr.name} ${hr.servingCity || ''}`
                          .toLowerCase().includes(hrSearch.trim().toLowerCase())
                      ) && (
                        <p className="p-3 text-sm text-slate-500">
                          No matching HR Managers
                        </p>
                      )}
                    </div>

                    {hrOptionsError && (
                      <p className="text-sm text-red-600">{hrOptionsError}</p>
                    )}

                    <p className="text-sm font-semibold text-indigo-700">
                      Selected: {selectedHrId
                        ? hrManagers.find((hr) => String(hr.id) === selectedHrId)?.name ||
                          detail.assignedHrManager?.name || 'Manager unavailable'
                        : 'Unassigned'}
                    </p>

                    <Field title={detail.assignedHrUserId
                      ? 'Assignment Remarks (required for changes)'
                      : 'Assignment Remarks'}>
                      <textarea
                        className={inputClass}
                        rows={2}
                        value={assignmentRemarks}
                        disabled={saving}
                        onChange={(e) => setAssignmentRemarks(e.target.value)}
                        placeholder="Reason for assignment or reassignment"
                      />
                    </Field>

                    <button
                      type="button"
                      className={buttonClass}
                      disabled={
                        saving ||
                        hrLoading ||
                        !!hrOptionsError ||
                        selectedHrId === String(detail.assignedHrUserId ?? '')
                      }
                      onClick={saveHrAssignment}
                    >
                      {saving ? 'Saving...' : 'Save HR Assignment'}
                    </button>
                  </>
                )}
              </section>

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
                      <option key={value} value={value}>{value === 'FILLED' ? 'Mark as Fulfilled' : label(value)}</option>
                    ))}
                  </select>

                  <textarea
                    rows={3}
                    className={inputClass}
                    placeholder={
                      nextStatus === 'FILLED'
                        ? 'Enter fulfilment details (required)'
                        : 'Enter remarks'
                    }
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                  />

                  <button
                    disabled={
                      !nextStatus ||
                      saving ||
                      (nextStatus === 'FILLED' && !remarks.trim())
                    }
                    onClick={updateStatus}
                    className={buttonClass}
                  >
                    {saving ? 'Updating...' : 'Update Status'}
                  </button>
                </section>
              )}

              {canUpdateStatus && (
                <ManpowerCandidates
                  key={detail.id}
                  requirementId={detail.id}
                  requirementStatus={detail.status}
                  vacancies={detail.vacancies}
                />
              )}

              <section>
                <h3 className="mb-4 font-bold">Requirement Change History</h3>

                {!(detail.changeHistory || []).length ? (
                  <p className="rounded-xl border border-dashed p-4 text-sm text-slate-500">
                    No requirement changes or HR assignments recorded yet.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(detail.changeHistory || []).map((entry) => (
                      <div key={entry.id} className="rounded-xl border bg-white p-4">
                        <p className="text-sm font-bold text-indigo-700">
                          {label(entry.changeType)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {entry.actorName || 'CRM User'} · {dateTime(entry.createdAt)}
                        </p>

                        <div className="mt-3 space-y-2">
                          {Object.keys(entry.newValues || {})
                            .filter((key) => key !== 'assignedHrUserId')
                            .map((key) => (
                            <div key={key} className="rounded-lg bg-slate-50 p-3 text-sm">
                              <p className="mb-2 text-xs font-semibold text-slate-500">
                                {key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}
                              </p>
                              <div className="grid gap-2 sm:grid-cols-2">
                                <div className="rounded-lg bg-red-50 p-2">
                                  <p className="text-xs text-red-600">Previous</p>
                                  <p className="mt-1 whitespace-pre-wrap break-words text-red-900">
                                    {String(entry.previousValues?.[key] ?? 'Not specified')}
                                  </p>
                                </div>
                                <div className="rounded-lg bg-green-50 p-2">
                                  <p className="text-xs text-green-600">Updated</p>
                                  <p className="mt-1 whitespace-pre-wrap break-words text-green-900">
                                    {String(entry.newValues?.[key] ?? 'Not specified')}
                                  </p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>

                        {entry.remarks && (
                          <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600">
                            Remarks: {entry.remarks}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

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
