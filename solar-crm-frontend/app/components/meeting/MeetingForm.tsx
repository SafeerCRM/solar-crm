'use client';

import { useEffect, useState } from 'react';
import dayjs, { Dayjs } from 'dayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';
import { useRouter, useSearchParams } from 'next/navigation';
import { getAuthHeaders } from '@/lib/authHeaders';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import MeetingLocationSelect, {
  meetingLocationKey,
} from './MeetingLocationSelect';
import useMeetingSchedulingLocations from './useMeetingSchedulingLocations';

type User = {
  id: number;
  name: string;
  email?: string;
  roles?: string[];
};

export default function MeetingForm() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [users, setUsers] = useState<User[]>([]);

  const [meetingLocation, setMeetingLocation] = useState('');

  const schedulingLocations =
    useMeetingSchedulingLocations();

  const [form, setForm] = useState({
    leadId: '',
    followupId: '',
    customerName: '',
    mobile: '',
    address: '',
    scheduledAt: '',
    assignedTo: '',
    meetingType: 'SITE_VISIT',
    meetingCategory: 'COMPANY_MEETING',
    status: 'SCHEDULED',
    meetingRating: '',
    notes: '',
    gpsLatitude: '',
    gpsLongitude: '',
    gpsAddress: '',
    createdBy: '',
    updatedBy: '',

    panelGivenToCustomerKw: '',
panelOffered: '',

inverterCapacityKw: '',
inverterOffered: '',

structureKw: '',
structureOffered: '',

proposedSystemKw: '',
     electricityBill: '',
    meetingCount: '',
  });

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

  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [solarMiterAadharFront, setSolarMiterAadharFront] = useState<File | null>(null);
const [solarMiterAadharBack, setSolarMiterAadharBack] = useState<File | null>(null);
const [solarMiterBankProof, setSolarMiterBankProof] = useState<File | null>(null);

  const [loading, setLoading] = useState(false);
  const [locationLoading, setLocationLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [leadOwnerName, setLeadOwnerName] = useState('');

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/users/meeting-managers`,
        {
          headers: getAuthHeaders(),
        }
      );

      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error('User fetch failed', err);
    }
  };

  useEffect(() => {
    const user = localStorage.getItem('user');

    if (user) {
      const parsed = JSON.parse(user);

      const assignedToFromQuery = searchParams.get('assignedTo') || '';
      const leadOwnerFromQuery = searchParams.get('leadOwnerName') || '';

      setLeadOwnerName(leadOwnerFromQuery);

      setForm((prev) => ({
        ...prev,
        leadId: searchParams.get('leadId') || '',
        followupId: searchParams.get('followupId') || '',
        customerName: searchParams.get('name') || '',
        mobile: searchParams.get('phone') || '',
        address: searchParams.get('city') || '',
        assignedTo: assignedToFromQuery,
        createdBy: String(parsed.id),
        updatedBy: String(parsed.id),
      }));
    }
  }, [searchParams]);

  useEffect(() => {
  const fetchMaterialOptions = async () => {
    try {
      const token = localStorage.getItem('token');

      if (!token) return;

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/calculator/meeting-material-options`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );

      if (!res.ok) {
        console.error(
          'Failed to fetch meeting material options:',
          res.status,
        );
        return;
      }

      const data = await res.json();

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
    } catch (error) {
      console.error(
        'Failed to fetch meeting material options:',
        error,
      );
    }
  };

  fetchMaterialOptions();
}, []);

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
  ) => {
    setForm((prev) => ({
      ...prev,
      [e.target.name]: e.target.value,
    }));
  };

  const uploadMeetingProof = async (file: File) => {
  const formData = new FormData();
  formData.append('file', file);

  const res = await fetch(
    `${process.env.NEXT_PUBLIC_API_BASE_URL}/meetings/proof/upload`,
    {
      method: 'POST',
      headers: {
        Authorization: getAuthHeaders().Authorization,
      },
      body: formData,
    },
  );

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.message || 'Failed to upload proof');
  }

  return data.fileUrl as string;
};

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] || null;
    setPhoto(selected);

    if (selected) {
      setPhotoPreview(URL.createObjectURL(selected));
    } else {
      setPhotoPreview('');
    }
  };

  const handleGetLocation = async () => {
  setLocationLoading(true);

  try {
    let lat = 0;
    let lng = 0;

    if (Capacitor.isNativePlatform()) {
      await Geolocation.requestPermissions();

      const position = await Geolocation.getCurrentPosition({
        enableHighAccuracy: true,
        timeout: 30000,
        maximumAge: 10000,
      });

      lat = position.coords.latitude;
      lng = position.coords.longitude;
    } else {
      if (!navigator.geolocation) {
        alert('Geolocation not supported on this device/browser');
        setLocationLoading(false);
        return;
      }

      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 30000,
          maximumAge: 0,
        });
      });

      lat = position.coords.latitude;
      lng = position.coords.longitude;
    }

    let address = '';

    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
      );
      const data = await res.json();
      address = data.display_name || '';
    } catch (err) {
      console.error('Reverse geocoding failed', err);
    }

    setForm((prev) => ({
      ...prev,
      gpsLatitude: String(lat),
      gpsLongitude: String(lng),
      gpsAddress: address,
      address: address || prev.address,
    }));
  } catch (err: any) {
    console.error('Location capture failed:', err);
    alert(err?.message || 'Unable to capture location');
  } finally {
    setLocationLoading(false);
  }
};

const isCompanyScheduling =
  form.meetingCategory === 'COMPANY_MEETING' &&
  form.status === 'SCHEDULED';

const automaticGeographicalAssignment =
  isCompanyScheduling &&
  schedulingLocations.configuration?.required === true;

const selectedMeetingLocation =
  schedulingLocations.configuration?.locations.find(
    (location) =>
      meetingLocationKey(location) === meetingLocation,
  );

const scheduledAtValue = form.scheduledAt
  ? dayjs(form.scheduledAt)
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      setLoading(true);
      setError('');
      setSuccess('');

      if (isCompanyScheduling) {
        if (
          schedulingLocations.loading ||
          schedulingLocations.error ||
          !schedulingLocations.configuration
        ) {
          throw new Error(
            'Meeting location settings are unavailable. Please retry.',
          );
        }

        if (
          automaticGeographicalAssignment &&
          !selectedMeetingLocation
        ) {
          throw new Error(
            'Please select the meeting service location',
          );
        }

        if (meetingLocation && !selectedMeetingLocation) {
          throw new Error(
            'Selected service location is no longer available',
          );
        }
      }

      if (!form.notes?.trim()) {
  setError('Please enter meeting notes');
  setLoading(false);
  return;
}

const hasMeetingAddress =
  String(form.address || '').trim() ||
  String(form.gpsAddress || '').trim();

if (!hasMeetingAddress) {
  setError('Please capture GPS location or enter meeting address before creating meeting');
  setLoading(false);
  return;
}



      let solarMiterAadharFrontUrl: string | undefined;
let solarMiterAadharBackUrl: string | undefined;
let solarMiterBankProofUrl: string | undefined;

if (form.meetingCategory === 'SOLARMITER') {
  if (!solarMiterAadharFront || !solarMiterAadharBack || !solarMiterBankProof) {
    throw new Error('Aadhar front, Aadhar back, and bank proof are required for SOLARMITER');
  }

  solarMiterAadharFrontUrl = await uploadMeetingProof(solarMiterAadharFront);
  solarMiterAadharBackUrl = await uploadMeetingProof(solarMiterAadharBack);
  solarMiterBankProofUrl = await uploadMeetingProof(solarMiterBankProof);
}

      const selectedAssignedUser = users.find(
        (u) => String(u.id) === String(form.assignedTo)
      );

      const payload = {
        leadId: form.leadId ? Number(form.leadId) : undefined,
        followupId: form.followupId ? Number(form.followupId) : undefined,
        customerName: form.customerName,
        mobile: form.mobile,
        address: form.address || undefined,
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        locationServiceId:
          isCompanyScheduling
            ? selectedMeetingLocation?.serviceLocationId
            : undefined,

        locationPlaceId:
          isCompanyScheduling
            ? selectedMeetingLocation?.placeId ?? undefined
            : undefined,

        assignedTo:
          !automaticGeographicalAssignment && form.assignedTo
            ? Number(form.assignedTo)
            : undefined,
        assignedToName:
          !automaticGeographicalAssignment && selectedAssignedUser
          ? `${selectedAssignedUser.name} (${selectedAssignedUser.id})`
          : undefined,
                meetingType: form.meetingType,
        meetingCategory: form.meetingCategory,
        status: form.status,

        meetingRating:
          form.meetingRating === ''
            ? null
            : Number(form.meetingRating),

        notes: form.notes || undefined,
        gpsLatitude: form.gpsLatitude ? Number(form.gpsLatitude) : undefined,
        gpsLongitude: form.gpsLongitude ? Number(form.gpsLongitude) : undefined,
        gpsAddress: form.gpsAddress || undefined,
        createdBy: Number(form.createdBy),
        updatedBy: Number(form.updatedBy),
        createdByName: leadOwnerName || undefined,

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
                  electricityBill: form.electricityBill
          ? Number(form.electricityBill)
          : undefined,
        meetingCount: form.meetingCount ? Number(form.meetingCount) : undefined,

        siteObservation: photo ? `Photo selected: ${photo.name}` : undefined,

solarMiterName: (form as any).solarMiterName || undefined,
solarMiterPhone: (form as any).solarMiterPhone || undefined,
solarMiterPayout: (form as any).solarMiterPayout
  ? Number((form as any).solarMiterPayout)
  : undefined,
solarMiterAadharFrontUrl,
solarMiterAadharBackUrl,
solarMiterBankProofUrl,
      };

      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_BASE_URL}/meetings`,
        {
          method: 'POST',
          headers: {
  ...getAuthHeaders(),
  'Content-Type': 'application/json',
},
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(
          Array.isArray(errData?.message)
            ? errData.message.join(', ')
            : errData?.message || 'Failed to create meeting'
        );
      }

      setSuccess('Meeting created successfully');

      setTimeout(() => {
        router.push('/meeting');
      }, 800);
    } catch (err: any) {
      setError(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="rounded border bg-white p-6">
      <h2 className="mb-4 text-xl font-semibold">Create Meeting</h2>

      <div className="grid gap-4 md:grid-cols-2">
        <input type="hidden" name="leadId" value={form.leadId} />
        <input type="hidden" name="followupId" value={form.followupId} />

        {leadOwnerName ? (
          <div className="md:col-span-2 rounded bg-gray-50 p-3 text-sm text-gray-700">
            <div>
              <span className="font-medium">Lead Owner:</span> {leadOwnerName}
            </div>
          </div>
        ) : null}

        <div>
          <label className="mb-1 block text-sm font-medium">Customer Name</label>
          <input
            name="customerName"
            value={form.customerName}
            onChange={handleChange}
            className="w-full rounded border p-2"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Mobile</label>
          <input
            name="mobile"
            value={form.mobile}
            onChange={handleChange}
            className="w-full rounded border p-2"
          />
        </div>

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium">Meeting Address</label>
          <input
            name="address"
            value={form.address}
            onChange={handleChange}
            className="w-full rounded border p-2"
            placeholder="Address will auto-fill from GPS, or you can type manually"
          />
        </div>

        <div>
  <label className="mb-1 block text-sm font-medium">
    Scheduled At
  </label>

  <LocalizationProvider dateAdapter={AdapterDayjs}>
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <DatePicker
        label="Scheduled Date"
        value={scheduledAtValue}
        onChange={updateScheduledDatePart}
        slotProps={{
          textField: {
            fullWidth: true,
            required: true,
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
            required: true,
          },
        }}
      />
    </div>
  </LocalizationProvider>
</div>


{isCompanyScheduling && (
  <div className="md:col-span-2">
    <MeetingLocationSelect
      configuration={schedulingLocations.configuration}
      value={meetingLocation}
      onChange={setMeetingLocation}
      loading={schedulingLocations.loading}
      error={schedulingLocations.error}
      disabled={loading}
      onRetry={() => {
        void schedulingLocations.reload();
      }}
    />
  </div>
)}

{automaticGeographicalAssignment ? (
  <div className="md:col-span-2 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <p className="text-sm font-semibold text-blue-900">
      Meeting Manager — Automatic Assignment
    </p>
    <p className="mt-1 text-xs text-blue-800">
      CRM will assign the first eligible Meeting Manager
      according to the configured geographical priority.
      Manual manager selection is not required.
    </p>
  </div>
) : (
<div>
          <label className="mb-1 block text-sm font-medium">Assign To</label>
          <select
            name="assignedTo"
            value={form.assignedTo}
            onChange={handleChange}
            className="w-full rounded border p-2"
          >
            <option value="">Select User</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name} ({u.id}){u.email ? ` - ${u.email}` : ''}
              </option>
            ))}
          </select>
        </div>
)}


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

  {(localStorage.getItem('user') &&
    JSON.parse(localStorage.getItem('user') || '{}')?.roles?.some((r: string) =>
      ['OWNER', 'MARKETING_HEAD', 'MEETING_MANAGER'].includes(r)
    )) && (
    <option value="SOLARMITER">SOLARMITER</option>
  )}
</select>
        </div>

                <div>
          <label className="mb-1 block text-sm font-medium">
            Meeting Rating
          </label>

          <select
            name="meetingRating"
            value={form.meetingRating}
            onChange={handleChange}
            className="w-full rounded border border-gray-400 bg-white p-2"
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
            placeholder="e.g. 5"
          />
        </div>

        <div>
  <label className="block text-sm font-medium mb-1">
    Panel Offered / Discussed
  </label>

  <input
    type="text"
    list="meeting-panel-options"
    value={form.panelOffered}
    onChange={(e) =>
      setForm({
        ...form,
        panelOffered: e.target.value,
      })
    }
    placeholder="Select or type panel, e.g. Adani 615W"
    className="w-full border rounded px-3 py-2"
  />

  <datalist id="meeting-panel-options">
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
            placeholder="e.g. 5"
          />
        </div>

        <div>
  <label className="block text-sm font-medium mb-1">
    Inverter Offered / Discussed
  </label>

  <input
    type="text"
    list="meeting-inverter-options"
    value={form.inverterOffered}
    onChange={(e) =>
      setForm({
        ...form,
        inverterOffered: e.target.value,
      })
    }
    placeholder="Select or type inverter"
    className="w-full border rounded px-3 py-2"
  />

  <datalist id="meeting-inverter-options">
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
            placeholder="e.g. 5"
          />
        </div>

        <div>
  <label className="block text-sm font-medium mb-1">
    Structure Offered / Discussed
  </label>

  <input
    type="text"
    list="meeting-structure-options"
    value={form.structureOffered}
    onChange={(e) =>
      setForm({
        ...form,
        structureOffered: e.target.value,
      })
    }
    placeholder="Select or type structure"
    className="w-full border rounded px-3 py-2"
  />

  <datalist id="meeting-structure-options">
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
            placeholder="e.g. 5"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">
            Electricity Bill (INR)
          </label>
          <input
            name="electricityBill"
            value={form.electricityBill}
            onChange={handleChange}
            className="w-full rounded border p-2"
            placeholder="e.g. 2500"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium">Meeting Count</label>
          <input
            name="meetingCount"
            value={form.meetingCount}
            onChange={handleChange}
            className="w-full rounded border p-2"
            placeholder="e.g. 1"
          />
        </div>

        <div className="md:col-span-2 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleGetLocation}
            className="rounded bg-green-600 px-4 py-2 text-white"
            disabled={locationLoading}
          >
            {locationLoading ? 'Capturing...' : '📍 Capture Current Location'}
          </button>
        </div>

        {(form.gpsAddress || form.gpsLatitude || form.gpsLongitude) && (
          <div className="md:col-span-2 rounded bg-gray-50 p-3 text-sm text-gray-700">
            <div className="mb-1 font-medium">Captured Location</div>
            {form.gpsAddress && <div>Address: {form.gpsAddress}</div>}
            {form.gpsLatitude && form.gpsLongitude && (
              <div>
                Coordinates: {form.gpsLatitude}, {form.gpsLongitude}
              </div>
            )}
          </div>
        )}

        <div className="md:col-span-2">
          <label className="mb-1 block text-sm font-medium">
            GPS / Site Photo
          </label>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChange}
            className="w-full rounded border p-2"
          />
          <p className="mt-1 text-xs text-gray-500">
            On mobile, this can open the camera directly.
          </p>
        </div>

        {photoPreview && (
          <div className="md:col-span-2">
            <img
              src={photoPreview}
              alt="Site preview"
              className="max-h-64 rounded border"
            />
          </div>
        )}

        {form.meetingCategory === 'SOLARMITER' && (
  <div className="md:col-span-2 rounded border bg-yellow-50 p-4">
    <h3 className="mb-3 font-semibold">SOLARMITER Details</h3>

    <input
      name="solarMiterName"
      placeholder="SOLARMITER Name"
      onChange={handleChange}
      className="mb-2 w-full rounded border p-2"
    />

    <input
      name="solarMiterPhone"
      placeholder="SOLARMITER Phone"
      onChange={handleChange}
      className="mb-2 w-full rounded border p-2"
    />

    <input
      name="solarMiterPayout"
      placeholder="Payout"
      onChange={handleChange}
      className="mb-2 w-full rounded border p-2"
    />

    <label className="mb-1 block text-sm font-medium">Aadhar Front</label>
<input
  type="file"
  accept="image/*"
  onChange={(e) => setSolarMiterAadharFront(e.target.files?.[0] || null)}
  className="mb-2 w-full rounded border p-2"
/>

<label className="mb-1 block text-sm font-medium">Aadhar Back</label>
<input
  type="file"
  accept="image/*"
  onChange={(e) => setSolarMiterAadharBack(e.target.files?.[0] || null)}
  className="mb-2 w-full rounded border p-2"
/>

<label className="mb-1 block text-sm font-medium">
  Bank Proof / Cheque / Passbook
</label>
<input
  type="file"
  accept="image/*"
  onChange={(e) => setSolarMiterBankProof(e.target.files?.[0] || null)}
  className="w-full rounded border p-2"
/>
  </div>
)}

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

        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={loading}
            className="rounded bg-blue-600 px-6 py-2 text-white"
          >
            {loading ? 'Saving...' : 'Create Meeting'}
          </button>
        </div>

        {error && <p className="md:col-span-2 text-red-600">{error}</p>}
        {success && <p className="md:col-span-2 text-green-600">{success}</p>}
      </div>
    </form>
  );
}