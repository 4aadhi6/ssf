import { AlertCircle, CheckCircle2, Search, UserCheck, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { QrCodePreview } from '../components/QrCodePreview';
import { ApiError, api, type AdminAccount, type EnrichedRegistration, type PublicConfigResponse } from '../lib/api';
import { navigate } from '../lib/router';
import { CATEGORIES, CLASS_OPTIONS, EVENT_INFO, FALLBACK_REASONS, type CategoryId } from '../shared/constants';

interface AdminWalkInPageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

function makeWalkInIdempotencyKey(): string {
  return `walkin_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function AdminWalkInPage({ account, onLogout, onAccountUpdated }: AdminWalkInPageProps) {
  const [config, setConfig] = useState<PublicConfigResponse | null>(null);
  const [loading, setLoading] = useState(true);

  // Pre-search existing participants to prevent duplicate walk-in creation
  const [preSearch, setPreSearch] = useState('');
  const [matches, setMatches] = useState<EnrichedRegistration[]>([]);
  const [searching, setSearching] = useState(false);

  // Form fields
  const [categoryId, setCategoryId] = useState<CategoryId | ''>('');
  const [unitId, setUnitId] = useState('');
  const [fullName, setFullName] = useState('');
  const [classOptionId, setClassOptionId] = useState('');
  const [degreeCourse, setDegreeCourse] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [checkInImmediately, setCheckInImmediately] = useState(true);
  const [phoneAvailable, setPhoneAvailable] = useState<boolean | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string>('Walk-in at registration desk');
  const [idempotencyKey, setIdempotencyKey] = useState(() => makeWalkInIdempotencyKey());

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [createdRecord, setCreatedRecord] = useState<EnrichedRegistration | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [postCheckInPhoneAvailable, setPostCheckInPhoneAvailable] = useState<boolean | null>(null);
  const [postCheckInReason, setPostCheckInReason] = useState<string>('Walk-in at registration desk');
  const [markingPostPresent, setMarkingPostPresent] = useState(false);

  useEffect(() => {
    api
      .getPublicConfig()
      .then((res) => setConfig(res))
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load conference config.'))
      .finally(() => setLoading(false));
  }, []);

  const handlePreSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!preSearch.trim()) {
      setMatches([]);
      return;
    }
    setSearching(true);
    try {
      const res = await api.listRegistrations({ search: preSearch.trim() });
      setMatches(res.registrations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search registrations.');
    } finally {
      setSearching(false);
    }
  };

  const activeUnits = useMemo(
    () => (config?.units ?? []).filter((u) => u.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [config]
  );

  const selectedCategory = CATEGORIES.find((c) => c.id === categoryId) ?? null;
  const availableClasses = useMemo(
    () => (categoryId && categoryId !== 'CAT-05' ? CLASS_OPTIONS.filter((c) => c.categoryId === categoryId) : []),
    [categoryId]
  );

  const walkInAllowed = config?.isWalkInOpenNow ?? false;

  const handleSubmitWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setCreatedRecord(null);

    if (!categoryId || !unitId) {
      setError('Select both Student Category and SSF Unit.');
      return;
    }

    if (checkInImmediately && categoryId === 'CAT-03' && phoneAvailable === null) {
      setError('Select Yes or No for whether the Classes 8–10 student has a phone at the conference.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitWalkIn({
        fullName: fullName.trim(),
        categoryId,
        unitId,
        classOptionId: categoryId === 'CAT-05' ? null : classOptionId,
        degreeCourse: categoryId === 'CAT-05' ? degreeCourse.trim() : null,
        institutionName: institutionName.trim(),
        phoneNumber: phoneNumber.trim(),
        idempotencyKey,
        checkInImmediately,
        phoneAvailable: categoryId === 'CAT-03' && checkInImmediately ? phoneAvailable : null,
        fallbackReason:
          checkInImmediately && (categoryId === 'CAT-04' || categoryId === 'CAT-05')
            ? fallbackReason
            : null,
      });

      setCreatedRecord(res.registration);
      setPostCheckInPhoneAvailable(null);
      setPostCheckInReason('Walk-in at registration desk');
      setFullName('');
      setClassOptionId('');
      setDegreeCourse('');
      setInstitutionName('');
      setPhoneNumber('');
      setPhoneAvailable(null);
      setIdempotencyKey(makeWalkInIdempotencyKey());
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setError(err instanceof Error ? err.message : 'Unable to register walk-in student.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkCreatedPresent = async () => {
    if (!createdRecord) return;
    setError(null);
    if (createdRecord.categoryId === 'CAT-03' && postCheckInPhoneAvailable === null) {
      setError('Select Yes or No for whether the Classes 8–10 student has a phone at the conference.');
      return;
    }
    setMarkingPostPresent(true);
    try {
      const res = await api.checkInAttendance({
        registrationId: createdRecord.id,
        method: 'manual',
        phoneAvailable: createdRecord.categoryId === 'CAT-03' ? postCheckInPhoneAvailable : null,
        fallbackReason:
          createdRecord.categoryId === 'CAT-04' || createdRecord.categoryId === 'CAT-05'
            ? postCheckInReason
            : null,
      });
      setCreatedRecord(res.registration);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark walk-in student present.');
    } finally {
      setMarkingPostPresent(false);
    }
  };

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Event-Day Walk-in Registration"
      subtitle={`Register on-spot participants (${EVENT_INFO.eventDateDisplay} IST)`}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Pre-search duplicate guard */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">1. Check Existing Registrations First</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Search by name, code, or phone before creating a walk-in record to avoid duplicates.
            </p>
          </div>

          <form onSubmit={handlePreSearch} className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                placeholder="Search student or phone..."
                value={preSearch}
                onChange={(e) => setPreSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold whitespace-nowrap"
            >
              {searching ? '...' : 'Check'}
            </button>
          </form>

          {matches.length > 0 && (
            <div className="divide-y divide-slate-100 text-xs max-h-72 overflow-y-auto">
              {matches.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {m.fullName} ({m.registrationCode})
                    </div>
                    <div className="text-slate-500">
                      {m.categoryName} · {m.unitName} · {m.phoneNumber}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/attendance')}
                    className="px-2.5 py-1 rounded-lg border border-slate-200 text-emerald-700 font-semibold shrink-0"
                  >
                    Go Check-in
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Walk-in Form */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserPlus className="w-5 h-5 text-emerald-600" />
                <span>2. New Walk-in Participant</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Walk-in registrations are tagged with source "Walk-in" and recorded under {account.username}.
              </p>
            </div>
          </div>

          {!loading && !walkInAllowed && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-900 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" />
                <span>Walk-in Desk Locked Until Event Date ({EVENT_INFO.eventDateDisplay} IST)</span>
              </div>
              <p className="text-xs">
                To run pre-event rehearsal walk-ins, enable <strong>Walk-in Desk Rehearsal Mode</strong> on the{' '}
                <a
                  href="/admin"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/admin');
                  }}
                  className="underline font-semibold"
                >
                  Admin Dashboard
                </a>
                .
              </p>
            </div>
          )}

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {createdRecord && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl p-4 text-sm space-y-4">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold">
                    Registered {createdRecord.fullName} ({createdRecord.registrationCode})
                  </div>
                  <div className="text-xs mt-0.5 text-emerald-800">
                    {createdRecord.categoryName} · {createdRecord.unitName} · Source: Walk-in · Attendance:{' '}
                    <strong>
                      {createdRecord.attendance?.status === 'present' ? 'Present' : 'Not checked in'}
                    </strong>
                  </div>
                </div>
              </div>

              {createdRecord.qrToken && (
                <div className="bg-white border border-emerald-200 rounded-xl p-4">
                  <QrCodePreview
                    qrToken={createdRecord.qrToken}
                    registrationCode={createdRecord.registrationCode}
                    confirmationSecret={createdRecord.confirmationSecret}
                    studentName={createdRecord.fullName}
                  />
                </div>
              )}

              {createdRecord.attendance?.status !== 'present' && (
                <div className="bg-white border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Mark Walk-in Student Present Now
                  </div>
                  {createdRecord.categoryId === 'CAT-03' && (
                    <fieldset className="p-3 rounded-lg bg-sky-50 border border-sky-200 space-y-2">
                      <legend className="text-xs font-bold text-sky-900">
                        Classes 8–10 Required: Does the student have a phone at the conference?
                      </legend>
                      <div className="flex gap-4">
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="postWalkinPhoneAvailable"
                            checked={postCheckInPhoneAvailable === true}
                            onChange={() => setPostCheckInPhoneAvailable(true)}
                          />
                          <span>Yes</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                          <input
                            type="radio"
                            name="postWalkinPhoneAvailable"
                            checked={postCheckInPhoneAvailable === false}
                            onChange={() => setPostCheckInPhoneAvailable(false)}
                          />
                          <span>No</span>
                        </label>
                      </div>
                    </fieldset>
                  )}

                  {(createdRecord.categoryId === 'CAT-04' || createdRecord.categoryId === 'CAT-05') && (
                    <div className="space-y-1">
                      <label className="block text-xs font-semibold text-slate-700">Manual Check-in Reason</label>
                      <select
                        value={postCheckInReason}
                        onChange={(e) => setPostCheckInReason(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
                      >
                        {FALLBACK_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={markingPostPresent}
                    onClick={() => void handleMarkCreatedPresent()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                  >
                    <UserCheck className="w-4 h-4" />
                    <span>{markingPostPresent ? 'Marking Present...' : 'Mark Present Now'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          <form onSubmit={handleSubmitWalkIn} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="walkin-category" className="block text-xs font-semibold text-slate-700 mb-1">
                  Category <span className="text-rose-600">*</span>
                </label>
                <select
                  id="walkin-category"
                  required
                  disabled={!walkInAllowed}
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(e.target.value as CategoryId | '');
                    setClassOptionId('');
                    setDegreeCourse('');
                    setPhoneAvailable(null);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">-- Select Category --</option>
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="walkin-unit" className="block text-xs font-semibold text-slate-700 mb-1">
                  SSF Unit <span className="text-rose-600">*</span>
                </label>
                <select
                  id="walkin-unit"
                  required
                  disabled={!walkInAllowed}
                  value={unitId}
                  onChange={(e) => setUnitId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                >
                  <option value="">-- Select SSF Unit --</option>
                  {activeUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="walkin-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                Student Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="walkin-fullname"
                type="text"
                required
                disabled={!walkInAllowed}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
              {fieldErrors.fullName && <p className="text-xs text-rose-600 mt-1">{fieldErrors.fullName}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {categoryId === 'CAT-05' ? (
                <div>
                  <label htmlFor="walkin-degree" className="block text-xs font-semibold text-slate-700 mb-1">
                    Degree Course <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="walkin-degree"
                    type="text"
                    required
                    disabled={!walkInAllowed}
                    placeholder="e.g., B.Com, BSc Physics"
                    value={degreeCourse}
                    onChange={(e) => setDegreeCourse(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="walkin-class" className="block text-xs font-semibold text-slate-700 mb-1">
                    Class <span className="text-rose-600">*</span>
                  </label>
                  <select
                    id="walkin-class"
                    required
                    disabled={!walkInAllowed || !categoryId}
                    value={classOptionId}
                    onChange={(e) => setClassOptionId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
                  >
                    <option value="">-- Select Class --</option>
                    {availableClasses.map((cls) => (
                      <option key={cls.id} value={cls.id}>
                        {cls.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label htmlFor="walkin-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                  Mobile Number <span className="text-rose-600">*</span>
                </label>
                <input
                  id="walkin-phone"
                  type="tel"
                  required
                  disabled={!walkInAllowed}
                  placeholder="10-digit Indian mobile"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="walkin-inst" className="block text-xs font-semibold text-slate-700 mb-1">
                {selectedCategory?.institutionLabel ?? 'School / College Name'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <input
                id="walkin-inst"
                type="text"
                required
                disabled={!walkInAllowed}
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={!walkInAllowed}
                  checked={checkInImmediately}
                  onChange={(e) => setCheckInImmediately(e.target.checked)}
                  className="h-4 w-4 text-emerald-600 rounded"
                />
                <span>Mark student Present immediately upon saving</span>
              </label>

              {checkInImmediately && categoryId === 'CAT-03' && (
                <fieldset className="p-3.5 rounded-xl bg-sky-50 border border-sky-200 space-y-2">
                  <legend className="text-xs font-bold text-sky-900">
                    Classes 8–10 Required: Does the student have a phone with them at the conference?
                  </legend>
                  <div className="flex gap-3">
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="walkinPhoneAvailable"
                        checked={phoneAvailable === true}
                        onChange={() => setPhoneAvailable(true)}
                      />
                      <span>Yes</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="radio"
                        name="walkinPhoneAvailable"
                        checked={phoneAvailable === false}
                        onChange={() => setPhoneAvailable(false)}
                      />
                      <span>No</span>
                    </label>
                  </div>
                </fieldset>
              )}

              {checkInImmediately && (categoryId === 'CAT-04' || categoryId === 'CAT-05') && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                  <label className="block text-xs font-bold text-amber-900">Manual Check-in Reason</label>
                  <select
                    value={fallbackReason}
                    onChange={(e) => setFallbackReason(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs"
                  >
                    {FALLBACK_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!walkInAllowed || submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
            >
              {submitting ? 'Saving Walk-in Registration...' : 'Save Walk-in Registration'}
            </button>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}
