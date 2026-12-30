'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { getAuthHeaders } from '@/lib/authHeaders';

import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';

import dayjs, { Dayjs } from 'dayjs';

type FollowUp = {
  id: number;
  leadId?: number | null;
  meetingId?: number | null;
  contactId?: number | null;
  tradingMeetingId?: number | null;

  customerName?: string | null;
  customerPhone?: string | null;

  sourceModule?: string;
  sourceStage?: string;

  assignedTo?: number;
  followUpDate: string;
  status: 'PENDING' | 'COMPLETED' | 'MISSED';
  note?: string;
    remarks?: string;

  meeting?: {
    id: number;
    meetingGroupId?: number | null;
    meetingRating?: number | null;
    meetingRatedBy?: number | null;
    meetingRatedAt?: string | null;
    assignedTo?: number | null;
    createdBy?: number | null;
    solarStoreId?: number | null;
  } | null;

  lead?: {
    id: number;
    name: string;
    phone: string;
    city?: string;
    leadRating?: number | null;
    leadRatedBy?: number | null;
    leadRatedAt?: string | null;
  } | null;
};

const backendUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

export default function FollowupDetailPage() {
  const params = useParams();
  const id = params?.id;

  const [followup, setFollowup] = useState<FollowUp | null>(null);
  const [note, setNote] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [status, setStatus] = useState<'PENDING' | 'COMPLETED' | 'MISSED'>(
    'PENDING'
  );
   const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const [savingLeadRating, setSavingLeadRating] =
    useState(false);

      const [savingMeetingRating, setSavingMeetingRating] =
    useState(false);

  const [meetingRatingMessage, setMeetingRatingMessage] =
    useState('');

  const [meetingRatingError, setMeetingRatingError] =
    useState('');

  const [currentUserId, setCurrentUserId] =
    useState<number | null>(null);

  const [ratingMessage, setRatingMessage] =
    useState('');

  const [userRoles, setUserRoles] =
    useState<string[]>([]);

  useEffect(() => {
    try {
      const storedUser = localStorage.getItem('user');

      if (storedUser) {
               const parsedUser = JSON.parse(storedUser);

        setCurrentUserId(
          Number(parsedUser?.id ?? parsedUser?.sub) || null,
        );

        setUserRoles(
          Array.isArray(parsedUser.roles)
            ? parsedUser.roles
            : [],
        );
      }
        } catch {
      setUserRoles([]);
      setCurrentUserId(null);
    }
  }, []);

  const canManageLeadRating = userRoles.some((role) =>
    [
      'OWNER',
      'LEAD_MANAGER',
      'MARKETING_HEAD',
      'TELECALLING_MANAGER',
      'TELECALLER',
      'LEAD_EXECUTIVE',
      'MEETING_MANAGER',
      'PROJECT_EXECUTIVE',
      'PROJECT_MANAGER',
      'TELECALLING_ASSISTANT',
      'SOLAR_STORE',
    ].includes(role),
  );

  const ratingSource = String(
    followup?.sourceModule || '',
  ).trim().toUpperCase();

  const isLeadFollowup =
    ratingSource === 'LEAD' ||
    (
      (ratingSource === 'FOLLOWUP' || ratingSource === '') &&
      !followup?.meetingId &&
      !followup?.contactId &&
      !followup?.tradingMeetingId
    );

  const showLeadRating =
    isLeadFollowup && Boolean(followup?.lead?.id);

      const showMeetingRating =
    ratingSource === 'MEETING' &&
    Boolean(followup?.meeting?.id);

  const canManageMeetingRating = (() => {
    const meeting = followup?.meeting;

    if (!meeting || !currentUserId) {
      return false;
    }

    if (userRoles.includes('SOLAR_STORE')) {
      return (
        Number(meeting.solarStoreId) > 0 &&
        Number(meeting.createdBy) === currentUserId
      );
    }

    if (userRoles.includes('OWNER')) {
      return true;
    }

    if (userRoles.includes('SOLAR_FRANCHISE')) {
      return (
        Number(meeting.createdBy) === currentUserId ||
        Number(meeting.assignedTo) === currentUserId
      );
    }

    if (userRoles.includes('MEETING_ASSISTANT')) {
      return true;
    }

    if (userRoles.includes('MEETING_MANAGER')) {
      return (
        Number(meeting.assignedTo) === currentUserId
      );
    }

    return false;
  })();

  useEffect(() => {
    if (id) fetchFollowup();
  }, [id]);

  const fetchFollowup = async () => {
    try {
      const res = await axios.get(`${backendUrl}/followup/${id}`, {
        headers: getAuthHeaders(),
      });

      const data = res.data;

      setFollowup(data);
      setNote(data.note || '');
      setStatus(data.status || 'PENDING');

      setFollowUpDate(
        data.followUpDate
          ? dayjs(data.followUpDate).format('YYYY-MM-DDTHH:mm')
          : ''
      );
    } catch (error: any) {
      setMessage('Failed to load followup');
    }
  };

    const updateLeadRating = async (
    leadRating: number | null,
  ) => {
    const leadId = followup?.lead?.id;

    if (
      !leadId ||
      !showLeadRating ||
      !canManageLeadRating ||
      savingLeadRating
    ) {
      return;
    }

    try {
      setSavingLeadRating(true);
      setRatingMessage('');

      const res = await axios.patch(
        `${backendUrl}/leads/${leadId}`,
        { leadRating },
        { headers: getAuthHeaders() },
      );

      const updatedLead = res.data;

      setFollowup((previous) => {
        if (
          !previous?.lead ||
          previous.lead.id !== leadId
        ) {
          return previous;
        }

        return {
          ...previous,
          lead: {
            ...previous.lead,
            leadRating: updatedLead.leadRating,
            leadRatedBy: updatedLead.leadRatedBy,
            leadRatedAt: updatedLead.leadRatedAt,
          },
        };
      });

      setRatingMessage(
        'Lead rating updated successfully',
      );
    } catch (error: any) {
      console.error(error);

      setRatingMessage(
        error?.response?.data?.message ||
          'Failed to update lead rating',
      );
    } finally {
      setSavingLeadRating(false);
    }
  };

    const updateMeetingRating = async (
    meetingRating: number | null,
  ) => {
    const meeting = followup?.meeting;

    if (
      !meeting?.id ||
      !showMeetingRating ||
      !canManageMeetingRating ||
      savingMeetingRating ||
      loading
    ) {
      return;
    }

    if (
      (meeting.meetingRating ?? null) === meetingRating
    ) {
      return;
    }

    try {
      setSavingMeetingRating(true);
      setMeetingRatingMessage('');
      setMeetingRatingError('');

      const res = await axios.patch(
        `${backendUrl}/meetings/${meeting.id}`,
        { meetingRating },
        { headers: getAuthHeaders() },
      );

      const updatedMeeting = res.data;

      setFollowup((previous) => {
        if (
          !previous?.meeting ||
          Number(previous.meeting.id) !==
            Number(meeting.id)
        ) {
          return previous;
        }

        return {
          ...previous,
          meeting: {
            ...previous.meeting,

            meetingRating:
              updatedMeeting.meetingRating ?? null,

            meetingRatedBy:
              updatedMeeting.meetingRatedBy ?? null,

            meetingRatedAt:
              updatedMeeting.meetingRatedAt ?? null,
          },
        };
      });

      setMeetingRatingMessage(
        meetingRating === null
          ? 'Meeting rating removed successfully'
          : 'Meeting rating updated successfully',
      );
    } catch (error: any) {
      console.error(error);

      const errorMessage =
        error?.response?.data?.message;

      setMeetingRatingError(
        Array.isArray(errorMessage)
          ? errorMessage.join(', ')
          : errorMessage ||
            'Failed to update meeting rating',
      );
    } finally {
      setSavingMeetingRating(false);
    }
  };

    const handleSave = async () => {
    if (savingMeetingRating || loading) {
      return;
    }

    try {
      setLoading(true);
      setMessage('');

      await axios.patch(
        `${backendUrl}/followup/${id}`,
        {
          note,
          status,
          followUpDate: followUpDate
            ? new Date(followUpDate).toISOString()
            : undefined,
        },
        { headers: getAuthHeaders() }
      );

            setMessage('Followup updated successfully');
      await fetchFollowup();
    } catch (error: any) {
      setMessage(error?.response?.data?.message || 'Update failed');
    } finally {
      setLoading(false);
    }
  };

    const handleComplete = async () => {
    if (savingMeetingRating || loading) {
      return;
    }

    try {
      setLoading(true);
      await axios.patch(
        `${backendUrl}/followup/${id}/complete`,
        {},
        { headers: getAuthHeaders() }
      );

            setMessage('Marked completed');
      await fetchFollowup();
    } catch (error: any) {
      setMessage('Complete failed');
    } finally {
      setLoading(false);
    }
  };

  const getCustomerName = () => {
  return (
    String(followup?.lead?.name || '').trim() ||
    String(followup?.customerName || '').trim() ||
    (followup?.meetingId
      ? `Meeting ID: ${followup.meetingId}`
      : '') ||
    (followup?.contactId
      ? `Contact ID: ${followup.contactId}`
      : '') ||
    `Followup ${followup?.id || ''}`
  );
};

const getCustomerPhone = () => {
  return (
    String(followup?.lead?.phone || '').trim() ||
    String(followup?.customerPhone || '').trim()
  );
};

const getSourcePath = () => {
  const source = String(
    followup?.sourceModule || '',
  ).toUpperCase();

  if (
    source === 'MEETING' &&
    followup?.meetingId
  ) {
    return `/meeting/${followup.meetingId}`;
  }

  if (
    source === 'TELECALLING' &&
    followup?.contactId
  ) {
    return `/telecalling/contacts/${followup.contactId}`;
  }

  if (
    source === 'TRADING' &&
    followup?.tradingMeetingId
  ) {
    return `/trading-meeting/${followup.tradingMeetingId}`;
  }

  if (followup?.leadId) {
  return `/leads/${followup.leadId}?from=followup&followupId=${followup.id}`;
}

  return '';
};

const getSourceLabel = () => {
  const source = String(
    followup?.sourceModule || '',
  ).toUpperCase();

  if (source === 'MEETING') {
    return 'Open Meeting';
  }

  if (source === 'TELECALLING') {
    return 'Open Contact';
  }

  if (source === 'TRADING') {
    return 'Open Trading Meeting';
  }

  if (followup?.leadId) {
    return 'Open Lead';
  }

  return 'Open Source';
};

const customerName = getCustomerName();
const customerPhone = getCustomerPhone();
const sourcePath = getSourcePath();

  const followUpDateValue = followUpDate ? dayjs(followUpDate) : null;
  const followUpTimeValue = followUpDate ? dayjs(followUpDate) : null;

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

  if (!followup) {
    return <div className="p-6">Loading...</div>;
  }

  return (
    <div className="p-6">
      <div className="mb-6 flex justify-between">
        <h1 className="text-2xl font-semibold">Followup Detail</h1>

        <Link
          href="/followup"
          className="rounded bg-gray-500 px-4 py-2 text-white"
        >
          Back
        </Link>
      </div>

      <div className="rounded-2xl bg-white p-6 shadow">
        <h2 className="text-xl font-semibold">
  {customerName}
</h2>

{customerPhone && (
  <p className="text-gray-600">
    {customerPhone}
  </p>
)}

        <div className="mt-4 flex flex-wrap gap-2">
  {customerPhone && (
    <a
      href={`tel:${customerPhone}`}
      className="rounded bg-green-600 px-4 py-2 text-white"
    >
      📞 Call
    </a>
  )}

  {sourcePath && (
    <Link
      href={sourcePath}
      className="rounded bg-gray-700 px-4 py-2 text-white"
    >
      {getSourceLabel()}
    </Link>
  )}

  {String(followup.status).toUpperCase() !==
    'COMPLETED' && (
    <button
      type="button"
            onClick={handleComplete}
      disabled={savingMeetingRating || loading}
      className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
    >
      Complete
    </button>
  )}
</div>

                {showLeadRating && followup.lead && (
          <div className="mt-4 rounded-xl border border-gray-300 bg-gray-50 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-gray-800">
                Lead Rating:
              </span>

              {canManageLeadRating ? (
                <select
                  aria-label="Lead Rating"
                  value={followup.lead.leadRating ?? ''}
                  disabled={savingLeadRating}
                  onChange={(e) =>
                    updateLeadRating(
                      e.target.value === ''
                        ? null
                        : Number(e.target.value),
                    )
                  }
                  className="rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50"
                >
                  <option value="">Not Rated</option>

                  {Array.from(
                    { length: 10 },
                    (_, i) => i + 1,
                  ).map((rating) => (
                    <option key={rating} value={rating}>
                      {rating}/10
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800">
                  {followup.lead.leadRating != null
                    ? `${followup.lead.leadRating}/10`
                    : 'Not Rated'}
                </span>
              )}

              {savingLeadRating && (
                <span className="text-xs text-gray-500">
                  Saving...
                </span>
              )}
            </div>

            {ratingMessage && (
              <p className="mt-2 text-sm text-blue-600">
                {ratingMessage}
              </p>
            )}
          </div>
        )}

                {showMeetingRating && followup.meeting && (
          <div className="mt-4 rounded-xl border border-gray-300 bg-gray-50 p-4">

            <div className="flex flex-wrap items-center gap-3">

              <span className="text-sm font-semibold text-gray-800">
                Meeting Rating:
              </span>

              {canManageMeetingRating ? (
                <select
                  aria-label="Meeting Rating"
                  value={followup.meeting.meetingRating ?? ''}
                  disabled={savingMeetingRating || loading}
                  onChange={(e) =>
                    updateMeetingRating(
                      e.target.value === ''
                        ? null
                        : Number(e.target.value),
                    )
                  }
                  className="rounded-lg border border-gray-400 bg-white px-3 py-2 text-sm font-semibold text-gray-800 disabled:opacity-50"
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
                  {followup.meeting.meetingRating != null
                    ? `${followup.meeting.meetingRating}/10`
                    : 'Not Rated'}
                </span>
              )}

              {savingMeetingRating && (
                <span className="text-xs text-gray-500">
                  Saving...
                </span>
              )}

            </div>

            {followup.meeting.meetingRatedAt && (
              <p className="mt-2 text-xs text-gray-500">
                Last Rated At:{' '}
                {dayjs(
                  followup.meeting.meetingRatedAt,
                ).format('DD MMM YYYY, hh:mm A')}
              </p>
            )}

            {meetingRatingMessage && (
              <p className="mt-2 text-sm text-green-700">
                {meetingRatingMessage}
              </p>
            )}

            {meetingRatingError && (
              <p className="mt-2 text-sm text-red-600">
                {meetingRatingError}
              </p>
            )}

          </div>
        )}

        <div className="mt-4 space-y-4">
          <select
            value={status}
            onChange={(e) =>
              setStatus(e.target.value as 'PENDING' | 'COMPLETED' | 'MISSED')
            }
            className="w-full rounded border p-2"
          >
            <option value="PENDING">PENDING</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="MISSED">MISSED</option>
          </select>

          <LocalizationProvider dateAdapter={AdapterDayjs}>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <DatePicker
                label="Follow-up Date"
                value={followUpDateValue}
                onChange={updateFollowUpDatePart}
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />

              <MobileTimePicker
                label="Follow-up Time"
                value={followUpTimeValue}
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

          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full rounded border p-2"
            rows={4}
            placeholder="Enter note..."
          />

          <button
                        onClick={handleSave}
            disabled={loading || savingMeetingRating}
            className="rounded bg-black px-4 py-2 text-white disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save'}
          </button>
        </div>

        {message && <p className="mt-3 text-blue-600">{message}</p>}
      </div>
    </div>
  );
}