'use client';

import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';

const API = process.env.NEXT_PUBLIC_API_BASE_URL;

const TRANSITIONS: Record<string, string[]> = {
  LINKED: ['SCREENING', 'REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  SCREENING: ['INTERVIEW_SCHEDULED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  INTERVIEW_SCHEDULED: ['INTERVIEW_COMPLETED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  INTERVIEW_COMPLETED: ['SHORTLISTED', 'REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  SHORTLISTED: ['DEALER_REVIEW', 'REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  DEALER_REVIEW: ['DEALER_APPROVED', 'DEALER_REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  DEALER_APPROVED: ['OFFER_SENT', 'WITHDRAWN', 'ON_HOLD'],
  OFFER_SENT: ['OFFER_ACCEPTED', 'OFFER_REJECTED', 'WITHDRAWN', 'ON_HOLD'],
  OFFER_ACCEPTED: ['READY_TO_JOIN', 'WITHDRAWN', 'ON_HOLD'],
  READY_TO_JOIN: ['WITHDRAWN', 'ON_HOLD'],
};

const CLOSED_STAGES = [
  'REJECTED',
  'WITHDRAWN',
  'DEALER_REJECTED',
  'OFFER_REJECTED',
];

const REMARKS_REQUIRED = [
  ...CLOSED_STAGES,
  'DEALER_APPROVED',
  'ON_HOLD',
];

const STAGE_COLORS: Record<string, string> = {
  LINKED: 'bg-slate-100 text-slate-700',
  SCREENING: 'bg-blue-100 text-blue-700',
  INTERVIEW_SCHEDULED: 'bg-violet-100 text-violet-700',
  INTERVIEW_COMPLETED: 'bg-indigo-100 text-indigo-700',
  SHORTLISTED: 'bg-cyan-100 text-cyan-700',
  DEALER_REVIEW: 'bg-amber-100 text-amber-800',
  DEALER_APPROVED: 'bg-green-100 text-green-700',
  OFFER_SENT: 'bg-blue-100 text-blue-700',
  OFFER_ACCEPTED: 'bg-emerald-100 text-emerald-700',
  READY_TO_JOIN: 'bg-emerald-100 text-emerald-800',
  DEALER_REJECTED: 'bg-red-100 text-red-700',
  OFFER_REJECTED: 'bg-red-100 text-red-700',
  REJECTED: 'bg-red-100 text-red-700',
  WITHDRAWN: 'bg-slate-200 text-slate-700',
  ON_HOLD: 'bg-orange-100 text-orange-700',
};

const inputClass =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100';

const primaryButton =
  'rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-40';

const secondaryButton =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40';

const EMPTY_CANDIDATE_FORM = {
  candidateName: '',
  mobile: '',
  email: '',
  expectedSalary: '',
  experience: '',
  noticePeriod: '',
  remarks: '',
};

type Candidate = {
  recruitmentPurpose?: 'COMPANY' | 'DEALER_MANPOWER';
  id: number;
  candidateName: string;
  mobile?: string;
  appliedRole?: string;
  department?: string;
  branchName?: string;
  expectedSalary?: number | string;
  experience?: string;
  noticePeriod?: string;
  stage: string;
  isActive: boolean;
  isHidden: boolean;
};

type Mapping = {
  id: number;
  requirementId: number;
  candidateId: number;
  stage: string;
  candidate?: Candidate | null;
  internalRemarks?: string;
  createdByName?: string;
  createdAt: string;
};

type History = {
  id: number;
  previousStage?: string | null;
  newStage: string;
  actorName?: string;
  actorType: string;
  remarks?: string;
  createdAt: string;
};

function label(value?: string | null) {
  return String(value || '').replace(/_/g, ' ');
}

function errorMessage(error: any) {
  const message = error?.response?.data?.message;
  return Array.isArray(message)
    ? message.join(', ')
    : message || error?.message || 'Something went wrong';
}

function money(value?: number | string) {
  if (value == null || value === '') return 'Not specified';

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(value));
}

function dateTime(value: string) {
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
  });
}

function StageBadge({ stage }: { stage: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${
      STAGE_COLORS[stage] || 'bg-slate-100 text-slate-700'
    }`}>
      {label(stage)}
    </span>
  );
}

export default function ManpowerCandidates({
  requirementId,
  requirementStatus,
  vacancies,
}: {
  requirementId: number;
  requirementStatus: string;
  vacancies: number;
}) {
  const base = `${API}/dealer-manpower/requirements/${requirementId}`;

  const canManage = [
    'RECRUITING',
    'PARTIALLY_FILLED',
  ].includes(requirementStatus);

  const [items, setItems] = useState<Mapping[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [newCandidate, setNewCandidate] = useState(
    EMPTY_CANDIDATE_FORM
  );

  const [showPicker, setShowPicker] = useState(false);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState<Candidate[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState('');
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [linkRemarks, setLinkRemarks] = useState('');

  const [stageFilter, setStageFilter] = useState('');
  const [candidateSearch, setCandidateSearch] = useState('');

  const [activeId, setActiveId] = useState<number | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [nextStage, setNextStage] = useState('');
  const [stageRemarks, setStageRemarks] = useState('');

  const active = items.find((item) => item.id === activeId);

  const loadCandidates = useCallback(async () => {
    setLoading(true);

    try {
      const res = await axios.get(`${base}/candidates`, {
        headers: getAuthHeaders(),
      });

      setItems(res.data || []);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [base]);

  useEffect(() => {
    void loadCandidates();
  }, [loadCandidates]);

  useEffect(() => {
    if (!showPicker || !canManage) return;

    const controller = new AbortController();

    setOptionsLoading(true);
    setOptionsError('');
    setOptions([]);

    const timer = setTimeout(async () => {
      try {
        const res = await axios.get(`${base}/candidate-options`, {
          headers: getAuthHeaders(),
          params: { search: search.trim() },
          signal: controller.signal,
        });

        if (!controller.signal.aborted) {
          setOptions(res.data || []);
        }
      } catch (err) {
        if (!axios.isCancel(err)) {
          setOptionsError(errorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setOptionsLoading(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [base, search, showPicker, canManage]);

  useEffect(() => {
    if (activeId === null) return;

    const controller = new AbortController();

    setHistory([]);
    setHistoryLoading(true);
    setHistoryError('');

    axios.get(`${base}/candidates/${activeId}/history`, {
      headers: getAuthHeaders(),
      signal: controller.signal,
    }).then((res) => {
      if (!controller.signal.aborted) {
        setHistory(res.data || []);
      }
    }).catch((err) => {
      if (!axios.isCancel(err)) {
        setHistoryError(errorMessage(err));
      }
    }).finally(() => {
      if (!controller.signal.aborted) {
        setHistoryLoading(false);
      }
    });

    return () => controller.abort();
  }, [base, activeId]);

  function openCreateForm() {
    setShowPicker(false);
    setNewCandidate({ ...EMPTY_CANDIDATE_FORM });
    setError('');
    setSuccess('');
    setShowCreate(true);
  }

  async function createAndLinkCandidate() {
    if (saving || !canManage) return;

    if (!newCandidate.candidateName.trim()) {
      setError('Candidate name is required');
      return;
    }

    if (!newCandidate.mobile.trim()) {
      setError('Mobile number is required');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.post(
        `${base}/candidates/create`,
        {
          ...newCandidate,
          candidateName: newCandidate.candidateName.trim(),
          mobile: newCandidate.mobile.trim(),
          expectedSalary:
            newCandidate.expectedSalary === ''
              ? 0
              : Number(newCandidate.expectedSalary),
        },
        { headers: getAuthHeaders() },
      );

      setShowCreate(false);
      setNewCandidate({ ...EMPTY_CANDIDATE_FORM });
      setSuccess('New candidate created and linked successfully');

      await loadCandidates();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function openPicker() {
    setShowCreate(false);
    setSelected(null);
    setSearch('');
    setLinkRemarks('');
    setError('');
    setSuccess('');
    setShowPicker(true);
  }

  async function linkCandidate() {
    if (!selected || saving || !canManage) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.post(
        `${base}/candidates`,
        {
          candidateId: selected.id,
          remarks: linkRemarks.trim(),
        },
        { headers: getAuthHeaders() },
      );

      setShowPicker(false);
      setSelected(null);
      setSuccess('Candidate linked successfully');

      await loadCandidates();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  function openCandidate(id: number) {
    setNextStage('');
    setStageRemarks('');
    setError('');
    setSuccess('');
    setActiveId(activeId === id ? null : id);
  }

  function allowedStages(item: Mapping) {
    if (item.stage !== 'ON_HOLD') {
      return TRANSITIONS[item.stage] || [];
    }

    const previous = history.find(
      (entry) => entry.newStage === 'ON_HOLD'
    )?.previousStage;

    return [
      ...(previous ? [previous] : []),
      'WITHDRAWN',
      'REJECTED',
    ];
  }

  async function updateStage() {
    if (!active || !nextStage || saving || !canManage) return;

    if (
      REMARKS_REQUIRED.includes(nextStage) &&
      !stageRemarks.trim()
    ) {
      setError('Remarks are required for this stage');
      return;
    }

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      await axios.patch(
        `${base}/candidates/${active.id}/stage`,
        {
          stage: nextStage,
          remarks: stageRemarks.trim(),
        },
        { headers: getAuthHeaders() },
      );

      setNextStage('');
      setStageRemarks('');
      setSuccess('Candidate stage updated successfully');

      await loadCandidates();

      try {
        const res = await axios.get(
          `${base}/candidates/${active.id}/history`,
          { headers: getAuthHeaders() },
        );

        setHistory(res.data || []);
        setHistoryError('');
      } catch (err) {
        setHistoryError(errorMessage(err));
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  const activeCount = items.filter(
    (item) => !CLOSED_STAGES.includes(item.stage)
  ).length;

  const readyCount = items.filter(
    (item) => item.stage === 'READY_TO_JOIN'
  ).length;

  const reviewCount = items.filter(
    (item) => item.stage === 'DEALER_REVIEW'
  ).length;

  const filteredItems = items.filter((item) => {
    if (stageFilter && item.stage !== stageFilter) return false;

    const candidate = item.candidate;

    return [
      candidate?.candidateName,
      candidate?.mobile,
      candidate?.appliedRole,
    ].join(' ').toLowerCase().includes(
      candidateSearch.trim().toLowerCase()
    );
  });

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold">Recruitment Candidates</h3>
          <p className="mt-1 text-sm text-slate-500">
            Manage the candidate pipeline for this dealer requirement.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={openPicker}
              className={secondaryButton}
            >
              + Link Existing
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={openCreateForm}
              className={primaryButton}
            >
              + Create Candidate
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Vacancies', vacancies],
          ['Active Pipeline', activeCount],
          ['Dealer Review', reviewCount],
          ['Ready to Join', readyCount],
        ].map(([title, value]) => (
          <div key={title} className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-500">{title}</p>
            <p className="mt-1 text-2xl font-bold text-indigo-700">
              {loading ? '—' : value}
            </p>
          </div>
        ))}
      </div>

      {!canManage && (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
          Candidate changes are available when the requirement is recruiting.
          Existing candidate records remain visible.
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-700">
          {success}
        </div>
      )}

      {showCreate && canManage && (
        <div className="space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h4 className="font-bold">Create Dealer Manpower Candidate</h4>
              <p className="mt-1 text-xs text-slate-500">
                Create a recruitment profile and automatically link it
                to this manpower requirement.
              </p>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => setShowCreate(false)}
              className={secondaryButton}
            >
              Close
            </button>
          </div>

          <div className="rounded-xl border border-indigo-100 bg-white p-3 text-sm">
            <p className="font-semibold text-indigo-700">
              Dealer Manpower Recruitment
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Applied role and department are fetched from the requirement.
              This candidate will not generate company recruitment joining credit.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {([
              ['candidateName', 'Candidate Name *', 'text', 'Full name'],
              ['mobile', 'Mobile Number *', 'tel', 'Indian mobile number'],
              ['email', 'Email Address', 'email', 'Optional email'],
              ['expectedSalary', 'Expected Monthly Salary (₹)', 'number', 'Expected salary'],
              ['experience', 'Experience', 'text', 'Example: 2 years'],
              ['noticePeriod', 'Notice Period', 'text', 'Example: Immediate'],
            ] as const).map(([field, title, type, placeholder]) => (
              <label key={field} className="block space-y-1">
                <span className="text-sm font-semibold text-slate-700">
                  {title}
                </span>
                <input
                  type={type}
                  min={type === 'number' ? 0 : undefined}
                  step={type === 'number' ? '0.01' : undefined}
                  className={inputClass}
                  disabled={saving}
                  value={newCandidate[field]}
                  placeholder={placeholder}
                  onChange={(e) => setNewCandidate((previous) => ({
                    ...previous,
                    [field]: e.target.value,
                  }))}
                />
              </label>
            ))}
          </div>

          <label className="block space-y-1">
            <span className="text-sm font-semibold text-slate-700">
              Candidate Remarks
            </span>
            <textarea
              rows={3}
              className={inputClass}
              disabled={saving}
              value={newCandidate.remarks}
              onChange={(e) => setNewCandidate((previous) => ({
                ...previous,
                remarks: e.target.value,
              }))}
              placeholder="Additional candidate information"
            />
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowCreate(false)}
              className={secondaryButton}
            >
              Cancel
            </button>

            <button
              type="button"
              disabled={
                saving ||
                !newCandidate.candidateName.trim() ||
                !newCandidate.mobile.trim()
              }
              onClick={createAndLinkCandidate}
              className={primaryButton}
            >
              {saving ? 'Creating...' : 'Create & Link Candidate'}
            </button>
          </div>
        </div>
      )}

      {showPicker && canManage && (
        <div className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold">Select Existing Candidate</h4>
            <button
              type="button"
              disabled={saving}
              onClick={() => setShowPicker(false)}
              className={secondaryButton}
            >
              Close
            </button>
          </div>

          <input
            className={inputClass}
            value={search}
            disabled={saving}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search candidate name, phone, role or department"
          />

          <div className="max-h-64 overflow-y-auto rounded-xl border bg-white">
            {optionsLoading ? (
              <p className="p-4 text-sm text-slate-500">Searching candidates...</p>
            ) : optionsError ? (
              <p className="p-4 text-sm text-red-700">{optionsError}</p>
            ) : options.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No eligible candidates found.</p>
            ) : options.map((candidate) => (
              <button
                key={candidate.id}
                type="button"
                disabled={saving}
                onClick={() => setSelected(candidate)}
                className={`block w-full border-b p-3 text-left ${
                  selected?.id === candidate.id
                    ? 'bg-indigo-100'
                    : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">{candidate.candidateName}</p>
                  <StageBadge stage={candidate.stage} />
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {[
                    candidate.mobile,
                    candidate.appliedRole,
                    candidate.branchName,
                  ].filter(Boolean).join(' · ')}
                </p>
                <p className="mt-1 text-xs text-slate-600">
                  Expected salary: {money(candidate.expectedSalary)}
                </p>
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500">
            Search to find more candidates. Already linked, hidden,
            inactive, rejected and joined candidates are excluded.
          </p>

          {selected && (
            <div className="rounded-xl border border-indigo-200 bg-white p-3">
              <p className="text-xs text-slate-500">Selected candidate</p>
              <p className="font-bold text-indigo-700">
                {selected.candidateName}
              </p>
            </div>
          )}

          <textarea
            className={inputClass}
            rows={2}
            value={linkRemarks}
            disabled={saving}
            onChange={(e) => setLinkRemarks(e.target.value)}
            placeholder="Optional linking remarks"
          />

          <button
            type="button"
            disabled={!selected || saving}
            onClick={linkCandidate}
            className={primaryButton}
          >
            {saving ? 'Saving...' : 'Confirm Candidate Link'}
          </button>

          <div className="border-t pt-3">
            <p className="text-xs text-slate-500">
              Candidate not available in the existing database?
            </p>
            <button
              type="button"
              disabled={saving}
              onClick={openCreateForm}
              className="mt-2 text-sm font-semibold text-indigo-700 underline"
            >
              Create a New Dealer Manpower Candidate
            </button>
            <p className="mt-1 text-xs text-slate-500">
              The new profile will be linked to this requirement automatically.
            </p>
          </div>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <input
          className={inputClass}
          value={candidateSearch}
          onChange={(e) => setCandidateSearch(e.target.value)}
          placeholder="Search linked candidates"
        />

        <select
          className={inputClass}
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
        >
          <option value="">All Candidate Stages</option>
          {Object.keys(STAGE_COLORS).map((stage) => (
            <option key={stage} value={stage}>{label(stage)}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <p className="p-6 text-center text-sm text-slate-500">
          Loading candidates...
        </p>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center">
          <p className="font-semibold">
            {items.length ? 'No matching candidates' : 'No candidates linked yet'}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {items.length
              ? 'Change the applied candidate filters.'
              : 'Link suitable candidates from the Recruitment module.'}
          </p>
        </div>
      ) : filteredItems.map((item) => {
        const candidate = item.candidate;
        const expanded = activeId === item.id;

        const unavailable = !candidate ||
          candidate.isHidden ||
          !candidate.isActive ||
          ['JOINED', 'REJECTED'].includes(candidate.stage);

        return (
          <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200">
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold">
                    {candidate?.candidateName || 'Candidate unavailable'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {[
                      candidate?.appliedRole,
                      candidate?.department,
                      candidate?.branchName,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>

                <StageBadge stage={item.stage} />
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                {[
                  ['Mobile', candidate?.mobile],
                  ['Expected Salary', money(candidate?.expectedSalary)],
                  ['Experience', candidate?.experience],
                  ['Notice Period', candidate?.noticePeriod],
                  ['Recruitment Purpose',
                    candidate?.recruitmentPurpose === 'DEALER_MANPOWER'
                      ? 'Dealer Manpower'
                      : 'Company Recruitment'
                  ],
                  ['Recruitment Stage', label(candidate?.stage)],
                  ['Linked By', item.createdByName],
                ].map(([title, value]) => (
                  <div key={title}>
                    <p className="text-xs text-slate-500">{title}</p>
                    <p className="mt-1 break-words font-semibold">
                      {value || '—'}
                    </p>
                  </div>
                ))}
              </div>

              {unavailable && (
                <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                  Candidate is no longer available for forward recruitment progress.
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Linked: {dateTime(item.createdAt)}
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => openCandidate(item.id)}
                  className={secondaryButton}
                >
                  {expanded ? 'Close Details' : 'Manage / View History'}
                </button>
              </div>
            </div>

            {expanded && (
              <div className="space-y-4 border-t bg-slate-50 p-4">
                {item.internalRemarks && (
                  <div className="rounded-xl border bg-white p-3 text-sm">
                    <p className="font-semibold">Linking Remarks</p>
                    <p className="mt-1 whitespace-pre-wrap text-slate-600">
                      {item.internalRemarks}
                    </p>
                  </div>
                )}

                {canManage &&
                  !historyLoading &&
                  !historyError &&
                  allowedStages(item).length > 0 && (
                  <div className="space-y-3 rounded-xl border border-indigo-200 bg-white p-3">
                    <h4 className="font-bold">Update Candidate Stage</h4>

                    <select
                      className={inputClass}
                      value={nextStage}
                      disabled={saving}
                      onChange={(e) => setNextStage(e.target.value)}
                    >
                      <option value="">Select next stage</option>
                      {allowedStages(item).filter((stage) =>
                        !unavailable ||
                        [...CLOSED_STAGES, 'ON_HOLD'].includes(stage)
                      ).map((stage) => (
                        <option key={stage} value={stage}>
                          {label(stage)}
                        </option>
                      ))}
                    </select>

                    {['DEALER_APPROVED', 'DEALER_REJECTED'].includes(nextStage) && (
                      <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
                        Record only an actual dealer decision.
                        This action is recorded as a CRM update,
                        not a direct dealer portal response.
                      </p>
                    )}

                    <textarea
                      className={inputClass}
                      rows={3}
                      value={stageRemarks}
                      disabled={saving}
                      onChange={(e) => setStageRemarks(e.target.value)}
                      placeholder={
                        REMARKS_REQUIRED.includes(nextStage)
                          ? 'Enter mandatory remarks'
                          : 'Enter stage remarks'
                      }
                    />

                    <button
                      type="button"
                      disabled={
                        saving ||
                        !nextStage ||
                        (
                          REMARKS_REQUIRED.includes(nextStage) &&
                          !stageRemarks.trim()
                        )
                      }
                      onClick={updateStage}
                      className={primaryButton}
                    >
                      {saving ? 'Updating...' : 'Update Candidate Stage'}
                    </button>
                  </div>
                )}

                <h4 className="font-bold">Candidate Stage History</h4>

                {historyLoading ? (
                  <p className="text-sm text-slate-500">Loading history...</p>
                ) : historyError ? (
                  <p className="text-sm text-red-700">{historyError}</p>
                ) : history.length === 0 ? (
                  <p className="text-sm text-slate-500">No history recorded.</p>
                ) : history.map((entry) => (
                  <div key={entry.id} className="border-l-2 border-indigo-300 pl-3">
                    <div className="rounded-xl border bg-white p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {entry.previousStage && (
                          <>
                            <StageBadge stage={entry.previousStage} />
                            <span className="text-slate-400">→</span>
                          </>
                        )}
                        <StageBadge stage={entry.newStage} />
                      </div>
                      <p className="mt-2 text-xs text-slate-500">
                        {entry.actorName || entry.actorType} · {dateTime(entry.createdAt)}
                      </p>
                      {entry.remarks && (
                        <p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">
                          {entry.remarks}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </article>
        );
      })}

      <p className="border-t pt-3 text-xs text-slate-500">
        Candidate selection and offer acceptance do not fulfil vacancies.
        Vacancy fulfilment will be calculated from confirmed deployments.
      </p>
    </section>
  );
}
