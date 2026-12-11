import { ArrowUpDown, RefreshCw, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdminLayout } from '../components/AdminLayout';
import { api, type AdminAccount } from '../lib/api';
import type { ConferenceAnalytics } from '../shared/analytics';
import { CATEGORIES, type UnitDef } from '../shared/constants';
import { formatISTDateTime, type RegistrationSource } from '../shared/validation';

interface AdminAnalyticsPageProps {
  account: AdminAccount;
  onLogout: () => void;
  onAccountUpdated: (acc: AdminAccount) => void;
}

type UnitSortField = 'label' | 'registrations' | 'present' | 'notCheckedIn' | 'attendanceRate';

export function AdminAnalyticsPage({
  account,
  onLogout,
  onAccountUpdated,
}: AdminAnalyticsPageProps) {
  const [analytics, setAnalytics] = useState<ConferenceAnalytics | null>(null);
  const [units, setUnits] = useState<UnitDef[]>([]);

  const [categoryId, setCategoryId] = useState('all');
  const [unitId, setUnitId] = useState('all');
  const [source, setSource] = useState<RegistrationSource | 'all'>('all');

  const [sortField, setSortField] = useState<UnitSortField>('label');
  const [sortAsc, setSortAsc] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    setError(null);
    try {
      const [res, configRes] = await Promise.all([
        api.getAnalytics({ categoryId, unitId, source }),
        api.getPublicConfig(),
      ]);
      setAnalytics(res.analytics);
      setUnits(configRes.units);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compute analytics.');
    }
  };

  useEffect(() => {
    void loadAnalytics();
  }, [categoryId, unitId, source]);

  const sortedUnits = useMemo(() => {
    if (!analytics) return [];
    const list = [...analytics.byUnit];
    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'label') {
        cmp = a.label.localeCompare(b.label);
      } else if (sortField === 'attendanceRate') {
        cmp = (a.attendanceRate ?? -1) - (b.attendanceRate ?? -1);
      } else {
        cmp = a[sortField] - b[sortField];
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [analytics, sortField, sortAsc]);

  const toggleSort = (field: UnitSortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'label');
    }
  };

  const s = analytics?.summary;
  const formatRate = (rate: number | null | undefined) =>
    rate === null || rate === undefined ? 'N/A' : `${rate}%`;

  const metricCards = [
    { label: 'Total Registrations', value: s?.totalRegistrations ?? 0 },
    { label: 'Online Registrations', value: s?.onlineRegistrations ?? 0 },
    { label: 'Walk-in Registrations', value: s?.walkInRegistrations ?? 0 },
    { label: 'Walk-in Attendance', value: s?.walkInAttendance ?? 0 },
    { label: 'Total Present', value: s?.totalPresent ?? 0, highlight: 'text-emerald-700' },
    { label: 'Not Checked In', value: s?.notCheckedIn ?? 0 },
    { label: 'Overall Attendance Rate', value: formatRate(s?.attendanceRate), highlight: 'text-sky-700' },
    { label: 'QR-Eligible Registrations', value: s?.qrEligibleRegistrations ?? 0 },
    { label: 'QR Check-ins', value: s?.qrCheckIns ?? 0 },
    { label: 'Manual Check-ins', value: s?.manualCheckIns ?? 0 },
    { label: 'Classes 8–10 With Phones', value: s?.class8to10WithPhones ?? 0, highlight: 'text-emerald-700' },
    { label: 'Classes 8–10 Without Phones', value: s?.class8to10WithoutPhones ?? 0 },
  ];

  return (
    <AdminLayout
      account={account}
      onLogout={onLogout}
      onAccountUpdated={onAccountUpdated}
      title="Conference Live Analytics"
      subtitle="Real-time registration and attendance metrics across all 5 categories, 12 classes, and 20 units."
    >
      <div className="space-y-6">
        {error && (
          <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm">
            {error}
          </div>
        )}

        {/* Filter Controls */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter analytics by category"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter analytics by unit"
            value={unitId}
            onChange={(e) => setUnitId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="all">All 20 SSF Units</option>
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter analytics by source"
            value={source}
            onChange={(e) => setSource(e.target.value as RegistrationSource | 'all')}
            className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          >
            <option value="all">Online + Walk-in</option>
            <option value="online">Online Only</option>
            <option value="walk_in">Walk-in Only</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setCategoryId('all');
              setUnitId('all');
              setSource('all');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Filters</span>
          </button>

          <button
            type="button"
            onClick={() => void loadAnalytics()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-xs font-semibold text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>

          {analytics?.generatedAt && (
            <span className="ml-auto text-xs text-slate-500 tabular-nums">
              Last updated: {formatISTDateTime(analytics.generatedAt)}
            </span>
          )}
        </div>

        {/* All 12 PRD KPI Metrics */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {metricCards.map((m) => (
            <div key={m.label} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
              <div className="text-xs font-semibold text-slate-500">{m.label}</div>
              <div className={`text-2xl sm:text-3xl font-extrabold mt-1.5 tabular-nums ${m.highlight ?? 'text-slate-900'}`}>
                {m.value}
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Category Breakdown */}
          <div className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Category Breakdown</h2>
            <div className="space-y-4">
              {analytics?.byCategory.map((row) => {
                const pct = row.attendanceRate ?? 0;
                return (
                  <div key={row.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold text-slate-800">{row.label}</span>
                      <span className="text-xs text-slate-600 tabular-nums">
                        Present: <strong>{row.present}</strong> / {row.registrations} ({formatRate(row.attendanceRate)})
                      </span>
                    </div>
                    <div className="h-2.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-emerald-600 rounded-full transition-all"
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Degree Courses & Classes 8-10 Phone Split */}
          <div className="lg:col-span-6 space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h2 className="text-base font-bold text-slate-900">Classes 8–10 Phone Availability Split</h2>
              <div className="grid grid-cols-3 divide-x divide-slate-200 text-center pt-1">
                <div className="px-2 py-2">
                  <div className="text-xs font-medium text-slate-500">Present (8–10)</div>
                  <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
                    {s?.class8to10Present ?? 0}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-xs font-medium text-emerald-700">With Phone</div>
                  <div className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
                    {s?.class8to10WithPhones ?? 0}
                  </div>
                </div>
                <div className="px-2 py-2">
                  <div className="text-xs font-medium text-sky-700">Without Phone</div>
                  <div className="text-2xl font-extrabold text-sky-700 tabular-nums mt-1">
                    {s?.class8to10WithoutPhones ?? 0}
                  </div>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
              <h2 className="text-base font-bold text-slate-900">Degree Courses Breakdown</h2>
              {analytics && analytics.degreeCourses.length > 0 ? (
                <ul className="divide-y divide-slate-100 text-sm">
                  {analytics.degreeCourses.map((dc) => (
                    <li key={dc.course} className="py-2 flex items-center justify-between">
                      <span className="font-medium text-slate-800">{dc.course}</span>
                      <span className="text-xs text-slate-600 tabular-nums">
                        Present: <strong>{dc.present}</strong> / {dc.registrations}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-500">No Degree course registrations recorded under current filters.</p>
              )}
            </div>
          </div>
        </div>

        {/* Classes 1-12 Breakdown */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h2 className="text-base font-bold text-slate-900">Individual Classes Breakdown (Classes 1–12)</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {analytics?.byClass.map((cls) => (
              <div key={cls.id} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1">
                <div className="text-xs font-bold text-slate-700">{cls.label}</div>
                <div className="text-lg font-extrabold text-slate-900 tabular-nums">
                  {cls.present} / {cls.registrations}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Rate: {formatRate(cls.attendanceRate)}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sortable 20-Unit Breakdown Table */}
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">20-Unit Registration & Attendance Table</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('label')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      <span>SSF Unit</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('registrations')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      <span>Registrations</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('present')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      <span>Present</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('notCheckedIn')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      <span>Not Checked In</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                  <th className="py-3 px-4">
                    <button type="button" onClick={() => toggleSort('attendanceRate')} className="inline-flex items-center gap-1 hover:text-slate-900">
                      <span>Rate</span>
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {sortedUnits.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{u.label}</td>
                    <td className="py-2.5 px-4 text-slate-700">{u.registrations}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">{u.present}</td>
                    <td className="py-2.5 px-4 text-slate-600">{u.notCheckedIn}</td>
                    <td className="py-2.5 px-4 font-semibold text-sky-700">{formatRate(u.attendanceRate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
