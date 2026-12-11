import { Download, Edit3, RotateCcw, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { api, type AdminAccount, type EnrichedRegistration } from '../lib/api';
import { CATEGORIES, CLASS_OPTIONS, type CategoryId, type UnitDef } from '../shared/constants';
import { formatISTDateTime } from '../shared/validation';

interface AdminRegistrationsPageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

export function AdminRegistrationsPage({
  account,
  onLogout,
  onAccountUpdated,
}: AdminRegistrationsPageProps) {
  const [registrations, setRegistrations] = useState<EnrichedRegistration[]>([]);
  const [units, setUnits] = useState<UnitDef[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [classOptionId, setClassOptionId] = useState('all');
  const [unitId, setUnitId] = useState('all');
  const [source, setSource] = useState('all');
  const [status, setStatus] = useState('all');

  const [editing, setEditing] = useState<EnrichedRegistration | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editCategoryId, setEditCategoryId] = useState<CategoryId>('CAT-01');
  const [editUnitId, setEditUnitId] = useState('');
  const [editClassOptionId, setEditClassOptionId] = useState('');
  const [editDegreeCourse, setEditDegreeCourse] = useState('');
  const [editInstitutionName, setEditInstitutionName] = useState('');
  const [editPhoneNumber, setEditPhoneNumber] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [reversing, setReversing] = useState<EnrichedRegistration | null>(null);
  const [reverseReason, setReverseReason] = useState('');
  const [savingReverse, setSavingReverse] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadRoster = async () => {
    setLoading(true);
    setError(null);
    try {
      const [regRes, configRes] = await Promise.all([
        api.listRegistrations({
          search: search.trim() || undefined,
          categoryId,
          classOptionId,
          unitId,
          source,
          status,
        }),
        api.getPublicConfig(),
      ]);
      setRegistrations(regRes.registrations);
      setUnits(configRes.units);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load registrations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadRoster();
  }, [categoryId, classOptionId, unitId, source, status]);

  const openEditModal = (reg: EnrichedRegistration) => {
    setEditing(reg);
    setEditFullName(reg.fullName);
    setEditCategoryId(reg.categoryId);
    setEditUnitId(reg.unitId);
    setEditClassOptionId(reg.classOptionId ?? '');
    setEditDegreeCourse(reg.degreeCourse ?? '');
    setEditInstitutionName(reg.institutionName);
    setEditPhoneNumber(reg.phoneNumber);
    setError(null);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    setError(null);
    try {
      await api.updateRegistration(editing.id, {
        fullName: editFullName.trim(),
        categoryId: editCategoryId,
        unitId: editUnitId,
        classOptionId: editCategoryId === 'CAT-05' ? null : editClassOptionId,
        degreeCourse: editCategoryId === 'CAT-05' ? editDegreeCourse.trim() : null,
        institutionName: editInstitutionName.trim(),
        phoneNumber: editPhoneNumber.trim(),
      });
      setFeedback(`Updated registration ${editing.registrationCode}.`);
      setEditing(null);
      await loadRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update registration.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleReverseAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reversing) return;
    setSavingReverse(true);
    setError(null);
    try {
      await api.reverseAttendance({
        registrationId: reversing.id,
        reason: reverseReason.trim(),
      });
      setFeedback(`Reversed attendance for ${reversing.fullName} (${reversing.registrationCode}).`);
      setReversing(null);
      setReverseReason('');
      await loadRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reverse attendance.');
    } finally {
      setSavingReverse(false);
    }
  };

  const handleToggleUnit = async (u: UnitDef) => {
    setError(null);
    try {
      await api.toggleUnit(u.id, !u.isActive);
      setFeedback(`${u.name} marked ${!u.isActive ? 'active' : 'inactive'}.`);
      await loadRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update unit status.');
    }
  };

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Registrations & Unit Directory"
      subtitle="Search, edit participant records, reverse check-ins, export CSV, and manage unit availability."
    >
      <div className="space-y-6">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm">
            {error}
          </div>
        )}
        {feedback && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-medium">
            {feedback}
          </div>
        )}

        {/* Filter Bar */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadRoster();
            }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          >
            <div className="sm:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Search name, code, phone, institution..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <select
              aria-label="Category filter"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setClassOptionId('all');
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="all">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Class filter"
              value={classOptionId}
              onChange={(e) => setClassOptionId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="all">All Classes</option>
              {(categoryId !== 'all'
                ? CLASS_OPTIONS.filter((c) => c.categoryId === categoryId)
                : CLASS_OPTIONS
              ).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Unit filter"
              value={unitId}
              onChange={(e) => setUnitId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="all">All 20 Units</option>
              {units.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Source filter"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="all">All Sources</option>
              <option value="online">Online</option>
              <option value="walk_in">Walk-in</option>
            </select>

            <div className="sm:col-span-2 flex gap-2">
              <select
                aria-label="Status filter"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="present">Present</option>
                <option value="not_checked_in">Not checked in</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
              >
                Filter
              </button>
            </div>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
            <span className="tabular-nums font-semibold">
              Showing {registrations.length} registration{registrations.length === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setCategoryId('all');
                  setClassOptionId('all');
                  setUnitId('all');
                  setSource('all');
                  setStatus('all');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Filters</span>
              </button>
              <button
                type="button"
                onClick={() => void api.downloadCsvExport({ categoryId, unitId, source })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-emerald-600" />
                <span>Export Filtered CSV</span>
              </button>
            </div>
          </div>
        </div>

        {/* Registrations Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-3">Code / Registered</th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">Category / Class</th>
                  <th className="py-3 px-3">Unit</th>
                  <th className="py-3 px-3">Institution</th>
                  <th className="py-3 px-3">Phone</th>
                  <th className="py-3 px-3">Source / Pass</th>
                  <th className="py-3 px-3">Attendance</th>
                  <th className="py-3 px-3">Phone (8–10)</th>
                  <th className="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      Loading registrations...
                    </td>
                  </tr>
                ) : registrations.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-10 text-center text-slate-500">
                      No registrations match the current filters.
                    </td>
                  </tr>
                ) : (
                  registrations.map((reg) => {
                    const isPresent = reg.attendance?.status === 'present';
                    const phoneWithStudent =
                      reg.categoryId === 'CAT-03' && isPresent
                        ? reg.attendance?.phoneAvailable === true
                          ? 'Yes'
                          : reg.attendance?.phoneAvailable === false
                          ? 'No'
                          : '—'
                        : '—';
                    return (
                      <tr key={reg.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                          <div className="font-mono text-xs font-semibold text-slate-800">{reg.registrationCode}</div>
                          <div className="text-[11px] text-slate-500">{formatISTDateTime(reg.createdAt)}</div>
                        </td>
                        <td className="py-3 px-3 font-semibold text-slate-900">{reg.fullName}</td>
                        <td className="py-3 px-3 text-slate-700">
                          <div>{reg.categoryName}</div>
                          <div className="text-xs text-slate-500">{reg.classLabel}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{reg.unitName}</td>
                        <td className="py-3 px-3 text-slate-600">{reg.institutionName}</td>
                        <td className="py-3 px-3 text-slate-700 tabular-nums whitespace-nowrap text-xs">
                          {reg.phoneNumber}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-xs font-semibold text-slate-700">
                            {reg.registrationSource === 'walk_in' ? 'Walk-in' : 'Online'}
                          </div>
                          {Boolean(reg.qrToken) || reg.categoryId === 'CAT-04' || reg.categoryId === 'CAT-05' ? (
                            <div className="text-[11px] text-emerald-700 font-semibold">QR Pass</div>
                          ) : (
                            <div className="text-[11px] text-slate-500">Manual Only</div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isPresent ? (
                            <div>
                              <span className="text-xs font-bold text-emerald-700">
                                Present ({reg.attendance?.method.toUpperCase()})
                              </span>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {formatISTDateTime(reg.attendance?.checkedInAt)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-xs font-medium text-slate-500">Not checked in</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-xs font-semibold text-slate-700 whitespace-nowrap">
                          {phoneWithStudent}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(reg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                          {isPresent && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversing(reg);
                                setReverseReason('');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Reverse</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Unit Availability Manager */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">SSF Mannancherry Unit Availability (20 Units)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Deactivating a unit hides it from new online registrations while keeping existing records intact.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5">
            {units.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border border-slate-200 text-xs"
              >
                <span className={`font-semibold ${u.isActive ? 'text-slate-900' : 'text-slate-400 line-through'}`}>
                  {u.name}
                </span>
                <button
                  type="button"
                  onClick={() => void handleToggleUnit(u)}
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    u.isActive
                      ? 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {u.isActive ? 'Active' : 'Inactive'}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Edit Registration · {editing.registrationCode}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={editCategoryId}
                    onChange={(e) => {
                      const next = e.target.value as CategoryId;
                      setEditCategoryId(next);
                      setEditClassOptionId('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">SSF Unit</label>
                  <select
                    value={editUnitId}
                    onChange={(e) => setEditUnitId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    {units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editCategoryId === 'CAT-05' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Degree Course</label>
                  <input
                    type="text"
                    required
                    value={editDegreeCourse}
                    onChange={(e) => setEditDegreeCourse(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    required
                    value={editClassOptionId}
                    onChange={(e) => setEditClassOptionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">-- Select Class --</option>
                    {CLASS_OPTIONS.filter((c) => c.categoryId === editCategoryId).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Institution</label>
                <input
                  type="text"
                  required
                  value={editInstitutionName}
                  onChange={(e) => setEditInstitutionName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  required
                  value={editPhoneNumber}
                  onChange={(e) => setEditPhoneNumber(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reverse Attendance Modal */}
      {reversing && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-xl space-y-4">
            <h3 className="text-lg font-bold text-slate-900">
              Reverse Check-in · {reversing.registrationCode}
            </h3>
            <p className="text-sm text-slate-600">
              Provide an audit reason to mark <strong>{reversing.fullName}</strong> as Not checked in.
            </p>
            <form onSubmit={handleReverseAttendance} className="space-y-3">
              <input
                type="text"
                required
                placeholder="Reason (e.g., Mistaken student selection)"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReversing(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReverse}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold"
                >
                  {savingReverse ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
