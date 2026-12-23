'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import { Capacitor } from '@capacitor/core';
import {
  Directory,
  Encoding,
  Filesystem,
} from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

function getRolesFromToken(): string[] {
  try {
    const token = localStorage.getItem('token');

    if (!token) return [];

    const payloadPart = token.split('.')[1];

    if (!payloadPart) return [];

    const normalizedPayload = payloadPart
      .replace(/-/g, '+')
      .replace(/_/g, '/');

    const decodedPayload = JSON.parse(
      decodeURIComponent(
        window
          .atob(normalizedPayload)
          .split('')
          .map(
            (character) =>
              `%${character
                .charCodeAt(0)
                .toString(16)
                .padStart(2, '0')}`,
          )
          .join(''),
      ),
    );

    if (Array.isArray(decodedPayload?.roles)) {
      return decodedPayload.roles;
    }

    if (decodedPayload?.role) {
      return [decodedPayload.role];
    }

    return [];
  } catch (error) {
    console.error(
      'Failed to read roles from token:',
      error,
    );

    return [];
  }
}

const LOAN_ACTIVITY_OPTIONS = [
  'DOCUMENT_PENDING',
  'DOCUMENT_COMPLETED',
  'REGISTRATION_COMPLETED',
  'IN_PRINCIPAL_GENERATED',
  'QUOTATION_SUBMITTED',
  'BANK_VISITED',
  'LOAN_DISBURSED',
  'FILE_REJECTED',
  'LOAN_REAPPLY',
];

const SUBSIDY_ACTIVITY_OPTIONS = [
  'DOCUMENT_PENDING',
  'PLANT_IMAGES_RECEIVED',
  'DCR_CERTIFICATE_READY',
  'SUBMISSION_DONE',
  'SUBSIDY_REQUESTED',
  'SUBSIDY_DISBURSED',
  'REJECTED',
];

const ELECTRICITY_ACTIVITY_OPTIONS = [
  'DOCUMENT_PENDING',
  'FILE_SUBMITTED',
  'SITE_VISIT_DONE',
  'DEMAND_DEPOSITED',
  'METER_TESTING_DONE',
  'NET_METER_INSTALLED',
  'CONNECTION_ACTIVE',
  'REJECTED',
];

const EXECUTION_ACTIVITY_OPTIONS = [
  'STRUCTURE_WORK',
  'STRUCTURE_INSPECTION',
  'PILLAR_WORK',
  'PILLAR_INSPECTION',
  'PANEL_INSTALLED',
  'INVERTER_INSTALLED',
  'WIRING',
  'EARTHING_PACKING',
  'GENERATION_STARTED',
  'GENERATION_INSPECTION',
  'INVOICE_FILE_GIVEN',
  'NON_DCR_PENDING',
];

type Project = {
  id: number;
  customerName?: string;
  customerPhone?: string;
  city?: string;
  zone?: string;
    gpsLatitude?: number | string | null;
  gpsLongitude?: number | string | null;
  gpsAddress?: string;
  branchName?: string;
  projectOwnerName?: string;
projectOwnerRole?: string;
  projectType?: string;
  subsidyCategory?: string;
  projectCost?: number;
  netAmount?: number;
  status?: string;
  projectWorkState?: string;
projectWorkStateReason?: string;
projectWorkStateUpdatedAt?: string;
projectWorkStateUpdatedByName?: string;
  marketingHeadApprovalStatus?: string;
  ownerApprovalStatus?: string;
    executionSummary?: {
    totalActivities?: number;
    completedActivities?: number;
    pendingActivities?: number;
    runningActivities?: number;
    percentage?: number;
    runningActivity?: string;
    latestCompletedActivity?: string;
    nextPendingActivity?: string;
    isLegacyProject?: boolean;
projectSource?: string;
legacyYear?: number;
  };

  departmentStatusSummary?: {
  loanStatus?: string;
  subsidyStatus?: string;
  electricityStatus?: string;
  executionStatus?: string;
};

  loanPaymentSummary?: {
    marginMoney: {
      targetAmount: number;
      receivedAmount: number;
      percentage: number | null;
    };
    loanAmount: {
      targetAmount: number;
      receivedAmount: number;
      percentage: number | null;
    };
    allocatedAmount: number;
    unclassifiedAmount: number;
    reconciliationRequired: boolean;
  } | null;

  paymentSummary?: {
  totalAmount?: number;
  receivedAmount?: number;
  percentage?: number;
};

paymentThresholdReached?: {
  percentage?: number;
  reachedAt?: string | null;
  thresholdAmount?: number;
} | null;

createdAt?: string;
};



type ProjectOwner = {
  projectOwnerId: number;
  projectOwnerName?: string;
  projectOwnerRole?: string;
};

type ProjectOwnerMonthlySummaryRow = {
  projectOwnerId: number | null;
  projectOwnerName: string;
  totalCreated: number;
  reached20Percent: number;
};

type ProjectOwnerMonthlySummary = {
  fromDate: string;
  toDate: string;
  owners: ProjectOwnerMonthlySummaryRow[];
  totals: {
    totalCreated: number;
    reached20Percent: number;
  };
};

type ProjectProfitabilitySummary = {
  filters?: {
    fromDate?: string | null;
    toDate?: string | null;
    paymentQualificationPercentage?: number;
  };

  qualifiedProjectCount: number;

  materialLagat: number;
  contractorLagat: number;
  otherExpenditure: number;

  totalLagat: number;
  totalRevenueReceived: number;
  netProfit: number;
};

function formatLabel(value?: string) {
  return String(value || '-')
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function money(value?: number) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function money2(
  value?: number | string | null,
) {
  return `₹${Number(value || 0).toLocaleString(
    'en-IN',
    {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    },
  )}`;
}

function escapeCsvValue(value: any) {
  const text =
    value === null ||
    value === undefined
      ? ''
      : String(value);

  return `"${text.replaceAll('"', '""')}"`;
}

export default function ProjectPage() {
  const [currentUserRoles, setCurrentUserRoles] =
  useState<string[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [
  ownerMonthlySummary,
  setOwnerMonthlySummary,
] = useState<ProjectOwnerMonthlySummary | null>(null);

const [
  ownerMonthlySummaryLoading,
  setOwnerMonthlySummaryLoading,
] = useState(false);

const [
  ownerMonthlySummaryError,
  setOwnerMonthlySummaryError,
] = useState('');
const [
  showOwnerMonthlySummary,
  setShowOwnerMonthlySummary,
] = useState(false);
  const [loading, setLoading] = useState(true);
  const [exportLoading, setExportLoading] =
  useState(false);
  const [page, setPage] = useState(1);
const [totalPages, setTotalPages] = useState(1);
const [totalProjects, setTotalProjects] = useState(0);

const [search, setSearch] = useState('');
const [statusFilter, setStatusFilter] = useState('');

const [completedOnly, setCompletedOnly] =
  useState(false);

const [projectTypeFilter, setProjectTypeFilter] =
  useState('');

const [loanStatusFilter, setLoanStatusFilter] = useState('');
const [projectWorkStateFilter, setProjectWorkStateFilter] = useState('');
const [subsidyCategoryFilter, setSubsidyCategoryFilter] =
  useState('');
const [branchFilter, setBranchFilter] = useState('');
const [ownerFilter, setOwnerFilter] = useState('');
const [fromDate, setFromDate] = useState('');
const [toDate, setToDate] = useState('');

const [monthFilter, setMonthFilter] =
  useState('');

const [
  minPaymentPercentage,
  setMinPaymentPercentage,
] = useState('');

const [
  maxPaymentPercentage,
  setMaxPaymentPercentage,
] = useState('');

const [legacyFilter, setLegacyFilter] = useState('');
const [legacyYear, setLegacyYear] = useState('');
const [filtersLoaded, setFiltersLoaded] = useState(false);
const [projectOwners, setProjectOwners] = useState<ProjectOwner[]>([]);
const [hiddenProjects, setHiddenProjects] = useState<Project[]>([]);
const [showHiddenProjects, setShowHiddenProjects] = useState(false);

const [hiddenProjectSearch, setHiddenProjectSearch] =
  useState('');

const [hiddenProjectPage, setHiddenProjectPage] =
  useState(1);

const [hiddenProjectTotalPages, setHiddenProjectTotalPages] =
  useState(1);

const [hiddenProjectTotal, setHiddenProjectTotal] =
  useState(0);
const [showAdvancedActivityFilters, setShowAdvancedActivityFilters] =
  useState(false);

const [loanActivityFilter, setLoanActivityFilter] =
  useState('');

const [subsidyActivityFilter, setSubsidyActivityFilter] =
  useState('');

const [electricityActivityFilter, setElectricityActivityFilter] =
  useState('');

const [executionActivityFilter, setExecutionActivityFilter] =
  useState('');

const [executionStatusFilter, setExecutionStatusFilter] =
  useState('');

const [executionScheduledFrom, setExecutionScheduledFrom] =
  useState('');

const [executionScheduledTo, setExecutionScheduledTo] =
  useState('');

const [activityMatchMode, setActivityMatchMode] =
  useState<'ALL' | 'ANY'>('ALL');

  const [
  profitabilitySummary,
  setProfitabilitySummary,
] = useState<ProjectProfitabilitySummary | null>(
  null,
);

const [
  profitabilityLoading,
  setProfitabilityLoading,
] = useState(false);

const [
  profitabilityMonth,
  setProfitabilityMonth,
] = useState('');

const [
  profitabilityFromDate,
  setProfitabilityFromDate,
] = useState('');

const [
  profitabilityToDate,
  setProfitabilityToDate,
] = useState('');

const [
  profitabilityCategory,
  setProfitabilityCategory,
] = useState<'ALL' | 'COMPLETED' | 'RUNNING'>('ALL');

const [
  profitabilityCompletionCondition,
  setProfitabilityCompletionCondition,
] = useState<'STATUS' | 'PAYMENT' | 'BOTH'>('BOTH');

  useEffect(() => {
  setCurrentUserRoles(
    getRolesFromToken(),
  );
}, []);

useEffect(() => {
  const now = new Date();

  const year = now.getFullYear();
  const monthNumber = now.getMonth() + 1;

  const monthValue =
    `${year}-${String(monthNumber).padStart(
      2,
      '0',
    )}`;

  const firstDay =
    `${monthValue}-01`;

  const lastDate = new Date(
    year,
    monthNumber,
    0,
  ).getDate();

  const lastDay =
    `${monthValue}-${String(lastDate).padStart(
      2,
      '0',
    )}`;

  setProfitabilityMonth(monthValue);
  setProfitabilityFromDate(firstDay);
  setProfitabilityToDate(lastDay);
}, []);

useEffect(() => {
  const saved = localStorage.getItem('projectListFilters');

  if (!saved) {
    setFiltersLoaded(true);
    return;
  }

  try {
    const parsed = JSON.parse(saved);

    setSearch(parsed.search || '');

setStatusFilter(
  parsed.statusFilter || '',
);

setCompletedOnly(
  Boolean(parsed.completedOnly),
);

setProjectTypeFilter(
  parsed.projectTypeFilter || '',
);

setLoanStatusFilter(
  parsed.loanStatusFilter || '',
);
    setProjectWorkStateFilter(parsed.projectWorkStateFilter || '');
    setSubsidyCategoryFilter(
  parsed.subsidyCategoryFilter || '',
);
    setBranchFilter(parsed.branchFilter || '');
    setOwnerFilter(parsed.ownerFilter || '');
    setFromDate(parsed.fromDate || '');
setToDate(parsed.toDate || '');

setMonthFilter(
  parsed.monthFilter || '',
);

setMinPaymentPercentage(
  parsed.minPaymentPercentage || '',
);

setMaxPaymentPercentage(
  parsed.maxPaymentPercentage || '',
);

setLegacyFilter(parsed.legacyFilter || '');
setLegacyYear(parsed.legacyYear || '');
setLoanActivityFilter(
  parsed.loanActivityFilter || '',
);

setSubsidyActivityFilter(
  parsed.subsidyActivityFilter || '',
);

setElectricityActivityFilter(
  parsed.electricityActivityFilter || '',
);

setExecutionActivityFilter(
  parsed.executionActivityFilter || '',
);

setExecutionStatusFilter(
  parsed.executionStatusFilter || '',
);

setExecutionScheduledFrom(
  parsed.executionScheduledFrom || '',
);

setExecutionScheduledTo(
  parsed.executionScheduledTo || '',
);

setActivityMatchMode(
  parsed.activityMatchMode === 'ANY'
    ? 'ANY'
    : 'ALL',
);

setShowAdvancedActivityFilters(
  Boolean(parsed.showAdvancedActivityFilters),
);
    setPage(Number(parsed.page || 1));
  } catch {
    localStorage.removeItem('projectListFilters');
  } finally {
    setFiltersLoaded(true);
  }
}, []);

useEffect(() => {
  localStorage.setItem(
    'projectListFilters',
    JSON.stringify({
      search,
statusFilter,
completedOnly,
projectTypeFilter,
loanStatusFilter,
      branchFilter,
      projectWorkStateFilter,
      subsidyCategoryFilter,
      ownerFilter,
            fromDate,
      toDate,

      monthFilter,

      minPaymentPercentage,
      maxPaymentPercentage,

      legacyFilter,
legacyYear,
loanActivityFilter,
subsidyActivityFilter,
electricityActivityFilter,
executionActivityFilter,
executionStatusFilter,
executionScheduledFrom,
executionScheduledTo,
activityMatchMode,
showAdvancedActivityFilters,
      page,
    }),
  );
}, [
  search,
statusFilter,
completedOnly,
projectTypeFilter,
loanStatusFilter,
  projectWorkStateFilter,
  subsidyCategoryFilter,
  branchFilter,
  ownerFilter,
    fromDate,
  toDate,

  monthFilter,

  minPaymentPercentage,
  maxPaymentPercentage,

  legacyFilter,
legacyYear,
loanActivityFilter,
subsidyActivityFilter,
electricityActivityFilter,
executionActivityFilter,
executionStatusFilter,
executionScheduledFrom,
executionScheduledTo,
activityMatchMode,
showAdvancedActivityFilters,
  page,
]);

const fetchProfitabilitySummary =
  async () => {
    try {
      setProfitabilityLoading(true);

      const token =
        localStorage.getItem('token');

      const res = await axios.get(
        `${API_BASE_URL}/project/profitability/summary`,
        {
          params: {
  fromDate: profitabilityFromDate || undefined,
  toDate: profitabilityToDate || undefined,
  category: profitabilityCategory,
  completionCondition:
    profitabilityCategory === 'COMPLETED'
      ? profitabilityCompletionCondition
      : undefined,
},

          headers: token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {},
        },
      );

      setProfitabilitySummary(
        res.data || null,
      );
    } catch (error: any) {
      console.error(
        'Failed to load project profitability:',
        error,
      );

      setProfitabilitySummary(null);
    } finally {
      setProfitabilityLoading(false);
    }
  };

  const fetchProjects = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');

      const res = await axios.get(`${API_BASE_URL}/project`, {
  params: {
  page,
  limit: 20,
  search,

  status: statusFilter,

  completedOnly:
    completedOnly
      ? 'true'
      : '',

  projectType:
    projectTypeFilter,

  loanStatus:
    loanStatusFilter,
    subsidyCategory:
  subsidyCategoryFilter,
    projectWorkState: projectWorkStateFilter,
    branch: branchFilter,
    owner: ownerFilter,
    fromDate,
toDate,
monthFilter,
minPaymentPercentage,
maxPaymentPercentage,
legacyFilter,
legacyYear,
loanActivity:
  loanActivityFilter,

subsidyActivity:
  subsidyActivityFilter,

electricityActivity:
  electricityActivityFilter,

executionActivity:
  executionActivityFilter,

executionStatus:
  executionStatusFilter,

executionScheduledFrom,
executionScheduledTo,

activityMatchMode,
  },
  headers: token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : {},
});

setProjects(res.data?.data || []);
setTotalProjects(res.data?.total || 0);
setTotalPages(res.data?.totalPages || 1);
    } catch (error) {
      console.error('Failed to load projects:', error);
      alert('Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  const downloadFilteredProjects = async () => {
  try {
    setExportLoading(true);

    const token =
      localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/export/list`,
      {
        params: {
  search,

  status: statusFilter,

  completedOnly:
    completedOnly
      ? 'true'
      : '',

  projectType:
    projectTypeFilter,

  loanStatus:
    loanStatusFilter,
            subsidyCategory:
  subsidyCategoryFilter,
          projectWorkState:
            projectWorkStateFilter,
          branch: branchFilter,
          owner: ownerFilter,
                    fromDate,
          toDate,

          minPaymentPercentage,
          maxPaymentPercentage,

          legacyFilter,
          legacyYear,
          loanActivity:
  loanActivityFilter,

subsidyActivity:
  subsidyActivityFilter,

electricityActivity:
  electricityActivityFilter,

executionActivity:
  executionActivityFilter,

executionStatus:
  executionStatusFilter,

executionScheduledFrom,
executionScheduledTo,

activityMatchMode,
        },
        headers: token
          ? {
              Authorization:
                `Bearer ${token}`,
            }
          : {},
      },
    );

    const rows = Array.isArray(
      res.data?.data,
    )
      ? res.data.data
      : [];

    if (!rows.length) {
      alert(
        'No projects found for the applied filters',
      );
      return;
    }

    const headers = [
      'Project ID',
      'Project Name',
      'Customer Name',
      'Customer Mobile',
      'Customer Email',
      'Electricity K Number',
      'Branch Name',
      'Project Owner',
      'Project Type',
      'Subsidy Category',
      'Project Cost',
      'Amount Received',
      'Pending Payment',
      'Workflow Status',
      'Project Work State',
      'Work State Reason',
      'Created Date',
    ];

    const csvRows: any[][] = rows.map(
  (item: any) => [
        item.projectId,
        item.projectName,
        item.customerName,
        item.customerPhone,
        item.customerEmail,
        item.electricityKNumber,
        item.branchName,
        item.projectOwner,
        item.projectType,
        String(
  item.subsidyCategory || '',
).replaceAll('_', ' '),
        Number(
          item.projectCost || 0,
        ),
        Number(
          item.receivedAmount || 0,
        ),
        Number(
          item.pendingPayment || 0,
        ),
        String(
          item.workflowStatus || '',
        ).replaceAll('_', ' '),
        String(
          item.projectWorkState ||
            '',
        ).replaceAll('_', ' '),
        item.projectWorkStateReason,
        item.createdAt
          ? new Date(
              item.createdAt,
            ).toLocaleDateString(
              'en-IN',
            )
          : '',
      ],
    );

    const filterSummary = [
  [
    'Exported Projects',
    rows.length,
  ],

  [
    'Project Collection',
    completedOnly
      ? 'Completed Projects Only'
      : 'Active / Non-Completed Projects',
  ],

  [
    'Project Type Filter',
    projectTypeFilter || 'All',
  ],

  [
    'Status Filter',
    completedOnly
      ? 'Completed'
      : statusFilter || 'All',
  ],
      [
        'Loan Filter',
        loanStatusFilter || 'All',
      ],
      [
  'Subsidy Category Filter',
  subsidyCategoryFilter || 'All',
],
      [
        'Work State Filter',
        projectWorkStateFilter ||
          'All',
      ],
      [
        'Branch Filter',
        branchFilter || 'All',
      ],
            [
        'Selected Month',
        monthFilter || 'All',
      ],

      [
        'From Date',
        fromDate || 'All',
      ],

      [
        'To Date',
        toDate || 'All',
      ],

      [
        'Minimum Payment Received %',
        minPaymentPercentage || 'All',
      ],

      [
        'Maximum Payment Received %',
        maxPaymentPercentage || 'All',
      ],

      [
        'Activity Match Mode',
        activityMatchMode,
      ],
[
  'Loan Activity Filter',
  loanActivityFilter || 'All',
],
[
  'Subsidy Activity Filter',
  subsidyActivityFilter || 'All',
],
[
  'Electricity Activity Filter',
  electricityActivityFilter || 'All',
],
[
  'Execution Activity Filter',
  executionActivityFilter || 'All',
],
[
  'Execution Status Filter',
  executionStatusFilter || 'All',
],
[
  'Execution Scheduled From',
  executionScheduledFrom || 'All',
],
[
  'Execution Scheduled To',
  executionScheduledTo || 'All',
],
      [],
    ];

    const csvContent = [
      ...filterSummary.map((row) =>
        row
          .map(escapeCsvValue)
          .join(','),
      ),

      headers
        .map(escapeCsvValue)
        .join(','),

      ...csvRows.map((row) =>
        row
          .map(escapeCsvValue)
          .join(','),
      ),
    ].join('\r\n');

    // UTF-8 BOM ensures Excel correctly
    // displays Hindi and Unicode text.
    const csvWithBom =
      `\uFEFF${csvContent}`;

    const today =
      new Date()
        .toISOString()
        .slice(0, 10);

    const fileName =
      `project-list-${today}.csv`;

    if (
      Capacitor.isNativePlatform()
    ) {
      const writeResult =
        await Filesystem.writeFile({
          path: fileName,
          data: csvWithBom,
          directory:
            Directory.Cache,
          encoding: Encoding.UTF8,
          recursive: true,
        });

      await Share.share({
        title:
          'Filtered Project List',
        text:
          `${rows.length} filtered project record${rows.length === 1 ? '' : 's'}`,
        files: [
          writeResult.uri,
        ],
        dialogTitle:
          'Save or share project list',
      });

      return;
    }

    const blob = new Blob(
      [csvWithBom],
      {
        type:
          'text/csv;charset=utf-8;',
      },
    );

    const downloadUrl =
      URL.createObjectURL(blob);

    const anchor =
      document.createElement('a');

    anchor.href = downloadUrl;
    anchor.download = fileName;

    document.body.appendChild(
      anchor,
    );

    anchor.click();
    anchor.remove();

    URL.revokeObjectURL(
      downloadUrl,
    );
  } catch (error: any) {
    console.error(
      'Project export failed:',
      error,
    );

    alert(
      error?.response?.data?.message ||
        error?.message ||
        'Failed to download project list',
    );
  } finally {
    setExportLoading(false);
  }
};

  const fetchProjectOwners = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/owners/list`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setProjectOwners(res.data || []);
  } catch (error) {
    console.error('Failed to load project owners:', error);
  }
};

const fetchOwnerMonthlySummary = async (
  selectedFromDate: string,
  selectedToDate: string,
) => {
  if (!selectedFromDate || !selectedToDate) {
    setOwnerMonthlySummary(null);
    setOwnerMonthlySummaryError('');
    return;
  }

  setOwnerMonthlySummaryLoading(true);
  setOwnerMonthlySummaryError('');

  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/owners/monthly-summary`,
      {
        params: {
          fromDate: selectedFromDate,
          toDate: selectedToDate,
        },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    setOwnerMonthlySummary(res.data);
  } catch (error) {
    console.error(
      'Failed to fetch Project Owner monthly summary:',
      error,
    );

    setOwnerMonthlySummary(null);
    setOwnerMonthlySummaryError(
      'Unable to load Project Owner summary.',
    );
  } finally {
    setOwnerMonthlySummaryLoading(false);
  }
};

useEffect(() => {
  if (!showOwnerMonthlySummary) return;

  if (!fromDate || !toDate) {
    setOwnerMonthlySummary(null);
    setOwnerMonthlySummaryError(
      'Please select a month or date range to view the report.',
    );
    return;
  }

  fetchOwnerMonthlySummary(fromDate, toDate);

// eslint-disable-next-line react-hooks/exhaustive-deps
}, [
  showOwnerMonthlySummary,
  fromDate,
  toDate,
]);

const downloadOwnerMonthlySummaryCSV = () => {
  if (!ownerMonthlySummary) return;

  const escapeCSV = (value: string | number) =>
    `"${String(value).replace(/"/g, '""')}"`;

  
const rows: (string | number)[][] = [
  [
    'Project Owner',
    'Total Projects Created',
    'Projects Reached 20% Payment',
  ],
  ...ownerMonthlySummary.owners.map((owner) => [
    owner.projectOwnerName,
    owner.totalCreated,
    owner.reached20Percent,
  ]),
  [
    'GRAND TOTAL',
    ownerMonthlySummary.totals.totalCreated,
    ownerMonthlySummary.totals.reached20Percent,
  ],
];


  const csv = rows
    .map((row) => row.map(escapeCSV).join(','))
    .join('\r\n');

  const blob = new Blob(['\uFEFF', csv], {
    type: 'text/csv;charset=utf-8;',
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = url;
  link.download =
    `project-owner-summary-${ownerMonthlySummary.fromDate}-to-${ownerMonthlySummary.toDate}.csv`;

  document.body.appendChild(link);
  link.click();
  link.remove();

  URL.revokeObjectURL(url);
};

const hideProject = async (projectId: number) => {
  const reason = window.prompt(
    'Why do you want to hide this project?',
    'Test / duplicate project',
  );

  if (reason === null) return;

  const confirmed = window.confirm(
    'This project will be hidden from project list, reports, payment collection, reminders and purchase orders. Continue?',
  );

  if (!confirmed) return;

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/hide`,
      { reason },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Project hidden successfully');
    fetchProjects();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to hide project',
    );
  }
};

const fetchHiddenProjects = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/hidden/list`,
      {
        params: {
          page: hiddenProjectPage,
          limit: 20,
          search: hiddenProjectSearch,
        },
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setHiddenProjects(res.data.data || []);
    setHiddenProjectTotal(res.data.total || 0);
    setHiddenProjectTotalPages(
      res.data.totalPages || 1,
    );
  } catch (error) {
    console.error(error);
    alert('Failed to load hidden projects');
  }
};

const restoreProject = async (projectId: number) => {
  const confirmed = window.confirm(
    'Restore this hidden project?',
  );

  if (!confirmed) return;

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/restore`,
      {},
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Project restored');

    fetchProjects();
    fetchHiddenProjects();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to restore project',
    );
  }
};

  useEffect(() => {
  if (!filtersLoaded) return;
  fetchProjects();
}, [
  filtersLoaded,
  page,
  search,
  statusFilter,
  completedOnly,
  projectTypeFilter,
  loanStatusFilter,
  subsidyCategoryFilter,
  projectWorkStateFilter,
  branchFilter,
  ownerFilter,
    fromDate,
  toDate,

  minPaymentPercentage,
  maxPaymentPercentage,

  legacyFilter,
legacyYear,
loanActivityFilter,
subsidyActivityFilter,
electricityActivityFilter,
executionActivityFilter,
executionStatusFilter,
executionScheduledFrom,
executionScheduledTo,
activityMatchMode,
]);

useEffect(() => {
  fetchProjectOwners();
}, []);

useEffect(() => {
  if (!showHiddenProjects) return;

  fetchHiddenProjects();
}, [
  showHiddenProjects,
  hiddenProjectSearch,
  hiddenProjectPage,
]);

useEffect(() => {
  const canLoad =
    currentUserRoles.includes('OWNER') ||
    currentUserRoles.includes(
      'PROJECT_MANAGER',
    ) ||
    currentUserRoles.includes(
      'ACCOUNT_MANAGER',
    );

  if (!canLoad) return;

  if (
  !profitabilityFromDate ||
  !profitabilityToDate ||
  profitabilityFromDate >
    profitabilityToDate
) {
  return;
}

  fetchProfitabilitySummary();
}, [
  currentUserRoles,
  profitabilityFromDate,
  profitabilityToDate,
  profitabilityCategory,
  profitabilityCompletionCondition,
]);

const canViewProfitability =
  currentUserRoles.includes('OWNER') ||
  currentUserRoles.includes(
    'PROJECT_MANAGER',
  ) ||
  currentUserRoles.includes(
    'ACCOUNT_MANAGER',
  );

const isMeetingManager =
  currentUserRoles.includes(
    'MEETING_MANAGER',
  );

  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-4 overflow-x-hidden px-2 pb-4 md:px-0">
      <div className="rounded-2xl bg-white p-4 shadow">
  <h1 className="text-2xl font-bold text-gray-800">
  Project Department ({totalProjects})
</h1>

  <p className="mt-1 text-sm text-gray-500">
    Project orders, approvals, documents, and department workflow will be managed here.
  </p>

  <div className="mt-4 flex flex-wrap gap-3">
    {!isMeetingManager && (
  <Link
    href="/project/create"
    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
  >
    + Create Project
  </Link>
)}

    <button
  type="button"
  onClick={() => {
    if (!showHiddenProjects) {
      fetchHiddenProjects();
    }

    setShowHiddenProjects(
      !showHiddenProjects,
    );
  }}
  className="rounded-xl bg-gray-700 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800"
>
  {showHiddenProjects
    ? 'Hide Hidden Projects'
    : 'View Hidden Projects'}
</button>
  </div>

  <div className="mt-5 border-t pt-4">
  <p className="mb-3 text-sm font-semibold text-gray-700">
    Project Sections
  </p>

  <div className="flex flex-wrap gap-2">
    <button
      type="button"
      onClick={() => {
        setLoanStatusFilter('');
        setPage(1);
      }}
      className={`rounded-xl px-4 py-2 text-sm font-semibold ${
        !loanStatusFilter
          ? 'bg-gray-900 text-white'
          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
      }`}
    >
      All Loan Stages
    </button>

    <button
  type="button"
  onClick={() => {
    setLoanStatusFilter(
      'LOAN_PROCESS_COMPLETED',
    );
    setPage(1);
  }}
  className={`rounded-xl px-4 py-2 text-sm font-semibold ${
    loanStatusFilter ===
    'LOAN_PROCESS_COMPLETED'
      ? 'bg-green-600 text-white'
      : 'bg-green-50 text-green-700 hover:bg-green-100'
  }`}
>
  Loan Process Completed
</button>

<button
  type="button"
  onClick={() => {
    setLoanStatusFilter(
      'LOAN_DISBURSED',
    );
    setPage(1);
  }}
  className={`rounded-xl px-4 py-2 text-sm font-semibold ${
    loanStatusFilter ===
    'LOAN_DISBURSED'
      ? 'bg-blue-600 text-white'
      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
  }`}
>
  Loan Disbursement
</button>
  </div>
</div>
</div>

<div className="rounded-2xl bg-white p-5 shadow">
  {loanStatusFilter ===
  'LOAN_PROCESS_COMPLETED' && (
  <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-4">
    <p className="font-bold text-green-800">
      Loan Process Completed Projects
    </p>

    <p className="mt-1 text-sm text-green-700">
      Showing {totalProjects} project
      {totalProjects === 1 ? '' : 's'} where the
      in-principal letter has been generated or
      the loan has been disbursed.
    </p>
  </div>
)}

{loanStatusFilter ===
  'LOAN_DISBURSED' && (
  <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <p className="font-bold text-blue-800">
      Loan Disbursement Projects
    </p>

    <p className="mt-1 text-sm text-blue-700">
      Showing {totalProjects} project
      {totalProjects === 1 ? '' : 's'} where the
      loan has been disbursed.
    </p>
  </div>
)}

  <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
    <input
      placeholder="Search by name, phone, K No, or Project ID"
      value={search}
      onChange={(e) => {
        setSearch(e.target.value);
        setPage(1);
      }}
      className="rounded-xl border p-3"
    />

    <input
      placeholder="Filter by Branch"
      value={branchFilter}
      onChange={(e) => {
        setBranchFilter(e.target.value);
        setPage(1);
      }}
      className="rounded-xl border p-3"
    />

    <input
  type="month"
  value={monthFilter}
  onChange={(e) => {
    const selectedMonth =
      e.target.value;

    setMonthFilter(
      selectedMonth,
    );

    if (!selectedMonth) {
      setFromDate('');
      setToDate('');
      setPage(1);
      return;
    }

    const [
      selectedYear,
      selectedMonthNumber,
    ] = selectedMonth
      .split('-')
      .map(Number);

    const firstDay =
      `${selectedYear}-${String(
        selectedMonthNumber,
      ).padStart(2, '0')}-01`;

    const lastDate =
      new Date(
        selectedYear,
        selectedMonthNumber,
        0,
      ).getDate();

    const lastDay =
      `${selectedYear}-${String(
        selectedMonthNumber,
      ).padStart(2, '0')}-${String(
        lastDate,
      ).padStart(2, '0')}`;

    setFromDate(firstDay);
    setToDate(lastDay);
    setPage(1);
  }}
  className="rounded-xl border p-3"
/>

<input
  type="date"
  value={fromDate}
  onChange={(e) => {
    setFromDate(e.target.value);

    /*
     * Manual date selection should not continue
     * showing an old selected month.
     */
    setMonthFilter('');

    setPage(1);
  }}
  className="rounded-xl border p-3"
/>

<input
  type="date"
  value={toDate}
  onChange={(e) => {
    setToDate(e.target.value);

    /*
     * Manual date selection should not continue
     * showing an old selected month.
     */
    setMonthFilter('');

    setPage(1);
  }}
  className="rounded-xl border p-3"
/>

<input
  type="number"
  min="0"
  max="100"
  step="1"
  placeholder="Minimum Payment Received %"
  value={minPaymentPercentage}
  onChange={(e) => {
    const value =
      e.target.value;

    if (
      value !== '' &&
      Number(value) > 100
    ) {
      setMinPaymentPercentage(
        '100',
      );
    } else if (
      value !== '' &&
      Number(value) < 0
    ) {
      setMinPaymentPercentage(
        '0',
      );
    } else {
      setMinPaymentPercentage(
        value,
      );
    }

    setPage(1);
  }}
  className="rounded-xl border p-3"
/>

<input
  type="number"
  min="0"
  max="100"
  step="1"
  placeholder="Maximum Payment Received %"
  value={maxPaymentPercentage}
  onChange={(e) => {
    const value =
      e.target.value;

    if (
      value !== '' &&
      Number(value) > 100
    ) {
      setMaxPaymentPercentage(
        '100',
      );
    } else if (
      value !== '' &&
      Number(value) < 0
    ) {
      setMaxPaymentPercentage(
        '0',
      );
    } else {
      setMaxPaymentPercentage(
        value,
      );
    }

    setPage(1);
  }}
  className="rounded-xl border p-3"
/>

    <select
  value={ownerFilter}
  onChange={(e) => {
    setOwnerFilter(e.target.value);
    setPage(1);
  }}
  className="rounded-xl border p-3"
>
  <option value="">All Project Owners</option>

  {projectOwners.map((owner) => (
    <option
      key={owner.projectOwnerId}
      value={owner.projectOwnerId}
    >
      {owner.projectOwnerName || 'Unnamed Owner'}
      {owner.projectOwnerRole
        ? ` (${owner.projectOwnerRole})`
        : ''}
    </option>
  ))}
</select>

<select
  value={projectWorkStateFilter}
  onChange={(e) => {
    setProjectWorkStateFilter(e.target.value);
    setPage(1);
  }}
  className="rounded-xl border p-3"
>
  <option value="">All Work States</option>
  <option value="IN_PROCESS">In Process</option>
  <option value="RUNNING">Running</option>
</select>

    <select
      value={statusFilter}
      disabled={completedOnly}
      onChange={(e) => {
        setStatusFilter(e.target.value);
        setPage(1);
      }}
      className="rounded-xl border p-3 disabled:bg-gray-100 disabled:text-gray-400"
    >
      <option value="">All Status</option>
      <option value="PENDING_APPROVAL">Pending Approval</option>
      <option value="APPROVED">Approved</option>
      <option value="REJECTED">Rejected</option>
      <option value="CANCELLED">Cancelled</option>
      <option value="LOAN_PROCESS">Loan Process</option>
      <option value="PROJECT_MANAGEMENT">Project Management</option>
      <option value="SUBSIDY_PROCESS">Subsidy Process</option>
      <option value="ELECTRICITY_PROCESS">Electricity Process</option>
      
    </select>

    <select
  value={projectTypeFilter}
  onChange={(e) => {
    setProjectTypeFilter(
      e.target.value,
    );

    setPage(1);
  }}
  className="rounded-xl border p-3"
>
  <option value="">
    All Project Types
  </option>

  <option value="CASH">
    Cash Projects
  </option>

  <option value="LOAN">
    Loan Projects
  </option>
</select>

    <select
  value={legacyFilter}
  onChange={(e) => {
    const value = e.target.value;
    setLegacyFilter(value);

    if (value !== 'LEGACY') {
      setLegacyYear('');
    }

    setPage(1);
  }}
  className="rounded-xl border p-3"
>
  <option value="">All Project Sources</option>
  <option value="CRM">CRM Projects Only</option>
  <option value="LEGACY">Legacy Projects Only</option>
</select>

<select
  value={legacyYear}
  onChange={(e) => {
    setLegacyYear(e.target.value);
    setPage(1);
  }}
  disabled={legacyFilter !== 'LEGACY'}
  className="rounded-xl border p-3 disabled:bg-gray-100 disabled:text-gray-400"
>
  <option value="">All Legacy Years</option>
  <option value="2024">Legacy 2024</option>
  <option value="2025">Legacy 2025</option>
  <option value="2026">Legacy 2026</option>
</select>

<select
  value={subsidyCategoryFilter}
  onChange={(e) => {
    setSubsidyCategoryFilter(
      e.target.value,
    );
    setPage(1);
  }}
  className="rounded-xl border p-3"
>
  <option value="">
    All Subsidy Categories
  </option>
  <option value="SUBSIDY">
    Subsidy
  </option>
  <option value="NON_SUBSIDY">
    Non-Subsidy
  </option>
</select>
  </div>

  <label
  className={`mt-4 flex cursor-pointer items-start gap-3 rounded-xl border p-4 ${
    completedOnly
      ? 'border-green-300 bg-green-50'
      : 'border-gray-200 bg-gray-50'
  }`}
>
  <input
    type="checkbox"
    checked={completedOnly}
    onChange={(e) => {
      const checked =
        e.target.checked;

      setCompletedOnly(
        checked,
      );

      /*
       * A normal workflow status does not apply
       * when viewing completed projects.
       */
      if (checked) {
        setStatusFilter('');
      }

      setPage(1);
    }}
    className="mt-1 h-5 w-5 rounded border-gray-300"
  />

  <div>
    <p
      className={`font-bold ${
        completedOnly
          ? 'text-green-800'
          : 'text-gray-800'
      }`}
    >
      Show Completed Projects Only
    </p>

    <p
      className={`mt-1 text-sm ${
        completedOnly
          ? 'text-green-700'
          : 'text-gray-500'
      }`}
    >
      Completed projects are excluded from the
      normal project list. Enable this to view
      or download completed projects using the
      other selected filters.
    </p>
  </div>
</label>

  <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50">
  <button
    type="button"
    onClick={() =>
      setShowAdvancedActivityFilters(
        (prev) => !prev,
      )
    }
    className="flex w-full items-center justify-between gap-3 p-4 text-left"
  >
    <div>
      <p className="font-bold text-slate-800">
        Advanced Department Activity Filters
      </p>

      <p className="mt-1 text-xs text-slate-500">
        Combine Loan, Subsidy, Electricity and current Execution activities.
      </p>
    </div>

    <span className="rounded-lg bg-white px-3 py-1 text-sm font-semibold text-slate-700 shadow-sm">
      {showAdvancedActivityFilters
        ? 'Hide'
        : 'Show'}
    </span>
  </button>

  {showAdvancedActivityFilters && (
    <div className="border-t border-slate-200 p-4">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <select
          value={activityMatchMode}
          onChange={(e) => {
            setActivityMatchMode(
              e.target.value === 'ANY'
                ? 'ANY'
                : 'ALL',
            );
            setPage(1);
          }}
          className="rounded-xl border bg-white p-3"
        >
          <option value="ALL">
            Match All Selected
          </option>

          <option value="ANY">
            Match Any Selected
          </option>
        </select>

        <select
          value={loanActivityFilter}
          onChange={(e) => {
            setLoanActivityFilter(
              e.target.value,
            );
            setPage(1);
          }}
          className="rounded-xl border bg-white p-3"
        >
          <option value="">
            All Loan Activities
          </option>

          {LOAN_ACTIVITY_OPTIONS.map(
            (item) => (
              <option
                key={item}
                value={item}
              >
                {formatLabel(item)}
              </option>
            ),
          )}
        </select>

        <select
          value={subsidyActivityFilter}
          onChange={(e) => {
            setSubsidyActivityFilter(
              e.target.value,
            );
            setPage(1);
          }}
          className="rounded-xl border bg-white p-3"
        >
          <option value="">
            All Subsidy Activities
          </option>

          {SUBSIDY_ACTIVITY_OPTIONS.map(
            (item) => (
              <option
                key={item}
                value={item}
              >
                {formatLabel(item)}
              </option>
            ),
          )}
        </select>

        <select
          value={electricityActivityFilter}
          onChange={(e) => {
            setElectricityActivityFilter(
              e.target.value,
            );
            setPage(1);
          }}
          className="rounded-xl border bg-white p-3"
        >
          <option value="">
            All Electricity Activities
          </option>

          {ELECTRICITY_ACTIVITY_OPTIONS.map(
            (item) => (
              <option
                key={item}
                value={item}
              >
                {formatLabel(item)}
              </option>
            ),
          )}
        </select>

        <select
          value={executionActivityFilter}
          onChange={(e) => {
            setExecutionActivityFilter(
              e.target.value,
            );
            setPage(1);
          }}
          className="rounded-xl border bg-white p-3"
        >
          <option value="">
            All Current Execution Activities
          </option>

          {EXECUTION_ACTIVITY_OPTIONS.map(
            (item) => (
              <option
                key={item}
                value={item}
              >
                {formatLabel(item)}
              </option>
            ),
          )}
        </select>

        <select
  value={executionStatusFilter}
  onChange={(e) => {
    setExecutionStatusFilter(
      e.target.value,
    );
    setPage(1);
  }}
  className="rounded-xl border bg-white p-3"
>
  <option value="">
    All Execution Status
  </option>

  <option value="PENDING">
    Pending
  </option>

  <option value="IN_PROGRESS">
    In Progress
  </option>

  <option value="OVERDUE">
    Overdue
  </option>

  <option value="COMPLETED">
    Completed
  </option>

  <option value="CANCELLED">
    Cancelled
  </option>
</select>

<div>
  <p className="mb-1 text-xs font-semibold text-slate-600">
    Execution Scheduled From
  </p>

  <input
    type="date"
    value={executionScheduledFrom}
    onChange={(e) => {
      setExecutionScheduledFrom(
        e.target.value,
      );
      setPage(1);
    }}
    className="w-full rounded-xl border bg-white p-3"
  />
</div>

<div>
  <p className="mb-1 text-xs font-semibold text-slate-600">
    Execution Scheduled To
  </p>

  <input
    type="date"
    value={executionScheduledTo}
    onChange={(e) => {
      setExecutionScheduledTo(
        e.target.value,
      );
      setPage(1);
    }}
    className="w-full rounded-xl border bg-white p-3"
  />
</div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
  If no Execution Status is selected, an Execution Activity filter defaults to Pending, In Progress or Overdue.
</p>

        <button
          type="button"
          onClick={() => {
            setLoanActivityFilter('');
setSubsidyActivityFilter('');
setElectricityActivityFilter('');
setExecutionActivityFilter('');
setExecutionStatusFilter('');
setExecutionScheduledFrom('');
setExecutionScheduledTo('');
setActivityMatchMode('ALL');
setPage(1);
          }}
          className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100"
        >
          Clear Activity Filters
        </button>
      </div>
    </div>
  )}
</div>

{minPaymentPercentage !== '' &&
maxPaymentPercentage !== '' &&
Number(minPaymentPercentage) >
  Number(maxPaymentPercentage) && (
  <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
    Minimum payment percentage cannot be greater
    than maximum payment percentage.
  </div>
)}

  <div className="mt-3 flex flex-wrap gap-2">
  <button
    type="button"
    onClick={() => {
  const now = new Date();

  const year =
    now.getFullYear();

  const monthNumber =
    now.getMonth() + 1;

  const monthValue =
    `${year}-${String(
      monthNumber,
    ).padStart(2, '0')}`;

  const firstDay =
    `${monthValue}-01`;

  const lastDate =
    new Date(
      year,
      monthNumber,
      0,
    ).getDate();

  const lastDay =
    `${monthValue}-${String(
      lastDate,
    ).padStart(2, '0')}`;

  setMonthFilter(
    monthValue,
  );

  setFromDate(
    firstDay,
  );

  setToDate(
    lastDay,
  );

  setPage(1);
}}
    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
  >
    This Month
  </button>

  <button
    type="button"
    onClick={() => {
      setSearch('');
setStatusFilter('');
setCompletedOnly(false);
setProjectTypeFilter('');
setLoanStatusFilter('');
      setBranchFilter('');
      setProjectWorkStateFilter('');
      setSubsidyCategoryFilter('');
      setOwnerFilter('');
            setFromDate('');
      setToDate('');

      setMonthFilter('');

      setMinPaymentPercentage('');
      setMaxPaymentPercentage('');

      setLegacyFilter('');
setLegacyYear('');
setLoanActivityFilter('');
setSubsidyActivityFilter('');
setElectricityActivityFilter('');
setExecutionActivityFilter('');
setExecutionStatusFilter('');
setExecutionScheduledFrom('');
setExecutionScheduledTo('');
setActivityMatchMode('ALL');
setPage(1);
      localStorage.removeItem('projectListFilters');
    }}
    className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700"
  >
    Clear Filters
  </button>

  <button
  type="button"
  onClick={
    downloadFilteredProjects
  }
  disabled={exportLoading}
  className="rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
>
  {exportLoading
    ? 'Preparing Download...'
    : 'Download Filtered Project List'}
</button>
</div>
</div>


{/* Project Owner-wise Monthly Summary */}
<div className="mb-6 rounded-xl border border-gray-300 bg-white shadow-sm">
  <div className="flex flex-wrap items-center justify-between gap-3 p-4">
    <div>
      <h3 className="text-base font-semibold text-gray-900">
        Project Owner-wise Monthly Summary
      </h3>

      <p className="mt-1 text-sm text-gray-500">
        View projects created by each Project Owner
        during the selected month or date range.
      </p>
    </div>

    <button
      type="button"
      onClick={() => {
  setShowOwnerMonthlySummary((previous) => !previous);
}}
      className="rounded-lg border border-blue-600 bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
    >
      {showOwnerMonthlySummary
        ? 'Hide Report ▲'
        : 'View Report ▼'}
    </button>
  </div>

  {showOwnerMonthlySummary && (
  <div className="border-t border-gray-200 p-4">

    {ownerMonthlySummaryLoading ? (
      <p className="py-6 text-center text-sm text-gray-500">
        Loading Project Owner summary...
      </p>
    ) : ownerMonthlySummaryError ? (
      <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
        {ownerMonthlySummaryError}
      </p>
    ) : ownerMonthlySummary ? (
      <>
        {/* Report period */}
        <p className="mb-4 text-sm text-gray-600">
          Projects created from{' '}
          <span className="font-semibold">
            {ownerMonthlySummary.fromDate}
          </span>
          {' '}to{' '}
          <span className="font-semibold">
            {ownerMonthlySummary.toDate}
          </span>
        </p>

        <div className="mb-4 flex justify-end">
  <button
    type="button"
    onClick={downloadOwnerMonthlySummaryCSV}
    className="rounded-lg border border-green-700 bg-green-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-green-800"
  >
    Download CSV
  </button>
</div>

        
{/* Summary cards */}
<div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
  <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
    <p className="text-sm font-medium text-blue-700">
      Total Projects Created
    </p>
    <p className="mt-1 text-2xl font-bold text-blue-900">
      {ownerMonthlySummary.totals.totalCreated}
    </p>
  </div>

  <div className="rounded-lg border border-green-200 bg-green-50 p-4">
    <p className="text-sm font-medium text-green-700">
      Projects Reached 20% Payment
    </p>
    <p className="mt-1 text-2xl font-bold text-green-900">
      {ownerMonthlySummary.totals.reached20Percent}
    </p>
  </div>
</div>

{/* Scrollable owner table */}
<div className="max-h-[380px] overflow-auto rounded-lg border border-gray-200">
  <table className="min-w-[600px] w-full border-collapse text-sm">
    <thead className="sticky top-0 z-10 bg-gray-100">
      <tr>
        <th className="px-4 py-3 text-left font-semibold text-gray-700">
          Project Owner
        </th>
        <th className="px-4 py-3 text-center font-semibold text-gray-700">
          Total Projects Created
        </th>
        <th className="px-4 py-3 text-center font-semibold text-gray-700">
          Projects Reached 20% Payment
        </th>
      </tr>
    </thead>

    <tbody className="divide-y divide-gray-100">
      {ownerMonthlySummary.owners.map((owner) => (
        <tr
          key={owner.projectOwnerId ?? owner.projectOwnerName}
          className="hover:bg-gray-50"
        >
          <td className="px-4 py-3 font-medium text-gray-900">
            {owner.projectOwnerName}
          </td>

          <td className="px-4 py-3 text-center font-semibold">
            {owner.totalCreated}
          </td>

          <td className="px-4 py-3 text-center font-semibold text-green-700">
            {owner.reached20Percent}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
</div>


        {ownerMonthlySummary.owners.length === 0 && (
          <p className="py-4 text-center text-sm text-gray-500">
            No projects found for the selected period.
          </p>
        )}

        <p className="mt-2 text-xs text-gray-500">
          Scroll inside the table to view more Project Owners.
        </p>
      </>
    ) : (
      <p className="text-sm text-gray-500">
        Select a month or date range to view the report.
      </p>
    )}

  </div>
)}
</div>

{canViewProfitability && (
  <div className="rounded-2xl bg-white p-5 shadow">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2 className="text-xl font-bold text-gray-900">
          Project Profitability
        </h2>

        <p className="mt-1 text-sm text-gray-500">
  {profitabilityCategory === 'ALL'
    ? 'Actual Laagat and revenue for projects that first reached 20% payment during the selected period.'
    : profitabilityCategory === 'RUNNING'
      ? 'Profitability of currently running projects that first reached 20% payment during the selected period.'
      : 'Profitability of projects meeting the selected completion condition during the audit period.'}
</p>
      </div>

      <div className="rounded-full bg-green-50 px-3 py-1 text-xs font-bold text-green-700">
        {profitabilityCategory === 'COMPLETED'
  ? 'Completion Audit'
  : '≥ 20% Payment Qualified'}
      </div>
    </div>


<div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2">
  <div>
    <label className="mb-1 block text-xs font-semibold uppercase text-gray-500">
      Project Category
    </label>

    <select
      value={profitabilityCategory}
      onChange={(e) =>
        setProfitabilityCategory(
          e.target.value as
            | 'ALL'
            | 'COMPLETED'
            | 'RUNNING',
        )
      }
      className="w-full rounded-xl border border-gray-300 bg-white p-3"
    >
      <option value="ALL">
        All Qualified Projects (20% Payment)
      </option>
      <option value="COMPLETED">
        Completed Projects
      </option>
      <option value="RUNNING">
        Active / Running Projects
      </option>
    </select>
  </div>

  {profitabilityCategory === 'COMPLETED' && (
    <div>
      <label className="mb-1 block text-xs font-semibold uppercase text-gray-500">
        Completion Condition
      </label>

      <select
        value={profitabilityCompletionCondition}
        onChange={(e) =>
          setProfitabilityCompletionCondition(
            e.target.value as
              | 'STATUS'
              | 'PAYMENT'
              | 'BOTH',
          )
        }
        className="w-full rounded-xl border border-gray-300 bg-white p-3"
      >
        <option value="STATUS">
          Project Status Completed
        </option>
        <option value="PAYMENT">
          100% Payment Received
        </option>
        <option value="BOTH">
          Both Conditions Satisfied
        </option>
      </select>
    </div>
  )}
</div>


<div className="mt-4 flex flex-wrap gap-2">
  <button
    type="button"
    onClick={() => {
      const year = new Date().getFullYear();
      setProfitabilityMonth('');
      setProfitabilityFromDate(`${year}-01-01`);
      setProfitabilityToDate(`${year}-12-31`);
    }}
    className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
  >
    This Calendar Year
  </button>

  <button
    type="button"
    onClick={() => {
      const year = new Date().getFullYear();
      setProfitabilityMonth('');
      setProfitabilityFromDate(`${year - 1}-01-01`);
      setProfitabilityToDate(`${year - 1}-12-31`);
    }}
    className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
  >
    Previous Calendar Year
  </button>

  <button
    type="button"
    onClick={() => {
      const now = new Date();
      const end = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        0,
      );
      const start = new Date(
        now.getFullYear(),
        now.getMonth() - 2,
        1,
      );

      const formatLocalDate = (date: Date) =>
        `${date.getFullYear()}-${String(
          date.getMonth() + 1,
        ).padStart(2, '0')}-${String(
          date.getDate(),
        ).padStart(2, '0')}`;

      setProfitabilityMonth('');
      setProfitabilityFromDate(formatLocalDate(start));
      setProfitabilityToDate(formatLocalDate(end));
    }}
    className="rounded-xl border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
  >
    Last 3 Calendar Months
  </button>
</div>



    <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
      <div>
        <label className="mb-1 block text-xs font-semibold uppercase text-gray-500">
          Month
        </label>

        <input
          type="month"
          value={profitabilityMonth}
          onChange={(e) => {
            const selectedMonth =
              e.target.value;

            setProfitabilityMonth(
              selectedMonth,
            );

            if (!selectedMonth) {
              setProfitabilityFromDate('');
              setProfitabilityToDate('');
              return;
            }

            const [
              selectedYear,
              selectedMonthNumber,
            ] = selectedMonth
              .split('-')
              .map(Number);

            const firstDay =
              `${selectedYear}-${String(
                selectedMonthNumber,
              ).padStart(2, '0')}-01`;

            const lastDate =
              new Date(
                selectedYear,
                selectedMonthNumber,
                0,
              ).getDate();

            const lastDay =
              `${selectedYear}-${String(
                selectedMonthNumber,
              ).padStart(2, '0')}-${String(
                lastDate,
              ).padStart(2, '0')}`;

            setProfitabilityFromDate(
              firstDay,
            );

            setProfitabilityToDate(
              lastDay,
            );
          }}
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase text-gray-500">
          From Date
        </label>

        <input
          type="date"
          value={profitabilityFromDate}
          onChange={(e) => {
            setProfitabilityFromDate(
              e.target.value,
            );

            setProfitabilityMonth('');
          }}
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-semibold uppercase text-gray-500">
          To Date
        </label>

        <input
          type="date"
          value={profitabilityToDate}
          onChange={(e) => {
            setProfitabilityToDate(
              e.target.value,
            );

            setProfitabilityMonth('');
          }}
          className="w-full rounded-xl border p-3"
        />
      </div>
    </div>

    {profitabilityCategory === 'COMPLETED' &&
  profitabilityCompletionCondition !== 'PAYMENT' && (
    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
      <p className="text-sm font-semibold text-amber-900">
        Historical Project Audit Information
      </p>

      <p className="mt-1 text-sm leading-relaxed text-amber-800">
        Legacy projects without a recorded completion
        date are excluded from date-based completion
        audits. Only projects with verified completion
        dates are included in the selected period.
        The 100% Payment Received audit is calculated
        independently using qualifying payment records.
      </p>
    </div>
  )}

    {profitabilityFromDate &&
      profitabilityToDate &&
      profitabilityFromDate >
        profitabilityToDate && (
        <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
          From Date cannot be later than To Date.
        </div>
      )}

    {profitabilityLoading ? (
      <div className="mt-5 rounded-xl bg-gray-50 p-5 text-sm font-semibold text-gray-500">
        Loading profitability...
      </div>
    ) : (
      <>
        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-gray-200 p-4">
  <p className="text-xs font-bold uppercase text-gray-500">
    Material Cost (Reference)
  </p>

  <p className="mt-2 text-sm font-semibold text-gray-600">
    Counted only when recorded as an
    approved project expense.
  </p>
</div>

          <div className="rounded-2xl border border-gray-200 p-4">
            <p className="text-xs font-bold uppercase text-gray-500">
  Contractor Assignment Cost
</p>

            <p className="mt-2 text-sm font-semibold text-gray-600">
  Not included in actual expenditure
</p>
          </div>

          <div className="rounded-2xl border border-gray-200 p-4">
            <p className="text-xs font-bold uppercase text-gray-500">
  Approved Project Expenses
</p>

            <p className="mt-2 text-2xl font-black text-gray-900">
              {money2(
                profitabilitySummary
                  ?.otherExpenditure,
              )}
            </p>
          </div>

          <div className="rounded-2xl bg-gray-900 p-4 text-white">
            <p className="text-xs font-bold uppercase text-gray-300">
              Total Laagat
            </p>

            <p className="mt-2 text-2xl font-black">
              {money2(
                profitabilitySummary
                  ?.totalLagat,
              )}
            </p>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-gray-200 p-4">
            <p className="text-xs font-bold uppercase text-gray-500">
              Qualified Projects
            </p>

            <p className="mt-2 text-2xl font-black text-gray-900">
              {profitabilitySummary
                ?.qualifiedProjectCount ?? 0}
            </p>

            <p className="mt-1 text-xs text-gray-500">
              {profitabilityCategory === 'COMPLETED'
  ? profitabilityCompletionCondition === 'STATUS'
    ? 'Status completed during selected period'
    : profitabilityCompletionCondition === 'PAYMENT'
      ? 'First reached 100% payment during selected period'
      : 'Both conditions satisfied during selected period'
  : 'First reached ≥20% in selected period'}
            </p>
          </div>

          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-bold uppercase text-blue-700">
              Revenue Received
            </p>

            <p className="mt-2 text-2xl font-black text-blue-900">
              {money2(
                profitabilitySummary
                  ?.totalRevenueReceived,
              )}
            </p>
          </div>

          <div
            className={`rounded-2xl border p-4 ${
              Number(
                profitabilitySummary
                  ?.netProfit || 0,
              ) >= 0
                ? 'border-green-200 bg-green-50'
                : 'border-red-200 bg-red-50'
            }`}
          >
            <p
              className={`text-xs font-bold uppercase ${
                Number(
                  profitabilitySummary
                    ?.netProfit || 0,
                ) >= 0
                  ? 'text-green-700'
                  : 'text-red-700'
              }`}
            >
              Net Profit
            </p>

            <p
              className={`mt-2 text-2xl font-black ${
                Number(
                  profitabilitySummary
                    ?.netProfit || 0,
                ) >= 0
                  ? 'text-green-800'
                  : 'text-red-800'
              }`}
            >
              {money2(
                profitabilitySummary
                  ?.netProfit,
              )}
            </p>

            <p className="mt-1 text-xs text-gray-500">
              Revenue Received − Total Laagat
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <p className="text-xs text-gray-500">
            Material uses historical issued cost.
            Contractor excludes reassigned work.
            Other expenditure includes approved,
            non-hidden project expenses only.
          </p>

          <button
            type="button"
            onClick={
              fetchProfitabilitySummary
            }
            disabled={
              profitabilityLoading ||
              !profitabilityFromDate ||
              !profitabilityToDate ||
              profitabilityFromDate >
                profitabilityToDate
            }
            className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Refresh
          </button>
        </div>
      </>
    )}
  </div>
)}

{showHiddenProjects && (
  <div className="rounded-2xl bg-white p-5 shadow">
    <h2 className="text-lg font-bold text-red-700">
      Hidden Projects
    </h2>

    <p className="mt-1 text-sm text-gray-500">
  Total Hidden Projects: {hiddenProjectTotal}
</p>

<input
  placeholder="Search by Project ID, Customer, Phone, K No, Owner..."
  value={hiddenProjectSearch}
  onChange={(e) => {
    setHiddenProjectSearch(e.target.value);
    setHiddenProjectPage(1);
  }}
  className="mt-4 w-full rounded-xl border p-3"
/>

    <div className="mt-4 space-y-3">
      {hiddenProjects.length === 0 ? (
        <p className="text-sm text-gray-500">
          No hidden projects found.
        </p>
      ) : (
        hiddenProjects.map((project) => (
          <div
            key={project.id}
            className="rounded-xl border p-4"
          >
            <p className="font-bold">
              #{project.id} -{' '}
              {project.customerName}
            </p>

            <button
              onClick={() =>
                restoreProject(project.id)
              }
              className="mt-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Restore Project
            </button>
          </div>
        ))
      )}
    </div>

    <div className="mt-4 flex items-center justify-between">
  <button
    disabled={hiddenProjectPage <= 1}
    onClick={() =>
      setHiddenProjectPage((prev) =>
        Math.max(prev - 1, 1),
      )
    }
    className="rounded-xl bg-gray-800 px-4 py-2 text-white disabled:opacity-50"
  >
    Previous
  </button>

  <p className="text-sm">
    Page {hiddenProjectPage} of{' '}
    {hiddenProjectTotalPages}
  </p>

  <button
    disabled={
      hiddenProjectPage >= hiddenProjectTotalPages
    }
    onClick={() =>
      setHiddenProjectPage((prev) =>
        Math.min(
          prev + 1,
          hiddenProjectTotalPages,
        ),
      )
    }
    className="rounded-xl bg-gray-800 px-4 py-2 text-white disabled:opacity-50"
  >
    Next
  </button>
</div>
  </div>
)}

      {loading ? (
        <div className="rounded-2xl bg-white p-4 shadow">Loading projects...</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow">
          No projects found yet.
        </div>
      ) : (
        <div className="grid gap-4">
          {projects.map((project) => (
            <div
  key={project.id}
  className="min-w-0 overflow-hidden rounded-2xl bg-white p-3 shadow md:p-4"
>
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <h2 className="break-words text-lg font-bold text-gray-800">
                    #{project.id} - {project.customerName || 'Unnamed Customer'}
                  </h2>
                  <p className="break-words text-sm text-gray-500">
  {project.customerPhone || 'No phone'} |{' '}
  {project.branchName || 'No branch'} |{' '}
  {project.city || 'No city'} |{' '}
  {project.zone || 'No zone'}
</p>

<p className="mt-1 text-sm text-blue-700">
  Project Owner:{' '}
  <span className="font-semibold">
    {project.projectOwnerName || 'Not Assigned'}
  </span>
</p>

{project.gpsLatitude &&
project.gpsLongitude ? (
  <div className="mt-2 flex flex-wrap items-center gap-2">
    <span className="inline-flex items-center rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
      📍 Site Location Saved
    </span>

    <a
      href={`https://www.google.com/maps?q=${encodeURIComponent(
        String(project.gpsLatitude),
      )},${encodeURIComponent(
        String(project.gpsLongitude),
      )}`}
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs font-semibold text-blue-600 hover:underline"
    >
      Open in Maps
    </a>
  </div>
) : (
  <div className="mt-2">
    <span className="inline-flex items-center rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
      📍 Site Location Not Added
    </span>
  </div>
)}
                </div>

                <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                  {project.status || 'UNKNOWN'}
                </span>
              </div>

              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
  <p className="text-xs font-bold text-amber-700">
    Work State
  </p>

  <p className="font-semibold">
    {(project.projectWorkState || 'IN_PROCESS').replaceAll('_', ' ')}
  </p>

  {project.projectWorkStateReason && (
    <p className="mt-1 text-sm text-gray-700">
      {project.projectWorkStateReason}
    </p>
  )}
</div>

              <div className="mt-4 grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Project Type</p>
                  <p className="font-semibold text-gray-800">{project.projectType || '-'}</p>
                </div>

                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Project Cost</p>
                  <p className="font-semibold text-gray-800">
                    ₹{Number(project.projectCost || 0).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Net Amount</p>
                  <p className="font-semibold text-gray-800">
                    ₹{Number(project.netAmount || 0).toLocaleString('en-IN')}
                  </p>
                </div>

                <div className="rounded-xl bg-gray-50 p-3">
                  <p className="text-gray-500">Created</p>
                  <p className="font-semibold text-gray-800">
                    {project.createdAt
                      ? new Date(project.createdAt).toLocaleDateString('en-IN')
                      : '-'}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid gap-3 text-sm md:grid-cols-2">
  <div className="rounded-xl bg-yellow-50 p-3">
    <p className="text-gray-500">Marketing Head Approval</p>
    <p className="font-semibold text-yellow-700">
      {project.marketingHeadApprovalStatus || 'PENDING'}
    </p>
  </div>

  <div className="rounded-xl bg-purple-50 p-3">
    <p className="text-gray-500">Owner Approval</p>
    <p className="font-semibold text-purple-700">
      {project.ownerApprovalStatus || 'PENDING'}
    </p>
  </div>
</div>

<div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
    <p className="text-xs font-bold text-blue-700">
      Loan Process
    </p>

    <p className="mt-1 font-semibold text-gray-800">
      {formatLabel(
        project.departmentStatusSummary?.loanStatus ||
          'NOT_STARTED',
      )}
    </p>
  </div>

  <div className="rounded-xl border border-green-200 bg-green-50 p-3">
    <p className="text-xs font-bold text-green-700">
      Subsidy Process
    </p>

    <p className="mt-1 font-semibold text-gray-800">
      {formatLabel(
        project.departmentStatusSummary?.subsidyStatus ||
          'NOT_STARTED',
      )}
    </p>
  </div>

  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
    <p className="text-xs font-bold text-amber-700">
      Electricity Process
    </p>

    <p className="mt-1 font-semibold text-gray-800">
      {formatLabel(
        project.departmentStatusSummary?.electricityStatus ||
          'NOT_STARTED',
      )}
    </p>
  </div>

  <div className="rounded-xl border border-purple-200 bg-purple-50 p-3">
    <p className="text-xs font-bold text-purple-700">
      Execution Activity
    </p>

    <p className="mt-1 font-semibold text-gray-800">
      {formatLabel(
        project.departmentStatusSummary?.executionStatus ||
          'NOT_STARTED',
      )}
    </p>
  </div>
</div>

<div className="mt-4 grid grid-cols-1 gap-3 xl:grid-cols-2">
  <div className="rounded-xl bg-blue-50 p-3">
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-semibold text-gray-800">
        Execution Work
      </p>

      <p className="text-xs font-bold text-blue-700">
        {project.executionSummary?.completedActivities || 0}/
        {project.executionSummary?.totalActivities || 0} done ·{' '}
        {project.executionSummary?.percentage || 0}%
      </p>
    </div>

    <div className="mt-2 h-2 overflow-hidden rounded-full bg-blue-100">
      <div
        className="h-full rounded-full bg-blue-600"
        style={{
          width: `${project.executionSummary?.percentage || 0}%`,
        }}
      />
    </div>

    <div className="mt-3 grid gap-2 text-xs text-gray-700 md:grid-cols-3">
      <div className="rounded-lg bg-white p-2">
        <p className="text-gray-500">Running</p>
        <p className="mt-1 font-semibold">
          {project.executionSummary?.runningActivity
            ? formatLabel(project.executionSummary.runningActivity)
            : '-'}
        </p>
      </div>

      <div className="rounded-lg bg-white p-2">
        <p className="text-gray-500">Done</p>
        <p className="mt-1 font-semibold">
          {project.executionSummary?.latestCompletedActivity
            ? formatLabel(project.executionSummary.latestCompletedActivity)
            : '-'}
        </p>
      </div>

      <div className="rounded-lg bg-white p-2">
        <p className="text-gray-500">Next</p>
        <p className="mt-1 font-semibold">
          {project.executionSummary?.nextPendingActivity
            ? formatLabel(project.executionSummary.nextPendingActivity)
            : '-'}
        </p>
      </div>
    </div>
  </div>

  <div className="rounded-xl bg-green-50 p-3">
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
      <p className="font-semibold text-gray-800">
        Payment Received
      </p>

      <p className="text-xs font-bold text-green-700">
        {project.paymentSummary?.percentage || 0}%
      </p>
    </div>

    <div className="mt-2 h-2 overflow-hidden rounded-full bg-green-100">
  <div
    className="h-full rounded-full bg-green-600"
    style={{
      width: `${project.paymentSummary?.percentage || 0}%`,
    }}
  />
</div>

{project.paymentThresholdReached?.reachedAt && (
  <div className="mt-2 rounded-lg bg-green-100 px-3 py-2 text-xs text-green-800">
    <span className="font-semibold">
      {project.paymentThresholdReached.percentage}% Payment Reached:
    </span>{' '}
    {new Date(
      project.paymentThresholdReached.reachedAt,
    ).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    })}
  </div>
)}

<div className="mt-3 grid gap-2 text-xs text-gray-700 md:grid-cols-2">
      <div className="rounded-lg bg-white p-2">
        <p className="text-gray-500">Received</p>
        <p className="mt-1 font-semibold text-green-700">
          {money(project.paymentSummary?.receivedAmount)}
        </p>
      </div>

      <div className="rounded-lg bg-white p-2">
        <p className="text-gray-500">Total</p>
        <p className="mt-1 font-semibold">
          {money(project.paymentSummary?.totalAmount)}
        </p>
      </div>
    </div>
    {project.projectType === 'LOAN' &&
      project.loanPaymentSummary && (
        <div className="mt-3 space-y-3 border-t border-green-200 pt-3">
          {[
            {
              label: 'Margin Money Received',
              summary: project.loanPaymentSummary.marginMoney,
              barClass: 'bg-blue-600',
              textClass: 'text-blue-700',
              trackClass: 'bg-blue-100',
            },
            {
              label: 'Loan Amount Received',
              summary: project.loanPaymentSummary.loanAmount,
              barClass: 'bg-purple-600',
              textClass: 'text-purple-700',
              trackClass: 'bg-purple-100',
            },
          ].map(({ label, summary, barClass, textClass, trackClass }) => (
            <div key={label} className="rounded-lg bg-white p-3">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <p className="text-xs font-semibold text-gray-700">
                  {label}
                </p>

                <p className={`text-xs font-bold ${textClass}`}>
                  {summary.percentage == null
                    ? 'Not Configured'
                    : `${summary.percentage}%`}
                </p>
              </div>

              {summary.percentage != null && (
                <div className={`mt-2 h-2 overflow-hidden rounded-full ${trackClass}`}>
                  <div
                    className={`h-full rounded-full ${barClass}`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(0, summary.percentage),
                      )}%`,
                    }}
                  />
                </div>
              )}

              <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-gray-500">Received</p>
                  <p className={`mt-1 font-semibold ${textClass}`}>
                    {money(summary.receivedAmount)}
                  </p>
                </div>

                <div>
                  <p className="text-gray-500">Expected</p>
                  <p className="mt-1 font-semibold text-gray-800">
                    {summary.targetAmount > 0
                      ? money(summary.targetAmount)
                      : 'Not Configured'}
                  </p>
                </div>
              </div>
            </div>
          ))}

          {project.loanPaymentSummary.unclassifiedAmount > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex flex-wrap justify-between gap-1 text-xs">
                <span className="font-semibold text-amber-800">
                  Unclassified Payments
                </span>
                <span className="font-bold text-amber-900">
                  {money(project.loanPaymentSummary.unclassifiedAmount)}
                </span>
              </div>

              <p className="mt-1 text-xs text-amber-700">
                Included in overall payment received.
                Margin and loan allocation is not recorded.
              </p>
            </div>
          )}

          {project.loanPaymentSummary.reconciliationRequired && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
              Payment allocation requires reconciliation.
            </div>
          )}
        </div>
      )}

  </div>
</div>

<div className="mt-4 flex flex-col gap-2 sm:flex-row">
  <Link
    href={`/project/${project.id}`}
    className="inline-block rounded-xl bg-gray-800 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-black"
  >
    View Details
  </Link>

  <button
    type="button"
    onClick={() => hideProject(project.id)}
    className="rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-200"
  >
    Hide Project
  </button>
</div>
            </div>
          ))}
        </div>
      )}

    <div className="mt-5 flex flex-col gap-3 rounded-2xl bg-white p-4 shadow md:flex-row md:items-center md:justify-between">
  <p className="text-sm text-gray-600">
    Page {page} of {totalPages}
  </p>

  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
    <button
      onClick={() => setPage((prev) => Math.max(prev - 1, 1))}
      disabled={page <= 1}
      className="rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
    >
      Previous
    </button>

    <button
      onClick={() => setPage((prev) => Math.min(prev + 1, totalPages))}
      disabled={page >= totalPages}
      className="rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
    >
      Next
    </button>
  </div>
</div>

    </div>
  );
}