'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL;

const emptyForm = {
  id: '',
  accountName: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  upiId: '',
  qrCodeUrl: '',
  isActive: true,
  visibleToDealer: true,
  visibleToCustomer: false,

  companyId: '',
  isOfficialCompanyAccount: false,
};

const emptyCompanyForm = {
  companyName: '',
  email: '',
  phone1: '',
  phone2: '',
  gstin: '',
  website: '',
  logoUrl: '',
};

const emptyDeliveryForm = {
  officeName: '',
  officeAddress: '',
  warehouseAddress: '',
  warehouseLatitude: '',
  warehouseLongitude: '',
  baseKm: '',
  baseCharge: '',
  perKmCharge: '',
  minimumCharge: '',
  autoDeliveryChargeEnabled: true,
};

const emptyKitForm = {
  id: '',
  kitName: '',
  shortDescription: '',
  displayBrand: '',
  displayCapacity: '',

  /*
   * Structured dealer-portal filter tags.
   */
  panelBrand: '',
  inverterBrand: '',
  batteryBrand: '',

imageUrl: '',

sellingPrice: '',
  gstPercent: '',
  gstMode: 'EXCLUDING',
  isAvailable: true,
  items: [
    {
      material: '',
      brandSizeType: '',
      quantity: '',
    },
  ],
};

const emptyPolicyForm = {
  id: '',
  portalType: 'CUSTOMER',
  title: '',
  language: 'HINDI',
  documentType: 'POLICY',
  content: '',
  pdfUrl: '',
  visibleToCustomer: true,
  isActive: true,
  sortOrder: '0',
};

const emptyAfterSalesServiceForm = {
  id: '',
  serviceName: '',
  category: '',
  price: '',
  isPaidService: true,
  description: '',
  estimatedVisitTime: '',
  isActive: true,
  sortOrder: '0',
};

export default function PortalSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [bankDetails, setBankDetails] = useState<any[]>([]);
  const [form, setForm] = useState<any>(emptyForm);
  const [financialCompanies, setFinancialCompanies] =
  useState<any[]>([]);

const [financialCompaniesLoading, setFinancialCompaniesLoading] =
  useState(false);

const [financialCompaniesError, setFinancialCompaniesError] =
  useState('');

const [financialCompanySearch, setFinancialCompanySearch] =
  useState('');
  const [isOwner, setIsOwner] = useState(false);

const [bankRoleLoaded, setBankRoleLoaded] =
  useState(false);

const isOfficialBankLocked =
  !isOwner &&
  !!form.id &&
  form.isOfficialCompanyAccount === true;

  const [companyForm, setCompanyForm] = useState<any>(emptyCompanyForm);
const [companySaving, setCompanySaving] = useState(false);
const [logoUploading, setLogoUploading] = useState(false);
const [qrUploading, setQrUploading] = useState(false);
const [deliveryForm, setDeliveryForm] = useState<any>(emptyDeliveryForm);
const [deliverySaving, setDeliverySaving] = useState(false);

const [kits, setKits] = useState<any[]>([]);
const [kitForm, setKitForm] = useState<any>(emptyKitForm);
const [kitSaving, setKitSaving] = useState(false);
const [kitImageFile, setKitImageFile] = useState<File | null>(null);
const [kitImagePreview, setKitImagePreview] = useState('');
const [kitImageUploading, setKitImageUploading] = useState(false);
const [showHiddenKits, setShowHiddenKits] = useState(false);
const [expandedKitId, setExpandedKitId] = useState<number | null>(null);

const [policies, setPolicies] = useState<any[]>([]);
const [policyForm, setPolicyForm] = useState<any>(emptyPolicyForm);
const [policySaving, setPolicySaving] = useState(false);
const [policyPdfUploading, setPolicyPdfUploading] = useState(false);
const [showHiddenPolicies, setShowHiddenPolicies] = useState(false);
const [afterSalesServices, setAfterSalesServices] = useState<any[]>([]);
const [afterSalesServiceForm, setAfterSalesServiceForm] = useState<any>(
  emptyAfterSalesServiceForm,
);
const [afterSalesServiceSaving, setAfterSalesServiceSaving] = useState(false);
const [showHiddenAfterSalesServices, setShowHiddenAfterSalesServices] =
  useState(false);

  const [cleaningServiceCharge, setCleaningServiceCharge] =
  useState('500');

const [cleaningSettingSaving, setCleaningSettingSaving] =
  useState(false);

  const [contractorSlaHours, setContractorSlaHours] =
  useState('24');

const [contractorPenaltyPerDay, setContractorPenaltyPerDay] =
  useState('500');

const [contractorSlaLoading, setContractorSlaLoading] =
  useState(true);

const [contractorSlaSaving, setContractorSlaSaving] =
  useState(false);

const [contractorSlaError, setContractorSlaError] =
  useState('');

  const headers = () => ({
    Authorization: `Bearer ${localStorage.getItem('token')}`,
  });

  useEffect(() => {
  try {
    const user = JSON.parse(
      localStorage.getItem('user') || '{}',
    );

    const roles = Array.isArray(user?.roles)
      ? user.roles
      : [];

    setIsOwner(roles.includes('OWNER'));
  } catch (error) {
    console.error(error);
    setIsOwner(false);
  } finally {
    setBankRoleLoaded(true);
  }
}, []);

  useEffect(() => {
  loadBankDetails();
  loadCompanySetting();
  loadDeliverySetting();
  loadKits();
  loadPolicies();
  loadAfterSalesServices();
  loadCleaningSetting();
  loadContractorSlaSettings();
}, []);

  useEffect(() => {
  loadKits();
}, [showHiddenKits]);

useEffect(() => {
  loadPolicies();
}, [showHiddenPolicies]);

useEffect(() => {
  loadPolicies();
}, [policyForm.portalType]);

useEffect(() => {
  loadAfterSalesServices();
}, [showHiddenAfterSalesServices]);

const loadFinancialCompanies = async () => {
  try {
    setFinancialCompaniesLoading(true);
    setFinancialCompaniesError('');

    const res = await axios.get(
      `${API_BASE_URL}/project/cash-management/companies`,
      {
        headers: headers(),
      },
    );

    setFinancialCompanies(
      Array.isArray(res.data)
        ? res.data
        : [],
    );
  } catch (error: any) {
    console.error(error);

    setFinancialCompaniesError(
      error?.response?.data?.message ||
        'Failed to load companies',
    );
  } finally {
    setFinancialCompaniesLoading(false);
  }
};

useEffect(() => {
  if (isOwner) {
    loadFinancialCompanies();
  }
}, [isOwner]);

  const loadBankDetails = async () => {
    try {
      setLoading(true);

      const res = await axios.get(
        `${API_BASE_URL}/dealer/company-bank-details?showInactive=true`,
        {
          headers: headers(),
        },
      );

      setBankDetails(res.data || []);
    } catch (error) {
      console.error(error);
      alert('Failed to load bank details');
    } finally {
      setLoading(false);
    }
  };

  const saveBankDetail = async () => {
  if (!bankRoleLoaded) {
    return;
  }

  try {
    setSaving(true);

    const payload = {
      ...form,
    };

    if (isOwner) {
      if (
        form.isOfficialCompanyAccount &&
        !form.companyId
      ) {
        alert(
          'Select a company for the official bank account',
        );
        return;
      }

      payload.isOfficialCompanyAccount =
        form.isOfficialCompanyAccount === true;

      payload.companyId =
        form.companyId
          ? Number(form.companyId)
          : null;
    } else {
      delete payload.companyId;
      delete payload.isOfficialCompanyAccount;

      if (isOfficialBankLocked) {
        delete payload.accountName;
        delete payload.bankName;
        delete payload.accountNumber;
        delete payload.ifsc;
        delete payload.upiId;
        delete payload.qrCodeUrl;
        delete payload.isActive;
      }
    }

    await axios.post(
      `${API_BASE_URL}/dealer/company-bank-detail`,
      payload,
      {
        headers: headers(),
      },
    );

    setForm(emptyForm);
    setFinancialCompanySearch('');

    await loadBankDetails();

    if (isOwner) {
      await loadFinancialCompanies();
    }

    alert('Bank detail saved');
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save bank detail',
    );
  } finally {
    setSaving(false);
  }
};

  const activateBankDetail = async (id: number) => {
    try {
      await axios.patch(
        `${API_BASE_URL}/dealer/company-bank-detail/${id}/activate`,
        {},
        {
          headers: headers(),
        },
      );

      await loadBankDetails();
    } catch (error) {
      console.error(error);
      alert('Failed to activate');
    }
  };

  const deactivateBankDetail = async (id: number) => {
    try {
      await axios.patch(
        `${API_BASE_URL}/dealer/company-bank-detail/${id}/deactivate`,
        {},
        {
          headers: headers(),
        },
      );

      await loadBankDetails();
    } catch (error) {
      console.error(error);
      alert('Failed to deactivate');
    }
  };

  const loadCompanySetting = async () => {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/dealer/portal-company-setting`,
      { headers: headers() },
    );

    setCompanyForm({
      companyName: res.data?.companyName || '',
      email: res.data?.email || '',
      phone1: res.data?.phone1 || '',
      phone2: res.data?.phone2 || '',
      gstin: res.data?.gstin || '',
      website: res.data?.website || '',
      logoUrl: res.data?.logoUrl || '',
    });
  } catch (error) {
    console.error(error);
  }
};

const saveCompanySetting = async () => {
  try {
    setCompanySaving(true);

    await axios.post(
      `${API_BASE_URL}/dealer/portal-company-setting`,
      companyForm,
      { headers: headers() },
    );

    alert('Company portal information saved');
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to save company information');
  } finally {
    setCompanySaving(false);
  }
};

const loadDeliverySetting = async () => {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/dealer/delivery-setting`,
      { headers: headers() },
    );

    setDeliveryForm({
      officeName: res.data?.officeName || '',
      officeAddress: res.data?.officeAddress || '',
      warehouseAddress: res.data?.warehouseAddress || '',
warehouseLatitude: String(res.data?.warehouseLatitude || ''),
warehouseLongitude: String(res.data?.warehouseLongitude || ''),
autoDeliveryChargeEnabled:
  res.data?.autoDeliveryChargeEnabled !== false,
      baseKm: String(res.data?.baseKm || ''),
      baseCharge: String(res.data?.baseCharge || ''),
      perKmCharge: String(res.data?.perKmCharge || ''),
      minimumCharge: String(res.data?.minimumCharge || ''),
    });
  } catch (error) {
    console.error(error);
  }
};

const saveDeliverySetting = async () => {
  try {
    setDeliverySaving(true);

    await axios.post(
      `${API_BASE_URL}/dealer/delivery-setting`,
      deliveryForm,
      { headers: headers() },
    );

    alert('Delivery settings saved');
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to save delivery settings');
  } finally {
    setDeliverySaving(false);
  }
};

const loadKits = async () => {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/dealer/kits`,
      {
        params: {
          showHidden: showHiddenKits,
        },
        headers: headers(),
      },
    );

    setKits(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error(error);
    alert('Failed to load dealer kits');
  }
};

const updateKitItem = (index: number, key: string, value: string) => {
  const rows = [...kitForm.items];
  rows[index] = {
    ...rows[index],
    [key]: value,
  };

  setKitForm({
    ...kitForm,
    items: rows,
  });
};

const addKitItem = () => {
  setKitForm({
    ...kitForm,
    items: [
      ...kitForm.items,
      {
        material: '',
        brandSizeType: '',
        quantity: '',
      },
    ],
  });
};

const removeKitItem = (index: number) => {
  const rows = kitForm.items.filter((_: any, rowIndex: number) => rowIndex !== index);

  setKitForm({
    ...kitForm,
    items: rows.length
      ? rows
      : [
          {
            material: '',
            brandSizeType: '',
            quantity: '',
          },
        ],
  });
};

const compressKitImage = (
  file: File,
): Promise<File> => {
  return new Promise(
    (resolve, reject) => {
      const image = new Image();
      const objectUrl =
        URL.createObjectURL(file);

      image.onload = () => {
        try {
          const maxDimension = 1200;

          let width = image.width;
          let height = image.height;

          if (
            width > maxDimension ||
            height > maxDimension
          ) {
            const ratio = Math.min(
              maxDimension / width,
              maxDimension / height,
            );

            width = Math.round(
              width * ratio,
            );

            height = Math.round(
              height * ratio,
            );
          }

          const canvas =
            document.createElement(
              'canvas',
            );

          canvas.width = width;
          canvas.height = height;

          const context =
            canvas.getContext('2d');

          if (!context) {
            URL.revokeObjectURL(
              objectUrl,
            );

            reject(
              new Error(
                'Unable to process kit image',
              ),
            );

            return;
          }

          context.drawImage(
            image,
            0,
            0,
            width,
            height,
          );

          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(
                objectUrl,
              );

              if (!blob) {
                reject(
                  new Error(
                    'Unable to compress kit image',
                  ),
                );

                return;
              }

              const baseName =
                file.name.replace(
                  /\.[^/.]+$/,
                  '',
                ) || 'kit-image';

              const compressedFile =
                new File(
                  [blob],
                  `${baseName}.jpg`,
                  {
                    type: 'image/jpeg',
                    lastModified:
                      Date.now(),
                  },
                );

              const needsResize =
                image.width >
                  maxDimension ||
                image.height >
                  maxDimension;

              resolve(
                needsResize ||
                  compressedFile.size <
                    file.size
                  ? compressedFile
                  : file,
              );
            },
            'image/jpeg',
            0.8,
          );
        } catch (error) {
          URL.revokeObjectURL(
            objectUrl,
          );

          reject(error);
        }
      };

      image.onerror = () => {
        URL.revokeObjectURL(
          objectUrl,
        );

        reject(
          new Error(
            'Unable to read kit image',
          ),
        );
      };

      image.src = objectUrl;
    },
  );
};

const uploadKitImage = async (
  file: File,
) => {
  try {
    setKitImageUploading(true);

    const compressedFile =
      await compressKitImage(file);

    const formData =
      new FormData();

    formData.append(
      'file',
      compressedFile,
    );

    const res = await axios.post(
      `${API_BASE_URL}/dealer/kits/image/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem(
            'token',
          )}`,
        },
      },
    );

    const imageUrl = String(
      res.data?.imageUrl || '',
    ).trim();

    if (!imageUrl) {
      throw new Error(
        'Kit image URL was not returned',
      );
    }

    return imageUrl;
  } finally {
    setKitImageUploading(false);
  }
};

const resetKitForm = () => {
  if (
    kitImagePreview.startsWith(
      'blob:',
    )
  ) {
    URL.revokeObjectURL(
      kitImagePreview,
    );
  }

  setKitForm(emptyKitForm);
  setKitImageFile(null);
  setKitImagePreview('');
};

const saveKit = async () => {
  if (
    !String(
      kitForm.kitName || '',
    ).trim()
  ) {
    alert('Kit name is required');
    return;
  }

  if (kitImageUploading) {
    return;
  }

  try {
    setKitSaving(true);

    let imageUrl = String(
      kitForm.imageUrl || '',
    ).trim();

    if (kitImageFile) {
      imageUrl =
        await uploadKitImage(
          kitImageFile,
        );
    }

    await axios.post(
      `${API_BASE_URL}/dealer/kits`,
      {
        ...kitForm,
        imageUrl,
      },
      {
        headers: headers(),
      },
    );

    alert(
      'Kit saved successfully',
    );

    resetKitForm();

    await loadKits();
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data
        ?.message ||
        error?.message ||
        'Failed to save kit',
    );
  } finally {
    setKitSaving(false);
  }
};

const startEditKit = (kit: any) => {
  setKitForm({
    id: kit.id || '',
    kitName: kit.kitName || '',
    shortDescription: kit.shortDescription || '',
    displayBrand: kit.displayBrand || '',
displayCapacity: kit.displayCapacity || '',

panelBrand: kit.panelBrand || '',
inverterBrand: kit.inverterBrand || '',
batteryBrand: kit.batteryBrand || '',

imageUrl: kit.imageUrl || '',

sellingPrice: String(kit.sellingPrice || ''),
    gstPercent: String(kit.gstPercent || ''),
    gstMode: kit.gstMode || 'EXCLUDING',
    isAvailable: kit.isAvailable !== false,
    items:
      Array.isArray(kit.items) && kit.items.length
        ? kit.items.map((item: any) => ({
            material: item.material || '',
            brandSizeType: item.brandSizeType || '',
            quantity: item.quantity || '',
          }))
        : [
            {
              material: '',
              brandSizeType: '',
              quantity: '',
            },
          ],
  });

  if (
  kitImagePreview.startsWith(
    'blob:',
  )
) {
  URL.revokeObjectURL(
    kitImagePreview,
  );
}

setKitImageFile(null);

setKitImagePreview(
  String(
    kit.imageUrl || '',
  ).trim(),
);

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const hideKit = async (kit: any) => {
  const reason = window.prompt('Reason for hiding kit?', 'Not available');

  if (reason === null) return;

  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/kits/${kit.id}/hide`,
      { reason },
      { headers: headers() },
    );

    await loadKits();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to hide kit');
  }
};

const restoreKit = async (kit: any) => {
  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/kits/${kit.id}/restore`,
      {},
      { headers: headers() },
    );

    await loadKits();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to restore kit');
  }
};

const toggleKitAvailability = async (kit: any) => {
  try {
    await axios.patch(
      `${API_BASE_URL}/dealer/kits/${kit.id}/availability`,
      {
        isAvailable: kit.isAvailable === false,
      },
      { headers: headers() },
    );

    await loadKits();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to update availability');
  }
};

 const startEdit = (item: any) => {
  setFinancialCompanySearch('');

  setForm({
    id: item.id,

    accountName: item.accountName || '',

    bankName: item.bankName || '',

    accountNumber: item.accountNumber || '',

    ifsc: item.ifsc || '',

    upiId: item.upiId || '',

    qrCodeUrl: item.qrCodeUrl || '',

    isActive: item.isActive !== false,

    visibleToDealer:
      item.visibleToDealer !== false,

    visibleToCustomer:
      item.visibleToCustomer === true,

    companyId:
      item.companyId != null
        ? String(item.companyId)
        : '',

    isOfficialCompanyAccount:
      item.isOfficialCompanyAccount === true,
  });
};

  const loadPolicies = async () => {
  try {
    const res = await axios.get(`${API_BASE_URL}/dealer/portal-policies`, {
      params: {
        portalType: policyForm.portalType || 'CUSTOMER',
        showHidden: showHiddenPolicies,
      },
      headers: headers(),
    });

    setPolicies(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error(error);
    alert('Failed to load portal documents');
  }
};

const uploadPolicyPdf = async (
  event: React.ChangeEvent<HTMLInputElement>,
) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (file.type !== 'application/pdf') {
    alert('Please select a PDF file.');
    return;
  }

  try {
    setPolicyPdfUploading(true);

    const formData = new FormData();
    formData.append('file', file);

    const res = await axios.post(
      `${API_BASE_URL}/dealer/portal-policies/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    setPolicyForm((prev: any) => ({
      ...prev,
      pdfUrl: res.data.fileUrl,
    }));

    alert('PDF uploaded successfully.');
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to upload PDF.',
    );
  } finally {
    setPolicyPdfUploading(false);
  }
};

const uploadPortalAssetImage = async (
  event: React.ChangeEvent<HTMLInputElement>,
  target: 'logo' | 'qr',
) => {
  const file = event.target.files?.[0];

  if (!file) return;

  if (!['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type)) {
    alert('Please select JPG, PNG, or WEBP image.');
    return;
  }

  try {
    if (target === 'logo') {
      setLogoUploading(true);
    } else {
      setQrUploading(true);
    }

    const formData = new FormData();
    formData.append('file', file);

    const res = await axios.post(
      `${API_BASE_URL}/dealer/portal-assets/upload`,
      formData,
      {
        headers: {
          Authorization: `Bearer ${localStorage.getItem('token')}`,
          'Content-Type': 'multipart/form-data',
        },
      },
    );

    if (target === 'logo') {
      setCompanyForm((prev: any) => ({
        ...prev,
        logoUrl: res.data.fileUrl,
      }));
    } else {
      setForm((prev: any) => ({
        ...prev,
        qrCodeUrl: res.data.fileUrl,
      }));
    }

    alert('Image uploaded successfully.');
  } catch (error: any) {
    console.error(error);
    alert(
      error?.response?.data?.message ||
        'Failed to upload image.',
    );
  } finally {
    setLogoUploading(false);
    setQrUploading(false);
    event.target.value = '';
  }
};

const savePolicy = async () => {
  if (!String(policyForm.title || '').trim()) {
    alert('Document title is required');
    return;
  }

  try {
    setPolicySaving(true);

    await axios.post(`${API_BASE_URL}/dealer/portal-policies`, policyForm, {
      headers: headers(),
    });

    alert('Portal document saved');
    setPolicyForm(emptyPolicyForm);
    await loadPolicies();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to save portal document');
  } finally {
    setPolicySaving(false);
  }
};

const startEditPolicy = (item: any) => {
  setPolicyForm({
    id: item.id || '',
    portalType: item.portalType || 'CUSTOMER',
    title: item.title || '',
    language: item.language || 'HINDI',
    documentType: item.documentType || 'POLICY',
    content: item.content || '',
    pdfUrl: item.pdfUrl || '',
    visibleToCustomer: item.visibleToCustomer !== false,
    isActive: item.isActive !== false,
    sortOrder: String(item.sortOrder || 0),
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const hidePolicy = async (item: any) => {
  const reason = window.prompt('Reason for hiding document?', 'Not required');

  if (reason === null) return;

  await axios.patch(
    `${API_BASE_URL}/dealer/portal-policies/${item.id}/hide`,
    { reason },
    { headers: headers() },
  );

  await loadPolicies();
};

const restorePolicy = async (item: any) => {
  await axios.patch(
    `${API_BASE_URL}/dealer/portal-policies/${item.id}/restore`,
    {},
    { headers: headers() },
  );

  await loadPolicies();
};

const loadAfterSalesServices = async () => {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/customer-portal/after-sales-services`,
      {
        params: {
          showHidden: showHiddenAfterSalesServices,
        },
        headers: headers(),
      },
    );

    setAfterSalesServices(Array.isArray(res.data) ? res.data : []);
  } catch (error) {
    console.error(error);
    alert('Failed to load after-sales services');
  }
};

const saveAfterSalesService = async () => {
  if (!String(afterSalesServiceForm.serviceName || '').trim()) {
    alert('Service name is required');
    return;
  }

  try {
    setAfterSalesServiceSaving(true);

    await axios.post(
      `${API_BASE_URL}/customer-portal/after-sales-services`,
      afterSalesServiceForm,
      { headers: headers() },
    );

    alert('After-sales service saved');

    setAfterSalesServiceForm(emptyAfterSalesServiceForm);
    await loadAfterSalesServices();
  } catch (error: any) {
    console.error(error);
    alert(error?.response?.data?.message || 'Failed to save service');
  } finally {
    setAfterSalesServiceSaving(false);
  }
};

const startEditAfterSalesService = (item: any) => {
  setAfterSalesServiceForm({
    id: item.id || '',
    serviceName: item.serviceName || '',
    category: item.category || '',
    price: String(item.price || ''),
    isPaidService: item.isPaidService !== false,
    description: item.description || '',
    estimatedVisitTime: item.estimatedVisitTime || '',
    isActive: item.isActive !== false,
    sortOrder: String(item.sortOrder || 0),
  });

  window.scrollTo({ top: 0, behavior: 'smooth' });
};

const hideAfterSalesService = async (item: any) => {
  const reason = window.prompt('Reason for hiding service?', 'Not required');

  if (reason === null) return;

  await axios.patch(
    `${API_BASE_URL}/customer-portal/after-sales-services/${item.id}/hide`,
    { reason },
    { headers: headers() },
  );

  await loadAfterSalesServices();
};

const restoreAfterSalesService = async (item: any) => {
  await axios.patch(
    `${API_BASE_URL}/customer-portal/after-sales-services/${item.id}/restore`,
    {},
    { headers: headers() },
  );

  await loadAfterSalesServices();
};

const loadContractorSlaSettings = async () => {
  try {
    setContractorSlaLoading(true);
    setContractorSlaError('');

    const res = await axios.get(
      `${API_BASE_URL}/project/contractor-sla/settings`,
      { headers: headers() },
    );

    setContractorSlaHours(
      String(res.data?.slaHours ?? 24),
    );

    setContractorPenaltyPerDay(
      String(res.data?.penaltyPerDay ?? 500),
    );
  } catch (error: any) {
    console.error(error);

    setContractorSlaError(
      error?.response?.data?.message ||
        'Unable to load contractor SLA settings',
    );
  } finally {
    setContractorSlaLoading(false);
  }
};

const saveContractorSlaSettings = async () => {
  const slaHours = Number(contractorSlaHours);
  const penaltyPerDay = Number(contractorPenaltyPerDay);

  if (
    contractorSlaHours.trim() === '' ||
    !Number.isInteger(slaHours) ||
    slaHours < 1 ||
    slaHours > 720
  ) {
    alert('Enter SLA hours between 1 and 720.');
    return;
  }

  if (
    contractorPenaltyPerDay.trim() === '' ||
    !Number.isFinite(penaltyPerDay) ||
    penaltyPerDay < 0 ||
    penaltyPerDay > 100000 ||
    !Number.isInteger(
      Math.round(penaltyPerDay * 1000000) / 10000,
    )
  ) {
    alert(
      'Enter a valid daily penalty between ₹0 and ₹1,00,000 (maximum 2 decimal places).',
    );
    return;
  }

  try {
    setContractorSlaSaving(true);
    setContractorSlaError('');

    await axios.patch(
      `${API_BASE_URL}/project/contractor-sla/settings`,
      { slaHours, penaltyPerDay },
      { headers: headers() },
    );

    setContractorSlaHours(String(slaHours));
    setContractorPenaltyPerDay(String(penaltyPerDay));

    alert('Contractor SLA settings saved successfully.');
  } catch (error: any) {
    console.error(error);

    const message =
      error?.response?.data?.message ||
      'Failed to save contractor SLA settings';

    setContractorSlaError(
      Array.isArray(message)
        ? message.join(', ')
        : String(message),
    );
  } finally {
    setContractorSlaSaving(false);
  }
};

const loadCleaningSetting = async () => {
  try {
    const res = await axios.get(
      `${API_BASE_URL}/customer-portal/cleaning-setting`,
      {
        headers: headers(),
      },
    );

    setCleaningServiceCharge(
      String(res.data?.serviceCharge ?? 500),
    );
  } catch (error) {
    console.error(error);
    alert('Failed to load cleaning service charge');
  }
};

const saveCleaningSetting = async () => {
  const serviceCharge =
    Number(cleaningServiceCharge);

  if (
    !Number.isFinite(serviceCharge) ||
    serviceCharge <= 0
  ) {
    alert(
      'Cleaning service charge must be greater than 0',
    );
    return;
  }

  try {
    setCleaningSettingSaving(true);

    const res = await axios.post(
      `${API_BASE_URL}/customer-portal/cleaning-setting`,
      {
        serviceCharge,
      },
      {
        headers: headers(),
      },
    );

    setCleaningServiceCharge(
      String(
        res.data?.serviceCharge ??
          serviceCharge,
      ),
    );

    alert('Cleaning service charge saved');
  } catch (error: any) {
    console.error(error);

    alert(
      error?.response?.data?.message ||
        'Failed to save cleaning service charge',
    );
  } finally {
    setCleaningSettingSaving(false);
  }
};

  return (
    <main className="min-h-screen bg-gray-50 p-4 md:p-6">
      <div className="mx-auto max-w-7xl">
        <header className="rounded-2xl bg-white p-6 shadow">
          <a
            href="/settings"
            className="text-sm font-semibold text-blue-600"
          >
            ← Back to Settings
          </a>

          <h1 className="mt-2 text-2xl font-bold text-gray-800">
            Portal Settings
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Manage dealer and customer portal settings.
          </p>
        </header>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <h2 className="text-lg font-bold text-gray-800">
    Company Portal Information
  </h2>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    {[
      ['Company Name', 'companyName'],
      ['Support Email', 'email'],
      ['Primary Phone', 'phone1'],
      ['Secondary Phone', 'phone2'],
      ['GSTIN', 'gstin'],
      ['Website', 'website'],
      ['Logo URL', 'logoUrl'],
    ].map(([label, key]) => (
      <input
        key={key}
        placeholder={label}
        value={companyForm[key] || ''}
        onChange={(e) =>
          setCompanyForm({
            ...companyForm,
            [key]: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />
    ))}
  </div>

  <div className="rounded-xl border p-3 md:col-span-2">
  <label className="block text-sm font-semibold text-gray-700">
    Upload Company Logo
  </label>

  <input
    type="file"
    accept="image/jpeg,image/jpg,image/png,image/webp"
    onChange={(e) => uploadPortalAssetImage(e, 'logo')}
    className="mt-2 w-full rounded border p-2"
  />

  {logoUploading && (
    <p className="mt-2 text-sm text-blue-600">
      Uploading logo...
    </p>
  )}

  {companyForm.logoUrl && (
    <div className="mt-3">
      <p className="text-xs text-gray-500">Logo Preview</p>
      <img
        src={companyForm.logoUrl}
        alt="Company logo"
        className="mt-2 max-h-24 rounded border bg-white p-2"
      />
    </div>
  )}
</div>

  <button
    onClick={saveCompanySetting}
    disabled={companySaving}
    className="mt-4 rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-60"
  >
    {companySaving ? 'Saving...' : 'Save Company Information'}
  </button>
</section>

<section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <h2 className="text-lg font-bold text-gray-800">
    Dealer Delivery Settings
  </h2>

  <p className="mt-1 text-sm text-gray-500">
    Used when dealer selects delivery instead of self collection.
  </p>

  <div className="mt-4 grid gap-3 md:grid-cols-2">
    <input
      placeholder="Office Name"
      value={deliveryForm.officeName}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          officeName: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />

    <input
      placeholder="Office Address"
      value={deliveryForm.officeAddress}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          officeAddress: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />

    <textarea
  placeholder="Warehouse Address"
  value={deliveryForm.warehouseAddress}
  onChange={(e) =>
    setDeliveryForm({
      ...deliveryForm,
      warehouseAddress: e.target.value,
    })
  }
  className="rounded-xl border p-3 md:col-span-2"
/>

<input
  type="number"
  step="any"
  placeholder="Warehouse Latitude"
  value={deliveryForm.warehouseLatitude}
  onChange={(e) =>
    setDeliveryForm({
      ...deliveryForm,
      warehouseLatitude: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<input
  type="number"
  step="any"
  placeholder="Warehouse Longitude"
  value={deliveryForm.warehouseLongitude}
  onChange={(e) =>
    setDeliveryForm({
      ...deliveryForm,
      warehouseLongitude: e.target.value,
    })
  }
  className="rounded-xl border p-3"
/>

<label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
  <input
    type="checkbox"
    checked={!!deliveryForm.autoDeliveryChargeEnabled}
    onChange={(e) =>
      setDeliveryForm({
        ...deliveryForm,
        autoDeliveryChargeEnabled: e.target.checked,
      })
    }
  />
  Enable Auto Delivery Charge from Warehouse GPS
</label>

    <input
      type="number"
      placeholder="Base KM"
      value={deliveryForm.baseKm}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          baseKm: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />

    <input
      type="number"
      placeholder="Base Charge"
      value={deliveryForm.baseCharge}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          baseCharge: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />

    <input
      type="number"
      placeholder="Per KM Charge"
      value={deliveryForm.perKmCharge}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          perKmCharge: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />

    <input
      type="number"
      placeholder="Minimum Charge"
      value={deliveryForm.minimumCharge}
      onChange={(e) =>
        setDeliveryForm({
          ...deliveryForm,
          minimumCharge: e.target.value,
        })
      }
      className="rounded-xl border p-3"
    />
  </div>

  <div className="mt-4 rounded-xl bg-blue-50 p-4 text-sm text-blue-800">
    Formula: Delivery Charge = Base Charge + extra KM × Per KM Charge.
    Minimum charge will be applied if calculated charge is lower.
  </div>

  <button
    onClick={saveDeliverySetting}
    disabled={deliverySaving}
    className="mt-4 rounded-xl bg-slate-900 px-5 py-3 font-bold text-white disabled:opacity-60"
  >
    {deliverySaving ? 'Saving...' : 'Save Delivery Settings'}
  </button>
</section>

<section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-lg font-bold text-gray-800">
        Dealer Kit Settings
      </h2>
      <p className="mt-1 text-sm text-gray-500">
        Create dealer kits with manual specifications. Kits are shown first in dealer stock and order pages.
      </p>
    </div>

    <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
      <input
        type="checkbox"
        checked={showHiddenKits}
        onChange={(e) => setShowHiddenKits(e.target.checked)}
      />
      View Hidden Kits
    </label>
  </div>

  <div className="mt-5 rounded-2xl border p-4">
    <h3 className="font-bold text-gray-800">
      {kitForm.id ? 'Edit Kit' : 'Create Kit'}
    </h3>

    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <input
        placeholder="Kit Name"
        value={kitForm.kitName}
        onChange={(e) => setKitForm({ ...kitForm, kitName: e.target.value })}
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Short Display Line"
        value={kitForm.shortDescription}
        onChange={(e) =>
          setKitForm({ ...kitForm, shortDescription: e.target.value })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Display Brand"
        value={kitForm.displayBrand}
        onChange={(e) =>
          setKitForm({ ...kitForm, displayBrand: e.target.value })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Display Capacity"
        value={kitForm.displayCapacity}
        onChange={(e) =>
          setKitForm({ ...kitForm, displayCapacity: e.target.value })
        }
        className="rounded-xl border p-3"
      />

      <div className="rounded-xl border p-3">
  <label className="mb-1 block text-xs font-semibold text-gray-500">
    Panel Brand
  </label>

  <input
    placeholder="Example: TATA, GOLDI, WAAREE"
    value={kitForm.panelBrand}
    onChange={(e) =>
      setKitForm({
        ...kitForm,
        panelBrand: e.target.value,
      })
    }
    className="w-full outline-none"
  />
</div>

<div className="rounded-xl border p-3">
  <label className="mb-1 block text-xs font-semibold text-gray-500">
    Inverter Brand
  </label>

  <input
    placeholder="Example: SELEC, FOX, GOODWE"
    value={kitForm.inverterBrand}
    onChange={(e) =>
      setKitForm({
        ...kitForm,
        inverterBrand: e.target.value,
      })
    }
    className="w-full outline-none"
  />
</div>

<div className="rounded-xl border p-3">
  <label className="mb-1 block text-xs font-semibold text-gray-500">
    Battery Brand
  </label>

  <input
    placeholder="Optional for hybrid kits"
    value={kitForm.batteryBrand}
    onChange={(e) =>
      setKitForm({
        ...kitForm,
        batteryBrand: e.target.value,
      })
    }
    className="w-full outline-none"
  />
</div>

      <input
        type="number"
        placeholder="Selling Price"
        value={kitForm.sellingPrice}
        onChange={(e) =>
          setKitForm({ ...kitForm, sellingPrice: e.target.value })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="GST %"
        value={kitForm.gstPercent}
        onChange={(e) =>
          setKitForm({ ...kitForm, gstPercent: e.target.value })
        }
        className="rounded-xl border p-3"
      />

<select
  value={kitForm.gstMode}
  onChange={(e) =>
    setKitForm({ ...kitForm, gstMode: e.target.value })
  }
  className="rounded-xl border p-3"
>
  <option value="EXCLUDING">GST Extra / Excluding GST</option>
  <option value="INCLUDING">GST Included in Price</option>
</select>

    </div>

    <div className="mt-4 rounded-2xl border border-gray-200 bg-gray-50 p-4">
  <label className="block text-sm font-bold text-gray-800">
    Kit Image
  </label>

  <p className="mt-1 text-xs text-gray-500">
    Upload the catalogue image shown to dealers for this kit.
  </p>

  <input
    type="file"
    accept="image/jpeg,image/jpg,image/png,image/webp"
    className="mt-3 w-full rounded-xl border bg-white p-2 text-sm"
    onChange={(event) => {
      const file =
        event.target.files?.[0];

      if (!file) return;

      const allowedTypes = [
        'image/jpeg',
        'image/jpg',
        'image/png',
        'image/webp',
      ];

      if (
        !allowedTypes.includes(
          file.type,
        )
      ) {
        alert(
          'Please select JPG, JPEG, PNG or WEBP image.',
        );

        event.target.value = '';
        return;
      }

      const maxOriginalSize =
        20 * 1024 * 1024;

      if (
        file.size >
        maxOriginalSize
      ) {
        alert(
          'Please select an image smaller than 20 MB.',
        );

        event.target.value = '';
        return;
      }

      if (
        kitImagePreview.startsWith(
          'blob:',
        )
      ) {
        URL.revokeObjectURL(
          kitImagePreview,
        );
      }

      setKitImageFile(file);

      setKitImagePreview(
        URL.createObjectURL(
          file,
        ),
      );
    }}
  />

  {(kitImagePreview ||
    kitForm.imageUrl) && (
    <div className="mt-4">
      <p className="text-xs font-semibold text-gray-500">
        Image Preview
      </p>

      <div className="mt-2 flex h-52 max-w-md items-center justify-center overflow-hidden rounded-2xl border bg-white">
        <img
          src={
            kitImagePreview ||
            kitForm.imageUrl
          }
          alt={
            kitForm.kitName ||
            'Kit preview'
          }
          className="h-full w-full object-contain p-3"
        />
      </div>

      <button
        type="button"
        onClick={() => {
          if (
            kitImagePreview.startsWith(
              'blob:',
            )
          ) {
            URL.revokeObjectURL(
              kitImagePreview,
            );
          }

          setKitImageFile(null);
          setKitImagePreview('');

          setKitForm({
            ...kitForm,
            imageUrl: '',
          });
        }}
        className="mt-3 rounded-xl bg-red-100 px-4 py-2 text-sm font-bold text-red-700"
      >
        Remove Image
      </button>
    </div>
  )}

  {kitImageUploading && (
    <p className="mt-3 text-sm font-semibold text-blue-600">
      Compressing and uploading kit image...
    </p>
  )}
</div>

    <label className="mt-3 flex items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        checked={kitForm.isAvailable}
        onChange={(e) =>
          setKitForm({ ...kitForm, isAvailable: e.target.checked })
        }
      />
      Available for Dealer
    </label>

    <div className="mt-5">
      <div className="flex items-center justify-between">
        <h4 className="font-bold text-gray-800">Kit Specification Rows</h4>
        <button
          type="button"
          onClick={addKitItem}
          className="rounded-xl bg-gray-800 px-3 py-2 text-sm font-semibold text-white"
        >
          + Add Row
        </button>
      </div>

      <div className="mt-3 space-y-3">
        {kitForm.items.map((item: any, index: number) => (
          <div key={index} className="grid gap-3 rounded-xl bg-gray-50 p-3 md:grid-cols-4">
            <input
              placeholder="Material"
              value={item.material}
              onChange={(e) => updateKitItem(index, 'material', e.target.value)}
              className="rounded-xl border p-3"
            />

            <input
              placeholder="Brand / Size / Type"
              value={item.brandSizeType}
              onChange={(e) =>
                updateKitItem(index, 'brandSizeType', e.target.value)
              }
              className="rounded-xl border p-3"
            />

            <input
              placeholder="Quantity"
              value={item.quantity}
              onChange={(e) => updateKitItem(index, 'quantity', e.target.value)}
              className="rounded-xl border p-3"
            />

            <button
              type="button"
              onClick={() => removeKitItem(index)}
              className="rounded-xl bg-red-100 px-3 py-2 text-sm font-semibold text-red-700"
            >
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>

    <div className="mt-5 flex flex-wrap gap-3">
      <button
        onClick={saveKit}
        disabled={
  kitSaving ||
  kitImageUploading
}
        className="rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
      >
        {kitSaving
  ? 'Saving...'
  : kitImageUploading
    ? 'Uploading Image...'
    : 'Save Kit'}
      </button>

      {kitForm.id && (
        <button
          onClick={resetKitForm}
          className="rounded-xl bg-gray-200 px-5 py-3 font-bold text-gray-700"
        >
          Cancel Edit
        </button>
      )}
    </div>
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-2">
    {kits.map((kit) => (
      <div
        key={kit.id}
        className={`rounded-2xl border p-4 ${
          kit.isHidden ? 'bg-gray-100 opacity-70' : 'bg-white'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold text-gray-800">{kit.kitName}</p>
            <p className="mt-1 text-sm text-gray-500">
              {kit.shortDescription || '-'}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {kit.displayBrand || '-'} | {kit.displayCapacity || '-'}
            </p>

            <div className="mt-2 flex flex-wrap gap-2">
  {kit.panelBrand && (
    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
      Panel: {kit.panelBrand}
    </span>
  )}

  {kit.inverterBrand && (
    <span className="rounded-full bg-purple-100 px-3 py-1 text-xs font-bold text-purple-700">
      Inverter: {kit.inverterBrand}
    </span>
  )}

  {kit.batteryBrand && (
    <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">
      Battery: {kit.batteryBrand}
    </span>
  )}
</div>
            <p className="mt-2 font-bold text-green-700">
              ₹{Number(kit.sellingPrice || 0).toLocaleString('en-IN')} 
{kit.gstMode === 'INCLUDING' ? ' GST Included' : ` + GST ${kit.gstPercent || 0}%`}
            </p>
          </div>

          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              kit.isAvailable
                ? 'bg-green-100 text-green-700'
                : 'bg-orange-100 text-orange-700'
            }`}
          >
            {kit.isAvailable ? 'AVAILABLE' : 'UNAVAILABLE'}
          </span>
        </div>

        {expandedKitId === kit.id && (
          <div className="mt-4 rounded-xl bg-gray-50 p-3">
            <h4 className="font-bold text-gray-800">Full Specification</h4>

            <div className="mt-3 space-y-2">
              {Array.isArray(kit.items) && kit.items.length ? (
                kit.items.map((item: any) => (
                  <div key={item.id} className="rounded-lg bg-white p-3 text-sm">
                    <p className="font-semibold">{item.material || '-'}</p>
                    <p className="text-gray-500">
                      {item.brandSizeType || '-'} | Qty: {item.quantity || '-'}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-sm text-gray-500">No specification rows.</p>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() =>
              setExpandedKitId(expandedKitId === kit.id ? null : kit.id)
            }
            className="rounded-xl bg-gray-800 px-3 py-2 text-sm font-semibold text-white"
          >
            {expandedKitId === kit.id ? 'Hide Full' : 'Show Full'}
          </button>

          <button
            onClick={() => startEditKit(kit)}
            className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
          >
            Edit
          </button>

          <button
            onClick={() => toggleKitAvailability(kit)}
            className="rounded-xl bg-orange-600 px-3 py-2 text-sm font-semibold text-white"
          >
            {kit.isAvailable ? 'Make Unavailable' : 'Make Available'}
          </button>

          {kit.isHidden ? (
            <button
              onClick={() => restoreKit(kit)}
              className="rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white"
            >
              Restore
            </button>
          ) : (
            <button
              onClick={() => hideKit(kit)}
              className="rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white"
            >
              Hide
            </button>
          )}
        </div>
      </div>
    ))}
  </div>
</section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl bg-white p-6 shadow">
            <h2 className="text-lg font-bold text-gray-800">
              Company Payment Accounts
            </h2>

            <div className="mt-4 space-y-3">
              <input
                placeholder="Account Name"
                value={form.accountName}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    accountName: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <input
                placeholder="Bank Name"
                value={form.bankName}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    bankName: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <input
                placeholder="Account Number"
                value={form.accountNumber}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    accountNumber: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <input
                placeholder="IFSC"
                value={form.ifsc}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    ifsc: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <input
                placeholder="UPI ID"
                value={form.upiId}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    upiId: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <input
                placeholder="QR Image URL"
                value={form.qrCodeUrl}
                disabled={!bankRoleLoaded || isOfficialBankLocked}
                onChange={(e) =>
                  setForm({
                    ...form,
                    qrCodeUrl: e.target.value,
                  })
                }
                className="w-full rounded-xl border p-3 disabled:bg-gray-100 disabled:cursor-not-allowed"
              />

              <div className="rounded-xl border p-3 md:col-span-2">
  <label className="block text-sm font-semibold text-gray-700">
    Upload QR Code Image
  </label>

  <input
  type="file"
  accept="image/jpeg,image/jpg,image/png,image/webp"
  disabled={
    !bankRoleLoaded ||
    isOfficialBankLocked ||
    qrUploading
  }
  onChange={(e) => uploadPortalAssetImage(e, 'qr')}
  className="mt-2 w-full rounded border p-2 disabled:bg-gray-100 disabled:cursor-not-allowed"
/>

  {qrUploading && (
    <p className="mt-2 text-sm text-blue-600">
      Uploading QR code...
    </p>
  )}

  {form.qrCodeUrl && (
    <div className="mt-3">
      <p className="text-xs text-gray-500">QR Preview</p>
      <img
        src={form.qrCodeUrl}
        alt="QR code"
        className="mt-2 max-h-32 rounded border bg-white p-2"
      />
    </div>
  )}
</div>

{isOwner && (
  <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
    <h3 className="font-bold text-gray-800">
      Financial Account Configuration
    </h3>

    <label className="flex items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        checked={
          form.isOfficialCompanyAccount === true
        }
        onChange={(e) =>
          setForm({
            ...form,

            isOfficialCompanyAccount:
              e.target.checked,
          })
        }
      />

      Official Company Bank Account
    </label>

    {form.isOfficialCompanyAccount && (
      <div className="space-y-2">
        <label className="block text-sm font-semibold text-gray-700">
          Associated Company *
        </label>

        <input
          type="text"
          placeholder="Search company..."
          value={financialCompanySearch}
          onChange={(e) =>
            setFinancialCompanySearch(
              e.target.value,
            )
          }
          className="w-full rounded-xl border bg-white p-3"
        />

        <select
          value={form.companyId || ''}
          onChange={(e) =>
            setForm({
              ...form,
              companyId: e.target.value,
            })
          }
          disabled={financialCompaniesLoading}
          className="w-full rounded-xl border bg-white p-3"
        >
          <option value="">
            Select Company
          </option>

          {financialCompanies
            .filter((company) => {
              const isSelected =
                String(company.id) ===
                String(form.companyId);

              if (isSelected) {
                return true;
              }

              if (
                !company.isActive ||
                company.isHidden
              ) {
                return false;
              }

              const search =
                financialCompanySearch
                  .trim()
                  .toLowerCase();

              return [
                company.companyName,
                company.legalName,
              ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase()
                .includes(search);
            })
            .map((company) => (
              <option
                key={company.id}
                value={String(company.id)}
                disabled={
                  !company.isActive ||
                  company.isHidden
                }
              >
                {company.companyName}

                {company.legalName &&
                company.legalName !==
                  company.companyName
                  ? ` (${company.legalName})`
                  : ''}

                {!company.isActive ||
                company.isHidden
                  ? ' — Inactive'
                  : ''}
              </option>
            ))}
        </select>

        {financialCompaniesLoading && (
          <p className="text-sm text-blue-600">
            Loading companies...
          </p>
        )}

        {financialCompaniesError && (
          <div className="space-y-2">
            <p className="text-sm text-red-600">
              {financialCompaniesError}
            </p>

            <button
              type="button"
              onClick={loadFinancialCompanies}
              className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
            >
              Retry
            </button>
          </div>
        )}

        <p className="text-xs text-gray-600">
          Active official bank accounts are
          automatically available in Cash Management,
          irrespective of Customer or Dealer Portal
          visibility.
        </p>
      </div>
    )}
  </div>
)}

{bankRoleLoaded && isOfficialBankLocked && (
  <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
    This is an official company bank account.
    Only OWNER can modify its financial details.
    Portal visibility settings can still be updated.
  </div>
)}

              <div className="grid gap-3 md:grid-cols-2">
  <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
    <input
      type="checkbox"
      checked={!!form.visibleToDealer}
      onChange={(e) =>
        setForm({
          ...form,
          visibleToDealer: e.target.checked,
        })
      }
    />
    Visible to Dealer Portal
  </label>

  <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
    <input
      type="checkbox"
      checked={!!form.visibleToCustomer}
      onChange={(e) =>
        setForm({
          ...form,
          visibleToCustomer: e.target.checked,
        })
      }
    />
    Visible to Customer Portal
  </label>
</div>

              <button
                onClick={saveBankDetail}
               disabled={
                saving ||
               !bankRoleLoaded ||
               qrUploading
               }
                className="w-full rounded-xl bg-blue-600 py-3 font-bold text-white"
              >
                {saving ? 'Saving...' : form.id ? 'Update Payment Account' : 'Save Payment Account'}
              </button>

              {form.id && (
  <button
    onClick={() => setForm(emptyForm)}
    className="w-full rounded-xl bg-gray-200 py-3 font-bold text-gray-700"
  >
    Cancel Edit
  </button>
)}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow">
            <h2 className="text-lg font-bold text-gray-800">
              Existing Bank Details
            </h2>

            {loading ? (
              <p className="mt-4 text-sm text-gray-500">
                Loading...
              </p>
            ) : (
              <div className="mt-4 space-y-4">
                {bankDetails.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border p-4"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-bold">
                        {item.accountName}
                      </p>

                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          item.isActive
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {item.isActive
                          ? 'ACTIVE'
                          : 'INACTIVE'}
                      </span>
                    </div>

                    <p className="mt-1 text-sm text-gray-500">
                      {item.bankName}
                    </p>

                    {item.isOfficialCompanyAccount === true && (
  <div className="mt-3 space-y-1 rounded-lg border border-blue-200 bg-blue-50 p-3">
    <p className="text-xs font-bold text-blue-700">
      OFFICIAL COMPANY BANK ACCOUNT
    </p>

    {isOwner && item.companyId != null && (
      <p className="text-sm font-semibold text-gray-800">
        {
          financialCompanies.find(
            (company) =>
              Number(company.id) ===
              Number(item.companyId),
          )?.companyName ||
          `Company ID: ${item.companyId}`
        }
      </p>
    )}

    <p className="text-xs text-gray-600">
      Account ending:{' '}
      {item.accountNumber
        ? String(item.accountNumber).slice(-4)
        : 'Not recorded'}
    </p>

    <p className="text-xs font-semibold text-gray-600">
      {item.isActive && !item.isHidden
        ? 'Active official account'
        : 'Inactive official account'}
    </p>
  </div>
)}

                    <div className="mt-2 flex flex-wrap gap-2">
  {item.visibleToDealer && (
    <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-bold text-blue-700">
      DEALER
    </span>
  )}

  {item.visibleToCustomer && (
    <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
      CUSTOMER
    </span>
  )}

  {!item.visibleToDealer && !item.visibleToCustomer && (
    <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
      NOT VISIBLE
    </span>
  )}
</div>

                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        onClick={() => startEdit(item)}
                        className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                      >
                        Edit
                      </button>

                     {bankRoleLoaded &&
  (isOwner ||
    item.isOfficialCompanyAccount !== true) && (
    <>
      {item.isActive ? (
        <button
          onClick={() =>
            deactivateBankDetail(item.id)
          }
          className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white"
        >
          Deactivate
        </button>
      ) : (
        <button
          onClick={() =>
            activateBankDetail(item.id)
          }
          className="rounded-lg bg-green-600 px-3 py-2 text-sm font-semibold text-white"
        >
          Activate
        </button>
      )}
    </>
  )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-lg font-bold text-gray-800">
        Portal Content Management
      </h2>
      <p className="mt-1 text-sm text-gray-500">
        Manage customer-facing documents, policies, warranty terms and portal content.
      </p>
    </div>

    <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
      <input
        type="checkbox"
        checked={showHiddenPolicies}
        onChange={(e) => setShowHiddenPolicies(e.target.checked)}
      />
      View Hidden Documents
    </label>
  </div>

  <div className="mt-5 rounded-2xl border p-4">
    <h3 className="font-bold text-gray-800">
      {policyForm.id ? 'Edit Portal Document' : 'Add Portal Document'}
    </h3>

    <div className="mt-4 grid gap-3 md:grid-cols-2">

        <select
  value={policyForm.portalType}
  onChange={(e) =>
    setPolicyForm({
      ...policyForm,
      portalType: e.target.value,
    })
  }
  className="rounded-xl border p-3"
>
  <option value="CUSTOMER">Customer Portal</option>
  <option value="DEALER">Dealer Portal</option>
</select>

      <input
        placeholder="Document Title"
        value={policyForm.title}
        onChange={(e) =>
          setPolicyForm({
            ...policyForm,
            title: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <select
        value={policyForm.language}
        onChange={(e) =>
          setPolicyForm({
            ...policyForm,
            language: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      >
        <option value="HINDI">Hindi</option>
        <option value="ENGLISH">English</option>
      </select>

      <select
  value={policyForm.documentType}
  onChange={(e) =>
    setPolicyForm({
      ...policyForm,
      documentType: e.target.value,
    })
  }
  className="rounded-xl border p-3"
>
  <option value="POLICY">Policy</option>
  <option value="WARRANTY">Warranty</option>
  <option value="MANUAL">Manual</option>
  <option value="GUIDE">Guide</option>
  <option value="AGREEMENT">Agreement</option>
  <option value="OTHER">Other</option>
</select>

      <div className="rounded-xl border p-3">
  <label className="block text-sm font-semibold text-gray-700">
    Upload PDF
  </label>

  <input
    type="file"
    accept="application/pdf"
    onChange={uploadPolicyPdf}
    className="mt-2 w-full text-sm"
  />

  {policyPdfUploading && (
    <p className="mt-2 text-sm text-blue-600">
      Uploading PDF...
    </p>
  )}

  {policyForm.pdfUrl && (
    <p className="mt-2 break-all text-xs text-green-700">
      PDF uploaded successfully.
    </p>
  )}
</div>

      <input
        type="number"
        placeholder="Sort Order"
        value={policyForm.sortOrder}
        onChange={(e) =>
          setPolicyForm({
            ...policyForm,
            sortOrder: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />
    </div>

    <textarea
      rows={8}
      placeholder="Document / policy content"
      value={policyForm.content}
      onChange={(e) =>
        setPolicyForm({
          ...policyForm,
          content: e.target.value,
        })
      }
      className="mt-3 w-full rounded-xl border p-3"
    />

    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={!!policyForm.visibleToCustomer}
          onChange={(e) =>
            setPolicyForm({
              ...policyForm,
              visibleToCustomer: e.target.checked,
            })
          }
        />
        {policyForm.portalType === 'DEALER'
  ? 'Visible to Dealer Portal'
  : policyForm.portalType === 'STAFF'
    ? 'Visible to Staff Portal'
    : 'Visible to Customer Portal'}
      </label>

      <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={!!policyForm.isActive}
          onChange={(e) =>
            setPolicyForm({
              ...policyForm,
              isActive: e.target.checked,
            })
          }
        />
        Active
      </label>
    </div>

    <div className="mt-4 flex flex-wrap gap-3">
      <button
        onClick={savePolicy}
        disabled={policySaving}
        className="rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
      >
        {policySaving ? 'Saving...' : policyForm.id ? 'Update Document' : 'Save Document'}
      </button>

      {policyForm.id && (
        <button
          onClick={() => setPolicyForm(emptyPolicyForm)}
          className="rounded-xl bg-gray-200 px-5 py-3 font-bold text-gray-700"
        >
          Cancel Edit
        </button>
      )}
    </div>
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-2">
    {policies.length === 0 ? (
      <div className="rounded-2xl border border-dashed p-6 text-center text-sm font-semibold text-gray-500 md:col-span-2">
        No portal documents found.
      </div>
    ) : (
      policies.map((item) => (
        <div
          key={item.id}
          className={`rounded-2xl border p-4 ${
            item.isHidden ? 'bg-gray-100 opacity-70' : 'bg-white'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-bold text-gray-800">
                {item.title}
              </p>

              <p className="mt-1 text-sm text-gray-500">
  {item.documentType || 'POLICY'} | {item.language || 'HINDI'} | Sort:{' '}
  {item.sortOrder || 0}
</p>

              <div className="mt-2 flex flex-wrap gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    item.visibleToCustomer
                      ? 'bg-orange-100 text-orange-700'
                      : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {item.visibleToCustomer ? 'CUSTOMER VISIBLE' : 'NOT CUSTOMER VISIBLE'}
                </span>

                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    item.isActive
                      ? 'bg-green-100 text-green-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {item.isActive ? 'ACTIVE' : 'INACTIVE'}
                </span>

                {item.isHidden && (
                  <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                    HIDDEN
                  </span>
                )}
              </div>
            </div>
          </div>

          {item.content && (
            <p className="mt-3 line-clamp-4 whitespace-pre-line text-sm text-gray-600">
              {item.content}
            </p>
          )}

          {item.pdfUrl && (
            <p className="mt-3 break-all rounded-xl bg-blue-50 p-3 text-xs font-semibold text-blue-700">
              PDF: {item.pdfUrl}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => startEditPolicy(item)}
              className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
            >
              Edit
            </button>

            {item.isHidden ? (
              <button
                onClick={() => restorePolicy(item)}
                className="rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white"
              >
                Restore
              </button>
            ) : (
              <button
                onClick={() => hidePolicy(item)}
                className="rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white"
              >
                Hide
              </button>
            )}
          </div>
        </div>
      ))
    )}
  </div>
</section>

<section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <div>
    <h2 className="text-lg font-bold text-gray-800">
      Contractor SLA & Penalty Settings
    </h2>

    <p className="mt-1 text-sm text-gray-500">
      Configure the time allowed for contractor work and the
      penalty for each chargeable overdue day.
    </p>
  </div>

  {contractorSlaLoading ? (
    <p className="mt-5 text-sm text-gray-500">
      Loading contractor SLA settings...
    </p>
  ) : (
    <div className="mt-5 grid gap-5 md:grid-cols-2">
      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Work Completion Time (Hours)
        </label>

        <input
          type="number"
          min="1"
          max="720"
          step="1"
          value={contractorSlaHours}
          onChange={(e) =>
            setContractorSlaHours(e.target.value)
          }
          className="w-full rounded-xl border p-3"
        />

        <p className="mt-2 text-xs text-gray-500">
          Each newly assigned activity receives this many
          hours to complete.
        </p>
      </div>

      <div>
        <label className="mb-2 block text-sm font-semibold text-gray-700">
          Penalty per Overdue Day (₹)
        </label>

        <input
          type="number"
          min="0"
          max="100000"
          step="0.01"
          value={contractorPenaltyPerDay}
          onChange={(e) =>
            setContractorPenaltyPerDay(e.target.value)
          }
          className="w-full rounded-xl border p-3"
        />

        <p className="mt-2 text-xs text-gray-500">
          One penalty per eligible assignment batch-day,
          regardless of the number of overdue activities.
        </p>
      </div>

      <div className="md:col-span-2">
        <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
          <p className="font-semibold text-gray-800">
            How changes are applied
          </p>

          <p className="mt-2">
            New contractor assignments use these settings.
            Existing assignments retain the duration and
            penalty rate recorded when they were created.
          </p>

          <p className="mt-2">
            Approved work delays pause the affected activity.
            Previously incurred penalties are preserved.
          </p>
        </div>

        {contractorSlaError && (
          <p className="mt-3 text-sm font-semibold text-red-600">
            {contractorSlaError}
          </p>
        )}

        <button
          type="button"
          onClick={saveContractorSlaSettings}
          disabled={
            contractorSlaSaving ||
            contractorSlaLoading ||
            Boolean(contractorSlaError)
          }
          className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
        >
          {contractorSlaSaving
            ? 'Saving...'
            : 'Save Contractor SLA Settings'}
        </button>
      </div>
    </div>
  )}
</section>

<section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <div>
    <h2 className="text-lg font-bold text-gray-800">
      Cleaning Service Charge
    </h2>

    <p className="mt-1 text-sm text-gray-500">
      Set the amount customers must pay before a cleaning
      request is submitted.
    </p>
  </div>

  <div className="mt-5 max-w-md">
    <label className="mb-2 block text-sm font-semibold text-gray-700">
      Cleaning Charge (₹)
    </label>

    <input
      type="number"
      min="1"
      step="1"
      value={cleaningServiceCharge}
      onChange={(e) =>
        setCleaningServiceCharge(
          e.target.value,
        )
      }
      placeholder="500"
      className="w-full rounded-xl border p-3"
    />

    <p className="mt-2 text-xs text-gray-500">
      This charge applies to customer-raised cleaning
      requests. Payment is mandatory before the request is
      created.
    </p>

    <button
      type="button"
      onClick={saveCleaningSetting}
      disabled={cleaningSettingSaving}
      className="mt-4 rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
    >
      {cleaningSettingSaving
        ? 'Saving...'
        : 'Save Cleaning Charge'}
    </button>
  </div>
</section>

<section className="mt-6 rounded-2xl bg-white p-6 shadow">
  <div className="flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-lg font-bold text-gray-800">
        After-Sales Services
      </h2>
      <p className="mt-1 text-sm text-gray-500">
        Manage customer after-sales services, charges, visibility and request options.
      </p>
    </div>

    <label className="flex items-center gap-2 rounded-xl border px-3 py-2 text-sm">
      <input
        type="checkbox"
        checked={showHiddenAfterSalesServices}
        onChange={(e) => setShowHiddenAfterSalesServices(e.target.checked)}
      />
      View Hidden Services
    </label>
  </div>

  <div className="mt-5 rounded-2xl border p-4">
    <h3 className="font-bold text-gray-800">
      {afterSalesServiceForm.id ? 'Edit Service' : 'Add Service'}
    </h3>

    <div className="mt-4 grid gap-3 md:grid-cols-2">
      <input
        placeholder="Service Name"
        value={afterSalesServiceForm.serviceName}
        onChange={(e) =>
          setAfterSalesServiceForm({
            ...afterSalesServiceForm,
            serviceName: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Category"
        value={afterSalesServiceForm.category}
        onChange={(e) =>
          setAfterSalesServiceForm({
            ...afterSalesServiceForm,
            category: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="Price"
        value={afterSalesServiceForm.price}
        onChange={(e) =>
          setAfterSalesServiceForm({
            ...afterSalesServiceForm,
            price: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        placeholder="Estimated Visit Time"
        value={afterSalesServiceForm.estimatedVisitTime}
        onChange={(e) =>
          setAfterSalesServiceForm({
            ...afterSalesServiceForm,
            estimatedVisitTime: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />

      <input
        type="number"
        placeholder="Sort Order"
        value={afterSalesServiceForm.sortOrder}
        onChange={(e) =>
          setAfterSalesServiceForm({
            ...afterSalesServiceForm,
            sortOrder: e.target.value,
          })
        }
        className="rounded-xl border p-3"
      />
    </div>

    <textarea
      rows={4}
      placeholder="Description / notes shown to customer"
      value={afterSalesServiceForm.description}
      onChange={(e) =>
        setAfterSalesServiceForm({
          ...afterSalesServiceForm,
          description: e.target.value,
        })
      }
      className="mt-3 w-full rounded-xl border p-3"
    />

    <div className="mt-3 grid gap-3 md:grid-cols-2">
      <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={!!afterSalesServiceForm.isPaidService}
          onChange={(e) =>
            setAfterSalesServiceForm({
              ...afterSalesServiceForm,
              isPaidService: e.target.checked,
            })
          }
        />
        Paid Service
      </label>

      <label className="flex items-center gap-2 rounded-xl border p-3 text-sm font-semibold">
        <input
          type="checkbox"
          checked={!!afterSalesServiceForm.isActive}
          onChange={(e) =>
            setAfterSalesServiceForm({
              ...afterSalesServiceForm,
              isActive: e.target.checked,
            })
          }
        />
        Active / Visible to Customer
      </label>
    </div>

    <div className="mt-4 flex flex-wrap gap-3">
      <button
        onClick={saveAfterSalesService}
        disabled={afterSalesServiceSaving}
        className="rounded-xl bg-blue-600 px-5 py-3 font-bold text-white disabled:opacity-60"
      >
        {afterSalesServiceSaving
          ? 'Saving...'
          : afterSalesServiceForm.id
            ? 'Update Service'
            : 'Save Service'}
      </button>

      {afterSalesServiceForm.id && (
        <button
          onClick={() =>
            setAfterSalesServiceForm(emptyAfterSalesServiceForm)
          }
          className="rounded-xl bg-gray-200 px-5 py-3 font-bold text-gray-700"
        >
          Cancel Edit
        </button>
      )}
    </div>
  </div>

  <div className="mt-6 grid gap-4 md:grid-cols-2">
    {afterSalesServices.length === 0 ? (
      <div className="rounded-2xl border border-dashed p-6 text-center text-sm font-semibold text-gray-500 md:col-span-2">
        No after-sales services found.
      </div>
    ) : (
      afterSalesServices.map((item) => (
        <div
          key={item.id}
          className={`rounded-2xl border p-4 ${
            item.isHidden ? 'bg-gray-100 opacity-70' : 'bg-white'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-lg font-bold text-gray-800">
                {item.serviceName}
              </p>

              <p className="mt-1 text-sm text-gray-500">
                {item.category || 'General'} | Sort: {item.sortOrder || 0}
              </p>

              <p className="mt-2 text-lg font-black text-green-700">
                {item.isPaidService
                  ? `₹${Number(item.price || 0).toLocaleString('en-IN')}`
                  : 'Free'}
              </p>

              {item.estimatedVisitTime && (
                <p className="mt-1 text-sm text-gray-500">
                  Estimated Visit: {item.estimatedVisitTime}
                </p>
              )}
            </div>

            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                item.isActive
                  ? 'bg-green-100 text-green-700'
                  : 'bg-red-100 text-red-700'
              }`}
            >
              {item.isActive ? 'ACTIVE' : 'INACTIVE'}
            </span>
          </div>

          {item.description && (
            <p className="mt-3 whitespace-pre-line text-sm text-gray-600">
              {item.description}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {item.isPaidService && (
              <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                PAID SERVICE
              </span>
            )}

            {item.isHidden && (
              <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">
                HIDDEN
              </span>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              onClick={() => startEditAfterSalesService(item)}
              className="rounded-xl bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
            >
              Edit
            </button>

            {item.isHidden ? (
              <button
                onClick={() => restoreAfterSalesService(item)}
                className="rounded-xl bg-green-600 px-3 py-2 text-sm font-semibold text-white"
              >
                Restore
              </button>
            ) : (
              <button
                onClick={() => hideAfterSalesService(item)}
                className="rounded-xl bg-red-600 px-3 py-2 text-sm font-semibold text-white"
              >
                Hide
              </button>
            )}
          </div>
        </div>
      ))
    )}
  </div>
</section>
      </div>
    </main>
  );
}