import {
  BarChart3,
  ClipboardList,
  Image as ImageIcon,
  QrCode,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { api, type AdminAccount, type AuditLogItem, type ConferenceSettings } from '../lib/api';
import { navigate } from '../lib/router';
import type { ConferenceAnalytics } from '../shared/analytics';
import { EVENT_INFO } from '../shared/constants';
import { formatISTDateTime } from '../shared/validation';

interface AdminDashboardPageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

export function AdminDashboardPage({
  account,
  onLogout,
  onAccountUpdated,
}: AdminDashboardPageProps) {
  const [analytics, setAnalytics] = useState<ConferenceAnalytics | null>(null);
  const [recentActivity, setRecentActivity] = useState<AuditLogItem[]>([]);
  const [settings, setSettings] = useState<ConferenceSettings | null>(null);
  const [subtitleDraft, setSubtitleDraft] = useState('');
  const [announcementDraft, setAnnouncementDraft] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [uploadingPoster, setUploadingPoster] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [analyticsRes, configRes] = await Promise.all([api.getAnalytics(), api.getPublicConfig()]);
      setAnalytics(analyticsRes.analytics);
      setRecentActivity(analyticsRes.recentActivity);
      setSettings(configRes.settings);
      setSubtitleDraft(configRes.settings.eventSubtitle);
      setAnnouncementDraft(configRes.settings.announcementText);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard data.');
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleToggleSetting = async (key: 'registrationOpen' | 'walkInRehearsalMode', value: boolean) => {
    setError(null);
    setFeedback(null);
    setSavingSettings(true);
    try {
      const res = await api.updateSettings({ [key]: value });
      setSettings(res.settings);
      setFeedback('Conference operational setting updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update setting.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    setSavingSettings(true);
    try {
      const res = await api.updateSettings({
        eventSubtitle: subtitleDraft,
        announcementText: announcementDraft,
      });
      setSettings(res.settings);
      setFeedback('Public event notice updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save public notice.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handlePosterUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setFeedback(null);
    setUploadingPoster(true);
    try {
      const uploaded = await api.uploadImage(file);
      const updated = await api.updateSettings({ posterUrl: uploaded.url });
      setSettings(updated.settings);
      setFeedback(
        uploaded.provider === 'cloudinary'
          ? 'Conference poster uploaded to Cloudinary and published.'
          : 'Conference poster uploaded and published to the event page.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload poster image.');
    } finally {
      setUploadingPoster(false);
      e.target.value = '';
    }
  };

  const handleRemovePoster = async () => {
    setError(null);
    setFeedback(null);
    setSavingSettings(true);
    try {
      const updated = await api.updateSettings({ posterUrl: null });
      setSettings(updated.settings);
      setFeedback('Conference poster removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to remove poster.');
    } finally {
      setSavingSettings(false);
    }
  };

  const summary = analytics?.summary;
  const rateDisplay =
    summary && summary.attendanceRate !== null ? `${summary.attendanceRate}%` : 'N/A';

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Operations Dashboard"
      subtitle={`${EVENT_INFO.organizer} · ${EVENT_INFO.eventDateDisplay} (${EVENT_INFO.venue})`}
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

        {/* Top KPI Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Total Registrations</span>
              <Users className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">
              {summary?.totalRegistrations ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              Online: {summary?.onlineRegistrations ?? 0} · Walk-in: {summary?.walkInRegistrations ?? 0}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Checked-in Present</span>
              <UserCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-extrabold text-emerald-700 mt-2 tabular-nums">
              {summary?.totalPresent ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              QR: {summary?.qrCheckIns ?? 0} · Manual: {summary?.manualCheckIns ?? 0}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Not Checked In</span>
              <ClipboardList className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-2 tabular-nums">
              {summary?.notCheckedIn ?? 0}
            </div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              QR-eligible students: {summary?.qrEligibleRegistrations ?? 0}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider">
              <span>Attendance Rate</span>
              <BarChart3 className="w-4 h-4 text-sky-600" />
            </div>
            <div className="text-3xl font-extrabold text-sky-700 mt-2 tabular-nums">{rateDisplay}</div>
            <div className="text-xs text-slate-500 mt-1 tabular-nums">
              8–10 with phone: {summary?.class8to10WithPhones ?? 0} / without:{' '}
              {summary?.class8to10WithoutPhones ?? 0}
            </div>
          </div>
        </div>

        {/* Desk Quick Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate('/admin/attendance')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 transition-colors flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">QR & Desk Check-in</div>
              <div className="text-xs text-slate-500">Scan passes or search students</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/walk-in')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 transition-colors flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Walk-in Desk</div>
              <div className="text-xs text-slate-500">Event-day on-spot registration</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/registrations')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 transition-colors flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Manage Roster & CSV</div>
              <div className="text-xs text-slate-500">Edit records, export, units</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/analytics')}
            className="text-left bg-white border border-slate-200 hover:border-emerald-400 rounded-xl p-4 transition-colors flex items-center gap-3"
          >
            <div className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">Live Analytics</div>
              <div className="text-xs text-slate-500">Unit, class & phone splits</div>
            </div>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Operational Controls & Poster Upload */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
            <div className="pb-4 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Conference Controls & Event Poster</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure public registration intake, event-day rehearsal mode, and conference banner.
              </p>
            </div>

            {settings && (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-100">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Public Online Registration</div>
                    <div className="text-xs text-slate-500">
                      Allow students to submit registrations on the public portal.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void handleToggleSetting('registrationOpen', !settings.registrationOpen)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                      settings.registrationOpen
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                    }`}
                  >
                    {settings.registrationOpen ? 'Open' : 'Closed'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-2 border-b border-slate-100">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">Walk-in Desk Rehearsal Mode</div>
                    <div className="text-xs text-slate-500">
                      Walk-in registration unlocks automatically on 20 Dec 2026 IST. Enable this toggle to test walk-ins prior to event day.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={savingSettings}
                    onClick={() => void handleToggleSetting('walkInRehearsalMode', !settings.walkInRehearsalMode)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                      settings.walkInRehearsalMode
                        ? 'bg-sky-600 text-white hover:bg-sky-700'
                        : 'bg-slate-200 text-slate-800 hover:bg-slate-300'
                    }`}
                  >
                    {settings.walkInRehearsalMode ? 'Enabled' : 'Event Date Only'}
                  </button>
                </div>

                {/* Poster Upload */}
                <div className="pt-2 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-900">Event Poster Image</span>
                    {settings.posterUrl && (
                      <button
                        type="button"
                        onClick={() => void handleRemovePoster()}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove Poster</span>
                      </button>
                    )}
                  </div>

                  {settings.posterUrl ? (
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 max-w-sm">
                      <img
                        src={settings.posterUrl}
                        alt="Uploaded Conference Poster"
                        className="w-full max-h-48 object-cover"
                      />
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <ImageIcon className="w-4 h-4 text-slate-400" />
                      <span>No poster image uploaded yet.</span>
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                    <Upload className="w-4 h-4 text-emerald-600" />
                    <span>{uploadingPoster ? 'Uploading Image...' : 'Upload Poster (PNG / JPG / WEBP)'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingPoster}
                      onChange={handlePosterUpload}
                      className="sr-only"
                    />
                  </label>
                </div>

                <form onSubmit={handleSaveCopy} className="pt-4 border-t border-slate-100 space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hero Subtitle</label>
                    <input
                      type="text"
                      value={subtitleDraft}
                      onChange={(e) => setSubtitleDraft(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Public Announcement</label>
                    <input
                      type="text"
                      value={announcementDraft}
                      onChange={(e) => setAnnouncementDraft(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    Save Public Notice
                  </button>
                </form>
              </div>
            )}
          </div>

          {/* Recent Activity Log */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">Recent Desk Activity</h2>
              <p className="text-xs text-slate-500 mt-0.5">Verified server audit events in IST.</p>
            </div>

            {recentActivity.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-500">
                No check-ins or administrative updates recorded yet.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {recentActivity.map((item) => (
                  <li key={item.id} className="py-3 space-y-1">
                    <div className="text-slate-800 font-medium leading-snug">{item.details}</div>
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>By {item.actorUsername}</span>
                      <span>{formatISTDateTime(item.createdAt)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
