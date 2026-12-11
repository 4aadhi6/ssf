import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  QrCode,
  Search,
  StopCircle,
  Upload,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { api, type AdminAccount, type EnrichedRegistration } from '../lib/api';
import { CATEGORIES, FALLBACK_REASONS } from '../shared/constants';
import { formatISTDateTime } from '../shared/validation';

interface AdminAttendancePageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

export function AdminAttendancePage({
  account,
  onLogout,
  onAccountUpdated,
}: AdminAttendancePageProps) {
  const [qrInput, setQrInput] = useState('');
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchResults, setSearchResults] = useState<EnrichedRegistration[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);

  const [selectedStudent, setSelectedStudent] = useState<EnrichedRegistration | null>(null);
  const [selectedMethod, setSelectedMethod] = useState<'qr' | 'manual'>('manual');
  const [phoneAvailable, setPhoneAvailable] = useState<boolean | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string>('');
  const [customReason, setCustomReason] = useState('');

  const [actionBusy, setActionBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchRoster = async () => {
    setLoadingSearch(true);
    try {
      const res = await api.listRegistrations({
        search: searchQuery.trim() || undefined,
        categoryId: categoryFilter,
      });
      setSearchResults(res.registrations);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to search registrations.');
    } finally {
      setLoadingSearch(false);
    }
  };

  useEffect(() => {
    void fetchRoster();
  }, [categoryFilter]);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const selectForDesk = (reg: EnrichedRegistration, method: 'qr' | 'manual') => {
    setSelectedStudent(reg);
    setSelectedMethod(method);
    setPhoneAvailable(null);
    setFallbackReason('');
    setCustomReason('');
    setError(null);
    setFeedback(null);
  };

  const handleVerifyQr = async (tokenToVerify: string) => {
    const trimmed = tokenToVerify.trim();
    if (!trimmed) {
      setError('Enter or scan a QR pass token.');
      return;
    }
    setVerifyingQr(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await api.verifyQrToken(trimmed);
      selectForDesk(res.registration, 'qr');
      if (res.alreadyCheckedIn) {
        setError(
          `${res.registration.fullName} (${res.registration.registrationCode}) is ALREADY checked in at ${formatISTDateTime(res.registration.attendance?.checkedInAt)}.`
        );
      }
    } catch (err) {
      setSelectedStudent(null);
      setError(err instanceof Error ? err.message : 'QR token verification failed.');
    } finally {
      setVerifyingQr(false);
    }
  };

  const startCameraScan = async () => {
    setCameraError(null);
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera access is not supported in this browser. Upload a QR PNG or enter the token manually.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      scanTimerRef.current = window.setInterval(() => {
        const video = videoRef.current;
        if (!video || !ctx || video.readyState < 2) return;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code?.data) {
          stopCamera();
          setQrInput(code.data);
          void handleVerifyQr(code.data);
        }
      }, 280);
    } catch {
      setCameraError('Camera permission denied or no camera available. Use QR image upload or manual token input.');
      stopCamera();
    }
  };

  const handleDecodeQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas not supported.');
      ctx.drawImage(bitmap, 0, 0);
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = jsQR(imgData.data, imgData.width, imgData.height);
      if (!decoded?.data) {
        setError('No readable QR code found in the selected image.');
      } else {
        setQrInput(decoded.data);
        await handleVerifyQr(decoded.data);
      }
    } catch {
      setError('Unable to decode QR image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleConfirmCheckIn = async () => {
    if (!selectedStudent) return;
    setError(null);
    setFeedback(null);

    const effectiveReason = fallbackReason === '__custom__' ? customReason.trim() : fallbackReason.trim();

    if (selectedStudent.categoryId === 'CAT-03' && phoneAvailable === null) {
      setError('Select Yes or No for whether the Classes 8–10 student has a phone at the conference.');
      return;
    }

    const isQrEligible = selectedStudent.categoryId === 'CAT-04' || selectedStudent.categoryId === 'CAT-05';
    if (isQrEligible && selectedMethod === 'manual' && effectiveReason.length < 3) {
      setError('Select or enter a fallback reason for manual check-in of a Plus One, Plus Two, or Degree student.');
      return;
    }

    setActionBusy(true);
    try {
      const res = await api.checkInAttendance({
        registrationId: selectedStudent.id,
        method: selectedMethod,
        phoneAvailable: selectedStudent.categoryId === 'CAT-03' ? phoneAvailable : null,
        fallbackReason: isQrEligible && selectedMethod === 'manual' ? effectiveReason : null,
      });
      setSelectedStudent(res.registration);
      setFeedback(
        `Checked in ${res.registration.fullName} (${res.registration.registrationCode}) via ${selectedMethod.toUpperCase()}.`
      );
      await fetchRoster();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to record attendance.');
    } finally {
      setActionBusy(false);
    }
  };

  const isSelectedQrEligible =
    selectedStudent?.categoryId === 'CAT-04' || selectedStudent?.categoryId === 'CAT-05';
  const isAlreadyPresent = selectedStudent?.attendance?.status === 'present';

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Event-Day Attendance Desk"
      subtitle="Scan QR passes for Plus One, Plus Two & Degree, or perform manual check-in by name/code."
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: QR Scanner + Student Search */}
        <div className="lg:col-span-7 space-y-6">
          {/* QR Pass Verification Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <QrCode className="w-5 h-5 text-emerald-600" />
                  <span>QR Pass Verification (Plus One, Two & Degree)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Use camera scan, upload a QR pass image, or paste the QR token.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {cameraActive ? (
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
                  >
                    <StopCircle className="w-4 h-4" />
                    <span>Stop Camera</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startCameraScan()}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800"
                  >
                    <Camera className="w-4 h-4 text-emerald-600" />
                    <span>Start Camera</span>
                  </button>
                )}

                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 cursor-pointer">
                  <Upload className="w-4 h-4 text-sky-600" />
                  <span>Scan QR Image</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleDecodeQrImage}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            {cameraActive && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950">
                <video ref={videoRef} className="w-full max-h-64 object-cover" muted playsInline />
              </div>
            )}

            {cameraError && (
              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                {cameraError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleVerifyQr(qrInput);
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <label htmlFor="qr-token-input" className="sr-only">
                QR Pass Token
              </label>
              <input
                id="qr-token-input"
                type="text"
                placeholder="Paste or scan QR token (e.g., SSFQR-...)"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              <button
                type="submit"
                disabled={verifyingQr}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold whitespace-nowrap disabled:opacity-60"
              >
                {verifyingQr ? 'Verifying...' : 'Verify QR Pass'}
              </button>
            </form>
          </div>

          {/* Search & Manual Check-in Roster */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Manual Search & Check-in</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Primary check-in for Classes 1–10 and fallback check-in for Plus One, Two & Degree.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void fetchRoster();
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Search registered students"
                  placeholder="Search name, code (SSF-2026-...), phone, or school..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <select
                aria-label="Filter by category"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold whitespace-nowrap"
              >
                Search
              </button>
            </form>

            {loadingSearch ? (
              <div className="py-8 text-center text-sm text-slate-500">Searching roster...</div>
            ) : searchResults.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No matching registrations found.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
                {searchResults.map((reg) => {
                  const present = reg.attendance?.status === 'present';
                  const selected = selectedStudent?.id === reg.id;
                  return (
                    <div
                      key={reg.id}
                      className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                        selected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                            {reg.registrationCode}
                          </span>
                          <span className="font-semibold text-sm text-slate-900 truncate">
                            {reg.fullName}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5 truncate">
                          {reg.categoryName} · {reg.classLabel} · {reg.unitName}
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`text-xs font-semibold ${
                            present ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {present ? 'Present' : 'Not checked in'}
                        </span>
                        <button
                          type="button"
                          onClick={() => selectForDesk(reg, 'manual')}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-800 whitespace-nowrap"
                        >
                          {present ? 'Inspect' : 'Select'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Active Desk Check-in Panel */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-5 sticky top-24">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">Desk Action Panel</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review participant details and record attendance.
            </p>
          </div>

          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {feedback && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl px-4 py-3 text-sm font-medium flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{feedback}</span>
            </div>
          )}

          {!selectedStudent ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Scan a QR pass or select a participant from the roster to mark attendance.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2 pb-4 border-b border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-emerald-700 tabular-nums">
                    {selectedStudent.registrationCode}
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      isAlreadyPresent ? 'text-emerald-700' : 'text-slate-600'
                    }`}
                  >
                    {isAlreadyPresent ? 'Present' : 'Not checked in'}
                  </span>
                </div>
                <div className="text-lg font-bold text-slate-900">{selectedStudent.fullName}</div>
                <div className="text-sm text-slate-600">
                  {selectedStudent.categoryName} · {selectedStudent.classLabel}
                </div>
                <div className="text-xs text-slate-500">
                  Unit: <strong className="text-slate-700">{selectedStudent.unitName}</strong> ·{' '}
                  {selectedStudent.institutionName}
                </div>
              </div>

              {isAlreadyPresent && selectedStudent.attendance ? (
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 space-y-1.5 text-xs text-emerald-900">
                  <div className="font-bold text-sm">Already Checked In</div>
                  <div>Method: {selectedStudent.attendance.method.toUpperCase()}</div>
                  <div>Checked in by: {selectedStudent.attendance.checkedInBy}</div>
                  <div>Time: {formatISTDateTime(selectedStudent.attendance.checkedInAt)}</div>
                  {selectedStudent.attendance.phoneAvailable !== null && (
                    <div>
                      Phone with student: {selectedStudent.attendance.phoneAvailable ? 'Yes' : 'No'}
                    </div>
                  )}
                  {selectedStudent.attendance.fallbackReason && (
                    <div>Reason: {selectedStudent.attendance.fallbackReason}</div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Mandatory CAT-03 Unanswered Phone Question */}
                  {selectedStudent.categoryId === 'CAT-03' && (
                    <fieldset className="p-4 rounded-xl bg-sky-50 border border-sky-200 space-y-2.5">
                      <legend className="text-xs font-bold text-sky-900">
                        Required for Classes 8–10: Does the student have a phone with them at the conference?
                      </legend>
                      <div className="grid grid-cols-2 gap-2.5">
                        <label
                          className={`cursor-pointer px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 ${
                            phoneAvailable === true
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          <input
                            type="radio"
                            name="phoneAvailable"
                            checked={phoneAvailable === true}
                            onChange={() => setPhoneAvailable(true)}
                            className="sr-only"
                          />
                          <span>Yes, has phone</span>
                        </label>
                        <label
                          className={`cursor-pointer px-3.5 py-2.5 rounded-xl border text-sm font-semibold flex items-center justify-center gap-2 ${
                            phoneAvailable === false
                              ? 'bg-slate-900 border-slate-900 text-white'
                              : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        >
                          <input
                            type="radio"
                            name="phoneAvailable"
                            checked={phoneAvailable === false}
                            onChange={() => setPhoneAvailable(false)}
                            className="sr-only"
                          />
                          <span>No phone</span>
                        </label>
                      </div>
                    </fieldset>
                  )}

                  {/* Mandatory Fallback Reason for Manual CAT-04/05 */}
                  {isSelectedQrEligible && selectedMethod === 'manual' && (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2.5">
                      <label htmlFor="fallback-reason-select" className="block text-xs font-bold text-amber-950">
                        Manual Fallback Reason Required (QR-eligible category)
                      </label>
                      <select
                        id="fallback-reason-select"
                        value={fallbackReason}
                        onChange={(e) => setFallbackReason(e.target.value)}
                        className="w-full px-3 py-2.5 rounded-xl border border-amber-300 bg-white text-sm"
                      >
                        <option value="">-- Select fallback reason --</option>
                        {FALLBACK_REASONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                        <option value="__custom__">Other custom reason...</option>
                      </select>
                      {fallbackReason === '__custom__' && (
                        <input
                          type="text"
                          placeholder="Enter specific reason..."
                          value={customReason}
                          onChange={(e) => setCustomReason(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-sm"
                        />
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleConfirmCheckIn()}
                    className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold transition-colors disabled:opacity-60"
                  >
                    {actionBusy
                      ? 'Recording Attendance...'
                      : selectedMethod === 'qr'
                        ? 'Confirm QR Check-in'
                        : 'Mark Present (Manual Check-in)'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
