'use client';

import MarkDisputedButton from '@/components/project-disputes/MarkDisputedButton';

import ContractorWhatsappConfirmations from './ContractorWhatsappConfirmations';


import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';
import dayjs, { Dayjs } from 'dayjs';
import axios from 'axios';
import Link from 'next/link';
import {
  useParams,
  useRouter,
  useSearchParams,
} from 'next/navigation';
import CustomerUpdatesTab from '@/app/components/meeting/project/CustomerUpdatesTab';
import ProjectReworkTab from '@/app/components/meeting/project/ProjectReworkTab';
import SearchableUserSelect from '@/app/components/meeting/common/SearchableUserSelect';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const compressImageFile = async (file: File): Promise<File> => {
  if (!file.type.startsWith('image/')) return file;

  if (file.size <= 1024 * 1024) return file;

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      const maxWidth = 1600;
      const scale = Math.min(1, maxWidth / img.width);

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);

      const ctx = canvas.getContext('2d');

      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(file);
        return;
      }

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);

          if (!blob) {
            resolve(file);
            return;
          }

          resolve(
            new File([blob], file.name.replace(/\.(png|jpg|jpeg|webp)$/i, '.jpg'), {
              type: 'image/jpeg',
              lastModified: Date.now(),
            }),
          );
        },
        'image/jpeg',
        0.78,
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
};

type Project = {
  id: number;
  customerName?: string;
  customerPhone?: string;
  city?: string;
  zone?: string;
  branchName?: string;
  projectOwnerName?: string;
projectOwnerRole?: string;
projectOwnerId?: number;
telecallerId?: number;
telecallerName?: string;
telecallerRole?: string;

telecallingAssistantId?: number;
telecallingAssistantName?: string;
telecallingAssistantRole?: string;

leadManagerId?: number;
leadManagerName?: string;
leadManagerRole?: string;

meetingManagerId?: number;
meetingManagerName?: string;
meetingManagerRole?: string;
  electricityKNumber?: string;
  customerGmail?: string;
  customerUserId?: number;
customerUserName?: string;
customerId?: number;
customerCode?: string;
  aadhaarLinkedMobile?: string;
  panelBrand?: string;
  dcrPanelCount?: number;
  nonDcrPanelCount?: number;
  converterBrand?: string;
  converterCapacity?: string;
  converterPhase?: string;
  structureType?: string;
  structureCapacityKw?: string;
  buildingHeight?: string;
  projectType?: string;
marginMoney?: number;
applicableMargin?: number;
loanAmount?: number;
  subsidyType?: string;
  projectCost?: number;
  discomName?: string;
  discomExpenditureType?: string;
  discomExpenditureAmount?: number;
  expectedLagat?: number;
  expectedProfit?: number;
  status?: string;
  subsidyCategory?: string;
  projectWorkState?: string;
projectWorkStateReason?: string;
projectWorkStateUpdatedAt?: string;
projectWorkStateUpdatedByName?: string;
  projectManagerApprovalStatus?: string;
projectManagerApprovalNote?: string;
  marketingHeadApprovalStatus?: string;
  marketingHeadApprovalNote?: string;
  ownerApprovalStatus?: string;
  ownerApprovalNote?: string;
  remarks?: string;
  createdAt?: string;
    address?: string;
  gpsAddress?: string;
  gpsLatitude?: number;
  gpsLongitude?: number;
  locationUpdatedBy?: number;
locationUpdatedByName?: string;
locationUpdatedByRole?: string;
locationUpdatedAt?: string;
  finalCost?: number;
  solarFranchiseUserId?: number;
solarFranchiseName?: string;
solarFranchisePhone?: string;
};

type ProjectDocument = {
  id: number;
  documentType?: string;
  department?: string;
  fileName?: string;
  fileUrl?: string;
  uploadedByRole?: string;
  remarks?: string;
  visibleToCustomer?: boolean;
  createdAt?: string;
};

type MaterialMaster = {
  id: number;
  name: string;
  category?: string;
  unit?: string;
  brand?: string;
  rate?: number;
  gstPercent?: number;
};

type MaterialRequestRow = {
  materialId: string;
  materialName: string;
  category: string;
  unit: string;
  brand: string;
  rate: string;
  quantity: string;
  reservedQuantity?: number;
issuedQuantity?: number;
issuePendingQuantity?: number;
  gstPercent: string;
  totalAmount: number;
  remarks: string;
};

type MaterialRequest = {
  id: number;
  title?: string;
  remarks?: string;
  requestedByName?: string;
  requestedByRole?: string;
  totalAmount?: number;
  status?: string;
  createdAt?: string;
  items?: MaterialRequestRow[];
};

type ProjectStockMovement = {
  id: number;

  projectId?: number | null;
  stockItemId?: number | null;
  materialId?: number | null;

  materialName?: string;
  category?: string;
  brand?: string;

  branchId?: number | null;
  branchName?: string;

  movementType?: string;
  quantity?: number;

  sourceType?: string;
  sourceId?: number | null;

  remarks?: string;

  createdBy?: number | null;
  createdByName?: string;

  createdAt?: string;
};

type ProjectLagatMaterialRow = {
  id: number;
  materialId?: number | null;
  materialName?: string;
  branchName?: string;
  quantity?: number;
  rate?: number;
  totalAmount?: number;
  issuedByName?: string;
  remarks?: string;
  createdAt?: string;
};

type ProjectLagatContractorRow = {
  id: number;
  contractorId?: number;
  contractorName?: string;
  workScope?: string;
  status?: string;
  amount?: number;
  scheduledDate?: string;
  createdAt?: string;
};

type ProjectLagatExpenseRow = {
  id: number;
  expenseNumber?: string;
  expenseDate?: string;
  purpose?: string;
  amount?: number;
  proofUrl?: string | null;
  remarks?: string;
  expenseStatus?: string;
  approvalStatus?: string;
  createdByName?: string;
  approvedByName?: string;
  createdAt?: string;
};

type ProjectLagatSummary = {
  project: {
    id: number;
    customerName?: string;
    kNumber?: string;
    status?: string;
    projectWorkState?: string;
    projectAmount?: number;
  };

  payment: {
    totalRevenueReceived: number;
    paymentPercentage: number;
    twentyPercentReached: boolean;
    twentyPercentReachedAt?: string | null;
    twentyPercentThresholdAmount: number;
  };

  material: {
    total: number;
    rows: ProjectLagatMaterialRow[];
  };

  contractor: {
    total: number;
    rows: ProjectLagatContractorRow[];
  };

  otherExpenditure: {
    total: number;
    rows: ProjectLagatExpenseRow[];
  };

  totals: {
    materialLagat: number;
    contractorLagat: number;
    otherExpenditure: number;
    totalLagat: number;
    totalRevenueReceived: number;
    netProfit: number;
  };
};

type ProjectComment = {
  id: number;
  projectId: number;
  department?: string;
  comment?: string;
  createdByName?: string;
  createdByRole?: string;
  createdAt?: string;
};

type ExecutionActivity = {
  id: number;
  projectId: number;
  activityType?: string;
  status?: string;
  scheduledDate?: string;
  completedDate?: string;
  inspectionDeadline?: string;
  proofRequired?: boolean;
  remarks?: string;
  assignedToName?: string;
  createdByName?: string;
  updatedByName?: string;
  createdAt?: string;
};

type ExecutionProof = {
  id: number;
  activityId: number;
  projectId: number;
  fileUrl?: string;
  latitude?: string;
  longitude?: string;
  uploadedByName?: string;
  createdAt?: string;
};

type ProjectEditHistory = {
  id: number;
  projectId: number;
  fieldName?: string;
  oldValue?: string;
  newValue?: string;
  changedByName?: string;
  changedByRole?: string;
  createdAt?: string;
};

type PaymentInstallment = {
  id: number;
  projectId: number;

  label?: string;

  amount?: number;
  paidAmount?: number;
  pendingAmount?: number;

  dueDate?: string;
  paidDate?: string;

  status?: string;

  paymentMode?: string;
  transactionId?: string;
  remarks?: string;

  collectedByName?: string;

  approvalStatus?: string;

  createdAt?: string;
};

type LoanCoApplicant = {
  id: number;

  fullName?: string;
  relationWithCustomer?: string;
  mobileNumber?: string;

  aadhaarNumber?: string;
  aadhaarFrontUrl?: string;
  aadhaarBackUrl?: string;

  panNumber?: string;
  panCardUrl?: string;

  bankName?: string;
  accountNumber?: string;
  ifscCode?: string;
  bankProofUrl?: string;

  remarks?: string;

  createdByName?: string;
  createdAt?: string;
};

type ContractorAssignment = {
  id: number;
  projectId: number;
  contractorId: number;
  contractorName?: string;
  contractorPhone?: string;
  workScope?: string;
  assignedWorkItems?: string[];

  scheduledDate?: string;
  startedAt?: string;
  completedAt?: string;

  amount?: number;
  status?: string;
  remarks?: string;
  assignedByName?: string;
  createdAt?: string;
};

type CleaningAssignment = {
  id: number;
  projectId: number;
  contractorId: number;
  contractorName?: string;
  contractorPhone?: string;
  cleaningDate?: string;
  cleaningTime?: string;
  status?: string;
  remarks?: string;
  completionRemarks?: string;
  proofUrl?: string;
  proofLatitude?: string;
  proofLongitude?: string;
  proofGpsAddress?: string;
  completedAt?: string;
  assignedByName?: string;
  createdAt?: string;
  project?: any;
};

type ContractorProof = {
  id: number;
  assignmentId: number;
  proofType?: string;
  fileUrl?: string;
  latitude?: string;
  longitude?: string;
  gpsAddress?: string;
  remarks?: string;
  uploadedByName?: string;
  createdAt?: string;

  isHidden?: boolean;
  hiddenByName?: string;
  hiddenReason?: string;
  hiddenAt?: string;
  replacedByProofId?: number;
};

type ContractorRemainingMaterial = {
  id: number;
  projectId: number;
  assignmentId: number;
  contractorId: number;
  contractorName?: string;
  notes: string;
  photoUrls?: string[];
  latitude?: number;
  longitude?: number;
  gpsAddress?: string;
  reportedByName?: string;
  reportedByRole?: string;
  createdAt: string;
};

type ContractorComment = {
  id: number;
  projectId: number;
  assignmentId: number;
  comment?: string;
  commentType?: string;
  createdByName?: string;
  createdByRole?: string;
  createdAt?: string;
};

type ProjectContractorMaster = {
  id: number;
  contractorName?: string;
  phone?: string;
  alternatePhone?: string;
  city?: string;
  address?: string;
  linkedUserId?: number;
  remarks?: string;
  isActive?: boolean;
};

type CustomerMaster = {
  id: number;
  customerCode?: string;
  customerName?: string;
  mobile?: string;
  email?: string;
  electricityKNumber?: string;
  address?: string;
  city?: string;
  zone?: string;
  branchName?: string;
};

type ProjectPanelOption = {
  id: number;
  label: string;
  brandName: string;
  capacityWatt: number;
  panelCategory: 'DCR' | 'NONDCR';
  panelType: 'P Type' | 'N Type';
};

type ProjectInverterOption = {
  id: string;
  label: string;
  inverterType: 'ONGRID' | 'HYBRID';
  brandName: string;
  capacity: number;
  phase: string;
};

function money(value?: number) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

function Field({ label, value }: { label: string; value?: string | number }) {
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <p className="text-xs text-gray-500">{label}</p>
      <p className="mt-1 font-semibold text-gray-800">{value || '-'}</p>
    </div>
  );
}

const DOCUMENT_TYPE_LABELS: Record<string, string> = {
  LOAN_DOCUMENT: 'Proposal / Quotation',
  CUSTOMER_PHOTO: 'Customer Photo',
  SITE_PHOTO: 'Site Photo',
  BANK_DOCUMENT: 'Bank Document',
  PROPERTY_DOCUMENT: 'Property Document',
  AADHAAR: 'Aadhaar Card',
  AADHAAR_CARD: 'Aadhaar Card',
  PAN_CARD: 'PAN Card',
  ELECTRICITY_BILL: 'Electricity Bill',
  VENDOR_AGREEMENT: 'Vendor Agreement',
  APPLICATION: 'Application',
E_TOKAN: 'E-Tokan',
FEASIBILITY: 'Feasibility',
NET_METERING: 'Net Metering',
DIGITAL_LATTER: 'Digital Latter',
RTS_VENDOR_FEASIBILITY_REPORT: 'RTS Vendor Feasibility Report',
STATE_SUBSIDY: 'State Subsidy',

TESTING_REPORT: 'Testing Report',
FILE_ACKNOWLEDGEMENT: 'File Acknowledgement',
DEMAND_ESTIMATE_NOTE: 'Demand / Estimated Note',

WCR: 'WCR',
DCR: 'DCR',
VENDOR_AGREEMENT_STAMP: 'Vendor Agreement (Stamp)',
PANEL_WARRANTY_CARD_DOCUMENT: 'Panel Warranty Card',
INVERTER_WARRANTY_CARD_DOCUMENT: 'Inverter Warranty Card',
FINAL_INVOICE: 'Final Invoice',
};

const getDocumentTypeLabel = (documentType?: string) => {
  if (!documentType) return 'Document';

  return (
    DOCUMENT_TYPE_LABELS[documentType] ||
    documentType.replaceAll('_', ' ')
  );
};

const DOCUMENT_TYPES_BY_DEPARTMENT: Record<
  string,
  { value: string; label: string }[]
> = {
  PROJECT_CREATION: [
    { value: 'VENDOR_AGREEMENT', label: 'Vendor Agreement' },
    { value: 'AADHAAR_CARD', label: 'Aadhaar Card' },
    { value: 'ELECTRICITY_BILL', label: 'Electricity Bill' },
    { value: 'PAN_CARD', label: 'PAN Card' },
    { value: 'BANK_DOCUMENT', label: 'Bank Document' },
    { value: 'CUSTOMER_PHOTO', label: 'Customer Photo' },
    { value: 'SITE_PHOTO', label: 'Site Photo' },
    { value: 'LOAN_DOCUMENT', label: 'Proposal / Quotation' },
    { value: 'PROPERTY_DOCUMENT', label: 'Property Document' },
  ],

  LOAN: [
    { value: 'APPLICATION', label: 'Application' },
    { value: 'E_TOKAN', label: 'E-Tokan' },
    { value: 'FEASIBILITY', label: 'Feasibility' },
    { value: 'NET_METERING', label: 'Net Metering' },
    { value: 'DIGITAL_LATTER', label: 'Digital Letter' },
    {
      value: 'RTS_VENDOR_FEASIBILITY_REPORT',
      label: 'RTS Vendor Feasibility Report',
    },
    { value: 'STATE_SUBSIDY', label: 'State Subsidy' },
  ],

  ELECTRICITY: [
    { value: 'TESTING_REPORT', label: 'Testing Report' },
    {
      value: 'FILE_ACKNOWLEDGEMENT',
      label: 'File Acknowledgement',
    },
    {
      value: 'DEMAND_ESTIMATE_NOTE',
      label: 'Demand / Estimated Note',
    },
  ],

  SUBSIDY: [
    { value: 'WCR', label: 'WCR' },
    { value: 'DCR', label: 'DCR' },
    {
      value: 'VENDOR_AGREEMENT_STAMP',
      label: 'Vendor Agreement (Stamp)',
    },
    {
      value: 'PANEL_WARRANTY_CARD_DOCUMENT',
      label: 'Panel Warranty Card',
    },
    {
      value: 'INVERTER_WARRANTY_CARD_DOCUMENT',
      label: 'Inverter Warranty Card',
    },
    { value: 'FINAL_INVOICE', label: 'Final Invoice' },
  ],

  PROJECT_MANAGEMENT: [
    { value: 'OTHER', label: 'Other' },
  ],

  PAYMENT_COLLECTION: [
    { value: 'PAYMENT_RECEIPT', label: 'Payment Receipt' },
  ],

  CUSTOMER: [
    { value: 'OTHER', label: 'Other' },
  ],

  OTHER: [
    { value: 'OTHER', label: 'Other' },
  ],
};

const CONTRACTOR_WORK_ITEMS = [
  'STRUCTURE_WORK',
  'STRUCTURE_INSPECTION',
  'PILLAR_WORK',
  'PILLAR_INSPECTION',
  'PANEL_INSTALLATION',
  'INVERTER_INSTALLATION',
  'WIRING',
  'EARTHING',
  'SOLAR_METER_WORK',
  'NET_METER_WORK',
  'GENERATION_WORK',
  'OTHER',
];

const CONTRACTOR_WORK_SCOPE_OPTIONS = [
  {
    value: 'FULL_PROJECT',
    label: 'Full Project Contractor',
    description: 'Handles structure, electrical, installation and all final proofs.',
  },
  {
    value: 'STRUCTURE_TEAM',
    label: 'Structure Team',
    description: 'Handles only structure and pillar related work proofs.',
  },
  {
    value: 'ELECTRICAL_TEAM',
    label: 'Electrical Team',
    description: 'Handles inverter, meter, wiring and earthing related proofs.',
  },
  {
    value: 'INSTALLATION_TEAM',
    label: 'Installation Team',
    description: 'Handles panel serial, panel with client and installation proofs.',
  },
  {
    value: 'OTHER',
    label: 'Other Work',
    description: 'For special work not covered in above categories.',
  },
];

const CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE: Record<string, string[]> = {
  FULL_PROJECT: [
    'STRUCTURE_PHOTO',
    'PILLAR_PHOTO',
    'PANEL_SERIAL_NUMBER_PHOTO',
    'INVERTER_PHOTO',
    'SOLAR_METER_PHOTO',
    'NET_METER_PHOTO',
    'EARTHING_WITH_CLIENT_PHOTO',
    'PANEL_WITH_CLIENT_PHOTO',
  ],
  STRUCTURE_TEAM: [
    'STRUCTURE_PHOTO',
    'PILLAR_PHOTO',
    'PANEL_WITH_CLIENT_PHOTO',
  ],
  ELECTRICAL_TEAM: [
    'INVERTER_PHOTO',
    'SOLAR_METER_PHOTO',
    'NET_METER_PHOTO',
    'EARTHING_WITH_CLIENT_PHOTO',
  ],
  INSTALLATION_TEAM: [
    'PANEL_SERIAL_NUMBER_PHOTO',
    'PANEL_WITH_CLIENT_PHOTO',
    'INVERTER_PHOTO',
  ],
  OTHER: ['OTHER'],
};

const formatContractorLabel = (value?: string) =>
  String(value || 'FULL_PROJECT').replaceAll('_', ' ');

const getContractorProofProgress = (
  workScope: string | undefined,
  uploadedProofs: ContractorProof[],
) => {
  const requiredProofs =
    CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[
      workScope || 'FULL_PROJECT'
    ] || [];

  const uploadedRequiredCount = requiredProofs.filter(
    (requiredProof) =>
      uploadedProofs.some(
  (proof) =>
    proof.proofType === requiredProof &&
    !proof.isHidden,
),
  ).length;

  const totalRequired = requiredProofs.length;

  const percentage =
    totalRequired > 0
      ? Math.round(
          (uploadedRequiredCount / totalRequired) * 100,
        )
      : 0;

  return {
    uploadedRequiredCount,
    totalRequired,
    percentage,
  };
};

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();

  const projectId = params?.id as string;

  const requestedTab =
    searchParams.get('tab');

  const requestedSection =
    searchParams.get('section');

    const handledModalNavigationRef =
  useRef<string | null>(
    null,
  );

  const pdfRef =
    useRef<HTMLDivElement | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [siteLocationForm, setSiteLocationForm] =
  useState({
    address: '',
    gpsAddress: '',
    gpsLatitude: '',
    gpsLongitude: '',
  });

const [
  siteLocationSaving,
  setSiteLocationSaving,
] = useState(false);

const [
  siteLocationCapturing,
  setSiteLocationCapturing,
] = useState(false);
  const [currentUserRoles, setCurrentUserRoles] = useState<string[]>([]);
  const [
  currentUserId,
  setCurrentUserId,
] = useState<number | null>(null);
  const [contractorAssignments, setContractorAssignments] =
  useState<ContractorAssignment[]>([]);
  const [contractorProofs, setContractorProofs] =
  useState<Record<number, ContractorProof[]>>({});

  const [contractorProofActionId, setContractorProofActionId] =
  useState<number | null>(null);

const [contractorReplacementFiles, setContractorReplacementFiles] =
  useState<Record<number, File | null>>({});

const [
  contractorRemainingMaterials,
  setContractorRemainingMaterials,
] = useState<Record<number, ContractorRemainingMaterial[]>>({});

const [contractorComments, setContractorComments] =
  useState<Record<number, ContractorComment[]>>({});

const [contractorCommentText, setContractorCommentText] =
  useState<Record<number, string>>({});

const [contractorCommentLoadingId, setContractorCommentLoadingId] =
  useState<number | null>(null);
  const [contractors, setContractors] =
  useState<ProjectContractorMaster[]>([]);

const [contractorLoading, setContractorLoading] = useState(false);
const [updatingContractorAssignmentId, setUpdatingContractorAssignmentId] =
  useState<number | null>(null);

  const [
  reassigningContractorAssignmentId,
  setReassigningContractorAssignmentId,
] = useState<number | null>(null);

const [
  contractorReassignLoadingId,
  setContractorReassignLoadingId,
] = useState<number | null>(null);

const [contractorReassignForm, setContractorReassignForm] =
  useState({
    contractorMasterId: '',
    contractorId: '',
    contractorName: '',
    contractorPhone: '',
    scheduledDate: '',
    amount: '',
    reason: '',
  });

const [contractorForm, setContractorForm] = useState({
  contractorMasterId: '',
  contractorId: '',
  contractorName: '',
  contractorPhone: '',
  workScope: 'FULL_PROJECT',
  assignedWorkItems: [] as string[],
  scheduledDate: '',
  amount: '',
  remarks: '',
});

const [cleaningAssignments, setCleaningAssignments] =
  useState<CleaningAssignment[]>([]);

const [todayCleaning, setTodayCleaning] =
  useState<CleaningAssignment[]>([]);

const [overdueCleaning, setOverdueCleaning] =
  useState<CleaningAssignment[]>([]);

const [upcomingCleaning, setUpcomingCleaning] =
  useState<CleaningAssignment[]>([]);

const [selectedCleaningDate, setSelectedCleaningDate] =
  useState<Dayjs | null>(null);

const [selectedDateCleaning, setSelectedDateCleaning] =
  useState<CleaningAssignment[]>([]);

const [cleaningLoading, setCleaningLoading] = useState(false);

const [cleaningForm, setCleaningForm] = useState({
  contractorMasterId: '',
  contractorId: '',
  contractorName: '',
  contractorPhone: '',
  cleaningDate: '',
  cleaningTime: '',
  remarks: '',
});

const [pendingRescheduleRequests, setPendingRescheduleRequests] =
  useState<any[]>([]);

  const [documents, setDocuments] = useState<ProjectDocument[]>([]);

const [uploading, setUploading] = useState(false);

const [selectedFiles, setSelectedFiles] =
  useState<File[]>([]);

const [documentType, setDocumentType] = useState('OTHER');

const [department, setDepartment] =
  useState('PROJECT_CREATION');

const [documentRemarks, setDocumentRemarks] =
  useState('');

  const [visibleToCustomer, setVisibleToCustomer] = useState(false);
const [notifyCustomer, setNotifyCustomer] = useState(false);

  const [activeTab, setActiveTab] =
  useState('PROJECT_CREATION');

  const [marketingHeadNote, setMarketingHeadNote] = useState('');
const [ownerNote, setOwnerNote] = useState('');
const [approvalLoading, setApprovalLoading] = useState(false);

  const [materials, setMaterials] = useState<MaterialMaster[]>([]);
const [materialRequests, setMaterialRequests] = useState<MaterialRequest[]>([]);
const [
  projectStockMovements,
  setProjectStockMovements,
] = useState<ProjectStockMovement[]>([]);

const [
  projectStockMovementsLoading,
  setProjectStockMovementsLoading,
] = useState(false);

const [
  projectLagatSummary,
  setProjectLagatSummary,
] = useState<ProjectLagatSummary | null>(
  null,
);

const [
  projectLagatLoading,
  setProjectLagatLoading,
] = useState(false);

const [
  otherExpenditureForm,
  setOtherExpenditureForm,
] = useState({
  amount: '',
  purpose: '',
  remarks: '',
  expenseDate: dayjs().format(
    'YYYY-MM-DD',
  ),
});

const [
  otherExpenditureSaving,
  setOtherExpenditureSaving,
] = useState(false);

const [
  otherExpenditureMessage,
  setOtherExpenditureMessage,
] = useState('');
const [materialRequestTitle, setMaterialRequestTitle] = useState('');
const [materialRequestRemarks, setMaterialRequestRemarks] = useState('');
const [materialRows, setMaterialRows] = useState<MaterialRequestRow[]>([]);
const [submittingMaterialRequest, setSubmittingMaterialRequest] = useState(false);
const [loanDetail, setLoanDetail] = useState<any>(null);

const [loanForm, setLoanForm] = useState({
  loanType: '',
  bankName: '',
  applicationNumber: '',
  requiresCoApplicant: false,
  coApplicantReason: '',
  marginMoney: '',
  sanctionAmount: '',
  firstEmiDisbursementAmount: '',
  firstEmiDisbursementDate: '',
  status: 'DOCUMENT_PENDING',
  remarks: '',
});

const [loanLoading, setLoanLoading] = useState(false);

const [loanComments, setLoanComments] = useState<ProjectComment[]>([]);
const [loanCoApplicants, setLoanCoApplicants] =
  useState<LoanCoApplicant[]>([]);

const [loanCoApplicantLoading, setLoanCoApplicantLoading] =
  useState(false);

  const [loanCoApplicantUploadFiles, setLoanCoApplicantUploadFiles] =
  useState<Record<string, File | null>>({});

const [loanCoApplicantUploadingKey, setLoanCoApplicantUploadingKey] =
  useState<string | null>(null);

  const [editingLoanCoApplicantId, setEditingLoanCoApplicantId] =
  useState<number | null>(null);

const [loanCoApplicantEditForm, setLoanCoApplicantEditForm] =
  useState({
    fullName: '',
    relationWithCustomer: '',
    mobileNumber: '',

    aadhaarNumber: '',
    panNumber: '',

    bankName: '',
    accountNumber: '',
    ifscCode: '',

    remarks: '',
  });

const [loanCoApplicantEditLoading, setLoanCoApplicantEditLoading] =
  useState(false);

const [deletingLoanCoApplicantId, setDeletingLoanCoApplicantId] =
  useState<number | null>(null);

const [loanCoApplicantForm, setLoanCoApplicantForm] =
  useState({
    fullName: '',
    relationWithCustomer: '',
    mobileNumber: '',

    aadhaarNumber: '',
    aadhaarFrontUrl: '',
    aadhaarBackUrl: '',

    panNumber: '',
    panCardUrl: '',

    bankName: '',
    accountNumber: '',
    ifscCode: '',
    bankProofUrl: '',

    remarks: '',
  });
const [loanCommentText, setLoanCommentText] = useState('');
const [loanCommentLoading, setLoanCommentLoading] = useState(false);

const [subsidyDetail, setSubsidyDetail] = useState<any>(null);

const [subsidyForm, setSubsidyForm] = useState({
  status: 'DOCUMENT_PENDING',
  registrationCompleted: false,
  dcrCertificateReady: false,
  panelWarrantyReceived: false,
  inverterWarrantyReceived: false,
  vendorAgreementReady: false,
  wcrReady: false,
  portalSubmissionDate: '',
  subsidyRequestedDate: '',
  subsidyDisbursedDate: '',
  subsidyAmount: '',
  remarks: '',
});

const [subsidyLoading, setSubsidyLoading] = useState(false);

const [electricityDetail, setElectricityDetail] =
  useState<any>(null);

const [electricityForm, setElectricityForm] =
  useState({
    discomName: '',
    status: 'DOCUMENT_PENDING',
    fileSubmissionDate: '',
    siteVisitDate: '',
    demandDepositDate: '',
    demandDepositAmount: '',
    meterTestingDate: '',
    netMeterInstallationDate: '',
    remarks: '',
  });

const [electricityLoading, setElectricityLoading] =
  useState(false);

  type ElectricityWorkType =
  | 'NAME_CHANGE'
  | 'NEW_CONNECTION';

type ElectricityWorkStatus =
  | 'DOCUMENT_PENDING'
  | 'FILE_SUBMITTED'
  | 'IN_PROCESS'
  | 'APPROVED'
  | 'COMPLETED'
  | 'REJECTED';

type ElectricityWorkForm = {
  workType: ElectricityWorkType;
  status: ElectricityWorkStatus;
  applicationDate: string;
  completionDate: string;
  remarks: string;
};

const createElectricityWorkForm = (
  workType: ElectricityWorkType,
): ElectricityWorkForm => ({
  workType,
  status: 'DOCUMENT_PENDING',
  applicationDate: '',
  completionDate: '',
  remarks: '',
});

const [electricityWorks, setElectricityWorks] = useState<
  Record<ElectricityWorkType, ElectricityWorkForm>
>({
  NAME_CHANGE: createElectricityWorkForm('NAME_CHANGE'),
  NEW_CONNECTION: createElectricityWorkForm('NEW_CONNECTION'),
});

const [electricityWorkSaving, setElectricityWorkSaving] =
  useState<ElectricityWorkType | null>(null);

const [electricityWorkLoading, setElectricityWorkLoading] =
  useState(false);

  type SolarExtensionForm = {
  existingCapacityKw: string;
  additionalCapacityKw: string;
  applicationNumber: string;
  status: ElectricityWorkStatus;
  applicationDate: string;
  completionDate: string;
  remarks: string;
};

type SolarExtensionRecord = {
  id: number;
  projectId: number;
  existingCapacityKw: number;
  additionalCapacityKw: number;
  totalCapacityKw: number;
  applicationNumber: string | null;
  status: ElectricityWorkStatus;
  applicationDate: string | null;
  completionDate: string | null;
  remarks: string | null;
  createdAt: string;
};

const createSolarExtensionForm = (): SolarExtensionForm => ({
  existingCapacityKw: '',
  additionalCapacityKw: '',
  applicationNumber: '',
  status: 'DOCUMENT_PENDING',
  applicationDate: '',
  completionDate: '',
  remarks: '',
});

const [solarExtensions, setSolarExtensions] =
  useState<SolarExtensionRecord[]>([]);

const [solarExtensionForm, setSolarExtensionForm] =
  useState<SolarExtensionForm>(createSolarExtensionForm());

const [solarExtensionEditingId, setSolarExtensionEditingId] =
  useState<number | null>(null);

const [solarExtensionLoading, setSolarExtensionLoading] =
  useState(false);

const [solarExtensionSaving, setSolarExtensionSaving] =
  useState(false);

const [showSolarExtensionForm, setShowSolarExtensionForm] =
  useState(false);

  const [executionActivities, setExecutionActivities] =
  useState<ExecutionActivity[]>([]);

const [executionForm, setExecutionForm] = useState({
  activityType: '',
  status: 'PENDING',
  scheduledDate: '',
  completedDate: '',
  remarks: '',
});

const [executionLoading, setExecutionLoading] =
  useState(false);

  const [executionProofs, setExecutionProofs] =
  useState<Record<number, ExecutionProof[]>>({});

  const [updatingExecutionId, setUpdatingExecutionId] =
  useState<number | null>(null);

  const [completionDate, setCompletionDate] = useState('');
const [completionNote, setCompletionNote] = useState('');
const [completionLoading, setCompletionLoading] = useState(false);
const [cancellationReason, setCancellationReason] = useState('');
const [cancellationStatus, setCancellationStatus] = useState<'CANCELLED' | 'REJECTED'>('CANCELLED');
const [cancellationLoading, setCancellationLoading] = useState(false);
const [moveStatusNote, setMoveStatusNote] = useState('');
const [moveStatusLoading, setMoveStatusLoading] = useState(false);
const [projectManagerApprovalLoading, setProjectManagerApprovalLoading] =
  useState(false);

const [projectManagerApprovalNote, setProjectManagerApprovalNote] =
  useState('');

const [proofFiles, setProofFiles] =
  useState<Record<number, File[]>>({});

const [proofUploadingId, setProofUploadingId] =
  useState<number | null>(null);

  const [projectEditHistory, setProjectEditHistory] =
  useState<ProjectEditHistory[]>([]);

  const [paymentInstallments, setPaymentInstallments] =
  useState<PaymentInstallment[]>([]);

const [paymentLoading, setPaymentLoading] =
  useState(false);

const [paymentForm, setPaymentForm] = useState({
  label: 'FIRST_PAYMENT',
  amount: '',
  dueDate: '',
  remarks: '',
});

const [receivingPaymentId, setReceivingPaymentId] =
  useState<number | null>(null);

  const [editingInstallmentId, setEditingInstallmentId] =
  useState<number | null>(null);

const [editingPaymentId, setEditingPaymentId] =
  useState<number | null>(null);

const [installmentEditForm, setInstallmentEditForm] =
  useState({
    label: '',
    amount: '',
    dueDate: '',
    remarks: '',
  });

const [paymentEditForm, setPaymentEditForm] =
  useState({
    paidAmount: '',
    paymentMode: '',
    transactionId: '',
    paidDate: '',
    remarks: '',
  });

const [savingPaymentEdit, setSavingPaymentEdit] =
  useState(false);

  const [projectAccountsSummary, setProjectAccountsSummary] =
  useState({
    customerInvoice: 0,
    customerPayments: 0,
    customerOutstanding: 0,

    vendorPoAmount: 0,
    vendorPayments: 0,
    vendorOutstanding: 0,

    netProjectPosition: 0,
  });

  const [showEditModal, setShowEditModal] =
  useState(false);

const [editLoading, setEditLoading] =
  useState(false);

  const [editMaterialOptions, setEditMaterialOptions] =
  useState<{
    panels: ProjectPanelOption[];
    inverters: ProjectInverterOption[];
  }>({
    panels: [],
    inverters: [],
  });

const [
  selectedEditPanelOptionId,
  setSelectedEditPanelOptionId,
] = useState('');

const [
  selectedEditInverterOptionId,
  setSelectedEditInverterOptionId,
] = useState('');

  const [customerSearch, setCustomerSearch] = useState('');
const [customerResults, setCustomerResults] = useState<CustomerMaster[]>([]);

const [editForm, setEditForm] = useState({
  customerId: '',
customerCode: '',
  customerName: '',
  customerPhone: '',
  city: '',
  zone: '',
  address: '',
  gpsAddress: '',
  gpsLatitude: '',
  gpsLongitude: '',

  branchName: '',
  projectOwnerId: '',
  projectOwnerName: '',
  projectOwnerRole: '',

  electricityKNumber: '',
  customerGmail: '',
  customerUserId: '',
customerUserName: '',
  aadhaarLinkedMobile: '',

  panelBrand: '',
  dcrPanelCount: '',
  nonDcrPanelCount: '',
  converterBrand: '',
  converterCapacity: '',
  converterPhase: '',
  structureType: '',
  structureCapacityKw: '',
  buildingHeight: '',

  projectType: '',
  projectSize: '',
  finalCost: '',
  projectCost: '',
  subsidy: '',
  netAmount: '',
marginMoney: '',
applicableMargin: '',
loanAmount: '',
  subsidyCategory: '',
  subsidyType: '',
  discomName: '',
  discomExpenditureType: '',
  discomExpenditureAmount: '',
  expectedLagat: '',
  expectedProfit: '',

  status: '',
  projectWorkState: '',
projectWorkStateReason: '',
  paymentStatus: '',
  startDate: '',
  expectedCompletionDate: '',
  actualCompletionDate: '',

  remarks: '',
  solarFranchiseUserId: '',
solarFranchiseName: '',
solarFranchisePhone: '',
});

const [receivePaymentForms, setReceivePaymentForms] =
  useState<Record<number, {
    receivedAmount: string;
    allocationType?: string;
    marginMoneyReceived?: string;
    paymentMode: string;
    transactionId: string;
    remarks: string;
  }>>({});

  const [franchisePayoutRequests, setFranchisePayoutRequests] =
  useState<any[]>([]);

const [franchisePayoutForm, setFranchisePayoutForm] = useState({
  requestedAmount: '',
  requestNote: '',
});

const [franchisePayoutLoading, setFranchisePayoutLoading] =
  useState(false);

  const fetchProject = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('token');

      const res = await axios.get(`${API_BASE_URL}/project/${projectId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });

      setProject(res.data);

setSiteLocationForm({
  address:
    res.data?.address || '',

  gpsAddress:
    res.data?.gpsAddress || '',

  gpsLatitude:
    res.data?.gpsLatitude !== null &&
    res.data?.gpsLatitude !== undefined
      ? String(
          res.data.gpsLatitude,
        )
      : '',

  gpsLongitude:
    res.data?.gpsLongitude !== null &&
    res.data?.gpsLongitude !== undefined
      ? String(
          res.data.gpsLongitude,
        )
      : '',
});
    } catch (error) {
      console.error('Failed to load project:', error);
      alert('Failed to load project details');
    } finally {
      setLoading(false);
    }
  };

  const fetchEditMaterialOptions = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/calculator/meeting-material-options`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setEditMaterialOptions({
      panels: Array.isArray(res.data?.panels)
        ? res.data.panels
        : [],

      inverters: Array.isArray(res.data?.inverters)
        ? res.data.inverters
        : [],
    });
  } catch (error) {
    console.error(
      'Failed to load edit material options:',
      error,
    );

    setEditMaterialOptions({
      panels: [],
      inverters: [],
    });
  }
};

  const captureProjectSiteLocation =
  () => {
    if (
      !navigator.geolocation
    ) {
      alert(
        'GPS is not supported on this device',
      );

      return;
    }

    setSiteLocationCapturing(
      true,
    );

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const latitude =
          String(
            position.coords
              .latitude,
          );

        const longitude =
          String(
            position.coords
              .longitude,
          );

        let gpsAddress = '';

        try {
          const response =
            await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
            );

          if (response.ok) {
            const data =
              await response.json();

            gpsAddress =
              String(
                data?.display_name ||
                  '',
              ).trim();
          }
        } catch (error) {
          console.error(
            'Failed to fetch project GPS address:',
            error,
          );
        }

        setSiteLocationForm(
          (previous) => ({
            ...previous,

            gpsLatitude:
              latitude,

            gpsLongitude:
              longitude,

            gpsAddress:
              gpsAddress ||
              previous.gpsAddress,

            address:
              previous.address ||
              gpsAddress,
          }),
        );

        setSiteLocationCapturing(
          false,
        );

        alert(
          'Current location captured. Review it and click Save Project Location.',
        );
      },

      (error) => {
        console.error(
          'Project GPS capture failed:',
          error,
        );

        setSiteLocationCapturing(
          false,
        );

        if (
          error.code ===
          error.PERMISSION_DENIED
        ) {
          alert(
            'Location permission was denied. Please allow location access and try again.',
          );

          return;
        }

        alert(
          'Unable to capture current location',
        );
      },

      {
        enableHighAccuracy: true,
        timeout: 20000,
        maximumAge: 0,
      },
    );
  };

  const saveProjectSiteLocation =
  async () => {
    const latitude =
      String(
        siteLocationForm.gpsLatitude ||
          '',
      ).trim();

    const longitude =
      String(
        siteLocationForm.gpsLongitude ||
          '',
      ).trim();

    const gpsAddress =
      String(
        siteLocationForm.gpsAddress ||
          '',
      ).trim();

    const address =
      String(
        siteLocationForm.address ||
          '',
      ).trim();

    if (
      !latitude ||
      !longitude
    ) {
      alert(
        'Please capture or enter latitude and longitude',
      );

      return;
    }

    const latitudeNumber =
      Number(latitude);

    const longitudeNumber =
      Number(longitude);

    if (
      !Number.isFinite(
        latitudeNumber,
      ) ||
      latitudeNumber < -90 ||
      latitudeNumber > 90
    ) {
      alert(
        'Please enter a valid latitude',
      );

      return;
    }

    if (
      !Number.isFinite(
        longitudeNumber,
      ) ||
      longitudeNumber < -180 ||
      longitudeNumber > 180
    ) {
      alert(
        'Please enter a valid longitude',
      );

      return;
    }

    if (
      !gpsAddress &&
      !address
    ) {
      alert(
        'Please enter the project site address',
      );

      return;
    }

    const locationExists =
      Boolean(
        project?.gpsLatitude &&
          project?.gpsLongitude,
      );

    if (locationExists) {
      const confirmed =
        window.confirm(
          'A project site location is already saved. Do you want to update the permanent location?',
        );

      if (!confirmed) {
        return;
      }
    }

    try {
      setSiteLocationSaving(
        true,
      );

      const token =
        localStorage.getItem(
          'token',
        );

      await axios.patch(
        `${API_BASE_URL}/project/${projectId}/location`,
        {
          address:
            address ||
            gpsAddress,

          gpsAddress:
            gpsAddress ||
            address,

          gpsLatitude:
            latitudeNumber,

          gpsLongitude:
            longitudeNumber,
        },
        {
          headers: token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {},
        },
      );

      alert(
        locationExists
          ? 'Project site location updated successfully'
          : 'Project site location saved successfully',
      );

      await fetchProject();
    } catch (error: any) {
      console.error(
        'Failed to save project site location:',
        error,
      );

      alert(
        error?.response?.data
          ?.message ||
          'Failed to save project site location',
      );
    } finally {
      setSiteLocationSaving(
        false,
      );
    }
  };

  const searchCustomers = async (value: string) => {
  setCustomerSearch(value);

  if (value.trim().length < 2) {
    setCustomerResults([]);
    return;
  }

  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/customers/search`,
      {
        params: { query: value },
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setCustomerResults(res.data || []);
  } catch (error) {
    console.error('Failed to search customers', error);
  }
};

const selectCustomer = (customer: CustomerMaster) => {
  setEditForm((prev) => ({
    ...prev,
    customerId: String(customer.id || ''),
    customerCode: customer.customerCode || '',
    customerName: customer.customerName || prev.customerName,
    customerPhone: customer.mobile || prev.customerPhone,
    customerGmail: customer.email || prev.customerGmail,
    electricityKNumber:
      customer.electricityKNumber || prev.electricityKNumber,
    city: customer.city || prev.city,
    zone: customer.zone || prev.zone,
    address: customer.address || prev.address,
    branchName: customer.branchName || prev.branchName,
  }));

  setCustomerSearch(
    `${customer.customerCode || ''} ${customer.customerName || ''}`.trim(),
  );
  setCustomerResults([]);
};

  const fetchDocuments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/documents`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setDocuments(res.data || []);
  } catch (error) {
    console.error('Failed to load documents:', error);
  }
};

const uploadDocument = async () => {
  if (!selectedFiles.length || !projectId) {
    alert('Please select a file');
    return;
  }

  try {
    setUploading(true);

    const token = localStorage.getItem('token');

    const formData = new FormData();

    for (const file of selectedFiles) {
  const uploadFile = await compressImageFile(file);
  formData.append('files', uploadFile);
}

    formData.append(
      'projectId',
      String(projectId),
    );

    formData.append(
      'documentType',
      documentType,
    );

    formData.append(
      'department',
      department,
    );

    formData.append(
      'remarks',
      documentRemarks,
    );

    formData.append(
  'visibleToCustomer',
  String(visibleToCustomer),
);

formData.append(
  'notifyCustomer',
  String(notifyCustomer),
);

    const res = await axios.post(
      `${API_BASE_URL}/project/documents/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type':
            'multipart/form-data',
        },
      },
    );

    alert(
      res?.data?.message ||
        'Document uploaded successfully',
    );

    setSelectedFiles([]);

    setDocumentRemarks('');
    setVisibleToCustomer(false);
setNotifyCustomer(false);

    fetchDocuments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to upload document',
    );
  } finally {
    setUploading(false);
  }
};

const deleteDocument = async (
  id: number,
) => {
  const confirmDelete = window.confirm(
    'Delete this document?',
  );

  if (!confirmDelete) {
    return;
  }

  try {
    const token = localStorage.getItem(
      'token',
    );

    await axios.patch(
      `${API_BASE_URL}/project/documents/${id}/delete`,
      {},
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Document deleted successfully');

    fetchDocuments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to delete document',
    );
  }
};

const updateDocumentCustomerVisibility = async (
  documentId: number,
  visible: boolean,
) => {
  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/documents/${documentId}/customer-visibility`,
      {
        visibleToCustomer: visible,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    alert(
      visible
        ? 'Document is now visible to customer'
        : 'Document hidden from customer portal',
    );

    fetchDocuments();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to update document visibility',
    );
  }
};

const fetchMyFranchisePayoutRequests = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/franchise-payout-request/my`,
      {
        params: {
          projectId,
          limit: 20,
        },
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setFranchisePayoutRequests(res.data?.data || []);
  } catch (error) {
    console.error('Failed to load franchise payout requests:', error);
  }
};

const fetchMaterials = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(`${API_BASE_URL}/project/material-master`, {
  params: {
    activeOnly: true,
  },
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });

    setMaterials(res.data || []);
  } catch (error) {
    console.error('Failed to load materials:', error);
  }
};

const fetchMaterialRequests = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/material-requests`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    setMaterialRequests(res.data || []);
  } catch (error) {
    console.error('Failed to load material requests:', error);
  }
};

const fetchProjectStockMovements =
  async () => {
    try {
      setProjectStockMovementsLoading(
        true,
      );

      const token =
        localStorage.getItem('token');

      const res = await axios.get(
        `${API_BASE_URL}/project/${projectId}/stock-movements`,
        {
          headers: token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {},
        },
      );

      setProjectStockMovements(
        Array.isArray(res.data)
          ? res.data
          : [],
      );
    } catch (error) {
      console.error(
        'Failed to load project stock movements:',
        error,
      );

      setProjectStockMovements([]);
    } finally {
      setProjectStockMovementsLoading(
        false,
      );
    }
  };

  const fetchProjectLagatSummary =
  async () => {
    try {
      setProjectLagatLoading(true);

      const token =
        localStorage.getItem('token');

      const res = await axios.get(
        `${API_BASE_URL}/project/${projectId}/lagat-summary`,
        {
          headers: token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {},
        },
      );

      setProjectLagatSummary(
        res.data || null,
      );
    } catch (error) {
      console.error(
        'Failed to load project laagat:',
        error,
      );

      setProjectLagatSummary(null);
    } finally {
      setProjectLagatLoading(false);
    }
  };

const createProjectOtherExpenditure =
  async () => {
    const amount =
      Number(
        otherExpenditureForm.amount,
      );

    if (
      !Number.isFinite(amount) ||
      amount <= 0
    ) {
      setOtherExpenditureMessage(
        'Enter a valid amount.',
      );
      return;
    }

    if (
      !otherExpenditureForm.purpose.trim()
    ) {
      setOtherExpenditureMessage(
        'Purpose is required.',
      );
      return;
    }

    try {
      setOtherExpenditureSaving(true);
      setOtherExpenditureMessage('');

      const token =
        localStorage.getItem('token');

      await axios.post(
        `${API_BASE_URL}/project/${projectId}/other-expenditure`,
        {
          amount,

          purpose:
            otherExpenditureForm
              .purpose
              .trim(),

          remarks:
            otherExpenditureForm
              .remarks
              .trim() ||
            undefined,

          expenseDate:
            otherExpenditureForm
              .expenseDate,
        },
        {
          headers: token
            ? {
                Authorization:
                  `Bearer ${token}`,
              }
            : {},
        },
      );

      setOtherExpenditureForm({
        amount: '',
        purpose: '',
        remarks: '',
        expenseDate:
          dayjs().format(
            'YYYY-MM-DD',
          ),
      });

      setOtherExpenditureMessage(
        'Other expenditure submitted for approval.',
      );

      await fetchProjectLagatSummary();
    } catch (error: any) {
      console.error(
        'Failed to add project expenditure:',
        error,
      );

      setOtherExpenditureMessage(
        error?.response?.data?.message ||
          'Failed to add expenditure.',
      );
    } finally {
      setOtherExpenditureSaving(false);
    }
  };

const addMaterialRow = () => {
  setMaterialRows([
    ...materialRows,
    {
      materialId: '',
      materialName: '',
      category: '',
      unit: '',
      brand: '',
      rate: '',
      quantity: '',
      gstPercent: '',
      totalAmount: 0,
      remarks: '',
    },
  ]);
};

const updateMaterialRow = (
  index: number,
  field: keyof MaterialRequestRow,
  value: string,
) => {
  const updated = [...materialRows];
  const row = { ...updated[index], [field]: value };

  if (field === 'materialId') {
    const selected = materials.find((item) => String(item.id) === value);

    if (selected) {
      row.materialId = String(selected.id);
      row.materialName = selected.name || '';
      row.category = selected.category || '';
      row.unit = selected.unit || '';
      row.brand = selected.brand || '';
      row.rate = String(selected.rate || 0);
      row.gstPercent = String(selected.gstPercent || 0);
    }
  }

  const rate = Number(row.rate || 0);
  const quantity = Number(row.quantity || 0);
  const gstPercent = Number(row.gstPercent || 0);
  const baseAmount = rate * quantity;
  const gstAmount = (baseAmount * gstPercent) / 100;

  row.totalAmount = baseAmount + gstAmount;

  updated[index] = row;
  setMaterialRows(updated);
};

const removeMaterialRow = (index: number) => {
  setMaterialRows(materialRows.filter((_, rowIndex) => rowIndex !== index));
};

const submitMaterialRequest = async () => {
  if (!materialRows.length) {
    alert('Please add at least one material');
    return;
  }

  try {
    setSubmittingMaterialRequest(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/material-request`,
      {
        projectId,
        title: materialRequestTitle,
        remarks: materialRequestRemarks,
        items: materialRows,
      },
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    alert('Material request submitted successfully');

    setMaterialRequestTitle('');
    setMaterialRequestRemarks('');
    setMaterialRows([]);

    fetchMaterialRequests();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to submit material request');
  } finally {
    setSubmittingMaterialRequest(false);
  }
};

const submitApproval = async (
  type: 'marketing-head' | 'owner',
  approvalStatus: 'APPROVED' | 'REJECTED',
) => {
  try {
    setApprovalLoading(true);

    const token = localStorage.getItem('token');

    const note =
      type === 'marketing-head'
        ? marketingHeadNote
        : ownerNote;

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/${type}-approval`,
      {
        approvalStatus,
        note,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(
      approvalStatus === 'APPROVED'
        ? 'Project approved successfully'
        : 'Project rejected successfully',
    );

    setMarketingHeadNote('');
    setOwnerNote('');

    fetchProject();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update approval',
    );
  } finally {
    setApprovalLoading(false);
  }
};

const submitFranchisePayoutRequest = async () => {
  if (!franchisePayoutForm.requestedAmount) {
    alert('Please enter payout amount');
    return;
  }

  try {
    setFranchisePayoutLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/franchise-payout-request`,
      {
        projectId: Number(projectId),
        requestedAmount: Number(franchisePayoutForm.requestedAmount || 0),
        requestNote: franchisePayoutForm.requestNote,
      },
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Payout request submitted successfully');

    setFranchisePayoutForm({
      requestedAmount: '',
      requestNote: '',
    });

    fetchMyFranchisePayoutRequests();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to submit payout request',
    );
  } finally {
    setFranchisePayoutLoading(false);
  }
};

const formatDateForInput = (value?: string) => {
  if (!value) return '';
  return value.split('T')[0] || '';
};

const openEditProject = () => {
  if (!project) return;

  const currentPanelBrand =
  String(project.panelBrand || '').trim();

const matchingPanelOptions =
  editMaterialOptions.panels.filter(
    (option) =>
      String(option.brandName || '')
        .trim()
        .toLowerCase() ===
      currentPanelBrand.toLowerCase(),
  );

const matchedPanelOption =
  matchingPanelOptions.length === 1
    ? matchingPanelOptions[0]
    : undefined;

const normalizeInverterCapacity = (
  value: any,
) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s*kw\s*$/i, '')
    .trim();

const normalizeInverterPhase = (
  value: any,
) =>
  String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '')
    .replace('phase', 'ph');

const matchingInverterOptions =
  editMaterialOptions.inverters.filter(
    (option) =>
      String(option.brandName || '')
        .trim()
        .toLowerCase() ===
        String(project.converterBrand || '')
          .trim()
          .toLowerCase() &&

      normalizeInverterCapacity(
        option.capacity,
      ) ===
        normalizeInverterCapacity(
          project.converterCapacity,
        ) &&

      normalizeInverterPhase(
        option.phase,
      ) ===
        normalizeInverterPhase(
          project.converterPhase,
        ),
  );

const matchedInverterOption =
  matchingInverterOptions.length === 1
    ? matchingInverterOptions[0]
    : undefined;

  setEditForm({
    customerId: String((project as any).customerId || ''),
customerCode: (project as any).customerCode || '',
customerName: project.customerName || '',
customerPhone: project.customerPhone || '',
    city: project.city || '',
    zone: project.zone || '',
    address: project.address || '',
    gpsAddress: project.gpsAddress || '',
    gpsLatitude: String(project.gpsLatitude || ''),
    gpsLongitude: String(project.gpsLongitude || ''),

    branchName: project.branchName || '',
    projectOwnerId: String((project as any).projectOwnerId || ''),
    projectOwnerName: project.projectOwnerName || '',
    projectOwnerRole: project.projectOwnerRole || '',

    electricityKNumber: project.electricityKNumber || '',
    customerGmail: project.customerGmail || '',
    customerUserId: String((project as any).customerUserId || ''),
customerUserName: (project as any).customerUserName || '',
    aadhaarLinkedMobile: project.aadhaarLinkedMobile || '',

    panelBrand: project.panelBrand || '',
    dcrPanelCount: String(project.dcrPanelCount || ''),
    nonDcrPanelCount: String(project.nonDcrPanelCount || ''),
    converterBrand: project.converterBrand || '',
    converterCapacity: project.converterCapacity || '',
    converterPhase: project.converterPhase || '',
    structureType: project.structureType || '',
    structureCapacityKw: project.structureCapacityKw || '',
    buildingHeight: project.buildingHeight || '',

    projectType: project.projectType || '',
    projectSize: (project as any).projectSize || '',
    finalCost: String(project.finalCost || ''),
    projectCost: String(project.projectCost || ''),
    subsidy: String((project as any).subsidy || ''),
    netAmount: String(
  (project as any).netAmount || '',
),

marginMoney: String(
  (project as any).marginMoney || '',
),

applicableMargin: String(
  (project as any).applicableMargin || '',
),

loanAmount: String(
  (project as any).loanAmount || '',
),
    subsidyCategory:
  project.subsidyCategory || '',
    subsidyType: (project as any).subsidyType || '',
    discomName: project.discomName || '',
    discomExpenditureType: (project as any).discomExpenditureType || '',
    discomExpenditureAmount: String((project as any).discomExpenditureAmount || ''),
    expectedLagat: String((project as any).expectedLagat || ''),
    expectedProfit: String((project as any).expectedProfit || ''),

    status: project.status || '',
    projectWorkState:
  (project as any).projectWorkState || 'IN_PROCESS',

projectWorkStateReason:
  (project as any).projectWorkStateReason || '',
    paymentStatus: (project as any).paymentStatus || '',
    startDate: formatDateForInput((project as any).startDate),
    expectedCompletionDate: formatDateForInput((project as any).expectedCompletionDate),
    actualCompletionDate: formatDateForInput((project as any).actualCompletionDate),

    remarks: project.remarks || '',
    solarFranchiseUserId: String((project as any).solarFranchiseUserId || ''),
solarFranchiseName: (project as any).solarFranchiseName || '',
solarFranchisePhone: (project as any).solarFranchisePhone || '',
  });


  setCustomerSearch(
  (project as any).customerCode
    ? `${(project as any).customerCode} ${project.customerName || ''}`
    : '',
);
setCustomerResults([]);

const hasCurrentInverter =
  Boolean(
    String(project.converterBrand || '').trim() ||
    String(project.converterCapacity || '').trim() ||
    String(project.converterPhase || '').trim(),
  );

setSelectedEditPanelOptionId(
  matchedPanelOption
    ? String(matchedPanelOption.id)
    : currentPanelBrand
      ? '__legacy__'
      : '',
);

setSelectedEditInverterOptionId(
  matchedInverterOption
    ? String(matchedInverterOption.id)
    : hasCurrentInverter
      ? '__legacy__'
      : '',
);

  setShowEditModal(true);
};

const handleEditPanelSelection = (
  optionId: string,
) => {
  setSelectedEditPanelOptionId(optionId);

  const selected =
    editMaterialOptions.panels.find(
      (option) =>
        String(option.id) === optionId,
    );

  if (!selected) {
    return;
  }

  setEditForm((prev) => ({
    ...prev,
    panelBrand: selected.brandName || '',
  }));
};

const handleEditInverterSelection = (
  optionId: string,
) => {
  setSelectedEditInverterOptionId(optionId);

  const selected =
    editMaterialOptions.inverters.find(
      (option) =>
        String(option.id) === optionId,
    );

  if (!selected) {
    return;
  }

  setEditForm((prev) => ({
    ...prev,

    converterBrand:
      selected.brandName || '',

    converterCapacity:
      selected.capacity !== undefined &&
      selected.capacity !== null
        ? String(selected.capacity)
        : '',

    converterPhase:
      selected.phase || '',
  }));
};

const saveEditProject = async () => {
  if (!project?.id) return;

  try {
    setEditLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${project.id}`,
      editForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Project updated successfully');

    setShowEditModal(false);

    fetchProject();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update project',
    );
  } finally {
    setEditLoading(false);
  }
};

const handleProjectManagerApproval = async (
  status: 'APPROVED' | 'REJECTED',
) => {
  if (!project?.id) return;

  try {
    setProjectManagerApprovalLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${project.id}/project-manager-approval`,
      {
        status,
        note: projectManagerApprovalNote,
      },
      {
  headers: token
    ? {
        Authorization: `Bearer ${token}`,
      }
    : {},
},
    );

    await fetchProject();

    alert(`Project ${status.toLowerCase()} successfully`);
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update approval',
    );
  } finally {
    setProjectManagerApprovalLoading(false);
  }
};

const completeProject = async () => {
  const confirmed = window.confirm(
    'Mark this project as completed?',
  );

  if (!confirmed) return;

  try {
    setCompletionLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/complete`,
      {
        actualCompletionDate: completionDate || undefined,
        completionNote,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Project marked as completed');

    setCompletionDate('');
    setCompletionNote('');

    fetchProject();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to complete project',
    );
  } finally {
    setCompletionLoading(false);
  }
};

const moveProjectStatus = async (
  nextStatus: 'PROJECT_MANAGEMENT' | 'SUBSIDY_PROCESS' | 'ELECTRICITY_PROCESS',
) => {
  const confirmed = window.confirm(
    `Move this project to ${nextStatus.replaceAll('_', ' ')}?`,
  );

  if (!confirmed) return;

  try {
    setMoveStatusLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/move-status`,
      {
        status: nextStatus,
        note: moveStatusNote,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(`Project moved to ${nextStatus.replaceAll('_', ' ')}`);
    setMoveStatusNote('');
    fetchProject();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to move project status',
    );
  } finally {
    setMoveStatusLoading(false);
  }
};

const cancelProject = async () => {
  if (!cancellationReason.trim()) {
    alert('Please enter cancellation / rejection reason');
    return;
  }

  const confirmed = window.confirm(
    `Mark this project as ${cancellationStatus}?`,
  );

  if (!confirmed) return;

  try {
    setCancellationLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/${projectId}/cancel`,
      {
        status: cancellationStatus,
        reason: cancellationReason,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(`Project marked as ${cancellationStatus}`);

    setCancellationReason('');
    setCancellationStatus('CANCELLED');

    fetchProject();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to cancel / reject project',
    );
  } finally {
    setCancellationLoading(false);
  }
};

const fetchLoanDetail = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/loan-detail`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    if (res.data) {
      setLoanDetail(res.data);

      setLoanForm({
        loanType: res.data.loanType || '',
        bankName: res.data.bankName || '',
        applicationNumber:
          res.data.applicationNumber || '',
          requiresCoApplicant:
  res.data.requiresCoApplicant === true,
coApplicantReason:
  res.data.coApplicantReason || '',
        marginMoney:
          String(res.data.marginMoney || ''),
        sanctionAmount:
          String(res.data.sanctionAmount || ''),
        firstEmiDisbursementAmount: String(
          res.data.firstEmiDisbursementAmount || '',
        ),
        firstEmiDisbursementDate:
          res.data.firstEmiDisbursementDate
            ?.split('T')[0] || '',
        status:
          res.data.status ||
          'DOCUMENT_PENDING',
        remarks: res.data.remarks || '',
      });
    }
  } catch (error) {
    console.error(error);
  }
};

const saveLoanDetail = async () => {
  try {
    setLoanLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/loan-detail`,
      loanForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Loan detail saved successfully');

    fetchLoanDetail();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save loan detail',
    );
  } finally {
    setLoanLoading(false);
  }
};

const fetchLoanComments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/comments`,
      {
        params: {
          department: 'LOAN',
        },
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setLoanComments(res.data || []);
  } catch (error) {
    console.error('Failed to load loan comments:', error);
  }
};

const fetchLoanCoApplicants = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/loan-co-applicants`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setLoanCoApplicants(
      Array.isArray(res.data) ? res.data : [],
    );
  } catch (error) {
    console.error(
      'Failed to load loan co-applicants:',
      error,
    );
  }
};

const submitLoanComment = async () => {
  if (!loanCommentText.trim()) {
    alert('Please write a comment');
    return;
  }

  try {
    setLoanCommentLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/comment`,
      {
        projectId: Number(projectId),
        department: 'LOAN',
        comment: loanCommentText.trim(),
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setLoanCommentText('');
    fetchLoanComments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to add loan comment',
    );
  } finally {
    setLoanCommentLoading(false);
  }
};

const saveLoanCoApplicant = async () => {
  if (!loanCoApplicantForm.fullName.trim()) {
    alert('Please enter co-applicant name');
    return;
  }

  try {
    setLoanCoApplicantLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/loan-co-applicants`,
      loanCoApplicantForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Co-applicant added successfully');

    setLoanCoApplicantForm({
      fullName: '',
      relationWithCustomer: '',
      mobileNumber: '',

      aadhaarNumber: '',
      aadhaarFrontUrl: '',
      aadhaarBackUrl: '',

      panNumber: '',
      panCardUrl: '',

      bankName: '',
      accountNumber: '',
      ifscCode: '',
      bankProofUrl: '',

      remarks: '',
    });

    fetchLoanCoApplicants();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save co-applicant',
    );
  } finally {
    setLoanCoApplicantLoading(false);
  }
};

const uploadLoanCoApplicantDocument = async (
  coApplicantId: number,
  fieldName:
    | 'aadhaarFrontUrl'
    | 'aadhaarBackUrl'
    | 'panCardUrl'
    | 'bankProofUrl',
  label: string,
) => {
  const key = `${coApplicantId}-${fieldName}`;
  const file = loanCoApplicantUploadFiles[key];

  if (!file) {
    alert(`Please select ${label}`);
    return;
  }

  try {
    setLoanCoApplicantUploadingKey(key);

    const token = localStorage.getItem('token');

    const formData = new FormData();
    const uploadFile = await compressImageFile(file);

    formData.append('files', uploadFile);
    formData.append('projectId', String(projectId));
    formData.append('department', 'LOAN');
    formData.append('documentType', `CO_APPLICANT_${fieldName}`);
    formData.append('remarks', `Co-applicant ${label}`);

    const uploadRes = await axios.post(
      `${API_BASE_URL}/project/documents/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    const fileUrl =
      uploadRes.data?.documents?.[0]?.fileUrl ||
      uploadRes.data?.document?.fileUrl ||
      uploadRes.data?.fileUrl ||
      '';

    if (!fileUrl) {
      throw new Error('File uploaded but URL not received');
    }

    await axios.patch(
      `${API_BASE_URL}/project/loan-co-applicants/${coApplicantId}`,
      {
        [fieldName]: fileUrl,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(`${label} uploaded successfully`);

    setLoanCoApplicantUploadFiles((prev) => ({
      ...prev,
      [key]: null,
    }));

    fetchLoanCoApplicants();
    fetchDocuments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        `Failed to upload ${label}`,
    );
  } finally {
    setLoanCoApplicantUploadingKey(null);
  }
};

const startEditLoanCoApplicant = (item: LoanCoApplicant) => {
  setEditingLoanCoApplicantId(item.id);

  setLoanCoApplicantEditForm({
    fullName: item.fullName || '',
    relationWithCustomer:
      item.relationWithCustomer || '',
    mobileNumber: item.mobileNumber || '',

    aadhaarNumber: item.aadhaarNumber || '',
    panNumber: item.panNumber || '',

    bankName: item.bankName || '',
    accountNumber: item.accountNumber || '',
    ifscCode: item.ifscCode || '',

    remarks: item.remarks || '',
  });
};

const cancelEditLoanCoApplicant = () => {
  setEditingLoanCoApplicantId(null);

  setLoanCoApplicantEditForm({
    fullName: '',
    relationWithCustomer: '',
    mobileNumber: '',

    aadhaarNumber: '',
    panNumber: '',

    bankName: '',
    accountNumber: '',
    ifscCode: '',

    remarks: '',
  });
};

const updateLoanCoApplicant = async () => {
  if (!editingLoanCoApplicantId) return;

  if (!loanCoApplicantEditForm.fullName.trim()) {
    alert('Please enter co-applicant name');
    return;
  }

  try {
    setLoanCoApplicantEditLoading(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/loan-co-applicants/${editingLoanCoApplicantId}`,
      loanCoApplicantEditForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Co-applicant updated successfully');

    cancelEditLoanCoApplicant();
    fetchLoanCoApplicants();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update co-applicant',
    );
  } finally {
    setLoanCoApplicantEditLoading(false);
  }
};

const deleteLoanCoApplicant = async (id: number) => {
  const confirmed = window.confirm(
    'Remove this co-applicant from Loan Department?',
  );

  if (!confirmed) return;

  try {
    setDeletingLoanCoApplicantId(id);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/loan-co-applicants/${id}/delete`,
      {},
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Co-applicant removed successfully');

    fetchLoanCoApplicants();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to remove co-applicant',
    );
  } finally {
    setDeletingLoanCoApplicantId(null);
  }
};

const fetchSubsidyDetail = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/subsidy-detail`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    if (res.data) {
      setSubsidyDetail(res.data);

      setSubsidyForm({
  status: res.data.status || 'DOCUMENT_PENDING',
  registrationCompleted: !!res.data.registrationCompleted,
  dcrCertificateReady: !!res.data.dcrCertificateReady,
        panelWarrantyReceived: !!res.data.panelWarrantyReceived,
        inverterWarrantyReceived: !!res.data.inverterWarrantyReceived,
        vendorAgreementReady: !!res.data.vendorAgreementReady,
        wcrReady: !!res.data.wcrReady,
        portalSubmissionDate:
          res.data.portalSubmissionDate?.split('T')[0] || '',
        subsidyRequestedDate:
          res.data.subsidyRequestedDate?.split('T')[0] || '',
        subsidyDisbursedDate:
          res.data.subsidyDisbursedDate?.split('T')[0] || '',
        subsidyAmount: String(res.data.subsidyAmount || ''),
        remarks: res.data.remarks || '',
      });
    }
  } catch (error) {
    console.error('Failed to load subsidy detail:', error);
  }
};

const saveSubsidyDetail = async () => {
  try {
    setSubsidyLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/subsidy-detail`,
      subsidyForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Subsidy detail saved successfully');

    fetchSubsidyDetail();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save subsidy detail',
    );
  } finally {
    setSubsidyLoading(false);
  }
};

const fetchElectricityDetail = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/electricity-detail`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    if (res.data) {
      setElectricityDetail(res.data);

      setElectricityForm({
        discomName: res.data.discomName || '',
        status:
          res.data.status ||
          'DOCUMENT_PENDING',

        fileSubmissionDate:
          res.data.fileSubmissionDate?.split(
            'T',
          )[0] || '',

        siteVisitDate:
          res.data.siteVisitDate?.split(
            'T',
          )[0] || '',

        demandDepositDate:
          res.data.demandDepositDate?.split(
            'T',
          )[0] || '',

        demandDepositAmount: String(
          res.data.demandDepositAmount || '',
        ),

        meterTestingDate:
          res.data.meterTestingDate?.split(
            'T',
          )[0] || '',

        netMeterInstallationDate:
          res.data.netMeterInstallationDate?.split(
            'T',
          )[0] || '',

        remarks: res.data.remarks || '',
      });
    }
  } catch (error) {
    console.error(
      'Failed to load electricity detail:',
      error,
    );
  }
};

const fetchElectricityWorks = async () => {
  if (!projectId) return;

  try {
    setElectricityWorkLoading(true);

    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/electricity-works`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    const records = Array.isArray(res.data)
      ? res.data
      : [];

    const nextWorks = {
      NAME_CHANGE: createElectricityWorkForm('NAME_CHANGE'),
      NEW_CONNECTION: createElectricityWorkForm('NEW_CONNECTION'),
    };

    for (const record of records) {
      const workType = record.workType as ElectricityWorkType;

      if (
        workType !== 'NAME_CHANGE' &&
        workType !== 'NEW_CONNECTION'
      ) {
        continue;
      }

      nextWorks[workType] = {
        workType,
        status: record.status || 'DOCUMENT_PENDING',
        applicationDate:
          record.applicationDate?.split('T')[0] || '',
        completionDate:
          record.completionDate?.split('T')[0] || '',
        remarks: record.remarks || '',
      };
    }

    setElectricityWorks(nextWorks);
  } catch (error) {
    console.error(
      'Failed to load electricity works:',
      error,
    );
  } finally {
    setElectricityWorkLoading(false);
  }
};

const saveElectricityDetail = async () => {
  try {
    setElectricityLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/electricity-detail`,
      electricityForm,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(
      'Electricity detail saved successfully',
    );

    fetchElectricityDetail();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save electricity detail',
    );
  } finally {
    setElectricityLoading(false);
  }
};

const saveElectricityWork = async (
  workType: ElectricityWorkType,
) => {
  if (!projectId) return;

  try {
    setElectricityWorkSaving(workType);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/electricity-work`,
      electricityWorks[workType],
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert(
      `${
        workType === 'NAME_CHANGE'
          ? 'Name Change'
          : 'New Connection'
      } details saved successfully`,
    );

    await fetchElectricityWorks();
  } catch (error: any) {
    console.error(
      'Failed to save electricity work:',
      error,
    );

    alert(
      error?.response?.data?.message ||
        'Failed to save electricity work',
    );
  } finally {
    setElectricityWorkSaving(null);
  }
};

const fetchSolarExtensions = async () => {
  if (!projectId) return;

  try {
    setSolarExtensionLoading(true);

    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/solar-extensions`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setSolarExtensions(
      Array.isArray(res.data) ? res.data : [],
    );
  } catch (error) {
    console.error(
      'Failed to load Solar Extensions:',
      error,
    );
  } finally {
    setSolarExtensionLoading(false);
  }
};

const saveSolarExtension = async () => {
  if (!projectId || solarExtensionSaving) return;

  const existing = Number(
    solarExtensionForm.existingCapacityKw,
  );

  const additional = Number(
    solarExtensionForm.additionalCapacityKw,
  );

  if (
    !solarExtensionForm.existingCapacityKw.trim() ||
    !solarExtensionForm.additionalCapacityKw.trim() ||
    !Number.isFinite(existing) ||
    !Number.isFinite(additional) ||
    existing <= 0 ||
    additional <= 0
  ) {
    alert(
      'Enter valid existing and additional solar capacities.',
    );
    return;
  }

  try {
    setSolarExtensionSaving(true);

    const token = localStorage.getItem('token');

    const payload = {
      ...solarExtensionForm,
      existingCapacityKw: existing,
      additionalCapacityKw: additional,
    };

    if (solarExtensionEditingId !== null) {
      await axios.patch(
        `${API_BASE_URL}/project/${projectId}/solar-extensions/${solarExtensionEditingId}`,
        payload,
        {
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {},
        },
      );
    } else {
      await axios.post(
        `${API_BASE_URL}/project/${projectId}/solar-extensions`,
        payload,
        {
          headers: token
            ? { Authorization: `Bearer ${token}` }
            : {},
        },
      );
    }

    alert(
      solarExtensionEditingId !== null
        ? 'Solar Extension updated successfully'
        : 'Solar Extension application created successfully',
    );

    setSolarExtensionForm(createSolarExtensionForm());
    setSolarExtensionEditingId(null);
    setShowSolarExtensionForm(false);

    await fetchSolarExtensions();
  } catch (error: any) {
    console.error(
      'Failed to save Solar Extension:',
      error,
    );

    alert(
      error?.response?.data?.message ||
        'Failed to save Solar Extension',
    );
  } finally {
    setSolarExtensionSaving(false);
  }
};

const editSolarExtension = (
  record: SolarExtensionRecord,
) => {
  setSolarExtensionEditingId(record.id);

  setSolarExtensionForm({
    existingCapacityKw: String(
      record.existingCapacityKw,
    ),
    additionalCapacityKw: String(
      record.additionalCapacityKw,
    ),
    applicationNumber:
      record.applicationNumber || '',
    status: record.status,
    applicationDate:
      record.applicationDate?.split('T')[0] || '',
    completionDate:
      record.completionDate?.split('T')[0] || '',
    remarks: record.remarks || '',
  });

  setShowSolarExtensionForm(true);
};

const fetchExecutionActivities = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/execution-activities`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    const activities = Array.isArray(res.data)
  ? res.data
  : [];

setExecutionActivities(activities);

activities.forEach((activity: ExecutionActivity) => {
  if (activity?.id) {
    fetchExecutionProofs(activity.id);
  }
});
  } catch (error) {
    console.error('Failed to load execution activities:', error);
  }
};

const fetchProjectEditHistory = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/edit-history`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setProjectEditHistory(res.data || []);
  } catch (error) {
    console.error(
      'Failed to load project history:',
      error,
    );
  }
};

const fetchPaymentInstallments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/payment-collection`,
      {
        params: {
          projectId,
          limit: 100,
        },
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setPaymentInstallments(res.data?.data || []);
  } catch (error) {
    console.error(
      'Failed to load payment installments:',
      error,
    );
  }
};

const fetchProjectAccountsSummary =
  async () => {
    try {
      const token =
        localStorage.getItem('token');

      const res = await axios.get(
        `${API_BASE_URL}/project/${projectId}/accounts-summary`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        },
      );

      setProjectAccountsSummary(
        res.data || {},
      );
    } catch (error) {
      console.error(error);
    }
  };

const createPaymentInstallment = async () => {
  if (!paymentForm.amount) {
    alert('Please enter amount');
    return;
  }

  try {
    setPaymentLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/${projectId}/payment-installment`,
      {
        ...paymentForm,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Payment installment added');

    setPaymentForm({
      label: 'FIRST_PAYMENT',
      amount: '',
      dueDate: '',
      remarks: '',
    });

    fetchPaymentInstallments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to add payment installment',
    );
  } finally {
    setPaymentLoading(false);
  }
};

const updateReceivePaymentForm = (
  installmentId: number,
  field: 'receivedAmount' | 'paymentMode' | 'transactionId' | 'remarks' | 'allocationType' | 'marginMoneyReceived',
  value: string,
) => {
  setReceivePaymentForms((prev) => ({
    ...prev,
    [installmentId]: {
      receivedAmount: prev[installmentId]?.receivedAmount || '',
      allocationType: prev[installmentId]?.allocationType || '',
      marginMoneyReceived: prev[installmentId]?.marginMoneyReceived || '',
      paymentMode: prev[installmentId]?.paymentMode || '',
      transactionId: prev[installmentId]?.transactionId || '',
      remarks: prev[installmentId]?.remarks || '',
      [field]: value,
    },
  }));
};

const receivePayment = async (installmentId: number) => {
  const form = receivePaymentForms[installmentId];

  if (!form?.receivedAmount) {
    alert('Please enter received amount');
    return;
  }


  const {
    allocationType,
    marginMoneyReceived: marginInput,
    ...paymentPayload
  } = form;

  let payload: Record<string, unknown> = {
    ...paymentPayload,
  };

  if (canAllocateLoanPayment) {
    const toPaise = (value: string): number => {
      if (!/^\d+(\.\d{1,2})?$/.test(value.trim())) {
        return NaN;
      }

      const paise = Math.round(Number(value) * 100);

      return Number.isSafeInteger(paise)
        ? paise
        : NaN;
    };

    const totalPaise = toPaise(form.receivedAmount);

    if (!Number.isSafeInteger(totalPaise) || totalPaise <= 0) {
      alert('Enter a valid received amount with up to two decimal places');
      return;
    }

    let marginPaise = 0;
    let loanPaise = 0;

    if (allocationType === 'MARGIN') {
      marginPaise = totalPaise;
    } else if (allocationType === 'LOAN') {
      loanPaise = totalPaise;
    } else if (allocationType === 'COMBINED') {
      marginPaise = toPaise(marginInput || '');
      loanPaise = totalPaise - marginPaise;

      if (
        !Number.isSafeInteger(marginPaise) ||
        marginPaise <= 0 ||
        loanPaise <= 0
      ) {
        alert('Enter a valid margin amount smaller than the total received amount');
        return;
      }
    } else {
      alert('Please select payment allocation type');
      return;
    }

    payload = {
      ...paymentPayload,
      marginMoneyReceived: marginPaise / 100,
      loanAmountReceived: loanPaise / 100,
    };
  }

  try {
    setReceivingPaymentId(installmentId);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/receive`,
      payload,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Payment received successfully');

    setReceivePaymentForms((prev) => ({
      ...prev,
      [installmentId]: {
        receivedAmount: '',
        paymentMode: '',
        transactionId: '',
        remarks: '',
      },
    }));

    fetchPaymentInstallments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to receive payment',
    );
  } finally {
    setReceivingPaymentId(null);
  }
};

const startEditInstallment = (item: PaymentInstallment) => {
  setEditingInstallmentId(item.id);
  setEditingPaymentId(null);

  setInstallmentEditForm({
    label: item.label || 'FIRST_PAYMENT',
    amount: String(item.amount || ''),
    dueDate: item.dueDate
      ? item.dueDate.split('T')[0]
      : '',
    remarks: item.remarks || '',
  });
};

const saveInstallmentEdit = async (installmentId: number) => {
  try {
    setSavingPaymentEdit(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/edit-installment`,
      installmentEditForm,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Installment updated successfully');

    setEditingInstallmentId(null);
    fetchPaymentInstallments();
    fetchProjectAccountsSummary();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to update installment',
    );
  } finally {
    setSavingPaymentEdit(false);
  }
};

const startEditPayment = (item: PaymentInstallment) => {
  setEditingPaymentId(item.id);
  setEditingInstallmentId(null);

  setPaymentEditForm({
    paidAmount: String(item.paidAmount || ''),
    paymentMode: item.paymentMode || '',
    transactionId: item.transactionId || '',
    paidDate: item.paidDate
      ? item.paidDate.split('T')[0]
      : '',
    remarks: item.remarks || '',
  });
};

const savePaymentEdit = async (installmentId: number) => {
  try {
    setSavingPaymentEdit(true);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/edit-payment`,
      paymentEditForm,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Payment entry updated successfully');

    setEditingPaymentId(null);
    fetchPaymentInstallments();
    fetchProjectAccountsSummary();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to update payment entry',
    );
  } finally {
    setSavingPaymentEdit(false);
  }
};

const approvePayment = async (installmentId: number) => {
  try {
    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/approve`,
      {
        approvalNote: 'Approved from project payment collection',
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Payment approved successfully');

    fetchPaymentInstallments();
    fetchProjectAccountsSummary();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to approve payment',
    );
  }
};

const rejectPayment = async (installmentId: number) => {
  const reason = window.prompt(
    'Reason for rejecting this payment?',
    'Incorrect / unverified payment',
  );

  if (reason === null) return;

  try {
    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/reject`,
      {
        approvalNote: reason,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Payment rejected successfully');

    fetchPaymentInstallments();
    fetchProjectAccountsSummary();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to reject payment',
    );
  }
};

const hidePaymentInstallment = async (installmentId: number) => {
  const reason = window.prompt(
    'Why do you want to hide this payment entry?',
    'Test / duplicate entry',
  );

  if (reason === null) return;

  const confirmed = window.confirm(
    'This payment entry will be hidden from reports and reminders. Continue?',
  );

  if (!confirmed) return;

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/payment-collection/installments/${installmentId}/hide`,
      {
        reason,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Payment entry hidden successfully');

    fetchPaymentInstallments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to hide payment entry',
    );
  }
};

const createExecutionActivity = async () => {
  if (!executionForm.activityType) {
    alert('Please select activity type');
    return;
  }

  try {
    setExecutionLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/execution-activity`,
      {
        projectId: Number(projectId),
        ...executionForm,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Execution activity added');

    setExecutionForm({
      activityType: '',
      status: 'PENDING',
      scheduledDate: '',
      completedDate: '',
      remarks: '',
    });

    fetchExecutionActivities();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to add execution activity',
    );
  } finally {
    setExecutionLoading(false);
  }
};

const fetchExecutionProofs = async (activityId: number) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/execution-activity/${activityId}/proofs`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setExecutionProofs((prev) => ({
      ...prev,
      [activityId]: res.data || [],
    }));
  } catch (error) {
    console.error('Failed to load execution proofs:', error);
  }
};

const uploadExecutionProofs = async (
  activity: ExecutionActivity,
) => {
  const files = proofFiles[activity.id] || [];

  if (!files.length) {
    alert('Please select proof photos');
    return;
  }

  try {
    setProofUploadingId(activity.id);

    const token = localStorage.getItem('token');

    const formData = new FormData();

for (const file of files) {
  const uploadFile =
    await compressImageFile(file);

  formData.append(
    'files',
    uploadFile,
  );
}

    formData.append('activityId', String(activity.id));
    formData.append('projectId', String(projectId));

    await axios.post(
      `${API_BASE_URL}/project/execution-proof/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    alert('Execution proof uploaded');

    setProofFiles((prev) => ({
      ...prev,
      [activity.id]: [],
    }));

    fetchExecutionProofs(activity.id);
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to upload execution proof',
    );
  } finally {
    setProofUploadingId(null);
  }
};

const updateExecutionActivityStatus = async (
  activity: ExecutionActivity,
  status: string,
) => {
  try {
    setUpdatingExecutionId(activity.id);

    const token = localStorage.getItem('token');

    const payload: any = {
      status,
    };

    if (status === 'COMPLETED') {
      payload.completedDate = new Date()
        .toISOString()
        .split('T')[0];
    }

    await axios.patch(
      `${API_BASE_URL}/project/execution-activity/${activity.id}`,
      payload,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Execution activity updated');

    fetchExecutionActivities();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update execution activity',
    );
  } finally {
    setUpdatingExecutionId(null);
  }
};

const fetchContractorAssignments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/contractor-assignments`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    const assignments = Array.isArray(res.data)
      ? res.data
      : [];

    setContractorAssignments(assignments);

    assignments.forEach((item: ContractorAssignment) => {
  if (item?.id) {
    fetchContractorProofs(item.id);
    fetchContractorComments(item.id);
    fetchContractorRemainingMaterials(item.id);
  }
});
  } catch (error) {
    console.error('Failed to load contractor assignments:', error);
  }
};

const fetchContractorProofs = async (
  assignmentId: number,
) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}/proofs`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setContractorProofs((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error(
      'Failed to load contractor proofs:',
      error,
    );
  }
};

const hideContractorProof = async (
  proof: ContractorProof,
) => {
  const confirmed = window.confirm(
    'Hide this incorrect contractor photo?',
  );

  if (!confirmed) {
    return;
  }

  const reason =
    window.prompt(
      'Enter reason for hiding this photo',
      'Incorrect photo uploaded',
    ) || 'Incorrect photo uploaded';

  try {
    setContractorProofActionId(proof.id);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-proof/${proof.id}/hide`,
      {
        reason,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Contractor photo hidden successfully');

    await fetchContractorProofs(
      proof.assignmentId,
    );
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to hide contractor photo',
    );
  } finally {
    setContractorProofActionId(null);
  }
};

const replaceContractorProof = async (
  proof: ContractorProof,
) => {
  const selectedFile =
    contractorReplacementFiles[proof.id];

  if (!selectedFile) {
    alert('Please select the replacement photo');
    return;
  }

  try {
    setContractorProofActionId(proof.id);

    const token = localStorage.getItem('token');

    const uploadFile =
      await compressImageFile(selectedFile);

    const formData = new FormData();

    formData.append(
      'file',
      uploadFile,
    );

    formData.append(
      'reason',
      'Incorrect contractor photo replaced',
    );

    await axios.post(
      `${API_BASE_URL}/project/contractor-proof/${proof.id}/replace`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    alert('Contractor photo replaced successfully');

    setContractorReplacementFiles((prev) => ({
      ...prev,
      [proof.id]: null,
    }));

    await fetchContractorProofs(
      proof.assignmentId,
    );
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to replace contractor photo',
    );
  } finally {
    setContractorProofActionId(null);
  }
};

const fetchContractorRemainingMaterials = async (
  assignmentId: number,
) => {
  try {
    const token =
      localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}/remaining-material`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setContractorRemainingMaterials((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error(
      'Failed to load contractor remaining materials:',
      error,
    );
  }
};

const fetchContractorComments = async (
  assignmentId: number,
) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}/comments`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setContractorComments((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error(
      'Failed to load contractor comments:',
      error,
    );
  }
};

const submitContractorComment = async (
  item: ContractorAssignment,
  commentType = 'GENERAL',
) => {
  const text = String(
    contractorCommentText[item.id] || '',
  ).trim();

  if (!text) {
    alert('Please write comment');
    return;
  }

  try {
    setContractorCommentLoadingId(item.id);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/contractor-comment`,
      {
        projectId: item.projectId,
        assignmentId: item.id,
        comment: text,
        commentType,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setContractorCommentText((prev) => ({
      ...prev,
      [item.id]: '',
    }));

    fetchContractorComments(item.id);
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to add contractor comment',
    );
  } finally {
    setContractorCommentLoadingId(null);
  }
};

const fetchContractors = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-master`,
      {
        params: {
          activeOnly: true,
        },
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setContractors(
      Array.isArray(res.data) ? res.data : [],
    );
  } catch (error) {
    console.error('Failed to load contractors:', error);
  }
};

const selectContractor = (contractorId: string) => {
  const selected = contractors.find(
    (item) => String(item.id) === contractorId,
  );

  if (!selected) {
    return;
  }

  setContractorForm((prev) => ({
    ...prev,
    contractorMasterId: contractorId,
    contractorId: String(
      selected.linkedUserId || '',
    ),
    contractorName:
      selected.contractorName || '',
    contractorPhone: selected.phone || '',
  }));
};

const resetContractorReassignForm = () => {
  setReassigningContractorAssignmentId(null);

  setContractorReassignForm({
    contractorMasterId: '',
    contractorId: '',
    contractorName: '',
    contractorPhone: '',
    scheduledDate: '',
    amount: '',
    reason: '',
  });
};

const openContractorReassignment = (
  item: ContractorAssignment,
) => {
  setReassigningContractorAssignmentId(item.id);

  setContractorReassignForm({
    contractorMasterId: '',
    contractorId: '',
    contractorName: '',
    contractorPhone: '',
    scheduledDate: item.scheduledDate
      ? String(item.scheduledDate).slice(0, 10)
      : '',
    amount:
      item.amount !== undefined &&
      item.amount !== null
        ? String(item.amount)
        : '',
    reason: '',
  });
};

const selectReassignmentContractor = (
  contractorMasterId: string,
) => {
  const selected = contractors.find(
    (contractor) =>
      String(contractor.id) ===
      contractorMasterId,
  );

  if (!selected) {
    setContractorReassignForm((prev) => ({
      ...prev,
      contractorMasterId: '',
      contractorId: '',
      contractorName: '',
      contractorPhone: '',
    }));

    return;
  }

  setContractorReassignForm((prev) => ({
    ...prev,
    contractorMasterId,
    contractorId: String(
      selected.linkedUserId || '',
    ),
    contractorName:
      selected.contractorName || '',
    contractorPhone:
      selected.phone || '',
  }));
};

const reassignContractor = async (
  item: ContractorAssignment,
) => {
  if (!contractorReassignForm.contractorId) {
    alert('Please select new contractor');
    return;
  }

  if (
    Number(contractorReassignForm.contractorId) ===
    Number(item.contractorId)
  ) {
    alert(
      'Please select a different contractor',
    );
    return;
  }

  if (
    !contractorReassignForm.reason.trim()
  ) {
    alert(
      'Please enter reassignment reason',
    );
    return;
  }

  const confirmed = window.confirm(
    `Reassign this work from ${
      item.contractorName ||
      `Contractor #${item.contractorId}`
    } to ${
      contractorReassignForm.contractorName
    }?\n\nExisting photos, comments and work history will remain with the previous assignment.`,
  );

  if (!confirmed) {
    return;
  }

  try {
    setContractorReassignLoadingId(
      item.id,
    );

    const token =
      localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/contractor-assignment/${item.id}/reassign`,
      {
        contractorId: Number(
          contractorReassignForm.contractorId,
        ),

        contractorName:
          contractorReassignForm.contractorName,

        contractorPhone:
          contractorReassignForm.contractorPhone,

        scheduledDate:
          contractorReassignForm.scheduledDate ||
          undefined,

        amount:
          contractorReassignForm.amount === ''
            ? undefined
            : Number(
                contractorReassignForm.amount,
              ),

        reason:
          contractorReassignForm.reason.trim(),
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert(
      'Contractor reassigned successfully',
    );

    resetContractorReassignForm();

    await fetchContractorAssignments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to reassign contractor',
    );
  } finally {
    setContractorReassignLoadingId(
      null,
    );
  }
};

const assignContractor = async () => {
  if (!contractorForm.contractorId) {
    alert('Please enter contractor user ID');
    return;
  }

  if (!contractorForm.contractorName.trim()) {
    alert('Please enter contractor name');
    return;
  }

  if (
  !Array.isArray(
    contractorForm.assignedWorkItems,
  ) ||
  contractorForm.assignedWorkItems.length === 0
) {
  alert(
    'Please select at least one work activity for this contractor',
  );
  return;
}

  try {
    setContractorLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/contractor/assign`,
      {
        projectId: Number(projectId),
        contractorId: Number(contractorForm.contractorId),
        contractorName: contractorForm.contractorName,
        contractorPhone: contractorForm.contractorPhone,
workScope: contractorForm.workScope || 'FULL_PROJECT',
assignedWorkItems:
  contractorForm.assignedWorkItems,
scheduledDate: contractorForm.scheduledDate || undefined,
        amount: contractorForm.amount || 0,
        remarks: contractorForm.remarks,
      },
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Contractor assigned successfully');

    setContractorForm({
  contractorMasterId: '',
  contractorId: '',
  contractorName: '',
  contractorPhone: '',
  workScope: 'FULL_PROJECT',
  assignedWorkItems: [],
  scheduledDate: '',
  amount: '',
  remarks: '',
});

    fetchContractorAssignments();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to assign contractor',
    );
  } finally {
    setContractorLoading(false);
  }
};

const selectCleaningContractor = (contractorId: string) => {
  const selected = contractors.find(
    (item) => String(item.id) === contractorId,
  );

  if (!selected) return;

  setCleaningForm((prev) => ({
    ...prev,
    contractorMasterId: contractorId,
    contractorId: String(selected.linkedUserId || ''),
    contractorName: selected.contractorName || '',
    contractorPhone: selected.phone || '',
  }));
};

const fetchCleaningAssignments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/${projectId}/cleaning-assignments`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    setCleaningAssignments(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error('Failed to load cleaning assignments:', error);
  }
};

const assignCleaning = async () => {
  if (!cleaningForm.contractorId) {
    alert('Please select contractor');
    return;
  }

  if (!cleaningForm.cleaningDate) {
    alert('Please select cleaning date');
    return;
  }

  try {
    setCleaningLoading(true);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/cleaning/assign`,
      {
        projectId: Number(projectId),
        contractorId: Number(cleaningForm.contractorId),
        contractorName: cleaningForm.contractorName,
        contractorPhone: cleaningForm.contractorPhone,
        cleaningDate: cleaningForm.cleaningDate,
        cleaningTime: cleaningForm.cleaningTime,
        remarks: cleaningForm.remarks,
      },
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    alert('Cleaning assigned successfully');

    setCleaningForm({
      contractorMasterId: '',
      contractorId: '',
      contractorName: '',
      contractorPhone: '',
      cleaningDate: '',
      cleaningTime: '',
      remarks: '',
    });

    fetchCleaningAssignments();
    fetchCleaningReminders('TODAY');
    fetchCleaningReminders('OVERDUE');
    fetchCleaningReminders('UPCOMING');
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to assign cleaning');
  } finally {
    setCleaningLoading(false);
  }
};

const fetchCleaningReminders = async (
  type: 'TODAY' | 'OVERDUE' | 'UPCOMING',
) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/cleaning/reminders`,
      {
        params: { type },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    const data = Array.isArray(res.data) ? res.data : [];

    if (type === 'TODAY') setTodayCleaning(data);
    if (type === 'OVERDUE') setOverdueCleaning(data);
    if (type === 'UPCOMING') setUpcomingCleaning(data);
  } catch (error) {
    console.error('Failed to load cleaning reminders:', error);
  }
};

const fetchCleaningByDate = async (date: Dayjs | null) => {
  if (!date) return;

  setSelectedCleaningDate(date);

  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/cleaning/by-date`,
      {
        params: { date: date.format('YYYY-MM-DD') },
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    setSelectedDateCleaning(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error('Failed to load cleaning by date:', error);
    setSelectedDateCleaning([]);
  }
};

const hideCleaningAssignment = async (id: number) => {
  const confirmed = window.confirm('Hide this cleaning assignment?');

  if (!confirmed) return;

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/cleaning/${id}/hide`,
      {},
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    alert('Cleaning assignment hidden');

    fetchCleaningAssignments();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to hide cleaning');
  }
};

const fetchPendingRescheduleRequests = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-reschedule/pending`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setPendingRescheduleRequests(
      Array.isArray(res.data) ? res.data : [],
    );
  } catch (error) {
    console.error(error);
  }
};

const approveRescheduleRequest = async (id: number) => {
  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-reschedule/${id}/approve`,
      {},
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Request approved');

    fetchPendingRescheduleRequests();
    fetchProject();
  } catch (error: any) {
    alert(
      error?.response?.data?.message ||
        'Failed to approve request',
    );
  }
};

const rejectRescheduleRequest = async (id: number) => {
  const approvalNote =
    prompt('Reason for rejection') || '';

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-reschedule/${id}/reject`,
      {
        approvalNote,
      },
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Request rejected');

    fetchPendingRescheduleRequests();
  } catch (error: any) {
    alert(
      error?.response?.data?.message ||
        'Failed to reject request',
    );
  }
};

const updateContractorAssignment = async (
  assignmentId: number,
  status: string,
  remarks?: string,
) => {
  try {
    setUpdatingContractorAssignmentId(assignmentId);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}`,
      {
        status,
        remarks,
      },
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('Contractor work updated');

    fetchContractorAssignments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update contractor work',
    );
  } finally {
    setUpdatingContractorAssignmentId(null);
  }
};

useEffect(() => {
  const storedUser =
    localStorage.getItem('user');

  if (!storedUser) {
    setCurrentUserRoles([]);
    setCurrentUserId(null);
    return;
  }

  try {
    const parsedUser =
      JSON.parse(storedUser);

    setCurrentUserRoles(
      Array.isArray(parsedUser?.roles)
        ? parsedUser.roles
        : [],
    );

    const parsedUserId = Number(
      parsedUser?.id ||
        parsedUser?.userId ||
        parsedUser?.sub,
    );

    setCurrentUserId(
      Number.isFinite(parsedUserId) &&
        parsedUserId > 0
        ? parsedUserId
        : null,
    );
  } catch {
    setCurrentUserRoles([]);
    setCurrentUserId(null);
  }
}, []);

const hasRole = (allowedRoles: string[]) => {
  return currentUserRoles.some((role) =>
    allowedRoles.includes(role),
  );
};

const isSolarFranchise = hasRole(['SOLAR_FRANCHISE']);

const isInspectionManager =
  hasRole([
    'INSPECTION_MANAGER',
  ]);

const nextSiteWork = executionActivities
  .filter((item) => item.scheduledDate)
  .sort(
    (a, b) =>
      new Date(a.scheduledDate || '').getTime() -
      new Date(b.scheduledDate || '').getTime(),
  )[0];

const latestSiteWork = executionActivities
  .slice()
  .sort(
    (a, b) =>
      new Date(b.createdAt || '').getTime() -
      new Date(a.createdAt || '').getTime(),
  )[0];

const canMarketingApprove = hasRole([
  'OWNER',
  'MARKETING_HEAD',
]);

const canOwnerApprove = hasRole(['OWNER']);

const canEditProject =
  !isSolarFranchise &&
  hasRole([
    'OWNER',
    'MARKETING_HEAD',
    'PROJECT_MANAGER',
  ]);

const canCompleteProject = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canManageLoan = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canManageSubsidy = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canManageElectricity = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'ELECTRICITY_MANAGER',
  'SOLAR_FRANCHISE',
]);


const canManagePayment = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canAllocateLoanPayment =
  project?.projectType === 'LOAN' &&
  hasRole(['OWNER', 'ACCOUNT_MANAGER']);

const canApprovePayment = hasRole([
  'OWNER',
  'ACCOUNT_MANAGER',
  'PAYMENT_MANAGER',
]);

const canEditPaymentAsOwner = hasRole(['OWNER']);

const canManageMaterial = hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'MEETING_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canShareProjectPdf = hasRole([
  'OWNER',
  'PROJECT_MANAGER',
  'SOLAR_FRANCHISE',
]);

const canManageContractor = hasRole([
  'OWNER',
  'PROJECT_MANAGER',
  'CUSTOMER_MANAGER',
  'SOLAR_FRANCHISE',
]);

const isCurrentUserProjectOwner =
  Boolean(
    project &&
      currentUserId &&
      Number(project.projectOwnerId) ===
        Number(currentUserId),
  );

  const canManageProjectLocation =
  hasRole([
    'OWNER',
    'MARKETING_HEAD',
    'PROJECT_MANAGER',
    'PROJECT_EXECUTIVE',
    'INSPECTION_MANAGER',
  ]) ||
  isCurrentUserProjectOwner;

const canViewContractorWork =
  hasRole([
    'OWNER',
    'PROJECT_MANAGER',
    'PROJECT_EXECUTIVE',
    'SUBSIDY_MANAGER',
    'INSPECTION_MANAGER',
  ]) ||
  isCurrentUserProjectOwner;

const canUpdateContractorWork =
  hasRole([
    'OWNER',
    'PROJECT_MANAGER',
  ]);

const canWriteContractorComment =
  hasRole([
    'OWNER',
    'PROJECT_MANAGER',
  ]);

  useEffect(() => {
  if (projectId) {
    fetchProject();
  }
  fetchEditMaterialOptions();
}, [projectId]);

useEffect(() => {
  if (!requestedTab) {
    return;
  }

  const validTabs = [
  'PROJECT_CREATION',
  'LOAN_DEPARTMENT',
  'PROJECT_MANAGEMENT',
  'STOCK_MATERIAL_LEDGER',
  'LAGAT_PROFITABILITY',
  'REWORK',
  'PROJECT_EXECUTION',
  'CONTRACTOR_WORK',
  'SUBSIDY_DEPARTMENT',
  'ELECTRICITY_DEPARTMENT',
  'PAYMENT_COLLECTION',
  'CUSTOMER_UPDATES',
  'DOCUMENTS',
  'PROJECT_HISTORY',
];

  if (
    validTabs.includes(
      requestedTab,
    )
  ) {
    setActiveTab(
      requestedTab,
    );
  }
}, [requestedTab]);

useEffect(() => {
  if (!projectId) return;

  if (activeTab === 'LOAN_DEPARTMENT') {
    fetchLoanDetail();
    fetchLoanComments();
    fetchLoanCoApplicants();
  }

  if (activeTab === 'DOCUMENTS') {
    fetchDocuments();
  }

  if (activeTab === 'PROJECT_MANAGEMENT') {
    fetchMaterials();
    fetchMaterialRequests();
  }

  if (
  activeTab ===
  'STOCK_MATERIAL_LEDGER'
) {
  fetchProjectStockMovements();
}

if (
  activeTab ===
  'LAGAT_PROFITABILITY'
) {
  fetchProjectLagatSummary();
}

  if (activeTab === 'SUBSIDY_DEPARTMENT') {
    fetchSubsidyDetail();
  }

  if (activeTab === 'ELECTRICITY_DEPARTMENT') {
  fetchElectricityDetail();
  fetchElectricityWorks();
  fetchSolarExtensions();
}

  if (activeTab === 'PROJECT_EXECUTION') {
    fetchExecutionActivities();
  }

  if (activeTab === 'PAYMENT_COLLECTION') {
    fetchPaymentInstallments();
    fetchProjectAccountsSummary();
  }

  if (activeTab === 'PROJECT_HISTORY') {
    fetchProjectEditHistory();
  }

    if (activeTab === 'CONTRACTOR_WORK') {
  fetchContractorAssignments();
  fetchContractors();
  fetchCleaningAssignments();
fetchCleaningReminders('TODAY');
fetchCleaningReminders('OVERDUE');
fetchCleaningReminders('UPCOMING');
fetchPendingRescheduleRequests();

  setTimeout(() => {
  contractorAssignments.forEach((item) => {
    if (item?.id) {
      fetchContractorProofs(item.id);
    }
  });
}, 500);

}

}, [activeTab, projectId]);

useEffect(() => {
  if (!requestedSection) {
    return;
  }

  const timer =
    window.setTimeout(() => {
      const element =
        document.getElementById(
          requestedSection,
        );

      if (!element) {
        return;
      }

      element.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 400);

  return () => {
    window.clearTimeout(timer);
  };
}, [
  activeTab,
  requestedSection,
  showEditModal,
]);

useEffect(() => {
  if (
    requestedSection !==
      'project-remarks' &&
    requestedSection !==
      'project-work-state'
  ) {
    return;
  }

  if (!project) {
    return;
  }

  const navigationKey =
    `${projectId}:${requestedSection}`;

  if (
    handledModalNavigationRef
      .current ===
    navigationKey
  ) {
    return;
  }

  handledModalNavigationRef.current =
    navigationKey;

  openEditProject();
}, [
  projectId,
  requestedSection,
  project,
]);

useEffect(() => {
  if (!projectId) return;

  if (hasRole(['SOLAR_FRANCHISE'])) {
    fetchContractorAssignments();
    fetchExecutionActivities();
    fetchMyFranchisePayoutRequests();
  }
}, [projectId, currentUserRoles]);

useEffect(() => {
  const firstDocumentType =
    DOCUMENT_TYPES_BY_DEPARTMENT[department]?.[0]?.value ||
    'OTHER';

  setDocumentType(firstDocumentType);
}, [department]);

const generateProjectPdf = async (share = false) => {
  if (!pdfRef.current || !project) return;

  try {
    setGeneratingPdf(true);

    await fetchDocuments();
    await fetchMaterialRequests();
    await fetchExecutionActivities();
    await fetchPaymentInstallments();
    await fetchProjectEditHistory();
    await fetchLoanDetail();
    await fetchSubsidyDetail();
    await fetchElectricityDetail();

    await new Promise((resolve) => setTimeout(resolve, 500));

    const html2canvas = (await import('html2canvas')).default;
    const jsPDF = (await import('jspdf')).default;

    const pdf = new jsPDF('p', 'mm', 'a4');

    const pages = Array.from(
  pdfRef.current.querySelectorAll('.project-pdf-page.top-project-summary'),
) as HTMLElement[];

    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], {
  scale: 2,
  useCORS: true,
  allowTaint: true,
  backgroundColor: '#ffffff',
  logging: false,
  onclone: (doc) => {
    const style = doc.createElement('style');
    style.innerHTML = `
      * {
        color: #111827 !important;
        background-color: #ffffff !important;
        border-color: #d1d5db !important;
        box-shadow: none !important;
        text-shadow: none !important;
      }

      .project-pdf-page {
        background: #ffffff !important;
      }
    `;
    doc.head.appendChild(style);
  },
});

      const data = canvas.toDataURL('image/jpeg', 0.95);

      if (i > 0) pdf.addPage();

      pdf.addImage(data, 'JPEG', 0, 0, 210, 297);
    }

    const fileName = `Project-${project.id}-${project.customerName || 'Details'}.pdf`;

    if (!share) {
      pdf.save(fileName);
      return;
    }

    const base64 = pdf.output('datauristring').split(',')[1];

    try {
      const { Filesystem, Directory } = await import('@capacitor/filesystem');
      const { Share } = await import('@capacitor/share');

      const saved = await Filesystem.writeFile({
        path: fileName,
        data: base64,
        directory: Directory.Documents,
        recursive: true,
      });

      await Share.share({
        title: 'Project Details',
        text: `Project details for ${project.customerName || `Project #${project.id}`}`,
        url: saved.uri,
        dialogTitle: 'Share Project PDF',
      });
    } catch {
      pdf.save(fileName);
    }
  } catch (error) {
    console.error(error);
    alert('Failed to generate project PDF');
  } finally {
    setGeneratingPdf(false);
  }
};

  if (loading) {
    return <div className="rounded-2xl bg-white p-5 shadow">Loading project...</div>;
  }

  if (!project) {
    return <div className="rounded-2xl bg-white p-5 shadow">Project not found.</div>;
  }

  const totalInstallmentAmount =
  paymentInstallments.reduce(
    (sum, item) =>
      sum + Number(item.amount || 0),
    0,
  );

const totalCollectedAmount =
  paymentInstallments.reduce(
    (sum, item) =>
      sum + Number(item.paidAmount || 0),
    0,
  );

const projectFinalAmount = Number(
  project.finalCost ||
    project.projectCost ||
    0,
);

const remainingAmountToSchedule =
  projectFinalAmount -
  totalInstallmentAmount;

const remainingAmountToCollect =
  projectFinalAmount -
  totalCollectedAmount;

  const approveAndReserveMaterialRequest = async (
  requestId: number,
) => {
  const confirmed = window.confirm(
    'Approve this material request and reserve stock?',
  );

  if (!confirmed) return;

  try {
    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/material-requests/${requestId}/approve-stock`,
      {},
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('Material request approved and stock reserved');

    await fetchMaterialRequests();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to approve and reserve stock',
    );
  }
};

const canApproveAndReserveStock =
  currentUserRoles.includes('OWNER') ||
  currentUserRoles.includes('PROJECT_MANAGER') ||
  currentUserRoles.includes('ACCOUNT_MANAGER') ||
  currentUserRoles.includes('STOCK_MANAGER');

  const journeyRows = [
  {
    label: 'Telecaller',
    name: (project as any)?.telecallerName,
    role: (project as any)?.telecallerRole,
  },
  {
    label: 'Telecalling Assistant',
    name: (project as any)?.telecallingAssistantName,
    role: (project as any)?.telecallingAssistantRole,
  },
  {
    label: 'Lead Manager',
    name: (project as any)?.leadManagerName,
    role: (project as any)?.leadManagerRole,
  },
  {
    label: 'Meeting Manager',
    name: (project as any)?.meetingManagerName,
    role: (project as any)?.meetingManagerRole,
  },
  {
    label: 'Project Owner',
    name: project?.projectOwnerName,
    role: project?.projectOwnerRole,
  },
  {
    label: 'Solar Franchise',
    name: (project as any)?.solarFranchiseName,
    role: 'SOLAR_FRANCHISE',
  },
];

const isLoanProcessCompleted =
  String(loanDetail?.status || loanForm.status || '') ===
  'LOAN_DISBURSED';

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <div className="rounded-2xl bg-white p-5 shadow">
        <div className="flex flex-wrap items-center gap-4">
  <Link
    href="/project"
    className="inline-flex items-center rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 shadow-sm transition hover:bg-gray-50"
  >
    ← Back to Projects
  </Link>

  {currentUserRoles.some((role) =>
  [
    'OWNER',
    'SUBSIDY_MANAGER',
    'ACCOUNT_MANAGER',
    'PROJECT_MANAGER',
  ].includes(role),
) && (
  <Link
    href={`/project/epc-invoice/${projectId}`}
    className="inline-flex items-center rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-orange-700"
  >
    Generate EPC Tax Invoice
  </Link>
)}
</div>

        <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
          <div>
  <h1 className="text-2xl font-bold text-gray-800">
    Project #{project.id} - {project.customerName || 'Unnamed Customer'}
  </h1>

  <div className="mt-3">
    <MarkDisputedButton
      projectId={Number(projectId)}
      source="PROJECT"
    />
  </div>


  <p className="mt-1 text-sm text-gray-500">
    {project.customerPhone || 'No phone'} | {project.city || 'No city'} |{' '}
    {project.zone || 'No zone'}
  </p>
</div>

{isInspectionManager && (
  <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 p-4">
    <p className="font-bold text-orange-800">
      Inspection Manager — Read-Only Project View
    </p>

    <p className="mt-1 text-sm text-orange-700">
      Project information, documents, execution history,
      contractor proofs and customer updates are available
      for inspection purposes. General project, finance,
      approval and workflow changes are disabled.
    </p>

    <Link
      href={`/inspection/${project.id}`}
      className="mt-3 inline-flex rounded-xl bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600"
    >
      Open Inspection Workspace
    </Link>
  </div>
)}

          <div className="flex flex-wrap items-center gap-2">
  <span className="rounded-full bg-blue-100 px-4 py-2 text-sm font-semibold text-blue-700">
    {project.status || 'UNKNOWN'}
  </span>

  {isLoanProcessCompleted && (
    <span className="rounded-full bg-green-100 px-4 py-2 text-sm font-semibold text-green-700">
      ✓ Loan Process Completed
    </span>
  )}
</div>

</div>

{/* Permanent Project Site Location */}
<div className="rounded-2xl border border-blue-100 bg-white p-5 shadow">
  <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
    <div>
      <h2 className="text-lg font-bold text-gray-800">
        📍 Project Site Location
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Permanent installation location used for cleaning,
        maintenance and after-sales visits.
      </p>
    </div>

    {siteLocationForm.gpsLatitude &&
    siteLocationForm.gpsLongitude ? (
      <span className="w-fit rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
        Location Saved
      </span>
    ) : (
      <span className="w-fit rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
        Location Not Added
      </span>
    )}
  </div>

  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
    <div className="md:col-span-2">
      <label className="mb-1 block text-sm font-semibold text-gray-700">
        Project Site Address
      </label>

      <textarea
        value={siteLocationForm.address}
        onChange={(event) =>
          setSiteLocationForm((previous) => ({
            ...previous,
            address: event.target.value,
          }))
        }
        rows={3}
        placeholder="Enter the permanent project installation address"
        className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div className="md:col-span-2">
      <label className="mb-1 block text-sm font-semibold text-gray-700">
        GPS Address
      </label>

      <textarea
        value={siteLocationForm.gpsAddress}
        onChange={(event) =>
          setSiteLocationForm((previous) => ({
            ...previous,
            gpsAddress: event.target.value,
          }))
        }
        rows={2}
        placeholder="Address captured from GPS or Google Maps"
        className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div>
      <label className="mb-1 block text-sm font-semibold text-gray-700">
        Latitude
      </label>

      <input
        type="number"
        step="any"
        value={siteLocationForm.gpsLatitude}
        onChange={(event) =>
          setSiteLocationForm((previous) => ({
            ...previous,
            gpsLatitude: event.target.value,
          }))
        }
        placeholder="Example: 25.2138"
        className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>

    <div>
      <label className="mb-1 block text-sm font-semibold text-gray-700">
        Longitude
      </label>

      <input
        type="number"
        step="any"
        value={siteLocationForm.gpsLongitude}
        onChange={(event) =>
          setSiteLocationForm((previous) => ({
            ...previous,
            gpsLongitude: event.target.value,
          }))
        }
        placeholder="Example: 75.8648"
        className="w-full rounded-xl border border-gray-300 p-3 outline-none focus:border-blue-500 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500"
      />
    </div>
  </div>

  <div className="mt-5 flex flex-wrap gap-3">
    {canManageProjectLocation && (
      <>
    <button
      type="button"
      onClick={captureProjectSiteLocation}
      disabled={
        siteLocationCapturing ||
        siteLocationSaving
      }
      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {siteLocationCapturing
        ? 'Capturing Location...'
        : 'Use Current GPS'}
    </button>

    <button
      type="button"
      onClick={saveProjectSiteLocation}
      disabled={
        siteLocationSaving ||
        siteLocationCapturing
      }
      className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {siteLocationSaving
        ? 'Saving...'
        : siteLocationForm.gpsLatitude &&
            siteLocationForm.gpsLongitude
          ? 'Save / Update Project Location'
          : 'Save Project Location'}
    </button>
    </>
    )}

    {project?.locationUpdatedAt && (
  <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <p className="text-sm font-bold text-blue-800">
      Location Update Details
    </p>

    <div className="mt-3 grid gap-2 md:grid-cols-3">
      <div>
        <p className="text-xs text-gray-500">
          Updated By
        </p>

        <p className="font-semibold text-gray-800">
          {project.locationUpdatedByName || '-'}
        </p>
      </div>

      <div>
        <p className="text-xs text-gray-500">
          Role
        </p>

        <p className="font-semibold text-gray-800">
          {String(project.locationUpdatedByRole || '-')
            .replaceAll('_', ' ')}
        </p>
      </div>

      <div>
        <p className="text-xs text-gray-500">
          Updated On
        </p>

        <p className="font-semibold text-gray-800">
          {new Date(
            project.locationUpdatedAt,
          ).toLocaleString('en-IN')}
        </p>
      </div>
    </div>
  </div>
)}

    {siteLocationForm.gpsLatitude &&
    siteLocationForm.gpsLongitude ? (
      <a
        href={`https://www.google.com/maps?q=${encodeURIComponent(
          siteLocationForm.gpsLatitude,
        )},${encodeURIComponent(
          siteLocationForm.gpsLongitude,
        )}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
      >
        Open in Google Maps
      </a>
    ) : null}
  </div>

  <div className="mt-4 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
    This location remains attached to the project permanently and
    can be reused for customer cleaning, complaints, maintenance
    and after-sales service.
  </div>
</div>

          {activeTab === 'CONTRACTOR_WORK' && (
  <div className="min-w-0 w-full space-y-5 overflow-x-hidden">

    {hasRole(['OWNER', 'PROJECT_MANAGER']) && (
  <div className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
    <h3 className="text-lg font-bold text-gray-800">
      Pending Postpone Requests
    </h3>

    {pendingRescheduleRequests.filter(
      (item) =>
        Number(item.projectId) === Number(project.id),
    ).length === 0 ? (
      <p className="mt-3 text-sm text-gray-500">
        No pending requests.
      </p>
    ) : (
      <div className="mt-4 space-y-3">
        {pendingRescheduleRequests
          .filter(
            (item) =>
              Number(item.projectId) ===
              Number(project.id),
          )
          .map((item) => (
            <div
              key={item.id}
              className="rounded-xl border bg-white p-4"
            >
              <p className="font-semibold text-gray-800">
                {item.contractorName}
              </p>

              <p className="text-sm text-gray-600">
                Type:{' '}
                {String(
                  item.assignmentType || '',
                ).replaceAll('_', ' ')}
              </p>

              <p className="text-sm text-gray-600">
                Old Date: {item.oldDate || '-'}
              </p>

              <p className="text-sm text-gray-600">
                Requested Date:{' '}
                {item.requestedDate || '-'}
              </p>

              <p className="text-sm text-gray-600">
                Reason: {item.reason || '-'}
              </p>

              <div className="mt-3 flex gap-2">
                <button
                  onClick={() =>
                    approveRescheduleRequest(item.id)
                  }
                  className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Approve
                </button>

                <button
                  onClick={() =>
                    rejectRescheduleRequest(item.id)
                  }
                  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
      </div>
    )}
  </div>
)}
    {canManageContractor && (
      <div className="min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
        <h2 className="text-xl font-bold text-gray-800">
          Assign Project Contractor
        </h2>

        <p className="mt-1 text-sm text-gray-500">
          Assign full project contractor or separate teams like Structure Team, Electrical Team, and Installation Team.
        </p>

        <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
          <select
  value={contractorForm.contractorMasterId}
  onChange={(e) =>
    selectContractor(e.target.value)
  }
  className="min-w-0 w-full max-w-full rounded-xl border p-3"
>
  <option value="">
    Select Contractor
  </option>

  {contractors.map((contractor) => (
    <option
      key={contractor.id}
      value={contractor.id}
    >
      {contractor.contractorName} -{' '}
      {contractor.phone}
    </option>
  ))}
</select>

<input
  value={contractorForm.contractorName}
  readOnly
  className="min-w-0 w-full max-w-full rounded-xl border bg-gray-100 p-3"
/>

<input
  value={contractorForm.contractorPhone}
  readOnly
  className="min-w-0 w-full max-w-full rounded-xl border bg-gray-100 p-3"
/>

<select
  value={contractorForm.workScope}
  onChange={(e) =>
    setContractorForm({
      ...contractorForm,
      workScope: e.target.value,
    })
  }
  className="min-w-0 w-full max-w-full rounded-xl border p-3"
>
  {CONTRACTOR_WORK_SCOPE_OPTIONS.map((scope) => (
    <option key={scope.value} value={scope.value}>
      {scope.label}
    </option>
  ))}
</select>

<div className="min-w-0 md:col-span-3 rounded-xl border bg-gray-50 p-3 sm:p-4">
  <p className="font-semibold text-gray-800">
  Select Exact Work Activities
</p>

<p className="mt-1 text-xs text-gray-500">
  Select only the activities actually assigned to this contractor.
  Work scope controls required proofs separately.
</p>

  <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
    {CONTRACTOR_WORK_ITEMS.map((item) => (
      <label
        key={item}
        className="flex min-w-0 items-start gap-2 text-sm"
      >
        <input
          type="checkbox"
          checked={contractorForm.assignedWorkItems.includes(item)}
          onChange={(e) => {
            if (e.target.checked) {
              setContractorForm({
                ...contractorForm,
                assignedWorkItems: [
                  ...contractorForm.assignedWorkItems,
                  item,
                ],
              });
            } else {
              setContractorForm({
                ...contractorForm,
                assignedWorkItems:
                  contractorForm.assignedWorkItems.filter(
                    (x) => x !== item,
                  ),
              });
            }
          }}
        />

        {item.replaceAll('_', ' ')}
      </label>
    ))}
  </div>
</div>

          <input
            type="date"
            value={contractorForm.scheduledDate}
            onChange={(e) =>
              setContractorForm({
                ...contractorForm,
                scheduledDate: e.target.value,
              })
            }
            className="min-w-0 w-full max-w-full rounded-xl border p-3"
          />

          <input
            type="number"
            placeholder="Work Amount"
            value={contractorForm.amount}
            onChange={(e) =>
              setContractorForm({
                ...contractorForm,
                amount: e.target.value,
              })
            }
            className="min-w-0 w-full max-w-full rounded-xl border p-3"
          />

          <input
            placeholder="Remarks"
            value={contractorForm.remarks}
            onChange={(e) =>
              setContractorForm({
                ...contractorForm,
                remarks: e.target.value,
              })
            }
            className="min-w-0 w-full max-w-full rounded-xl border p-3"
          />

          <div className="md:col-span-3 rounded-xl border bg-blue-50 p-4">
  <p className="text-sm font-bold text-blue-800">
    Selected Scope:{' '}
    {CONTRACTOR_WORK_SCOPE_OPTIONS.find(
      (scope) => scope.value === contractorForm.workScope,
    )?.label || 'Full Project Contractor'}
  </p>

  <p className="mt-1 text-xs text-blue-700">
    {CONTRACTOR_WORK_SCOPE_OPTIONS.find(
      (scope) => scope.value === contractorForm.workScope,
    )?.description}
  </p>

  <div className="mt-3 flex flex-wrap gap-2">
    {(CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[contractorForm.workScope] || [])
      .map((proofType) => (
        <span
          key={proofType}
          className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700"
        >
          {formatContractorLabel(proofType)}
        </span>
      ))}
  </div>
</div>
        </div>

        <button
          onClick={assignContractor}
          disabled={contractorLoading}
          className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {contractorLoading ? 'Assigning...' : 'Assign Contractor'}
        </button>
      </div>
    )}

    <div className="mt-6 min-w-0 overflow-hidden rounded-2xl border border-green-100 bg-green-50 p-4 sm:p-5">
  <h2 className="text-xl font-bold text-gray-800">
    Assign Site Cleaning
  </h2>

  <p className="mt-1 text-sm text-gray-600">
    Customer Manager / Owner can assign cleaning work to project contractor with reminder date and wall-clock time.
  </p>

  <div className="mt-5 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
    <select
      value={cleaningForm.contractorMasterId}
      onChange={(e) => selectCleaningContractor(e.target.value)}
      className="min-w-0 w-full max-w-full rounded-xl border p-3"
    >
      <option value="">Select Contractor</option>

      {contractors.map((contractor) => (
        <option key={contractor.id} value={contractor.id}>
          {contractor.contractorName} - {contractor.phone}
        </option>
      ))}
    </select>

    <input
      value={cleaningForm.contractorName}
      readOnly
      placeholder="Contractor Name"
      className="min-w-0 w-full max-w-full rounded-xl border bg-gray-100 p-3"
    />

    <input
      value={cleaningForm.contractorPhone}
      readOnly
      placeholder="Contractor Phone"
      className="min-w-0 w-full max-w-full rounded-xl border bg-gray-100 p-3"
    />

    <input
      type="date"
      value={cleaningForm.cleaningDate}
      onChange={(e) =>
        setCleaningForm({
          ...cleaningForm,
          cleaningDate: e.target.value,
        })
      }
      className="min-w-0 w-full max-w-full rounded-xl border p-3"
    />

    <div className="min-w-0 w-full max-w-full">
  <LocalizationProvider dateAdapter={AdapterDayjs}>
    <MobileTimePicker
        label="Cleaning Time"
        ampm
        ampmInClock
        value={
          cleaningForm.cleaningTime
            ? dayjs(`2026-01-01T${cleaningForm.cleaningTime}`)
            : null
        }
        onChange={(newTime) =>
          setCleaningForm({
            ...cleaningForm,
            cleaningTime: newTime ? newTime.format('HH:mm') : '',
          })
        }
        slotProps={{
  textField: {
    fullWidth: true,
    sx: {
      minWidth: 0,
      width: '100%',
      maxWidth: '100%',
    },
  },
}}
      />
    </LocalizationProvider>
    </div>

    <input
      placeholder="Cleaning Remarks"
      value={cleaningForm.remarks}
      onChange={(e) =>
        setCleaningForm({
          ...cleaningForm,
          remarks: e.target.value,
        })
      }
      className="min-w-0 w-full max-w-full rounded-xl border p-3"
    />
  </div>

  <button
    onClick={assignCleaning}
    disabled={cleaningLoading}
    className="mt-4 rounded-xl bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
  >
    {cleaningLoading ? 'Assigning...' : 'Assign Cleaning'}
  </button>
</div>

<div className="rounded-2xl bg-white p-5 shadow">
  <h2 className="text-xl font-bold text-gray-800">
    Cleaning Reminder Calendar
  </h2>

  <div className="mt-4 grid gap-4 lg:grid-cols-2">
    <div className="min-w-0 overflow-x-auto rounded-xl border p-2 sm:p-3">
      <LocalizationProvider dateAdapter={AdapterDayjs}>
        <DateCalendar
          value={selectedCleaningDate}
          onChange={(newValue) => fetchCleaningByDate(newValue)}
        />
      </LocalizationProvider>
    </div>

    <div className="rounded-xl border p-4">
      <h3 className="font-bold text-gray-800">
        Selected Date Cleaning
      </h3>

      <CleaningMiniList
  items={selectedDateCleaning.filter(
    (item) => Number(item.projectId) === Number(projectId),
  )}
/>
    </div>
  </div>
</div>

<div className="grid gap-4 xl:grid-cols-3">
  <CleaningPanel
  title="Today's Cleaning"
  items={todayCleaning.filter(
    (item) => Number(item.projectId) === Number(projectId),
  )}
/>

<CleaningPanel
  title="Overdue Cleaning"
  items={overdueCleaning.filter(
    (item) => Number(item.projectId) === Number(projectId),
  )}
/>

<CleaningPanel
  title="Upcoming Cleaning"
  items={upcomingCleaning.filter(
    (item) => Number(item.projectId) === Number(projectId),
  )}
/>
</div>

<div
  id="cleaning-assignments"
  className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
>
  <h2 className="text-xl font-bold text-gray-800">
    Cleaning Assignment History
  </h2>

  <div className="mt-5 space-y-3">
    {cleaningAssignments.length === 0 ? (
      <p className="text-sm text-gray-500">
        No cleaning assigned yet.
      </p>
    ) : (
      cleaningAssignments.map((item) => (
        <div
          key={item.id}
          className="rounded-xl border bg-gray-50 p-4"
        >
          <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
            <div>
              <p className="font-bold text-gray-800">
                {item.contractorName || `Contractor #${item.contractorId}`}
              </p>

              <p className="text-sm text-gray-500">
                Phone: {item.contractorPhone || '-'}
              </p>

              <p className="mt-1 text-sm text-gray-700">
                Cleaning: {item.cleaningDate || '-'}
                {item.cleaningTime ? ` • ${item.cleaningTime}` : ''}
              </p>

              <p className="mt-1 text-sm text-gray-700">
                Status: {String(item.status || '-').replaceAll('_', ' ')}
              </p>

              {item.remarks && (
                <p className="mt-1 text-sm text-gray-600">
                  {item.remarks}
                </p>
              )}
            </div>

            {canManageContractor && (
              <button
                type="button"
                onClick={() => hideCleaningAssignment(item.id)}
                className="rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700"
              >
                Hide
              </button>
            )}
          </div>
        </div>
      ))
    )}
  </div>
</div>

    <div
  id="contractor-assignments"
  className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
>
  <h2 className="text-xl font-bold text-gray-800">
    Contractor Assignment History
  </h2>

  {hasRole(['OWNER', 'PROJECT_MANAGER']) && (
    <ContractorWhatsappConfirmations
      key={String(projectId)}
      projectId={Number(projectId)}
      assignments={contractorAssignments}
    />
  )}



  <div
    id="contractor-comments"
    className="scroll-mt-24 mt-5 space-y-3"
  >
        {contractorAssignments.length === 0 ? (
          <p className="text-sm text-gray-500">
            No contractor assigned yet.
          </p>
        ) : (
          contractorAssignments.map((item) => (
            <div
  key={item.id}
  className="min-w-0 overflow-hidden rounded-xl border bg-gray-50 p-3 sm:p-4"
>
              <div className="flex flex-col gap-5">
                <div>
                  <p className="font-bold text-gray-800">
                    {item.contractorName || `Contractor #${item.contractorId}`}
                  </p>

                  {hasRole([
  'OWNER',
  'PROJECT_MANAGER',
]) &&
  item.status !== 'COMPLETED' &&
  item.status !== 'REASSIGNED' && (
    <div className="mt-3">
      <button
        type="button"
        onClick={() =>
          openContractorReassignment(item)
        }
        className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
      >
        Reassign Contractor
      </button>
    </div>
  )}

                  <div className="mt-2 flex flex-wrap gap-2">
  <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-700">
    Scope: {formatContractorLabel(item.workScope)}
  </span>

  <span
  className={`rounded-full px-3 py-1 text-xs font-bold ${
    item.status === 'REASSIGNED'
      ? 'bg-amber-100 text-amber-800'
      : item.status === 'COMPLETED'
        ? 'bg-green-100 text-green-700'
        : 'bg-gray-200 text-gray-700'
  }`}
>
  Status: {formatContractorLabel(item.status)}
</span>
</div>

{reassigningContractorAssignmentId ===
  item.id && (
  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
    <p className="font-bold text-gray-800">
      Reassign Contractor
    </p>

    <p className="mt-1 text-xs text-gray-600">
      Existing photos, comments and work history
      will remain with{' '}
      <strong>
        {item.contractorName ||
          `Contractor #${item.contractorId}`}
      </strong>
      . A new assignment will be created for the
      selected contractor.
    </p>

    <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
      <select
        value={
          contractorReassignForm.contractorMasterId
        }
        onChange={(e) =>
          selectReassignmentContractor(
            e.target.value,
          )
        }
        className="w-full min-w-0 rounded-xl border bg-white p-3"
      >
        <option value="">
          Select New Contractor
        </option>

        {contractors
          .filter(
            (contractor) =>
              Number(
                contractor.linkedUserId,
              ) !==
              Number(item.contractorId),
          )
          .map((contractor) => (
            <option
              key={contractor.id}
              value={contractor.id}
            >
              {contractor.contractorName} -{' '}
              {contractor.phone}
            </option>
          ))}
      </select>

      <input
        value={
          contractorReassignForm.contractorName
        }
        readOnly
        placeholder="New Contractor"
        className="w-full min-w-0 rounded-xl border bg-gray-100 p-3"
      />

      <input
        type="date"
        value={
          contractorReassignForm.scheduledDate
        }
        onChange={(e) =>
          setContractorReassignForm(
            (prev) => ({
              ...prev,
              scheduledDate:
                e.target.value,
            }),
          )
        }
        className="w-full min-w-0 rounded-xl border bg-white p-3"
      />

      <input
        type="number"
        value={
          contractorReassignForm.amount
        }
        onChange={(e) =>
          setContractorReassignForm(
            (prev) => ({
              ...prev,
              amount: e.target.value,
            }),
          )
        }
        placeholder="Work Amount"
        className="w-full min-w-0 rounded-xl border bg-white p-3"
      />

      <textarea
        value={
          contractorReassignForm.reason
        }
        onChange={(e) =>
          setContractorReassignForm(
            (prev) => ({
              ...prev,
              reason: e.target.value,
            }),
          )
        }
        placeholder="Reason for reassignment *"
        rows={3}
        className="w-full min-w-0 rounded-xl border bg-white p-3 md:col-span-2"
      />
    </div>

    <div className="mt-4 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() =>
          reassignContractor(item)
        }
        disabled={
          contractorReassignLoadingId ===
          item.id
        }
        className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
      >
        {contractorReassignLoadingId ===
        item.id
          ? 'Reassigning...'
          : 'Confirm Reassignment'}
      </button>

      <button
        type="button"
        onClick={
          resetContractorReassignForm
        }
        disabled={
          contractorReassignLoadingId ===
          item.id
        }
        className="rounded-xl border bg-white px-4 py-2 text-sm font-semibold text-gray-700 disabled:opacity-50"
      >
        Cancel
      </button>
    </div>
  </div>
)}

<div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
  <p className="text-sm font-bold text-blue-800">
    Assigned Work Items
  </p>

  {Array.isArray(item.assignedWorkItems) &&
  item.assignedWorkItems.length > 0 ? (
    <div className="mt-2 flex flex-wrap gap-2">
      {item.assignedWorkItems.map((workItem) => (
        <span
          key={workItem}
          className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-blue-700 shadow-sm"
        >
          {formatContractorLabel(workItem)}
        </span>
      ))}
    </div>
  ) : (
    <p className="mt-2 text-xs text-blue-700">
      No detailed work checklist was selected for this assignment.
    </p>
  )}
</div>

<div className="mt-3 grid gap-2 text-sm text-gray-600 md:grid-cols-3">
  <p>
    Scheduled:{' '}
    {item.scheduledDate
      ? new Date(item.scheduledDate).toLocaleDateString('en-IN')
      : '-'}
  </p>

  <p>
    Started:{' '}
    {item.startedAt
      ? new Date(item.startedAt).toLocaleString('en-IN')
      : '-'}
  </p>

  <p>
    Completed:{' '}
    {item.completedAt
      ? new Date(item.completedAt).toLocaleString('en-IN')
      : '-'}
  </p>
</div>

{(() => {
  const progress = getContractorProofProgress(
    item.workScope,
    contractorProofs[item.id] || [],
  );

  return (
    <div className="mt-3 rounded-xl border bg-white p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-bold text-gray-800">
          Proof Progress
        </p>

        <p className="text-sm font-bold text-blue-700">
          {progress.uploadedRequiredCount} / {progress.totalRequired}{' '}
          uploaded ({progress.percentage}%)
        </p>
      </div>

      <div className="mt-2 h-3 overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full rounded-full bg-blue-600"
          style={{
            width: `${progress.percentage}%`,
          }}
        />
      </div>
    </div>
  );
})()}

                  <p className="text-sm text-gray-500">
                    Phone: {item.contractorPhone || '-'}
                  </p>

                  <p className="text-sm text-gray-500">
                    Scheduled:{' '}
                    {item.scheduledDate
                      ? new Date(item.scheduledDate).toLocaleDateString('en-IN')
                      : '-'}
                  </p>

                  <p className="text-sm text-gray-500">
                    Assigned By: {item.assignedByName || '-'}
                  </p>

                  {item.remarks && (
                    <p className="mt-2 text-sm text-gray-700">
                      {item.remarks}
                    </p>
                  )}
                </div>

                <div className="min-w-0 text-left">
                  <p className="inline-flex rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-700">
  {item.status || 'ASSIGNED'}
</p>

                  <p className="mt-2 text-lg font-bold text-green-700">
                    {money(item.amount)}
                  </p>

{canUpdateContractorWork && (
                  <div className="mt-4 grid gap-3 md:grid-cols-2">
  <select
    value={item.status || 'ASSIGNED'}
    onChange={(e) =>
      updateContractorAssignment(
        item.id,
        e.target.value,
        item.remarks || '',
      )
    }
    disabled={
      updatingContractorAssignmentId === item.id
    }
    className="rounded-xl border p-3"
  >
    <option value="ASSIGNED">Assigned</option>
    <option value="IN_PROGRESS">In Progress</option>
    <option value="ON_HOLD">On Hold</option>
    <option value="PENDING_FINAL_PROOFS">
      Pending Final Proofs
    </option>
    <option value="COMPLETED">Completed</option>
  </select>

  <button
    onClick={() =>
      updateContractorAssignment(
        item.id,
        item.status || 'ASSIGNED',
        prompt(
          'Update remarks',
          item.remarks || '',
        ) || '',
      )
    }
    disabled={
      updatingContractorAssignmentId === item.id
    }
    className="rounded-xl bg-blue-600 px-4 py-3 text-white"
  >
    Update Remarks
  </button>
</div>
)}

<div className="mt-5 rounded-xl border bg-white p-4">
  <h4 className="font-bold text-gray-800">
    Scope Based Required Proofs
  </h4>

  <div className="mt-3 flex flex-wrap gap-2">
    {(CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[item.workScope || 'FULL_PROJECT'] || [])
      .map((proofType) => {
        const uploaded = (contractorProofs[item.id] || []).some(
  (proof) =>
    proof.proofType === proofType &&
    !proof.isHidden,
);

        return (
          <span
            key={proofType}
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              uploaded
                ? 'bg-green-100 text-green-700'
                : 'bg-red-100 text-red-700'
            }`}
          >
            {uploaded ? '✓' : '✗'} {formatContractorLabel(proofType)}
          </span>
        );
      })}
  </div>
</div>

<div className="mt-5">
  <h4 className="font-semibold text-gray-800">
    Contractor Proof Photos
  </h4>

  {(contractorProofs[item.id] || []).filter(
    (proof) => !proof.isHidden,
  ).length === 0 ? (
    <p className="mt-2 text-sm text-gray-500">
      No proofs uploaded yet.
    </p>
  ) : (
    <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {(contractorProofs[item.id] || [])
        .filter((proof) => !proof.isHidden)
        .map((proof) => (
          <div
            key={proof.id}
            className="min-w-0 overflow-hidden rounded-xl border bg-white p-3"
          >
            {proof.fileUrl && (
              <a
                href={proof.fileUrl}
                target="_blank"
                rel="noreferrer"
                className="block"
              >
                <img
                  src={proof.fileUrl}
                  alt={proof.proofType || 'Proof'}
                  className="aspect-[4/3] w-full rounded-lg bg-gray-100 object-cover"
                />
              </a>
            )}

            <p className="mt-2 break-words text-sm font-semibold leading-5 text-gray-700">
              {(proof.proofType || 'OTHER').replaceAll(
                '_',
                ' ',
              )}
            </p>

            <p className="text-xs text-gray-500">
              By: {proof.uploadedByName || '-'}
            </p>

            {proof.latitude &&
              proof.longitude && (
                <p className="mt-1 break-words text-xs leading-5 text-gray-500">
                  GPS:{' '}
                  <span className="whitespace-normal">
                    {proof.latitude},{' '}
                    {proof.longitude}
                  </span>
                </p>
              )}

            {proof.gpsAddress && (
              <p className="mt-1 break-words text-xs leading-5 text-gray-500">
                {proof.gpsAddress}
              </p>
            )}

            {hasRole([
              'OWNER',
              'PROJECT_MANAGER',
            ]) && (
              <div className="mt-3 border-t pt-3">
                <p className="mb-2 text-xs font-semibold text-gray-600">
                  Incorrect photo?
                </p>

                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setContractorReplacementFiles(
                      (prev) => ({
                        ...prev,
                        [proof.id]:
                          e.target.files?.[0] ||
                          null,
                      }),
                    )
                  }
                  className="block w-full min-w-0 text-xs"
                />

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      replaceContractorProof(
                        proof,
                      )
                    }
                    disabled={
                      contractorProofActionId ===
                        proof.id ||
                      !contractorReplacementFiles[
                        proof.id
                      ]
                    }
                    className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {contractorProofActionId ===
                    proof.id
                      ? 'Please wait...'
                      : 'Replace Photo'}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      hideContractorProof(
                        proof,
                      )
                    }
                    disabled={
                      contractorProofActionId ===
                      proof.id
                    }
                    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Hide Photo
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
    </div>
  )}
</div>

<div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4">
  <h4 className="font-bold text-gray-800">
    Remaining Material
  </h4>

  <p className="mt-1 text-sm text-gray-600">
    Material reported as remaining at the project site by this contractor.
  </p>

  {(!contractorRemainingMaterials[item.id] ||
    contractorRemainingMaterials[item.id].length === 0) ? (
    <p className="mt-3 text-sm text-gray-500">
      No remaining material reported.
    </p>
  ) : (
    <div className="mt-4 space-y-4">
      {contractorRemainingMaterials[item.id].map(
        (material) => (
          <div
            key={material.id}
            className="min-w-0 overflow-hidden rounded-xl border bg-white p-3 sm:p-4"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="break-words text-sm font-bold text-gray-800">
                  {material.contractorName ||
                    item.contractorName ||
                    `Contractor #${material.contractorId}`}
                </p>

                <p className="mt-1 break-words text-sm leading-6 text-gray-700">
                  {material.notes}
                </p>
              </div>

              <p className="shrink-0 text-xs text-gray-500">
                {material.createdAt
                  ? new Date(material.createdAt).toLocaleString(
                      'en-IN',
                    )
                  : '-'}
              </p>
            </div>

            {(material.reportedByName ||
              material.reportedByRole) && (
              <p className="mt-2 break-words text-xs text-gray-500">
                Reported by:{' '}
                <span className="font-semibold">
                  {material.reportedByName || '-'}
                </span>
                {material.reportedByRole
                  ? ` (${material.reportedByRole.replaceAll(
                      '_',
                      ' ',
                    )})`
                  : ''}
              </p>
            )}

            {material.gpsAddress && (
              <p className="mt-2 break-words text-xs leading-5 text-gray-500">
                Location: {material.gpsAddress}
              </p>
            )}

            {material.latitude !== null &&
              material.latitude !== undefined &&
              material.longitude !== null &&
              material.longitude !== undefined && (
                <p className="mt-1 break-words text-xs text-gray-500">
                  GPS: {material.latitude}, {material.longitude}
                </p>
              )}

            {Array.isArray(material.photoUrls) &&
              material.photoUrls.length > 0 && (
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {material.photoUrls.map(
                    (photoUrl, photoIndex) => (
                      <a
                        key={`${material.id}-${photoIndex}`}
                        href={photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 overflow-hidden rounded-xl border bg-gray-50 p-2 transition hover:shadow-sm"
                      >
                        <img
                          src={photoUrl}
                          alt={`Remaining material ${
                            photoIndex + 1
                          }`}
                          className="aspect-[4/3] w-full rounded-lg bg-gray-100 object-cover"
                        />
                      </a>
                    ),
                  )}
                </div>
              )}
          </div>
        ),
      )}
    </div>
  )}
</div>

<div className="mt-5 rounded-xl border bg-white p-4">
  <h4 className="font-bold text-gray-800">
    Contractor Communication Timeline
  </h4>

  {canWriteContractorComment && (
  <>
    <textarea
      placeholder="Write contractor instruction / review / pending proof reply"
      value={
        contractorCommentText[
          item.id
        ] || ''
      }
      onChange={(e) =>
        setContractorCommentText(
          (prev) => ({
            ...prev,
            [item.id]:
              e.target.value,
          }),
        )
      }
      className="mt-3 w-full rounded-xl border p-3"
      rows={3}
    />

    <div className="mt-3 flex flex-wrap gap-2">
      <button
        onClick={() =>
          submitContractorComment(
            item,
            'OWNER_PM_REPLY',
          )
        }
        disabled={
          contractorCommentLoadingId ===
          item.id
        }
        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        Add Reply
      </button>
    </div>
  </>
)}

  <div className="mt-5 space-y-3">
    {(!contractorComments[item.id] ||
      contractorComments[item.id].length === 0) ? (
      <p className="text-sm text-gray-500">
        No communication yet.
      </p>
    ) : (
      contractorComments[item.id].map(
        (comment) => (
          <div
            key={comment.id}
            className="rounded-xl bg-gray-50 p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-gray-800">
                {comment.createdByName || '-'}
              </p>

              <span className="rounded-full bg-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">
                {(
                  comment.commentType ||
                  'GENERAL'
                ).replaceAll('_', ' ')}
              </span>
            </div>

            <p className="mt-1 text-xs text-gray-500">
              {comment.createdByRole || '-'} ·{' '}
              {comment.createdAt
                ? new Date(
                    comment.createdAt,
                  ).toLocaleString('en-IN')
                : '-'}
            </p>

            <p className="mt-2 text-sm text-gray-700">
              {comment.comment}
            </p>
          </div>
        ),
      )
    )}
  </div>
</div>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
)}

          
{(canShareProjectPdf || canEditProject) && (
  <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">

    {canShareProjectPdf && (
      <>
        <button
          type="button"
          onClick={() => generateProjectPdf(false)}
          disabled={generatingPdf}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-orange-600 px-4 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-orange-700 disabled:opacity-50"
        >
          {generatingPdf ? 'Generating...' : 'Download Project PDF'}
        </button>

        <button
          type="button"
          onClick={() => generateProjectPdf(true)}
          disabled={generatingPdf}
          className="flex min-h-11 w-full items-center justify-center rounded-xl bg-green-600 px-4 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-green-700 disabled:opacity-50"
        >
          Share Project PDF
        </button>
      </>
    )}

    {canEditProject && (
      <button
        type="button"
        onClick={openEditProject}
        className="flex min-h-11 w-full items-center justify-center rounded-xl bg-gray-800 px-4 py-3 text-center text-sm font-semibold text-white transition-colors hover:bg-gray-900"
      >
        Edit Project
      </button>
    )}

  </div>
)}

                </div>

      {hasRole(['SOLAR_FRANCHISE']) && (
  <div className="mb-6 rounded-2xl border border-blue-100 bg-blue-50 p-5 shadow-sm">
    <h2 className="text-lg font-bold text-blue-900">
      Franchise Project Summary
    </h2>

    <div className="mt-4 grid gap-4 md:grid-cols-3">
      <Field
        label="Project Manager"
        value={project?.projectOwnerName || '-'}
      />

      <Field
        label="Project Manager Role"
        value={project?.projectOwnerRole || '-'}
      />

      <Field
        label="Project Status"
        value={project?.status || '-'}
      />
    </div>

    <div className="mt-5">
      <h3 className="font-semibold text-gray-800">
        Contractor Team Details
      </h3>

      {contractorAssignments.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">
          Contractor team not assigned yet.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {contractorAssignments.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-white p-4 shadow-sm"
            >
              <p className="font-bold text-gray-900">
                {item.contractorName || '-'}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                Phone: {item.contractorPhone || '-'}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                Work Scope:{' '}
                {String(item.workScope || '')
                  .replaceAll('_', ' ')}
              </p>

              <p className="mt-1 text-sm text-gray-600">
                Working Date:{' '}
                {item.scheduledDate
                  ? item.scheduledDate.split('T')[0]
                  : '-'}
              </p>

              <p className="mt-1 font-semibold text-blue-700">
                Status: {item.status || '-'}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>

    <div className="mt-5">
  <h3 className="font-semibold text-gray-800">
    Payout Request
  </h3>

  <div className="mt-3 grid gap-3 rounded-xl bg-white p-4 md:grid-cols-3">
    <input
      type="number"
      value={franchisePayoutForm.requestedAmount}
      onChange={(e) =>
        setFranchisePayoutForm((prev) => ({
          ...prev,
          requestedAmount: e.target.value,
        }))
      }
      placeholder="Requested amount"
      className="rounded-xl border px-3 py-2"
    />

    <input
      value={franchisePayoutForm.requestNote}
      onChange={(e) =>
        setFranchisePayoutForm((prev) => ({
          ...prev,
          requestNote: e.target.value,
        }))
      }
      placeholder="Note / reason"
      className="rounded-xl border px-3 py-2"
    />

    <button
      type="button"
      onClick={submitFranchisePayoutRequest}
      disabled={franchisePayoutLoading}
      className="rounded-xl bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
    >
      {franchisePayoutLoading
        ? 'Submitting...'
        : 'Request Payout'}
    </button>
  </div>

  <div className="mt-3 space-y-2">
    {franchisePayoutRequests.length === 0 ? (
      <p className="text-sm text-gray-500">
        No payout requests submitted yet.
      </p>
    ) : (
      franchisePayoutRequests.map((item) => (
        <div
          key={item.id}
          className="rounded-xl bg-white p-3 text-sm shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-gray-900">
              ₹{Number(item.requestedAmount || 0).toLocaleString('en-IN')}
            </p>

            <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
              {item.status || 'REQUESTED'}
            </span>
          </div>

          {item.requestNote && (
            <p className="mt-1 text-gray-600">
              {item.requestNote}
            </p>
          )}

          {item.accountManagerNote && (
            <p className="mt-1 text-blue-700">
              Account Note: {item.accountManagerNote}
            </p>
          )}
        </div>
      ))
    )}
  </div>
</div>

  </div>
)}

<div className="rounded-2xl bg-white p-5 shadow">
  <h2 className="text-lg font-bold text-gray-800">
    Project Journey
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Role-wise customer journey for incentive, ownership and accountability.
  </p>

  <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">
    {journeyRows.map((row) => (
      <div
        key={row.label}
        className="rounded-xl border bg-gray-50 p-3"
      >
        <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
          {row.label}
        </p>

        <p className="mt-1 font-semibold text-gray-900">
          {row.name || '-'}
        </p>

        {row.role && (
          <p className="mt-1 text-xs text-gray-500">
            {String(row.role).replaceAll('_', ' ')}
          </p>
        )}
      </div>
    ))}
  </div>
</div>

      <div className="flex flex-wrap gap-2">
  {(() => {
  const allTabs = [
    {
      key: 'PROJECT_CREATION',
      label: 'Project Creation',
    },
    {
      key: 'LOAN_DEPARTMENT',
      label: 'Loan Department',
    },
    {
  key: 'PROJECT_MANAGEMENT',
  label: 'Material Requirement',
},
{
  key: 'STOCK_MATERIAL_LEDGER',
  label: 'Stock / Material Ledger',
},
{
  key: 'LAGAT_PROFITABILITY',
  label: 'Laagat & Profitability',
},
{
  key: 'REWORK',
  label: 'Re-work',
},
{
  key: 'PROJECT_EXECUTION',
  label: 'Project Execution',
},
    {
  key: 'CONTRACTOR_WORK',
  label: 'Contractor Work',
},
    {
      key: 'SUBSIDY_DEPARTMENT',
      label: 'Subsidy Department',
    },
    {
      key: 'ELECTRICITY_DEPARTMENT',
      label: 'Electricity Department',
    },
    {
      key: 'PAYMENT_COLLECTION',
      label: 'Payment Collection',
    },
    {
  key: 'CUSTOMER_UPDATES',
  label: 'Customer Updates',
},
    {
      key: 'DOCUMENTS',
      label: 'Documents',
    },
    {
      key: 'PROJECT_HISTORY',
      label: 'Project History',
    },
  ];

  let visibleTabs = allTabs;
if (
  hasRole([
    'INSPECTION_MANAGER',
  ])
) {
  visibleTabs =
    allTabs.filter(
      (tab) =>
        [
          'PROJECT_CREATION',
          'PROJECT_EXECUTION',
          'CONTRACTOR_WORK',
          'CUSTOMER_UPDATES',
          'DOCUMENTS',
          'PROJECT_HISTORY',
        ].includes(
          tab.key,
        ),
    );
} else if (
  hasRole([
    'LOAN_MANAGER',
  ])
) {
  visibleTabs = allTabs.filter((tab) =>
    [
      'PROJECT_CREATION',
      'LOAN_DEPARTMENT',
      'SUBSIDY_DEPARTMENT',
      'DOCUMENTS',
      'PROJECT_HISTORY',
    ].includes(tab.key),
  );
} else if (
  hasRole(['SUBSIDY_MANAGER'])
) {
  visibleTabs = allTabs.filter((tab) =>
    [
      'PROJECT_CREATION',
      'LOAN_DEPARTMENT',
      'SUBSIDY_DEPARTMENT',
      'CONTRACTOR_WORK',
      'DOCUMENTS',
      'PROJECT_HISTORY',
    ].includes(tab.key),
  );
} else if (
    hasRole(['ELECTRICITY_MANAGER'])
  ) {
    visibleTabs = allTabs.filter((tab) =>
      [
        'PROJECT_CREATION',
        'ELECTRICITY_DEPARTMENT',
        'DOCUMENTS',
        'PROJECT_HISTORY',
      ].includes(tab.key),
    );
  } else if (
    hasRole([
      'PAYMENT_COLLECTION_EXECUTIVE',
      'PAYMENT_MANAGER',
    ])
  ) {
    visibleTabs = allTabs.filter((tab) =>
      [
        'PROJECT_CREATION',
        'PAYMENT_COLLECTION',
        'DOCUMENTS',
        'PROJECT_HISTORY',
      ].includes(tab.key),
    );
  }

  else if (hasRole(['STOCK_MANAGER'])) {
  visibleTabs = allTabs.filter((tab) =>
    [
      'PROJECT_CREATION',
      'PROJECT_MANAGEMENT',
      'STOCK_MATERIAL_LEDGER',
      'REWORK',
      'PROJECT_EXECUTION',
      'DOCUMENTS',
      'PROJECT_HISTORY',
    ].includes(tab.key),
  );
}

if (
  canViewContractorWork &&
  !visibleTabs.some(
    (tab) =>
      tab.key ===
      'CONTRACTOR_WORK',
  )
) {
  const contractorWorkTab =
    allTabs.find(
      (tab) =>
        tab.key ===
        'CONTRACTOR_WORK',
    );

  if (contractorWorkTab) {
    visibleTabs = [
      ...visibleTabs,
      contractorWorkTab,
    ];
  }
}

const canViewRework = hasRole([
  'OWNER',
  'PROJECT_MANAGER',
  'STOCK_MANAGER',
]);

if (!canViewRework) {
  visibleTabs = visibleTabs.filter(
    (tab) => tab.key !== 'REWORK',
  );
}

const canViewLagatProfitability =
  hasRole([
    'OWNER',
    'PROJECT_MANAGER',
    'ACCOUNT_MANAGER',
  ]);

if (!canViewLagatProfitability) {
  visibleTabs = visibleTabs.filter(
    (tab) =>
      tab.key !==
      'LAGAT_PROFITABILITY',
  );
}

  return visibleTabs.map((tab) => (
    <button
      key={tab.key}
      onClick={() => {
  setActiveTab(tab.key);

  router.replace(
    `/project/${projectId}?tab=${tab.key}`,
    {
      scroll: false,
    },
  );
}}
      className={`rounded-xl px-4 py-2 text-sm font-semibold ${
        activeTab === tab.key
          ? 'bg-blue-600 text-white'
          : 'border bg-white text-gray-700'
      }`}
    >
      {tab.label}
    </button>
  ));
})()}
</div>

{showEditModal && canEditProject && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
    <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">

      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800">
          Edit Project
        </h2>

        <button
          onClick={() =>
            setShowEditModal(false)
          }
          className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold hover:bg-gray-300"
        >
          Close
        </button>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-2">
  <h3 className="col-span-full text-lg font-bold text-gray-800">
    Customer Information
  </h3>

  <input placeholder="Customer Name" value={editForm.customerName} onChange={(e) => setEditForm({ ...editForm, customerName: e.target.value })} className="rounded-xl border p-3 md:col-span-2" />
  <input placeholder="Customer Phone" value={editForm.customerPhone} onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="City" value={editForm.city} onChange={(e) => setEditForm({ ...editForm, city: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="Zone" value={editForm.zone} onChange={(e) => setEditForm({ ...editForm, zone: e.target.value })} className="rounded-xl border p-3" />
  <textarea placeholder="Address" value={editForm.address} onChange={(e) => setEditForm({ ...editForm, address: e.target.value })} className="rounded-xl border p-3 md:col-span-2" />

  <h3 className="col-span-full mt-4 text-lg font-bold text-gray-800">
    Project Information
  </h3>

  <input placeholder="Branch Name" value={editForm.branchName} onChange={(e) => setEditForm({ ...editForm, branchName: e.target.value })} className="rounded-xl border p-3" />
  <div className="md:col-span-2">
  <SearchableUserSelect
    label="Project Owner"
    selectedUserId={editForm.projectOwnerId}
    selectedUserName={editForm.projectOwnerName}
    selectedUserRole={editForm.projectOwnerRole}
    onSelect={(user) =>
      setEditForm({
        ...editForm,
        projectOwnerId: String(user.id),
        projectOwnerName: user.name,
        projectOwnerRole: user.role,
      })
    }
  />

  <p className="mt-1 text-xs text-gray-500">
    For old/backdated projects, leave unchanged to keep the current owner.
  </p>
</div>

<div className="rounded-2xl border border-blue-100 bg-blue-50 p-4 md:col-span-2">
  <h3 className="mb-3 font-bold text-blue-900">
    Solar Franchise Assignment
  </h3>

  <div className="grid gap-3 md:grid-cols-3">
    <input
      value={editForm.solarFranchiseUserId}
      onChange={(e) =>
        setEditForm((prev) => ({
          ...prev,
          solarFranchiseUserId: e.target.value,
        }))
      }
      placeholder="Solar Franchise User ID"
      className="rounded-xl border p-3"
    />

    <input
      value={editForm.solarFranchiseName}
      onChange={(e) =>
        setEditForm((prev) => ({
          ...prev,
          solarFranchiseName: e.target.value,
        }))
      }
      placeholder="Solar Franchise Name"
      className="rounded-xl border p-3"
    />

    <input
      value={editForm.solarFranchisePhone}
      onChange={(e) =>
        setEditForm((prev) => ({
          ...prev,
          solarFranchisePhone: e.target.value,
        }))
      }
      placeholder="Solar Franchise Phone"
      className="rounded-xl border p-3"
    />
  </div>

  <p className="mt-2 text-xs text-blue-700">
    Do not change Project Owner for franchise assignment. Project Owner remains internal team member.
  </p>
</div>

  <input placeholder="Project Type" value={editForm.projectType} onChange={(e) => setEditForm({ ...editForm, projectType: e.target.value })} className="rounded-xl border p-3" />
  <select
  value={editForm.subsidyCategory}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      subsidyCategory: e.target.value,
    })
  }
  className="rounded-xl border p-3"
>
  <option value="">
    Select Subsidy Category
  </option>

  <option value="SUBSIDY">
    Subsidy Project
  </option>

  <option value="NON_SUBSIDY">
    Non-Subsidy Project
  </option>
</select>

{editForm.subsidyCategory === 'SUBSIDY' && (
  <select
    value={editForm.subsidyType}
    onChange={(e) =>
      setEditForm({
        ...editForm,
        subsidyType: e.target.value,
      })
    }
    className="rounded-xl border p-3"
  >
    <option value="">
      Select Subsidy Type
    </option>

    <option value="NATIONAL">
      National
    </option>

    <option value="NATIONAL_STATE">
      National + State
    </option>
  </select>
)}

  <input placeholder="Project Size" value={editForm.projectSize} onChange={(e) => setEditForm({ ...editForm, projectSize: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="Electricity K Number" value={editForm.electricityKNumber} onChange={(e) => setEditForm({ ...editForm, electricityKNumber: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="Customer Gmail" value={editForm.customerGmail} onChange={(e) => setEditForm({ ...editForm, customerGmail: e.target.value })} className="rounded-xl border p-3" />
  <div className="relative md:col-span-2">
  <input
    placeholder="Search Customer Master by Code / Name / Mobile / K Number"
    value={customerSearch}
    onChange={(e) => searchCustomers(e.target.value)}
    className="w-full rounded-xl border p-3"
  />

  {editForm.customerCode && (
    <p className="mt-1 text-xs font-semibold text-green-700">
      Linked Customer: {editForm.customerCode} - {editForm.customerName}
    </p>
  )}

  {customerResults.length > 0 && (
    <div className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border bg-white shadow">
      {customerResults.map((customer) => (
        <button
          key={customer.id}
          type="button"
          onClick={() => selectCustomer(customer)}
          className="block w-full border-b p-3 text-left text-sm hover:bg-blue-50"
        >
          <p className="font-semibold text-gray-800">
            {customer.customerCode} - {customer.customerName}
          </p>
          <p className="text-xs text-gray-500">
            Mobile: {customer.mobile || '-'} | K No:{' '}
            {customer.electricityKNumber || '-'}
          </p>
          <p className="text-xs text-gray-500">
            {customer.city || '-'} / {customer.zone || '-'}
          </p>
        </button>
      ))}
    </div>
  )}
</div>
  <input placeholder="Aadhaar Linked Mobile" value={editForm.aadhaarLinkedMobile} onChange={(e) => setEditForm({ ...editForm, aadhaarLinkedMobile: e.target.value })} className="rounded-xl border p-3 md:col-span-2" />

  <h3 className="col-span-full mt-4 text-lg font-bold text-gray-800">
    Technical Details
  </h3>

  <div className="space-y-1">
  <label className="text-sm font-medium text-gray-700">
    Panel
  </label>

  <select
    value={selectedEditPanelOptionId}
    onChange={(e) =>
      handleEditPanelSelection(e.target.value)
    }
    className="w-full rounded-xl border p-3"
  >
    <option value="">
      Select Panel
    </option>

    {selectedEditPanelOptionId === '__legacy__' &&
      editForm.panelBrand && (
        <option value="__legacy__">
          Current: {editForm.panelBrand}
        </option>
      )}

    {editMaterialOptions.panels.map((option) => (
      <option
        key={option.id}
        value={String(option.id)}
      >
        {option.label}
      </option>
    ))}
  </select>

  {selectedEditPanelOptionId === '__legacy__' && (
    <p className="text-xs text-amber-700">
      Current project value is preserved. Select a
      Calculator Settings panel to replace it.
    </p>
  )}
</div>

<input
  placeholder="DCR Panel Count"
  value={editForm.dcrPanelCount}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      dcrPanelCount: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<input
  placeholder="Non DCR Panel Count"
  value={editForm.nonDcrPanelCount}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      nonDcrPanelCount: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<div className="space-y-1">
  <label className="text-sm font-medium text-gray-700">
    Inverter
  </label>

  <select
    value={selectedEditInverterOptionId}
    onChange={(e) =>
      handleEditInverterSelection(e.target.value)
    }
    className="w-full rounded-xl border p-3"
  >
    <option value="">
      Select Inverter
    </option>

    {selectedEditInverterOptionId === '__legacy__' &&
      (editForm.converterBrand ||
        editForm.converterCapacity ||
        editForm.converterPhase) && (
        <option value="__legacy__">
          Current:{' '}
          {[
            editForm.converterBrand,
            editForm.converterCapacity
              ? `${editForm.converterCapacity} kW`
              : '',
            editForm.converterPhase,
          ]
            .filter(Boolean)
            .join(' — ')}
        </option>
      )}

    {editMaterialOptions.inverters.map(
      (option) => (
        <option
          key={option.id}
          value={String(option.id)}
        >
          {option.label}
        </option>
      ),
    )}
  </select>

  {selectedEditInverterOptionId ===
    '__legacy__' && (
    <p className="text-xs text-amber-700">
      Current project value is preserved. Select a
      Calculator Settings inverter to replace it.
    </p>
  )}
</div>

<input
  placeholder="Structure Type"
  value={editForm.structureType}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      structureType: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<input
  placeholder="Structure Capacity KW"
  value={editForm.structureCapacityKw}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      structureCapacityKw: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<input
  placeholder="Building Height"
  value={editForm.buildingHeight}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      buildingHeight: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

  <h3 className="col-span-full mt-4 text-lg font-bold text-gray-800">
    Finance Details
  </h3>

  <input type="number" placeholder="Project Cost After Discount" value={editForm.finalCost} onChange={(e) => setEditForm({ ...editForm, finalCost: e.target.value })} className="rounded-xl border p-3" />
  <input type="number" placeholder="Project Cost" value={editForm.projectCost} onChange={(e) => setEditForm({ ...editForm, projectCost: e.target.value })} className="rounded-xl border p-3" />
  <input type="number" placeholder="Subsidy" value={editForm.subsidy} onChange={(e) => setEditForm({ ...editForm, subsidy: e.target.value })} className="rounded-xl border p-3" />
  <input type="number" placeholder="Net Amount" value={editForm.netAmount} onChange={(e) => setEditForm({ ...editForm, netAmount: e.target.value })} className="rounded-xl border p-3" />
  <input
  type="number"
  placeholder="Margin Money"
  value={editForm.marginMoney}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      marginMoney: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

{hasRole([
  'OWNER',
  'PROJECT_MANAGER',
]) && (
  <input
    type="number"
    placeholder="Applicable Project Margin"
    value={editForm.applicableMargin}
    onChange={(e) =>
      setEditForm({
        ...editForm,
        applicableMargin:
          e.target.value,
      })
    }
    className="rounded-xl border p-3"
  />
)}

<input
  type="number"
  placeholder="Loan Amount"
  value={editForm.loanAmount}
  onChange={(e) =>
    setEditForm({
      ...editForm,
      loanAmount: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>
  <input type="number" placeholder="Expected Lagat" value={editForm.expectedLagat} onChange={(e) => setEditForm({ ...editForm, expectedLagat: e.target.value })} className="rounded-xl border p-3" />
  <input type="number" placeholder="Expected Profit" value={editForm.expectedProfit} onChange={(e) => setEditForm({ ...editForm, expectedProfit: e.target.value })} className="rounded-xl border p-3" />

  <h3 className="col-span-full mt-4 text-lg font-bold text-gray-800">
    DISCOM / Status
  </h3>

  <input placeholder="DISCOM Name" value={editForm.discomName} onChange={(e) => setEditForm({ ...editForm, discomName: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="DISCOM Expenditure Type" value={editForm.discomExpenditureType} onChange={(e) => setEditForm({ ...editForm, discomExpenditureType: e.target.value })} className="rounded-xl border p-3" />
  <input type="number" placeholder="DISCOM Expenditure Amount" value={editForm.discomExpenditureAmount} onChange={(e) => setEditForm({ ...editForm, discomExpenditureAmount: e.target.value })} className="rounded-xl border p-3" />
  <input placeholder="Payment Status" value={editForm.paymentStatus} onChange={(e) => setEditForm({ ...editForm, paymentStatus: e.target.value })} className="rounded-xl border p-3" />
</div>

<div
  id="project-work-state"
  className="scroll-mt-24 rounded-2xl border bg-amber-50 p-4 md:col-span-2"
>
  <h3 className="font-bold text-amber-900">
    Project Work State
  </h3>

  <p className="mt-1 text-sm text-amber-700">
    Change this when project moves between in process and running.
  </p>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    <select
      value={editForm.projectWorkState}
      onChange={(e) =>
        setEditForm({
          ...editForm,
          projectWorkState: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    >
      <option value="IN_PROCESS">In Process</option>
      <option value="RUNNING">Running</option>
    </select>

    <input
      placeholder="Reason / remark"
      value={editForm.projectWorkStateReason}
      onChange={(e) =>
        setEditForm({
          ...editForm,
          projectWorkStateReason: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />
  </div>
</div>

      <div
  id="project-remarks"
  className="scroll-mt-24"
>
  <textarea
    placeholder="Remarks"
    value={editForm.remarks}
    onChange={(e) =>
      setEditForm({
        ...editForm,
        remarks: e.target.value,
      })
    }
    className="mt-4 w-full rounded-xl border p-3"
    rows={4}
  />
</div>

      <div className="mt-5 flex justify-end gap-3">
        <button
          onClick={() =>
            setShowEditModal(false)
          }
          className="rounded-xl bg-gray-200 px-5 py-3 font-semibold hover:bg-gray-300"
        >
          Cancel
        </button>

        <button
  onClick={saveEditProject}
  disabled={editLoading}
  className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
>
  {editLoading
    ? 'Saving...'
    : 'Save Project'}
</button>
      </div>
    </div>
  </div>
)}

    {activeTab === 'PROJECT_CREATION' && (
  <>
      <div className="rounded-2xl bg-white p-5 shadow">
        <h2 className="mb-4 text-lg font-bold text-gray-800">Customer Details</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Customer Name" value={project.customerName} />
          <Field label="Phone" value={project.customerPhone} />
          <Field
  label="Customer Master"
  value={
    (project as any).customerCode
      ? `${(project as any).customerCode} (#${(project as any).customerId})`
      : 'Not linked'
  }
/>
          <Field label="City" value={project.city} />
          <Field label="Zone" value={project.zone} />
          <Field label="Branch" value={project.branchName} />
          <Field
  label="Project Owner"
  value={project.projectOwnerName || 'Not Assigned'}
/>

<Field
  label="Owner Role"
  value={project.projectOwnerRole || '-'}
/>
          <Field
  label="Electricity K Number"
  value={project.electricityKNumber}
/>

<Field
  label="Gmail"
  value={project.customerGmail}
/>

<Field
  label="Customer Account"
  value={
    project.customerUserName
      ? `${project.customerUserName} (#${project.customerUserId})`
      : 'Not linked'
  }
/>

<Field
  label="Aadhaar Linked Mobile"
  value={project.aadhaarLinkedMobile}
/>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow">
        <h2 className="mb-4 text-lg font-bold text-gray-800">Technical Details</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Panel Brand" value={project.panelBrand} />
          <Field label="DCR Panel Count" value={project.dcrPanelCount} />
          <Field label="Non-DCR Panel Count" value={project.nonDcrPanelCount} />
          <Field label="Converter Brand" value={project.converterBrand} />
          <Field label="Converter Capacity" value={project.converterCapacity} />
          <Field label="Converter Phase" value={project.converterPhase} />
          <Field label="Structure Type" value={project.structureType} />
          <Field label="Structure Capacity KW" value={project.structureCapacityKw} />
          <Field label="Building Height" value={project.buildingHeight} />
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5 shadow">
        <h2 className="mb-4 text-lg font-bold text-gray-800">Finance & DISCOM</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <Field
  label="Project Type"
  value={project.projectType}
/>

<Field
  label="Margin Money"
  value={money(project.marginMoney)}
/>

<Field
  label="Applicable Project Margin"
  value={money(project.applicableMargin)}
/>

<Field
  label="Loan Amount"
  value={money(project.loanAmount)}
/>
          <Field label="Subsidy Type" value={project.subsidyType} />
          <Field label="Project Cost" value={money(project.projectCost)} />
          <Field
  label="Project Cost After Discount"
  value={money(project.finalCost)}
/>
          <Field label="DISCOM Name" value={project.discomName} />
          <Field label="DISCOM Expenditure Type" value={project.discomExpenditureType} />
          <Field label="DISCOM Expenditure Amount" value={money(project.discomExpenditureAmount)} />
          <Field label="Expected Laagat" value={money(project.expectedLagat)} />
          <Field label="Expected Profit" value={money(project.expectedProfit)} />
        </div>
      </div>

      <div
  id="project-approvals"
  className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
>
  <h2 className="mb-4 text-lg font-bold text-gray-800">
    Approval Status
  </h2>
        <div className="grid gap-3 md:grid-cols-3">

         <div className="rounded-xl bg-blue-50 p-4">
  <p className="text-sm text-gray-500">Project Manager Approval</p>
  <p className="mt-1 font-bold text-blue-700">
    {project.projectManagerApprovalStatus || 'PENDING'}
  </p>
  <p className="mt-2 text-sm text-gray-700">
    {project.projectManagerApprovalNote || 'No note'}
  </p>
</div>

          <div className="rounded-xl bg-yellow-50 p-4">
            <p className="text-sm text-gray-500">Marketing Head Approval</p>
            <p className="mt-1 font-bold text-yellow-700">
              {project.marketingHeadApprovalStatus || 'PENDING'}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {project.marketingHeadApprovalNote || 'No note'}
            </p>
          </div>

          <div className="rounded-xl bg-purple-50 p-4">
            <p className="text-sm text-gray-500">Owner Approval</p>
            <p className="mt-1 font-bold text-purple-700">
              {project.ownerApprovalStatus || 'PENDING'}
            </p>
            <p className="mt-2 text-sm text-gray-700">
              {project.ownerApprovalNote || 'No note'}
            </p>
          </div>
        </div>

       <div className="mt-5 grid gap-4 md:grid-cols-2">

        {hasRole([
  'OWNER',
  'MARKETING_HEAD',
  'PROJECT_MANAGER',
]) && (
  <div className="rounded-xl border p-4">
    <h3 className="font-bold text-gray-800">
      Project Manager Action
    </h3>

    <p className="mt-2 text-sm">
      Status:{' '}
      <span className="font-semibold">
        {project?.projectManagerApprovalStatus ||
          'PENDING'}
      </span>
    </p>

    <textarea
      placeholder="Approval note"
      value={projectManagerApprovalNote}
      onChange={(e) =>
        setProjectManagerApprovalNote(
          e.target.value,
        )
      }
      className="mt-3 w-full rounded-xl border p-3"
      rows={3}
    />

    <div className="mt-3 flex gap-3">
      <button
        onClick={() =>
          handleProjectManagerApproval(
            'APPROVED',
          )
        }
        disabled={
          projectManagerApprovalLoading
        }
        className="rounded-xl bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
      >
        Approve
      </button>

      <button
        onClick={() =>
          handleProjectManagerApproval(
            'REJECTED',
          )
        }
        disabled={
          projectManagerApprovalLoading
        }
        className="rounded-xl bg-red-600 px-4 py-2 text-white hover:bg-red-700 disabled:opacity-50"
      >
        Reject
      </button>
    </div>
  </div>
)}

        {canMarketingApprove && (
  <div className="rounded-xl border p-4">
    <h3 className="font-bold text-gray-800">
      Marketing Head Action
    </h3>

    <textarea
      placeholder="Approval / rejection note"
      value={marketingHeadNote}
      onChange={(e) =>
        setMarketingHeadNote(e.target.value)
      }
      className="mt-3 w-full rounded-xl border p-3"
      rows={3}
    />

    <div className="mt-3 flex gap-2">
      <button
        onClick={() =>
          submitApproval(
            'marketing-head',
            'APPROVED',
          )
        }
        disabled={approvalLoading}
        className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
      >
        Approve
      </button>

      <button
        onClick={() =>
          submitApproval(
            'marketing-head',
            'REJECTED',
          )
        }
        disabled={approvalLoading}
        className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
      >
        Reject
      </button>
    </div>
  </div>
  )}

{canOwnerApprove && (
  <div className="rounded-xl border p-4">
    <h3 className="font-bold text-gray-800">
      Owner Action
    </h3>

    <textarea
      placeholder="Approval / rejection note"
      value={ownerNote}
      onChange={(e) =>
        setOwnerNote(e.target.value)
      }
      className="mt-3 w-full rounded-xl border p-3"
      rows={3}
    />

    <div className="mt-3 flex gap-2">
      <button
        onClick={() =>
          submitApproval(
            'owner',
            'APPROVED',
          )
        }
        disabled={approvalLoading}
        className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
      >
        Approve
      </button>

      <button
        onClick={() =>
          submitApproval(
            'owner',
            'REJECTED',
          )
        }
        disabled={approvalLoading}
        className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
      >
        Reject
      </button>
    </div>
  </div>
  )}
</div>

      </div>
<div
  id="project-status"
  className="scroll-mt-24 contents"
>
{canCompleteProject &&
  project?.status !== 'COMPLETED' &&
  project?.status !== 'CANCELLED' &&
  project?.status !== 'REJECTED' && (
        <div
      id="project-status"
      className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
    >
      <h2 className="text-lg font-bold text-gray-800">
        Move Project Workflow Status
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Use this to manually move project between workflow stages so the project appears in the correct status filter.
      </p>

      <input
        placeholder="Optional movement note"
        value={moveStatusNote}
        onChange={(e) => setMoveStatusNote(e.target.value)}
        className="mt-4 w-full rounded-xl border p-3"
      />

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => moveProjectStatus('PROJECT_MANAGEMENT')}
          disabled={
            moveStatusLoading ||
            project?.status === 'PROJECT_MANAGEMENT'
          }
          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Move to Project Management
        </button>

        <button
          onClick={() => moveProjectStatus('SUBSIDY_PROCESS')}
          disabled={
            moveStatusLoading ||
            project?.status === 'SUBSIDY_PROCESS'
          }
          className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700 disabled:opacity-50"
        >
          Move to Subsidy Process
        </button>

        <button
          onClick={() => moveProjectStatus('ELECTRICITY_PROCESS')}
          disabled={
            moveStatusLoading ||
            project?.status === 'ELECTRICITY_PROCESS'
          }
          className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
        >
          Move to Electricity Process
        </button>
      </div>
    </div>
  )}


{canCompleteProject && (
      <div
        id="project-completion"
        className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
      >
  <h2 className="text-lg font-bold text-gray-800">
    Complete Project
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Use this for record correction when a project has already been completed.
  </p>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    <input
      type="date"
      value={completionDate}
      onChange={(e) => setCompletionDate(e.target.value)}
      className="rounded-xl border p-3"
    />

    <input
      placeholder="Completion note"
      value={completionNote}
      onChange={(e) => setCompletionNote(e.target.value)}
      className="rounded-xl border p-3"
    />
  </div>

  <button
    onClick={completeProject}
    disabled={completionLoading}
    className="mt-4 rounded-xl bg-green-600 px-5 py-3 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
  >
    {completionLoading
      ? 'Completing...'
      : 'Mark Project Completed'}
  </button>
</div>
)}

{canCompleteProject &&
  project?.status !== 'COMPLETED' &&
  project?.status !== 'CANCELLED' &&
  project?.status !== 'REJECTED' && (
    <div className="rounded-2xl bg-white p-5 shadow">
      <h2 className="text-lg font-bold text-gray-800">
        Cancel / Reject Project
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Use this when a project is cancelled after creation or rejected during workflow.
        This keeps the project record for analytics and history.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <select
          value={cancellationStatus}
          onChange={(e) =>
            setCancellationStatus(
              e.target.value as 'CANCELLED' | 'REJECTED',
            )
          }
          className="rounded-xl border p-3"
        >
          <option value="CANCELLED">Cancelled</option>
          <option value="REJECTED">Rejected</option>
        </select>

        <input
          placeholder="Cancellation / rejection reason"
          value={cancellationReason}
          onChange={(e) =>
            setCancellationReason(e.target.value)
          }
          className="rounded-xl border p-3"
        />
      </div>

      <button
        onClick={cancelProject}
        disabled={cancellationLoading}
        className="mt-4 rounded-xl bg-red-600 px-5 py-3 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
      >
        {cancellationLoading
          ? 'Updating...'
          : 'Mark Cancelled / Rejected'}
      </button>
    </div>
  )}
  </div>

      <div className="rounded-2xl bg-white p-5 shadow">
        <h2 className="mb-2 text-lg font-bold text-gray-800">Remarks</h2>
        <p className="text-sm text-gray-700">{project.remarks || 'No remarks'}</p>
      </div>
        </>
)}

{activeTab ===
  'STOCK_MATERIAL_LEDGER' && (
  <div className="space-y-5">
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-800">
            Stock / Material Ledger
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Materials recorded in Stock
            Movement History against this
            project.
          </p>
        </div>

        <button
          type="button"
          onClick={
            fetchProjectStockMovements
          }
          disabled={
            projectStockMovementsLoading
          }
          className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {projectStockMovementsLoading
            ? 'Refreshing...'
            : 'Refresh'}
        </button>
      </div>
    </div>

    {!projectStockMovementsLoading &&
      projectStockMovements.length >
        0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Total Movements
            </p>

            <p className="mt-2 text-2xl font-bold text-gray-900">
              {
                projectStockMovements.length
              }
            </p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
  Materials
</p>

<p className="mt-2 text-2xl font-bold text-gray-900">
  {
    new Set(
      projectStockMovements.map(
        (movement) =>
          movement.stockItemId ||
          movement.materialId ||
          movement.materialName,
      ),
    ).size
  }
</p>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
              Latest Movement
            </p>

            <p className="mt-2 text-sm font-bold text-gray-900">
              {projectStockMovements[0]
                ?.createdAt
                ? new Date(
                    projectStockMovements[0]
                      .createdAt!,
                  ).toLocaleString(
                    'en-IN',
                  )
                : '-'}
            </p>
          </div>
        </div>
      )}

    <div className="rounded-2xl bg-white p-5 shadow">
      {projectStockMovementsLoading ? (
        <div className="py-10 text-center text-sm text-gray-500">
          Loading material
          movements...
        </div>
      ) : projectStockMovements.length ===
        0 ? (
        <div className="py-10 text-center">
          <p className="font-semibold text-gray-700">
            No stock movements found
          </p>

          <p className="mt-1 text-sm text-gray-500">
            Materials issued from Stock
            Management against this
            project will automatically
            appear here.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop / tablet table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b bg-gray-50 text-xs uppercase text-gray-500">
                  <th className="px-4 py-3">
                    Material
                  </th>

                  <th className="px-4 py-3">
                    Qty
                  </th>

                  <th className="px-4 py-3">
                    Movement
                  </th>

                  <th className="px-4 py-3">
                    Branch
                  </th>

                  <th className="px-4 py-3">
                    Source
                  </th>

                  <th className="px-4 py-3">
                    By
                  </th>

                  <th className="px-4 py-3">
                    Date
                  </th>

                  <th className="px-4 py-3">
                    Remarks
                  </th>
                </tr>
              </thead>

              <tbody>
                {projectStockMovements.map(
                  (movement) => (
                    <tr
                      key={movement.id}
                      className="border-b last:border-b-0"
                    >
                      <td className="px-4 py-4 align-top">
                        <p className="font-semibold text-gray-900">
                          {movement.materialName ||
                            '-'}
                        </p>

                        {(movement.brand ||
                          movement.category) && (
                          <p className="mt-1 text-xs text-gray-500">
                            {[
                              movement.brand,
                              movement.category,
                            ]
                              .filter(
                                Boolean,
                              )
                              .join(
                                ' • ',
                              )}
                          </p>
                        )}
                      </td>

                      <td className="px-4 py-4 align-top font-semibold text-gray-900">
                        {Number(
                          movement.quantity ||
                            0,
                        ).toLocaleString(
                          'en-IN',
                        )}
                      </td>

                      <td className="px-4 py-4 align-top">
                        <span className="inline-flex rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                          {(
                            movement.movementType ||
                            '-'
                          ).replaceAll(
                            '_',
                            ' ',
                          )}
                        </span>
                      </td>

                      <td className="px-4 py-4 align-top text-gray-700">
                        {movement.branchName ||
                          '-'}
                      </td>

                      <td className="px-4 py-4 align-top text-gray-700">
                        {(
                          movement.sourceType ||
                          '-'
                        ).replaceAll(
                          '_',
                          ' ',
                        )}
                      </td>

                      <td className="px-4 py-4 align-top text-gray-700">
                        {movement.createdByName ||
                          '-'}
                      </td>

                      <td className="whitespace-nowrap px-4 py-4 align-top text-gray-700">
                        {movement.createdAt
                          ? new Date(
                              movement.createdAt,
                            ).toLocaleString(
                              'en-IN',
                            )
                          : '-'}
                      </td>

                      <td className="max-w-xs px-4 py-4 align-top text-gray-700">
                        {movement.remarks ||
                          '-'}
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          {/* Mobile / APK */}
          <div className="space-y-3 md:hidden">
            {projectStockMovements.map(
              (movement) => (
                <div
                  key={movement.id}
                  className="rounded-2xl border border-gray-200 p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-gray-900">
                        {movement.materialName ||
                          '-'}
                      </p>

                      {(movement.brand ||
                        movement.category) && (
                        <p className="mt-1 text-xs text-gray-500">
                          {[
                            movement.brand,
                            movement.category,
                          ]
                            .filter(
                              Boolean,
                            )
                            .join(
                              ' • ',
                            )}
                        </p>
                      )}
                    </div>

                    <span className="shrink-0 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                      {(
                        movement.movementType ||
                        '-'
                      ).replaceAll(
                        '_',
                        ' ',
                      )}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-xs text-gray-500">
                        Quantity
                      </p>

                      <p className="mt-1 font-semibold text-gray-900">
                        {Number(
                          movement.quantity ||
                            0,
                        ).toLocaleString(
                          'en-IN',
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Branch
                      </p>

                      <p className="mt-1 font-semibold text-gray-900">
                        {movement.branchName ||
                          '-'}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Source
                      </p>

                      <p className="mt-1 font-semibold text-gray-900">
                        {(
                          movement.sourceType ||
                          '-'
                        ).replaceAll(
                          '_',
                          ' ',
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Moved By
                      </p>

                      <p className="mt-1 font-semibold text-gray-900">
                        {movement.createdByName ||
                          '-'}
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 border-t pt-3">
                    <p className="text-xs text-gray-500">
                      Date & Time
                    </p>

                    <p className="mt-1 text-sm font-medium text-gray-800">
                      {movement.createdAt
                        ? new Date(
                            movement.createdAt,
                          ).toLocaleString(
                            'en-IN',
                          )
                        : '-'}
                    </p>
                  </div>

                  {movement.remarks && (
                    <div className="mt-3 rounded-xl bg-gray-50 p-3">
                      <p className="text-xs text-gray-500">
                        Remarks
                      </p>

                      <p className="mt-1 text-sm text-gray-700">
                        {movement.remarks}
                      </p>
                    </div>
                  )}
                </div>
              ),
            )}
          </div>
        </>
      )}
    </div>
  </div>
)}

{activeTab ===
  'LAGAT_PROFITABILITY' && (
  <div className="space-y-5">
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-gray-900">
            Project Laagat & Profitability
          </h2>

          <p className="mt-1 text-sm text-gray-500">
  Project costing from materials and
  approved project-linked expenses,
  including contractor payments.
  Contractor assignments are not
  counted as actual expenditure.
</p>
        </div>

        <button
          type="button"
          onClick={
            fetchProjectLagatSummary
          }
          disabled={
            projectLagatLoading
          }
          className="rounded-xl border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          {projectLagatLoading
            ? 'Refreshing...'
            : 'Refresh'}
        </button>
      </div>
    </div>

    {projectLagatLoading && (
      <div className="rounded-2xl bg-white p-8 text-center text-sm text-gray-500 shadow">
        Loading project costing...
      </div>
    )}

    {!projectLagatLoading &&
      projectLagatSummary && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-2xl bg-white p-5 shadow">
  <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
    Material Cost (Reference)
  </p>

  <p className="mt-2 text-sm font-semibold text-gray-600">
    Materials are counted in Laagat only
    through approved project expenses.
  </p>
</div>

            <div className="rounded-2xl bg-white p-5 shadow">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
  Contractor Assignment Cost (Reference Only)
</p>

              <p className="mt-2 text-sm font-semibold text-gray-600">
  Tracked separately in Contractor Assignments
</p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow">
             <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
  Approved Project Expenses
</p>

              <p className="mt-2 text-2xl font-bold text-gray-900">
                {money(
                  projectLagatSummary
                    .totals
                    .otherExpenditure,
                )}
              </p>
            </div>

            <div className="rounded-2xl bg-gray-900 p-5 text-white shadow">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-300">
                Total Laagat
              </p>

              <p className="mt-2 text-2xl font-bold">
                {money(
                  projectLagatSummary
                    .totals
                    .totalLagat,
                )}
              </p>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-2xl bg-white p-5 shadow">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Project Amount
              </p>

              <p className="mt-2 text-xl font-bold text-gray-900">
                {money(
                  projectLagatSummary
                    .project
                    .projectAmount,
                )}
              </p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Revenue Received
              </p>

              <p className="mt-2 text-xl font-bold text-gray-900">
                {money(
                  projectLagatSummary
                    .totals
                    .totalRevenueReceived,
                )}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {projectLagatSummary
                  .payment
                  .paymentPercentage
                  .toFixed(2)}
                % received
              </p>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow">
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                Net Profit
              </p>

              <p
                className={`mt-2 text-xl font-bold ${
                  projectLagatSummary
                    .totals
                    .netProfit >= 0
                    ? 'text-green-700'
                    : 'text-red-600'
                }`}
              >
                {money(
                  projectLagatSummary
                    .totals
                    .netProfit,
                )}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                Revenue received − Total
                Laagat
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-bold text-gray-900">
                  20% Payment Qualification
                </h3>

                <p className="mt-1 text-sm text-gray-500">
                  Existing CRM payment
                  qualification logic.
                </p>
              </div>

              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  projectLagatSummary
                    .payment
                    .twentyPercentReached
                    ? 'bg-green-100 text-green-700'
                    : 'bg-yellow-100 text-yellow-700'
                }`}
              >
                {projectLagatSummary
                  .payment
                  .twentyPercentReached
                  ? 'QUALIFIED'
                  : 'NOT YET QUALIFIED'}
              </span>
            </div>

            {projectLagatSummary
              .payment
              .twentyPercentReachedAt && (
              <p className="mt-3 text-sm text-gray-700">
                Qualified on:{' '}
                <span className="font-semibold">
                  {new Date(
                    projectLagatSummary
                      .payment
                      .twentyPercentReachedAt,
                  ).toLocaleString(
                    'en-IN',
                  )}
                </span>
              </p>
            )}
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <h3 className="text-lg font-bold text-gray-900">
              Add Other Expenditure
            </h3>

            <p className="mt-1 text-sm text-gray-500">
              This creates a project-linked
              expense in the existing account
              expense system. It contributes to
              Laagat only after approval.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-semibold text-gray-700">
                  Amount
                </label>

                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={
                    otherExpenditureForm.amount
                  }
                  onChange={(e) =>
                    setOtherExpenditureForm(
                      (prev) => ({
                        ...prev,
                        amount:
                          e.target.value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-3 py-2"
                  placeholder="Enter amount"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-gray-700">
                  Expense Date
                </label>

                <input
                  type="date"
                  value={
                    otherExpenditureForm
                      .expenseDate
                  }
                  onChange={(e) =>
                    setOtherExpenditureForm(
                      (prev) => ({
                        ...prev,
                        expenseDate:
                          e.target.value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-3 py-2"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-semibold text-gray-700">
                  Purpose
                </label>

                <input
                  type="text"
                  value={
                    otherExpenditureForm
                      .purpose
                  }
                  onChange={(e) =>
                    setOtherExpenditureForm(
                      (prev) => ({
                        ...prev,
                        purpose:
                          e.target.value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-3 py-2"
                  placeholder="e.g. Local transport / site adjustment"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-semibold text-gray-700">
                  Remarks
                </label>

                <textarea
                  rows={3}
                  value={
                    otherExpenditureForm
                      .remarks
                  }
                  onChange={(e) =>
                    setOtherExpenditureForm(
                      (prev) => ({
                        ...prev,
                        remarks:
                          e.target.value,
                      }),
                    )
                  }
                  className="w-full rounded-xl border border-gray-300 px-3 py-2"
                  placeholder="Optional details"
                />
              </div>
            </div>

            {otherExpenditureMessage && (
              <p className="mt-3 text-sm font-medium text-gray-700">
                {
                  otherExpenditureMessage
                }
              </p>
            )}

            <button
              type="button"
              onClick={
                createProjectOtherExpenditure
              }
              disabled={
                otherExpenditureSaving
              }
              className="mt-4 rounded-xl bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50"
            >
              {otherExpenditureSaving
                ? 'Submitting...'
                : 'Add Expenditure'}
            </button>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <div className="rounded-2xl bg-white p-5 shadow">
              <h3 className="font-bold text-gray-900">
                Material Cost Breakdown
              </h3>

              <div className="mt-4 space-y-3">
                {projectLagatSummary
                  .material.rows.length ===
                0 ? (
                  <p className="text-sm text-gray-500">
                    No project material
                    consumption found.
                  </p>
                ) : (
                  projectLagatSummary
                    .material.rows.map(
                      (row) => (
                        <div
                          key={row.id}
                          className="rounded-xl border border-gray-200 p-3"
                        >
                          <div className="flex justify-between gap-3">
                            <div>
                              <p className="font-semibold text-gray-900">
                                {row.materialName ||
                                  '-'}
                              </p>

                              <p className="mt-1 text-xs text-gray-500">
                                {Number(
                                  row.quantity ||
                                    0,
                                )}{' '}
                                ×{' '}
                                {money(
                                  row.rate,
                                )}
                              </p>
                            </div>

                            <p className="font-bold text-gray-900">
                              {money(
                                row.totalAmount,
                              )}
                            </p>
                          </div>
                        </div>
                      ),
                    )
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-white p-5 shadow">
              <h3 className="font-bold text-gray-900">
                Contractor / Labour Cost
              </h3>

              <div className="mt-4 space-y-3">
                {projectLagatSummary
                  .contractor.rows
                  .length === 0 ? (
                  <p className="text-sm text-gray-500">
                    No active contractor
                    assignments found.
                  </p>
                ) : (
                  projectLagatSummary
                    .contractor.rows.map(
                      (row) => (
                        <div
                          key={row.id}
                          className="rounded-xl border border-gray-200 p-3"
                        >
                          <div className="flex justify-between gap-3">
                            <div>
                              <p className="font-semibold text-gray-900">
                                {row.contractorName ||
                                  '-'}
                              </p>

                              <p className="mt-1 text-xs text-gray-500">
                                {String(
                                  row.workScope ||
                                    '',
                                ).replaceAll(
                                  '_',
                                  ' ',
                                )}
                              </p>
                            </div>

                            <p className="font-bold text-gray-900">
                              {money(
                                row.amount,
                              )}
                            </p>
                          </div>
                        </div>
                      ),
                    )
                )}
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <h3 className="font-bold text-gray-900">
              Approved Other Expenditure
            </h3>

            <div className="mt-4 space-y-3">
              {projectLagatSummary
                .otherExpenditure.rows
                .length === 0 ? (
                <p className="text-sm text-gray-500">
                  No approved project
                  expenditure yet.
                </p>
              ) : (
                projectLagatSummary
                  .otherExpenditure.rows
                  .map((row) => (
                    <div
                      key={row.id}
                      className="rounded-xl border border-gray-200 p-4"
                    >
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="font-semibold text-gray-900">
                            {row.purpose ||
                              'Other Expenditure'}
                          </p>

                          <p className="mt-1 text-xs text-gray-500">
                            {row.expenseDate
                              ? new Date(
                                  row.expenseDate,
                                ).toLocaleDateString(
                                  'en-IN',
                                )
                              : '-'}
                            {row.createdByName
                              ? ` • ${row.createdByName}`
                              : ''}
                          </p>

                          {row.remarks && (
                            <p className="mt-2 text-sm text-gray-600">
                              {
                                row.remarks
                              }
                            </p>
                          )}
                        </div>

                        <p className="font-bold text-gray-900">
                          {money(
                            row.amount,
                          )}
                        </p>
                      </div>
                    </div>
                  ))
              )}
            </div>
          </div>
        </>
      )}
  </div>
)}

{activeTab === 'PROJECT_MANAGEMENT' && (
  <div
    id="material-requirements"
    className="scroll-mt-24 space-y-5"
  >
    <div className="rounded-2xl bg-white p-6 shadow">
      <h2 className="text-2xl font-bold text-gray-800">
        Material Request
      </h2>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <input
          placeholder="Request Title"
          value={materialRequestTitle}
          onChange={(e) =>
            setMaterialRequestTitle(
              e.target.value,
            )
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Remarks"
          value={materialRequestRemarks}
          onChange={(e) =>
            setMaterialRequestRemarks(
              e.target.value,
            )
          }
          className="rounded-xl border p-3"
        />
      </div>

      <div className="mt-5 space-y-4">
        {materialRows.map(
          (row, index) => (
            <div
              key={index}
              className="rounded-2xl border p-4"
            >
              <div className="grid gap-3 md:grid-cols-3">
                <select
                  value={row.materialId}
                  onChange={(e) =>
                    updateMaterialRow(
                      index,
                      'materialId',
                      e.target.value,
                    )
                  }
                  className="rounded-xl border p-3"
                >
                  <option value="">
                    Select Material
                  </option>

                  {materials.map(
                    (item) => (
                      <option
                        key={item.id}
                        value={item.id}
                      >
                        {item.name}
                      </option>
                    ),
                  )}
                </select>

                <input
                  type="number"
                  placeholder="Quantity"
                  value={row.quantity}
                  onChange={(e) =>
                    updateMaterialRow(
                      index,
                      'quantity',
                      e.target.value,
                    )
                  }
                  className="rounded-xl border p-3"
                />

                <input
                  type="number"
                  placeholder="Rate"
                  value={row.rate}
                  onChange={(e) =>
                    updateMaterialRow(
                      index,
                      'rate',
                      e.target.value,
                    )
                  }
                  className="rounded-xl border p-3"
                />

                <input
                  type="number"
                  placeholder="GST %"
                  value={row.gstPercent}
                  onChange={(e) =>
                    updateMaterialRow(
                      index,
                      'gstPercent',
                      e.target.value,
                    )
                  }
                  className="rounded-xl border p-3"
                />

                <input
                  placeholder="Remarks"
                  value={row.remarks}
                  onChange={(e) =>
                    updateMaterialRow(
                      index,
                      'remarks',
                      e.target.value,
                    )
                  }
                  className="rounded-xl border p-3"
                />

                <div className="flex items-center justify-between rounded-xl bg-gray-100 px-4 py-3">
                  <span className="font-semibold text-gray-700">
                    ₹
                    {Number(
                      row.totalAmount || 0,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </span>

                  <button
                    onClick={() =>
                      removeMaterialRow(
                        index,
                      )
                    }
                    className="rounded-lg bg-red-600 px-3 py-1 text-sm font-semibold text-white hover:bg-red-700"
                  >
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ),
        )}
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          onClick={addMaterialRow}
          className="rounded-xl bg-gray-800 px-5 py-3 font-semibold text-white hover:bg-black"
        >
          + Add Material
        </button>

{canManageMaterial && (
        <button
          onClick={
            submitMaterialRequest
          }
          disabled={
            submittingMaterialRequest
          }
          className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {submittingMaterialRequest
            ? 'Submitting...'
            : 'Submit Request'}
        </button>
)}
      </div>
    </div>

    <div className="rounded-2xl bg-white p-6 shadow">
      <h2 className="text-2xl font-bold text-gray-800">
        Material Request History
      </h2>

      <div className="mt-5 space-y-4">
        {materialRequests.length ===
        0 ? (
          <p className="text-sm text-gray-500">
            No material requests found
          </p>
        ) : (
          materialRequests.map(
            (request) => (
              <div
                key={request.id}
                className="rounded-2xl border p-5"
              >
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-gray-800">
                      {request.title ||
                        'Material Request'}
                    </h3>

                    <p className="mt-1 text-sm text-gray-500">
                      {request.requestedByName ||
                        '-'}{' '}
                      |{' '}
                      {request.requestedByRole ||
                        '-'}
                    </p>

                    <p className="mt-1 text-sm text-gray-500">
                      {request.createdAt
                        ? new Date(
                            request.createdAt,
                          ).toLocaleString()
                        : '-'}
                    </p>

                    {request.remarks && (
                      <p className="mt-2 text-sm text-gray-700">
                        {
                          request.remarks
                        }
                      </p>
                    )}
                  </div>

                  <div className="text-right">
  <p className="text-sm font-semibold text-blue-700">
    {request.status}
  </p>

  {request.status === 'SUBMITTED' &&
  canApproveAndReserveStock && (
    <button
      type="button"
      onClick={() =>
        approveAndReserveMaterialRequest(request.id)
      }
      className="mt-2 rounded-xl bg-green-600 px-3 py-2 text-xs font-semibold text-white"
    >
      Approve & Reserve Stock
    </button>
  )}

                    <p className="mt-2 text-lg font-bold text-green-700">
                      ₹
                      {Number(
                        request.totalAmount ||
                          0,
                      ).toLocaleString(
                        'en-IN',
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="min-w-full border text-sm">
                    <thead className="bg-gray-100">
                      <tr>
                        <th className="border px-3 py-2 text-left">
                          Material
                        </th>

                        <th className="border px-3 py-2 text-left">
  Requested
</th>

<th className="border px-3 py-2 text-left">
  Reserved
</th>

<th className="border px-3 py-2 text-left">
  Issued
</th>

<th className="border px-3 py-2 text-left">
  Pending
</th>

                        <th className="border px-3 py-2 text-left">
                          Rate
                        </th>

                        <th className="border px-3 py-2 text-left">
                          GST
                        </th>

                        <th className="border px-3 py-2 text-left">
                          Total
                        </th>
                      </tr>
                    </thead>

                    <tbody>
                      {request.items?.map(
                        (
                          item,
                          itemIndex,
                        ) => (
                          <tr
                            key={
                              itemIndex
                            }
                          >
                            <td className="border px-3 py-2">
                              {
                                item.materialName
                              }
                            </td>

                            <td className="border px-3 py-2">
  {Number(item.quantity || 0)}
</td>

<td className="border px-3 py-2 font-semibold text-orange-700">
  {Number(item.reservedQuantity || 0)}
</td>

<td className="border px-3 py-2 font-semibold text-blue-700">
  {Number(item.issuedQuantity || 0)}
</td>

<td className="border px-3 py-2 font-semibold text-red-700">
  {Math.max(
    Number(item.quantity || 0) -
      Number(item.issuedQuantity || 0),
    0,
  )}
</td>

                            <td className="border px-3 py-2">
                              ₹
                              {Number(
                                item.rate ||
                                  0,
                              ).toLocaleString(
                                'en-IN',
                              )}
                            </td>

                            <td className="border px-3 py-2">
                              {
                                item.gstPercent
                              }
                              %
                            </td>

                            <td className="border px-3 py-2 font-semibold text-green-700">
                              ₹
                              {Number(
                                item.totalAmount ||
                                  0,
                              ).toLocaleString(
                                'en-IN',
                              )}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ),
          )
        )}
      </div>
    </div>
  </div>
)}

{activeTab === 'REWORK' &&
  currentUserRoles.some((role) =>
    ['OWNER', 'PROJECT_MANAGER', 'STOCK_MANAGER'].includes(role),
  ) && (
    <ProjectReworkTab projectId={projectId} />
  )}

{activeTab === 'PROJECT_EXECUTION' && (
  <div className="space-y-5">
    <div className="rounded-2xl bg-white p-5 shadow">
      <h2 className="text-xl font-bold text-gray-800">
        Project Execution
      </h2>

      <p className="mt-2 text-sm text-gray-500">
        Track site execution, inspections, deadlines, and project work progress.
      </p>

      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <select
          value={executionForm.activityType}
          onChange={(e) =>
            setExecutionForm({
              ...executionForm,
              activityType: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        >
          <option value="">Select Activity</option>
          <option value="STRUCTURE_WORK">Structure Work</option>
          <option value="STRUCTURE_INSPECTION">Structure Inspection</option>
          <option value="PILLAR_WORK">Pillar Work</option>
          <option value="PILLAR_INSPECTION">Pillar Inspection</option>
          <option value="PANEL_INSTALLED">Panel Installed</option>
          <option value="INVERTER_INSTALLED">Inverter Installed</option>
          <option value="WIRING">
  Wiring
</option>

<option value="EARTHING_PACKING">
  Earthing / Packing
</option>

<option value="SOLAR_METER_WORK">
  Solar Meter Work
</option>

<option value="NET_METER_WORK">
  Net Meter Work
</option>

<option value="GENERATION_STARTED">
  Generation Started
</option>
<option value="GENERATION_INSPECTION">Generation Inspection</option>
<option value="INVOICE_FILE_GIVEN">Invoice File Given</option>
<option value="SUBSIDY_REDEEMED">Subsidy Redeemed</option>
<option value="SUBSIDY_DISBURSED">Subsidy Disbursed</option>
        </select>

        <select
          value={executionForm.status}
          onChange={(e) =>
            setExecutionForm({
              ...executionForm,
              status: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        >
          <option value="PENDING">Pending</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="OVERDUE">Overdue</option>
          <option value="CANCELLED">Cancelled</option>
        </select>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">
            Scheduled Date
          </p>
          <input
            type="date"
            value={executionForm.scheduledDate}
            onChange={(e) =>
              setExecutionForm({
                ...executionForm,
                scheduledDate: e.target.value,
              })
            }
            className="w-full rounded-xl border p-3"
          />
        </div>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">
            Completed Date
          </p>
          <input
            type="date"
            value={executionForm.completedDate}
            onChange={(e) =>
              setExecutionForm({
                ...executionForm,
                completedDate: e.target.value,
              })
            }
            className="w-full rounded-xl border p-3"
          />
        </div>
      </div>

      <textarea
        placeholder="Execution remarks"
        value={executionForm.remarks}
        onChange={(e) =>
          setExecutionForm({
            ...executionForm,
            remarks: e.target.value,
          })
        }
        className="mt-3 w-full rounded-xl border p-3"
        rows={3}
      />

      <button
        onClick={createExecutionActivity}
        disabled={executionLoading}
        className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {executionLoading ? 'Saving...' : 'Add Execution Activity'}
      </button>
    </div>

    <div
  id="execution-activities"
  className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
>
  <h2 className="text-xl font-bold text-gray-800">
    Execution Timeline
  </h2>

      <div className="mt-5 space-y-3">
        {executionActivities.length === 0 ? (
          <p className="text-sm text-gray-500">
            No execution activities yet.
          </p>
        ) : (
          executionActivities.map((activity) => (
            <div
              key={activity.id}
              className={`rounded-xl border p-4 ${
  activity.status === 'OVERDUE'
    ? 'border-red-300 bg-red-50'
    : activity.status === 'COMPLETED'
      ? 'border-green-300 bg-green-50'
      : activity.status === 'IN_PROGRESS'
        ? 'border-yellow-300 bg-yellow-50'
        : 'bg-white'
}`}
            >
              <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="font-bold text-gray-800">
                    {activity.activityType}
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Status: {activity.status || '-'}
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Scheduled:{' '}
                    {activity.scheduledDate
                      ? new Date(activity.scheduledDate).toLocaleDateString('en-IN')
                      : '-'}{' '}
                    | Completed:{' '}
                    {activity.completedDate
                      ? new Date(activity.completedDate).toLocaleDateString('en-IN')
                      : '-'}
                  </p>

                  {activity.inspectionDeadline && (
                    <p className="mt-1 text-sm font-semibold text-red-700">
                      Inspection Deadline:{' '}
                      {new Date(activity.inspectionDeadline).toLocaleDateString('en-IN')}
                    </p>
                  )}

                  {activity.status === 'OVERDUE' &&
  activity.inspectionDeadline && (
    <p className="mt-1 text-sm font-semibold text-red-700">
      Overdue by{' '}
      {Math.max(
        1,
        Math.floor(
          (Date.now() -
            new Date(
              activity.inspectionDeadline,
            ).getTime()) /
            (1000 * 60 * 60 * 24),
        ),
      )}{' '}
      day(s)
    </p>
  )}

                  {activity.remarks && (
                    <p className="mt-2 text-sm text-gray-700">
                      {activity.remarks}
                    </p>
                  )}

                  <div className="mt-4 rounded-xl bg-gray-50 p-3">
  <p className="text-sm font-semibold text-gray-700">
    GPS / Site Proof Photos
  </p>

  <input
    type="file"
    multiple
    accept="image/*"
    onChange={(e) =>
      setProofFiles((prev) => ({
        ...prev,
        [activity.id]: Array.from(e.target.files || []),
      }))
    }
    className="mt-3 w-full rounded-xl border bg-white p-3"
  />

  <button
    onClick={() => uploadExecutionProofs(activity)}
    disabled={proofUploadingId === activity.id}
    className="mt-3 rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
  >
    {proofUploadingId === activity.id
      ? 'Uploading...'
      : 'Upload Proof Photos'}
  </button>

  <div className="mt-4 grid gap-3 md:grid-cols-3">
    {(executionProofs[activity.id] || []).map((proof) => (
      <a
        key={proof.id}
        href={proof.fileUrl}
        target="_blank"
        rel="noreferrer"
        className="block overflow-hidden rounded-xl border bg-white"
      >
        <img
          src={proof.fileUrl}
          alt="Execution proof"
          className="h-40 w-full object-cover"
        />

        <p className="p-2 text-xs text-gray-500">
          {proof.uploadedByName || 'Uploaded'} |{' '}
          {proof.createdAt
            ? new Date(proof.createdAt).toLocaleString()
            : '-'}
        </p>
      </a>
    ))}
  </div>
</div>

<div className="mt-4 flex flex-wrap gap-2">
  <button
    onClick={() =>
      updateExecutionActivityStatus(
        activity,
        'IN_PROGRESS',
      )
    }
    disabled={updatingExecutionId === activity.id}
    className="rounded-xl bg-yellow-500 px-4 py-2 text-sm font-semibold text-white hover:bg-yellow-600 disabled:opacity-50"
  >
    In Progress
  </button>

  <button
    onClick={() =>
      updateExecutionActivityStatus(
        activity,
        'COMPLETED',
      )
    }
    disabled={updatingExecutionId === activity.id}
    className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
  >
    Complete
  </button>

  <button
    onClick={() =>
      updateExecutionActivityStatus(
        activity,
        'CANCELLED',
      )
    }
    disabled={updatingExecutionId === activity.id}
    className="rounded-xl bg-gray-700 px-4 py-2 text-sm font-semibold text-white hover:bg-black disabled:opacity-50"
  >
    Cancel
  </button>
</div>

                </div>

                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
  activity.status === 'OVERDUE'
    ? 'bg-red-100 text-red-700'
    : activity.status === 'COMPLETED'
      ? 'bg-green-100 text-green-700'
      : activity.status === 'IN_PROGRESS'
        ? 'bg-yellow-100 text-yellow-700'
        : 'bg-blue-100 text-blue-700'
}`}>
                  {activity.status || 'PENDING'}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
)}

{activeTab === 'PROJECT_HISTORY' && (
  <div className="rounded-2xl bg-white p-5 shadow">
    <h2 className="text-xl font-bold text-gray-800">
      Project Edit History
    </h2>

    <div className="mt-5 space-y-3">
      {projectEditHistory.length === 0 ? (
        <p className="text-sm text-gray-500">
          No project history found.
        </p>
      ) : (
        projectEditHistory.map((item) => (
          <div
            key={item.id}
            className="rounded-xl border p-4"
          >
            <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
              <div>
                <p className="font-semibold text-gray-800">
                  {item.fieldName}
                </p>

                <p className="mt-1 text-sm text-red-600">
                  Old: {item.oldValue || '-'}
                </p>

                <p className="mt-1 text-sm text-green-700">
                  New: {item.newValue || '-'}
                </p>

                <p className="mt-2 text-xs text-gray-500">
                  {item.changedByName || '-'} |{' '}
                  {item.changedByRole || '-'}
                </p>
              </div>

              <p className="text-xs text-gray-500">
                {item.createdAt
                  ? new Date(
                      item.createdAt,
                    ).toLocaleString()
                  : '-'}
              </p>
            </div>
          </div>
        ))
      )}
    </div>
  </div>
)}

{activeTab === 'LOAN_DEPARTMENT' && (
  <div className="rounded-2xl bg-white p-5 shadow">

    {isLoanProcessCompleted && (
  <div className="rounded-2xl border border-green-200 bg-green-50 p-5">
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h3 className="text-lg font-bold text-green-800">
          Loan Process Completed
        </h3>

        <p className="mt-1 text-sm text-green-700">
          The loan has been marked as disbursed for this project.
        </p>
      </div>

      <span className="w-fit rounded-full bg-green-600 px-4 py-2 text-sm font-semibold text-white">
        LOAN DISBURSED
      </span>
    </div>

    {loanDetail?.firstEmiDisbursementDate && (
      <p className="mt-3 text-sm text-green-800">
        First EMI disbursement date:{' '}
        <span className="font-semibold">
          {new Date(
            loanDetail.firstEmiDisbursementDate,
          ).toLocaleDateString('en-IN')}
        </span>
      </p>
    )}
  </div>
)}
    <h2 className="text-xl font-bold text-gray-800">
      Loan Department
    </h2>

    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <select
        value={loanForm.loanType}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            loanType: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        <option value="">Select Loan Type</option>

        <option value="SUBSIDY_LOAN">
          Subsidy Loan
        </option>

        <option value="PRIVATE_LOAN">
          Private Loan
        </option>
      </select>

      <input
        type="text"
        placeholder="Bank Name"
        value={loanForm.bankName}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            bankName: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="text"
        placeholder="Application Number"
        value={loanForm.applicationNumber}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            applicationNumber: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <div className="rounded-xl border bg-gray-50 p-4">
  <label className="flex items-center gap-3 text-sm font-semibold text-gray-700">
    <input
      type="checkbox"
      checked={loanForm.requiresCoApplicant}
      onChange={(e) =>
        setLoanForm({
          ...loanForm,
          requiresCoApplicant: e.target.checked,
        })
      }
      className="h-5 w-5"
    />
    Requires Co-Applicant
  </label>

  <p className="mt-1 text-xs text-gray-500">
    Enable this if customer age is above 60 or bank requires a co-applicant.
  </p>
</div>

{loanForm.requiresCoApplicant && (
  <textarea
    placeholder="Reason for co-applicant requirement"
    value={loanForm.coApplicantReason}
    onChange={(e) =>
      setLoanForm({
        ...loanForm,
        coApplicantReason: e.target.value,
      })
    }
    className="rounded-xl border p-3 md:col-span-2"
    rows={3}
  />
)}

      <input
        type="number"
        placeholder="Margin Money"
        value={loanForm.marginMoney}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            marginMoney: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="Sanction Amount"
        value={loanForm.sanctionAmount}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            sanctionAmount: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="First EMI Disbursement Amount"
        value={
          loanForm.firstEmiDisbursementAmount
        }
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            firstEmiDisbursementAmount:
              e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="date"
        value={
          loanForm.firstEmiDisbursementDate
        }
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            firstEmiDisbursementDate:
              e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <select
        value={loanForm.status}
        onChange={(e) =>
          setLoanForm({
            ...loanForm,
            status: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        {loanForm.status === 'REGISTRATION_COMPLETED' && (
  <option value="REGISTRATION_COMPLETED" disabled>
    Registration Completed (Historical — Now in Subsidy)
  </option>
)}
        <option value="DOCUMENT_PENDING">
          Document Pending
        </option>

        <option value="DOCUMENT_COMPLETED">
          Document Completed
        </option>

        <option value="IN_PRINCIPAL_GENERATED">
          In Principal Generated
        </option>

        <option value="QUOTATION_SUBMITTED">
          Quotation Submitted
        </option>

        <option value="BANK_VISITED">
          Bank Visited
        </option>

        <option value="LOAN_DISBURSED">
          Loan Disbursed
        </option>

        <option value="FILE_REJECTED">
          File Rejected
        </option>

        <option value="LOAN_REAPPLY">
          Loan Reapply
        </option>
      </select>
    </div>

    <textarea
      placeholder="Loan Remarks"
      value={loanForm.remarks}
      onChange={(e) =>
        setLoanForm({
          ...loanForm,
          remarks: e.target.value,
        })
      }
      className="mt-4 w-full rounded-xl border p-3"
      rows={4}
    />

{canManageLoan && (
    <button
      onClick={saveLoanDetail}
      disabled={loanLoading}
      className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      {loanLoading
        ? 'Saving...'
        : 'Save Loan Detail'}
    </button>
)}

{loanForm.requiresCoApplicant && loanCoApplicants.length === 0 && (
  <div className="mt-5 rounded-2xl border border-red-200 bg-red-50 p-4">
    <p className="font-bold text-red-700">
      Co-applicant required
    </p>

    <p className="mt-1 text-sm text-red-600">
      Loan detail says co-applicant is required, but no co-applicant has been added yet.
    </p>

    {loanForm.coApplicantReason && (
      <p className="mt-2 text-sm text-red-700">
        Reason: {loanForm.coApplicantReason}
      </p>
    )}
  </div>
)}

<div className="mt-6 rounded-2xl bg-white p-5 shadow">
  <h2 className="text-xl font-bold text-gray-800">
    Loan Co-Applicant Details
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Add co-applicant details required for senior citizen / bank loan processing.
  </p>

  {canManageLoan && (
    <>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        <input
          placeholder="Full Name"
          value={loanCoApplicantForm.fullName}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              fullName: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Relation With Customer"
          value={loanCoApplicantForm.relationWithCustomer}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              relationWithCustomer: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Mobile Number"
          value={loanCoApplicantForm.mobileNumber}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              mobileNumber: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Aadhaar Number"
          value={loanCoApplicantForm.aadhaarNumber}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              aadhaarNumber: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="PAN Number"
          value={loanCoApplicantForm.panNumber}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              panNumber: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Bank Name"
          value={loanCoApplicantForm.bankName}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              bankName: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="Account Number"
          value={loanCoApplicantForm.accountNumber}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              accountNumber: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          placeholder="IFSC Code"
          value={loanCoApplicantForm.ifscCode}
          onChange={(e) =>
            setLoanCoApplicantForm({
              ...loanCoApplicantForm,
              ifscCode: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />
      </div>

      <textarea
        placeholder="Remarks"
        value={loanCoApplicantForm.remarks}
        onChange={(e) =>
          setLoanCoApplicantForm({
            ...loanCoApplicantForm,
            remarks: e.target.value,
          })
        }
        className="mt-4 w-full rounded-xl border p-3"
        rows={3}
      />

      <button
        onClick={saveLoanCoApplicant}
        disabled={loanCoApplicantLoading}
        className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {loanCoApplicantLoading
          ? 'Saving...'
          : 'Add Co-Applicant'}
      </button>
    </>
  )}

  <div className="mt-6 space-y-4">
    {loanCoApplicants.length === 0 ? (
      <p className="text-sm text-gray-500">
        No co-applicant added yet.
      </p>
    ) : (
      loanCoApplicants.map((item) => (
        <div
          key={item.id}
          className="rounded-xl border bg-gray-50 p-4"
        >
          <div className="grid gap-3 md:grid-cols-2">
            {editingLoanCoApplicantId === item.id ? (
  <div className="rounded-xl border bg-white p-4">
    <h4 className="font-bold text-gray-800">
      Edit Co-Applicant
    </h4>

    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <input
        placeholder="Full Name"
        value={loanCoApplicantEditForm.fullName}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            fullName: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Relation With Customer"
        value={loanCoApplicantEditForm.relationWithCustomer}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            relationWithCustomer: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Mobile Number"
        value={loanCoApplicantEditForm.mobileNumber}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            mobileNumber: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Aadhaar Number"
        value={loanCoApplicantEditForm.aadhaarNumber}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            aadhaarNumber: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="PAN Number"
        value={loanCoApplicantEditForm.panNumber}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            panNumber: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Bank Name"
        value={loanCoApplicantEditForm.bankName}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            bankName: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Account Number"
        value={loanCoApplicantEditForm.accountNumber}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            accountNumber: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="IFSC Code"
        value={loanCoApplicantEditForm.ifscCode}
        onChange={(e) =>
          setLoanCoApplicantEditForm({
            ...loanCoApplicantEditForm,
            ifscCode: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />
    </div>

    <textarea
      placeholder="Remarks"
      value={loanCoApplicantEditForm.remarks}
      onChange={(e) =>
        setLoanCoApplicantEditForm({
          ...loanCoApplicantEditForm,
          remarks: e.target.value,
        })
      }
      className="mt-4 w-full rounded-xl border p-3"
      rows={3}
    />

    <div className="mt-4 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={updateLoanCoApplicant}
        disabled={loanCoApplicantEditLoading}
        className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {loanCoApplicantEditLoading
          ? 'Updating...'
          : 'Update Co-Applicant'}
      </button>

      <button
        type="button"
        onClick={cancelEditLoanCoApplicant}
        className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-300"
      >
        Cancel
      </button>
    </div>
  </div>
) : (
  <>
    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
      <div>
        <h3 className="text-lg font-bold text-gray-800">
          {item.fullName || 'Unnamed Co-Applicant'}
        </h3>

        <p className="text-sm text-gray-500">
          {item.relationWithCustomer || 'Relation not added'} ·{' '}
          {item.mobileNumber || 'No mobile'}
        </p>
      </div>

      {canManageLoan && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => startEditLoanCoApplicant(item)}
            className="rounded-lg bg-yellow-500 px-3 py-2 text-sm font-semibold text-white hover:bg-yellow-600"
          >
            Edit
          </button>

          <button
            type="button"
            onClick={() => deleteLoanCoApplicant(item.id)}
            disabled={deletingLoanCoApplicantId === item.id}
            className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {deletingLoanCoApplicantId === item.id
              ? 'Removing...'
              : 'Remove'}
          </button>
        </div>
      )}
    </div>

    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <Field
        label="Full Name"
        value={item.fullName}
      />

      <Field
        label="Relation"
        value={item.relationWithCustomer}
      />

      <Field
        label="Mobile Number"
        value={item.mobileNumber}
      />

      <Field
        label="Aadhaar Number"
        value={item.aadhaarNumber}
      />

      <Field
        label="PAN Number"
        value={item.panNumber}
      />

      <Field
        label="Bank Name"
        value={item.bankName}
      />

      <Field
        label="Account Number"
        value={item.accountNumber}
      />

      <Field
        label="IFSC Code"
        value={item.ifscCode}
      />
    </div>
  </>
)}
          </div>

          {canManageLoan && (
  <div className="mt-4 rounded-xl border bg-white p-4">
    <h4 className="font-semibold text-gray-800">
      Upload Co-Applicant Documents
    </h4>

    <div className="mt-4 grid gap-4 md:grid-cols-2">
      {[
        {
          field: 'aadhaarFrontUrl',
          label: 'Aadhaar Front',
          url: item.aadhaarFrontUrl,
        },
        {
          field: 'aadhaarBackUrl',
          label: 'Aadhaar Back',
          url: item.aadhaarBackUrl,
        },
        {
          field: 'panCardUrl',
          label: 'PAN Card',
          url: item.panCardUrl,
        },
        {
          field: 'bankProofUrl',
          label: 'Bank Proof',
          url: item.bankProofUrl,
        },
      ].map((doc) => {
        const key = `${item.id}-${doc.field}`;

        return (
          <div
            key={doc.field}
            className="rounded-xl bg-gray-50 p-3"
          >
            <p className="text-sm font-semibold text-gray-700">
              {doc.label}
            </p>

            {doc.url ? (
              <a
                href={doc.url}
                target="_blank"
                rel="noreferrer"
                className="mt-2 inline-block text-sm font-semibold text-blue-600"
              >
                View Uploaded File
              </a>
            ) : (
              <p className="mt-2 text-xs text-gray-500">
                Not uploaded yet
              </p>
            )}

            <input
              type="file"
              accept="image/*,application/pdf"
              onChange={(e) =>
                setLoanCoApplicantUploadFiles((prev) => ({
                  ...prev,
                  [key]: e.target.files?.[0] || null,
                }))
              }
              className="mt-3 w-full rounded-lg border p-2 text-sm"
            />

            <button
              type="button"
              onClick={() =>
                uploadLoanCoApplicantDocument(
                  item.id,
                  doc.field as
                    | 'aadhaarFrontUrl'
                    | 'aadhaarBackUrl'
                    | 'panCardUrl'
                    | 'bankProofUrl',
                  doc.label,
                )
              }
              disabled={loanCoApplicantUploadingKey === key}
              className="mt-3 rounded-lg bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
            >
              {loanCoApplicantUploadingKey === key
                ? 'Uploading...'
                : `Upload ${doc.label}`}
            </button>
          </div>
        );
      })}
    </div>
  </div>
)}

          {item.remarks && (
            <div className="mt-4 rounded-xl bg-white p-3">
              <p className="text-xs text-gray-500">
                Remarks
              </p>

              <p className="mt-1 text-sm text-gray-700">
                {item.remarks}
              </p>
            </div>
          )}

          <p className="mt-3 text-xs text-gray-500">
            Added By: {item.createdByName || '-'}
          </p>
        </div>
      ))
    )}
  </div>
</div>

    <div
  id="comments"
  className="scroll-mt-24 mt-8 rounded-2xl border p-4"
>
  <h3 className="text-lg font-bold text-gray-800">
    Loan Comments / Follow-up History
  </h3>

  <textarea
    placeholder="Write loan follow-up comment..."
    value={loanCommentText}
    onChange={(e) =>
      setLoanCommentText(e.target.value)
    }
    className="mt-4 w-full rounded-xl border p-3"
    rows={3}
  />

{canManageLoan && (
  <button
    onClick={submitLoanComment}
    disabled={loanCommentLoading}
    className="mt-3 rounded-xl bg-gray-800 px-5 py-3 font-semibold text-white hover:bg-black disabled:opacity-50"
  >
    {loanCommentLoading
      ? 'Saving Comment...'
      : 'Add Comment'}
  </button>
)}

  <div className="mt-5 space-y-3">
    {loanComments.length === 0 ? (
      <p className="text-sm text-gray-500">
        No loan comments yet.
      </p>
    ) : (
      loanComments.map((comment) => (
        <div
          key={comment.id}
          className="rounded-xl bg-gray-50 p-4"
        >
          <p className="text-sm text-gray-800">
            {comment.comment || '-'}
          </p>

          <p className="mt-2 text-xs text-gray-500">
            {comment.createdByName || 'Unknown'} |{' '}
            {comment.createdByRole || '-'} |{' '}
            {comment.createdAt
              ? new Date(comment.createdAt).toLocaleString()
              : '-'}
          </p>
        </div>
      ))
    )}
  </div>
</div>

  </div>
)}

{activeTab === 'SUBSIDY_DEPARTMENT' && (
  <div
    id="subsidy-detail"
    className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
  >
    <h2 className="text-xl font-bold text-gray-800">
      Subsidy Department
    </h2>

    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <select
        value={subsidyForm.status}
        onChange={(e) =>
          setSubsidyForm({
            ...subsidyForm,
            status: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        <option value="DOCUMENT_PENDING">Document Pending</option>
        <option value="PLANT_IMAGES_RECEIVED">Plant Images Received</option>
        <option value="DCR_CERTIFICATE_READY">DCR Certificate Ready</option>
        <option value="SUBMISSION_DONE">Submission Done</option>
        <option value="SUBSIDY_REQUESTED">Subsidy Requested</option>
        <option value="SUBSIDY_REDEEMED">Subsidy Redeemed</option>
        <option value="SUBSIDY_DISBURSED">Subsidy Disbursed</option>
        <option value="REJECTED">Rejected</option>
      </select>

      <input
        type="number"
        placeholder="Subsidy Amount"
        value={subsidyForm.subsidyAmount}
        onChange={(e) =>
          setSubsidyForm({
            ...subsidyForm,
            subsidyAmount: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <div>
  <p className="mb-1 text-sm font-semibold text-gray-700">
    Portal Submission Date
  </p>

  <input
    type="date"
    value={subsidyForm.portalSubmissionDate}
    onChange={(e) =>
      setSubsidyForm({
        ...subsidyForm,
        portalSubmissionDate: e.target.value,
      })
    }
    className="w-full rounded-xl border p-3"
  />
</div>

      <div>
  <p className="mb-1 text-sm font-semibold text-gray-700">
    Subsidy Requested Date
  </p>

  <input
    type="date"
    value={subsidyForm.subsidyRequestedDate}
    onChange={(e) =>
      setSubsidyForm({
        ...subsidyForm,
        subsidyRequestedDate: e.target.value,
      })
    }
    className="w-full rounded-xl border p-3"
  />
</div>

      <div>
  <p className="mb-1 text-sm font-semibold text-gray-700">
    Subsidy Disbursed Date
  </p>

  <input
    type="date"
    value={subsidyForm.subsidyDisbursedDate}
    onChange={(e) =>
      setSubsidyForm({
        ...subsidyForm,
        subsidyDisbursedDate: e.target.value,
      })
    }
    className="w-full rounded-xl border p-3"
  />
</div>
    </div>

    <div className="mt-5 grid gap-3 md:grid-cols-2">
      {[
  ['registrationCompleted', 'Registration Completed'],
  ['dcrCertificateReady', 'DCR Certificate Ready'],
        ['panelWarrantyReceived', 'Panel Warranty Received'],
        ['inverterWarrantyReceived', 'Inverter Warranty Received'],
        ['vendorAgreementReady', 'Vendor Agreement Ready'],
        ['wcrReady', 'WCR Ready'],
      ].map(([key, label]) => (
        <label
          key={key}
          className="flex items-center gap-3 rounded-xl border p-3 text-sm font-semibold text-gray-700"
        >
          <input
            type="checkbox"
            checked={(subsidyForm as any)[key]}
            onChange={(e) =>
              setSubsidyForm({
                ...subsidyForm,
                [key]: e.target.checked,
              })
            }
          />
          {label}
        </label>
      ))}
    </div>

    <textarea
      placeholder="Subsidy Remarks"
      value={subsidyForm.remarks}
      onChange={(e) =>
        setSubsidyForm({
          ...subsidyForm,
          remarks: e.target.value,
        })
      }
      className="mt-4 w-full rounded-xl border p-3"
      rows={4}
    />

{canManageSubsidy && (
    <button
      onClick={saveSubsidyDetail}
      disabled={subsidyLoading}
      className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      {subsidyLoading ? 'Saving...' : 'Save Subsidy Detail'}
    </button>
)}
  </div>
)}

{activeTab === 'ELECTRICITY_DEPARTMENT' && (
  <div
  id="electricity-detail"
  className="scroll-mt-24 rounded-2xl bg-white p-5 shadow"
>
    <h2 className="text-xl font-bold text-gray-800">
      Electricity Department
    </h2>

    <div className="mt-5 grid gap-4 md:grid-cols-2">
      <input
        type="text"
        placeholder="DISCOM Name"
        value={electricityForm.discomName}
        onChange={(e) =>
          setElectricityForm({
            ...electricityForm,
            discomName: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <select
        value={electricityForm.status}
        onChange={(e) =>
          setElectricityForm({
            ...electricityForm,
            status: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        <option value="DOCUMENT_PENDING">
          Document Pending
        </option>

        <option value="FILE_SUBMITTED">
          File Submitted
        </option>

        <option value="SITE_VISIT_DONE">
          Site Visit Done
        </option>

        <option value="DEMAND_DEPOSITED">
          Demand Deposited
        </option>

        <option value="METER_TESTING_DONE">
          Meter Testing Done
        </option>

        <option value="NET_METER_INSTALLED">
          Net Meter Installed
        </option>

        <option value="CONNECTION_ACTIVE">
          Connection Active
        </option>

        <option value="REJECTED">
          Rejected
        </option>
      </select>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          File Submission Date
        </p>

        <input
          type="date"
          value={
            electricityForm.fileSubmissionDate
          }
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              fileSubmissionDate:
                e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          Site Visit Date
        </p>

        <input
          type="date"
          value={electricityForm.siteVisitDate}
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              siteVisitDate: e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          Demand Deposit Date
        </p>

        <input
          type="date"
          value={
            electricityForm.demandDepositDate
          }
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              demandDepositDate:
                e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          Demand Deposit Amount
        </p>

        <input
          type="number"
          placeholder="Demand Deposit Amount"
          value={
            electricityForm.demandDepositAmount
          }
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              demandDepositAmount:
                e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          Meter Testing Date
        </p>

        <input
          type="date"
          value={
            electricityForm.meterTestingDate
          }
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              meterTestingDate:
                e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>

      <div>
        <p className="mb-1 text-sm font-semibold text-gray-700">
          Net Meter Installation Date
        </p>

        <input
          type="date"
          value={
            electricityForm.netMeterInstallationDate
          }
          onChange={(e) =>
            setElectricityForm({
              ...electricityForm,
              netMeterInstallationDate:
                e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />
      </div>
    </div>

    <textarea
      placeholder="Electricity Department Remarks"
      value={electricityForm.remarks}
      onChange={(e) =>
        setElectricityForm({
          ...electricityForm,
          remarks: e.target.value,
        })
      }
      className="mt-4 w-full rounded-xl border p-3"
      rows={4}
    />

{canManageElectricity && (
    <button
      onClick={saveElectricityDetail}
      disabled={electricityLoading}
      className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      {electricityLoading
        ? 'Saving...'
        : 'Save Electricity Detail'}
    </button>
)}

<div className="mt-8 border-t pt-6">
  <h3 className="text-lg font-bold text-gray-800">
    Additional Electricity Work
  </h3>

  <p className="mt-1 text-sm text-gray-500">
    Track Name Change and New Connection independently.
    Both can be required for the same project.
  </p>

  {electricityWorkLoading && (
    <p className="mt-3 text-sm text-gray-500">
      Loading electricity work details...
    </p>
  )}

  <div className="mt-5 grid gap-5 xl:grid-cols-2">
    {(
      ['NAME_CHANGE', 'NEW_CONNECTION'] as ElectricityWorkType[]
    ).map((workType) => {
      const form = electricityWorks[workType];

      const label =
        workType === 'NAME_CHANGE'
          ? 'Name Change'
          : 'New Connection';

      const updateForm = (
        changes: Partial<ElectricityWorkForm>,
      ) => {
        setElectricityWorks((previous) => ({
          ...previous,
          [workType]: {
            ...previous[workType],
            ...changes,
          },
        }));
      };

      return (
        <div
          key={workType}
          className="rounded-2xl border border-gray-200 bg-gray-50 p-5"
        >
          <h4 className="text-base font-bold text-gray-800">
            {label}
          </h4>

          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Status
              </label>

              <select
                value={form.status}
                disabled={!canManageElectricity}
                onChange={(e) =>
                  updateForm({
                    status:
                      e.target.value as ElectricityWorkStatus,
                  })
                }
                className="w-full rounded-xl border bg-white p-3"
              >
                <option value="DOCUMENT_PENDING">
                  Document Pending
                </option>
                <option value="FILE_SUBMITTED">
                  File Submitted
                </option>
                <option value="IN_PROCESS">
                  In Process
                </option>
                <option value="APPROVED">
                  Approved
                </option>
                <option value="COMPLETED">
                  Completed
                </option>
                <option value="REJECTED">
                  Rejected
                </option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Application Date
              </label>

              <input
                type="date"
                value={form.applicationDate}
                disabled={!canManageElectricity}
                onChange={(e) =>
                  updateForm({
                    applicationDate: e.target.value,
                  })
                }
                className="w-full rounded-xl border bg-white p-3"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Completion Date
              </label>

              <input
                type="date"
                value={form.completionDate}
                disabled={!canManageElectricity}
                onChange={(e) =>
                  updateForm({
                    completionDate: e.target.value,
                  })
                }
                className="w-full rounded-xl border bg-white p-3"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">
                Remarks
              </label>

              <textarea
                value={form.remarks}
                disabled={!canManageElectricity}
                onChange={(e) =>
                  updateForm({
                    remarks: e.target.value,
                  })
                }
                placeholder={`${label} remarks`}
                rows={3}
                className="w-full rounded-xl border bg-white p-3"
              />
            </div>

            {canManageElectricity && (
              <button
                type="button"
                onClick={() => saveElectricityWork(workType)}
                disabled={
                  electricityWorkSaving !== null ||
                  electricityWorkLoading
                }
                className="w-full rounded-xl bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {electricityWorkSaving === workType
                  ? 'Saving...'
                  : `Save ${label}`}
              </button>
            )}
          </div>
        </div>
      );
    })}
  </div>
</div>

{/* Solar Extension */}
<div className="mt-8 border-t pt-6">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h3 className="text-lg font-bold text-gray-800">
        Solar Extension
      </h3>
      <p className="mt-1 text-sm text-gray-500">
        Track additional solar capacity applications for this project.
        Multiple extensions can be recorded over time.
      </p>
    </div>

    {canManageElectricity && (
      <button
        type="button"
        onClick={() => {
          setSolarExtensionEditingId(null);
          setSolarExtensionForm(createSolarExtensionForm());
          setShowSolarExtensionForm(true);
        }}
        className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
      >
        + Add Solar Extension
      </button>
    )}
  </div>

  {showSolarExtensionForm && canManageElectricity && (
    <div className="mt-5 rounded-2xl border border-blue-200 bg-blue-50/40 p-5">
      <h4 className="text-base font-bold text-gray-800">
        {solarExtensionEditingId !== null
          ? 'Edit Solar Extension'
          : 'New Solar Extension Application'}
      </h4>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-semibold">
            Existing Capacity (kW)
          </label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={solarExtensionForm.existingCapacityKw}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                existingCapacityKw: e.target.value,
              }))
            }
            placeholder="e.g. 3"
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Additional Capacity (kW)
          </label>
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={solarExtensionForm.additionalCapacityKw}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                additionalCapacityKw: e.target.value,
              }))
            }
            placeholder="e.g. 2"
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Proposed Total Capacity (kW)
          </label>
          <div className="rounded-xl border bg-gray-100 p-3 font-bold text-gray-800">
            {solarExtensionForm.existingCapacityKw &&
            solarExtensionForm.additionalCapacityKw &&
            Number(solarExtensionForm.existingCapacityKw) > 0 &&
            Number(solarExtensionForm.additionalCapacityKw) > 0
              ? (
                  Math.round(
                    (Number(solarExtensionForm.existingCapacityKw) +
                      Number(solarExtensionForm.additionalCapacityKw)) *
                      100,
                  ) / 100
                ).toFixed(2)
              : '—'}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Application / File Number
          </label>
          <input
            type="text"
            value={solarExtensionForm.applicationNumber}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                applicationNumber: e.target.value,
              }))
            }
            placeholder="Optional"
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Status
          </label>
          <select
            value={solarExtensionForm.status}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                status: e.target.value as ElectricityWorkStatus,
              }))
            }
            className="w-full rounded-xl border bg-white p-3"
          >
            <option value="DOCUMENT_PENDING">Document Pending</option>
            <option value="FILE_SUBMITTED">File Submitted</option>
            <option value="IN_PROCESS">In Process</option>
            <option value="APPROVED">Approved</option>
            <option value="COMPLETED">Completed</option>
            <option value="REJECTED">Rejected</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Application Date
          </label>
          <input
            type="date"
            value={solarExtensionForm.applicationDate}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                applicationDate: e.target.value,
              }))
            }
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-semibold">
            Completion Date
          </label>
          <input
            type="date"
            value={solarExtensionForm.completionDate}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                completionDate: e.target.value,
              }))
            }
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>

        <div className="md:col-span-3">
          <label className="mb-1 block text-sm font-semibold">
            Remarks
          </label>
          <textarea
            rows={3}
            value={solarExtensionForm.remarks}
            onChange={(e) =>
              setSolarExtensionForm((previous) => ({
                ...previous,
                remarks: e.target.value,
              }))
            }
            placeholder="Enter application details or remarks"
            className="w-full rounded-xl border bg-white p-3"
          />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          onClick={saveSolarExtension}
          disabled={solarExtensionSaving}
          className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {solarExtensionSaving
            ? 'Saving...'
            : solarExtensionEditingId !== null
              ? 'Update Solar Extension'
              : 'Create Solar Extension'}
        </button>

        <button
          type="button"
          disabled={solarExtensionSaving}
          onClick={() => {
            setShowSolarExtensionForm(false);
            setSolarExtensionEditingId(null);
            setSolarExtensionForm(createSolarExtensionForm());
          }}
          className="rounded-xl border bg-white px-5 py-3 font-semibold text-gray-700 hover:bg-gray-50"
        >
          Cancel
        </button>
      </div>
    </div>
  )}

  <div className="mt-6">
    <h4 className="text-base font-bold text-gray-800">
      Extension Application History
    </h4>

    {solarExtensionLoading ? (
      <p className="mt-3 text-sm text-gray-500">
        Loading Solar Extensions...
      </p>
    ) : solarExtensions.length === 0 ? (
      <p className="mt-3 rounded-xl border border-dashed p-5 text-sm text-gray-500">
        No Solar Extension applications recorded yet.
      </p>
    ) : (
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        {solarExtensions.map((extension) => (
          <div
            key={extension.id}
            className="rounded-2xl border border-gray-200 bg-white p-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h5 className="font-bold text-gray-800">
                  Solar Extension #{extension.id}
                </h5>
                <p className="mt-1 text-sm text-gray-500">
                  {extension.applicationNumber ||
                    'No application number'}
                </p>
              </div>

              <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {extension.status.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">Existing</p>
                <p className="mt-1 font-bold">
                  {Number(extension.existingCapacityKw)} kW
                </p>
              </div>

              <div className="rounded-xl bg-gray-50 p-3">
                <p className="text-xs text-gray-500">Additional</p>
                <p className="mt-1 font-bold">
                  +{Number(extension.additionalCapacityKw)} kW
                </p>
              </div>

              <div className="rounded-xl bg-blue-50 p-3">
                <p className="text-xs text-blue-600">Proposed Total</p>
                <p className="mt-1 font-bold text-blue-800">
                  {Number(extension.totalCapacityKw)} kW
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-1 text-sm text-gray-600">
              <p>
                Application Date:{' '}
                {extension.applicationDate?.split('T')[0] || '—'}
              </p>
              <p>
                Completion Date:{' '}
                {extension.completionDate?.split('T')[0] || '—'}
              </p>
              {extension.remarks && (
                <p className="whitespace-pre-wrap">
                  Remarks: {extension.remarks}
                </p>
              )}
            </div>

            {canManageElectricity && (
              <button
                type="button"
                onClick={() => editSolarExtension(extension)}
                className="mt-4 rounded-xl border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50"
              >
                Edit Application
              </button>
            )}
          </div>
        ))}
      </div>
    )}
  </div>
</div>
  </div>
)}

{activeTab === 'PAYMENT_COLLECTION' && (
  <div
    id="payment-collection"
    className="scroll-mt-24 space-y-5"
  >

    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
  <div className="rounded-2xl bg-blue-50 p-4">
    <p className="text-sm text-blue-600">
      Final Project Amount
    </p>

    <p className="mt-2 text-2xl font-bold text-blue-800">
      ₹
      {projectFinalAmount.toLocaleString(
        'en-IN',
      )}
    </p>
  </div>

  <div className="rounded-2xl bg-yellow-50 p-4">
    <p className="text-sm text-yellow-700">
      Remaining To Schedule
    </p>

    <p className="mt-2 text-2xl font-bold text-yellow-800">
      ₹
      {remainingAmountToSchedule.toLocaleString(
        'en-IN',
      )}
    </p>
  </div>

  <div className="rounded-2xl bg-green-50 p-4">
    <p className="text-sm text-green-700">
      Total Collected
    </p>

    <p className="mt-2 text-2xl font-bold text-green-800">
      ₹
      {totalCollectedAmount.toLocaleString(
        'en-IN',
      )}
    </p>
  </div>

  <div className="rounded-2xl bg-red-50 p-4">
    <p className="text-sm text-red-700">
      Remaining To Collect
    </p>

    <p className="mt-2 text-2xl font-bold text-red-800">
      ₹
      {remainingAmountToCollect.toLocaleString(
        'en-IN',
      )}
    </p>
  </div>
</div>
    <div className="rounded-2xl bg-white p-5 shadow">
  <h2 className="text-xl font-bold text-gray-800">
    Project Accounts Summary
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Financial overview for this project
  </p>

  <div className="mt-5 grid gap-4 md:grid-cols-3">
    <div className="rounded-2xl bg-red-50 p-4">
      <p className="text-sm text-gray-500">
        Customer Invoice
      </p>

      <p className="mt-2 text-2xl font-bold text-red-700">
        ₹
        {Number(
          projectAccountsSummary.customerInvoice || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>

    <div className="rounded-2xl bg-green-50 p-4">
      <p className="text-sm text-gray-500">
        Customer Payments
      </p>

      <p className="mt-2 text-2xl font-bold text-green-700">
        ₹
        {Number(
          projectAccountsSummary.customerPayments || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>

    <div className="rounded-2xl bg-yellow-50 p-4">
      <p className="text-sm text-gray-500">
        Customer Outstanding
      </p>

      <p className="mt-2 text-2xl font-bold text-yellow-700">
        ₹
        {Number(
          projectAccountsSummary.customerOutstanding || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>

    <div className="rounded-2xl bg-blue-50 p-4">
      <p className="text-sm text-gray-500">
        Vendor PO Amount
      </p>

      <p className="mt-2 text-2xl font-bold text-blue-700">
        ₹
        {Number(
          projectAccountsSummary.vendorPoAmount || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>

    <div className="rounded-2xl bg-purple-50 p-4">
      <p className="text-sm text-gray-500">
        Vendor Payments
      </p>

      <p className="mt-2 text-2xl font-bold text-purple-700">
        ₹
        {Number(
          projectAccountsSummary.vendorPayments || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>

    <div className="rounded-2xl bg-gray-100 p-4">
      <p className="text-sm text-gray-500">
        Vendor Outstanding
      </p>

      <p className="mt-2 text-2xl font-bold text-gray-800">
        ₹
        {Number(
          projectAccountsSummary.vendorOutstanding || 0,
        ).toLocaleString('en-IN')}
      </p>
    </div>
  </div>

  <div className="mt-5 rounded-2xl bg-black p-5 text-white">
    <p className="text-sm text-gray-300">
      Net Project Position
    </p>

    <p className="mt-2 text-3xl font-bold">
      ₹
      {Number(
        projectAccountsSummary.netProjectPosition || 0,
      ).toLocaleString('en-IN')}
    </p>

    <p className="mt-1 text-xs text-gray-400">
      Customer Outstanding - Vendor Outstanding
    </p>
  </div>
</div>

    <div className="grid gap-4 md:grid-cols-3">
      <div className="rounded-2xl bg-green-50 p-5 shadow">
        <p className="text-sm text-gray-500">
          Total Paid
        </p>

        <p className="mt-2 text-2xl font-bold text-green-700">
          ₹
          {paymentInstallments
            .reduce(
              (sum, item) =>
                sum +
                Number(item.paidAmount || 0),
              0,
            )
            .toLocaleString('en-IN')}
        </p>
      </div>

      <div className="rounded-2xl bg-red-50 p-5 shadow">
        <p className="text-sm text-gray-500">
          Total Pending
        </p>

        <p className="mt-2 text-2xl font-bold text-red-700">
          ₹
          {paymentInstallments
            .reduce(
              (sum, item) =>
                sum +
                Number(
                  item.pendingAmount || 0,
                ),
              0,
            )
            .toLocaleString('en-IN')}
        </p>
      </div>

      <div className="rounded-2xl bg-blue-50 p-5 shadow">
        <p className="text-sm text-gray-500">
          Total Installments
        </p>

        <p className="mt-2 text-2xl font-bold text-blue-700">
          {paymentInstallments.length}
        </p>
      </div>
    </div>

    <div className="rounded-2xl bg-white p-5 shadow">
      <h2 className="text-xl font-bold text-gray-800">
        Add Payment Installment
      </h2>

      <div className="mt-5 grid gap-4 md:grid-cols-2">
        <select
          value={paymentForm.label}
          onChange={(e) =>
            setPaymentForm({
              ...paymentForm,
              label: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        >
          <option value="FIRST_PAYMENT">
            First Payment
          </option>

          <option value="SECOND_PAYMENT">
            Second Payment
          </option>

          <option value="THIRD_PAYMENT">
            Third Payment
          </option>

          <option value="FOURTH_PAYMENT">
            Fourth Payment
          </option>

          <option value="EXTRA_PAYMENT">
            Extra Payment
          </option>
        </select>

        <input
          type="number"
          placeholder="Amount"
          value={paymentForm.amount}
          onChange={(e) =>
            setPaymentForm({
              ...paymentForm,
              amount: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />

        <input
          type="date"
          value={paymentForm.dueDate}
          onChange={(e) =>
            setPaymentForm({
              ...paymentForm,
              dueDate: e.target.value,
            })
          }
          className="rounded-xl border p-3"
        />
      </div>

      <textarea
        placeholder="Remarks"
        value={paymentForm.remarks}
        onChange={(e) =>
          setPaymentForm({
            ...paymentForm,
            remarks: e.target.value,
          })
        }
        className="mt-4 w-full rounded-xl border p-3"
        rows={3}
      />

{canManagePayment && (
      <button
        onClick={createPaymentInstallment}
        disabled={paymentLoading}
        className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
      >
        {paymentLoading
          ? 'Saving...'
          : 'Add Installment'}
      </button>
)}
    </div>

    <div className="rounded-2xl bg-white p-5 shadow">
      <h2 className="text-xl font-bold text-gray-800">
        Payment History
      </h2>

      <div className="mt-5 space-y-3">
        {paymentInstallments.length === 0 ? (
          <p className="text-sm text-gray-500">
            No payment installments found.
          </p>
        ) : (
          paymentInstallments.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl border p-4"
            >
              <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="font-bold text-gray-800">
                    {item.label
                      ?.replaceAll('_', ' ')
                      .toLowerCase()
                      .replace(
                        /\b\w/g,
                        (c) =>
                          c.toUpperCase(),
                      )}
                  </p>

                  <p className="mt-1 text-sm text-gray-500">
                    Due Date:{' '}
                    {item.dueDate
                      ? new Date(
                          item.dueDate,
                        ).toLocaleDateString(
                          'en-IN',
                        )
                      : '-'}
                  </p>

                  {item.remarks && (
                    <p className="mt-2 text-sm text-gray-700">
                      {item.remarks}
                    </p>
                  )}

                  {Array.isArray((item as any).receipts) &&
  (item as any).receipts.length > 0 && (
    <div className="mt-3 rounded-xl bg-green-50 p-3">
      <p className="text-sm font-bold text-green-800">
        Payment Receipts
      </p>

      <div className="mt-2 space-y-2">
        {(item as any).receipts.map((receipt: any) => (
          <div
            key={receipt.id}
            className="rounded-lg bg-white p-3 text-sm"
          >
            <p className="font-semibold text-gray-800">
              ₹
              {Number(
                receipt.receivedAmount || 0,
              ).toLocaleString('en-IN')}
            </p>


            {project?.projectType === 'LOAN' && (
              receipt.marginMoneyReceived != null &&
              receipt.loanAmountReceived != null ? (
                <div className="my-2 grid grid-cols-2 gap-2 rounded-lg bg-blue-50 p-2 text-xs">
                  <div>
                    <p className="text-gray-500">Margin Money</p>
                    <p className="font-semibold text-blue-800">
                      ₹{Number(receipt.marginMoneyReceived).toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500">Loan Amount</p>
                    <p className="font-semibold text-purple-800">
                      ₹{Number(receipt.loanAmountReceived).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="my-1 text-xs text-amber-700">
                  Payment allocation not recorded
                </p>
              )
            )}

            <p className="text-xs text-gray-500">
              Date:{' '}
              {receipt.paymentDate
                ? new Date(
                    receipt.paymentDate,
                  ).toLocaleString('en-IN')
                : '-'}
            </p>

            <p className="text-xs text-gray-500">
              Mode: {receipt.paymentMode || '-'} | Ref:{' '}
              {receipt.transactionId || '-'}
            </p>

            {receipt.remarks && (
              <p className="mt-1 text-xs text-gray-700">
                Remarks: {receipt.remarks}
              </p>
            )}

            <p className="mt-1 text-xs text-gray-500">
              Collected By:{' '}
              {receipt.collectedByName || '-'}
            </p>
          </div>
        ))}
      </div>
    </div>
  )}
                </div>

                <div className="text-right">
                  <p className="text-lg font-bold text-gray-800">
                    ₹
                    {Number(
                      item.amount || 0,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </p>

                  <p className="mt-1 text-sm text-green-700">
                    Paid: ₹
                    {Number(
                      item.paidAmount || 0,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </p>

                  <p className="mt-1 text-sm text-red-700">
                    Pending: ₹
                    {Number(
                      item.pendingAmount || 0,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </p>

                  <span
                    className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-semibold ${
                      item.status === 'PAID'
                        ? 'bg-green-100 text-green-700'
                        : item.status ===
                            'OVERDUE'
                          ? 'bg-red-100 text-red-700'
                          : item.status ===
                              'PARTIAL'
                            ? 'bg-yellow-100 text-yellow-700'
                            : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {item.status || 'PENDING'}
                  </span>

                  <div className="mt-2">
  {Number(item.paidAmount || 0) <= 0 ? (
    <span className="inline-block rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-700">
      Payment Not Received
    </span>
  ) : (
    <span
      className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
        item.approvalStatus === 'APPROVED'
          ? 'bg-green-100 text-green-700'
          : item.approvalStatus === 'REJECTED'
            ? 'bg-red-100 text-red-700'
            : 'bg-yellow-100 text-yellow-700'
      }`}
    >
      Payment Approval:{' '}
      {item.approvalStatus || 'APPROVED'}
    </span>
  )}
</div>

{canApprovePayment &&
  Number(item.paidAmount || 0) > 0 &&
  item.approvalStatus === 'PENDING' && (
    <div className="mt-3 flex justify-end gap-2">
      <button
        type="button"
        onClick={() => approvePayment(item.id)}
        className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700"
      >
        Approve
      </button>

      <button
        type="button"
        onClick={() => rejectPayment(item.id)}
        className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
      >
        Reject
      </button>
    </div>
  )}

                  {item.status !== 'PAID' && item.status !== 'CANCELLED' && (
  <div className="mt-4 rounded-xl bg-gray-50 p-3 text-left">
    <p className="text-sm font-semibold text-gray-700">
      Receive Payment
    </p>

    <div className="mt-3 grid gap-3">
      <input
        type="number"
        placeholder="Received Amount"
        value={
          receivePaymentForms[item.id]?.receivedAmount || ''
        }
        onChange={(e) =>
          updateReceivePaymentForm(
            item.id,
            'receivedAmount',
            e.target.value,
          )
        }
        className="rounded-xl border p-3"
      />


      {canAllocateLoanPayment && (
        <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
          <p className="text-sm font-bold text-blue-900">
            Loan Payment Allocation
          </p>

          <select
            value={receivePaymentForms[item.id]?.allocationType || ''}
            onChange={(e) =>
              updateReceivePaymentForm(
                item.id,
                'allocationType',
                e.target.value,
              )
            }
            className="w-full rounded-xl border bg-white p-3 text-sm"
          >
            <option value="">Select Payment Allocation</option>
            <option value="MARGIN">Margin Money Only</option>
            <option value="LOAN">Loan Amount Only</option>
            <option value="COMBINED">Margin Money + Loan Amount</option>
          </select>

          {receivePaymentForms[item.id]?.allocationType === 'COMBINED' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-gray-700">
                Margin Money Received (₹)
              </label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                placeholder="Enter margin money"
                value={receivePaymentForms[item.id]?.marginMoneyReceived || ''}
                onChange={(e) =>
                  updateReceivePaymentForm(
                    item.id,
                    'marginMoneyReceived',
                    e.target.value,
                  )
                }
                className="w-full rounded-xl border bg-white p-3"
              />

              <div className="rounded-lg bg-white p-3 text-sm">
                <p className="text-xs text-gray-500">
                  Loan Amount Received (Calculated)
                </p>
                <p className="mt-1 font-bold text-blue-800">
                  ₹{(
                    Number(receivePaymentForms[item.id]?.receivedAmount || 0) -
                    Number(receivePaymentForms[item.id]?.marginMoneyReceived || 0)
                  ).toLocaleString('en-IN', {
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
            </div>
          )}

          <p className="text-xs text-blue-800">
            Allocation is recorded against this payment receipt only.
            Previous payments remain unchanged.
          </p>
        </div>
      )}

      <select
        value={
          receivePaymentForms[item.id]?.paymentMode || ''
        }
        onChange={(e) =>
          updateReceivePaymentForm(
            item.id,
            'paymentMode',
            e.target.value,
          )
        }
        className="rounded-xl border p-3"
      >
        <option value="">Payment Mode</option>
        <option value="CASH">Cash</option>
        <option value="UPI">UPI</option>
        <option value="BANK_TRANSFER">
          Bank Transfer
        </option>
        <option value="CHEQUE">Cheque</option>
        <option value="OTHER">Other</option>
      </select>

      <input
        placeholder="Transaction ID / Reference"
        value={
          receivePaymentForms[item.id]?.transactionId || ''
        }
        onChange={(e) =>
          updateReceivePaymentForm(
            item.id,
            'transactionId',
            e.target.value,
          )
        }
        className="rounded-xl border p-3"
      />

      <textarea
        placeholder="Payment remarks"
        value={
          receivePaymentForms[item.id]?.remarks || ''
        }
        onChange={(e) =>
          updateReceivePaymentForm(
            item.id,
            'remarks',
            e.target.value,
          )
        }
        className="rounded-xl border p-3"
        rows={2}
      />

{canManagePayment && (
      <button
        onClick={() => receivePayment(item.id)}
        disabled={receivingPaymentId === item.id}
        className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
      >
        {receivingPaymentId === item.id
          ? 'Saving...'
          : 'Receive Payment'}
      </button>
)}
    </div>
  </div>
)}

{canEditPaymentAsOwner && (
  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left">
    <p className="text-sm font-bold text-amber-800">
      Owner Financial Override
    </p>

    <p className="mt-1 text-xs text-amber-700">
      Owner can correct approved or paid payment records.
    </p>

    <div className="mt-3 flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => startEditInstallment(item)}
        className="rounded-xl bg-purple-100 px-4 py-2 text-sm font-semibold text-purple-700 hover:bg-purple-200"
      >
        Edit Installment
      </button>

      <button
        type="button"
        onClick={() => startEditPayment(item)}
        className="rounded-xl bg-green-100 px-4 py-2 text-sm font-semibold text-green-700 hover:bg-green-200"
      >
        Edit Payment Entry
      </button>

      <button
        type="button"
        onClick={() => hidePaymentInstallment(item.id)}
        className="rounded-xl bg-red-100 px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-200"
      >
        Hide Entry
      </button>
    </div>
  </div>
)}

{editingInstallmentId === item.id && (
  <div className="mt-4 rounded-xl border bg-purple-50 p-4">
    <h4 className="font-bold text-gray-800">
      Edit Installment
    </h4>

    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <input
        placeholder="Label"
        value={installmentEditForm.label}
        onChange={(e) =>
          setInstallmentEditForm({
            ...installmentEditForm,
            label: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="Installment Amount"
        value={installmentEditForm.amount}
        onChange={(e) =>
          setInstallmentEditForm({
            ...installmentEditForm,
            amount: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="date"
        value={installmentEditForm.dueDate}
        onChange={(e) =>
          setInstallmentEditForm({
            ...installmentEditForm,
            dueDate: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Remarks"
        value={installmentEditForm.remarks}
        onChange={(e) =>
          setInstallmentEditForm({
            ...installmentEditForm,
            remarks: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />
    </div>

    <div className="mt-3 flex flex-wrap gap-2">
      <button
        onClick={() => saveInstallmentEdit(item.id)}
        disabled={savingPaymentEdit}
        className="rounded-xl bg-purple-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        Save Installment
      </button>

      <button
        onClick={() => setEditingInstallmentId(null)}
        className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800"
      >
        Cancel
      </button>
    </div>
  </div>
)}

{editingPaymentId === item.id && (
  <div className="mt-4 rounded-xl border bg-green-50 p-4">
    <h4 className="font-bold text-gray-800">
      Edit Payment Entry
    </h4>

    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <input
        type="number"
        placeholder="Paid Amount"
        value={paymentEditForm.paidAmount}
        onChange={(e) =>
          setPaymentEditForm({
            ...paymentEditForm,
            paidAmount: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <select
        value={paymentEditForm.paymentMode}
        onChange={(e) =>
          setPaymentEditForm({
            ...paymentEditForm,
            paymentMode: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        <option value="">Payment Mode</option>
        <option value="CASH">Cash</option>
        <option value="UPI">UPI</option>
        <option value="BANK_TRANSFER">Bank Transfer</option>
        <option value="CHEQUE">Cheque</option>
        <option value="OTHER">Other</option>
      </select>

      <input
        placeholder="Transaction ID"
        value={paymentEditForm.transactionId}
        onChange={(e) =>
          setPaymentEditForm({
            ...paymentEditForm,
            transactionId: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="date"
        value={paymentEditForm.paidDate}
        onChange={(e) =>
          setPaymentEditForm({
            ...paymentEditForm,
            paidDate: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Remarks"
        value={paymentEditForm.remarks}
        onChange={(e) =>
          setPaymentEditForm({
            ...paymentEditForm,
            remarks: e.target.value,
          })
        }
        className="rounded-xl border p-3 md:col-span-2"
      />
    </div>

    <div className="mt-3 flex flex-wrap gap-2">
      <button
        onClick={() => savePaymentEdit(item.id)}
        disabled={savingPaymentEdit}
        className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        Save Payment Entry
      </button>

      <button
        onClick={() => setEditingPaymentId(null)}
        className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-800"
      >
        Cancel
      </button>
    </div>
  </div>
)}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
)}

{activeTab === 'CUSTOMER_UPDATES' && (
  <CustomerUpdatesTab projectId={projectId} />
)}

{activeTab === 'DOCUMENTS' && (
<div
  id="project-documents"
  className="scroll-mt-24 mt-6 rounded-2xl bg-white p-5 shadow"
>
  <h2 className="text-xl font-bold text-gray-800">
    Project Documents
  </h2>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    <select
  value={department}
  onChange={(e) => {
    const nextDepartment = e.target.value;

    setDepartment(nextDepartment);

    const firstDocument =
      DOCUMENT_TYPES_BY_DEPARTMENT[nextDepartment]?.[0];

    setDocumentType(firstDocument?.value || 'OTHER');
  }}
  className="rounded-xl border p-3"
>
  <option value="PROJECT_CREATION">
    Project Creation
  </option>

  <option value="LOAN">
    Loan Department
  </option>

  <option value="PROJECT_MANAGEMENT">
    Project Management
  </option>

  <option value="SUBSIDY">
    Subsidy Department
  </option>

  <option value="ELECTRICITY">
    Electricity Department
  </option>
</select>

    <select
  value={documentType}
  onChange={(e) =>
    setDocumentType(e.target.value)
  }
  className="rounded-xl border p-3"
>
  {(DOCUMENT_TYPES_BY_DEPARTMENT[department] || [
    {
      value: 'OTHER',
      label: 'Other',
    },
  ]).map((doc) => (
    <option
      key={doc.value}
      value={doc.value}
    >
      {doc.label}
    </option>
  ))}
</select>
  </div>

  <textarea
    placeholder="Remarks"
    value={documentRemarks}
    onChange={(e) =>
      setDocumentRemarks(e.target.value)
    }
    className="mt-3 w-full rounded-xl border p-3"
  />

  <div className="mt-3 grid gap-3 md:grid-cols-2">
  <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-blue-50 p-4">
    <input
      type="checkbox"
      checked={visibleToCustomer}
      onChange={(e) =>
        setVisibleToCustomer(e.target.checked)
      }
      className="mt-1 h-4 w-4"
    />

    <div>
      <p className="text-sm font-bold text-blue-800">
        Visible To Customer
      </p>
      <p className="mt-1 text-xs text-blue-600">
        Customer can see this document in their Documents Vault.
      </p>
    </div>
  </label>

  <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-orange-50 p-4">
    <input
      type="checkbox"
      checked={notifyCustomer}
      onChange={(e) =>
        setNotifyCustomer(e.target.checked)
      }
      className="mt-1 h-4 w-4"
    />

    <div>
      <p className="text-sm font-bold text-orange-800">
        Notify Customer
      </p>
      <p className="mt-1 text-xs text-orange-600">
        Send customer notification after upload.
      </p>
    </div>
  </label>
</div>

  <input
  type="file"
  multiple
  accept=".pdf,.jpg,.jpeg,.png,.webp"
  onChange={(e) =>
    setSelectedFiles(
      Array.from(e.target.files || []),
    )
  }
  className="mt-3 w-full rounded-xl border p-3"
/>

  <button
    onClick={uploadDocument}
    disabled={uploading}
    className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
  >
    {uploading
      ? 'Uploading...'
      : 'Upload Document'}
  </button>

  <div className="mt-6 space-y-3">
    {documents.map((doc) => (
      <div
        key={doc.id}
        className="rounded-xl border p-4"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-semibold text-gray-800">
              {getDocumentTypeLabel(doc.documentType)}
            </p>

            <p className="text-sm text-gray-500">
              {doc.department}
            </p>

            {doc.visibleToCustomer && (
  <span className="mt-2 inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
    Visible To Customer
  </span>
)}

<button
  onClick={() =>
    updateDocumentCustomerVisibility(
      doc.id,
      !doc.visibleToCustomer,
    )
  }
  className={`rounded-xl px-4 py-2 text-sm font-semibold ${
    doc.visibleToCustomer
      ? 'bg-blue-100 text-blue-700 hover:bg-blue-200'
      : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
  }`}
>
  {doc.visibleToCustomer
    ? 'Hide From Customer'
    : 'Show To Customer'}
</button>

            {doc.remarks && (
              <p className="mt-1 text-sm text-gray-600">
                {doc.remarks}
              </p>
            )}
          </div>

          <a
            href={doc.fileUrl}
            target="_blank"
            rel="noreferrer"
            className="rounded-xl bg-green-600 px-4 py-2 text-center text-sm font-semibold text-white hover:bg-green-700"
          >
            View / Download
          </a>

          <button
  onClick={() =>
    deleteDocument(doc.id)
  }
  className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
>
  Delete
</button>
        </div>
      </div>
    ))}
  </div>
</div>
)}

<div
  ref={pdfRef}
  style={{
    position: 'fixed',
    left: '-10000px',
    top: 0,
    width: '794px',
    background: '#ffffff',
    color: '#111827',
  }}
>
  <div className="project-pdf-page top-project-summary bg-white p-8 text-sm">
    <h1 className="text-2xl font-bold">Project Internal Report</h1>
    <p className="mt-1">Project #{project.id}</p>

    <h2 className="mt-6 text-lg font-bold">Customer & Location</h2>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Field label="Customer Name" value={project.customerName} />
      <Field label="Phone" value={project.customerPhone} />
      <Field label="City" value={project.city} />
      <Field label="Zone" value={project.zone} />
      <Field label="Address" value={project.address || project.gpsAddress} />
      <Field label="GPS" value={project.gpsLatitude && project.gpsLongitude ? `${project.gpsLatitude}, ${project.gpsLongitude}` : '-'} />
      <Field label="Branch" value={project.branchName} />
      <Field label="Project Owner" value={project.projectOwnerName} />
      <Field label="Owner Role" value={project.projectOwnerRole} />
    </div>

    <h2 className="mt-6 text-lg font-bold">Technical Details</h2>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Field label="Panel Brand" value={project.panelBrand} />
      <Field label="DCR Panel Count" value={project.dcrPanelCount} />
      <Field label="Non-DCR Panel Count" value={project.nonDcrPanelCount} />
      <Field label="Converter Brand" value={project.converterBrand} />
      <Field label="Converter Capacity" value={project.converterCapacity} />
      <Field label="Converter Phase" value={project.converterPhase} />
      <Field label="Structure Type" value={project.structureType} />
      <Field label="Structure Capacity KW" value={project.structureCapacityKw} />
      <Field label="Building Height" value={project.buildingHeight} />
    </div>

    <h2 className="mt-6 text-lg font-bold">Finance, Margin & Profit</h2>
    <div className="mt-3 grid grid-cols-2 gap-2">
      <Field
  label="Project Type"
  value={project.projectType}
/>

<Field
  label="Margin Money"
  value={money(project.marginMoney)}
/>

<Field
  label="Applicable Project Margin"
  value={money(project.applicableMargin)}
/>

<Field
  label="Loan Amount"
  value={money(project.loanAmount)}
/>
      <Field label="Project Cost" value={money(project.projectCost)} />
      <Field
  label="Project Cost After Discount"
  value={money(project.finalCost)}
/>
      <Field label="Expected Laagat" value={money(project.expectedLagat)} />
      <Field label="Expected Profit" value={money(project.expectedProfit)} />
      <Field label="Subsidy Type" value={project.subsidyType} />
      <Field label="DISCOM Name" value={project.discomName} />
      <Field label="DISCOM Expenditure Type" value={project.discomExpenditureType} />
      <Field label="DISCOM Expenditure Amount" value={money(project.discomExpenditureAmount)} />
    </div>
  </div>

  <div className="project-pdf-page bg-white p-8 text-sm">
    <h2 className="text-xl font-bold">Approvals & Remarks</h2>
    <div className="mt-3 grid grid-cols-1 gap-2">
      <Field label="Project Status" value={project.status} />
      <Field
  label="Work State"
  value={String(
    (project as any).projectWorkState || 'IN_PROCESS',
  ).replaceAll('_', ' ')}
/>

<Field
  label="Work State Reason"
  value={(project as any).projectWorkStateReason || '-'}
/>
      <Field label="Project Manager Approval" value={`${project.projectManagerApprovalStatus || '-'} - ${project.projectManagerApprovalNote || 'No note'}`} />
      <Field label="Marketing Head Approval" value={`${project.marketingHeadApprovalStatus || '-'} - ${project.marketingHeadApprovalNote || 'No note'}`} />
      <Field label="Owner Approval" value={`${project.ownerApprovalStatus || '-'} - ${project.ownerApprovalNote || 'No note'}`} />
      <Field label="Remarks" value={project.remarks} />
    </div>

    <h2 className="mt-6 text-xl font-bold">Documents</h2>
    <div className="mt-3 space-y-2">
      {documents.length === 0 ? (
        <p>No documents found</p>
      ) : (
        documents.map((doc) => (
          <div key={doc.id} className="rounded border p-2">
            <p><b>{getDocumentTypeLabel(doc.documentType)}</b> | {doc.department}</p>
            <p>{doc.fileName}</p>
            <p>{doc.remarks || '-'}</p>
          </div>
        ))
      )}
    </div>
  </div>

  <div className="project-pdf-page bg-white p-8 text-sm">
    <h2 className="text-xl font-bold">Material Requests</h2>
    <div className="mt-3 space-y-3">
      {materialRequests.length === 0 ? (
        <p>No material requests found</p>
      ) : (
        materialRequests.map((request) => (
          <div key={request.id} className="rounded border p-3">
            <p className="font-bold">{request.title || 'Material Request'}</p>
            <p>Requested By: {request.requestedByName || '-'}</p>
            <p>Total: ₹{Number(request.totalAmount || 0).toLocaleString('en-IN')}</p>
            <p>Status: {request.status || '-'}</p>

            {request.items?.map((item, index) => (
              <p key={index}>
                {item.materialName} | Qty: {item.quantity} | Rate: ₹{Number(item.rate || 0).toLocaleString('en-IN')} | GST: {item.gstPercent}% | Total: ₹{Number(item.totalAmount || 0).toLocaleString('en-IN')}
              </p>
            ))}
          </div>
        ))
      )}
    </div>
  </div>

  <div className="project-pdf-page bg-white p-8 text-sm">
    <h2 className="text-xl font-bold">Payment Collection</h2>
    <div className="mt-3 space-y-2">
      {paymentInstallments.length === 0 ? (
        <p>No payment records found</p>
      ) : (
        paymentInstallments.map((payment) => (
          <div key={payment.id} className="rounded border p-2">
            <p><b>{payment.label}</b> | {payment.status}</p>
            <p>Amount: {money(payment.amount)} | Paid: {money(payment.paidAmount)} | Pending: {money(payment.pendingAmount)}</p>
            <p>Due: {payment.dueDate || '-'} | Paid Date: {payment.paidDate || '-'}</p>
            <p>Mode: {payment.paymentMode || '-'} | Transaction: {payment.transactionId || '-'}</p>
            <p>Remarks: {payment.remarks || '-'}</p>
          </div>
        ))
      )}
    </div>

    <h2 className="mt-6 text-xl font-bold">Execution Activities</h2>
    <div className="mt-3 space-y-2">
      {executionActivities.length === 0 ? (
        <p>No execution activities found</p>
      ) : (
        executionActivities.map((activity) => (
          <div key={activity.id} className="rounded border p-2">
            <p><b>{activity.activityType}</b> | {activity.status}</p>
            <p>Scheduled: {activity.scheduledDate || '-'} | Completed: {activity.completedDate || '-'}</p>
            <p>Assigned To: {activity.assignedToName || '-'}</p>
            <p>Remarks: {activity.remarks || '-'}</p>
          </div>
        ))
      )}
    </div>
  </div>

  <div className="project-pdf-page bg-white p-8 text-sm">
    <h2 className="text-xl font-bold">Department Details</h2>

    <h3 className="mt-4 font-bold">Loan</h3>
    <pre className="whitespace-pre-wrap rounded border p-3">
      {JSON.stringify(loanDetail || {}, null, 2)}
    </pre>

    <h3 className="mt-4 font-bold">Subsidy</h3>
    <pre className="whitespace-pre-wrap rounded border p-3">
      {JSON.stringify(subsidyDetail || {}, null, 2)}
    </pre>

    <h3 className="mt-4 font-bold">Electricity</h3>
    <pre className="whitespace-pre-wrap rounded border p-3">
      {JSON.stringify(electricityDetail || {}, null, 2)}
    </pre>

    <h2 className="mt-6 text-xl font-bold">Project History</h2>
    <div className="mt-3 space-y-2">
      {projectEditHistory.length === 0 ? (
        <p>No project history found</p>
      ) : (
        projectEditHistory.map((history) => (
          <div key={history.id} className="rounded border p-2">
            <p><b>{history.fieldName}</b></p>
            <p>Old: {history.oldValue || '-'}</p>
            <p>New: {history.newValue || '-'}</p>
            <p>Changed By: {history.changedByName || '-'} | {history.changedByRole || '-'}</p>
          </div>
        ))
      )}
    </div>
  </div>
</div>

    </div>
  );

  function CleaningMiniList({
  items,
}: {
  items: CleaningAssignment[];
}) {
  if (!items.length) {
    return (
      <p className="mt-3 text-sm text-gray-500">
        No cleaning reminders found.
      </p>
    );
  }

  return (
    <div className="mt-3 space-y-3">
      {items.map((item) => (
        <div key={item.id} className="rounded-xl border bg-gray-50 p-3">
          <p className="font-bold text-gray-800">
            {item.project?.customerName || item.contractorName || 'Cleaning'}
          </p>

          <p className="text-sm text-gray-600">
            Contractor: {item.contractorName || '-'}
          </p>

          <p className="text-sm text-gray-600">
            {item.cleaningDate || '-'}
            {item.cleaningTime ? ` • ${item.cleaningTime}` : ''}
          </p>

          <p className="text-sm text-gray-600">
            {String(item.status || '-').replaceAll('_', ' ')}
          </p>
        </div>
      ))}
    </div>
  );
}

function CleaningPanel({
  title,
  items,
}: {
  title: string;
  items: CleaningAssignment[];
}) {
  return (
    <div className="rounded-2xl bg-white p-5 shadow">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-gray-800">{title}</h2>

        <span className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-700">
          {items.length}
        </span>
      </div>

      <CleaningMiniList items={items.slice(0, 5)} />
    </div>
  );
}
}