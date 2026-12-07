
'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import axios from 'axios';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

type PaymentCategory =
  | 'CASH'
  | 'COMPANY_ACCOUNT'
  | 'UNCLASSIFIED';

type CategoryFilter =
  | 'ALL'
  | PaymentCategory;

const categoryLabels: Record<CategoryFilter, string> = {
  ALL: 'All Transactions',
  CASH: 'Cash',
  COMPANY_ACCOUNT: 'Company Account',
  UNCLASSIFIED: 'Unclassified',
};

type CashTransaction = {
  sourceType: string;
  sourceId: number;

  direction: 'INCOMING' | 'OUTGOING';

  projectId: number | null;

  amount: number;

  transactionDate: string | null;

  employeeId: number | null;
  employeeName: string | null;

  paymentMode: string | null;

  paymentCategory: PaymentCategory;

  description: string;

  companyId: number | null;
  companyName: string | null;

  bankAccountId: number | null;
  bankAccountName: string | null;
  maskedAccountNumber: string | null;

  originalCompanyId: number | null;
  originalCompanyName: string | null;
  originalBankName: string | null;

  originalPaidFrom: string | null;
  originalPaidTo: string | null;

  originalApprovalStatus: string | null;
  effectiveApprovalStatus: string | null;

  paymentStatus: string | null;
  expenseStatus: string | null;
  expenseType: string | null;
  expenseHead: string | null;
  branchName: string | null;

  classificationSource: string | null;
  classificationReason: string | null;

  isManuallyMapped: boolean;
  isIncludedInApprovedBalance: boolean;
  isOutstandingContractorExpense: boolean;

  mappingId: number | null;
  mappingRemarks: string | null;
  mappedByName: string | null;
  mappedAt: string | null;

  receiptCoverageWarning: string | null;
  relatedInstallmentId: number | null;
};

type FinancialCompany = {
  id: number;

  companyName: string;
  legalName: string | null;

  isFinancialEntity: boolean;
  isBillingEntity: boolean;

  isActive: boolean;
  isHidden: boolean;
};

type FinancialBankAccount = {
  id: number;

  companyId: number;
  companyName: string;

  displayName: string;
  bankName: string;

  maskedAccountNumber: string | null;

  isActive: boolean;
  availableForMapping: boolean;
};

type CashSummary = {
  totalCashReceived: number;
  totalCashSpent: number;
  netCashMovement: number;
  totalCompanyAccountReceived: number;
  totalCompanyAccountSpent: number;
  netCompanyAccountMovement: number;
  totalTransactions: number;
};

type ClassificationForm = {
  classification: PaymentCategory;
  companyId: string;
  bankAccountId: string;
  remarks: string;
};

type BulkClassificationPreviewRow = {
  sourceType: string;
  sourceId: number;
  direction: 'INCOMING' | 'OUTGOING';
  amount: number;
  effectiveApprovalStatus: string | null;

  action: 'CREATED' | 'UPDATED' | 'UNCHANGED';

  previousClassification: PaymentCategory | null;
  previousCompanyId: number | null;
  previousBankAccountId: number | null;
  previousRemarks: string | null;

  newClassification: PaymentCategory;
  newCompanyId: number | null;
  newBankAccountId: number | null;
  newRemarks: string | null;
};

type BulkClassificationPreview = {
  success: boolean;
  previewOnly: boolean;
  previewFingerprint: string;

  requestedCount: number;
  uniqueTransactionCount: number;
  duplicateSelectionCount: number;

  createdCount: number;
  updatedCount: number;
  unchangedCount: number;
  totalChanged: number;

  totalIncoming: number;
  totalOutgoing: number;

  requiresOverwriteConfirmation: boolean;

  results: BulkClassificationPreviewRow[];
};

type ClassificationHistoryRecord = {
  id: number;
  mappingId: number;
  sourceType: string;
  sourceId: number;

  action: string;

  previousClassification: PaymentCategory | null;
  newClassification: PaymentCategory;

  previousCompanyId: number | null;
  newCompanyId: number | null;

  previousBankAccountId: number | null;
  newBankAccountId: number | null;

  remarks: string | null;

  changedBy: number | null;
  changedByName: string | null;

  createdAt: string;
};

type ClassificationHistoryResponse = {
  sourceType: string;
  sourceId: number;

  currentMapping: {
    id: number;
    classification: PaymentCategory;
    companyId: number | null;
    bankAccountId: number | null;
    remarks: string | null;
    mappedByName: string | null;
    mappedAt: string | null;
  } | null;

  totalHistoryRecords: number;

  history: ClassificationHistoryRecord[];
};

const emptyClassificationForm: ClassificationForm = {
  classification: 'UNCLASSIFIED',
  companyId: '',
  bankAccountId: '',
  remarks: '',
};

const sourceLabels: Record<string, string> = {
  PROJECT_RECEIPT: 'Customer Project Payment',
  PROJECT_INSTALLMENT: 'Historical Customer Payment',
  PROJECT_INSTALLMENT_ADJUSTMENT: 'Installment Adjustment',
  ACCOUNT_EXPENSE: 'Account Expense',
  DEALER_PAYMENT: 'Dealer Payment',
  CONTRACTOR_OUTSTANDING_EXPENSE:
  'Outstanding Contractor Expense',
  CONTRACTOR_SETTLEMENT: 'Contractor Settlement',
  VENDOR_PAYMENT: 'Vendor Payment',
  REWORK_PAYMENT: 'Rework Payment',
  REWORK_EXPENSE: 'Rework Expense',
  CUSTOMER_AFTER_SALES_PAYMENT: 'Customer After-Sales Payment',
CUSTOMER_CLEANING_PAYMENT: 'Customer Cleaning Payment',
CUSTOMER_INSURANCE_PAYMENT: 'Customer Insurance Payment',
DEALER_INSURANCE_PAYMENT: 'Dealer Insurance Payment',
  SOLAR_STORE_PAYMENT: 'Solar Store Payment',
};

const emptySummary: CashSummary = {
  totalCashReceived: 0,
  totalCashSpent: 0,
  netCashMovement: 0,
  totalCompanyAccountReceived: 0,
  totalCompanyAccountSpent: 0,
  netCompanyAccountMovement: 0,
  totalTransactions: 0,
};

const formatAmount = (amount: number) =>
  Number(amount || 0).toLocaleString('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const dateKey = (value: string | null) =>
  value ? value.slice(0, 10) : '';

const formatDate = (value: string | null) => {
  const date = dateKey(value);

  if (!date) return '-';

  const [year, month, day] = date.split('-');

  return `${day}-${month}-${year}`;
};

const employeeKey = (item: CashTransaction) =>
  item.employeeId
    ? `ID:${item.employeeId}`
    : item.employeeName
      ? `NAME:${item.employeeName}`
      : 'UNKNOWN';

      const formatHistoryDateTime = (
  value: string | null,
) => {
  if (!value) {
    return '-';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
};

      const transactionKey = (item: CashTransaction) =>
  `${item.sourceType}:${item.sourceId}`;

const getClassificationMethod = (
  item: CashTransaction,
) => {
  if (item.isManuallyMapped) {
    return 'Manual';
  }

  if (
    item.paymentCategory === 'UNCLASSIFIED'
  ) {
    return 'Not Classified';
  }

  return 'Automatic';
};

const getCategoryClass = (
  category: PaymentCategory,
) => {
  switch (category) {
    case 'CASH':
      return 'bg-green-100 text-green-800';

    case 'COMPANY_ACCOUNT':
      return 'bg-blue-100 text-blue-800';

    default:
      return 'bg-orange-100 text-orange-800';
  }
};

const getApprovalClass = (
  status: string | null,
) => {
  switch (status) {
    case 'APPROVED':
      return 'bg-green-100 text-green-800';

    case 'PENDING':
      return 'bg-orange-100 text-orange-800';

    default:
      return 'bg-gray-100 text-gray-700';
  }
};

export default function CashManagementPage() {
  const [summary, setSummary] =
    useState<CashSummary>(emptySummary);

  const [transactions, setTransactions] =
    useState<CashTransaction[]>([]);

  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [error, setError] = useState('');

  const [canClassify, setCanClassify] =
  useState(false);

  const [selectedTransactionKeys, setSelectedTransactionKeys] =
  useState<string[]>([]);

const maxBulkSelection = 500;

  const [
  classificationTransaction,
  setClassificationTransaction,
] = useState<CashTransaction | null>(null);

const [
  classificationForm,
  setClassificationForm,
] = useState<ClassificationForm>(
  emptyClassificationForm,
);

const [
  classificationSaving,
  setClassificationSaving,
] = useState(false);

const [
  classificationError,
  setClassificationError,
] = useState('');

const [
  historyTransaction,
  setHistoryTransaction,
] = useState<CashTransaction | null>(null);

const [
  classificationHistory,
  setClassificationHistory,
] = useState<ClassificationHistoryResponse | null>(
  null,
);

const [
  historyLoading,
  setHistoryLoading,
] = useState(false);

const [
  historyError,
  setHistoryError,
] = useState('');

const [
  bulkClassificationOpen,
  setBulkClassificationOpen,
] = useState(false);

const [
  bulkClassificationTransactions,
  setBulkClassificationTransactions,
] = useState<CashTransaction[]>([]);

const [
  bulkClassificationPreview,
  setBulkClassificationPreview,
] = useState<BulkClassificationPreview | null>(
  null,
);

const [
  bulkOverwriteConfirmed,
  setBulkOverwriteConfirmed,
] = useState(false);

const [
  bulkPreviewFormSignature,
  setBulkPreviewFormSignature,
] = useState('');

const [
  classificationCompanySearch,
  setClassificationCompanySearch,
] = useState('');

const [
  classificationBankSearch,
  setClassificationBankSearch,
] = useState('');

const [financialCompanies, setFinancialCompanies] =
  useState<FinancialCompany[]>([]);

const [financialBankAccounts, setFinancialBankAccounts] =
  useState<FinancialBankAccount[]>([]);

  const [category, setCategory] =
  useState<CategoryFilter>('ALL');
  const [paymentMode, setPaymentMode] = useState('ALL');
  const [direction, setDirection] = useState('ALL');
  const [source, setSource] = useState('ALL');
  const [employee, setEmployee] = useState('ALL');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [search, setSearch] = useState('');

  const [companyFilter, setCompanyFilter] =
  useState('ALL');

const [bankAccountFilter, setBankAccountFilter] =
  useState('ALL');

const [approvalFilter, setApprovalFilter] =
  useState('ALL');

const [paymentStatusFilter, setPaymentStatusFilter] =
  useState('ALL');

const [expenseStatusFilter, setExpenseStatusFilter] =
  useState('ALL');

const [classificationFilter, setClassificationFilter] =
  useState('ALL');

const [expenseApprovalFilter, setExpenseApprovalFilter] =
  useState('ALL');
  const [page, setPage] = useState(1);

  const pageSize = 50;

  const loadTransactions = async () => {
    setLoading(true);
    setError('');
    setSelectedTransactionKeys([]);

    try {
      const token = localStorage.getItem('token');
      const user = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      const roles = Array.isArray(user?.roles)
        ? user.roles
        : [];

      const allowed = [
        'OWNER',
        'ACCOUNT_MANAGER',
        'PAYMENT_MANAGER',
      ].some((role) => roles.includes(role));

      setAuthorized(allowed && Boolean(token));

setCanClassify(
  Boolean(token) &&
    (
      roles.includes('OWNER') ||
      roles.includes('ACCOUNT_MANAGER')
    ),
);

      if (!allowed || !token) {
        setSummary(emptySummary);
        setTransactions([]);
        setFinancialCompanies([]);
setFinancialBankAccounts([]);
        setError('You do not have access to Cash Management.');
        return;
      }

      const requestConfig = {
  headers: {
    Authorization: `Bearer ${token}`,
  },
};

const [
  res,
  companiesRes,
  bankAccountsRes,
] = await Promise.all([
  axios.get(
    `${API_BASE_URL}/project/cash-management/transactions`,
    requestConfig,
  ),

  axios.get(
    `${API_BASE_URL}/project/cash-management/companies`,
    requestConfig,
  ),

  axios.get(
    `${API_BASE_URL}/project/cash-management/bank-accounts`,
    requestConfig,
  ),
]);

setFinancialCompanies(
  Array.isArray(companiesRes.data)
    ? companiesRes.data
    : [],
);

setFinancialBankAccounts(
  Array.isArray(bankAccountsRes.data)
    ? bankAccountsRes.data
    : [],
);

      setSummary({
        ...emptySummary,
        ...res.data?.summary,
      });

      setTransactions(
        Array.isArray(res.data?.transactions)
          ? res.data.transactions
          : [],
      );

      setPage(1);
    } catch (err: any) {
      console.error(err);
      setSummary(emptySummary);
      setTransactions([]);
      setFinancialCompanies([]);
setFinancialBankAccounts([]);
setCanClassify(false);

      setError(
        err?.response?.data?.message ||
          'Unable to load cash transactions.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTransactions();
  }, []);

  const categoryTransactions = useMemo(() => {
  if (category === 'ALL') {
    return transactions;
  }

  return transactions.filter(
    (item) =>
      (item.paymentCategory || 'UNCLASSIFIED') ===
      category,
  );
}, [transactions, category]);

  const paymentModes = useMemo(() => Array.from(new Set(
    categoryTransactions.map((item) => item.paymentMode?.trim() || ''),
  )).sort(), [categoryTransactions]);

  const employees = useMemo(() => {
    const map = new Map<string, string>();

    categoryTransactions.forEach((item) => {
      const key = employeeKey(item);

      const name =
        item.employeeName ||
        (item.employeeId
          ? `User #${item.employeeId}`
          : 'Not recorded');

      if (!map.has(key) || item.employeeName) {
        map.set(key, name);
      }
    });

    return Array.from(map.entries()).sort(
      (a, b) => a[1].localeCompare(b[1]),
    );
  }, [categoryTransactions]);

  const paymentStatuses = useMemo(
  () =>
    Array.from(
      new Set(
        transactions.map(
          (item) =>
            item.paymentStatus?.trim() || '',
        ),
      ),
    ).sort(),
  [transactions],
);

const expenseStatuses = useMemo(
  () =>
    Array.from(
      new Set(
        transactions
          .filter((item) =>
            [
              'ACCOUNT_EXPENSE',
              'CONTRACTOR_OUTSTANDING_EXPENSE',
            ].includes(item.sourceType),
          )
          .map(
            (item) =>
              item.expenseStatus?.trim() || '',
          ),
      ),
    ).sort(),
  [transactions],
);

const filterBankAccounts = useMemo(
  () =>
    financialBankAccounts.filter(
      (account) =>
        companyFilter === 'ALL' ||
        String(account.companyId) ===
          companyFilter,
    ),
  [financialBankAccounts, companyFilter],
);

const classificationCompanies = useMemo(() => {
  const query =
    classificationCompanySearch
      .trim()
      .toLowerCase();

  return financialCompanies.filter(
    (company) => {
      const isSelected =
        String(company.id) ===
        classificationForm.companyId;

      if (isSelected) {
        return true;
      }

      if (
        !company.isFinancialEntity ||
        !company.isActive ||
        company.isHidden
      ) {
        return false;
      }

      if (!query) {
        return true;
      }

      return [
        company.companyName,
        company.legalName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    },
  );
}, [
  financialCompanies,
  classificationCompanySearch,
  classificationForm.companyId,
]);

const classificationBankAccounts = useMemo(() => {
  const query =
    classificationBankSearch
      .trim()
      .toLowerCase();

  return financialBankAccounts.filter(
    (account) => {
      if (
        String(account.companyId) !==
        classificationForm.companyId
      ) {
        return false;
      }

      const isSelected =
        String(account.id) ===
        classificationForm.bankAccountId;

      if (isSelected) {
        return true;
      }

      if (!account.availableForMapping) {
        return false;
      }

      if (!query) {
        return true;
      }

      return [
        account.displayName,
        account.bankName,
        account.maskedAccountNumber,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query);
    },
  );
}, [
  financialBankAccounts,
  classificationForm.companyId,
  classificationForm.bankAccountId,
  classificationBankSearch,
]);

const classificationFormSignature =
  JSON.stringify({
    classification:
      classificationForm.classification,

    companyId:
      classificationForm.companyId || null,

    bankAccountId:
      classificationForm.classification ===
      'COMPANY_ACCOUNT'
        ? classificationForm.bankAccountId ||
          null
        : null,

    remarks:
      classificationForm.remarks.trim() ||
      null,
  });

const bulkPreviewIsCurrent =
  Boolean(bulkClassificationPreview) &&
  bulkPreviewFormSignature ===
    classificationFormSignature;

useEffect(() => {
  setBulkClassificationPreview(null);
  setBulkOverwriteConfirmed(false);
  setBulkPreviewFormSignature('');
}, [classificationFormSignature]);

  const invalidDateRange =
    Boolean(fromDate && toDate && fromDate > toDate);

  const filteredTransactions = useMemo(() => {
    if (invalidDateRange) return [];

    const query = search.trim().toLowerCase();

    return categoryTransactions.filter((item) => {

        if (
  companyFilter !== 'ALL' &&
  String(item.companyId ?? 'NONE') !==
    companyFilter
) {
  return false;
}

if (
  bankAccountFilter !== 'ALL' &&
  String(item.bankAccountId ?? 'NONE') !==
    bankAccountFilter
) {
  return false;
}

if (
  approvalFilter !== 'ALL' &&
  (item.effectiveApprovalStatus || '') !==
    approvalFilter
) {
  return false;
}

if (
  paymentStatusFilter !== 'ALL' &&
  (item.paymentStatus?.trim() || '') !==
    paymentStatusFilter
) {
  return false;
}

const isExpense = [
  'ACCOUNT_EXPENSE',
  'CONTRACTOR_OUTSTANDING_EXPENSE',
].includes(item.sourceType);

if (expenseStatusFilter !== 'ALL') {
  if (
    !isExpense ||
    (item.expenseStatus?.trim() || '') !==
      expenseStatusFilter
  ) {
    return false;
  }
}

if (
  classificationFilter === 'MANUAL' &&
  !item.isManuallyMapped
) {
  return false;
}

if (
  classificationFilter === 'AUTOMATIC' &&
  (
    item.isManuallyMapped ||
    item.paymentCategory === 'UNCLASSIFIED'
  )
) {
  return false;
}

if (
  classificationFilter === 'NOT_MAPPED' &&
  item.isManuallyMapped
) {
  return false;
}

if (expenseApprovalFilter !== 'ALL') {
  if (!isExpense) {
    return false;
  }

  const expenseStatus =
    String(item.expenseStatus || '')
      .trim()
      .toUpperCase();

  const approvalStatus =
    String(item.effectiveApprovalStatus || '')
      .trim()
      .toUpperCase();

  if (
    expenseApprovalFilter ===
      'APPROVED_UNPAID' &&
    !(
      approvalStatus === 'APPROVED' &&
      expenseStatus === 'UNPAID'
    )
  ) {
    return false;
  }

  if (
    expenseApprovalFilter ===
      'PENDING_UNPAID' &&
    !(
      approvalStatus === 'PENDING' &&
      expenseStatus === 'UNPAID'
    )
  ) {
    return false;
  }
}

      if (paymentMode !== 'ALL' && (item.paymentMode?.trim() || '') !== paymentMode) return false;
      if (
        direction !== 'ALL' &&
        item.direction !== direction
      ) {
        return false;
      }

      if (
        source !== 'ALL' &&
        item.sourceType !== source
      ) {
        return false;
      }

      if (
        employee !== 'ALL' &&
        employeeKey(item) !== employee
      ) {
        return false;
      }

      const date = dateKey(item.transactionDate);

      if (fromDate && (!date || date < fromDate)) {
        return false;
      }

      if (toDate && (!date || date > toDate)) {
        return false;
      }

      if (query) {
        const text = [
          item.sourceId,
          item.projectId,
          item.employeeName,
          item.employeeId,
          item.description,
          item.paymentMode,
          item.amount,
          sourceLabels[item.sourceType],
          item.companyName,
item.bankAccountName,
item.maskedAccountNumber,
item.originalCompanyName,
item.originalBankName,
item.effectiveApprovalStatus,
item.paymentStatus,
item.expenseStatus,
item.expenseHead,
item.expenseType,
item.branchName,
item.mappingRemarks,
item.mappedByName,
item.classificationReason,
item.relatedInstallmentId,
        ]
          .filter((value) => value != null)
          .join(' ')
          .toLowerCase();

        if (!text.includes(query)) return false;
      }

      return true;
    });
 }, [
  categoryTransactions,
  paymentMode,
  direction,
  source,
  employee,
  fromDate,
  toDate,
  search,
  invalidDateRange,
  companyFilter,
  bankAccountFilter,
  approvalFilter,
  paymentStatusFilter,
  expenseStatusFilter,
  classificationFilter,
  expenseApprovalFilter,
]);

  const filteredSummary = useMemo(() => {
  let received = 0;
  let spent = 0;

  let pendingReceived = 0;
  let pendingSpent = 0;

  let approvedCount = 0;
  let pendingCount = 0;

  let approvedUnpaidExpenses = 0;
  let pendingUnpaidExpenses = 0;

  let outstandingContractorExpenses = 0;

  filteredTransactions.forEach((item) => {
    const amount = Number(item.amount || 0);

    const isApproved =
      item.isIncludedInApprovedBalance === true;

    const isPending =
      item.effectiveApprovalStatus === 'PENDING';

    const isExpense = [
      'ACCOUNT_EXPENSE',
      'CONTRACTOR_OUTSTANDING_EXPENSE',
    ].includes(item.sourceType);

    const isUnpaid =
      item.expenseStatus === 'UNPAID';

    if (isApproved) {
      approvedCount += 1;

      if (item.direction === 'INCOMING') {
        received += amount;
      } else {
        spent += amount;
      }

      if (isExpense && isUnpaid) {
        approvedUnpaidExpenses += amount;
      }

      if (item.isOutstandingContractorExpense) {
        outstandingContractorExpenses += amount;
      }
    } else if (isPending) {
      pendingCount += 1;

      if (item.direction === 'INCOMING') {
        pendingReceived += amount;
      } else {
        pendingSpent += amount;
      }

      if (isExpense && isUnpaid) {
        pendingUnpaidExpenses += amount;
      }
    }
  });

  return {
    received,
    spent,
    net: received - spent,

    pendingReceived,
    pendingSpent,
    pendingNet: pendingReceived - pendingSpent,

    approvedCount,
    pendingCount,

    approvedUnpaidExpenses,
    pendingUnpaidExpenses,

    outstandingContractorExpenses,
  };
}, [filteredTransactions]);

const overallCategorySummary = useMemo(() => {
  let approvedIncoming = 0;
  let approvedOutgoing = 0;

  let pendingIncoming = 0;
  let pendingOutgoing = 0;

  categoryTransactions.forEach((item) => {
    const amount = Number(item.amount || 0);

    if (item.isIncludedInApprovedBalance === true) {
      if (item.direction === 'INCOMING') {
        approvedIncoming += amount;
      } else {
        approvedOutgoing += amount;
      }
    } else if (
      item.effectiveApprovalStatus === 'PENDING'
    ) {
      if (item.direction === 'INCOMING') {
        pendingIncoming += amount;
      } else {
        pendingOutgoing += amount;
      }
    }
  });

  return {
    approvedIncoming,
    approvedOutgoing,

    approvedNet:
      approvedIncoming - approvedOutgoing,

    pendingIncoming,
    pendingOutgoing,

    pendingNet:
      pendingIncoming - pendingOutgoing,
  };
}, [categoryTransactions]);

const financialBalanceSummaries = useMemo(() => {
  type BalanceTotals = {
    approvedIncoming: number;
    approvedOutgoing: number;
    pendingIncoming: number;
    pendingOutgoing: number;
    transactionCount: number;
  };

  const createTotals = (): BalanceTotals => ({
    approvedIncoming: 0,
    approvedOutgoing: 0,
    pendingIncoming: 0,
    pendingOutgoing: 0,
    transactionCount: 0,
  });

  const companyTotals =
    new Map<number, BalanceTotals>();

  const bankTotals =
    new Map<number, BalanceTotals>();

  const addTransaction = (
    totals: BalanceTotals,
    item: CashTransaction,
  ) => {
    const amount = Number(item.amount || 0);

    totals.transactionCount += 1;

    if (
      item.isIncludedInApprovedBalance === true
    ) {
      if (item.direction === 'INCOMING') {
        totals.approvedIncoming += amount;
      } else {
        totals.approvedOutgoing += amount;
      }
    } else if (
      item.effectiveApprovalStatus === 'PENDING'
    ) {
      if (item.direction === 'INCOMING') {
        totals.pendingIncoming += amount;
      } else {
        totals.pendingOutgoing += amount;
      }
    }
  };

  transactions.forEach((item) => {
    if (item.companyId != null) {
      const companyId = Number(item.companyId);

      if (!companyTotals.has(companyId)) {
        companyTotals.set(
          companyId,
          createTotals(),
        );
      }

      addTransaction(
        companyTotals.get(companyId)!,
        item,
      );
    }

    if (
      item.paymentCategory === 'COMPANY_ACCOUNT' &&
      item.bankAccountId != null
    ) {
      const bankAccountId =
        Number(item.bankAccountId);

      if (!bankTotals.has(bankAccountId)) {
        bankTotals.set(
          bankAccountId,
          createTotals(),
        );
      }

      addTransaction(
        bankTotals.get(bankAccountId)!,
        item,
      );
    }
  });

  const companies = financialCompanies
    .filter(
      (company) => company.isFinancialEntity,
    )
    .map((company) => {
      const totals =
        companyTotals.get(Number(company.id)) ||
        createTotals();

      return {
        ...company,
        ...totals,

        approvedNet:
          totals.approvedIncoming -
          totals.approvedOutgoing,

        pendingNet:
          totals.pendingIncoming -
          totals.pendingOutgoing,
      };
    });

  const bankAccounts =
    financialBankAccounts.map((account) => {
      const totals =
        bankTotals.get(Number(account.id)) ||
        createTotals();

      return {
        ...account,
        ...totals,

        approvedNet:
          totals.approvedIncoming -
          totals.approvedOutgoing,

        pendingNet:
          totals.pendingIncoming -
          totals.pendingOutgoing,
      };
    });

  return {
    companies,
    bankAccounts,
  };
}, [
  transactions,
  financialCompanies,
  financialBankAccounts,
]);

  useEffect(() => {
  setPage(1);
}, [
  category,
  paymentMode,
  direction,
  source,
  employee,
  fromDate,
  toDate,
  search,
  companyFilter,
  bankAccountFilter,
  approvalFilter,
  paymentStatusFilter,
  expenseStatusFilter,
  classificationFilter,
  expenseApprovalFilter,
]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredTransactions.length / pageSize),
  );

  const currentPage = Math.min(page, totalPages);

  const visibleTransactions =
    filteredTransactions.slice(
      (currentPage - 1) * pageSize,
      currentPage * pageSize,
    );

    const selectedKeySet = useMemo(
  () => new Set(selectedTransactionKeys),
  [selectedTransactionKeys],
);

const selectedTransactions = useMemo(
  () =>
    transactions.filter((item) =>
      selectedKeySet.has(
        transactionKey(item),
      ),
    ),
  [transactions, selectedKeySet],
);

const selectedFilteredCount = useMemo(
  () =>
    filteredTransactions.filter((item) =>
      selectedKeySet.has(
        transactionKey(item),
      ),
    ).length,
  [filteredTransactions, selectedKeySet],
);

const allVisibleSelected =
  visibleTransactions.length > 0 &&
  visibleTransactions.every((item) =>
    selectedKeySet.has(
      transactionKey(item),
    ),
  );

const allFilteredSelected =
  filteredTransactions.length > 0 &&
  filteredTransactions.every((item) =>
    selectedKeySet.has(
      transactionKey(item),
    ),
  );

const selectedTransactionSummary =
  useMemo(() => {
    let approvedIncoming = 0;
    let approvedOutgoing = 0;

    let pendingIncoming = 0;
    let pendingOutgoing = 0;

    let manuallyMappedCount = 0;

    selectedTransactions.forEach((item) => {
      const amount = Number(item.amount || 0);

      if (item.isManuallyMapped) {
        manuallyMappedCount += 1;
      }

      if (
        item.isIncludedInApprovedBalance === true
      ) {
        if (item.direction === 'INCOMING') {
          approvedIncoming += amount;
        } else {
          approvedOutgoing += amount;
        }
      } else if (
        item.effectiveApprovalStatus === 'PENDING'
      ) {
        if (item.direction === 'INCOMING') {
          pendingIncoming += amount;
        } else {
          pendingOutgoing += amount;
        }
      }
    });

    return {
      approvedIncoming,
      approvedOutgoing,
      pendingIncoming,
      pendingOutgoing,
      manuallyMappedCount,
    };
  }, [selectedTransactions]);

  const clearFilters = () => {
  setDirection('ALL');
  setPaymentMode('ALL');
  setSource('ALL');
  setEmployee('ALL');
  setFromDate('');
  setToDate('');
  setSearch('');

  setCompanyFilter('ALL');
  setBankAccountFilter('ALL');
  setApprovalFilter('ALL');
  setPaymentStatusFilter('ALL');
  setExpenseStatusFilter('ALL');
  setClassificationFilter('ALL');
  setExpenseApprovalFilter('ALL');

  setPage(1);
};

const toggleTransactionSelection = (
  item: CashTransaction,
) => {
  if (!canClassify || classificationSaving) {
    return;
  }

  const key = transactionKey(item);

  if (selectedKeySet.has(key)) {
    setSelectedTransactionKeys(
      (previous) =>
        previous.filter(
          (value) => value !== key,
        ),
    );

    return;
  }

  if (
    selectedTransactionKeys.length >=
    maxBulkSelection
  ) {
    window.alert(
      `A maximum of ${maxBulkSelection} transactions can be selected at once.`,
    );

    return;
  }

  setSelectedTransactionKeys(
    (previous) => {
      if (
        previous.includes(key) ||
        previous.length >= maxBulkSelection
      ) {
        return previous;
      }

      return [...previous, key];
    },
  );
};

const toggleTransactionGroup = (
  items: CashTransaction[],
) => {
  if (
    !canClassify ||
    classificationSaving ||
    !items.length
  ) {
    return;
  }

  const keys = Array.from(
    new Set(
      items.map(transactionKey),
    ),
  );

  const allSelected = keys.every(
    (key) => selectedKeySet.has(key),
  );

  if (allSelected) {
    const removing = new Set(keys);

    setSelectedTransactionKeys(
      (previous) =>
        previous.filter(
          (key) => !removing.has(key),
        ),
    );

    return;
  }

  const nextSelection = Array.from(
    new Set([
      ...selectedTransactionKeys,
      ...keys,
    ]),
  );

  if (
    nextSelection.length >
    maxBulkSelection
  ) {
    window.alert(
      `This selection would exceed the maximum of ${maxBulkSelection} transactions. Apply narrower filters or select fewer transactions.`,
    );

    return;
  }

  setSelectedTransactionKeys(
    nextSelection,
  );
};

const clearTransactionSelection = () => {
  setSelectedTransactionKeys([]);
};

const getHistoryCompanyName = (
  companyId: number | null,
) => {
  if (companyId == null) {
    return 'Not assigned';
  }

  const company = financialCompanies.find(
    (item) =>
      Number(item.id) === Number(companyId),
  );

  return (
    company?.companyName ||
    `Company #${companyId}`
  );
};

const getHistoryBankAccountName = (
  bankAccountId: number | null,
) => {
  if (bankAccountId == null) {
    return 'Not assigned';
  }

  const account =
    financialBankAccounts.find(
      (item) =>
        Number(item.id) ===
        Number(bankAccountId),
    );

  return (
    account?.displayName ||
    `Bank Account #${bankAccountId}`
  );
};

const openClassificationHistory = async (
  item: CashTransaction,
) => {
  if (
    !authorized ||
    historyLoading ||
    classificationSaving
  ) {
    return;
  }

  setHistoryTransaction(item);
  setClassificationHistory(null);
  setHistoryError('');

  const token =
    localStorage.getItem('token');

  if (!token) {
    setHistoryError(
      'Your session has expired. Please log in again.',
    );

    return;
  }

  setHistoryLoading(true);

  try {
    const response =
      await axios.get<ClassificationHistoryResponse>(
        `${API_BASE_URL}/project/cash-management/mapping-history`,
        {
          params: {
            sourceType: item.sourceType,
            sourceId: item.sourceId,
          },

          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

    const data = response.data;

    if (
      !data ||
      data.sourceType !== item.sourceType ||
      Number(data.sourceId) !==
        Number(item.sourceId) ||
      !Array.isArray(data.history)
    ) {
      throw new Error(
        'Invalid classification history response.',
      );
    }

    setClassificationHistory(data);
  } catch (err: any) {
    const message =
      err?.response?.data?.message;

    setHistoryError(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string'
          ? message
          : err?.message ||
            'Unable to load classification history.',
    );
  } finally {
    setHistoryLoading(false);
  }
};

const closeClassificationHistory = () => {
  if (historyLoading) {
    return;
  }

  setHistoryTransaction(null);
  setClassificationHistory(null);
  setHistoryError('');
};

const openBulkClassification = () => {
  if (
    !canClassify ||
    classificationSaving ||
    !selectedTransactions.length
  ) {
    return;
  }

  if (
    selectedTransactions.length >
    maxBulkSelection
  ) {
    window.alert(
      `A maximum of ${maxBulkSelection} transactions can be classified at once.`,
    );

    return;
  }

  setClassificationTransaction(null);

  setBulkClassificationTransactions(
    [...selectedTransactions],
  );

  setClassificationForm({
    ...emptyClassificationForm,
  });

  setClassificationError('');
  setClassificationCompanySearch('');
  setClassificationBankSearch('');

  setBulkClassificationPreview(null);
  setBulkOverwriteConfirmed(false);
  setBulkPreviewFormSignature('');

  setBulkClassificationOpen(true);
};

const getBulkClassificationPayload = () => ({
  transactions:
    bulkClassificationTransactions.map(
      (item) => ({
        sourceType: item.sourceType,
        sourceId: item.sourceId,
      }),
    ),

  classification:
    classificationForm.classification,

  companyId:
    classificationForm.companyId
      ? Number(
          classificationForm.companyId,
        )
      : null,

  bankAccountId:
    classificationForm.classification ===
      'COMPANY_ACCOUNT' &&
    classificationForm.bankAccountId
      ? Number(
          classificationForm.bankAccountId,
        )
      : null,

  remarks:
    classificationForm.remarks.trim() ||
    null,
});

const previewBulkClassification =
  async () => {
    if (
      !canClassify ||
      !bulkClassificationOpen ||
      classificationSaving ||
      !bulkClassificationTransactions.length
    ) {
      return;
    }

    setClassificationError('');
    setBulkClassificationPreview(null);
    setBulkOverwriteConfirmed(false);
    setBulkPreviewFormSignature('');

    const validationError =
      validateClassificationForm(
        classificationForm,
      );

    if (validationError) {
      setClassificationError(
        validationError,
      );

      return;
    }

    const token =
      localStorage.getItem('token');

    if (!token) {
      setClassificationError(
        'Your session has expired. Please log in again.',
      );

      return;
    }

    setClassificationSaving(true);

    try {
      const response =
        await axios.post<BulkClassificationPreview>(
          `${API_BASE_URL}/project/cash-management/bulk-map-transactions`,
          {
            ...getBulkClassificationPayload(),
            previewOnly: true,
          },
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );

      const preview = response.data;

      if (
        !preview.success ||
        !preview.previewOnly ||
        !preview.previewFingerprint ||
        !Array.isArray(preview.results) ||
        preview.uniqueTransactionCount !==
          bulkClassificationTransactions.length
      ) {
        throw new Error(
          'Invalid bulk classification preview.',
        );
      }

      setBulkClassificationPreview(
        preview,
      );

      setBulkPreviewFormSignature(
        classificationFormSignature,
      );
    } catch (err: any) {
      const message =
        err?.response?.data?.message;

      setClassificationError(
        Array.isArray(message)
          ? message.join(', ')
          : typeof message === 'string'
            ? message
            : err?.message ||
              'Unable to preview bulk classification.',
      );
    } finally {
      setClassificationSaving(false);
    }
  };

  const saveBulkClassification =
  async () => {
    if (
      !canClassify ||
      !bulkClassificationOpen ||
      classificationSaving ||
      !bulkClassificationPreview ||
      !bulkPreviewIsCurrent
    ) {
      return;
    }

    setClassificationError('');

    if (
      bulkClassificationPreview.totalChanged === 0
    ) {
      setClassificationError(
        'There are no classification changes to save.',
      );

      return;
    }

    if (
      bulkClassificationPreview.requiresOverwriteConfirmation &&
      !bulkOverwriteConfirmed
    ) {
      setClassificationError(
        'Confirm overwriting existing classifications before continuing.',
      );

      return;
    }

    const validationError =
      validateClassificationForm(
        classificationForm,
      );

    if (validationError) {
      setClassificationError(
        validationError,
      );

      return;
    }

    const token =
      localStorage.getItem('token');

    if (!token) {
      setClassificationError(
        'Your session has expired. Please log in again.',
      );

      return;
    }

    setClassificationSaving(true);

    try {
      const response = await axios.post(
        `${API_BASE_URL}/project/cash-management/bulk-map-transactions`,
        {
          ...getBulkClassificationPayload(),

          previewOnly: false,

          previewFingerprint:
            bulkClassificationPreview.previewFingerprint,

          confirmOverwrite:
            bulkOverwriteConfirmed,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (response.data?.success !== true) {
        throw new Error(
          'Bulk classification was not confirmed by the server.',
        );
      }

      setBulkClassificationOpen(false);
      setBulkClassificationTransactions([]);
      setBulkClassificationPreview(null);
      setBulkOverwriteConfirmed(false);
      setBulkPreviewFormSignature('');

      setClassificationForm({
        ...emptyClassificationForm,
      });

      setClassificationCompanySearch('');
      setClassificationBankSearch('');

      clearTransactionSelection();

      await loadTransactions();
    } catch (err: any) {
      const data = err?.response?.data;

      setBulkClassificationPreview(null);
      setBulkOverwriteConfirmed(false);
      setBulkPreviewFormSignature('');

      if (
        data?.previewRequired ||
        data?.confirmationRequired ||
        data?.message?.previewRequired ||
        data?.message?.confirmationRequired
      ) {
        setClassificationError(
          'Transaction information or existing classifications have changed. Generate a fresh preview and review it before saving.',
        );
      } else {
        const message = data?.message;

        setClassificationError(
          Array.isArray(message)
            ? message.join(', ')
            : typeof message === 'string'
              ? message
              : 'Unable to confirm bulk classification. Generate a fresh preview before retrying.',
        );
      }
    } finally {
      setClassificationSaving(false);
    }
  };

const openClassification = (
  item: CashTransaction,
) => {
  if (!canClassify || classificationSaving) {
    return;
  }

  setBulkClassificationOpen(false);
setBulkClassificationTransactions([]);
setBulkClassificationPreview(null);
setBulkOverwriteConfirmed(false);
setBulkPreviewFormSignature('');

  setClassificationError('');
  setClassificationCompanySearch('');
  setClassificationBankSearch('');

  setClassificationForm({
    classification:
      item.paymentCategory ||
      'UNCLASSIFIED',

    companyId:
      item.companyId != null
        ? String(item.companyId)
        : '',

    bankAccountId:
      item.paymentCategory ===
        'COMPANY_ACCOUNT' &&
      item.bankAccountId != null
        ? String(item.bankAccountId)
        : '',

    remarks: item.mappingRemarks || '',
  });

  setClassificationTransaction(item);
};

const closeClassification = () => {
  if (classificationSaving) {
    return;
  }

  setClassificationTransaction(null);
  setBulkClassificationOpen(false);
setBulkClassificationTransactions([]);
setBulkClassificationPreview(null);
setBulkOverwriteConfirmed(false);
setBulkPreviewFormSignature('');

  setClassificationForm({
    ...emptyClassificationForm,
  });

  setClassificationError('');
  setClassificationCompanySearch('');
  setClassificationBankSearch('');
};

const validateClassificationForm = (
  form: ClassificationForm,
) => {
  if (
    ![
      'CASH',
      'COMPANY_ACCOUNT',
      'UNCLASSIFIED',
    ].includes(form.classification)
  ) {
    return 'Select a valid classification.';
  }

  if (
    form.classification ===
      'COMPANY_ACCOUNT' &&
    !form.companyId
  ) {
    return 'Select a financial company.';
  }

  if (
    form.classification ===
      'COMPANY_ACCOUNT' &&
    !form.bankAccountId
  ) {
    return 'Select an official bank account.';
  }

  if (form.companyId) {
    const company = financialCompanies.find(
      (item) =>
        String(item.id) === form.companyId,
    );

    if (
      !company ||
      !company.isFinancialEntity ||
      !company.isActive ||
      company.isHidden
    ) {
      return 'The selected financial company is unavailable.';
    }
  }

  if (
    form.classification ===
    'COMPANY_ACCOUNT'
  ) {
    const account = financialBankAccounts.find(
      (item) =>
        String(item.id) ===
        form.bankAccountId,
    );

    if (
      !account ||
      !account.availableForMapping ||
      String(account.companyId) !==
        form.companyId
    ) {
      return 'Select an available bank account belonging to the selected company.';
    }
  }

  if (form.remarks.trim().length > 2000) {
    return 'Remarks cannot exceed 2000 characters.';
  }

  return '';
};

const saveClassification = async () => {
  if (
    !canClassify ||
    !classificationTransaction ||
    classificationSaving
  ) {
    return;
  }

  setClassificationError('');

  const validationError =
    validateClassificationForm(
      classificationForm,
    );

  if (validationError) {
    setClassificationError(validationError);
    return;
  }

  const token =
    localStorage.getItem('token');

  if (!token) {
    setClassificationError(
      'Your session has expired. Please log in again.',
    );

    return;
  }

  const payload = {
    sourceType:
      classificationTransaction.sourceType,

    sourceId:
      classificationTransaction.sourceId,

    classification:
      classificationForm.classification,

    companyId:
      classificationForm.companyId
        ? Number(
            classificationForm.companyId,
          )
        : null,

    bankAccountId:
      classificationForm.classification ===
        'COMPANY_ACCOUNT' &&
      classificationForm.bankAccountId
        ? Number(
            classificationForm.bankAccountId,
          )
        : null,

    remarks:
      classificationForm.remarks.trim() ||
      null,
  };

  if (
    classificationTransaction.isManuallyMapped
  ) {
    const confirmed = window.confirm(
      'This transaction already has a manual classification. Do you want to save the selected classification? Any changes will be recorded in classification history.',
    );

    if (!confirmed) {
      return;
    }
  }

  setClassificationSaving(true);

  try {
    await axios.post(
      `${API_BASE_URL}/project/cash-management/map-transaction`,
      payload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    setClassificationTransaction(null);

    setClassificationForm({
      ...emptyClassificationForm,
    });

    setClassificationCompanySearch('');
    setClassificationBankSearch('');

    await loadTransactions();
  } catch (err: any) {
    const message =
      err?.response?.data?.message;

    setClassificationError(
      Array.isArray(message)
        ? message.join(', ')
        : typeof message === 'string'
          ? message
          : 'Unable to save transaction classification.',
    );
  } finally {
    setClassificationSaving(false);
  }
};

  const downloadCsv = () => {
    const escapeCsv = (value: unknown) => {
      let text = String(value ?? '');

      if (
        typeof value === 'string' &&
        /^[\s]*[=+\-@]/.test(text)
      ) {
        text = "'" + text;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const headers = [
  'Transaction Date',
  'Direction',
  'Source',
  'Source ID',
  'Project ID',
  'Related Installment ID',
  'Amount',

  'Payment Category',
  'Payment Mode',

  'Financial Company ID',
  'Financial Company',
  'Bank Account ID',
  'Bank Account',
  'Masked Account Number',

  'Original Company',
  'Original Bank',

  'Effective Approval Status',
  'Original Approval Status',
  'Payment Status',
  'Expense Status',

  'Included in Approved Balance',
  'Outstanding Contractor Expense',

  'Expense Type',
  'Expense Head',
  'Branch',

  'Employee ID',
  'Recorded By / Confirmed By',

  'Classification Method',
  'Classification Reason',
  'Classification Remarks',
  'Mapped By',
  'Mapped At',

  'Receipt Coverage Warning',
  'Description',
];

const rows = filteredTransactions.map(
  (item) => [
    formatDate(item.transactionDate),
    item.direction,
    sourceLabels[item.sourceType] ||
      item.sourceType,
    item.sourceId,
    item.projectId,
    item.relatedInstallmentId,
    item.amount,

    categoryLabels[
      item.paymentCategory ||
        'UNCLASSIFIED'
    ],
    item.paymentMode,

    item.companyId,
    item.companyName,
    item.bankAccountId,
    item.bankAccountName,
    item.maskedAccountNumber,

    item.originalCompanyName,
    item.originalBankName,

    item.effectiveApprovalStatus,
    item.originalApprovalStatus,
    item.paymentStatus,
    item.expenseStatus,

    item.isIncludedInApprovedBalance
      ? 'YES'
      : 'NO',

    item.isOutstandingContractorExpense
      ? 'YES'
      : 'NO',

    item.expenseType,
    item.expenseHead,
    item.branchName,

    item.employeeId,
    item.employeeName,

    getClassificationMethod(item),
    item.classificationReason,
    item.mappingRemarks,
    item.mappedByName,
    item.mappedAt,

    item.receiptCoverageWarning,
    item.description,
  ],
);

    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(','))
      .join('\r\n');

    const blob = new Blob(
      ['\uFEFF', csv],
      { type: 'text/csv;charset=utf-8;' },
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `transactions-${category.toLowerCase()}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const inputClass =
    'w-full rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm text-gray-800';

  if (loading) {
    return (
      <div className="rounded-xl bg-white p-6 shadow">
        Loading Cash Management...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="rounded-xl bg-white p-6 shadow">
        <p className="font-semibold text-red-600">
          {error || 'Access denied'}
        </p>

        <Link
          href="/project/accounts"
          className="mt-4 inline-block text-blue-700"
        >
          Back to Accounts
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-5">

      <div className="rounded-2xl bg-white p-5 shadow">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <Link
              href="/project/accounts"
              className="text-sm font-medium text-blue-700"
            >
              ← Back to Accounts
            </Link>

            <h1 className="mt-2 text-2xl font-bold text-gray-800">
              Cash Management
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              Track incoming and outgoing cash and company account transactions
              across company operations.
            </p>
          </div>

          <button
            type="button"
            onClick={loadTransactions}
            className="rounded-lg border border-gray-400 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
          >
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap gap-2 rounded-xl bg-white p-3 shadow-sm">
  {(Object.keys(categoryLabels) as CategoryFilter[]).map(
    (value) => {
      const count =
        value === 'ALL'
          ? transactions.length
          : transactions.filter(
              (item) =>
                (
                  item.paymentCategory ||
                  'UNCLASSIFIED'
                ) === value,
            ).length;

      return (
        <button
          key={value}
          type="button"
          aria-pressed={category === value}
          onClick={() => {
            setCategory(value);
            setPaymentMode('ALL');
            setEmployee('ALL');
            setPage(1);
          }}
          className={`rounded-lg border px-4 py-3 text-sm font-semibold ${
            category === value
              ? 'border-blue-700 bg-blue-700 text-white'
              : 'border-gray-400 bg-white text-gray-700'
          }`}
        >
          {categoryLabels[value]} ({count})
        </button>
      );
    },
  )}
</div>

      <div className="space-y-4">
  <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold text-gray-800">
        {categoryLabels[category]} — Overall Summary
      </h2>

      <span className="text-xs font-medium text-gray-500">
        All dates · Independent of filters
      </span>
    </div>

    <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[
        {
          label: 'Approved Incoming',
          amount: overallCategorySummary.approvedIncoming,
          color: 'text-green-700',
        },
        {
          label: 'Approved Outgoing',
          amount: overallCategorySummary.approvedOutgoing,
          color: 'text-red-700',
        },
        {
          label: 'Net Approved Recorded Balance',
          amount: overallCategorySummary.approvedNet,
          color:
            overallCategorySummary.approvedNet >= 0
              ? 'text-green-700'
              : 'text-red-700',
        },
        {
          label: 'Pending Incoming',
          amount: overallCategorySummary.pendingIncoming,
          color: 'text-orange-700',
        },
        {
          label: 'Pending Outgoing',
          amount: overallCategorySummary.pendingOutgoing,
          color: 'text-orange-700',
        },
        {
          label: 'Net Pending Movement',
          amount: overallCategorySummary.pendingNet,
          color: 'text-gray-700',
        },
      ].map((card) => (
        <div
          key={card.label}
          className="rounded-xl border bg-gray-50 p-4"
        >
          <p className="text-sm font-medium text-gray-600">
            {card.label}
          </p>

          <p className={`mt-2 break-words text-2xl font-bold ${card.color}`}>
            {formatAmount(card.amount)}
          </p>
        </div>
      ))}
    </div>
  </div>

  <div className="rounded-2xl bg-white p-5 shadow-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-bold text-gray-800">
        Filtered Transaction Summary
      </h2>

      <span className="text-xs text-gray-500">
        {filteredTransactions.length} matching transactions
      </span>
    </div>

    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        {
          label: 'Approved Incoming',
          amount: filteredSummary.received,
          color: 'text-green-700',
        },
        {
          label: 'Approved Outgoing',
          amount: filteredSummary.spent,
          color: 'text-red-700',
        },
        {
          label: 'Net Approved Movement',
          amount: filteredSummary.net,
          color:
            filteredSummary.net >= 0
              ? 'text-green-700'
              : 'text-red-700',
        },
        {
          label: 'Pending Incoming',
          amount: filteredSummary.pendingReceived,
          color: 'text-orange-700',
        },
        {
          label: 'Pending Outgoing',
          amount: filteredSummary.pendingSpent,
          color: 'text-orange-700',
        },
        {
          label: 'Net Pending Movement',
          amount: filteredSummary.pendingNet,
          color: 'text-gray-700',
        },
      ].map((card) => (
        <div
          key={card.label}
          className="rounded-xl border p-4"
        >
          <p className="text-sm text-gray-600">
            {card.label}
          </p>

          <p className={`mt-2 break-words text-xl font-bold ${card.color}`}>
            {formatAmount(card.amount)}
          </p>
        </div>
      ))}
    </div>

    <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {[
        {
          label: 'Approved + Unpaid Expenses',
          amount: filteredSummary.approvedUnpaidExpenses,
        },
        {
          label: 'Unapproved + Unpaid Expenses',
          amount: filteredSummary.pendingUnpaidExpenses,
        },
        {
          label: 'Approved Outstanding Contractor Expenses',
          amount: filteredSummary.outstandingContractorExpenses,
        },
      ].map((card) => (
        <div
          key={card.label}
          className="rounded-xl border border-orange-200 bg-orange-50 p-4"
        >
          <p className="text-sm font-medium text-gray-700">
            {card.label}
          </p>

          <p className="mt-2 break-words text-xl font-bold text-orange-800">
            {formatAmount(card.amount)}
          </p>
        </div>
      ))}
    </div>

    <p className="mt-3 text-xs text-gray-500">
      Approved transactions: {filteredSummary.approvedCount}
      {' · '}
      Pending transactions: {filteredSummary.pendingCount}.
      Expense indicators above are subsets of outgoing
      totals and are not additional deductions.
    </p>
  </div>
</div>

     <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-800">
  <strong>Balance Calculation:</strong>

  <p className="mt-1">
    Approved recorded balance is calculated as approved
    incoming transactions minus approved outgoing
    transactions, including approved expenses that are
    unpaid or have no recorded payment status.
  </p>

  <p className="mt-2">
    Pending transactions are displayed separately and
    are not included in approved balances.
  </p>

  <p className="mt-2">
    Cash includes physical cash and transactions through
    non-company accounts. Company Account includes
    transactions classified against official company
    bank accounts. Transactions requiring classification
    remain Unclassified.
  </p>

  <p className="mt-2 font-semibold">
    These figures represent CRM-recorded financial
    activity, not reconciled bank balances or verified
    physical cash holdings.
  </p>
</div>

{(category === 'ALL' ||
  category === 'COMPANY_ACCOUNT') && (
  <div className="space-y-5">
    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-gray-800">
        Company-wise Financial Summary
      </h2>

      <p className="mt-1 text-xs text-gray-500">
        All associated transactions · All dates
        · Independent of filters
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {financialBalanceSummaries.companies.map(
          (company) => (
            <div
              key={company.id}
              className="rounded-xl border p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-gray-800">
                  {company.companyName}
                </h3>

                <span
                  className={`rounded-full px-2 py-1 text-xs font-semibold ${
                    company.isActive &&
                    !company.isHidden
                      ? 'bg-green-100 text-green-700'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {company.isActive &&
                  !company.isHidden
                    ? 'ACTIVE'
                    : 'INACTIVE'}
                </span>
              </div>

              <div className="mt-4 space-y-2 text-sm">
                {[
                  [
                    'Approved Incoming',
                    company.approvedIncoming,
                  ],
                  [
                    'Approved Outgoing',
                    company.approvedOutgoing,
                  ],
                  [
                    'Pending Incoming',
                    company.pendingIncoming,
                  ],
                  [
                    'Pending Outgoing',
                    company.pendingOutgoing,
                  ],
                ].map(([label, amount]) => (
                  <div
                    key={String(label)}
                    className="flex justify-between gap-2"
                  >
                    <span className="text-gray-600">
                      {label}
                    </span>

                    <span className="font-semibold">
                      {formatAmount(Number(amount))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 border-t pt-3">
                <p className="text-xs text-gray-500">
                  Net Approved Recorded Balance
                </p>

                <p
                  className={`mt-1 break-words text-2xl font-bold ${
                    company.approvedNet >= 0
                      ? 'text-green-700'
                      : 'text-red-700'
                  }`}
                >
                  {formatAmount(company.approvedNet)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  clearFilters();
                  setCategory('ALL');
                  setCompanyFilter(
                    String(company.id),
                  );
                }}
                className="mt-4 w-full rounded-lg border border-blue-300 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                View Transactions ({company.transactionCount})
              </button>
            </div>
          ),
        )}
      </div>

      {!financialBalanceSummaries.companies.length && (
        <p className="mt-4 text-sm text-gray-500">
          No financial companies registered.
        </p>
      )}
    </div>

    <div className="rounded-2xl bg-white p-5 shadow-sm">
      <h2 className="text-lg font-bold text-gray-800">
        Bank Account-wise Financial Summary
      </h2>

      <p className="mt-1 text-xs text-gray-500">
        Official company bank accounts · All dates
        · Independent of filters
      </p>

      <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {financialBalanceSummaries.bankAccounts.map(
          (account) => (
            <div
              key={account.id}
              className="rounded-xl border p-4"
            >
              <h3 className="font-bold text-gray-800">
                {account.displayName}
              </h3>

              <p className="mt-1 text-sm text-gray-600">
                {account.companyName}
              </p>

              <p className="text-xs text-gray-500">
                {account.maskedAccountNumber || '-'}
              </p>

              <p
                className={`mt-2 text-xs font-semibold ${
                  account.availableForMapping
                    ? 'text-green-700'
                    : 'text-orange-700'
                }`}
              >
                {account.availableForMapping
                  ? 'Available for classification'
                  : 'Unavailable for new classification'}
              </p>

              <div className="mt-4 space-y-2 text-sm">
                {[
                  [
                    'Approved Incoming',
                    account.approvedIncoming,
                  ],
                  [
                    'Approved Outgoing',
                    account.approvedOutgoing,
                  ],
                  [
                    'Pending Incoming',
                    account.pendingIncoming,
                  ],
                  [
                    'Pending Outgoing',
                    account.pendingOutgoing,
                  ],
                ].map(([label, amount]) => (
                  <div
                    key={String(label)}
                    className="flex justify-between gap-2"
                  >
                    <span className="text-gray-600">
                      {label}
                    </span>

                    <span className="font-semibold">
                      {formatAmount(Number(amount))}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 border-t pt-3">
                <p className="text-xs text-gray-500">
                  Net Approved Recorded Balance
                </p>

                <p
                  className={`mt-1 break-words text-2xl font-bold ${
                    account.approvedNet >= 0
                      ? 'text-green-700'
                      : 'text-red-700'
                  }`}
                >
                  {formatAmount(account.approvedNet)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  clearFilters();

                  setCategory('COMPANY_ACCOUNT');

                  setCompanyFilter(
                    String(account.companyId),
                  );

                  setBankAccountFilter(
                    String(account.id),
                  );
                }}
                className="mt-4 w-full rounded-lg border border-blue-300 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                View Transactions ({account.transactionCount})
              </button>
            </div>
          ),
        )}
      </div>

      {!financialBalanceSummaries.bankAccounts.length && (
        <p className="mt-4 text-sm text-gray-500">
          No official bank accounts registered.
        </p>
      )}
    </div>
  </div>
)}

      <div className="space-y-4 rounded-2xl bg-white p-5 shadow">

        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-gray-800">
            Transaction Filters
          </h2>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={clearFilters}
              className="rounded-lg border border-gray-400 px-4 py-2 text-sm font-medium text-gray-700"
            >
              Clear Filters
            </button>

            <button
              type="button"
              onClick={downloadCsv}
              disabled={
                !filteredTransactions.length ||
                Boolean(error)
              }
              className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
            >
              Download CSV
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              From Date
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              To Date
            </label>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              onChange={(e) => setToDate(e.target.value)}
              className={inputClass}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Transaction Source
            </label>
            <select
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className={inputClass}
            >
              <option value="ALL">All Sources</option>

              {Object.entries(sourceLabels).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ),
              )}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Employee
            </label>
            <select
              value={employee}
              onChange={(e) => setEmployee(e.target.value)}
              className={inputClass}
            >
              <option value="ALL">All Employees</option>

              {employees.map(([key, name]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Payment Mode</label>
            <select value={paymentMode} onChange={(e) => setPaymentMode(e.target.value)} className={inputClass}>
              <option value="ALL">All Payment Modes</option>
              {paymentModes.map((mode) => <option key={mode} value={mode}>{mode || 'Not recorded'}</option>)}
            </select>
          </div>

          <div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Financial Company
  </label>

  <select
    value={companyFilter}
    onChange={(e) => {
      setCompanyFilter(e.target.value);
      setBankAccountFilter('ALL');
    }}
    className={inputClass}
  >
    <option value="ALL">All Companies</option>
    <option value="NONE">No Company Assigned</option>

    {financialCompanies
      .filter((company) => company.isFinancialEntity)
      .map((company) => (
        <option
          key={company.id}
          value={String(company.id)}
        >
          {company.companyName}
          {!company.isActive || company.isHidden
            ? ' — Inactive'
            : ''}
        </option>
      ))}
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Bank Account
  </label>

  <select
    value={bankAccountFilter}
    onChange={(e) =>
      setBankAccountFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Bank Accounts</option>
    <option value="NONE">No Bank Account Assigned</option>

    {filterBankAccounts.map((account) => (
      <option
        key={account.id}
        value={String(account.id)}
      >
        {account.displayName}
        {!account.availableForMapping
          ? ' — Unavailable'
          : ''}
      </option>
    ))}
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Approval Status
  </label>

  <select
    value={approvalFilter}
    onChange={(e) =>
      setApprovalFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Approval Statuses</option>
    <option value="APPROVED">Approved</option>
    <option value="PENDING">Pending / Unapproved</option>
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Payment Status
  </label>

  <select
    value={paymentStatusFilter}
    onChange={(e) =>
      setPaymentStatusFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Payment Statuses</option>

    {paymentStatuses.map((status) => (
      <option key={status} value={status}>
        {status || 'Not Recorded'}
      </option>
    ))}
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Expense Status
  </label>

  <select
    value={expenseStatusFilter}
    onChange={(e) =>
      setExpenseStatusFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Expense Statuses</option>

    {expenseStatuses.map((status) => (
      <option key={status} value={status}>
        {status || 'Not Recorded'}
      </option>
    ))}
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Classification Method
  </label>

  <select
    value={classificationFilter}
    onChange={(e) =>
      setClassificationFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Classification Methods</option>
    <option value="MANUAL">Manually Mapped</option>
    <option value="AUTOMATIC">Automatically Classified</option>
    <option value="NOT_MAPPED">Not Manually Mapped</option>
  </select>
</div>

<div>
  <label className="mb-1 block text-sm font-medium text-gray-700">
    Expense Approval & Payment
  </label>

  <select
    value={expenseApprovalFilter}
    onChange={(e) =>
      setExpenseApprovalFilter(e.target.value)
    }
    className={inputClass}
  >
    <option value="ALL">All Expenses / Transactions</option>

    <option value="APPROVED_UNPAID">
      Approved + Unpaid
    </option>

    <option value="PENDING_UNPAID">
      Unapproved + Unpaid
    </option>
  </select>
</div>

          <div className="lg:col-span-2">
            <label className="mb-1 block text-sm font-medium text-gray-700">
              Search Transactions
            </label>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search project ID, employee, amount or description"
              className={inputClass}
            />
          </div>

        </div>

        {invalidDateRange && (
          <p className="text-sm text-red-600">
            From Date cannot be later than To Date.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {[
            ['ALL', 'All Transactions'],
            ['INCOMING', 'Incoming'],
            ['OUTGOING', 'Outgoing'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setDirection(value)}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold ${
                direction === value
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-gray-400 bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

      </div>

      <div className="rounded-2xl bg-white p-5 shadow">

        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-gray-800">
            {categoryLabels[category]} Transactions
          </h2>

          <p className="text-sm text-gray-500">
            Showing {filteredTransactions.length} of{' '}
            {categoryTransactions.length} transactions
          </p>
        </div>

        {canClassify && (
  <div className="mb-4 space-y-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="font-bold text-gray-800">
          Bulk Transaction Selection
        </h3>

        <p className="mt-1 text-sm text-gray-600">
          {selectedTransactions.length} of{' '}
          {maxBulkSelection} transactions selected
        </p>

        <p className="mt-1 text-xs text-gray-500">
          Selections are retained across pages
          and filter changes.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={
            classificationSaving ||
            !visibleTransactions.length
          }
          onClick={() =>
            toggleTransactionGroup(
              visibleTransactions,
            )
          }
          className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-50"
        >
          {allVisibleSelected
            ? 'Deselect Current Page'
            : 'Select Current Page'}
        </button>

        <button
          type="button"
          disabled={
            classificationSaving ||
            !filteredTransactions.length
          }
          onClick={() =>
            toggleTransactionGroup(
              filteredTransactions,
            )
          }
          className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-semibold text-blue-700 disabled:opacity-50"
        >
          {allFilteredSelected
            ? 'Deselect All Filtered'
            : 'Select All Filtered'}
          {' '}
          ({filteredTransactions.length})
        </button>

        <button
          type="button"
          disabled={
            classificationSaving ||
            !selectedTransactions.length
          }
          onClick={
            clearTransactionSelection
          }
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 disabled:opacity-50"
        >
          Clear Selection
        </button>
      </div>
    </div>

    {selectedTransactions.length > 0 && (
      <>

      <div className="flex flex-wrap justify-end gap-2">
  <button
    type="button"
    disabled={classificationSaving}
    onClick={openBulkClassification}
    className="rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
  >
    Bulk Classify{' '}
    {selectedTransactions.length}{' '}
    Transactions
  </button>
</div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            {
              label: 'Approved Incoming',
              amount:
                selectedTransactionSummary.approvedIncoming,
              color: 'text-green-700',
            },
            {
              label: 'Approved Outgoing',
              amount:
                selectedTransactionSummary.approvedOutgoing,
              color: 'text-red-700',
            },
            {
              label: 'Pending Incoming',
              amount:
                selectedTransactionSummary.pendingIncoming,
              color: 'text-orange-700',
            },
            {
              label: 'Pending Outgoing',
              amount:
                selectedTransactionSummary.pendingOutgoing,
              color: 'text-orange-700',
            },
          ].map((card) => (
            <div
              key={card.label}
              className="rounded-lg border bg-white p-3"
            >
              <p className="text-xs text-gray-600">
                {card.label}
              </p>

              <p
                className={`mt-1 break-words text-lg font-bold ${card.color}`}
              >
                {formatAmount(card.amount)}
              </p>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-gray-600">
          <span>
            Selected within current filters:{' '}
            <strong>
              {selectedFilteredCount}
            </strong>
          </span>

          <span>
            Previously manually mapped:{' '}
            <strong>
              {
                selectedTransactionSummary.manuallyMappedCount
              }
            </strong>
          </span>
        </div>

        {selectedTransactions.length >
          selectedFilteredCount && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm font-medium text-orange-800">
            {selectedTransactions.length -
              selectedFilteredCount}{' '}
            selected transactions are outside
            the current filters. They remain
            included in your bulk selection.
          </div>
        )}

        {selectedTransactionSummary.manuallyMappedCount >
          0 && (
          <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-800">
            Some selected transactions already
            have manual classifications.
            Overwriting existing classifications
            will require separate confirmation.
          </div>
        )}
      </>
    )}
  </div>
)}

        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="w-full min-w-[1800px] text-left text-sm">

            <thead className="bg-gray-100 text-gray-700">
  <tr>
    {canClassify && (
  <th className="w-12 p-3">
    <input
      type="checkbox"
      checked={allVisibleSelected}
      disabled={
        classificationSaving ||
        !visibleTransactions.length
      }
      onChange={() =>
        toggleTransactionGroup(
          visibleTransactions,
        )
      }
      aria-label="Select all transactions on this page"
      title="Select all transactions on this page"
      className="h-4 w-4 cursor-pointer accent-blue-700"
    />
  </th>
)}
    <th className="p-3">Date</th>
    <th className="p-3">Direction</th>
    <th className="p-3">Source</th>

    <th className="p-3">
      Classification
    </th>

    <th className="p-3">
      Financial Company / Account
    </th>

    <th className="p-3">
      Payment Mode
    </th>

    <th className="p-3">
      Approval Status
    </th>

    <th className="p-3">
      Payment / Expense Status
    </th>

    <th className="p-3">
      Reference ID
    </th>

    <th className="p-3">
      Project ID
    </th>

    <th className="p-3">
      Recorded / Confirmed By
    </th>

    <th className="p-3">
      Description
    </th>

    <th className="p-3 text-right">
      Amount
    </th>

    <th className="p-3">
  Actions
</th>
  </tr>
</thead>

            <tbody>
              {visibleTransactions.map((item) => (
  <tr
    key={transactionKey(item)}
    className={`border-t border-gray-200 ${
  selectedKeySet.has(
    transactionKey(item),
  )
    ? 'bg-blue-50 hover:bg-blue-100'
    : 'hover:bg-gray-50'
}`}
  >
    {canClassify && (
  <td className="p-3">
    <input
      type="checkbox"
      checked={selectedKeySet.has(
        transactionKey(item),
      )}
      disabled={classificationSaving}
      onChange={() =>
        toggleTransactionSelection(item)
      }
      aria-label={`Select transaction ${item.sourceType} ${item.sourceId}`}
      className="h-4 w-4 cursor-pointer accent-blue-700"
    />
  </td>
)}

    <td className="whitespace-nowrap p-3">
      {formatDate(item.transactionDate)}
    </td>

    <td className="p-3">
      <span
        className={`rounded-full px-2 py-1 text-xs font-semibold ${
          item.direction === 'INCOMING'
            ? 'bg-green-100 text-green-700'
            : 'bg-red-100 text-red-700'
        }`}
      >
        {item.direction}
      </span>
    </td>

    <td className="min-w-[160px] p-3">
      <p className="font-medium">
        {sourceLabels[item.sourceType] ||
          item.sourceType}
      </p>

      {item.isOutstandingContractorExpense && (
        <p className="mt-1 text-xs font-semibold text-orange-700">
          Outstanding Settlement
        </p>
      )}

      {item.receiptCoverageWarning && (
        <p
          className="mt-1 text-xs font-semibold text-orange-700"
          title={item.receiptCoverageWarning}
        >
          Receipt Coverage Warning
        </p>
      )}
    </td>

    <td className="min-w-[160px] p-3">
      <span
        className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${getCategoryClass(
          item.paymentCategory ||
            'UNCLASSIFIED',
        )}`}
      >
        {
          categoryLabels[
            item.paymentCategory ||
              'UNCLASSIFIED'
          ]
        }
      </span>

      <p className="mt-1 text-xs text-gray-600">
        {getClassificationMethod(item)}
      </p>

      {item.classificationReason && (
        <p className="mt-1 max-w-[220px] break-words text-xs text-gray-500">
          {item.classificationReason}
        </p>
      )}
    </td>

    <td className="min-w-[200px] p-3">
      <p className="font-semibold text-gray-800">
        {item.companyName ||
          'No Company Assigned'}
      </p>

      {item.bankAccountName && (
        <p className="mt-1 text-xs text-blue-700">
          {item.bankAccountName}
        </p>
      )}

      {item.maskedAccountNumber && (
        <p className="mt-1 text-xs text-gray-500">
          {item.maskedAccountNumber}
        </p>
      )}

      {!item.companyId &&
        item.originalCompanyName && (
          <p className="mt-1 text-xs text-gray-500">
            Original company:{' '}
            {item.originalCompanyName}
          </p>
        )}

      {!item.bankAccountId &&
        item.originalBankName && (
          <p className="mt-1 text-xs text-gray-500">
            Original bank:{' '}
            {item.originalBankName}
          </p>
        )}
    </td>

    <td className="p-3">
      {item.paymentMode?.trim() ||
        'Not recorded'}
    </td>

    <td className="min-w-[130px] p-3">
      <span
        className={`rounded-full px-2 py-1 text-xs font-semibold ${getApprovalClass(
          item.effectiveApprovalStatus,
        )}`}
      >
        {item.effectiveApprovalStatus ||
          'Not recorded'}
      </span>

      {item.originalApprovalStatus &&
        item.originalApprovalStatus !==
          item.effectiveApprovalStatus && (
          <p className="mt-1 text-xs text-gray-500">
            Original:{' '}
            {item.originalApprovalStatus}
          </p>
        )}
    </td>

    <td className="min-w-[140px] p-3">
      <p className="font-medium">
        {item.paymentStatus ||
          'Not recorded'}
      </p>

      {item.expenseStatus &&
        item.expenseStatus !==
          item.paymentStatus && (
          <p className="mt-1 text-xs text-gray-600">
            Expense: {item.expenseStatus}
          </p>
        )}

      {item.expenseStatus === 'UNPAID' &&
        item.isIncludedInApprovedBalance && (
          <p className="mt-1 text-xs font-semibold text-orange-700">
            Included in approved balance
          </p>
        )}
    </td>

    <td className="p-3">
      #{item.sourceId}

      {item.relatedInstallmentId != null && (
        <p className="mt-1 whitespace-nowrap text-xs text-gray-500">
          Installment #{item.relatedInstallmentId}
        </p>
      )}
    </td>

    <td className="p-3">
      {item.projectId || '-'}
    </td>

    <td className="min-w-[140px] p-3">
      {item.employeeName ||
        (item.employeeId
          ? `User #${item.employeeId}`
          : 'Not recorded')}
    </td>

    <td className="min-w-[220px] max-w-xs break-words p-3">
      <p>
        {item.description || '-'}
      </p>

      {item.expenseHead && (
        <p className="mt-1 text-xs text-gray-500">
          Expense Head: {item.expenseHead}
        </p>
      )}

      {item.branchName && (
        <p className="mt-1 text-xs text-gray-500">
          Branch: {item.branchName}
        </p>
      )}

      {item.mappingRemarks && (
        <p className="mt-2 text-xs text-blue-700">
          Classification Remarks:{' '}
          {item.mappingRemarks}
        </p>
      )}

      {item.isManuallyMapped && (
        <p className="mt-1 text-xs text-gray-500">
          Mapped by:{' '}
          {item.mappedByName ||
            'Not recorded'}
          {item.mappedAt
            ? ` · ${formatDate(item.mappedAt)}`
            : ''}
        </p>
      )}
    </td>

    <td
      className={`whitespace-nowrap p-3 text-right font-bold ${
        item.direction === 'INCOMING'
          ? 'text-green-700'
          : 'text-red-700'
      }`}
    >
      {item.direction === 'INCOMING'
        ? '+'
        : '-'}

      {formatAmount(item.amount)}

      {!item.isIncludedInApprovedBalance && (
        <p className="mt-1 text-xs font-medium text-orange-700">
          Not in approved balance
        </p>
      )}
    </td>

    <td className="min-w-[160px] p-3">
  <div className="space-y-2">
    {canClassify && (
      <button
        type="button"
        disabled={
          classificationSaving ||
          historyLoading
        }
        onClick={() =>
          openClassification(item)
        }
        className={`w-full rounded-lg px-3 py-2 text-xs font-semibold disabled:opacity-50 ${
          item.isManuallyMapped
            ? 'border border-blue-300 bg-white text-blue-700 hover:bg-blue-50'
            : 'bg-blue-700 text-white hover:bg-blue-800'
        }`}
      >
        {item.isManuallyMapped
          ? 'Edit Classification'
          : 'Classify Transaction'}
      </button>
    )}

    <button
      type="button"
      disabled={
        historyLoading ||
        classificationSaving
      }
      onClick={() =>
        openClassificationHistory(item)
      }
      className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
    >
      Classification History
    </button>
  </div>
</td>
  </tr>
))}

              {!visibleTransactions.length && (
                <tr>
                  <td
                    colSpan={canClassify ? 15 : 14}
                    className="p-8 text-center text-gray-500"
                  >
                    No matching transactions found.
                  </td>
                </tr>
              )}
            </tbody>

          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-gray-500">
            Page {currentPage} of {totalPages}
          </p>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
              className="rounded-lg border border-gray-400 px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
              className="rounded-lg border border-gray-400 px-4 py-2 text-sm disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>

      </div>

      {(classificationTransaction ||
  bulkClassificationOpen) &&
  canClassify && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="classification-title"
      className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="classification-title"
            className="text-xl font-bold text-gray-800"
          >
            {bulkClassificationOpen
  ? 'Bulk Transaction Classification'
  : 'Transaction Classification'}
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Assign the financial category and
            associated company account.
          </p>
        </div>

        <button
          type="button"
          disabled={classificationSaving}
          onClick={closeClassification}
          className="rounded-lg border px-3 py-2 text-sm font-semibold text-gray-600 disabled:opacity-50"
        >
          Close
        </button>
      </div>

 {classificationTransaction && (
      <div className="mt-4 rounded-xl border bg-gray-50 p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-gray-500">
              Transaction Source
            </p>

            <p className="font-semibold text-gray-800">
              {sourceLabels[
                classificationTransaction.sourceType
              ] ||
                classificationTransaction.sourceType}
              {' #'}
              {classificationTransaction.sourceId}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Transaction Amount
            </p>

            <p
              className={`text-xl font-bold ${
                classificationTransaction.direction ===
                'INCOMING'
                  ? 'text-green-700'
                  : 'text-red-700'
              }`}
            >
              {classificationTransaction.direction ===
              'INCOMING'
                ? '+'
                : '-'}

              {formatAmount(
                classificationTransaction.amount,
              )}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Original Payment Mode
            </p>

            <p className="font-medium">
              {classificationTransaction.paymentMode ||
                'Not recorded'}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Approval Status
            </p>

            <p className="font-medium">
              {classificationTransaction.effectiveApprovalStatus ||
                'Not recorded'}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Current Classification
            </p>

            <p className="font-medium">
              {
                categoryLabels[
                  classificationTransaction.paymentCategory ||
                    'UNCLASSIFIED'
                ]
              }
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Current Financial Account
            </p>

            <p className="font-medium">
              {classificationTransaction.bankAccountName ||
                classificationTransaction.companyName ||
                'Not assigned'}
            </p>
          </div>
        </div>
      </div>
      )}

      {bulkClassificationOpen && (
  <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <p className="text-sm font-medium text-gray-600">
      Transactions selected for classification
    </p>

    <p className="mt-1 text-3xl font-bold text-blue-800">
      {bulkClassificationTransactions.length}
    </p>

    <p className="mt-2 text-xs text-gray-600">
      The selected classification, company,
      bank account and remarks will apply to
      every transaction in this selection.
    </p>

    <p className="mt-2 text-xs font-semibold text-orange-700">
      Previously manually mapped transactions:{' '}
      {
        bulkClassificationTransactions.filter(
          (item) => item.isManuallyMapped,
        ).length
      }
    </p>

    <p className="mt-2 text-xs text-gray-600">
      Review the backend preview before
      confirming any changes.
    </p>
  </div>
)}

      <div className="mt-5 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-semibold text-gray-700">
            Financial Classification
          </label>

          <div className="grid gap-2 sm:grid-cols-3">
            {(
              [
                'CASH',
                'COMPANY_ACCOUNT',
                'UNCLASSIFIED',
              ] as PaymentCategory[]
            ).map((value) => (
              <button
                key={value}
                type="button"
                disabled={classificationSaving}
                onClick={() => {
                  setClassificationForm(
                    (previous) => ({
                      ...previous,
                      classification: value,
                      bankAccountId:
                        value === 'COMPANY_ACCOUNT'
                          ? previous.bankAccountId
                          : '',
                    }),
                  );

                  setClassificationError('');
                }}
                className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                  classificationForm.classification ===
                  value
                    ? 'border-blue-700 bg-blue-700 text-white'
                    : 'border-gray-300 bg-white text-gray-700'
                }`}
              >
                {categoryLabels[value]}
              </button>
            ))}
          </div>

          <p className="mt-2 text-xs leading-5 text-gray-500">
            {classificationForm.classification ===
            'CASH'
              ? 'Physical cash or payment through a non-company account, personal UPI or wallet.'
              : classificationForm.classification ===
                  'COMPANY_ACCOUNT'
                ? 'Payment associated with a registered official company bank account.'
                : 'Financial classification requires further verification.'}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">
            Financial Company
            {classificationForm.classification ===
            'COMPANY_ACCOUNT'
              ? ' *'
              : ' (Optional)'}
          </label>

          <input
            type="text"
            disabled={classificationSaving}
            value={classificationCompanySearch}
            onChange={(e) =>
              setClassificationCompanySearch(
                e.target.value,
              )
            }
            placeholder="Search financial company"
            className={`${inputClass} mb-2`}
          />

          <select
            disabled={classificationSaving}
            value={classificationForm.companyId}
            onChange={(e) => {
              setClassificationForm(
                (previous) => ({
                  ...previous,
                  companyId: e.target.value,
                  bankAccountId: '',
                }),
              );

              setClassificationBankSearch('');
              setClassificationError('');
            }}
            className={inputClass}
          >
            <option value="">
              Select Financial Company
            </option>

            {classificationCompanies.map(
              (company) => (
                <option
                  key={company.id}
                  value={String(company.id)}
                  disabled={
                    !company.isFinancialEntity ||
                    !company.isActive ||
                    company.isHidden
                  }
                >
                  {company.companyName}

                  {!company.isFinancialEntity ||
                  !company.isActive ||
                  company.isHidden
                    ? ' — Unavailable'
                    : ''}
                </option>
              ),
            )}
          </select>
        </div>

        {classificationForm.classification ===
          'COMPANY_ACCOUNT' && (
          <div>
            <label className="mb-1 block text-sm font-semibold text-gray-700">
              Official Bank Account *
            </label>

            <input
              type="text"
              disabled={
                classificationSaving ||
                !classificationForm.companyId
              }
              value={classificationBankSearch}
              onChange={(e) =>
                setClassificationBankSearch(
                  e.target.value,
                )
              }
              placeholder="Search bank or account ending"
              className={`${inputClass} mb-2`}
            />

            <select
              disabled={
                classificationSaving ||
                !classificationForm.companyId
              }
              value={
                classificationForm.bankAccountId
              }
              onChange={(e) => {
                setClassificationForm(
                  (previous) => ({
                    ...previous,
                    bankAccountId:
                      e.target.value,
                  }),
                );

                setClassificationError('');
              }}
              className={inputClass}
            >
              <option value="">
                Select Official Bank Account
              </option>

              {classificationBankAccounts.map(
                (account) => (
                  <option
                    key={account.id}
                    value={String(account.id)}
                    disabled={
                      !account.availableForMapping
                    }
                  >
                    {account.displayName}

                    {!account.availableForMapping
                      ? ' — Unavailable'
                      : ''}
                  </option>
                ),
              )}
            </select>

            {classificationForm.companyId &&
              !classificationBankAccounts.some(
                (account) =>
                  account.availableForMapping,
              ) && (
                <p className="mt-2 text-xs text-orange-700">
                  No available official bank
                  accounts match the selection.
                </p>
              )}
          </div>
        )}

        <div>
          <label className="mb-1 block text-sm font-semibold text-gray-700">
            Classification Remarks
          </label>

          <textarea
            rows={3}
            maxLength={2000}
            disabled={classificationSaving}
            value={classificationForm.remarks}
            onChange={(e) =>
              setClassificationForm(
                (previous) => ({
                  ...previous,
                  remarks: e.target.value,
                }),
              )
            }
            placeholder="Enter reason or supporting information"
            className={inputClass}
          />

          <p className="mt-1 text-right text-xs text-gray-500">
            {classificationForm.remarks.length}/2000
          </p>
        </div>

        {bulkClassificationOpen &&
  bulkClassificationPreview &&
  bulkPreviewIsCurrent && (
    <div className="space-y-4 rounded-xl border border-blue-200 bg-gray-50 p-4">
      <div>
        <h3 className="font-bold text-gray-800">
          Bulk Classification Preview
        </h3>

        <p className="mt-1 text-xs text-gray-500">
          Verified by the backend.
          No changes have been saved yet.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          {
            label: 'Total',
            value:
              bulkClassificationPreview.uniqueTransactionCount,
            color: 'text-gray-800',
          },
          {
            label: 'New Mappings',
            value:
              bulkClassificationPreview.createdCount,
            color: 'text-green-700',
          },
          {
            label: 'Updated',
            value:
              bulkClassificationPreview.updatedCount,
            color: 'text-orange-700',
          },
          {
            label: 'Unchanged',
            value:
              bulkClassificationPreview.unchangedCount,
            color: 'text-gray-600',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="rounded-lg border bg-white p-3"
          >
            <p className="text-xs text-gray-600">
              {card.label}
            </p>

            <p
              className={`mt-1 text-2xl font-bold ${card.color}`}
            >
              {card.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border bg-white p-3">
          <p className="text-xs text-gray-500">
            Selected Incoming
          </p>

          <p className="mt-1 break-words text-xl font-bold text-green-700">
            {formatAmount(
              bulkClassificationPreview.totalIncoming,
            )}
          </p>
        </div>

        <div className="rounded-lg border bg-white p-3">
          <p className="text-xs text-gray-500">
            Selected Outgoing
          </p>

          <p className="mt-1 break-words text-xl font-bold text-red-700">
            {formatAmount(
              bulkClassificationPreview.totalOutgoing,
            )}
          </p>
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Preview amounts include both approved
        and pending selected transactions.
        These are not approved balance totals.
      </p>

      <div className="max-h-[350px] overflow-auto rounded-lg border bg-white">
        <table className="w-full min-w-[800px] text-left text-xs">
          <thead className="sticky top-0 bg-gray-100">
            <tr>
              <th className="p-3">
                Transaction
              </th>

              <th className="p-3">
                Amount
              </th>

              <th className="p-3">
                Previous Mapping
              </th>

              <th className="p-3">
                New Mapping
              </th>

              <th className="p-3">
                Action
              </th>
            </tr>
          </thead>

          <tbody>
            {bulkClassificationPreview.results.map(
              (item) => {
                const previousCompany =
                  financialCompanies.find(
                    (company) =>
                      company.id ===
                      item.previousCompanyId,
                  );

                const previousAccount =
                  financialBankAccounts.find(
                    (account) =>
                      account.id ===
                      item.previousBankAccountId,
                  );

                const newCompany =
                  financialCompanies.find(
                    (company) =>
                      company.id ===
                      item.newCompanyId,
                  );

                const newAccount =
                  financialBankAccounts.find(
                    (account) =>
                      account.id ===
                      item.newBankAccountId,
                  );

                return (
                  <tr
                    key={`${item.sourceType}:${item.sourceId}`}
                    className="border-t align-top"
                  >
                    <td className="p-3">
                      <p className="font-semibold">
                        {sourceLabels[
                          item.sourceType
                        ] || item.sourceType}
                      </p>

                      <p>
                        #{item.sourceId}
                      </p>

                      <p className="mt-1 text-gray-500">
                        {item.effectiveApprovalStatus ||
                          '-'}
                      </p>
                    </td>

                    <td
                      className={`whitespace-nowrap p-3 font-semibold ${
                        item.direction ===
                        'INCOMING'
                          ? 'text-green-700'
                          : 'text-red-700'
                      }`}
                    >
                      {item.direction ===
                      'INCOMING'
                        ? '+'
                        : '-'}

                      {formatAmount(item.amount)}
                    </td>

                    <td className="p-3">
                      <p className="font-medium">
                        {item.previousClassification
                          ? categoryLabels[
                              item.previousClassification
                            ]
                          : 'No manual mapping'}
                      </p>

                      <p className="mt-1 text-gray-600">
                        {previousCompany?.companyName ||
                          (item.previousCompanyId
                            ? `Company #${item.previousCompanyId}`
                            : '')}
                      </p>

                      <p className="text-gray-600">
                        {previousAccount?.displayName ||
                          (item.previousBankAccountId
                            ? `Account #${item.previousBankAccountId}`
                            : '')}
                      </p>

                      {item.previousRemarks && (
                        <p className="mt-1 break-words text-gray-500">
                          {item.previousRemarks}
                        </p>
                      )}
                    </td>

                    <td className="p-3">
                      <p className="font-medium">
                        {
                          categoryLabels[
                            item.newClassification
                          ]
                        }
                      </p>

                      <p className="mt-1 text-gray-600">
                        {newCompany?.companyName ||
                          (item.newCompanyId
                            ? `Company #${item.newCompanyId}`
                            : '')}
                      </p>

                      <p className="text-gray-600">
                        {newAccount?.displayName ||
                          (item.newBankAccountId
                            ? `Account #${item.newBankAccountId}`
                            : '')}
                      </p>

                      {item.newRemarks && (
                        <p className="mt-1 break-words text-gray-500">
                          {item.newRemarks}
                        </p>
                      )}
                    </td>

                    <td className="p-3">
                      <span
                        className={`rounded-full px-2 py-1 font-semibold ${
                          item.action ===
                          'CREATED'
                            ? 'bg-green-100 text-green-700'
                            : item.action ===
                                'UPDATED'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.action}
                      </span>
                    </td>
                  </tr>
                );
              },
            )}
          </tbody>
        </table>
      </div>

      {bulkClassificationPreview.requiresOverwriteConfirmation && (
        <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-orange-300 bg-orange-50 p-3">
          <input
            type="checkbox"
            checked={bulkOverwriteConfirmed}
            disabled={classificationSaving}
            onChange={(e) =>
              setBulkOverwriteConfirmed(
                e.target.checked,
              )
            }
            className="mt-1 h-4 w-4 accent-blue-700"
          />

          <span className="text-sm font-medium leading-5 text-orange-800">
            I have reviewed the preview and
            confirm overwriting the existing
            classifications of{' '}
            {bulkClassificationPreview.updatedCount}{' '}
            transactions.
          </span>
        </label>
      )}

      {bulkClassificationPreview.totalChanged ===
        0 && (
        <p className="rounded-lg border bg-white p-3 text-sm text-gray-600">
          All selected transactions already
          have the requested mapping.
          No changes are required.
        </p>
      )}
    </div>
)}

        {classificationError && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {classificationError}
          </div>
        )}

        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
          Classification changes will be recorded
          in the financial audit history. Original
          transaction details will remain unchanged.
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={classificationSaving}
            onClick={closeClassification}
            className="rounded-lg border px-5 py-3 text-sm font-semibold text-gray-700 disabled:opacity-50"
          >
            Cancel
          </button>

          {bulkClassificationOpen ? (
  <>
    <button
      type="button"
      disabled={classificationSaving}
      onClick={previewBulkClassification}
      className="rounded-lg border border-blue-700 bg-white px-5 py-3 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
    >
      {classificationSaving
        ? 'Processing...'
        : bulkPreviewIsCurrent
          ? 'Refresh Preview'
          : 'Preview Classification'}
    </button>

    <button
      type="button"
      disabled={
        classificationSaving ||
        !bulkClassificationPreview ||
        !bulkPreviewIsCurrent ||
        bulkClassificationPreview.totalChanged === 0 ||
        (
          bulkClassificationPreview.requiresOverwriteConfirmation &&
          !bulkOverwriteConfirmed
        )
      }
      onClick={saveBulkClassification}
      className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
    >
      {classificationSaving
        ? 'Processing...'
        : `Confirm & Save ${
            bulkPreviewIsCurrent
              ? bulkClassificationPreview?.totalChanged ||
                0
              : 0
          } Changes`}
    </button>
  </>
) : (
  <button
    type="button"
    disabled={classificationSaving}
    onClick={saveClassification}
    className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
  >
    {classificationSaving
      ? 'Saving...'
      : 'Save Classification'}
  </button>
)}
        </div>
      </div>
    </div>
  </div>
)}

{historyTransaction && authorized && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="classification-history-title"
      className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2
            id="classification-history-title"
            className="text-xl font-bold text-gray-800"
          >
            Classification History
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Financial classification audit trail
          </p>
        </div>

        <button
          type="button"
          disabled={historyLoading}
          onClick={closeClassificationHistory}
          className="rounded-lg border px-3 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50"
        >
          Close
        </button>
      </div>

      <div className="mt-4 rounded-xl border bg-gray-50 p-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-gray-500">
              Transaction Source
            </p>

            <p className="font-semibold text-gray-800">
              {sourceLabels[
                historyTransaction.sourceType
              ] ||
                historyTransaction.sourceType}
              {' #'}
              {historyTransaction.sourceId}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Transaction Amount
            </p>

            <p
              className={`text-xl font-bold ${
                historyTransaction.direction ===
                'INCOMING'
                  ? 'text-green-700'
                  : 'text-red-700'
              }`}
            >
              {historyTransaction.direction ===
              'INCOMING'
                ? '+'
                : '-'}

              {formatAmount(
                historyTransaction.amount,
              )}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Transaction Date
            </p>

            <p className="font-medium">
              {formatDate(
                historyTransaction.transactionDate,
              )}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Project ID
            </p>

            <p className="font-medium">
              {historyTransaction.projectId ||
                '-'}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Original Payment Mode
            </p>

            <p className="font-medium">
              {historyTransaction.paymentMode ||
                'Not recorded'}
            </p>
          </div>

          <div>
            <p className="text-xs text-gray-500">
              Approval Status
            </p>

            <p className="font-medium">
              {historyTransaction.effectiveApprovalStatus ||
                'Not recorded'}
            </p>
          </div>
        </div>
      </div>

      {historyLoading && (
        <div className="py-12 text-center text-sm font-medium text-gray-600">
          Loading classification history...
        </div>
      )}

      {historyError && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">
            {historyError}
          </p>

          <button
            type="button"
            disabled={historyLoading}
            onClick={() =>
              openClassificationHistory(
                historyTransaction,
              )
            }
            className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {!historyLoading &&
        !historyError &&
        classificationHistory && (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
              <h3 className="font-bold text-gray-800">
                Current Manual Mapping
              </h3>

              {classificationHistory.currentMapping ? (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-gray-500">
                      Classification
                    </p>

                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-1 text-xs font-semibold ${getCategoryClass(
                        classificationHistory.currentMapping.classification,
                      )}`}
                    >
                      {
                        categoryLabels[
                          classificationHistory.currentMapping.classification
                        ]
                      }
                    </span>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Financial Company
                    </p>

                    <p className="font-medium">
                      {getHistoryCompanyName(
                        classificationHistory.currentMapping.companyId,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Bank Account
                    </p>

                    <p className="font-medium">
                      {getHistoryBankAccountName(
                        classificationHistory.currentMapping.bankAccountId,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Mapped By
                    </p>

                    <p className="font-medium">
                      {classificationHistory.currentMapping.mappedByName ||
                        'Not recorded'}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Last Mapped At
                    </p>

                    <p className="font-medium">
                      {formatHistoryDateTime(
                        classificationHistory.currentMapping.mappedAt,
                      )}
                    </p>
                  </div>

                  <div className="sm:col-span-2">
                    <p className="text-xs text-gray-500">
                      Remarks
                    </p>

                    <p className="break-words text-sm">
                      {classificationHistory.currentMapping.remarks ||
                        'No remarks'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-3 text-sm text-gray-700">
                  <p>
                    No manual classification
                    currently exists.
                  </p>

                  <p className="mt-1">
                    Classification in loaded
                    transaction data:{' '}
                    <strong>
                      {
                        categoryLabels[
                          historyTransaction.paymentCategory ||
                            'UNCLASSIFIED'
                        ]
                      }
                    </strong>
                  </p>
                </div>
              )}
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold text-gray-800">
                  Classification Audit Trail
                </h3>

                <span className="text-xs text-gray-500">
                  {
                    classificationHistory.totalHistoryRecords
                  }{' '}
                  history records
                </span>
              </div>

              {!classificationHistory.history.length && (
                <div className="mt-3 rounded-xl border bg-gray-50 p-6 text-center text-sm text-gray-500">
                  No manual classification
                  history recorded for this
                  transaction.
                </div>
              )}

              <div className="mt-4 space-y-4">
                {classificationHistory.history.map(
                  (record) => (
                    <div
                      key={record.id}
                      className="rounded-xl border border-gray-200 bg-white p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span
                            className={`inline-block rounded-full px-2 py-1 text-xs font-semibold ${
                              record.action ===
                              'CREATED'
                                ? 'bg-green-100 text-green-700'
                                : 'bg-orange-100 text-orange-700'
                            }`}
                          >
                            {record.action}
                          </span>

                          <p className="mt-2 text-sm font-semibold text-gray-800">
                            {record.changedByName ||
                              (record.changedBy
                                ? `User #${record.changedBy}`
                                : 'Not recorded')}
                          </p>
                        </div>

                        <p className="text-xs text-gray-500">
                          {formatHistoryDateTime(
                            record.createdAt,
                          )}
                        </p>
                      </div>

                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border bg-gray-50 p-3">
                          <p className="mb-2 text-xs font-semibold uppercase text-gray-500">
                            Previous Mapping
                          </p>

                          <p className="font-semibold text-gray-800">
                            {record.previousClassification
                              ? categoryLabels[
                                  record.previousClassification
                                ]
                              : 'No manual mapping'}
                          </p>

                          <p className="mt-2 text-xs text-gray-500">
                            Company
                          </p>

                          <p className="text-sm">
                            {getHistoryCompanyName(
                              record.previousCompanyId,
                            )}
                          </p>

                          <p className="mt-2 text-xs text-gray-500">
                            Bank Account
                          </p>

                          <p className="text-sm">
                            {getHistoryBankAccountName(
                              record.previousBankAccountId,
                            )}
                          </p>
                        </div>

                        <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                          <p className="mb-2 text-xs font-semibold uppercase text-blue-700">
                            New Mapping
                          </p>

                          <p className="font-semibold text-gray-800">
                            {
                              categoryLabels[
                                record.newClassification
                              ]
                            }
                          </p>

                          <p className="mt-2 text-xs text-gray-500">
                            Company
                          </p>

                          <p className="text-sm">
                            {getHistoryCompanyName(
                              record.newCompanyId,
                            )}
                          </p>

                          <p className="mt-2 text-xs text-gray-500">
                            Bank Account
                          </p>

                          <p className="text-sm">
                            {getHistoryBankAccountName(
                              record.newBankAccountId,
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 rounded-lg bg-gray-50 p-3">
                        <p className="text-xs font-medium text-gray-500">
                          Classification Remarks
                        </p>

                        <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-700">
                          {record.remarks ||
                            'No remarks recorded'}
                        </p>
                      </div>

                      <p className="mt-3 text-xs text-gray-400">
                        History ID: #{record.id}
                        {' · '}
                        Mapping ID: #{record.mappingId}
                      </p>
                    </div>
                  ),
                )}
              </div>
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs leading-5 text-blue-800">
              This history records manual
              financial classification changes.
              It does not modify original
              financial transactions. Company
              and account names reflect their
              current master records.
            </div>
          </div>
        )}

      <div className="mt-5 flex justify-end gap-2">
        <button
          type="button"
          disabled={historyLoading}
          onClick={() =>
            openClassificationHistory(
              historyTransaction,
            )
          }
          className="rounded-lg border border-blue-300 px-4 py-2 text-sm font-semibold text-blue-700 disabled:opacity-50"
        >
          Refresh History
        </button>

        <button
          type="button"
          disabled={historyLoading}
          onClick={closeClassificationHistory}
          className="rounded-lg bg-gray-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Close
        </button>
      </div>
    </div>
  </div>
)}

    </div>
  );
}
