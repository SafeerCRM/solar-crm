'use client';

import {
  useEffect,
  useMemo,
  useState,
} from 'react';

import axios from 'axios';
import { getAuthHeaders } from '@/lib/authHeaders';
import { getRoleDisplayName } from '@/lib/roleDisplay';

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL;

const ACTION_LABELS: Record<string, string> = {
  EDIT_DETAILS: 'Edit Solar Mitra Details',
  UPDATE_STATUS: 'Update Active / Blocked Status',
  UPDATE_INTEREST: 'Update Interest Status',
  UPDATE_APPROVAL: 'Update Approval Status',
  UPDATE_SHOP_STATUS: 'Update Shop Status',
  UPDATE_PRINTING: 'Update Printing Status',
  UPDATE_COLLECTION: 'Update Collection Status',
  VERIFY_POSTER: 'Verify QR Poster',
  UPLOAD_POSTER_PHOTO: 'Upload Poster Photos',
  ASSIGN_MANAGER: 'Assign Solar Mitra Manager',
  UPDATE_PAYOUT_OVERRIDE: 'Change Payout Overrides',
  UPDATE_LOGIN: 'Change Login Credentials',
};

const CONFIGURABLE_ROLES = [
  'FRANCHISE_HEAD',
  'FRANCHISE_MANAGER',
  'SOLAR_MITRA_ASSISTANT',
  'SOLAR_STORE',
  'MARKETING_HEAD',
  'TELECALLING_MANAGER',
  'TELECALLING_ASSISTANT',
  'LEAD_MANAGER',
  'LEAD_EXECUTIVE',
  'MEETING_MANAGER',
  'MEETING_ASSISTANT',
  'PROJECT_MANAGER',
  'PROJECT_EXECUTIVE',
  'TELECALLER',
  'LOAN_MANAGER',
  'SUBSIDY_MANAGER',
  'ELECTRICITY_MANAGER',
  'PAYMENT_COLLECTION_EXECUTIVE',
  'PAYMENT_MANAGER',
  'ACCOUNT_MANAGER',
  'STOCK_MANAGER',
  'MAINTENANCE_MANAGER',
  'INSPECTION_MANAGER',
  'CUSTOMER_MANAGER',
  'HR_MANAGER',
  'TRADING_MANAGER',
  'OFFICE_ASSISTANT',
  'TRADING_HEAD',
  'SOLAR_FRANCHISE',
  'PROJECT_CONTRACTOR',
];

type PermissionUser = {
  id: number;
  name: string;
  roles: string[];
  defaultActions: string[];
  disabledActions: string[];
  isCustomized: boolean;
  updatedByName?: string | null;
  updatedAt?: string | null;
};

export default function UserActionPermissions() {
  const [users, setUsers] =
    useState<PermissionUser[]>([]);

  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');

  const [selectedUserId, setSelectedUserId] =
    useState<number | null>(null);

  const [disabledActions, setDisabledActions] =
    useState<string[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadUsers = async () => {
    setLoading(true);
    setError('');

    try {
      const res = await axios.get(
        `${API_BASE_URL}/solar-mitra/permissions/users`,
        {
          headers: getAuthHeaders(),
        },
      );

      setUsers(
        Array.isArray(res.data) ? res.data : [],
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        'Unable to load user permissions.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const availableRoles = useMemo(
    () =>
      CONFIGURABLE_ROLES.filter((item) =>
        users.some((user) =>
          user.roles?.includes(item),
        ),
      ),
    [users],
  );

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();

    return users.filter((user) => {
      if (!role || !user.roles?.includes(role)) {
        return false;
      }

      return (
        !query ||
        user.name?.toLowerCase().includes(query) ||
        String(user.id).includes(query)
      );
    });
  }, [users, role, search]);

  const selectedUser = users.find(
    (user) => user.id === selectedUserId,
  );

  const selectUser = (user: PermissionUser) => {
    setSelectedUserId(user.id);
    setDisabledActions(
      [...(user.disabledActions || [])],
    );
    setError('');
    setMessage('');
  };

  const toggleAction = (action: string) => {
    setMessage('');

    setDisabledActions((previous) =>
      previous.includes(action)
        ? previous.filter((item) => item !== action)
        : [...previous, action],
    );
  };

  const hasChanges = selectedUser
    ? JSON.stringify(
        [...disabledActions].sort(),
      ) !==
      JSON.stringify(
        [...selectedUser.disabledActions].sort(),
      )
    : false;

  const savePermissions = async (
    reset = false,
  ) => {
    if (!selectedUser || saving) return;

    if (
      reset &&
      !window.confirm(
        `Restore all existing role permissions for ${selectedUser.name}?`,
      )
    ) {
      return;
    }

    const targetId = selectedUser.id;

    const nextDisabledActions = reset
      ? []
      : disabledActions.filter((action) =>
          selectedUser.defaultActions.includes(action),
        );

    setSaving(true);
    setError('');
    setMessage('');

    try {
      const res = await axios.patch(
        `${API_BASE_URL}/solar-mitra/permissions/users/${targetId}`,
        {
          disabledActions: nextDisabledActions,
        },
        {
          headers: getAuthHeaders(),
        },
      );

      const result = res.data;

      setUsers((previous) =>
        previous.map((user) =>
          user.id === targetId
            ? {
                ...user,
                ...result,
                id: targetId,
              }
            : user,
        ),
      );

      setDisabledActions(
        result.disabledActions || [],
      );

      setMessage(
        reset
          ? 'Default permissions restored successfully.'
          : 'User permissions saved successfully.',
      );
    } catch (err: any) {
      setError(
        err?.response?.data?.message ||
        'Unable to save user permissions.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-slate-900">
            User-wise Action Permissions
          </h2>

          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Owner Only
          </span>
        </div>

        <p className="mt-2 text-sm text-slate-500">
          Restrict individual Solar Mitra actions for
          existing authorised CRM users. This does not
          grant new role access or change record visibility.
        </p>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {String(error)}
        </div>
      )}

      {message && (
        <div className="mb-4 rounded-xl border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          {message}
        </div>
      )}

      {loading ? (
        <div className="py-8 text-center text-sm text-slate-500">
          Loading user permissions...
        </div>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Select Role
              </label>

              <select
                value={role}
                disabled={saving}
                onChange={(event) => {
                  setRole(event.target.value);
                  setSelectedUserId(null);
                  setDisabledActions([]);
                  setSearch('');
                  setMessage('');
                  setError('');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-sm"
              >
                <option value="">
                  Choose a role
                </option>

                {availableRoles.map((item) => (
                  <option key={item} value={item}>
                    {getRoleDisplayName(item)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-sm font-semibold text-slate-700">
                Search User
              </label>

              <input
                value={search}
                disabled={!role || saving}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
                placeholder="Search by user name or ID"
                className="w-full rounded-xl border border-slate-300 px-3 py-3 text-sm disabled:bg-slate-50"
              />
            </div>
          </div>

          {role && (
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-700">
                  Select User
                </p>

                <span className="text-xs text-slate-500">
                  {filteredUsers.length} users
                </span>
              </div>

              <div className="max-h-60 overflow-y-auto rounded-xl border border-slate-200">
                {filteredUsers.length === 0 && (
                  <p className="p-4 text-sm text-slate-500">
                    No matching users found.
                  </p>
                )}

                {filteredUsers.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    disabled={saving}
                    onClick={() => selectUser(user)}
                    className={`flex w-full items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 text-left last:border-b-0 ${
                      selectedUserId === user.id
                        ? 'bg-blue-50'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {user.name || 'Unnamed User'}
                        <span className="ml-2 text-xs font-normal text-slate-400">
                          #{user.id}
                        </span>
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {user.roles
                          .map((item) =>
                            getRoleDisplayName(item),
                          )
                          .join(' / ')}
                      </p>
                    </div>

                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                        user.isCustomized
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {user.isCustomized
                        ? 'Customised'
                        : 'Default'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedUser && (
            <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">
                    {selectedUser.name}
                  </h3>

                  <p className="mt-1 text-xs text-slate-500">
                    Select the actions this user is
                    permitted to perform.
                  </p>
                </div>

                <span className="rounded-lg bg-white px-3 py-2 text-xs font-semibold text-slate-700">
                  {
                    selectedUser.defaultActions.filter(
                      (action) =>
                        !disabledActions.includes(action),
                    ).length
                  }
                  {' / '}
                  {selectedUser.defaultActions.length}
                  {' allowed'}
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {selectedUser.defaultActions.map(
                  (action) => (
                    <label
                      key={action}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-white p-3"
                    >
                      <input
                        type="checkbox"
                        disabled={saving}
                        checked={
                          !disabledActions.includes(action)
                        }
                        onChange={() =>
                          toggleAction(action)
                        }
                        className="h-4 w-4 accent-green-600"
                      />

                      <span className="text-sm font-medium text-slate-700">
                        {ACTION_LABELS[action] || action}
                      </span>
                    </label>
                  ),
                )}
              </div>

              {selectedUser.updatedAt && (
                <p className="mt-4 text-xs text-slate-500">
                  Last updated by{' '}
                  {selectedUser.updatedByName || 'Owner'}
                  {' on '}
                  {new Date(
                    selectedUser.updatedAt,
                  ).toLocaleString('en-IN', {
                    timeZone: 'Asia/Kolkata',
                  })}
                </p>
              )}

              <div className="mt-5 flex flex-wrap justify-end gap-3">
                <button
                  type="button"
                  disabled={
                    saving ||
                    (
                      !selectedUser.isCustomized &&
                      !hasChanges
                    )
                  }
                  onClick={() => savePermissions(true)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:opacity-50"
                >
                  Reset to Default
                </button>

                <button
                  type="button"
                  disabled={saving || !hasChanges}
                  onClick={() => savePermissions(false)}
                  className="rounded-xl bg-green-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : 'Save Permissions'}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
