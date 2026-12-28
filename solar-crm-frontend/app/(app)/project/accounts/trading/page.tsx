'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import ComplaintResolutionFeedback, {
  FEEDBACK_FILTER_OPTIONS,
} from '@/components/ComplaintResolutionFeedback';
import { uploadPreparedFile } from '@/app/utils/fileUpload';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { MobileTimePicker } from '@mui/x-date-pickers/MobileTimePicker';
import dayjs, { Dayjs } from 'dayjs';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

type Dealer = {
  id: number;
  vendorName?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  gstNumber?: string;
  address?: string;
  city?: string;
  state?: string;
  openingBalance?: number;
  remarks?: string;
  isActive?: boolean;

  referredByType?: string | null;
  referredByStaffId?: number | null;
  referredByStaffName?: string | null;
  referredByStaffRole?: string | null;
  referredByExternalName?: string | null;
  referredByExternalPhone?: string | null;
};

type TradingDealerOption = {
  id: number;
  name: string;
  firmName?: string;
  contactPerson?: string;
  phone?: string;
  city?: string;
};

type ReferralStaffOption = {
  id: number;
  fullName: string;
  mobile?: string;
  role?: string;
};

type CatalogItem = {
  id: number;
  name?: string;
  category?: string;
  dealerCategory?: string;
  brand?: string;
  unit?: string;
  hsnCode?: string;
  vendorPreferredName?: string;

  rate?: number;
  gstPercent?: number;

  sellingRate?: number;
  sellingRateWithGst?: number;

  availableQuantity?: number;
};

type DealerOrder = {
  id: number;
  orderNumber?: string;
  dealerName?: string;
  dealerPhone?: string;
  branchName?: string;
  status?: string;
  paymentType?: string;
  totalAmount?: number;
  paidAmount?: number;
  pendingAmount?: number;
  expectedDeliveryAt?: string;
  isHidden?: boolean;
  createdAt?: string;
};

type DealerNotification = {
  id: number;
  dealerName?: string;
  title?: string;
  message?: string;
  notificationType?: string;
  status?: string;
  createdAt?: string;
};

type DealerAnnouncement = {
  id: number;
  title?: string;
  message?: string;
  audienceType?: string;
  specificDealerIds?: number[] | null;
  popupRequired?: boolean;
  pushRequired?: boolean;
  publishType?: string;
  publishAt?: string | null;
  publishedAt?: string | null;
  expiresAt?: string | null;
  isActive?: boolean;
  isHidden?: boolean;
  createdByName?: string | null;
  createdAt?: string;
};

type PortalDealerOption = {
  id: number;
  dealerName?: string;
  firmName?: string;
  phone?: string;
  city?: string;
  branchName?: string;
  status?: string;
};

type DealerMonthlyRequirement = {
  id: number;
  dealerName?: string;
  materialName?: string;
  category?: string;
  brand?: string;
  unit?: string;
  requirementMonth?: string;
  expectedQuantity?: number;
  remarks?: string;
  isHidden?: boolean;
};

type CreditReminder = DealerOrder & {
  creditDueDate?: string;
};

type OrderItemRow = {
  materialId: string;
  quantity: string;
  discountAmount: string;
  remarks: string;
};

function money(value?: number) {
  return `₹${Number(value || 0).toLocaleString('en-IN')}`;
}

const compressDealerOrderDocumentImage = async (
  file: File,
): Promise<File> => {
  if (!file.type.startsWith('image/')) {
    return file;
  }

  if (file.size <= 1024 * 1024) {
    return file;
  }

  return new Promise((resolve) => {
    const image = new Image();

    const objectUrl =
      URL.createObjectURL(file);

    image.onload = () => {
      const maxWidth = 1600;

      const scale = Math.min(
        1,
        maxWidth / image.width,
      );

      const canvas =
        document.createElement('canvas');

      canvas.width = Math.round(
        image.width * scale,
      );

      canvas.height = Math.round(
        image.height * scale,
      );

      const context =
        canvas.getContext('2d');

      if (!context) {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
        return;
      }

      context.drawImage(
        image,
        0,
        0,
        canvas.width,
        canvas.height,
      );

      canvas.toBlob(
        (blob) => {
          URL.revokeObjectURL(objectUrl);

          if (!blob) {
            resolve(file);
            return;
          }

          const safeName =
            file.name.replace(
              /\.(png|jpg|jpeg|webp)$/i,
              '.jpg',
            );

          resolve(
            new File(
              [blob],
              safeName,
              {
                type: 'image/jpeg',
                lastModified: Date.now(),
              },
            ),
          );
        },
        'image/jpeg',
        0.78,
      );
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    image.src = objectUrl;
  });
};

const emptyDealerForm = {
  vendorName: '',
  contactPerson: '',
  phone: '',
  email: '',
  gstNumber: '',
  address: '',
  city: '',
  state: '',
  openingBalance: '',
  remarks: '',

  referredByType: '',
  referredByStaffId: '',
  referredByStaffName: '',
  referredByStaffRole: '',
  referredByExternalName: '',
  referredByExternalPhone: '',
};

export default function TradingAccountPage() {
  const [canManageDealerAnnouncements, setCanManageDealerAnnouncements] =
    useState(false);

  useEffect(() => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;

      const payload = JSON.parse(
        atob(
          (token.split('.')[1] || '')
            .replace(/-/g, '+')
            .replace(/_/g, '/')
        )
      );

      const rawRoles = payload.roles ?? payload.role ?? [];
      const roles = Array.isArray(rawRoles)
        ? rawRoles
        : String(rawRoles).split(',');

      setCanManageDealerAnnouncements(
        roles.some((role: string) => role.trim() === 'OWNER')
      );
    } catch {
      setCanManageDealerAnnouncements(false);
    }
  }, []);

  const [activeTab, setActiveTab] =
    useState<
      | 'dealers'
      | 'catalog'
      | 'orders'
      | 'notifications'
      | 'monthly'
      | 'credit'
      | 'ledger'
      | 'complaints'
    >('dealers');

  const [dealers, setDealers] = useState<Dealer[]>([]);
  const [
  orderDealerSearch,
  setOrderDealerSearch,
] = useState('');

const [
  orderDealerOptions,
  setOrderDealerOptions,
] = useState<TradingDealerOption[]>([]);

const [
  orderDealerLoading,
  setOrderDealerLoading,
] = useState(false);

const [
  orderDealerDropdownOpen,
  setOrderDealerDropdownOpen,
] = useState(false);

const [
  selectedOrderDealer,
  setSelectedOrderDealer,
] = useState<TradingDealerOption | null>(null);

const [
  referralStaffSearch,
  setReferralStaffSearch,
] = useState('');

const [
  referralStaffOptions,
  setReferralStaffOptions,
] = useState<ReferralStaffOption[]>([]);

const [
  referralStaffLoading,
  setReferralStaffLoading,
] = useState(false);

const [
  referralStaffDropdownOpen,
  setReferralStaffDropdownOpen,
] = useState(false);

const [catalog, setCatalog] =
  useState<CatalogItem[]>([]);

/*
 * Full active Material Master list used only
 * by Create Dealer Order.
 *
 * Do not use the paginated catalog array for
 * order material selection.
 */
const [orderMaterials, setOrderMaterials] =
  useState<CatalogItem[]>([]);

const [orders, setOrders] =
  useState<
    (DealerOrder & {
      dealerFeedback?: DealerOrderFeedbackView | null;
      dealerFeedbackStatus?: string;
    })[]
  >([]);

  const [analytics, setAnalytics] = useState({
    totalOrders: 0,
    totalSales: 0,
    totalPaid: 0,
    totalPending: 0,
    overdueCreditOrders: 0,
  });

  const [notifications, setNotifications] = useState<DealerNotification[]>([]);

  const [
  dealerAnnouncements,
  setDealerAnnouncements,
] = useState<DealerAnnouncement[]>([]);

const [
  dealerAnnouncementPage,
  setDealerAnnouncementPage,
] = useState(1);

const [
  dealerAnnouncementTotalPages,
  setDealerAnnouncementTotalPages,
] = useState(1);

const [
  showHiddenDealerAnnouncements,
  setShowHiddenDealerAnnouncements,
] = useState(false);
const [monthlyRequirements, setMonthlyRequirements] = useState<DealerMonthlyRequirement[]>([]);
const [creditReminders, setCreditReminders] = useState<CreditReminder[]>([]);
const [dealerLedger, setDealerLedger] = useState<any>(null);
const [ledgerDealerId, setLedgerDealerId] = useState('');

const [
  ledgerDealerOptions,
  setLedgerDealerOptions,
] = useState<Dealer[]>([]);

const [
  announcementDealerOptions,
  setAnnouncementDealerOptions,
] = useState<PortalDealerOption[]>(
  [],
);

const [
  selectedDealerIdsForCsv,
  setSelectedDealerIdsForCsv,
] = useState<number[]>([]);

const [dealerComplaints, setDealerComplaints] = useState<any[]>([]);
const [complaintPage, setComplaintPage] = useState(1);
const [
  complaintDealerId,
  setComplaintDealerId,
] = useState('');

const [
  complaintCity,
  setComplaintCity,
] = useState('');
const [complaintTotalPages, setComplaintTotalPages] = useState(1);
const [complaintStatus, setComplaintStatus] = useState('');
const [complaintFeedbackStatus, setComplaintFeedbackStatus] = useState('');

const [notificationPage, setNotificationPage] = useState(1);
const [notificationTotalPages, setNotificationTotalPages] = useState(1);

const [monthlyPage, setMonthlyPage] = useState(1);
const [monthlyTotalPages, setMonthlyTotalPages] = useState(1);
const [showHiddenMonthly, setShowHiddenMonthly] = useState(false);

const [notificationForm, setNotificationForm] = useState({
  dealerId: '',
  title: '',
  message: '',
  notificationType: 'GENERAL',
});

const emptyDealerAnnouncementForm = {
  title: '',
  message: '',

  audienceType:
    'ALL_DEALERS',

  specificDealerIds:
    [] as number[],

  popupRequired: true,
  pushRequired: true,

  publishType: 'NOW',

  publishAt: '',
};

const [
  dealerAnnouncementForm,
  setDealerAnnouncementForm,
] = useState(
  emptyDealerAnnouncementForm,
);

const [
  editingDealerAnnouncementId,
  setEditingDealerAnnouncementId,
] = useState<number | null>(
  null,
);

const [
  dealerAnnouncementSaving,
  setDealerAnnouncementSaving,
] = useState(false);

const [monthlyForm, setMonthlyForm] = useState({
  dealerId: '',
  materialId: '',
  requirementMonth: '',
  expectedQuantity: '',
  remarks: '',
});

const [
  monthlyMaterialSearch,
  setMonthlyMaterialSearch,
] = useState('');

const [
  monthlyMaterialSearchOpen,
  setMonthlyMaterialSearchOpen,
] = useState(false);

const [
  monthlyDealerSearch,
  setMonthlyDealerSearch,
] = useState('');

const [
  monthlyDealerOptions,
  setMonthlyDealerOptions,
] = useState<TradingDealerOption[]>([]);

const [
  monthlyDealerLoading,
  setMonthlyDealerLoading,
] = useState(false);

const [
  monthlyDealerDropdownOpen,
  setMonthlyDealerDropdownOpen,
] = useState(false);

const [
  selectedMonthlyDealer,
  setSelectedMonthlyDealer,
] =
  useState<TradingDealerOption | null>(null);

  const [loading, setLoading] = useState(false);

  const [dealerSearch, setDealerSearch] = useState('');
  const [dealerBranch, setDealerBranch] = useState('');
  const [showHiddenDealers, setShowHiddenDealers] = useState(false);
  const [dealerPage, setDealerPage] = useState(1);
  const [dealerTotalPages, setDealerTotalPages] = useState(1);

  const [catalogSearch, setCatalogSearch] = useState('');
  const [catalogPage, setCatalogPage] = useState(1);
  const [catalogTotalPages, setCatalogTotalPages] = useState(1);

  const [orderSearch, setOrderSearch] = useState('');
  const [dealerFeedbackFilter, setDealerFeedbackFilter] =
    useState('ALL');
  const [statusFilter, setStatusFilter] = useState('');
  const [showHiddenOrders, setShowHiddenOrders] = useState(false);
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);

  const [editingDealerId, setEditingDealerId] = useState<number | null>(null);
  const [dealerForm, setDealerForm] = useState(emptyDealerForm);
  const [passwordModalDealer, setPasswordModalDealer] = useState<Dealer | null>(null);
const [newPortalPassword, setNewPortalPassword] = useState('');
const [confirmPortalPassword, setConfirmPortalPassword] = useState('');
const [passwordSaving, setPasswordSaving] = useState(false);
const [showPortalPassword, setShowPortalPassword] = useState(false);

    const [orderForm, setOrderForm] = useState({
    dealerId: '',
    paymentType: 'CASH',
    creditDueDate: '',
    expectedDeliveryAt: '',
    assignedStaffName: '',
    assignedStaffPhone: '',
    remarks: '',

    referredByType: '',
    referredByStaffId: '',
    referredByStaffName: '',
    referredByStaffRole: '',
    referredByExternalName: '',
    referredByExternalPhone: '',
  });

  const [orderRows, setOrderRows] = useState<OrderItemRow[]>([
    { materialId: '', quantity: '', discountAmount: '0', remarks: '' },
  ]);

  const [orderMaterialSearches, setOrderMaterialSearches] =
  useState<Record<number, string>>({});

const [openMaterialSearchIndex, setOpenMaterialSearchIndex] =
  useState<number | null>(null);

  const [selectedOrder, setSelectedOrder] = useState<any>(null);

  const [
  editingOrderReferral,
  setEditingOrderReferral,
] = useState(false);

const [
  orderReferralForm,
  setOrderReferralForm,
] = useState({
  referredByType: '',
  referredByStaffId: '',
  referredByStaffName: '',
  referredByStaffRole: '',
  referredByExternalName: '',
  referredByExternalPhone: '',
});
  const [selectedOrderInvoices, setSelectedOrderInvoices] =
  useState<any>(null);

  const [
  dealerOrderDocuments,
  setDealerOrderDocuments,
] = useState<any[]>([]);

const [
  dealerOrderDocumentsLoading,
  setDealerOrderDocumentsLoading,
] = useState(false);

const [
  dealerOrderDocumentUploading,
  setDealerOrderDocumentUploading,
] = useState(false);

const [
  dealerOrderDocumentFiles,
  setDealerOrderDocumentFiles,
] = useState<File[]>([]);

const [
  editingDealerOrderDocumentId,
  setEditingDealerOrderDocumentId,
] = useState<number | null>(null);

const [
  showHiddenDealerOrderDocuments,
  setShowHiddenDealerOrderDocuments,
] = useState(false);

const [
  dealerOrderDocumentForm,
  setDealerOrderDocumentForm,
] = useState({
  title: '',
  category: '',
  documentType: '',
  tags: '',
  remarks: '',
});

const [
  dealerOrderDocumentTitleSuggestions,
  setDealerOrderDocumentTitleSuggestions,
] = useState<string[]>([]);

const [
  dealerOrderDocumentCategorySuggestions,
  setDealerOrderDocumentCategorySuggestions,
] = useState<string[]>([]);

const [
  dealerOrderDocumentTypeSuggestions,
  setDealerOrderDocumentTypeSuggestions,
] = useState<string[]>([]);

const [
  dealerOrderDocumentTagSuggestions,
  setDealerOrderDocumentTagSuggestions,
] = useState<string[]>([]);

  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMode: 'ONLINE',
    transactionId: '',
    receiptUrl: '',
    remarks: '',
  });

  const [paymentReceiptFile, setPaymentReceiptFile] =
  useState<File | null>(null);
const [paymentReceiptUploading, setPaymentReceiptUploading] =
  useState(false);

  const [commentText, setCommentText] = useState('');
  const [adminStatus, setAdminStatus] = useState('');
  const [adminExpectedDeliveryAt, setAdminExpectedDeliveryAt] = useState('');
  const [adminRemarks, setAdminRemarks] = useState('');
const [deliveryDistanceKm, setDeliveryDistanceKm] = useState('');
const [deliverySaving, setDeliverySaving] = useState(false);
const [finalInvoiceModalOpen, setFinalInvoiceModalOpen] = useState(false);

const [finalInvoiceGenerating, setFinalInvoiceGenerating] = useState(false);

const finalInvoiceSubmissionLock = useRef(false);

const [finalInvoiceForm, setFinalInvoiceForm] = useState({
  invoiceNumber: '',
  invoiceDiscountAmount: '',
  invoiceRemarks: '',
});

  const headers = () => {
    const token = localStorage.getItem('token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  const fetchAnnouncementDealerOptions =
  async () => {
    try {
      const firstResponse =
        await axios.get(
          `${API_BASE_URL}/dealer`,
          {
            params: {
              page: 1,
              limit: 100,
            },

            headers:
              headers(),
          },
        );

      const allDealers: PortalDealerOption[] =
        Array.isArray(
          firstResponse.data?.data,
        )
          ? [
              ...firstResponse.data.data,
            ]
          : [];

      const totalPages =
        Math.max(
          Number(
            firstResponse.data
              ?.totalPages || 1,
          ),
          1,
        );

      for (
        let page = 2;
        page <= totalPages;
        page += 1
      ) {
        const response =
          await axios.get(
            `${API_BASE_URL}/dealer`,
            {
              params: {
                page,
                limit: 100,
              },

              headers:
                headers(),
            },
          );

        if (
          Array.isArray(
            response.data?.data,
          )
        ) {
          allDealers.push(
            ...response.data.data,
          );
        }
      }

      setAnnouncementDealerOptions(
        allDealers,
      );
    } catch (error) {
      console.error(
        'Failed to load dealer announcement options',
        error,
      );
    }
  };

  const fetchDealers = async () => {
    const res = await axios.get(`${API_BASE_URL}/project/dealer/list`, {
      params: {
        search: dealerSearch,
        branch: dealerBranch,
        showHidden: showHiddenDealers,
        page: dealerPage,
        limit: 20,
      },
      headers: headers(),
    });

    setDealers(res.data?.data || []);
    setDealerTotalPages(res.data?.totalPages || 1);
  };

  const searchOrderDealers = async (
  search = '',
) => {
  try {
    setOrderDealerLoading(true);

    const res = await axios.get(
      `${API_BASE_URL}/project/trading/dealer-search`,
      {
        params: {
          search:
            search.trim() || undefined,
        },
        headers: headers(),
      },
    );

    setOrderDealerOptions(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  } catch (error) {
    console.error(
      'Failed to search dealers:',
      error,
    );

    setOrderDealerOptions([]);
  } finally {
    setOrderDealerLoading(false);
  }
};

const searchMonthlyDealers = async (
  search = '',
) => {
  try {
    setMonthlyDealerLoading(true);

    const res = await axios.get(
      `${API_BASE_URL}/project/trading/dealer-search`,
      {
        params: {
          search:
            search.trim() || undefined,
        },
        headers: headers(),
      },
    );

    setMonthlyDealerOptions(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  } catch (error) {
    console.error(
      'Failed to search monthly requirement dealers:',
      error,
    );

    setMonthlyDealerOptions([]);
  } finally {
    setMonthlyDealerLoading(false);
  }
};

const searchReferralStaff = async (
  search = '',
) => {
  try {
    setReferralStaffLoading(true);

    const res = await axios.get(
      `${API_BASE_URL}/project/trading/referral-staff`,
      {
        params: {
          search:
            search.trim() || undefined,
        },
        headers: headers(),
      },
    );

    setReferralStaffOptions(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  } catch (error) {
    console.error(
      'Failed to search referral staff:',
      error,
    );

    setReferralStaffOptions([]);
  } finally {
    setReferralStaffLoading(false);
  }
};

  const fetchCatalog = async () => {
    const res = await axios.get(`${API_BASE_URL}/project/dealer/catalog`, {
      params: {
        search: catalogSearch,
        page: catalogPage,
        limit: 20,
      },
      headers: headers(),
    });

    setCatalog(res.data?.data || []);
    setCatalogTotalPages(res.data?.totalPages || 1);
  };

  const fetchOrderMaterials = async () => {
  const res = await axios.get(
    `${API_BASE_URL}/project/material-master`,
    {
      params: {
        activeOnly: 'true',
      },
      headers: headers(),
    },
  );

  const rawMaterials = Array.isArray(res.data)
    ? res.data
    : [];

  const preparedMaterials: CatalogItem[] =
    rawMaterials.map((material: any) => {
      /*
       * Dealer-order backend uses:
       * sellingRate || rate
       *
       * Match that rule here so frontend preview
       * stays consistent with order creation.
       */
      const sellingRate = Number(
        material.sellingRate ||
          material.rate ||
          0,
      );

      const gstPercent = Number(
        material.gstPercent || 0,
      );

      const sellingRateWithGst =
        sellingRate +
        (sellingRate * gstPercent) / 100;

      return {
        id: Number(material.id),

        name: material.name || '',
        category: material.category || '',
        dealerCategory:
          material.dealerCategory || '',
        brand: material.brand || '',
        unit: material.unit || '',
        hsnCode: material.hsnCode || '',
        vendorPreferredName:
          material.vendorPreferredName || '',

        rate: Number(material.rate || 0),
        gstPercent,

        sellingRate,
        sellingRateWithGst,
      };
    });

  preparedMaterials.sort((a, b) =>
    String(a.name || '').localeCompare(
      String(b.name || ''),
    ),
  );

  setOrderMaterials(preparedMaterials);
};

  const fetchOrders = async (overrides?: {
    search?: string;
    status?: string;
    feedbackStatus?: string;
    showHidden?: boolean;
    page?: number;
  }) => {
    const res = await axios.get(`${API_BASE_URL}/project/dealer-orders`, {
      params: {
        search: overrides?.search ?? orderSearch,
        status: overrides?.status ?? statusFilter,
        feedbackStatus: overrides?.feedbackStatus ?? dealerFeedbackFilter,
        showHidden: overrides?.showHidden ?? showHiddenOrders,
        page: overrides?.page ?? orderPage,
        limit: 20,
      },
      headers: headers(),
    });

    setOrders(res.data?.data || []);
    setOrderTotalPages(res.data?.totalPages || 1);
  };

  const fetchAnalytics = async () => {
    const res = await axios.get(`${API_BASE_URL}/project/dealer-analytics`, {
      headers: headers(),
    });
    setAnalytics(res.data || {});
  };

  const fetchNotifications = async () => {
  const res = await axios.get(`${API_BASE_URL}/project/dealer-notifications`, {
    params: {
      page: notificationPage,
      limit: 20,
    },
    headers: headers(),
  });

  setNotifications(res.data?.data || []);
  setNotificationTotalPages(res.data?.totalPages || 1);
};

const fetchDealerAnnouncements =
  async () => {
    const res =
      await axios.get(
        `${API_BASE_URL}/dealer/announcements`,
        {
          params: {
            page:
              dealerAnnouncementPage,

            limit: 20,

            showHidden:
              showHiddenDealerAnnouncements,
          },

          headers:
            headers(),
        },
      );

    setDealerAnnouncements(
      res.data?.data || [],
    );

    setDealerAnnouncementTotalPages(
      res.data?.totalPages || 1,
    );
  };

const fetchMonthlyRequirements = async () => {
  const res = await axios.get(`${API_BASE_URL}/project/dealer-monthly-requirements`, {
    params: {
      page: monthlyPage,
      limit: 20,
      showHidden: showHiddenMonthly,
    },
    headers: headers(),
  });

  setMonthlyRequirements(res.data?.data || []);
  setMonthlyTotalPages(res.data?.totalPages || 1);
};

const fetchDealerComplaints = async () => {
  const res = await axios.get(
    `${API_BASE_URL}/dealer/complaints`,
    {
      params: {
        page: complaintPage,
        limit: 20,

        status:
          complaintStatus ||
          undefined,

        feedbackStatus:
          complaintFeedbackStatus ||
          undefined,

        dealerId:
          complaintDealerId ||
          undefined,

        city:
          complaintCity ||
          undefined,
      },

      headers: headers(),
    },
  );

  setDealerComplaints(
    res.data?.data || [],
  );

  setComplaintTotalPages(
    res.data?.totalPages || 1,
  );
};

const fetchCreditReminders = async () => {
  const res = await axios.get(`${API_BASE_URL}/project/dealer-credit-reminders`, {
    headers: headers(),
  });

  setCreditReminders(res.data?.data || []);
};

const fetchDealerLedger = async () => {
  if (!ledgerDealerId) {
    setDealerLedger(null);
    return;
  }

  const res = await axios.get(`${API_BASE_URL}/project/dealer-ledger-history`, {
    params: {
      dealerId: ledgerDealerId,
    },
    headers: headers(),
  });

  setDealerLedger(res.data || null);
};

const fetchAllDealerOptionsForLedger =
  async () => {
    try {
      const firstResponse =
        await axios.get(
          `${API_BASE_URL}/project/dealer/list`,
          {
            params: {
              page: 1,
              limit: 100,
              search: '',
              branch: '',
              showHidden: false,
            },

            headers:
              headers(),
          },
        );

      const allDealers: Dealer[] =
        Array.isArray(
          firstResponse.data?.data,
        )
          ? [
              ...firstResponse.data.data,
            ]
          : [];

      const totalPages =
        Math.max(
          Number(
            firstResponse.data
              ?.totalPages || 1,
          ),
          1,
        );

      for (
        let page = 2;
        page <= totalPages;
        page += 1
      ) {
        const response =
          await axios.get(
            `${API_BASE_URL}/project/dealer/list`,
            {
              params: {
                page,
                limit: 100,
                search: '',
                branch: '',
                showHidden:
                  false,
              },

              headers:
                headers(),
            },
          );

        if (
          Array.isArray(
            response.data?.data,
          )
        ) {
          allDealers.push(
            ...response.data.data,
          );
        }
      }

      setLedgerDealerOptions(
        allDealers,
      );
    } catch (error) {
      console.error(
        'Failed to load all dealer options',
        error,
      );
    }
  };

const escapeCsvValue = (value: any) => {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
};

const formatDealerCsvDate = (
  value: any,
) => {
  if (!value) {
    return '';
  }

  const date =
    new Date(value);

  if (
    Number.isNaN(
      date.getTime(),
    )
  ) {
    return '';
  }

  return date.toLocaleString(
    'en-IN',
    {
      timeZone:
        'Asia/Kolkata',
    },
  );
};

const buildDealerLedgerCsvRows = (
  ledger: any,
  fallbackDealer?: Dealer,
) => {
  const dealer =
    ledger?.dealer || {};

  const summary =
    ledger?.summary || {};

  const orders = Array.isArray(
    ledger?.orders,
  )
    ? ledger.orders
    : [];

  const baseDealerData = {
    'Dealer Name':
      dealer.dealerName ||
      fallbackDealer?.vendorName ||
      '',

    'Contact Person':
      dealer.contactPerson ||
      fallbackDealer?.contactPerson ||
      '',

    Phone:
      dealer.phone ||
      fallbackDealer?.phone ||
      '',

    Email:
      dealer.email ||
      fallbackDealer?.email ||
      '',

    'GST Number':
      dealer.gstNumber ||
      fallbackDealer?.gstNumber ||
      '',

    City:
      dealer.city ||
      fallbackDealer?.city ||
      '',

    State:
      dealer.state ||
      fallbackDealer?.state ||
      '',

    Address:
      dealer.address ||
      fallbackDealer?.address ||
      '',

    'Opening Balance':
      Number(
        dealer.openingBalance ||
          fallbackDealer?.openingBalance ||
          0,
      ),

    'Dealer Total Orders':
      Number(
        summary.totalOrders ||
          0,
      ),

    'Dealer Total Order Value':
      Number(
        summary.totalOrderValue ||
          0,
      ),

    'Dealer Total Paid':
      Number(
        summary.totalPaid ||
          0,
      ),

    'Dealer Total Pending':
      Number(
        summary.totalPending ||
          0,
      ),

    'Overdue Credit Orders':
      Number(
        summary.overdueOrders ||
          0,
      ),

    'Total PI':
      Number(
        summary.totalPi ||
          0,
      ),

    'Total Final Invoices':
      Number(
        summary.totalFinalInvoices ||
          0,
      ),

    'Total Payments':
      Number(
        summary.totalPayments ||
          0,
      ),

    'Last Order Date':
      formatDealerCsvDate(
        summary.lastOrderDate,
      ),

    'Last Approved Payment Date':
      formatDealerCsvDate(
        summary.lastApprovedPaymentDate,
      ),
  };

  /*
   * Dealer with no order should still
   * appear in the exported CSV.
   */
  if (orders.length === 0) {
    return [
      {
        ...baseDealerData,

        'Order Number': '',
        'Order Date': '',
        'Order Status': '',
        'Payment Type': '',

        Materials: '',
        'Material Quantity Details': '',
        'Total Material Quantity': 0,

        'Order Value': 0,
        'Paid Amount': 0,
        'Pending Amount': 0,

        'Credit Due Date': '',
        'Expected Delivery Date': '',

        Branch: '',
        'Assigned Staff': '',
        'Assigned Staff Phone': '',

        'Order Remarks': '',
      },
    ];
  }

  return orders.map(
    (order: any) => {
      const items =
        Array.isArray(
          order?.items,
        )
          ? order.items
          : [];

      /*
       * Human-readable material names.
       *
       * Example:
       * Panel 550W | 5KW Inverter
       */
      const materialNames =
        items
          .map(
            (item: any) =>
              String(
                item?.materialName ||
                  '',
              ).trim(),
          )
          .filter(Boolean)
          .join(' | ');

      /*
       * Detailed quantity string.
       *
       * Example:
       * Panel 550W x 20 NOS |
       * 5KW Inverter x 2 NOS
       */
      const materialQuantityDetails =
        order?.materialDetails ||
        items
          .map(
            (item: any) => {
              const name =
                item?.materialName ||
                `Material #${
                  item?.materialId ||
                  ''
                }`;

              const quantity =
                Number(
                  item?.quantity ||
                    0,
                );

              const unit =
                String(
                  item?.unit ||
                    '',
                ).trim();

              return `${name} x ${quantity}${
                unit
                  ? ` ${unit}`
                  : ''
              }`;
            },
          )
          .join(' | ');

      return {
        ...baseDealerData,

        'Order Number':
          order?.orderNumber ||
          `Order #${
            order?.id ||
            ''
          }`,

        'Order Date':
          formatDealerCsvDate(
            order?.createdAt,
          ),

        'Order Status':
          order?.status ||
          '',

        'Payment Type':
          order?.paymentType ||
          '',

        Materials:
          materialNames,

        'Material Quantity Details':
          materialQuantityDetails,

        'Total Material Quantity':
          Number(
            order?.totalMaterialQuantity ||
              items.reduce(
                (
                  sum: number,
                  item: any,
                ) =>
                  sum +
                  Number(
                    item?.quantity ||
                      0,
                  ),
                0,
              ),
          ),

        'Order Value':
          Number(
            order?.totalAmount ||
              0,
          ),

        'Paid Amount':
          Number(
            order?.paidAmount ||
              0,
          ),

        'Pending Amount':
          Number(
            order?.pendingAmount ||
              0,
          ),

        'Credit Due Date':
          formatDealerCsvDate(
            order?.creditDueDate,
          ),

        'Expected Delivery Date':
          formatDealerCsvDate(
            order?.expectedDeliveryAt,
          ),

        Branch:
          order?.branchName ||
          '',

        'Assigned Staff':
          order?.assignedStaffName ||
          '',

        'Assigned Staff Phone':
          order?.assignedStaffPhone ||
          '',

        'Order Remarks':
          order?.remarks ||
          '',
      };
    },
  );
};

const downloadDealerLedgerRowsCsv = (
  rows: any[],
  fileName: string,
) => {
  if (!rows.length) {
    alert(
      'No dealer ledger data available',
    );

    return;
  }

  const csvHeaders =
    Object.keys(
      rows[0],
    );

  const csv = [
    csvHeaders
      .map(
        escapeCsvValue,
      )
      .join(','),

    ...rows.map(
      (row) =>
        csvHeaders
          .map(
            (header) =>
              escapeCsvValue(
                row[header],
              ),
          )
          .join(','),
    ),
  ].join('\n');

  const blob =
    new Blob(
      [
        '\uFEFF',
        csv,
      ],
      {
        type:
          'text/csv;charset=utf-8;',
      },
    );

  const url =
    URL.createObjectURL(
      blob,
    );

  const link =
    document.createElement(
      'a',
    );

  link.href =
    url;

  link.download =
    fileName;

  document.body.appendChild(
    link,
  );

  link.click();

  link.remove();

  URL.revokeObjectURL(
    url,
  );
};

const downloadSelectedDealerLedgerCsv = () => {
  if (!dealerLedger?.dealer) {
    alert(
      'Please load a dealer ledger first',
    );

    return;
  }

  const rows =
    buildDealerLedgerCsvRows(
      dealerLedger,
    );

  const dealerName =
    String(
      dealerLedger.dealer
        ?.dealerName ||
        'dealer',
    )
      .trim()
      .replace(
        /[^a-zA-Z0-9-_]+/g,
        '-',
      );

  downloadDealerLedgerRowsCsv(
    rows,

    `dealer-ledger-${dealerName}-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`,
  );
};

const downloadSelectedDealersLedgerCsv =
  async () => {
    if (
      selectedDealerIdsForCsv.length ===
      0
    ) {
      alert(
        'Please select at least one dealer',
      );

      return;
    }

    try {
      setLoading(true);

      const rows: any[] =
        [];

      /*
       * Small batches avoid sending too many
       * requests to backend simultaneously.
       */
      const batchSize = 5;

      for (
        let index = 0;
        index <
        selectedDealerIdsForCsv.length;
        index += batchSize
      ) {
        const batch =
          selectedDealerIdsForCsv.slice(
            index,
            index + batchSize,
          );

        const results =
          await Promise.all(
            batch.map(
              async (
                dealerId,
              ) => {
                try {
                  const response =
                    await axios.get(
                      `${API_BASE_URL}/project/dealer-ledger-history`,
                      {
                        params: {
                          dealerId,
                        },

                        headers:
                          headers(),
                      },
                    );

                  return {
                    dealerId,
                    ledger:
                      response.data ||
                      null,
                  };
                } catch (
                  error
                ) {
                  console.error(
                    `Failed to load ledger for dealer ${dealerId}`,
                    error,
                  );

                  return {
                    dealerId,
                    ledger:
                      null,
                  };
                }
              },
            ),
          );

        for (
          const result of
            results
        ) {
          const fallbackDealer =
            ledgerDealerOptions.find(
              (item) =>
                Number(
                  item.id,
                ) ===
                Number(
                  result.dealerId,
                ),
            );

          /*
           * Keep dealer in CSV even if
           * ledger unexpectedly contains
           * zero orders.
           */
          if (
            result.ledger
          ) {
            rows.push(
              ...buildDealerLedgerCsvRows(
                result.ledger,
                fallbackDealer,
              ),
            );
          } else if (
            fallbackDealer
          ) {
            rows.push(
              ...buildDealerLedgerCsvRows(
                {
                  dealer: {},
                  summary: {},
                  orders: [],
                },

                fallbackDealer,
              ),
            );
          }
        }
      }

      downloadDealerLedgerRowsCsv(
        rows,

        `selected-dealer-ledgers-${new Date()
          .toISOString()
          .slice(0, 10)}.csv`,
      );
    } catch (
      error: any
    ) {
      console.error(
        error,
      );

      alert(
        error?.response
          ?.data
          ?.message ||
          'Failed to download selected dealer CSV',
      );
    } finally {
      setLoading(
        false,
      );
    }
  };

const downloadAllDealerLedgersCsv =
  async () => {
    try {
      setLoading(true);

      /*
       * STEP 1:
       * Load every visible dealer.
       */
      const firstDealerResponse =
        await axios.get(
          `${API_BASE_URL}/project/dealer/list`,
          {
            params: {
              page: 1,
              limit: 100,
              search: '',
              branch: '',
              showHidden:
                false,
            },

            headers:
              headers(),
          },
        );

      const allDealers: Dealer[] =
        Array.isArray(
          firstDealerResponse.data
            ?.data,
        )
          ? [
              ...firstDealerResponse
                .data.data,
            ]
          : [];

      const totalPages =
        Math.max(
          Number(
            firstDealerResponse.data
              ?.totalPages ||
              1,
          ),
          1,
        );

      /*
       * Load remaining dealer pages.
       */
      for (
        let page = 2;
        page <= totalPages;
        page += 1
      ) {
        const response =
          await axios.get(
            `${API_BASE_URL}/project/dealer/list`,
            {
              params: {
                page,
                limit: 100,
                search: '',
                branch: '',
                showHidden:
                  false,
              },

              headers:
                headers(),
            },
          );

        if (
          Array.isArray(
            response.data
              ?.data,
          )
        ) {
          allDealers.push(
            ...response.data
              .data,
          );
        }
      }

      if (
        allDealers.length ===
        0
      ) {
        alert(
          'No dealers available to export',
        );

        return;
      }

      /*
       * STEP 2:
       * Fetch complete ledger for
       * every dealer.
       */
      const rows: any[] =
        [];

      const batchSize = 5;

      for (
        let index = 0;
        index <
        allDealers.length;
        index += batchSize
      ) {
        const batch =
          allDealers.slice(
            index,
            index + batchSize,
          );

        const results =
          await Promise.all(
            batch.map(
              async (
                dealer,
              ) => {
                try {
                  const response =
                    await axios.get(
                      `${API_BASE_URL}/project/dealer-ledger-history`,
                      {
                        params: {
                          dealerId:
                            dealer.id,
                        },

                        headers:
                          headers(),
                      },
                    );

                  return {
                    dealer,
                    ledger:
                      response.data ||
                      null,
                  };
                } catch (
                  error
                ) {
                  console.error(
                    `Failed to load ledger for dealer ${dealer.id}`,
                    error,
                  );

                  return {
                    dealer,
                    ledger:
                      null,
                  };
                }
              },
            ),
          );

        for (
          const result of
            results
        ) {
          if (
            result.ledger
          ) {
            rows.push(
              ...buildDealerLedgerCsvRows(
                result.ledger,
                result.dealer,
              ),
            );
          } else {
            /*
             * Do not silently drop a dealer
             * from All Dealer CSV if their
             * ledger request fails.
             */
            rows.push(
              ...buildDealerLedgerCsvRows(
                {
                  dealer: {},
                  summary: {},
                  orders: [],
                },

                result.dealer,
              ),
            );
          }
        }
      }

      /*
       * STEP 3:
       * Download combined order-wise CSV.
       */
      downloadDealerLedgerRowsCsv(
        rows,

        `all-dealer-ledgers-${new Date()
          .toISOString()
          .slice(0, 10)}.csv`,
      );
    } catch (
      error: any
    ) {
      console.error(
        error,
      );

      alert(
        error?.response
          ?.data
          ?.message ||
          'Failed to download all dealer ledgers CSV',
      );
    } finally {
      setLoading(
        false,
      );
    }
  };

const toggleDealerCsvSelection = (
  dealerId: number,
) => {
  setSelectedDealerIdsForCsv(
    (current) => {
      if (
        current.includes(
          dealerId,
        )
      ) {
        return current.filter(
          (id) =>
            id !== dealerId,
        );
      }

      return [
        ...current,
        dealerId,
      ];
    },
  );
};

const fetchDealerOrderDocuments = async (
  orderId: number,
  showHidden =
    showHiddenDealerOrderDocuments,
) => {
  try {
    setDealerOrderDocumentsLoading(true);

    const res = await axios.get(
      `${API_BASE_URL}/project/dealer-order/${orderId}/documents`,
      {
        params: {
          showHidden:
            showHidden
              ? 'true'
              : 'false',
        },

        headers: headers(),
      },
    );

    setDealerOrderDocuments(
      Array.isArray(res.data?.documents)
        ? res.data.documents
        : [],
    );
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to load order documents',
    );
  } finally {
    setDealerOrderDocumentsLoading(false);
  }
};

const fetchDealerOrderDocumentSuggestions =
  async (
    type:
      | 'title'
      | 'category'
      | 'documentType'
      | 'tag',

    search = '',
  ) => {
    try {
      const res = await axios.get(
        `${API_BASE_URL}/project/dealer-order-documents/suggestions`,
        {
          params: {
            type,
            search:
              search.trim() ||
              undefined,
          },

          headers: headers(),
        },
      );

      const values =
        Array.isArray(res.data)
          ? res.data
          : [];

      if (type === 'title') {
        setDealerOrderDocumentTitleSuggestions(
          values,
        );
      }

      if (type === 'category') {
        setDealerOrderDocumentCategorySuggestions(
          values,
        );
      }

      if (type === 'documentType') {
        setDealerOrderDocumentTypeSuggestions(
          values,
        );
      }

      if (type === 'tag') {
        setDealerOrderDocumentTagSuggestions(
          values,
        );
      }
    } catch (error) {
      console.error(
        'Failed to load order document suggestions',
        error,
      );
    }
  };

  const resetDealerOrderDocumentForm = () => {
  setDealerOrderDocumentForm({
    title: '',
    category: '',
    documentType: '',
    tags: '',
    remarks: '',
  });

  setDealerOrderDocumentFiles([]);
  setEditingDealerOrderDocumentId(null);

  const input =
    document.getElementById(
      'dealer-order-document-files',
    ) as HTMLInputElement | null;

  if (input) {
    input.value = '';
  }
};

const uploadDealerOrderDocuments = async () => {
  const orderId =
    Number(
      selectedOrder?.order?.id || 0,
    );

  if (!orderId) {
    alert('Dealer order not selected');
    return;
  }

  const title =
    dealerOrderDocumentForm.title.trim();

  const category =
    dealerOrderDocumentForm.category.trim();

  const documentType =
    dealerOrderDocumentForm.documentType.trim();

  if (!title) {
    alert('Document title is required');
    return;
  }

  if (!category) {
    alert('Document category is required');
    return;
  }

  if (!documentType) {
    alert('Document type is required');
    return;
  }

  /*
   * Metadata edit does not require
   * re-uploading the physical document.
   */
  if (editingDealerOrderDocumentId) {
    try {
      setDealerOrderDocumentUploading(true);

      await axios.patch(
        `${API_BASE_URL}/project/dealer-order-documents/${editingDealerOrderDocumentId}`,
        {
          title,
          category,
          documentType,

          tags:
            dealerOrderDocumentForm.tags,

          remarks:
            dealerOrderDocumentForm.remarks,
        },
        {
          headers: headers(),
        },
      );

      alert(
        'Document details updated successfully',
      );

      resetDealerOrderDocumentForm();

      await fetchDealerOrderDocuments(
        orderId,
      );

      return;
    } catch (error: any) {
      console.error(error);

      alert(
        error?.response?.data?.message ||
          'Failed to update document',
      );

      return;
    } finally {
      setDealerOrderDocumentUploading(
        false,
      );
    }
  }

  if (
    dealerOrderDocumentFiles.length === 0
  ) {
    alert(
      'Select at least one document',
    );

    return;
  }

  try {
    setDealerOrderDocumentUploading(true);

    for (
      const file of
        dealerOrderDocumentFiles
    ) {
      const preparedFile =
        await compressDealerOrderDocumentImage(
          file,
        );

      const formData =
        new FormData();

      formData.append(
        'file',
        preparedFile,
      );

      formData.append(
        'title',
        title,
      );

      formData.append(
        'category',
        category,
      );

      formData.append(
        'documentType',
        documentType,
      );

      formData.append(
        'tags',
        dealerOrderDocumentForm.tags.trim(),
      );

      formData.append(
        'remarks',
        dealerOrderDocumentForm.remarks.trim(),
      );

      await axios.post(
        `${API_BASE_URL}/project/dealer-order/${orderId}/documents/upload`,
        formData,
        {
          headers: {
            ...headers(),

            'Content-Type':
              'multipart/form-data',
          },
        },
      );
    }

    alert(
      dealerOrderDocumentFiles.length === 1
        ? 'Document uploaded successfully'
        : `${dealerOrderDocumentFiles.length} documents uploaded successfully`,
    );

    resetDealerOrderDocumentForm();

    await Promise.all([
      fetchDealerOrderDocuments(
        orderId,
      ),

      fetchDealerOrderDocumentSuggestions(
        'title',
      ),

      fetchDealerOrderDocumentSuggestions(
        'category',
      ),

      fetchDealerOrderDocumentSuggestions(
        'documentType',
      ),

      fetchDealerOrderDocumentSuggestions(
        'tag',
      ),
    ]);
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to upload order document',
    );
  } finally {
    setDealerOrderDocumentUploading(false);
  }
};

const editDealerOrderDocument = (
  item: any,
) => {
  setEditingDealerOrderDocumentId(
    Number(item.id),
  );

  setDealerOrderDocumentForm({
    title:
      item.title || '',

    category:
      item.category || '',

    documentType:
      item.documentType || '',

    tags:
      Array.isArray(item.tags)
        ? item.tags.join(', ')
        : String(item.tags || ''),

    remarks:
      item.remarks || '',
  });

  setDealerOrderDocumentFiles([]);
};

const hideOrRestoreDealerOrderDocument =
  async (
    item: any,
    restore = false,
  ) => {
    if (!selectedOrder?.order?.id) {
      return;
    }

    const reason =
      window.prompt(
        restore
          ? 'Reason for restoring this document?'
          : 'Reason for hiding this document?',

        restore
          ? 'Valid document'
          : 'Wrong / duplicate document',
      );

    if (reason === null) {
      return;
    }

    try {
      await axios.patch(
        `${API_BASE_URL}/project/dealer-order-documents/${item.id}/${
          restore
            ? 'restore'
            : 'hide'
        }`,
        {
          reason,
        },
        {
          headers: headers(),
        },
      );

      alert(
        restore
          ? 'Document restored'
          : 'Document hidden',
      );

      await fetchDealerOrderDocuments(
        selectedOrder.order.id,
        showHiddenDealerOrderDocuments,
      );
    } catch (error: any) {
      console.error(error);

      alert(
        error?.response?.data?.message ||
          'Failed to update document',
      );
    }
  };

  const refreshAll = async () => {
    try {
      setLoading(true);
      await Promise.all([
  fetchDealers(),
  fetchCatalog(),

  /*
   * Full non-paginated list used by
   * Create Dealer Order material search.
   */
  fetchOrderMaterials(),

  fetchOrders(),
  fetchAnalytics(),
  fetchNotifications(),
fetchDealerAnnouncements(),
fetchMonthlyRequirements(),
  fetchDealerComplaints(),
]);
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to load trading data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
  if (activeTab !== 'catalog') {
    return;
  }

  const timer = window.setTimeout(
    () => {
      searchOrderDealers(
        orderDealerSearch,
      );
    },
    300,
  );

  return () => {
    window.clearTimeout(timer);
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [
  orderDealerSearch,
  activeTab,
]);

  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
  dealerPage,
  catalogPage,
  orderPage,
  notificationPage,
  dealerAnnouncementPage,
showHiddenDealerAnnouncements,
  monthlyPage,
  showHiddenDealers,
  showHiddenOrders,
  showHiddenMonthly,
  complaintPage,
  complaintFeedbackStatus,
complaintStatus,
complaintDealerId,
complaintCity,
]);

useEffect(() => {
  if (
    activeTab === 'ledger' ||
    activeTab === 'complaints'
  ) {
    fetchAllDealerOptionsForLedger();
  }

  if (
    activeTab ===
    'notifications'
  ) {
    fetchAnnouncementDealerOptions();
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [activeTab]);

useEffect(() => {
  const raw = localStorage.getItem('tradingMeetingConversionData');

  if (!raw) return;

  try {
    const data = JSON.parse(raw);

    setActiveTab('catalog');

    setOrderForm((prev) => ({
      ...prev,
      dealerId: data?.dealerId ? String(data.dealerId) : prev.dealerId,
      remarks: [
        data?.meetingNotes
          ? `Trading Meeting Notes: ${data.meetingNotes}`
          : '',
        data?.gpsAddress ? `GPS Address: ${data.gpsAddress}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    }));

    if (data?.expectedMaterialName || data?.expectedQuantity) {
      setOrderRows([
        {
          materialId: '',
          quantity: data?.expectedQuantity
            ? String(data.expectedQuantity)
            : '',
          discountAmount: '0',
          remarks: data?.expectedMaterialName
            ? `Expected Material: ${data.expectedMaterialName}`
            : '',
        },
      ]);
    }

    localStorage.removeItem('tradingMeetingConversionData');
  } catch (error) {
    console.error('Failed to load trading conversion data', error);
    localStorage.removeItem('tradingMeetingConversionData');
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);

  const selectedDealer = useMemo(
  () => {
    if (
      selectedOrderDealer &&
      String(selectedOrderDealer.id) ===
        String(orderForm.dealerId)
    ) {
      return selectedOrderDealer;
    }

    const existingDealer =
      dealers.find(
        (item) =>
          String(item.id) ===
          String(orderForm.dealerId),
      );

    if (!existingDealer) {
      return undefined;
    }

    return {
      id: existingDealer.id,
      name:
        existingDealer.vendorName || '',
      contactPerson:
        existingDealer.contactPerson || '',
      phone:
        existingDealer.phone || '',
      city:
        existingDealer.city || '',
    };
  },
  [
    dealers,
    orderForm.dealerId,
    selectedOrderDealer,
  ],
);

  const orderPreview = useMemo(() => {
    let subtotal = 0;
    let discount = 0;
    let gst = 0;
    let total = 0;

    for (const row of orderRows) {
      const item = orderMaterials.find(
  (mat) =>
    String(mat.id) ===
    String(row.materialId),
);
      if (!item) continue;

      const qty = Number(row.quantity || 0);
      const rate = Number(item.sellingRate || 0);
      const disc = Number(row.discountAmount || 0);
      const base = qty * rate;
      const taxable = Math.max(base - disc, 0);
      const gstAmount = (taxable * Number(item.gstPercent || 0)) / 100;

      subtotal += base;
      discount += disc;
      gst += gstAmount;
      total += taxable + gstAmount;
    }

    return { subtotal, discount, gst, total };
  }, [orderRows, orderMaterials]);

  const complaintCityOptions = useMemo(() => {
  return Array.from(
    new Set(
      ledgerDealerOptions
        .map((dealer: any) =>
          String(
            dealer.city || '',
          ).trim(),
        )
        .filter(Boolean),
    ),
  ).sort((a, b) =>
    a.localeCompare(b),
  );
}, [ledgerDealerOptions]);

  const resetDealerForm = () => {
  setEditingDealerId(null);
  setDealerForm(emptyDealerForm);

  setReferralStaffSearch('');
  setReferralStaffOptions([]);
  setReferralStaffDropdownOpen(false);
};

  const saveDealer = async () => {
    if (!dealerForm.vendorName.trim()) {
      alert('Dealer name is required');
      return;
    }

    try {
      if (editingDealerId) {
        await axios.patch(
          `${API_BASE_URL}/project/vendor/${editingDealerId}`,
          {
            ...dealerForm,
            partyType: 'DEALER',
            canSellToUs: false,
            canBuyFromUs: true,
          },
          { headers: headers() },
        );

        alert('Dealer updated successfully');
      } else {
  await axios.post(
    `${API_BASE_URL}/project/dealer`,
    {
      ...dealerForm,
      partyType: 'DEALER',
      canSellToUs: false,
      canBuyFromUs: true,
    },
    {
      headers: headers(),
    },
  );

  alert(
    'Dealer added successfully',
  );
}

      resetDealerForm();
      fetchDealers();
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to save dealer');
    }
  };

  const startEditDealer = (dealer: Dealer) => {
  setEditingDealerId(dealer.id);

  setDealerForm({
    vendorName: dealer.vendorName || '',
    contactPerson: dealer.contactPerson || '',
    phone: dealer.phone || '',
    email: dealer.email || '',
    gstNumber: dealer.gstNumber || '',
    address: dealer.address || '',
    city: dealer.city || '',
    state: dealer.state || '',
    openingBalance: String(
      dealer.openingBalance || '',
    ),
    remarks: dealer.remarks || '',

    referredByType:
      dealer.referredByType || '',

    referredByStaffId:
      dealer.referredByStaffId
        ? String(dealer.referredByStaffId)
        : '',

    referredByStaffName:
      dealer.referredByStaffName || '',

    referredByStaffRole:
      dealer.referredByStaffRole || '',

    referredByExternalName:
      dealer.referredByExternalName || '',

    referredByExternalPhone:
      dealer.referredByExternalPhone || '',
  });

  setReferralStaffSearch(
  dealer.referredByType === 'STAFF'
    ? dealer.referredByStaffName || ''
    : '',
);

setReferralStaffOptions([]);
setReferralStaffDropdownOpen(false);
};

  const toggleDealer = async (dealer: Dealer) => {
    const confirmed = window.confirm(
      dealer.isActive === false
        ? 'Restore this dealer?'
        : 'Hide/disable this dealer?',
    );

    if (!confirmed) return;

    try {
      await axios.patch(
        `${API_BASE_URL}/project/vendor/${dealer.id}/${
          dealer.isActive === false ? 'enable' : 'delete'
        }`,
        {},
        { headers: headers() },
      );

      fetchDealers();
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to update dealer');
    }
  };

  const addOrderRow = () => {
    setOrderRows([
      ...orderRows,
      { materialId: '', quantity: '', discountAmount: '0', remarks: '' },
    ]);
  };

  const removeOrderRow = (index: number) => {
    setOrderRows(orderRows.filter((_, rowIndex) => rowIndex !== index));
  };

    const updateOrderRow = (
    index: number,
    field: keyof OrderItemRow,
    value: string,
  ) => {
    const rows = [...orderRows];
    rows[index] = { ...rows[index], [field]: value };
    setOrderRows(rows);
  };


  const generateDealerPi = async () => {
  if (!selectedOrder?.order?.id) return;

  const confirmed = window.confirm(
    'Generate Proforma Invoice for this dealer order?',
  );

  if (!confirmed) return;

  try {
    await axios.post(
      `${API_BASE_URL}/project/dealer-order/${selectedOrder.order.id}/proforma-invoice`,
      {},
      { headers: headers() },
    );

    alert('Dealer PI generated successfully');
    await openOrder(selectedOrder.order.id);
    fetchOrders();
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to generate Dealer PI',
    );
  }
};

const openFinalInvoiceModal =
  async () => {
    if (
      !selectedOrder?.order?.id ||
      finalInvoiceSubmissionLock.current
    ) {
      return;
    }

    try {
      const companiesResponse =
        await axios.get(
          `${API_BASE_URL}/project/billing-entities`,
          {
            headers:
              headers(),
          },
        );

      const billingEntities =
        Array.isArray(
          companiesResponse.data,
        )
          ? companiesResponse.data
          : [];

      const tradingCompany =
        billingEntities.find(
          (company: any) =>
            String(
              company
                ?.billingEntityCode ||
                '',
            )
              .trim()
              .toUpperCase() ===
            'ADITYA_TRADING',
        );

      if (!tradingCompany) {
        alert(
          'Aditya Trading billing entity is not configured',
        );

        return;
      }

      const previewResponse =
        await axios.get(
          `${API_BASE_URL}/project/billing-entities/${tradingCompany.id}/invoice-number-preview`,
          {
            headers:
              headers(),
          },
        );

            setFinalInvoiceForm({
        invoiceNumber:
          previewResponse
            .data
            ?.suggestedInvoiceNumber ||
          '',

        invoiceDiscountAmount:
          '',

        invoiceRemarks:
          '',
      });

      setFinalInvoiceModalOpen(
        true,
      );
    } catch (
      error: any
    ) {
      console.error(
        error,
      );

      alert(
        error?.response
          ?.data
          ?.message ||
          'Failed to load invoice number',
      );
    }
  };

const generateDealerFinalInvoice = async () => {
  if (!selectedOrder?.order?.id) return;

  if (finalInvoiceSubmissionLock.current) return;

  const orderId = selectedOrder.order.id;

  finalInvoiceSubmissionLock.current = true;
  setFinalInvoiceGenerating(true);

  try {
    try {
      await axios.post(
        `${API_BASE_URL}/project/dealer-order/${orderId}/final-invoice`,
        {
          invoiceNumber:
            finalInvoiceForm.invoiceNumber,

          invoiceDiscountAmount:
            Number(
              finalInvoiceForm.invoiceDiscountAmount ||
                0,
            ),

          invoiceRemarks:
            finalInvoiceForm.invoiceRemarks,
        },
        { headers: headers() },
      );
    } catch (error: any) {
      console.error(error);

      alert(
        error?.response?.data?.message ||
          'Failed to confirm invoice generation. Please check the order before retrying.',
      );

      return;
    }

    setFinalInvoiceModalOpen(false);

    alert('Dealer Final Invoice generated successfully');

    try {
      await openOrder(orderId);
      await fetchOrders();
    } catch (refreshError) {
      console.error(refreshError);

      alert(
        'Invoice generated successfully, but the order could not be refreshed. Please refresh the page.',
      );
    }
  } finally {
    finalInvoiceSubmissionLock.current = false;
    setFinalInvoiceGenerating(false);
  }
};

  const createDealerOrder = async () => {
    if (!orderForm.dealerId) {
      alert('Please select dealer');
      return;
    }

    if (
  orderForm.referredByType === 'STAFF' &&
  !orderForm.referredByStaffId
) {
  alert('Please select Referred By staff');
  return;
}

if (
  orderForm.referredByType === 'EXTERNAL' &&
  !orderForm.referredByExternalName.trim()
) {
  alert('Please enter referral person name');
  return;
}

if (
  orderForm.referredByType === 'EXTERNAL' &&
  !orderForm.referredByExternalPhone.trim()
) {
  alert('Please enter referral person phone');
  return;
}

    const validRows = orderRows.filter(
      (row) => row.materialId && Number(row.quantity || 0) > 0,
    );

    if (!validRows.length) {
      alert('Please add at least one material with quantity');
      return;
    }

    try {
      await axios.post(
        `${API_BASE_URL}/project/dealer-order`,
        {
          ...orderForm,
          branchName: selectedDealer?.city || '',
          items: validRows,
        },
        { headers: headers() },
      );

      alert('Dealer order created successfully');

      setOrderForm({
  dealerId: '',
  paymentType: 'CASH',
  creditDueDate: '',
  expectedDeliveryAt: '',
  assignedStaffName: '',
  assignedStaffPhone: '',
  remarks: '',

  referredByType: '',
  referredByStaffId: '',
  referredByStaffName: '',
  referredByStaffRole: '',
  referredByExternalName: '',
  referredByExternalPhone: '',
});

setOrderDealerSearch('');
setOrderDealerOptions([]);
setSelectedOrderDealer(null);
setOrderDealerDropdownOpen(false);

setReferralStaffSearch('');
setReferralStaffOptions([]);
setReferralStaffDropdownOpen(false);

      setOrderRows([
  {
    materialId: '',
    quantity: '',
    discountAmount: '0',
    remarks: '',
  },
]);

setOrderMaterialSearches({});
setOpenMaterialSearchIndex(null);

await refreshAll();
      setActiveTab('orders');
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to create dealer order');
    }
  };

  const openResetPasswordModal = (dealer: Dealer) => {
  setPasswordModalDealer(dealer);
  setNewPortalPassword('');
  setConfirmPortalPassword('');
};

const closeResetPasswordModal = () => {
  setPasswordModalDealer(null);
  setNewPortalPassword('');
  setConfirmPortalPassword('');
  setPasswordSaving(false);
  setShowPortalPassword(false);
};

const saveDealerPortalPassword = async () => {
  if (!passwordModalDealer) return;

  const password = newPortalPassword.trim();
  const confirmPassword = confirmPortalPassword.trim();

  if (!password) {
    alert('New password is required');
    return;
  }

  if (password.length < 4) {
    alert('Password must be at least 4 characters');
    return;
  }

  if (password !== confirmPassword) {
    alert('Password and confirm password do not match');
    return;
  }

  try {
    setPasswordSaving(true);

    await axios.patch(
      `${API_BASE_URL}/dealer/${passwordModalDealer.id}/portal-password`,
      {
  portalPassword: password,
  phone: passwordModalDealer.phone,
  email: passwordModalDealer.email,
  gstNumber: passwordModalDealer.gstNumber,
},
      { headers: headers() },
    );

    alert('Dealer portal password updated successfully');
    closeResetPasswordModal();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update password');
  } finally {
    setPasswordSaving(false);
  }
};

const saveOrderReferral = async () => {
  const orderId =
    selectedOrder?.order?.id;

  if (!orderId) {
    return;
  }

  if (
    orderReferralForm.referredByType ===
      'STAFF' &&
    !orderReferralForm.referredByStaffId
  ) {
    alert('Please select Referred By staff');
    return;
  }

  if (
    orderReferralForm.referredByType ===
      'EXTERNAL' &&
    !orderReferralForm.referredByExternalName.trim()
  ) {
    alert('Please enter referral person name');
    return;
  }

  if (
    orderReferralForm.referredByType ===
      'EXTERNAL' &&
    !orderReferralForm.referredByExternalPhone.trim()
  ) {
    alert('Please enter referral person phone');
    return;
  }

  try {
    await axios.patch(
      `${API_BASE_URL}/project/dealer-order/${orderId}/referral`,
      orderReferralForm,
      {
        headers: headers(),
      },
    );

    alert(
      'Order referral updated successfully',
    );

    setEditingOrderReferral(false);

    setReferralStaffSearch('');
    setReferralStaffOptions([]);
    setReferralStaffDropdownOpen(false);

    await openOrder(orderId);
    await fetchOrders();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to update order referral',
    );
  }
};

  const openOrder = async (id: number) => {
    try {
      const res = await axios.get(`${API_BASE_URL}/project/dealer-order/${id}`, {
        headers: headers(),
      });

      setSelectedOrder(res.data);
      setEditingOrderReferral(false);
setReferralStaffSearch('');
setReferralStaffOptions([]);
setReferralStaffDropdownOpen(false);
      const invoiceRes = await axios.get(
  `${API_BASE_URL}/project/dealer-order/${id}/invoices`,
  {
    headers: headers(),
  },
);

setSelectedOrderInvoices(invoiceRes.data || null);
await fetchDealerOrderDocuments(
  id,
  false,
);

setShowHiddenDealerOrderDocuments(
  false,
);

resetDealerOrderDocumentForm();

fetchDealerOrderDocumentSuggestions(
  'title',
);

fetchDealerOrderDocumentSuggestions(
  'category',
);

fetchDealerOrderDocumentSuggestions(
  'documentType',
);

fetchDealerOrderDocumentSuggestions(
  'tag',
);
      setAdminStatus(res.data?.order?.status || '');
      setAdminExpectedDeliveryAt(
        res.data?.order?.expectedDeliveryAt
          ? String(res.data.order.expectedDeliveryAt).slice(0, 16)
          : '',
      );
      setAdminRemarks(res.data?.order?.adminRemarks || '');
      setDeliveryDistanceKm(
  res.data?.order?.deliveryDistanceKm
    ? String(res.data.order.deliveryDistanceKm)
    : '',
);
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to open dealer order');
    }
  };

  const updateOrderStatus = async () => {
    if (!selectedOrder?.order?.id || !adminStatus) return;

    try {
      await axios.patch(
        `${API_BASE_URL}/project/dealer-order/${selectedOrder.order.id}/status`,
        {
          status: adminStatus,
          expectedDeliveryAt: adminExpectedDeliveryAt || undefined,
          adminRemarks,
        },
        { headers: headers() },
      );

      alert('Order status updated');
      await openOrder(selectedOrder.order.id);
      fetchOrders();
      fetchAnalytics();
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to update order status');
    }
  };

  const updateDeliveryCharge = async () => {
  if (!selectedOrder?.order?.id) return;

  try {
    setDeliverySaving(true);

    await axios.patch(
      `${API_BASE_URL}/dealer/dealer-order/${selectedOrder.order.id}/delivery`,
      {
        deliveryDistanceKm: Number(deliveryDistanceKm || 0),
      },
      { headers: headers() },
    );

    alert('Delivery charge updated');
    await openOrder(selectedOrder.order.id);
    fetchOrders();
    fetchAnalytics();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update delivery charge');
  } finally {
    setDeliverySaving(false);
  }
};

const updateDealerOrderItem = async (
  orderId: number,
  item: any,
) => {
  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/orders/${orderId}/items/${item.id}`,
      {
        acceptedQuantity: Number(item.acceptedQuantity || 0),
        discountAmount: Number(item.discountAmount || 0),
        remarks: item.remarks || '',
      },
      { headers: headers() },
    );

    alert('Order item updated');
    await openOrder(orderId);
    fetchOrders();
    fetchAnalytics();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update order item');
  }
};

  const hideOrRestoreOrder = async (order: DealerOrder, restore = false) => {
    const reason = window.prompt(
      restore ? 'Reason for restoring this order?' : 'Reason for hiding this order?',
      restore ? 'Valid order' : 'Test / duplicate order',
    );

    if (reason === null) return;

    try {
      await axios.patch(
        `${API_BASE_URL}/project/dealer-order/${order.id}/${
          restore ? 'restore' : 'hide'
        }`,
        { reason },
        { headers: headers() },
      );

      alert(restore ? 'Order restored' : 'Order hidden');
      setSelectedOrder(null);
      fetchOrders();
      fetchAnalytics();
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to update order');
    }
  };

  const addPayment = async () => {
  if (!selectedOrder?.order?.id || !paymentForm.amount) {
    alert('Payment amount required');
    return;
  }

  try {
    setPaymentReceiptUploading(true);

    let receiptUrl = paymentForm.receiptUrl;

    if (paymentReceiptFile) {
      const token = localStorage.getItem('token');

      receiptUrl = await uploadPreparedFile({
        file: paymentReceiptFile,
        endpoint: `${API_BASE_URL}/project/dealer-payment-receipt/upload`,
        token,
        fieldName: 'files',
      });
    }

    await axios.post(
      `${API_BASE_URL}/project/dealer-payment`,
      {
        dealerOrderId: selectedOrder.order.id,
        ...paymentForm,
        receiptUrl,
      },
      { headers: headers() },
    );

    alert('Payment added');

    setPaymentForm({
      amount: '',
      paymentMode: 'ONLINE',
      transactionId: '',
      receiptUrl: '',
      remarks: '',
    });
    setPaymentReceiptFile(null);

    await openOrder(selectedOrder.order.id);
    fetchOrders();
    fetchAnalytics();
  } catch (error: any) {
    console.error(error);
    alert(error?.message || error?.response?.data?.message || 'Failed to add payment');
  } finally {
    setPaymentReceiptUploading(false);
  }
};

const updateDealerPaymentStatus = async (
  paymentId: number,
  status: 'APPROVED' | 'REJECTED',
) => {
  const approvalNote = window.prompt(
    status === 'APPROVED'
      ? 'Approval note optional'
      : 'Reason for rejection',
    status === 'APPROVED' ? 'Payment verified' : '',
  );

  if (approvalNote === null) return;

  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/payments/${paymentId}/approve`,
      {
        status,
        approvalNote,
      },
      { headers: headers() },
    );

    alert(`Payment ${status.toLowerCase()} successfully`);

    if (selectedOrder?.order?.id) {
      await openOrder(selectedOrder.order.id);
    }

    fetchOrders();
    fetchAnalytics();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update payment');
  }
};

  const addComment = async () => {
    if (!selectedOrder?.order?.id || !commentText.trim()) {
      alert('Comment is required');
      return;
    }

    try {
      await axios.post(
        `${API_BASE_URL}/project/dealer-comment`,
        {
          dealerOrderId: selectedOrder.order.id,
          comment: commentText,
          commentType: 'GENERAL',
        },
        { headers: headers() },
      );

      setCommentText('');
      await openOrder(selectedOrder.order.id);
    } catch (error: any) {
      console.error(error);
      alert(error?.response?.data?.message || 'Failed to add comment');
    }
  };

  const applyFilters = () => {
    if (activeTab === 'orders') {
      setOrderPage(1);
      void fetchOrders({ page: 1 }).catch(console.error);
      return;
    }

    setDealerPage(1);
    setCatalogPage(1);
    setOrderPage(1);
    refreshAll();
  };

  const resetFilters = () => {
    setDealerSearch('');
    setDealerBranch('');
    setCatalogSearch('');
    setOrderSearch('');
    setStatusFilter('');
    setDealerFeedbackFilter('ALL');
    setShowHiddenDealers(false);
    setShowHiddenOrders(false);
    setDealerPage(1);
    setCatalogPage(1);
    setOrderPage(1);
    if (activeTab === 'orders') {
      void fetchOrders({
        search: '',
        status: '',
        feedbackStatus: 'ALL',
        showHidden: false,
        page: 1,
      }).catch(console.error);
    } else {
      setTimeout(refreshAll, 100);
    }
  };

  const sendDealerNotification = async () => {
  if (!notificationForm.dealerId || !notificationForm.title || !notificationForm.message) {
    alert('Dealer, title and message are required');
    return;
  }

  try {
    await axios.post(
      `${API_BASE_URL}/project/dealer-notification`,
      notificationForm,
      { headers: headers() },
    );

    alert('Notification sent');

    setNotificationForm({
      dealerId: '',
      title: '',
      message: '',
      notificationType: 'GENERAL',
    });

    fetchNotifications();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to send notification');
  }
};

const saveDealerAnnouncement =
  async () => {
    const title =
      dealerAnnouncementForm.title.trim();

    const message =
      dealerAnnouncementForm.message.trim();

    if (!title) {
      alert(
        'Announcement title is required',
      );

      return;
    }

    if (!message) {
      alert(
        'Announcement message is required',
      );

      return;
    }

    if (
      dealerAnnouncementForm.audienceType ===
        'SPECIFIC_DEALERS' &&
      dealerAnnouncementForm
        .specificDealerIds.length === 0
    ) {
      alert(
        'Please select at least one dealer',
      );

      return;
    }

    if (
      dealerAnnouncementForm.publishType ===
        'SCHEDULED' &&
      !dealerAnnouncementForm.publishAt
    ) {
      alert(
        'Please select publish date and time',
      );

      return;
    }

    try {
      setDealerAnnouncementSaving(
        true,
      );

      const payload = {
        title,
        message,

        audienceType:
          dealerAnnouncementForm.audienceType,

        specificDealerIds:
          dealerAnnouncementForm.audienceType ===
          'SPECIFIC_DEALERS'
            ? dealerAnnouncementForm
                .specificDealerIds
            : [],

        popupRequired:
          dealerAnnouncementForm.popupRequired,

        pushRequired:
          dealerAnnouncementForm.pushRequired,

        publishType:
          dealerAnnouncementForm.publishType,

        publishAt:
          dealerAnnouncementForm.publishType ===
            'SCHEDULED'
            ? new Date(
                dealerAnnouncementForm.publishAt,
              ).toISOString()
            : undefined,
      };

      if (
        editingDealerAnnouncementId
      ) {
        await axios.patch(
          `${API_BASE_URL}/dealer/announcements/${editingDealerAnnouncementId}`,
          payload,
          {
            headers:
              headers(),
          },
        );

        alert(
          'Dealer announcement updated successfully',
        );
      } else {
        await axios.post(
          `${API_BASE_URL}/dealer/announcements`,
          payload,
          {
            headers:
              headers(),
          },
        );

        alert(
          dealerAnnouncementForm.publishType ===
            'SCHEDULED'
            ? 'Dealer announcement scheduled successfully'
            : 'Dealer announcement published successfully',
        );
      }

      setDealerAnnouncementForm({
        ...emptyDealerAnnouncementForm,

        specificDealerIds:
          [],
      });

      setEditingDealerAnnouncementId(
        null,
      );

      setDealerAnnouncementPage(
        1,
      );

      await Promise.all([
        fetchDealerAnnouncements(),

        /*
         * Publish Now also creates normal
         * ProjectDealerNotification rows,
         * so refresh existing notification
         * history as well.
         */
        fetchNotifications(),
      ]);
    } catch (
      error: any
    ) {
      console.error(
        error,
      );

      alert(
        error?.response?.data?.message ||
          'Failed to save dealer announcement',
      );
    } finally {
      setDealerAnnouncementSaving(
        false,
      );
    }
  };

  const startEditDealerAnnouncement = (
  announcement: DealerAnnouncement,
) => {
  if (
    announcement.publishedAt ||
    announcement.publishType !==
      'SCHEDULED'
  ) {
    alert(
      'Only unpublished scheduled announcements can be edited',
    );

    return;
  }

  setEditingDealerAnnouncementId(
    announcement.id,
  );

  setDealerAnnouncementForm({
    title:
      announcement.title || '',

    message:
      announcement.message || '',

    audienceType:
      announcement.audienceType ||
      'ALL_DEALERS',

    specificDealerIds:
      Array.isArray(
        announcement.specificDealerIds,
      )
        ? announcement.specificDealerIds.map(
            (id) => Number(id),
          )
        : [],

    popupRequired:
      announcement.popupRequired !==
      false,

    pushRequired:
      announcement.pushRequired !==
      false,

    publishType:
      'SCHEDULED',

    publishAt:
      announcement.publishAt
        ? dayjs(
            announcement.publishAt,
          ).format(
            'YYYY-MM-DDTHH:mm',
          )
        : '',
  });

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  });
};

const hideDealerAnnouncement =
  async (
    announcement: DealerAnnouncement,
  ) => {
    const confirmed =
      window.confirm(
        announcement.publishedAt
          ? 'Hide this announcement from admin history? Existing dealer notifications will remain available to dealers.'
          : 'Hide this scheduled announcement? It will not be published.',
      );

    if (!confirmed) {
      return;
    }

    try {
      await axios.patch(
        `${API_BASE_URL}/dealer/announcements/${announcement.id}/hide`,
        {},
        {
          headers:
            headers(),
        },
      );

      if (
        editingDealerAnnouncementId ===
        announcement.id
      ) {
        setEditingDealerAnnouncementId(
          null,
        );

        setDealerAnnouncementForm({
          ...emptyDealerAnnouncementForm,

          specificDealerIds:
            [],
        });
      }

      await fetchDealerAnnouncements();

      alert(
        'Dealer announcement hidden successfully',
      );
    } catch (error: any) {
      console.error(
        error,
      );

      alert(
        error?.response?.data?.message ||
          'Failed to hide dealer announcement',
      );
    }
  };

const addMonthlyRequirement = async () => {
  if (!monthlyForm.dealerId || !monthlyForm.materialId || !monthlyForm.requirementMonth || !monthlyForm.expectedQuantity) {
    alert('Dealer, material, month and quantity are required');
    return;
  }

  try {
    await axios.post(
      `${API_BASE_URL}/project/dealer-monthly-requirement`,
      monthlyForm,
      { headers: headers() },
    );

    alert('Monthly requirement added');

    setMonthlyForm({
  dealerId: '',
  materialId: '',
  requirementMonth: '',
  expectedQuantity: '',
  remarks: '',
});

setMonthlyDealerSearch('');
setMonthlyDealerOptions([]);
setSelectedMonthlyDealer(null);
setMonthlyDealerDropdownOpen(false);

setMonthlyMaterialSearch('');
setMonthlyMaterialSearchOpen(false);

fetchMonthlyRequirements();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to add monthly requirement');
  }
};

const hideOrRestoreMonthlyRequirement = async (
  item: DealerMonthlyRequirement,
  restore = false,
) => {
  const reason = window.prompt(
    restore ? 'Reason for restoring?' : 'Reason for hiding?',
    restore ? 'Valid requirement' : 'Test / wrong entry',
  );

  if (reason === null) return;

  try {
    await axios.patch(
      `${API_BASE_URL}/project/dealer-monthly-requirement/${item.id}/${restore ? 'restore' : 'hide'}`,
      { reason },
      { headers: headers() },
    );

    fetchMonthlyRequirements();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update requirement');
  }
};

const updateDealerComplaintStatus = async (
  id: number,
  status?: string,
  adminRemarks?: string,
) => {
  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/complaints/${id}`,
      { status, adminRemarks },
      { headers: headers() },
    );

    alert('Complaint updated');
    fetchDealerComplaints();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update complaint');
  }
};

const creditDueDateValue = orderForm.creditDueDate
  ? dayjs(orderForm.creditDueDate)
  : null;

const orderDeliveryDateValue = orderForm.expectedDeliveryAt
  ? dayjs(orderForm.expectedDeliveryAt)
  : null;

const orderDeliveryTimeValue = orderForm.expectedDeliveryAt
  ? dayjs(orderForm.expectedDeliveryAt)
  : null;

const adminDeliveryDateValue = adminExpectedDeliveryAt
  ? dayjs(adminExpectedDeliveryAt)
  : null;

const adminDeliveryTimeValue = adminExpectedDeliveryAt
  ? dayjs(adminExpectedDeliveryAt)
  : null;

const updateOrderCreditDate = (newDate: Dayjs | null) => {
  setOrderForm((prev) => ({
    ...prev,
    creditDueDate: newDate ? newDate.format('YYYY-MM-DD') : '',
  }));
};

const updateOrderDeliveryDatePart = (newDate: Dayjs | null) => {
  if (!newDate) {
    setOrderForm((prev) => ({
      ...prev,
      expectedDeliveryAt: '',
    }));
    return;
  }

  const base = orderForm.expectedDeliveryAt
    ? dayjs(orderForm.expectedDeliveryAt)
    : dayjs();

  const merged = newDate
    .hour(base.hour())
    .minute(base.minute())
    .second(0)
    .millisecond(0);

  setOrderForm((prev) => ({
    ...prev,
    expectedDeliveryAt: merged.format('YYYY-MM-DDTHH:mm'),
  }));
};

const updateOrderDeliveryTimePart = (newTime: Dayjs | null) => {
  if (!newTime) return;

  const base = orderForm.expectedDeliveryAt
    ? dayjs(orderForm.expectedDeliveryAt)
    : dayjs();

  const merged = base
    .hour(newTime.hour())
    .minute(newTime.minute())
    .second(0)
    .millisecond(0);

  setOrderForm((prev) => ({
    ...prev,
    expectedDeliveryAt: merged.format('YYYY-MM-DDTHH:mm'),
  }));
};

const updateAdminDeliveryDatePart = (newDate: Dayjs | null) => {
  if (!newDate) {
    setAdminExpectedDeliveryAt('');
    return;
  }

  const base = adminExpectedDeliveryAt
    ? dayjs(adminExpectedDeliveryAt)
    : dayjs();

  const merged = newDate
    .hour(base.hour())
    .minute(base.minute())
    .second(0)
    .millisecond(0);

  setAdminExpectedDeliveryAt(merged.format('YYYY-MM-DDTHH:mm'));
};

const updateAdminDeliveryTimePart = (newTime: Dayjs | null) => {
  if (!newTime) return;

  const base = adminExpectedDeliveryAt
    ? dayjs(adminExpectedDeliveryAt)
    : dayjs();

  const merged = base
    .hour(newTime.hour())
    .minute(newTime.minute())
    .second(0)
    .millisecond(0);

  setAdminExpectedDeliveryAt(merged.format('YYYY-MM-DDTHH:mm'));
};

  return (
    <div className="w-full max-w-full overflow-x-hidden px-3 pb-6 sm:mx-auto sm:max-w-7xl sm:px-4">
      <div className="rounded-2xl bg-white p-5 shadow">
        <h1 className="text-2xl font-bold text-gray-800">Trading Account</h1>
        <p className="mt-1 text-sm text-gray-500">
          Dealer orders, catalog, payments, delivery status and trading analytics.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-5">
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-gray-500">Orders</p>
          <p className="text-xl font-bold">{analytics.totalOrders || 0}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-gray-500">Sales</p>
          <p className="text-xl font-bold">{money(analytics.totalSales)}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-gray-500">Paid</p>
          <p className="text-xl font-bold text-green-700">
            {money(analytics.totalPaid)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-gray-500">Pending</p>
          <p className="text-xl font-bold text-red-700">
            {money(analytics.totalPending)}
          </p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow">
          <p className="text-xs text-gray-500">Overdue Credit</p>
          <p className="text-xl font-bold text-orange-700">
            {analytics.overdueCreditOrders || 0}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto pb-2">
  <div className="flex min-w-max gap-2">
        {[
  ['dealers', 'Dealer Master'],
  ['catalog', 'Catalog & Order'],
  ['orders', 'Orders / Payments / Comments'],
  ['notifications', 'Notifications'],
  ['monthly', 'Monthly Planning'],
  ['credit', 'Credit Reminders'],
  ['ledger', 'Dealer Ledger'],
  ['complaints', 'Dealer Complaints'],
].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveTab(key as any)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeTab === key
                ? 'bg-blue-600 text-white'
                : 'border bg-white text-gray-700'
            }`}
          >
            {label}
          </button>
        ))}

        <button
          onClick={refreshAll}
          className="rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white"
        >
          Refresh
        </button>
        </div>
</div>

      <div className="rounded-2xl bg-white p-4 shadow">
        <div className="grid gap-3 md:grid-cols-3">
          {activeTab === 'dealers' && (
            <>
              <input
                placeholder="Search dealer name / phone / GST"
                value={dealerSearch}
                onChange={(e) => setDealerSearch(e.target.value)}
                className="rounded-xl border p-3"
              />
              <input
                placeholder="Branch / City"
                value={dealerBranch}
                onChange={(e) => setDealerBranch(e.target.value)}
                className="rounded-xl border p-3"
              />
              <label className="flex items-center gap-2 rounded-xl border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={showHiddenDealers}
                  onChange={(e) => setShowHiddenDealers(e.target.checked)}
                />
                View Hidden Dealers
              </label>
            </>
          )}

          {activeTab === 'catalog' && (
            <input
              placeholder="Search material / category / brand"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              className="rounded-xl border p-3 md:col-span-2"
            />
          )}

          {activeTab === 'orders' && (
            <>
              <input
                placeholder="Search order / dealer / phone"
                value={orderSearch}
                onChange={(e) => setOrderSearch(e.target.value)}
                className="rounded-xl border p-3"
              />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-xl border p-3"
              >
                <option value="">All Order Status</option>
                <option value="SUBMITTED">Submitted</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="PARTIALLY_ACCEPTED">Partially Accepted</option>
                <option value="POSTPONED">Postponed</option>
                <option value="STOCK_OUT">Stock Out</option>
                <option value="DISPATCHED">Dispatched</option>
                <option value="DELIVERED">Delivered</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <select
                value={dealerFeedbackFilter}
                onChange={(e) =>
                  setDealerFeedbackFilter(e.target.value)
                }
                className="rounded-xl border p-3"
              >
                {dealerFeedbackOptions.map(option => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <label className="flex items-center gap-2 rounded-xl border p-3 text-sm">
                <input
                  type="checkbox"
                  checked={showHiddenOrders}
                  onChange={(e) => setShowHiddenOrders(e.target.checked)}
                />
                View Hidden Orders
              </label>
            </>
          )}
        </div>

        <div className="mt-3 flex gap-2">
          <button
            onClick={applyFilters}
            className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Apply Filters
          </button>
          <button
            onClick={resetFilters}
            className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold"
          >
            Reset
          </button>
        </div>
      </div>

      {loading && <div className="rounded-2xl bg-white p-4 shadow">Loading...</div>}

      {activeTab === 'dealers' && (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-5 shadow">
            <h2 className="text-lg font-bold text-gray-800">
              {editingDealerId ? 'Edit Dealer' : 'Add Dealer'}
            </h2>

            <div className="mt-4 grid gap-3 md:grid-cols-2">
              <input placeholder="Dealer Name" value={dealerForm.vendorName} onChange={(e) => setDealerForm({ ...dealerForm, vendorName: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="Contact Person" value={dealerForm.contactPerson} onChange={(e) => setDealerForm({ ...dealerForm, contactPerson: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="Phone" value={dealerForm.phone} onChange={(e) => setDealerForm({ ...dealerForm, phone: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="Email" value={dealerForm.email} onChange={(e) => setDealerForm({ ...dealerForm, email: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="GST Number" value={dealerForm.gstNumber} onChange={(e) => setDealerForm({ ...dealerForm, gstNumber: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="Branch / City" value={dealerForm.city} onChange={(e) => setDealerForm({ ...dealerForm, city: e.target.value })} className="rounded-xl border p-3" />
              <input placeholder="State" value={dealerForm.state} onChange={(e) => setDealerForm({ ...dealerForm, state: e.target.value })} className="rounded-xl border p-3" />
              <input type="number" placeholder="Opening Balance" value={dealerForm.openingBalance} onChange={(e) => setDealerForm({ ...dealerForm, openingBalance: e.target.value })} className="rounded-xl border p-3" />
            </div>

            <textarea placeholder="Address" value={dealerForm.address} onChange={(e) => setDealerForm({ ...dealerForm, address: e.target.value })} className="mt-3 w-full rounded-xl border p-3" />
            <textarea placeholder="Remarks" value={dealerForm.remarks} onChange={(e) => setDealerForm({ ...dealerForm, remarks: e.target.value })} className="mt-3 w-full rounded-xl border p-3" />

                <div className="mt-4 rounded-xl border bg-gray-50 p-4">
  <p className="text-sm font-bold text-gray-800">
    Referred By
  </p>

  <div className="mt-3 grid gap-3 md:grid-cols-2">
    <select
      value={dealerForm.referredByType}
      onChange={(e) => {
        const value = e.target.value;

        setDealerForm((prev) => ({
          ...prev,
          referredByType: value,

          referredByStaffId: '',
          referredByStaffName: '',
          referredByStaffRole: '',

          referredByExternalName: '',
          referredByExternalPhone: '',
        }));

        setReferralStaffSearch('');
        setReferralStaffOptions([]);
        setReferralStaffDropdownOpen(false);
      }}
      className="rounded-xl border bg-white p-3"
    >
      <option value="">
        No Referral
      </option>

      <option value="STAFF">
        Internal Staff
      </option>

      <option value="EXTERNAL">
        External Person
      </option>
    </select>
  </div>

  {dealerForm.referredByType ===
    'STAFF' && (
    <div className="relative mt-3">
      <input
        type="text"
        value={referralStaffSearch}
        placeholder="Search staff by name / mobile / role"
        onFocus={() => {
          setReferralStaffDropdownOpen(
            true,
          );

          searchReferralStaff(
            referralStaffSearch,
          );
        }}
        onChange={(e) => {
          const value = e.target.value;

          setReferralStaffSearch(value);
          setReferralStaffDropdownOpen(
            true,
          );

          setDealerForm((prev) => ({
            ...prev,
            referredByStaffId: '',
            referredByStaffName: '',
            referredByStaffRole: '',
          }));

          searchReferralStaff(value);
        }}
        className="w-full rounded-xl border bg-white p-3"
      />

      {dealerForm.referredByStaffId && (
        <div className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
          <span className="font-semibold text-green-800">
            Selected:{' '}
            {dealerForm.referredByStaffName}
          </span>

          {dealerForm.referredByStaffRole && (
            <span className="text-green-700">
              {' '}
              — {dealerForm.referredByStaffRole}
            </span>
          )}
        </div>
      )}

      {referralStaffDropdownOpen && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
          {referralStaffLoading ? (
            <div className="p-3 text-sm text-gray-500">
              Searching staff...
            </div>
          ) : referralStaffOptions.length ? (
            referralStaffOptions.map(
              (staff) => (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => {
                    setDealerForm(
                      (prev) => ({
                        ...prev,

                        referredByStaffId:
                          String(staff.id),

                        referredByStaffName:
                          staff.fullName,

                        referredByStaffRole:
                          staff.role || '',
                      }),
                    );

                    setReferralStaffSearch(
                      staff.fullName,
                    );

                    setReferralStaffDropdownOpen(
                      false,
                    );
                  }}
                  className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-gray-50"
                >
                  <p className="font-semibold text-gray-800">
                    {staff.fullName}
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    {[
                      staff.role,
                      staff.mobile,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </button>
              ),
            )
          ) : (
            <div className="p-3 text-sm text-gray-500">
              No matching staff found
            </div>
          )}
        </div>
      )}
    </div>
  )}

  {dealerForm.referredByType ===
    'EXTERNAL' && (
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <input
        type="text"
        placeholder="External Person Name"
        value={
          dealerForm.referredByExternalName
        }
        onChange={(e) =>
          setDealerForm((prev) => ({
            ...prev,
            referredByExternalName:
              e.target.value,
          }))
        }
        className="rounded-xl border bg-white p-3"
      />

      <input
        type="tel"
        placeholder="External Person Phone"
        value={
          dealerForm.referredByExternalPhone
        }
        onChange={(e) =>
          setDealerForm((prev) => ({
            ...prev,
            referredByExternalPhone:
              e.target.value,
          }))
        }
        className="rounded-xl border bg-white p-3"
      />
    </div>
  )}
</div>

            <button onClick={saveDealer} className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white">
              {editingDealerId ? 'Update Dealer' : 'Add Dealer'}
            </button>

            {editingDealerId && (
              <button onClick={resetDealerForm} className="ml-3 mt-4 rounded-xl bg-gray-600 px-5 py-3 font-semibold text-white">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-white p-5 shadow">
            <h2 className="text-lg font-bold text-gray-800">Dealer List</h2>

            <div className="mt-4 space-y-3">
              {dealers.length === 0 ? (
                <p className="text-sm text-gray-500">No dealers found</p>
              ) : (
                dealers.map((dealer) => (
                  <div key={dealer.id} className={`rounded-xl border p-4 ${dealer.isActive === false ? 'bg-gray-100 opacity-70' : ''}`}>
                    <p className="font-bold">{dealer.vendorName}</p>
                    <p className="text-sm text-gray-500">{dealer.contactPerson || '-'} | {dealer.phone || '-'}</p>
                    <p className="text-sm text-gray-500">{dealer.city || '-'} | GST: {dealer.gstNumber || '-'}</p>
                    <p className="text-sm text-gray-500">Opening Balance: {money(dealer.openingBalance)}</p>

                    {dealer.referredByType && (
  <div className="mt-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
    <span className="font-semibold text-gray-700">
      Referred By:{' '}
    </span>

    {dealer.referredByType === 'STAFF' ? (
      <span className="text-gray-600">
        {dealer.referredByStaffName || '-'}
        {dealer.referredByStaffRole
          ? ` (${dealer.referredByStaffRole})`
          : ''}
      </span>
    ) : (
      <span className="text-gray-600">
        {dealer.referredByExternalName || '-'}
        {dealer.referredByExternalPhone
          ? ` | ${dealer.referredByExternalPhone}`
          : ''}
      </span>
    )}
  </div>
)}

                    <div className="mt-3 flex flex-wrap gap-2">
  <button
    onClick={() => startEditDealer(dealer)}
    className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
  >
    Edit
  </button>

  <button
    onClick={() => openResetPasswordModal(dealer)}
    className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white"
  >
    Reset Password
  </button>

  <button
    onClick={() => toggleDealer(dealer)}
    className={`rounded-xl px-3 py-2 text-sm font-semibold text-white ${
      dealer.isActive === false ? 'bg-green-600' : 'bg-red-600'
    }`}
  >
    {dealer.isActive === false ? 'Restore' : 'Hide'}
  </button>
</div>
                  </div>
                ))
              )}
            </div>

            <Pagination page={dealerPage} totalPages={dealerTotalPages} setPage={setDealerPage} />
          </div>
        </div>
      )}

      {activeTab === 'catalog' && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          <div className="min-w-0 rounded-2xl bg-white p-4 shadow sm:p-5">
            <h2 className="text-lg font-bold text-gray-800">Dealer Catalog</h2>

            <div className="mt-4 space-y-3">
              {catalog.map((item) => (
                <div key={item.id} className="rounded-xl border p-4">
                  <p className="break-words font-bold">{item.name}</p>
                  <p className="break-words text-sm text-gray-500">{item.category || '-'} | {item.brand || '-'} | {item.unit || '-'}</p>
                  <p className="text-sm text-blue-700">Without GST: {money(item.sellingRate)} | With GST: {money(item.sellingRateWithGst)}</p>
                  <p className="text-sm text-green-700">Stock Available: {Number(item.availableQuantity || 0)}</p>
                </div>
              ))}
            </div>

            <Pagination page={catalogPage} totalPages={catalogTotalPages} setPage={setCatalogPage} />
          </div>

          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
  <h2 className="text-lg font-bold text-gray-800">
    Create Dealer Order
  </h2>

            <div className="mt-4 grid min-w-0 grid-cols-2 gap-3">
              <div className="relative min-w-0">
  <input
    type="text"
    value={orderDealerSearch}
    onFocus={() => {
      setOrderDealerDropdownOpen(true);

      if (!orderDealerOptions.length) {
        searchOrderDealers(
          orderDealerSearch,
        );
      }
    }}
    onChange={(e) => {
      const value = e.target.value;

      setOrderDealerSearch(value);
      setOrderDealerDropdownOpen(true);

      setOrderForm((prev) => ({
        ...prev,
        dealerId: '',
      }));

      setSelectedOrderDealer(null);
    }}
    placeholder="Search Dealer by name / firm / phone"
    className="w-full min-w-0 rounded-xl border p-3"
  />

  {orderForm.dealerId &&
    selectedOrderDealer && (
      <div className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
        <p className="font-semibold text-green-800">
          Selected: {selectedOrderDealer.name}
        </p>

        <p className="text-xs text-green-700">
          {[
            selectedOrderDealer.firmName,
            selectedOrderDealer.phone,
          ]
            .filter(Boolean)
            .join(' • ')}
        </p>
      </div>
    )}

  {orderDealerDropdownOpen && (
    <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
      {orderDealerLoading ? (
        <div className="p-3 text-sm text-gray-500">
          Searching dealers...
        </div>
      ) : orderDealerOptions.length ? (
        orderDealerOptions.map(
          (dealer) => (
            <button
              key={dealer.id}
              type="button"
              onClick={() => {
                setOrderForm(
                  (prev) => ({
                    ...prev,
                    dealerId:
                      String(dealer.id),
                  }),
                );

                setSelectedOrderDealer(
                  dealer,
                );

                setOrderDealerSearch(
                  dealer.name,
                );

                setOrderDealerDropdownOpen(
                  false,
                );
              }}
              className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-gray-50"
            >
              <p className="font-semibold text-gray-800">
                {dealer.name}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {[
                  dealer.firmName,
                  dealer.contactPerson,
                  dealer.phone,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </button>
          ),
        )
      ) : (
        <div className="p-3 text-sm text-gray-500">
          No matching dealer found
        </div>
      )}
    </div>
  )}
</div>

              <select value={orderForm.paymentType} onChange={(e) => setOrderForm({ ...orderForm, paymentType: e.target.value })} className="w-full min-w-0 rounded-xl border p-3">
                <option value="CASH">Cash</option>
                <option value="CREDIT">Credit</option>
                <option value="ONLINE">Online</option>
                <option value="CHEQUE">Cheque</option>
              </select>

              <div className="col-span-2 min-w-0">
  <LocalizationProvider dateAdapter={AdapterDayjs}>
    <DatePicker
      label="Credit Due Date"
      value={creditDueDateValue}
      onChange={updateOrderCreditDate}
      slotProps={{
        textField: {
          fullWidth: true,
        },
      }}
    />
  </LocalizationProvider>
</div>

              <div className="col-span-2 min-w-0">
  <LocalizationProvider dateAdapter={AdapterDayjs}>
    <div className="grid min-w-0 grid-cols-2 gap-3">
      <DatePicker
        label="Expected Delivery Date"
        value={orderDeliveryDateValue}
        onChange={updateOrderDeliveryDatePart}
        slotProps={{
          textField: {
            fullWidth: true,
          },
        }}
      />

      <MobileTimePicker
        label="Expected Delivery Time"
        value={orderDeliveryTimeValue}
        onChange={updateOrderDeliveryTimePart}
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

              <input
  placeholder="Assigned Staff Name"
  value={orderForm.assignedStaffName}
  onChange={(e) =>
    setOrderForm({
      ...orderForm,
      assignedStaffName: e.target.value,
    })
  }
  className="w-full min-w-0 rounded-xl border p-3"
/>

<input
  placeholder="Assigned Staff Phone"
  value={orderForm.assignedStaffPhone}
  onChange={(e) =>
    setOrderForm({
      ...orderForm,
      assignedStaffPhone: e.target.value,
    })
  }
  className="w-full min-w-0 rounded-xl border p-3"
/>
            </div>

            <textarea placeholder="Order Remarks" value={orderForm.remarks} onChange={(e) => setOrderForm({ ...orderForm, remarks: e.target.value })} className="mt-3 w-full rounded-xl border p-3" />

                <div className="mt-4 rounded-xl border bg-gray-50 p-4">
  <p className="text-sm font-bold text-gray-800">
    Referred By
  </p>

  <div className="mt-3">
    <select
      value={orderForm.referredByType}
      onChange={(e) => {
        const value = e.target.value;

        setOrderForm((prev) => ({
          ...prev,
          referredByType: value,
          referredByStaffId: '',
          referredByStaffName: '',
          referredByStaffRole: '',
          referredByExternalName: '',
          referredByExternalPhone: '',
        }));

        setReferralStaffSearch('');
        setReferralStaffOptions([]);
        setReferralStaffDropdownOpen(false);
      }}
      className="w-full rounded-xl border bg-white p-3"
    >
      <option value="">
        No Referral
      </option>

      <option value="STAFF">
        Internal Staff
      </option>

      <option value="EXTERNAL">
        External Person
      </option>
    </select>
  </div>

  {orderForm.referredByType === 'STAFF' && (
    <div className="relative mt-3">
      <input
        type="text"
        value={referralStaffSearch}
        placeholder="Search staff by name / mobile / role"
        onFocus={() => {
          setReferralStaffDropdownOpen(true);

          searchReferralStaff(
            referralStaffSearch,
          );
        }}
        onChange={(e) => {
          const value = e.target.value;

          setReferralStaffSearch(value);
          setReferralStaffDropdownOpen(true);

          setOrderForm((prev) => ({
            ...prev,
            referredByStaffId: '',
            referredByStaffName: '',
            referredByStaffRole: '',
          }));

          searchReferralStaff(value);
        }}
        className="w-full rounded-xl border bg-white p-3"
      />

      {orderForm.referredByStaffId && (
        <div className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
          <span className="font-semibold text-green-800">
            Selected:{' '}
            {orderForm.referredByStaffName}
          </span>

          {orderForm.referredByStaffRole && (
            <span className="text-green-700">
              {' '}
              — {orderForm.referredByStaffRole}
            </span>
          )}
        </div>
      )}

      {referralStaffDropdownOpen && (
        <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
          {referralStaffLoading ? (
            <div className="p-3 text-sm text-gray-500">
              Searching staff...
            </div>
          ) : referralStaffOptions.length ? (
            referralStaffOptions.map(
              (staff) => (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => {
                    setOrderForm(
                      (prev) => ({
                        ...prev,
                        referredByStaffId:
                          String(staff.id),
                        referredByStaffName:
                          staff.fullName,
                        referredByStaffRole:
                          staff.role || '',
                      }),
                    );

                    setReferralStaffSearch(
                      staff.fullName,
                    );

                    setReferralStaffDropdownOpen(
                      false,
                    );
                  }}
                  className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-gray-50"
                >
                  <p className="font-semibold text-gray-800">
                    {staff.fullName}
                  </p>

                  <p className="mt-1 text-xs text-gray-500">
                    {[
                      staff.role,
                      staff.mobile,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </button>
              ),
            )
          ) : (
            <div className="p-3 text-sm text-gray-500">
              No matching staff found
            </div>
          )}
        </div>
      )}
    </div>
  )}

  {orderForm.referredByType === 'EXTERNAL' && (
    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <input
        type="text"
        placeholder="External Person Name"
        value={
          orderForm.referredByExternalName
        }
        onChange={(e) =>
          setOrderForm((prev) => ({
            ...prev,
            referredByExternalName:
              e.target.value,
          }))
        }
        className="rounded-xl border bg-white p-3"
      />

      <input
        type="tel"
        placeholder="External Person Phone"
        value={
          orderForm.referredByExternalPhone
        }
        onChange={(e) =>
          setOrderForm((prev) => ({
            ...prev,
            referredByExternalPhone:
              e.target.value,
          }))
        }
        className="rounded-xl border bg-white p-3"
      />
    </div>
  )}
</div>

            <div className="mt-4 space-y-3">
              {orderRows.map((row, index) => {
                const item = orderMaterials.find(
  (mat) =>
    String(mat.id) ===
    String(row.materialId),
);

                return (
                  <div
  key={index}
  className="min-w-0 rounded-xl border bg-gray-50/40 p-3"
>
                    <div className="grid min-w-0 grid-cols-2 gap-2">
  <div className="relative col-span-2 min-w-0">
  {(() => {
    const selectedMaterial =
      orderMaterials.find(
        (mat) =>
          String(mat.id) ===
          String(row.materialId),
      );

    const currentSearch =
      orderMaterialSearches[index] ?? '';

    const normalizedSearch =
      currentSearch
        .trim()
        .toLowerCase();

    const filteredOrderMaterials =
      orderMaterials
        .filter((mat) => {
          if (!normalizedSearch) {
            return true;
          }

          const searchableText = [
            mat.name,
            mat.brand,
            mat.category,
            mat.dealerCategory,
            mat.hsnCode,
            mat.vendorPreferredName,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

          return searchableText.includes(
            normalizedSearch,
          );
        })
        .slice(0, 50);

    return (
      <>
        <label className="mb-1 block text-xs font-semibold text-gray-500">
          Material
        </label>

        <input
          type="text"
          value={
            openMaterialSearchIndex === index
              ? currentSearch
              : selectedMaterial
                ? selectedMaterial.name || ''
                : currentSearch
          }
          placeholder="Search material, brand, category or HSN..."
          onFocus={() => {
            setOpenMaterialSearchIndex(index);

            /*
             * Start with an empty search when
             * opening an already selected material.
             */
            if (selectedMaterial) {
              setOrderMaterialSearches(
                (prev) => ({
                  ...prev,
                  [index]: '',
                }),
              );
            }
          }}
          onChange={(e) => {
            setOrderMaterialSearches(
              (prev) => ({
                ...prev,
                [index]:
                  e.target.value,
              }),
            );

            setOpenMaterialSearchIndex(
              index,
            );
          }}
          className="w-full min-w-0 rounded-xl border p-3"
        />

        {selectedMaterial &&
          openMaterialSearchIndex !== index && (
            <div className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs">
              <p className="break-words font-semibold text-blue-900">
                {selectedMaterial.name}
              </p>

              <p className="mt-1 break-words text-blue-700">
                {selectedMaterial.brand ||
                  'No brand'}

                {' • '}

                {selectedMaterial.category ||
                  selectedMaterial.dealerCategory ||
                  'No category'}

                {' • HSN '}

                {selectedMaterial.hsnCode ||
                  '-'}
              </p>
            </div>
          )}

        {openMaterialSearchIndex === index && (
          <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-xl border bg-white shadow-xl">
            {filteredOrderMaterials.length >
            0 ? (
              filteredOrderMaterials.map(
                (mat) => (
                  <button
                    key={mat.id}
                    type="button"
                    onMouseDown={(e) => {
                      /*
                       * Prevent input blur before
                       * material selection executes.
                       */
                      e.preventDefault();
                    }}
                    onClick={() => {
                      updateOrderRow(
                        index,
                        'materialId',
                        String(mat.id),
                      );

                      setOrderMaterialSearches(
                        (prev) => ({
                          ...prev,
                          [index]: '',
                        }),
                      );

                      setOpenMaterialSearchIndex(
                        null,
                      );
                    }}
                    className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-blue-50"
                  >
                    <p className="break-words text-sm font-semibold text-gray-900">
                      {mat.name || 'Unnamed Material'}
                    </p>

                    <p className="mt-1 break-words text-xs text-gray-500">
                      {mat.brand ||
                        'No brand'}

                      {' • '}

                      {mat.category ||
                        mat.dealerCategory ||
                        'No category'}

                      {' • HSN '}

                      {mat.hsnCode || '-'}
                    </p>

                    <p className="mt-1 text-xs font-semibold text-blue-700">
                      {money(
                        mat.sellingRateWithGst,
                      )}
                      {' incl. GST'}
                    </p>
                  </button>
                ),
              )
            ) : (
              <div className="p-4 text-center text-sm text-gray-500">
                No matching material found
              </div>
            )}
          </div>
        )}
      </>
    );
  })()}
</div>

  <input
    type="number"
    placeholder="Quantity"
    value={row.quantity}
    onChange={(e) =>
      updateOrderRow(index, 'quantity', e.target.value)
    }
    className="w-full min-w-0 rounded-xl border p-3"
  />

  <input
    type="number"
    placeholder="Discount"
    value={row.discountAmount}
    onChange={(e) =>
      updateOrderRow(index, 'discountAmount', e.target.value)
    }
    className="w-full min-w-0 rounded-xl border p-3"
  />

  <div className="col-span-2 flex flex-wrap justify-end gap-2">
  {row.materialId && (
    <button
      type="button"
      onClick={() => {
        updateOrderRow(
          index,
          'materialId',
          '',
        );

        setOrderMaterialSearches(
          (prev) => ({
            ...prev,
            [index]: '',
          }),
        );

        setOpenMaterialSearchIndex(
          null,
        );
      }}
      className="rounded-lg bg-gray-200 px-4 py-2 text-xs font-semibold text-gray-700"
    >
      Change Material
    </button>
  )}

  <button
    type="button"
    onClick={() => removeOrderRow(index)}
      className="rounded-lg bg-red-100 px-4 py-2 text-xs font-semibold text-red-700"
    >
      Remove
    </button>
  </div>
</div>

                    {item && <p className="mt-2 text-xs text-gray-500">Rate without GST {money(item.sellingRate)} | GST {item.gstPercent || 0}% | Stock {item.availableQuantity || 0}</p>}
                  </div>
                );
              })}
            </div>

            <button onClick={addOrderRow} className="mt-3 rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white">+ Add Material</button>

            <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm">
              <p>Subtotal: {money(orderPreview.subtotal)}</p>
              <p>Discount: {money(orderPreview.discount)}</p>
              <p>GST: {money(orderPreview.gst)}</p>
              <p className="font-bold">Total: {money(orderPreview.total)}</p>
            </div>

            <button onClick={createDealerOrder} className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white">Create Dealer Order</button>
          </div>
        </div>
      )}

      {activeTab === 'orders' && (
        <div className="grid w-full max-w-full min-w-0 gap-5 overflow-hidden xl:grid-cols-2">
          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
            <h2 className="text-lg font-bold">Dealer Orders</h2>

            <div className="mt-4 min-w-0 space-y-3">
              {orders.map((order) => (
                <div
  key={order.id}
  className={`w-full max-w-full min-w-0 overflow-hidden rounded-xl border p-4 ${
    order.isHidden
      ? 'bg-gray-100 opacity-70'
      : 'bg-white'
  }`}
>
                  <button
  onClick={() => openOrder(order.id)}
  className="block w-full min-w-0 text-left"
>
                    <p className="break-words font-bold">
  {order.orderNumber || `Order #${order.id}`} - {order.dealerName}
</p>
                    <p className="text-sm text-gray-500">{order.status} | {order.paymentType} | {order.branchName || '-'}</p>

                    <div className="my-2 flex flex-wrap items-center gap-2">
                      <span className="text-xs text-gray-500">
                        Dealer Feedback:
                      </span>
                      <DealerFeedbackBadge
                        status={order.dealerFeedbackStatus}
                      />
                    </div>

                    {order.dealerFeedback?.feedbackReason && (
                      <p className="mb-2 break-words text-xs text-red-700">
                        Reason: {order.dealerFeedback.feedbackReason}
                      </p>
                    )}
                    <p className="text-sm">Total {money(order.totalAmount)} | Paid {money(order.paidAmount)} | Pending {money(order.pendingAmount)}</p>
                    {order.expectedDeliveryAt && <p className="text-xs text-blue-700">Delivery: {new Date(order.expectedDeliveryAt).toLocaleString('en-IN')}</p>}
                  </button>

                  <button onClick={() => hideOrRestoreOrder(order, !!order.isHidden)} className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold text-white ${order.isHidden ? 'bg-green-600' : 'bg-red-600'}`}>
                    {order.isHidden ? 'Restore Order' : 'Hide Order'}
                  </button>
                </div>
              ))}
            </div>

            <Pagination page={orderPage} totalPages={orderTotalPages} setPage={setOrderPage} />
          </div>

          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
            {!selectedOrder ? (
              <p className="text-sm text-gray-500">Select an order to view details</p>
            ) : (
              <div className="w-full max-w-full min-w-0 space-y-4">
                <div className="min-w-0">
  <h2 className="break-words text-lg font-bold">
    {selectedOrder.order?.orderNumber} - {selectedOrder.order?.dealerName}
  </h2>
                  <p className="text-sm text-gray-500">Total {money(selectedOrder.order?.totalAmount)} | Pending {money(selectedOrder.order?.pendingAmount)}</p>

                  <DealerFeedbackDetails
                    feedback={selectedOrder.dealerFeedback}
                  />

                  <div className="mt-3 rounded-xl bg-gray-50 p-3 text-sm">
  <p className="font-semibold text-gray-700">
    Assigned Staff
  </p>
  <p className="text-gray-600">
    {selectedOrder.order?.assignedStaffName || '-'} |{' '}
    {selectedOrder.order?.assignedStaffPhone || '-'}
  </p>

  {selectedOrder.order?.assignedStaffPhone && (
    <a
      href={`tel:${selectedOrder.order.assignedStaffPhone}`}
      className="mt-2 inline-block rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white"
    >
      Call Staff
    </a>
  )}
</div>

<div className="mt-3 rounded-xl border p-3 text-sm">
  <div className="flex flex-wrap items-center justify-between gap-2">
    <p className="font-semibold text-gray-700">
      Referred By
    </p>

    {!editingOrderReferral && (
      <button
        type="button"
        onClick={() => {
          const order =
            selectedOrder.order;

          setOrderReferralForm({
            referredByType:
              order?.referredByType || '',

            referredByStaffId:
              order?.referredByStaffId
                ? String(
                    order.referredByStaffId,
                  )
                : '',

            referredByStaffName:
              order?.referredByStaffName ||
              '',

            referredByStaffRole:
              order?.referredByStaffRole ||
              '',

            referredByExternalName:
              order?.referredByExternalName ||
              '',

            referredByExternalPhone:
              order?.referredByExternalPhone ||
              '',
          });

          setReferralStaffSearch(
            order?.referredByType ===
              'STAFF'
              ? order?.referredByStaffName ||
                  ''
              : '',
          );

          setReferralStaffOptions([]);
          setReferralStaffDropdownOpen(
            false,
          );

          setEditingOrderReferral(true);
        }}
        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
      >
        Edit Referral
      </button>
    )}
  </div>

  {!editingOrderReferral ? (
    <div className="mt-2 text-gray-600">
      {!selectedOrder.order?.referredByType ? (
        <p>No referral assigned</p>
      ) : selectedOrder.order
          ?.referredByType === 'STAFF' ? (
        <p>
          {
            selectedOrder.order
              ?.referredByStaffName
          }
          {selectedOrder.order
            ?.referredByStaffRole
            ? ` (${selectedOrder.order.referredByStaffRole})`
            : ''}
        </p>
      ) : (
        <p>
          {
            selectedOrder.order
              ?.referredByExternalName
          }
          {selectedOrder.order
            ?.referredByExternalPhone
            ? ` | ${selectedOrder.order.referredByExternalPhone}`
            : ''}
        </p>
      )}
    </div>
  ) : (
    <div className="mt-3 space-y-3">
      <select
        value={
          orderReferralForm.referredByType
        }
        onChange={(e) => {
          const value = e.target.value;

          setOrderReferralForm(
            (prev) => ({
              ...prev,
              referredByType: value,
              referredByStaffId: '',
              referredByStaffName: '',
              referredByStaffRole: '',
              referredByExternalName: '',
              referredByExternalPhone: '',
            }),
          );

          setReferralStaffSearch('');
          setReferralStaffOptions([]);
          setReferralStaffDropdownOpen(
            false,
          );
        }}
        className="w-full rounded-xl border bg-white p-3"
      >
        <option value="">
          No Referral
        </option>

        <option value="STAFF">
          Internal Staff
        </option>

        <option value="EXTERNAL">
          External Person
        </option>
      </select>

      {orderReferralForm.referredByType ===
        'STAFF' && (
        <div className="relative">
          <input
            type="text"
            value={referralStaffSearch}
            placeholder="Search staff by name / mobile / role"
            onFocus={() => {
              setReferralStaffDropdownOpen(
                true,
              );

              searchReferralStaff(
                referralStaffSearch,
              );
            }}
            onChange={(e) => {
              const value =
                e.target.value;

              setReferralStaffSearch(
                value,
              );

              setReferralStaffDropdownOpen(
                true,
              );

              setOrderReferralForm(
                (prev) => ({
                  ...prev,
                  referredByStaffId: '',
                  referredByStaffName: '',
                  referredByStaffRole: '',
                }),
              );

              searchReferralStaff(value);
            }}
            className="w-full rounded-xl border bg-white p-3"
          />

          {orderReferralForm.referredByStaffId && (
            <div className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2">
              <span className="font-semibold text-green-800">
                Selected:{' '}
                {
                  orderReferralForm.referredByStaffName
                }
              </span>

              {orderReferralForm.referredByStaffRole && (
                <span className="text-green-700">
                  {' '}
                  —{' '}
                  {
                    orderReferralForm.referredByStaffRole
                  }
                </span>
              )}
            </div>
          )}

          {referralStaffDropdownOpen && (
            <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
              {referralStaffLoading ? (
                <div className="p-3 text-gray-500">
                  Searching staff...
                </div>
              ) : referralStaffOptions.length ? (
                referralStaffOptions.map(
                  (staff) => (
                    <button
                      key={staff.id}
                      type="button"
                      onClick={() => {
                        setOrderReferralForm(
                          (prev) => ({
                            ...prev,
                            referredByStaffId:
                              String(
                                staff.id,
                              ),
                            referredByStaffName:
                              staff.fullName,
                            referredByStaffRole:
                              staff.role ||
                              '',
                          }),
                        );

                        setReferralStaffSearch(
                          staff.fullName,
                        );

                        setReferralStaffDropdownOpen(
                          false,
                        );
                      }}
                      className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-gray-50"
                    >
                      <p className="font-semibold">
                        {staff.fullName}
                      </p>

                      <p className="text-xs text-gray-500">
                        {[
                          staff.role,
                          staff.mobile,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </button>
                  ),
                )
              ) : (
                <div className="p-3 text-gray-500">
                  No matching staff found
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {orderReferralForm.referredByType ===
        'EXTERNAL' && (
        <div className="grid gap-3 md:grid-cols-2">
          <input
            type="text"
            placeholder="External Person Name"
            value={
              orderReferralForm.referredByExternalName
            }
            onChange={(e) =>
              setOrderReferralForm(
                (prev) => ({
                  ...prev,
                  referredByExternalName:
                    e.target.value,
                }),
              )
            }
            className="rounded-xl border p-3"
          />

          <input
            type="tel"
            placeholder="External Person Phone"
            value={
              orderReferralForm.referredByExternalPhone
            }
            onChange={(e) =>
              setOrderReferralForm(
                (prev) => ({
                  ...prev,
                  referredByExternalPhone:
                    e.target.value,
                }),
              )
            }
            className="rounded-xl border p-3"
          />
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={saveOrderReferral}
          className="rounded-lg bg-green-600 px-3 py-2 font-semibold text-white"
        >
          Save Referral
        </button>

        <button
          type="button"
          onClick={() => {
            setEditingOrderReferral(
              false,
            );

            setReferralStaffSearch('');
            setReferralStaffOptions([]);
            setReferralStaffDropdownOpen(
              false,
            );
          }}
          className="rounded-lg bg-gray-600 px-3 py-2 font-semibold text-white"
        >
          Cancel
        </button>
      </div>
    </div>
  )}
</div>

{selectedOrder.order?.deliveryMode === 'DELIVERY' && (
  <div className="mt-3 rounded-xl border p-3">
    <h3 className="font-bold">Delivery Management</h3>

    <div className="mt-2 rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
      <p>
        <span className="font-semibold">Delivery Address:</span>{' '}
        {selectedOrder.order?.deliveryAddress || '-'}
      </p>

      <p className="mt-1">
        <span className="font-semibold">Location Source:</span>{' '}
        {selectedOrder.order?.deliveryLocationSource || '-'}
      </p>

      <p className="mt-1">
        <span className="font-semibold">Auto Distance:</span>{' '}
        {selectedOrder.order?.autoDeliveryDistanceKm
          ? `${selectedOrder.order.autoDeliveryDistanceKm} km`
          : '-'}
      </p>

      <p className="mt-1">
        <span className="font-semibold">Auto Delivery Charge:</span>{' '}
        {money(selectedOrder.order?.autoDeliveryCharge)}
      </p>

      <p className="mt-1">
        <span className="font-semibold">Current Delivery Charge:</span>{' '}
        {money(selectedOrder.order?.deliveryCharge)}
      </p>

      {selectedOrder.order?.deliveryGpsUrl && (
        <p className="mt-2">
          <span className="font-semibold">GPS Location:</span>{' '}
          <a
            href={selectedOrder.order.deliveryGpsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-blue-700 underline"
          >
            Open Map
          </a>
        </p>
      )}

      {(selectedOrder.order?.deliveryLatitude ||
        selectedOrder.order?.deliveryLongitude) && (
        <p className="mt-1 text-xs text-blue-600">
          Coordinates: {selectedOrder.order?.deliveryLatitude || '-'},
          {' '}
          {selectedOrder.order?.deliveryLongitude || '-'}
        </p>
      )}
    </div>

    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <input
        type="number"
        min="0"
        placeholder="Distance KM"
        value={deliveryDistanceKm}
        onChange={(e) => setDeliveryDistanceKm(e.target.value)}
        className="rounded-xl border p-3"
      />

      <button
        onClick={updateDeliveryCharge}
        disabled={deliverySaving}
        className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {deliverySaving ? 'Saving...' : 'Calculate & Save Charge'}
      </button>
    </div>
  </div>
)}

                  <div className="mt-3 flex flex-wrap gap-2">
  <button
    onClick={generateDealerPi}
    className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
  >
    Generate PI
  </button>

    <button
    onClick={openFinalInvoiceModal}
    disabled={finalInvoiceGenerating}
    className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
  >
    Generate Final Invoice
  </button>
</div>
                </div>

                <div className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border p-3">
  <h3 className="break-words font-bold">
    Review / Edit Items Before Final Invoice
  </h3>

  {selectedOrder.items?.map((item: any) => (
    <div
  key={item.id}
  className="mt-3 w-full max-w-full min-w-0 overflow-hidden rounded-xl border bg-gray-50 p-3 text-sm"
>
      <p className="break-words font-semibold">
        {item.materialName}
        {item.itemType === 'KIT' && (
          <span className="ml-2 rounded-full bg-orange-100 px-2 py-1 text-[10px] font-bold text-orange-700">
            KIT
          </span>
        )}
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Ordered Qty: {item.quantity} | Rate: {money(item.sellingRate)} | GST:{' '}
        {item.gstPercent || 0}% | Current Total: {money(item.totalAmount)}
      </p>

      <div className="mt-3 grid min-w-0 gap-2 md:grid-cols-3">
        <input
          type="number"
          min="0"
          max={item.quantity}
          defaultValue={item.acceptedQuantity || 0}
          onChange={(e) => {
            item.acceptedQuantity = e.target.value;
          }}
          className="w-full min-w-0 rounded-lg border p-2 text-sm"
          placeholder="Accepted / Final Qty"
        />

        <input
          type="number"
          min="0"
          defaultValue={item.discountAmount || 0}
          onChange={(e) => {
            item.discountAmount = e.target.value;
          }}
          className="w-full min-w-0 rounded-lg border p-2 text-sm"
          placeholder="Item Discount"
        />

        <input
          type="text"
          defaultValue={item.remarks || ''}
          onChange={(e) => {
            item.remarks = e.target.value;
          }}
          className="w-full min-w-0 rounded-lg border p-2 text-sm"
          placeholder="Item Remarks"
        />
      </div>

      {item.kitSpecification && (
        <pre className="mt-3 w-full max-w-full overflow-hidden whitespace-pre-wrap break-words rounded-lg bg-white p-3 text-xs text-gray-600">
          {item.kitSpecification}
        </pre>
      )}

      <div className="mt-3 flex justify-end">
        <button
          onClick={() =>
            updateDealerOrderItem(
              selectedOrder.order.id,
              item,
            )
          }
          className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
        >
          Save Item
        </button>
      </div>
    </div>
  ))}
</div>

                <div className="rounded-xl border p-3">
                  <h3 className="font-bold">Update Status</h3>
                  <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
                    <select value={adminStatus} onChange={(e) => setAdminStatus(e.target.value)} className="rounded-xl border p-3">
                      <option value="SUBMITTED">Submitted</option>
                      <option value="ACCEPTED">Accepted</option>
                      <option value="PARTIALLY_ACCEPTED">Partially Accepted</option>
                      <option value="POSTPONED">Postponed</option>
                      <option value="STOCK_OUT">Stock Out</option>
                      <option value="DISPATCHED">Dispatched</option>
                      <option value="DELIVERED">Delivered</option>
                      <option value="CANCELLED">Cancelled</option>
                    </select>

                    <LocalizationProvider dateAdapter={AdapterDayjs}>
  <div className="grid min-w-0 gap-3 md:grid-cols-2">
    <DatePicker
      label="Expected Delivery Date"
      value={adminDeliveryDateValue}
      onChange={updateAdminDeliveryDatePart}
      slotProps={{
        textField: {
          fullWidth: true,
        },
      }}
    />

    <MobileTimePicker
      label="Expected Delivery Time"
      value={adminDeliveryTimeValue}
      onChange={updateAdminDeliveryTimePart}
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

                  <textarea placeholder="Admin remarks" value={adminRemarks} onChange={(e) => setAdminRemarks(e.target.value)} className="mt-3 w-full rounded-xl border p-3" />
                  <button onClick={updateOrderStatus} className="mt-3 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white">Save Status</button>
                </div>

                <div className="rounded-xl border p-3">
                  <h3 className="font-bold">Add Payment</h3>
                  <div className="mt-3 grid min-w-0 gap-3 md:grid-cols-2">
                    <input type="number" placeholder="Amount" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} className="w-full min-w-0 rounded-xl border p-3" />
                    <select value={paymentForm.paymentMode} onChange={(e) => setPaymentForm({ ...paymentForm, paymentMode: e.target.value })} className="w-full min-w-0 rounded-xl border p-3">
                      <option value="CASH">Cash</option>
<option value="CREDIT">Credit</option>
<option value="ONLINE">Online</option>
<option value="CHEQUE">Cheque</option>
                    </select>
                    <input placeholder="Transaction ID" value={paymentForm.transactionId} onChange={(e) => setPaymentForm({ ...paymentForm, transactionId: e.target.value })} className="w-full min-w-0 rounded-xl border p-3" />
                    <input
  type="file"
  accept="image/*,application/pdf"
  onChange={(e) =>
    setPaymentReceiptFile(e.target.files?.[0] || null)
  }
  className="w-full min-w-0 rounded-xl border p-3"
/>
                  </div>
                  <textarea placeholder="Payment remarks" value={paymentForm.remarks} onChange={(e) => setPaymentForm({ ...paymentForm, remarks: e.target.value })} className="mt-3 w-full rounded-xl border p-3" />
                  <button onClick={addPayment} className="mt-3 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white">{paymentReceiptUploading ? 'Saving Payment...' : 'Add Payment'}</button>
                </div>

                <div className="rounded-xl border p-3">
  <h3 className="font-bold">Payment History</h3>

  <div className="mt-3 space-y-2">
    {selectedOrder.payments?.length ? (
      selectedOrder.payments.map((payment: any) => (
        <div
          key={payment.id}
          className="rounded-lg bg-gray-50 p-3 text-sm"
        >
          <p className="font-semibold">
            Amount: {money(payment.amount)} | {payment.paymentMode || '-'}
          </p>

          <p className="text-gray-500">
            Status: {payment.status || '-'} | Transaction:{' '}
            {payment.transactionId || '-'}
          </p>

          {payment.remarks && (
            <p className="mt-1 break-words text-gray-500">
              Remarks: {payment.remarks}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
  <button
    onClick={() => updateDealerPaymentStatus(payment.id, 'APPROVED')}
    className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white"
  >
    Approve
  </button>

  <button
    onClick={() => updateDealerPaymentStatus(payment.id, 'REJECTED')}
    className="rounded-lg bg-red-600 px-3 py-2 text-xs font-semibold text-white"
  >
    Reject
  </button>
</div>

{payment.approvalNote && (
  <p className="mt-2 break-words text-xs text-gray-500">
    Approval Note: {payment.approvalNote}
  </p>
)}

          {payment.receiptUrl ? (
            <a
              href={payment.receiptUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 inline-block rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
            >
              View Receipt
            </a>
          ) : (
            <p className="mt-2 text-xs text-gray-400">
              No receipt uploaded
            </p>
          )}
        </div>
      ))
    ) : (
      <p className="text-sm text-gray-500">
        No payments added yet.
      </p>
    )}
  </div>
</div>

                <div className="rounded-xl border p-3">
                  <h3 className="font-bold">Comments</h3>
                  <textarea placeholder="Write comment / complaint" value={commentText} onChange={(e) => setCommentText(e.target.value)} className="mt-3 w-full rounded-xl border p-3" />
                  <button onClick={addComment} className="mt-3 rounded-xl bg-gray-800 px-4 py-2 text-sm font-semibold text-white">Add Comment</button>

                  <div className="mt-3 space-y-2">
                    {selectedOrder.comments?.map((comment: any) => (
                      <div
  key={comment.id}
  className="w-full max-w-full min-w-0 overflow-hidden rounded-lg bg-gray-50 p-3 text-sm"
>
  <p className="break-words">{comment.comment}</p>
                        <p className="text-xs text-gray-500">{comment.createdByName || '-'} | {comment.createdByRole || '-'}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-4 rounded-xl border p-3">
  <h3 className="font-bold">Generated PI / Final Invoices</h3>

  <div className="mt-3 space-y-2">
    {selectedOrderInvoices?.proformaInvoices?.length ? (
      selectedOrderInvoices.proformaInvoices.map((pi: any) => (
        <div
          key={pi.id}
          className="w-full max-w-full min-w-0 overflow-hidden rounded-lg bg-blue-50 p-3 text-sm"
        >
          <p className="font-semibold">
            PI: {pi.invoiceNumber || `#${pi.id}`}
          </p>
          <p>
            Amount: {money(pi.totalAmount)} | Status:{' '}
            {pi.status || '-'}
          </p>
        </div>
      ))
    ) : (
      <p className="text-sm text-gray-500">
        No PI generated yet.
      </p>
    )}

    {selectedOrderInvoices?.finalInvoices?.length ? (
      selectedOrderInvoices.finalInvoices.map((invoice: any) => (
        <div
          key={invoice.id}
          className="w-full max-w-full min-w-0 overflow-hidden rounded-lg bg-green-50 p-3 text-sm"
        >
          <p className="font-semibold">
            Final Invoice:{' '}
            {invoice.invoiceNumber || `#${invoice.id}`}
          </p>
          <p>
            Amount: {money(invoice.totalAmount)} | Paid:{' '}
            {money(invoice.paidAmount)} | Pending:{' '}
            {money(invoice.pendingAmount)}
          </p>
        </div>
      ))
    ) : (
      <p className="text-sm text-gray-500">
        No final invoice generated yet.
      </p>
    )}
  </div>
</div>

<div className="rounded-xl border p-3">
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div>
      <h3 className="font-bold">
        Order Documents
      </h3>

      <p className="mt-1 text-xs text-gray-500">
        Permanent documents linked to this
        Dealer Order. Title, category and type
        remain flexible for future document
        requirements.
      </p>
    </div>

    <label className="flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs font-semibold">
      <input
        type="checkbox"
        checked={
          showHiddenDealerOrderDocuments
        }
        onChange={async (e) => {
          const checked =
            e.target.checked;

          setShowHiddenDealerOrderDocuments(
            checked,
          );

          if (
            selectedOrder?.order?.id
          ) {
            await fetchDealerOrderDocuments(
              selectedOrder.order.id,
              checked,
            );
          }
        }}
      />

      View Hidden
    </label>
  </div>

  <div className="mt-4 rounded-xl bg-gray-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="font-semibold text-gray-800">
          {editingDealerOrderDocumentId
            ? 'Edit Document Details'
            : 'Upload Order Document'}
        </p>

        <p className="mt-1 text-xs text-gray-500">
          Images larger than 1 MB are
          automatically compressed. PDFs are
          uploaded unchanged.
        </p>
      </div>

      {editingDealerOrderDocumentId && (
        <button
          type="button"
          onClick={
            resetDealerOrderDocumentForm
          }
          className="rounded-lg bg-gray-200 px-3 py-2 text-xs font-semibold text-gray-700"
        >
          Cancel Edit
        </button>
      )}
    </div>

    <div className="mt-4 grid min-w-0 gap-3 md:grid-cols-2">
      <div className="min-w-0">
        <input
          list="dealer-order-document-title-suggestions"
          placeholder="Document Title"
          value={
            dealerOrderDocumentForm.title
          }
          onChange={(e) => {
            const value =
              e.target.value;

            setDealerOrderDocumentForm({
              ...dealerOrderDocumentForm,
              title: value,
            });

            fetchDealerOrderDocumentSuggestions(
              'title',
              value,
            );
          }}
          className="w-full min-w-0 rounded-xl border bg-white p-3"
        />

        <datalist id="dealer-order-document-title-suggestions">
          {dealerOrderDocumentTitleSuggestions.map(
            (value) => (
              <option
                key={value}
                value={value}
              />
            ),
          )}
        </datalist>
      </div>

      <div className="min-w-0">
        <input
          list="dealer-order-document-category-suggestions"
          placeholder="Document Category"
          value={
            dealerOrderDocumentForm.category
          }
          onChange={(e) => {
            const value =
              e.target.value;

            setDealerOrderDocumentForm({
              ...dealerOrderDocumentForm,
              category: value,
            });

            fetchDealerOrderDocumentSuggestions(
              'category',
              value,
            );
          }}
          className="w-full min-w-0 rounded-xl border bg-white p-3"
        />

        <datalist id="dealer-order-document-category-suggestions">
          {dealerOrderDocumentCategorySuggestions.map(
            (value) => (
              <option
                key={value}
                value={value}
              />
            ),
          )}
        </datalist>
      </div>

      <div className="min-w-0">
        <input
          list="dealer-order-document-type-suggestions"
          placeholder="Document Type"
          value={
            dealerOrderDocumentForm.documentType
          }
          onChange={(e) => {
            const value =
              e.target.value;

            setDealerOrderDocumentForm({
              ...dealerOrderDocumentForm,
              documentType:
                value,
            });

            fetchDealerOrderDocumentSuggestions(
              'documentType',
              value,
            );
          }}
          className="w-full min-w-0 rounded-xl border bg-white p-3"
        />

        <datalist id="dealer-order-document-type-suggestions">
          {dealerOrderDocumentTypeSuggestions.map(
            (value) => (
              <option
                key={value}
                value={value}
              />
            ),
          )}
        </datalist>
      </div>

      {!editingDealerOrderDocumentId && (
        <input
          id="dealer-order-document-files"
          type="file"
          multiple
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          onChange={(e) =>
            setDealerOrderDocumentFiles(
              Array.from(
                e.target.files || [],
              ),
            )
          }
          className="w-full min-w-0 rounded-xl border bg-white p-3"
        />
      )}

      <div className="min-w-0 md:col-span-2">
        <input
          list="dealer-order-document-tag-suggestions"
          placeholder="Tags separated by commas"
          value={
            dealerOrderDocumentForm.tags
          }
          onChange={(e) => {
            const value =
              e.target.value;

            setDealerOrderDocumentForm({
              ...dealerOrderDocumentForm,
              tags: value,
            });

            const currentTag =
              value
                .split(',')
                .pop()
                ?.trim() ||
              '';

            fetchDealerOrderDocumentSuggestions(
              'tag',
              currentTag,
            );
          }}
          className="w-full min-w-0 rounded-xl border bg-white p-3"
        />

        <datalist id="dealer-order-document-tag-suggestions">
          {dealerOrderDocumentTagSuggestions.map(
            (value) => (
              <option
                key={value}
                value={value}
              />
            ),
          )}
        </datalist>
      </div>

      <textarea
        placeholder="Remarks / Notes"
        value={
          dealerOrderDocumentForm.remarks
        }
        onChange={(e) =>
          setDealerOrderDocumentForm({
            ...dealerOrderDocumentForm,
            remarks:
              e.target.value,
          })
        }
        rows={3}
        className="w-full min-w-0 rounded-xl border bg-white p-3 md:col-span-2"
      />
    </div>

    {dealerOrderDocumentFiles.length >
      0 && (
      <p className="mt-3 rounded-lg bg-blue-50 p-3 text-xs font-semibold text-blue-700">
        {
          dealerOrderDocumentFiles.length
        }{' '}
        file(s) selected
      </p>
    )}

    <button
      type="button"
      onClick={
        uploadDealerOrderDocuments
      }
      disabled={
        dealerOrderDocumentUploading
      }
      className="mt-4 rounded-xl bg-green-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-60"
    >
      {dealerOrderDocumentUploading
        ? editingDealerOrderDocumentId
          ? 'Saving...'
          : 'Uploading...'
        : editingDealerOrderDocumentId
          ? 'Update Document Details'
          : 'Upload Document'}
    </button>
  </div>

  <div className="mt-4 space-y-3">
    {dealerOrderDocumentsLoading ? (
      <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
        Loading order documents...
      </p>
    ) : dealerOrderDocuments.length ===
      0 ? (
      <p className="rounded-xl bg-gray-50 p-4 text-sm text-gray-500">
        No documents attached to this order.
      </p>
    ) : (
      dealerOrderDocuments.map(
        (item: any) => (
          <div
            key={item.id}
            className={`rounded-xl border p-4 ${
              item.isHidden
                ? 'border-red-200 bg-red-50'
                : 'bg-white'
            }`}
          >
            <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="break-words font-bold text-gray-900">
                    {item.title}
                  </p>

                  <span className="rounded-full bg-blue-100 px-2 py-1 text-[10px] font-bold text-blue-700">
                    {item.category}
                  </span>

                  <span className="rounded-full bg-purple-100 px-2 py-1 text-[10px] font-bold text-purple-700">
                    {item.documentType}
                  </span>

                  {item.isHidden && (
                    <span className="rounded-full bg-red-100 px-2 py-1 text-[10px] font-bold text-red-700">
                      HIDDEN
                    </span>
                  )}
                </div>

                <p className="mt-2 break-all text-xs font-semibold text-gray-600">
                  {item.fileName}
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  Uploaded by:{' '}
                  {item.uploadedByName ||
                    '-'}
                  {' · '}
                  {item.uploadedSource ||
                    '-'}
                  {' · '}
                  {item.createdAt
                    ? new Date(
                        item.createdAt,
                      ).toLocaleString(
                        'en-IN',
                      )
                    : '-'}
                </p>

                {Array.isArray(
                  item.tags,
                ) &&
                  item.tags.length >
                    0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.map(
                        (
                          tag: string,
                          index: number,
                        ) => (
                          <span
                            key={`${item.id}-${tag}-${index}`}
                            className="rounded-full bg-gray-100 px-2 py-1 text-[10px] font-semibold text-gray-700"
                          >
                            #{tag}
                          </span>
                        ),
                      )}
                    </div>
                  )}

                {item.remarks && (
                  <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-600">
                    {item.remarks}
                  </p>
                )}

                {item.isHidden &&
                  item.hiddenReason && (
                    <p className="mt-2 text-xs font-semibold text-red-700">
                      Hidden reason:{' '}
                      {
                        item.hiddenReason
                      }
                    </p>
                  )}
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
                <a
                  href={item.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  View
                </a>

                <a
                  href={item.fileUrl}
                  download={
                    item.fileName
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white"
                >
                  Download
                </a>

                {!item.isHidden && (
                  <button
                    type="button"
                    onClick={() =>
                      editDealerOrderDocument(
                        item,
                      )
                    }
                    className="rounded-lg bg-orange-500 px-3 py-2 text-xs font-semibold text-white"
                  >
                    Edit
                  </button>
                )}

                <button
                  type="button"
                  onClick={() =>
                    hideOrRestoreDealerOrderDocument(
                      item,
                      !!item.isHidden,
                    )
                  }
                  className={`rounded-lg px-3 py-2 text-xs font-semibold text-white ${
                    item.isHidden
                      ? 'bg-green-600'
                      : 'bg-red-600'
                  }`}
                >
                  {item.isHidden
                    ? 'Restore'
                    : 'Hide'}
                </button>
              </div>
            </div>
          </div>
        ),
      )
    )}
  </div>
</div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
  <div className="grid min-w-0 gap-5 xl:grid-cols-2">
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
      <h2 className="text-lg font-bold text-gray-800">Send Dealer Notification</h2>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <select
          value={notificationForm.dealerId}
          onChange={(e) => setNotificationForm({ ...notificationForm, dealerId: e.target.value })}
          className="w-full rounded-xl border p-3"
        >
          <option value="">Select Dealer</option>
          {dealers.map((dealer) => (
            <option key={dealer.id} value={dealer.id}>
              {dealer.vendorName}
            </option>
          ))}
        </select>

        <select
          value={notificationForm.notificationType}
          onChange={(e) => setNotificationForm({ ...notificationForm, notificationType: e.target.value })}
          className="w-full rounded-xl border p-3"
        >
          <option value="GENERAL">General</option>
          <option value="OFFER">Offer</option>
          <option value="PAYMENT">Payment</option>
          <option value="DELIVERY">Delivery</option>
        </select>

        <input
          placeholder="Title"
          value={notificationForm.title}
          onChange={(e) => setNotificationForm({ ...notificationForm, title: e.target.value })}
          className="w-full rounded-xl border p-3 md:col-span-2"
        />
      </div>

      <textarea
        placeholder="Message"
        value={notificationForm.message}
        onChange={(e) => setNotificationForm({ ...notificationForm, message: e.target.value })}
        className="mt-3 w-full rounded-xl border p-3"
      />

      <button
        onClick={sendDealerNotification}
        className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white"
      >
        Send Notification
      </button>
    </div>

    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
      <h2 className="text-lg font-bold text-gray-800">Notification History</h2>

      <div className="mt-4 space-y-3">
        {notifications.map((item) => (
          <div key={item.id} className="rounded-xl border p-4">
            <p className="break-words font-bold">{item.title}</p>
            <p className="text-sm text-gray-500">{item.dealerName} | {item.notificationType} | {item.status}</p>
            <p className="mt-2 break-words text-sm">{item.message}</p>
          </div>
        ))}
      </div>

      <Pagination page={notificationPage} totalPages={notificationTotalPages} setPage={setNotificationPage} />
    </div>

    {canManageDealerAnnouncements && (
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5 xl:col-span-2">
  <h2 className="text-lg font-bold text-gray-800">
    {editingDealerAnnouncementId
      ? 'Edit Dealer Announcement'
      : 'Create Dealer Announcement'}
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Send a general announcement to all dealers or selected dealers.
  </p>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    <input
      placeholder="Announcement Title"
      value={
        dealerAnnouncementForm.title
      }
      onChange={(e) =>
        setDealerAnnouncementForm({
          ...dealerAnnouncementForm,
          title: e.target.value,
        })
      }
      className="w-full rounded-xl border p-3 md:col-span-2"
    />

    <select
      value={
        dealerAnnouncementForm.audienceType
      }
      onChange={(e) =>
        setDealerAnnouncementForm({
          ...dealerAnnouncementForm,
          audienceType:
            e.target.value,
          specificDealerIds:
            e.target.value ===
            'SPECIFIC_DEALERS'
              ? dealerAnnouncementForm
                  .specificDealerIds
              : [],
        })
      }
      className="w-full rounded-xl border p-3"
    >
      <option value="ALL_DEALERS">
        All Dealers
      </option>

      <option value="SPECIFIC_DEALERS">
        Specific Dealers
      </option>
    </select>

    <select
      value={
        dealerAnnouncementForm.publishType
      }
      onChange={(e) =>
        setDealerAnnouncementForm({
          ...dealerAnnouncementForm,
          publishType:
            e.target.value,
          publishAt:
            e.target.value ===
            'SCHEDULED'
              ? dealerAnnouncementForm
                  .publishAt
              : '',
        })
      }
      className="w-full rounded-xl border p-3"
    >
      <option value="NOW">
        Publish Now
      </option>

      <option value="SCHEDULED">
        Schedule for Later
      </option>
    </select>
  </div>

  <textarea
    placeholder="Announcement Message"
    value={
      dealerAnnouncementForm.message
    }
    onChange={(e) =>
      setDealerAnnouncementForm({
        ...dealerAnnouncementForm,
        message:
          e.target.value,
      })
    }
    rows={5}
    className="mt-3 w-full rounded-xl border p-3"
  />

  {dealerAnnouncementForm
    .audienceType ===
    'SPECIFIC_DEALERS' && (
    <div className="mt-4 rounded-xl border bg-gray-50 p-4">
      <p className="text-sm font-bold text-gray-800">
        Select Dealers
      </p>

      <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
        {announcementDealerOptions.map(
          (dealer) => {
            const selected =
              dealerAnnouncementForm
                .specificDealerIds
                .includes(
                  dealer.id,
                );

            return (
              <label
                key={dealer.id}
                className="flex cursor-pointer items-center gap-3 rounded-lg border bg-white p-3"
              >
                <input
                  type="checkbox"
                  checked={selected}
                  onChange={() => {
                    setDealerAnnouncementForm(
                      (current) => ({
                        ...current,

                        specificDealerIds:
                          selected
                            ? current
                                .specificDealerIds
                                .filter(
                                  (
                                    id,
                                  ) =>
                                    id !==
                                    dealer.id,
                                )
                            : [
                                ...current
                                  .specificDealerIds,

                                dealer.id,
                              ],
                      }),
                    );
                  }}
                />

                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-gray-800">
                    {dealer.dealerName ||
  dealer.firmName ||
  `Dealer #${dealer.id}`}
                  </p>

                  <p className="text-xs text-gray-500">
                    {dealer.phone ||
                      '-'}
                    {' | '}
                    {dealer.city ||
                      '-'}
                  </p>
                </div>
              </label>
            );
          },
        )}
      </div>

      <p className="mt-3 text-xs font-semibold text-gray-600">
        {
          dealerAnnouncementForm
            .specificDealerIds
            .length
        }{' '}
        dealer(s) selected
      </p>
    </div>
  )}

  {dealerAnnouncementForm
    .publishType ===
    'SCHEDULED' && (
    <div className="mt-4">
      <LocalizationProvider
        dateAdapter={AdapterDayjs}
      >
        <div className="grid gap-3 md:grid-cols-2">
          <DatePicker
            label="Publish Date"
            value={
              dealerAnnouncementForm.publishAt
                ? dayjs(
                    dealerAnnouncementForm.publishAt,
                  )
                : null
            }
            onChange={(
              newDate,
            ) => {
              if (!newDate) {
                setDealerAnnouncementForm(
                  (current) => ({
                    ...current,
                    publishAt: '',
                  }),
                );

                return;
              }

              const currentTime =
                dealerAnnouncementForm.publishAt
                  ? dayjs(
                      dealerAnnouncementForm.publishAt,
                    )
                  : dayjs();

              const merged =
                newDate
                  .hour(
                    currentTime.hour(),
                  )
                  .minute(
                    currentTime.minute(),
                  )
                  .second(0)
                  .millisecond(0);

              setDealerAnnouncementForm(
                (current) => ({
                  ...current,

                  publishAt:
                    merged.format(
                      'YYYY-MM-DDTHH:mm',
                    ),
                }),
              );
            }}
            slotProps={{
              textField: {
                fullWidth: true,
              },
            }}
          />

          <MobileTimePicker
            label="Publish Time"
            value={
              dealerAnnouncementForm.publishAt
                ? dayjs(
                    dealerAnnouncementForm.publishAt,
                  )
                : null
            }
            onChange={(
              newTime,
            ) => {
              if (!newTime) {
                return;
              }

              const currentDate =
                dealerAnnouncementForm.publishAt
                  ? dayjs(
                      dealerAnnouncementForm.publishAt,
                    )
                  : dayjs();

              const merged =
                currentDate
                  .hour(
                    newTime.hour(),
                  )
                  .minute(
                    newTime.minute(),
                  )
                  .second(0)
                  .millisecond(0);

              setDealerAnnouncementForm(
                (current) => ({
                  ...current,

                  publishAt:
                    merged.format(
                      'YYYY-MM-DDTHH:mm',
                    ),
                }),
              );
            }}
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
  )}

  <div className="mt-4 flex flex-wrap gap-4">
    <label className="flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        checked={
          dealerAnnouncementForm.popupRequired
        }
        onChange={(e) =>
          setDealerAnnouncementForm({
            ...dealerAnnouncementForm,

            popupRequired:
              e.target.checked,
          })
        }
      />

      Popup Required
    </label>

    <label className="flex items-center gap-2 text-sm font-medium">
      <input
        type="checkbox"
        checked={
          dealerAnnouncementForm.pushRequired
        }
        onChange={(e) =>
          setDealerAnnouncementForm({
            ...dealerAnnouncementForm,

            pushRequired:
              e.target.checked,
          })
        }
      />

      Push Required
    </label>
  </div>

  <div className="mt-5 flex flex-wrap gap-3">
    <button
      type="button"
      onClick={
        saveDealerAnnouncement
      }
      disabled={
        dealerAnnouncementSaving
      }
      className="rounded-xl bg-purple-600 px-5 py-3 font-semibold text-white disabled:opacity-60"
    >
      {dealerAnnouncementSaving
        ? 'Saving...'
        : editingDealerAnnouncementId
          ? 'Update Announcement'
          : dealerAnnouncementForm.publishType ===
              'SCHEDULED'
            ? 'Schedule Announcement'
            : 'Publish Announcement'}
    </button>

    {editingDealerAnnouncementId && (
      <button
        type="button"
        onClick={() => {
          setEditingDealerAnnouncementId(
            null,
          );

          setDealerAnnouncementForm({
            ...emptyDealerAnnouncementForm,
            specificDealerIds:
              [],
          });
        }}
        className="rounded-xl bg-gray-200 px-5 py-3 font-semibold text-gray-700"
      >
        Cancel Edit
      </button>
    )}
  </div>
</div>
    )}

    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5 xl:col-span-2">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-lg font-bold text-gray-800">
        Dealer Announcement History
      </h2>

      <p className="mt-1 text-sm text-gray-500">
        Bulk announcements created for all dealers
        or selected dealers.
      </p>
    </div>

    <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
      <input
        type="checkbox"
        checked={
          showHiddenDealerAnnouncements
        }
        onChange={(e) => {
          setShowHiddenDealerAnnouncements(
            e.target.checked,
          );

          setDealerAnnouncementPage(
            1,
          );
        }}
      />

      View Hidden
    </label>
  </div>

  <div className="mt-4 space-y-3">
    {dealerAnnouncements.length ===
    0 ? (
      <p className="text-sm text-gray-500">
        No dealer announcements found.
      </p>
    ) : (
      dealerAnnouncements.map(
        (announcement) => (
          <div
            key={
              announcement.id
            }
            className={`rounded-xl border p-4 ${
              announcement.isHidden
                ? 'bg-gray-100 opacity-70'
                : ''
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words font-bold text-gray-900">
                  {
                    announcement.title
                  }
                </p>

                <p className="mt-1 text-xs text-gray-500">
                  Audience:{' '}
                  {announcement.audienceType ||
                    '-'}
                  {' | '}
                  Publish:{' '}
                  {announcement.publishType ||
                    '-'}
                </p>

                <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">
                  {
                    announcement.message
                  }
                </p>

                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-blue-100 px-2 py-1 font-semibold text-blue-700">
                    Popup:{' '}
                    {announcement.popupRequired
                      ? 'Yes'
                      : 'No'}
                  </span>

                  <span className="rounded-full bg-purple-100 px-2 py-1 font-semibold text-purple-700">
                    Push:{' '}
                    {announcement.pushRequired
                      ? 'Yes'
                      : 'No'}
                  </span>

                  {announcement.isHidden && (
                    <span className="rounded-full bg-red-100 px-2 py-1 font-semibold text-red-700">
                      Hidden
                    </span>
                  )}

                  {announcement.publishedAt ? (
                    <span className="rounded-full bg-green-100 px-2 py-1 font-semibold text-green-700">
                      Published
                    </span>
                  ) : (
                    <span className="rounded-full bg-orange-100 px-2 py-1 font-semibold text-orange-700">
                      Pending
                    </span>
                  )}
                </div>

                {announcement.publishAt && (
                  <p className="mt-3 text-xs text-gray-500">
                    Scheduled / Publish
                    Time:{' '}
                    {new Date(
                      announcement.publishAt,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </p>
                )}

                {announcement.publishedAt && (
                  <p className="mt-1 text-xs text-gray-500">
                    Published At:{' '}
                    {new Date(
                      announcement.publishedAt,
                    ).toLocaleString(
                      'en-IN',
                    )}
                  </p>
                )}

                <p className="mt-1 text-xs text-gray-400">
                  Created:{' '}
                  {announcement.createdAt
                    ? new Date(
                        announcement.createdAt,
                      ).toLocaleString(
                        'en-IN',
                      )
                    : '-'}
                  {' | '}
                  By:{' '}
                  {announcement.createdByName ||
                    '-'}
                </p>
              </div>

              <div className="flex shrink-0 flex-wrap gap-2">
  {canManageDealerAnnouncements && !announcement.isHidden &&
    !announcement.publishedAt &&
    announcement.publishType ===
      'SCHEDULED' && (
      <button
        type="button"
        onClick={() =>
          startEditDealerAnnouncement(
            announcement,
          )
        }
        className="rounded-lg bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-700"
      >
        Edit
      </button>
    )}

  {canManageDealerAnnouncements && !announcement.isHidden && (
    <button
      type="button"
      onClick={() =>
        hideDealerAnnouncement(
          announcement,
        )
      }
      className="rounded-lg bg-red-100 px-3 py-2 text-xs font-semibold text-red-700"
    >
      Hide
    </button>
  )}
</div>
            </div>
          </div>
        ),
      )
    )}
  </div>

  <Pagination
    page={
      dealerAnnouncementPage
    }
    totalPages={
      dealerAnnouncementTotalPages
    }
    setPage={
      setDealerAnnouncementPage
    }
  />
</div>
  </div>
)}

{activeTab === 'complaints' && (
  <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
  <div>
    <h2 className="text-lg font-bold text-gray-800">
      Dealer Complaints
    </h2>

    <p className="mt-1 text-sm text-gray-500">
      Complaints raised by dealers from Dealer Portal.
    </p>
  </div>

  <div className="flex w-full flex-wrap gap-2 lg:w-auto">
    <select
      value={complaintDealerId}
      onChange={(e) => {
        setComplaintDealerId(
          e.target.value,
        );
        setComplaintPage(1);
      }}
      className="min-w-[220px] rounded-xl border p-3"
    >
      <option value="">
        All Dealers
      </option>

      {ledgerDealerOptions.map(
        (dealer: any) => (
          <option
            key={dealer.id}
            value={dealer.id}
          >
            {dealer.dealerName ||
              dealer.vendorName ||
              dealer.firmName ||
              `Dealer #${dealer.id}`}
            {dealer.city
              ? ` - ${dealer.city}`
              : ''}
          </option>
        ),
      )}
    </select>

    <select
      value={complaintCity}
      onChange={(e) => {
        setComplaintCity(
          e.target.value,
        );
        setComplaintPage(1);
      }}
      className="min-w-[170px] rounded-xl border p-3"
    >
      <option value="">
        All Cities
      </option>

      {complaintCityOptions.map(
        (city) => (
          <option
            key={city}
            value={city}
          >
            {city}
          </option>
        ),
      )}
    </select>

    <select
      value={complaintStatus}
      onChange={(e) => {
        setComplaintStatus(
          e.target.value,
        );
        setComplaintPage(1);
      }}
      className="min-w-[160px] rounded-xl border p-3"
    >
      <option value="">
        All Status
      </option>

      <option value="OPEN">
        Open
      </option>

      <option value="IN_PROGRESS">
        In Progress
      </option>

      <option value="RESOLVED">
        Resolved
      </option>

      <option value="CLOSED">
        Closed
      </option>
    </select>

    <select
      aria-label="Resolution Feedback"
      value={complaintFeedbackStatus}
      onChange={(e) => {
        setComplaintFeedbackStatus(e.target.value);
        setComplaintPage(1);
      }}
      className="min-w-[180px] rounded-xl border p-3"
    >
      {FEEDBACK_FILTER_OPTIONS.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>

    {(complaintDealerId ||
      complaintCity ||
      complaintStatus ||
      complaintFeedbackStatus) && (
      <button
        type="button"
        onClick={() => {
          setComplaintDealerId('');
          setComplaintCity('');
          setComplaintStatus('');
          setComplaintFeedbackStatus('');
          setComplaintPage(1);
        }}
        className="rounded-xl border px-4 py-3 font-medium text-gray-700 hover:bg-gray-50"
      >
        Reset
      </button>
    )}
  </div>
</div>

    <div className="mt-4 space-y-3">
      {dealerComplaints.length === 0 ? (
        <p className="text-sm text-gray-500">No dealer complaints found.</p>
      ) : (
        dealerComplaints.map((item) => (
          <div key={item.id} className="rounded-xl border p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="break-words font-bold">
                  #{item.id} - {item.subject}
                </p>
                <div className="mt-1">
  <p className="text-sm font-semibold text-gray-700">
    {item.dealerName ||
      `Dealer #${item.dealerId}`}
    {item.dealerCity
      ? ` • ${item.dealerCity}`
      : ''}
  </p>

  <p className="text-xs text-gray-500">
    Dealer ID: {item.dealerId}

    {item.dealerOrderId
      ? ` | Order ID: ${item.dealerOrderId}`
      : ''}
  </p>
</div>
                <p className="mt-2 break-words text-sm">
                  {item.description}
                </p>
              </div>

              <div className="w-full md:w-[380px] flex flex-col gap-2">
  <select
    value={item.status || 'OPEN'}
    onChange={(e) =>
      updateDealerComplaintStatus(
        item.id,
        e.target.value,
      )
    }
    className="w-full min-h-[140px] rounded-xl border p-2 text-sm"
  >
    <option value="OPEN">Open</option>
    <option value="IN_PROGRESS">In Progress</option>
    <option value="RESOLVED">Resolved</option>
    <option value="CLOSED">Closed</option>
  </select>

  <textarea
    placeholder="Staff response / remarks"
    defaultValue={item.adminRemarks || ''}
    onBlur={(e) => {
      if (e.target.value !== (item.adminRemarks || '')) {
        updateDealerComplaintStatus(
          item.id,
          undefined,
          e.target.value,
        );
      }
    }}
    className="rounded-xl border p-2 text-sm"
    rows={5}
  />
</div>
            </div>

            <ComplaintResolutionFeedback complaint={item} />

            {Array.isArray(item.photoUrls) && item.photoUrls.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {item.photoUrls.map((url: string) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-20 w-20 overflow-hidden rounded-xl border bg-gray-50"
                  >
                    <img
                      src={url}
                      alt="Complaint"
                      className="h-full w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            )}

            <p className="mt-3 text-xs text-gray-400">
              Created: {item.createdAt ? new Date(item.createdAt).toLocaleString('en-IN') : '-'}
            </p>
          </div>
        ))
      )}
    </div>

    <Pagination
      page={complaintPage}
      totalPages={complaintTotalPages}
      setPage={setComplaintPage}
    />
  </div>
)}

{activeTab === 'monthly' && (
  <div className="grid min-w-0 gap-5 xl:grid-cols-2">
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
      <h2 className="text-lg font-bold text-gray-800">Add Monthly Requirement</h2>

      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="relative min-w-0">
  <input
    type="text"
    value={monthlyDealerSearch}
    placeholder="Search Dealer by name / firm / phone"
    onFocus={() => {
      setMonthlyDealerDropdownOpen(true);

      if (!monthlyDealerOptions.length) {
        searchMonthlyDealers(
          monthlyDealerSearch,
        );
      }
    }}
    onChange={(e) => {
      const value = e.target.value;

      setMonthlyDealerSearch(value);
      setMonthlyDealerDropdownOpen(true);

      setMonthlyForm((prev) => ({
        ...prev,
        dealerId: '',
      }));

      setSelectedMonthlyDealer(null);

      searchMonthlyDealers(value);
    }}
    className="w-full rounded-xl border p-3"
  />

  {monthlyForm.dealerId &&
    selectedMonthlyDealer && (
      <div className="mt-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm">
        <p className="font-semibold text-green-800">
          Selected:{' '}
          {selectedMonthlyDealer.name}
        </p>

        <p className="text-xs text-green-700">
          {[
            selectedMonthlyDealer.firmName,
            selectedMonthlyDealer.phone,
          ]
            .filter(Boolean)
            .join(' • ')}
        </p>
      </div>
    )}

  {monthlyDealerDropdownOpen && (
    <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border bg-white shadow-lg">
      {monthlyDealerLoading ? (
        <div className="p-3 text-sm text-gray-500">
          Searching dealers...
        </div>
      ) : monthlyDealerOptions.length ? (
        monthlyDealerOptions.map(
          (dealer) => (
            <button
              key={dealer.id}
              type="button"
              onClick={() => {
                setMonthlyForm(
                  (prev) => ({
                    ...prev,
                    dealerId:
                      String(dealer.id),
                  }),
                );

                setSelectedMonthlyDealer(
                  dealer,
                );

                setMonthlyDealerSearch(
                  dealer.name,
                );

                setMonthlyDealerDropdownOpen(
                  false,
                );
              }}
              className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-gray-50"
            >
              <p className="font-semibold text-gray-800">
                {dealer.name}
              </p>

              <p className="mt-1 text-xs text-gray-500">
                {[
                  dealer.firmName,
                  dealer.contactPerson,
                  dealer.phone,
                ]
                  .filter(Boolean)
                  .join(' • ')}
              </p>
            </button>
          ),
        )
      ) : (
        <div className="p-3 text-sm text-gray-500">
          No matching dealer found
        </div>
      )}
    </div>
  )}
</div>

        <div className="relative min-w-0">
  {(() => {
    const selectedMaterial =
      orderMaterials.find(
        (material) =>
          String(material.id) ===
          String(
            monthlyForm.materialId,
          ),
      );

    const normalizedSearch =
      monthlyMaterialSearch
        .trim()
        .toLowerCase();

    const filteredMaterials =
      orderMaterials
        .filter((material) => {
          if (!normalizedSearch) {
            return true;
          }

          const searchableText = [
            material.name,
            material.brand,
            material.category,
            material.dealerCategory,
            material.hsnCode,
            material.vendorPreferredName,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

          return searchableText.includes(
            normalizedSearch,
          );
        })
        .slice(0, 50);

    return (
      <>
        <input
          type="text"
          value={
            monthlyMaterialSearchOpen
              ? monthlyMaterialSearch
              : selectedMaterial
                ? selectedMaterial.name || ''
                : monthlyMaterialSearch
          }
          placeholder="Search material, brand, category or HSN..."
          onFocus={() => {
            setMonthlyMaterialSearchOpen(
              true,
            );

            if (selectedMaterial) {
              setMonthlyMaterialSearch('');
            }
          }}
          onChange={(e) => {
            setMonthlyMaterialSearch(
              e.target.value,
            );

            setMonthlyMaterialSearchOpen(
              true,
            );
          }}
          className="w-full min-w-0 rounded-xl border p-3"
        />

        {selectedMaterial &&
          !monthlyMaterialSearchOpen && (
            <div className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs">
              <p className="break-words font-semibold text-blue-900">
                {selectedMaterial.name}
              </p>

              <p className="mt-1 break-words text-blue-700">
                {selectedMaterial.brand ||
                  'No brand'}

                {' • '}

                {selectedMaterial.category ||
                  selectedMaterial.dealerCategory ||
                  'No category'}

                {' • HSN '}

                {selectedMaterial.hsnCode ||
                  '-'}
              </p>
            </div>
          )}

        {monthlyMaterialSearchOpen && (
          <div className="absolute left-0 right-0 z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border bg-white shadow-xl">
            {filteredMaterials.length >
            0 ? (
              filteredMaterials.map(
                (material) => (
                  <button
                    key={material.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                    }}
                    onClick={() => {
                      setMonthlyForm(
                        (prev) => ({
                          ...prev,

                          materialId:
                            String(
                              material.id,
                            ),
                        }),
                      );

                      setMonthlyMaterialSearch(
                        '',
                      );

                      setMonthlyMaterialSearchOpen(
                        false,
                      );
                    }}
                    className="block w-full border-b px-3 py-3 text-left last:border-b-0 hover:bg-blue-50"
                  >
                    <p className="break-words text-sm font-semibold text-gray-900">
                      {material.name ||
                        'Unnamed Material'}
                    </p>

                    <p className="mt-1 break-words text-xs text-gray-500">
                      {material.brand ||
                        'No brand'}

                      {' • '}

                      {material.category ||
                        material.dealerCategory ||
                        'No category'}

                      {' • HSN '}

                      {material.hsnCode ||
                        '-'}
                    </p>
                  </button>
                ),
              )
            ) : (
              <div className="p-4 text-center text-sm text-gray-500">
                No matching material found
              </div>
            )}
          </div>
        )}
      </>
    );
  })()}
</div>

        <input
          type="month"
          value={monthlyForm.requirementMonth}
          onChange={(e) => setMonthlyForm({ ...monthlyForm, requirementMonth: e.target.value })}
          className="w-full rounded-xl border p-3"
        />

        <input
          type="number"
          placeholder="Expected Quantity"
          value={monthlyForm.expectedQuantity}
          onChange={(e) => setMonthlyForm({ ...monthlyForm, expectedQuantity: e.target.value })}
          className="w-full rounded-xl border p-3"
        />
      </div>

      <textarea
        placeholder="Remarks"
        value={monthlyForm.remarks}
        onChange={(e) => setMonthlyForm({ ...monthlyForm, remarks: e.target.value })}
        className="mt-3 w-full rounded-xl border p-3"
      />

      <button
        onClick={addMonthlyRequirement}
        className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white"
      >
        Add Requirement
      </button>
    </div>

    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-gray-800">Monthly Requirement List</h2>

        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showHiddenMonthly}
            onChange={(e) => setShowHiddenMonthly(e.target.checked)}
          />
          View Hidden
        </label>
      </div>

      <div className="mt-4 space-y-3">
        {monthlyRequirements.map((item) => (
          <div key={item.id} className={`rounded-xl border p-4 ${item.isHidden ? 'bg-gray-100 opacity-70' : ''}`}>
            <p className="break-words font-bold">{item.dealerName}</p>
            <p className="text-sm text-gray-500">{item.materialName} | {item.requirementMonth}</p>
            <p className="text-sm">Expected Qty: {item.expectedQuantity} {item.unit || ''}</p>
            {item.remarks && <p className="mt-1 break-words text-sm text-gray-500">{item.remarks}</p>}

            <button
              onClick={() => hideOrRestoreMonthlyRequirement(item, !!item.isHidden)}
              className={`mt-3 rounded-xl px-3 py-2 text-sm font-semibold text-white ${item.isHidden ? 'bg-green-600' : 'bg-red-600'}`}
            >
              {item.isHidden ? 'Restore' : 'Hide'}
            </button>
          </div>
        ))}
      </div>

      <Pagination page={monthlyPage} totalPages={monthlyTotalPages} setPage={setMonthlyPage} />
    </div>
  </div>
)}

{activeTab === 'credit' && (
  <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
    <h2 className="text-lg font-bold text-gray-800">Dealer Credit Reminders</h2>
    <p className="mt-1 text-sm text-gray-500">
      Credit dealer orders where due date is over and payment is still pending.
    </p>

    <div className="mt-4 space-y-3">
      {creditReminders.length === 0 ? (
        <p className="text-sm text-gray-500">No overdue dealer credit reminders.</p>
      ) : (
        creditReminders.map((order) => {
          const due = order.creditDueDate ? new Date(order.creditDueDate) : null;
          const daysOverdue = due
            ? Math.max(Math.floor((Date.now() - due.getTime()) / (1000 * 60 * 60 * 24)), 0)
            : 0;

          return (
            <div key={order.id} className="rounded-xl border p-4">
              <p className="break-words font-bold">{order.orderNumber} - {order.dealerName}</p>
              <p className="text-sm text-gray-500">Due Date: {due ? due.toLocaleDateString('en-IN') : '-'}</p>
              <p className="text-sm text-red-700">Pending: {money(order.pendingAmount)} | Overdue: {daysOverdue} day(s)</p>
              <button
  onClick={() => {
    openOrder(order.id);
    setActiveTab('orders');
  }}
  className="mt-3 rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
>
  Open Order
</button>
            </div>
          );
        })
      )}
    </div>
  </div>
)}

{activeTab === 'ledger' && (
  <div className="grid min-w-0 gap-5 xl:grid-cols-2">
    <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
      <h2 className="text-lg font-bold text-gray-800">
        Dealer Ledger / Transaction History
      </h2>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <select
          value={ledgerDealerId}
          onChange={(e) => setLedgerDealerId(e.target.value)}
          className="w-full rounded-xl border p-3"
        >
          <option value="">Select Dealer</option>
{ledgerDealerOptions.map((dealer) => (
  <option key={dealer.id} value={dealer.id}>
    {dealer.vendorName}
  </option>
))}
        </select>

        <div className="mt-5 rounded-xl border bg-gray-50 p-4">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <p className="font-bold text-gray-800">
        Multi Dealer CSV
      </p>

      <p className="mt-1 text-xs text-gray-500">
        Select any number of dealers and download complete dealer-wise order, material and payment history.
      </p>
    </div>

    <div className="flex flex-wrap gap-2">
      <button
  type="button"
  onClick={() =>
    setSelectedDealerIdsForCsv(
      ledgerDealerOptions.map(
        (dealer) =>
          dealer.id,
      ),
    )
  }
  className="rounded-lg bg-blue-100 px-3 py-2 text-xs font-semibold text-blue-700"
>
  Select All
</button>

      <button
        type="button"
        onClick={() =>
          setSelectedDealerIdsForCsv(
            [],
          )
        }
        className="rounded-lg bg-gray-200 px-3 py-2 text-xs font-semibold text-gray-700"
      >
        Clear
      </button>
    </div>
  </div>

  <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
    {ledgerDealerOptions.map(
  (dealer) => (
        <label
          key={
            dealer.id
          }
          className="flex cursor-pointer items-center gap-3 rounded-lg border bg-white p-3"
        >
          <input
            type="checkbox"
            checked={selectedDealerIdsForCsv.includes(
              dealer.id,
            )}
            onChange={() =>
              toggleDealerCsvSelection(
                dealer.id,
              )
            }
          />

          <div className="min-w-0">
            <p className="break-words text-sm font-semibold text-gray-800">
              {dealer.vendorName ||
                `Dealer #${dealer.id}`}
            </p>

            <p className="text-xs text-gray-500">
              {dealer.phone ||
                '-'}
              {' | '}
              {dealer.city ||
                '-'}
            </p>
          </div>
        </label>
      ),
    )}
  </div>

  <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
    <p className="text-sm font-semibold text-gray-600">
      {
        selectedDealerIdsForCsv.length
      }{' '}
      dealer(s) selected
    </p>

    <button
      type="button"
      onClick={
        downloadSelectedDealersLedgerCsv
      }
      disabled={
        selectedDealerIdsForCsv.length ===
          0
      }
      className="rounded-xl bg-purple-600 px-5 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
    >
      Download Selected Dealers CSV
    </button>
  </div>
</div>

        <div className="flex flex-wrap gap-2">
  <button
    onClick={fetchDealerLedger}
    className="rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white"
  >
    Load Ledger
  </button>

  <button
    onClick={
      downloadSelectedDealerLedgerCsv
    }
    disabled={!dealerLedger}
    className="rounded-xl bg-green-600 px-5 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
  >
    Download Selected CSV
  </button>

  <button
    onClick={
      downloadAllDealerLedgersCsv
    }
    className="rounded-xl bg-slate-800 px-5 py-3 font-semibold text-white"
  >
    Download All Dealers CSV
  </button>
</div>
      </div>

      {!dealerLedger ? (
        <p className="mt-4 text-sm text-gray-500">
          Select a dealer to view orders, invoices, payments and material history.
        </p>
      ) : (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border p-4">
            <p className="font-bold">
              {dealerLedger.dealer?.dealerName}
            </p>
            <p className="text-sm text-gray-500">
              {dealerLedger.dealer?.phone || '-'} | GST:{' '}
              {dealerLedger.dealer?.gstNumber || '-'}
            </p>
            <p className="text-sm text-gray-500">
              {dealerLedger.dealer?.city || '-'} | Opening Balance:{' '}
              {money(dealerLedger.dealer?.openingBalance)}
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-gray-500">Total Orders</p>
              <p className="text-lg font-bold">
                {dealerLedger.summary?.totalOrders || 0}
              </p>
            </div>

            <div className="rounded-xl bg-blue-50 p-4">
              <p className="text-xs text-gray-500">Order Value</p>
              <p className="text-lg font-bold">
                {money(dealerLedger.summary?.totalOrderValue)}
              </p>
            </div>

            <div className="rounded-xl bg-green-50 p-4">
              <p className="text-xs text-gray-500">Paid</p>
              <p className="text-lg font-bold text-green-700">
                {money(dealerLedger.summary?.totalPaid)}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-xs text-gray-500">Pending</p>
              <p className="text-lg font-bold text-red-700">
                {money(dealerLedger.summary?.totalPending)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>

    {dealerLedger && (
      <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl bg-white p-4 shadow sm:p-5">
        <h2 className="text-lg font-bold text-gray-800">
          Material Summary
        </h2>

        <div className="mt-4 space-y-3">
          {dealerLedger.materialSummary?.length === 0 ? (
            <p className="text-sm text-gray-500">
              No material history found.
            </p>
          ) : (
            dealerLedger.materialSummary?.map((item: any) => (
              <div key={item.materialId} className="rounded-xl border p-4">
                <p className="break-words font-bold">
                  {item.materialName}
                </p>
                <p className="text-sm text-gray-500">
                  {item.category || '-'} | {item.brand || '-'}
                </p>
                <p className="text-sm">
                  Qty: {item.totalQuantity} {item.unit || ''} | Value:{' '}
                  {money(item.totalAmount)}
                </p>
              </div>
            ))
          )}
        </div>

        <h2 className="mt-6 text-lg font-bold text-gray-800">
          Transaction Timeline
        </h2>

        <div className="mt-4 space-y-3">
          {dealerLedger.timeline?.map((entry: any, index: number) => (
            <div key={`${entry.type}-${entry.referenceId}-${index}`} className="rounded-xl border p-4">
              <p className="break-words font-bold">
                {entry.title}
              </p>
              <p className="text-sm text-gray-500">
                {entry.type} | {entry.status || '-'} |{' '}
                {entry.date
                  ? new Date(entry.date).toLocaleString('en-IN')
                  : '-'}
              </p>
              <p className="text-sm">
                Amount: {money(entry.amount)}
              </p>
              <p className="break-words text-sm text-gray-500">
                {entry.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
)}

    {passwordModalDealer && (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                Reset Dealer Portal Password
              </h2>
              <p className="mt-1 text-sm text-gray-500">
                {passwordModalDealer.vendorName || passwordModalDealer.contactPerson || 'Dealer'}
              </p>
            </div>

            <button
              onClick={closeResetPasswordModal}
              className="rounded-xl bg-gray-100 px-3 py-2 text-sm font-bold text-gray-700"
            >
              ✕
            </button>
          </div>

          <div className="mt-4 space-y-3">
            <input
  type={showPortalPassword ? 'text' : 'password'}
  placeholder="New Password"
  value={newPortalPassword}
  onChange={(e) => setNewPortalPassword(e.target.value)}
  className="rounded-xl border p-3"
/>

<input
  type={showPortalPassword ? 'text' : 'password'}
  placeholder="Confirm Password"
  value={confirmPortalPassword}
  onChange={(e) => setConfirmPortalPassword(e.target.value)}
  className="rounded-xl border p-3"
/>

<label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
  <input
    type="checkbox"
    checked={showPortalPassword}
    onChange={(e) => setShowPortalPassword(e.target.checked)}
  />
  Show password
</label>

            <p className="rounded-xl bg-blue-50 p-3 text-xs font-semibold text-blue-700">
              Password will not be shown later. If dealer forgets it, reset again.
            </p>
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <button
              onClick={closeResetPasswordModal}
              className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-bold text-gray-700"
            >
              Cancel
            </button>

            <button
              onClick={saveDealerPortalPassword}
              disabled={passwordSaving}
              className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"
            >
              {passwordSaving ? 'Saving...' : 'Save Password'}
            </button>
          </div>
        </div>
      </div>
    )}

    {finalInvoiceModalOpen && (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
        <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-800">
            Generate Final Invoice
          </h2>
          <p className="mt-1 text-sm text-gray-500">
            Review invoice number, discount and remarks before generating.
          </p>
        </div>

               <button
          onClick={() => {
            if (!finalInvoiceSubmissionLock.current) {
              setFinalInvoiceModalOpen(false);
            }
          }}
          disabled={finalInvoiceGenerating}
          className="rounded-full bg-gray-100 px-3 py-1 text-sm font-bold text-gray-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          ✕
        </button>
      </div>

      <div className="mt-4 space-y-3">
        <input
          placeholder="Invoice Number"
          value={finalInvoiceForm.invoiceNumber}
          onChange={(e) =>
            setFinalInvoiceForm({
              ...finalInvoiceForm,
              invoiceNumber: e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />

        <input
          type="number"
          min="0"
          placeholder="Final Invoice Discount"
          value={finalInvoiceForm.invoiceDiscountAmount}
          onChange={(e) =>
            setFinalInvoiceForm({
              ...finalInvoiceForm,
              invoiceDiscountAmount: e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
        />

        <textarea
          placeholder="Invoice Remarks"
          value={finalInvoiceForm.invoiceRemarks}
          onChange={(e) =>
            setFinalInvoiceForm({
              ...finalInvoiceForm,
              invoiceRemarks: e.target.value,
            })
          }
          className="w-full rounded-xl border p-3"
          rows={4}
        />

              

        <div className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">
          <p>
            Current Order Total:{' '}
            <span className="font-bold">
              {money(selectedOrder?.order?.totalAmount)}
            </span>
          </p>

          <p>
            Delivery Charge:{' '}
            <span className="font-bold">
              {money(selectedOrder?.order?.deliveryCharge)}
            </span>
          </p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
          onClick={() => {
            if (!finalInvoiceSubmissionLock.current) {
              setFinalInvoiceModalOpen(false);
            }
          }}
          disabled={finalInvoiceGenerating}
          className="rounded-xl bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Cancel
        </button>

        <button
          onClick={generateDealerFinalInvoice}
          disabled={finalInvoiceGenerating}
          aria-busy={finalInvoiceGenerating}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60"
        >
          {finalInvoiceGenerating ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Generating Invoice...
            </>
          ) : (
            'Generate Final Invoice'
          )}
        </button>
      </div>
    </div>
  </div>
)}
    </div>
  );
}

function Pagination({
  page,
  totalPages,
  setPage,
}: {
  page: number;
  totalPages: number;
  setPage: (value: number) => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-gray-50 p-3">
      <p className="text-sm text-gray-600">
        Page {page} of {totalPages}
      </p>

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setPage(Math.max(page - 1, 1))}
          disabled={page <= 1}
          className="rounded-lg bg-gray-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Previous
        </button>

        <button
          onClick={() => setPage(Math.min(page + 1, totalPages))}
          disabled={page >= totalPages}
          className="rounded-lg bg-gray-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          Next
        </button>
      </div>

      
    </div>
  );
}


type DealerOrderFeedbackView = {
  id: number;
  status: string;
  feedbackStatus: string;
  requestStatus: string;
  feedbackReason?: string | null;
  requestedAt?: string | null;
  respondedAt?: string | null;
  reasonRequestedAt?: string | null;
  reasonReceivedAt?: string | null;
  hasError?: boolean;
};

const dealerFeedbackOptions = [
  { value: 'ALL', label: 'All Dealer Feedback' },
  { value: 'SATISFIED', label: 'Satisfied (YES)' },
  { value: 'NOT_SATISFIED', label: 'Not Satisfied (NO)' },
  { value: 'NOT_SATISFIED_REASON_PENDING', label: 'Reason Pending' },
  { value: 'AWAITING_RESPONSE', label: 'Awaiting Response' },
  { value: 'REQUEST_PENDING', label: 'Request Pending' },
  { value: 'NOT_SENT', label: 'Not Sent / Failed' },
  { value: 'NO_FEEDBACK', label: 'No Feedback' },
];

function DealerFeedbackBadge({
  status,
}: {
  status?: string | null;
}) {
  const value = status || 'NO_FEEDBACK';

  const label =
    dealerFeedbackOptions.find(item => item.value === value)?.label
    || value;

  const color =
    value === 'SATISFIED'
      ? 'bg-green-100 text-green-800'
      : value === 'NOT_SATISFIED'
        ? 'bg-red-100 text-red-800'
        : value === 'NOT_SATISFIED_REASON_PENDING'
          ? 'bg-orange-100 text-orange-800'
          : value === 'AWAITING_RESPONSE'
            ? 'bg-blue-100 text-blue-800'
            : value === 'REQUEST_PENDING'
              ? 'bg-amber-100 text-amber-800'
              : value === 'NOT_SENT'
                ? 'bg-red-50 text-red-700'
                : 'bg-gray-100 text-gray-600';

  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
      {label}
    </span>
  );
}

function DealerFeedbackDetails({
  feedback,
}: {
  feedback?: DealerOrderFeedbackView | null;
}) {
  const formatDate = (value?: string | null) => {
    if (!value) return '-';

    const date = new Date(value);

    return Number.isNaN(date.getTime())
      ? '-'
      : date.toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
        });
  };

  return (
    <div className="mt-3 rounded-xl border border-gray-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-gray-800">
          Dealer Satisfaction Feedback
        </p>

        <DealerFeedbackBadge status={feedback?.status} />
      </div>

      {!feedback ? (
        <p className="mt-3 text-gray-500">
          No dealer feedback recorded for this order.
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-xs text-gray-500">Request Status</p>
              <p className="font-medium">{feedback.requestStatus}</p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Requested At</p>
              <p>{formatDate(feedback.requestedAt)}</p>
            </div>

            <div>
              <p className="text-xs text-gray-500">Dealer Responded At</p>
              <p>{formatDate(feedback.respondedAt)}</p>
            </div>

            {feedback.reasonReceivedAt && (
              <div>
                <p className="text-xs text-gray-500">Reason Received At</p>
                <p>{formatDate(feedback.reasonReceivedAt)}</p>
              </div>
            )}
          </div>

          {feedback.feedbackReason && (
            <div className="mt-3 rounded-lg border border-red-100 bg-red-50 p-3">
              <p className="font-semibold text-red-800">
                Reason for Dissatisfaction
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-gray-800">
                {feedback.feedbackReason}
              </p>
            </div>
          )}

          {feedback.status === 'NOT_SATISFIED_REASON_PENDING' && (
            <p className="mt-3 rounded-lg bg-orange-50 p-3 text-orange-800">
              Dealer is not satisfied. Written reason is pending.
            </p>
          )}

          {feedback.hasError && (
            <p className="mt-3 rounded-lg bg-red-50 p-3 text-red-700">
              WhatsApp feedback processing requires review.
            </p>
          )}
        </>
      )}
    </div>
  );
}
