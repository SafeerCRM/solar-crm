'use client';

import {
  useCallback,
  useEffect,
  useState,
} from 'react';

import Link from 'next/link';
import axios from 'axios';

import {
  DISPUTE_STATUSES,
  getDisputeUserRoles,
  DISPUTE_EXPORT_ROLES,
  DISPUTE_LEGAL_NAVIGATION_ROLES,
  DISPUTE_LEGAL_READ_ROLES,
  DISPUTE_REASONS,
  DISPUTE_EVIDENCE_CATEGORIES,
  DisputeStatus,
  DisputePermissions,
  ProjectDispute,
  DisputeHistory,
  DisputeEvidence,
  disputeLabel,
  disputeStatusClass,
  disputeError,
  listProjectDisputes,
  getDisputeDetails,
  updateDisputeStatus,
  addDisputeRemarks,
  getDisputeFilterOptions,
  getDisputeLegalCase,
  listDisputeEvidence,
  uploadDisputeEvidence,
  getDisputeEvidenceUrl,
  exportDisputesCsv,
} from '@/lib/projectDisputes';

const SCOPES = [
  'ACTIVE',
  'RESOLVED',
  'WITHDRAWN',
  'ALL',
] as const;

type Scope = typeof SCOPES[number];

type Filters = {
  search: string;
  status: string;
  reason: string;
  source: string;
  branch: string;
  city: string;
  projectOwnerId: string;
  advisorId: string;
  fromDate: string;
  toDate: string;
};

const emptyFilters: Filters = {
  search: '',
  status: '',
  reason: '',
  source: '',
  branch: '',
  city: '',
  projectOwnerId: '',
  advisorId: '',
  fromDate: '',
  toDate: '',
};

type Summary = {
  totalDisputes: number;
  activeDisputes: number;
  resolvedDisputes: number;
  withdrawnDisputes: number;
  uniqueProjects: number;
};

type Detail = {
  dispute: ProjectDispute;
  history: DisputeHistory[];
  isClosed: boolean;
  permissions: DisputePermissions;
};

type FilterOption = {
  id: string | number;
  name: string;
};

type LegalContext = {
  legalCase: {
    id: number;
    caseNumber: string;
    title: string;
    status: string;
    description?: string;
    assignedAdvisorName?: string;
    courtOrAuthority?: string;
    nextHearingDate?: string;
  };
  parties: {
    id: number;
    partyName: string;
    partyRole: string;
    partyType: string;
  }[];
  hearings: {
    id: number;
    hearingDate: string;
    status: string;
    outcome?: string;
  }[];
};

const emptySummary: Summary = {
  totalDisputes: 0,
  activeDisputes: 0,
  resolvedDisputes: 0,
  withdrawnDisputes: 0,
  uniqueProjects: 0,
};

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50';

function formatDate(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${disputeStatusClass(status)}`}
    >
      {disputeLabel(status)}
    </span>
  );
}

function Info({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-gray-500">
        {label}
      </p>
      <p className="mt-1 break-words text-sm font-medium text-gray-900">
        {value ?? '—'}
      </p>
    </div>
  );
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold text-gray-600">
        {label}
      </span>

      <select
        className={inputClass}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">All {label}</option>

        {options.map((option) => (
          <option key={option} value={option}>
            {disputeLabel(option)}
          </option>
        ))}
      </select>
    </label>
  );
}

function SearchableFilter({
  label,
  type,
  value,
  onChange,
}: {
  label: string;
  type: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<FilterOption[]>([]);
  const [selectedName, setSelectedName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!value) {
      setSelectedName('');
      setSearch('');
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;

    let active = true;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError('');

      try {
        const response = await getDisputeFilterOptions(
          type,
          search,
        );

        if (!active) return;

        const options: FilterOption[] =
          Array.isArray(response.items)
            ? response.items
            : [];

        if (
          type === 'ADVISOR' &&
          response.hasUnassignedAdvisor
        ) {
          options.unshift({
            id: 'UNASSIGNED',
            name: 'Unassigned',
          });
        }

        setItems(options);
      } catch (err) {
        if (active) {
          setError(disputeError(err));
          setItems([]);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [type, search, open]);

  return (
    <div className="relative min-w-0">
      <p className="mb-1.5 text-xs font-semibold text-gray-600">
        {label}
      </p>

      <button
        type="button"
        onClick={() => {
          setSearch('');
          setOpen(!open);
        }}
        className={`${inputClass} flex items-center justify-between text-left`}
      >
        <span className="truncate">
          {value
            ? selectedName || value
            : `All ${label}`}
        </span>
        <span className="ml-2 text-gray-400">⌄</span>
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close filter options"
            className="fixed inset-0 z-20 cursor-default"
            onClick={() => setOpen(false)}
          />

          <div className="absolute left-0 right-0 top-full z-30 mt-1 min-w-[200px] rounded-xl border bg-white p-2 shadow-xl">
            <input
              autoFocus
              value={search}
              maxLength={100}
              onChange={(event) =>
                setSearch(event.target.value)
              }
              placeholder={`Search ${label.toLowerCase()}...`}
              className={inputClass}
            />

            <div className="mt-2 max-h-56 overflow-y-auto">
              <button
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50"
                onClick={() => {
                  onChange('');
                  setSelectedName('');
                  setOpen(false);
                }}
              >
                All {label}
              </button>

              {loading && (
                <p className="p-3 text-xs text-gray-500">
                  Loading...
                </p>
              )}

              {error && (
                <p className="p-3 text-xs text-red-600">
                  {error}
                </p>
              )}

              {!loading && !error && !items.length && (
                <p className="p-3 text-xs text-gray-500">
                  No matching options
                </p>
              )}

              {items.map((item) => (
                <button
                  type="button"
                  key={`${item.id}-${item.name}`}
                  onClick={() => {
                    onChange(String(item.id));
                    setSelectedName(item.name);
                    setOpen(false);
                  }}
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
                >
                  {item.name}
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export default function DisputedProjectsPage() {
  const [userRoles, setUserRoles] = useState<string[]>([]);

  useEffect(() => {
    setUserRoles(getDisputeUserRoles());
  }, []);

  const canExport = userRoles.some((role) =>
    DISPUTE_EXPORT_ROLES.includes(role),
  );

  const canOpenLegal = userRoles.some((role) =>
    DISPUTE_LEGAL_NAVIGATION_ROLES.includes(role),
  );

  const canReadLegal = userRoles.some((role) =>
    DISPUTE_LEGAL_READ_ROLES.includes(role),
  );

  const [scope, setScope] = useState<Scope>('ACTIVE');
  const [filters, setFilters] =
    useState<Filters>({ ...emptyFilters });
  const [applied, setApplied] =
    useState<Filters>({ ...emptyFilters });

  const [rows, setRows] = useState<ProjectDispute[]>([]);
  const [summary, setSummary] =
    useState<Summary>(emptySummary);

  const [statusCounts, setStatusCounts] = useState<
    { status: string; count: number }[]
  >([]);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [showFilters, setShowFilters] = useState(true);

  const [selectedId, setSelectedId] =
    useState<number | null>(null);

  const [detail, setDetail] =
    useState<Detail | null>(null);

  const [detailLoading, setDetailLoading] =
    useState(false);

  const [detailError, setDetailError] = useState('');
  const [actionError, setActionError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [tab, setTab] = useState<
    'DETAILS' | 'HISTORY' | 'LEGAL' | 'EVIDENCE'
  >('DETAILS');

  const [nextStatus, setNextStatus] =
    useState<DisputeStatus | ''>('');

  const [statusRemarks, setStatusRemarks] =
    useState('');

  const [remarks, setRemarks] = useState('');

  const [legal, setLegal] =
    useState<LegalContext | null>(null);

  const [legalLoading, setLegalLoading] =
    useState(false);

  const [legalError, setLegalError] = useState('');

  const [evidence, setEvidence] =
    useState<DisputeEvidence[]>([]);

  const [evidenceLoading, setEvidenceLoading] =
    useState(false);

  const [evidenceError, setEvidenceError] =
    useState('');

  const [file, setFile] = useState<File | null>(null);
  const [fileTitle, setFileTitle] = useState('');
  const [fileCategory, setFileCategory] = useState('');
  const [fileRemarks, setFileRemarks] = useState('');
  const [fileInputKey, setFileInputKey] = useState(0);

  const setFilter = (
    key: keyof Filters,
    value: string,
  ) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const buildParams = useCallback(
    (selectedScope: Scope = scope) => {
      const params: Record<string, string | number> = {
        scope: selectedScope,
      };

      Object.entries(applied).forEach(([key, value]) => {
        if (value.trim()) {
          params[key] = value.trim();
        }
      });

      return params;
    },
    [scope, applied],
  );

  useEffect(() => {
    const controller = new AbortController();

    const load = async () => {
      setLoading(true);
      setError('');

      try {
        const [response, counts] = await Promise.all([
          listProjectDisputes(
            {
              ...buildParams(),
              page,
              limit: 25,
            },
            controller.signal,
          ),
          listProjectDisputes(
            {
              scope: 'ALL',
              page: 1,
              limit: 1,
            },
            controller.signal,
          ),
        ]);

        if (controller.signal.aborted) return;

        setRows(
          Array.isArray(response.data)
            ? response.data
            : [],
        );

        setSummary(counts.summary || emptySummary);
        setStatusCounts(counts.statusCounts || []);

        setTotal(response.pagination?.total || 0);

        const lastPage = Math.max(
          1,
          response.pagination?.totalPages || 1,
        );

        setTotalPages(lastPage);

        if (page > lastPage) {
          setPage(lastPage);
        }
      } catch (err) {
        if (
          controller.signal.aborted ||
          axios.isCancel(err)
        ) return;

        setRows([]);
        setError(disputeError(err));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => controller.abort();
  }, [buildParams, page, refreshKey]);

  const openDispute = (id: number) => {
    setDetail(null);
    setDetailError('');
    setActionError('');
    setSuccess('');
    setTab('DETAILS');
    setNextStatus('');
    setStatusRemarks('');
    setRemarks('');
    setLegal(null);
    setLegalError('');
    setEvidence([]);
    setEvidenceError('');
    setFile(null);
    setFileTitle('');
    setFileCategory('');
    setFileRemarks('');
    setFileInputKey((previous) => previous + 1);
    setSelectedId(id);
  };

  useEffect(() => {
    const id = Number(
      new URLSearchParams(
        window.location.search,
      ).get('disputeId'),
    );

    if (Number.isSafeInteger(id) && id > 0) {
      openDispute(id);
    }
  }, []);

  useEffect(() => {
    if (!selectedId) return;

    let active = true;

    setDetailLoading(true);
    setDetailError('');

    getDisputeDetails(selectedId)
      .then((response) => {
        if (active) setDetail(response);
      })
      .catch((err) => {
        if (active) {
          setDetailError(disputeError(err));
        }
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, refreshKey]);

  useEffect(() => {
    if (!selectedId || tab !== 'LEGAL' || !canReadLegal) return;

    let active = true;

    setLegalLoading(true);
    setLegalError('');

    getDisputeLegalCase(selectedId)
      .then((response) => {
        if (active) setLegal(response);
      })
      .catch((err) => {
        if (active) {
          setLegal(null);
          setLegalError(disputeError(err));
        }
      })
      .finally(() => {
        if (active) setLegalLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, tab, refreshKey, canReadLegal]);

  useEffect(() => {
    if (!selectedId || tab !== 'EVIDENCE' || !canReadLegal) return;

    let active = true;

    setEvidenceLoading(true);
    setEvidenceError('');

    listDisputeEvidence(selectedId)
      .then((response) => {
        if (!active) return;

        setEvidence(
          Array.isArray(response)
            ? response
            : response.data || [],
        );
      })
      .catch((err) => {
        if (active) {
          setEvidence([]);
          setEvidenceError(disputeError(err));
        }
      })
      .finally(() => {
        if (active) setEvidenceLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedId, tab, refreshKey, canReadLegal]);

  const closeDetail = useCallback(() => {
    if (saving) return;

    setSelectedId(null);
    setDetail(null);
  }, [saving]);

  useEffect(() => {
    if (!selectedId) return;

    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeDetail();
      }
    };

    window.addEventListener('keydown', handler);

    return () =>
      window.removeEventListener('keydown', handler);
  }, [selectedId, closeDetail]);

  const refresh = () => {
    setRefreshKey((previous) => previous + 1);
  };

  const applyFilters = () => {
    if (
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      setError('From date cannot be after To date.');
      return;
    }

    setPage(1);
    setApplied({ ...filters });
  };

  const changeScope = (value: Scope) => {
    setScope(value);
    setPage(1);

    setFilters((previous) => ({
      ...previous,
      status: '',
    }));

    setApplied((previous) => ({
      ...previous,
      status: '',
    }));
  };

  const saveStatus = async () => {
    if (
      !selectedId ||
      !detail?.permissions.canUpdateStatus ||
      !nextStatus ||
      !statusRemarks.trim() ||
      saving
    ) return;

    const closing = [
      'RESOLVED',
      'WITHDRAWN',
    ].includes(nextStatus);

    if (closing && !detail.permissions.canResolve) {
      return;
    }

    if (
      closing &&
      !window.confirm(
        'Close this dispute and return the project to normal? The linked Legal case and existing payments will remain unchanged.',
      )
    ) return;

    setSaving(true);
    setActionError('');
    setSuccess('');

    try {
      await updateDisputeStatus(
        selectedId,
        nextStatus,
        statusRemarks.trim(),
      );

      setSuccess(
        closing
          ? 'Dispute closed. Project returned to normal.'
          : 'Dispute status updated successfully.',
      );

      setNextStatus('');
      setStatusRemarks('');
      refresh();
    } catch (err) {
      setActionError(disputeError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveRemarks = async () => {
    if (
      !selectedId ||
      !detail?.permissions.canAddRemarks ||
      !remarks.trim() ||
      saving
    ) return;

    setSaving(true);
    setActionError('');
    setSuccess('');

    try {
      await addDisputeRemarks(
        selectedId,
        remarks.trim(),
      );

      setRemarks('');
      setSuccess('Remarks added successfully.');
      refresh();
    } catch (err) {
      setActionError(disputeError(err));
    } finally {
      setSaving(false);
    }
  };

  const saveEvidence = async () => {
    if (
      !selectedId ||
      detail?.isClosed ||
      !file ||
      !fileTitle.trim() ||
      !fileCategory ||
      saving
    ) return;

    if (
      ![
        'application/pdf',
        'image/jpeg',
        'image/png',
        'image/webp',
      ].includes(file.type)
    ) {
      setActionError(
        'Only PDF, JPG, PNG and WEBP are allowed.',
      );
      return;
    }

    if (file.size > 25 * 1024 * 1024) {
      setActionError('File must not exceed 25 MB.');
      return;
    }

    setSaving(true);
    setActionError('');
    setSuccess('');

    try {
      const form = new FormData();

      form.append('file', file);
      form.append('title', fileTitle.trim());
      form.append('category', fileCategory);
      form.append('remarks', fileRemarks.trim());

      await uploadDisputeEvidence(selectedId, form);

      setFile(null);
      setFileTitle('');
      setFileCategory('');
      setFileRemarks('');
      setFileInputKey((previous) => previous + 1);

      setSuccess('Evidence uploaded successfully.');
      refresh();
    } catch (err) {
      setActionError(disputeError(err));
    } finally {
      setSaving(false);
    }
  };

  const openEvidence = async (
    documentId: number,
    download = false,
  ) => {
    if (!selectedId) return;

    setActionError('');

    const popup = window.open('about:blank', '_blank');

    if (!popup) {
      setActionError('Please allow pop-ups to view evidence.');
      return;
    }

    popup.opener = null;

    try {
      const response = await getDisputeEvidenceUrl(
        selectedId,
        documentId,
        download,
      );

      if (
        typeof response.url !== 'string' ||
        !response.url.startsWith('https://')
      ) {
        throw new Error('Invalid document URL');
      }

      popup.location.href = response.url;
    } catch (err) {
      popup.close();
      setActionError(disputeError(err));
    }
  };

  const downloadCsv = async () => {
    if (exporting || !canExport) return;

    setExporting(true);
    setError('');

    try {
      const blob = await exportDisputesCsv(
        buildParams(),
      );

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');

      anchor.href = url;
      anchor.download =
        `disputed-projects-${new Date().toISOString().slice(0, 10)}.csv`;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(
        () => URL.revokeObjectURL(url),
        1000,
      );
    } catch (err) {
      setError(disputeError(err));
    } finally {
      setExporting(false);
    }
  };

  const dispute = detail?.dispute;

  const availableStatuses = DISPUTE_STATUSES.filter(
    (status) =>
      status !== dispute?.status &&
      (
        !['RESOLVED', 'WITHDRAWN'].includes(status) ||
        detail?.permissions.canResolve
      ),
  );

  const filterStatuses = DISPUTE_STATUSES.filter(
    (status) =>
      scope === 'ALL' ||
      (scope === 'RESOLVED' && status === 'RESOLVED') ||
      (scope === 'WITHDRAWN' && status === 'WITHDRAWN') ||
      (
        scope === 'ACTIVE' &&
        !['RESOLVED', 'WITHDRAWN'].includes(status)
      ),
  );

  return (
    <div className="min-h-screen space-y-5 bg-gray-50 p-3 sm:p-6">

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
            Project Management
          </p>

          <h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl">
            Disputed Projects
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Track customer disputes, Legal cases and resolution progress.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className={secondaryButton}
          >
            Refresh
          </button>

          {canExport && (
          <button
            type="button"
            onClick={() => void downloadCsv()}
            disabled={exporting || loading}
            className={primaryButton}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'Active Disputes',
            count: summary.activeDisputes,
            scope: 'ACTIVE' as Scope,
            style: 'border-red-200 bg-red-50 text-red-700',
          },
          {
            label: 'Resolved',
            count: summary.resolvedDisputes,
            scope: 'RESOLVED' as Scope,
            style: 'border-emerald-200 bg-emerald-50 text-emerald-700',
          },
          {
            label: 'Withdrawn',
            count: summary.withdrawnDisputes,
            scope: 'WITHDRAWN' as Scope,
            style: 'border-gray-200 bg-white text-gray-700',
          },
          {
            label: 'Total Disputes',
            count: summary.totalDisputes,
            scope: 'ALL' as Scope,
            style: 'border-blue-200 bg-blue-50 text-blue-700',
          },
        ].map((item) => (
          <button
            type="button"
            key={item.label}
            onClick={() => changeScope(item.scope)}
            className={`rounded-xl border p-4 text-left shadow-sm transition hover:shadow-md ${item.style} ${
              scope === item.scope
                ? 'ring-2 ring-blue-400 ring-offset-2'
                : ''
            }`}
          >
            <p className="text-xs font-semibold sm:text-sm">
              {item.label}
            </p>

            <p className="mt-2 text-3xl font-bold">
              {Number(item.count || 0).toLocaleString('en-IN')}
            </p>
          </button>
        ))}
      </div>

      {!!statusCounts.length && (
        <div className="flex flex-wrap gap-2 rounded-xl border bg-white p-3">
          {statusCounts.map((item) => (
            <span
              key={item.status}
              className={`rounded-full px-3 py-1.5 text-xs font-medium ${disputeStatusClass(item.status)}`}
            >
              {disputeLabel(item.status)}: {item.count}
            </span>
          ))}
        </div>
      )}

      <div className="rounded-xl border bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
          <div className="flex flex-wrap gap-2">
            {SCOPES.map((item) => (
              <button
                type="button"
                key={item}
                onClick={() => changeScope(item)}
                className={`rounded-lg px-4 py-2 text-sm font-semibold ${
                  scope === item
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {disputeLabel(item)}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowFilters(!showFilters)}
            className={secondaryButton}
          >
            {showFilters ? 'Hide Filters' : 'Show Filters'}
          </button>
        </div>

        {showFilters && (
          <div className="space-y-4 p-4">
            <input
              value={filters.search}
              onChange={(event) =>
                setFilter('search', event.target.value)
              }
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  applyFilters();
                }
              }}
              placeholder="Search customer, phone, project serial, dispute or Legal case number..."
              className={inputClass}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <SelectField
                label="Status"
                value={filters.status}
                options={filterStatuses}
                onChange={(value) =>
                  setFilter('status', value)
                }
              />

              <SelectField
                label="Reason"
                value={filters.reason}
                options={DISPUTE_REASONS}
                onChange={(value) =>
                  setFilter('reason', value)
                }
              />

              <SelectField
                label="Source"
                value={filters.source}
                options={['PROJECT', 'PAYMENT_COLLECTION']}
                onChange={(value) =>
                  setFilter('source', value)
                }
              />

              <SearchableFilter
                label="Branch"
                type="BRANCH"
                value={filters.branch}
                onChange={(value) =>
                  setFilter('branch', value)
                }
              />

              <SearchableFilter
                label="City"
                type="CITY"
                value={filters.city}
                onChange={(value) =>
                  setFilter('city', value)
                }
              />

              <SearchableFilter
                label="Project Owner"
                type="PROJECT_OWNER"
                value={filters.projectOwnerId}
                onChange={(value) =>
                  setFilter('projectOwnerId', value)
                }
              />

              <SearchableFilter
                label="Legal Advisor"
                type="ADVISOR"
                value={filters.advisorId}
                onChange={(value) =>
                  setFilter('advisorId', value)
                }
              />

              <label>
                <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                  Reported From
                </span>
                <input
                  type="date"
                  value={filters.fromDate}
                  onChange={(event) =>
                    setFilter('fromDate', event.target.value)
                  }
                  className={inputClass}
                />
              </label>

              <label>
                <span className="mb-1.5 block text-xs font-semibold text-gray-600">
                  Reported To
                </span>
                <input
                  type="date"
                  value={filters.toDate}
                  onChange={(event) =>
                    setFilter('toDate', event.target.value)
                  }
                  className={inputClass}
                />
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondaryButton}
                onClick={() => {
                  setFilters({ ...emptyFilters });
                  setApplied({ ...emptyFilters });
                  setPage(1);
                }}
              >
                Clear Filters
              </button>

              <button
                type="button"
                onClick={applyFilters}
                className={primaryButton}
              >
                Apply Filters
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-gray-600">
          {total.toLocaleString('en-IN')} matching disputes
        </p>
        <p className="text-xs text-gray-500">
          Page {page} of {totalPages}
        </p>
      </div>

      {loading ? (
        <div className="rounded-xl border bg-white p-12 text-center text-sm text-gray-500">
          Loading disputed projects...
        </div>
      ) : !rows.length ? (
        <div className="rounded-xl border bg-white p-12 text-center">
          <h2 className="font-semibold text-gray-700">
            No disputed projects found
          </h2>
          <p className="mt-2 text-sm text-gray-500">
            Try changing the filters or selecting another status.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {rows.map((item) => (
            <article
              key={item.id}
              className="overflow-hidden rounded-xl border bg-white shadow-sm"
            >
              <div className="border-b bg-gray-50/70 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-blue-700">
                      {item.disputeNumber}
                    </p>

                    <h2 className="mt-1 break-words text-lg font-bold text-gray-900">
                      {item.customerName || 'Customer'}
                    </h2>
                  </div>

                  <StatusBadge status={item.status} />
                </div>

                <p className="mt-2 text-sm text-gray-500">
                  {item.projectSerial || `Project #${item.projectId}`}
                  {' · '}
                  {item.branchName || 'Branch not set'}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 p-4">
                <Info
                  label="Dispute Reason"
                  value={disputeLabel(item.reason)}
                />

                <Info
                  label="Customer Phone"
                  value={item.customerPhone}
                />

                <Info
                  label="Project Owner"
                  value={item.projectOwnerName}
                />

                <Info
                  label="Legal Advisor"
                  value={item.assignedAdvisorName || 'Unassigned'}
                />

                <Info
                  label="Legal Case"
                  value={item.legalCaseNumber}
                />

                <Info
                  label="Legal Case Status"
                  value={disputeLabel(item.legalCaseStatus)}
                />

                <Info
                  label="Reported By"
                  value={item.createdByName}
                />

                <Info
                  label="Days Open"
                  value={item.daysOpen}
                />
              </div>

              <div className="px-4 pb-4">
                <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600 line-clamp-2">
                  {item.initialRemarks}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t p-4">
                <Link
                  href={`/project/${item.projectId}`}
                  className="text-sm font-medium text-blue-700 hover:underline"
                >
                  Open Project
                </Link>

                <button
                  type="button"
                  onClick={() => openDispute(item.id)}
                  className={primaryButton}
                >
                  View Dispute
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="flex items-center justify-center gap-3 py-3">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => setPage((previous) => previous - 1)}
          className={secondaryButton}
        >
          Previous
        </button>

        <span className="text-sm font-medium text-gray-600">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages || loading}
          onClick={() => setPage((previous) => previous + 1)}
          className={secondaryButton}
        >
          Next
        </button>
      </div>

      {selectedId !== null && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-2 sm:p-5"
          onClick={closeDetail}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Dispute details"
            className="flex max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex shrink-0 items-start justify-between gap-3 border-b bg-gray-50 p-4 sm:p-5">
              <div>
                <p className="text-xs font-semibold text-blue-700">
                  {dispute?.disputeNumber || 'Dispute Details'}
                </p>

                <h2 className="mt-1 text-xl font-bold text-gray-900">
                  {dispute?.customerName || 'Dispute Record'}
                </h2>

                {dispute && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <StatusBadge status={dispute.status} />

                    <span className="text-xs text-gray-500">
                      {dispute.projectSerial || `Project #${dispute.projectId}`}
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={closeDetail}
                aria-label="Close dispute details"
                className="rounded-lg border bg-white px-3 py-1 text-2xl text-gray-600"
              >
                ×
              </button>
            </div>

            <div className="flex shrink-0 gap-1 overflow-x-auto border-b p-2">
              {(
                ['DETAILS', 'HISTORY', 'LEGAL', 'EVIDENCE'] as const
              ).filter((item) =>
                item !== 'LEGAL' || canReadLegal
              ).map((item) => (
                <button
                  type="button"
                  key={item}
                  disabled={saving}
                  onClick={() => {
                    setTab(item);
                    setActionError('');
                  }}
                  className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${
                    tab === item
                      ? 'bg-blue-600 text-white'
                      : 'text-gray-600 hover:bg-gray-100'
                  }`}
                >
                  {item === 'LEGAL'
                    ? 'Legal Case'
                    : disputeLabel(item)}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">

              {detailLoading && (
                <p className="text-sm text-gray-500">
                  Loading dispute details...
                </p>
              )}

              {detailError && (
                <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {detailError}
                </p>
              )}

              {actionError && (
                <p
                  role="alert"
                  className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                >
                  {actionError}
                </p>
              )}

              {success && (
                <p
                  role="status"
                  className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700"
                >
                  {success}
                </p>
              )}

              {detail && dispute && tab === 'DETAILS' && (
                <>
                  <div className="grid grid-cols-2 gap-4 rounded-xl border p-4 sm:grid-cols-3">
                    <Info label="Customer Phone" value={dispute.customerPhone} />
                    <Info label="Branch" value={dispute.branchName} />
                    <Info label="City" value={dispute.city} />
                    <Info label="Project Owner" value={dispute.projectOwnerName} />
                    <Info label="Reason" value={disputeLabel(dispute.reason)} />
                    <Info label="Source" value={disputeLabel(dispute.source)} />
                    <Info label="Reported By" value={dispute.createdByName} />
                    <Info label="Reported At" value={formatDate(dispute.createdAt)} />
                    <Info label="Legal Case" value={dispute.legalCaseNumber} />
                  </div>

                  <div className="rounded-xl border p-4">
                    <h3 className="font-semibold text-gray-900">
                      Original Dispute Remarks
                    </h3>

                    <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">
                      {dispute.initialRemarks}
                    </p>
                  </div>

                  {detail.isClosed && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                      <h3 className="font-semibold text-emerald-900">
                        Dispute Closed
                      </h3>

                      <p className="mt-1 text-xs text-emerald-700">
                        {formatDate(dispute.closedAt)}
                      </p>

                      <p className="mt-3 whitespace-pre-wrap break-words text-sm text-emerald-900">
                        {dispute.closureRemarks}
                      </p>

                      <p className="mt-3 text-xs text-emerald-700">
                        This dispute cycle is closed. The linked Legal case remains available.
                      </p>
                    </div>
                  )}

                  {detail.permissions.canUpdateStatus && (
                    <div className="space-y-3 rounded-xl border p-4">
                      <h3 className="font-semibold text-gray-900">
                        Update Dispute Status
                      </h3>

                      <select
                        value={nextStatus}
                        disabled={saving || detailLoading}
                        onChange={(event) =>
                          setNextStatus(event.target.value as DisputeStatus | '')
                        }
                        className={inputClass}
                      >
                        <option value="">Select new status</option>

                        {availableStatuses.map((status) => (
                          <option key={status} value={status}>
                            {disputeLabel(status)}
                          </option>
                        ))}
                      </select>

                      <textarea
                        rows={4}
                        maxLength={5000}
                        value={statusRemarks}
                        disabled={saving}
                        onChange={(event) =>
                          setStatusRemarks(event.target.value)
                        }
                        placeholder="Enter mandatory remarks explaining this status change..."
                        className={inputClass}
                      />

                      {['RESOLVED', 'WITHDRAWN'].includes(nextStatus) && (
                        <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">
                          This will close the dispute and return the project to normal. Project amounts, payments and the linked Legal case will not be modified.
                        </p>
                      )}

                      <button
                        type="button"
                        disabled={
                          saving ||
                          detailLoading ||
                          !nextStatus ||
                          !statusRemarks.trim()
                        }
                        onClick={() => void saveStatus()}
                        className={primaryButton}
                      >
                        {saving ? 'Saving...' : 'Update Status'}
                      </button>
                    </div>
                  )}

                  {detail.permissions.canAddRemarks && (
                    <div className="space-y-3 rounded-xl border p-4">
                      <h3 className="font-semibold text-gray-900">
                        Add Progress Remarks
                      </h3>

                      <textarea
                        rows={4}
                        maxLength={5000}
                        value={remarks}
                        disabled={saving}
                        onChange={(event) =>
                          setRemarks(event.target.value)
                        }
                        placeholder="Record customer discussions, follow-up or progress..."
                        className={inputClass}
                      />

                      <button
                        type="button"
                        disabled={saving || detailLoading || !remarks.trim()}
                        onClick={() => void saveRemarks()}
                        className={primaryButton}
                      >
                        Add Remarks
                      </button>
                    </div>
                  )}
                </>
              )}

              {detail && tab === 'HISTORY' && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-gray-900">
                    Dispute Activity History
                  </h3>

                  {!detail.history?.length && (
                    <p className="text-sm text-gray-500">
                      No activity recorded.
                    </p>
                  )}

                  {(detail.history || []).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-r-xl border border-l-4 border-l-blue-500 p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-2">
                        <h4 className="text-sm font-semibold text-gray-900">
                          {disputeLabel(item.action)}
                        </h4>

                        <span className="text-xs text-gray-500">
                          {formatDate(item.createdAt)}
                        </span>
                      </div>

                      <p className="mt-1 text-xs font-medium text-blue-700">
                        {item.performedByName}
                      </p>

                      {item.previousStatus && item.newStatus && (
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                          <StatusBadge status={item.previousStatus} />
                          <span className="text-gray-400">→</span>
                          <StatusBadge status={item.newStatus} />
                        </div>
                      )}

                      {item.remarks && (
                        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-gray-700">
                          {item.remarks}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {detail && tab === 'LEGAL' && (
                <div className="space-y-4">
                  {legalLoading && (
                    <p className="text-sm text-gray-500">
                      Loading linked Legal case...
                    </p>
                  )}

                  {legalError && (
                    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                      {legalError}
                    </p>
                  )}

                  {legal?.legalCase && (
                    <>
                      <div className="space-y-4 rounded-xl border border-purple-200 bg-purple-50 p-4">
                        <div className="flex flex-wrap justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-purple-700">
                              {legal.legalCase.caseNumber}
                            </p>

                            <h3 className="mt-1 font-bold text-purple-900">
                              {legal.legalCase.title}
                            </h3>
                          </div>

                          <StatusBadge status={legal.legalCase.status} />
                        </div>

                        <div className="grid grid-cols-2 gap-4">
                          <Info
                            label="Assigned Advisor"
                            value={legal.legalCase.assignedAdvisorName || 'Unassigned'}
                          />
                          <Info
                            label="Court / Authority"
                            value={legal.legalCase.courtOrAuthority}
                          />
                          <Info
                            label="Next Hearing"
                            value={formatDate(legal.legalCase.nextHearingDate)}
                          />
                        </div>

                        {canOpenLegal && (
                        <Link
                          href={`/legal?caseId=${legal.legalCase.id}`}
                          className="inline-block rounded-lg bg-purple-700 px-4 py-2 text-sm font-semibold text-white"
                        >
                          Open Legal Management
                        </Link>
                        )}
                      </div>

                      <div className="rounded-xl border p-4">
                        <h3 className="mb-3 font-semibold text-gray-900">
                          Case Parties
                        </h3>

                        {(legal.parties || []).map((party) => (
                          <div key={party.id} className="border-b py-3 last:border-b-0">
                            <p className="text-sm font-medium text-gray-900">
                              {party.partyName}
                            </p>
                            <p className="text-xs text-gray-500">
                              {disputeLabel(party.partyType)}
                              {' · '}
                              {disputeLabel(party.partyRole)}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-xl border p-4">
                        <h3 className="mb-3 font-semibold text-gray-900">
                          Hearings
                        </h3>

                        {!legal.hearings?.length && (
                          <p className="text-sm text-gray-500">
                            No hearings recorded.
                          </p>
                        )}

                        {(legal.hearings || []).map((hearing) => (
                          <div key={hearing.id} className="border-b py-3 last:border-b-0">
                            <div className="flex flex-wrap justify-between gap-2">
                              <p className="text-sm font-medium text-gray-900">
                                {formatDate(hearing.hearingDate)}
                              </p>
                              <StatusBadge status={hearing.status} />
                            </div>

                            {hearing.outcome && (
                              <p className="mt-2 text-sm text-gray-600">
                                {hearing.outcome}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {detail && tab === 'EVIDENCE' && (
                <div className="space-y-4">
                  <h3 className="font-semibold text-gray-900">
                    Supporting Evidence
                  </h3>

                  {evidenceLoading && (
                    <p className="text-sm text-gray-500">
                      Loading evidence...
                    </p>
                  )}

                  {evidenceError && (
                    <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                      {evidenceError}
                    </p>
                  )}

                  {canReadLegal && !evidenceLoading && !evidenceError && !evidence.length && (
                    <p className="rounded-lg bg-gray-50 p-4 text-sm text-gray-500">
                      No supporting documents uploaded.
                    </p>
                  )}

                  {!canReadLegal && (
                    <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                      You can submit supporting evidence for an active
                      dispute. Existing documents are restricted to
                      authorised management users and Legal Advisors.
                    </p>
                  )}

                  {canReadLegal && evidence.map((document) => (
                    <div
                      key={document.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4"
                    >
                      <div className="min-w-0">
                        <p className="break-words text-sm font-semibold text-gray-900">
                          {document.title}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          {disputeLabel(document.category)}
                          {' · '}
                          {formatDate(document.createdAt)}
                        </p>
                        <p className="mt-1 break-all text-xs text-gray-500">
                          {document.fileName}
                        </p>
                        {document.remarks && (
                          <p className="mt-2 text-sm text-gray-600">
                            {document.remarks}
                          </p>
                        )}
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => void openEvidence(document.id)}
                          className={secondaryButton}
                        >
                          View
                        </button>

                        <button
                          type="button"
                          onClick={() => void openEvidence(document.id, true)}
                          className={secondaryButton}
                        >
                          Download
                        </button>
                      </div>
                    </div>
                  ))}

                  {!detail.isClosed && (
                    <div className="space-y-3 rounded-xl border p-4">
                      <h3 className="font-semibold text-gray-900">
                        Upload Evidence
                      </h3>

                      <input
                        value={fileTitle}
                        maxLength={255}
                        disabled={saving}
                        onChange={(event) =>
                          setFileTitle(event.target.value)
                        }
                        placeholder="Document title"
                        className={inputClass}
                      />

                      <select
                        value={fileCategory}
                        disabled={saving}
                        onChange={(event) =>
                          setFileCategory(event.target.value)
                        }
                        className={inputClass}
                      >
                        <option value="">Select document category</option>

                        {DISPUTE_EVIDENCE_CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {disputeLabel(category)}
                          </option>
                        ))}
                      </select>

                      <textarea
                        rows={3}
                        maxLength={5000}
                        value={fileRemarks}
                        disabled={saving}
                        onChange={(event) =>
                          setFileRemarks(event.target.value)
                        }
                        placeholder="Document remarks (optional)"
                        className={inputClass}
                      />

                      <input
                        key={fileInputKey}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png,image/webp"
                        disabled={saving}
                        onChange={(event) =>
                          setFile(event.target.files?.[0] || null)
                        }
                        className={inputClass}
                      />

                      <p className="text-xs text-gray-500">
                        PDF, JPG, PNG or WEBP. Maximum 25 MB.
                        Evidence is also linked to the Legal case.
                      </p>

                      <button
                        type="button"
                        disabled={
                          saving ||
                          detailLoading ||
                          !file ||
                          !fileTitle.trim() ||
                          !fileCategory
                        }
                        onClick={() => void saveEvidence()}
                        className={primaryButton}
                      >
                        {saving ? 'Uploading...' : 'Upload Evidence'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t bg-gray-50 p-4">
              {dispute && (
                <Link
                  href={`/project/${dispute.projectId}`}
                  className="text-sm font-semibold text-blue-700 hover:underline"
                >
                  Open Original Project
                </Link>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={closeDetail}
                className={secondaryButton}
              >
                Close
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
