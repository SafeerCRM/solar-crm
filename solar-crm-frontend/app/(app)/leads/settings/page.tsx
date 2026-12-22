'use client';

import { useEffect, useState } from 'react';
import axios from 'axios';
import Link from 'next/link';
import { getAuthHeaders } from '@/lib/authHeaders';

type Category = {
  id: number;
  code: string;
  name: string;
  description?: string | null;
  displayOrder: number;
  isActive: boolean;
  isSystem: boolean;
  allowManualCreation: boolean;
  allowManualImport: boolean;
  allowCrmWorkflow: boolean;
  allowApiIntegration: boolean;
  autoAssignmentEnabled: boolean;
};

type Manager = {
  id: number;
  name: string;
  servingCity?: string | null;
};

type TransferPreview = {
  categoryId: number;
  categoryName: string;
  transferCount: number;
  retainedCount: number;
  protectedCount: number;
  unassignedCount: number;
  reassignedCount: number;
  pendingFollowupCount: number;
  previewToken: string;
  distribution: {
    managerId: number;
    managerName: string;
    incomingLeads: number;
  }[];
};

type CategoryForm = {
  code: string;
  name: string;
  description: string;
  displayOrder: number;
  isActive: boolean;
  allowManualCreation: boolean;
  allowManualImport: boolean;
  allowCrmWorkflow: boolean;
  allowApiIntegration: boolean;
};

const backendUrl = process.env.NEXT_PUBLIC_API_BASE_URL;

const emptyForm: CategoryForm = {
  code: '',
  name: '',
  description: '',
  displayOrder: 140,
  isActive: true,
  allowManualCreation: true,
  allowManualImport: false,
  allowCrmWorkflow: false,
  allowApiIntegration: false,
};

const numberFormat = (value: number) =>
  Number(value || 0).toLocaleString('en-IN');

export default function LeadCategorySettings() {
  const [allowed, setAllowed] = useState<boolean | null>(null);

  const [categories, setCategories] =
    useState<Category[]>([]);

  const [managers, setManagers] =
    useState<Manager[]>([]);

  const [selectedCategoryIds, setSelectedCategoryIds] =
    useState<number[]>([]);

  const [managerIds, setManagerIds] =
    useState<number[]>([]);

  const [autoAssignmentEnabled, setAutoAssignmentEnabled] =
    useState(false);

  const [loading, setLoading] = useState(true);

  const [configurationLoading, setConfigurationLoading] =
    useState(false);

  const [busy, setBusy] = useState(false);

  const [message, setMessage] = useState('');

  const [error, setError] = useState('');

  const [previews, setPreviews] =
    useState<TransferPreview[]>([]);

  const [showEditor, setShowEditor] = useState(false);

  const [editingCategory, setEditingCategory] =
    useState<Category | null>(null);

  const [form, setForm] =
    useState<CategoryForm>(emptyForm);

  const selectedKey = selectedCategoryIds.join(',');

  const selectedCategories = categories.filter(
    (category) => selectedCategoryIds.includes(category.id),
  );

  const controlsDisabled =
    busy || configurationLoading || loading;

  const getErrorMessage = (
    err: unknown,
    fallback: string,
  ) => {
    if (axios.isAxiosError(err)) {
      const value = err.response?.data?.message;

      return Array.isArray(value)
        ? value.join(', ')
        : typeof value === 'string'
          ? value
          : fallback;
    }

    return err instanceof Error
      ? err.message
      : fallback;
  };

  const loadCategories = async () => {
    const res = await axios.get(
      `${backendUrl}/lead-categories`,
      { headers: getAuthHeaders() },
    );

    const list = Array.isArray(res.data)
      ? res.data
      : Array.isArray(res.data?.categories)
        ? res.data.categories
        : Array.isArray(res.data?.data)
          ? res.data.data
          : [];

    setCategories(list);

    setSelectedCategoryIds((previous) => {
      const validIds = previous.filter(
        (id) => list.some(
          (category: Category) => category.id === id,
        ),
      );

      return validIds.length
        ? validIds
        : list.length
          ? [list[0].id]
          : [];
    });
  };

  const loadSettings = async () => {
    try {
      setLoading(true);
      setError('');

      const res = await axios.get(
        `${backendUrl}/lead-category-managers/available`,
        { headers: getAuthHeaders() },
      );

      setManagers(
        Array.isArray(res.data) ? res.data : [],
      );

      await loadCategories();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Unable to load lead category settings.',
        ),
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    try {
      const stored = JSON.parse(
        localStorage.getItem('user') || '{}',
      );

      const roles = Array.isArray(stored.roles)
        ? stored.roles
        : stored.role
          ? [stored.role]
          : [];

      const owner = roles.includes('OWNER');

      setAllowed(owner);

      if (owner) {
        void loadSettings();
      }
    } catch {
      setAllowed(false);
    }
  }, []);

  useEffect(() => {
    setPreviews([]);

    if (
      allowed !== true ||
      selectedCategoryIds.length !== 1
    ) {
      setConfigurationLoading(false);
      return;
    }

    let cancelled = false;

    setConfigurationLoading(true);

    const categoryId = selectedCategoryIds[0];

    void axios.get(
      `${backendUrl}/lead-category-managers/${categoryId}`,
      { headers: getAuthHeaders() },
    ).then(({ data }) => {
      if (cancelled) return;

      setManagerIds(
        Array.isArray(data.managers)
          ? data.managers
              .filter(
                (item: { isEligible: boolean }) =>
                  item.isEligible,
              )
              .map(
                (item: { userId: number }) =>
                  item.userId,
              )
          : [],
      );

      setAutoAssignmentEnabled(
        Boolean(data.autoAssignmentEnabled),
      );
    }).catch((err) => {
      if (cancelled) return;

      setError(
        getErrorMessage(
          err,
          'Unable to load category managers.',
        ),
      );

      setManagerIds([]);
      setAutoAssignmentEnabled(false);
    }).finally(() => {
      if (!cancelled) {
        setConfigurationLoading(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [allowed, selectedKey]);

  const toggleCategory = (id: number) => {
    setPreviews([]);
    setError('');
    setMessage('');

    setSelectedCategoryIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  };

  const toggleManager = (id: number) => {
    setPreviews([]);

    setManagerIds((previous) =>
      previous.includes(id)
        ? previous.filter((item) => item !== id)
        : [...previous, id],
    );
  };

  const openNewCategory = () => {
    setEditingCategory(null);

    setForm({
      ...emptyForm,
      displayOrder:
        Math.max(
          0,
          ...categories.map(
            (category) => category.displayOrder || 0,
          ),
        ) + 10,
    });

    setShowEditor(true);
    setError('');
  };

  const openEditCategory = (category: Category) => {
    setEditingCategory(category);

    setForm({
      code: category.code,
      name: category.name,
      description: category.description || '',
      displayOrder: category.displayOrder,
      isActive: category.isActive,
      allowManualCreation:
        category.allowManualCreation,
      allowManualImport:
        category.allowManualImport,
      allowCrmWorkflow:
        category.allowCrmWorkflow,
      allowApiIntegration:
        category.allowApiIntegration,
    });

    setShowEditor(true);
    setError('');
  };

  const saveCategory = async (
    e: React.FormEvent,
  ) => {
    e.preventDefault();

    try {
      setBusy(true);
      setError('');
      setMessage('');

      const basicFields = {
        name: form.name.trim(),
        description: form.description.trim(),
        displayOrder: Number(form.displayOrder),
        isActive: form.isActive,
      };

      const entryMethods = {
        allowManualCreation:
          form.allowManualCreation,
        allowManualImport:
          form.allowManualImport,
        allowCrmWorkflow:
          form.allowCrmWorkflow,
        allowApiIntegration:
          form.allowApiIntegration,
      };

      if (editingCategory) {
        await axios.patch(
          `${backendUrl}/lead-categories/${editingCategory.id}`,
          {
            ...basicFields,
            ...(!editingCategory.isSystem
              ? entryMethods
              : {}),
          },
          {
            headers: getAuthHeaders(),
          },
        );
      } else {
        await axios.post(
          `${backendUrl}/lead-categories`,
          {
            code: form.code.trim().toUpperCase(),
            ...basicFields,
            ...entryMethods,
          },
          {
            headers: getAuthHeaders(),
          },
        );
      }

      setShowEditor(false);
      setPreviews([]);
      setMessage('Lead category saved successfully.');

      await loadCategories();
    } catch (err) {
      setError(
        getErrorMessage(err, 'Unable to save category.'),
      );
    } finally {
      setBusy(false);
    }
  };

  const validateSelection = (
    transferExisting: boolean,
  ) => {
    if (!selectedCategoryIds.length) {
      setError('Select at least one lead category.');
      return false;
    }

    if (
      (autoAssignmentEnabled || transferExisting) &&
      !managerIds.length
    ) {
      setError('Select at least one Lead Manager.');
      return false;
    }

    if (
      (autoAssignmentEnabled || transferExisting) &&
      selectedCategories.some(
        (category) => !category.isActive,
      )
    ) {
      setError(
        'Automatic assignment and transfers require active categories.',
      );
      return false;
    }

    return true;
  };

  const previewTransfers = async () => {
    if (!validateSelection(true)) return;

    try {
      setBusy(true);
      setError('');
      setMessage('');
      setPreviews([]);

      const results = await Promise.all(
        selectedCategoryIds.map(
          async (categoryId) => {
            const res = await axios.post(
              `${backendUrl}/lead-category-managers/${categoryId}/transfer-preview`,
              {
                managerIds,
                autoAssignmentEnabled,
              },
              {
                headers: getAuthHeaders(),
              },
            );

            return res.data as TransferPreview;
          },
        ),
      );

      setPreviews(results);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Unable to generate transfer preview.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  const saveAssignments = async (
    transferExisting: boolean,
  ) => {
    if (!validateSelection(transferExisting)) {
      return;
    }

    if (
      transferExisting &&
      previews.length !== selectedCategoryIds.length
    ) {
      setError('Generate a fresh transfer preview.');
      return;
    }

    const confirmed = window.confirm(
      transferExisting
        ? 'Confirm category manager changes and transfer the existing leads shown in the preview?'
        : 'Save the selected managers for these categories? Existing lead ownership will not change. Removed managers may lose access to their previous leads.',
    );

    if (!confirmed) return;

    setBusy(true);
    setError('');
    setMessage('');

    const successful: string[] = [];
    const failed: string[] = [];

    let transferredCount = 0;
    let transferredFollowupCount = 0;

    try {
      for (const categoryId of selectedCategoryIds) {
        const category =
          categories.find(
            (item) => item.id === categoryId,
          );

        const name =
          category?.name || `Category ${categoryId}`;

        const preview = previews.find(
          (item) => item.categoryId === categoryId,
        );

        try {
          const res = await axios.patch(
            `${backendUrl}/lead-category-managers/${categoryId}`,
            {
              managerIds,
              autoAssignmentEnabled,
              transferExisting,
              ...(transferExisting
                ? {
                    previewToken:
                      preview?.previewToken,
                  }
                : {}),
            },
            {
              headers: getAuthHeaders(),
            },
          );

          successful.push(name);

          transferredCount += Number(
            res.data?.transferResult?.transferredCount || 0,
          );

          transferredFollowupCount += Number(
            res.data?.transferResult?.transferredFollowupCount || 0,
          );
        } catch (err) {
          failed.push(
            `${name}: ${getErrorMessage(
              err,
              'Unable to save settings.',
            )}`,
          );
        }
      }

      if (successful.length) {
        setMessage(
          `${successful.length} categories saved successfully. ` +
          `${numberFormat(transferredCount)} leads and ` +
          `${numberFormat(transferredFollowupCount)} pending follow-ups transferred.`,
        );
      }

      if (failed.length) {
        setError(failed.join('\n'));
      }

      setPreviews([]);

      await loadCategories();
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          'Unable to refresh category settings.',
        ),
      );
    } finally {
      setBusy(false);
    }
  };

  if (allowed === null) {
    return <p className="p-6">Loading settings...</p>;
  }

  if (!allowed) {
    return (
      <div className="rounded-xl border bg-white p-6">
        <h1 className="font-semibold">
          Access restricted
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          Only the Owner can manage lead categories.
        </p>
        <Link
          href="/leads"
          className="mt-4 inline-block text-blue-600"
        >
          Back to Leads
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Lead Category Settings
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Manage lead sources, category access and manager ownership.
          </p>
        </div>

        <Link
          href="/leads"
          className="rounded-lg border bg-white px-4 py-2 text-sm font-medium"
        >
          Back to Leads
        </Link>
      </div>

      {message && (
        <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-800">
          {message}
        </div>
      )}

      {error && (
        <div className="whitespace-pre-line rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[340px_1fr]">
        <section className="rounded-2xl border bg-white p-5">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-gray-900">
              Lead Categories
            </h2>

            <button
              type="button"
              disabled={controlsDisabled}
              onClick={openNewCategory}
              className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              + Add Category
            </button>
          </div>

          {loading ? (
            <p className="text-sm text-gray-500">
              Loading categories...
            </p>
          ) : (
            <div className="space-y-2">
              {categories.map((category) => (
                <div
                  key={category.id}
                  className={`flex items-center gap-3 rounded-xl border p-3 ${
                    selectedCategoryIds.includes(category.id)
                      ? 'border-blue-400 bg-blue-50'
                      : 'border-gray-200'
                  }`}
                >
                  <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4"
                      checked={selectedCategoryIds.includes(category.id)}
                      disabled={controlsDisabled}
                      onChange={() => toggleCategory(category.id)}
                    />

                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-gray-800">
                        {category.name}
                      </div>

                      <div className="mt-1 text-xs text-gray-500">
                        {!category.isActive
                          ? 'Inactive'
                          : category.autoAssignmentEnabled
                            ? 'Automatic assignment'
                            : 'Manual assignment'}
                      </div>
                    </div>
                  </label>

                  <button
                    type="button"
                    disabled={controlsDisabled}
                    onClick={() => openEditCategory(category)}
                    className="text-xs font-medium text-blue-600"
                  >
                    Edit
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-5 rounded-2xl border bg-white p-5">
          <div>
            <h2 className="font-semibold text-gray-900">
              Category Access & Ownership
            </h2>

            <p className="mt-1 text-sm text-gray-500">
              {selectedCategoryIds.length} categories selected
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {selectedCategories.map((category) => (
              <span
                key={category.id}
                className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700"
              >
                {category.name}
              </span>
            ))}
          </div>

          {selectedCategoryIds.length > 1 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              Saving will apply the same manager selection
              and assignment setting to all selected categories.
            </div>
          )}

          <div>
            <div className="mb-3 flex justify-between gap-2">
              <h3 className="text-sm font-semibold">
                Select Lead Managers
              </h3>

              <span className="text-sm text-gray-500">
                {managerIds.length} selected
              </span>
            </div>

            {configurationLoading ? (
              <p className="text-sm text-gray-500">
                Loading category managers...
              </p>
            ) : (
              <div className="grid max-h-72 gap-2 overflow-auto sm:grid-cols-2">
                {managers.map((manager) => (
                  <label
                    key={manager.id}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border p-3"
                  >
                    <input
                      type="checkbox"
                      checked={managerIds.includes(manager.id)}
                      disabled={controlsDisabled}
                      onChange={() => toggleManager(manager.id)}
                      className="mt-1"
                    />

                    <div>
                      <div className="text-sm font-semibold">
                        {manager.name}
                      </div>

                      {manager.servingCity && (
                        <div className="text-xs text-gray-500">
                          {manager.servingCity}
                        </div>
                      )}
                    </div>
                  </label>
                ))}
              </div>
            )}
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border bg-gray-50 p-4">
            <input
              type="checkbox"
              checked={autoAssignmentEnabled}
              disabled={controlsDisabled}
              onChange={(e) => {
                setAutoAssignmentEnabled(e.target.checked);
                setPreviews([]);
              }}
              className="mt-1"
            />

            <div>
              <p className="text-sm font-semibold">
                Enable Automatic Assignment
              </p>

              <p className="mt-1 text-xs text-gray-600">
                One selected manager receives every new lead.
                Multiple managers receive new leads in rotation.
              </p>
            </div>
          </label>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={
                controlsDisabled ||
                !selectedCategoryIds.length
              }
              onClick={() => saveAssignments(false)}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Processing...' : 'Save Settings Only'}
            </button>

            <button
              type="button"
              disabled={
                controlsDisabled ||
                !selectedCategoryIds.length ||
                !managerIds.length
              }
              onClick={previewTransfers}
              className="rounded-lg border border-blue-600 px-4 py-2.5 text-sm font-semibold text-blue-700 disabled:opacity-50"
            >
              Preview Existing Lead Transfer
            </button>
          </div>

          {previews.length > 0 && (
            <div className="space-y-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
              <h3 className="font-semibold">
                Existing Lead Transfer Preview
              </h3>

              {previews.map((preview) => (
                <div
                  key={preview.categoryId}
                  className="rounded-xl border bg-white p-4"
                >
                  <div className="mb-3 font-semibold">
                    {preview.categoryName}
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {[
                      ['Lead transfers', preview.transferCount],
                      ['Unassigned leads', preview.unassignedCount],
                      ['Reassigned leads', preview.reassignedCount],
                      ['Pending follow-ups', preview.pendingFollowupCount],
                      ['Retained leads', preview.retainedCount],
                      ['Protected leads', preview.protectedCount],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-lg bg-gray-50 p-3"
                      >
                        <p className="text-xs text-gray-500">
                          {label}
                        </p>
                        <p className="text-lg font-bold">
                          {numberFormat(Number(value))}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 space-y-2">
                    {preview.distribution.map((item) => (
                      <div
                        key={item.managerId}
                        className="flex justify-between gap-3 border-b pb-2 text-sm"
                      >
                        <span>{item.managerName}</span>
                        <span className="font-semibold">
                          +{numberFormat(item.incomingLeads)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}

              <p className="text-xs text-gray-600">
                Archived leads, Solar Store ownership and
                unrelated follow-ups are protected.
              </p>

              <button
                type="button"
                disabled={controlsDisabled}
                onClick={() => saveAssignments(true)}
                className="rounded-lg bg-amber-600 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"
              >
                Confirm Ownership Transfer
              </button>
            </div>
          )}
        </section>
      </div>

      {showEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form
            onSubmit={saveCategory}
            className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-auto rounded-2xl bg-white p-6 shadow-xl"
          >
            <h2 className="text-lg font-bold">
              {editingCategory
                ? 'Edit Lead Category'
                : 'Add Lead Category'}
            </h2>

            <div>
              <label className="text-sm font-medium">
                Category Name
              </label>

              <input
                required
                value={form.name}
                onChange={(e) => {
                  const name = e.target.value;

                  setForm((previous) => ({
                    ...previous,
                    name,
                    ...(!editingCategory
                      ? {
                          code: name
                            .trim()
                            .toUpperCase()
                            .replace(/[^A-Z0-9]+/g, '_')
                            .replace(/^_+|_+$/g, ''),
                        }
                      : {}),
                  }));
                }}
                className="mt-1 w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label className="text-sm font-medium">
                Category Code
              </label>

              <input
                required
                disabled={Boolean(editingCategory)}
                value={form.code}
                onChange={(e) =>
                  setForm({
                    ...form,
                    code: e.target.value.toUpperCase(),
                  })
                }
                className="mt-1 w-full rounded-lg border p-3 disabled:bg-gray-100"
              />
            </div>

            <div>
              <label className="text-sm font-medium">
                Description
              </label>

              <textarea
                value={form.description}
                onChange={(e) =>
                  setForm({
                    ...form,
                    description: e.target.value,
                  })
                }
                className="mt-1 w-full rounded-lg border p-3"
                rows={2}
              />
            </div>

            <div>
              <label className="text-sm font-medium">
                Display Order
              </label>

              <input
                type="number"
                value={form.displayOrder}
                onChange={(e) =>
                  setForm({
                    ...form,
                    displayOrder: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border p-3"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ['isActive', 'Active Category'],
                ['allowManualCreation', 'Manual Creation'],
                ['allowManualImport', 'Manual Import'],
                ['allowCrmWorkflow', 'CRM Workflow'],
                ['allowApiIntegration', 'API Integration'],
              ] as const).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={form[key]}
                    disabled={
                      Boolean(editingCategory?.isSystem) &&
                      key !== 'isActive'
                    }
                    onChange={(e) =>
                      setForm({
                        ...form,
                        [key]: e.target.checked,
                      })
                    }
                  />
                  {label}
                </label>
              ))}
            </div>

            {editingCategory?.isSystem && (
              <p className="text-xs text-gray-500">
                Entry methods for built-in categories are protected.
              </p>
            )}

            {error && (
              <p className="text-sm text-red-600">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => setShowEditor(false)}
                className="rounded-lg border px-4 py-2"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white"
              >
                {busy ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
