'use client';

import { useEffect, useRef, useState } from 'react';
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type SettlementStatus = 'EARNED' | 'RESERVED' | 'PAID';

type EmployeeSummary = {
  staffId: number;
  staffName: string | null;
  employeeCode: string | null;
  staffRole: string | null;
  inspectionCount: number;
  totalAmount: number;
  earnedAmount: number;
  reservedAmount: number;
  paidAmount: number;
};

type IncentiveRecord = {
  id: number;
  projectId: number;
  inspectionId: number;
  staffId: number;
  userId: number;
  policyId: number;
  qualifiedAsInspectionManager: boolean;
  qualifiedAsProjectOwner: boolean;
  amount: number;
  earnedAt: string;
  settlementStatus: SettlementStatus;
  payrollId: number | null;
  reservedAt: string | null;
  paidAt: string | null;
  staffName: string | null;
  employeeCode: string | null;
  staffRole: string | null;
  staffBranch: string | null;
  customerName: string | null;
  projectCity: string | null;
  projectBranch: string | null;
  kNumber: string | null;
  projectOwnerName: string | null;
  inspectorName: string | null;
  inspectorRole: string | null;
  inspectionCompletedAt: string | null;
  payrollMonth: string | null;
  payrollStatus: string | null;
};

type ReportResponse = {
  data: IncentiveRecord[];
  employeeSummary: EmployeeSummary[];
  summary: {
    totalInspections: number;
    totalAmount: number;
    earnedCount: number;
    earnedAmount: number;
    reservedCount: number;
    reservedAmount: number;
    paidCount: number;
    paidAmount: number;
  };
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  timezone: string;
};

const emptyFilters = {
  staffId: '',
  inspectorRole: '',
  settlementStatus: '',
  search: '',
  month: '',
  fromDate: '',
  toDate: '',
};

type ReportFilters = typeof emptyFilters;

const money = (value: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));

const formatDate = (value?: string | null) => {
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
  });
};

const eligibilityLabel = (record: IncentiveRecord) => {
  if (
    record.qualifiedAsInspectionManager &&
    record.qualifiedAsProjectOwner
  ) {
    return 'Both';
  }

  if (record.qualifiedAsInspectionManager) {
    return 'Inspection Manager';
  }

  if (record.qualifiedAsProjectOwner) {
    return 'Project Owner';
  }

  return 'Unclassified';
};

const statusStyles: Record<SettlementStatus, string> = {
  EARNED: 'bg-amber-100 text-amber-800',
  RESERVED: 'bg-blue-100 text-blue-800',
  PAID: 'bg-emerald-100 text-emerald-800',
};

const inputClass =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

const labelClass =
  'mb-1.5 block text-xs font-semibold text-gray-600';

export default function SiteInspectionIncentiveReport() {
  const [allowed, setAllowed] = useState(false);
  const [filters, setFilters] =
    useState<ReportFilters>({ ...emptyFilters });

  const [appliedFilters, setAppliedFilters] =
    useState<ReportFilters>({ ...emptyFilters });

  const [report, setReport] =
    useState<ReportResponse | null>(null);

  const [employees, setEmployees] =
    useState<EmployeeSummary[]>([]);

  const [employeeSearch, setEmployeeSearch] = useState('');
  const [employeeOpen, setEmployeeOpen] = useState(false);

  const [dateMode, setDateMode] =
    useState<'ALL' | 'MONTH' | 'CUSTOM'>('ALL');

  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const requestId = useRef(0);

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      const roles = Array.isArray(user?.roles)
        ? user.roles
        : [];

      setAllowed(
        roles.includes('OWNER') ||
        roles.includes('HR_MANAGER'),
      );
    } catch {
      setAllowed(false);
    }
  }, []);

  useEffect(() => {
    if (!allowed) return;

    const controller = new AbortController();

    const token = localStorage.getItem('token');

    axios.get<ReportResponse>(
      `${API_BASE_URL}/staff/inspection-incentive-report`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        params: { page: 1, limit: 1 },
        signal: controller.signal,
      },
    )
      .then(({ data }) => {
        setEmployees(data.employeeSummary || []);
      })
      .catch(() => {
        // Report error handling is managed separately.
      });

    return () => controller.abort();
  }, [allowed, refreshKey]);

  useEffect(() => {
    if (!allowed) return;

    const controller = new AbortController();
    const currentRequest = ++requestId.current;

    const loadReport = async () => {
      setLoading(true);
      setError('');

      try {
        const token = localStorage.getItem('token');

        const params = Object.fromEntries(
          Object.entries(appliedFilters).filter(
            ([, value]) => value !== '',
          ),
        );

        const { data } = await axios.get<ReportResponse>(
          `${API_BASE_URL}/staff/inspection-incentive-report`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              ...params,
              page,
              limit,
            },
            signal: controller.signal,
          },
        );

        if (currentRequest === requestId.current) {
          setReport(data);
        }
      } catch (err: any) {
        if (
          axios.isCancel(err) ||
          currentRequest !== requestId.current
        ) return;

        setReport(null);

        setError(
          err?.response?.data?.message ||
          'Unable to load inspection incentive report.',
        );
      } finally {
        if (
          currentRequest === requestId.current &&
          !controller.signal.aborted
        ) {
          setLoading(false);
        }
      }
    };

    void loadReport();

    return () => controller.abort();
  }, [
    allowed,
    appliedFilters,
    page,
    limit,
    refreshKey,
  ]);

  const updateFilter = (
    key: keyof ReportFilters,
    value: string,
  ) => {
    setFilters(previous => ({
      ...previous,
      [key]: value,
    }));
  };

  const applyFilters = () => {
    if (
      dateMode === 'CUSTOM' &&
      filters.fromDate &&
      filters.toDate &&
      filters.fromDate > filters.toDate
    ) {
      setError('From date cannot be after to date.');
      return;
    }

    setError('');
    setPage(1);

    setAppliedFilters({
      ...filters,
      search: filters.search.trim(),
      month: dateMode === 'MONTH' ? filters.month : '',
      fromDate:
        dateMode === 'CUSTOM' ? filters.fromDate : '',
      toDate:
        dateMode === 'CUSTOM' ? filters.toDate : '',
    });
  };

  const clearFilters = () => {
    setFilters({ ...emptyFilters });
    setAppliedFilters({ ...emptyFilters });
    setEmployeeSearch('');
    setEmployeeOpen(false);
    setDateMode('ALL');
    setPage(1);
    setError('');
  };

  const visibleEmployees = employees.filter(employee => {
    const text = [
      employee.staffName,
      employee.employeeCode,
      employee.staffRole,
    ].filter(Boolean).join(' ').toLowerCase();

    return text.includes(
      employeeSearch.trim().toLowerCase(),
    );
  });

  const selectEmployee = (
    employee: EmployeeSummary | null,
  ) => {
    updateFilter(
      'staffId',
      employee ? String(employee.staffId) : '',
    );

    setEmployeeSearch(
      employee
        ? employee.staffName || `Staff #${employee.staffId}`
        : '',
    );

    setEmployeeOpen(false);
  };


  const downloadCsv = async () => {
    if (exporting || loading || !report) return;

    setExporting(true);
    setError('');

    try {
      const token = localStorage.getItem('token');

      const params = Object.fromEntries(
        Object.entries(appliedFilters).filter(
          ([, value]) => value !== '',
        ),
      );

      const records: IncentiveRecord[] = [];
      const seenIds = new Set<number>();

      let exportPage = 1;
      let expectedTotal: number | null = null;
      let expectedSummary = '';

      while (true) {
        const { data } = await axios.get<ReportResponse>(
          `${API_BASE_URL}/staff/inspection-incentive-report`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
            params: {
              ...params,
              page: exportPage,
              limit: 100,
            },
          },
        );

        if (expectedTotal === null) {
          expectedTotal = data.total;
          expectedSummary = JSON.stringify(data.summary);
        }

        if (
          data.total !== expectedTotal ||
          JSON.stringify(data.summary) !== expectedSummary
        ) {
          throw new Error(
            'Report changed during export. Please refresh and retry.',
          );
        }

        for (const record of data.data) {
          if (seenIds.has(record.id)) {
            throw new Error(
              'Report changed during export. Please refresh and retry.',
            );
          }

          seenIds.add(record.id);
          records.push(record);
        }

        if (exportPage >= data.totalPages) break;

        exportPage++;
      }

      if (records.length !== expectedTotal) {
        throw new Error(
          'Export record count mismatch. Please refresh and retry.',
        );
      }

      const csvCell = (value: unknown) => {
        let text = String(value ?? '');

        // Prevent spreadsheet formula injection.
        if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
          text = "'" + text;
        }

        return '"' + text.replace(/"/g, '""') + '"';
      };

      const columns = [
        'Incentive ID',
        'Project ID',
        'Customer Name',
        'K Number',
        'Project City',
        'Project Branch',
        'Employee Name',
        'Employee Code',
        'Staff ID',
        'Current Staff Role',
        'Staff Branch',
        'Inspector Name',
        'Historical Eligibility',
        'Inspection ID',
        'Inspection Completed At (IST)',
        'Earned At (IST)',
        'Incentive Amount (INR)',
        'Settlement Status',
        'Payroll ID',
        'Payroll Month',
        'Payroll Status',
        'Reserved At (IST)',
        'Paid At (IST)',
        'Policy ID',
      ];

      const rows = records.map(record => [
        record.id,
        record.projectId,
        record.customerName,
        record.kNumber,
        record.projectCity,
        record.projectBranch,
        record.staffName || record.inspectorName,
        record.employeeCode,
        record.staffId,
        record.staffRole,
        record.staffBranch,
        record.inspectorName,
        eligibilityLabel(record),
        record.inspectionId,
        formatDate(record.inspectionCompletedAt),
        formatDate(record.earnedAt),
        Number(record.amount || 0).toFixed(2),
        record.settlementStatus,
        record.payrollId,
        record.payrollMonth,
        record.payrollStatus,
        formatDate(record.reservedAt),
        formatDate(record.paidAt),
        record.policyId,
      ]);

      const csv = [columns, ...rows]
        .map(row => row.map(csvCell).join(','))
        .join('\r\n');

      const blob = new Blob(
        ['\uFEFF', csv],
        { type: 'text/csv;charset=utf-8;' },
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');

      const date = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Kolkata',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(new Date());

      link.href = url;
      link.download = `site-inspection-incentives-${date}.csv`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        err?.message ||
        'Unable to export inspection incentive report.',
      );
    } finally {
      setExporting(false);
    }
  };

  if (!allowed) return null;

  const summary = report?.summary;

  const cards = [
    {
      label: 'Total Incentives',
      amount: summary?.totalAmount,
      count: summary?.totalInspections,
      style: 'border-indigo-200 bg-indigo-50 text-indigo-900',
    },
    {
      label: 'Earned · Awaiting Payroll',
      amount: summary?.earnedAmount,
      count: summary?.earnedCount,
      style: 'border-amber-200 bg-amber-50 text-amber-900',
    },
    {
      label: 'Reserved in Payroll',
      amount: summary?.reservedAmount,
      count: summary?.reservedCount,
      style: 'border-blue-200 bg-blue-50 text-blue-900',
    },
    {
      label: 'Paid Incentives',
      amount: summary?.paidAmount,
      count: summary?.paidCount,
      style: 'border-emerald-200 bg-emerald-50 text-emerald-900',
    },
  ];

  return (
    <section className="space-y-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Site Inspection Incentive Report
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Monitor eligible inspections, employee earnings
            and payroll settlements.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={downloadCsv}
          disabled={exporting || loading || !report || report.total === 0}
          className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {exporting ? 'Preparing CSV...' : 'Download CSV'}
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRefreshKey(value => value + 1)}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          Refresh Report
        </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(card => (
          <div
            key={card.label}
            className={`rounded-xl border p-4 ${card.style}`}
          >
            <div className="text-xs font-semibold">
              {card.label}
            </div>

            <div className="mt-2 text-2xl font-bold">
              {loading || !report
                ? '—'
                : money(card.amount || 0)}
            </div>

            <div className="mt-1 text-xs opacity-80">
              {loading || !report
                ? '—'
                : `${card.count || 0} inspections`}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <h3 className="mb-4 text-sm font-bold text-gray-800">
          Report Filters
        </h3>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">

          <div className="relative">
            <label className={labelClass}>Employee</label>

            <input
              value={employeeSearch}
              onFocus={() => setEmployeeOpen(true)}
              onChange={event => {
                setEmployeeSearch(event.target.value);
                updateFilter('staffId', '');
                setEmployeeOpen(true);
              }}
              onBlur={() => {
                setTimeout(
                  () => setEmployeeOpen(false),
                  150,
                );
              }}
              placeholder="Search employee name or code"
              className={inputClass}
            />

            {employeeOpen && (
              <div className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-lg border bg-white shadow-lg">
                <button
                  type="button"
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => selectEmployee(null)}
                  className="block w-full border-b px-3 py-2 text-left text-sm font-semibold hover:bg-indigo-50"
                >
                  All Employees
                </button>

                {visibleEmployees.map(employee => (
                  <button
                    key={employee.staffId}
                    type="button"
                    onMouseDown={event => event.preventDefault()}
                    onClick={() => selectEmployee(employee)}
                    className="block w-full border-b px-3 py-2 text-left hover:bg-indigo-50"
                  >
                    <div className="text-sm font-semibold text-gray-800">
                      {employee.staffName ||
                        `Staff #${employee.staffId}`}
                    </div>

                    <div className="text-xs text-gray-500">
                      {employee.employeeCode || '—'}
                      {' · '}
                      {employee.staffRole || '—'}
                    </div>
                  </button>
                ))}

                {!visibleEmployees.length && (
                  <div className="p-3 text-xs text-gray-500">
                    No matching employees with incentive earnings.
                  </div>
                )}
              </div>
            )}
          </div>

          <div>
            <label className={labelClass}>
              Historical Eligibility
            </label>

            <select
              value={filters.inspectorRole}
              onChange={event =>
                updateFilter(
                  'inspectorRole',
                  event.target.value,
                )
              }
              className={inputClass}
            >
              <option value="">All Eligibility Types</option>
              <option value="INSPECTION_MANAGER">
                Inspection Manager
              </option>
              <option value="PROJECT_OWNER">
                Project Owner
              </option>
            </select>
          </div>

          <div>
            <label className={labelClass}>
              Settlement Status
            </label>

            <select
              value={filters.settlementStatus}
              onChange={event =>
                updateFilter(
                  'settlementStatus',
                  event.target.value,
                )
              }
              className={inputClass}
            >
              <option value="">All Statuses</option>
              <option value="EARNED">Earned</option>
              <option value="RESERVED">Reserved</option>
              <option value="PAID">Paid</option>
            </select>
          </div>

          <div>
            <label className={labelClass}>Earning Period</label>

            <select
              value={dateMode}
              onChange={event => {
                setDateMode(
                  event.target.value as
                    'ALL' | 'MONTH' | 'CUSTOM',
                );
              }}
              className={inputClass}
            >
              <option value="ALL">All Dates</option>
              <option value="MONTH">Select Month</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>
          </div>

          {dateMode === 'MONTH' && (
            <div>
              <label className={labelClass}>Earning Month</label>

              <input
                type="month"
                value={filters.month}
                onChange={event =>
                  updateFilter('month', event.target.value)
                }
                className={inputClass}
              />
            </div>
          )}

          {dateMode === 'CUSTOM' && (
            <>
              <div>
                <label className={labelClass}>From Date</label>

                <input
                  type="date"
                  value={filters.fromDate}
                  onChange={event =>
                    updateFilter(
                      'fromDate',
                      event.target.value,
                    )
                  }
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>To Date</label>

                <input
                  type="date"
                  value={filters.toDate}
                  onChange={event =>
                    updateFilter(
                      'toDate',
                      event.target.value,
                    )
                  }
                  className={inputClass}
                />
              </div>
            </>
          )}

          <div className="md:col-span-2">
            <label className={labelClass}>
              Search Incentive Records
            </label>

            <input
              value={filters.search}
              maxLength={150}
              onChange={event =>
                updateFilter('search', event.target.value)
              }
              onKeyDown={event => {
                if (event.key === 'Enter') applyFilters();
              }}
              placeholder="Customer name, project ID, K Number or employee"
              className={inputClass}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={applyFilters}
            disabled={loading}
            className="rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            Apply Filters
          </button>

          <button
            type="button"
            onClick={clearFilters}
            disabled={loading}
            className="rounded-lg border border-gray-300 bg-white px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            Clear Filters
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border p-8 text-center text-sm text-gray-500">
          Loading inspection incentive report...
        </div>
      ) : report ? (
        <>
          <div>
            <h3 className="text-base font-bold text-gray-900">
              Employee-wise Incentive Summary
            </h3>

            <p className="mb-3 mt-1 text-xs text-gray-500">
              Financial totals across all matching records,
              not just the current page.
            </p>

            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Current Staff Role</th>
                    <th className="p-3 text-right">Inspections</th>
                    <th className="p-3 text-right">Earned</th>
                    <th className="p-3 text-right">Reserved</th>
                    <th className="p-3 text-right">Paid</th>
                    <th className="p-3 text-right">Total</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {report.employeeSummary.map(employee => (
                    <tr
                      key={employee.staffId}
                      className="hover:bg-gray-50"
                    >
                      <td className="p-3">
                        <div className="font-semibold">
                          {employee.staffName ||
                            `Staff #${employee.staffId}`}
                        </div>

                        <div className="text-xs text-gray-500">
                          {employee.employeeCode || '—'}
                        </div>
                      </td>

                      <td className="p-3">
                        {employee.staffRole || '—'}
                      </td>

                      <td className="p-3 text-right">
                        {employee.inspectionCount}
                      </td>

                      <td className="p-3 text-right text-amber-700">
                        {money(employee.earnedAmount)}
                      </td>

                      <td className="p-3 text-right text-blue-700">
                        {money(employee.reservedAmount)}
                      </td>

                      <td className="p-3 text-right text-emerald-700">
                        {money(employee.paidAmount)}
                      </td>

                      <td className="p-3 text-right font-bold">
                        {money(employee.totalAmount)}
                      </td>
                    </tr>
                  ))}

                  {!report.employeeSummary.length && (
                    <tr>
                      <td
                        colSpan={7}
                        className="p-8 text-center text-gray-500"
                      >
                        No employee incentive earnings found.
                      </td>
                    </tr>
                  )}
                </tbody>

                <tfoot className="border-t bg-gray-50 font-bold">
                  <tr>
                    <td colSpan={2} className="p-3">
                      Total
                    </td>

                    <td className="p-3 text-right">
                      {report.summary.totalInspections}
                    </td>

                    <td className="p-3 text-right">
                      {money(report.summary.earnedAmount)}
                    </td>

                    <td className="p-3 text-right">
                      {money(report.summary.reservedAmount)}
                    </td>

                    <td className="p-3 text-right">
                      {money(report.summary.paidAmount)}
                    </td>

                    <td className="p-3 text-right">
                      {money(report.summary.totalAmount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <div>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-900">
                  Project-wise Incentive Register
                </h3>

                <p className="mt-1 text-xs text-gray-500">
                  {report.total} matching records · Dates in IST
                </p>
              </div>

              <select
                value={limit}
                onChange={event => {
                  setLimit(Number(event.target.value));
                  setPage(1);
                }}
                className="rounded-lg border px-3 py-2 text-sm"
              >
                <option value={25}>25 per page</option>
                <option value={50}>50 per page</option>
                <option value={100}>100 per page</option>
              </select>
            </div>

            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full min-w-[1350px] text-left text-sm">
                <thead className="bg-gray-100 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="p-3">Project / Customer</th>
                    <th className="p-3">Employee</th>
                    <th className="p-3">Eligibility</th>
                    <th className="p-3">Inspection</th>
                    <th className="p-3">Earned At</th>
                    <th className="p-3 text-right">Amount</th>
                    <th className="p-3">Settlement</th>
                    <th className="p-3">Payroll</th>
                    <th className="p-3">Paid At</th>
                    <th className="p-3">Policy</th>
                  </tr>
                </thead>

                <tbody className="divide-y">
                  {report.data.map(record => (
                    <tr
                      key={record.id}
                      className="align-top hover:bg-gray-50"
                    >
                      <td className="p-3">
                        <div className="font-bold text-indigo-700">
                          Project #{record.projectId}
                        </div>

                        <div className="mt-1 font-medium">
                          {record.customerName || '—'}
                        </div>

                        <div className="mt-1 text-xs text-gray-500">
                          {record.projectCity || '—'}
                          {' · '}
                          {record.projectBranch || '—'}
                        </div>

                        <div className="text-xs text-gray-500">
                          K No: {record.kNumber || '—'}
                        </div>
                      </td>

                      <td className="p-3">
                        <div className="font-semibold">
                          {record.staffName ||
                            record.inspectorName ||
                            `Staff #${record.staffId}`}
                        </div>

                        <div className="text-xs text-gray-500">
                          {record.employeeCode || '—'}
                        </div>

                        <div className="text-xs text-gray-500">
                          {record.staffBranch || '—'}
                        </div>
                      </td>

                      <td className="p-3">
                        <span className="inline-block rounded-md bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700">
                          {eligibilityLabel(record)}
                        </span>
                      </td>

                      <td className="p-3">
                        <div>#{record.inspectionId}</div>

                        <div className="mt-1 text-xs text-gray-500">
                          {formatDate(
                            record.inspectionCompletedAt,
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap p-3">
                        {formatDate(record.earnedAt)}
                      </td>

                      <td className="p-3 text-right font-bold">
                        {money(record.amount)}
                      </td>

                      <td className="p-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                            statusStyles[record.settlementStatus] ||
                            'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {record.settlementStatus}
                        </span>

                        {record.reservedAt && (
                          <div className="mt-1 text-xs text-gray-500">
                            Reserved: {formatDate(record.reservedAt)}
                          </div>
                        )}
                      </td>

                      <td className="p-3">
                        {record.payrollId ? (
                          <>
                            <div className="font-semibold">
                              #{record.payrollId}
                            </div>

                            <div className="text-xs text-gray-500">
                              {record.payrollMonth || '—'}
                            </div>

                            <div className="text-xs text-gray-500">
                              {record.payrollStatus || '—'}
                            </div>
                          </>
                        ) : 'Not allocated'}
                      </td>

                      <td className="whitespace-nowrap p-3">
                        {formatDate(record.paidAt)}
                      </td>

                      <td className="p-3">
                        #{record.policyId}
                      </td>
                    </tr>
                  ))}

                  {!report.data.length && (
                    <tr>
                      <td
                        colSpan={10}
                        className="p-10 text-center text-gray-500"
                      >
                        No matching inspection incentive records.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-gray-500">
                Page {report.page} of {report.totalPages}
                {' · '}
                {report.total} records
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() =>
                    setPage(value => Math.max(1, value - 1))
                  }
                  className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Previous
                </button>

                <button
                  type="button"
                  disabled={
                    page >= report.totalPages || loading
                  }
                  onClick={() => setPage(value => value + 1)}
                  className="rounded-lg border px-4 py-2 text-sm font-medium disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}

      <div className="rounded-lg border border-indigo-100 bg-indigo-50 p-3 text-xs leading-relaxed text-indigo-800">
        This is a read-only financial report. Amounts are
        retrieved from the original incentive ledger.
        Historical eligibility is preserved at earning time.
        Employees qualifying under both eligibility types
        receive only one incentive per project.
      </div>
    </section>
  );
}
