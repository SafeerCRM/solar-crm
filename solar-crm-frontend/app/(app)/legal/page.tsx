
'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import imageCompression from 'browser-image-compression';
import { getAuthHeaders } from '@/lib/authHeaders';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;


const LEGAL_DOCUMENT_MAX_SIZE = 25 * 1024 * 1024;

const LEGAL_DOCUMENT_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
];

async function prepareLegalDocumentFile(
  file: File,
): Promise<File> {
  if (!LEGAL_DOCUMENT_TYPES.includes(file.type)) {
    throw new Error(
      'Only PDF, JPG, PNG and WEBP files are allowed',
    );
  }

  if (file.size > LEGAL_DOCUMENT_MAX_SIZE) {
    throw new Error('File must not exceed 25 MB');
  }

  if (file.type === 'application/pdf') {
    return file;
  }

  if (file.size <= 1024 * 1024) {
    return file;
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: 3,
    maxWidthOrHeight: 2400,
    useWebWorker: true,
    initialQuality: 0.9,
    fileType: file.type,
  });

  if (compressed.size >= file.size) {
    return file;
  }

  return new File([compressed], file.name, {
    type: compressed.type || file.type,
    lastModified: file.lastModified,
  });
}


const CASE_STATUSES = [
  'DRAFT',
  'UNDER_REVIEW',
  'NOTICE_STAGE',
  'PROCEEDINGS',
  'ON_HOLD',
  'SETTLED',
  'WITHDRAWN',
  'CLOSED',
] as const;

const CASE_DIRECTIONS = [
  'FILED_BY_COMPANY',
  'FILED_AGAINST_COMPANY',
] as const;

const PRIORITIES = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
] as const;

type LegalCase = {
  id: number;
  caseNumber: string;
  title: string;
  description: string | null;
  caseType: string;
  direction: string;
  status: string;
  priority: string;
  projectId: number | null;
  assignedAdvisorId: number | null;
  courtOrAuthority: string | null;
  externalCaseNumber: string | null;
  filingNumber: string | null;
  firNumber: string | null;
  cnrNumber: string | null;
  actName: string | null;
  actSection: string | null;
  filingDate: string | null;
  nextHearingDate: string | null;
  remarks: string | null;
  isConfidential: boolean;
  createdAt: string;
  assignedAdvisorName?: string | null;
  projectCustomerName?: string | null;
  projectSerial?: string | null;
  linkedProjectStatus?: string | null;
  linkedProjectHidden?: boolean | null;
  linkedProjectCancelled?: boolean | null;
};


type LegalCaseDocument = {
  id: number;
  caseId: number;
  title: string;
  category: string;
  remarks: string | null;
  fileName: string;
  mimeType: string;
  fileSize: string;
  uploadedBy: number | null;
  createdAt: string;
};


type LegalCaseHearing = {
  id: number;
  caseId: number;
  hearingDate: string;
  courtOrAuthority: string | null;
  status: string;
  outcome: string | null;
  proceedingsNotes: string | null;
  nextHearingDate: string | null;
  remarks: string | null;
  createdBy: number | null;
  updatedBy: number | null;
  createdAt: string;
  updatedAt: string;
};

type LegalHearingForm = {
  hearingDate: string;
  courtOrAuthority: string;
  status: string;
  outcome: string;
  proceedingsNotes: string;
  nextHearingDate: string;
  remarks: string;
};

const HEARING_STATUSES = [
  'SCHEDULED',
  'COMPLETED',
  'ADJOURNED',
  'CANCELLED',
  'POSTPONED',
] as const;

const initialHearingForm: LegalHearingForm = {
  hearingDate: '',
  courtOrAuthority: '',
  status: 'SCHEDULED',
  outcome: '',
  proceedingsNotes: '',
  nextHearingDate: '',
  remarks: '',
};

type LegalCaseParty = {
  id: number;
  caseId: number;
  partyType: string;
  partyRole: string;
  linkedRecordId: number | null;
  partyName: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  remarks: string | null;
  isPrimaryParty: boolean;
  createdAt: string;
};

type LegalPartyForm = {
  partyType: string;
  partyRole: string;
  partyName: string;
  linkedRecordId: string;
  phone: string;
  email: string;
  address: string;
  remarks: string;
  isPrimaryParty: boolean;
};

const PARTY_TYPES = [
  'COMPANY',
  'CUSTOMER',
  'STAFF',
  'VENDOR',
  'DEALER',
  'OTHER',
] as const;

const PARTY_ROLES = [
  'COMPLAINANT',
  'RESPONDENT',
  'PETITIONER',
  'DEFENDANT',
  'WITNESS',
  'OTHER',
] as const;

const initialPartyForm: LegalPartyForm = {
  partyType: 'CUSTOMER',
  partyRole: 'RESPONDENT',
  partyName: '',
  linkedRecordId: '',
  phone: '',
  email: '',
  address: '',
  remarks: '',
  isPrimaryParty: false,
};

type LegalCalendarEvent = {
  caseId: number;
  date: string;
  hearingId: number | null;
  hearingStatus: string;
  source: 'HEARING' | 'NEXT_HEARING';
  courtOrAuthority: string | null;
  caseNumber: string;
  title: string;
  caseType: string;
  caseStatus: string;
  priority: string;
  assignedAdvisorId: number | null;
  isConfidential: boolean;
};

type LegalUpcomingResponse = {
  days: number;
  startDate: string;
  endDateExclusive: string;
  totalEvents: number;
  counts: Record<string, number>;
  events: LegalCalendarEvent[];
};

type LegalCalendarResponse = {
  month: string;
  startDate: string;
  endDateExclusive: string;
  totalEvents: number;
  counts: Record<string, number>;
  events: LegalCalendarEvent[];
};

function legalToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}


function LegalIcon({
  name,
  className = 'h-6 w-6',
}: {
  name: string;
  className?: string;
}) {
  const paths: Record<string, React.ReactNode> = {
    HOME: <>
      <path d="m3 10 9-7 9 7v10H3z" />
      <path d="M9 20v-7h6v7" />
    </>,
    CALENDAR: <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18M8 14h2M14 14h2M8 17h2M14 17h2" />
    </>,
    UPCOMING: <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l4 2" />
    </>,
    SEARCH: <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 5 5" />
    </>,
    CASES: <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2" />
    </>,
    MY_CASES: <>
      <rect x="5" y="3" width="14" height="18" rx="2" />
      <circle cx="12" cy="9" r="2.5" />
      <path d="M8 16a4 4 0 0 1 8 0M9 19h6" />
    </>,
    CREATE: <>
      <path d="M13 3H5v18h14V9zM13 3v6h6M12 12v6M9 15h6" />
    </>,
    CASE_NUMBER: <>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <path d="M8 8h8M8 12h8M8 16h5" />
    </>,
    PARTY_NAME: <>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 20v-3a6 6 0 0 1 12 0v3M16 4a3 3 0 0 1 0 6M18 13a5 5 0 0 1 3 5v2" />
    </>,
    FILING_NUMBER: <>
      <path d="M13 3H5v18h14V9zM13 3v6h6M8 13h8M8 17h8" />
    </>,
    FIR_NUMBER: <>
      <path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z" />
      <path d="M12 8v5M12 16h.01" />
    </>,
    ADVOCATE: <>
      <circle cx="12" cy="6" r="3" />
      <path d="M4 21v-5a8 8 0 0 1 16 0v5M8 12l4 9 4-9M10 12l2 3 2-3" />
    </>,
    ACT_SECTION: <>
      <path d="M12 5C9 3 5 3 2 5v15c3-2 7-2 10 0 3-2 7-2 10 0V5c-3-2-7-2-10 0zM12 5v15M5 9h4M15 9h4M5 13h4M15 13h4" />
    </>,
    CASE_TYPE: <>
      <path d="M12 3v18M6 21h12M4 6h16M6 6l-4 8h8zM18 6l-4 8h8z" />
    </>,
    CNR_NUMBER: <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M6 8v8M9 8v8M13 8v8M16 8v8M19 8v8" />
    </>,
    COURT: <>
      <path d="m2 8 10-5 10 5zM4 10h16M6 10v8M10 10v8M14 10v8M18 10v8M3 18h18M2 21h20" />
    </>,
    HEARING_DATE: <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18m5 6 2 2 5-5" />
    </>,
    FILING_DATE: <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18M8 14h8M8 17h5" />
    </>,
    INFORMATION: <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7h.01" />
    </>,
    DOCUMENTS: <>
      <path d="M13 3H5v18h14V9zM13 3v6h6M8 13h8M8 17h6" />
    </>,
  };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {paths[name] || paths.SEARCH}
    </svg>
  );
}

const legalSearchCategories = [
  { code: 'CASE_NUMBER', label: 'Case Number', icon: '№', placeholder: 'Enter CRM or court case number' },
  { code: 'PARTY_NAME', label: 'Party Name', icon: '♟', placeholder: 'Enter party name' },
  { code: 'FILING_NUMBER', label: 'Filing Number', icon: '▤', placeholder: 'Enter filing number' },
  { code: 'FIR_NUMBER', label: 'FIR Number', icon: '⚑', placeholder: 'Enter FIR number' },
  { code: 'ADVOCATE', label: 'Advocate', icon: '♙', placeholder: 'Enter legal advisor name' },
  { code: 'ACT_SECTION', label: 'Act / Section', icon: '§', placeholder: 'Enter act name or section' },
  { code: 'CASE_TYPE', label: 'Case Type', icon: '⚖', placeholder: 'Enter case type' },
  { code: 'CNR_NUMBER', label: 'CNR Number', icon: '#', placeholder: 'Enter CNR number' },
  { code: 'COURT', label: 'Court / Authority', icon: '▥', placeholder: 'Enter court or authority name' },
  { code: 'HEARING_DATE', label: 'Hearing Date', icon: '▦', placeholder: 'Select hearing date' },
  { code: 'FILING_DATE', label: 'Filing Date', icon: '▣', placeholder: 'Select filing date' },
  { code: 'GENERAL', label: 'General Search', icon: '⌕', placeholder: 'Search case number or title' },
] as const;

type LegalSearchMode =
  (typeof legalSearchCategories)[number]['code'];

type CaseListResponse = {
  data: LegalCase[];
  total: number;
  page: number;
  limit: number;
};

type CaseForm = {
  title: string;
  caseType: string;
  direction: string;
  priority: string;
  description: string;
  projectId: string;
  assignedAdvisorId: string;
  courtOrAuthority: string;
  externalCaseNumber: string;
  filingNumber: string;
  firNumber: string;
  cnrNumber: string;
  actName: string;
  actSection: string;
  filingDate: string;
  nextHearingDate: string;
  remarks: string;
  isConfidential: boolean;
};


type LegalLookupItem = {
  id: number;
  name?: string;
  customerName?: string | null;
  projectSerial?: string | null;
  maskedPhone?: string | null;
  city?: string | null;
  branchName?: string | null;
  status?: string;
  projectWorkState?: string | null;
  isHidden?: boolean;
  isCancelled?: boolean;
};

function LegalLookupSelector({
  kind,
  value,
  onChange,
  disabled,
  savedItem,
}: {
  kind: 'advisors' | 'projects';
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  savedItem?: LegalLookupItem | null;
}) {
  const isProject = kind === 'projects';

  const [search, setSearch] = useState('');
  const [opened, setOpened] = useState(false);
  const [items, setItems] = useState<LegalLookupItem[]>([]);
  const [selected, setSelected] =
    useState<LegalLookupItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setOpened(false);
    setSearch('');
    setItems([]);
    setSelected((previous) =>
      previous && String(previous.id) === value
        ? previous
        : null,
    );
  }, [value]);

  useEffect(() => {
    if (!opened || disabled) return;

    setItems([]);
    setError('');

    if (isProject && search.trim().length < 2) {
      setLoading(false);
      return;
    }

    const controller = new AbortController();

    setLoading(true);

    const timer = setTimeout(async () => {
      try {
        const response = await axios.get<{
          items: LegalLookupItem[];
        }>(
          `${API_BASE_URL}/legal/lookups/${kind}`,
          {
            headers: getAuthHeaders(),
            params: { search: search.trim() },
            signal: controller.signal,
          },
        );

        if (!controller.signal.aborted) {
          setItems(response.data.items ?? []);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            errorMessage(err) || 'Unable to load results',
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [opened, disabled, search, kind, isProject]);

  const selectedItem =
    selected && String(selected.id) === value
      ? selected
      : savedItem && String(savedItem.id) === value
        ? savedItem
        : null;

  const itemName = (item: LegalLookupItem) =>
    isProject
      ? item.customerName || `Project #${item.id}`
      : item.name || `Advisor #${item.id}`;

  return (
    <div className="relative min-w-0 space-y-2">
      <label className="block text-sm font-medium text-slate-700">
        {isProject
          ? 'Linked Project (Optional)'
          : 'Legal Advisor (Optional)'}
      </label>

      {value ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="break-words text-sm font-semibold text-slate-900">
                {selectedItem
                  ? itemName(selectedItem)
                  : `${isProject ? 'Project' : 'Advisor'} #${value}`}
              </p>

              {selectedItem && isProject && (
                <p className="mt-1 text-xs text-slate-600">
                  {[
                    `Project #${selectedItem.id}`,
                    selectedItem.city,
                    selectedItem.status
                      ? formatLabel(selectedItem.status)
                      : null,
                    selectedItem.isHidden ? 'Hidden' : null,
                    selectedItem.isCancelled ? 'Cancelled' : null,
                  ].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>

            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setSelected(null);
                onChange('');
              }}
              className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          aria-expanded={opened}
          onClick={() => setOpened((previous) => !previous)}
          className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-3 text-left text-sm text-slate-600 disabled:opacity-50"
        >
          <span>
            {isProject ? 'Search and select project' : 'Search and select advisor'}
          </span>
          <span aria-hidden="true">{opened ? '−' : '⌄'}</span>
        </button>
      )}

      {opened && !disabled && !value && (
        <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
          <input
            autoFocus
            type="search"
            maxLength={100}
            value={search}
            onChange={(event) => {
              setItems([]);
              setError('');
              setSearch(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
              }

              if (event.key === 'Escape') {
                setOpened(false);
              }
            }}
            placeholder={
              isProject
                ? 'ID, serial, customer, mobile, city...'
                : 'Search advisor by name...'
            }
            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />

          {error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : isProject && search.trim().length < 2 ? (
            <p className="text-xs text-slate-500">
              Enter at least two characters to search.
            </p>
          ) : loading ? (
            <p className="text-sm text-slate-500">Searching...</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-slate-500">No matching records found.</p>
          ) : (
            <div className="max-h-72 space-y-1 overflow-y-auto">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    onChange(String(item.id));
                    setOpened(false);
                    setSearch('');
                  }}
                  className="block w-full rounded-lg border border-slate-100 p-3 text-left hover:border-blue-200 hover:bg-blue-50"
                >
                  <p className="break-words text-sm font-semibold text-slate-900">
                    {itemName(item)}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {isProject
                      ? [
                          `#${item.id}`,
                          item.projectSerial,
                          item.maskedPhone,
                          item.city,
                          item.branchName,
                        ].filter(Boolean).join(' · ')
                      : `User #${item.id}`}
                  </p>

                  {isProject && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {item.status && (
                        <span className="rounded bg-blue-50 px-2 py-1 text-xs text-blue-700">
                          {formatLabel(item.status)}
                        </span>
                      )}

                      {item.isHidden && (
                        <span className="rounded bg-slate-100 px-2 py-1 text-xs text-slate-700">
                          Hidden
                        </span>
                      )}

                      {item.isCancelled && (
                        <span className="rounded bg-red-50 px-2 py-1 text-xs text-red-700">
                          Cancelled
                        </span>
                      )}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setOpened(false)}
            className="text-xs font-semibold text-slate-600"
          >
            Close search
          </button>
        </div>
      )}
    </div>
  );
}

const initialForm: CaseForm = {
  title: '',
  caseType: '',
  direction: 'FILED_BY_COMPANY',
  priority: 'MEDIUM',
  description: '',
  projectId: '',
  assignedAdvisorId: '',
  courtOrAuthority: '',
  externalCaseNumber: '',
  filingNumber: '',
  firNumber: '',
  cnrNumber: '',
  actName: '',
  actSection: '',
  filingDate: '',
  nextHearingDate: '',
  remarks: '',
  isConfidential: false,
};

function formatLabel(value: string) {
  return value.replaceAll('_', ' ');
}

function formatDate(value?: string | null) {
  if (!value) return '—';
  return value.slice(0, 10);
}

function errorMessage(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }

    if (error.response?.status === 403) {
      return 'You do not have permission to access Legal Management.';
    }

    if (error.response?.status === 401) {
      return 'Your login session is invalid or expired.';
    }
  }

  return 'Something went wrong. Please try again.';
}

export default function LegalManagementPage() {
  const [activeTab, setActiveTab] = useState<
    'HOME' | 'CASES' | 'SEARCH' | 'CALENDAR' | 'MY_CASES' | 'UPCOMING'
  >('HOME');

  const [calendarMonth, setCalendarMonth] = useState(
    () => legalToday().slice(0, 7),
  );
  const [calendarDate, setCalendarDate] = useState(
    () => legalToday(),
  );
  const [calendarData, setCalendarData] =
    useState<LegalCalendarResponse | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarError, setCalendarError] = useState('');
  const [calendarRefresh, setCalendarRefresh] = useState(0);

  const [caseDetailTab, setCaseDetailTab] =
    useState<'INFORMATION' | 'PARTIES' | 'HEARINGS' | 'DOCUMENTS'>(
      'INFORMATION',
    );


  const [upcomingDays, setUpcomingDays] =
    useState<1 | 7 | 30>(7);

  const [upcomingData, setUpcomingData] =
    useState<LegalUpcomingResponse | null>(null);

  const [upcomingLoading, setUpcomingLoading] =
    useState(true);

  const [upcomingError, setUpcomingError] =
    useState('');

  const [cases, setCases] = useState<LegalCase[]>([]);
  const [total, setTotal] = useState(0);


const [caseDocuments, setCaseDocuments] =
  useState<LegalCaseDocument[]>([]);

const [documentsLoading, setDocumentsLoading] =
  useState(false);

const [documentsError, setDocumentsError] =
  useState('');

const [documentUploading, setDocumentUploading] =
  useState(false);

const [documentTitle, setDocumentTitle] =
  useState('');

const [documentCategory, setDocumentCategory] =
  useState('OTHER');

const [documentRemarks, setDocumentRemarks] =
  useState('');

const [documentFile, setDocumentFile] =
  useState<File | null>(null);

const [documentActionId, setDocumentActionId] =
  useState<number | null>(null);


  const [page, setPage] = useState(1);
  const [searchCategory, setSearchCategory] =
    useState<LegalSearchMode>('GENERAL');

  const [appliedSearchCategory, setAppliedSearchCategory] =
    useState<LegalSearchMode>('GENERAL');

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [directionFilter, setDirectionFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

const [showForm, setShowForm] = useState(false);
const [form, setForm] = useState<CaseForm>(initialForm);

const [editingCaseId, setEditingCaseId] =
  useState<number | null>(null);

const [editingCaseStatus, setEditingCaseStatus] =
  useState<string>('DRAFT');

const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [success, setSuccess] = useState('');

    const [caseHearings, setCaseHearings] =
    useState<LegalCaseHearing[]>([]);

  const [hearingsLoading, setHearingsLoading] =
    useState(false);

  const [hearingsError, setHearingsError] =
    useState('');

  const [showHearingForm, setShowHearingForm] =
    useState(false);

  const [hearingForm, setHearingForm] =
    useState<LegalHearingForm>(initialHearingForm);

 const [editingHearingId, setEditingHearingId] =
  useState<number | null>(null);

  const [hearingSaving, setHearingSaving] =
    useState(false);

  const [hearingFormError, setHearingFormError] =
    useState('');

  const [hearingSuccess, setHearingSuccess] =
    useState('');

  const [selectedCase, setSelectedCase] =
    useState<LegalCase | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
    const [caseParties, setCaseParties] =
    useState<LegalCaseParty[]>([]);

  const [partiesLoading, setPartiesLoading] =
    useState(false);

  const [partiesError, setPartiesError] =
    useState('');

  const [showPartyForm, setShowPartyForm] =
    useState(false);

  const [partyForm, setPartyForm] =
    useState<LegalPartyForm>(initialPartyForm);

  const [partySaving, setPartySaving] =
    useState(false);

  const [partyFormError, setPartyFormError] =
    useState('');

  const [partySuccess, setPartySuccess] =
    useState('');

  const limit = 20;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  const loadCases = useCallback(async () => {
    if (!API_BASE_URL) {
      setError('API base URL is not configured.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const response = await axios.get<CaseListResponse>(
        `${API_BASE_URL}/legal/cases`,
        {
          headers: getAuthHeaders(),
          params: {
          scope: activeTab === 'MY_CASES'
            ? 'MY_CASES'
            : 'ALL',
            page,
            limit,
            ...(search ? { search, searchBy: appliedSearchCategory } : {}),
            ...(statusFilter ? { status: statusFilter } : {}),
            ...(directionFilter
              ? { direction: directionFilter }
              : {}),
          },
        },
      );

      setCases(response.data.data || []);
      setTotal(response.data.total || 0);
    } catch (err) {
      setError(errorMessage(err));
      setCases([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, directionFilter, appliedSearchCategory, activeTab]);

  useEffect(() => {
    void loadCases();
  }, [loadCases]);

  const updateForm = <K extends keyof CaseForm>(
    key: K,
    value: CaseForm[K],
  ) => {
    setForm((previous) => ({
      ...previous,
      [key]: value,
    }));
  };

  const startEditingCase = (legalCase: LegalCase) => {
  setEditingCaseId(legalCase.id);
  setEditingCaseStatus(legalCase.status);

  setForm({
    title: legalCase.title,
    caseType: legalCase.caseType,
    direction: legalCase.direction,
    priority: legalCase.priority,
    description: legalCase.description ?? '',
    projectId: legalCase.projectId?.toString() ?? '',
    assignedAdvisorId:
      legalCase.assignedAdvisorId?.toString() ?? '',
    courtOrAuthority: legalCase.courtOrAuthority ?? '',
    externalCaseNumber: legalCase.externalCaseNumber ?? '',
    filingNumber: legalCase.filingNumber ?? '',
    firNumber: legalCase.firNumber ?? '',
    cnrNumber: legalCase.cnrNumber ?? '',
    actName: legalCase.actName ?? '',
    actSection: legalCase.actSection ?? '',
    filingDate: legalCase.filingDate?.slice(0, 10) ?? '',
    nextHearingDate: legalCase.nextHearingDate?.slice(0, 10) ?? '',
    remarks: legalCase.remarks ?? '',
    isConfidential: legalCase.isConfidential,
  });

  setFormError('');
  setSuccess('');
  setShowForm(true);
};

  const createCase = async (event: React.FormEvent) => {
    event.preventDefault();

    if (saving) return;

    setSaving(true);
    setFormError('');
    setSuccess('');

        try {
      if (editingCaseId !== null) {
        const response = await axios.patch<LegalCase>(
          `${API_BASE_URL}/legal/cases/${editingCaseId}`,
          {
            title: form.title.trim(),
            caseType: form.caseType.trim(),
            direction: form.direction,
            status: editingCaseStatus,
            priority: form.priority,
            description: form.description.trim() || null,
            projectId: form.projectId
              ? Number(form.projectId)
              : null,
            assignedAdvisorId: form.assignedAdvisorId
              ? Number(form.assignedAdvisorId)
              : null,
            courtOrAuthority:
              form.courtOrAuthority.trim() || null,
            externalCaseNumber:
              form.externalCaseNumber.trim() || null,
            filingNumber: form.filingNumber.trim() || null,
            firNumber: form.firNumber.trim() || null,
            cnrNumber: form.cnrNumber.trim() || null,
            actName: form.actName.trim() || null,
            actSection: form.actSection.trim() || null,
            filingDate: form.filingDate || null,
            remarks: form.remarks.trim() || null,
            isConfidential: form.isConfidential,
          },
          { headers: getAuthHeaders() },
        );

        let updatedCase = response.data;

        try {
          const refreshed = await axios.get<LegalCase>(
            `${API_BASE_URL}/legal/cases/${response.data.id}`,
            { headers: getAuthHeaders() },
          );

          updatedCase = refreshed.data;
        } catch {
          // The update succeeded. Close stale details if
          // the refreshed case cannot be retrieved.
          setSelectedCase(null);
        }

        setSelectedCase((previous) =>
          previous?.id === updatedCase.id
            ? updatedCase
            : previous,
        );

        setCalendarRefresh((value) => value + 1);

        setSuccess(
          `Legal case ${response.data.caseNumber} updated successfully.`,
        );
        setShowForm(false);
        setEditingCaseId(null);
        setEditingCaseStatus('DRAFT');
        setForm(initialForm);
        await loadCases();
        return;
      }

      const response = await axios.post<LegalCase>(
        `${API_BASE_URL}/legal/cases`,
        {
          title: form.title.trim(),
          caseType: form.caseType.trim(),
          direction: form.direction,
          priority: form.priority,
          description: form.description.trim() || null,
          projectId: form.projectId
            ? Number(form.projectId)
            : null,
          assignedAdvisorId: form.assignedAdvisorId
            ? Number(form.assignedAdvisorId)
            : null,
          courtOrAuthority:
            form.courtOrAuthority.trim() || null,
          externalCaseNumber:
            form.externalCaseNumber.trim() || null,
          filingNumber: form.filingNumber.trim() || null,
          firNumber: form.firNumber.trim() || null,
          cnrNumber: form.cnrNumber.trim() || null,
          actName: form.actName.trim() || null,
          actSection: form.actSection.trim() || null,
          filingDate: form.filingDate || null,
          nextHearingDate: form.nextHearingDate || null,
          remarks: form.remarks.trim() || null,
          isConfidential: form.isConfidential,
        },
        { headers: getAuthHeaders() },
      );

      setSuccess(
        `Legal case ${response.data.caseNumber} created successfully.`,
      );
      setShowForm(false);
      setForm(initialForm);
      setPage(1);
      await loadCases();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

    const loadCaseHearings = async (caseId: number) => {
    setHearingsLoading(true);
    setHearingsError('');

    try {
      const response = await axios.get<LegalCaseHearing[]>(
        `${API_BASE_URL}/legal/cases/${caseId}/hearings`,
        {
          headers: getAuthHeaders(),
        },
      );

      setCaseHearings(response.data);
    } catch (err) {
      setCaseHearings([]);
      setHearingsError(errorMessage(err));
    } finally {
      setHearingsLoading(false);
    }
  };

    const loadCaseParties = async (caseId: number) => {
    setPartiesLoading(true);
    setPartiesError('');

    try {
      const response = await axios.get<LegalCaseParty[]>(
        `${API_BASE_URL}/legal/cases/${caseId}/parties`,
        {
          headers: getAuthHeaders(),
        },
      );

      setCaseParties(response.data);
    } catch (err) {
      setCaseParties([]);
      setPartiesError(errorMessage(err));
    } finally {
      setPartiesLoading(false);
    }
  };


const loadCaseDocuments = async (caseId: number) => {
  setDocumentsLoading(true);
  setDocumentsError('');

  try {
    const response = await axios.get<LegalCaseDocument[]>(
      `${API_BASE_URL}/legal/cases/${caseId}/documents`,
      {
        headers: getAuthHeaders(),
      },
    );

    setCaseDocuments(response.data);
  } catch (err) {
    setCaseDocuments([]);
    setDocumentsError(errorMessage(err));
  } finally {
    setDocumentsLoading(false);
  }
};


    const openCase = async (id: number) => {
    setCaseDetailTab('INFORMATION');
    setDetailLoading(true);
    setError('');
    setSelectedCase(null);

setCaseDocuments([]);
setDocumentsError('');
setDocumentTitle('');
setDocumentCategory('OTHER');
setDocumentRemarks('');
setDocumentFile(null);
setDocumentActionId(null);

    setCaseParties([]);
    setPartiesError('');
    setPartySuccess('');
    setPartyFormError('');
    setShowPartyForm(false);
    setPartyForm(initialPartyForm);
    setCaseHearings([]);
    setHearingsError('');
    setHearingSuccess('');
    setHearingFormError('');
    setShowHearingForm(false);
    setEditingHearingId(null);
    setHearingForm(initialHearingForm);

    try {
      const response = await axios.get<LegalCase>(
        `${API_BASE_URL}/legal/cases/${id}`,
        {
          headers: getAuthHeaders(),
        },
      );

      setSelectedCase(response.data);

        
await Promise.all([
  loadCaseParties(id),
  loadCaseHearings(id),
  loadCaseDocuments(id),
]);

    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };



  // Open a linked case directly from Disputed Projects.
  useEffect(() => {
    const caseId = Number(
      new URLSearchParams(window.location.search).get('caseId'),
    );

    if (Number.isSafeInteger(caseId) && caseId > 0) {
      void openCase(caseId);
    }

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

const uploadCaseDocument = async (
  event: React.FormEvent<HTMLFormElement>,
) => {
  event.preventDefault();

  if (!selectedCase || documentUploading) return;

  if (!documentTitle.trim()) {
    setDocumentsError('Document title is required.');
    return;
  }

  if (!documentFile) {
    setDocumentsError('Please select a document.');
    return;
  }

  const caseId = selectedCase.id;

  setDocumentUploading(true);
  setDocumentsError('');

  try {
    const preparedFile = await prepareLegalDocumentFile(
      documentFile,
    );

    const formData = new FormData();
    formData.append('file', preparedFile);
    formData.append('title', documentTitle.trim());
    formData.append('category', documentCategory);
    formData.append('remarks', documentRemarks.trim());

    await axios.post(
      `${API_BASE_URL}/legal/cases/${caseId}/documents`,
      formData,
      {
        headers: getAuthHeaders(),
      },
    );

    setDocumentTitle('');
    setDocumentCategory('OTHER');
    setDocumentRemarks('');
    setDocumentFile(null);

    await loadCaseDocuments(caseId);
  } catch (err) {
    setDocumentsError(
      err instanceof Error && !axios.isAxiosError(err)
        ? err.message
        : errorMessage(err),
    );
  } finally {
    setDocumentUploading(false);
  }
};



const openCaseDocument = async (
  caseDocument: LegalCaseDocument,
  download = false,
) => {
  if (!selectedCase || documentActionId !== null) return;

  const caseId = selectedCase.id;

  const newTab = download ? null : window.open('', '_blank');

  if (newTab) {
    newTab.opener = null;
    newTab.document.title = 'Opening legal document...';
  }

  setDocumentActionId(caseDocument.id);
  setDocumentsError('');

  try {
    const response = await axios.get<{
      url: string;
      expiresIn: number;
      fileName: string;
      mimeType: string;
    }>(
      `${API_BASE_URL}/legal/cases/${caseId}/documents/${caseDocument.id}/url`,
      {
        params: { download: String(download) },
        headers: getAuthHeaders(),
      },
    );

    if (download) {
      const link = document.createElement('a');
      link.href = response.data.url;
      link.download = response.data.fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } else if (newTab) {
      newTab.location.href = response.data.url;
    } else {
      window.location.href = response.data.url;
    }
  } catch (err) {
    newTab?.close();
    setDocumentsError(errorMessage(err));
  } finally {
    setDocumentActionId(null);
  }
};


const hideCaseDocument = async (
  document: LegalCaseDocument,
) => {
  if (!selectedCase || documentActionId !== null) return;

  const confirmed = window.confirm(
    `Hide "${document.title}" from this legal case? The file will remain stored.`,
  );

  if (!confirmed) return;

  const caseId = selectedCase.id;

  setDocumentActionId(document.id);
  setDocumentsError('');

  try {
    await axios.patch(
      `${API_BASE_URL}/legal/cases/${caseId}/documents/${document.id}/hide`,
      {},
      {
        headers: getAuthHeaders(),
      },
    );

    await loadCaseDocuments(caseId);
  } catch (err) {
    setDocumentsError(errorMessage(err));
  } finally {
    setDocumentActionId(null);
  }
};


  const startEditingHearing = (hearing: LegalCaseHearing) => {
  setEditingHearingId(hearing.id);

  setHearingForm({
    hearingDate: hearing.hearingDate,
    courtOrAuthority: hearing.courtOrAuthority || '',
    status: hearing.status,
    outcome: hearing.outcome || '',
    proceedingsNotes: hearing.proceedingsNotes || '',
    nextHearingDate: hearing.nextHearingDate || '',
    remarks: hearing.remarks || '',
  });

  setHearingFormError('');
  setHearingSuccess('');
  setShowHearingForm(true);
};

    const addCaseHearing = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedCase || hearingSaving) return;

    const caseId = selectedCase.id;

    setHearingSaving(true);
    setHearingFormError('');
    setHearingSuccess('');

    try {
      const hearingPayload = {
  hearingDate: hearingForm.hearingDate,
  courtOrAuthority:
    hearingForm.courtOrAuthority.trim() || null,
  status: hearingForm.status,
  outcome: hearingForm.outcome.trim() || null,
  proceedingsNotes:
    hearingForm.proceedingsNotes.trim() || null,
  nextHearingDate:
    hearingForm.nextHearingDate || null,
  remarks: hearingForm.remarks.trim() || null,
};

if (editingHearingId !== null) {
  await axios.patch(
    `${API_BASE_URL}/legal/cases/${caseId}/hearings/${editingHearingId}`,
    hearingPayload,
    {
      headers: getAuthHeaders(),
    },
  );
} else {
  await axios.post(
    `${API_BASE_URL}/legal/cases/${caseId}/hearings`,
    hearingPayload,
    {
      headers: getAuthHeaders(),
    },
  );
}

      setCalendarRefresh((value) => value + 1);

      setHearingSuccess(
  editingHearingId !== null
    ? 'Legal case hearing updated successfully.'
    : 'Legal case hearing added successfully.',
);

setEditingHearingId(null);
setHearingForm(initialHearingForm);
setShowHearingForm(false);

await Promise.all([
  loadCaseHearings(caseId),
  axios
    .get<LegalCase>(
      `${API_BASE_URL}/legal/cases/${caseId}`,
      { headers: getAuthHeaders() },
    )
    .then((response) => {
      setSelectedCase(response.data);
    }),
]);
    } catch (err) {
      setHearingFormError(errorMessage(err));
    } finally {
      setHearingSaving(false);
    }
  };

    const addCaseParty = async (event: React.FormEvent) => {
    event.preventDefault();

    if (!selectedCase || partySaving) return;

    const caseId = selectedCase.id;

    setPartySaving(true);
    setPartyFormError('');
    setPartySuccess('');

    try {
      await axios.post(
        `${API_BASE_URL}/legal/cases/${caseId}/parties`,
        {
          partyType: partyForm.partyType,
          partyRole: partyForm.partyRole,
          partyName: partyForm.partyName.trim(),

          linkedRecordId: partyForm.linkedRecordId
            ? Number(partyForm.linkedRecordId)
            : null,

          phone: partyForm.phone.trim() || null,
          email: partyForm.email.trim() || null,
          address: partyForm.address.trim() || null,
          remarks: partyForm.remarks.trim() || null,

          isPrimaryParty: partyForm.isPrimaryParty,
        },
        {
          headers: getAuthHeaders(),
        },
      );

      setPartySuccess('Legal case party added successfully.');
      setPartyForm(initialPartyForm);
      setShowPartyForm(false);

      await loadCaseParties(caseId);
    } catch (err) {
      setPartyFormError(errorMessage(err));
    } finally {
      setPartySaving(false);
    }
  };

  const navigateLegal = (
    tab: 'HOME' | 'CASES' | 'SEARCH' | 'CALENDAR' | 'MY_CASES' | 'UPCOMING',
  ) => {
    setActiveTab(tab);
    setSelectedCase(null);
    setShowForm(false);
    setEditingCaseId(null);
    setForm(initialForm);
    setFormError('');
    setSearchCategory('GENERAL');
    setAppliedSearchCategory('GENERAL');
    setSearchInput('');
    setSearch('');
    setStatusFilter('');
    setDirectionFilter('');
    setPage(1);
  };

  useEffect(() => {
    if (activeTab !== 'CALENDAR') return;

    const controller = new AbortController();

    setCalendarLoading(true);
    setCalendarError('');
    setCalendarData(null);

    if (!API_BASE_URL) {
      setCalendarError('API base URL is not configured.');
      setCalendarLoading(false);
      return;
    }

    axios
      .get<LegalCalendarResponse>(
        `${API_BASE_URL}/legal/calendar`,
        {
          headers: getAuthHeaders(),
          params: { month: calendarMonth },
          signal: controller.signal,
        },
      )
      .then((response) => {
        if (!controller.signal.aborted) {
          setCalendarData(response.data);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setCalendarError(errorMessage(err));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setCalendarLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, calendarMonth, calendarRefresh]);

  const today = legalToday();

  useEffect(() => {
    if (activeTab !== 'UPCOMING') return;

    const controller = new AbortController();

    setUpcomingLoading(true);
    setUpcomingError('');
    setUpcomingData(null);

    axios
      .get<LegalUpcomingResponse>(
        `${API_BASE_URL}/legal/upcoming-hearings`,
        {
          headers: getAuthHeaders(),
          params: { days: upcomingDays },
          signal: controller.signal,
        },
      )
      .then((response) => {
        if (!controller.signal.aborted) {
          setUpcomingData(response.data);
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setUpcomingError(
            errorMessage(error) ||
            'Unable to load upcoming hearings',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setUpcomingLoading(false);
        }
      });

    return () => controller.abort();
  }, [activeTab, upcomingDays, calendarRefresh]);

  const upcomingEvents =
    upcomingData?.days === upcomingDays
      ? upcomingData.events
      : [];

  const upcomingDates = [
    ...new Set(
      upcomingEvents.map((event) => event.date),
    ),
  ].sort();

  const [calendarYear, calendarMonthNumber] =
    calendarMonth.split('-').map(Number);

  const calendarFirstDay = new Date(
    Date.UTC(calendarYear, calendarMonthNumber - 1, 1),
  ).getUTCDay();

  const calendarDays = new Date(
    Date.UTC(calendarYear, calendarMonthNumber, 0),
  ).getUTCDate();

  const calendarCellCount =
    Math.ceil((calendarFirstDay + calendarDays) / 7) * 7;

  const calendarMonthLabel = new Intl.DateTimeFormat(
    'en-IN',
    {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    },
  ).format(
    new Date(Date.UTC(calendarYear, calendarMonthNumber - 1, 1)),
  );

  const currentCalendarData =
    calendarData?.month === calendarMonth
      ? calendarData
      : null;

  const selectedCalendarEvents =
    currentCalendarData?.events.filter(
      (item) => item.date === calendarDate,
    ) ?? [];

  const calendarBusy =
    saving ||
    detailLoading ||
    hearingSaving ||
    partySaving ||
    documentUploading ||
    documentActionId !== null;

  const selectCalendarDate = (date: string) => {
    setCalendarDate(date);
    setSelectedCase(null);
    setShowForm(false);
    setEditingCaseId(null);
    setFormError('');
    setError('');
  };

  const changeCalendarMonth = (offset: number) => {
    const nextMonth = new Date(
      Date.UTC(
        calendarYear,
        calendarMonthNumber - 1 + offset,
        1,
      ),
    ).toISOString().slice(0, 7);

    setCalendarMonth(nextMonth);
    selectCalendarDate(
      nextMonth === today.slice(0, 7)
        ? today
        : `${nextMonth}-01`,
    );
  };

  const fieldClass =
    'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100';

  const labelClass =
    'mb-1 block text-sm font-medium text-gray-700';

  return (
    <div className="mx-auto max-w-7xl space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Legal Management
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Legal cases, proceedings, responsibilities and records
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
  if (saving) return;

  setActiveTab('CASES');
  setShowForm((previous) => !previous);
  setEditingCaseId(null);
  setEditingCaseStatus('DRAFT');
  setForm(initialForm);
  setFormError('');
}}
          className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          {showForm ? 'Close Form' : '+ Register Legal Case'}
        </button>
      </div>

      <nav
        aria-label="Legal workspace navigation"
        className="sticky top-0 z-20 hidden grid-cols-6 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-sm md:grid"
      >
        {([
          ['HOME', 'Home'],
          ['CALENDAR', 'Calendar'],
          ['SEARCH', 'Case Search'],
          ['CASES', 'All Cases'],
          ['MY_CASES', 'My Cases'],
          ['UPCOMING', 'Upcoming'],
        ] as const).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            aria-current={activeTab === tab ? 'page' : undefined}
            disabled={calendarBusy}
            onClick={() => navigateLegal(tab)}
            className={`flex flex-col items-center justify-center gap-1.5 rounded-lg px-2 py-3 text-xs font-semibold transition lg:text-sm ${
              activeTab === tab
                ? 'bg-blue-900 text-white'
                : 'text-slate-600 hover:bg-blue-50 hover:text-blue-900'
            } disabled:opacity-50`}
          >
            <LegalIcon name={tab} className="h-5 w-5" />
            {label}
          </button>
        ))}
      </nav>

      <nav
        aria-label="Mobile legal navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-slate-200 bg-white shadow-lg md:hidden"
        style={{
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        {([
          ['HOME', 'Home'],
          ['SEARCH', 'Case Status'],
          ['CALENDAR', 'Calendar'],
          ['MY_CASES', 'My Cases'],
        ] as const).map(([tab, label]) => {
          const selected =
            activeTab === tab ||
            (tab === 'SEARCH' && activeTab === 'CASES') ||
            (tab === 'CALENDAR' && activeTab === 'UPCOMING');

          return (
            <button
              key={tab}
              type="button"
              aria-current={selected ? 'page' : undefined}
              disabled={calendarBusy}
              onClick={() => navigateLegal(tab)}
              className={`flex min-h-16 flex-col items-center justify-center gap-1 border-t-2 px-1 py-2 text-[11px] font-semibold ${
                selected
                  ? 'border-blue-900 bg-blue-50 text-blue-900'
                  : 'border-transparent text-slate-500'
              } disabled:opacity-50`}
            >
              <LegalIcon name={tab} className="h-6 w-6" />
              {label}
            </button>
          );
        })}
      </nav>



      {activeTab === 'HOME' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-blue-900 px-5 py-6 text-white sm:px-7">
            <div className="flex items-center gap-4">
              <div className="rounded-xl bg-white/10 p-3">
                <LegalIcon name="COURT" className="h-9 w-9" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-blue-200">
                  Aditya Solars
                </p>
                <h2 className="mt-1 text-xl font-bold sm:text-2xl">
                  Legal Management
                </h2>
                <p className="mt-1 text-sm text-blue-100">
                  Cases, hearings and legal records
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 p-3 sm:gap-4 sm:p-6 lg:grid-cols-3">
            {([
              ['CALENDAR', '▦', 'Hearing Calendar', 'View date-wise court hearings'],
              ['UPCOMING', '◷', 'Upcoming Hearings', 'View upcoming court schedules'],
              ['CASES', '⚖', 'All Cases', 'Browse legal case records'],
              ['MY_CASES', '▣', 'My Cases', 'View your assigned and personally created cases'],
              ['SEARCH', '⌕', 'Case Search', 'Find a specific legal matter'],
              ['CREATE', '+', 'Register Case', 'Create a new legal case'],
            ] as const).map(([action, , title, description]) => (
              <button
                key={action}
                type="button"
                disabled={saving || detailLoading || hearingSaving || partySaving || documentUploading || documentActionId !== null}
                onClick={() => {
                  if (action === 'CREATE') {
                    navigateLegal('CASES');
                    setShowForm(true);
                    setEditingCaseStatus('DRAFT');
                  } else {
                    navigateLegal(action);
                  }
                }}
                className="group flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-center shadow-sm transition hover:border-blue-400 hover:bg-blue-50 disabled:opacity-50 sm:p-5"
              >
                <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-blue-50 text-blue-900 transition group-hover:bg-blue-100">
                  <LegalIcon name={action} className="h-9 w-9" />
                </span>
                <span className="font-semibold text-gray-900">
                  {title}
                </span>
                <span className="text-xs text-gray-500">
                  {description}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'UPCOMING' && (
        <section className="overflow-hidden rounded-xl border bg-white shadow-sm">
          <div className="bg-blue-900 p-5 text-white">
            <h2 className="text-xl font-semibold">
              Upcoming Hearings
            </h2>

            <p className="mt-1 text-sm text-blue-100">
              View scheduled court proceedings and follow-up hearings.
            </p>
          </div>

          <div className="space-y-5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="grid w-full grid-cols-3 gap-2 sm:w-auto">
                {([
                  [1, 'Today'],
                  [7, 'Next 7 Days'],
                  [30, 'Next 30 Days'],
                ] as const).map(([days, label]) => (
                  <button
                    key={days}
                    type="button"
                    disabled={calendarBusy}
                    onClick={() => {
                      setUpcomingDays(days);
                      setSelectedCase(null);
                      setShowForm(false);
                      setEditingCaseId(null);
                      setFormError('');
                    }}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-semibold transition sm:text-sm ${
                      upcomingDays === days
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-blue-50'
                    } disabled:opacity-50`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={upcomingLoading || calendarBusy}
                onClick={() =>
                  setCalendarRefresh((value) => value + 1)
                }
                className="rounded-lg border px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Refresh
              </button>
            </div>

            {upcomingLoading ? (
              <div className="rounded-lg bg-slate-50 p-8 text-center text-sm text-slate-500">
                Loading upcoming hearings...
              </div>
            ) : upcomingError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4">
                <p className="text-sm text-red-700">
                  {upcomingError}
                </p>

                <button
                  type="button"
                  onClick={() =>
                    setCalendarRefresh((value) => value + 1)
                  }
                  className="mt-3 rounded-lg bg-red-700 px-4 py-2 text-sm text-white"
                >
                  Retry
                </button>
              </div>
            ) : (
              <>
                <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
                  <p className="text-xs font-medium uppercase tracking-wide text-blue-700">
                    Upcoming Hearings
                  </p>

                  <p className="mt-1 text-3xl font-bold text-blue-900">
                    {upcomingEvents.length}
                  </p>

                  <p className="mt-1 text-sm text-slate-600">
                    {upcomingDates.length} hearing date(s)
                  </p>
                </div>

                {upcomingDates.length === 0 ? (
                  <div className="rounded-xl border border-dashed p-10 text-center">
                    <p className="font-semibold text-slate-700">
                      No upcoming hearings
                    </p>

                    <p className="mt-2 text-sm text-slate-500">
                      No eligible hearings are scheduled
                      within the selected period.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {upcomingDates.map((date) => {
                      const events = upcomingEvents.filter(
                        (event) => event.date === date,
                      );

                      return (
                        <div key={date} className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-blue-900 px-4 py-3 text-white">
                            <h3 className="text-sm font-semibold sm:text-base">
                              {new Date(
                                `${date}T00:00:00Z`,
                              ).toLocaleDateString('en-IN', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                                timeZone: 'UTC',
                              })}
                            </h3>

                            <span className="text-xs text-blue-100">
                              {events.length} hearing(s)
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                            {events.map((event) => (
                              <article
                                key={`${event.caseId}-${event.date}`}
                                className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-blue-700">
                                    {event.caseNumber}
                                  </span>

                                  <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-medium text-green-700">
                                    Scheduled
                                  </span>
                                </div>

                                <h4 className="mt-3 break-words font-semibold text-slate-900">
                                  {event.title}
                                </h4>

                                <div className="mt-3 space-y-2 text-sm text-slate-600">
                                  <p>
                                    <span className="font-medium">
                                      Court:
                                    </span>{' '}
                                    {event.courtOrAuthority || 'Not specified'}
                                  </p>

                                  <p>
                                    <span className="font-medium">
                                      Case Type:
                                    </span>{' '}
                                    {event.caseType}
                                  </p>

                                  <p>
                                    <span className="font-medium">
                                      Case Status:
                                    </span>{' '}
                                    {formatLabel(event.caseStatus)}
                                  </p>

                                  <p>
                                    <span className="font-medium">
                                      Priority:
                                    </span>{' '}
                                    {formatLabel(event.priority)}
                                  </p>

                                  <p>
                                    <span className="font-medium">
                                      Schedule:
                                    </span>{' '}
                                    {event.source === 'HEARING'
                                      ? 'Recorded hearing'
                                      : 'Next hearing date'}
                                  </p>

                                  {event.isConfidential && (
                                    <p className="font-medium text-amber-700">
                                      Confidential case
                                    </p>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  disabled={calendarBusy}
                                  onClick={async () => {
                                    setShowForm(false);
                                    setEditingCaseId(null);
                                    setFormError('');

                                    await openCase(event.caseId);

                                    requestAnimationFrame(() => {
                                      document
                                        .getElementById('legal-case-details')
                                        ?.scrollIntoView({
                                          behavior: 'smooth',
                                          block: 'start',
                                        });
                                    });
                                  }}
                                  className="mt-4 w-full rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                                >
                                  View Case Details
                                </button>
                              </article>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      )}

      {activeTab === 'CALENDAR' && (
        <section className="space-y-4">
          <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-blue-900 bg-white">
            <button
              type="button"
              aria-current="page"
              className="flex items-center justify-center gap-2 bg-blue-900 px-3 py-3 text-sm font-semibold text-white"
              onClick={() => navigateLegal('CALENDAR')}
              disabled={calendarBusy}
            >
              <LegalIcon name="CALENDAR" className="h-5 w-5" />
              Calendar
            </button>

            <button
              type="button"
              className="flex items-center justify-center gap-2 px-3 py-3 text-sm font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50"
              onClick={() => navigateLegal('MY_CASES')}
              disabled={calendarBusy}
            >
              <LegalIcon name="MY_CASES" className="h-5 w-5" />
              My Cases
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  Hearing Calendar
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Select a date to view its legal cases.
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={calendarBusy}
                  onClick={() => {
                    setCalendarMonth(today.slice(0, 7));
                    selectCalendarDate(today);
                  }}
                  className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50"
                >
                  Today
                </button>

                <button
                  type="button"
                  disabled={calendarLoading || calendarBusy}
                  onClick={() => setCalendarRefresh((value) => value + 1)}
                  className="rounded-lg border px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50"
                >
                  Refresh
                </button>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between rounded-t-lg bg-blue-900 px-2 py-1.5 text-white">
              <button
                type="button"
                aria-label="Previous month"
                disabled={calendarBusy}
                onClick={() => changeCalendarMonth(-1)}
                className="rounded-md px-4 py-2 text-2xl hover:bg-blue-800 disabled:opacity-50"
              >
                ‹
              </button>

              <h3 className="text-base font-bold md:text-lg">
                {calendarMonthLabel}
              </h3>

              <button
                type="button"
                aria-label="Next month"
                disabled={calendarBusy}
                onClick={() => changeCalendarMonth(1)}
                className="rounded-md px-4 py-2 text-2xl hover:bg-blue-800 disabled:opacity-50"
              >
                ›
              </button>
            </div>

            <div className="grid grid-cols-7 gap-px overflow-hidden rounded-b-lg border border-t-0 border-slate-300 bg-slate-300">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(
                (day) => (
                  <div
                    key={day}
                    className="bg-slate-100 py-3 text-center text-[11px] font-bold text-blue-900 sm:text-sm"
                  >
                    {day}
                  </div>
                ),
              )}

              {Array.from({ length: calendarCellCount }, (_, index) => {
                const day = index - calendarFirstDay + 1;

                if (day < 1 || day > calendarDays) {
                  return (
                    <div
                      key={`empty-${index}`}
                      className="min-h-[62px] bg-slate-50 sm:min-h-[90px]"
                    />
                  );
                }

                const date =
                  `${calendarMonth}-${String(day).padStart(2, '0')}`;

                const count =
                  currentCalendarData?.counts[date] ?? 0;

                const isSelected = calendarDate === date;
                const isToday = today === date;

                return (
                  <button
                    key={date}
                    type="button"
                    aria-label={`${date}, ${count} cases`}
                    aria-pressed={isSelected}
                    disabled={calendarBusy}
                    onClick={() => selectCalendarDate(date)}
                    className={`relative flex min-h-[62px] min-w-0 flex-col items-center justify-between overflow-hidden pt-2 transition disabled:opacity-60 sm:min-h-[90px] sm:pt-3 ${
                      isSelected
                        ? 'bg-blue-800 text-white'
                        : isToday
                          ? 'bg-blue-50 text-blue-900 ring-2 ring-inset ring-blue-600'
                          : 'bg-white text-slate-800 hover:bg-blue-50'
                    }`}
                  >
                    <span className="text-base font-semibold sm:text-xl">
                      {day}
                    </span>

                    {count > 0 && (
                      <span className="w-full bg-amber-400 px-0.5 py-1 text-center text-[11px] font-bold leading-tight text-amber-950 sm:text-sm">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap gap-4 text-xs text-gray-500">
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-amber-400" />
                Case count
              </span>
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-blue-700" />
                Selected date
              </span>
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded border border-blue-500 bg-blue-50" />
                Today
              </span>
            </div>

            <p className="mt-3 text-xs text-gray-500">
              Calendar counts include recorded cases for each date, including cancelled hearings.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-blue-900">
                  {calendarDate === today
                    ? "Today's Case List"
                    : 'Selected Date Case List'}
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  {new Intl.DateTimeFormat('en-IN', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    weekday: 'long',
                    timeZone: 'UTC',
                  }).format(
                    new Date(`${calendarDate}T00:00:00Z`),
                  )}
                </p>
              </div>

              {currentCalendarData && !calendarLoading && (
                <span className="rounded-md bg-blue-900 px-3 py-1.5 text-xs font-semibold text-white sm:text-sm">
                  {selectedCalendarEvents.length} case(s)
                </span>
              )}
            </div>

            {calendarLoading ? (
              <div className="py-10 text-center text-sm text-gray-500">
                Loading hearing calendar...
              </div>
            ) : calendarError ? (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {calendarError}
                <button
                  type="button"
                  onClick={() => setCalendarRefresh((value) => value + 1)}
                  className="ml-3 font-semibold underline"
                >
                  Retry
                </button>
              </div>
            ) : selectedCalendarEvents.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500">
                No hearings recorded for this date.
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
                {selectedCalendarEvents.map((item) => (
                  <button
                    key={`${item.caseId}-${item.date}`}
                    type="button"
                    disabled={calendarBusy}
                    onClick={() => {
                      setShowForm(false);
                      setEditingCaseId(null);
                      void openCase(item.caseId);
                      requestAnimationFrame(() => {
                        document
                          .getElementById('legal-case-details')
                          ?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                      });
                    }}
                    className={`rounded-xl border p-4 text-left transition hover:border-blue-300 hover:bg-blue-50 disabled:opacity-60 ${
                      selectedCase?.id === item.caseId
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-bold text-blue-700">
                        {item.caseNumber}
                      </span>

                      <span className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        item.hearingStatus === 'CANCELLED'
                          ? 'bg-red-100 text-red-700'
                          : item.hearingStatus === 'COMPLETED'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-amber-100 text-amber-800'
                      }`}>
                        {formatLabel(item.hearingStatus)}
                      </span>
                    </div>

                    <h4 className="mt-3 break-words font-semibold text-gray-900">
                      {item.title}
                    </h4>

                    <p className="mt-1 text-sm text-gray-600">
                      {item.caseType}
                    </p>

                    <div className="mt-3 space-y-1 text-xs text-gray-500">
                      <p>
                        Court: {item.courtOrAuthority || 'Not specified'}
                      </p>
                      <p>
                        Case status: {formatLabel(item.caseStatus)}
                      </p>
                      <p>Priority: {item.priority}</p>
                      {item.source === 'NEXT_HEARING' && (
                        <p>Recorded next hearing date</p>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-amber-700">
                        {item.isConfidential ? 'Confidential' : ''}
                      </span>
                      <span className="text-sm font-semibold text-blue-700">
                        View Case →
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          {success}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className={`${(activeTab === 'HOME' || activeTab === 'CALENDAR' || activeTab === 'UPCOMING') ? 'hidden' : 'grid'} grid-cols-1 gap-4 sm:grid-cols-3`}>
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Cases matching filters
          </p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {total}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Cases on this page
          </p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {cases.length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">
            Current page
          </p>
          <p className="mt-2 text-3xl font-bold text-gray-900">
            {page} / {totalPages}
          </p>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={createCase}
          className="space-y-5 rounded-xl border bg-white p-5 shadow-sm"
        >
          <h2 className="text-lg font-semibold text-gray-900">
  {editingCaseId !== null
    ? `Edit Legal Case #${editingCaseId}`
    : 'Register New Legal Case'}
</h2>

          {formError && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {formError}
            </p>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass}>Case Title *</label>
              <input
                required
                maxLength={255}
                className={fieldClass}
                value={form.title}
                onChange={(e) =>
                  updateForm('title', e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass}>Case Type *</label>
              <input
                required
                maxLength={100}
                placeholder="e.g. Payment Dispute"
                className={fieldClass}
                value={form.caseType}
                onChange={(e) =>
                  updateForm('caseType', e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass}>Case Direction *</label>
              <select
                className={fieldClass}
                value={form.direction}
                onChange={(e) =>
                  updateForm('direction', e.target.value)
                }
              >
                {CASE_DIRECTIONS.map((direction) => (
                  <option key={direction} value={direction}>
                    {formatLabel(direction)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelClass}>Priority</label>
              <select
                className={fieldClass}
                value={form.priority}
                onChange={(e) =>
                  updateForm('priority', e.target.value)
                }
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>

            {editingCaseId !== null && (
  <div>
    <label className={labelClass}>Case Status</label>
    <select
      className={fieldClass}
      value={editingCaseStatus}
      onChange={(e) =>
        setEditingCaseStatus(e.target.value)
      }
    >
      {CASE_STATUSES.map((status) => (
        <option key={status} value={status}>
          {formatLabel(status)}
        </option>
      ))}
    </select>
  </div>
)}

            <LegalLookupSelector
              kind="projects"
              savedItem={
                editingCaseId !== null &&
                selectedCase?.id === editingCaseId &&
                selectedCase.projectId != null
                  ? {
                      id: selectedCase.projectId,
                      customerName: selectedCase.projectCustomerName,
                      projectSerial: selectedCase.projectSerial,
                      status: selectedCase.linkedProjectStatus ?? undefined,
                      isHidden: selectedCase.linkedProjectHidden ?? false,
                      isCancelled: selectedCase.linkedProjectCancelled ?? false,
                    }
                  : null
              }
              value={form.projectId}
              onChange={(value) => updateForm('projectId', value)}
              disabled={saving}
            />

            <LegalLookupSelector
              kind="advisors"
              savedItem={
                editingCaseId !== null &&
                selectedCase?.id === editingCaseId &&
                selectedCase.assignedAdvisorId != null
                  ? {
                      id: selectedCase.assignedAdvisorId,
                      name: selectedCase.assignedAdvisorName ?? undefined,
                    }
                  : null
              }
              value={form.assignedAdvisorId}
              onChange={(value) => updateForm('assignedAdvisorId', value)}
              disabled={saving}
            />

            <div>
              <label className={labelClass}>
                Court / Authority
              </label>
              <input
                maxLength={255}
                className={fieldClass}
                value={form.courtOrAuthority}
                onChange={(e) =>
                  updateForm('courtOrAuthority', e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass}>
                External Case Number
              </label>
              <input
                maxLength={150}
                className={fieldClass}
                value={form.externalCaseNumber}
                onChange={(e) =>
                  updateForm('externalCaseNumber', e.target.value)
                }
              />
            </div>

            <section className="col-span-full rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="mb-4">
                <h3 className="font-semibold text-slate-900">
                  Additional Court & Legal Information
                </h3>

                <p className="mt-1 text-xs text-slate-500">
                  Optional details. Complete only where applicable.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label
                    htmlFor="legal-filingNumber"
                    className={labelClass}
                  >
                    Filing Number
                  </label>

                  <input
                    id="legal-filingNumber"
                    maxLength={100}
                    className={fieldClass}
                    placeholder="Enter filing number"
                    value={form.filingNumber}
                    onChange={(e) =>
                      updateForm('filingNumber', e.target.value)
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="legal-firNumber"
                    className={labelClass}
                  >
                    FIR Number
                  </label>

                  <input
                    id="legal-firNumber"
                    maxLength={100}
                    className={fieldClass}
                    placeholder="Enter fir number"
                    value={form.firNumber}
                    onChange={(e) =>
                      updateForm('firNumber', e.target.value)
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="legal-cnrNumber"
                    className={labelClass}
                  >
                    CNR Number
                  </label>

                  <input
                    id="legal-cnrNumber"
                    maxLength={16}
                    className={fieldClass}
                    placeholder="Enter cnr number"
                    value={form.cnrNumber}
                    onChange={(e) =>
                      updateForm('cnrNumber', e.target.value)
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="legal-actName"
                    className={labelClass}
                  >
                    Act Name
                  </label>

                  <input
                    id="legal-actName"
                    maxLength={255}
                    className={fieldClass}
                    placeholder="Enter act name"
                    value={form.actName}
                    onChange={(e) =>
                      updateForm('actName', e.target.value)
                    }
                  />
                </div>

                <div>
                  <label
                    htmlFor="legal-actSection"
                    className={labelClass}
                  >
                    Act / Section
                  </label>

                  <input
                    id="legal-actSection"
                    maxLength={150}
                    className={fieldClass}
                    placeholder="Enter act / section"
                    value={form.actSection}
                    onChange={(e) =>
                      updateForm('actSection', e.target.value)
                    }
                  />
                </div>
              </div>
            </section>

            <div>
              <label className={labelClass}>Filing Date</label>
              <input
                type="date"
                className={fieldClass}
                value={form.filingDate}
                onChange={(e) =>
                  updateForm('filingDate', e.target.value)
                }
              />
            </div>

            <div>
              <label className={labelClass}>Next Hearing Date</label>
              <input
                type="date"
                className={fieldClass}
                value={form.nextHearingDate}
                onChange={(e) =>
                  updateForm('nextHearingDate', e.target.value)
                }
              />
            </div>
          </div>

          <div>
            <label className={labelClass}>Description</label>
            <textarea
              rows={3}
              className={fieldClass}
              value={form.description}
              onChange={(e) =>
                updateForm('description', e.target.value)
              }
            />
          </div>

          <div>
            <label className={labelClass}>Remarks</label>
            <textarea
              rows={2}
              className={fieldClass}
              value={form.remarks}
              onChange={(e) =>
                updateForm('remarks', e.target.value)
              }
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              checked={form.isConfidential}
              onChange={(e) =>
                updateForm('isConfidential', e.target.checked)
              }
            />
            Mark as confidential
          </label>

          <div className="flex justify-end gap-3">
  {editingCaseId !== null && (
    <button
      type="button"
      disabled={saving}
      onClick={() => {
        setEditingCaseId(null);
        setEditingCaseStatus('DRAFT');
        setForm(initialForm);
        setFormError('');
        setShowForm(false);
      }}
      className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
    >
      Cancel Editing
    </button>
  )}

  <button
    type="submit"
    disabled={saving}
    className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
  >
    {saving
      ? 'Saving...'
      : editingCaseId !== null
        ? 'Update Legal Case'
        : 'Create Legal Case'}
  </button>
</div>
        </form>
      )}

      {activeTab === 'MY_CASES' && (
        <section className="rounded-xl border border-blue-200 bg-blue-50 p-5">
          <h2 className="text-lg font-semibold text-blue-900">
            My Cases
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            View cases personally created by you.
            Legal Advisors can also view cases assigned to them.
          </p>
        </section>
      )}

      {activeTab === 'SEARCH' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="bg-blue-900 px-4 py-5 text-white sm:px-6">
            <h2 className="flex items-center gap-3 text-xl font-bold">
              <LegalIcon name="SEARCH" className="h-6 w-6" />
              Case Status
            </h2>
            <p className="mt-1 text-sm text-blue-100">
              Select a category to find legal cases
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 bg-slate-50 p-3 sm:grid-cols-3 sm:gap-4 sm:p-5 lg:grid-cols-4 xl:grid-cols-6">
            {legalSearchCategories.map((category) => (
              <button
                key={category.code}
                type="button"
                aria-pressed={searchCategory === category.code}
                disabled={calendarBusy}
                onClick={() => {
                  setSearchCategory(category.code);
                  setSearchInput('');
                  setSelectedCase(null);
                }}
                className={`group flex min-h-[128px] flex-col items-center justify-center gap-3 rounded-lg border p-3 text-center shadow-sm transition disabled:opacity-50 sm:min-h-[145px] ${
                  searchCategory === category.code
                    ? 'border-blue-800 bg-blue-50 ring-1 ring-blue-800'
                    : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="flex h-14 w-14 items-center justify-center text-blue-900 transition group-hover:scale-105 sm:h-16 sm:w-16"
                >
                  <LegalIcon name={category.code} className="h-11 w-11 sm:h-12 sm:w-12" />
                </span>

                <span className="text-sm font-semibold leading-snug text-blue-950">
                  {category.label}
                </span>
              </button>
            ))}
          </div>

          <div className="border-t bg-slate-50 px-5 py-3">
            <p className="text-sm font-medium text-blue-900">
              Search by: {
                legalSearchCategories.find(
                  (item) => item.code === searchCategory,
                )?.label
              }
            </p>

            {search && (
              <p className="mt-1 text-xs text-slate-600">
                Current results: {
                  legalSearchCategories.find(
                    (item) => item.code === appliedSearchCategory,
                  )?.label
                } — {search}
              </p>
            )}
          </div>
        </section>
      )}

      <div className={`${(activeTab === 'HOME' || activeTab === 'CALENDAR' || activeTab === 'UPCOMING') ? 'hidden' : ''} rounded-xl border bg-white p-5 shadow-sm`}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setAppliedSearchCategory(
              activeTab === 'SEARCH'
                ? searchCategory
                : 'GENERAL',
            );
            setSearch(searchInput.trim());
          }}
          className="grid grid-cols-1 gap-3 md:grid-cols-4"
        >
          <input
            className={fieldClass}
            type={
              activeTab === 'SEARCH' &&
              (searchCategory === 'HEARING_DATE' ||
                searchCategory === 'FILING_DATE')
                ? 'date'
                : 'text'
            }
            placeholder={
              activeTab === 'SEARCH'
                ? legalSearchCategories.find(
                    (item) => item.code === searchCategory,
                  )?.placeholder
                : 'Search case number or title'
            }
            maxLength={100}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />

          <select
            className={fieldClass}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            {CASE_STATUSES.map((status) => (
              <option key={status} value={status}>
                {formatLabel(status)}
              </option>
            ))}
          </select>

          <select
            className={fieldClass}
            value={directionFilter}
            onChange={(e) => {
              setDirectionFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Directions</option>
            {CASE_DIRECTIONS.map((direction) => (
              <option key={direction} value={direction}>
                {formatLabel(direction)}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white"
          >
            Search
          </button>
        </form>
      </div>

      <div className={`${(activeTab === 'HOME' || activeTab === 'CALENDAR' || activeTab === 'UPCOMING') ? 'hidden' : ''} overflow-hidden rounded-xl border bg-white shadow-sm`}>
        <div className="border-b px-5 py-4">
          <h2 className="font-semibold text-gray-900">
            {activeTab === 'MY_CASES'
              ? 'My Legal Cases'
              : activeTab === 'SEARCH'
                ? 'Case Search Results'
                : 'Legal Case Register'}
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-gray-500">
            Loading legal cases...
          </div>
        ) : cases.length === 0 ? (
          <div className="p-10 text-center text-gray-500">
            No legal cases found.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 bg-slate-50 p-3 sm:grid-cols-2 sm:p-4 xl:hidden">
              {cases.map((item) => {
                const terminalCase = [
                  'SETTLED',
                  'WITHDRAWN',
                  'CLOSED',
                ].includes(item.status);

                const statusClass = terminalCase
                  ? 'bg-slate-100 text-slate-700'
                  : item.status === 'ON_HOLD'
                    ? 'bg-amber-50 text-amber-700'
                    : item.status === 'DRAFT'
                      ? 'bg-gray-100 text-gray-600'
                      : 'bg-blue-50 text-blue-700';

                const priorityClass = [
                  'HIGH',
                  'URGENT',
                  'CRITICAL',
                ].includes(item.priority)
                  ? 'bg-red-50 text-red-700'
                  : 'bg-slate-100 text-slate-600';

                return (
                  <article
                    key={item.id}
                    className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="break-all text-xs font-semibold text-blue-700">
                        {item.caseNumber}
                      </span>

                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass}`}
                      >
                        {formatLabel(item.status)}
                      </span>
                    </div>

                    <h3 className="mt-3 break-words text-base font-semibold leading-snug text-slate-900">
                      {item.title}
                    </h3>

                    <p className="mt-1 break-words text-xs text-slate-500">
                      {formatLabel(item.direction)}
                      {' · '}
                      {item.caseType}
                    </p>

                    {item.isConfidential && (
                      <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
                        Confidential Case
                      </div>
                    )}

                    <dl className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm">
                      <div>
                        <dt className="text-xs text-slate-500">
                          Court / Authority
                        </dt>

                        <dd className="mt-1 break-words font-medium text-slate-800">
                          {item.courtOrAuthority || 'Not specified'}
                        </dd>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="min-w-0">
                          <dt className="text-xs text-slate-500">
                            External Case No.
                          </dt>

                          <dd className="mt-1 break-words font-medium text-slate-800">
                            {item.externalCaseNumber || '—'}
                          </dd>
                        </div>

                        <div className="min-w-0">
                          <dt className="text-xs text-slate-500">
                            Filing Date
                          </dt>

                          <dd className="mt-1 font-medium text-slate-800">
                            {formatDate(item.filingDate)}
                          </dd>
                        </div>
                      </div>

                      {item.cnrNumber && (
                        <div>
                          <dt className="text-xs text-slate-500">
                            CNR Number
                          </dt>

                          <dd className="mt-1 break-all font-medium text-slate-800">
                            {item.cnrNumber}
                          </dd>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <dt className="text-xs text-slate-500">
                            Legal Advisor
                          </dt>

                          <dd className="mt-1 font-medium text-slate-800">
                            {item.assignedAdvisorId
                              ? item.assignedAdvisorName ||
                                `Advisor #${item.assignedAdvisorId}`
                              : 'Not assigned'}
                          </dd>
                        </div>

                        <div>
                          <dt className="text-xs text-slate-500">
                            Linked Project
                          </dt>

                          <dd className="mt-1 font-medium text-slate-800">
                            {item.projectId
                              ? item.projectCustomerName
                                ? `${item.projectCustomerName} (#${item.projectId})`
                                : `#${item.projectId}`
                              : 'Not linked'}
                          </dd>
                        </div>
                      </div>
                    </dl>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50 p-3">
                      <div>
                        <p className="text-xs font-medium text-blue-700">
                          Next Hearing
                        </p>

                        <p className="mt-1 text-sm font-semibold text-blue-900">
                          {item.nextHearingDate
                            ? formatDate(item.nextHearingDate)
                            : 'Not scheduled'}
                        </p>
                      </div>

                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-medium ${priorityClass}`}
                      >
                        {formatLabel(item.priority)} Priority
                      </span>
                    </div>

                    <div className="mt-auto pt-4">
                      <button
                        type="button"
                        disabled={calendarBusy}
                        onClick={async () => {
                          await openCase(item.id);

                          requestAnimationFrame(() => {
                            document
                              .getElementById('legal-case-details')
                              ?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                          });
                        }}
                        className="w-full rounded-lg bg-blue-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                      >
                        View Case Details
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="p-3">Case Number</th>
                  <th className="p-3">Title</th>
                  <th className="p-3">Direction</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Priority</th>
                  <th className="p-3">Project</th>
                  <th className="p-3">Next Hearing</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>
              <tbody>
                {cases.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t hover:bg-gray-50"
                  >
                    <td className="p-3 font-semibold">
                      {item.caseNumber}
                    </td>
                    <td className="p-3">
                      {item.title}
                      {item.isConfidential && (
                        <span className="ml-2 text-xs text-amber-700">
                          Confidential
                        </span>
                      )}
                    </td>
                    <td className="p-3">
                      {formatLabel(item.direction)}
                    </td>
                    <td className="p-3">
                      {formatLabel(item.status)}
                    </td>
                    <td className="p-3">{item.priority}</td>
                    <td className="p-3">
                      {item.projectId ? (
                        <div>
                          <p className="font-medium text-slate-800">
                            {item.projectCustomerName || `Project #${item.projectId}`}
                          </p>
                          <p className="mt-1 text-xs text-slate-500">
                            #{item.projectId}
                            {item.linkedProjectStatus
                              ? ` · ${formatLabel(item.linkedProjectStatus)}`
                              : ''}
                            {item.linkedProjectHidden ? ' · Hidden' : ''}
                            {item.linkedProjectCancelled ? ' · Cancelled' : ''}
                          </p>
                        </div>
                      ) : '—'}
                    </td>
                    <td className="p-3">
                      {formatDate(item.nextHearingDate)}
                    </td>
                    <td className="p-3">
                      <button
                        type="button"
                        disabled={calendarBusy}
                        onClick={async () => {
                          await openCase(item.id);

                          requestAnimationFrame(() => {
                            document
                              .getElementById('legal-case-details')
                              ?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'start',
                              });
                          });
                        }}
                        className="font-semibold text-blue-700 hover:underline disabled:opacity-50"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm">
          <span className="text-gray-500">
            {total} case(s)
            {' · '}
            Page {page} of {Math.max(1, totalPages)}
          </span>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => p - 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border px-3 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {(selectedCase || detailLoading) && (
        <div
          id="legal-case-details"
          className="scroll-mt-6 rounded-xl border bg-white p-3 shadow-sm sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
  <h2 className="text-lg font-semibold">
    Case Details
  </h2>

  <div className="flex items-center gap-2">
    {selectedCase && !detailLoading && (
      <button
        type="button"
        disabled={calendarBusy}
        onClick={() => {
          startEditingCase(selectedCase);
          window.scrollTo({
            top: 0,
            behavior: 'smooth',
          });
        }}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
      >
        Edit Case
      </button>
    )}

    <button
      type="button"
      disabled={calendarBusy}
      onClick={() => setSelectedCase(null)}
      className="text-sm text-gray-500 hover:text-gray-900"
    >
      Close
    </button>
  </div>
</div>

          {selectedCase && !detailLoading && (
            <>
              <div className="mt-4 overflow-hidden rounded-xl bg-blue-900 text-white">
                <div className="p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="break-all text-xs font-semibold tracking-wide text-blue-200">
                      {selectedCase.caseNumber}
                    </span>

                    {selectedCase.isConfidential && (
                      <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
                        Confidential
                      </span>
                    )}
                  </div>

                  <h3 className="mt-3 break-words text-xl font-bold leading-snug sm:text-2xl">
                    {selectedCase.title}
                  </h3>

                  <p className="mt-2 break-words text-sm text-blue-100">
                    {formatLabel(selectedCase.direction)}
                    {' · '}
                    {selectedCase.caseType}
                  </p>

                  <div className="mt-4 flex flex-wrap gap-2">
                    <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold">
                      {formatLabel(selectedCase.status)}
                    </span>

                    <span className="rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold">
                      {formatLabel(selectedCase.priority)} Priority
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-white/20 bg-blue-950/30 p-4 sm:grid-cols-2 sm:px-6">
                  <div>
                    <p className="text-xs font-medium text-blue-200">
                      Next Hearing
                    </p>

                    <p className="mt-1 font-semibold">
                      {selectedCase.nextHearingDate
                        ? formatDate(selectedCase.nextHearingDate)
                        : 'Not scheduled'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-blue-200">
                      Court / Authority
                    </p>

                    <p className="mt-1 break-words font-semibold">
                      {selectedCase.courtOrAuthority || 'Not specified'}
                    </p>
                  </div>
                </div>
              </div>

              <div
                role="tablist"
                aria-label="Case details sections"
                className="mt-4 grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2 sm:grid-cols-4"
              >
                {([
                  ['INFORMATION', '▤', 'Information'],
                  ['PARTIES', '♟', 'Parties'],
                  ['HEARINGS', '▦', 'Hearings'],
                  ['DOCUMENTS', '▣', 'Documents'],
                ] as const).map(([tab, icon, label]) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={caseDetailTab === tab}
                    disabled={calendarBusy}
                    onClick={() => setCaseDetailTab(tab)}
                    className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-lg border px-2 py-3 text-xs font-semibold transition sm:text-sm ${
                      caseDetailTab === tab
                        ? 'border-blue-200 bg-white text-blue-700 shadow-sm'
                        : 'border-transparent text-slate-600 hover:bg-white'
                    } disabled:opacity-50`}
                  >
                    <span
                      aria-hidden="true"
                      className="text-xl leading-none"
                    >
                      {icon}
                    </span>

                    {label}
                  </button>
                ))}
              </div>
            </>
          )}

          {detailLoading ? (
            <p className="mt-4 text-gray-500">Loading...</p>
          ) : selectedCase && caseDetailTab === 'INFORMATION' ? (
            <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              {[
                ['Case Number', selectedCase.caseNumber],
                ['Title', selectedCase.title],
                ['Case Type', selectedCase.caseType],
                ['Direction', formatLabel(selectedCase.direction)],
                ['Status', formatLabel(selectedCase.status)],
                ['Priority', selectedCase.priority],
                [
                  'Linked Project',
                  selectedCase.projectId
                    ? [
                        selectedCase.projectCustomerName,
                        `#${selectedCase.projectId}`,
                        selectedCase.projectSerial,
                      ].filter(Boolean).join(' · ')
                    : null,
                ],
                [
                  'Project Status',
                  [
                    selectedCase.linkedProjectStatus
                      ? formatLabel(selectedCase.linkedProjectStatus)
                      : null,
                    selectedCase.linkedProjectHidden ? 'Hidden' : null,
                    selectedCase.linkedProjectCancelled ? 'Cancelled' : null,
                  ].filter(Boolean).join(' · ') || null,
                ],
                [
                  'Legal Advisor',
                  selectedCase.assignedAdvisorName ||
                    (selectedCase.assignedAdvisorId
                      ? `Advisor #${selectedCase.assignedAdvisorId}`
                      : null),
                ],
                ['Court / Authority', selectedCase.courtOrAuthority],
                ['External Case No.', selectedCase.externalCaseNumber],
                ['Filing Number', selectedCase.filingNumber],
                ['FIR Number', selectedCase.firNumber],
                ['CNR Number', selectedCase.cnrNumber],
                ['Act Name', selectedCase.actName],
                ['Act / Section', selectedCase.actSection],
                ['Filing Date', formatDate(selectedCase.filingDate)],
                ['Next Hearing', formatDate(selectedCase.nextHearingDate)],
                ['Description', selectedCase.description],
                ['Remarks', selectedCase.remarks],
              ].map(([label, value]) => (
                <div
                  key={String(label)}
                  className={`min-w-0 rounded-lg border border-slate-200 bg-slate-50 p-3 ${
                    label === 'Description' || label === 'Remarks'
                      ? 'sm:col-span-2'
                      : ''
                  }`}
                >
                  <p className="text-xs font-medium text-slate-500">
                    {label}
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words font-medium text-slate-900">
                    {value ?? '—'}
                  </p>
                </div>
                            ))}
            </div>
          ) : null}

          {selectedCase && !detailLoading && caseDetailTab === 'PARTIES' && (
            <div className="mt-6 border-t pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Involved Parties
                  </h3>
                  <p className="text-sm text-gray-500">
                    Complainants, respondents, witnesses and other parties
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setShowPartyForm((previous) => !previous);
                    setPartyFormError('');
                  }}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {showPartyForm ? 'Cancel' : '+ Add Party'}
                </button>
              </div>

              {partySuccess && (
                <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                  {partySuccess}
                </p>
              )}

              {partiesError && (
                <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {partiesError}
                </p>
              )}

              {showPartyForm && (
                <form
                  onSubmit={addCaseParty}
                  className="mt-5 space-y-4 rounded-xl border bg-gray-50 p-4"
                >
                  <h4 className="font-semibold text-gray-900">
                    Add Legal Case Party
                  </h4>

                  {partyFormError && (
                    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      {partyFormError}
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelClass}>Party Type *</label>
                      <select
                        className={fieldClass}
                        value={partyForm.partyType}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            partyType: e.target.value,
                          }))
                        }
                      >
                        {PARTY_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {formatLabel(type)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Legal Role *</label>
                      <select
                        className={fieldClass}
                        value={partyForm.partyRole}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            partyRole: e.target.value,
                          }))
                        }
                      >
                        {PARTY_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {formatLabel(role)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>Party Name *</label>
                      <input
                        required
                        maxLength={255}
                        className={fieldClass}
                        value={partyForm.partyName}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            partyName: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Linked CRM Record ID
                      </label>
                      <input
                        type="number"
                        min="1"
                        className={fieldClass}
                        value={partyForm.linkedRecordId}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            linkedRecordId: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Phone</label>
                      <input
                        type="tel"
                        maxLength={30}
                        className={fieldClass}
                        value={partyForm.phone}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            phone: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={labelClass}>Email</label>
                      <input
                        type="email"
                        maxLength={255}
                        className={fieldClass}
                        value={partyForm.email}
                        onChange={(e) =>
                          setPartyForm((previous) => ({
                            ...previous,
                            email: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>Address</label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={partyForm.address}
                      onChange={(e) =>
                        setPartyForm((previous) => ({
                          ...previous,
                          address: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Remarks</label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={partyForm.remarks}
                      onChange={(e) =>
                        setPartyForm((previous) => ({
                          ...previous,
                          remarks: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <label className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={partyForm.isPrimaryParty}
                      onChange={(e) =>
                        setPartyForm((previous) => ({
                          ...previous,
                          isPrimaryParty: e.target.checked,
                        }))
                      }
                    />
                    Mark as primary party
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={partySaving}
                      className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {partySaving ? 'Saving...' : 'Save Party'}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-5">
                {partiesLoading ? (
                  <p className="py-5 text-center text-sm text-gray-500">
                    Loading parties...
                  </p>
                ) : caseParties.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">
                    No parties added to this case yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="p-3">Name</th>
                          <th className="p-3">Party Type</th>
                          <th className="p-3">Legal Role</th>
                          <th className="p-3">Phone</th>
                          <th className="p-3">CRM Record</th>
                        </tr>
                      </thead>
                      <tbody>
                        {caseParties.map((party) => (
                          <tr key={party.id} className="border-t">
                            <td className="p-3 font-medium">
                              {party.partyName}
                              {party.isPrimaryParty && (
                                <span className="ml-2 rounded bg-blue-50 px-2 py-1 text-xs text-blue-700">
                                  Primary
                                </span>
                              )}
                            </td>
                            <td className="p-3">
                              {formatLabel(party.partyType)}
                            </td>
                            <td className="p-3">
                              {formatLabel(party.partyRole)}
                            </td>
                            <td className="p-3">
                              {party.phone || '—'}
                            </td>
                            <td className="p-3">
                              {party.linkedRecordId ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                            </div>
            </div>
          )}

          {/* LEGAL CASE HEARINGS */}
          {selectedCase && !detailLoading && caseDetailTab === 'HEARINGS' && (
            <div className="mt-6 border-t pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    Hearings & Proceedings
                  </h3>
                  <p className="text-sm text-gray-500">
                    Scheduled hearings, proceedings and hearing history
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
  setShowHearingForm((previous) => !previous);
  setEditingHearingId(null);
  setHearingForm(initialHearingForm);
  setHearingFormError('');
  setHearingSuccess('');
}}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  {showHearingForm ? 'Cancel' : '+ Add Hearing'}
                </button>
              </div>

              {hearingSuccess && (
                <p className="mt-4 rounded-lg bg-green-50 p-3 text-sm text-green-700">
                  {hearingSuccess}
                </p>
              )}

              {hearingsError && (
                <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  {hearingsError}
                </p>
              )}

              {showHearingForm && (
                <form
                  onSubmit={addCaseHearing}
                  className="mt-5 space-y-4 rounded-xl border bg-gray-50 p-4"
                >
                  <h4 className="font-semibold text-gray-900">
  {editingHearingId !== null
    ? `Edit Legal Case Hearing #${editingHearingId}`
    : 'Add Legal Case Hearing'}
</h4>

                  {hearingFormError && (
                    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                      {hearingFormError}
                    </p>
                  )}

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <label className={labelClass}>
                        Hearing Date *
                      </label>
                      <input
                        type="date"
                        required
                        className={fieldClass}
                        value={hearingForm.hearingDate}
                        onChange={(e) =>
                          setHearingForm((previous) => ({
                            ...previous,
                            hearingDate: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Hearing Status *
                      </label>
                      <select
                        required
                        className={fieldClass}
                        value={hearingForm.status}
                        onChange={(e) =>
                          setHearingForm((previous) => ({
                            ...previous,
                            status: e.target.value,
                          }))
                        }
                      >
                        {HEARING_STATUSES.map((status) => (
                          <option key={status} value={status}>
                            {formatLabel(status)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelClass}>
                        Court / Authority
                      </label>
                      <input
                        type="text"
                        maxLength={255}
                        className={fieldClass}
                        value={hearingForm.courtOrAuthority}
                        onChange={(e) =>
                          setHearingForm((previous) => ({
                            ...previous,
                            courtOrAuthority: e.target.value,
                          }))
                        }
                      />
                    </div>

                    <div>
                      <label className={labelClass}>
                        Next Hearing Date
                      </label>
                      <input
                        type="date"
                        min={hearingForm.hearingDate || undefined}
                        className={fieldClass}
                        value={hearingForm.nextHearingDate}
                        onChange={(e) =>
                          setHearingForm((previous) => ({
                            ...previous,
                            nextHearingDate: e.target.value,
                          }))
                        }
                      />
                    </div>
                  </div>

                  <div>
                    <label className={labelClass}>
                      Hearing Outcome
                    </label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      placeholder="Outcome or decision from the hearing"
                      value={hearingForm.outcome}
                      onChange={(e) =>
                        setHearingForm((previous) => ({
                          ...previous,
                          outcome: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Proceedings Notes
                    </label>
                    <textarea
                      rows={3}
                      className={fieldClass}
                      placeholder="Arguments, proceedings, court directions..."
                      value={hearingForm.proceedingsNotes}
                      onChange={(e) =>
                        setHearingForm((previous) => ({
                          ...previous,
                          proceedingsNotes: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div>
                    <label className={labelClass}>
                      Remarks
                    </label>
                    <textarea
                      rows={2}
                      className={fieldClass}
                      value={hearingForm.remarks}
                      onChange={(e) =>
                        setHearingForm((previous) => ({
                          ...previous,
                          remarks: e.target.value,
                        }))
                      }
                    />
                  </div>

                  <div className="flex justify-end gap-3">
  {editingHearingId !== null && (
    <button
      type="button"
      disabled={hearingSaving}
      onClick={() => {
        setEditingHearingId(null);
        setHearingForm(initialHearingForm);
        setHearingFormError('');
        setShowHearingForm(false);
      }}
      className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
    >
      Cancel Editing
    </button>
  )}

  <button
    type="submit"
    disabled={hearingSaving}
                      className="rounded-lg bg-blue-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {hearingSaving
  ? 'Saving...'
  : editingHearingId !== null
    ? 'Update Hearing'
    : 'Save Hearing'}
                    </button>
                  </div>
                </form>
              )}

              <div className="mt-5">
                {hearingsLoading ? (
                  <p className="py-5 text-center text-sm text-gray-500">
                    Loading hearing history...
                  </p>
                ) : caseHearings.length === 0 ? (
                  <p className="rounded-lg border border-dashed p-6 text-center text-sm text-gray-500">
                    No hearings recorded for this case yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-gray-50 text-gray-600">
                        <tr>
                          <th className="p-3">Hearing Date</th>
                          <th className="p-3">Status</th>
                          <th className="p-3">Court / Authority</th>
                          <th className="p-3">Outcome / Proceedings</th>
                          <th className="p-3">Next Hearing</th>
                          <th className="p-3">Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {caseHearings.map((hearing) => (
                          <tr
                            key={hearing.id}
                            className="border-t align-top"
                          >
                            <td className="whitespace-nowrap p-3">
                              {formatDate(hearing.hearingDate)}
                            </td>

                            <td className="p-3">
                              {formatLabel(hearing.status)}
                            </td>

                            <td className="p-3">
                              {hearing.courtOrAuthority || '—'}
                            </td>

                            <td className="min-w-[220px] p-3">
                              {hearing.outcome && (
                                <p className="font-medium text-gray-900">
                                  {hearing.outcome}
                                </p>
                              )}

                              {hearing.proceedingsNotes && (
                                <p className="mt-1 whitespace-pre-wrap text-gray-600">
                                  {hearing.proceedingsNotes}
                                </p>
                              )}

                              {hearing.remarks && (
                                <p className="mt-1 text-xs text-gray-500">
                                  Remarks: {hearing.remarks}
                                </p>
                              )}

                              {!hearing.outcome &&
                                !hearing.proceedingsNotes &&
                                !hearing.remarks && '—'}
                            </td>

                            <td className="whitespace-nowrap p-3">
                              {formatDate(hearing.nextHearingDate)}
                            </td>

                            <td className="whitespace-nowrap p-3">
  <button
    type="button"
    onClick={() => startEditingHearing(hearing)}
    disabled={hearingSaving}
    className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
  >
    Edit
  </button>
</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}


{selectedCase && !detailLoading && caseDetailTab === 'DOCUMENTS' && (
  <section className="mt-6 rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
    <div className="mb-5">
      <h3 className="text-lg font-bold text-gray-900">
        Documents & Evidence
      </h3>
      <p className="mt-1 text-sm text-gray-500">
        Upload and manage legal documents, notices,
        evidence, and case-related files.
      </p>
    </div>

    <form
      onSubmit={uploadCaseDocument}
      className="rounded-lg border border-gray-200 bg-gray-50 p-4"
    >
      <h4 className="mb-4 text-sm font-semibold text-gray-800">
        Upload Document
      </h4>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Document Title *
          </label>
          <input
            type="text"
            value={documentTitle}
            onChange={(event) =>
              setDocumentTitle(event.target.value)
            }
            maxLength={255}
            required
            disabled={documentUploading}
            placeholder="e.g. Legal Notice"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Category
          </label>
          <select
            value={documentCategory}
            onChange={(event) =>
              setDocumentCategory(event.target.value)
            }
            disabled={documentUploading}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          >
            <option value="OTHER">Other</option>
            <option value="LEGAL_NOTICE">Legal Notice</option>
            <option value="COURT_ORDER">Court Order</option>
            <option value="EVIDENCE">Evidence</option>
            <option value="AGREEMENT">Agreement</option>
            <option value="AFFIDAVIT">Affidavit</option>
            <option value="CASE_FILING">Case Filing</option>
            <option value="CORRESPONDENCE">Correspondence</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Remarks
          </label>
          <textarea
            value={documentRemarks}
            onChange={(event) =>
              setDocumentRemarks(event.target.value)
            }
            disabled={documentUploading}
            rows={2}
            placeholder="Optional document details"
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Select File *
          </label>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.webp"
            required={!documentFile}
            disabled={documentUploading}
            onChange={(event) =>
              setDocumentFile(
                event.target.files?.[0] || null,
              )
            }
            className="block w-full rounded-lg border border-gray-300 bg-white p-2 text-sm"
          />
          <p className="mt-1 text-xs text-gray-500">
            PDF, JPG, PNG or WEBP. Maximum 25 MB.
            Images above 1 MB are automatically compressed.
          </p>
        </div>
      </div>

      <div className="mt-4 flex justify-end">
        <button
          type="submit"
          disabled={documentUploading || !documentFile}
          className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {documentUploading
            ? 'Processing & Uploading...'
            : 'Upload Document'}
        </button>
      </div>
    </form>

    {documentsError && (
      <div
        role="alert"
        className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
      >
        {documentsError}
      </div>
    )}

    <div className="mt-6">
      <h4 className="mb-3 text-sm font-bold text-gray-900">
        Uploaded Documents ({caseDocuments.length})
      </h4>

      {documentsLoading ? (
        <p className="text-sm text-gray-500">
          Loading documents...
        </p>
      ) : caseDocuments.length === 0 ? (
        <p className="rounded-lg border border-dashed border-gray-300 p-5 text-center text-sm text-gray-500">
          No documents uploaded for this case yet.
        </p>
      ) : (
        <div className="space-y-3">
          {caseDocuments.map((caseDocument) => (
            <div
              key={caseDocument.id}
              className="rounded-lg border border-gray-200 p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="break-words font-semibold text-gray-900">
                    {caseDocument.title}
                  </p>

                  <p className="mt-1 break-all text-xs text-gray-500">
                    {caseDocument.fileName}
                  </p>

                  <p className="mt-2 text-xs text-gray-600">
                    {formatLabel(caseDocument.category)}
                    {' · '}
                    {(
                      Number(caseDocument.fileSize) /
                      (1024 * 1024)
                    ).toFixed(2)} MB
                    {' · '}
                    {formatDate(caseDocument.createdAt)}
                  </p>

                  {caseDocument.remarks && (
                    <p className="mt-2 whitespace-pre-wrap text-sm text-gray-600">
                      {caseDocument.remarks}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      openCaseDocument(caseDocument)
                    }
                    disabled={documentActionId !== null}
                    className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
                  >
                    View
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openCaseDocument(caseDocument, true)
                    }
                    disabled={documentActionId !== null}
                    className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
                  >
                    Download
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      hideCaseDocument(caseDocument)
                    }
                    disabled={documentActionId !== null}
                    className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                  >
                    Hide
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </section>
)}

        </div>
      )}
    <div aria-hidden="true" className="h-24 md:hidden" />
    </div>
  );
}
