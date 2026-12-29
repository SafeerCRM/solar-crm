'use client';

import {
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import axios from 'axios';
import QRCode from 'qrcode';
import { getAuthHeaders } from '@/lib/authHeaders';
import {
  LocalizationProvider,
} from '@mui/x-date-pickers/LocalizationProvider';

import {
  AdapterDayjs,
} from '@mui/x-date-pickers/AdapterDayjs';

import {
  DatePicker,
} from '@mui/x-date-pickers/DatePicker';

import {
  MobileTimePicker,
} from '@mui/x-date-pickers/MobileTimePicker';

import dayjs, {
  Dayjs,
} from 'dayjs';

import { getRoleDisplayName } from '@/lib/roleDisplay';
import MyNetwork from './components/MyNetwork';
import MyEarnings from './components/MyEarnings';
import NetworkManagement from './components/NetworkManagement';
import IncentiveSettlementModal from './components/IncentiveSettlementModal';
import GpsShopCamera from './components/GpsShopCamera';
import RecordedGpsLocation from './components/RecordedGpsLocation';
import UserActionPermissions from './components/UserActionPermissions';

import type {
  ShopPhotoLocation,
} from '@/lib/solar-mitra/gpsShopPhoto';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type Tab =
  | 'OVERVIEW'
  | 'MITRAS'
  | 'MEETINGS'
  | 'REFERRALS'
  | 'PAYOUTS'
  | 'CREATOR_PAYOUTS'
  | 'MY_NETWORK'
  | 'MY_EARNINGS'
  | 'NETWORK_MANAGEMENT'
  | 'SETTINGS';

type CurrentUser = {
  id?: number;
  name?: string;
  email?: string;
  roles?: string[];
};

type FranchiseManager = {
  id: number;
  name?: string;
  email?: string;
  roles?: string[];
};

type SolarMitra = {
  id: number;
  name: string;
  businessName?: string | null;
  shopStatus?: 'WITH_SHOP' | 'WITHOUT_SHOP' | 'NOT_SET';
  primaryPhone: string;
  secondaryPhone?: string | null;
  email?: string | null;
  address?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  gpsLatitude?: number | null;
  gpsLongitude?: number | null;
  gpsAddress?: string | null;
  shopPhotoUrl?: string | null;
  bankAccountNumber?: string | null;
bankIfscCode?: string | null;
paymentQrCodeUrl?: string | null;
qrPosterInstallationPhotoUrl?: string | null;
qrPosterInstallationPhotoUrl2?: string | null;
  portalPassword?: string | null;
  publicReferralToken?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'BLOCKED';
  payoutAmountOverride?: number | null;
  requiredPaymentPercentageOverride?: number | null;
  franchiseManagerId?: number | null;
franchiseManagerName?: string | null;

  createdBy?: number | null;
  createdByName?: string | null;
  createdByRole?: string | null;

  interestStatus?:
    | 'PENDING'
    | 'INTERESTED'
    | 'NOT_INTERESTED';

    interestReason?: string | null;

  interestUpdatedAt?: string | null;
  interestUpdatedBy?: number | null;
  interestUpdatedByName?: string | null;

  approvalStatus?: 'PENDING' | 'APPROVED' | 'REJECTED';
approvalReason?: string | null;
approvalUpdatedAt?: string | null;
approvalUpdatedBy?: number | null;
approvalUpdatedByName?: string | null;
approvalResubmittedAt?: string | null;

  printingStatus?:
    | 'UNPRINTED'
    | 'PRINTED';

    printingUpdatedAt?: string | null;
  printingUpdatedBy?: number | null;
  printingUpdatedByName?: string | null;


  // Blank Poster (11 × 17 inches)
  posterPrintingStatus?: 'UNPRINTED' | 'PRINTED';
  collectionStatus?:
  | 'COLLECTED'
  | 'NOT_COLLECTED'
  | 'NOT_MARKED';

collectionUpdatedAt?: string | null;
collectionUpdatedBy?: number | null;
collectionUpdatedByName?: string | null;
collectionCollectorUserId?: number | null;
collectionCollectorName?: string | null;
collectionCollectorType?: 'CRM_USER' | 'MANUAL' | null;
  posterPrintingUpdatedAt?: string | null;
  posterPrintingUpdatedBy?: number | null;
  posterPrintingUpdatedByName?: string | null;

  // Small Standee (4 × 6 inches)
  standeePrintingStatus?: 'UNPRINTED' | 'PRINTED';
  standeePrintingUpdatedAt?: string | null;
  standeePrintingUpdatedBy?: number | null;
  standeePrintingUpdatedByName?: string | null;


  posterVerificationStatus?:
    | 'NOT_ATTACHED'
    | 'PENDING_VERIFICATION'
    | 'ATTACHED'
    | 'REJECTED';

  posterVerifiedAt?: string | null;
  posterVerifiedBy?: number | null;
  posterVerifiedByName?: string | null;
  posterVerificationRemarks?: string | null;

  createdAt?: string;
  updatedAt?: string;
};

type SolarMitraReferral = {
  customerDetailsRestricted?: boolean;
  hasLinkedLead?: boolean;
  hasLinkedMeeting?: boolean;
  hasLinkedProject?: boolean;
  id: number;
  solarMitraId: number;
  solarMitraName: string;
  solarMitraBusinessName?: string | null;
  solarMitraPhone?: string | null;
  solarMitraAddress?: string | null;
  solarMitraArea?: string | null;
  solarMitraCity?: string | null;

  customerName?: string | null;
  customerPhone?: string | null;
  alternatePhone?: string | null;
  customerAddress?: string | null;
  customerArea?: string | null;
  customerCity?: string | null;

  remarks?: string | null;
  sourceType: string;
  status: string;

  linkedLeadId?: number | null;
  linkedMeetingId?: number | null;
  linkedProjectId?: number | null;

  payoutAmountSnapshot?: number | null;
  requiredPaymentPercentageSnapshot?: number | null;
  payoutTermsSnapshottedAt?: string | null;

  createdAt?: string;
  updatedAt?: string;
};

type SolarMitraPayout = {
  customerDetailsRestricted?: boolean;
  id: number;
  solarMitraId: number;
  solarMitraName?: string | null;
  solarMitraBusinessName?: string | null;

  referralId: number;
  projectId?: number | null;

  customerName?: string | null;
  customerPhone?: string | null;

  payoutAmount: number;
  requiredProjectPaymentPercentage: number;
  qualifyingPaymentPercentage?: number | null;

  status: 'WAITING' | 'ELIGIBLE' | 'PAID' | 'CANCELLED';

  eligibleAt?: string | null;
  paidAt?: string | null;
  paidByName?: string | null;
  paymentMode?: string | null;
  paymentReference?: string | null;
  paymentRemarks?: string | null;

  createdAt?: string;
};

type SolarMitraCreatorPayout = {
  id: number;

  solarMitraId: number;
  solarMitraName: string;

  creatorId: number;
  creatorName?: string | null;
  creatorRole?: string | null;

  payoutAmount: number;

  status:
    | 'ELIGIBLE'
    | 'PAID'
    | 'CANCELLED';

  eligibleAt: string;

  paidAt?: string | null;
  paidBy?: number | null;
  paidByName?: string | null;

  paymentMode?: string | null;
  paymentReference?: string | null;
  paymentRemarks?: string | null;

  cancelledAt?: string | null;
  cancellationReason?: string | null;

  mitraCreatedAt?: string | null;
  posterApprovedAt?: string | null;

  createdAt?: string;
  updatedAt?: string;
};

type SolarMitraSetting = {
  id: number;
  defaultPayoutAmount: number;
  creatorPayoutAmount: number;
  networkPoolAmount: number | string;
  payoutQualificationType: string;
  requiredProjectPaymentPercentage: number;
  isActive: boolean;
  updatedByName?: string | null;
  updatedAt?: string;
};

type SolarMitraMeetingStatus =
  | 'SCHEDULED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ON_HOLD';

type SolarMitraMeetingDocument = {
  id: number;
  meetingId: number;
  documentName?: string | null;
  fileUrl: string;
  fileName?: string | null;
  mimeType?: string | null;
  createdAt?: string;
};

type SolarMitraMeeting = {
  id: number;

  solarMitraId?: number | null;
  solarMitraName?: string | null;

  name: string;
  primaryPhone: string;

  businessName?: string | null;
  area?: string | null;
  city?: string | null;
  address?: string | null;

  gpsLatitude?: number | null;
  gpsLongitude?: number | null;
  gpsAddress?: string | null;

  photoUrls?: string[];
  audioUrl?: string | null;

  status: SolarMitraMeetingStatus;

  meetingDateTime: string;

  notes?: string | null;
  nextFollowUpAt?: string | null;

  franchiseManagerId: number;
  franchiseManagerName?: string | null;

  convertedToSolarMitra: boolean;
  convertedAt?: string | null;

  documents?: SolarMitraMeetingDocument[];

  createdAt?: string;
  updatedAt?: string;
};

const emptyMitraForm = {
  name: '',
  businessName: '',
  shopStatus: '',
  primaryPhone: '',
  secondaryPhone: '',
  email: '',
  address: '',
  area: '',
  city: '',
  state: 'Rajasthan',
  gpsLatitude: '',
  gpsLongitude: '',
  gpsAddress: '',
  shopPhotoUrl: '',
  qrPosterInstallationPhotoUrl: '',
  qrPosterInstallationPhotoUrl2: '',
  portalPassword: '',
  payoutAmountOverride: '',
  requiredPaymentPercentageOverride: '',
  franchiseManagerId: '',
  franchiseManagerName: '',
  status: 'ACTIVE',
};

const emptyReferralForm = {
  solarMitraId: '',
  customerName: '',
  customerPhone: '',
  alternatePhone: '',
  customerAddress: '',
  customerArea: '',
  customerCity: '',
  remarks: '',
};

const emptyMeetingForm = {
  solarMitraId: '',

  name: '',
  primaryPhone: '',
  businessName: '',

  area: '',
  city: '',
  address: '',

  gpsLatitude: '',
  gpsLongitude: '',
  gpsAddress: '',

  status:
    'SCHEDULED' as SolarMitraMeetingStatus,

  notes: '',
};

function formatDate(value?: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function parseWallClockDateTime(
  value?: string | null,
) {
  if (!value) return null;

  const wallClockValue =
    value
      .replace(' ', 'T')
      .replace(/Z$/, '')
      .replace(
        /([+-]\d{2}:\d{2})$/,
        '',
      );

  const parsed = dayjs(
    wallClockValue,
  );

  return parsed.isValid()
    ? parsed
    : null;
}

function money(value?: number | string | null) {
  const amount = Number(value || 0);

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

function cleanLabel(value?: string | null) {
  if (!value) return '—';

  return value
    .replaceAll('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getErrorMessage(error: any, fallback: string) {
  const message = error?.response?.data?.message;

  if (Array.isArray(message)) {
    return message.join(', ');
  }

  return message || fallback;
}

function StatusBadge({
  value,
}: {
  value?: string | null;
}) {
  const normalized = String(value || '').toUpperCase();

  let classes =
    'bg-gray-100 text-gray-700 border-gray-200';

  if (
    [
      'ACTIVE',
      'PAID',
      'PAYOUT_PAID',
      'PROJECT_CREATED',
      'MEETING_COMPLETED',
    ].includes(normalized)
  ) {
    classes =
      'bg-emerald-50 text-emerald-700 border-emerald-200';
  } else if (
    [
      'ELIGIBLE',
      'PAYOUT_ELIGIBLE',
      'LEAD_CREATED',
      'MEETING_SCHEDULED',
    ].includes(normalized)
  ) {
    classes =
      'bg-blue-50 text-blue-700 border-blue-200';
  } else if (
    ['WAITING', 'SUBMITTED', 'INACTIVE'].includes(normalized)
  ) {
    classes =
      'bg-amber-50 text-amber-700 border-amber-200';
  } else if (
    ['BLOCKED', 'REJECTED', 'UNSUCCESSFUL', 'CANCELLED'].includes(
      normalized,
    )
  ) {
    classes =
      'bg-red-50 text-red-700 border-red-200';
  }

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${classes}`}
    >
      {cleanLabel(value)}
    </span>
  );
}

function SummaryCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string | number;
  subtitle?: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
      <p className="text-sm font-semibold text-gray-500">
        {title}
      </p>

      <p className="mt-2 text-2xl font-black text-gray-900">
        {value}
      </p>

      {subtitle ? (
        <p className="mt-1 text-xs text-gray-500">
          {subtitle}
        </p>
      ) : null}
    </div>
  );
}

export default function SolarMitraPage() {
  const [activeTab, setActiveTab] =
    useState<Tab>('OVERVIEW');

  const [currentUser, setCurrentUser] =
    useState<CurrentUser | null>(null);

  const [mitras, setMitras] =
  useState<SolarMitra[]>([]);

// Selected Solar Mitras for bulk QR standee PDF export.
// Store IDs so selection survives filtering.
const [selectedStandeeMitraIds, setSelectedStandeeMitraIds] =
  useState<number[]>([]);

  const [
  selectedPosterQrMitraIds,
  setSelectedPosterQrMitraIds,
] = useState<number[]>([]);

const [referrals, setReferrals] =
  useState<SolarMitraReferral[]>([]);

const [totalReferralCount, setTotalReferralCount] =
  useState<number | null>(null);


    const [
  creatorReconciliationCreationMonth,
  setCreatorReconciliationCreationMonth,
] = useState('');

const [
  creatorReconciliationApprovalMonth,
  setCreatorReconciliationApprovalMonth,
] = useState('');

const [
  creatorReconciliationCreatorId,
  setCreatorReconciliationCreatorId,
] = useState('');

const [
  creatorReconciliationPreview,
  setCreatorReconciliationPreview,
] = useState<{
  creationMonth: string | null;
  posterApprovalMonth: string | null;
  creatorId: string | number | null;
  configuredPayoutAmount: number;
  totalCandidates: number;
  eligibleCount: number;
  excludedCount: number;
  estimatedTotalAmount: number;
  canGenerate: boolean;
  records: {
    solarMitraId: number;
    solarMitraName: string;
    creatorId: number;
    creatorName: string | null;
    posterVerifiedAt: string | null;
  }[];
} | null>(null);

const [
  creatorReconciliationLoading,
  setCreatorReconciliationLoading,
] = useState(false);

const [
  creatorReconciliationGenerating,
  setCreatorReconciliationGenerating,
] = useState(false);

    const [
  selectedCreatorPayout,
  setSelectedCreatorPayout,
] = useState<SolarMitraCreatorPayout | null>(null);

const [
  showCreatorPayoutPaidModal,
  setShowCreatorPayoutPaidModal,
] = useState(false);


const [creatorPayouts, setCreatorPayouts] =
  useState<SolarMitraCreatorPayout[]>([]);

const [
  creatorPayoutsLoading,
  setCreatorPayoutsLoading,
] = useState(false);

const [
  creatorPayoutCreationMonth,
  setCreatorPayoutCreationMonth,
] = useState('');

const [
  creatorPayoutApprovalMonth,
  setCreatorPayoutApprovalMonth,
] = useState('');

const [
  creatorPayoutStatus,
  setCreatorPayoutStatus,
] = useState('');

const [
  creatorPayoutSearch,
  setCreatorPayoutSearch,
] = useState('');

const [
  creatorPayoutCreatorId,
  setCreatorPayoutCreatorId,
] = useState('');

const [
  creatorPayoutMitraId,
  setCreatorPayoutMitraId,
] = useState('');

  const [payouts, setPayouts] =
    useState<SolarMitraPayout[]>([]);

  const [settings, setSettings] =
    useState<SolarMitraSetting | null>(null);

  const [franchiseManagers, setFranchiseManagers] =
    useState<FranchiseManager[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);


const [uploadingShopPhoto, setUploadingShopPhoto] =
  useState(false);

  const [showGpsShopCamera, setShowGpsShopCamera] =
  useState(false);

  const [
  uploadingPosterPhoto,
  setUploadingPosterPhoto,
] = useState(false);

  const [mitraSearch, setMitraSearch] = useState('');
 const [mitraExactId, setMitraExactId] = useState('');

const [mitraIdFrom, setMitraIdFrom] = useState('');
const [mitraIdTo, setMitraIdTo] = useState('');

const [mitraStatus, setMitraStatus] = useState('');

  const [
  mitraInterestStatus,
  setMitraInterestStatus,
] = useState('');

const [
  mitraApprovalStatus,
  setMitraApprovalStatus,
] = useState('');


const [
  mitraStandeePrintingStatus,
  setMitraStandeePrintingStatus,
] = useState('');

const [
  mitraPosterPrintingStatus,
  setMitraPosterPrintingStatus,
] = useState('');

const [
  mitraShopStatus,
  setMitraShopStatus,
] = useState('');

const [mitraCollectionStatus, setMitraCollectionStatus] =
  useState('');

const [updatingCollectionMitraId, setUpdatingCollectionMitraId] =
  useState<number | null>(null);

  const [collectionCollectorOptions, setCollectionCollectorOptions] =
  useState<{ id: number; name: string }[]>([]);

const [loadingCollectionCollectors, setLoadingCollectionCollectors] =
  useState(false);

const [collectionEditingMitraId, setCollectionEditingMitraId] =
  useState<number | null>(null);

const [collectionCollectorType, setCollectionCollectorType] =
  useState<'CRM_USER' | 'MANUAL'>('CRM_USER');

const [collectionCollectorUserId, setCollectionCollectorUserId] =
  useState<number | null>(null);

const [collectionCollectorName, setCollectionCollectorName] =
  useState('');

const [collectionCollectorSearch, setCollectionCollectorSearch] =
  useState('');

const [showCollectionReport, setShowCollectionReport] =
  useState(false);

const [mitraPosterOverdueOnly, setMitraPosterOverdueOnly] =
  useState(false);

  const [posterTrackingNow, setPosterTrackingNow] =
  useState(() => Date.now());

useEffect(() => {
  const interval = window.setInterval(() => {
    setPosterTrackingNow(Date.now());
  }, 60000);

  return () => window.clearInterval(interval);
}, []);

const [
  mitraPosterVerificationStatus,
  setMitraPosterVerificationStatus,
] = useState('');

const [
  mitraDateFilterType,
  setMitraDateFilterType,
] = useState<'ALL' | 'MONTH' | 'CUSTOM'>('ALL');

const [mitraSelectedMonth, setMitraSelectedMonth] =
  useState(dayjs().format('YYYY-MM'));

const [mitraDateFrom, setMitraDateFrom] =
  useState('');

const [mitraDateTo, setMitraDateTo] =
  useState('');

  const [
  mitraCreatedBy,
  setMitraCreatedBy,
] = useState('');

  const [referralSearch, setReferralSearch] =
    useState('');
  const [referralStatus, setReferralStatus] =
    useState('');
  const [referralMitraId, setReferralMitraId] =
    useState('');

    const [
  referralDateFilterType,
  setReferralDateFilterType,
] = useState<'ALL' | 'MONTH' | 'CUSTOM'>('ALL');

const [
  referralSelectedMonth,
  setReferralSelectedMonth,
] = useState(dayjs().format('YYYY-MM'));

const [referralDateFrom, setReferralDateFrom] =
  useState('');

const [referralDateTo, setReferralDateTo] =
  useState('');

  const [payoutSearch, setPayoutSearch] =
    useState('');
  const [payoutStatus, setPayoutStatus] =
    useState('');

  const [showMitraModal, setShowMitraModal] =
    useState(false);
  const [editingMitra, setEditingMitra] =
    useState<SolarMitra | null>(null);
    const [viewingBankMitra, setViewingBankMitra] =
  useState<SolarMitra | null>(null);

  const [viewingPayoutPaymentDetails, setViewingPayoutPaymentDetails] =
  useState<{
    payoutId: number;
    solarMitraId: number;
    solarMitraName: string;
    solarMitraBusinessName: string | null;
    payoutAmount: number;
    payoutStatus: string;
    bankAccountNumber: string | null;
    bankIfscCode: string | null;
    paymentQrCodeUrl: string | null;
  } | null>(null);

const [loadingPayoutPaymentDetails, setLoadingPayoutPaymentDetails] =
  useState(false);

const [viewingPosterMitra, setViewingPosterMitra] =
  useState<SolarMitra | null>(null);
  const [updatingPosterVerification, setUpdatingPosterVerification] =
  useState(false);

const [posterRejectionRemarks, setPosterRejectionRemarks] =
  useState('');

const [showPosterRejectionForm, setShowPosterRejectionForm] =
  useState(false);
  const [mitraForm, setMitraForm] =
    useState<any>(emptyMitraForm);

  const [managerSearch, setManagerSearch] =
    useState('');
  const [showManagerOptions, setShowManagerOptions] =
    useState(false);

  const [showReferralModal, setShowReferralModal] =
    useState(false);
  const [referralForm, setReferralForm] =
    useState<any>(emptyReferralForm);

  const [referralMitraSearch, setReferralMitraSearch] =
    useState('');
  const [showReferralMitraOptions, setShowReferralMitraOptions] =
    useState(false);

  const [showPaidModal, setShowPaidModal] =
    useState(false);
  const [selectedPayout, setSelectedPayout] =
    useState<SolarMitraPayout | null>(null);

   const [settingsForm, setSettingsForm] = useState({
  defaultPayoutAmount: '',
  creatorPayoutAmount: '',
  networkPoolAmount: '',
  requiredProjectPaymentPercentage: '',
});

  const [qrMitra, setQrMitra] =
    useState<SolarMitra | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const [meetings, setMeetings] =
  useState<SolarMitraMeeting[]>([]);

const [meetingSearch, setMeetingSearch] =
  useState('');

const [
  meetingStatusFilter,
  setMeetingStatusFilter,
] = useState('');

const [
  showMeetingModal,
  setShowMeetingModal,
] = useState(false);

const [
  editingMeeting,
  setEditingMeeting,
] =
  useState<SolarMitraMeeting | null>(
    null,
  );

const [
  meetingForm,
  setMeetingForm,
] = useState({
  ...emptyMeetingForm,
});

const [
  meetingDate,
  setMeetingDate,
] =
  useState<Dayjs | null>(
    dayjs(),
  );

const [
  meetingTime,
  setMeetingTime,
] =
  useState<Dayjs | null>(
    dayjs(),
  );

const [
  followUpDate,
  setFollowUpDate,
] =
  useState<Dayjs | null>(null);

const [
  followUpTime,
  setFollowUpTime,
] =
  useState<Dayjs | null>(null);

const [
  capturingMeetingGps,
  setCapturingMeetingGps,
] = useState(false);

const [
  meetingPhotoFiles,
  setMeetingPhotoFiles,
] = useState<File[]>([]);

const [
  meetingPhotoPreviews,
  setMeetingPhotoPreviews,
] = useState<string[]>([]);

const [
  meetingAudioFile,
  setMeetingAudioFile,
] =
  useState<File | null>(null);

const [
  meetingAudioPreview,
  setMeetingAudioPreview,
] = useState('');

const [
  meetingDocumentFile,
  setMeetingDocumentFile,
] =
  useState<File | null>(null);

const [
  meetingDocumentName,
  setMeetingDocumentName,
] = useState('');

const [
  uploadingMeetingFiles,
  setUploadingMeetingFiles,
] = useState(false);

const meetingPhotoInputRef =
  useRef<HTMLInputElement | null>(
    null,
  );

const meetingAudioInputRef =
  useRef<HTMLInputElement | null>(
    null,
  );

const meetingDocumentInputRef =
  useRef<HTMLInputElement | null>(
    null,
  );

const [
  convertingMeeting,
  setConvertingMeeting,
] =
  useState<SolarMitraMeeting | null>(
    null,
  );

const [
  convertSliderValue,
  setConvertSliderValue,
] = useState(0);

const [
  conversionForm,
  setConversionForm,
] = useState({
  shopStatus: '',
});

  const userRoles = currentUser?.roles || [];

const [allowedMitraActions, setAllowedMitraActions] =
  useState<string[] | null>(null);

useEffect(() => {
  setAllowedMitraActions(null);

  if (!currentUser?.id) return;

  let active = true;

  const loadActionPermissions = async () => {
    try {
      const res = await axios.get(
        `${API_BASE_URL}/solar-mitra/permissions/me`,
        {
          headers: getAuthHeaders(),
        },
      );

      if (active) {
        setAllowedMitraActions(
          Array.isArray(res.data?.allowedActions)
            ? res.data.allowedActions
            : [],
        );
      }
    } catch (error) {
      console.error(
        'Unable to load Solar Mitra action permissions',
        error,
      );

      if (active) {
        setAllowedMitraActions([]);
      }
    }
  };

  void loadActionPermissions();

  window.addEventListener(
    'focus',
    loadActionPermissions,
  );

  return () => {
    active = false;

    window.removeEventListener(
      'focus',
      loadActionPermissions,
    );
  };
}, [currentUser?.id]);

const canPerformMitraAction = (
  action: string,
): boolean => {
  return (
    userRoles.includes('OWNER') ||
    allowedMitraActions?.includes(action) === true
  );
};




useEffect(() => {
  if (
    editingMitra &&
    allowedMitraActions !== null &&
    !canPerformMitraAction('EDIT_DETAILS')
  ) {
    setShowGpsShopCamera(false);
  }
}, [allowedMitraActions, editingMitra, currentUser?.id]);

const isSolarMitraOnly =
  userRoles.includes('SOLAR_MITRA') &&
  userRoles.every((role) => role === 'SOLAR_MITRA');

const isOwner =
  userRoles.includes('OWNER');

  const canUpdateCollectionStatus =
  (isOwner || userRoles.includes('FRANCHISE_HEAD')) &&
  canPerformMitraAction('UPDATE_COLLECTION');

const isAccountManager =
  userRoles.includes('ACCOUNT_MANAGER');

const canManagePayoutPayments =
  isOwner || isAccountManager;

const isFranchiseHead =
  userRoles.includes('FRANCHISE_HEAD') ||
  userRoles.includes('MARKETING_HEAD');

const canViewAllReferrals =
  isOwner || isFranchiseHead;

const canViewOwnReferrals =
  userRoles.includes('SOLAR_MITRA');

const canViewReferrals =
  canViewAllReferrals || canViewOwnReferrals;

useEffect(() => {
  if (!canViewReferrals) {
    setReferrals([]);

    if (activeTab === 'REFERRALS') {
      setActiveTab('OVERVIEW');
    }
  }
}, [canViewReferrals, activeTab]);


const canAssignFranchiseManager =
  (isOwner || isFranchiseHead) &&
  canPerformMitraAction('ASSIGN_MANAGER');

  const canFilterByCreator =
  isOwner || isFranchiseHead;

  useEffect(() => {
    const storedUser =
      localStorage.getItem('user');

    if (!storedUser) return;

    try {
      setCurrentUser(
        JSON.parse(storedUser),
      );
    } catch {
      setCurrentUser(null);
    }
  }, []);

  const loadMitras = async () => {
    const res = await axios.get(
      `${API_BASE_URL}/solar-mitra`,
      {
        headers: getAuthHeaders(),
      },
    );

    setMitras(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  };

  const [updatingMitraStatusId, setUpdatingMitraStatusId] =
  useState<number | null>(null);

  const submitPosterVerification = async (
  status: 'ATTACHED' | 'REJECTED',
) => {
  if (!viewingPosterMitra || updatingPosterVerification) {
    return;
  }

  const mitra = viewingPosterMitra;

  const hasBothPosterPhotos = Boolean(
  mitra.qrPosterInstallationPhotoUrl?.trim() &&
  mitra.qrPosterInstallationPhotoUrl2?.trim(),
);

if (!hasBothPosterPhotos) {
  alert(
    'Both Poster Photo and QR Photo must be uploaded before verification.',
  );
  return;
}

  const remarks = posterRejectionRemarks.trim();

  if (status === 'REJECTED' && !remarks) {
    alert('Please enter rejection remarks.');
    return;
  }

  const confirmed = window.confirm(
    status === 'ATTACHED'
      ? `Confirm that the QR poster is attached at ${mitra.name}'s shop?`
      : `Reject the QR poster installation proof for ${mitra.name}?`,
  );

  if (!confirmed) return;

  try {
    setUpdatingPosterVerification(true);

    const response = await axios.patch(
      `${API_BASE_URL}/solar-mitra/${mitra.id}/poster-verification`,
      {
        posterVerificationStatus: status,
        remarks: status === 'REJECTED' ? remarks : '',
      },
      {
        headers: getAuthHeaders(),
      },
    );

    const updated = response.data;

    setViewingPosterMitra((previous) =>
      previous?.id === mitra.id
        ? {
            ...previous,
            posterVerificationStatus:
              updated.posterVerificationStatus,
            posterVerifiedAt: updated.posterVerifiedAt,
            posterVerifiedBy: updated.posterVerifiedBy,
            posterVerifiedByName: updated.posterVerifiedByName,
            posterVerificationRemarks:
              updated.posterVerificationRemarks,
          }
        : previous,
    );

    setMitras((previous) =>
      previous.map((item) =>
        item.id === mitra.id
          ? {
              ...item,
              posterVerificationStatus:
                updated.posterVerificationStatus,
              posterVerifiedAt: updated.posterVerifiedAt,
              posterVerifiedBy: updated.posterVerifiedBy,
              posterVerifiedByName:
                updated.posterVerifiedByName,
              posterVerificationRemarks:
                updated.posterVerificationRemarks,
            }
          : item,
      ),
    );

    setShowPosterRejectionForm(false);
    setPosterRejectionRemarks('');

    alert(
      status === 'ATTACHED'
        ? 'QR poster installation verified successfully.'
        : 'QR poster installation proof rejected.',
    );
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update QR poster verification',
      ),
    );
  } finally {
    setUpdatingPosterVerification(false);
  }
};

const updateMitraShopStatus = async (
  item: SolarMitra,
  value: string,
) => {
  if (updatingMitraStatusId !== null) return;

  if (
    value !== 'WITH_SHOP' &&
    value !== 'WITHOUT_SHOP'
  ) {
    return;
  }

  const statusLabel =
    value === 'WITH_SHOP'
      ? 'With Shop'
      : 'Without Shop';

  const confirmed = window.confirm(
    `Update Shop Status for ${item.name} ` +
      `(ID: ${item.id}) to ${statusLabel}?`,
  );

  if (!confirmed) return;

  try {
    setUpdatingMitraStatusId(item.id);

    await axios.patch(
      `${API_BASE_URL}/solar-mitra/${item.id}/shop-status`,
      {
        shopStatus: value,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    await loadMitras();
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update Solar Mitra Shop Status',
      ),
    );
  } finally {
    setUpdatingMitraStatusId(null);
  }
};


const [updatingBulkPrinting, setUpdatingBulkPrinting] =
  useState(false);

  const [updatingIndividualPrintingId, setUpdatingIndividualPrintingId] =
  useState<number | null>(null);


const updateBulkPrintingStatus = async (
  format: 'POSTER' | 'STANDEE',
  printingStatus: 'PRINTED' | 'UNPRINTED',
) => {
  if (
  updatingBulkPrinting ||
  updatingIndividualPrintingId !== null
) {
  return;
}

  const selectedIds =
    format === 'POSTER'
      ? selectedPosterQrMitraIds
      : selectedStandeeMitraIds;

  const mitraIds = [...new Set(selectedIds)];

  if (mitraIds.length === 0) {
    alert('Please select at least one Solar Mitra.');
    return;
  }

  const formatLabel =
    format === 'POSTER'
      ? 'Blank Poster'
      : 'Small Standee';

  const actionLabel =
    printingStatus === 'PRINTED'
      ? 'PRINTED'
      : 'UNPRINTED';

  const confirmed = window.confirm(
    `Are you sure you want to mark ${mitraIds.length} ` +
      `${formatLabel} record(s) as ${actionLabel}?\n\n` +
      'This will update their printing status in the CRM. ' +
      'Downloading a PDF alone does not mark it as printed.',
  );

  if (!confirmed) return;

  const batchSize = 500;
  let updatedCount = 0;
  let processedCount = 0;
  let failed = false;

  try {
    setUpdatingBulkPrinting(true);

    for (let i = 0; i < mitraIds.length; i += batchSize) {
      const batchIds = mitraIds.slice(i, i + batchSize);

      try {
        const response = await axios.post(
          `${API_BASE_URL}/solar-mitra/printing-status/bulk`,
          {
            format,
            printingStatus,
            mitraIds: batchIds,
          },
          {
            headers: getAuthHeaders(),
          },
        );

        updatedCount += Number(
          response.data?.updatedCount ?? 0,
        );

        processedCount += batchIds.length;
      } catch (error) {
        failed = true;

        alert(
          `Bulk update stopped after processing ` +
            `${processedCount} of ${mitraIds.length} ` +
            `${formatLabel} records.\n\n` +
            getErrorMessage(
              error,
              'Failed to update printing status',
            ),
        );

        break;
      }
    }

    // Refresh statuses even if an earlier batch succeeded
    // and a later batch failed.
    try {
      await loadMitras();
    } catch (error) {
      alert(
        getErrorMessage(
          error,
          'Printing status updated, but refreshing records failed',
        ),
      );
    }

    // Preserve selection when any batch fails or
    // the backend updates fewer records than requested.
    if (!failed && updatedCount === mitraIds.length) {
      if (format === 'POSTER') {
        setSelectedPosterQrMitraIds([]);
      } else {
        setSelectedStandeeMitraIds([]);
      }

      alert(
        `${updatedCount} ${formatLabel} record(s) ` +
          `marked as ${actionLabel}.`,
      );
    } else {
      alert(
        `${updatedCount} of ${mitraIds.length} ` +
          `${formatLabel} records updated.\n\n` +
          'Selection has been preserved. ' +
          'Please review the printing statuses before retrying.',
      );
    }
  } finally {
    setUpdatingBulkPrinting(false);
  }
};



const updateIndividualPrintingStatus = async (
  item: SolarMitra,
  format: 'POSTER' | 'STANDEE',
  printingStatus: 'PRINTED' | 'UNPRINTED',
) => {
  if (
    updatingIndividualPrintingId !== null ||
    updatingBulkPrinting
  ) {
    return;
  }

  const formatLabel =
    format === 'POSTER' ? 'Blank Poster' : 'Small Standee';

  const confirmed = window.confirm(
    `Mark ${item.name}'s ${formatLabel} as ${printingStatus}?`,
  );

  if (!confirmed) return;

  try {
    setUpdatingIndividualPrintingId(item.id);

    const response = await axios.post(
      `${API_BASE_URL}/solar-mitra/printing-status/bulk`,
      {
        format,
        printingStatus,
        mitraIds: [item.id],
      },
      {
        headers: getAuthHeaders(),
      },
    );

    if (Number(response.data?.updatedCount ?? 0) !== 1) {
      throw new Error(
        'The printing status was not updated. Please refresh and retry.',
      );
    }

    await loadMitras();

    alert(`${formatLabel} marked as ${printingStatus}.`);
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update printing status',
      ),
    );
  } finally {
    setUpdatingIndividualPrintingId(null);
  }
};

const openCollectionCollectorEditor = async (
  item: SolarMitra,
) => {
  if (
    !canUpdateCollectionStatus ||
    updatingCollectionMitraId !== null
  ) {
    return;
  }

  setCollectionEditingMitraId(item.id);

  setCollectionCollectorType(
    item.collectionCollectorType || 'CRM_USER',
  );

  setCollectionCollectorUserId(
    item.collectionCollectorUserId || null,
  );

  setCollectionCollectorName(
    item.collectionCollectorName || '',
  );

  setCollectionCollectorSearch('');

  if (
    collectionCollectorOptions.length > 0 ||
    loadingCollectionCollectors
  ) {
    return;
  }

  try {
    setLoadingCollectionCollectors(true);

    const response = await axios.get(
      `${API_BASE_URL}/solar-mitra/collection/collector-options`,
      {
        headers: getAuthHeaders(),
      },
    );

    setCollectionCollectorOptions(
      Array.isArray(response.data)
        ? response.data
        : [],
    );
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to load collector users',
      ),
    );
  } finally {
    setLoadingCollectionCollectors(false);
  }
};

const updateMitraCollectionStatus = async (
  item: SolarMitra,
  collectionStatus:
    | 'COLLECTED'
    | 'NOT_COLLECTED'
    | 'NOT_MARKED',
) => {
  if (
    !canUpdateCollectionStatus ||
    updatingCollectionMitraId !== null
  ) {
    return;
  }

  if (collectionStatus === 'COLLECTED') {
    await openCollectionCollectorEditor(item);
    return;
  }

  if (
    (item.collectionStatus || 'NOT_MARKED') ===
    collectionStatus
  ) {
    setCollectionEditingMitraId(null);
    return;
  }

  const statusLabel =
    collectionStatus === 'NOT_COLLECTED'
      ? 'Not Collected'
      : 'Not Marked';

  const confirmed = window.confirm(
    `Mark ${item.name}'s Collection Status as ${statusLabel}?`,
  );

  if (!confirmed) return;

  try {
    setUpdatingCollectionMitraId(item.id);

    await axios.patch(
      `${API_BASE_URL}/solar-mitra/${item.id}/collection-status`,
      {
        collectionStatus,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setCollectionEditingMitraId(null);

    await loadMitras();
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update collection status',
      ),
    );
  } finally {
    setUpdatingCollectionMitraId(null);
  }
};

const saveMitraCollectionCollector = async (
  item: SolarMitra,
) => {
  if (
    !canUpdateCollectionStatus ||
    updatingCollectionMitraId !== null ||
    collectionEditingMitraId !== item.id
  ) {
    return;
  }

  const selectedCollector =
    collectionCollectorOptions.find(
      (option) =>
        option.id === collectionCollectorUserId,
    );

  const collectorName =
    collectionCollectorType === 'CRM_USER'
      ? selectedCollector?.name || ''
      : collectionCollectorName.trim();

  if (!collectorName) {
    alert(
      collectionCollectorType === 'CRM_USER'
        ? 'Please select the collector user'
        : 'Please enter the collector name',
    );
    return;
  }

  if (
    collectionCollectorType === 'MANUAL' &&
    collectorName.length > 150
  ) {
    alert(
      'Collector name cannot exceed 150 characters',
    );
    return;
  }

  const confirmed = window.confirm(
    `Confirm that ${collectorName} collected the material for ${item.name}?`,
  );

  if (!confirmed) return;

  try {
    setUpdatingCollectionMitraId(item.id);

    await axios.patch(
      `${API_BASE_URL}/solar-mitra/${item.id}/collection-status`,
      {
        collectionStatus: 'COLLECTED',
        collectionCollectorType,
        collectionCollectorUserId:
          collectionCollectorType === 'CRM_USER'
            ? collectionCollectorUserId
            : null,
        collectionCollectorName:
          collectionCollectorType === 'MANUAL'
            ? collectorName
            : null,
      },
      {
        headers: getAuthHeaders(),
      },
    );

    setCollectionEditingMitraId(null);

    await loadMitras();
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to save collection details',
      ),
    );
  } finally {
    setUpdatingCollectionMitraId(null);
  }
};

const updateMitraApprovalStatus = async (
  item: SolarMitra,
  status: 'APPROVED' | 'REJECTED',
) => {
  if (updatingMitraStatusId !== null) return;

  if (
    item.interestStatus !== 'INTERESTED' ||
    (item.approvalStatus || 'PENDING') !== 'PENDING'
  ) {
    alert('Only Interested Solar Mitras pending approval can be reviewed.');
    return;
  }

  let approvalReason = '';

  if (status === 'REJECTED') {
    const enteredReason = window.prompt(
      `Enter rejection reason for ${item.name}:`,
      '',
    );

    if (enteredReason === null) return;

    approvalReason = enteredReason.trim();

    if (!approvalReason) {
      alert('Rejection reason is mandatory.');
      return;
    }

    if (approvalReason.length > 2000) {
      alert('Rejection reason cannot exceed 2000 characters.');
      return;
    }
  }

  const confirmed = window.confirm(
    status === 'APPROVED'
      ? `Approve Solar Mitra ${item.name}?`
      : `Reject Solar Mitra ${item.name}?\n\nReason: ${approvalReason}`,
  );

  if (!confirmed) return;

  try {
    setUpdatingMitraStatusId(item.id);

    await axios.patch(
      `${API_BASE_URL}/solar-mitra/${item.id}/approval-status`,
      {
        approvalStatus: status,
        approvalReason:
          status === 'REJECTED' ? approvalReason : '',
      },
      {
        headers: getAuthHeaders(),
      },
    );

    await loadMitras();
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update Solar Mitra approval status',
      ),
    );
  } finally {
    setUpdatingMitraStatusId(null);
  }
};

const updateMitraVerificationStatus = async (
  item: SolarMitra,
  field: 'interestStatus' | 'printingStatus',
  value: string,
) => {
  if (updatingMitraStatusId !== null) return;

  const isInterest = field === 'interestStatus';

  const confirmed = window.confirm(
    `Update ${item.name}'s ${
      isInterest ? 'calling verification' : 'QR printing'
    } status to ${cleanLabel(value)}?`,
  );

  if (!confirmed) return;

let interestReason = '';

if (
  field === 'interestStatus' &&
  value === 'NOT_INTERESTED'
) {
  const enteredReason = window.prompt(
    'Please enter the reason for Not Interested:',
    item.interestStatus === 'NOT_INTERESTED'
      ? item.interestReason || ''
      : '',
  );

  if (enteredReason === null) return;

  interestReason = enteredReason.trim();

  if (!interestReason) {
    alert(
      'Reason is mandatory when marking a Solar Mitra as Not Interested.',
    );
    return;
  }

  if (interestReason.length > 2000) {
    alert('Reason cannot exceed 2000 characters.');
    return;
  }
}

try {
  setUpdatingMitraStatusId(item.id);

    await axios.patch(
      `${API_BASE_URL}/solar-mitra/${item.id}/${
        isInterest ? 'interest-status' : 'printing-status'
      }`,
      {
  [field]: value,
  ...(field === 'interestStatus' &&
  value === 'NOT_INTERESTED'
    ? { interestReason }
    : {}),
},
      { headers: getAuthHeaders() },
    );

    await loadMitras();
  } catch (error) {
    alert(
      getErrorMessage(
        error,
        'Failed to update Solar Mitra status',
      ),
    );
    } finally {
    setUpdatingMitraStatusId(null);
  }
};


  const loadReferrals = async () => {
    setTotalReferralCount(null);

    if (!canViewReferrals) {
      setReferrals([]);

      const res = await axios.get(
        `${API_BASE_URL}/solar-mitra/referrals/summary`,
        {
          headers: getAuthHeaders(),
        },
      );

      const count = Number(res.data?.totalReferrals);

      setTotalReferralCount(
        Number.isSafeInteger(count) && count >= 0
          ? count
          : null,
      );

      return;
    }

    const res = await axios.get(
      canViewAllReferrals
        ? `${API_BASE_URL}/solar-mitra/referrals/list`
        : `${API_BASE_URL}/solar-mitra/me/referrals`,
      {
        headers: getAuthHeaders(),
      },
    );

    const records = Array.isArray(res.data)
      ? res.data
      : [];

    setReferrals(records);
    setTotalReferralCount(records.length);
  };

  const generateCreatorReconciliation = async () => {
  if (!userRoles.includes('OWNER')) {
    alert('Only Owner can generate historical Creator Payouts');
    return;
  }

  const preview = creatorReconciliationPreview;

  if (
    !preview ||
    !preview.canGenerate ||
    creatorReconciliationGenerating ||
    creatorReconciliationLoading
  ) {
    return;
  }

  const filtersMatch =
    (preview.creationMonth || '') ===
      creatorReconciliationCreationMonth &&
    (preview.posterApprovalMonth || '') ===
      creatorReconciliationApprovalMonth &&
    String(preview.creatorId || '') ===
      creatorReconciliationCreatorId.trim();

  if (!filtersMatch) {
    setCreatorReconciliationPreview(null);

    alert(
      'Reconciliation filters have changed. Please preview again.',
    );
    return;
  }

  const confirmation = window.confirm(
    `Generate ${preview.eligibleCount} historical Creator Payout(s)?\n\n` +
      `Amount per payout: ${money(preview.configuredPayoutAmount)}\n` +
      `Estimated total: ${money(preview.estimatedTotalAmount)}\n\n` +
      `This will create ELIGIBLE payout records. It will not transfer money or mark them paid.\n\n` +
      `Proceed?`,
  );

  if (!confirmation) {
    return;
  }

  setCreatorReconciliationGenerating(true);

  try {
    const response = await axios.post(
  `${API_BASE_URL}/solar-mitra/creator-payouts/reconciliation/generate`,
  {
    creationMonth:
      creatorReconciliationCreationMonth || undefined,

    posterApprovalMonth:
      creatorReconciliationApprovalMonth || undefined,

    creatorId:
      creatorReconciliationCreatorId.trim() || undefined,

    expectedPayoutAmount:
      preview.configuredPayoutAmount,

    expectedEligibleCount:
      preview.eligibleCount,
  },
  {
    headers: getAuthHeaders(),
  },
);

    setCreatorReconciliationPreview(null);

    await loadCreatorPayouts();

    alert(
      `Historical reconciliation completed.\n\n` +
        `Created: ${response.data.createdCount}\n` +
        `Excluded: ${response.data.excludedCount}\n` +
        `Skipped: ${response.data.skippedCount}\n` +
        `Total created amount: ${money(
          response.data.createdTotalAmount,
        )}`,
    );
  } catch (error) {
    console.error(
      'Historical Creator Payout generation failed',
      error,
    );

    setCreatorReconciliationPreview(null);

    alert(
      getErrorMessage(
        error,
        'Failed to generate historical Creator Payouts. Refresh the preview before retrying.',
      ),
    );
  } finally {
    setCreatorReconciliationGenerating(false);
  }
};

  const loadCreatorReconciliationPreview = async () => {
  if (!userRoles.includes('OWNER')) {
    alert(
      'Only Owner can preview historical Creator Payouts',
    );
    return;
  }

  setCreatorReconciliationLoading(true);
  setCreatorReconciliationPreview(null);

  try {
    const params: Record<string, string> = {};

    if (creatorReconciliationCreationMonth) {
      params.creationMonth =
        creatorReconciliationCreationMonth;
    }

    if (creatorReconciliationApprovalMonth) {
      params.posterApprovalMonth =
        creatorReconciliationApprovalMonth;
    }

    if (creatorReconciliationCreatorId.trim()) {
      params.creatorId =
        creatorReconciliationCreatorId.trim();
    }

    const response = await axios.get(
      `${API_BASE_URL}/solar-mitra/creator-payouts/reconciliation/preview`,
      {
        headers: getAuthHeaders(),
        params,
      },
    );

    setCreatorReconciliationPreview(response.data);
  } catch (error) {
    console.error(
      'Creator Payout reconciliation preview failed',
      error,
    );

    alert(
      getErrorMessage(
        error,
        'Failed to preview historical Creator Payouts',
      ),
    );
  } finally {
    setCreatorReconciliationLoading(false);
  }
};

  const loadCreatorPayouts = async () => {
  setCreatorPayoutsLoading(true);

  try {
    const params: Record<string, string> = {};

    if (creatorPayoutCreationMonth) {
      params.creationMonth = creatorPayoutCreationMonth;
    }

    if (creatorPayoutApprovalMonth) {
      params.posterApprovalMonth = creatorPayoutApprovalMonth;
    }

    if (creatorPayoutStatus) {
      params.status = creatorPayoutStatus;
    }

    if (creatorPayoutSearch.trim()) {
      params.search = creatorPayoutSearch.trim();
    }

    if (creatorPayoutCreatorId.trim()) {
      params.creatorId = creatorPayoutCreatorId.trim();
    }

    if (creatorPayoutMitraId.trim()) {
      params.solarMitraId = creatorPayoutMitraId.trim();
    }

    const response = await axios.get<
      SolarMitraCreatorPayout[]
    >(
      `${API_BASE_URL}/solar-mitra/creator-payouts/list`,
      {
        headers: getAuthHeaders(),
        params,
      },
    );

    setCreatorPayouts(
      Array.isArray(response.data)
        ? response.data
        : [],
    );
  } catch (error) {
    console.error(
      'Failed to load Creator Payouts',
      error,
    );

    setCreatorPayouts([]);
  } finally {
    setCreatorPayoutsLoading(false);
  }
};

  const loadPayouts = async () => {
    const res = await axios.get(
      `${API_BASE_URL}/solar-mitra/payouts/list`,
      {
        headers: getAuthHeaders(),
      },
    );

    setPayouts(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  };

  const loadMeetings = async () => {
  const res = await axios.get(
    `${API_BASE_URL}/solar-mitra/meetings/list`,
    {
      headers: getAuthHeaders(),
    },
  );

  setMeetings(
    Array.isArray(res.data)
      ? res.data
      : [],
  );
};

  const loadSettings = async () => {
    const res = await axios.get(
      `${API_BASE_URL}/solar-mitra/settings`,
      {
        headers: getAuthHeaders(),
      },
    );

    setSettings(res.data);

        setSettingsForm({
      defaultPayoutAmount:
        String(
          res.data?.defaultPayoutAmount ??
            '',
        ),
      creatorPayoutAmount:
        String(
          res.data?.creatorPayoutAmount ??
            0,
        ),

      networkPoolAmount:
  String(
    res.data?.networkPoolAmount ?? '',
  ),
      requiredProjectPaymentPercentage:
        String(
          res.data
            ?.requiredProjectPaymentPercentage ??
            '',
        ),
    });
  };

  const loadFranchiseManagers =
    async () => {
      const res = await axios.get(
        `${API_BASE_URL}/users/franchise-managers`,
        {
          headers: getAuthHeaders(),
        },
      );

      setFranchiseManagers(
        Array.isArray(res.data)
          ? res.data
          : [],
      );
    };

  const loadAll = async () => {
    try {
      setLoading(true);

   if (isSolarMitraOnly) {
  await Promise.all([
    loadMitras(),
    loadReferrals(),
    loadPayouts(),
  ]);
} else {
  await Promise.all([
    loadMitras(),
    loadReferrals(),
    loadPayouts(),
    loadMeetings(),
    loadSettings(),
    loadFranchiseManagers(),
  ]);
}
    } catch (error) {
      console.error(
        'Failed to load Solar Mitra module:',
        error,
      );

      alert(
        getErrorMessage(
          error,
          'Failed to load Solar Mitra data',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
  if (!currentUser?.id) {
    return;
  }

  loadAll();

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [currentUser]);

    useEffect(() => {
    if (
  !currentUser?.id ||
  isSolarMitraOnly ||
  activeTab !== 'CREATOR_PAYOUTS'
) {
  return;
}

    loadCreatorPayouts();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    activeTab,
    creatorPayoutCreationMonth,
    creatorPayoutApprovalMonth,
    creatorPayoutStatus,
    creatorPayoutSearch,
    creatorPayoutCreatorId,
    creatorPayoutMitraId,
  ]);

  const posterTrackingMitras = useMemo(() => {
  const search = mitraSearch.trim().toLowerCase();

  return mitras.filter((item) => {
  if (
    mitraExactId &&
    Number(item.id) !== Number(mitraExactId)
  ) {
    return false;
  }

  if (mitraIdFrom && item.id < Number(mitraIdFrom)) {
    return false;
  }

  if (mitraIdTo && item.id > Number(mitraIdTo)) {
    return false;
  }

  if (mitraStatus && item.status !== mitraStatus) {
      return false;
    }

    if (
      mitraInterestStatus &&
      (item.interestStatus || 'PENDING') !== mitraInterestStatus
    ) {
      return false;
    }


    if (
  mitraShopStatus &&
  (item.shopStatus || 'NOT_SET') !== mitraShopStatus
) {
  return false;
}

    if (
      mitraCreatedBy &&
      Number(item.createdBy) !== Number(mitraCreatedBy)
    ) {
      return false;
    }

    if (mitraDateFilterType !== 'ALL') {
      if (!item.createdAt) return false;

      const createdDate = dayjs(item.createdAt);
      if (!createdDate.isValid()) return false;

      if (
        mitraDateFilterType === 'MONTH' &&
        createdDate.format('YYYY-MM') !== mitraSelectedMonth
      ) {
        return false;
      }

      if (mitraDateFilterType === 'CUSTOM') {
        const createdDay = createdDate.format('YYYY-MM-DD');

        if (mitraDateFrom && createdDay < mitraDateFrom) {
          return false;
        }

        if (mitraDateTo && createdDay > mitraDateTo) {
          return false;
        }
      }
    }

    if (!search) return true;

    return [
      item.id,
      item.name,
      item.businessName,
      item.primaryPhone,
      item.secondaryPhone,
      item.city,
      item.area,
      item.franchiseManagerName,
      item.createdByName,
      item.createdByRole,
    ].some((value) =>
      String(value || '').toLowerCase().includes(search),
    );
  });
}, [
    mitras,
  mitraSearch,
  mitraExactId,
  mitraIdFrom,
  mitraIdTo,
  mitraStatus,
  mitraInterestStatus,
  mitraShopStatus,
  mitraCreatedBy,
  mitraDateFilterType,
  mitraSelectedMonth,
  mitraDateFrom,
  mitraDateTo,
]);

const posterSummaryMitras = useMemo(() => {
  return posterTrackingMitras.filter((item) => {
    if (
      mitraStandeePrintingStatus &&
      (item.standeePrintingStatus || 'UNPRINTED') !==
        mitraStandeePrintingStatus
    ) {
      return false;
    }

    if (
      mitraPosterPrintingStatus &&
      (item.posterPrintingStatus || 'UNPRINTED') !==
        mitraPosterPrintingStatus
    ) {
      return false;
    }

    return true;
  });
}, [
  posterTrackingMitras,
  mitraStandeePrintingStatus,
  mitraPosterPrintingStatus,
]);

const posterCreatorPerformance = useMemo(() => {
  const creatorMap = new Map<
    number,
    {
      id: number;
      name: string;
      role: string;
      total: number;
      notAttached: number;
      pending: number;
      attached: number;
      rejected: number;
    }
  >();

  for (const item of posterSummaryMitras) {
    const creatorId = Number(item.createdBy || 0);

    if (!creatorMap.has(creatorId)) {
      creatorMap.set(creatorId, {
        id: creatorId,
        name: item.createdByName || 'Unknown Creator',
        role: item.createdByRole || '',
        total: 0,
        notAttached: 0,
        pending: 0,
        attached: 0,
        rejected: 0,
      });
    }

    const creator = creatorMap.get(creatorId)!;

    creator.total++;

    switch (item.posterVerificationStatus || 'NOT_ATTACHED') {
      case 'ATTACHED':
        creator.attached++;
        break;

      case 'PENDING_VERIFICATION':
        creator.pending++;
        break;

      case 'REJECTED':
        creator.rejected++;
        break;

      default:
        creator.notAttached++;
    }
  }

  return Array.from(creatorMap.values()).sort(
    (a, b) =>
      b.attached - a.attached ||
      b.total - a.total ||
      a.name.localeCompare(b.name),
  );
}, [posterSummaryMitras]);

const callingVerificationCounts = useMemo(() => {
  const counts = {
    total: posterSummaryMitras.length,
    pending: 0,
    interested: 0,
    notInterested: 0,
  };

  for (const item of posterSummaryMitras) {
    switch (item.interestStatus || 'PENDING') {
      case 'INTERESTED':
        counts.interested++;
        break;

      case 'NOT_INTERESTED':
        counts.notInterested++;
        break;

      default:
        counts.pending++;
    }
  }

  return counts;
}, [posterSummaryMitras]);

const approvalVerificationCounts = useMemo(() => {
  const counts = {
    total: 0,
    pending: 0,
    approved: 0,
    rejected: 0,
  };

  for (const item of posterSummaryMitras) {
    if (item.interestStatus !== 'INTERESTED') {
      continue;
    }

    counts.total++;

    switch (item.approvalStatus || 'PENDING') {
      case 'APPROVED':
        counts.approved++;
        break;

      case 'REJECTED':
        counts.rejected++;
        break;

      default:
        counts.pending++;
    }
  }

  return counts;
}, [posterSummaryMitras]);

const isPosterInstallationOverdue = (
  item: (typeof mitras)[number],
) => {
  if (item.posterVerificationStatus === 'ATTACHED') {
    return false;
  }

  if (!item.createdAt) {
    return false;
  }

  const createdAt = dayjs(item.createdAt);

  if (!createdAt.isValid()) {
    return false;
  }

  return dayjs(posterTrackingNow).diff(
  createdAt,
  'hour',
  true,
) >= 168;
};

const posterOverdueCount = posterTrackingMitras.filter(
  isPosterInstallationOverdue,
).length;

const posterVerificationCounts = useMemo(() => {
  const counts = {
    total: posterSummaryMitras.length,
    notAttached: 0,
    pending: 0,
    attached: 0,
    rejected: 0,
  };

  for (const item of posterSummaryMitras) {
    const hasBothPosterPhotos = Boolean(
      item.qrPosterInstallationPhotoUrl?.trim() &&
      item.qrPosterInstallationPhotoUrl2?.trim(),
    );

    const status =
      item.posterVerificationStatus || 'NOT_ATTACHED';

    if (!hasBothPosterPhotos) {
      counts.notAttached++;
      continue;
    }

    switch (status) {
      case 'ATTACHED':
        counts.attached++;
        break;

      case 'PENDING_VERIFICATION':
        counts.pending++;
        break;

      case 'REJECTED':
        counts.rejected++;
        break;

      default:
        counts.notAttached++;
    }
  }

  return counts;
}, [posterSummaryMitras]);

const collectionReport = useMemo(() => {
  const report = {
    total: mitras.length,
    collected: 0,
    notCollected: 0,
    notMarked: 0,
  };

  const collectorMap = new Map<
    string,
    {
      key: string;
      name: string;
      type: 'CRM_USER' | 'MANUAL' | 'NOT_RECORDED';
      userId: number | null;
      count: number;
    }
  >();

  for (const item of mitras) {
    const status =
      item.collectionStatus || 'NOT_MARKED';

    if (status === 'NOT_COLLECTED') {
      report.notCollected++;
      continue;
    }

    if (status !== 'COLLECTED') {
      report.notMarked++;
      continue;
    }

    report.collected++;

    const collectorName =
      item.collectionCollectorName
        ?.trim()
        .replace(/\s+/g, ' ') || '';

    let key = 'NOT_RECORDED';
    let name = 'Collector Not Recorded';

    let type:
      | 'CRM_USER'
      | 'MANUAL'
      | 'NOT_RECORDED' = 'NOT_RECORDED';

    let userId: number | null = null;

    if (
      item.collectionCollectorType === 'CRM_USER' &&
      item.collectionCollectorUserId
    ) {
      userId = item.collectionCollectorUserId;
      key = `CRM_USER:${userId}`;
      name = collectorName || `User #${userId}`;
      type = 'CRM_USER';

    } else if (collectorName) {
      key = `MANUAL:${collectorName.toLowerCase()}`;
      name = collectorName;
      type = 'MANUAL';
    }

    const existing = collectorMap.get(key);

    if (existing) {
      existing.count++;
    } else {
      collectorMap.set(key, {
        key,
        name,
        type,
        userId,
        count: 1,
      });
    }
  }

  const collectors = Array.from(
    collectorMap.values(),
  ).sort(
    (a, b) =>
      b.count - a.count ||
      a.name.localeCompare(b.name),
  );

  return {
    ...report,
    collectors,
  };
}, [mitras]);

const [mitraPage, setMitraPage] =
  useState(1);

const MITRA_PAGE_SIZE = 50;

  const filteredMitras =
    useMemo(() => {
      const search =
        mitraSearch.trim().toLowerCase();

      return mitras.filter((item) => {

        if (
  mitraCollectionStatus &&
  (item.collectionStatus || 'NOT_MARKED') !==
    mitraCollectionStatus
) {
  return false;
}

        if (
  mitraPosterOverdueOnly &&
  !isPosterInstallationOverdue(item)
) {
  return false;
}

  if (
    mitraExactId &&
    Number(item.id) !== Number(mitraExactId)
  ) {
    return false;
  }

  if (mitraIdFrom && item.id < Number(mitraIdFrom)) {
    return false;
  }

  if (mitraIdTo && item.id > Number(mitraIdTo)) {
    return false;
  }

  if (
    mitraStatus &&
    item.status !== mitraStatus
  ) {
          return false;
        }

        if (
  mitraInterestStatus &&
  (item.interestStatus || 'PENDING') !==
    mitraInterestStatus
) {
  return false;
}

if (mitraApprovalStatus) {
  if (item.interestStatus !== 'INTERESTED') {
    return false;
  }

  if (
    (item.approvalStatus || 'PENDING') !==
    mitraApprovalStatus
  ) {
    return false;
  }
}

if (
  mitraStandeePrintingStatus &&
  (item.standeePrintingStatus || 'UNPRINTED') !==
    mitraStandeePrintingStatus
) {
  return false;
}

if (
  mitraPosterPrintingStatus &&
  (item.posterPrintingStatus || 'UNPRINTED') !==
    mitraPosterPrintingStatus
) {
  return false;
}

if (
  mitraShopStatus &&
  (item.shopStatus || 'NOT_SET') !==
    mitraShopStatus
) {
  return false;
}

if (mitraPosterVerificationStatus) {
  const hasBothPosterPhotos = Boolean(
    item.qrPosterInstallationPhotoUrl?.trim() &&
    item.qrPosterInstallationPhotoUrl2?.trim(),
  );

  const actualPosterStatus = hasBothPosterPhotos
    ? (item.posterVerificationStatus || 'NOT_ATTACHED')
    : 'NOT_ATTACHED';

  if (actualPosterStatus !== mitraPosterVerificationStatus) {
    return false;
  }
}

if (mitraDateFilterType !== 'ALL') {
  if (!item.createdAt) {
    return false;
  }

  const createdDate = dayjs(item.createdAt);

  if (!createdDate.isValid()) {
    return false;
  }

  if (mitraDateFilterType === 'MONTH') {
    if (
      createdDate.format('YYYY-MM') !==
      mitraSelectedMonth
    ) {
      return false;
    }
  }

  if (mitraDateFilterType === 'CUSTOM') {
    const createdDay =
      createdDate.format('YYYY-MM-DD');

    if (
      mitraDateFrom &&
      createdDay < mitraDateFrom
    ) {
      return false;
    }

    if (
      mitraDateTo &&
      createdDay > mitraDateTo
    ) {
      return false;
    }
  }
}

        if (
  mitraCreatedBy &&
  Number(item.createdBy) !==
    Number(mitraCreatedBy)
) {
  return false;
}

        if (!search) return true;

        return [
  item.id,
  item.name,
  item.businessName,
  item.primaryPhone,
  item.secondaryPhone,
  item.city,
  item.area,
  item.franchiseManagerName,
  item.createdByName,
  item.createdByRole,
].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      });
    }, [
    mitras,
  mitraSearch,
  mitraExactId,
  mitraIdFrom,
  mitraIdTo,
  mitraStatus,
  mitraInterestStatus,
  mitraApprovalStatus,
  mitraStandeePrintingStatus,
mitraPosterPrintingStatus,
mitraCollectionStatus,
  mitraShopStatus,
  mitraPosterVerificationStatus,
  mitraPosterOverdueOnly,
  posterTrackingNow,
  mitraCreatedBy,
  mitraDateFilterType,
  mitraSelectedMonth,
  mitraDateFrom,
  mitraDateTo,
]);

const mitraTotalPages = Math.max(
  1,
  Math.ceil(
    filteredMitras.length / MITRA_PAGE_SIZE,
  ),
);

const currentMitraPage = Math.min(
  mitraPage,
  mitraTotalPages,
);

const paginatedMitras = useMemo(() => {
  const startIndex =
    (currentMitraPage - 1) * MITRA_PAGE_SIZE;

  return filteredMitras.slice(
    startIndex,
    startIndex + MITRA_PAGE_SIZE,
  );
}, [
  filteredMitras,
  currentMitraPage,
  MITRA_PAGE_SIZE,
]);

useEffect(() => {
  setMitraPage(1);
}, [
  mitraSearch,
  mitraExactId,
  mitraIdFrom,
  mitraIdTo,
  mitraStatus,
  mitraInterestStatus,
  mitraApprovalStatus,
  mitraStandeePrintingStatus,
  mitraPosterPrintingStatus,
  mitraCollectionStatus,
  mitraShopStatus,
  mitraPosterVerificationStatus,
  mitraPosterOverdueOnly,
  mitraCreatedBy,
  mitraDateFilterType,
  mitraSelectedMonth,
  mitraDateFrom,
  mitraDateTo,
]);

useEffect(() => {
  setMitraPage((previousPage) =>
    Math.min(previousPage, mitraTotalPages),
  );
}, [mitraTotalPages]);

    const mitraCreators =
  useMemo(() => {
    const creatorMap =
      new Map<
        number,
        {
          id: number;
          name: string;
          role: string;
        }
      >();

    mitras.forEach((item) => {
      if (!item.createdBy) {
        return;
      }

      const creatorId =
        Number(item.createdBy);

      if (
        !creatorMap.has(creatorId)
      ) {
        creatorMap.set(
          creatorId,
          {
            id: creatorId,
            name:
              item.createdByName ||
              `User #${creatorId}`,
            role:
              item.createdByRole ||
              '',
          },
        );
      }
    });

    return Array.from(
      creatorMap.values(),
    ).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [mitras]);

    const filteredMeetings =
  useMemo(() => {
    const search =
      meetingSearch
        .trim()
        .toLowerCase();

    return meetings.filter(
      (item) => {
        if (
          meetingStatusFilter &&
          item.status !==
            meetingStatusFilter
        ) {
          return false;
        }

        if (!search) {
          return true;
        }

        return [
          item.name,
          item.primaryPhone,
          item.businessName,
          item.area,
          item.city,
          item.solarMitraName,
          item.franchiseManagerName,
        ].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      },
    );
  }, [
    meetings,
    meetingSearch,
    meetingStatusFilter,
  ]);

  const filteredReferrals =
    useMemo(() => {
      const search =
        referralSearch
          .trim()
          .toLowerCase();

      return referrals.filter(
        (item) => {
          if (
            referralStatus &&
            item.status !==
              referralStatus
          ) {
            return false;
          }

          if (
            referralMitraId &&
            Number(item.solarMitraId) !==
              Number(referralMitraId)
          ) {
            return false;
          }

          if (referralDateFilterType !== 'ALL') {
  if (!item.createdAt) {
    return false;
  }

  const createdDate = dayjs(item.createdAt);

  if (!createdDate.isValid()) {
    return false;
  }

  if (referralDateFilterType === 'MONTH') {
    if (
      createdDate.format('YYYY-MM') !==
      referralSelectedMonth
    ) {
      return false;
    }
  }

  if (referralDateFilterType === 'CUSTOM') {
    const createdDay =
      createdDate.format('YYYY-MM-DD');

    if (
      referralDateFrom &&
      createdDay < referralDateFrom
    ) {
      return false;
    }

    if (
      referralDateTo &&
      createdDay > referralDateTo
    ) {
      return false;
    }
  }
}

          if (!search) return true;

          return [
            ...(item.customerDetailsRestricted
              ? []
              : [
                  item.customerName,
                  item.customerPhone,
                  item.customerCity,
                ]),
            item.solarMitraName,
            item.solarMitraBusinessName,
            item.solarMitraPhone,
            item.solarMitraCity,
          ].some((value) =>
            String(value || '')
              .toLowerCase()
              .includes(search),
          );
        },
      );
    }, [
  referrals,
  referralSearch,
  referralStatus,
  referralMitraId,
  referralDateFilterType,
  referralSelectedMonth,
  referralDateFrom,
  referralDateTo,
]);

const referralPerformance = useMemo(() => {
  const mitraById = new Map(
    mitras.map((mitra) => [
      Number(mitra.id),
      mitra,
    ]),
  );

  const creatorCounts = new Map<
    string,
    {
      creatorName: string;
      mitraIds: Set<number>;
      referralCount: number;
    }
  >();

  const mitraCounts = new Map<
    number,
    {
      mitraName: string;
      creatorName: string;
      referralCount: number;
    }
  >();

  for (const referral of filteredReferrals) {
    const mitraId = Number(referral.solarMitraId);
    const mitra = mitraById.get(mitraId);

    const creatorName =
      mitra?.createdByName?.trim() ||
      'Unknown Creator';

    const creatorKey =
      mitra?.createdBy != null
        ? String(mitra.createdBy)
        : `unknown-${mitraId}`;

    if (!creatorCounts.has(creatorKey)) {
      creatorCounts.set(creatorKey, {
        creatorName,
        mitraIds: new Set<number>(),
        referralCount: 0,
      });
    }

    const creator = creatorCounts.get(creatorKey)!;
    creator.mitraIds.add(mitraId);
    creator.referralCount += 1;

    if (!mitraCounts.has(mitraId)) {
      mitraCounts.set(mitraId, {
        mitraName:
          mitra?.name ||
          referral.solarMitraName ||
          `Solar Mitra #${mitraId}`,
        creatorName,
        referralCount: 0,
      });
    }

    mitraCounts.get(mitraId)!.referralCount += 1;
  }

  return {
    creators: Array.from(creatorCounts.values())
      .map((item) => ({
        creatorName: item.creatorName,
        mitraCount: item.mitraIds.size,
        referralCount: item.referralCount,
      }))
      .sort(
        (a, b) =>
          b.referralCount - a.referralCount,
      ),

    mitras: Array.from(mitraCounts.values())
      .sort(
        (a, b) =>
          b.referralCount - a.referralCount,
      ),
  };
}, [mitras, filteredReferrals]);

const zeroReferralMitras = useMemo(() => {
  const mitrasWithReferrals = new Set(
    referrals.map((referral) =>
      Number(referral.solarMitraId),
    ),
  );

  return mitras
    .filter(
      (mitra) =>
        !mitrasWithReferrals.has(
          Number(mitra.id),
        ),
    )
    .sort((a, b) =>
      (a.createdByName || '').localeCompare(
        b.createdByName || '',
      ) ||
      (a.name || '').localeCompare(
        b.name || '',
      ),
    );
}, [mitras, referrals]);

const [refreshingZeroReferrals, setRefreshingZeroReferrals] =
  useState(false);

const refreshZeroReferralReport = async () => {
  if (refreshingZeroReferrals) return;

  setRefreshingZeroReferrals(true);

  try {
    await Promise.all([
      loadMitras(),
      loadReferrals(),
    ]);
  } catch (error) {
    console.error(
      'Unable to refresh zero referral report',
      error,
    );

    alert(
      'Unable to refresh the report. Please try again.',
    );
  } finally {
    setRefreshingZeroReferrals(false);
  }
};

const exportZeroReferralMitrasCsv = () => {
  if (
    refreshingZeroReferrals ||
    zeroReferralMitras.length === 0
  ) {
    return;
  }

  const escapeCsv = (value: unknown) => {
    let text = String(value ?? '');

    if (/^\s*[=+\-@]/.test(text)) {
      text = "'" + text;
    }

    return `"${text.replace(/"/g, '""')}"`;
  };

  const headers = [
    'Solar Mitra ID',
    'Solar Mitra Name',
    'Shop Name',
    'Contact Number',
    'City',
    'Area',
    'Created By',
    'Referral Count',
  ];

  const rows = zeroReferralMitras.map(
    (mitra) => [
      mitra.id,
      mitra.name,
      mitra.businessName,
      mitra.primaryPhone,
      mitra.city,
      mitra.area,
      mitra.createdByName || 'Unknown Creator',
      0,
    ],
  );

  const csv = [
    headers,
    ...rows,
  ]
    .map((row) =>
      row.map(escapeCsv).join(','),
    )
    .join('\r\n');

  const blob = new Blob(
    ['\uFEFF', csv],
    {
      type: 'text/csv;charset=utf-8;',
    },
  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');

  link.href = url;

  link.download =
    `Solar_Mitras_Zero_Referrals_${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;

  document.body.appendChild(link);

  link.click();

  link.remove();

  window.setTimeout(
    () => URL.revokeObjectURL(url),
    1000,
  );
};

  const filteredPayouts =
    useMemo(() => {
      const search =
        payoutSearch.trim().toLowerCase();

      return payouts.filter((item) => {
        if (
          payoutStatus &&
          item.status !== payoutStatus
        ) {
          return false;
        }

        if (!search) return true;

        return [
          item.solarMitraName,
          item.solarMitraBusinessName,
          ...(item.customerDetailsRestricted
            ? []
            : [
                item.customerName,
                item.customerPhone,
                item.projectId,
              ]),
          item.id,
        ].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      });
    }, [
      payouts,
      payoutSearch,
      payoutStatus,
    ]);

  const activeMitras =
    mitras.filter(
      (item) =>
        item.status === 'ACTIVE',
    ).length;

  const waitingPayouts =
    payouts.filter(
      (item) =>
        item.status === 'WAITING',
    );

  const eligiblePayouts =
    payouts.filter(
      (item) =>
        item.status === 'ELIGIBLE',
    );

  const paidPayouts =
    payouts.filter(
      (item) =>
        item.status === 'PAID',
    );

  const eligibleAmount =
    eligiblePayouts.reduce(
      (sum, item) =>
        sum +
        Number(
          item.payoutAmount || 0,
        ),
      0,
    );

  const paidAmount =
    paidPayouts.reduce(
      (sum, item) =>
        sum +
        Number(
          item.payoutAmount || 0,
        ),
      0,
    );

  const openCreateMitra = () => {
    setEditingMitra(null);
    setMitraForm({
      ...emptyMitraForm,
    });
    setManagerSearch('');
    setShowManagerOptions(false);
    setShowGpsShopCamera(false);
    setShowMitraModal(true);
  };

  const openEditMitra = (
    item: SolarMitra,
  ) => {
    setEditingMitra(item);

setMitraForm({
  name: item.name || '',
  businessName:
    item.businessName || '',
  shopStatus:
    item.shopStatus || 'NOT_SET',
  primaryPhone:
    item.primaryPhone || '',
      secondaryPhone:
        item.secondaryPhone || '',
      email: item.email || '',
      address: item.address || '',
      area: item.area || '',
      city: item.city || '',
      state: item.state || '',
      gpsLatitude:
        item.gpsLatitude ?? '',
      gpsLongitude:
        item.gpsLongitude ?? '',
      gpsAddress:
        item.gpsAddress || '',
      shopPhotoUrl:
        item.shopPhotoUrl || '',
        qrPosterInstallationPhotoUrl:
  item.qrPosterInstallationPhotoUrl || '',
  qrPosterInstallationPhotoUrl2:
  item.qrPosterInstallationPhotoUrl2 || '',
      portalPassword:
        item.portalPassword || '',
      payoutAmountOverride:
        item.payoutAmountOverride ??
        '',
      requiredPaymentPercentageOverride:
        item
          .requiredPaymentPercentageOverride ??
        '',
      franchiseManagerId:
        item.franchiseManagerId
          ? String(
              item.franchiseManagerId,
            )
          : '',
      franchiseManagerName:
        item.franchiseManagerName ||
        '',
      status:
        item.status || 'ACTIVE',
    });

    setManagerSearch(
      item.franchiseManagerName ||
        '',
    );

    setShowManagerOptions(false);
    setShowGpsShopCamera(false);
    setShowMitraModal(true);
  };

  const selectManager = (
    manager: FranchiseManager,
  ) => {
    setMitraForm((prev: any) => ({
      ...prev,
      franchiseManagerId:
        String(manager.id),
      franchiseManagerName:
        manager.name || '',
    }));

    setManagerSearch(
      manager.name ||
        manager.email ||
        '',
    );

    setShowManagerOptions(false);
  };

  const clearManager = () => {
    setMitraForm((prev: any) => ({
      ...prev,
      franchiseManagerId: '',
      franchiseManagerName: '',
    }));

    setManagerSearch('');
    setShowManagerOptions(false);
  };

  const filteredManagers =
    franchiseManagers.filter(
      (manager) => {
        const search =
          managerSearch
            .trim()
            .toLowerCase();

        if (!search) return true;

        return [
          manager.name,
          manager.email,
        ].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      },
    );

    const compressMeetingImage = (
  file: File,
): Promise<File> => {
  return new Promise((resolve) => {
    if (
      !file.type.startsWith(
        'image/',
      )
    ) {
      resolve(file);
      return;
    }

    const reader =
      new FileReader();

    reader.onload = (event) => {
      const img = new Image();

      img.onload = () => {
        const canvas =
          document.createElement(
            'canvas',
          );

        const maxWidth = 1280;
        const maxHeight = 1280;

        let {
          width,
          height,
        } = img;

        if (width > height) {
          if (width > maxWidth) {
            height = Math.round(
              (height * maxWidth) /
                width,
            );

            width = maxWidth;
          }
        } else if (
          height > maxHeight
        ) {
          width = Math.round(
            (width * maxHeight) /
              height,
          );

          height = maxHeight;
        }

        canvas.width = width;
        canvas.height = height;

        const ctx =
          canvas.getContext('2d');

        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(
          img,
          0,
          0,
          width,
          height,
        );

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }

            resolve(
              new File(
                [blob],
                file.name.replace(
                  /\.[^/.]+$/,
                  '.jpg',
                ),
                {
                  type: 'image/jpeg',
                  lastModified:
                    Date.now(),
                },
              ),
            );
          },
          'image/jpeg',
          0.72,
        );
      };

      img.src = String(
        event.target?.result ||
          '',
      );
    };

    reader.readAsDataURL(file);
  });
};

const handleMeetingPhotoSelect =
  async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const selected =
      Array.from(
        event.target.files || [],
      );

    if (!selected.length) {
      return;
    }

    const remaining =
      2 -
      meetingPhotoFiles.length;

    if (remaining <= 0) {
      alert(
        'Maximum 2 meeting photos are allowed',
      );

      event.target.value = '';
      return;
    }

    const files =
      selected.slice(
        0,
        remaining,
      );

    const compressed: File[] =
      [];

    for (const file of files) {
      compressed.push(
        await compressMeetingImage(
          file,
        ),
      );
    }

    const previews =
      compressed.map((file) =>
        URL.createObjectURL(file),
      );

    setMeetingPhotoFiles(
      (prev) =>
        [
          ...prev,
          ...compressed,
        ].slice(0, 2),
    );

    setMeetingPhotoPreviews(
      (prev) =>
        [
          ...prev,
          ...previews,
        ].slice(0, 2),
    );

    event.target.value = '';
  };

  const removeMeetingPhoto = (
  index: number,
) => {
  setMeetingPhotoFiles(
    (prev) =>
      prev.filter(
        (_, i) => i !== index,
      ),
  );

  setMeetingPhotoPreviews(
    (prev) => {
      const removed =
        prev[index];

      if (
        removed?.startsWith(
          'blob:',
        )
      ) {
        URL.revokeObjectURL(
          removed,
        );
      }

      return prev.filter(
        (_, i) => i !== index,
      );
    },
  );
};

  const handleMeetingAudioSelect = (
  event: React.ChangeEvent<HTMLInputElement>,
) => {
  const file =
    event.target.files?.[0] ||
    null;

  if (!file) return;

  if (
    !file.type.startsWith(
      'audio/',
    )
  ) {
    alert(
      'Please select an audio file',
    );

    event.target.value = '';
    return;
  }

  if (
    meetingAudioPreview.startsWith(
      'blob:',
    )
  ) {
    URL.revokeObjectURL(
      meetingAudioPreview,
    );
  }

  setMeetingAudioFile(file);

  setMeetingAudioPreview(
    URL.createObjectURL(file),
  );

  event.target.value = '';
};

const removeMeetingAudio = () => {
  if (
    meetingAudioPreview.startsWith(
      'blob:',
    )
  ) {
    URL.revokeObjectURL(
      meetingAudioPreview,
    );
  }

  setMeetingAudioFile(null);
  setMeetingAudioPreview('');
};


const captureMeetingLocation =
  () => {
    if (
      !navigator.geolocation
    ) {
      alert(
        'Location is not supported on this device',
      );

      return;
    }

    setCapturingMeetingGps(
      true,
    );

    navigator.geolocation
      .getCurrentPosition(
        (position) => {
          const latitude =
            position.coords
              .latitude;

          const longitude =
            position.coords
              .longitude;

          setMeetingForm(
            (prev) => ({
              ...prev,

              gpsLatitude:
                String(latitude),

              gpsLongitude:
                String(longitude),

              gpsAddress:
                prev.gpsAddress ||
                `${latitude.toFixed(
                  6,
                )}, ${longitude.toFixed(
                  6,
                )}`,
            }),
          );

          setCapturingMeetingGps(
            false,
          );
        },

        (error) => {
          console.error(
            'Meeting GPS capture failed:',
            error,
          );

          setCapturingMeetingGps(
            false,
          );

          alert(
            'Unable to capture location. Please allow location permission and try again.',
          );
        },

        {
          enableHighAccuracy:
            true,
          timeout: 15000,
          maximumAge: 0,
        },
      );
  };

  const mergeMeetingDateTime = (
  date: Dayjs | null,
  time: Dayjs | null,
) => {
  if (!date || !time) {
    return null;
  }

  return date
    .hour(time.hour())
    .minute(time.minute())
    .second(0)
    .millisecond(0)
    .format(
      'YYYY-MM-DDTHH:mm',
    );
};

const uploadPosterInstallationPhoto = async (
  file: File,
  photoSlot: 1 | 2 = 1,
) => {
  if (!editingMitra?.id) {
    alert('Please save the Solar Mitra first.');
    return;
  }

  if (
    ![
      'image/jpeg',
      'image/png',
      'image/webp',
    ].includes(file.type)
  ) {
    alert(
      'Only JPG, PNG and WEBP images are allowed.',
    );
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    alert('Image must be less than 10 MB.');
    return;
  }

  try {
    setUploadingPosterPhoto(true);

    const formData = new FormData();
    formData.append('file', file);

    const response = await axios.post(
      `${API_BASE_URL}/solar-mitra/${editingMitra.id}/poster-installation/upload?photoSlot=${photoSlot}`,
      formData,
      {
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    const fileUrl = response.data?.fileUrl;

    if (!fileUrl) {
      throw new Error(
        'Upload URL was not returned.',
      );
    }

    setMitraForm((prev: any) => ({
  ...prev,
  [photoSlot === 1
    ? 'qrPosterInstallationPhotoUrl'
    : 'qrPosterInstallationPhotoUrl2']: fileUrl,
}));

    setEditingMitra((prev: any) =>
  prev
    ? {
        ...prev,
        [photoSlot === 1
          ? 'qrPosterInstallationPhotoUrl'
          : 'qrPosterInstallationPhotoUrl2']: fileUrl,
      }
    : prev,
);

    alert(
      'Poster installation photo uploaded successfully.',
    );
  } catch (error: any) {
    console.error(
      'Poster installation photo upload failed:',
      error,
    );

    alert(
      error?.response?.data?.message ||
        error?.message ||
        'Failed to upload poster installation photo.',
    );
  } finally {
    setUploadingPosterPhoto(false);
  }
};

const uploadShopPhoto = async (
  file: File,
  location: ShopPhotoLocation,
): Promise<void> => {
  if (!file || file.type !== 'image/jpeg') {
    throw new Error(
      'A valid GPS shop photo is required.',
    );
  }

  if (
    !location ||
    !Number.isFinite(location.latitude) ||
    !Number.isFinite(location.longitude) ||
    Math.abs(location.latitude) > 90 ||
    Math.abs(location.longitude) > 180 ||
    !location.address?.trim()
  ) {
    throw new Error(
      'Valid GPS coordinates and address are required.',
    );
  }

  try {
    setUploadingShopPhoto(true);

    const formData = new FormData();

    formData.append('file', file);

    const response = await axios.post(
      `${API_BASE_URL}/solar-mitra/shop-photo/upload`,
      formData,
      {
        headers: {
          ...getAuthHeaders(),
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    const fileUrl = response.data?.fileUrl;

    if (!fileUrl) {
      throw new Error(
        'Upload URL was not returned.',
      );
    }

    setMitraForm((prev: any) => ({
      ...prev,

      shopPhotoUrl: fileUrl,

      gpsLatitude: String(
        location.latitude,
      ),

      gpsLongitude: String(
        location.longitude,
      ),

      gpsAddress: location.address,
    }));
  } catch (error: any) {
    console.error(
      'GPS shop photo upload failed:',
      error,
    );

    throw error;
  } finally {
    setUploadingShopPhoto(false);
  }
};

const openNewMeetingModal =
  () => {
    setEditingMeeting(null);

    setMeetingForm({
      ...emptyMeetingForm,
    });

    setMeetingDate(dayjs());
    setMeetingTime(dayjs());

    setFollowUpDate(null);
    setFollowUpTime(null);

    setMeetingPhotoFiles([]);
    setMeetingPhotoPreviews([]);

    removeMeetingAudio();

    setMeetingDocumentFile(
      null,
    );

    setMeetingDocumentName('');

    setShowMeetingModal(true);
  };

  const uploadMeetingPhotos =
  async () => {
    if (
      !meetingPhotoFiles.length
    ) {
      return [];
    }

    const formData =
      new FormData();

    meetingPhotoFiles.forEach(
      (file) => {
        formData.append(
          'files',
          file,
        );
      },
    );

    const response =
      await axios.post(
        `${API_BASE_URL}/solar-mitra/meetings/photos/upload`,
        formData,
        {
          headers: {
            ...getAuthHeaders(),

            'Content-Type':
              'multipart/form-data',
          },
        },
      );

    const uploaded =
      Array.isArray(
        response.data,
      )
        ? response.data
        : [];

    return uploaded
      .map(
        (item: any) =>
          item?.fileUrl,
      )
      .filter(Boolean);
  };

  const uploadMeetingAudio =
  async () => {
    if (!meetingAudioFile) {
      return '';
    }

    const formData =
      new FormData();

    formData.append(
      'file',
      meetingAudioFile,
    );

    const response =
      await axios.post(
        `${API_BASE_URL}/solar-mitra/meetings/audio/upload`,
        formData,
        {
          headers: {
            ...getAuthHeaders(),

            'Content-Type':
              'multipart/form-data',
          },
        },
      );

    return (
      response.data?.fileUrl ||
      ''
    );
  };

  const uploadMeetingDocument =
  async (
    meetingId: number,
  ) => {
    if (
      !meetingDocumentFile
    ) {
      return;
    }

    const formData =
      new FormData();

    formData.append(
      'file',
      meetingDocumentFile,
    );

    formData.append(
      'documentName',
      meetingDocumentName.trim() ||
        meetingDocumentFile.name,
    );

    await axios.post(
      `${API_BASE_URL}/solar-mitra/meetings/${meetingId}/documents/upload`,
      formData,
      {
        headers: {
          ...getAuthHeaders(),

          'Content-Type':
            'multipart/form-data',
        },
      },
    );
  };

  const saveMeeting = async (
  event: FormEvent,
) => {
  event.preventDefault();

  if (
    !meetingForm.name.trim()
  ) {
    alert(
      'Person name is required',
    );
    return;
  }

  if (
    !meetingForm.primaryPhone.trim()
  ) {
    alert(
      'Primary phone is required',
    );
    return;
  }

  const meetingDateTime =
    mergeMeetingDateTime(
      meetingDate,
      meetingTime,
    );

  if (!meetingDateTime) {
    alert(
      'Meeting date and time are required',
    );
    return;
  }

  if (
    (followUpDate &&
      !followUpTime) ||
    (!followUpDate &&
      followUpTime)
  ) {
    alert(
      'Please select both follow-up date and time',
    );
    return;
  }

  try {
    setSaving(true);
    setUploadingMeetingFiles(
      true,
    );

    let photoUrls =
      editingMeeting?.photoUrls ||
      [];

    if (
  meetingPhotoFiles.length
) {
  const uploadedPhotoUrls =
    await uploadMeetingPhotos();

  const existingPhotoUrls =
    meetingPhotoPreviews.filter(
      (url) =>
        !url.startsWith('blob:'),
    );

  photoUrls = [
    ...existingPhotoUrls,
    ...uploadedPhotoUrls,
  ].slice(0, 2);
}

    let audioUrl =
      editingMeeting?.audioUrl ||
      '';

    if (meetingAudioFile) {
      audioUrl =
        await uploadMeetingAudio();
    }

    const nextFollowUpAt =
      followUpDate &&
      followUpTime
        ? mergeMeetingDateTime(
            followUpDate,
            followUpTime,
          )
        : null;

        if (
  !meetingAudioFile &&
  !meetingAudioPreview
) {
  audioUrl = '';
}

    const payload = {

        solarMitraId:
  meetingForm.solarMitraId
    ? Number(
        meetingForm.solarMitraId,
      )
    : null,
      name:
        meetingForm.name.trim(),

      primaryPhone:
        meetingForm
          .primaryPhone
          .trim(),

      businessName:
        meetingForm
          .businessName
          .trim(),

      area:
        meetingForm.area.trim(),

      city:
        meetingForm.city.trim(),

      address:
        meetingForm
          .address
          .trim(),

      gpsLatitude:
        meetingForm.gpsLatitude
          ? Number(
              meetingForm
                .gpsLatitude,
            )
          : null,

      gpsLongitude:
        meetingForm.gpsLongitude
          ? Number(
              meetingForm
                .gpsLongitude,
            )
          : null,

      gpsAddress:
        meetingForm
          .gpsAddress
          .trim(),

      photoUrls,

      audioUrl:
        audioUrl || null,

      status:
        meetingForm.status,

      meetingDateTime,

      notes:
        meetingForm.notes.trim(),

      nextFollowUpAt,
    };

    let saved:
      | SolarMitraMeeting
      | null = null;

    if (editingMeeting) {
      const response =
        await axios.patch(
          `${API_BASE_URL}/solar-mitra/meetings/${editingMeeting.id}`,
          payload,
          {
            headers:
              getAuthHeaders(),
          },
        );

      saved = response.data;
    } else {
      const response =
        await axios.post(
          `${API_BASE_URL}/solar-mitra/meetings`,
          payload,
          {
            headers:
              getAuthHeaders(),
          },
        );

      saved = response.data;
    }

    if (
      saved?.id &&
      meetingDocumentFile
    ) {
      await uploadMeetingDocument(
        saved.id,
      );
    }

    alert(
      editingMeeting
        ? 'Meeting updated successfully'
        : 'Meeting created successfully',
    );

    setShowMeetingModal(false);

    await loadMeetings();
  } catch (error) {
    console.error(error);

    alert(
      getErrorMessage(
        error,
        'Failed to save Solar Mitra meeting',
      ),
    );
  } finally {
    setSaving(false);

    setUploadingMeetingFiles(
      false,
    );
  }
};

  const saveMitra = async (
    event: FormEvent,
  ) => {
    event.preventDefault();

    if (
  (!editingMitra ||
    canPerformMitraAction('EDIT_DETAILS')) &&
  (
    !mitraForm.name.trim() ||
    !mitraForm.businessName.trim() ||
    !mitraForm.primaryPhone.trim()
  )
) {
  alert(
    'Name, Business / Shop Name, and primary phone are required',
  );
  return;
}

if (
  uploadingShopPhoto ||
  showGpsShopCamera
) {
  alert(
    'Please complete or close the GPS shop camera before saving.',
  );

  return;
}

if (
  !editingMitra &&
  !['WITH_SHOP', 'WITHOUT_SHOP'].includes(
    mitraForm.shopStatus,
  )
) {
  alert(
    'Please select Shop Status: With Shop or Without Shop',
  );
  return;
}

    const payload = {
      ...mitraForm,

      businessName:
  mitraForm.businessName
    .trim()
    .toUpperCase(),

      payoutAmountOverride:
        mitraForm.payoutAmountOverride ===
        ''
          ? null
          : Number(
              mitraForm.payoutAmountOverride,
            ),

      requiredPaymentPercentageOverride:
        mitraForm
          .requiredPaymentPercentageOverride ===
        ''
          ? null
          : Number(
              mitraForm
                .requiredPaymentPercentageOverride,
            ),

      franchiseManagerId:
        mitraForm.franchiseManagerId
          ? Number(
              mitraForm.franchiseManagerId,
            )
          : null,

      gpsLatitude:
        mitraForm.gpsLatitude === ''
          ? null
          : Number(
              mitraForm.gpsLatitude,
            ),

      gpsLongitude:
        mitraForm.gpsLongitude === ''
          ? null
          : Number(
              mitraForm.gpsLongitude,
            ),
    };

        if (
      userRoles.includes('SOLAR_MITRA_ASSISTANT') &&
      !isOwner &&
      !isFranchiseHead
    ) {
      delete (payload as Partial<typeof payload>).payoutAmountOverride;
      delete (payload as Partial<typeof payload>).requiredPaymentPercentageOverride;
      delete (payload as Partial<typeof payload>).franchiseManagerId;
    }


    if (editingMitra && !isOwner) {
      const actionFields: Record<string, string[]> = {
        EDIT_DETAILS: [
          'name',
          'businessName',
          'primaryPhone',
          'secondaryPhone',
          'address',
          'area',
          'city',
          'state',
          'shopPhotoUrl',
          'gpsLatitude',
          'gpsLongitude',
          'gpsAddress',
        ],
        UPDATE_STATUS: ['status'],
        UPDATE_SHOP_STATUS: ['shopStatus'],
        UPDATE_LOGIN: [
          'email',
          'password',
          'portalPassword',
        ],
        ASSIGN_MANAGER: [
          'franchiseManagerId',
          'franchiseManagerName',
        ],
        UPDATE_PAYOUT_OVERRIDE: [
          'payoutAmountOverride',
          'requiredPaymentPercentageOverride',
        ],
        UPLOAD_POSTER_PHOTO: [
          'qrPosterInstallationPhotoUrl',
          'qrPosterInstallationPhotoUrl2',
        ],
      };

      const editablePayload =
        payload as Record<string, unknown>;

      for (const [action, fields] of Object.entries(actionFields)) {
        if (!canPerformMitraAction(action)) {
          for (const field of fields) {
            delete editablePayload[field];
          }
        }
      }
    }

    try {
      setSaving(true);

      if (editingMitra) {
  await axios.patch(
    `${API_BASE_URL}/solar-mitra/${editingMitra.id}`,
    payload,
    {
      headers: getAuthHeaders(),
    },
  );

  alert('Solar Mitra updated successfully');
} else {
  const response = await axios.post(
    `${API_BASE_URL}/solar-mitra`,
    payload,
    {
      headers: getAuthHeaders(),
    },
  );

  const generatedEmail = response.data?.email;

  alert(
    generatedEmail
      ? `Solar Mitra created successfully\n\nCRM Email: ${generatedEmail}\nDefault Password: Primary 10-digit mobile number`
      : 'Solar Mitra created successfully',
  );
}

      setShowMitraModal(false);

      await loadMitras();
    } catch (error) {
      console.error(error);

      alert(
        getErrorMessage(
          error,
          'Failed to save Solar Mitra',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const openReferralModal = () => {
    setReferralForm({
      ...emptyReferralForm,
    });

    setReferralMitraSearch('');
    setShowReferralMitraOptions(
      false,
    );
    setShowReferralModal(true);
  };

  const activeMitraOptions =
    mitras.filter(
      (item) =>
        item.status === 'ACTIVE',
    );

  const filteredReferralMitraOptions =
    activeMitraOptions.filter(
      (item) => {
        const search =
          referralMitraSearch
            .trim()
            .toLowerCase();

        if (!search) return true;

        return [
          item.name,
          item.businessName,
          item.primaryPhone,
          item.city,
          item.area,
        ].some((value) =>
          String(value || '')
            .toLowerCase()
            .includes(search),
        );
      },
    );

  const selectReferralMitra = (
    item: SolarMitra,
  ) => {
    setReferralForm(
      (prev: any) => ({
        ...prev,
        solarMitraId:
          String(item.id),
      }),
    );

    setReferralMitraSearch(
      item.businessName
        ? `${item.name} — ${item.businessName}`
        : item.name,
    );

    setShowReferralMitraOptions(
      false,
    );
  };

  const saveReferral = async (
    event: FormEvent,
  ) => {
    event.preventDefault();

   if (
  !isSolarMitraOnly &&
  !referralForm.solarMitraId
) {
  alert(
    'Please select a Solar Mitra',
  );
  return;
}

    if (
      !referralForm.customerName.trim() ||
      !referralForm.customerPhone.trim()
    ) {
      alert(
        'Customer name and phone are required',
      );
      return;
    }

    try {
      setSaving(true);

      await axios.post(
  isSolarMitraOnly
    ? `${API_BASE_URL}/solar-mitra/me/referrals`
    : `${API_BASE_URL}/solar-mitra/${referralForm.solarMitraId}/referrals`,
        {
          customerName:
            referralForm.customerName,
          customerPhone:
            referralForm.customerPhone,
          alternatePhone:
            referralForm.alternatePhone,
          customerAddress:
            referralForm.customerAddress,
          customerArea:
            referralForm.customerArea,
          customerCity:
            referralForm.customerCity,
          remarks:
            referralForm.remarks,
        },
        {
          headers:
            getAuthHeaders(),
        },
      );

      alert(
        'Referral submitted and Lead created successfully',
      );

      setShowReferralModal(false);

      await Promise.all([
        loadReferrals(),
        loadPayouts(),
      ]);
    } catch (error) {
      console.error(error);

      alert(
        getErrorMessage(
          error,
          'Failed to create referral',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const openPayoutPaymentDetails = async (
  payout: SolarMitraPayout,
) => {
  try {
    setLoadingPayoutPaymentDetails(true);
    setViewingPayoutPaymentDetails(null);

    const response = await axios.get(
      `${API_BASE_URL}/solar-mitra/payouts/${payout.id}/payment-details`,
      {
        headers: getAuthHeaders(),
      },
    );

    setViewingPayoutPaymentDetails(
      response.data,
    );
  } catch (error) {
    console.error(
      'Failed to load payout payment details:',
      error,
    );

    alert(
      getErrorMessage(
        error,
        'Unable to load Solar Mitra payment details',
      ),
    );
  } finally {
    setLoadingPayoutPaymentDetails(false);
  }
};

  const openMarkPaid = (
  payout: SolarMitraPayout,
) => {
  if (
    !userRoles.includes('OWNER') &&
    !userRoles.includes('ACCOUNT_MANAGER')
  ) {
    return;
  }

  setSelectedPayout(payout);
  setShowPaidModal(true);
};

  

  const saveSettings = async (
    event: FormEvent,
  ) => {
    event.preventDefault();

    if (!isOwner) {
      alert(
        'Only Owner can update Solar Mitra payout settings',
      );
      return;
    }

    try {
      setSaving(true);

      await axios.patch(
        `${API_BASE_URL}/solar-mitra/settings`,
        {
          defaultPayoutAmount:
            Number(
              settingsForm
                .defaultPayoutAmount,
            ),
          creatorPayoutAmount:
            Number(
              settingsForm
                .creatorPayoutAmount,
            ),
            networkPoolAmount:
  settingsForm.networkPoolAmount.trim(),
          requiredProjectPaymentPercentage:
            Number(
              settingsForm
                .requiredProjectPaymentPercentage,
            ),
        },
        {
          headers:
            getAuthHeaders(),
        },
      );

      alert(
        'Solar Mitra settings updated successfully',
      );

      await loadSettings();
    } catch (error) {
      console.error(error);

      alert(
        getErrorMessage(
          error,
          'Failed to update settings',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const callMitra = (
  item: SolarMitra,
) => {
  const phone = String(
    item.primaryPhone || '',
  ).trim();

  if (!phone) {
    alert(
      'Phone number is not available',
    );
    return;
  }

  window.location.href =
    `tel:${phone}`;
};

const navigateToMitra = (
  item: SolarMitra,
) => {
  const latitude =
    item.gpsLatitude;

  const longitude =
    item.gpsLongitude;

  let destination = '';

  if (
    latitude !== null &&
    latitude !== undefined &&
    longitude !== null &&
    longitude !== undefined
  ) {
    destination =
      `${latitude},${longitude}`;
  } else {
    destination = [
      item.gpsAddress,
      item.address,
      item.area,
      item.city,
      item.state,
    ]
      .filter(Boolean)
      .join(', ');
  }

  if (!destination) {
    alert(
      'Location is not available for this Solar Mitra',
    );
    return;
  }

  window.open(
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      destination,
    )}`,
    '_blank',
  );
};

const openEditMeeting = async (
  item: SolarMitraMeeting,
) => {
  try {
    const response = await axios.get(
      `${API_BASE_URL}/solar-mitra/meetings/${item.id}`,
      {
        headers: getAuthHeaders(),
      },
    );

    const meeting: SolarMitraMeeting =
      response.data;

    setEditingMeeting(meeting);

    setMeetingForm({
      solarMitraId: meeting.solarMitraId
        ? String(meeting.solarMitraId)
        : '',
      name: meeting.name || '',
      primaryPhone:
        meeting.primaryPhone || '',
      businessName:
        meeting.businessName || '',
      area: meeting.area || '',
      city: meeting.city || '',
      address: meeting.address || '',
      gpsLatitude:
        meeting.gpsLatitude != null
          ? String(meeting.gpsLatitude)
          : '',
      gpsLongitude:
        meeting.gpsLongitude != null
          ? String(meeting.gpsLongitude)
          : '',
      gpsAddress:
        meeting.gpsAddress || '',
      status: meeting.status,
      notes: meeting.notes || '',
    });

    const meetingValue =
  parseWallClockDateTime(
    meeting.meetingDateTime,
  );

    setMeetingDate(meetingValue);
    setMeetingTime(meetingValue);

    if (meeting.nextFollowUpAt) {
      const followUpValue =
  parseWallClockDateTime(
    meeting.nextFollowUpAt,
  );

      setFollowUpDate(followUpValue);
      setFollowUpTime(followUpValue);
    } else {
      setFollowUpDate(null);
      setFollowUpTime(null);
    }

    setMeetingPhotoFiles([]);

    setMeetingPhotoPreviews(
      meeting.photoUrls || [],
    );

    setMeetingAudioFile(null);
    setMeetingAudioPreview(
      meeting.audioUrl || '',
    );

    setMeetingDocumentFile(null);
    setMeetingDocumentName('');

    setShowMeetingModal(true);
  } catch (error) {
    console.error(error);

    alert(
      getErrorMessage(
        error,
        'Failed to load meeting',
      ),
    );
  }
};

const selectExistingMitraForMeeting = (
  item: SolarMitra,
) => {
  setMeetingForm((prev) => ({
    ...prev,
    solarMitraId: String(item.id),
    name: item.name || '',
    primaryPhone:
      item.primaryPhone || '',
    businessName:
      item.businessName || '',
    area: item.area || '',
    city: item.city || '',
    address: item.address || '',
    gpsLatitude:
      item.gpsLatitude != null
        ? String(item.gpsLatitude)
        : '',
    gpsLongitude:
      item.gpsLongitude != null
        ? String(item.gpsLongitude)
        : '',
    gpsAddress:
      item.gpsAddress || '',
  }));
};

const openMeetingConversion = (
  meeting: SolarMitraMeeting,
) => {
  if (
    meeting.convertedToSolarMitra ||
    meeting.solarMitraId
  ) {
    return;
  }

  setConvertingMeeting(meeting);
  setConvertSliderValue(0);

  setConversionForm({
  shopStatus: '',
});
};

const convertMeetingToSolarMitra =
  async (event: FormEvent) => {
    event.preventDefault();

    if (!convertingMeeting) {
      return;
    }

    if (
  conversionForm.shopStatus !== 'WITH_SHOP' &&
  conversionForm.shopStatus !== 'WITHOUT_SHOP'
) {
  alert(
    'Please select Shop Status: With Shop or Without Shop',
  );
  return;
}

    try {
      setSaving(true);

      const response = await axios.post(
  `${API_BASE_URL}/solar-mitra/meetings/${convertingMeeting.id}/create-solar-mitra`,
  {
    shopStatus: conversionForm.shopStatus,
  },
  {
    headers: getAuthHeaders(),
  },
);

const generatedEmail =
  response.data?.solarMitra?.email;

alert(
  generatedEmail
    ? `Solar Mitra created successfully\n\nCRM Email: ${generatedEmail}\nDefault Password: Primary 10-digit mobile number`
    : 'Solar Mitra created successfully',
);

      setConvertingMeeting(null);
      setConvertSliderValue(0);

      await Promise.all([
        loadMeetings(),
        loadMitras(),
      ]);
    } catch (error) {
      console.error(error);

      alert(
        getErrorMessage(
          error,
          'Failed to create Solar Mitra',
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  const getPublicReferralUrl = (
    item: SolarMitra,
  ) => {
    if (
      typeof window ===
        'undefined' ||
      !item.publicReferralToken
    ) {
      return '';
    }

    return `${window.location.origin}/solar-mitra-referral/${item.publicReferralToken}`;
  };

  const openQr = async (
    item: SolarMitra,
  ) => {
    if (!item.publicReferralToken) {
      alert(
        'Public referral token is not available for this Solar Mitra',
      );
      return;
    }

    const url =
      getPublicReferralUrl(item);

    try {
      const dataUrl =
        await QRCode.toDataURL(
          url,
          {
            width: 500,
            margin: 2,
            errorCorrectionLevel: 'H',
          },
        );

      setQrMitra(item);
      setQrDataUrl(dataUrl);
    } catch (error) {
      console.error(error);

      alert(
        'Failed to generate QR code',
      );
    }
  };


const downloadSelectedStandeePdfs = async (
  format: 'SMALL_STANDEE' | 'POSTER_QR_INSERT' = 'SMALL_STANDEE',
) => {
  const selectedMitraIds =
    format === 'SMALL_STANDEE'
      ? selectedStandeeMitraIds
      : selectedPosterQrMitraIds;

  if (selectedMitraIds.length === 0) {
    alert('Select at least one Solar Mitra');
    return;
  }

  const selectedIds = new Set(selectedMitraIds);

  const selectedMitras = mitras.filter((item) =>
    selectedIds.has(item.id),
  );

  if (selectedMitras.length !== selectedIds.size) {
    alert(
      'Some selected Solar Mitras are no longer loaded. Refresh the list and select them again.',
    );
    return;
  }

    if (
    mitraShopStatus === 'WITH_SHOP' &&
    selectedMitras.some(
      (item) => item.shopStatus !== 'WITH_SHOP',
    )
  ) {
    alert(
      'Some selected Solar Mitras do not have With Shop status. ' +
      'Please clear the previous selection and select only With Shop Solar Mitras.',
    );
    return;
  }

  const unconfirmedShopMitras =
    selectedMitras.filter(
      (item) => item.shopStatus !== 'WITH_SHOP',
    );

  if (unconfirmedShopMitras.length > 0) {
    const confirmed = window.confirm(
      `Bulk Printing Warning\n\n` +
      `${unconfirmedShopMitras.length} of ${selectedMitras.length} selected Solar Mitras ` +
      `are marked Without Shop or Not Set.\n\n` +
      `Printing their posters or standees may be unnecessary.\n\n` +
      `Do you want to continue printing all ${selectedMitras.length} selected Solar Mitras?`,
    );

    if (!confirmed) return;
  }

  const missingQr = selectedMitras.find(
    (item) => !item.publicReferralToken,
  );

  if (missingQr) {
    alert(
      `Referral QR is unavailable for Solar Mitra #${missingQr.id}`,
    );
    return;
  }

  try {
    const { generateSolarMitraStandeePdf } =
      await import('@/lib/solar-mitra/standeePdf');

    const sortedMitras = [...selectedMitras].sort(
  (a, b) => {
    const nameA =
      a.businessName?.trim() || '';

    const nameB =
      b.businessName?.trim() || '';

    const comparison = nameA.localeCompare(
      nameB,
      'en',
      { sensitivity: 'base' },
    );

    return comparison !== 0
      ? comparison
      : a.id - b.id;
  },
);

const pdfBytes = await generateSolarMitraStandeePdf(
  sortedMitras.map((item) => ({
    id: item.id,
    name: item.businessName?.trim() || '',
    createdByName: item.createdByName,
    publicReferralToken: item.publicReferralToken,
  })),
  format,
);

    const fileName =
  format === 'SMALL_STANDEE'
    ? `solar-mitra-small-standees-${selectedMitras.length}.pdf`
    : `solar-mitra-poster-qr-inserts-${selectedMitras.length}.pdf`;

    const blob = new Blob(
      [new Uint8Array(pdfBytes)],
      { type: 'application/pdf' },
    );

    const { Capacitor } = await import('@capacitor/core');

    if (Capacitor.isNativePlatform()) {
      const { Filesystem, Directory } =
        await import('@capacitor/filesystem');

      const { Share } =
        await import('@capacitor/share');

      const base64Data = await new Promise<string>(
        (resolve, reject) => {
          const reader = new FileReader();

          reader.onloadend = () => {
            const result = String(reader.result || '');
            const base64 = result.split(',')[1];

            if (!base64) {
              reject(new Error('Unable to encode standee PDF'));
              return;
            }

            resolve(base64);
          };

          reader.onerror = () =>
            reject(new Error('Failed to prepare PDF for sharing'));

          reader.readAsDataURL(blob);
        },
      );

      const savedFile = await Filesystem.writeFile({
        path: `shared/${Date.now()}-${fileName}`,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      const formatLabel =
  format === 'SMALL_STANDEE'
    ? 'Small Standees'
    : 'Blank Posters (11 × 17)';

await Share.share({
  title: `Solar Mitra ${formatLabel} PDF`,
  text: `${selectedMitras.length} Solar Mitra ${formatLabel}`,
  url: savedFile.uri,
  dialogTitle: `Save or Share ${formatLabel} PDF`,
});

      return;
    }

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.name === 'AbortError' ||
        error.message.toLowerCase().includes('cancelled') ||
        error.message.toLowerCase().includes('canceled'))
    ) {
      return;
    }

    console.error('Bulk standee PDF generation failed:', error);

    alert(
      error instanceof Error
        ? error.message
        : 'Failed to generate bulk standee PDF',
    );
  }
};


  
const downloadStandeePdf = async (
  item: SolarMitra,
  format: 'SMALL_STANDEE' | 'POSTER_QR_INSERT' = 'SMALL_STANDEE',
) => {
   if (!item.publicReferralToken) {
    alert('Referral QR is unavailable for this Solar Mitra');
    return;
  }

  if (item.shopStatus !== 'WITH_SHOP') {
    const shopStatusLabel =
      item.shopStatus === 'WITHOUT_SHOP'
        ? 'Without Shop'
        : 'Not Set / Pending Verification';

    const confirmed = window.confirm(
      `Printing Warning\n\n` +
      `Solar Mitra: ${item.name}\n` +
      `ID: ${item.id}\n` +
      `Shop Status: ${shopStatusLabel}\n\n` +
      `This Solar Mitra does not have a confirmed shop. ` +
      `Printing a poster or standee may be unnecessary.\n\n` +
      `Do you want to continue printing?`,
    );

    if (!confirmed) return;
  }

  try {
    const { generateSolarMitraStandeePdf } =
      await import('@/lib/solar-mitra/standeePdf');

    const pdfBytes =
  await generateSolarMitraStandeePdf(
    [
      {
  id: item.id,
  name: item.businessName?.trim() || '',
  createdByName: item.createdByName,
  publicReferralToken: item.publicReferralToken,
},
    ],
    format,
  );

    const fileName =
  format === 'SMALL_STANDEE'
    ? `solar-mitra-${item.id}-small-standee.pdf`
    : `solar-mitra-${item.id}-poster-qr-insert.pdf`;

    const { Capacitor } =
      await import('@capacitor/core');

    // Android APK: save PDF and open native share sheet.
    if (Capacitor.isNativePlatform()) {
      const {
        Filesystem,
        Directory,
      } = await import('@capacitor/filesystem');

      const { Share } =
        await import('@capacitor/share');

      const pdfBlob = new Blob(
        [new Uint8Array(pdfBytes)],
        { type: 'application/pdf' },
      );

      const base64Data =
        await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();

          reader.onloadend = () => {
            const result = String(reader.result || '');
            const base64 = result.split(',')[1];

            if (!base64) {
              reject(new Error('Unable to encode standee PDF'));
              return;
            }

            resolve(base64);
          };

          reader.onerror = () =>
            reject(new Error('Failed to prepare PDF for sharing'));

          reader.readAsDataURL(pdfBlob);
        });

      const savedFile =
        await Filesystem.writeFile({
          path: `shared/${Date.now()}-${fileName}`,
          data: base64Data,
          directory: Directory.Cache,
          recursive: true,
        });

      const formatLabel =
  format === 'SMALL_STANDEE'
    ? 'Small Standee'
    : 'Blank Poster (11 × 17)';

await Share.share({
  title: `Solar Mitra ${formatLabel} PDF`,
  text: `${item.businessName?.trim() || item.name} - ${formatLabel}`,
  url: savedFile.uri,
  dialogTitle: `Save or Share ${formatLabel} PDF`,
});

      return;
    }

    // Web browser: download the generated PDF.
    const blob = new Blob(
      [new Uint8Array(pdfBytes)],
      { type: 'application/pdf' },
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.name === 'AbortError' ||
        error.message.toLowerCase().includes('cancelled') ||
        error.message.toLowerCase().includes('canceled'))
    ) {
      return;
    }

    console.error('Standee PDF generation/share failed:', error);

    alert(
      error instanceof Error
        ? error.message
        : 'Failed to generate or share Standee PDF',
    );
  }
};


  const copyReferralLink = async (
    item: SolarMitra,
  ) => {
    const url =
      getPublicReferralUrl(item);

    if (!url) return;

    try {
      await navigator.clipboard.writeText(
        url,
      );

      alert(
        'Referral link copied',
      );
    } catch {
      alert(
        'Unable to copy referral link',
      );
    }
  };

  const downloadQr = async () => {
  if (!qrMitra || !qrDataUrl) {
    return;
  }

  const fileName =
    `solar-mitra-${qrMitra.id}-qr.png`;

  try {
    const { Capacitor } =
      await import(
        '@capacitor/core'
      );

    if (
      Capacitor.isNativePlatform()
    ) {
      const { Filesystem } =
        await import(
          '@capacitor/filesystem'
        );

      const { Share } =
        await import(
          '@capacitor/share'
        );

      const base64Data =
        qrDataUrl.split(',')[1];

      if (!base64Data) {
        throw new Error(
          'Invalid QR image data',
        );
      }

      const saved =
        await Filesystem.writeFile({
          path: fileName,
          data: base64Data,
          directory:
            (
              await import(
                '@capacitor/filesystem'
              )
            ).Directory.Cache,
        });

      await Share.share({
        title:
          'Solar Mitra Referral QR',
        text:
          `${qrMitra.name} - Solar Mitra Referral QR`,
        url: saved.uri,
        dialogTitle:
          'Save or share QR',
      });

      return;
    }
  } catch (error) {
    console.error(
      'Native QR save/share failed:',
      error,
    );
  }

  const link =
    document.createElement('a');

  link.href = qrDataUrl;
  link.download = fileName;

  document.body.appendChild(
    link,
  );

  link.click();
  link.remove();
};

  const exportSolarMitrasCsv = async (
    action: 'download' | 'share',
  ) => {
    if (filteredMitras.length === 0) {
      alert('No Solar Mitras found for the selected filters.');
      return;
    }

    try {
      const escapeCsv = (value: unknown) => {
        const text = String(value ?? '');

        // Prevent spreadsheet formula injection.
        const safeText = /^[\s]*[=+\-@\t\r]/.test(text)
          ? `'${text}`
          : text;

        return `"${safeText.replace(/"/g, '""')}"`;
      };

const headers = [
  'Solar Mitra Name',
  'Shop Name',
  'City',
  'Area',
  'Contact Number',
  'Creator Name',
];

const rows = filteredMitras.map((item) => [
  item.name,
  item.businessName,
  item.city,
  item.area,
  item.primaryPhone,
  item.createdByName || 'Unknown Creator',
]);

      const csvContent =
        '\uFEFF' +
        [headers, ...rows]
          .map((row) =>
            row.map(escapeCsv).join(','),
          )
          .join('\r\n');

      const date = new Date()
        .toLocaleDateString('en-CA');

      const fileName =
        `solar-mitras-${date}.csv`;

      const { Capacitor } = await import(
        '@capacitor/core'
      );

      if (Capacitor.isNativePlatform()) {
        const {
          Filesystem,
          Directory,
          Encoding,
        } = await import(
          '@capacitor/filesystem'
        );

        const { Share } = await import(
          '@capacitor/share'
        );

        const saved = await Filesystem.writeFile({
          path: fileName,
          data: csvContent,
          directory: Directory.Cache,
          encoding: Encoding.UTF8,
          recursive: true,
        });

        await Share.share({
          title: 'Solar Mitra Report',
          text: `${filteredMitras.length} Solar Mitra records`,
          files: [saved.uri],
          dialogTitle:
            action === 'download'
              ? 'Save Solar Mitra CSV'
              : 'Share Solar Mitra CSV',
        });

        return;
      }

      const blob = new Blob([csvContent], {
        type: 'text/csv;charset=utf-8',
      });

      if (action === 'share') {
        const file = new File(
          [blob],
          fileName,
          { type: 'text/csv' },
        );

        if (
          navigator.canShare?.({
            files: [file],
          })
        ) {
          try {
            await navigator.share({
              title: 'Solar Mitra Report',
              files: [file],
            });
            return;
          } catch (error: any) {
            if (error?.name === 'AbortError') {
              return;
            }
            console.error(
              'Web CSV sharing failed:',
              error,
            );
          }
        }

        // Browser does not support file sharing.
        // Download the actual CSV instead.
      }

      const url = URL.createObjectURL(blob);

      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = fileName;

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 1000);
    } catch (error) {
      console.error(
        'Solar Mitra CSV export failed:',
        error,
      );

      alert(
        'Unable to prepare Solar Mitra CSV. Please try again.',
      );
    }
  };

  const exportSolarMeetingsCsv = async (
  action: 'download' | 'share',
) => {
  if (filteredMeetings.length === 0) {
    alert('No meetings found for the selected filters.');
    return;
  }

  try {
    const escapeCsv = (value: unknown) => {
      const text = String(value ?? '');
      const safeText = /^[\s]*[=+\-@\t\r]/.test(text)
        ? `'${text}`
        : text;

      return `"${safeText.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Solar Mitra Name',
      'Contact Number',
      'City',
      'Solar Mitra Manager Name',
      'Meeting Status',
    ];

    const rows = filteredMeetings.map((item) => [
      item.solarMitraName || '',
      item.primaryPhone,
      item.city || '',
      item.franchiseManagerName || '',
      cleanLabel(item.status),
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(','))
        .join('\r\n');

    const date = new Date().toLocaleDateString('en-CA');
    const fileName = `solar-mitra-meetings-${date}.csv`;

    const { Capacitor } = await import('@capacitor/core');

    if (Capacitor.isNativePlatform()) {
      const {
        Filesystem,
        Directory,
        Encoding,
      } = await import('@capacitor/filesystem');

      const { Share } = await import('@capacitor/share');

      const saved = await Filesystem.writeFile({
        path: fileName,
        data: csvContent,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      await Share.share({
        title: 'Solar Mitra Meetings Report',
        text: `${filteredMeetings.length} meeting records`,
        files: [saved.uri],
        dialogTitle:
          action === 'download'
            ? 'Save Meetings CSV'
            : 'Share Meetings CSV',
      });

      return;
    }

    const blob = new Blob([csvContent], {
      type: 'text/csv;charset=utf-8',
    });

    if (action === 'share') {
      const file = new File([blob], fileName, {
        type: 'text/csv',
      });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            title: 'Solar Mitra Meetings Report',
            files: [file],
          });
          return;
        } catch (error: any) {
          if (error?.name === 'AbortError') return;
          console.error('Meeting CSV sharing failed:', error);
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = fileName;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error('Meeting CSV export failed:', error);
    alert('Unable to prepare Meetings CSV. Please try again.');
  }
};

const exportSolarReferralsCsv = async (
  action: 'download' | 'share',
) => {
  if (filteredReferrals.length === 0) {
    alert('No referrals found for the selected filters.');
    return;
  }

  try {
    const escapeCsv = (value: unknown) => {
      const text = String(value ?? '');
      const safeText = /^[\s]*[=+\-@\t\r]/.test(text)
        ? `'${text}`
        : text;

      return `"${safeText.replace(/"/g, '""')}"`;
    };

    const headers = [
      'Referral ID',
      'Solar Mitra ID',
      'Solar Mitra Name',
      'Solar Mitra Shop',
      'Solar Mitra Phone',
      'Solar Mitra Address',
      'Solar Mitra Area',
      'Solar Mitra City',
      'Customer Details Access',
      'Customer Name',
      'Customer Phone',
      'Alternate Phone',
      'Customer Address',
      'Customer Area',
      'Customer City',
      'Remarks',
      'Source Type',
      'Referral Status',
      'Linked Lead ID',
      'Linked Meeting ID',
      'Linked Project ID',
      'Lead Created',
      'Meeting Created',
      'Project Created',
      'Payout Amount Snapshot',
      'Required Payment Percentage',
      'Payout Terms Snapshotted At',
      'Created At',
      'Updated At',
    ];

    const rows = filteredReferrals.map((item) => [
      item.id,
      item.solarMitraId,
      item.solarMitraName,
      item.solarMitraBusinessName,
      item.solarMitraPhone,
      item.solarMitraAddress,
      item.solarMitraArea,
      item.solarMitraCity,
      item.customerDetailsRestricted
        ? 'Restricted - Company Lead'
        : 'Authorized',
      item.customerDetailsRestricted ? '' : item.customerName,
      item.customerDetailsRestricted ? '' : item.customerPhone,
      item.customerDetailsRestricted ? '' : item.alternatePhone,
      item.customerDetailsRestricted ? '' : item.customerAddress,
      item.customerDetailsRestricted ? '' : item.customerArea,
      item.customerDetailsRestricted ? '' : item.customerCity,
      item.customerDetailsRestricted ? '' : item.remarks,
      item.sourceType,
      cleanLabel(item.status),
      item.customerDetailsRestricted ? '' : item.linkedLeadId,
      item.customerDetailsRestricted ? '' : item.linkedMeetingId,
      item.customerDetailsRestricted ? '' : item.linkedProjectId,
      (item.hasLinkedLead || item.linkedLeadId) ? 'Yes' : 'No',
      (item.hasLinkedMeeting || item.linkedMeetingId) ? 'Yes' : 'No',
      (item.hasLinkedProject || item.linkedProjectId) ? 'Yes' : 'No',
      item.payoutAmountSnapshot,
      item.requiredPaymentPercentageSnapshot,
      item.payoutTermsSnapshottedAt,
      item.createdAt,
      item.updatedAt,
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map(escapeCsv).join(','))
        .join('\r\n');

    const date = new Date().toLocaleDateString('en-CA');
    const fileName = `solar-mitra-referrals-${date}.csv`;

    const { Capacitor } = await import('@capacitor/core');

    if (Capacitor.isNativePlatform()) {
      const {
        Filesystem,
        Directory,
        Encoding,
      } = await import('@capacitor/filesystem');

      const { Share } = await import('@capacitor/share');

      const saved = await Filesystem.writeFile({
        path: fileName,
        data: csvContent,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
        recursive: true,
      });

      await Share.share({
        title: 'Solar Mitra Referrals Report',
        text: `${filteredReferrals.length} referral records`,
        files: [saved.uri],
        dialogTitle:
          action === 'download'
            ? 'Save Referrals CSV'
            : 'Share Referrals CSV',
      });

      return;
    }

    const blob = new Blob([csvContent], {
      type: 'text/csv;charset=utf-8',
    });

    if (action === 'share') {
      const file = new File([blob], fileName, {
        type: 'text/csv',
      });

      if (navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({
            title: 'Solar Mitra Referrals Report',
            files: [file],
          });
          return;
        } catch (error: any) {
          if (error?.name === 'AbortError') return;
          console.error('Referral CSV sharing failed:', error);
        }
      }
    }

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = fileName;

    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (error) {
    console.error('Referral CSV export failed:', error);
    alert('Unable to prepare Referrals CSV. Please try again.');
  }
};

  const allTabs: {
  key: Tab;
  label: string;
}[] = [
    {
      key: 'OVERVIEW',
      label: 'Overview',
    },
    {
      key: 'MITRAS',
      label: 'Mitras',
    },
    {
  key: 'MEETINGS',
  label: 'Meetings',
},
    {
      key: 'REFERRALS',
      label: 'Referrals',
    },
    {
      key: 'PAYOUTS',
      label: 'Payouts',
    },
    {
      key: 'CREATOR_PAYOUTS',
      label: 'Creator Payouts',
    },
    {
  key: 'MY_NETWORK',
  label: 'My Network',
},
{
  key: 'MY_EARNINGS',
  label: 'My Earnings',
},
...(
  userRoles.some((role) =>
    [
      'OWNER',
      'FRANCHISE_HEAD',
      'MARKETING_HEAD',
      'ACCOUNT_MANAGER',
    ].includes(role),
  )
    ? [
        {
          key: 'NETWORK_MANAGEMENT' as Tab,
          label: 'Network Management',
        },
      ]
    : []
),
        ...(!userRoles.includes('SOLAR_MITRA_ASSISTANT') ||
    isOwner ||
    isFranchiseHead
      ? [
          {
            key: 'SETTINGS' as Tab,
            label: 'Settings',
          },
        ]
      : []),
  ];

  const tabs = allTabs.filter((tab) => {
    if (
      tab.key === 'REFERRALS' &&
      !canViewReferrals
    ) {
      return false;
    }

    if (isSolarMitraOnly) {
      return [
        'OVERVIEW',
        'MITRAS',
        'REFERRALS',
        'MY_NETWORK',
        'MY_EARNINGS',
      ].includes(tab.key);
    }

    return true;
  });

  if (loading) {
    return (
      <div className="p-6">
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <p className="font-semibold text-gray-600">
            Loading Solar Mitra Chain...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0 space-y-5 overflow-x-hidden bg-gray-50 p-3 md:p-6">
      <div className="rounded-2xl bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-2xl font-black text-gray-900">
  Solar Mitra Chain
</h1>

<p className="mt-1 text-sm text-gray-500">
  Grow your Solar Mitra network, manage customer referrals,
  track team performance and earn project-linked incentives.
</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openReferralModal}
              className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-bold text-orange-700 hover:bg-orange-100"
            >
              + Add Referral
            </button>

            <button
              type="button"
              onClick={openCreateMitra}
              className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white hover:bg-orange-700"
            >
              + Add Solar Mitra
            </button>
          </div>
        </div>

        <div className="mt-5 flex gap-2 overflow-x-auto border-t border-gray-100 pt-4">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() =>
                setActiveTab(tab.key)
              }
              className={`whitespace-nowrap rounded-xl px-4 py-2 text-sm font-bold transition ${
                activeTab === tab.key
                  ? 'bg-gray-900 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'MY_NETWORK' && (
  <MyNetwork />
)}

{activeTab === 'MY_EARNINGS' && (
  <MyEarnings />
)}

{activeTab === 'NETWORK_MANAGEMENT' &&
  userRoles.some((role) =>
    [
      'OWNER',
      'FRANCHISE_HEAD',
      'MARKETING_HEAD',
      'ACCOUNT_MANAGER',
    ].includes(role),
  ) && (
    <NetworkManagement roles={userRoles} />
)}

      {activeTab === 'OVERVIEW' && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              title="Total Solar Mitras"
              value={mitras.length}
              subtitle={`${activeMitras} active`}
            />

            <SummaryCard
              title="Total Referrals"
              value={totalReferralCount ?? '—'}
              subtitle="Leads created directly"
            />

            <SummaryCard
              title="Eligible Payout"
              value={money(
                eligibleAmount,
              )}
              subtitle={`${eligiblePayouts.length} payout(s) ready`}
            />

            <SummaryCard
              title="Paid"
              value={money(paidAmount)}
              subtitle={`${paidPayouts.length} payout(s) completed`}
            />
          </div>

          <div className={`grid gap-5 ${
              canViewReferrals ? 'xl:grid-cols-2' : ''
            }`}>
            {canViewReferrals && (
<div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-gray-900">
                  Referral Progress
                </h2>

                <button
                  type="button"
                  onClick={() =>
                    setActiveTab(
                      'REFERRALS',
                    )
                  }
                  className="text-sm font-bold text-orange-600"
                >
                  View all
                </button>
              </div>

              <div className="mt-4 space-y-3">
                {referrals
                  .slice(0, 6)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-gray-100 p-4"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-gray-900">
                            {item.customerDetailsRestricted
        ? 'Company Lead'
        : item.customerName || '—'}
                          </p>

                          <p className="text-sm text-gray-500">
                            {item.customerDetailsRestricted
        ? 'Customer details restricted'
        : item.customerPhone || ''}
                          </p>
                        </div>

                        <StatusBadge
                          value={
                            item.status
                          }
                        />
                      </div>

                      <p className="mt-3 text-sm text-gray-600">
                        Referred by{' '}
                        <span className="font-bold">
                          {
                            item.solarMitraName
                          }
                        </span>
                        {item.solarMitraBusinessName
                          ? ` · ${item.solarMitraBusinessName}`
                          : ''}
                      </p>
                    </div>
                  ))}

                {!referrals.length && (
                  <p className="py-8 text-center text-sm text-gray-500">
                    No referrals yet.
                  </p>
                )}
              </div>
            </div>
)}

<div className="rounded-2xl bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-gray-900">
                  Payout Position
                </h2>

                <button
                  type="button"
                  onClick={() =>
                    setActiveTab(
                      'PAYOUTS',
                    )
                  }
                  className="text-sm font-bold text-orange-600"
                >
                  View payouts
                </button>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-amber-50 p-4">
                  <p className="text-xs font-bold uppercase text-amber-700">
                    Waiting
                  </p>

                  <p className="mt-2 text-2xl font-black text-amber-900">
                    {
                      waitingPayouts.length
                    }
                  </p>
                </div>

                <div className="rounded-xl bg-blue-50 p-4">
                  <p className="text-xs font-bold uppercase text-blue-700">
                    Eligible
                  </p>

                  <p className="mt-2 text-2xl font-black text-blue-900">
                    {
                      eligiblePayouts.length
                    }
                  </p>
                </div>

                <div className="rounded-xl bg-emerald-50 p-4">
                  <p className="text-xs font-bold uppercase text-emerald-700">
                    Paid
                  </p>

                  <p className="mt-2 text-2xl font-black text-emerald-900">
                    {paidPayouts.length}
                  </p>
                </div>
              </div>

              {!isSolarMitraOnly && (
<div className="mt-5 rounded-xl border border-gray-100 p-4">
  <p className="text-sm font-semibold text-gray-500">
    Current Default Terms
  </p>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs text-gray-500">
                      Default payout
                    </p>
                    <p className="font-black text-gray-900">
                      {money(
                        settings?.defaultPayoutAmount,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-500">
                      Project payment required
                    </p>
                    <p className="font-black text-gray-900">
                      {Number(
                        settings?.requiredProjectPaymentPercentage ||
                          0,
                      )}
                      %
                    </p>
                  </div>
                 </div>
              </div>
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === 'MITRAS' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
          <div className="flex flex-col flex-wrap gap-3 lg:flex-row lg:items-center">
            <input
  value={mitraSearch}
  onChange={(event) =>
    setMitraSearch(
      event.target.value,
    )
  }
  placeholder="Search name, business, phone, city, area or manager..."
  className="w-full min-w-[220px] flex-[2_1_280px] rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
/>

<input
  type="text"
  inputMode="numeric"
  value={mitraExactId}
  onChange={(event) =>
    setMitraExactId(
      event.target.value.replace(/\D/g, ''),
    )
  }
  placeholder="Exact Solar Mitra ID"
  className="w-full min-w-[160px] flex-[1_1_180px] rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
/>

<input
  type="text"
  inputMode="numeric"
  value={mitraIdFrom}
  onChange={(event) =>
    setMitraIdFrom(event.target.value.replace(/\D/g, ''))
  }
  placeholder="From Solar Mitra ID"
  className="w-full min-w-[150px] flex-[1_1_160px] rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
/>

<input
  type="text"
  inputMode="numeric"
  value={mitraIdTo}
  onChange={(event) =>
    setMitraIdTo(event.target.value.replace(/\D/g, ''))
  }
  placeholder="To Solar Mitra ID"
  className="w-full min-w-[150px] flex-[1_1_160px] rounded-xl border border-gray-300 px-4 py-2.5 text-sm outline-none focus:border-orange-500"
/>

            <select
              value={mitraStatus}
              onChange={(event) =>
                setMitraStatus(
                  event.target.value,
                )
              }
              className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
            >
              <option value="">
                All Status
              </option>
              <option value="ACTIVE">
                Active
              </option>
              <option value="INACTIVE">
                Inactive
              </option>
                            <option value="BLOCKED">
                Blocked
              </option>
            </select>

            <select
              value={mitraInterestStatus}
              onChange={(event) =>
                setMitraInterestStatus(
                  event.target.value,
                )
              }
              className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
            >
              <option value="">
                All Calling Status
              </option>
              <option value="PENDING">
                Pending Verification
              </option>
              <option value="INTERESTED">
                Interested
              </option>
              <option value="NOT_INTERESTED">
                Not Interested
              </option>
            </select>

            <select
  value={mitraApprovalStatus}
  onChange={(event) => {
    const value = event.target.value;

    setMitraApprovalStatus(value);

    if (value) {
      setMitraInterestStatus('INTERESTED');
    }
  }}
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">
    All Approval Statuses
  </option>
  <option value="PENDING">
    Interested – Pending Approval
  </option>
  <option value="APPROVED">
    Solar Mitra Approved
  </option>
  <option value="REJECTED">
    Solar Mitra Rejected
  </option>
</select>

            <select
  value={mitraDateFilterType}
  onChange={(event) =>
    setMitraDateFilterType(
      event.target.value as
        | 'ALL'
        | 'MONTH'
        | 'CUSTOM',
    )
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="ALL">All Dates</option>
  <option value="MONTH">Monthly</option>
  <option value="CUSTOM">Custom Date Range</option>
</select>

{mitraDateFilterType === 'MONTH' && (
  <input
    type="month"
    value={mitraSelectedMonth}
    onChange={(event) =>
      setMitraSelectedMonth(event.target.value)
    }
    className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
  />
)}

{mitraDateFilterType === 'CUSTOM' && (
  <>
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-gray-600">
        From Date
      </label>
      <input
        type="date"
        value={mitraDateFrom}
        max={mitraDateTo || undefined}
        onChange={(event) =>
          setMitraDateFrom(event.target.value)
        }
        className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
      />
    </div>

    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-gray-600">
        To Date
      </label>
      <input
        type="date"
        value={mitraDateTo}
        min={mitraDateFrom || undefined}
        onChange={(event) =>
          setMitraDateTo(event.target.value)
        }
        className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
      />
    </div>
  </>
)}

<select
  value={mitraShopStatus}
  onChange={(event) =>
    setMitraShopStatus(
      event.target.value,
    )
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">
    All Shop Statuses
  </option>
  <option value="WITH_SHOP">
    With Shop — दुकान है
  </option>
  <option value="WITHOUT_SHOP">
    Without Shop — दुकान नहीं है
  </option>
  <option value="NOT_SET">
    Not Set — Pending Verification
  </option>
</select>

            <select
  value={mitraStandeePrintingStatus}
  onChange={(event) =>
    setMitraStandeePrintingStatus(event.target.value)
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">
    All Small Standee Printing
  </option>
  <option value="UNPRINTED">
    Small Standee — Unprinted
  </option>
  <option value="PRINTED">
    Small Standee — Printed
  </option>
</select>

<select
  value={mitraPosterPrintingStatus}
  onChange={(event) =>
    setMitraPosterPrintingStatus(event.target.value)
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">
    All Blank Poster Printing
  </option>
  <option value="UNPRINTED">
    Blank Poster — Unprinted
  </option>
  <option value="PRINTED">
    Blank Poster — Printed
  </option>
</select>

<select
  value={mitraCollectionStatus}
  onChange={(event) =>
    setMitraCollectionStatus(event.target.value)
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">All Collection Statuses</option>
  <option value="COLLECTED">Collected</option>
  <option value="NOT_COLLECTED">Not Collected</option>
  <option value="NOT_MARKED">Not Marked</option>
</select>

            <select
  value={mitraPosterVerificationStatus}
  onChange={(event) =>
    setMitraPosterVerificationStatus(event.target.value)
  }
  className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
>
  <option value="">All Poster Verification</option>
  <option value="NOT_ATTACHED">Not Attached</option>
  <option value="PENDING_VERIFICATION">
    Pending Verification
  </option>
  <option value="ATTACHED">Attached & Verified</option>
  <option value="REJECTED">Rejected</option>
</select>

            {canFilterByCreator && (
  <select
    value={mitraCreatedBy}
    onChange={(event) =>
      setMitraCreatedBy(
        event.target.value,
      )
    }
    className="w-full min-w-0 lg:w-[220px] lg:max-w-[220px] rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
  >
    <option value="">
      All Creators
    </option>

    {mitraCreators.map(
      (creator) => (
        <option
          key={creator.id}
          value={creator.id}
        >
          {creator.name}
{creator.role
  ? ` — ${getRoleDisplayName(
      creator.role,
    )}`
  : ''}
        </option>
      ),
    )}
  </select>
)}

<button
  type="button"
  onClick={() => {
  setMitraSearch('');
  setMitraExactId('');
  setMitraIdFrom('');
  setMitraIdTo('');
  setMitraStatus('');
    setMitraCreatedBy('');
    setMitraInterestStatus('');
    setMitraApprovalStatus('');
    setMitraStandeePrintingStatus('');
setMitraPosterPrintingStatus('');
setMitraCollectionStatus('');
    setMitraShopStatus('');
    setMitraPosterVerificationStatus('');
    setMitraPosterOverdueOnly(false);
    setMitraDateFilterType('ALL');
    setMitraSelectedMonth(dayjs().format('YYYY-MM'));
    setMitraDateFrom('');
    setMitraDateTo('');
  }}
  className="rounded-xl border border-gray-300 bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-700 transition hover:bg-gray-200"
>
  Clear Filters
</button>

{(isOwner || userRoles.includes('FRANCHISE_HEAD')) && (
  <button
    type="button"
    onClick={() => setShowCollectionReport(true)}
    className="inline-flex items-center justify-center gap-2 rounded-xl border border-teal-700 bg-teal-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-teal-700"
  >
    <span>📊 Collection Report</span>

    <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs font-bold">
      {collectionReport.collected}
    </span>
  </button>
)}

            <button
              type="button"
              onClick={() =>
                void exportSolarMitrasCsv('download')
              }
              disabled={filteredMitras.length === 0}
              className="rounded-xl bg-green-600 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↓ Download CSV
            </button>

            <button
              type="button"
              onClick={() =>
                void exportSolarMitrasCsv('share')
              }
              disabled={filteredMitras.length === 0}
              className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↗ Share CSV
            </button>

            <button
              type="button"
              onClick={openCreateMitra}
              className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white"
            >
              + Add Mitra
            </button>
          </div>

          <div className="mt-5">
  <h3 className="mb-3 text-sm font-bold text-gray-800">
    Solar Mitra Approval Summary
  </h3>

  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {[
      {
        label: 'Total Interested Mitras',
        count: approvalVerificationCounts.total,
        status: '',
        color: 'border-gray-200 bg-gray-50 text-gray-900',
      },
      {
        label: 'Interested Solar Mitra – Pending Approval',
        count: approvalVerificationCounts.pending,
        status: 'PENDING',
        color: 'border-amber-200 bg-amber-50 text-amber-800',
      },
      {
        label: 'Solar Mitra Approved',
        count: approvalVerificationCounts.approved,
        status: 'APPROVED',
        color: 'border-green-200 bg-green-50 text-green-800',
      },
      {
        label: 'Solar Mitra Rejected',
        count: approvalVerificationCounts.rejected,
        status: 'REJECTED',
        color: 'border-red-200 bg-red-50 text-red-800',
      },
    ].map((summary) => (
      <button
        key={summary.label}
        type="button"
        onClick={() => {
          setMitraInterestStatus('INTERESTED');
          setMitraApprovalStatus(summary.status);
        }}
        aria-pressed={
          mitraInterestStatus === 'INTERESTED' &&
          mitraApprovalStatus === summary.status
        }
        className={`min-w-0 rounded-xl border p-4 text-left transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
          mitraInterestStatus === 'INTERESTED' &&
          mitraApprovalStatus === summary.status
            ? 'ring-2 ring-blue-500 ring-offset-2'
            : ''
        } ${summary.color}`}
      >
        <p className="text-xs font-semibold">
          {summary.label}
        </p>

        <p className="mt-2 text-2xl font-black">
          {summary.count}
        </p>
      </button>
    ))}
  </div>
</div>


<div className="mt-5">
  <h3 className="mb-3 text-sm font-black text-gray-900">
    Calling Verification Summary
  </h3>

  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {[
      {
        label: 'Total Calling Records',
        count: callingVerificationCounts.total,
        status: '',
        color: 'border-gray-200 bg-gray-50 text-gray-900',
      },
      {
        label: 'Calling Pending',
        count: callingVerificationCounts.pending,
        status: 'PENDING',
        color: 'border-amber-200 bg-amber-50 text-amber-800',
      },
      {
        label: 'Calling Interested',
        count: callingVerificationCounts.interested,
        status: 'INTERESTED',
        color: 'border-green-200 bg-green-50 text-green-800',
      },
      {
        label: 'Calling Not Interested',
        count: callingVerificationCounts.notInterested,
        status: 'NOT_INTERESTED',
        color: 'border-red-200 bg-red-50 text-red-800',
      },
    ].map((summary) => (
      <button
        key={summary.label}
        type="button"
        onClick={() =>
          setMitraInterestStatus(summary.status)
        }
        aria-pressed={
          mitraInterestStatus === summary.status
        }
        className={`min-w-0 rounded-xl border p-4 text-left transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
          mitraInterestStatus === summary.status
            ? 'ring-2 ring-blue-500 ring-offset-2'
            : ''
        } ${summary.color}`}
      >
        <p className="text-xs font-semibold">
          {summary.label}
        </p>

        <p className="mt-2 text-2xl font-black">
          {summary.count}
        </p>
      </button>
    ))}
  </div>
</div>


          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
  {[
  {
    label: 'Total Mitras',
    count: posterVerificationCounts.total,
    status: '',
    color: 'border-gray-200 bg-gray-50 text-gray-900',
  },
  {
    label: 'Poster Not Attached',
    count: posterVerificationCounts.notAttached,
    status: 'NOT_ATTACHED',
    color: 'border-gray-200 bg-gray-50 text-gray-800',
  },
  {
    label: 'Pending Poster Verification',
    count: posterVerificationCounts.pending,
    status: 'PENDING_VERIFICATION',
    color: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    label: 'Attached & Verified',
    count: posterVerificationCounts.attached,
    status: 'ATTACHED',
    color: 'border-green-200 bg-green-50 text-green-800',
  },
  {
    label: 'Poster Rejected',
    count: posterVerificationCounts.rejected,
    status: 'REJECTED',
    color: 'border-red-200 bg-red-50 text-red-800',
  },
].map((summary) => (
    <button
  key={summary.label}
  type="button"
  onClick={() => {
  setMitraPosterOverdueOnly(false);
  setMitraPosterVerificationStatus(summary.status);
}}
  aria-pressed={
    mitraPosterVerificationStatus === summary.status
  }
  className={`min-w-0 rounded-xl border p-4 text-left transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
    mitraPosterVerificationStatus === summary.status
      ? 'ring-2 ring-blue-500 ring-offset-2'
      : ''
  } ${summary.color}`}
>
      <p className="text-xs font-semibold">
        {summary.label}
      </p>

      <p className="mt-2 text-2xl font-black">
        {summary.count}
      </p>
        </button>
  ))}
</div>

<div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
  <button
    type="button"
    onClick={() => {
  setMitraPosterVerificationStatus('');
  setMitraStandeePrintingStatus('');
  setMitraPosterPrintingStatus('');
  setMitraPosterOverdueOnly(
    !mitraPosterOverdueOnly,
  );
}}
    aria-pressed={mitraPosterOverdueOnly}
    className={`min-w-0 rounded-xl border border-red-300 bg-red-50 p-4 text-left text-red-800 transition hover:shadow-md ${
      mitraPosterOverdueOnly
        ? 'ring-2 ring-red-500 ring-offset-2'
        : ''
    }`}
  >
    <p className="text-xs font-bold">
      QR Poster Installation Overdue
    </p>

    <p className="mt-2 text-2xl font-black">
      {posterOverdueCount}
    </p>

    <p className="mt-1 text-xs font-medium">
      7+ days — Verification incomplete
    </p>
  </button>

  <button
    type="button"
    onClick={() => {
      setMitraPosterOverdueOnly(false);
      setMitraPosterVerificationStatus('');
      setMitraPosterPrintingStatus('');
      setMitraStandeePrintingStatus(
        mitraStandeePrintingStatus === 'UNPRINTED'
          ? ''
          : 'UNPRINTED',
      );
    }}
    aria-pressed={
      mitraStandeePrintingStatus === 'UNPRINTED'
    }
    className={`min-w-0 rounded-xl border border-orange-300 bg-orange-50 p-4 text-left text-orange-800 transition hover:shadow-md ${
      mitraStandeePrintingStatus === 'UNPRINTED'
        ? 'ring-2 ring-orange-500 ring-offset-2'
        : ''
    }`}
  >
    <p className="text-xs font-bold">
      Small Standee Printing Pending
    </p>

    <p className="mt-2 text-2xl font-black">
      {posterTrackingMitras.filter(
        (item) =>
          (item.standeePrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      ).length}
    </p>

    <p className="mt-1 text-xs font-medium">
      Small Standee (4 × 6)
    </p>
  </button>

  <button
    type="button"
    onClick={() => {
      setMitraPosterOverdueOnly(false);
      setMitraPosterVerificationStatus('');
      setMitraStandeePrintingStatus('');
      setMitraPosterPrintingStatus(
        mitraPosterPrintingStatus === 'UNPRINTED'
          ? ''
          : 'UNPRINTED',
      );
    }}
    aria-pressed={
      mitraPosterPrintingStatus === 'UNPRINTED'
    }
    className={`min-w-0 rounded-xl border border-amber-300 bg-amber-50 p-4 text-left text-amber-800 transition hover:shadow-md ${
      mitraPosterPrintingStatus === 'UNPRINTED'
        ? 'ring-2 ring-amber-500 ring-offset-2'
        : ''
    }`}
  >
    <p className="text-xs font-bold">
      QR Poster Printing Pending
    </p>

    <p className="mt-2 text-2xl font-black">
      {posterTrackingMitras.filter(
        (item) =>
          (item.posterPrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      ).length}
    </p>

    <p className="mt-1 text-xs font-medium">
      Blank Poster (11 × 17)
    </p>
  </button>
</div>

{canFilterByCreator && mitraCreatedBy !== '' && (
  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3">
    <div>
      <p className="text-sm font-bold text-gray-900">
        QR Poster Performance —{' '}
        {posterCreatorPerformance[0]?.name || 'Selected Creator'}
      </p>

      <p className="mt-1 text-xs text-gray-500">
        {posterVerificationCounts.attached} verified installations
        out of {posterVerificationCounts.total} registered Solar Mitras
      </p>
    </div>

    <div className="text-right">
      <p className="text-2xl font-black text-green-700">
        {posterVerificationCounts.total > 0
          ? `${(
              (posterVerificationCounts.attached /
                posterVerificationCounts.total) *
              100
            ).toFixed(1)}%`
          : '0.0%'}
      </p>

      <p className="text-xs font-medium text-gray-500">
        Verified Installation Rate
      </p>
    </div>
  </div>
)}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
  <div>
    <p className="text-sm font-semibold text-gray-600">
      Solar Mitra Results
    </p>

    <p className="mt-1 text-2xl font-black text-gray-900">
      {filteredMitras.length}
      <span className="ml-2 text-sm font-medium text-gray-500">
        of {mitras.length} Solar Mitras
      </span>
    </p>
  </div>

  <p className="text-xs font-medium text-gray-500">
    Count updates automatically with selected filters
  </p>
</div>

<div className="mt-5 grid gap-4 lg:grid-cols-2">
  {/* Small Standee controls */}
  <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
    <p className="mb-3 text-sm font-black text-orange-900">
      Small Standee (4 × 6 inches)
    </p>


<div className="mb-3 flex flex-wrap gap-2">
  <span className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800">
    Pending: {
      filteredMitras.filter(
        (item) =>
          (item.standeePrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      ).length
    }
  </span>

  <span className="rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
    Printed: {
      filteredMitras.filter(
        (item) => item.standeePrintingStatus === 'PRINTED',
      ).length
    }
  </span>
</div>


    <div className="flex flex-wrap items-center gap-2">
           <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
  setSelectedStandeeMitraIds(
    filteredMitras
      .filter(
        (item) =>
          (item.standeePrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      )
      .slice(0, 50)
      .map((item) => item.id),
  )
}
        className="rounded-lg border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-orange-900 disabled:opacity-50"
      >
        Select Next 50 Pending
      </button>

      <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
  setSelectedStandeeMitraIds(
    filteredMitras
      .filter(
        (item) =>
          (item.standeePrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      )
      .slice(0, 100)
      .map((item) => item.id),
  )
}
        className="rounded-lg border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-orange-900 disabled:opacity-50"
      >
        Select Next 100 Pending
      </button>

      <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
          setSelectedStandeeMitraIds(
            filteredMitras.map((item) => item.id),
          )
        }
        className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        Select All Filtered ({filteredMitras.length})
      </button>

      <button
        type="button"
        disabled={selectedStandeeMitraIds.length === 0}
        onClick={() => setSelectedStandeeMitraIds([])}
        className="rounded-lg border border-orange-300 bg-white px-3 py-2 text-xs font-bold text-orange-900 disabled:opacity-50"
      >
        Clear Selection
      </button>
    </div>

    <p className="mt-3 text-sm font-semibold text-orange-900">
      Selected: {selectedStandeeMitraIds.length}
    </p>


    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={
          !canPerformMitraAction('UPDATE_PRINTING') ||
          selectedStandeeMitraIds.length === 0 ||
          updatingBulkPrinting
        }
        onClick={() =>
          void updateBulkPrintingStatus(
            'STANDEE',
            'PRINTED',
          )
        }
        className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {updatingBulkPrinting
          ? 'Updating...'
          : `Mark Selected as Printed (${selectedStandeeMitraIds.length})`}
      </button>

      <button
        type="button"
        disabled={
          !canPerformMitraAction('UPDATE_PRINTING') ||
          selectedStandeeMitraIds.length === 0 ||
          updatingBulkPrinting
        }
        onClick={() =>
          void updateBulkPrintingStatus(
            'STANDEE',
            'UNPRINTED',
          )
        }
        className="rounded-lg border border-orange-400 bg-white px-3 py-2 text-xs font-bold text-orange-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Reset Selected to Unprinted
      </button>
    </div>


    <button
      type="button"
      disabled={selectedStandeeMitraIds.length === 0}
      onClick={() =>
  void downloadSelectedStandeePdfs('SMALL_STANDEE')
}
      className="mt-3 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
    >
      Download / Share Selected Standees
      {' '}({selectedStandeeMitraIds.length})
    </button>
  </div>

  {/* Blank Poster (11 × 17) controls */}
  <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
    <p className="mb-3 text-sm font-black text-blue-900">
      Blank Poster (11 × 17 inches)
    </p>


<div className="mb-3 flex flex-wrap gap-2">
  <span className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold text-amber-800">
    Pending: {
      filteredMitras.filter(
        (item) =>
          (item.posterPrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      ).length
    }
  </span>

  <span className="rounded-lg border border-emerald-300 bg-emerald-100 px-3 py-1.5 text-xs font-bold text-emerald-800">
    Printed: {
      filteredMitras.filter(
        (item) => item.posterPrintingStatus === 'PRINTED',
      ).length
    }
  </span>
</div>


    <div className="flex flex-wrap items-center gap-2">
            <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
  setSelectedPosterQrMitraIds(
    filteredMitras
      .filter(
        (item) =>
          (item.posterPrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      )
      .slice(0, 50)
      .map((item) => item.id),
  )
}
        className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-900 disabled:opacity-50"
      >
        Select Next 50 Pending
      </button>

      <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
  setSelectedPosterQrMitraIds(
    filteredMitras
      .filter(
        (item) =>
          (item.posterPrintingStatus || 'UNPRINTED') ===
          'UNPRINTED',
      )
      .slice(0, 100)
      .map((item) => item.id),
  )
}
        className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-900 disabled:opacity-50"
      >
        Select Next 100 Pending
      </button>

      <button
        type="button"
        disabled={filteredMitras.length === 0}
        onClick={() =>
          setSelectedPosterQrMitraIds(
            filteredMitras.map((item) => item.id),
          )
        }
        className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"
      >
        Select All Filtered ({filteredMitras.length})
      </button>

      <button
        type="button"
        disabled={selectedPosterQrMitraIds.length === 0}
        onClick={() => setSelectedPosterQrMitraIds([])}
        className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-900 disabled:opacity-50"
      >
        Clear Selection
      </button>
    </div>

    <p className="mt-3 text-sm font-semibold text-blue-900">
      Selected: {selectedPosterQrMitraIds.length}
    </p>


    <div className="mt-3 flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={
          !canPerformMitraAction('UPDATE_PRINTING') ||
          selectedPosterQrMitraIds.length === 0 ||
          updatingBulkPrinting
        }
        onClick={() =>
          void updateBulkPrintingStatus(
            'POSTER',
            'PRINTED',
          )
        }
        className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {updatingBulkPrinting
          ? 'Updating...'
          : `Mark Selected as Printed (${selectedPosterQrMitraIds.length})`}
      </button>

      <button
        type="button"
        disabled={
          !canPerformMitraAction('UPDATE_PRINTING') ||
          selectedPosterQrMitraIds.length === 0 ||
          updatingBulkPrinting
        }
        onClick={() =>
          void updateBulkPrintingStatus(
            'POSTER',
            'UNPRINTED',
          )
        }
        className="rounded-lg border border-blue-400 bg-white px-3 py-2 text-xs font-bold text-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        Reset Selected to Unprinted
      </button>
    </div>


    <button
  type="button"
  disabled={selectedPosterQrMitraIds.length === 0}
  onClick={() =>
    void downloadSelectedStandeePdfs('POSTER_QR_INSERT')
  }
  className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
>
  🖨️ Download / Share Selected Blank Posters
  {' '}({selectedPosterQrMitraIds.length})
</button>
  </div>
</div>

{filteredMitras.length > 0 && (
  <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2">
    <p className="text-xs font-medium text-gray-600">
      Showing{' '}
      <span className="font-bold text-gray-900">
        {(
          (currentMitraPage - 1) *
            MITRA_PAGE_SIZE +
          1
        ).toLocaleString('en-IN')}
        {' – '}
        {Math.min(
          currentMitraPage * MITRA_PAGE_SIZE,
          filteredMitras.length,
        ).toLocaleString('en-IN')}
      </span>
      {' of '}
      <span className="font-bold text-gray-900">
        {filteredMitras.length.toLocaleString('en-IN')}
      </span>
      {' Solar Mitras'}
    </p>

    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={currentMitraPage === 1}
        onClick={() => setMitraPage(1)}
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        First
      </button>

      <button
        type="button"
        disabled={currentMitraPage === 1}
        onClick={() =>
          setMitraPage(currentMitraPage - 1)
        }
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        ‹ Previous
      </button>

      <span className="px-2 text-xs font-bold text-gray-700">
        {currentMitraPage} / {mitraTotalPages}
      </span>

      <button
        type="button"
        disabled={
          currentMitraPage >= mitraTotalPages
        }
        onClick={() =>
          setMitraPage(currentMitraPage + 1)
        }
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next ›
      </button>

      <button
        type="button"
        disabled={
          currentMitraPage >= mitraTotalPages
        }
        onClick={() =>
          setMitraPage(mitraTotalPages)
        }
        className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Last
      </button>
    </div>
  </div>
)}

<div
  id="mitra-card-list"
  className="mt-5 grid scroll-mt-4 gap-4 xl:grid-cols-2"
>
  {paginatedMitras.map(
    (item) => (
      <div
        key={item.id}
        className={`rounded-2xl border p-5 ${
          isPosterInstallationOverdue(item)
            ? 'border-red-400 bg-red-50/50'
            : 'border-gray-200'
        }`}
      >

        {isPosterInstallationOverdue(item) && (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-300 bg-red-100 px-3 py-3">
    <div className="flex items-center gap-2">
      <span className="relative flex h-3 w-3">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
        <span className="relative inline-flex h-3 w-3 rounded-full bg-red-600" />
      </span>

      <div>
        <p className="text-sm font-black text-red-800">
          QR Poster Installation Overdue
        </p>

        <p className="mt-1 text-xs font-medium text-red-700">
          Poster verification incomplete
        </p>
      </div>
    </div>

    <div className="text-right">
      <p className="text-lg font-black text-red-800">
        {Math.floor(
          dayjs(posterTrackingNow).diff(
            dayjs(item.createdAt),
            'hour',
            true,
          ) / 24,
        )} days
      </p>

      <p className="text-xs font-semibold text-red-700">
        Since creation
      </p>
    </div>
  </div>
)}

        <div className="mb-4 grid gap-2 sm:grid-cols-2">
  {/* Small branded standee selection */}
  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-orange-200 bg-orange-50 px-3 py-3">
    <input
      type="checkbox"
      checked={selectedStandeeMitraIds.includes(item.id)}
      onChange={(event) => {
        const checked = event.target.checked;

        setSelectedStandeeMitraIds((previous) =>
          checked
            ? previous.includes(item.id)
              ? previous
              : [...previous, item.id]
            : previous.filter((id) => id !== item.id),
        );
      }}
      className="h-4 w-4 accent-orange-600"
    />

    <span className="text-xs font-bold text-orange-900">
      Small Standee (4 × 6)
    </span>
  </label>

  {/* Blank Poster selection */}
  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-3 py-3">
    <input
      type="checkbox"
      checked={selectedPosterQrMitraIds.includes(item.id)}
      onChange={(event) => {
        const checked = event.target.checked;

        setSelectedPosterQrMitraIds((previous) =>
          checked
            ? previous.includes(item.id)
              ? previous
              : [...previous, item.id]
            : previous.filter((id) => id !== item.id),
        );
      }}
      className="h-4 w-4 accent-blue-600"
    />

    <span className="text-xs font-bold text-blue-900">
      Blank Poster (11 × 17)
    </span>
  </label>
</div>

        <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-gray-900">
                          {item.name}
                        </h3>

                        <StatusBadge
                          value={
                            item.status
                          }
                        />
                      </div>

                      {item.businessName && (
                        <p className="mt-1 font-semibold text-gray-600">
                          {
                            item.businessName
                          }
                        </p>
                      )}

                      <p className="mt-1 text-sm font-bold text-blue-700">
  Solar Mitra ID: #{item.id}
</p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        openEditMitra(
                          item,
                        )
                      }
                      className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Phone
                      </p>
                      <p className="font-semibold text-gray-800">
                        {
                          item.primaryPhone
                        }
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Location
                      </p>
                      <p className="font-semibold text-gray-800">
                        {[
                          item.area,
                          item.city,
                          item.state,
                        ]
                          .filter(Boolean)
                          .join(', ') ||
                          '—'}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Solar Mitra Manager
                      </p>
                      <p className="font-semibold text-gray-800">
                        {item.franchiseManagerName ||
                          'Not assigned'}
                      </p>
                    </div>

                    {canFilterByCreator && (
  <div>
    <p className="text-xs font-semibold text-gray-400">
      Created By
    </p>

    <p className="font-semibold text-gray-800">
      {item.createdByName ||
        '—'}
    </p>

    {item.createdByRole && (
  <p className="mt-0.5 text-xs text-gray-500">
    {getRoleDisplayName(
      item.createdByRole,
    )}
  </p>
)}

    {item.createdAt && (
      <p className="mt-0.5 text-xs text-gray-400">
        {formatDate(
          item.createdAt,
        )}
      </p>
    )}
  </div>
)}

                    

                    {!isSolarMitraOnly && (
<>
<div>
  <p className="text-xs font-semibold text-gray-400">
    Payout
  </p>
                      <p className="font-semibold text-gray-800">
                        {item.payoutAmountOverride !==
                          null &&
                        item.payoutAmountOverride !==
                          undefined
                          ? `${money(
                              item.payoutAmountOverride,
                            )} override`
                          : `${money(
                              settings?.defaultPayoutAmount,
                            )} default`}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-gray-400">
                        Payment Milestone
                      </p>
                      <p className="font-semibold text-gray-800">
                        {item.requiredPaymentPercentageOverride !==
                          null &&
                        item.requiredPaymentPercentageOverride !==
                          undefined
                          ? `${item.requiredPaymentPercentageOverride}% override`
                          : `${Number(
                              settings?.requiredProjectPaymentPercentage ||
                                0,
                            )}% default`}
                      </p>
                      </div>
                    </>
                    )}
                  </div>

<div className="mt-4 grid gap-3 sm:grid-cols-2">
  {/* Shop Status */}
  <div className="rounded-xl border border-green-200 bg-green-50/40 p-3">
    <p className="text-xs font-bold text-gray-700">
      🏪 Shop Status
    </p>

    <div className="mt-2">
      <StatusBadge
        value={item.shopStatus || 'NOT_SET'}
      />
    </div>

    {(isOwner || isFranchiseHead) && canPerformMitraAction('UPDATE_SHOP_STATUS') ? (
      <select
        value={item.shopStatus || 'NOT_SET'}
        disabled={updatingMitraStatusId !== null}
        onChange={(event) =>
          updateMitraShopStatus(
            item,
            event.target.value,
          )
        }
        className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
      >
        <option value="NOT_SET" disabled>
          Not Set — Pending Verification
        </option>
        <option value="WITH_SHOP">
          With Shop — दुकान है
        </option>
        <option value="WITHOUT_SHOP">
          Without Shop — दुकान नहीं है
        </option>
      </select>
    ) : (
      <p className="mt-3 text-xs text-gray-500">
        Managed by Solar Mitra Head
      </p>
    )}
  </div>

  {/* Calling Interest Verification */}
  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
    <p className="text-xs font-bold text-gray-700">
      📞 Calling Verification
    </p>

    <div className="mt-2">
      <StatusBadge
        value={item.interestStatus || 'PENDING'}
      />
    </div>

    <select
      value={item.interestStatus || 'PENDING'}
            disabled={
        (!isOwner && !isFranchiseHead) ||
        !canPerformMitraAction('UPDATE_INTEREST') ||
        updatingMitraStatusId !== null
      }
      onChange={(event) =>
        updateMitraVerificationStatus(
          item,
          'interestStatus',
          event.target.value,
        )
      }
      className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
    >
      <option value="PENDING" disabled>
        Pending Verification
      </option>
      <option value="INTERESTED">
        Interested
      </option>
      <option value="NOT_INTERESTED">
        Not Interested
      </option>
    </select>

    {item.interestStatus === 'NOT_INTERESTED' && (
  <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
    <p className="text-xs font-bold text-red-700">
      Reason for Not Interested
    </p>

    <p className="mt-1 whitespace-pre-wrap break-words text-sm text-red-900">
      {item.interestReason?.trim() ||
        'Reason not recorded (older verification).'}
    </p>
  </div>
)}

        {item.interestUpdatedAt && (
      <p className="mt-2 text-xs text-gray-500">
        Updated by{' '}
        {item.interestUpdatedByName ||
          `User #${item.interestUpdatedBy || '—'}`}
        {' • '}
        {formatDate(item.interestUpdatedAt)}
      </p>
    )}
  </div>

  {/* Solar Mitra Approval */}
  {item.interestStatus === 'INTERESTED' && (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
      <p className="text-xs font-bold text-gray-700">
        Solar Mitra Approval
      </p>

      <div className="mt-2">
        <StatusBadge value={item.approvalStatus || 'PENDING'} />
      </div>

      {(isOwner || isFranchiseHead) &&
        canPerformMitraAction('UPDATE_APPROVAL') &&
        (item.approvalStatus || 'PENDING') === 'PENDING' && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={updatingMitraStatusId !== null}
              onClick={() =>
                updateMitraApprovalStatus(item, 'APPROVED')
              }
              className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              Approve
            </button>

            <button
              type="button"
              disabled={updatingMitraStatusId !== null}
              onClick={() =>
                updateMitraApprovalStatus(item, 'REJECTED')
              }
              className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        )}

      {(item.approvalStatus === 'REJECTED' ||
  (item.approvalStatus === 'PENDING' &&
    !!item.approvalResubmittedAt)) &&
  !!item.approvalReason?.trim() && (
    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
      <p className="text-xs font-bold text-red-700">
        {item.approvalStatus === 'REJECTED'
          ? 'Rejection Reason'
          : 'Previous Rejection Reason'}
      </p>

      <p className="mt-1 whitespace-pre-wrap break-words text-sm text-red-900">
        {item.approvalReason}
      </p>

      {item.approvalStatus === 'REJECTED' ? (
        <p className="mt-2 text-xs text-red-700">
          Correct the Solar Mitra details and save to resubmit for approval.
        </p>
      ) : (
        <p className="mt-2 text-xs text-indigo-700">
          Corrected details submitted. Awaiting approval review.
        </p>
      )}
    </div>
)}

      {item.approvalUpdatedAt && (
        <p className="mt-2 text-xs text-gray-500">
          Reviewed by{' '}
          {item.approvalUpdatedByName ||
            `User #${item.approvalUpdatedBy || '—'}`}
          {' • '}
          {formatDate(item.approvalUpdatedAt)}
        </p>
      )}

      {item.approvalResubmittedAt &&
        item.approvalStatus === 'PENDING' && (
          <p className="mt-2 text-xs text-indigo-700">
            Corrected and resubmitted on{' '}
            {formatDate(item.approvalResubmittedAt)}
          </p>
        )}
    </div>
  )}

  {/* Independent Standee and Poster Printing */}
<div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-2">

  {/* Small Standee */}
  <div className="rounded-xl border border-orange-200 bg-orange-50/40 p-3">
    <p className="text-xs font-bold text-gray-700">
      🖨️ Small Standee (4 × 6)
    </p>

    <div className="mt-2">
      <StatusBadge
        value={item.standeePrintingStatus || 'UNPRINTED'}
      />
    </div>

    {(isOwner || isFranchiseHead) && canPerformMitraAction('UPDATE_PRINTING') ? (
      <select
        value={item.standeePrintingStatus || 'UNPRINTED'}
        disabled={
          updatingIndividualPrintingId !== null ||
          updatingBulkPrinting
        }
        onChange={(event) =>
          void updateIndividualPrintingStatus(
            item,
            'STANDEE',
            event.target.value as 'PRINTED' | 'UNPRINTED',
          )
        }
        className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
      >
        <option value="UNPRINTED">Unprinted</option>
        <option value="PRINTED">Printed</option>
      </select>
    ) : (
      <p className="mt-3 text-xs text-gray-500">
        Managed by Solar Mitra Head
      </p>
    )}
  </div>

  {/* Blank Poster */}
  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-3">
    <p className="text-xs font-bold text-gray-700">
      🖨️ Blank Poster (11 × 17)
    </p>

    <div className="mt-2">
      <StatusBadge
        value={item.posterPrintingStatus || 'UNPRINTED'}
      />
    </div>

    {(isOwner || isFranchiseHead) && canPerformMitraAction('UPDATE_PRINTING') ? (
      <select
        value={item.posterPrintingStatus || 'UNPRINTED'}
        disabled={
          updatingIndividualPrintingId !== null ||
          updatingBulkPrinting
        }
        onChange={(event) =>
          void updateIndividualPrintingStatus(
            item,
            'POSTER',
            event.target.value as 'PRINTED' | 'UNPRINTED',
          )
        }
        className="mt-3 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
      >
        <option value="UNPRINTED">Unprinted</option>
        <option value="PRINTED">Printed</option>
      </select>
    ) : (
      <p className="mt-3 text-xs text-gray-500">
        Managed by Solar Mitra Head
      </p>
    )}
  </div>

</div>
</div>

{/* Collection Details */}
<div className="mt-4 rounded-xl border border-teal-200 bg-teal-50/30 p-3">

  <div className="flex flex-wrap items-center justify-between gap-2">
    <p className="text-sm font-bold text-gray-800">
      📦 Collection Details
    </p>

    <span
      className={`rounded-full border px-3 py-1 text-xs font-bold ${
        item.collectionStatus === 'COLLECTED'
          ? 'border-green-200 bg-green-100 text-green-800'
          : item.collectionStatus === 'NOT_COLLECTED'
            ? 'border-red-200 bg-red-100 text-red-800'
            : 'border-gray-300 bg-gray-100 text-gray-600'
      }`}
    >
      {item.collectionStatus === 'COLLECTED'
        ? 'Collected'
        : item.collectionStatus === 'NOT_COLLECTED'
          ? 'Not Collected'
          : 'Not Marked'}
    </span>
  </div>

  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">

    {/* Collection Status */}
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white p-3">
      <p className="text-xs font-semibold text-gray-500">
        Collection Status
      </p>

      {canUpdateCollectionStatus ? (
        <select
          value={
            collectionEditingMitraId === item.id
              ? 'COLLECTED'
              : item.collectionStatus || 'NOT_MARKED'
          }
          disabled={updatingCollectionMitraId !== null}
          onChange={(event) =>
            void updateMitraCollectionStatus(
              item,
              event.target.value as
                | 'COLLECTED'
                | 'NOT_COLLECTED'
                | 'NOT_MARKED',
            )
          }
          className="mt-2 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50"
        >
          <option value="NOT_MARKED">Not Marked</option>
          <option value="COLLECTED">Collected</option>
          <option value="NOT_COLLECTED">Not Collected</option>
        </select>
      ) : (
        <p className="mt-2 text-sm font-bold text-gray-800">
          {item.collectionStatus === 'COLLECTED'
            ? 'Collected'
            : item.collectionStatus === 'NOT_COLLECTED'
              ? 'Not Collected'
              : 'Not Marked'}
        </p>
      )}
    </div>

    {/* Actual Collector */}
    <div className="min-w-0 rounded-lg border border-gray-200 bg-white p-3">
      <p className="text-xs font-semibold text-gray-500">
        Collected By
      </p>

      <p className="mt-2 break-words text-sm font-bold text-gray-900">
        {item.collectionStatus === 'COLLECTED'
          ? item.collectionCollectorName ||
            'Collector Not Recorded'
          : '—'}
      </p>

      {item.collectionStatus === 'COLLECTED' &&
        item.collectionCollectorType && (
          <p className="mt-1 text-xs text-gray-500">
            {item.collectionCollectorType === 'CRM_USER'
              ? 'CRM User'
              : 'Manually Entered'}
          </p>
        )}

      {canUpdateCollectionStatus &&
        item.collectionStatus === 'COLLECTED' &&
        collectionEditingMitraId !== item.id && (
          <button
            type="button"
            disabled={updatingCollectionMitraId !== null}
            onClick={() =>
              void openCollectionCollectorEditor(item)
            }
            className="mt-2 text-xs font-bold text-teal-700 hover:underline disabled:opacity-50"
          >
            {item.collectionCollectorName
              ? '✏️ Edit Collector'
              : '+ Add Collector'}
          </button>
        )}
    </div>

  </div>

  {/* Collector Selection Editor */}
  {canUpdateCollectionStatus &&
    collectionEditingMitraId === item.id && (
      <div className="mt-3 rounded-xl border border-teal-300 bg-white p-3">

        <p className="text-sm font-bold text-gray-800">
          Who collected the material?
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2">

          <button
            type="button"
            disabled={updatingCollectionMitraId !== null}
            onClick={() =>
              setCollectionCollectorType('CRM_USER')
            }
            className={`rounded-lg border px-3 py-2 text-xs font-bold ${
              collectionCollectorType === 'CRM_USER'
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-gray-300 bg-white text-gray-600'
            }`}
          >
            Select CRM User
          </button>

          <button
            type="button"
            disabled={updatingCollectionMitraId !== null}
            onClick={() =>
              setCollectionCollectorType('MANUAL')
            }
            className={`rounded-lg border px-3 py-2 text-xs font-bold ${
              collectionCollectorType === 'MANUAL'
                ? 'border-teal-600 bg-teal-600 text-white'
                : 'border-gray-300 bg-white text-gray-600'
            }`}
          >
            Enter Name Manually
          </button>

        </div>

        {collectionCollectorType === 'CRM_USER' ? (
          <div className="mt-3">

            <input
              type="text"
              value={collectionCollectorSearch}
              disabled={updatingCollectionMitraId !== null}
              onChange={(event) =>
                setCollectionCollectorSearch(
                  event.target.value,
                )
              }
              placeholder="Search user by name or ID..."
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />

            {loadingCollectionCollectors ? (
              <p className="mt-3 text-xs text-gray-500">
                Loading CRM users...
              </p>
            ) : (
              <div className="mt-2 max-h-44 overflow-y-auto rounded-lg border border-gray-200">

                {collectionCollectorOptions
                  .filter((option) => {
                    const search =
                      collectionCollectorSearch
                        .trim()
                        .toLowerCase();

                    return (
                      !search ||
                      option.name
                        .toLowerCase()
                        .includes(search) ||
                      String(option.id).includes(search)
                    );
                  })
                  .slice(0, 100)
                  .map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      disabled={
                        updatingCollectionMitraId !== null
                      }
                      onClick={() => {
                        setCollectionCollectorUserId(
                          option.id,
                        );
                        setCollectionCollectorName(
                          option.name,
                        );
                      }}
                      className={`flex w-full items-center justify-between gap-2 border-b border-gray-100 px-3 py-2 text-left text-sm last:border-b-0 ${
                        collectionCollectorUserId === option.id
                          ? 'bg-teal-100 font-bold text-teal-800'
                          : 'bg-white text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="break-words">
                        {option.name}
                      </span>

                      <span className="shrink-0 text-xs text-gray-500">
                        {collectionCollectorUserId === option.id
                          ? '✓ '
                          : ''}
                        #{option.id}
                      </span>
                    </button>
                  ))}

                {!collectionCollectorOptions.some(
                  (option) => {
                    const search =
                      collectionCollectorSearch
                        .trim()
                        .toLowerCase();

                    return (
                      !search ||
                      option.name
                        .toLowerCase()
                        .includes(search) ||
                      String(option.id).includes(search)
                    );
                  },
                ) && (
                  <p className="p-3 text-xs text-gray-500">
                    No matching CRM users found.
                  </p>
                )}

              </div>
            )}

            {collectionCollectorUserId !== null && (
              <div className="mt-2 rounded-lg bg-teal-50 p-2 text-xs font-semibold text-teal-800">
                Selected:{' '}
                {collectionCollectorOptions.find(
                  (option) =>
                    option.id === collectionCollectorUserId,
                )?.name || collectionCollectorName}
              </div>
            )}

          </div>
        ) : (
          <div className="mt-3">
            <label className="text-xs font-semibold text-gray-600">
              Collector's Full Name
            </label>

            <input
              type="text"
              value={collectionCollectorName}
              maxLength={150}
              disabled={updatingCollectionMitraId !== null}
              onChange={(event) =>
                setCollectionCollectorName(
                  event.target.value,
                )
              }
              placeholder="Enter collector's full name"
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-teal-500"
            />
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">

          <button
            type="button"
            disabled={
              updatingCollectionMitraId !== null ||
              (
                collectionCollectorType === 'CRM_USER'
                  ? loadingCollectionCollectors ||
                    !collectionCollectorOptions.some(
                      (option) =>
                        option.id === collectionCollectorUserId,
                    )
                  : !collectionCollectorName.trim()
              )
            }
            onClick={() =>
              void saveMitraCollectionCollector(item)
            }
            className="rounded-lg bg-teal-600 px-3 py-2 text-sm font-bold text-white hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {updatingCollectionMitraId === item.id
              ? 'Saving...'
              : 'Save Collection'}
          </button>

          <button
            type="button"
            disabled={updatingCollectionMitraId !== null}
            onClick={() =>
              setCollectionEditingMitraId(null)
            }
            className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>

        </div>

      </div>
    )}

  {updatingCollectionMitraId === item.id &&
    collectionEditingMitraId !== item.id && (
      <p className="mt-2 text-xs font-medium text-gray-500">
        Updating collection status...
      </p>
    )}

  {/* Existing Collection Update Information */}
  {item.collectionUpdatedAt && (
    <div className="mt-3 flex flex-wrap justify-between gap-2 border-t border-teal-100 pt-2 text-[11px] text-gray-500">

      {item.collectionUpdatedByName && (
        <span>
          Updated by: {item.collectionUpdatedByName}
        </span>
      )}

      <span>
        {dayjs(item.collectionUpdatedAt).format(
          'DD MMM YYYY, hh:mm A',
        )}
      </span>

    </div>
  )}

</div>

                  {item.address && (
                    <div className="mt-4 rounded-xl bg-gray-50 p-3">
                      <p className="text-xs font-semibold text-gray-400">
                        Address
                      </p>
                      <p className="mt-1 text-sm text-gray-700">
                        {item.address}
                      </p>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">

                    <button
  type="button"
  onClick={() =>
    callMitra(item)
  }
  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700"
>
  📞 Call
</button>

<button
  type="button"
  onClick={() =>
    navigateToMitra(item)
  }
  className="rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
>
  📍 Navigate
</button>
                    <button
  type="button"
  onClick={() =>
    openQr(item)
  }
  className="rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white"
>
  Show QR
</button>

<button
  type="button"
  disabled={!item.publicReferralToken}
  onClick={() =>
    void downloadStandeePdf(item, 'SMALL_STANDEE')
  }
  className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
>
  🖨️ Small Standee PDF (4 × 6)
</button>

<button
  type="button"
  disabled={!item.publicReferralToken}
  onClick={() =>
    void downloadStandeePdf(item, 'POSTER_QR_INSERT')
  }
  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
>
  🖨️ Blank Poster PDF (11 × 17)
</button>

                    <button
  type="button"
  onClick={() => setViewingBankMitra(item)}
  className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-bold text-indigo-700"
>
  🏦 Bank Details
</button>

<button
  type="button"
  onClick={() => setViewingPosterMitra(item)}
  className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700"
>
  📷 Poster Photo
</button>

                    <button
                      type="button"
                      onClick={() =>
                        copyReferralLink(
                          item,
                        )
                      }
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700"
                    >
                      Copy Referral Link
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReferralForm({
                          ...emptyReferralForm,
                          solarMitraId:
                            String(
                              item.id,
                            ),
                        });

                        setReferralMitraSearch(
                          item.businessName
                            ? `${item.name} — ${item.businessName}`
                            : item.name,
                        );

                        setShowReferralModal(
                          true,
                        );
                      }}
                      className="rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-700"
                    >
                      Add Referral
                    </button>
                  </div>
                </div>
              ),
            )}

            {!filteredMitras.length && (
              <div className="col-span-full py-12 text-center text-sm text-gray-500">
                No Solar Mitras found.
              </div>
            )}

            {mitraTotalPages > 1 && (
  <div className="col-span-full flex flex-wrap items-center justify-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3">
    <button
      type="button"
      disabled={currentMitraPage === 1}
      onClick={() => {
        setMitraPage(currentMitraPage - 1);

        document
          .getElementById('mitra-card-list')
          ?.scrollIntoView({
            behavior: 'instant',
            block: 'start',
          });
      }}
      className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      ‹ Previous
    </button>

    <span className="text-xs font-bold text-gray-700">
      Page {currentMitraPage} of {mitraTotalPages}
    </span>

    <button
      type="button"
      disabled={currentMitraPage >= mitraTotalPages}
      onClick={() => {
        setMitraPage(currentMitraPage + 1);

        document
          .getElementById('mitra-card-list')
          ?.scrollIntoView({
            behavior: 'instant',
            block: 'start',
          });
      }}
      className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      Next ›
    </button>
  </div>
)}
          </div>
        </div>
      )}

      {showCollectionReport &&
      (isOwner || userRoles.includes('FRANCHISE_HEAD')) && (
  <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3 sm:p-6">

    <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">

      {/* Report Header */}
      <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-teal-50 px-4 py-4 sm:px-6">

        <div>
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">
            📊 Solar Mitra Collection Report
          </h2>

          <p className="mt-1 text-xs text-gray-500">
            Collector-wise material collection summary
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowCollectionReport(false)}
          aria-label="Close collection report"
          className="shrink-0 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-bold text-gray-600 hover:bg-gray-100"
        >
          ✕
        </button>

      </div>

      <div className="overflow-y-auto p-4 sm:p-6">

        {/* Summary Cards */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">

          <div className="rounded-xl border border-blue-200 bg-blue-50 p-4">
            <p className="text-xs font-bold text-blue-700">
              Total Solar Mitras
            </p>
            <p className="mt-2 text-2xl font-bold text-blue-900">
              {collectionReport.total.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="rounded-xl border border-green-200 bg-green-50 p-4">
            <p className="text-xs font-bold text-green-700">
              Collected
            </p>
            <p className="mt-2 text-2xl font-bold text-green-900">
              {collectionReport.collected.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-xs font-bold text-red-700">
              Not Collected
            </p>
            <p className="mt-2 text-2xl font-bold text-red-900">
              {collectionReport.notCollected.toLocaleString('en-IN')}
            </p>
          </div>

          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs font-bold text-gray-600">
              Not Marked
            </p>
            <p className="mt-2 text-2xl font-bold text-gray-900">
              {collectionReport.notMarked.toLocaleString('en-IN')}
            </p>
          </div>

        </div>

        {/* Collection Progress */}
        <div className="mt-4 rounded-xl border border-gray-200 p-4">

          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-gray-700">
              Overall Collection Progress
            </p>

            <p className="text-sm font-bold text-teal-700">
              {collectionReport.total
                ? (
                    (collectionReport.collected /
                      collectionReport.total) *
                    100
                  ).toFixed(1)
                : '0.0'}
              %
            </p>
          </div>

          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-gray-100">

            <div
              className="bg-green-500"
              style={{
                width: `${
                  collectionReport.total
                    ? (collectionReport.collected /
                        collectionReport.total) *
                      100
                    : 0
                }%`,
              }}
            />

            <div
              className="bg-red-400"
              style={{
                width: `${
                  collectionReport.total
                    ? (collectionReport.notCollected /
                        collectionReport.total) *
                      100
                    : 0
                }%`,
              }}
            />

          </div>

        </div>

        {/* Collector-wise Report */}
        <div className="mt-6">

          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">

            <div>
              <h3 className="text-base font-bold text-gray-900">
                Collector-wise Summary
              </h3>

              <p className="mt-1 text-xs text-gray-500">
                Number of Solar Mitras collected by each person
              </p>
            </div>

            <button
              type="button"
              disabled={collectionReport.collectors.length === 0}
              onClick={() => {
                const escapeCsv = (value: unknown) => {
                  let text = String(value ?? '');

                  if (/^[\s]*[=+\-@]/.test(text)) {
                    text = "'" + text;
                  }

                  return `"${text.replace(/"/g, '""')}"`;
                };

                const rows = [
                  [
                    'Collector Name',
                    'Collector Type',
                    'CRM User ID',
                    'Total Collected',
                  ],
                  ...collectionReport.collectors.map(
                    (collector) => [
                      collector.name,
                      collector.type === 'CRM_USER'
                        ? 'CRM User'
                        : collector.type === 'MANUAL'
                          ? 'Manual'
                          : 'Not Recorded',
                      collector.userId ?? '',
                      collector.count,
                    ],
                  ),
                  [
                    'TOTAL',
                    '',
                    '',
                    collectionReport.collected,
                  ],
                ];

                const csv = rows
                  .map((row) =>
                    row.map(escapeCsv).join(','),
                  )
                  .join('\r\n');

                const blob = new Blob(
                  ['\uFEFF', csv],
                  {
                    type: 'text/csv;charset=utf-8;',
                  },
                );

                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');

                link.href = url;
                link.download =
                  `solar-mitra-collection-report-${dayjs().format('YYYY-MM-DD')}.csv`;

                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);

                setTimeout(() => {
                  URL.revokeObjectURL(url);
                }, 1000);
              }}
              className="rounded-lg bg-green-600 px-4 py-2 text-xs font-bold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              ↓ Download Report CSV
            </button>

          </div>

          <div className="overflow-x-auto rounded-xl border border-gray-200">

            <table className="w-full min-w-[480px] text-left text-sm">

              <thead className="bg-gray-100 text-xs font-bold text-gray-600">
                <tr>
                  <th className="px-4 py-3">S.No.</th>
                  <th className="px-4 py-3">Collected By</th>
                  <th className="px-4 py-3">Collector Type</th>
                  <th className="px-4 py-3 text-right">
                    Total Collected
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">

                {collectionReport.collectors.map(
                  (collector, index) => (
                    <tr
                      key={collector.key}
                      className={
                        collector.type === 'NOT_RECORDED'
                          ? 'bg-amber-50'
                          : 'hover:bg-gray-50'
                      }
                    >

                      <td className="px-4 py-3 text-gray-500">
                        {index + 1}
                      </td>

                      <td className="px-4 py-3">

                        <p className="font-bold text-gray-900">
                          {collector.name}
                        </p>

                        {collector.userId !== null && (
                          <p className="mt-1 text-xs text-gray-500">
                            User ID: {collector.userId}
                          </p>
                        )}

                      </td>

                      <td className="px-4 py-3">

                        <span
                          className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${
                            collector.type === 'CRM_USER'
                              ? 'bg-blue-100 text-blue-700'
                              : collector.type === 'MANUAL'
                                ? 'bg-purple-100 text-purple-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {collector.type === 'CRM_USER'
                            ? 'CRM User'
                            : collector.type === 'MANUAL'
                              ? 'Manual'
                              : 'Not Recorded'}
                        </span>

                      </td>

                      <td className="px-4 py-3 text-right">

                        <span className="text-base font-bold text-teal-700">
                          {collector.count.toLocaleString('en-IN')}
                        </span>

                      </td>

                    </tr>
                  ),
                )}

                {collectionReport.collectors.length === 0 && (
                  <tr>
                    <td
                      colSpan={4}
                      className="px-4 py-10 text-center text-sm text-gray-500"
                    >
                      No collection records available.
                    </td>
                  </tr>
                )}

              </tbody>

              <tfoot className="border-t border-teal-200 bg-teal-50">

                <tr>
                  <td
                    colSpan={3}
                    className="px-4 py-3 font-bold text-gray-900"
                  >
                    Total Collected
                  </td>

                  <td className="px-4 py-3 text-right text-lg font-bold text-teal-800">
                    {collectionReport.collected.toLocaleString('en-IN')}
                  </td>
                </tr>

              </tfoot>

            </table>

          </div>

          <p className="mt-3 text-xs leading-relaxed text-gray-500">
            Each collection represents one Solar Mitra record.
            Historical collected records without a collector name
            are shown under Collector Not Recorded.
            This report reflects current collection statuses
            and is independent of the card filters.
          </p>

        </div>

      </div>

      {/* Report Footer */}
      <div className="flex justify-end border-t border-gray-200 bg-gray-50 px-4 py-3 sm:px-6">

        <button
          type="button"
          onClick={() => setShowCollectionReport(false)}
          className="rounded-lg bg-gray-800 px-5 py-2 text-sm font-bold text-white hover:bg-gray-900"
        >
          Close Report
        </button>

      </div>

    </div>

  </div>
)}

      {activeTab === 'MEETINGS' && (
  <div className="space-y-4">
    <div className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 className="text-lg font-black text-gray-900">
            Solar Mitra Meetings
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Prospect visits, Solar Mitra follow-ups and meeting proof.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
  <button
    type="button"
    onClick={() => {
      void exportSolarMeetingsCsv('download');
    }}
    disabled={filteredMeetings.length === 0}
    className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
  >
    ↓ Download CSV
  </button>

  <button
    type="button"
    onClick={() => {
      void exportSolarMeetingsCsv('share');
    }}
    disabled={filteredMeetings.length === 0}
    className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
  >
    ↗ Share CSV
  </button>

  <button
    type="button"
    onClick={openNewMeetingModal}
    className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-orange-700"
  >
    + New Meeting / Visit
  </button>
</div>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-[1fr_220px]">
        <input
          value={meetingSearch}
          onChange={(event) =>
            setMeetingSearch(
              event.target.value,
            )
          }
          placeholder="Search person, phone, shop, area, city or Solar Mitra..."
          className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
        />

        <select
          value={meetingStatusFilter}
          onChange={(event) =>
            setMeetingStatusFilter(
              event.target.value,
            )
          }
          className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
        >
          <option value="">
            All Status
          </option>

          <option value="SCHEDULED">
            Scheduled
          </option>

          <option value="COMPLETED">
            Completed
          </option>

          <option value="CANCELLED">
            Cancelled
          </option>

          <option value="ON_HOLD">
            On Hold
          </option>
        </select>
      </div>
    </div>

    <div className="grid gap-4 xl:grid-cols-2">
      {filteredMeetings.map(
        (item) => (
          <div
            key={item.id}
            className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-lg font-black text-gray-900">
                  {item.name}
                </h3>

                {item.businessName && (
                  <p className="mt-0.5 text-sm font-semibold text-gray-600">
                    {item.businessName}
                  </p>
                )}

                <p className="mt-1 text-sm text-gray-500">
                  {item.primaryPhone}
                </p>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-xs font-black ${
                  item.status ===
                  'COMPLETED'
                    ? 'bg-emerald-100 text-emerald-700'
                    : item.status ===
                        'CANCELLED'
                      ? 'bg-red-100 text-red-700'
                      : item.status ===
                          'ON_HOLD'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-blue-100 text-blue-700'
                }`}
              >
                {item.status.replace(
                  '_',
                  ' ',
                )}
              </span>
            </div>

            <div className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs font-bold uppercase text-gray-400">
                  Meeting
                </p>

                <p className="mt-1 font-semibold text-gray-700">
                  {parseWallClockDateTime(
  item.meetingDateTime,
)?.format(
  'DD MMM YYYY, hh:mm A',
) || '—'}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold uppercase text-gray-400">
                  Solar Mitra Manager
                </p>

                <p className="mt-1 font-semibold text-gray-700">
                  {item.franchiseManagerName ||
                    '—'}
                </p>
              </div>

              {(item.area ||
                item.city) && (
                <div>
                  <p className="text-xs font-bold uppercase text-gray-400">
                    Area / City
                  </p>

                  <p className="mt-1 font-semibold text-gray-700">
                    {[
                      item.area,
                      item.city,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                </div>
              )}

              {item.nextFollowUpAt && (
                <div>
                  <p className="text-xs font-bold uppercase text-gray-400">
                    Next Follow-up
                  </p>

                  <p className="mt-1 font-semibold text-orange-700">
                    {parseWallClockDateTime(
  item.nextFollowUpAt,
)?.format(
  'DD MMM YYYY, hh:mm A',
) || '—'}
                  </p>
                </div>
              )}
            </div>

            {item.notes && (
              <div className="mt-4 rounded-xl bg-gray-50 p-3">
                <p className="text-xs font-bold uppercase text-gray-400">
                  Update / Notes
                </p>

                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-700">
                  {item.notes}
                </p>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2">
              {(item.photoUrls || [])
                .slice(0, 2)
                .map(
                  (url, index) => (
                    <a
                      key={`${item.id}-photo-${index}`}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700"
                    >
                      Photo {index + 1}
                    </a>
                  ),
                )}

              {item.audioUrl && (
                <a
                  href={item.audioUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-bold text-gray-700"
                >
                  Audio Proof
                </a>
              )}

              <button
                type="button"
                onClick={() =>
                  openEditMeeting(item)
                }
                className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-700"
              >
                View / Update
              </button>
            </div>

            {item.solarMitraId ||
            item.convertedToSolarMitra ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-center text-sm font-black text-emerald-700">
                ✓ Solar Mitra Created
                {item.solarMitraName
                  ? ` — ${item.solarMitraName}`
                  : ''}
              </div>
            ) : (
              <div className="mt-4 rounded-2xl border-2 border-orange-200 bg-orange-50 p-4">
                <p className="mb-2 text-center text-xs font-black uppercase tracking-wide text-orange-700">
                  Slide fully to create Solar Mitra
                </p>

                <input
                  type="range"
                  min="0"
                  max="100"
                  value={
                    convertingMeeting?.id ===
                    item.id
                      ? convertSliderValue
                      : 0
                  }
                  onChange={(event) => {
                    const value =
                      Number(
                        event.target.value,
                      );

                    setConvertSliderValue(
                      value,
                    );

                    if (value >= 100) {
                      openMeetingConversion(
                        item,
                      );
                    }
                  }}
                  className="h-3 w-full cursor-pointer accent-orange-600"
                />

                <div className="mt-2 flex justify-between text-xs font-black text-orange-700">
                  <span>SLIDE</span>
                  <span>
                    CREATE SOLAR MITRA →
                  </span>
                </div>
              </div>
            )}
          </div>
        ),
      )}

      {!filteredMeetings.length && (
        <div className="col-span-full rounded-2xl bg-white py-12 text-center text-sm text-gray-500 shadow-sm">
          No Solar Mitra meetings found.
        </div>
      )}
    </div>
  </div>
)}

      {canViewReferrals && activeTab === 'REFERRALS' && (
  <div className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-lg font-black text-gray-900">
          Solar Mitra Referrals
        </h2>
        <p className="text-xs text-gray-500">
          {filteredReferrals.length} referral records matching the selected filters
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            void exportSolarReferralsCsv('download');
          }}
          disabled={filteredReferrals.length === 0}
          className="rounded-xl border border-gray-300 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          ↓ Download CSV
        </button>

        <button
          type="button"
          onClick={() => {
            void exportSolarReferralsCsv('share');
          }}
          disabled={filteredReferrals.length === 0}
          className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          ↗ Share CSV
        </button>
      </div>
    </div>

    <div className="grid gap-3 lg:grid-cols-[1fr_220px_240px_auto]">
            <input
              value={referralSearch}
              onChange={(event) =>
                setReferralSearch(
                  event.target.value,
                )
              }
              placeholder={
      referrals.some((item) => item.customerDetailsRestricted)
        ? 'Search Solar Mitra name, shop or phone...'
        : 'Search customer or Solar Mitra...'
    }
              className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
            />

            <select
              value={referralStatus}
              onChange={(event) =>
                setReferralStatus(
                  event.target.value,
                )
              }
              className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
            >
              <option value="">
                All Status
              </option>
              <option value="LEAD_CREATED">
                Lead Created
              </option>
              <option value="MEETING_SCHEDULED">
                Meeting Scheduled
              </option>
              <option value="MEETING_COMPLETED">
                Meeting Completed
              </option>
              <option value="PROJECT_CREATED">
                Project Created
              </option>
              <option value="PAYOUT_ELIGIBLE">
                Payout Eligible
              </option>
              <option value="PAYOUT_PAID">
                Payout Paid
              </option>
              <option value="UNSUCCESSFUL">
                Unsuccessful
              </option>
              <option value="REJECTED">
                Rejected
              </option>
            </select>

            <div className="relative min-w-0">
  <input
    type="text"
    value={
      showReferralMitraOptions
        ? referralMitraSearch
        : referralMitraId
          ? (
              mitras.find(
                (item) =>
                  Number(item.id) ===
                  Number(referralMitraId),
              )?.name || ''
            )
          : ''
    }
    onFocus={() => {
      setReferralMitraSearch('');
      setShowReferralMitraOptions(true);
    }}
    onChange={(event) => {
      setReferralMitraSearch(event.target.value);
      setShowReferralMitraOptions(true);
    }}
    placeholder="Search Solar Mitra name, shop or phone..."
    className="w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
  />

  {referralMitraId && (
    <button
      type="button"
      onClick={() => {
        setReferralMitraId('');
        setReferralMitraSearch('');
        setShowReferralMitraOptions(false);
      }}
      className="absolute right-3 top-3 text-sm font-bold text-gray-500 hover:text-red-600"
      title="Clear selected Solar Mitra"
    >
      ✕
    </button>
  )}

  {showReferralMitraOptions && (
    <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
      <button
        type="button"
        onClick={() => {
          setReferralMitraId('');
          setReferralMitraSearch('');
          setShowReferralMitraOptions(false);
        }}
        className="w-full border-b border-gray-100 px-3 py-2 text-left text-sm font-semibold text-blue-700 hover:bg-blue-50"
      >
        All Solar Mitras
      </button>

      {mitras
        .filter((item) => {
          const search = referralMitraSearch
            .trim()
            .toLowerCase();

          return [
            item.name,
            item.businessName,
            item.primaryPhone,
          ].some((value) =>
            String(value || '')
              .toLowerCase()
              .includes(search),
          );
        })
        .map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setReferralMitraId(String(item.id));
              setReferralMitraSearch('');
              setShowReferralMitraOptions(false);
            }}
            className="w-full border-b border-gray-100 px-3 py-2 text-left hover:bg-gray-50"
          >
            <p className="text-sm font-semibold text-gray-900">
              {item.name}
            </p>

            {item.businessName && (
              <p className="text-xs text-gray-500">
                {item.businessName}
              </p>
            )}

            <p className="text-xs text-gray-400">
              {item.primaryPhone}
            </p>
          </button>
        ))}
    </div>
  )}
</div>

            <button
              type="button"
              onClick={openReferralModal}
              className="rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-bold text-white"
            >
              + Add Referral
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-end gap-3">
  <div className="flex flex-col gap-1">
    <label className="text-xs font-semibold text-gray-600">
      Referral Date Filter
    </label>
    <select
      value={referralDateFilterType}
      onChange={(event) =>
        setReferralDateFilterType(
          event.target.value as 'ALL' | 'MONTH' | 'CUSTOM',
        )
      }
      className="rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm"
    >
      <option value="ALL">All Dates</option>
      <option value="MONTH">Monthly</option>
      <option value="CUSTOM">Custom Date Range</option>
    </select>
  </div>

  {referralDateFilterType === 'MONTH' && (
    <div className="flex flex-col gap-1">
      <label className="text-xs font-semibold text-gray-600">
        Select Month
      </label>
      <input
        type="month"
        value={referralSelectedMonth}
        onChange={(event) =>
          setReferralSelectedMonth(event.target.value)
        }
        className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
      />
    </div>
  )}

  {referralDateFilterType === 'CUSTOM' && (
    <>
      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-gray-600">
          From Date
        </label>
        <input
          type="date"
          value={referralDateFrom}
          max={referralDateTo || undefined}
          onChange={(event) =>
            setReferralDateFrom(event.target.value)
          }
          className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-xs font-semibold text-gray-600">
          To Date
        </label>
        <input
          type="date"
          value={referralDateTo}
          min={referralDateFrom || undefined}
          onChange={(event) =>
            setReferralDateTo(event.target.value)
          }
          className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
        />
      </div>
    </>
  )}

  <button
    type="button"
    onClick={() => {
      setReferralSearch('');
      setReferralStatus('');
      setReferralMitraId('');
      setReferralMitraSearch('');
setShowReferralMitraOptions(false);
      setReferralDateFilterType('ALL');
      setReferralSelectedMonth(dayjs().format('YYYY-MM'));
      setReferralDateFrom('');
      setReferralDateTo('');
    }}
    className="rounded-xl border border-gray-300 bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-200"
  >
    Clear Filters
  </button>

  <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5">
    <p className="text-xs font-semibold text-blue-700">
      Matching Referrals
    </p>
    <p className="text-xl font-black text-blue-900">
      {filteredReferrals.length}
      <span className="ml-2 text-xs font-medium text-blue-700">
        of {referrals.length}
      </span>
    </p>
  </div>
</div>

<div className="mt-5 grid gap-4 xl:grid-cols-2">
  {/* Creator-wise referral performance */}
  <div className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white">
    <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
      <h3 className="text-base font-bold text-gray-900">
        Creator-wise Referrals
      </h3>
      <p className="mt-1 text-xs text-gray-500">
        Referrals generated by Solar Mitras registered by each staff member.
      </p>
    </div>

    <div className="max-h-80 overflow-auto">
      <table className="w-full min-w-[420px] text-left text-sm">
        <thead className="sticky top-0 bg-gray-100 text-xs text-gray-600">
          <tr>
            <th className="px-4 py-3">Creator</th>
            <th className="px-4 py-3 text-center">
              Mitras
            </th>
            <th className="px-4 py-3 text-right">
              Referrals
            </th>
          </tr>
        </thead>

        <tbody>
          {referralPerformance.creators.map((item, index) => (
            <tr
              key={`${item.creatorName}-${index}`}
              className="border-t border-gray-100"
            >
              <td className="px-4 py-3 font-medium text-gray-900">
                {item.creatorName}
              </td>
              <td className="px-4 py-3 text-center">
                {item.mitraCount}
              </td>
              <td className="px-4 py-3 text-right font-bold text-blue-700">
                {item.referralCount}
              </td>
            </tr>
          ))}

          {referralPerformance.creators.length === 0 && (
            <tr>
              <td
                colSpan={3}
                className="px-4 py-8 text-center text-gray-500"
              >
                No referrals found for the selected filters.
              </td>
            </tr>
          )}
        </tbody>

        <tfoot className="sticky bottom-0 bg-blue-50 font-bold text-gray-900">
          <tr>
            <td className="px-4 py-3">Total</td>
            <td className="px-4 py-3 text-center">
              {referralPerformance.creators.reduce(
                (sum, item) => sum + item.mitraCount,
                0,
              )}
            </td>
            <td className="px-4 py-3 text-right">
              {filteredReferrals.length}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>

  {/* Solar Mitra-wise referral performance */}
  <div className="min-w-0 overflow-hidden rounded-2xl border border-gray-200 bg-white">
    <div className="border-b border-gray-200 bg-gray-50 px-4 py-3">
      <h3 className="text-base font-bold text-gray-900">
        Solar Mitra-wise Referrals
      </h3>
      <p className="mt-1 text-xs text-gray-500">
        Individual Solar Mitra referral counts for the selected period.
      </p>
    </div>

    <div className="max-h-80 overflow-auto">
      <table className="w-full min-w-[500px] text-left text-sm">
        <thead className="sticky top-0 bg-gray-100 text-xs text-gray-600">
          <tr>
            <th className="px-4 py-3">Solar Mitra</th>
            <th className="px-4 py-3">Created By</th>
            <th className="px-4 py-3 text-right">
              Referrals
            </th>
          </tr>
        </thead>

        <tbody>
          {referralPerformance.mitras.map((item, index) => (
            <tr
              key={`${item.mitraName}-${index}`}
              className="border-t border-gray-100"
            >
              <td className="px-4 py-3 font-medium text-gray-900">
                {item.mitraName}
              </td>
              <td className="px-4 py-3 text-gray-600">
                {item.creatorName}
              </td>
              <td className="px-4 py-3 text-right font-bold text-blue-700">
                {item.referralCount}
              </td>
            </tr>
          ))}

          {referralPerformance.mitras.length === 0 && (
            <tr>
              <td
                colSpan={3}
                className="px-4 py-8 text-center text-gray-500"
              >
                No referrals found for the selected filters.
              </td>
            </tr>
          )}
        </tbody>

        <tfoot className="sticky bottom-0 bg-blue-50 font-bold text-gray-900">
          <tr>
            <td className="px-4 py-3">Total</td>
            <td className="px-4 py-3">
              {referralPerformance.mitras.length} Mitras
            </td>
            <td className="px-4 py-3 text-right">
              {filteredReferrals.length}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  </div>
</div>

<div className="mt-4 overflow-hidden rounded-xl border border-gray-200 bg-white">
  <details className="group">
    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 bg-gray-50 px-4 py-3">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="text-xs text-gray-500 transition-transform group-open:rotate-90">
          ▶
        </span>

        <div>
          <h3 className="text-sm font-bold text-gray-900">
            Solar Mitras with Zero Referrals
          </h3>

          <p className="mt-0.5 text-[11px] text-gray-500">
            All-time · Click to expand
          </p>
        </div>

        <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-black text-red-700">
          {refreshingZeroReferrals
            ? '...'
            : zeroReferralMitras.length.toLocaleString('en-IN')}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={refreshingZeroReferrals}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void refreshZeroReferralReport();
          }}
          className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
          {refreshingZeroReferrals
            ? 'Refreshing...'
            : '↻ Refresh'}
        </button>

        <button
          type="button"
          disabled={
            refreshingZeroReferrals ||
            zeroReferralMitras.length === 0
          }
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            exportZeroReferralMitrasCsv();
          }}
          className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          ↓ Export CSV
        </button>
      </div>
    </summary>

    <div className="max-h-80 overflow-auto border-t border-gray-200">
      <table className="w-full min-w-[900px] text-left text-xs">
        <thead className="sticky top-0 z-10 bg-gray-100 text-gray-600">
          <tr>
            <th className="px-3 py-2">ID</th>
            <th className="px-3 py-2">Solar Mitra</th>
            <th className="px-3 py-2">Shop Name</th>
            <th className="px-3 py-2">Contact Number</th>
            <th className="px-3 py-2">City</th>
            <th className="px-3 py-2">Area</th>
            <th className="px-3 py-2">Created By</th>
            <th className="px-3 py-2 text-center">
              Referrals
            </th>
          </tr>
        </thead>

        <tbody>
          {zeroReferralMitras.map((mitra) => (
            <tr
              key={mitra.id}
              className="border-t border-gray-100 hover:bg-gray-50"
            >
              <td className="px-3 py-2 text-gray-500">
                #{mitra.id}
              </td>

              <td className="px-3 py-2 font-semibold text-gray-900">
                {mitra.name || '—'}
              </td>

              <td className="px-3 py-2 text-gray-700">
                {mitra.businessName || '—'}
              </td>

              <td className="whitespace-nowrap px-3 py-2 text-gray-700">
                {mitra.primaryPhone || '—'}
              </td>

              <td className="px-3 py-2 text-gray-700">
                {mitra.city || '—'}
              </td>

              <td className="px-3 py-2 text-gray-700">
                {mitra.area || '—'}
              </td>

              <td className="px-3 py-2 font-medium text-gray-700">
                {mitra.createdByName || 'Unknown Creator'}
              </td>

              <td className="px-3 py-2 text-center font-black text-red-600">
                0
              </td>
            </tr>
          ))}

          {zeroReferralMitras.length === 0 && (
            <tr>
              <td
                colSpan={8}
                className="px-4 py-8 text-center text-gray-500"
              >
                No Solar Mitras with zero referrals found.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>

    <div className="border-t border-gray-200 bg-gray-50 px-4 py-2 text-[11px] text-gray-500">
      All-time referral history. Independent of
      the selected referral filters.
      Refresh to fetch the latest data.
    </div>
  </details>
</div>

          <div className="mt-5 space-y-4">
            {filteredReferrals.map(
              (item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-gray-200 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-black text-gray-900">
                        {item.customerDetailsRestricted
        ? 'Company Lead'
        : item.customerName || '—'}
                      </h3>

                      <p className="text-sm font-semibold text-gray-500">
                        {item.customerDetailsRestricted
        ? 'Customer details restricted'
        : item.customerPhone || ''}
                        {!item.customerDetailsRestricted && item.customerCity ? ` · ${item.customerCity}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <StatusBadge
                        value={
                          item.status
                        }
                      />

                      <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-bold text-gray-600">
                        {cleanLabel(
                          item.sourceType,
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 rounded-xl bg-orange-50 p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-orange-600">
                      Referred By
                    </p>

                    <p className="mt-1 font-black text-gray-900">
                      {
                        item.solarMitraName
                      }
                    </p>

                    <p className="text-sm text-gray-600">
                      {[
                        item.solarMitraBusinessName,
                        item.solarMitraPhone,
                        item.solarMitraArea,
                        item.solarMitraCity,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-4">
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Lead
                      </p>
                      <p className="mt-1 font-black text-gray-900">
                        {item.customerDetailsRestricted
  ? (item.hasLinkedLead ? 'Created' : '—')
  : item.linkedLeadId
    ? `#${item.linkedLeadId}`
    : '—'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Meeting
                      </p>
                      <p className="mt-1 font-black text-gray-900">
                        {item.customerDetailsRestricted
  ? (item.hasLinkedMeeting ? 'Created' : '—')
  : item.linkedMeetingId
    ? `#${item.linkedMeetingId}`
    : '—'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Project
                      </p>
                      <p className="mt-1 font-black text-gray-900">
                        {item.customerDetailsRestricted
  ? (item.hasLinkedProject ? 'Created' : '—')
  : item.linkedProjectId
    ? `#${item.linkedProjectId}`
    : '—'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Payout Terms
                      </p>
                      <p className="mt-1 font-black text-gray-900">
                        {money(
                          item.payoutAmountSnapshot,
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        at{' '}
                        {Number(
                          item.requiredPaymentPercentageSnapshot ||
                            0,
                        )}
                        % payment
                      </p>
                    </div>
                  </div>

                  {!item.customerDetailsRestricted && item.remarks && (
                    <p className="mt-4 text-sm text-gray-600">
                      <span className="font-bold">
                        Remarks:
                      </span>{' '}
                      {item.remarks}
                    </p>
                  )}

                  <p className="mt-3 text-xs text-gray-400">
                    Referred{' '}
                    {formatDate(
                      item.createdAt,
                    )}
                  </p>
                </div>
              ),
            )}

            {!filteredReferrals.length && (
              <div className="py-12 text-center text-sm text-gray-500">
                No referrals found.
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'PAYOUTS' && (
        <div className="rounded-2xl bg-white p-4 shadow-sm md:p-5">
          <div className="grid gap-3 lg:grid-cols-[1fr_220px]">
            <input
              value={payoutSearch}
              onChange={(event) =>
                setPayoutSearch(
                  event.target.value,
                )
              }
              placeholder={
      payouts.some((item) => item.customerDetailsRestricted)
        ? 'Search Solar Mitra or payout ID...'
        : 'Search Mitra, customer, phone or project...'
    }
              className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm"
            />

            <select
              value={payoutStatus}
              onChange={(event) =>
                setPayoutStatus(
                  event.target.value,
                )
              }
              className="rounded-xl border border-gray-300 px-3 py-2.5 text-sm"
            >
              <option value="">
                All Payouts
              </option>
              <option value="WAITING">
                Waiting
              </option>
              <option value="ELIGIBLE">
                Eligible
              </option>
              <option value="PAID">
                Paid
              </option>
              <option value="CANCELLED">
                Cancelled
              </option>
            </select>
          </div>

          <div className="mt-5 space-y-4">
            {filteredPayouts.map(
              (item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-gray-200 p-5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-gray-400">
                        Solar Mitra
                      </p>

                      <h3 className="text-lg font-black text-gray-900">
                        {item.solarMitraName ||
                          `Mitra #${item.solarMitraId}`}
                      </h3>

                      {item.solarMitraBusinessName && (
                        <p className="text-sm font-semibold text-gray-500">
                          {
                            item.solarMitraBusinessName
                          }
                        </p>
                      )}
                    </div>

                    <StatusBadge
                      value={
                        item.status
                      }
                    />
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Customer
                      </p>
                      <p className="font-bold text-gray-900">
                        {item.customerDetailsRestricted
        ? 'Company Lead'
        : item.customerName || '—'}
                      </p>
                      <p className="text-xs text-gray-500">
                        {item.customerDetailsRestricted
        ? 'Customer details restricted'
        : item.customerPhone || ''}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        {item.customerDetailsRestricted ? 'Reference' : 'Project'}
                      </p>
                      <p className="font-black text-gray-900">
                        {item.customerDetailsRestricted
        ? `Payout #${item.id}`
        : item.projectId
          ? `#${item.projectId}`
          : '—'}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Payout
                      </p>
                      <p className="font-black text-gray-900">
                        {money(
                          item.payoutAmount,
                        )}
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Required Payment
                      </p>
                      <p className="font-black text-gray-900">
                        {Number(
                          item.requiredProjectPaymentPercentage ||
                            0,
                        )}
                        %
                      </p>
                    </div>

                    <div className="rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Eligible At
                      </p>
                      <p className="text-sm font-bold text-gray-900">
                        {formatDate(
                          item.eligibleAt,
                        )}
                      </p>
                    </div>
                  </div>

                  {item.status ===
                    'PAID' && (
                    <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50 p-4">
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <p className="text-xs text-emerald-600">
                            Paid At
                          </p>
                          <p className="text-sm font-bold text-emerald-900">
                            {formatDate(
                              item.paidAt,
                            )}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-emerald-600">
                            Paid By
                          </p>
                          <p className="text-sm font-bold text-emerald-900">
                            {item.customerDetailsRestricted ? 'Restricted' : item.paidByName || '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-emerald-600">
                            Mode
                          </p>
                          <p className="text-sm font-bold text-emerald-900">
                            {item.customerDetailsRestricted ? 'Restricted' : item.paymentMode || '—'}
                          </p>
                        </div>

                        <div>
                          <p className="text-xs text-emerald-600">
                            Reference
                          </p>
                          <p className="text-sm font-bold text-emerald-900">
                            {item.customerDetailsRestricted ? 'Restricted' : item.paymentReference || '—'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-gray-400">
                      Payout record created{' '}
                      {formatDate(
                        item.createdAt,
                      )}
                    </p>

                    {canManagePayoutPayments && !item.customerDetailsRestricted && (
  <div className="flex flex-wrap items-center gap-2">
    <button
      type="button"
      onClick={() =>
        openPayoutPaymentDetails(item)
      }
      disabled={loadingPayoutPaymentDetails}
      className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
    >
      View Bank Details & QR
    </button>

    {item.status === 'ELIGIBLE' && (
      <button
        type="button"
        onClick={() =>
          openMarkPaid(item)
        }
        className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700"
      >
        Mark Paid
      </button>
    )}
  </div>
)}
                  </div>
                </div>
              ),
            )}

            {!filteredPayouts.length && (
              <div className="py-12 text-center text-sm text-gray-500">
                No payouts found.
              </div>
            )}
          </div>
        </div>
      )}

            {activeTab === 'CREATOR_PAYOUTS' && (
        <div className="space-y-5">
          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h2 className="text-xl font-bold text-gray-900">
              Solar Mitra Creator Payouts
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              One-time rewards for eligible Solar Mitra
              creators after QR poster verification approval.
              These are separate from referral payouts and
              Assistant payroll incentives.
            </p>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {[
                {
                  label: 'Eligible',
                  count: creatorPayouts.filter(
                    (item) => item.status === 'ELIGIBLE',
                  ).length,
                },
                {
                  label: 'Paid',
                  count: creatorPayouts.filter(
                    (item) => item.status === 'PAID',
                  ).length,
                },
                {
                  label: 'Cancelled',
                  count: creatorPayouts.filter(
                    (item) => item.status === 'CANCELLED',
                  ).length,
                },
              ].map((summary) => (
                <div
                  key={summary.label}
                  className="rounded-xl border border-gray-200 p-4"
                >
                  <p className="text-sm text-gray-500">
                    {summary.label}
                  </p>
                  <p className="mt-1 text-2xl font-bold">
                    {summary.count}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h3 className="mb-4 font-bold text-gray-900">
              Creator Payout Filters
            </h3>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Solar Mitra Creation Month
                </span>
                <input
                  type="month"
                  value={creatorPayoutCreationMonth}
                  onChange={(event) =>
                    setCreatorPayoutCreationMonth(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Poster Approval Month
                </span>
                <input
                  type="month"
                  value={creatorPayoutApprovalMonth}
                  onChange={(event) =>
                    setCreatorPayoutApprovalMonth(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Payment Status
                </span>
                <select
                  value={creatorPayoutStatus}
                  onChange={(event) =>
                    setCreatorPayoutStatus(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                >
                  <option value="">All Statuses</option>
                  <option value="ELIGIBLE">Eligible</option>
                  <option value="PAID">Paid</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Search
                </span>
                <input
                  type="text"
                  placeholder="Mitra or creator name"
                  value={creatorPayoutSearch}
                  onChange={(event) =>
                    setCreatorPayoutSearch(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Creator ID
                </span>
                <input
                  type="number"
                  min="1"
                  placeholder="Creator user ID"
                  value={creatorPayoutCreatorId}
                  onChange={(event) =>
                    setCreatorPayoutCreatorId(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                />
              </label>

              <label className="text-sm">
                <span className="mb-1 block font-medium">
                  Solar Mitra ID
                </span>
                <input
                  type="number"
                  min="1"
                  placeholder="Solar Mitra ID"
                  value={creatorPayoutMitraId}
                  onChange={(event) =>
                    setCreatorPayoutMitraId(
                      event.target.value,
                    )
                  }
                  className="w-full rounded-xl border p-3"
                />
              </label>
            </div>

            <button
              type="button"
              onClick={() => {
                setCreatorPayoutCreationMonth('');
                setCreatorPayoutApprovalMonth('');
                setCreatorPayoutStatus('');
                setCreatorPayoutSearch('');
                setCreatorPayoutCreatorId('');
                setCreatorPayoutMitraId('');
              }}
              className="mt-4 rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold"
            >
              Clear Filters
            </button>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow-sm">
            <h3 className="mb-4 font-bold">
              Creator Payout Records
            </h3>

            {creatorPayoutsLoading ? (
              <p className="text-sm text-gray-500">
                Loading Creator Payouts...
              </p>
            ) : creatorPayouts.length === 0 ? (
              <p className="text-sm text-gray-500">
                No Creator Payout records found.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-gray-50">
                    <tr>
                      {[
                        'Payout ID',
                        'Solar Mitra',
                        'Creator',
                        'Creation Date',
                        'Poster Approval',
                        'Amount',
                        'Status',
                        'Paid Date',
                        'Payment Reference',
                        'Actions',
                      ].map((heading) => (
                        <th
                          key={heading}
                          className="whitespace-nowrap px-3 py-3 font-semibold"
                        >
                          {heading}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody className="divide-y">
                    {creatorPayouts.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-3">
                          {item.id}
                        </td>
                        <td className="px-3 py-3">
                          {item.solarMitraName}
                          <div className="text-xs text-gray-500">
                            ID: {item.solarMitraId}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          {item.creatorName || '-'}
                          <div className="text-xs text-gray-500">
                            ID: {item.creatorId}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {item.mitraCreatedAt
                            ? new Date(
                                item.mitraCreatedAt,
                              ).toLocaleDateString('en-IN')
                            : '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {item.posterApprovedAt
                            ? new Date(
                                item.posterApprovedAt,
                              ).toLocaleDateString('en-IN')
                            : '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 font-semibold">
                          ₹{Number(
                            item.payoutAmount,
                          ).toLocaleString('en-IN')}
                        </td>
                        <td className="px-3 py-3">
                          {item.status}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3">
                          {item.paidAt
                            ? new Date(
                                item.paidAt,
                              ).toLocaleDateString('en-IN')
                            : '-'}
                        </td>
                        <td className="px-3 py-3">
                          {item.paymentReference || '-'}
                        </td>

                        <td className="whitespace-nowrap px-3 py-3">
  {item.status === 'ELIGIBLE' &&
  (userRoles.includes('OWNER') ||
    userRoles.includes('ACCOUNT_MANAGER')) ? (
    <button
      type="button"
      onClick={() => {
  setSelectedCreatorPayout(item);
  setShowCreatorPayoutPaidModal(true);
}}
      className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
    >
      Mark Paid
    </button>
  ) : (
    <span className="text-xs text-gray-400">
      {item.status === 'PAID'
        ? 'Payment completed'
        : item.status === 'CANCELLED'
          ? 'Cancelled'
          : 'View only'}
    </span>
  )}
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

                {userRoles.includes('OWNER') && (
            <div className="rounded-2xl border border-orange-200 bg-white p-5 shadow-sm">
              <h3 className="text-lg font-bold text-gray-900">
                Historical Creator Payout Reconciliation
              </h3>

              <p className="mt-1 text-sm text-gray-500">
                Preview previously approved Solar Mitras
                that do not yet have Creator Payout records.
                This preview does not create or pay anything.
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-sm">
                  <span className="mb-1 block font-medium">
                    Solar Mitra Creation Month
                  </span>
                  <input
                    type="month"
                    value={creatorReconciliationCreationMonth}
                    onChange={(event) => {
                      setCreatorReconciliationCreationMonth(
                        event.target.value,
                      );
                      setCreatorReconciliationPreview(null);
                    }}
                    className="w-full rounded-xl border p-3"
                  />
                </label>

                <label className="text-sm">
                  <span className="mb-1 block font-medium">
                    Poster Approval Month
                  </span>
                  <input
                    type="month"
                    value={creatorReconciliationApprovalMonth}
                    onChange={(event) => {
                      setCreatorReconciliationApprovalMonth(
                        event.target.value,
                      );
                      setCreatorReconciliationPreview(null);
                    }}
                    className="w-full rounded-xl border p-3"
                  />
                </label>

                <label className="text-sm">
                  <span className="mb-1 block font-medium">
                    Creator ID (Optional)
                  </span>
                  <input
                    type="number"
                    min="1"
                    value={creatorReconciliationCreatorId}
                    onChange={(event) => {
                      setCreatorReconciliationCreatorId(
                        event.target.value,
                      );
                      setCreatorReconciliationPreview(null);
                    }}
                    placeholder="Original creator ID"
                    className="w-full rounded-xl border p-3"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={creatorReconciliationLoading}
                  onClick={loadCreatorReconciliationPreview}
                  className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {creatorReconciliationLoading
                    ? 'Checking Eligibility...'
                    : 'Preview Eligible Payouts'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCreatorReconciliationCreationMonth('');
                    setCreatorReconciliationApprovalMonth('');
                    setCreatorReconciliationCreatorId('');
                    setCreatorReconciliationPreview(null);
                  }}
                  className="rounded-xl border border-gray-300 px-4 py-3 text-sm font-semibold"
                >
                  Clear
                </button>
              </div>

              {creatorReconciliationPreview && (
                <div className="mt-5 space-y-4 border-t pt-5">
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                      {
                        label: 'Eligible',
                        value:
                          creatorReconciliationPreview.eligibleCount,
                      },
                      {
                        label: 'Excluded',
                        value:
                          creatorReconciliationPreview.excludedCount,
                      },
                      {
                        label: 'Configured Amount',
                        value: money(
                          creatorReconciliationPreview
                            .configuredPayoutAmount,
                        ),
                      },
                      {
                        label: 'Estimated Total',
                        value: money(
                          creatorReconciliationPreview
                            .estimatedTotalAmount,
                        ),
                      },
                    ].map((item) => (
                      <div
                        key={item.label}
                        className="rounded-xl border border-gray-200 p-4"
                      >
                        <p className="text-xs text-gray-500">
                          {item.label}
                        </p>
                        <p className="mt-1 text-xl font-bold text-gray-900">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  {!creatorReconciliationPreview.canGenerate && (
                    <p className="text-sm text-amber-700">
                      Generation is unavailable when there are
                      no eligible records or the configured
                      Creator Payout amount is zero.
                    </p>
                  )}

                  {creatorReconciliationPreview.canGenerate && (
  <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
    <p className="text-sm font-semibold text-gray-900">
      Ready for historical reconciliation
    </p>

    <p className="mt-2 text-sm text-gray-700">
      This will create{' '}
      <strong>
        {creatorReconciliationPreview.eligibleCount}
      </strong>{' '}
      eligible Creator Payout records, with an estimated
      total of{' '}
      <strong>
        {money(
          creatorReconciliationPreview.estimatedTotalAmount,
        )}
      </strong>.
    </p>

    <p className="mt-2 text-xs text-gray-600">
      No money will be transferred automatically.
      The records will be created with ELIGIBLE status.
    </p>

    <button
      type="button"
      disabled={
        creatorReconciliationGenerating ||
        creatorReconciliationLoading
      }
      onClick={generateCreatorReconciliation}
      className="mt-4 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50"
    >
      {creatorReconciliationGenerating
        ? 'Generating Payouts...'
        : 'Generate Historical Payouts'}
    </button>
  </div>
)}

                  <div className="max-h-80 overflow-auto rounded-xl border border-gray-200">
                    <table className="min-w-full text-left text-sm">
                      <thead className="sticky top-0 bg-gray-50">
                        <tr>
                          {[
                            'Solar Mitra ID',
                            'Solar Mitra',
                            'Creator',
                            'Poster Approved',
                          ].map((heading) => (
                            <th
                              key={heading}
                              className="whitespace-nowrap px-3 py-3"
                            >
                              {heading}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {creatorReconciliationPreview.records.map(
                          (item) => (
                            <tr key={item.solarMitraId}>
                              <td className="px-3 py-3">
                                {item.solarMitraId}
                              </td>
                              <td className="px-3 py-3">
                                {item.solarMitraName}
                              </td>
                              <td className="px-3 py-3">
                                {item.creatorName || '-'}
                                <div className="text-xs text-gray-500">
                                  ID: {item.creatorId}
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-3 py-3">
                                {item.posterVerifiedAt
                                  ? new Date(
                                      item.posterVerifiedAt,
                                    ).toLocaleDateString('en-IN')
                                  : '-'}
                              </td>
                            </tr>
                          ),
                        )}
                      </tbody>
                    </table>

                    {!creatorReconciliationPreview.records.length && (
                      <p className="p-4 text-sm text-gray-500">
                        No eligible historical Creator Payouts
                        found for these filters.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

      {activeTab === 'SETTINGS' && (
        <div className="mx-auto max-w-3xl rounded-2xl bg-white p-5 shadow-sm">
          {isOwner && <UserActionPermissions />}
          <div>
            <h2 className="text-xl font-black text-gray-900">
              Solar Mitra Payout Settings
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              These are the default terms for new Solar Mitra
              referrals. A Mitra-specific override can be set
              from the Mitra profile.
            </p>
          </div>

          <form
            onSubmit={saveSettings}
            className="mt-6 space-y-5"
          >
            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">
                Default Payout Amount (₹)
              </label>

              <input
                type="number"
                min="0"
                value={
                  settingsForm.defaultPayoutAmount
                }
                disabled={!isOwner}
                onChange={(event) =>
                  setSettingsForm(
                    (prev) => ({
                      ...prev,
                      defaultPayoutAmount:
                        event.target.value,
                    }),
                  )
                }
                className="w-full rounded-xl border border-gray-300 px-4 py-3 disabled:bg-gray-100"
              />
            </div>

                        <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">
                Creator Payout Amount (₹)
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                value={settingsForm.creatorPayoutAmount}
                disabled={!isOwner}
                onChange={(event) =>
                  setSettingsForm((prev) => ({
                    ...prev,
                    creatorPayoutAmount: event.target.value,
                  }))
                }
                className="w-full rounded-xl border border-gray-300 px-4 py-3 disabled:bg-gray-100"
              />

             <p className="mt-2 text-xs text-gray-500">
  One-time incentive for the eligible user who originally
  registered the Solar Mitra, after QR poster verification
  is approved. Solar Mitra Assistants remain excluded
  under the existing incentive rules. Creator incentives
  are separate from direct Project and Network incentives.
</p>
</div>

<div>
  <label className="mb-1 block text-sm font-bold text-gray-700">
    Network Pool Amount (₹)
  </label>

  <input
    type="number"
    min="0"
    max="9999999999.99"
    step="0.01"
    required={isOwner}
    value={settingsForm.networkPoolAmount}
    disabled={!isOwner}
    onChange={(event) =>
      setSettingsForm((prev) => ({
        ...prev,
        networkPoolAmount: event.target.value,
      }))
    }
    className="w-full rounded-xl border border-gray-300 px-4 py-3 disabled:bg-gray-100"
  />

  <p className="mt-2 text-xs text-gray-500">
    Additional incentive pool for each qualifying Solar
    Mitra Project, distributed equally among its upline
    members, including the original CRM user.
    Inactive or blocked members' shares are retained
    by the company.
  </p>

  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
    <p className="font-bold">
      Network Pool Rules
    </p>

    <ul className="mt-2 list-disc space-y-1 pl-4">
      <li>
        This amount is separate from the direct Project
        incentive.
      </li>

      <li>
        The applicable rate is determined by the
        Project incentive eligibility date.
      </li>

      <li>
        Previously generated Network payouts remain
        unchanged when the rate is updated.
      </li>

      <li>
        Setting the amount to zero disables the Network
        pool for subsequent eligibility dates.
      </li>

      <li>
        Only the Owner can modify this amount.
      </li>
    </ul>
  </div>
</div>

            <div>
              <label className="mb-1 block text-sm font-bold text-gray-700">
                Project Payment Required (%)
              </label>

              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={
                  settingsForm.requiredProjectPaymentPercentage
                }
                disabled={!isOwner}
                onChange={(event) =>
                  setSettingsForm(
                    (prev) => ({
                      ...prev,
                      requiredProjectPaymentPercentage:
                        event.target.value,
                    }),
                  )
                }
                className="w-full rounded-xl border border-gray-300 px-4 py-3 disabled:bg-gray-100"
              />
            </div>

            <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
              Qualification is based on the project payment
              percentage. Existing referral payout terms remain
              snapshotted and are not rewritten when these
              defaults change.
            </div>

            {isOwner ? (
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : 'Save Settings'}
              </button>
            ) : (
              <div className="rounded-xl bg-gray-100 p-4 text-sm font-semibold text-gray-600">
                Settings are read-only.
                Only Owner can change payout rules.
              </div>
            )}

            {settings?.updatedAt && (
              <p className="text-xs text-gray-400">
                Last updated{' '}
                {formatDate(
                  settings.updatedAt,
                )}
                {settings.updatedByName
                  ? ` by ${settings.updatedByName}`
                  : ''}
              </p>
            )}
          </form>
        </div>
      )}

      {viewingPayoutPaymentDetails && (
  <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4">
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">
            Payout Bank & Payment Details
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {viewingPayoutPaymentDetails.solarMitraName}
          </p>

          {viewingPayoutPaymentDetails.solarMitraBusinessName && (
            <p className="text-xs text-gray-500">
              {viewingPayoutPaymentDetails.solarMitraBusinessName}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => setViewingPayoutPaymentDetails(null)}
          className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700"
        >
          ✕ Close
        </button>
      </div>

      <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
        <p className="text-xs font-semibold text-emerald-700">
          Payout Amount
        </p>

        <p className="mt-1 text-2xl font-black text-emerald-900">
          {money(viewingPayoutPaymentDetails.payoutAmount)}
        </p>

        <p className="mt-1 text-xs font-semibold text-emerald-700">
          Status: {viewingPayoutPaymentDetails.payoutStatus}
        </p>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-gray-50 p-4">
          <p className="text-xs font-semibold text-gray-500">
            Bank Account Number
          </p>

          <p className="mt-2 break-all text-sm font-bold text-gray-900">
            {viewingPayoutPaymentDetails.bankAccountNumber ||
              'Not provided'}
          </p>
        </div>

        <div className="rounded-xl bg-gray-50 p-4">
          <p className="text-xs font-semibold text-gray-500">
            IFSC Code
          </p>

          <p className="mt-2 text-sm font-bold text-gray-900">
            {viewingPayoutPaymentDetails.bankIfscCode ||
              'Not provided'}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-gray-200 pt-4">
        <h3 className="text-sm font-bold text-gray-900">
          UPI Payment QR
        </h3>

        {viewingPayoutPaymentDetails.paymentQrCodeUrl ? (
          <a
            href={viewingPayoutPaymentDetails.paymentQrCodeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block"
          >
            <img
              src={viewingPayoutPaymentDetails.paymentQrCodeUrl}
              alt="Solar Mitra UPI payment QR"
              className="h-56 w-56 rounded-xl border border-gray-200 bg-white object-contain p-2"
            />
          </a>
        ) : (
          <p className="mt-3 text-sm text-gray-500">
            No UPI payment QR uploaded yet.
          </p>
        )}
      </div>

      <div className="mt-5 rounded-xl bg-amber-50 p-4 text-xs text-amber-800">
        Verify the recipient's bank or UPI details before making
        payment. After completing the transfer, use Mark Paid
        to record the transaction in CRM.
      </div>

      {canManagePayoutPayments &&
        viewingPayoutPaymentDetails.payoutStatus === 'ELIGIBLE' && (
          <button
            type="button"
            onClick={() => {
              const payout = payouts.find(
                (item) =>
                  item.id === viewingPayoutPaymentDetails.payoutId,
              );

              if (!payout) {
                alert('Payout record not found. Please refresh.');
                return;
              }

              setViewingPayoutPaymentDetails(null);
              openMarkPaid(payout);
            }}
            className="mt-4 w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white hover:bg-emerald-700"
          >
            Mark Payout Paid
          </button>
        )}
    </div>
  </div>
)}

      {viewingBankMitra && (
  <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4">
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">
            Bank & Payment Details
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {viewingBankMitra.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setViewingBankMitra(null)}
          className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700"
        >
          ✕ Close
        </button>
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl bg-gray-50 p-4">
          <p className="text-xs font-semibold text-gray-500">
            Bank Account Number
          </p>
          <p className="mt-2 break-all text-sm font-bold text-gray-900">
            {viewingBankMitra.bankAccountNumber || 'Not provided'}
          </p>
        </div>

        <div className="rounded-xl bg-gray-50 p-4">
          <p className="text-xs font-semibold text-gray-500">
            IFSC Code
          </p>
          <p className="mt-2 text-sm font-bold text-gray-900">
            {viewingBankMitra.bankIfscCode || 'Not provided'}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-gray-200 pt-4">
        <h3 className="text-sm font-bold text-gray-900">
          UPI Payment QR
        </h3>

        {viewingBankMitra.paymentQrCodeUrl ? (
          <a
            href={viewingBankMitra.paymentQrCodeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-3 inline-block"
          >
            <img
              src={viewingBankMitra.paymentQrCodeUrl}
              alt="UPI payment QR"
              className="h-56 w-56 rounded-xl border border-gray-200 bg-white object-contain p-2"
            />
          </a>
        ) : (
          <p className="mt-3 text-sm text-gray-500">
            No UPI payment QR uploaded yet.
          </p>
        )}
      </div>

      <p className="mt-4 text-xs text-gray-500">
        These details can only be updated by the Solar Mitra
        through their own login.
      </p>
    </div>
  </div>
)}

{viewingPosterMitra && (
  <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-4">
    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-gray-900">
            QR Poster Installation Photo
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            {viewingPosterMitra.name}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setViewingPosterMitra(null)}
          className="rounded-lg bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700"
        >
          ✕ Close
        </button>
      </div>

            <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
          QR Poster Attachment Verification
        </p>

        <div className="mt-2">
          <span
            className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${
              viewingPosterMitra.posterVerificationStatus === 'ATTACHED'
                ? 'bg-green-100 text-green-800'
                : viewingPosterMitra.posterVerificationStatus === 'REJECTED'
                  ? 'bg-red-100 text-red-800'
                  : viewingPosterMitra.posterVerificationStatus ===
                      'PENDING_VERIFICATION'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-gray-200 text-gray-700'
            }`}
          >
            {viewingPosterMitra.posterVerificationStatus === 'ATTACHED'
              ? '✓ Attached & Verified'
              : viewingPosterMitra.posterVerificationStatus === 'REJECTED'
                ? '✕ Proof Rejected'
                : viewingPosterMitra.posterVerificationStatus ===
                    'PENDING_VERIFICATION'
                  ? '⏳ Pending Verification'
                  : 'Not Attached'}
          </span>
        </div>

        {viewingPosterMitra.posterVerifiedAt && (
          <p className="mt-3 text-xs text-gray-600">
            Reviewed by:{' '}
            <span className="font-semibold">
              {viewingPosterMitra.posterVerifiedByName || 'Unknown'}
            </span>
            {' · '}
            {new Date(
              viewingPosterMitra.posterVerifiedAt,
            ).toLocaleString('en-IN')}
          </p>
        )}

        {viewingPosterMitra.posterVerificationRemarks && (
          <p className="mt-2 whitespace-pre-wrap text-sm text-gray-700">
            <span className="font-semibold">Review remarks:</span>{' '}
            {viewingPosterMitra.posterVerificationRemarks}
          </p>
        )}
      </div>

      {viewingPosterMitra.qrPosterInstallationPhotoUrl ||
viewingPosterMitra.qrPosterInstallationPhotoUrl2 ? (
  <div className="mt-5 grid gap-4 sm:grid-cols-2">
    {(
      [
        {
          label: 'Poster Photo',
          url: viewingPosterMitra.qrPosterInstallationPhotoUrl,
        },
        {
          label: 'QR Photo',
          url: viewingPosterMitra.qrPosterInstallationPhotoUrl2,
        },
      ] as const
    ).map((photo) => (
      <div
        key={photo.label}
        className="rounded-xl border border-gray-200 p-3"
      >
        <p className="mb-3 text-sm font-bold text-gray-800">
          {photo.label}
        </p>

        {photo.url ? (
          <a
            href={photo.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <img
              src={photo.url}
              alt={photo.label}
              className="h-52 w-full rounded-lg bg-gray-50 object-contain"
            />
          </a>
        ) : (
          <div className="flex h-52 items-center justify-center rounded-lg bg-gray-50 text-sm text-gray-400">
            Not uploaded
          </div>
        )}
      </div>
    ))}
  </div>
) : (
  <div className="mt-5 rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
    No poster installation photos uploaded yet.
  </div>
)}

{(isOwner || isFranchiseHead) &&
  canPerformMitraAction('VERIFY_POSTER') &&
  (viewingPosterMitra.qrPosterInstallationPhotoUrl ||
    viewingPosterMitra.qrPosterInstallationPhotoUrl2) &&
  viewingPosterMitra.posterVerificationStatus !== 'ATTACHED' && (
    <div className="mt-5 border-t border-gray-200 pt-5">
      <h3 className="text-sm font-black text-gray-900">
        Review QR Poster Installation
      </h3>

      <p className="mt-1 text-xs text-gray-500">
        Verify that the uploaded photos clearly show the QR
        poster attached at the Solar Mitra shop.
      </p>

      {viewingPosterMitra.posterVerificationStatus ===
        'REJECTED' && (
        <p className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">
          This proof was previously rejected. Review the
          current photos before approving.
        </p>
      )}

      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={updatingPosterVerification}
          onClick={() => submitPosterVerification('ATTACHED')}
          className="rounded-lg bg-green-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
        >
          {updatingPosterVerification
            ? 'Processing...'
            : '✓ Approve — Attached'}
        </button>

        <button
          type="button"
          disabled={updatingPosterVerification}
          onClick={() =>
            setShowPosterRejectionForm((previous) => !previous)
          }
          className="rounded-lg bg-red-50 px-4 py-2 text-sm font-bold text-red-700 disabled:opacity-50"
        >
          ✕ Reject Proof
        </button>
      </div>

      {showPosterRejectionForm && (
        <div className="mt-4 space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
          <label
            htmlFor="poster-rejection-remarks"
            className="block text-sm font-semibold text-gray-800"
          >
            Rejection remarks (required)
          </label>

          <textarea
            id="poster-rejection-remarks"
            value={posterRejectionRemarks}
            onChange={(event) =>
              setPosterRejectionRemarks(event.target.value)
            }
            rows={3}
            placeholder="Explain why the installation proof is rejected..."
            className="w-full rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 outline-none focus:border-red-500"
          />

          <button
            type="button"
            disabled={
              updatingPosterVerification ||
              !posterRejectionRemarks.trim()
            }
            onClick={() => submitPosterVerification('REJECTED')}
            className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          >
            {updatingPosterVerification
              ? 'Submitting...'
              : 'Confirm Rejection'}
          </button>
        </div>
      )}
    </div>
  )}
    </div>
  </div>
)}

      {showMitraModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3">
          <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white p-5">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  {editingMitra
                    ? 'Edit Solar Mitra'
                    : 'Add Solar Mitra'}
                </h2>

                <p className="text-sm text-gray-500">
  Referral partner profile and CRM access
</p>
              </div>

             <button
  type="button"
  disabled={
    saving ||
    uploadingShopPhoto ||
    showGpsShopCamera
  }
  onClick={() =>
    setShowMitraModal(false)
  }
  className="rounded-lg px-3 py-2 text-xl font-bold text-gray-500 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50"
>
  ×
</button>
            </div>

            <form
              onSubmit={saveMitra}
              className="space-y-6 p-5"
            >
              <div>
                <h3 className="mb-3 font-black text-gray-900">
                  Basic Details
                </h3>

                <div className="grid gap-4 md:grid-cols-2">
                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
  label="Name *"
  value={mitraForm.name}
  onChange={(value) =>
    setMitraForm(
      (prev: any) => ({
        ...prev,
        name: value.toUpperCase(),
      }),
    )
  }
/>
</fieldset>

                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
  label="Business / Shop Name *"
  value={
    mitraForm.businessName
  }
  onChange={(value) =>
    setMitraForm(
      (prev: any) => ({
        ...prev,
        businessName:
          value.toUpperCase(),
      }),
    )
  }
/>
</fieldset>

<label className="text-sm">
  <span className="mb-1 block font-medium">
    Shop Status {!editingMitra && '*'}
  </span>

  <select
    value={mitraForm.shopStatus || ''}
    disabled={
      !!editingMitra &&
      !canPerformMitraAction('UPDATE_SHOP_STATUS')
    }
    onChange={(event) =>
      setMitraForm((prev: any) => ({
        ...prev,
        shopStatus: event.target.value,
      }))
    }
    required={!editingMitra}
    className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-orange-500"
  >
    <option value="">
      Select Shop Status
    </option>

    {editingMitra && (
      <option value="NOT_SET">
        Not Set — Not Yet Verified
      </option>
    )}

    <option value="WITH_SHOP">
      With Shop — दुकान है
    </option>

    <option value="WITHOUT_SHOP">
      Without Shop — दुकान नहीं है
    </option>
  </select>
</label>

                  {isSolarMitraOnly && editingMitra ? (
  <div>
    <label className="mb-1 block text-sm font-bold text-gray-700">
      Primary Phone
    </label>

    <div className="rounded-xl border border-gray-200 bg-gray-100 px-4 py-3 text-sm text-gray-600">
      {mitraForm.primaryPhone}
    </div>
  </div>
) : (
  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
    label="Primary Phone *"
    value={mitraForm.primaryPhone}
    onChange={(value) =>
      setMitraForm((prev: any) => ({
        ...prev,
        primaryPhone: value,
      }))
    }
  />
</fieldset>
)}

                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
                    label="Secondary Phone"
                    value={
                      mitraForm.secondaryPhone
                    }
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          secondaryPhone:
                            value,
                        }),
                      )
                    }
                  />
</fieldset>

{(!isSolarMitraOnly &&
      editingMitra &&
      canPerformMitraAction('UPDATE_LOGIN')) && (
  <>
                  <FormField
                    label="Email"
                    value={mitraForm.email}
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          email: value,
                        }),
                      )
                    }
                  />

                  <FormField
                    label="New CRM Password"
                    value={
                      mitraForm.portalPassword
                    }
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          portalPassword:
                            value,
                        }),
                      )
                    }
                  />
                    </>
                   )}

                   {!editingMitra && (
  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 md:col-span-2">
    <p className="text-sm font-semibold text-blue-900">
      CRM Login Credentials
    </p>

    <p className="mt-1 text-xs text-blue-700">
      Email will be generated automatically using the
      Business / Shop Name. The primary 10-digit mobile
      number will be used as the default password.
    </p>
  </div>
)}
                </div>
              </div>

              <div>
                <h3 className="mb-3 font-black text-gray-900">
                  Address & Location
                </h3>

                <div className="grid gap-4 md:grid-cols-2">
                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
                    label="Area"
                    value={mitraForm.area}
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          area: value,
                        }),
                      )
                    }
                  />
</fieldset>

                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
                    label="City"
                    value={mitraForm.city}
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          city: value,
                        }),
                      )
                    }
                  />
</fieldset>

                  <fieldset disabled={!!editingMitra && !canPerformMitraAction('EDIT_DETAILS')} className="min-w-0 disabled:opacity-60">
<FormField
                    label="State"
                    value={mitraForm.state}
                    onChange={(value) =>
                      setMitraForm(
                        (prev: any) => ({
                          ...prev,
                          state: value,
                        }),
                      )
                    }
                  />
</fieldset>



                  <div className="md:col-span-2">
                    <label className="mb-1 block text-sm font-bold text-gray-700">
                      Full Address
                    </label>

                    <textarea
                      rows={3}
                      value={
                        mitraForm.address
                      }
                      disabled={
                        !!editingMitra &&
                        !canPerformMitraAction('EDIT_DETAILS')
                      }
                      onChange={(event) =>
                        setMitraForm(
                          (prev: any) => ({
                            ...prev,
                            address:
                              event.target
                                .value,
                          }),
                        )
                      }
                      className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
                    />
                  </div>

              <div className="md:col-span-2">
  <div className="overflow-hidden rounded-2xl border border-blue-200 bg-white">
    <div className="border-b border-blue-100 bg-blue-50 p-4">
      <div className="flex items-center gap-2">
        <span className="text-xl">📍</span>

        <h3 className="text-sm font-black text-gray-900">
          GPS Shop Photo
        </h3>
      </div>

      <p className="mt-1 text-xs leading-relaxed text-gray-600">
        Capture the shop photo directly
        from the camera. GPS coordinates,
        area, locality, geographical address,
        date and time will be automatically
        recorded on the photograph.
      </p>
    </div>

    <div className="space-y-4 p-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
  {mitraForm.shopPhotoUrl ? (
    <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
      <a
        href={mitraForm.shopPhotoUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="block"
      >
        <img
          src={mitraForm.shopPhotoUrl}
          alt="Solar Mitra shop photo"
          className="block max-h-96 w-full object-contain"
        />
      </a>

      <p className="border-t border-gray-200 p-2 text-center text-xs font-medium text-gray-500">
        Tap photo to view full size
      </p>
    </div>
  ) : (
    <div className="flex min-h-44 flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-6 text-center">
      <div className="text-3xl">📷</div>

      <p className="mt-2 text-sm font-bold text-gray-700">
        No Shop Photo Attached
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Capture a shop photo with its
        current geographical location.
      </p>
    </div>
  )}

  <RecordedGpsLocation
    latitude={mitraForm.gpsLatitude}
    longitude={mitraForm.gpsLongitude}
    address={mitraForm.gpsAddress}
  />
</div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={
              uploadingShopPhoto ||
              showGpsShopCamera ||
              (!!editingMitra &&
                !canPerformMitraAction('EDIT_DETAILS'))
            }
          onClick={() =>
            setShowGpsShopCamera(true)
          }
          className="inline-flex flex-1 items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {uploadingShopPhoto
            ? 'Uploading GPS Shop Photo...'
            : mitraForm.shopPhotoUrl
              ? '📷 Retake GPS Shop Photo'
              : '📷 Capture GPS Shop Photo'}
        </button>

        {mitraForm.shopPhotoUrl && (
          <button
            type="button"
            disabled={
              uploadingShopPhoto ||
              showGpsShopCamera ||
              (!!editingMitra &&
                !canPerformMitraAction('EDIT_DETAILS'))
            }
            onClick={() => {
              if (
                !window.confirm(
                  'Remove the shop photo and its associated GPS location?',
                )
              ) {
                return;
              }

              setMitraForm(
                (prev: any) => ({
                  ...prev,
                  shopPhotoUrl: '',
                  gpsLatitude: '',
                  gpsLongitude: '',
                  gpsAddress: '',
                }),
              );
            }}
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50"
          >
            Remove Photo
          </button>
        )}
      </div>

      <p className="text-xs leading-relaxed text-gray-500">
       GPS details are automatically recorded
during shop photo capture. Previously
recorded GPS coordinates can also be
used to fetch geographical addresses
for verification without changing
saved information.
      </p>
    </div>
  </div>

  {showGpsShopCamera &&
    (!editingMitra ||
      canPerformMitraAction('EDIT_DETAILS')) && (
    <GpsShopCamera
      onCapture={uploadShopPhoto}
      onClose={() =>
        setShowGpsShopCamera(false)
      }
    />
  )}
</div>
                </div>
              </div>

              {editingMitra && (
  <div className="rounded-xl border border-gray-200 bg-white p-4">
    <h3 className="text-sm font-black text-gray-900">
      Solar Mitra Payment Details
    </h3>

    <p className="mt-1 text-xs text-gray-500">
      These details are managed by the Solar Mitra
      through their own login. CRM staff can view
      them but cannot edit them.
    </p>

    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <div>
        <p className="text-xs font-semibold text-gray-500">
          Bank Account Number
        </p>

        <p className="mt-1 break-all text-sm font-bold text-gray-900">
          {editingMitra.bankAccountNumber || 'Not provided'}
        </p>
      </div>

      <div>
        <p className="text-xs font-semibold text-gray-500">
          IFSC Code
        </p>

        <p className="mt-1 text-sm font-bold text-gray-900">
          {editingMitra.bankIfscCode || 'Not provided'}
        </p>
      </div>
    </div>

    <div className="mt-5 border-t border-gray-200 pt-4">
      <p className="text-xs font-semibold text-gray-500">
        UPI Payment QR
      </p>

      {editingMitra.paymentQrCodeUrl ? (
        <a
          href={editingMitra.paymentQrCodeUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block"
        >
          <img
            src={editingMitra.paymentQrCodeUrl}
            alt="Solar Mitra UPI Payment QR"
            className="h-48 w-48 rounded-xl border border-gray-200 bg-white object-contain p-2"
          />
        </a>
      ) : (
        <p className="mt-2 text-sm text-gray-500">
          No payment QR uploaded yet.
        </p>
      )}
    </div>
  </div>
)}

              {editingMitra && (
  <div className="mt-5 rounded-xl border border-gray-200 bg-gray-50 p-4">
    <h3 className="text-sm font-black text-gray-900">
      QR Poster Installation Photos
    </h3>

    <p className="mt-1 text-xs text-gray-500">
      Upload a photo showing the Solar Mitra referral
      QR poster installed at the shop or location.
      This is separate from the UPI payment QR.
    </p>

<h4 className="mb-2 text-sm font-bold text-gray-800">
  Poster Photo
</h4>
    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div>
  <label className="mb-1 block text-sm font-bold text-gray-700">
    📷 Take Photo
  </label>

  <input
    type="file"
    accept="image/*"
    capture="environment"
    disabled={
      uploadingPosterPhoto ||
      !canPerformMitraAction('UPLOAD_POSTER_PHOTO')
    }
    className="w-full rounded-xl border border-blue-300 bg-blue-50 p-3 text-sm"
    onChange={async (event) => {
      const file = event.target.files?.[0];

      if (file) {
        await uploadPosterInstallationPhoto(file, 1);
      }

      event.target.value = '';
    }}
  />
</div>

      <label className="flex cursor-pointer items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm font-bold text-gray-700">
        🖼️ Upload from Gallery

        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={
      uploadingPosterPhoto ||
      !canPerformMitraAction('UPLOAD_POSTER_PHOTO')
    }
          className="hidden"
          onChange={async (event) => {
            const file = event.target.files?.[0];

            if (file) {
              await uploadPosterInstallationPhoto(file, 1);
            }

            event.target.value = '';
          }}
        />
      </label>
    </div>

    

    {uploadingPosterPhoto && (
      <p className="mt-3 text-xs font-semibold text-blue-600">
        Uploading poster installation photo...
      </p>
    )}

    {mitraForm.qrPosterInstallationPhotoUrl && (
      <div className="mt-4">
        <a
          href={mitraForm.qrPosterInstallationPhotoUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          <img
            src={mitraForm.qrPosterInstallationPhotoUrl}
            alt="Solar Mitra QR poster installation"
            className="h-48 w-full max-w-sm rounded-xl border border-gray-200 bg-white object-contain"
          />
        </a>

        <p className="mt-2 text-xs text-gray-500">
          Upload another photo to replace the existing one.
        </p>
      </div>
    )}

    <div className="mt-6 border-t border-gray-200 pt-5">
  <h4 className="text-sm font-bold text-gray-800">
    QR Photo
  </h4>

  <p className="mt-1 text-xs text-gray-500">
    Upload an additional poster installation photo.
    This photo is optional and independent of Photo 1.
  </p>

  <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
    <div>
  <label className="mb-1 block text-sm font-bold text-gray-700">
    📷 Take Photo
  </label>

  <input
    type="file"
    accept="image/*"
    capture="environment"
    disabled={
      uploadingPosterPhoto ||
      !canPerformMitraAction('UPLOAD_POSTER_PHOTO')
    }
    className="w-full rounded-xl border border-blue-300 bg-blue-50 p-3 text-sm"
    onChange={async (event) => {
      const file = event.target.files?.[0];

      if (file) {
        await uploadPosterInstallationPhoto(file, 2);
      }

      event.target.value = '';
    }}
  />
</div>

    <label className="flex cursor-pointer items-center justify-center rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm font-bold text-gray-700">
      🖼️ Upload from Gallery

      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={
      uploadingPosterPhoto ||
      !canPerformMitraAction('UPLOAD_POSTER_PHOTO')
    }
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];

          if (file) {
            await uploadPosterInstallationPhoto(file, 2);
          }

          event.target.value = '';
        }}
      />
    </label>
  </div>

  {mitraForm.qrPosterInstallationPhotoUrl2 && (
    <div className="mt-4">
      <a
        href={mitraForm.qrPosterInstallationPhotoUrl2}
        target="_blank"
        rel="noopener noreferrer"
      >
        <img
          src={mitraForm.qrPosterInstallationPhotoUrl2}
          alt="Solar Mitra poster installation photo 2"
          className="h-48 w-full max-w-sm rounded-xl border border-gray-200 bg-white object-contain"
        />
      </a>

      <p className="mt-2 text-xs text-gray-500">
        Upload another photo to replace Photo 2.
      </p>
    </div>
  )}
</div>
  </div>
)}

              <div>
                <h3 className="mb-3 font-black text-gray-900">
                  Management
                </h3>

                <div className="grid gap-4 md:grid-cols-2">
                  {(isOwner || isFranchiseHead) &&
    (!editingMitra ||
      canPerformMitraAction('ASSIGN_MANAGER')) && (
  <div className="relative">
                    <label className="mb-1 block text-sm font-bold text-gray-700">
                      Solar Mitra Manager
                    </label>

                    <div className="flex gap-2">
                      <input
                        value={
                          managerSearch
                        }
                        onFocus={() =>
                          setShowManagerOptions(
                            true,
                          )
                        }
                        onChange={(
                          event,
                        ) => {
                          setManagerSearch(
                            event.target
                              .value,
                          );

                          setShowManagerOptions(
                            true,
                          );

                          setMitraForm(
                            (
                              prev: any,
                            ) => ({
                              ...prev,
                              franchiseManagerId:
                                '',
                              franchiseManagerName:
                                '',
                            }),
                          );
                        }}
                        placeholder="Search manager..."
                        className="min-w-0 flex-1 rounded-xl border border-gray-300 px-4 py-3 text-sm"
                      />

                      {managerSearch && (
                        <button
                          type="button"
                          onClick={
                            clearManager
                          }
                          className="rounded-xl border border-gray-300 px-3 text-sm font-bold"
                        >
                          Clear
                        </button>
                      )}
                    </div>

                    {showManagerOptions && (
                      <div className="absolute z-30 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                        {filteredManagers.map(
                          (
                            manager,
                          ) => (
                            <button
                              key={
                                manager.id
                              }
                              type="button"
                              onClick={() =>
                                selectManager(
                                  manager,
                                )
                              }
                              className="block w-full border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50"
                            >
                              <p className="text-sm font-bold text-gray-900">
                                {manager.name ||
                                  `User #${manager.id}`}
                              </p>

                              <p className="text-xs text-gray-500">
                                {
                                  manager.email
                                }
                              </p>
                            </button>
                          ),
                        )}

                        {!filteredManagers.length && (
                          <p className="p-4 text-sm text-gray-500">
                            No Franchise
                            Manager found.
                          </p>
                        )}
                      </div>
                    )}
                    </div>
                 )}
 
                {!isSolarMitraOnly && (
                  <div>
                    <label className="mb-1 block text-sm font-bold text-gray-700">
                      Status
                    </label>

                    <select
                      value={
                        mitraForm.status
                      }
                      disabled={
                        !!editingMitra &&
                        !canPerformMitraAction('UPDATE_STATUS')
                      }
                      onChange={(
                        event,
                      ) =>
                        setMitraForm(
                          (prev: any) => ({
                            ...prev,
                            status:
                              event.target
                                .value,
                          }),
                        )
                      }
                      className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
                    >
                      <option value="ACTIVE">
                        Active
                      </option>
                      <option value="INACTIVE">
                        Inactive
                      </option>
                      <option value="BLOCKED">
                        Blocked
                      </option>
                    </select>
                  </div>
                  )}
                </div>
              </div>

           {(isOwner || isFranchiseHead) &&
  (!editingMitra || canPerformMitraAction('UPDATE_PAYOUT_OVERRIDE')) && (
  <div>
    <h3 className="mb-1 font-black text-gray-900">
      Payout Override
    </h3>

    <p className="mb-3 text-xs text-gray-500">
      Leave blank to use global Solar Mitra settings.
    </p>

    <div className="grid gap-4 md:grid-cols-2">
      <FormField
        label="Payout Amount Override (₹)"
        type="number"
        value={mitraForm.payoutAmountOverride}
        onChange={(value) =>
          setMitraForm((prev: any) => ({
            ...prev,
            payoutAmountOverride: value,
          }))
        }
      />

      <FormField
        label="Required Project Payment Override (%)"
        type="number"
        value={mitraForm.requiredPaymentPercentageOverride}
        onChange={(value) =>
          setMitraForm((prev: any) => ({
            ...prev,
            requiredPaymentPercentageOverride: value,
          }))
        }
      />
    </div>
  </div>
)}

              <div className="flex justify-end gap-3 border-t pt-5">
                <button
  type="button"
  disabled={
    saving ||
    uploadingShopPhoto ||
    showGpsShopCamera
  }
  onClick={() =>
    setShowMitraModal(false)
  }
  className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-bold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
>
  Cancel
</button>

                <button
                  type="submit"
                  disabled={
  saving ||
  uploadingShopPhoto ||
showGpsShopCamera
}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingMitra
                      ? 'Update Solar Mitra'
                      : 'Create Solar Mitra'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMeetingModal && (
  <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3">
    <div className="max-h-[94vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
      <div className="sticky top-0 z-20 flex items-center justify-between border-b bg-white p-5">
        <div>
          <h2 className="text-xl font-black text-gray-900">
            {editingMeeting
              ? 'Update Solar Mitra Meeting'
              : 'New Solar Mitra Meeting / Visit'}
          </h2>

          <p className="text-sm text-gray-500">
            Record prospect visits and ongoing Solar Mitra follow-ups.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setShowMeetingModal(false)
          }
          className="rounded-lg px-3 py-2 text-xl font-bold text-gray-500 hover:bg-gray-100"
        >
          ×
        </button>
      </div>

      <form
        onSubmit={saveMeeting}
        className="space-y-6 p-5"
      >
        {!editingMeeting && (
          <div>
            <h3 className="mb-3 font-black text-gray-900">
              Existing Solar Mitra
            </h3>

            <p className="mb-3 text-xs text-gray-500">
              Optional. Select a Solar Mitra when this is an ongoing follow-up. Leave blank for a new prospect.
            </p>

            <select
              value={
                meetingForm.solarMitraId
              }
              onChange={(event) => {
                const id = Number(
                  event.target.value,
                );

                if (!id) {
                  setMeetingForm(
                    (prev) => ({
                      ...prev,
                      solarMitraId: '',
                    }),
                  );

                  return;
                }

                const selected =
                  mitras.find(
                    (item) =>
                      Number(item.id) ===
                      id,
                  );

                if (selected) {
                  selectExistingMitraForMeeting(
                    selected,
                  );
                }
              }}
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
            >
              <option value="">
                New Prospect / Not Yet Solar Mitra
              </option>

              {mitras.map((item) => (
                <option
                  key={item.id}
                  value={item.id}
                >
                  {item.name}
                  {item.businessName
                    ? ` — ${item.businessName}`
                    : ''}
                  {item.primaryPhone
                    ? ` — ${item.primaryPhone}`
                    : ''}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <h3 className="mb-3 font-black text-gray-900">
            Person / Shop Details
          </h3>

          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="Name *"
              value={meetingForm.name}
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    name: value,
                  }),
                )
              }
            />

            <FormField
              label="Primary Phone *"
              value={
                meetingForm.primaryPhone
              }
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    primaryPhone: value,
                  }),
                )
              }
            />

            <FormField
              label="Business / Shop Name"
              value={
                meetingForm.businessName
              }
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    businessName: value,
                  }),
                )
              }
            />

            <FormField
              label="Area"
              value={meetingForm.area}
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    area: value,
                  }),
                )
              }
            />

            <FormField
              label="City"
              value={meetingForm.city}
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    city: value,
                  }),
                )
              }
            />

            <FormField
              label="Address"
              value={meetingForm.address}
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    address: value,
                  }),
                )
              }
            />
          </div>
        </div>

        <div>
          <h3 className="mb-3 font-black text-gray-900">
            Meeting Schedule
          </h3>

          <LocalizationProvider
            dateAdapter={AdapterDayjs}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <DatePicker
                label="Meeting Date *"
                value={meetingDate}
                onChange={(value) =>
                  setMeetingDate(value)
                }
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />

              <MobileTimePicker
                label="Meeting Time *"
                value={meetingTime}
                onChange={(value) =>
                  setMeetingTime(value)
                }
                ampm
                ampmInClock
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />

              <DatePicker
                label="Next Follow-up Date"
                value={followUpDate}
                onChange={(value) =>
                  setFollowUpDate(value)
                }
                slotProps={{
                  textField: {
                    fullWidth: true,
                  },
                }}
              />

              <MobileTimePicker
                label="Next Follow-up Time"
                value={followUpTime}
                onChange={(value) =>
                  setFollowUpTime(value)
                }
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

          <div className="mt-4">
            <label className="mb-1 block text-sm font-bold text-gray-700">
              Meeting Status *
            </label>

            <select
              value={meetingForm.status}
              onChange={(event) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    status:
                      event.target
                        .value as SolarMitraMeetingStatus,
                  }),
                )
              }
              className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
            >
              <option value="SCHEDULED">
                Scheduled
              </option>

              <option value="COMPLETED">
                Completed
              </option>

              <option value="CANCELLED">
                Cancelled
              </option>

              <option value="ON_HOLD">
                On Hold
              </option>
            </select>
          </div>
        </div>

        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-black text-gray-900">
              Location
            </h3>

            <button
              type="button"
              onClick={
                captureMeetingLocation
              }
              disabled={
                capturingMeetingGps
              }
              className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-700 disabled:opacity-50"
            >
              {capturingMeetingGps
                ? 'Capturing...'
                : '📍 Capture Current GPS'}
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              label="GPS Latitude"
              value={
                meetingForm.gpsLatitude
              }
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    gpsLatitude: value,
                  }),
                )
              }
            />

            <FormField
              label="GPS Longitude"
              value={
                meetingForm.gpsLongitude
              }
              onChange={(value) =>
                setMeetingForm(
                  (prev) => ({
                    ...prev,
                    gpsLongitude: value,
                  }),
                )
              }
            />

            <div className="md:col-span-2">
              <FormField
                label="GPS Address"
                value={
                  meetingForm.gpsAddress
                }
                onChange={(value) =>
                  setMeetingForm(
                    (prev) => ({
                      ...prev,
                      gpsAddress: value,
                    }),
                  )
                }
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="mb-1 font-black text-gray-900">
            Meeting Photos
          </h3>

          <p className="mb-3 text-xs text-gray-500">
            Add up to 2 photos. Images are compressed before upload.
          </p>

          <input
            ref={meetingPhotoInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={
              handleMeetingPhotoSelect
            }
            className="hidden"
          />

          <button
            type="button"
            onClick={() =>
              meetingPhotoInputRef.current?.click()
            }
            disabled={
              meetingPhotoPreviews.length >=
              2
            }
            className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm font-bold text-orange-700 disabled:opacity-50"
          >
            📷 Add Photo
          </button>

          {!!meetingPhotoPreviews.length && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-lg">
              {meetingPhotoPreviews.map(
                (url, index) => (
                  <div
                    key={`${url}-${index}`}
                    className="relative overflow-hidden rounded-xl border bg-gray-50"
                  >
                    <img
                      src={url}
                      alt={`Meeting photo ${index + 1}`}
                      className="h-40 w-full object-cover"
                    />

                    <button
                      type="button"
                      onClick={() =>
                        removeMeetingPhoto(
                          index,
                        )
                      }
                      className="absolute right-2 top-2 rounded-full bg-black/70 px-2.5 py-1 text-xs font-black text-white"
                    >
                      ×
                    </button>
                  </div>
                ),
              )}
            </div>
          )}
        </div>

        <div>
          <h3 className="mb-1 font-black text-gray-900">
            Audio Proof
          </h3>

          <p className="mb-3 text-xs text-gray-500">
            Optional recorded call or other audio proof. Upload only.
          </p>

          <input
            ref={meetingAudioInputRef}
            type="file"
            accept="audio/*"
            onChange={
              handleMeetingAudioSelect
            }
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                meetingAudioInputRef.current?.click()
              }
              className="rounded-xl border border-gray-300 px-4 py-2.5 text-sm font-bold text-gray-700"
            >
              🎵 Upload Audio
            </button>

            {meetingAudioPreview && (
              <>
                <audio
                  controls
                  src={
                    meetingAudioPreview
                  }
                  className="max-w-full"
                />

                <button
                  type="button"
                  onClick={
                    removeMeetingAudio
                  }
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-bold text-red-700"
                >
                  Remove
                </button>
              </>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-1 font-black text-gray-900">
            Supporting Document
          </h3>

          <p className="mb-3 text-xs text-gray-500">
            Optional PDF or image document.
          </p>

          <div className="grid gap-3 md:grid-cols-[1fr_auto]">
            <input
              value={
                meetingDocumentName
              }
              onChange={(event) =>
                setMeetingDocumentName(
                  event.target.value,
                )
              }
              placeholder="Document name (optional)"
              className="rounded-xl border border-gray-300 px-4 py-3 text-sm"
            />

            <input
              ref={
                meetingDocumentInputRef
              }
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              onChange={(event) =>
                setMeetingDocumentFile(
                  event.target
                    .files?.[0] ||
                    null,
                )
              }
              className="rounded-xl border border-gray-300 px-3 py-2 text-sm"
            />
          </div>

          {!!editingMeeting?.documents
            ?.length && (
            <div className="mt-3 flex flex-wrap gap-2">
              {editingMeeting.documents.map(
                (document) => (
                  <a
                    key={document.id}
                    href={
                      document.fileUrl
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-xs font-bold text-gray-700"
                  >
                    {document.documentName ||
                      document.fileName ||
                      'View Document'}
                  </a>
                ),
              )}
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-sm font-bold text-gray-700">
            Notes / Update
          </label>

          <textarea
            value={meetingForm.notes}
            onChange={(event) =>
              setMeetingForm(
                (prev) => ({
                  ...prev,
                  notes:
                    event.target.value,
                }),
              )
            }
            rows={4}
            placeholder="Meeting discussion, update, next action..."
            className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
          />
        </div>

        <div className="flex justify-end gap-3 border-t pt-5">
          <button
            type="button"
            onClick={() =>
              setShowMeetingModal(
                false,
              )
            }
            className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-bold text-gray-700"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={
              saving ||
              uploadingMeetingFiles ||
              capturingMeetingGps
            }
            className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving ||
            uploadingMeetingFiles
              ? 'Saving...'
              : editingMeeting
                ? 'Update Meeting'
                : 'Save Meeting'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

{convertingMeeting && (
  <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/60 p-3">
    <div className="w-full max-w-xl rounded-2xl bg-white shadow-2xl">
      <div className="flex items-center justify-between border-b p-5">
        <div>
          <h2 className="text-xl font-black text-gray-900">
            Create Solar Mitra
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Prospect details will be taken from this meeting.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setConvertingMeeting(
              null,
            );
            setConvertSliderValue(
              0,
            );
          }}
          className="rounded-lg px-3 py-2 text-xl font-bold text-gray-500"
        >
          ×
        </button>
      </div>

      <form
        onSubmit={
          convertMeetingToSolarMitra
        }
        className="space-y-5 p-5"
      >
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-4">
          <p className="font-black text-gray-900">
            {convertingMeeting.name}
          </p>

          {convertingMeeting.businessName && (
            <p className="mt-1 text-sm font-semibold text-gray-700">
              {
                convertingMeeting.businessName
              }
            </p>
          )}

          <p className="mt-1 text-sm text-gray-600">
            {
              convertingMeeting.primaryPhone
            }
          </p>

          {(convertingMeeting.area ||
            convertingMeeting.city) && (
            <p className="mt-1 text-sm text-gray-600">
              {[
                convertingMeeting.area,
                convertingMeeting.city,
              ]
                .filter(Boolean)
                .join(', ')}
            </p>
          )}

          {convertingMeeting.address && (
            <p className="mt-1 text-sm text-gray-600">
              {
                convertingMeeting.address
              }
            </p>
          )}
        </div>

        <div>
  <label className="mb-1 block text-sm font-semibold text-gray-700">
    Shop Status *
  </label>

  <select
    value={conversionForm.shopStatus}
    onChange={(e) =>
      setConversionForm((prev) => ({
        ...prev,
        shopStatus: e.target.value,
      }))
    }
    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm"
    required
  >
    <option value="">Select Shop Status</option>
    <option value="WITH_SHOP">With Shop</option>
    <option value="WITHOUT_SHOP">Without Shop</option>
  </select>
</div>

<div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
  <p className="text-sm font-semibold text-blue-900">
    Automatic CRM Login Credentials
  </p>

  <p className="mt-1 text-xs text-blue-700">
    Email will be generated automatically using the
    Business / Shop Name. The primary 10-digit mobile
    number will be used as the default password.
  </p>
</div>

        <div className="flex justify-end gap-3 border-t pt-5">
          <button
            type="button"
            onClick={() => {
              setConvertingMeeting(
                null,
              );
              setConvertSliderValue(
                0,
              );
            }}
            className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-bold text-gray-700"
          >
            Cancel
          </button>

          <button
            type="submit"
            disabled={saving}
            className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
          >
            {saving
              ? 'Creating...'
              : 'Create Solar Mitra'}
          </button>
        </div>
      </form>
    </div>
  </div>
)}

      {showReferralModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-3">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b p-5">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  Add Solar Mitra Referral
                </h2>

                <p className="text-sm text-gray-500">
                  Saving this referral creates the Lead immediately.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  setShowReferralModal(
                    false,
                  )
                }
                className="rounded-lg px-3 py-2 text-xl font-bold text-gray-500"
              >
                ×
              </button>
            </div>

            <form
              onSubmit={saveReferral}
              className="space-y-4 p-5"
            >
              {!isSolarMitraOnly ? (
  <div className="relative">
    <label className="mb-1 block text-sm font-bold text-gray-700">
      Solar Mitra *
    </label>

                <input
                  value={
                    referralMitraSearch
                  }
                  onFocus={() =>
                    setShowReferralMitraOptions(
                      true,
                    )
                  }
                  onChange={(event) => {
                    setReferralMitraSearch(
                      event.target.value,
                    );

                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        solarMitraId:
                          '',
                      }),
                    );

                    setShowReferralMitraOptions(
                      true,
                    );
                  }}
                  placeholder="Search name, business, phone or city..."
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
                />

                {showReferralMitraOptions && (
                  <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-xl">
                    {filteredReferralMitraOptions.map(
                      (item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            selectReferralMitra(
                              item,
                            )
                          }
                          className="block w-full border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50"
                        >
                          <p className="font-bold text-gray-900">
                            {item.name}
                          </p>

                          <p className="text-xs text-gray-500">
                            {[
                              item.businessName,
                              item.primaryPhone,
                              item.city,
                            ]
                              .filter(
                                Boolean,
                              )
                              .join(
                                ' · ',
                              )}
                          </p>
                        </button>
                      ),
                    )}

                    {!filteredReferralMitraOptions.length && (
                      <p className="p-4 text-sm text-gray-500">
                        No active Solar Mitra found.
                      </p>
                    )}
                                    </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3">
                <p className="text-sm font-bold text-green-800">
                  Your Personal Referral
                </p>

                <p className="mt-1 text-xs text-green-700">
                  This customer referral will be registered
                  under your own Solar Mitra account.
                </p>
              </div>
            )}

              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  label="Customer Name *"
                  value={
                    referralForm.customerName
                  }
                  onChange={(value) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        customerName:
                          value,
                      }),
                    )
                  }
                />

                <FormField
                  label="Customer Phone *"
                  value={
                    referralForm.customerPhone
                  }
                  onChange={(value) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        customerPhone:
                          value,
                      }),
                    )
                  }
                />

                <FormField
                  label="Alternate Phone"
                  value={
                    referralForm.alternatePhone
                  }
                  onChange={(value) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        alternatePhone:
                          value,
                      }),
                    )
                  }
                />

                <FormField
                  label="City"
                  value={
                    referralForm.customerCity
                  }
                  onChange={(value) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        customerCity:
                          value,
                      }),
                    )
                  }
                />

                <FormField
                  label="Area"
                  value={
                    referralForm.customerArea
                  }
                  onChange={(value) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        customerArea:
                          value,
                      }),
                    )
                  }
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Customer Address
                </label>

                <textarea
                  rows={2}
                  value={
                    referralForm.customerAddress
                  }
                  onChange={(event) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        customerAddress:
                          event.target
                            .value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  Remarks
                </label>

                <textarea
                  rows={3}
                  value={
                    referralForm.remarks
                  }
                  onChange={(event) =>
                    setReferralForm(
                      (prev: any) => ({
                        ...prev,
                        remarks:
                          event.target
                            .value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm"
                />
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-blue-800">
                There is no separate approval or conversion step.
                This submission will create an unassigned CRM Lead
                immediately.
              </div>

              <div className="flex justify-end gap-3 border-t pt-4">
                <button
                  type="button"
                  onClick={() =>
                    setShowReferralModal(
                      false,
                    )
                  }
                  className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-bold"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving
                    ? 'Creating...'
                    : 'Create Referral & Lead'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Direct Project Incentive Settlement */}

{showPaidModal &&
  selectedPayout &&
  (
    userRoles.includes('OWNER') ||
    userRoles.includes('ACCOUNT_MANAGER')
  ) && (
    <IncentiveSettlementModal
      key={`project-${selectedPayout.id}`}
      category="PROJECT"
      payoutId={selectedPayout.id}
      beneficiaryName={
        selectedPayout.solarMitraName || ''
      }
      onClose={() => {
        setShowPaidModal(false);
        setSelectedPayout(null);
      }}
      onSettled={() => {
        setShowPaidModal(false);
        setSelectedPayout(null);

        alert(
          'Solar Mitra Project incentive settled successfully.',
        );

        void Promise.all([
          loadPayouts(),
          loadReferrals(),
        ]).catch((error) => {
          console.error(
            'Unable to refresh payout records',
            error,
          );
        });
      }}
    />
)}


{/* Creator Incentive Settlement */}

{showCreatorPayoutPaidModal &&
  selectedCreatorPayout &&
  (
    userRoles.includes('OWNER') ||
    userRoles.includes('ACCOUNT_MANAGER')
  ) && (
    <IncentiveSettlementModal
      key={`creator-${selectedCreatorPayout.id}`}
      category="CREATOR"
      payoutId={selectedCreatorPayout.id}
      beneficiaryName={
        selectedCreatorPayout.creatorName || ''
      }
      onClose={() => {
        setShowCreatorPayoutPaidModal(false);
        setSelectedCreatorPayout(null);
      }}
      onSettled={() => {
        setShowCreatorPayoutPaidModal(false);
        setSelectedCreatorPayout(null);

        alert(
          'Solar Mitra Creator incentive settled successfully.',
        );

        void loadCreatorPayouts().catch(
          (error) => {
            console.error(
              'Unable to refresh Creator payouts',
              error,
            );
          },
        );
      }}
    />
)}

      {qrMitra && qrDataUrl && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center bg-black/50 p-3">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black text-gray-900">
              Solar Mitra Referral QR
            </h2>

            <p className="mt-1 font-bold text-orange-600">
              {qrMitra.name}
            </p>

            {qrMitra.businessName && (
              <p className="text-sm text-gray-500">
                {
                  qrMitra.businessName
                }
              </p>
            )}

            <img
              src={qrDataUrl}
              alt={`Referral QR for ${qrMitra.name}`}
              className="mx-auto mt-5 w-full max-w-[300px] rounded-xl border border-gray-200 p-2"
            />

            <p className="mt-4 break-all text-xs text-gray-500">
              {getPublicReferralUrl(
                qrMitra,
              )}
            </p>

            <div className="mt-5 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() =>
                  copyReferralLink(
                    qrMitra,
                  )
                }
                className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-bold"
              >
                Copy Link
              </button>

              <button
                type="button"
                onClick={downloadQr}
                className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-bold text-white"
              >
                Save / Share QR
              </button>

              <button
                type="button"
                onClick={() => {
                  setQrMitra(null);
                  setQrDataUrl('');
                }}
                className="rounded-xl bg-gray-100 px-4 py-2 text-sm font-bold text-gray-700"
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

function FormField({
  label,
  value,
  onChange,
  type = 'text',
}: {
  label: string;
  value: string | number;
  onChange: (value: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-sm font-bold text-gray-700">
        {label}
      </label>

      <input
        type={type}
        value={value}
        onChange={(event) =>
          onChange(event.target.value)
        }
        className="w-full rounded-xl border border-gray-300 px-4 py-3 text-sm outline-none focus:border-orange-500"
      />
    </div>
  );
}