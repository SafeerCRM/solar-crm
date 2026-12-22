'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import axios from 'axios';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DateCalendar } from '@mui/x-date-pickers/DateCalendar';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';
import dayjs, { Dayjs } from 'dayjs';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

  const compressImageFile = async (
  file: File,
): Promise<File> => {
  if (!file.type.startsWith('image/')) {
    return file;
  }

  if (file.size <= 1024 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();

    const url =
      URL.createObjectURL(file);

    img.onload = () => {
      const maxWidth = 1600;

      const scale = Math.min(
        1,
        maxWidth / img.width,
      );

      const canvas =
        document.createElement(
          'canvas',
        );

      canvas.width = Math.round(
        img.width * scale,
      );

      canvas.height = Math.round(
        img.height * scale,
      );

      const ctx =
        canvas.getContext('2d');

      if (!ctx) {
        URL.revokeObjectURL(url);
        resolve(file);
        return;
      }

      ctx.drawImage(
        img,
        0,
        0,
        canvas.width,
        canvas.height,
      );

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(url);

          if (!blob) {
            resolve(file);
            return;
          }

          resolve(
            new File(
              [blob],
              file.name.replace(
                /\.(png|jpg|jpeg|webp)$/i,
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

type ContractorProject = {
  id: number;
  projectId: number;
  contractorName?: string;
  workScope?: string;
  assignedWorkItems?: string[];
  contractorPhone?: string;

  scheduledDate?: string;
  startedAt?: string;
  completedAt?: string;

  amount?: number;
  status?: string;
  remarks?: string;
  assignedByName?: string;
  createdAt?: string;
    project?: {
    id?: number;
    customerName?: string;
    customerPhone?: string;
    address?: string;
    gpsAddress?: string;
    gpsLatitude?: number;
    gpsLongitude?: number;
    city?: string;
    zone?: string;
    branchName?: string;
    projectSize?: string;

projectType?: string;

panelBrand?: string;
dcrPanelCount?: number;
nonDcrPanelCount?: number;

converterBrand?: string;
converterCapacity?: string;
converterPhase?: string;

structureType?: string;
structureCapacityKw?: string;
buildingHeight?: string;

projectOwnerName?: string;
  };
};

type ContractorProof = {
  id: number;
  projectId: number;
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
  project?: any;
};

type RescheduleRequest = {
  id: number;
  projectId: number;
  assignmentType?: string;
  assignmentId: number;
  oldDate?: string;
  oldTime?: string;
  requestedDate?: string;
  requestedTime?: string;
  reason?: string;
  status?: string;
  approvalNote?: string;
  createdAt?: string;
};

type ContractorSlaWork = {
  workId: number;
  workItem: string;
  status: string;
  assignedAt: string;
  effectiveDeadline: string;
  completedAt: string | null;
  isOverdue: boolean;
};

type ContractorSlaSummary = {
  assignmentId: number;
  totalDeductiblePenalty: number;
  batches: Array<{
    batchId: number;
    works: ContractorSlaWork[];
  }>;
};

const SLA_WORK_HINDI: Record<string, string> = {
  STRUCTURE_WORK: 'स्ट्रक्चर का काम',
  STRUCTURE_INSPECTION: 'स्ट्रक्चर निरीक्षण',
  PILLAR_WORK: 'पिलर का काम',
  PILLAR_INSPECTION: 'पिलर निरीक्षण',
  PANEL_INSTALLATION: 'सोलर पैनल लगाना',
  INVERTER_INSTALLATION: 'इन्वर्टर लगाना',
  WIRING: 'वायरिंग का काम',
  EARTHING: 'अर्थिंग का काम',
  SOLAR_METER_WORK: 'सोलर मीटर का काम',
  NET_METER_WORK: 'नेट मीटर का काम',
  GENERATION_WORK: 'बिजली उत्पादन शुरू करना',
  OTHER: 'अन्य काम',
};

const SLA_ALLOWED_PROOFS: Record<string, string[]> = {
  STRUCTURE_WORK: ['STRUCTURE_PHOTO'],
  STRUCTURE_INSPECTION: ['STRUCTURE_PHOTO'],
  PILLAR_WORK: ['PILLAR_PHOTO'],
  PILLAR_INSPECTION: ['PILLAR_PHOTO'],
  PANEL_INSTALLATION: [
    'PANEL_SERIAL_NUMBER_PHOTO',
    'PANEL_WITH_CLIENT_PHOTO',
  ],
  INVERTER_INSTALLATION: ['INVERTER_PHOTO'],
  WIRING: ['OTHER'],
  EARTHING: ['EARTHING_WITH_CLIENT_PHOTO'],
  SOLAR_METER_WORK: ['SOLAR_METER_PHOTO'],
  NET_METER_WORK: ['NET_METER_PHOTO'],
  GENERATION_WORK: ['OTHER'],
  OTHER: ['OTHER'],
};

const SLA_STATUS_HINDI: Record<string, string> = {
  RUNNING: 'काम जारी है',
  PAUSED: 'समय सीमा रोकी गई है',
  COMPLETED: 'काम पूरा हुआ',
  STOPPED: 'काम बंद किया गया',
  REASSIGNED: 'काम दूसरे ठेकेदार को दिया गया',
};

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

const HINDI_STATUS: Record<string, string> = {
  ASSIGNED: 'कार्य सौंपा गया',
  IN_PROGRESS: 'कार्य चालू',
  ON_HOLD: 'कार्य रोका गया',
  PENDING_FINAL_PROOFS: 'अंतिम फोटो बाकी',
  COMPLETED: 'कार्य पूर्ण',
  PENDING: 'बाकी',
};

const HINDI_SCOPE: Record<string, string> = {
  FULL_PROJECT: 'पूरा प्रोजेक्ट',
  STRUCTURE_TEAM: 'स्ट्रक्चर टीम',
  ELECTRICAL_TEAM: 'इलेक्ट्रिकल टीम',
  INSTALLATION_TEAM: 'इंस्टॉलेशन टीम',
  OTHER: 'अन्य कार्य',
};

const HINDI_PROOF: Record<string, string> = {
  STRUCTURE_PHOTO: 'स्ट्रक्चर फोटो',
  PILLAR_PHOTO: 'पिलर फोटो',
  PANEL_SERIAL_NUMBER_PHOTO: 'पैनल सीरियल नंबर फोटो',
  INVERTER_PHOTO: 'इन्वर्टर फोटो',
  SOLAR_METER_PHOTO: 'सोलर मीटर फोटो',
  NET_METER_PHOTO: 'नेट मीटर फोटो',
  EARTHING_WITH_CLIENT_PHOTO: 'अर्थिंग फोटो',
  PANEL_WITH_CLIENT_PHOTO: 'ग्राहक के साथ पैनल फोटो',
  OTHER: 'अन्य फोटो',
};

const HINDI_WORK_ITEM: Record<string, string> = {
  STRUCTURE_WORK: 'स्ट्रक्चर का काम',
  STRUCTURE_INSPECTION: 'स्ट्रक्चर निरीक्षण',
  PILLAR_WORK: 'पिलर का काम',
  PILLAR_INSPECTION: 'पिलर निरीक्षण',
  PANEL_INSTALLATION: 'पैनल इंस्टॉलेशन',
  INVERTER_INSTALLATION: 'इन्वर्टर इंस्टॉलेशन',
  WIRING: 'वायरिंग',
  EARTHING: 'अर्थिंग',
  SOLAR_METER_WORK: 'सोलर मीटर का काम',
  NET_METER_WORK: 'नेट मीटर का काम',
  GENERATION_WORK: 'जनरेशन का काम',
  OTHER: 'अन्य काम',
};

const getHindiWorkItem = (value?: string) =>
  HINDI_WORK_ITEM[value || ''] ||
  String(value || '-').replaceAll('_', ' ');

const getHindiStatus = (value?: string) =>
  HINDI_STATUS[value || ''] ||
  String(value || '-').replaceAll('_', ' ');

const getHindiScope = (value?: string) =>
  HINDI_SCOPE[value || ''] ||
  String(value || '-').replaceAll('_', ' ');

const getHindiProof = (value?: string) =>
  HINDI_PROOF[value || ''] ||
  String(value || '-').replaceAll('_', ' ');

function money(value?: number) {
  return `₹${Number(value || 0).toLocaleString(
    'en-IN',
  )}`;
}

export default function MyContractorWorkPage() {
  const [loading, setLoading] = useState(true);

  const [projects, setProjects] = useState<
    ContractorProject[]
  >([]);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [proofs, setProofs] =
  useState<Record<number, ContractorProof[]>>({});

const [proofFiles, setProofFiles] =
  useState<Record<number, File[]>>({});

const [proofType, setProofType] =
  useState<Record<number, string>>({});

  const [slaSummaries, setSlaSummaries] = useState<
  Record<number, ContractorSlaSummary>
>({});

const [selectedSlaWork, setSelectedSlaWork] = useState<
  Record<number, string>
>({});

const [slaDelayReason, setSlaDelayReason] = useState<
  Record<number, string>
>({});

const [slaDelayBusyId, setSlaDelayBusyId] =
  useState<number | null>(null);

const [proofRemarks, setProofRemarks] =
  useState<Record<number, string>>({});

const [gpsData, setGpsData] =
  useState<Record<number, {
    latitude?: string;
    longitude?: string;
    gpsAddress?: string;
  }>>({});

const [uploadingProofId, setUploadingProofId] =
  useState<number | null>(null);

  const [remainingMaterials, setRemainingMaterials] =
  useState<Record<number, ContractorRemainingMaterial[]>>({});

const [remainingMaterialNotes, setRemainingMaterialNotes] =
  useState<Record<number, string>>({});

const [remainingMaterialFiles, setRemainingMaterialFiles] =
  useState<Record<number, File[]>>({});

const [
  uploadingRemainingMaterialId,
  setUploadingRemainingMaterialId,
] = useState<number | null>(null);

  const [proofActionId, setProofActionId] =
  useState<number | null>(null);

const [replacementFiles, setReplacementFiles] =
  useState<Record<number, File | null>>({});
  const [comments, setComments] =
  useState<Record<number, ContractorComment[]>>({});

const [commentText, setCommentText] =
  useState<Record<number, string>>({});

const [commentLoadingId, setCommentLoadingId] =
  useState<number | null>(null);
  const [cleaningAssignments, setCleaningAssignments] =
  useState<CleaningAssignment[]>([]);

const [cleaningRemarks, setCleaningRemarks] =
  useState<Record<number, string>>({});

const [cleaningUpdatingId, setCleaningUpdatingId] =
  useState<number | null>(null);

  const [selectedWorkDate, setSelectedWorkDate] =
  useState<Dayjs | null>(dayjs());

const [rescheduleRequests, setRescheduleRequests] =
  useState<RescheduleRequest[]>([]);

const [postponeForm, setPostponeForm] =
  useState<Record<string, {
    requestedDate: string;
    requestedTime: string;
    reason: string;
  }>>({});

  const fetchProjects = async () => {
    try {
      setLoading(true);

      const token = localStorage.getItem('token');

      const res = await axios.get(
        `${API_BASE_URL}/project/contractor/my-projects`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        },
      );

      const assignedProjects = Array.isArray(res.data)
  ? res.data
  : [];

setProjects(assignedProjects);

assignedProjects.forEach((item: ContractorProject) => {
  if (item?.id) {
    fetchProofs(item.id);
    fetchContractorSla(item.id);
    fetchComments(item.id);
    fetchRemainingMaterials(item.id);
  }
});
    } catch (error) {
      console.error(error);
      alert(
        'दिए गए कॉन्ट्रैक्टर प्रोजेक्ट लोड नहीं हो पाए',
      );
    } finally {
      setLoading(false);
    }
  };

  const fetchCleaningAssignments = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/cleaning/my`,
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    setCleaningAssignments(
      Array.isArray(res.data) ? res.data : [],
    );
  } catch (error) {
    console.error(
      'Failed to load cleaning assignments:',
      error,
    );
  }
};

  const updateContractorWork = async (
  assignmentId: number,
  status: string,
  remarks?: string,
) => {
  try {
    setUpdatingId(assignmentId);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}`,
      {
        status,
        remarks,
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('काम अपडेट हो गया');

    fetchProjects();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'काम अपडेट नहीं हो पाया',
    );
  } finally {
    setUpdatingId(null);
  }
};

const updateCleaningStatus = async (
  id: number,
  status: string,
) => {
  try {
    setCleaningUpdatingId(id);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/cleaning/${id}`,
      {
        status,
        completionRemarks:
          cleaningRemarks[id] || '',
      },
      {
        headers: token
          ? {
              Authorization: `Bearer ${token}`,
            }
          : {},
      },
    );

    alert('सफाई कार्य अपडेट हो गया');

    fetchCleaningAssignments();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'सफाई कार्य अपडेट नहीं हो पाया',
    );
  } finally {
    setCleaningUpdatingId(null);
  }
};

const requestSlaDelay = async (
  assignmentId: number,
  workId: number,
) => {
  const reason = (slaDelayReason[workId] || '').trim();

  if (reason.length < 5) {
    alert('कृपया देरी का कारण कम से कम 5 अक्षरों में लिखें।');
    return;
  }

  try {
    setSlaDelayBusyId(workId);

    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/contractor-sla/delay/request`,
      { workId, reason },
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert(
      'अतिरिक्त समय का अनुरोध भेज दिया गया है। मंजूरी मिलने तक समय सीमा जारी रहेगी।',
    );

    setSlaDelayReason((prev) => ({
      ...prev,
      [workId]: '',
    }));

    await fetchContractorSla(assignmentId);
  } catch (error: any) {
    const message =
      error?.response?.data?.message ||
      'अनुरोध भेजने में समस्या हुई।';

    alert(Array.isArray(message) ? message.join(', ') : message);
  } finally {
    setSlaDelayBusyId(null);
  }
};

const resumeSlaWork = async (
  assignmentId: number,
  workId: number,
) => {
  if (!window.confirm('क्या आप इस काम की समय सीमा फिर से शुरू करना चाहते हैं?')) {
    return;
  }

  try {
    setSlaDelayBusyId(workId);

    const token = localStorage.getItem('token');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-sla/work/${workId}/resume`,
      {},
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    alert('काम की समय सीमा फिर से शुरू हो गई है।');
    await fetchContractorSla(assignmentId);
  } catch (error: any) {
    const message =
      error?.response?.data?.message ||
      'काम फिर से शुरू करने में समस्या हुई।';

    alert(Array.isArray(message) ? message.join(', ') : message);
  } finally {
    setSlaDelayBusyId(null);
  }
};

const fetchContractorSla = async (assignmentId: number) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-sla/assignment/${assignmentId}/summary`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setSlaSummaries((prev) => ({
      ...prev,
      [assignmentId]: res.data,
    }));
  } catch (error) {
    console.error('Contractor SLA fetch failed', error);
  }
};

const fetchProofs = async (assignmentId: number) => {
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

    setProofs((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error('Failed to load contractor proofs:', error);
  }
};

const fetchRemainingMaterials = async (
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

    setRemainingMaterials((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error(
      'Failed to load remaining material:',
      error,
    );
  }
};

const submitRemainingMaterial = async (
  item: ContractorProject,
) => {
  const notes =
    remainingMaterialNotes[item.id]?.trim() || '';

  const files =
    remainingMaterialFiles[item.id] || [];

  if (!notes) {
    alert('कृपया बची हुई सामग्री का विवरण दर्ज करें');
    return;
  }

  if (!files.length) {
    alert('कृपया बची हुई सामग्री की कम से कम एक फोटो चुनें');
    return;
  }

  try {
    setUploadingRemainingMaterialId(item.id);

    const token =
      localStorage.getItem('token');

    const formData = new FormData();

    for (const file of files) {
      const uploadFile =
        await compressImageFile(file);

      formData.append(
        'files',
        uploadFile,
      );
    }

    formData.append(
      'notes',
      notes,
    );

    const gps = gpsData[item.id];

    if (gps?.latitude) {
      formData.append(
        'latitude',
        gps.latitude,
      );
    }

    if (gps?.longitude) {
      formData.append(
        'longitude',
        gps.longitude,
      );
    }

    if (gps?.gpsAddress) {
      formData.append(
        'gpsAddress',
        gps.gpsAddress,
      );
    }

    await axios.post(
      `${API_BASE_URL}/project/contractor-assignment/${item.id}/remaining-material`,
      formData,
      {
        headers: {
          ...(token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {}),
        },
      },
    );

    alert(
      'बची हुई सामग्री की जानकारी सफलतापूर्वक जमा हो गई',
    );

    setRemainingMaterialNotes((prev) => ({
      ...prev,
      [item.id]: '',
    }));

    setRemainingMaterialFiles((prev) => ({
      ...prev,
      [item.id]: [],
    }));

    await fetchRemainingMaterials(item.id);
  } catch (error: any) {
    console.error(
      'बची हुई सामग्री जमा नहीं हो पाई:',
      error,
    );

    alert(
      error?.response?.data?.message ||
        'बची हुई सामग्री की जानकारी जमा नहीं हो पाई',
    );
  } finally {
    setUploadingRemainingMaterialId(null);
  }
};

const captureGps = (assignmentId: number) => {
  if (!navigator.geolocation) {
    alert('GPS is not supported on this device');
    return;
  }

  navigator.geolocation.getCurrentPosition(
    async (position) => {
  const latitude = String(
    position.coords.latitude,
  );

  const longitude = String(
    position.coords.longitude,
  );

  let gpsAddress = '';

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}`,
    );

    const data = await response.json();

    gpsAddress =
      data?.display_name || '';
  } catch (error) {
    console.error(
      'Failed to fetch GPS address:',
      error,
    );
  }

  setGpsData((prev) => ({
    ...prev,
    [assignmentId]: {
      latitude,
      longitude,
      gpsAddress,
    },
  }));

  alert('GPS सफलतापूर्वक कैप्चर हो गया');
},
    () => {
      alert('Unable to capture GPS location');
    },
    {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    },
  );
};

const uploadContractorProofs = async (
  item: ContractorProject,
) => {
  const files = proofFiles[item.id] || [];

  if (!files.length) {
    alert('कृपया फोटो चुनें');
    return;
  }

  if (!proofType[item.id]) {
    alert('कृपया फोटो का प्रकार चुनें');
    return;
  }

  const slaWorks =
  slaSummaries[item.id]?.batches.flatMap(
    (batch) => batch.works,
  ) || [];

const selectedWorkId = Number(selectedSlaWork[item.id]);

const selectedWork = slaWorks.find(
  (work) => work.workId === selectedWorkId,
);

if (selectedWork) {
  const allowedProofs =
    SLA_ALLOWED_PROOFS[selectedWork.workItem] || [];

  if (!allowedProofs.includes(proofType[item.id])) {
    alert(
      'चुने गए काम के अनुसार सही फोटो का प्रकार चुनें।',
    );
    return;
  }
}

if (
  slaWorks.length > 0 &&
  !slaWorks.some(
    (work) =>
      work.workId === selectedWorkId &&
['RUNNING', 'PAUSED', 'COMPLETED'].includes(work.status),
  )
) {
  alert('कृपया पहले उस काम को चुनें जिसकी फोटो अपलोड कर रहे हैं।');
  return;
}

  const gps = gpsData[item.id];

  if (!gps?.latitude || !gps?.longitude) {
    alert('फोटो अपलोड करने से पहले GPS कैप्चर करें');
    return;
  }

  try {
    setUploadingProofId(item.id);

    const token = localStorage.getItem('token');

    const formData =
  new FormData();

for (const file of files) {
  const uploadFile =
    await compressImageFile(file);

  formData.append(
    'files',
    uploadFile,
  );
}

    formData.append('assignmentId', String(item.id));
    formData.append('projectId', String(item.projectId));
    formData.append('proofType', proofType[item.id]);
    if (slaWorks.length > 0) {
  formData.append('slaWorkId', String(selectedWorkId));
}
    formData.append('latitude', gps.latitude);
    formData.append('longitude', gps.longitude);
    formData.append('gpsAddress', gps.gpsAddress || '');
    formData.append('remarks', proofRemarks[item.id] || '');

    await axios.post(
      `${API_BASE_URL}/project/contractor-proof/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    alert('फोटो सफलतापूर्वक अपलोड हो गया');

    setProofFiles((prev) => ({
      ...prev,
      [item.id]: [],
    }));

    setProofRemarks((prev) => ({
  ...prev,
  [item.id]: '',
}));

setSelectedSlaWork((prev) => ({
  ...prev,
  [item.id]: '',
}));

await fetchProofs(item.id);
await fetchContractorSla(item.id);
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'फोटो अपलोड नहीं हो पाया',
    );
  } finally {
    setUploadingProofId(null);
  }
};

const hideContractorProof = async (
  proof: ContractorProof,
) => {
  const confirmed = window.confirm(
    'क्या आप इस गलत फोटो को हटाना चाहते हैं?',
  );

  if (!confirmed) {
    return;
  }

  const reason =
    window.prompt(
      'फोटो हटाने का कारण लिखें',
      'गलत फोटो अपलोड हो गई',
    ) || 'गलत फोटो अपलोड हो गई';

  try {
    setProofActionId(proof.id);

    const token =
      localStorage.getItem('token');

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

    alert('गलत फोटो हटा दी गई');

    await fetchProofs(
      proof.assignmentId,
    );
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'फोटो हटाई नहीं जा सकी',
    );
  } finally {
    setProofActionId(null);
  }
};

const replaceContractorProof = async (
  proof: ContractorProof,
) => {
  const selectedFile =
    replacementFiles[proof.id];

  if (!selectedFile) {
    alert(
      'कृपया नई सही फोटो चुनें',
    );
    return;
  }

  try {
    setProofActionId(proof.id);

    const token =
      localStorage.getItem('token');

    const uploadFile =
      await compressImageFile(
        selectedFile,
      );

    const formData =
      new FormData();

    formData.append(
      'file',
      uploadFile,
    );

    formData.append(
      'reason',
      'गलत फोटो को सही फोटो से बदला गया',
    );

    await axios.post(
      `${API_BASE_URL}/project/contractor-proof/${proof.id}/replace`,
      formData,
      {
        headers: {
          Authorization:
            `Bearer ${token}`,
          'Content-Type':
            'multipart/form-data',
        },
      },
    );

    alert(
      'फोटो सफलतापूर्वक बदल दी गई',
    );

    setReplacementFiles(
      (prev) => ({
        ...prev,
        [proof.id]: null,
      }),
    );

    await fetchProofs(
      proof.assignmentId,
    );
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'फोटो बदली नहीं जा सकी',
    );
  } finally {
    setProofActionId(null);
  }
};

const fetchMyRescheduleRequests = async () => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-reschedule/my`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    setRescheduleRequests(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error('Failed to load postpone requests:', error);
  }
};

const requestPostpone = async (
  assignmentType: 'SITE_WORK' | 'CLEANING',
  assignmentId: number,
) => {
  const key = `${assignmentType}-${assignmentId}`;
  const form = postponeForm[key];

  if (!form?.requestedDate) {
    alert('Please select requested date');
    return;
  }

  if (!form?.reason?.trim()) {
    alert('Please enter postpone reason');
    return;
  }

  try {
    const token = localStorage.getItem('token');

    await axios.post(
      `${API_BASE_URL}/project/contractor-reschedule/request`,
      {
        assignmentType,
        assignmentId,
        requestedDate: form.requestedDate,
        requestedTime: form.requestedTime,
        reason: form.reason,
      },
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    );

    alert('Postpone request sent for approval');

    setPostponeForm((prev) => ({
      ...prev,
      [key]: {
        requestedDate: '',
        requestedTime: '',
        reason: '',
      },
    }));

    fetchMyRescheduleRequests();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to request postpone');
  }
};

const fetchComments = async (assignmentId: number) => {
  try {
    const token = localStorage.getItem('token');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-assignment/${assignmentId}/comments`,
      {
        headers: token
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setComments((prev) => ({
      ...prev,
      [assignmentId]: Array.isArray(res.data)
        ? res.data
        : [],
    }));
  } catch (error) {
    console.error('Failed to load contractor comments:', error);
  }
};

const submitComment = async (
  item: ContractorProject,
  commentType = 'GENERAL',
) => {
  const text = String(commentText[item.id] || '').trim();

  if (!text) {
    alert('Please write a comment');
    return;
  }

  try {
    setCommentLoadingId(item.id);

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
          ? { Authorization: `Bearer ${token}` }
          : {},
      },
    );

    setCommentText((prev) => ({
      ...prev,
      [item.id]: '',
    }));

    fetchComments(item.id);
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to add comment',
    );
  } finally {
    setCommentLoadingId(null);
  }
};

  useEffect(() => {
  fetchProjects();
  fetchCleaningAssignments();
  fetchMyRescheduleRequests();
}, []);

const selectedDateKey = selectedWorkDate
  ? selectedWorkDate.format('YYYY-MM-DD')
  : '';

const selectedSiteWorks = projects.filter((item) =>
  item.scheduledDate
    ? item.scheduledDate.split('T')[0] === selectedDateKey
    : false,
);

const selectedCleaningWorks = cleaningAssignments.filter(
  (item) => item.cleaningDate === selectedDateKey,
);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-5 shadow">
        <h1 className="text-2xl font-bold text-gray-800">
          मेरा कॉन्ट्रैक्टर कार्य
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          अपने दिए गए प्रोजेक्ट और काम की तारीख देखें।
        </p>
      </div>

      <div className="rounded-2xl bg-green-50 p-5 shadow">
  <div className="flex items-center justify-between">
    <h2 className="text-xl font-bold text-gray-800">
      मेरा सफाई कार्य
    </h2>

    <span className="rounded-full bg-green-100 px-3 py-1 text-sm font-semibold text-green-700">
      {cleaningAssignments.length}
    </span>
  </div>

  {cleaningAssignments.length === 0 ? (
    <p className="mt-4 text-sm text-gray-500">
      कोई सफाई कार्य उपलब्ध नहीं है।
    </p>
  ) : (
    <div className="mt-4 space-y-4">
      {cleaningAssignments.map((cleaning) => (
        <div
          key={cleaning.id}
          className="rounded-xl border bg-white p-4"
        >
          <p className="font-bold text-gray-800">
            प्रोजेक्ट #{cleaning.projectId}
          </p>

          <p className="mt-1 text-sm text-gray-700">
            ग्राहक:{' '}
            {cleaning.project?.customerName || '-'}
          </p>

          <p className="text-sm text-gray-700">
            फोन:{' '}
            {cleaning.project?.customerPhone || '-'}
          </p>

          <p className="text-sm text-gray-700">
            तारीख: {cleaning.cleaningDate || '-'}
          </p>

          <p className="text-sm text-gray-700">
            समय: {cleaning.cleaningTime || '-'}
          </p>

          <p className="text-sm text-gray-700">
            स्थिति: {cleaning.status || '-'}
          </p>

          <p className="mt-2 text-sm text-gray-700">
            {cleaning.remarks || '-'}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            {cleaning.project?.customerPhone && (
              <a
                href={`tel:${cleaning.project.customerPhone}`}
                className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
              >
                ग्राहक को कॉल करें
              </a>
            )}

            {(cleaning.project?.gpsLatitude &&
              cleaning.project?.gpsLongitude) ||
            cleaning.project?.gpsAddress ? (
              <a
                target="_blank"
                rel="noreferrer"
                href={
                  cleaning.project?.gpsLatitude &&
                  cleaning.project?.gpsLongitude
                    ? `https://www.google.com/maps?q=${cleaning.project.gpsLatitude},${cleaning.project.gpsLongitude}`
                    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                        cleaning.project?.gpsAddress || '',
                      )}`
                }
                className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
              >
                लोकेशन खोलें
              </a>
            ) : null}
          </div>

          <textarea
            placeholder="काम पूरा होने की टिप्पणी"
            value={cleaningRemarks[cleaning.id] || ''}
            onChange={(e) =>
              setCleaningRemarks((prev) => ({
                ...prev,
                [cleaning.id]: e.target.value,
              }))
            }
            className="mt-4 w-full rounded-xl border p-3"
            rows={2}
          />

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              onClick={() =>
                updateCleaningStatus(
                  cleaning.id,
                  'IN_PROGRESS',
                )
              }
              disabled={cleaningUpdatingId === cleaning.id}
              className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              सफाई शुरू करें
            </button>

            <button
              onClick={() =>
                updateCleaningStatus(
                  cleaning.id,
                  'COMPLETED',
                )
              }
              disabled={cleaningUpdatingId === cleaning.id}
              className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
            >
              सफाई पूर्ण करें
            </button>
          </div>

          <PostponeBox
  formKey={`CLEANING-${cleaning.id}`}
  value={postponeForm[`CLEANING-${cleaning.id}`]}
  setPostponeForm={setPostponeForm}
  onSubmit={() => requestPostpone('CLEANING', cleaning.id)}
/>
        </div>
      ))}
    </div>
  )}
</div>

<div className="grid gap-4 lg:grid-cols-2">
  <div className="rounded-2xl bg-white p-5 shadow">
    <h2 className="text-xl font-bold text-gray-800">
      मेरा काम कैलेंडर
    </h2>

    <LocalizationProvider dateAdapter={AdapterDayjs}>
      <DateCalendar
        value={selectedWorkDate}
        onChange={(value) => setSelectedWorkDate(value)}
      />
    </LocalizationProvider>
  </div>

  <div className="rounded-2xl bg-white p-5 shadow">
    <h2 className="text-xl font-bold text-gray-800">
      {selectedDateKey || '-'} का काम
    </h2>

    {selectedSiteWorks.length === 0 &&
    selectedCleaningWorks.length === 0 ? (
      <p className="mt-4 text-sm text-gray-500">
        इस तारीख को कोई काम नहीं है।
      </p>
    ) : (
      <div className="mt-4 space-y-3">
        {selectedSiteWorks.map((item) => (
          <WorkCalendarCard
            key={`site-${item.id}`}
            title={`Site Work - Project #${item.projectId}`}
            subtitle={item.project?.customerName || ''}
            status={item.status || 'ASSIGNED'}
            href={`/project/${item.projectId}`}
          />
        ))}

        {selectedCleaningWorks.map((item) => (
          <WorkCalendarCard
            key={`cleaning-${item.id}`}
            title={`Cleaning - Project #${item.projectId}`}
            subtitle={item.project?.customerName || ''}
            status={item.status || 'ASSIGNED'}
            href={`/project/${item.projectId}`}
          />
        ))}
      </div>
    )}
  </div>
</div>

      {loading ? (
        <div className="rounded-2xl bg-white p-5 shadow">
          <p className="text-sm text-gray-500">
            दिए गए प्रोजेक्ट लोड हो रहे हैं...
          </p>
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl bg-white p-5 shadow">
          <p className="text-sm text-gray-500">
            अभी कोई कॉन्ट्रैक्टर कार्य नहीं दिया गया है।
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {projects.map((item) => (
            <div
              key={item.id}
              className="rounded-2xl bg-white p-5 shadow"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <p className="text-lg font-bold text-gray-800">
                    प्रोजेक्ट #{item.projectId}
                  </p>

                  {item.project && (
  <div className="mt-3 rounded-xl bg-blue-50 p-3">
    <p className="font-semibold text-gray-800">
      ग्राहक: {item.project.customerName || '-'}
    </p>

    <p className="text-sm text-gray-600">
      फोन: {item.project.customerPhone || '-'}
    </p>

    <p className="text-sm text-gray-600">
      पता:{' '}
      {item.project.gpsAddress ||
        item.project.address ||
        '-'}
    </p>

    <div className="mt-3 flex flex-wrap gap-2">
      {item.project.customerPhone && (
        <a
          href={`tel:${item.project.customerPhone}`}
          className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
        >
          ग्राहक को कॉल करें
        </a>
      )}

      {(item.project.gpsLatitude &&
        item.project.gpsLongitude) ||
      item.project.gpsAddress ? (
        <a
          target="_blank"
          rel="noreferrer"
          href={
            item.project.gpsLatitude &&
            item.project.gpsLongitude
              ? `https://www.google.com/maps?q=${item.project.gpsLatitude},${item.project.gpsLongitude}`
              : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                  item.project.gpsAddress || '',
                )}`
          }
          className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white"
        >
          लोकेशन खोलें
        </a>
      ) : null}
    </div>
  </div>
)}

{item.project && (
  <div className="mt-3 rounded-xl bg-amber-50 p-3">
    <h3 className="font-bold text-gray-800">
      प्रोजेक्ट स्पेसिफिकेशन
    </h3>

    <div className="mt-3 grid gap-2 md:grid-cols-2">
      <p className="text-sm text-gray-700">
        <span className="font-semibold">Project Type:</span>{' '}
        {item.project.projectType || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">System Size:</span>{' '}
        {item.project.projectSize || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Panel Brand:</span>{' '}
        {item.project.panelBrand || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">DCR Panels:</span>{' '}
        {item.project.dcrPanelCount ?? 0}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Non-DCR Panels:</span>{' '}
        {item.project.nonDcrPanelCount ?? 0}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Inverter Brand:</span>{' '}
        {item.project.converterBrand || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Inverter Capacity:</span>{' '}
        {item.project.converterCapacity || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Inverter Phase:</span>{' '}
        {item.project.converterPhase || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Structure Type:</span>{' '}
        {item.project.structureType || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Structure Capacity:</span>{' '}
        {item.project.structureCapacityKw || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Building Height:</span>{' '}
        {item.project.buildingHeight || '-'}
      </p>

      <p className="text-sm text-gray-700">
        <span className="font-semibold">Branch:</span>{' '}
        {item.project.branchName || '-'}
      </p>
    </div>
  </div>
)}

                  <p className="mt-1 text-sm text-gray-500">
                    कॉन्ट्रैक्टर:{' '}
                    {item.contractorName || '-'}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-2">
  <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-700">
    मेरा काम: {getHindiScope(item.workScope)}
  </span>

  <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
    जरूरी फोटो:{' '}
    {
      (
        CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[
          item.workScope || 'FULL_PROJECT'
        ] || []
      ).length
    }
  </span>
</div>

<div className="mt-3 rounded-xl border border-orange-200 bg-orange-50 p-3">
  <p className="text-sm font-bold text-orange-800">
    इस असाइनमेंट में आपका काम
  </p>

  {Array.isArray(item.assignedWorkItems) &&
  item.assignedWorkItems.length > 0 ? (
    <div className="mt-2 flex flex-wrap gap-2">
      {item.assignedWorkItems.map((workItem) => (
        <span
          key={workItem}
          className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-orange-700 shadow-sm"
        >
          ✓ {getHindiWorkItem(workItem)}
        </span>
      ))}
    </div>
  ) : (
    <p className="mt-2 text-xs text-orange-700">
      इस पुराने असाइनमेंट में अलग काम की सूची उपलब्ध नहीं है।
      ऊपर दिया गया टीम प्रकार लागू रहेगा।
    </p>
  )}
</div>

                  <p className="text-sm text-gray-500">
                    फोन:{' '}
                    {item.contractorPhone || '-'}
                  </p>

                  <p className="text-sm text-gray-500">
                    तय तारीख:{' '}
                    {item.scheduledDate
                      ? new Date(
                          item.scheduledDate,
                        ).toLocaleDateString(
                          'en-IN',
                        )
                      : '-'}
                  </p>

                  <p className="text-sm text-gray-500">
  शुरू:{' '}
  {item.startedAt
    ? new Date(
        item.startedAt,
      ).toLocaleString('en-IN')
    : '-'}
</p>

<p className="text-sm text-gray-500">
  पूर्ण:{' '}
  {item.completedAt
    ? new Date(
        item.completedAt,
      ).toLocaleString('en-IN')
    : '-'}
</p>

                  <p className="text-sm text-gray-500">
                    दिया गया:{' '}
                    {item.assignedByName || '-'}
                  </p>

                  {item.remarks && (
                    <p className="mt-3 rounded-xl bg-gray-100 p-3 text-sm text-gray-700">
                      {item.remarks}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-3">
                  <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-700">
                    {getHindiStatus(item.status || 'ASSIGNED')}
                  </span>

                  <p className="text-xl font-bold text-green-700">
                    {money(item.amount)}
                  </p>

                  <div className="flex flex-wrap justify-end gap-2">
  {['IN_PROGRESS', 'ON_HOLD', 'PENDING_FINAL_PROOFS', 'COMPLETED'].map((status) => (
    <button
      key={status}
      onClick={() =>
        updateContractorWork(
          item.id,
          status,
          item.remarks || '',
        )
      }
      disabled={updatingId === item.id}
      className="rounded-lg bg-gray-800 px-3 py-2 text-xs font-semibold text-white hover:bg-black disabled:opacity-50"
    >
      {getHindiStatus(status)}
    </button>
  ))}
</div>

<PostponeBox
  formKey={`SITE_WORK-${item.id}`}
  value={postponeForm[`SITE_WORK-${item.id}`]}
  setPostponeForm={setPostponeForm}
  onSubmit={() => requestPostpone('SITE_WORK', item.id)}
/>


{slaSummaries[item.id]?.batches.map((batch) => (
  <div
    key={batch.batchId}
    className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4"
  >
    <h3 className="font-bold text-gray-800">
      सौंपे गए काम और समय सीमा
    </h3>

    <div className="mt-3 space-y-3">
      {batch.works.map((work) => (
        <div
          key={work.workId}
          className="rounded-xl border border-gray-200 bg-white p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-bold text-gray-800">
              {SLA_WORK_HINDI[work.workItem] ||
                work.workItem.replace(/_/g, ' ')}
            </span>

            <span className="text-xs font-semibold text-gray-600">
              {SLA_STATUS_HINDI[work.status] || work.status}
            </span>
          </div>

          <p className="mt-2 text-xs text-gray-600">
            अंतिम समय:{' '}
            {new Date(work.effectiveDeadline).toLocaleString(
              'hi-IN',
              {
                dateStyle: 'medium',
                timeStyle: 'short',
                timeZone: 'Asia/Kolkata',
              },
            )}
          </p>

          {work.status === 'COMPLETED' && work.completedAt && (
            <p className="mt-2 text-xs font-semibold text-green-700">
              ✓ काम पूरा हुआ:{' '}
              {new Date(work.completedAt).toLocaleString(
                'hi-IN',
                {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                  timeZone: 'Asia/Kolkata',
                },
              )}
            </p>
          )}

          {work.isOverdue && work.status === 'RUNNING' && (
  <p className="mt-2 text-xs font-bold text-red-600">
    निर्धारित समय सीमा पार हो गई है।
    कृपया काम पूरा करें या अतिरिक्त समय का अनुरोध करें।
  </p>
)}

{work.status === 'RUNNING' && (
  <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3">
    <label className="block text-xs font-semibold text-gray-700">
      अतिरिक्त समय चाहिए? देरी का कारण लिखें
    </label>

    <textarea
      rows={2}
      value={slaDelayReason[work.workId] || ''}
      onChange={(e) =>
        setSlaDelayReason((prev) => ({
          ...prev,
          [work.workId]: e.target.value,
        }))
      }
      placeholder="जैसे: साइट पर सामग्री नहीं पहुंची है"
      className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-2 text-sm"
    />

    <button
      type="button"
      disabled={
        slaDelayBusyId === work.workId ||
        !(slaDelayReason[work.workId] || '').trim()
      }
      onClick={() =>
        requestSlaDelay(item.id, work.workId)
      }
      className="mt-2 rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
    >
      {slaDelayBusyId === work.workId
        ? 'भेज रहे हैं...'
        : 'अतिरिक्त समय का अनुरोध करें'}
    </button>

    <p className="mt-2 text-xs text-gray-600">
      अनुरोध भेजने से समय सीमा नहीं रुकेगी।
      मालिक या प्रोजेक्ट मैनेजर की मंजूरी जरूरी है।
    </p>
  </div>
)}

{work.status === 'PAUSED' && (
  <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
    <p className="text-xs font-semibold text-blue-800">
      अतिरिक्त समय मंजूर है। इस काम की समय सीमा फिलहाल रोकी गई है।
    </p>

    <button
      type="button"
      disabled={slaDelayBusyId === work.workId}
      onClick={() =>
        resumeSlaWork(item.id, work.workId)
      }
      className="mt-3 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
    >
      {slaDelayBusyId === work.workId
        ? 'कृपया प्रतीक्षा करें...'
        : 'काम फिर से शुरू करें'}
    </button>
  </div>
)}
        </div>
      ))}
    </div>
  </div>
))}

<div className="mt-5 rounded-xl border bg-gray-50 p-4">
  <h3 className="font-bold text-gray-800">
    जरूरी फोटो चेकलिस्ट
  </h3>

  <div className="mt-3 flex flex-wrap gap-2">
    {(
      CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[
        item.workScope || 'FULL_PROJECT'
      ] || []
    ).map((requiredProof) => {
      const uploaded = (proofs[item.id] || []).some(
  (proof) =>
    proof.proofType === requiredProof &&
    !proof.isHidden,
);

      return (
        <span
          key={requiredProof}
          className={`rounded-full px-3 py-1 text-xs font-semibold ${
            uploaded
              ? 'bg-green-100 text-green-700'
              : 'bg-red-100 text-red-700'
          }`}
        >
          {uploaded ? '✓' : '✗'}{' '}
          {getHindiProof(requiredProof)}
        </span>
      );
    })}
  </div>

  <h3 className="mt-5 font-bold text-gray-800">
    GPS वाली फोटो अपलोड करें
  </h3>

  {(() => {
  const works =
    slaSummaries[item.id]?.batches.flatMap(
      (batch) => batch.works,
    ) || [];

  if (!works.length) return null;

  const availableWorks = works.filter((work) =>
  ['RUNNING', 'PAUSED', 'COMPLETED'].includes(work.status),
);

  return (
    <div className="mt-3">
      <label className="mb-2 block text-sm font-semibold text-gray-700">
        यह फोटो किस काम की है?
      </label>

      <select
        value={selectedSlaWork[item.id] || ''}
        onChange={(e) => {
  setSelectedSlaWork((prev) => ({
    ...prev,
    [item.id]: e.target.value,
  }));

  setProofType((prev) => ({
    ...prev,
    [item.id]: '',
  }));
}}
        className="w-full rounded-xl border border-gray-300 bg-white p-3"
      >
        <option value="">काम चुनें</option>

        {availableWorks.map((work) => (
          <option key={work.workId} value={work.workId}>
            {SLA_WORK_HINDI[work.workItem] ||
              work.workItem.replace(/_/g, ' ')}
          </option>
        ))}
      </select>

      <p className="mt-2 text-xs text-gray-500">
        जिस काम की फोटो अपलोड कर रहे हैं, वही काम चुनें।
पूरे हो चुके काम की अतिरिक्त या सही फोटो भी अपलोड
कर सकते हैं। इससे उसकी समय सीमा दोबारा शुरू नहीं होगी।
      </p>
    </div>
  );
})()}

  <div className="mt-3 grid gap-3 md:grid-cols-2">
    <select
      value={proofType[item.id] || ''}
      onChange={(e) =>
        setProofType((prev) => ({
          ...prev,
          [item.id]: e.target.value,
        }))
      }
      className="rounded-xl border p-3"
    >
      <option value="">फोटो का प्रकार चुनें</option>

{(() => {
  const selectedWorkId = Number(selectedSlaWork[item.id]);

  const selectedWork = slaSummaries[
    item.id
  ]?.batches
    .flatMap((batch) => batch.works)
    .find((work) => work.workId === selectedWorkId);

  const allowedProofs = selectedWork
    ? SLA_ALLOWED_PROOFS[selectedWork.workItem] || []
    : CONTRACTOR_REQUIRED_PROOFS_BY_SCOPE[
        item.workScope || 'FULL_PROJECT'
      ] || [];

  return allowedProofs.map((requiredProof) => (
    <option key={requiredProof} value={requiredProof}>
      {getHindiProof(requiredProof)}
    </option>
  ));
})()}
    </select>

    <input
      type="file"
      accept="image/*"
      multiple
      onChange={(e) =>
        setProofFiles((prev) => ({
          ...prev,
          [item.id]: Array.from(e.target.files || []),
        }))
      }
      className="rounded-xl border bg-white p-3"
    />

    <input
      placeholder="GPS पता / साइट नोट"
      value={gpsData[item.id]?.gpsAddress || ''}
      onChange={(e) =>
        setGpsData((prev) => ({
          ...prev,
          [item.id]: {
            ...(prev[item.id] || {}),
            gpsAddress: e.target.value,
          },
        }))
      }
      className="rounded-xl border p-3"
    />

    <input
      placeholder="फोटो टिप्पणी"
      value={proofRemarks[item.id] || ''}
      onChange={(e) =>
        setProofRemarks((prev) => ({
          ...prev,
          [item.id]: e.target.value,
        }))
      }
      className="rounded-xl border p-3"
    />
  </div>

  <div className="mt-3 flex flex-wrap gap-2">
    <button
      onClick={() => captureGps(item.id)}
      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
    >
      GPS कैप्चर करें
    </button>

    <button
      onClick={() => uploadContractorProofs(item)}
      disabled={uploadingProofId === item.id}
      className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:opacity-50"
    >
      {uploadingProofId === item.id
        ? 'अपलोड हो रहा है...'
        : 'फोटो अपलोड करें'}
    </button>
  </div>

  {gpsData[item.id]?.latitude && (
    <p className="mt-2 text-xs text-gray-500">
      GPS: {gpsData[item.id]?.latitude},{' '}
      {gpsData[item.id]?.longitude}
    </p>
  )}

  <div className="mt-5">
    <h4 className="font-semibold text-gray-800">
      अपलोड की गई फोटो
    </h4>

    {(proofs[item.id] || []).filter(
  (proof) => !proof.isHidden,
).length === 0 ? (
  <p className="mt-2 text-sm text-gray-500">
    अभी कोई फोटो अपलोड नहीं हुई है।
  </p>
) : (
  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {(proofs[item.id] || [])
      .filter(
        (proof) => !proof.isHidden,
      )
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
                alt={
                  proof.proofType ||
                  'Proof'
                }
                className="aspect-[4/3] w-full rounded-lg bg-gray-100 object-cover"
              />
            </a>
          )}

          <p className="mt-2 break-words text-xs font-semibold text-gray-700">
            {getHindiProof(
              proof.proofType ||
                'OTHER',
            )}
          </p>

          <p className="text-xs text-gray-500">
            By:{' '}
            {proof.uploadedByName ||
              '-'}
          </p>

          {proof.latitude &&
            proof.longitude && (
              <p className="break-words text-xs text-gray-500">
                GPS: {proof.latitude},{' '}
                {proof.longitude}
              </p>
            )}

          <div className="mt-3 border-t pt-3">
            <p className="mb-2 text-xs font-semibold text-gray-600">
              गलत फोटो है? नई सही फोटो चुनकर बदलें।
            </p>

            <p className="mb-2 text-xs text-gray-500">
  फोटो बदलने पर नई फोटो उसी काम और उसी फोटो के
  प्रकार में सेव होगी। दोबारा काम चुनने की जरूरत नहीं है।
</p>

            <input
              type="file"
              accept="image/*"
              onChange={(e) =>
                setReplacementFiles(
                  (prev) => ({
                    ...prev,
                    [proof.id]:
                      e.target
                        .files?.[0] ||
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
                  proofActionId ===
                    proof.id ||
                  !replacementFiles[
                    proof.id
                  ]
                }
                className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                {proofActionId ===
                proof.id
                  ? 'कृपया प्रतीक्षा करें...'
                  : 'फोटो बदलें'}
              </button>

              <button
                type="button"
                onClick={() =>
                  hideContractorProof(
                    proof,
                  )
                }
                disabled={
                  proofActionId ===
                  proof.id
                }
                className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
              >
                फोटो हटाएं
              </button>
            </div>
          </div>
        </div>
      ))}
  </div>
)}
  </div>
</div>

<div className="mt-5 min-w-0 overflow-hidden rounded-xl border border-orange-200 bg-orange-50 p-3 sm:p-4">
  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
    <div>
      <h3 className="font-bold text-gray-800">
        बची हुई सामग्री
      </h3>

      <p className="mt-1 text-xs text-gray-600">
        साइट पर बची हुई सामग्री का विवरण और फोटो यहां जमा करें।
      </p>
    </div>

    <span className="w-fit rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
      {(remainingMaterials[item.id] || []).length} रिकॉर्ड
    </span>
  </div>

  <div className="mt-4 grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
    <textarea
      value={remainingMaterialNotes[item.id] || ''}
      onChange={(e) =>
        setRemainingMaterialNotes((prev) => ({
          ...prev,
          [item.id]: e.target.value,
        }))
      }
      placeholder="उदाहरण: 2 पाइप, वायर का बचा हुआ रोल, स्ट्रक्चर सामग्री आदि"
      rows={3}
      className="min-w-0 w-full rounded-xl border bg-white p-3 text-sm md:col-span-2"
    />

    <div className="min-w-0">
      <label className="mb-1 block text-xs font-semibold text-gray-700">
        सामग्री की फोटो
      </label>

      <input
        type="file"
        accept="image/*"
        multiple
        onChange={(e) =>
          setRemainingMaterialFiles((prev) => ({
            ...prev,
            [item.id]: Array.from(
              e.target.files || [],
            ),
          }))
        }
        className="block w-full min-w-0 rounded-xl border bg-white p-3 text-sm"
      />

      {(remainingMaterialFiles[item.id] || []).length > 0 && (
        <p className="mt-1 text-xs text-gray-500">
          {(remainingMaterialFiles[item.id] || []).length}{' '}
          फोटो चुनी गई
        </p>
      )}
    </div>

    <div className="min-w-0 rounded-xl border bg-white p-3">
      <p className="text-xs font-semibold text-gray-700">
        GPS लोकेशन
      </p>

      {gpsData[item.id]?.latitude &&
      gpsData[item.id]?.longitude ? (
        <>
          <p className="mt-1 break-words text-xs text-green-700">
            GPS उपलब्ध है
          </p>

          <p className="mt-1 break-words text-xs text-gray-500">
            {gpsData[item.id]?.latitude},{' '}
            {gpsData[item.id]?.longitude}
          </p>

          {gpsData[item.id]?.gpsAddress && (
            <p className="mt-1 break-words text-xs text-gray-500">
              {gpsData[item.id]?.gpsAddress}
            </p>
          )}
        </>
      ) : (
        <p className="mt-1 text-xs text-gray-500">
          GPS वैकल्पिक है। जरूरत हो तो नीचे से कैप्चर करें।
        </p>
      )}
    </div>
  </div>

  <div className="mt-3 flex flex-wrap gap-2">
    <button
      type="button"
      onClick={() => captureGps(item.id)}
      className="rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
    >
      GPS कैप्चर करें
    </button>

    <button
      type="button"
      onClick={() => submitRemainingMaterial(item)}
      disabled={
        uploadingRemainingMaterialId === item.id
      }
      className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
    >
      {uploadingRemainingMaterialId === item.id
        ? 'जमा हो रहा है...'
        : 'बची हुई सामग्री जमा करें'}
    </button>
  </div>

  <div className="mt-5 border-t border-orange-200 pt-4">
    <h4 className="font-semibold text-gray-800">
      पहले जमा की गई सामग्री
    </h4>

    {(remainingMaterials[item.id] || []).length === 0 ? (
      <p className="mt-2 text-sm text-gray-500">
        अभी कोई बची हुई सामग्री जमा नहीं की गई है।
      </p>
    ) : (
      <div className="mt-3 space-y-3">
        {(remainingMaterials[item.id] || []).map(
          (material) => (
            <div
              key={material.id}
              className="min-w-0 overflow-hidden rounded-xl border bg-white p-3"
            >
              <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
                <p className="break-words text-sm font-semibold text-gray-800">
                  {material.notes}
                </p>

                <span className="shrink-0 text-xs text-gray-500">
                  {material.createdAt
                    ? new Date(
                        material.createdAt,
                      ).toLocaleString('en-IN')
                    : '-'}
                </span>
              </div>

              {material.reportedByName && (
                <p className="mt-1 text-xs text-gray-500">
                  जमा किया:{' '}
                  {material.reportedByName}
                </p>
              )}

              {material.gpsAddress && (
                <p className="mt-1 break-words text-xs text-gray-500">
                  GPS पता: {material.gpsAddress}
                </p>
              )}

              {material.latitude &&
                material.longitude && (
                  <p className="mt-1 break-words text-xs text-gray-500">
                    GPS: {material.latitude},{' '}
                    {material.longitude}
                  </p>
                )}

              {Array.isArray(material.photoUrls) &&
                material.photoUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {material.photoUrls.map(
                      (photoUrl, index) => (
                        <a
                          key={`${material.id}-${index}`}
                          href={photoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block min-w-0"
                        >
                          <img
                            src={photoUrl}
                            alt={`बची हुई सामग्री फोटो ${
                              index + 1
                            }`}
                            className="aspect-square w-full rounded-lg bg-gray-100 object-cover"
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
</div>

<div className="mt-5 rounded-xl border bg-white p-4">
  <h3 className="font-bold text-gray-800">
    कॉन्ट्रैक्टर कार्य टिप्पणी
  </h3>

  <textarea
    placeholder="अपडेट / फोटो बाकी होने का कारण / साइट समस्या लिखें"
    value={commentText[item.id] || ''}
    onChange={(e) =>
      setCommentText((prev) => ({
        ...prev,
        [item.id]: e.target.value,
      }))
    }
    className="mt-3 w-full rounded-xl border p-3"
    rows={3}
  />

  <div className="mt-3 flex flex-wrap gap-2">
    <button
      onClick={() => submitComment(item, 'GENERAL')}
      disabled={commentLoadingId === item.id}
      className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
    >
      टिप्पणी जोड़ें
    </button>

    <button
      onClick={() =>
        submitComment(item, 'PENDING_PROOF_REASON')
      }
      disabled={commentLoadingId === item.id}
      className="rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
    >
      फोटो बाकी होने का कारण जोड़ें
    </button>
  </div>

  <div className="mt-5 space-y-3">
    {(!comments[item.id] ||
      comments[item.id].length === 0) ? (
      <p className="text-sm text-gray-500">
        अभी कोई टिप्पणी नहीं है।
      </p>
    ) : (
      comments[item.id].map((comment) => (
        <div
          key={comment.id}
          className="rounded-xl bg-gray-50 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-800">
              {comment.createdByName || 'User'}
            </p>

            <span className="rounded-full bg-gray-200 px-2 py-1 text-xs font-semibold text-gray-700">
              {(comment.commentType || 'GENERAL').replaceAll(
                '_',
                ' ',
              )}
            </span>
          </div>

          <p className="mt-1 text-xs text-gray-500">
            {comment.createdByRole || '-'} ·{' '}
            {comment.createdAt
              ? new Date(comment.createdAt).toLocaleString(
                  'en-IN',
                )
              : '-'}
          </p>

          <p className="mt-2 text-sm text-gray-700">
            {comment.comment}
          </p>
        </div>
      ))
    )}
  </div>
</div>

<div className="mt-5 rounded-xl border border-green-200 bg-green-50 p-4">
  <h3 className="font-bold text-gray-800">
    सफाई कार्य
  </h3>

  {cleaningAssignments
    .filter(
      (cleaning) =>
        Number(cleaning.projectId) ===
        Number(item.projectId),
    )
    .map((cleaning) => (
      <div
        key={cleaning.id}
        className="mt-3 rounded-xl border bg-white p-3"
      >
        <p className="font-semibold text-gray-800">
          सफाई की तारीख:{' '}
          {cleaning.cleaningDate || '-'}
        </p>

        <p className="text-sm text-gray-600">
          समय: {cleaning.cleaningTime || '-'}
        </p>

        <p className="text-sm text-gray-600">
          स्थिति: {cleaning.status || '-'}
        </p>

        <textarea
          placeholder="काम पूरा होने की टिप्पणी"
          value={cleaningRemarks[cleaning.id] || ''}
          onChange={(e) =>
            setCleaningRemarks((prev) => ({
              ...prev,
              [cleaning.id]: e.target.value,
            }))
          }
          className="mt-3 w-full rounded-xl border p-3"
          rows={2}
        />

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            onClick={() =>
              updateCleaningStatus(
                cleaning.id,
                'IN_PROGRESS',
              )
            }
            disabled={
              cleaningUpdatingId === cleaning.id
            }
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            सफाई शुरू करें
          </button>

          <button
            onClick={() =>
              updateCleaningStatus(
                cleaning.id,
                'COMPLETED',
              )
            }
            disabled={
              cleaningUpdatingId === cleaning.id
            }
            className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white"
          >
            सफाई पूर्ण करें
          </button>
        </div>
      </div>
    ))}
</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function WorkCalendarCard({
  title,
  subtitle,
  status,
  href,
}: {
  title: string;
  subtitle?: string;
  status?: string;
  href: string;
}) {
  return (
    <div className="rounded-xl border bg-gray-50 p-3">
      <p className="font-bold text-gray-800">{title}</p>
      <p className="text-sm text-gray-600">{subtitle || '-'}</p>
      <p className="text-sm text-gray-600">
        स्थिति: {String(status || '-').replaceAll('_', ' ')}
      </p>
    </div>
  );
}

function PostponeBox({
  formKey,
  value,
  setPostponeForm,
  onSubmit,
}: {
  formKey: string;
  value?: {
    requestedDate: string;
    requestedTime: string;
    reason: string;
  };
  setPostponeForm: React.Dispatch<
    React.SetStateAction<Record<string, {
      requestedDate: string;
      requestedTime: string;
      reason: string;
    }>>
  >;
  onSubmit: () => void;
}) {
  return (
    <div className="mt-4 rounded-xl border bg-amber-50 p-3">
      <p className="font-semibold text-gray-800">
        तारीख बदलने का अनुरोध
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <DatePicker
            label="नई तारीख"
            value={
              value?.requestedDate
                ? dayjs(value.requestedDate)
                : null
            }
            onChange={(date) =>
              setPostponeForm((prev) => ({
                ...prev,
                [formKey]: {
                  requestedDate: date
                    ? date.format('YYYY-MM-DD')
                    : '',
                  requestedTime: prev[formKey]?.requestedTime || '',
                  reason: prev[formKey]?.reason || '',
                },
              }))
            }
          />
        </LocalizationProvider>

        <LocalizationProvider dateAdapter={AdapterDayjs}>
          <MobileTimePicker
            label="नया समय"
            ampm
            ampmInClock
            value={
              value?.requestedTime
                ? dayjs(`2026-01-01T${value.requestedTime}`)
                : null
            }
            onChange={(time) =>
              setPostponeForm((prev) => ({
                ...prev,
                [formKey]: {
                  requestedDate: prev[formKey]?.requestedDate || '',
                  requestedTime: time ? time.format('HH:mm') : '',
                  reason: prev[formKey]?.reason || '',
                },
              }))
            }
          />
        </LocalizationProvider>

        <input
          placeholder="कारण"
          value={value?.reason || ''}
          onChange={(e) =>
            setPostponeForm((prev) => ({
              ...prev,
              [formKey]: {
                requestedDate: prev[formKey]?.requestedDate || '',
                requestedTime: prev[formKey]?.requestedTime || '',
                reason: e.target.value,
              },
            }))
          }
          className="rounded-xl border p-3"
        />
      </div>

      <button
        onClick={onSubmit}
        className="mt-3 rounded-xl bg-amber-600 px-4 py-2 text-sm font-semibold text-white"
      >
        अनुमति के लिए भेजें
      </button>
    </div>
  );
}