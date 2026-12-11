import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Printer,
  Search,
  UserPlus,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';
import { QrCodePreview } from '../components/QrCodePreview';
import { ApiError, api, type PublicConfigResponse, type PublicRegistrationResponse } from '../lib/api';
import { navigate, useLocationPath } from '../lib/router';
import { CATEGORIES, CLASS_OPTIONS, EVENT_INFO, type CategoryId } from '../shared/constants';

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `reg_${crypto.randomUUID().replace(/-/g, '')}`;
  }
  return `reg_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
}

export function RegisterPage() {
  const { search } = useLocationPath();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const initialPassSecret = params.get('pass');
  const queryCategory = params.get('category');

  const [config, setConfig] = useState<PublicConfigResponse | null>(null);
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [categoryId, setCategoryId] = useState<CategoryId | ''>(() => {
    const valid = CATEGORIES.find((c) => c.id === queryCategory);
    return valid ? valid.id : '';
  });
  const [unitId, setUnitId] = useState('');
  const [unitSearch, setUnitSearch] = useState('');

  const [fullName, setFullName] = useState('');
  const [classOptionId, setClassOptionId] = useState('');
  const [degreeCourse, setDegreeCourse] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey());

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [confirmation, setConfirmation] = useState<PublicRegistrationResponse | null>(null);
  const [loadingPass, setLoadingPass] = useState(Boolean(initialPassSecret));

  useEffect(() => {
    let active = true;
    api
      .getPublicConfig()
      .then((res) => {
        if (active) setConfig(res);
      })
      .catch((err) => {
        if (active) setSubmitError(err instanceof Error ? err.message : 'Unable to load registration settings.');
      })
      .finally(() => {
        if (active) setLoadingConfig(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!initialPassSecret) return;
    let active = true;
    setLoadingPass(true);
    api
      .getConfirmationPass(initialPassSecret)
      .then((res) => {
        if (active) {
          setConfirmation(res);
          setStep(3);
        }
      })
      .catch((err) => {
        if (active) setSubmitError(err instanceof Error ? err.message : 'Confirmation pass not found.');
      })
      .finally(() => {
        if (active) setLoadingPass(false);
      });
    return () => {
      active = false;
    };
  }, [initialPassSecret]);

  const activeUnits = useMemo(
    () => (config?.units ?? []).filter((u) => u.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [config]
  );

  const filteredUnits = useMemo(() => {
    const q = unitSearch.trim().toLowerCase();
    if (!q) return activeUnits;
    return activeUnits.filter((u) => u.name.toLowerCase().includes(q));
  }, [activeUnits, unitSearch]);

  const selectedCategory = CATEGORIES.find((c) => c.id === categoryId) ?? null;
  const availableClasses = useMemo(
    () => (categoryId && categoryId !== 'CAT-05' ? CLASS_OPTIONS.filter((c) => c.categoryId === categoryId) : []),
    [categoryId]
  );

  const registrationClosed = config ? !config.settings.registrationOpen : false;

  const handleContinueToDetails = () => {
    const errs: Record<string, string> = {};
    if (!categoryId) errs.categoryId = 'Select your student category before continuing.';
    if (!unitId) errs.unitId = 'Select your SSF Mannancherry unit.';
    setFieldErrors(errs);
    if (Object.keys(errs).length === 0) {
      setStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmitRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});

    const errs: Record<string, string> = {};
    if (fullName.trim().length < 2) errs.fullName = 'Enter the student full name.';
    if (!categoryId) errs.categoryId = 'Select a student category.';
    if (!unitId) errs.unitId = 'Select an SSF unit.';
    if (categoryId === 'CAT-05') {
      if (degreeCourse.trim().length < 2) errs.degreeCourse = 'Enter your degree course (e.g., B.Com, BA English).';
    } else if (categoryId) {
      if (!classOptionId) errs.classOptionId = 'Select your class.';
    }
    if (institutionName.trim().length < 2) {
      errs.institutionName = `Enter your ${selectedCategory?.institutionLabel.toLowerCase() ?? 'institution name'}.`;
    }
    if (!phoneNumber.trim()) {
      errs.phoneNumber = 'Enter a valid 10-digit mobile number.';
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.submitPublicRegistration({
        fullName: fullName.trim(),
        categoryId,
        unitId,
        classOptionId: categoryId === 'CAT-05' ? null : classOptionId,
        degreeCourse: categoryId === 'CAT-05' ? degreeCourse.trim() : null,
        institutionName: institutionName.trim(),
        phoneNumber: phoneNumber.trim(),
        idempotencyKey,
      });
      setConfirmation(res);
      setStep(3);
      navigate(`/register?pass=${encodeURIComponent(res.registration.confirmationSecret)}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      }
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit registration.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterAnother = () => {
    setConfirmation(null);
    setStep(1);
    setCategoryId('');
    setUnitId('');
    setUnitSearch('');
    setFullName('');
    setClassOptionId('');
    setDegreeCourse('');
    setInstitutionName('');
    setPhoneNumber('');
    setFieldErrors({});
    setSubmitError(null);
    setIdempotencyKey(generateIdempotencyKey());
    navigate('/register', { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <PublicHeader />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="mb-6">
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-700">
            {EVENT_INFO.organizer} · {EVENT_INFO.officialTitleMl}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1">
            Student Conference Registration
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {EVENT_INFO.eventDateDisplay} · {EVENT_INFO.startTimeDisplay} · {EVENT_INFO.venue}
          </p>
        </div>

        {/* Step Progress Indicator */}
        {step !== 3 && (
          <div className="grid grid-cols-2 gap-3 mb-6">
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                step === 1
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-white border-slate-200 text-slate-600'
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums">
                1
              </span>
              <span className="leading-snug">Category & Unit</span>
            </div>
            <div
              className={`px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm font-semibold flex items-center gap-2 ${
                step === 2
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-white border-slate-200 text-slate-500'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 tabular-nums ${
                  step === 2 ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                2
              </span>
              <span className="leading-snug">Student Details</span>
            </div>
          </div>
        )}

        {(loadingConfig || loadingPass) && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-600">
            Loading conference registration details...
          </div>
        )}

        {!loadingConfig && !loadingPass && registrationClosed && step !== 3 && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>Online Registration Closed</span>
            </div>
            <p className="text-sm text-amber-800">
              Pre-registration has been closed by the organizing committee. Call{' '}
              <a href={`tel:${EVENT_INFO.contactPhone}`} className="font-bold underline tabular-nums">
                {EVENT_INFO.contactPhone}
              </a>{' '}
              for assistance.
            </p>
          </div>
        )}

        {!loadingConfig && !loadingPass && !registrationClosed && step === 1 && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-7 shadow-xs">
            {/* Category Selection */}
            <fieldset className="space-y-3">
              <legend className="text-base font-bold text-slate-900">1. Choose Student Category</legend>
              <p className="text-xs text-slate-500">
                Select the category matching the student’s current academic level.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {CATEGORIES.map((cat) => {
                  const selected = categoryId === cat.id;
                  return (
                    <label
                      key={cat.id}
                      className={`cursor-pointer rounded-xl border p-4 flex items-start gap-3 transition-colors ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/70'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="radio"
                        name="categoryId"
                        value={cat.id}
                        checked={selected}
                        onChange={() => {
                          setCategoryId(cat.id);
                          setClassOptionId('');
                          setDegreeCourse('');
                          setFieldErrors((prev) => ({ ...prev, categoryId: '' }));
                        }}
                        className="mt-1 h-4 w-4 text-emerald-600 focus:ring-emerald-600"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-sm text-slate-900">{cat.name}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {cat.qrEligible ? 'Receives QR Entry Pass' : 'Desk Manual Check-in'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.categoryId && (
                <p className="text-sm text-rose-600 font-medium">{fieldErrors.categoryId}</p>
              )}
            </fieldset>

            {/* Searchable Unit Selector */}
            <div className="space-y-3 pt-4 border-t border-slate-200">
              <div>
                <label htmlFor="unit-search-input" className="block text-base font-bold text-slate-900">
                  2. Select SSF Mannancherry Unit
                </label>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search or pick from the 20 participating units in alphabetical order.
                </p>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="unit-search-input"
                  type="search"
                  placeholder="Type unit name to filter (e.g., Chiyamveli, Ponnad)..."
                  value={unitSearch}
                  onChange={(e) => setUnitSearch(e.target.value)}
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="unit-select" className="sr-only">
                  SSF Unit
                </label>
                <select
                  id="unit-select"
                  value={unitId}
                  onChange={(e) => {
                    setUnitId(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, unitId: '' }));
                  }}
                  className="w-full px-3.5 py-3 rounded-xl border border-slate-300 bg-white text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">-- Select SSF Unit ({filteredUnits.length} available) --</option>
                  {filteredUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
                </select>
              </div>
              {fieldErrors.unitId && <p className="text-sm text-rose-600 font-medium">{fieldErrors.unitId}</p>}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleContinueToDetails}
                className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
              >
                <span>Continue to Student Details</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {!loadingConfig && !loadingPass && !registrationClosed && step === 2 && (
          <form
            onSubmit={handleSubmitRegistration}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200 text-sm">
              <div>
                <span className="text-slate-500">Category:</span>{' '}
                <strong className="text-slate-900">{selectedCategory?.name}</strong>
                <span className="mx-2 text-slate-300">|</span>
                <span className="text-slate-500">Unit:</span>{' '}
                <strong className="text-slate-900">
                  {activeUnits.find((u) => u.id === unitId)?.name}
                </strong>
              </div>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change</span>
              </button>
            </div>

            <div>
              <label htmlFor="full-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Student Full Name <span className="text-rose-600">*</span>
              </label>
              <input
                id="full-name"
                type="text"
                required
                placeholder="Enter full name (English or Malayalam)"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {fieldErrors.fullName && (
                <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.fullName}</p>
              )}
            </div>

            {categoryId === 'CAT-05' ? (
              <div>
                <label htmlFor="degree-course" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Degree Course Details <span className="text-rose-600">*</span>
                </label>
                <input
                  id="degree-course"
                  type="text"
                  required
                  placeholder="e.g., B.Com Finance, BSc Computer Science, BA History"
                  value={degreeCourse}
                  onChange={(e) => setDegreeCourse(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                {fieldErrors.degreeCourse && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.degreeCourse}</p>
                )}
              </div>
            ) : (
              <div>
                <label htmlFor="class-select" className="block text-sm font-semibold text-slate-800 mb-1.5">
                  Class <span className="text-rose-600">*</span>
                </label>
                <select
                  id="class-select"
                  required
                  value={classOptionId}
                  onChange={(e) => setClassOptionId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">-- Select Class --</option>
                  {availableClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.classOptionId && (
                  <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.classOptionId}</p>
                )}
              </div>
            )}

            <div>
              <label htmlFor="institution-name" className="block text-sm font-semibold text-slate-800 mb-1.5">
                {selectedCategory?.institutionLabel ?? 'School / College Name'}{' '}
                <span className="text-rose-600">*</span>
              </label>
              <input
                id="institution-name"
                type="text"
                required
                placeholder={
                  categoryId === 'CAT-05'
                    ? 'Enter college or university center name'
                    : 'Enter school name'
                }
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {fieldErrors.institutionName && (
                <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.institutionName}</p>
              )}
            </div>

            <div>
              <label htmlFor="phone-number" className="block text-sm font-semibold text-slate-800 mb-1.5">
                Mobile / Guardian Phone Number <span className="text-rose-600">*</span>
              </label>
              <input
                id="phone-number"
                type="tel"
                required
                placeholder="10-digit Indian mobile number (e.g., 9847012345)"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <p className="text-xs text-slate-500 mt-1">
                Siblings may share the same guardian mobile number.
              </p>
              {fieldErrors.phoneNumber && (
                <p className="text-xs text-rose-600 mt-1 font-medium">{fieldErrors.phoneNumber}</p>
              )}
            </div>

            {submitError && (
              <div className="text-sm text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                {submitError}
              </div>
            )}

            <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-3 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
              >
                <span>{submitting ? 'Submitting Registration...' : 'Complete Registration'}</span>
                <CheckCircle2 className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Confirmation — Clean single-level card with hairline dividers */}
        {!loadingConfig && !loadingPass && step === 3 && confirmation && (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                    Registration Confirmed
                  </h2>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {EVENT_INFO.organizer} — {EVENT_INFO.officialTitleMl}
                  </p>
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Registration Code
                </div>
                <div
                  data-testid="registration-code-display"
                  className="font-mono text-lg font-bold text-emerald-700 tabular-nums"
                >
                  {confirmation.registration.registrationCode}
                </div>
              </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 text-sm">
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Student Name</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{confirmation.registration.fullName}</dd>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Category</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{confirmation.categoryName}</dd>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Class / Course</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{confirmation.classLabel ?? '—'}</dd>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">SSF Unit</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">{confirmation.unitName}</dd>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Institution</dt>
                <dd className="font-semibold text-slate-900 mt-0.5">
                  {confirmation.registration.institutionName}
                </dd>
              </div>
              <div className="pb-3 border-b border-slate-100">
                <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contact Number</dt>
                <dd className="font-semibold text-slate-900 mt-0.5 tabular-nums">
                  {confirmation.registration.phoneNumber}
                </dd>
              </div>
            </dl>

            {/* QR Section for CAT-04 / CAT-05 vs Desk Check-in Notice for CAT-01..03 */}
            {confirmation.registration.qrToken ? (
              <div className="pt-5 border-t border-slate-200 space-y-4">
                <div className="text-center space-y-1">
                  <h3 className="text-base font-bold text-slate-900">Digital QR Entry Pass</h3>
                  <p className="text-xs sm:text-sm text-slate-600">
                    Present this QR pass at {EVENT_INFO.venue} on {EVENT_INFO.eventDateDisplay} for instant check-in.
                  </p>
                </div>
                <QrCodePreview
                  qrToken={confirmation.registration.qrToken}
                  registrationCode={confirmation.registration.registrationCode}
                  confirmationSecret={confirmation.registration.confirmationSecret}
                  studentName={confirmation.registration.fullName}
                />
              </div>
            ) : (
              <div className="pt-5 border-t border-slate-200">
                <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 text-sm text-sky-900">
                  <strong>Manual Desk Check-in:</strong> No QR code is needed for {confirmation.categoryName}. Simply tell your registration code{' '}
                  <span className="font-mono font-bold">{confirmation.registration.registrationCode}</span> or name at the registration desk on event day.
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Printer className="w-4 h-4" />
                <span>Print Confirmation</span>
              </button>
              <button
                type="button"
                onClick={handleRegisterAnother}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                <span>Register Another Student</span>
              </button>
            </div>
          </div>
        )}
      </main>

      <PublicFooter />
    </div>
  );
}
