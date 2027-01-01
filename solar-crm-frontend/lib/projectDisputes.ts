import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';

const BASE_URL =
  `${process.env.NEXT_PUBLIC_API_BASE_URL}/project-disputes`;

export const DISPUTE_STATUSES = [
  'OPEN',
  'UNDER_DISCUSSION',
  'UNDER_LEGAL_REVIEW',
  'LEGAL_ACTION_INITIATED',
  'SETTLEMENT_AGREED',
  'ON_HOLD',
  'RESOLVED',
  'WITHDRAWN',
] as const;

export const DISPUTE_REASONS = [
  'PAYMENT_REFUSAL',
  'PAYMENT_DELAY',
  'AMOUNT_DISAGREEMENT',
  'INSTALLATION_ISSUE',
  'QUALITY_ISSUE',
  'SUBSIDY_ISSUE',
  'LOAN_ISSUE',
  'AGREEMENT_DISAGREEMENT',
  'REFUND_DISAGREEMENT',
  'OTHER',
] as const;

export const DISPUTE_EVIDENCE_CATEGORIES = [
  'PAYMENT_PROOF',
  'AGREEMENT',
  'CUSTOMER_CORRESPONDENCE',
  'SETTLEMENT_DOCUMENT',
  'LEGAL_NOTICE',
  'INSTALLATION_PROOF',
  'OTHER',
] as const;

export type DisputeStatus =
  typeof DISPUTE_STATUSES[number];

export type DisputeReason =
  typeof DISPUTE_REASONS[number];

export type DisputeSource =
  'PROJECT' | 'PAYMENT_COLLECTION';

export type DisputePermissions = {
  canAddRemarks: boolean;
  canUpdateStatus: boolean;
  canResolve: boolean;
};

export type ProjectDispute = {
  id: number;
  projectId: number;
  legalCaseId: number;
  disputeNumber: string;
  status: DisputeStatus;
  reason: DisputeReason;
  source: DisputeSource;
  initialRemarks: string;
  closureRemarks?: string | null;
  customerName?: string;
  customerPhone?: string;
  projectSerial?: string;
  branchName?: string;
  city?: string;
  projectOwnerName?: string;
  legalCaseNumber?: string;
  legalCaseStatus?: string;
  assignedAdvisorName?: string;
  createdByName?: string;
  createdAt: string;
  closedAt?: string | null;
  daysOpen?: number;
  currentProjectValue?: string;
  currentCollectedAmount?: string;
  currentOutstandingAmount?: string;
};

export type ProjectDisputeSummary = {
  projectId: number;
  customerName?: string;
  projectSerial?: string;
  isDisputed: boolean;
  disputeDetailsRestricted: boolean;
  canMarkDisputed: boolean;
  activeDispute: {
    id: number;
    disputeNumber: string;
    status: DisputeStatus;
    createdAt: string;
  } | null;
};

export type DisputeHistory = {
  id: number;
  action: string;
  previousStatus?: string | null;
  newStatus?: string | null;
  remarks?: string | null;
  performedByName: string;
  createdAt: string;
};

export type DisputeEvidence = {
  id: number;
  title: string;
  category: string;
  remarks?: string | null;
  fileName: string;
  mimeType: string;
  createdAt: string;
};

export const DISPUTE_VIEW_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PROJECT_EXECUTIVE',
  'LEGAL_ADVISOR',
];

export function disputeLabel(value?: string | null) {
  if (!value) return '—';

  return value
    .toLowerCase()
    .split('_')
    .map((word) =>
      word.charAt(0).toUpperCase() + word.slice(1),
    )
    .join(' ');
}

export function disputeStatusClass(status: string) {
  switch (status) {
    case 'RESOLVED':
      return 'bg-emerald-100 text-emerald-800';
    case 'WITHDRAWN':
      return 'bg-gray-100 text-gray-700';
    case 'OPEN':
      return 'bg-red-100 text-red-800';
    case 'UNDER_LEGAL_REVIEW':
    case 'LEGAL_ACTION_INITIATED':
      return 'bg-purple-100 text-purple-800';
    case 'SETTLEMENT_AGREED':
      return 'bg-teal-100 text-teal-800';
    case 'ON_HOLD':
      return 'bg-gray-100 text-gray-700';
    default:
      return 'bg-amber-100 text-amber-800';
  }
}

export function disputeError(error: unknown) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) {
      return message.join(', ');
    }

    if (typeof message === 'string') {
      return message;
    }
  }

  return error instanceof Error
    ? error.message
    : 'Unable to complete the request';
}

export async function getProjectDisputeSummary(
  projectId: number,
  signal?: AbortSignal,
): Promise<ProjectDisputeSummary> {
  const response = await axios.get(
    `${BASE_URL}/project/${projectId}/summary`,
    {
      headers: getAuthHeaders(),
      signal,
    },
  );

  return response.data;
}

export async function createProjectDispute(
  projectId: number,
  body: {
    reason: DisputeReason;
    source: DisputeSource;
    remarks: string;
  },
) {
  const response = await axios.post(
    `${BASE_URL}/project/${projectId}`,
    body,
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function listProjectDisputes(
  params: Record<string, string | number>,
  signal?: AbortSignal,
) {
  const response = await axios.get(BASE_URL, {
    params,
    headers: getAuthHeaders(),
    signal,
  });

  return response.data;
}

export async function getDisputeDetails(id: number) {
  const response = await axios.get(
    `${BASE_URL}/${id}`,
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function updateDisputeStatus(
  id: number,
  status: DisputeStatus,
  remarks: string,
) {
  const response = await axios.patch(
    `${BASE_URL}/${id}/status`,
    { status, remarks },
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function addDisputeRemarks(
  id: number,
  remarks: string,
) {
  const response = await axios.post(
    `${BASE_URL}/${id}/remarks`,
    { remarks },
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function getDisputeFilterOptions(
  type: string,
  search = '',
) {
  const response = await axios.get(
    `${BASE_URL}/filter-options`,
    {
      params: { type, search },
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function getDisputeLegalCase(id: number) {
  const response = await axios.get(
    `${BASE_URL}/${id}/legal-case`,
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function listDisputeEvidence(id: number) {
  const response = await axios.get(
    `${BASE_URL}/${id}/evidence`,
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function uploadDisputeEvidence(
  id: number,
  form: FormData,
) {
  const response = await axios.post(
    `${BASE_URL}/${id}/evidence`,
    form,
    { headers: getAuthHeaders() },
  );

  return response.data;
}

export async function getDisputeEvidenceUrl(
  id: number,
  documentId: number,
  download = false,
) {
  const response = await axios.get(
    `${BASE_URL}/${id}/evidence/${documentId}/url`,
    {
      params: { download },
      headers: getAuthHeaders(),
    },
  );

  return response.data;
}

export async function exportDisputesCsv(
  params: Record<string, string | number>,
) {
  const response = await axios.get(
    `${BASE_URL}/export-csv`,
    {
      params,
      headers: getAuthHeaders(),
      responseType: 'blob',
    },
  );

  return response.data as Blob;
}


// UI visibility only. Backend remains authoritative.
export function getDisputeUserRoles(): string[] {
  if (typeof window === 'undefined') return [];

  try {
    const user = JSON.parse(
      localStorage.getItem('user') || 'null',
    );

    return Array.isArray(user?.roles)
      ? user.roles.filter(
          (role: unknown): role is string =>
            typeof role === 'string',
        )
      : [];
  } catch {
    return [];
  }
}

export const DISPUTE_EXPORT_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'PROJECT_MANAGER',
];

export const DISPUTE_LEGAL_NAVIGATION_ROLES = [
  'OWNER',
  'PAYMENT_MANAGER',
  'PROJECT_MANAGER',
  'LEGAL_ADVISOR',
];

export const DISPUTE_LEGAL_READ_ROLES = [
  ...DISPUTE_LEGAL_NAVIGATION_ROLES,
  'ACCOUNT_MANAGER',
];
