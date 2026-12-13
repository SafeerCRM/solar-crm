'use client';

import { useEffect, useState } from 'react';

import SearchableSelect, {
  type SearchableOption,
} from './SearchableSelect';

import {
  accountabilityApi,
  getAccountabilityError,
} from '../api';

type PenaltyStatus =
  | 'PENDING_LINKAGE'
  | 'LINKED'
  | 'WAIVED'
  | 'CANCELLED';

type PenaltyType =
  | 'RESPONSE_TIMEOUT'
  | 'INVALID_REJECTION'
  | 'NO_DAILY_ACTIVITY';

type ActionType =
  | 'ADJUST'
  | 'WAIVE'
  | 'RECOVER'
  | 'RETRY';

type StaffPenalty = {
  id: number;
  status: string;
  proposedAmount: number | string | null;
  approvedAmount: number | string | null;
  requiresApproval: boolean;
  includeInPayroll: boolean;
  payrollId: number | null;
  appliedToPayrollAt: string | null;
  isHidden: boolean;
  reviewedByName: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
};

type Penalty = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  assignmentCycleId: string;
  attemptId: number;
  managerUserId: number;
  managerStaffId: number | null;
  managerName: string;
  cityKey: string;
  penaltyType: PenaltyType;
  status: PenaltyStatus;
  originalAmount: string | number;
  effectiveAmount: string | number;
  incidentDate: string;
  incidentAt: string;
  payrollMonth: string;
  reason: string;
  evidenceSnapshot: Record<string, unknown> | null;
  staffPenaltyRuleId: number | null;
  staffPenaltyId: number | null;
  linkedAt: string | null;
  linkageError: string | null;
  adjustedByName: string | null;
  adjustmentReason: string | null;
  adjustedAt: string | null;
  waivedByName: string | null;
  waiverReason: string | null;
  waivedAt: string | null;
  cancelledByName: string | null;
  cancellationReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  staffPenalty: StaffPenalty | null;
};

type Summary = {
  totalPenalties: number;
  totalOriginalAmount: number;
  pendingLinkageCount: number;
  pendingLinkageAmount: number;
  linkedCount: number;
  linkedAmount: number;
  waivedCount: number;
  waivedOriginalAmount: number;
  cancelledCount: number;
  cancelledOriginalAmount: number;
};

type Report = {
  summary: Summary;
  data: Penalty[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

type Filters = {
  status: string;
  penaltyType: string;
  managerUserId: string;
  cityKey: string;
  payrollMonth: string;
  failedOnly: boolean;
};

type Manager = {
  userId: number;
  managerName: string;
  servingCity: string;
  cityKey: string;
  mobileNumber: string;
  staffId: number | null;
};

type HistoricalPenaltyManager = {
  userId: number;
  managerName: string;
  cityKey: string;
};

type PenaltyRule = {
  id: number;
  ruleName: string;
  description?: string | null;
  penaltyType: string;
  calculationType: string;
  applicableRoles: string[];
  department?: string | null;
  branchName?: string | null;
  requiresApproval: boolean;
  includeInPayroll: boolean;
};

type Configuration = {
  managers: Manager[];
  cities: {
    cityKey: string;
  }[];
};

const EMPTY_FILTERS: Filters = {
  status: '',
  penaltyType: '',
  managerUserId: '',
  cityKey: '',
  payrollMonth: '',
  failedOnly: false,
};

const PENALTY_TYPES: Record<PenaltyType, string> = {
  RESPONSE_TIMEOUT: 'Response Timeout',
  INVALID_REJECTION: 'Invalid Rejection',
  NO_DAILY_ACTIVITY: 'No Daily Activity',
};

const STATUS_LABELS: Record<PenaltyStatus, string> = {
  PENDING_LINKAGE: 'Pending Linkage',
  LINKED: 'Linked',
  WAIVED: 'Waived',
  CANCELLED: 'Cancelled',
};

const STATUS_CLASSES: Record<PenaltyStatus, string> = {
  PENDING_LINKAGE: 'bg-amber-100 text-amber-800',
  LINKED: 'bg-green-100 text-green-800',
  WAIVED: 'bg-blue-100 text-blue-800',
  CANCELLED: 'bg-slate-200 text-slate-700',
};

const ACTION_LABELS: Record<ActionType, string> = {
  ADJUST: 'Adjust Penalty',
  WAIVE: 'Waive Penalty',
  RECOVER: 'Recover Configuration',
  RETRY: 'Retry Financial Linkage',
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const primaryButton =
  'rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50';

const dangerButton =
  'rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50';

const STAFF_STATUS_LABELS: Record<string, string> = {
  PENDING: 'Pending Approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  APPLIED_TO_PAYROLL: 'Applied to Payroll',
};

function getStaffStatusLabel(status: string) {
  return STAFF_STATUS_LABELS[status] || status;
}

function getPayrollStatus(staff: StaffPenalty) {
  if (staff.status === 'APPLIED_TO_PAYROLL') {
    return 'Applied to Payroll';
  }

  if (staff.status === 'REJECTED') {
    return 'Staff Penalty Rejected';
  }

  if (staff.status === 'CANCELLED') {
    return 'Staff Penalty Cancelled';
  }

  if (!staff.includeInPayroll) {
    return 'Not Included in Payroll';
  }

  if (staff.status === 'PENDING') {
    return 'Awaiting Staff Penalty Approval';
  }

  if (staff.status === 'APPROVED') {
    return 'Approved — Awaiting Payroll Application';
  }

  return 'Payroll Application Not Confirmed';
}

function formatPayrollMonth(value: string) {
  if (!/^\\d{4}-(0[1-9]|1[0-2])$/.test(value)) {
    return value || '—';
  }

  const date = new Date(
    `${value}-01T00:00:00Z`,
  );

  return date.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function formatMoney(value?: number | string | null) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    !Number.isFinite(Number(value))
  ) {
    return '—';
  }

  return Number(value).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatDateTime(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function Field({
  label,
  value,
}: {
  label: string;
  value?: string | number | null;
}) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">
        {label}
      </p>

      <p className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-slate-800">
        {value === null ||
        value === undefined ||
        value === ''
          ? '—'
          : value}
      </p>
    </div>
  );
}

function SummaryCard({
  title,
  count,
  amount,
  className,
  amountLabel,
}: {
  title: string;
  count: number;
  amount: number;
  className: string;
  amountLabel: string;
}) {
  return (
    <div className={`rounded-2xl border p-4 ${className}`}>
      <p className="text-sm font-medium">{title}</p>

      <p className="mt-2 text-3xl font-bold">
        {count.toLocaleString('en-IN')}
      </p>

      <p className="mt-2 text-lg font-semibold">
        {formatMoney(amount)}
      </p>

      <p className="mt-1 text-xs opacity-75">
        {amountLabel}
      </p>
    </div>
  );
}


function IncidentEvidence({
  penalty,
  getRuleName,
}: {
  penalty: Penalty;
  getRuleName: (id: number | null) => string;
}) {
  const evidence = penalty.evidenceSnapshot;

  if (!evidence) {
    return (
      <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
        No incident evidence snapshot is available.
      </p>
    );
  }

  const value = (key: string): string => {
    const item = evidence[key];

    if (
      item === null ||
      item === undefined ||
      item === ''
    ) {
      return '—';
    }

    if (typeof item === 'boolean') {
      return item ? 'Yes' : 'No';
    }

    return typeof item === 'object'
      ? JSON.stringify(item)
      : String(item);
  };

  const status = (key: string) =>
    value(key)
      .replace(/_/g, ' ')
      .toLowerCase()
      .replace(/\\b\\w/g, (letter) =>
        letter.toUpperCase(),
      );

  const date = (key: string) =>
    typeof evidence[key] === 'string'
      ? formatDateTime(evidence[key] as string)
      : '—';

  const originalRuleId = Number(
    evidence.configuredStaffPenaltyRuleId,
  );

  const originalRule =
    Number.isSafeInteger(originalRuleId) &&
    originalRuleId > 0
      ? getRuleName(originalRuleId)
      : 'Not configured';

  const configuredAmount =
    typeof evidence.configuredAmount === 'string' ||
    typeof evidence.configuredAmount === 'number'
      ? formatMoney(evidence.configuredAmount)
      : '—';

  const sections: {
    title: string;
    description: string;
    fields: [string, string][];
  }[] = [
    {
      title: 'Assignment & Manager',
      description:
        'Original assignment and manager details.',
      fields: [
        ['Meeting Manager', value('managerName')],
        ['City', value('cityKey')],
        ['Meeting ID', value('meetingId')],
        ['Meeting Group ID', value('meetingGroupId')],
        ['Assignment Attempt', value('attemptNumber')],
        ['Attempt ID', value('attemptId')],
        ['Assigned At', date('assignedAt')],
        ['WhatsApp Sent At', date('whatsappSentAt')],
        ['Manager User ID', value('managerUserId')],
        ['Original Staff ID', value('managerStaffId')],
        ['Last Manager in Queue', value('isLastManager')],
        ['Forced Retention', value('isForcedRetention')],
        ['Assignment Cycle ID', value('assignmentCycleId')],
      ],
    },
    {
      title: 'Response & Rejection Review',
      description:
        'Recorded deadlines, responses and review decisions.',
      fields: [
        ['Response Status', status('responseStatus')],
        ['Response Deadline', date('responseDeadlineAt')],
        ['Responded At', date('respondedAt')],
        ['Accepted At', date('acceptedAt')],
        ['Rejected At', date('rejectedAt')],
        ['Timed Out At', date('timedOutAt')],
        ['Rejection Reason', value('rejectionReason')],
        [
          'Rejection Review Status',
          status('rejectionReviewStatus'),
        ],
        ['Reviewed By', value('reviewedByName')],
        ['Reviewed At', date('reviewedAt')],
        ['Review Remarks', value('reviewRemarks')],
      ],
    },
    {
      title: 'Daily Activity',
      description:
        'Activity requirements and recorded qualifying activity.',
      fields: [
        ['Activity Status', status('activityStatus')],
        ['Activity Deadline', date('activityDeadlineAt')],
        ['First Activity At', date('firstActivityAt')],
        ['First Activity Type', status('firstActivityType')],
      ],
    },
    {
      title: 'Original Financial Configuration',
      description:
        'Financial configuration captured when the penalty was generated.',
      fields: [
        [
          'Penalty Type',
          PENALTY_TYPES[penalty.penaltyType],
        ],
        ['Incident At', date('incidentAt')],
        ['Configured Amount', configuredAmount],
        ['Original Staff Penalty Rule', originalRule],
        [
          'Payroll Integration at Incident',
          evidence.payrollIntegrationEnabled === true
            ? 'Enabled'
            : evidence.payrollIntegrationEnabled === false
              ? 'Disabled'
              : 'Not recorded',
        ],
      ],
    },
  ];

  return (
    <div className="min-w-0 space-y-4">
      <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs leading-relaxed text-blue-800">
        This evidence was captured when the penalty was
        generated. Subsequent adjustments, waivers and
        configuration recovery do not replace the original
        snapshot. All timestamps are displayed in IST.
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        {sections.map((section) => (
          <section
            key={section.title}
            className="min-w-0 rounded-xl border border-slate-200 bg-white p-4"
          >
            <h5 className="text-sm font-bold text-slate-900">
              {section.title}
            </h5>

            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {section.description}
            </p>

            <div className="mt-4 grid gap-x-4 gap-y-4 sm:grid-cols-2">
              {section.fields.map(([label, fieldValue]) => (
                <Field
                  key={label}
                  label={label}
                  value={fieldValue}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      <details className="min-w-0 rounded-xl border border-slate-200 bg-slate-50">
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-slate-700">
          View Original Technical Evidence
        </summary>

        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-all border-t border-slate-200 p-4 text-xs leading-relaxed text-slate-700">
          {JSON.stringify(evidence, null, 2)}
        </pre>
      </details>
    </div>
  );
}

export default function PenaltiesTab() {
  const [filters, setFilters] =
    useState<Filters>({ ...EMPTY_FILTERS });

  const [appliedFilters, setAppliedFilters] =
    useState<Filters>({ ...EMPTY_FILTERS });

  const [report, setReport] =
    useState<Report | null>(null);

  const [configuration, setConfiguration] =
    useState<Configuration | null>(null);

  const [rules, setRules] =
    useState<PenaltyRule[]>([]);

  const [referenceLoading, setReferenceLoading] =
    useState(true);

  const [configurationError, setConfigurationError] =
    useState('');

  const [rulesError, setRulesError] =
    useState('');

  const [referenceRefresh, setReferenceRefresh] =
    useState(0);

  const [historicalManagers, setHistoricalManagers] =
    useState<SearchableOption[]>([]);

  const [historicalManagersError, setHistoricalManagersError] =
    useState('');

  const [actionWarning, setActionWarning] =
    useState('');

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [actionError, setActionError] = useState('');

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [refreshKey, setRefreshKey] = useState(0);

  const [expandedIds, setExpandedIds] =
    useState<number[]>([]);

  const [selectedPenalty, setSelectedPenalty] =
    useState<Penalty | null>(null);

  const [action, setAction] =
    useState<ActionType | null>(null);

  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');

  const [refreshStaffMapping, setRefreshStaffMapping] =
    useState(false);

  const [staffPenaltyRuleId, setStaffPenaltyRuleId] =
    useState('');

  useEffect(() => {
    let active = true;

    setReferenceLoading(true);
    setConfigurationError('');
    setRulesError('');
    setHistoricalManagersError('');

    const loadConfiguration = async () => {
      try {
        const response =
          await accountabilityApi.get<Configuration>(
            '/city-configuration',
          );

        if (active) {
          setConfiguration(response.data);
        }
      } catch (err) {
        if (active) {
          setConfigurationError(
            getAccountabilityError(err),
          );
        }
      }
    };

    const loadRules = async () => {
      try {
        const response =
          await accountabilityApi.get<PenaltyRule[]>(
            '/staff-penalty-rules',
          );

        if (!Array.isArray(response.data)) {
          throw new Error(
            'Unexpected penalty rule response.',
          );
        }

        if (active) {
          setRules(response.data);
        }
      } catch (err) {
        if (active) {
          setRulesError(
            getAccountabilityError(err),
          );
        }
      }
    };

    const loadHistoricalManagers = async () => {
      try {
        const response =
          await accountabilityApi.get<HistoricalPenaltyManager[]>(
            '/penalties/managers',
          );

        if (!Array.isArray(response.data)) {
          throw new Error(
            'Unexpected historical manager response.',
          );
        }

        if (!active) return;

        setHistoricalManagers(
          response.data.map((manager) => ({
            value: String(manager.userId),
            label: manager.managerName,
            description: [
              manager.cityKey,
              `User ID: ${manager.userId}`,
              'Recorded penalty manager',
            ].filter(Boolean).join(' · '),
            searchText: [
              manager.managerName,
              manager.cityKey,
              String(manager.userId),
            ].filter(Boolean).join(' '),
          })),
        );
      } catch (err) {
        if (active) {
          setHistoricalManagersError(
            getAccountabilityError(err),
          );
        }
      }
    };

    void Promise.all([
      loadConfiguration(),
      loadRules(),
      loadHistoricalManagers(),
    ]).finally(() => {
      if (active) {
        setReferenceLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [referenceRefresh]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);
      setError('');
      setReport(null);

      try {
        const params: Record<string, string | number> = {
          page,
          limit,
        };

        if (appliedFilters.status) {
          params.status = appliedFilters.status;
        }

        if (appliedFilters.penaltyType) {
          params.penaltyType = appliedFilters.penaltyType;
        }

        if (appliedFilters.managerUserId.trim()) {
          params.managerUserId =
            appliedFilters.managerUserId.trim();
        }

        if (appliedFilters.cityKey.trim()) {
          params.cityKey =
            appliedFilters.cityKey.trim().toUpperCase();
        }

        if (appliedFilters.payrollMonth) {
          params.payrollMonth =
            appliedFilters.payrollMonth;
        }

        if (appliedFilters.failedOnly) {
          params.failedOnly = 'true';
        }

        const response =
          await accountabilityApi.get<Report>(
            '/penalties',
            { params },
          );

        if (!active) return;

        if (
          response.data.totalPages > 0 &&
          page > response.data.totalPages
        ) {
          setPage(response.data.totalPages);
          return;
        }

        setReport(response.data);


      } catch (err) {
        if (active) {
          setError(getAccountabilityError(err));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [appliedFilters, page, limit, refreshKey]);

  const applyFilters = () => {
    setSuccess('');
    setPage(1);
    setExpandedIds([]);

    setAppliedFilters({
      ...filters,
      status: filters.failedOnly
        ? 'PENDING_LINKAGE'
        : filters.status,
    });
  };

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
    setAppliedFilters({ ...EMPTY_FILTERS });
    setPage(1);
    setExpandedIds([]);
    setSuccess('');
  };

  const toggleDetails = (id: number) => {
    setExpandedIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  };

  const openAction = (
    penalty: Penalty,
    nextAction: ActionType,
  ) => {
    setSelectedPenalty(penalty);
    setAction(nextAction);
    setReason('');
    setAmount(String(penalty.effectiveAmount));
    setRefreshStaffMapping(false);
    setStaffPenaltyRuleId('');
    setActionError('');
    setSuccess('');
    setActionWarning('');
  };

  const closeAction = () => {
    if (submitting) return;

    setSelectedPenalty(null);
    setAction(null);
    setActionError('');
  };

  const submitAction = async () => {
    if (!selectedPenalty || !action || submitting) {
      return;
    }

    setActionError('');

    if (action !== 'RETRY' && !reason.trim()) {
      setActionError('A reason is required.');
      return;
    }

    if (reason.trim().length > 5000) {
      setActionError(
        'Reason cannot exceed 5000 characters.',
      );
      return;
    }

    const body: Record<string, unknown> = {
      reason: reason.trim(),
    };

    if (action === 'ADJUST') {
      const adjustedAmount = Number(amount);

      if (
        !amount.trim() ||
        !Number.isFinite(adjustedAmount) ||
        adjustedAmount <= 0 ||
        adjustedAmount > 9999999999.99 ||
        Number(adjustedAmount.toFixed(2)) <= 0
      ) {
        setActionError(
          'Enter a valid positive amount. Use Waive to remove the penalty.',
        );
        return;
      }

      if (
        Number(adjustedAmount.toFixed(2)) ===
        Number(selectedPenalty.effectiveAmount)
      ) {
        setActionError('Adjusted amount is unchanged.');
        return;
      }

      body.action = 'ADJUST';
      body.amount = adjustedAmount.toFixed(2);
    }

    if (action === 'WAIVE') {
      body.action = 'WAIVE';
    }

    if (action === 'RECOVER') {
      if (
        !refreshStaffMapping &&
        !staffPenaltyRuleId.trim()
      ) {
        setActionError(
          'Select Staff mapping refresh or choose a corrected penalty rule.',
        );
        return;
      }

      body.refreshStaffMapping = refreshStaffMapping;

      if (staffPenaltyRuleId.trim()) {
        const ruleId = Number(staffPenaltyRuleId);

        if (
          !Number.isSafeInteger(ruleId) ||
          ruleId <= 0 ||
          ruleId > 2147483647
        ) {
          setActionError(
            'Select a valid Staff penalty rule.',
          );
          return;
        }

        body.staffPenaltyRuleId = ruleId;
      }
    }

    setSubmitting(true);

    try {
      const base = `/penalties/${selectedPenalty.id}`;

      if (action === 'ADJUST' || action === 'WAIVE') {
        await accountabilityApi.patch(
          `${base}/modify`,
          body,
        );

        setSuccess(
          action === 'ADJUST'
            ? 'Penalty amount adjusted successfully.'
            : 'Penalty waived successfully.',
        );
      }

      if (action === 'RECOVER') {
        await accountabilityApi.patch(
          `${base}/recover-configuration`,
          body,
        );

        setSuccess(
          'Configuration recovered. Retry financial linkage to complete processing.',
        );
      }

      if (action === 'RETRY') {
        const response =
          await accountabilityApi.post<{
            linked?: boolean;
            reason?: string;
            error?: string;
          }>(`${base}/retry-linkage`);

        if (response.data?.linked === true) {
          setSuccess(
            'Penalty linked to Staff successfully.',
          );
        } else {
          setActionWarning(
            response.data?.error ||
              response.data?.reason ||
              'Linkage was not confirmed. Check the refreshed penalty status.',
          );
        }
      }

      setSelectedPenalty(null);
      setAction(null);
      setRefreshKey((previous) => previous + 1);
    } catch (err) {
      setActionError(getAccountabilityError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const managerMap = new Map(
    historicalManagers.map((item) => [
      item.value,
      item,
    ]),
  );

  for (const manager of configuration?.managers || []) {
    const value = String(manager.userId);

    managerMap.set(value, {
      value,
      label: manager.managerName,
      description: [
        manager.servingCity || manager.cityKey,
        `User ID: ${value}`,
      ].filter(Boolean).join(' · '),
      searchText: [
        manager.managerName,
        manager.mobileNumber,
        manager.servingCity,
        manager.cityKey,
        String(manager.staffId ?? ''),
      ].filter(Boolean).join(' '),
    });
  }

  const managerOptions =
    Array.from(managerMap.values()).sort(
      (a, b) => a.label.localeCompare(b.label),
    );

  const ruleOptions: SearchableOption[] =
    rules.map((rule) => ({
      value: String(rule.id),
      label: rule.ruleName,
      description: [
        rule.department,
        rule.branchName,
        rule.requiresApproval
          ? 'Approval required'
          : 'No approval required',
        rule.includeInPayroll
          ? 'Included in payroll'
          : 'Not included in payroll',
      ].filter(Boolean).join(' · '),
      searchText: [
        rule.ruleName,
        rule.description,
        rule.penaltyType,
        rule.calculationType,
        ...(rule.applicableRoles || []),
        rule.department,
        rule.branchName,
      ].filter(Boolean).join(' '),
    })).sort(
      (a, b) => a.label.localeCompare(b.label),
    );

  const getRuleName = (
    id: number | null,
  ) => {
    if (!id) return 'Not configured';

    const rule = rules.find(
      (item) => item.id === id,
    );

    return rule
      ? `${rule.ruleName} (#${id})`
      : `Rule unavailable (#${id})`;
  };

  const summary = report?.summary;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Meeting Manager Penalties
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Monitor accountability incidents, penalty
              amounts, Staff penalty linkage and payroll
              processing.
            </p>
          </div>

          <button
            type="button"
            className={secondaryButton}
            disabled={loading || submitting}
            onClick={() => {
              setSuccess('');
              setActionWarning('');
              setReferenceRefresh(
                (previous) => previous + 1,
              );
              setRefreshKey((previous) => previous + 1);
            }}
          >
            Refresh
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
          Pending unlinked penalties can be managed here.
          Once linked, financial adjustments and approvals
          must be handled through the existing Staff
          Penalty module.
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <SummaryCard
            title="Total Penalties"
            count={summary.totalPenalties}
            amount={summary.totalOriginalAmount}
            amountLabel="Original amount"
            className="border-slate-200 bg-white text-slate-800"
          />

          <SummaryCard
            title="Pending Linkage"
            count={summary.pendingLinkageCount}
            amount={summary.pendingLinkageAmount}
            amountLabel="Effective amount"
            className="border-amber-200 bg-amber-50 text-amber-800"
          />

          <SummaryCard
            title="Linked"
            count={summary.linkedCount}
            amount={summary.linkedAmount}
            amountLabel="Meeting penalty amount"
            className="border-green-200 bg-green-50 text-green-800"
          />

          <SummaryCard
            title="Waived"
            count={summary.waivedCount}
            amount={summary.waivedOriginalAmount}
            amountLabel="Original amount"
            className="border-blue-200 bg-blue-50 text-blue-800"
          />

          <SummaryCard
            title="Cancelled"
            count={summary.cancelledCount}
            amount={summary.cancelledOriginalAmount}
            amountLabel="Original amount"
            className="border-slate-200 bg-slate-100 text-slate-700"
          />
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="font-semibold text-slate-900">
          Filters
        </h3>

        <p className="mt-1 text-xs text-slate-500">
          Summary cards reflect the applied filters.
        </p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1">
            <span className="text-sm font-medium text-slate-700">
              Penalty Status
            </span>

            <select
              className={inputClass}
              value={filters.status}
              disabled={filters.failedOnly}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  status: event.target.value,
                }))
              }
            >
              <option value="">All Statuses</option>

              {Object.entries(STATUS_LABELS).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-sm font-medium text-slate-700">
              Penalty Type
            </span>

            <select
              className={inputClass}
              value={filters.penaltyType}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  penaltyType: event.target.value,
                }))
              }
            >
              <option value="">All Types</option>

              {Object.entries(PENALTY_TYPES).map(
                ([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </label>

          <div className="space-y-1">
            <p className="text-sm font-medium text-slate-700">
              Meeting Manager
            </p>

            <SearchableSelect
              options={managerOptions}
              value={filters.managerUserId}
              onChange={(value) =>
                setFilters((previous) => ({
                  ...previous,
                  managerUserId: value,
                }))
              }
              placeholder="All Meeting Managers"
              searchPlaceholder="Search name, city or mobile..."
              emptyLabel="No matching Meeting Managers."
              ariaLabel="Filter by Meeting Manager"
              loading={referenceLoading}
              disabled={submitting}
            />

            {configurationError && (
              <p className="text-xs text-amber-700">
                Manager directory unavailable.
                Loaded penalty records remain searchable.
              </p>
            )}
          </div>

          <label className="space-y-1">
            <span className="text-sm font-medium text-slate-700">
              City
            </span>

            <input
              className={inputClass}
              list="penalty-city-options"
              placeholder="All Cities"
              value={filters.cityKey}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  cityKey: event.target.value,
                }))
              }
            />

            <datalist id="penalty-city-options">
              {(configuration?.cities || []).map(
                (city) => (
                  <option
                    key={city.cityKey}
                    value={city.cityKey}
                  />
                ),
              )}
            </datalist>
          </label>

          <label className="space-y-1">
            <span className="text-sm font-medium text-slate-700">
              Payroll Month
            </span>

            <input
              className={inputClass}
              type="month"
              value={filters.payrollMonth}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  payrollMonth: event.target.value,
                }))
              }
            />
          </label>

          <label className="flex items-center gap-3 self-end rounded-xl border border-red-200 bg-red-50 p-3">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={filters.failedOnly}
              onChange={(event) =>
                setFilters((previous) => ({
                  ...previous,
                  failedOnly: event.target.checked,
                  status: event.target.checked
                    ? 'PENDING_LINKAGE'
                    : '',
                }))
              }
            />

            <span className="text-sm font-medium text-red-800">
              Failed Linkage Only
            </span>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryButton}
            disabled={loading || submitting}
            onClick={applyFilters}
          >
            Apply Filters
          </button>

          <button
            type="button"
            className={secondaryButton}
            disabled={loading || submitting}
            onClick={clearFilters}
          >
            Clear Filters
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </div>
      )}

      {historicalManagersError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <p className="font-semibold">
            Historical manager lookup unavailable
          </p>

          <p className="mt-1">
            {historicalManagersError}
          </p>

          <p className="mt-1 text-xs">
            Manager search may be incomplete until the
            lookup succeeds. Penalty records remain
            available independently.
          </p>

          <button
            type="button"
            className={`${secondaryButton} mt-3`}
            disabled={referenceLoading}
            onClick={() =>
              setReferenceRefresh(
                (previous) => previous + 1,
              )
            }
          >
            Retry Manager Lookup
          </button>
        </div>
      )}

      {actionWarning && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          <div>
            <p className="font-semibold">
              Financial linkage not completed
            </p>
            <p className="mt-1">
              {actionWarning}
            </p>
          </div>

          <button
            type="button"
            className="font-semibold"
            onClick={() => setActionWarning('')}
          >
            Dismiss
          </button>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800"
        >
          {success}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-semibold text-slate-900">
              Penalty Records
            </h3>

            <p className="mt-1 text-sm text-slate-500">
              {report?.total ?? 0} matching records
            </p>
          </div>

          <select
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            value={limit}
            disabled={loading || submitting}
            onChange={(event) => {
              setLimit(Number(event.target.value));
              setPage(1);
            }}
          >
            {[10, 25, 50, 100].map((value) => (
              <option key={value} value={value}>
                {value} per page
              </option>
            ))}
          </select>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Loading penalty records...
          </div>
        ) : !report ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Penalty records are unavailable.
          </div>
        ) : report.data.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            No penalties found for the selected filters.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {report.data.map((penalty) => {
              const expanded =
                expandedIds.includes(penalty.id);

              const canModify =
                penalty.status === 'PENDING_LINKAGE' &&
                !penalty.staffPenaltyId;

              const payrollEnabled =
                penalty.evidenceSnapshot
                  ?.payrollIntegrationEnabled === true;

              const canRecover =
                canModify && payrollEnabled;

              return (
                <div
                  key={penalty.id}
                  className="rounded-2xl border border-slate-200 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="font-bold text-slate-900">
                          {penalty.managerName}
                        </h4>

                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            STATUS_CLASSES[penalty.status] ||
                            'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {STATUS_LABELS[penalty.status] ||
                            penalty.status}
                        </span>

                        {canModify &&
                          penalty.linkageError && (
                            <span className="rounded-full bg-red-100 px-2.5 py-1 text-xs font-semibold text-red-800">
                              Linkage Failed
                            </span>
                          )}
                      </div>

                      <p className="mt-1 text-sm text-slate-500">
                        Penalty #{penalty.id} ·{' '}
                        {PENALTY_TYPES[penalty.penaltyType] ||
                          penalty.penaltyType}
                      </p>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-slate-500">
                        Effective Amount
                      </p>

                      <p className="text-xl font-bold text-slate-900">
                        {formatMoney(
                          penalty.effectiveAmount,
                        )}
                      </p>

                      <p className="text-xs text-slate-500">
                        Original:{' '}
                        {formatMoney(
                          penalty.originalAmount,
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                    <Field
                      label="Meeting ID"
                      value={penalty.meetingId}
                    />

                    <Field
                      label="City"
                      value={penalty.cityKey}
                    />

                    <Field
                      label="Incident Date & Time"
                      value={formatDateTime(
                        penalty.incidentAt,
                      )}
                    />

                    <Field
                      label="Payroll Month"
                      value={formatPayrollMonth(
                        penalty.payrollMonth,
                      )}
                    />

                    <Field
                      label="Manager User ID"
                      value={penalty.managerUserId}
                    />

                    <Field
                      label="Manager Staff ID"
                      value={penalty.managerStaffId}
                    />

                    <Field
                      label="Staff Penalty Rule"
                      value={getRuleName(
                        penalty.staffPenaltyRuleId,
                      )}
                    />

                    <Field
                      label="Linked Staff Penalty ID"
                      value={penalty.staffPenaltyId}
                    />
                  </div>

                  <div className="mt-4 rounded-xl bg-slate-50 p-3">
                    <Field
                      label="Incident Reason"
                      value={penalty.reason}
                    />
                  </div>

                  {canModify && !payrollEnabled && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                      Payroll integration was not enabled
                      in the original incident snapshot.
                      Financial linkage is unavailable.
                    </div>
                  )}

                  {penalty.linkageError && (
                    <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3">
                      <p className="text-xs font-semibold text-red-800">
                        Linkage Error
                      </p>

                      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-red-700">
                        {penalty.linkageError}
                      </p>
                    </div>
                  )}

                  {penalty.staffPenalty && (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <h5 className="font-semibold text-slate-900">
                        Staff Penalty & Payroll
                      </h5>

                      <div className="mt-3 grid gap-2 sm:grid-cols-3">
                        <div className="rounded-xl border border-green-200 bg-white p-3">
                          <p className="text-xs font-medium text-slate-500">
                            Financial Linkage
                          </p>
                          <p className="mt-1 text-sm font-semibold text-green-700">
                            Staff Penalty Linked
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                          <p className="text-xs font-medium text-slate-500">
                            Staff Penalty Status
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {getStaffStatusLabel(
                              penalty.staffPenalty.status,
                            )}
                          </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-3">
                          <p className="text-xs font-medium text-slate-500">
                            Payroll Processing
                          </p>
                          <p className="mt-1 text-sm font-semibold text-slate-900">
                            {getPayrollStatus(
                              penalty.staffPenalty,
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-4 lg:grid-cols-4">
                        <Field
                          label="Staff Penalty Status"
                          value={getStaffStatusLabel(
                            penalty.staffPenalty.status,
                          )}
                        />

                        <Field
                          label="Proposed Amount"
                          value={formatMoney(
                            penalty.staffPenalty
                              .proposedAmount,
                          )}
                        />

                        <Field
                          label="Approved Amount"
                          value={formatMoney(
                            penalty.staffPenalty
                              .approvedAmount,
                          )}
                        />

                        <Field
                          label="Requires Approval"
                          value={
                            penalty.staffPenalty
                              .requiresApproval
                              ? 'Yes'
                              : 'No'
                          }
                        />

                        <Field
                          label="Include in Payroll"
                          value={
                            penalty.staffPenalty
                              .includeInPayroll
                              ? 'Yes'
                              : 'No'
                          }
                        />

                        <Field
                          label="Payroll ID"
                          value={
                            penalty.staffPenalty.payrollId
                          }
                        />

                        <Field
                          label="Payroll Application Date"
                          value={formatDateTime(
                            penalty.staffPenalty
                              .appliedToPayrollAt,
                          )}
                        />

                        <Field
                          label="Hidden Staff Penalty"
                          value={
                            penalty.staffPenalty.isHidden
                              ? 'Yes'
                              : 'No'
                          }
                        />
                      </div>

                      <p className="mt-3 text-xs text-slate-600">
                        Linked does not necessarily mean
                        approved or deducted from salary.
                        Refer to the Staff penalty status
                        and payroll application details.
                      </p>
                    </div>
                  )}

                  {penalty.staffPenaltyId &&
                    !penalty.staffPenalty && (
                      <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        A Staff penalty ID exists, but its
                        linked record was not returned.
                        Verify it in the Staff Penalty
                        module.
                      </div>
                    )}

                  {expanded && (
                    <div className="mt-4 space-y-4 border-t border-slate-200 pt-4">
                      <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                        <Field
                          label="Meeting Group ID"
                          value={penalty.meetingGroupId}
                        />

                        <Field
                          label="Assignment Attempt ID"
                          value={penalty.attemptId}
                        />

                        <Field
                          label="Assignment Cycle ID"
                          value={penalty.assignmentCycleId}
                        />

                        <Field
                          label="Incident Date"
                          value={penalty.incidentDate}
                        />

                        <Field
                          label="Created At"
                          value={formatDateTime(
                            penalty.createdAt,
                          )}
                        />

                        <Field
                          label="Linked At"
                          value={formatDateTime(
                            penalty.linkedAt,
                          )}
                        />
                      </div>

                      {penalty.adjustedAt && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                          <h5 className="mb-3 font-semibold text-blue-900">
                            Adjustment Details
                          </h5>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                              label="Adjusted By"
                              value={penalty.adjustedByName}
                            />

                            <Field
                              label="Adjusted At"
                              value={formatDateTime(
                                penalty.adjustedAt,
                              )}
                            />

                            <Field
                              label="Adjustment Reason"
                              value={penalty.adjustmentReason}
                            />
                          </div>
                        </div>
                      )}

                      {penalty.waivedAt && (
                        <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
                          <h5 className="mb-3 font-semibold text-blue-900">
                            Waiver Details
                          </h5>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                              label="Waived By"
                              value={penalty.waivedByName}
                            />

                            <Field
                              label="Waived At"
                              value={formatDateTime(
                                penalty.waivedAt,
                              )}
                            />

                            <Field
                              label="Waiver Reason"
                              value={penalty.waiverReason}
                            />
                          </div>
                        </div>
                      )}

                      {penalty.cancelledAt && (
                        <div className="rounded-xl bg-slate-100 p-3">
                          <h5 className="mb-3 font-semibold text-slate-900">
                            Cancellation Details
                          </h5>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                              label="Cancelled By"
                              value={penalty.cancelledByName}
                            />

                            <Field
                              label="Cancelled At"
                              value={formatDateTime(
                                penalty.cancelledAt,
                              )}
                            />

                            <Field
                              label="Cancellation Reason"
                              value={
                                penalty.cancellationReason
                              }
                            />
                          </div>
                        </div>
                      )}

                      {penalty.staffPenalty && (
                        <div className="rounded-xl bg-slate-50 p-3">
                          <h5 className="mb-3 font-semibold text-slate-900">
                            Staff Penalty Review
                          </h5>

                          <div className="grid gap-3 sm:grid-cols-2">
                            <Field
                              label="Reviewed By"
                              value={
                                penalty.staffPenalty
                                  .reviewedByName
                              }
                            />

                            <Field
                              label="Reviewed At"
                              value={formatDateTime(
                                penalty.staffPenalty
                                  .reviewedAt,
                              )}
                            />

                            <Field
                              label="Review Remarks"
                              value={
                                penalty.staffPenalty
                                  .reviewRemarks
                              }
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <h5 className="mb-2 text-sm font-semibold text-slate-800">
                          Original Incident Evidence
                        </h5>

                        <IncidentEvidence
                          penalty={penalty}
                          getRuleName={getRuleName}
                        />
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={secondaryButton}
                      onClick={() =>
                        toggleDetails(penalty.id)
                      }
                    >
                      {expanded
                        ? 'Hide Details'
                        : 'View Details'}
                    </button>

                    {canModify && (
                      <>
                        <button
                          type="button"
                          className={secondaryButton}
                          disabled={submitting}
                          onClick={() =>
                            openAction(penalty, 'ADJUST')
                          }
                        >
                          Adjust Amount
                        </button>

                        <button
                          type="button"
                          className={dangerButton}
                          disabled={submitting}
                          onClick={() =>
                            openAction(penalty, 'WAIVE')
                          }
                        >
                          Waive
                        </button>
                      </>
                    )}

                    {canRecover && (
                      <>
                        <button
                          type="button"
                          className={secondaryButton}
                          disabled={submitting}
                          onClick={() =>
                            openAction(penalty, 'RECOVER')
                          }
                        >
                          Recover Configuration
                        </button>

                        <button
                          type="button"
                          className={primaryButton}
                          disabled={submitting}
                          onClick={() =>
                            openAction(penalty, 'RETRY')
                          }
                        >
                          Retry Linkage
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {report && report.totalPages > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <p className="text-sm text-slate-500">
              Page {report.page} of {report.totalPages}
            </p>

            <div className="flex gap-2">
              <button
                type="button"
                className={secondaryButton}
                disabled={loading || submitting || page <= 1}
                onClick={() =>
                  setPage((previous) =>
                    Math.max(1, previous - 1),
                  )
                }
              >
                Previous
              </button>

              <button
                type="button"
                className={secondaryButton}
                disabled={
                  loading ||
                  submitting ||
                  page >= report.totalPages
                }
                onClick={() =>
                  setPage((previous) => previous + 1)
                }
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {selectedPenalty && action && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="penalty-action-title"
            className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl"
          >
            <h3
              id="penalty-action-title"
              className="text-lg font-bold text-slate-900"
            >
              {ACTION_LABELS[action]}
            </h3>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3">
              <Field
                label="Penalty ID"
                value={selectedPenalty.id}
              />

              <Field
                label="Meeting Manager"
                value={selectedPenalty.managerName}
              />

              <Field
                label="Original Amount"
                value={formatMoney(
                  selectedPenalty.originalAmount,
                )}
              />

              <Field
                label="Current Effective Amount"
                value={formatMoney(
                  selectedPenalty.effectiveAmount,
                )}
              />

              <Field
                label="Payroll Month"
                value={selectedPenalty.payrollMonth}
              />
            </div>

            {action === 'ADJUST' && (
              <label className="mt-4 block space-y-1">
                <span className="text-sm font-medium text-slate-700">
                  New Penalty Amount (₹)
                </span>

                <input
                  type="number"
                  min="0.01"
                  max="9999999999.99"
                  step="0.01"
                  className={inputClass}
                  value={amount}
                  disabled={submitting}
                  onChange={(event) =>
                    setAmount(event.target.value)
                  }
                />

                <p className="text-xs text-slate-500">
                  Original incident amount will remain
                  preserved.
                </p>
              </label>
            )}

            {action === 'WAIVE' && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                This will set the effective penalty amount
                to ₹0 and mark the incident as waived.
                The original incident and audit records
                will remain preserved.
              </div>
            )}

            {action === 'RECOVER' && (
              <div className="mt-4 space-y-4">
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  Configuration recovery corrects the
                  existing manager's Staff mapping or
                  penalty rule. It does not transfer the
                  penalty to another manager or create
                  a Staff penalty automatically.
                </div>

                <label className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                  <input
                    type="checkbox"
                    className="mt-1 h-4 w-4"
                    checked={refreshStaffMapping}
                    disabled={submitting}
                    onChange={(event) =>
                      setRefreshStaffMapping(
                        event.target.checked,
                      )
                    }
                  />

                  <div>
                    <p className="text-sm font-medium text-slate-800">
                      Refresh Staff Mapping
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      Use the active Staff record linked
                      to the original Meeting Manager.
                      Current Staff ID:{' '}
                      {selectedPenalty.managerStaffId ??
                        'Not mapped'}
                    </p>
                  </div>
                </label>

                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-700">
                    Corrected Staff Penalty Rule
                  </p>

                  <SearchableSelect
                    options={ruleOptions}
                    value={staffPenaltyRuleId}
                    onChange={setStaffPenaltyRuleId}
                    placeholder="Retain current penalty rule"
                    searchPlaceholder="Search penalty rule name..."
                    emptyLabel="No matching penalty rules."
                    ariaLabel="Select corrected Staff penalty rule"
                    loading={referenceLoading}
                    disabled={submitting || !!rulesError}
                  />

                  <div className="rounded-lg bg-slate-50 p-3">
                    <p className="text-xs text-slate-500">
                      Current Staff Penalty Rule
                    </p>

                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      {getRuleName(
                        selectedPenalty.staffPenaltyRuleId,
                      )}
                    </p>
                  </div>

                  {rulesError && (
                    <p className="text-xs text-red-700">
                      Unable to load penalty rules:
                      {' '}{rulesError}
                    </p>
                  )}

                  <p className="text-xs text-slate-500">
                    Rule compatibility will be validated
                    against the original manager's Staff
                    record before recovery is saved.
                  </p>
                </div>
              </div>
            )}

            {action === 'RETRY' && (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                Confirm retry of financial linkage for
                this penalty. Successful processing may
                create a Staff penalty subject to the
                configured approval and payroll rules.
              </div>
            )}

            {action !== 'RETRY' && (
              <label className="mt-4 block space-y-1">
                <span className="text-sm font-medium text-slate-700">
                  Reason *
                </span>

                <textarea
                  className={inputClass}
                  rows={4}
                  maxLength={5000}
                  value={reason}
                  disabled={submitting}
                  placeholder="Enter the reason for this action"
                  onChange={(event) =>
                    setReason(event.target.value)
                  }
                />

                <p className="text-right text-xs text-slate-500">
                  {reason.length}/5000
                </p>
              </label>
            )}

            {actionError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              >
                {actionError}
              </div>
            )}

            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                className={secondaryButton}
                disabled={submitting}
                onClick={closeAction}
              >
                Cancel
              </button>

              <button
                type="button"
                className={
                  action === 'WAIVE'
                    ? dangerButton
                    : primaryButton
                }
                disabled={submitting}
                onClick={() => void submitAction()}
              >
                {submitting
                  ? 'Processing...'
                  : `Confirm ${ACTION_LABELS[action]}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
