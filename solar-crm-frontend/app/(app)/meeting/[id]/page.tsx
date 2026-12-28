'use client';

import Link from 'next/link';
import axios from 'axios';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getAuthHeaders } from '@/lib/authHeaders';
import { Capacitor } from '@capacitor/core';
import { CallControl } from '@/lib/callControl';
import dayjs, { Dayjs } from 'dayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';

import {
  FeedbackHistory,
  type SiteVisitFeedback,
} from '@/app/components/meeting/CustomerSiteVisitFeedback';

type Meeting = {
  id: number;
  meetingGroupId?: number | null;
  leadId: number;
  followupId?: number | null;
  customerName: string;
  mobile: string;
  address?: string | null;
  scheduledAt: string;
  assignedTo?: number | null;
  assignedToName?: string | null;
  meetingType: string;
  meetingCategory?: string | null;
    status: string;
  meetingRating?: number | null;
  meetingRatedBy?: number | null;
  meetingRatedByName?: string | null;
  meetingRatedAt?: string | null;
  solarStoreId?: number | null;
  notes?: string | null;
  reason?: string | null;
  outcome?: string | null;
  nextAction?: string | null;
  managerRemarks?: string | null;
  siteObservation?: string | null;
  gpsLatitude?: number | null;
  gpsLongitude?: number | null;
  gpsAddress?: string | null;
  gpsPhotoUrl?: string | null;
audioUrl?: string | null;
  solarMiterName?: string | null;
  solarMiterPhone?: string | null;
  solarMiterPayout?: number | null;
  solarMiterAadharFrontUrl?: string | null;
  solarMiterAadharBackUrl?: string | null;
  solarMiterBankProofUrl?: string | null;
  panelGivenToCustomerKw?: number | null;
panelOffered?: string | null;

inverterCapacityKw?: number | null;
inverterOffered?: string | null;

structureKw?: number | null;
structureOffered?: string | null;

proposedSystemKw?: number | null;
  meetingCount?: number | null;
  convertToProject?: boolean | null;
  createdBy?: number | null;
  createdByName?: string | null;
  updatedBy?: number | null;
  updatedByName?: string | null;
  createdAt: string;
  updatedAt: string;
};

type DetailResponse = {
  customerFeedback?: SiteVisitFeedback | null;
  customerFeedbackHistory?: SiteVisitFeedback[];
  latestMeeting: Meeting;
  history: Meeting[];
};

type CalculatorResult = {
  id: number;
  meetingId?: number | null;
  leadId?: number | null;
  customerName?: string | null;
  customerPhone?: string | null;
  customerCity?: string | null;
  panelCost?: number | string;
  ongridCost?: number | string;
  structureCost?: number | string;
  electricalCost?: number | string;
  transportationCost?: number | string;
  marginAmount?: number | string;
  batteryCost?: number | string;
  totalProjectCost?: number | string;
  createdAt: string;
};

type User = {
  id: number;
  name: string;
  email?: string;
  roles?: string[];
};

type MeetingReviewRemark = {
  id: number;
  meetingId: number;
  meetingGroupId?: number | null;
  remark: string;
  createdBy?: number | null;
  createdByName?: string | null;
  createdByRole?: string | null;
  createdAt: string;
};


type MeetingVerificationStatus =
  | 'INTERESTED'
  | 'NOT_INTERESTED'
  | 'FAKE';

type MeetingVerificationRecord = {
  id: number;
  meetingId: number;
  meetingGroupId: number;
  managerUserId: number;
  status: MeetingVerificationStatus;
  remarks: string | null;
  verifiedBy: number;
  verifiedByName: string;
  verifiedAt: string;
};

type MeetingVerificationResponse = {
  meetingGroupId: number;
  status: MeetingVerificationStatus | 'PENDING_VERIFICATION';
  latest: MeetingVerificationRecord | null;
  history: MeetingVerificationRecord[];
};

const verificationLabels = {
  INTERESTED: 'Interested',
  NOT_INTERESTED: 'Not Interested',
  FAKE: 'Fake',
  PENDING_VERIFICATION: 'Pending Verification',
};

type ActionOption =
  | ''
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ON_HOLD'
  | 'RESCHEDULED'
  | 'CNR';

const backendUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

export default function MeetingDetailPage() {
  const params = useParams();
  const router = useRouter();
  const meetingId = String(params?.id || '');

  const [loading, setLoading] = useState(true);
  const [savingDetails, setSavingDetails] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
    const [savingMeetingRating, setSavingMeetingRating] =
    useState(false);

  const [ratingMessage, setRatingMessage] =
    useState('');

  const [ratingError, setRatingError] =
    useState('');

  const [currentUserId, setCurrentUserId] =
    useState<number | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const [latestMeeting, setLatestMeeting] = useState<Meeting | null>(null);
  const [history, setHistory] = useState<Meeting[]>([]);

  const [
    customerFeedbackHistory,
    setCustomerFeedbackHistory,
  ] = useState<SiteVisitFeedback[] | null>(null);
  const [calculators, setCalculators] = useState<CalculatorResult[]>([]);
  const [materialOptions, setMaterialOptions] = useState<{
  panels: { id: number; label: string }[];
  inverters: {
    id: string;
    label: string;
    inverterType: string;
  }[];
  structures: { id: number; label: string }[];
}>({
  panels: [],
  inverters: [],
  structures: [],
});
  const [reviewRemarks, setReviewRemarks] =
  useState<MeetingReviewRemark[]>([]);


const [verification, setVerification] =
  useState<MeetingVerificationResponse | null>(null);

const [verificationStatus, setVerificationStatus] =
  useState<MeetingVerificationStatus | ''>('');

const [verificationRemarks, setVerificationRemarks] =
  useState('');

const [verificationLoading, setVerificationLoading] =
  useState(false);

const [verificationSaving, setVerificationSaving] =
  useState(false);

const [verificationError, setVerificationError] =
  useState('');

const [verificationMessage, setVerificationMessage] =
  useState('');

const [reviewRemarkText, setReviewRemarkText] =
  useState('');

const [reviewRemarkSaving, setReviewRemarkSaving] =
  useState(false);
  const [currentUserRoles, setCurrentUserRoles] = useState<string[]>([]);
const [meetingManagers, setMeetingManagers] = useState<User[]>([]);
const [reassignManagerId, setReassignManagerId] = useState('');
const [reassignScope, setReassignScope] = useState<'single' | 'group'>('group');
const [reassigning, setReassigning] = useState(false);

  const [selectedAction, setSelectedAction] = useState<ActionOption>('');
  const [reschedulePhotoFile, setReschedulePhotoFile] = useState<File | null>(null);
const [rescheduleAudioFile, setRescheduleAudioFile] = useState<File | null>(null);
  const [convertSliderValue, setConvertSliderValue] = useState(0);
  const [convertingProject, setConvertingProject] = useState(false);
  const [followUpNote, setFollowUpNote] = useState('');
const [followUpDate, setFollowUpDate] = useState('');
const [creatingFollowUp, setCreatingFollowUp] = useState(false);

  const [form, setForm] = useState({
    scheduledAt: '',
    assignedToName: '',
    meetingType: 'SITE_VISIT',
    meetingCategory: 'COMPANY_MEETING',
    status: 'SCHEDULED',
    notes: '',
    reason: '',
    outcome: '',
    nextAction: '',
    managerRemarks: '',
    siteObservation: '',
   panelGivenToCustomerKw: '',
panelOffered: '',

inverterCapacityKw: '',
inverterOffered: '',

structureKw: '',
structureOffered: '',

proposedSystemKw: '',
    meetingCount: '',
  });

  const fetchDetail = async () => {
    if (!meetingId) return;

    try {
      setLoading(true);
      setError('');
      const res = await axios.get<DetailResponse>(
        `${backendUrl}/meetings/${meetingId}/detail`,
        {
          headers: getAuthHeaders(),
        }
      );

      const latest = res.data?.latestMeeting || null;
      const timeline = Array.isArray(res.data?.history) ? res.data.history : [];

      setLatestMeeting(latest);
      setHistory(timeline);

      setCustomerFeedbackHistory(
        Array.isArray(res.data?.customerFeedbackHistory)
          ? res.data.customerFeedbackHistory
          : null,
      );

      if (latest) {
        setForm({
          scheduledAt: latest.scheduledAt
            ? new Date(
                new Date(latest.scheduledAt).getTime() +
                  330 * 60 * 1000,
              ).toISOString().slice(0, 16)
            : '',
          assignedToName: latest.assignedToName || '',
          meetingType: latest.meetingType || 'SITE_VISIT',
          meetingCategory: latest.meetingCategory || 'COMPANY_MEETING',
          status: latest.status || 'SCHEDULED',
          notes: latest.notes || '',
          reason: latest.reason || '',
          outcome: latest.outcome || '',
          nextAction: latest.nextAction || '',
          managerRemarks: latest.managerRemarks || '',
          siteObservation: latest.siteObservation || '',
          panelGivenToCustomerKw:
            latest.panelGivenToCustomerKw !== null &&
            latest.panelGivenToCustomerKw !== undefined
              ? String(latest.panelGivenToCustomerKw)
              : '',
              panelOffered: latest.panelOffered || '',
          inverterCapacityKw:
            latest.inverterCapacityKw !== null &&
            latest.inverterCapacityKw !== undefined
              ? String(latest.inverterCapacityKw)
              : '',
              inverterOffered: latest.inverterOffered || '',
          structureKw:
            latest.structureKw !== null && latest.structureKw !== undefined
              ? String(latest.structureKw)
              : '',
              structureOffered: latest.structureOffered || '',
          proposedSystemKw:
            latest.proposedSystemKw !== null &&
            latest.proposedSystemKw !== undefined
              ? String(latest.proposedSystemKw)
              : '',
          meetingCount:
            latest.meetingCount !== null && latest.meetingCount !== undefined
              ? String(latest.meetingCount)
              : '',
        });
      }
    } catch (err: any) {
      console.error(err);
      setError(
        err?.response?.data?.message || err?.message || 'Failed to load meeting detail'
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchCalculators = async () => {
  if (!meetingId) return;

  try {
    const res = await axios.get<CalculatorResult[]>(
      `${backendUrl}/calculator/meeting/${meetingId}`,
      {
        headers: getAuthHeaders(),
      }
    );

    setCalculators(Array.isArray(res.data) ? res.data : []);
  } catch (err) {
    console.error(err);
    setCalculators([]);
  }
};

const fetchReviewRemarks = async () => {
  if (!meetingId) return;

  try {
    const res = await axios.get<MeetingReviewRemark[]>(
      `${backendUrl}/meetings/${meetingId}/review-remarks`,
      {
        headers: getAuthHeaders(),
      },
    );

    setReviewRemarks(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  } catch (err) {
    console.error(
      'Failed to load meeting review remarks:',
      err,
    );

    setReviewRemarks([]);
  }
};


const canVerifyMeeting =
  currentUserRoles.includes('OWNER') ||
  currentUserRoles.includes('MEETING_ASSISTANT');

const hasCompletedMeeting =
  latestMeeting?.status === 'COMPLETED' ||
  history.some((item) => item.status === 'COMPLETED');

const fetchMeetingVerification = async () => {
  if (!meetingId || !canVerifyMeeting) return false;

  try {
    setVerificationLoading(true);
    setVerificationError('');

    const res =
      await axios.get<MeetingVerificationResponse>(
        `${backendUrl}/meetings/${meetingId}/verification`,
        { headers: getAuthHeaders() },
      );

    setVerification(res.data);
    setVerificationStatus(res.data.latest?.status || '');
    setVerificationRemarks(res.data.latest?.remarks || '');

    return true;
  } catch (err: any) {
    setVerification(null);
    setVerificationError(
      err?.response?.data?.message ||
      'Failed to load meeting verification',
    );

    return false;
  } finally {
    setVerificationLoading(false);
  }
};

useEffect(() => {
  setVerification(null);
  setVerificationStatus('');
  setVerificationRemarks('');
  setVerificationMessage('');
  setVerificationError('');

  if (canVerifyMeeting && meetingId) {
    fetchMeetingVerification();
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [meetingId, canVerifyMeeting]);

const submitMeetingVerification = async () => {
  if (
    !canVerifyMeeting ||
    !hasCompletedMeeting ||
    !verificationStatus ||
    verificationSaving ||
    verificationLoading ||
    !verification
  ) return;

  try {
    setVerificationSaving(true);
    setVerificationError('');
    setVerificationMessage('');

    await axios.post(
      `${backendUrl}/meetings/${meetingId}/verification`,
      {
        status: verificationStatus,
        remarks: verificationRemarks.trim(),
      },
      { headers: getAuthHeaders() },
    );

    const refreshed = await fetchMeetingVerification();

    setVerificationMessage(
      refreshed
        ? 'Meeting verification saved successfully.'
        : 'Verification saved. Refresh the page to view it.',
    );
  } catch (err: any) {
    setVerificationError(
      err?.response?.data?.message ||
      'Failed to save meeting verification',
    );
  } finally {
    setVerificationSaving(false);
  }
};

const canManageMeetingRating = (() => {
  if (!latestMeeting || !currentUserId) {
    return false;
  }

  if (currentUserRoles.includes('SOLAR_STORE')) {
    return (
      Number(latestMeeting.solarStoreId) > 0 &&
      Number(latestMeeting.createdBy) === currentUserId
    );
  }

  if (currentUserRoles.includes('OWNER')) {
    return true;
  }

  if (currentUserRoles.includes('SOLAR_FRANCHISE')) {
    return (
      Number(latestMeeting.createdBy) === currentUserId ||
      Number(latestMeeting.assignedTo) === currentUserId
    );
  }

  if (currentUserRoles.includes('MEETING_ASSISTANT')) {
    return true;
  }

  if (currentUserRoles.includes('MEETING_MANAGER')) {
    return (
      Number(latestMeeting.assignedTo) === currentUserId
    );
  }

  return false;
})();

const canReassignMeeting =
  currentUserRoles.includes('OWNER') ||
  currentUserRoles.includes('MARKETING_HEAD');

  const canAddReviewRemark =
  currentUserRoles.includes('MEETING_ASSISTANT') ||
  currentUserRoles.includes('OWNER') ||
  currentUserRoles.includes('MARKETING_HEAD');

  const fetchMaterialOptions = async () => {
  try {
    const res = await axios.get(
      `${backendUrl}/calculator/meeting-material-options`,
      {
        headers: getAuthHeaders(),
      },
    );

    const data = res.data;

    setMaterialOptions({
      panels: Array.isArray(data?.panels)
        ? data.panels
        : [],
      inverters: Array.isArray(data?.inverters)
        ? data.inverters
        : [],
      structures: Array.isArray(data?.structures)
        ? data.structures
        : [],
    });
  } catch (err) {
    console.error(
      'Failed to fetch meeting material options:',
      err,
    );

    setMaterialOptions({
      panels: [],
      inverters: [],
      structures: [],
    });
  }
};

const fetchMeetingManagers = async () => {
  try {
    const res = await axios.get(`${backendUrl}/users/meeting-managers`, {
      headers: getAuthHeaders(),
    });

    setMeetingManagers(Array.isArray(res.data) ? res.data : []);
  } catch (err) {
    console.error('Failed to fetch meeting managers:', err);
    setMeetingManagers([]);
  }
};

  useEffect(() => {
  const storedUser = localStorage.getItem('user');

  if (storedUser) {
    try {
            const parsed = JSON.parse(storedUser);

      setCurrentUserId(
        Number(parsed?.id ?? parsed?.sub) || null,
      );

      setCurrentUserRoles(
        Array.isArray(parsed?.roles)
          ? parsed.roles
          : [],
      );
    } catch {}
  }

  fetchDetail();
fetchCalculators();
fetchReviewRemarks();
fetchMeetingManagers();
fetchMaterialOptions();

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [meetingId]);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const scheduledAtValue = form.scheduledAt
  ? dayjs(form.scheduledAt)
  : null;

  const followUpDateValue = followUpDate
  ? dayjs(followUpDate)
  : null;

const updateScheduledDatePart = (newDate: Dayjs | null) => {
  if (!newDate) {
    setForm((prev) => ({
      ...prev,
      scheduledAt: '',
    }));
    return;
  }

  const base = form.scheduledAt ? dayjs(form.scheduledAt) : dayjs();

  const merged = newDate
    .hour(base.hour())
    .minute(base.minute())
    .second(0)
    .millisecond(0);

  setForm((prev) => ({
    ...prev,
    scheduledAt: merged.format('YYYY-MM-DDTHH:mm'),
  }));
};

const updateScheduledTimePart = (newTime: Dayjs | null) => {
  if (!newTime) return;

  const base = form.scheduledAt ? dayjs(form.scheduledAt) : dayjs();

  const merged = base
    .hour(newTime.hour())
    .minute(newTime.minute())
    .second(0)
    .millisecond(0);

  setForm((prev) => ({
    ...prev,
    scheduledAt: merged.format('YYYY-MM-DDTHH:mm'),
  }));
};

const updateFollowUpDatePart = (newDate: Dayjs | null) => {
  if (!newDate) {
    setFollowUpDate('');
    return;
  }

  const base = followUpDate ? dayjs(followUpDate) : dayjs();

  const merged = newDate
    .hour(base.hour())
    .minute(base.minute())
    .second(0)
    .millisecond(0);

  setFollowUpDate(merged.format('YYYY-MM-DDTHH:mm'));
};

const updateFollowUpTimePart = (newTime: Dayjs | null) => {
  if (!newTime) return;

  const base = followUpDate ? dayjs(followUpDate) : dayjs();

  const merged = base
    .hour(newTime.hour())
    .minute(newTime.minute())
    .second(0)
    .millisecond(0);

  setFollowUpDate(merged.format('YYYY-MM-DDTHH:mm'));
};

  const formatCurrency = (value: number | string | undefined | null) => {
  const num = Number(value || 0);

  return num.toLocaleString('en-IN', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
};

  const statusBadgeClass = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-green-600';
      case 'CANCELLED':
        return 'bg-red-600';
      case 'RESCHEDULED':
        return 'bg-yellow-500';
      case 'CONVERTED_TO_PROJECT':
        return 'bg-purple-600';
      case 'ON_HOLD':
        return 'bg-orange-600';
      case 'CNR':
        return 'bg-orange-500';
      case 'NO_SHOW':
        return 'bg-gray-600';
      default:
        return 'bg-blue-600';
    }
  };

  const mapsUrl = useMemo(() => {
    if (!latestMeeting) return '';

    if (latestMeeting.gpsLatitude && latestMeeting.gpsLongitude) {
      return `https://www.google.com/maps/search/?api=1&query=${latestMeeting.gpsLatitude},${latestMeeting.gpsLongitude}`;
    }

    const fallbackAddress = latestMeeting.gpsAddress || latestMeeting.address || '';
    if (!fallbackAddress.trim()) return '';

    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      fallbackAddress
    )}`;
  }, [latestMeeting]);

  const handleCall = async (phone?: string | null) => {
  const number = String(phone || '').trim();

  if (!number) {
    alert('No mobile number available');
    return;
  }

  try {
    if (Capacitor.isNativePlatform()) {
      const plugin = (window as any).Capacitor?.Plugins?.CallControl || CallControl;
      await plugin.placeCall({ number });
    } else {
      window.location.href = `tel:${number}`;
    }
  } catch (err) {
    console.error(err);
    alert('Failed to start call');
  }
};

const reassignMeeting = async () => {
  if (!latestMeeting) return;

  const selectedManager = meetingManagers.find(
    (manager) => String(manager.id) === reassignManagerId,
  );

  if (!selectedManager) {
    setError('Please select meeting manager');
    return;
  }

  try {
    setReassigning(true);
    setError('');
    setMessage('');

    await axios.patch(
      `${backendUrl}/meetings/${latestMeeting.id}/reassign`,
      {
        assignedTo: selectedManager.id,
        assignedToName: selectedManager.name,
        scope: reassignScope,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setMessage('Meeting reassigned successfully');
    setReassignManagerId('');
    setReassignScope('group');
    await fetchDetail();
  } catch (err: any) {
    console.error(err);
    setError(
      err?.response?.data?.message ||
        err?.message ||
        'Failed to reassign meeting',
    );
  } finally {
    setReassigning(false);
  }
};

const submitReviewRemark = async () => {
  if (!latestMeeting) return;

  const remark =
    reviewRemarkText.trim();

  if (!remark) {
    setError(
      'Please enter a review remark',
    );
    return;
  }

  try {
    setReviewRemarkSaving(true);
    setError('');
    setMessage('');

    await axios.post(
      `${backendUrl}/meetings/${latestMeeting.id}/review-remarks`,
      {
        remark,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setReviewRemarkText('');

    setMessage(
      'Review remark added successfully',
    );

    await fetchReviewRemarks();
  } catch (err: any) {
    console.error(err);

    setError(
      err?.response?.data?.message ||
        err?.message ||
        'Failed to add review remark',
    );
  } finally {
    setReviewRemarkSaving(false);
  }
};

const updateMeetingRating = async (
  meetingRating: number | null,
) => {
  if (
    !latestMeeting ||
    !canManageMeetingRating ||
    savingMeetingRating ||
    savingDetails ||
    savingAction ||
    reassigning ||
    convertingProject
  ) {
    return;
  }

  if (
    (latestMeeting.meetingRating ?? null) ===
    meetingRating
  ) {
    return;
  }

  try {
    setSavingMeetingRating(true);
    setRatingMessage('');
    setRatingError('');

    const targetMeetingId = latestMeeting.id;

    const res = await axios.patch<Meeting>(
      `${backendUrl}/meetings/${targetMeetingId}`,
      { meetingRating },
      {
        headers: getAuthHeaders(),
      },
    );

    const storedUser = localStorage.getItem('user');

    let ratedByName = '';

    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);

        ratedByName =
          parsed?.name || parsed?.email || '';
      } catch {}
    }

    const ratingFields = {
      meetingRating:
        res.data.meetingRating ?? null,

      meetingRatedBy:
        res.data.meetingRatedBy ?? null,

      meetingRatedAt:
        res.data.meetingRatedAt ?? null,

      meetingRatedByName:
        res.data.meetingRatedByName ||
        (
          Number(res.data.meetingRatedBy) ===
          currentUserId
            ? ratedByName
            : ''
        ) ||
        (
          res.data.meetingRatedBy
            ? `User #${res.data.meetingRatedBy}`
            : null
        ),
    };

    setLatestMeeting((prev) =>
      prev && prev.id === targetMeetingId
        ? {
            ...prev,
            ...ratingFields,
          }
        : prev,
    );

    setHistory((prev) =>
      prev.map((item) =>
        item.id === targetMeetingId
          ? {
              ...item,
              ...ratingFields,
            }
          : item,
      ),
    );

    setRatingMessage(
      meetingRating === null
        ? 'Meeting rating removed successfully'
        : 'Meeting rating updated successfully',
    );
  } catch (err: any) {
    console.error(err);

    const errorMessage =
      err?.response?.data?.message;

    setRatingError(
      Array.isArray(errorMessage)
        ? errorMessage.join(', ')
        : errorMessage ||
          'Failed to update meeting rating',
    );
  } finally {
    setSavingMeetingRating(false);
  }
};

  const saveDetails = async () => {
    if (!latestMeeting) return;

    try {
      setSavingDetails(true);
      setError('');
      setMessage('');

      await axios.patch(
        `${backendUrl}/meetings/${latestMeeting.id}`,
        {
          scheduledAt: form.scheduledAt
            ? new Date(
                `${form.scheduledAt}:00+05:30`,
              ).toISOString()
            : undefined,
          meetingType: form.meetingType,
          meetingCategory: form.meetingCategory,
          notes: form.notes || undefined,
          reason: form.reason || undefined,
          outcome: form.outcome || undefined,
          nextAction: form.nextAction || undefined,
          managerRemarks: form.managerRemarks || undefined,
          siteObservation: form.siteObservation || undefined,
          panelGivenToCustomerKw: form.panelGivenToCustomerKw
  ? Number(form.panelGivenToCustomerKw)
  : undefined,

panelOffered: form.panelOffered.trim() || undefined,

inverterCapacityKw: form.inverterCapacityKw
  ? Number(form.inverterCapacityKw)
  : undefined,

inverterOffered: form.inverterOffered.trim() || undefined,

structureKw: form.structureKw
  ? Number(form.structureKw)
  : undefined,

structureOffered: form.structureOffered.trim() || undefined,

proposedSystemKw: form.proposedSystemKw
  ? Number(form.proposedSystemKw)
  : undefined,
          meetingCount: form.meetingCount ? Number(form.meetingCount) : undefined,
        },
        {
          headers: getAuthHeaders(),
        }
      );

      setMessage('Meeting details updated successfully');
      await fetchDetail();
    } catch (err: any) {
      console.error(err);
      setError(
        err?.response?.data?.message || err?.message || 'Failed to update details'
      );
    } finally {
      setSavingDetails(false);
    }
  };

  const uploadMeetingProof = async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(`${backendUrl}/meetings/proof/upload`, {
    method: 'POST',
    headers: {
      Authorization: getAuthHeaders().Authorization,
    },
    body: formData,
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.message || 'Proof upload failed');
  }

  return data.fileUrl || '';
};

  const applyAction = async () => {
  if (!latestMeeting || !selectedAction) return;

  const actionReason = String(
    form.reason || '',
  ).trim();

  const isCompletedSiteVisit =
    selectedAction === 'COMPLETED' &&
    latestMeeting.meetingType === 'SITE_VISIT';

  if (isCompletedSiteVisit && !reschedulePhotoFile) {
    setError('Please attach GPS/Site photo before completing site visit');
    return;
  }

  if (selectedAction === 'CANCELLED' && !actionReason) {
    setError('Please enter reason before cancelling meeting');
    return;
  }

  if (selectedAction === 'ON_HOLD' && !actionReason) {
    setError('Please enter reason before putting meeting on hold');
    return;
  }

  if (selectedAction === 'CNR' && !actionReason) {
    setError(
      'Please enter reason before marking CNR',
    );
    return;
  }

  if (
  selectedAction === 'RESCHEDULED' &&
  !actionReason
) {
  setError(
    'Please enter reason before rescheduling meeting',
  );
  return;
}

if (
  selectedAction === 'COMPLETED' &&
  !String(form.outcome || '').trim()
) {
  setError(
    'Please enter outcome before completing meeting',
  );
  return;
}

  if (selectedAction === 'RESCHEDULED' && !form.scheduledAt) {
    setError('Please select new scheduled time for rescheduled action');
    return;
  }

  if (
    selectedAction === 'RESCHEDULED' &&
    !reschedulePhotoFile &&
    !rescheduleAudioFile
  ) {
    setError('Please attach GPS photo or audio recording before rescheduling');
    return;
  }

  try {
    setSavingAction(true);
    setError('');
    setMessage('');

    let gpsPhotoUrl = '';
    let audioUrl = '';

    if (selectedAction === 'RESCHEDULED' || isCompletedSiteVisit) {
      if (reschedulePhotoFile) {
        gpsPhotoUrl = await uploadMeetingProof(reschedulePhotoFile);
      }

      if (rescheduleAudioFile) {
        audioUrl = await uploadMeetingProof(rescheduleAudioFile);
      }
    }

    await axios.patch(
      `${backendUrl}/meetings/${latestMeeting.id}/action`,
      {
        status: selectedAction,
        newScheduledAt:
          selectedAction === 'RESCHEDULED'
            ? new Date(
                `${form.scheduledAt}:00+05:30`,
              ).toISOString()
            : undefined,
        gpsPhotoUrl: gpsPhotoUrl || undefined,
        audioUrl: audioUrl || undefined,
        reason: form.reason || undefined,
        outcome: form.outcome || undefined,
        nextAction: form.nextAction || undefined,
        managerRemarks: form.managerRemarks || undefined,
        notes: form.notes || undefined,
        panelGivenToCustomerKw:
  selectedAction === 'RESCHEDULED' &&
  form.panelGivenToCustomerKw
    ? Number(form.panelGivenToCustomerKw)
    : undefined,

panelOffered:
  selectedAction === 'RESCHEDULED'
    ? form.panelOffered.trim() || undefined
    : undefined,

inverterCapacityKw:
  selectedAction === 'RESCHEDULED' &&
  form.inverterCapacityKw
    ? Number(form.inverterCapacityKw)
    : undefined,

inverterOffered:
  selectedAction === 'RESCHEDULED'
    ? form.inverterOffered.trim() || undefined
    : undefined,

structureKw:
  selectedAction === 'RESCHEDULED' &&
  form.structureKw
    ? Number(form.structureKw)
    : undefined,

structureOffered:
  selectedAction === 'RESCHEDULED'
    ? form.structureOffered.trim() || undefined
    : undefined,

proposedSystemKw:
  selectedAction === 'RESCHEDULED' &&
  form.proposedSystemKw
    ? Number(form.proposedSystemKw)
    : undefined,
      },
      {
        headers: getAuthHeaders(),
      }
    );

    setMessage(`Meeting action ${selectedAction} saved successfully`);
    setSelectedAction('');
    setReschedulePhotoFile(null);
    setRescheduleAudioFile(null);
    await fetchDetail();
  } catch (err: any) {
    console.error(err);
    setError(
      err?.response?.data?.message || err?.message || 'Failed to save action'
    );
  } finally {
    setSavingAction(false);
  }
};

const createMeetingFollowUp = async () => {
  if (!latestMeeting) return;

  if (!followUpNote.trim()) {
  setError('Please enter follow-up note');
  return;
}

  if (!followUpDate) {
    setError('Please choose follow-up date and time');
    return;
  }

  try {
    setCreatingFollowUp(true);
    setError('');
    setMessage('');

    await axios.post(
      `${backendUrl}/followup/create`,
      {
        meetingId: latestMeeting.id,
        leadId: latestMeeting.leadId || undefined,
        customerName: latestMeeting.customerName || '',
        customerPhone: latestMeeting.mobile || '',
        assignedTo: latestMeeting.assignedTo || undefined,
        note: followUpNote,
        followUpDate: new Date(followUpDate).toISOString(),
        status: 'PENDING',
        sourceModule: 'MEETING',
        sourceStage: 'MEETING_DETAIL',
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setFollowUpNote('');
    setFollowUpDate('');
    setMessage('Meeting followup created successfully');
  } catch (err: any) {
    console.error(err);
    setError(
      err?.response?.data?.message ||
        err?.message ||
        'Failed to create meeting followup',
    );
  } finally {
    setCreatingFollowUp(false);
  }
};

  const convertToProject = async () => {
  if (!latestMeeting) return;

    const hasMeetingAddress =
    String(latestMeeting.address || '').trim() ||
    String(latestMeeting.gpsAddress || '').trim();

  if (!hasMeetingAddress) {
    setError('Meeting address is required before converting to project.');
    setConvertSliderValue(0);
    return;
  }

  const confirmed = window.confirm(
    'Convert this meeting to project? You will be taken to the Project Create form to complete details and upload required documents.',
  );

  if (!confirmed) {
    setConvertSliderValue(0);
    return;
  }

  try {
    setConvertingProject(true);
    setError('');
    setMessage('');

    await axios.patch(
      `${backendUrl}/meetings/${latestMeeting.id}/action`,
      {
        status: 'CONVERTED_TO_PROJECT',
        reason: form.reason || undefined,
        outcome: form.outcome || undefined,
        nextAction:
          form.nextAction ||
          'Ready for project creation',
        managerRemarks:
          form.managerRemarks || undefined,
        notes: form.notes || undefined,
        convertToProject: true,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setConvertSliderValue(0);

    window.location.href = `/project/create?meetingId=${latestMeeting.id}`;
  } catch (err: any) {
    console.error(err);
    setError(
      err?.response?.data?.message ||
        err?.message ||
        'Failed to start project conversion',
    );
    setConvertSliderValue(0);
  } finally {
    setConvertingProject(false);
  }
};

  const handleConvertSliderChange = async (value: number) => {
    setConvertSliderValue(value);

    if (value >= 100 && !convertingProject) {
      await convertToProject();
    }
  };

  const resetConvertSlider = () => {
    if (convertingProject) return;
    setConvertSliderValue(0);
  };

  if (loading) {
    return <div className="p-6">Loading meeting detail...</div>;
  }

  if (!latestMeeting) {
    return (
      <div className="p-6">
        <p className="text-red-600">Meeting not found</p>
        <Link href="/meeting" className="mt-4 inline-block text-blue-600">
          Back to Meeting
        </Link>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Meeting Detail</h1>
          <p className="text-sm text-gray-600">
            Latest editable meeting record with full history inside
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
  <Link
    href="/meeting"
    className="rounded bg-gray-600 px-4 py-2 text-white"
  >
    Back
  </Link>

  <button
  type="button"
  onClick={() => handleCall(latestMeeting.mobile)}
  className="rounded bg-green-700 px-4 py-2 text-white"
>
  📞 Call
</button>

  <Link
    href={`/calculator?meetingId=${latestMeeting.id}&leadId=${latestMeeting.leadId}&name=${encodeURIComponent(
      latestMeeting.customerName || ''
    )}&phone=${encodeURIComponent(latestMeeting.mobile || '')}&city=${encodeURIComponent(
      latestMeeting.gpsAddress || latestMeeting.address || ''
    )}&electricityBill=${latestMeeting.panelGivenToCustomerKw || 0}`}
    className="rounded bg-orange-600 px-4 py-2 text-white"
  >
    Open New Calculator
  </Link>

  <button
    onClick={() => {
      router.refresh();
      fetchDetail();
fetchCalculators();
fetchReviewRemarks();
    }}
    className="rounded bg-blue-600 px-4 py-2 text-white"
  >
    Refresh
  </button>
</div>
      </div>

      {(message || error) && (
        <div className="mb-4">
          {message ? <p className="text-green-600">{message}</p> : null}
          {error ? <p className="text-red-600">{error}</p> : null}
        </div>
      )}

      {canReassignMeeting && (
  <div className="mb-6 rounded border bg-white p-6">
    <h2 className="mb-4 text-xl font-semibold">Reassign Meeting Manager</h2>

    <div className="grid gap-4 md:grid-cols-3">
      <select
        value={reassignManagerId}
        onChange={(e) => setReassignManagerId(e.target.value)}
        className="rounded border p-2"
      >
        <option value="">Select Meeting Manager</option>
        {meetingManagers.map((manager) => (
          <option key={manager.id} value={manager.id}>
            {manager.name} ({manager.id})
          </option>
        ))}
      </select>

      <select
        value={reassignScope}
        onChange={(e) =>
          setReassignScope(e.target.value as 'single' | 'group')
        }
        className="rounded border p-2"
      >
        <option value="group">Entire Meeting History / Group</option>
        <option value="single">Only This Meeting Record</option>
      </select>

      <button
        type="button"
        onClick={reassignMeeting}
        disabled={reassigning || !reassignManagerId}
        className="rounded bg-purple-600 px-4 py-2 text-white disabled:opacity-50"
      >
        {reassigning ? 'Reassigning...' : 'Reassign'}
      </button>
    </div>

    <p className="mt-2 text-xs text-gray-500">
      Use group reassignment when the meeting has reschedule/history records.
      Use single reassignment only when you want to transfer only this selected record.
    </p>
  </div>
)}

      <div className="mb-6 rounded border bg-white p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold">{latestMeeting.customerName}</h2>
            <p className="text-sm text-gray-600">Lead ID: {latestMeeting.leadId}</p>
            <p className="text-sm text-gray-600">Mobile: {latestMeeting.mobile}</p>
          </div>

          <div className="text-right">
            <span
              className={`inline-block rounded px-3 py-1 text-sm text-white ${statusBadgeClass(
                latestMeeting.status
              )}`}
            >
              {latestMeeting.status}
            </span>
            <p className="mt-2 text-sm text-gray-600">
              Assigned To: {latestMeeting.assignedToName || latestMeeting.assignedTo || 'Unassigned'}
            </p>
            <p className="text-sm text-gray-600">
              Created By: {latestMeeting.createdByName || latestMeeting.createdBy || '-'}
            </p>
          </div>
        </div>

                <div className="mb-5 rounded-xl border border-gray-300 bg-gray-50 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-gray-900">
                Meeting Rating
              </h3>

              <p className="mt-1 text-xs text-gray-500">
                Meeting quality rating from 1 to 10
              </p>
            </div>

            {canManageMeetingRating ? (
              <select
                aria-label="Meeting Rating"
                value={latestMeeting.meetingRating ?? ''}
                disabled={
                  savingMeetingRating ||
                  savingDetails ||
                  savingAction ||
                  reassigning ||
                  convertingProject
                }
                onChange={(e) =>
                  updateMeetingRating(
                    e.target.value === ''
                      ? null
                      : Number(e.target.value),
                  )
                }
                className="min-w-[130px] rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50"
              >
                <option value="">Not Rated</option>

                {Array.from(
                  { length: 10 },
                  (_, i) => i + 1,
                ).map((rating) => (
                  <option
                    key={rating}
                    value={rating}
                  >
                    {rating}/10
                  </option>
                ))}
              </select>
            ) : (
              <span className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800">
                {latestMeeting.meetingRating != null
                  ? `${latestMeeting.meetingRating}/10`
                  : 'Not Rated'}
              </span>
            )}
          </div>

          <div className="mt-3 grid gap-2 text-sm text-gray-600 md:grid-cols-2">
            <p>
              Last Rated By:{' '}
              <strong className="text-gray-800">
                {latestMeeting.meetingRatedByName ||
                  (
                    latestMeeting.meetingRatedBy
                      ? `User #${latestMeeting.meetingRatedBy}`
                      : '-'
                  )}
              </strong>
            </p>

            <p>
              Last Rated At:{' '}
              <strong className="text-gray-800">
                {latestMeeting.meetingRatedAt
                  ? dayjs(
                      latestMeeting.meetingRatedAt,
                    ).format('DD MMM YYYY, hh:mm A')
                  : '-'}
              </strong>
            </p>
          </div>

          {savingMeetingRating && (
            <p className="mt-2 text-xs text-gray-500">
              Saving rating...
            </p>
          )}

          {ratingMessage && (
            <p className="mt-2 text-sm text-green-700">
              {ratingMessage}
            </p>
          )}

          {ratingError && (
            <p className="mt-2 text-sm text-red-600">
              {ratingError}
            </p>
          )}
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Meeting Address</label>
            <input
              value={latestMeeting.address || ''}
              readOnly
              className="w-full rounded border bg-gray-50 p-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Scheduled At</label>
            <LocalizationProvider dateAdapter={AdapterDayjs}>
  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
    <DatePicker
      label="Scheduled Date"
      value={scheduledAtValue}
      onChange={updateScheduledDatePart}
      slotProps={{
        textField: {
          fullWidth: true,
        },
      }}
    />

    <MobileTimePicker
      label="Scheduled Time"
      value={scheduledAtValue}
      onChange={updateScheduledTimePart}
      ampm
      ampmInClock
      slotProps={{
        textField: {
          fullWidth: true,
        },
      }}
    />
  </div>
</LocalizationProvider>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Meeting Type</label>
            <select
              name="meetingType"
              value={form.meetingType}
              onChange={handleChange}
              className="w-full rounded border p-2"
            >
              <option value="SITE_VISIT">Site Visit</option>
              <option value="OFFICE_MEETING">Office Meeting</option>
              <option value="PHONE_DISCUSSION">Phone Discussion</option>
              <option value="VIDEO_MEETING">Video Meeting</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Meeting Category</label>
            <select
              name="meetingCategory"
              value={form.meetingCategory}
              onChange={handleChange}
              className="w-full rounded border p-2"
            >
              <option value="COMPANY_MEETING">Company Meeting</option>
              <option value="SELF_MEETING">Self Meeting</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Panel Given To Customer (kW)
            </label>
            <input
              name="panelGivenToCustomerKw"
              value={form.panelGivenToCustomerKw}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

          <div>
  <label className="mb-1 block text-sm font-medium">
    Panel Offered / Discussed
  </label>

  <input
    type="text"
    name="panelOffered"
    list="detail-panel-options"
    value={form.panelOffered}
    onChange={handleChange}
    placeholder="Select or type panel"
    className="w-full rounded border p-2"
  />

  <datalist id="detail-panel-options">
    {materialOptions.panels.map((option) => (
      <option
        key={option.id}
        value={option.label}
      />
    ))}
  </datalist>

  <p className="mt-1 text-xs text-gray-500">
    Select from Calculator Settings or type manually.
  </p>
</div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Inverter Capacity (kW)
            </label>
            <input
              name="inverterCapacityKw"
              value={form.inverterCapacityKw}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

          <div>
  <label className="mb-1 block text-sm font-medium">
    Inverter Offered / Discussed
  </label>

  <input
    type="text"
    name="inverterOffered"
    list="detail-inverter-options"
    value={form.inverterOffered}
    onChange={handleChange}
    placeholder="Select or type inverter"
    className="w-full rounded border p-2"
  />

  <datalist id="detail-inverter-options">
    {materialOptions.inverters.map((option) => (
      <option
        key={option.id}
        value={option.label}
      />
    ))}
  </datalist>

  <p className="mt-1 text-xs text-gray-500">
    On-grid and hybrid options are available, or type manually.
  </p>
</div>

          <div>
            <label className="mb-1 block text-sm font-medium">Structure (kW)</label>
            <input
              name="structureKw"
              value={form.structureKw}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

          <div>
  <label className="mb-1 block text-sm font-medium">
    Structure Offered / Discussed
  </label>

  <input
    type="text"
    name="structureOffered"
    list="detail-structure-options"
    value={form.structureOffered}
    onChange={handleChange}
    placeholder="Select or type structure"
    className="w-full rounded border p-2"
  />

  <datalist id="detail-structure-options">
    {materialOptions.structures.map((option) => (
      <option
        key={option.id}
        value={option.label}
      />
    ))}
  </datalist>

  <p className="mt-1 text-xs text-gray-500">
    Select from Calculator Settings or type manually.
  </p>
</div>

          <div>
            <label className="mb-1 block text-sm font-medium">
              Proposed System / Rate (kW)
            </label>
            <input
              name="proposedSystemKw"
              value={form.proposedSystemKw}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Meeting Count</label>
            <input
              name="meetingCount"
              value={form.meetingCount}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

           {/*
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Reason</label>
            <textarea
              name="reason"
              value={form.reason}
              onChange={handleChange}
              className="w-full rounded border p-2"
              rows={3}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium">Outcome</label>
            <input
              name="outcome"
              value={form.outcome}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>
          */}

         {/*
          <div>
            <label className="mb-1 block text-sm font-medium">Next Action</label>
            <input
              name="nextAction"
              value={form.nextAction}
              onChange={handleChange}
              className="w-full rounded border p-2"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Manager Remarks</label>
            <textarea
              name="managerRemarks"
              value={form.managerRemarks}
              onChange={handleChange}
              className="w-full rounded border p-2"
              rows={3}
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Site Observation</label>
            <textarea
              name="siteObservation"
              value={form.siteObservation}
              onChange={handleChange}
              className="w-full rounded border p-2"
              rows={3}
            />
          </div>
          */}

          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium">Notes</label>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              className="w-full rounded border p-2"
              rows={4}
            />
          </div>

          {latestMeeting.audioUrl && (
  <div className="md:col-span-2 rounded-xl border bg-gray-50 p-4">
    <p className="mb-2 text-sm font-semibold text-gray-800">
      Meeting Audio Recording
    </p>

    <audio controls className="w-full">
      <source src={latestMeeting.audioUrl} />
      Your browser does not support audio playback.
    </audio>
  </div>
)}

{latestMeeting.gpsPhotoUrl && (
  <div className="md:col-span-2 rounded-xl border bg-gray-50 p-4">
    <p className="mb-2 text-sm font-semibold text-gray-800">
      GPS / Site Photo
    </p>

    <img
      src={latestMeeting.gpsPhotoUrl}
      alt="Meeting proof"
      className="max-h-80 w-full rounded-lg border object-contain"
    />
  </div>
)}

{latestMeeting.meetingCategory === 'SOLARMITER' && (
  <div className="md:col-span-2 rounded-xl border bg-yellow-50 p-4">
    <h3 className="mb-3 text-lg font-semibold text-yellow-900">
      SOLARMITER Details
    </h3>

    <div className="grid gap-3 text-sm text-gray-800 md:grid-cols-2">
      <div>
        <strong>Name:</strong> {latestMeeting.solarMiterName || '-'}
      </div>
      <div>
        <strong>Phone:</strong> {latestMeeting.solarMiterPhone || '-'}
      </div>
      <div>
        <strong>Payout:</strong>{' '}
        {latestMeeting.solarMiterPayout
          ? `₹ ${latestMeeting.solarMiterPayout}`
          : '-'}
      </div>
    </div>

    <div className="mt-4 grid gap-4 md:grid-cols-3">
      {latestMeeting.solarMiterAadharFrontUrl && (
        <div>
          <p className="mb-1 text-sm font-medium">Aadhar Front</p>
          <img
            src={latestMeeting.solarMiterAadharFrontUrl}
            className="h-40 w-full rounded border object-contain"
          />
        </div>
      )}

      {latestMeeting.solarMiterAadharBackUrl && (
        <div>
          <p className="mb-1 text-sm font-medium">Aadhar Back</p>
          <img
            src={latestMeeting.solarMiterAadharBackUrl}
            className="h-40 w-full rounded border object-contain"
          />
        </div>
      )}

      {latestMeeting.solarMiterBankProofUrl && (
        <div>
          <p className="mb-1 text-sm font-medium">Bank Proof</p>
          <img
            src={latestMeeting.solarMiterBankProofUrl}
            className="h-40 w-full rounded border object-contain"
          />
        </div>
      )}
    </div>
  </div>
)}

          <div className="md:col-span-2 flex flex-wrap gap-3">
            <button
              onClick={saveDetails}
              type="button"
              disabled={savingDetails}
              className="rounded bg-blue-600 px-4 py-2 text-white"
            >
              {savingDetails ? 'Saving...' : 'Save Details'}
            </button>

            {mapsUrl ? (
              <a
                href={mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="rounded bg-green-600 px-4 py-2 text-white"
              >
                Navigate
              </a>
            ) : null}
          </div>
        </div>
      </div>


{customerFeedbackHistory !== null &&
  (
    customerFeedbackHistory.length > 0 ||
    (
      latestMeeting.meetingType === 'SITE_VISIT' &&
      [
        'COMPLETED',
        'CONVERTED_TO_PROJECT',
      ].includes(latestMeeting.status)
    )
  ) && (
    <FeedbackHistory history={customerFeedbackHistory} />
  )}

{canVerifyMeeting && (
  <div className="mb-6 rounded-xl border bg-white p-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-semibold">
          Meeting Verification
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Verify the outcome of the completed meeting.
        </p>
      </div>

      {verification && (
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${
          verification.status === 'INTERESTED'
            ? 'bg-green-100 text-green-700'
            : verification.status === 'FAKE'
              ? 'bg-red-100 text-red-700'
              : verification.status === 'NOT_INTERESTED'
                ? 'bg-gray-200 text-gray-700'
                : 'bg-amber-100 text-amber-700'
        }`}>
          {verificationLabels[verification.status]}
        </span>
      )}
    </div>

    {verificationLoading && (
      <p className="mt-3 text-sm text-gray-500">
        Loading verification...
      </p>
    )}

    {!hasCompletedMeeting && (
      <p className="mt-4 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
        Verification is available after meeting completion.
      </p>
    )}

    {hasCompletedMeeting && verification && (
      <div className="mt-4 space-y-3">
        <label className="block text-sm font-medium">
          Verification Status
        </label>

        <select
          value={verificationStatus}
          onChange={(e) =>
            setVerificationStatus(
              e.target.value as MeetingVerificationStatus | '',
            )
          }
          disabled={verificationSaving || verificationLoading}
          className="w-full rounded-lg border bg-white p-3"
        >
          <option value="">Select verification status</option>
          <option value="INTERESTED">Interested</option>
          <option value="NOT_INTERESTED">Not Interested</option>
          <option value="FAKE">Fake</option>
        </select>

        <textarea
          value={verificationRemarks}
          onChange={(e) =>
            setVerificationRemarks(e.target.value)
          }
          disabled={verificationSaving || verificationLoading}
          placeholder="Verification remarks (optional)"
          rows={3}
          className="w-full rounded-lg border bg-white p-3"
        />

        <button
          type="button"
          onClick={submitMeetingVerification}
          disabled={
            verificationSaving ||
            verificationLoading ||
            !verificationStatus
          }
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {verificationSaving
            ? 'Saving...'
            : 'Save Verification'}
        </button>
      </div>
    )}

    {verificationMessage && (
      <p className="mt-3 text-sm text-green-700">
        {verificationMessage}
      </p>
    )}

    {verificationError && (
      <p className="mt-3 text-sm text-red-600">
        {verificationError}
      </p>
    )}

    {!!verification?.history.length && (
      <div className="mt-5 border-t pt-4">
        <h3 className="mb-3 font-semibold">
          Verification History
        </h3>

        <div className="space-y-2">
          {verification.history.map((item, index) => (
            <div
              key={item.id}
              className="rounded-lg border bg-gray-50 p-3"
            >
              <div className="flex flex-wrap justify-between gap-2">
                <strong className="text-sm">
                  {verificationLabels[item.status]}
                  {index === 0 ? ' (Latest)' : ''}
                </strong>

                <span className="text-xs text-gray-500">
                  {dayjs(item.verifiedAt).format(
                    'DD MMM YYYY, hh:mm A',
                  )}
                </span>
              </div>

              <p className="mt-1 text-xs text-gray-600">
                Verified by: {item.verifiedByName}
              </p>

              {item.remarks && (
                <p className="mt-2 whitespace-pre-wrap text-sm">
                  {item.remarks}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
)}

<div className="mb-6 rounded border bg-white p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h2 className="text-xl font-semibold">
        Meeting Review Remarks
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Review notes are added separately and do not replace the original
        meeting remarks or notes.
      </p>
    </div>

    <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-700">
      {reviewRemarks.length} Remark
      {reviewRemarks.length === 1 ? '' : 's'}
    </span>
  </div>

  {reviewRemarks.length > 0 && (
    <div className="mt-4 rounded-xl border border-purple-200 bg-purple-50 p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-purple-700">
        Latest Review Remark
      </p>

      <p className="mt-2 whitespace-pre-wrap text-sm font-semibold text-gray-900">
        {reviewRemarks[0].remark}
      </p>

      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
        <span>
          Added by:{' '}
          <strong>
            {reviewRemarks[0].createdByName || 'Unknown User'}
          </strong>
        </span>

        {reviewRemarks[0].createdByRole && (
          <span>
            Role:{' '}
            <strong>
              {reviewRemarks[0].createdByRole}
            </strong>
          </span>
        )}

        <span>
          {new Date(
            reviewRemarks[0].createdAt,
          ).toLocaleString('en-IN')}
        </span>
      </div>
    </div>
  )}

  {canAddReviewRemark && (
    <div className="mt-5 rounded-xl border bg-gray-50 p-4">
      <label className="mb-2 block text-sm font-medium text-gray-800">
        Add Review Remark
      </label>

      <textarea
        value={reviewRemarkText}
        onChange={(e) =>
          setReviewRemarkText(e.target.value)
        }
        placeholder="Add review observation, correction, instruction, or follow-up note"
        rows={4}
        className="w-full rounded border bg-white p-3"
      />

      <button
        type="button"
        onClick={submitReviewRemark}
        disabled={
          reviewRemarkSaving ||
          !reviewRemarkText.trim()
        }
        className="mt-3 rounded bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {reviewRemarkSaving
          ? 'Adding Remark...'
          : 'Add Review Remark'}
      </button>
    </div>
  )}

  <div className="mt-5">
    <h3 className="mb-3 font-semibold text-gray-900">
      Review History
    </h3>

    {reviewRemarks.length === 0 ? (
      <div className="rounded-xl border border-dashed bg-gray-50 p-5 text-center text-sm text-gray-500">
        No review remarks added yet.
      </div>
    ) : (
      <div className="space-y-3">
        {reviewRemarks.map((item, index) => (
          <div
            key={item.id}
            className={`rounded-xl border p-4 ${
              index === 0
                ? 'border-purple-200 bg-purple-50'
                : 'bg-gray-50'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-gray-900">
                  {item.createdByName || 'Unknown User'}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  {item.createdByRole || 'Role not available'}
                </p>
              </div>

              <div className="text-right">
                {index === 0 && (
                  <span className="mb-1 inline-block rounded-full bg-purple-600 px-2 py-1 text-xs font-semibold text-white">
                    Latest
                  </span>
                )}

                <p className="text-xs text-gray-500">
                  {new Date(
                    item.createdAt,
                  ).toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-gray-700">
              {item.remark}
            </p>
          </div>
        ))}
      </div>
    )}
  </div>
</div>

      <div className="mb-6 rounded border bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Meeting Action</h2>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium">Action Dropdown</label>
            <select
              value={selectedAction}
              onChange={(e) => setSelectedAction(e.target.value as ActionOption)}
              className="w-full rounded border p-2"
            >
              <option value="">Select Action</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="ON_HOLD">On Hold</option>
              <option value="CNR">Customer Not Responding (CNR)</option>
              <option value="RESCHEDULED">Rescheduled</option>
            </select>
          </div>

          {(
  selectedAction === 'CANCELLED' ||
  selectedAction === 'ON_HOLD' ||
  selectedAction === 'CNR' ||
  selectedAction === 'RESCHEDULED'
) && (
  <div className="md:col-span-2">
    <label className="mb-1 block text-sm font-medium">
      Reason *
    </label>

    <textarea
      name="reason"
      value={form.reason}
      onChange={handleChange}
      rows={3}
      placeholder="Enter reason"
      className="w-full rounded border p-2"
    />
  </div>
)}

{selectedAction === 'COMPLETED' && (
  <div className="md:col-span-2">
    <label className="mb-1 block text-sm font-medium">
      Outcome *
    </label>

    <textarea
      name="outcome"
      value={form.outcome}
      onChange={handleChange}
      rows={3}
      placeholder="Enter meeting outcome"
      className="w-full rounded border p-2"
    />
  </div>
)}

          {(selectedAction === 'RESCHEDULED' ||
  (selectedAction === 'COMPLETED' && latestMeeting.meetingType === 'SITE_VISIT')) && (
  <div className="md:col-span-2 rounded-xl border border-yellow-200 bg-yellow-50 p-4">
    <h3 className="mb-3 font-semibold text-yellow-900">
      {selectedAction === 'RESCHEDULED'
  ? 'Reschedule Proof Required'
  : 'Site Visit Completion Proof Required'}
    </h3>

    <p className="mb-3 text-sm text-yellow-800">
      {selectedAction === 'RESCHEDULED'
  ? 'Attach GPS/site photo or audio recording before saving reschedule.'
  : 'Attach GPS/site photo before completing this site visit.'}
    </p>

    <div className="grid gap-4 md:grid-cols-2">
      <div>
        <label className="mb-1 block text-sm font-medium">
          GPS / Site Photo
        </label>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) =>
            setReschedulePhotoFile(e.target.files?.[0] || null)
          }
          className="w-full rounded border bg-white p-2"
        />
        {reschedulePhotoFile && (
          <p className="mt-1 text-xs text-green-700">
            Selected: {reschedulePhotoFile.name}
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-sm font-medium">
          Audio Recording
        </label>
        <input
          type="file"
          accept="audio/*"
          onChange={(e) =>
            setRescheduleAudioFile(e.target.files?.[0] || null)
          }
          className="w-full rounded border bg-white p-2"
        />
        {rescheduleAudioFile && (
          <p className="mt-1 text-xs text-green-700">
            Selected: {rescheduleAudioFile.name}
          </p>
        )}
      </div>
    </div>
  </div>
)}

          <div className="flex items-end">
            <button
              onClick={applyAction}
              type="button"
              disabled={!selectedAction || savingAction}
              className="rounded bg-purple-600 px-4 py-2 text-white"
            >
              {savingAction ? 'Saving Action...' : 'Save Action'}
            </button>
          </div>

          <div className="md:col-span-2 max-w-md">
            <p className="mb-2 text-sm font-medium text-gray-700">
              Drag to convert to project
            </p>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={convertSliderValue}
              onChange={(e) => handleConvertSliderChange(Number(e.target.value))}
              onMouseUp={resetConvertSlider}
              onTouchEnd={resetConvertSlider}
              disabled={convertingProject}
              className="w-full"
            />
            <div className="mt-1 flex items-center justify-between text-xs text-gray-500">
              <span>Drag</span>
              <span>
                {convertingProject ? 'Converting...' : `${convertSliderValue}%`}
              </span>
              <span>Project</span>
            </div>
          </div>
        </div>
      </div>

      <div className="mb-6 rounded border bg-white p-6">
  <h2 className="mb-4 text-xl font-semibold">Create Meeting Followup</h2>

  <div className="mb-4 rounded-xl bg-purple-50 p-4 text-sm text-purple-800">
    This creates a followup from this meeting and sends it to the central Followup work queue.
  </div>

  <div className="space-y-3">
    <textarea
      value={followUpNote}
      onChange={(e) => setFollowUpNote(e.target.value)}
      className="w-full rounded border p-3"
      rows={3}
      placeholder="Enter meeting follow-up note"
    />

    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <DatePicker
          label="Followup Date"
          value={followUpDateValue}
          onChange={updateFollowUpDatePart}
          slotProps={{
            textField: {
              fullWidth: true,
            },
          }}
        />

        <MobileTimePicker
          label="Followup Time"
          value={followUpDateValue}
          onChange={updateFollowUpTimePart}
          ampm
          ampmInClock
          slotProps={{
            textField: {
              fullWidth: true,
            },
          }}
        />
      </div>
    </LocalizationProvider>

    <button
      onClick={createMeetingFollowUp}
      disabled={creatingFollowUp}
      className="rounded bg-purple-600 px-4 py-2 text-white disabled:opacity-50"
    >
      {creatingFollowUp ? 'Creating...' : 'Create Meeting Followup'}
    </button>
  </div>
</div>

      <div className="mb-6 rounded border bg-white p-6">
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-xl font-semibold">Saved Calculators</h2>
      <p className="text-sm text-gray-600">
        Previous calculator results linked with this meeting
      </p>
    </div>

    <Link
      href={`/calculator?meetingId=${latestMeeting.id}&leadId=${latestMeeting.leadId}&name=${encodeURIComponent(
        latestMeeting.customerName || ''
      )}&phone=${encodeURIComponent(latestMeeting.mobile || '')}&city=${encodeURIComponent(
        latestMeeting.gpsAddress || latestMeeting.address || ''
      )}&electricityBill=${latestMeeting.panelGivenToCustomerKw || 0}`}
      className="rounded bg-orange-600 px-4 py-2 text-white"
    >
      + New Calculator
    </Link>
  </div>

  {calculators.length === 0 ? (
    <p className="text-sm text-gray-500">No saved calculators found</p>
  ) : (
    <div className="grid gap-4 md:grid-cols-2">
      {calculators.map((calculator) => (
        <div key={calculator.id} className="rounded-2xl border bg-gray-50 p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-gray-900">
                Calculator #{calculator.id}
              </h3>
              <p className="text-sm text-gray-600">
                {new Date(calculator.createdAt).toLocaleString()}
              </p>
            </div>

            <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
              ₹ {formatCurrency(calculator.totalProjectCost)}
            </span>
          </div>

          <div className="grid gap-2 text-sm text-gray-700">
            <div className="flex justify-between gap-3">
              <span>Panel Cost</span>
              <strong>₹ {formatCurrency(calculator.panelCost)}</strong>
            </div>

            <div className="flex justify-between gap-3">
              <span>Ongrid Cost</span>
              <strong>₹ {formatCurrency(calculator.ongridCost)}</strong>
            </div>

            <div className="flex justify-between gap-3">
              <span>Structure Cost</span>
              <strong>₹ {formatCurrency(calculator.structureCost)}</strong>
            </div>

            <div className="flex justify-between gap-3">
              <span>Electrical Cost</span>
              <strong>₹ {formatCurrency(calculator.electricalCost)}</strong>
            </div>

            <div className="flex justify-between gap-3">
              <span>Transportation</span>
              <strong>₹ {formatCurrency(calculator.transportationCost)}</strong>
            </div>

            <div className="mt-3 border-t pt-3">
              <div className="flex justify-between gap-3 text-base">
                <span className="font-semibold">Total Project Cost</span>
                <strong className="text-green-700">
                  ₹ {formatCurrency(calculator.totalProjectCost)}
                </strong>
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded bg-purple-600 px-3 py-2 text-sm text-white"
              disabled
            >
              Generate Proposal Soon
            </button>
          </div>
        </div>
      ))}
    </div>
  )}
</div>

      <div className="rounded border bg-white p-6">
        <h2 className="mb-4 text-xl font-semibold">Meeting History</h2>

        {history.length === 0 ? (
          <p className="text-sm text-gray-500">No history found</p>
        ) : (
          <div className="space-y-4">
            {history.map((item) => (
              <div key={item.id} className="rounded border p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">
                      {item.customerName} - {item.meetingType}
                    </div>
                    <div className="text-sm text-gray-600">
                      {new Date(item.updatedAt).toLocaleString()}
                    </div>
                  </div>

                  <span
                    className={`rounded px-3 py-1 text-xs text-white ${statusBadgeClass(
                      item.status
                    )}`}
                  >
                    {item.status}
                  </span>
                </div>

                <div className="grid gap-2 text-sm text-gray-700 md:grid-cols-2">
                  <div><strong>Reason:</strong> {item.reason || '-'}</div>
                  <div><strong>Outcome:</strong> {item.outcome || '-'}</div>
                  <div><strong>Next Action:</strong> {item.nextAction || '-'}</div>
                  <div><strong>Meeting Count:</strong> {item.meetingCount || '-'}</div>
                  <div><strong>Assigned To:</strong> {item.assignedToName || item.assignedTo || '-'}</div>
                  <div><strong>Updated By:</strong> {item.updatedByName || item.updatedBy || '-'}</div>
                </div>

                {item.managerRemarks ? (
                  <div className="mt-2 text-sm">
                    <strong>Manager Remarks:</strong> {item.managerRemarks}
                  </div>
                ) : null}

                {item.notes ? (
                  <div className="mt-2 text-sm">
                    <strong>Notes:</strong> {item.notes}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
