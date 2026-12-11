import { ArrowRight, Calendar, CheckCircle2, Clock, MapPin, Phone, QrCode, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { PublicFooter } from '../components/PublicFooter';
import { PublicHeader } from '../components/PublicHeader';
import { api, type PublicConfigResponse } from '../lib/api';
import { navigate } from '../lib/router';
import { CATEGORIES, EVENT_INFO } from '../shared/constants';

export function LandingPage() {
  const [config, setConfig] = useState<PublicConfigResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getPublicConfig()
      .then((res) => {
        if (active) setConfig(res);
      })
      .catch((err) => {
        if (active) setLoadError(err instanceof Error ? err.message : 'Unable to load conference details.');
      });
    return () => {
      active = false;
    };
  }, []);

  const units = config?.units.filter((u) => u.isActive) ?? [];
  const settings = config?.settings;
  const registrationOpen = settings ? settings.registrationOpen : true;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <PublicHeader />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 lg:py-20">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
              {/* Left Hero Copy */}
              <div className="lg:col-span-7 space-y-6">
                <div className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-widest text-emerald-700">
                  <span className="w-6 h-0.5 bg-emerald-600 inline-block" />
                  <span>{EVENT_INFO.organizer} · Sector Conference 2026</span>
                </div>

                <div className="space-y-3">
                  <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
                    <span className="block text-emerald-700">{EVENT_INFO.officialTitleMl}</span>
                    <span className="block mt-1">{EVENT_INFO.officialTitleEn}</span>
                  </h1>
                  <p className="text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                    {settings?.eventSubtitle || EVENT_INFO.defaultDescription}
                  </p>
                </div>

                {settings?.announcementText && (
                  <p className="text-sm text-sky-900 bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 max-w-2xl">
                    {settings.announcementText}
                  </p>
                )}

                {!registrationOpen && (
                  <div className="text-sm text-amber-900 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 max-w-2xl font-medium">
                    Online pre-registration is currently closed. Please reach our organizing helpline at{' '}
                    <a href={`tel:${EVENT_INFO.contactPhone}`} className="underline font-bold tabular-nums">
                      {EVENT_INFO.contactPhone}
                    </a>{' '}
                    for guidance.
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                  <a
                    href="/register"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/register');
                    }}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-base transition-colors shadow-xs"
                  >
                    <span>{registrationOpen ? 'Register for Conference' : 'Check Registration Status'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="#categories"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-base transition-colors"
                  >
                    <span>Explore Categories</span>
                  </a>
                </div>
              </div>

              {/* Right Hero Panel: Single elevated card with hairline dividers (no card-within-card nesting) */}
              <div className="lg:col-span-5">
                <div className="bg-slate-50/70 border border-slate-200 rounded-2xl p-6 sm:p-7">
                  {settings?.posterUrl && (
                    <div className="mb-5 overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <img
                        src={settings.posterUrl}
                        alt="SSF Mannancherry Student Conference Poster"
                        className="w-full max-h-56 object-cover"
                      />
                    </div>
                  )}

                  <div className="pb-4 border-b border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Official Event Brief
                      </div>
                      <div className="text-lg font-bold text-slate-900 mt-0.5">
                        {EVENT_INFO.organizer}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-emerald-800 tabular-nums">
                      20 Units
                    </span>
                  </div>

                  <dl className="divide-y divide-slate-200/80 text-sm">
                    <div className="py-3.5 flex items-start gap-3">
                      <Calendar className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Date</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{EVENT_INFO.eventDateDisplay}</dd>
                      </div>
                    </div>

                    <div className="py-3.5 flex items-start gap-3">
                      <Clock className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reporting Time</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{EVENT_INFO.startTimeDisplay}</dd>
                      </div>
                    </div>

                    <div className="py-3.5 flex items-start gap-3">
                      <MapPin className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Venue</dt>
                        <dd className="font-semibold text-slate-900 mt-0.5">{EVENT_INFO.venue}</dd>
                      </div>
                    </div>

                    <div className="pt-3.5 flex items-start gap-3">
                      <Phone className="w-4 h-4 text-sky-600 mt-0.5 shrink-0" />
                      <div>
                        <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Conference Helpline
                        </dt>
                        <dd className="mt-0.5">
                          <a
                            href={`tel:${EVENT_INFO.contactPhone}`}
                            className="font-bold text-emerald-700 hover:text-emerald-800 tabular-nums"
                          >
                            {EVENT_INFO.contactPhone}
                          </a>
                        </dd>
                      </div>
                    </div>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </section>

        {loadError && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-xl px-4 py-3 text-sm">
              {loadError}
            </div>
          </div>
        )}

        {/* Categories Section */}
        <section id="categories" className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Five Student Categories
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2">
              Plus One, Plus Two, and Degree participants receive an instant digital QR entry pass. School students from Classes 1 to 10 check in directly at the registration desk.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {CATEGORIES.map((cat) => (
              <div
                key={cat.id}
                className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between hover:border-emerald-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">{cat.id}</span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                        cat.qrEligible ? 'text-sky-700' : 'text-emerald-700'
                      }`}
                    >
                      {cat.qrEligible ? (
                        <>
                          <QrCode className="w-3.5 h-3.5" />
                          <span>QR Entry Pass</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Desk Check-in</span>
                        </>
                      )}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-slate-900">{cat.name}</h3>
                  <p className="text-sm text-slate-600 leading-relaxed">{cat.description}</p>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100">
                  <a
                    href={`/register?category=${cat.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/register?category=${cat.id}`);
                    }}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"
                  >
                    <span>Register in {cat.shortName}</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Participating Units */}
        <section className="bg-white border-y border-slate-200 py-12 sm:py-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-700 mb-1.5">
                  <Users className="w-4 h-4" />
                  <span>Sector Units</span>
                </div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
                  Participating SSF Mannancherry Units
                </h2>
              </div>
              <span className="text-sm font-medium text-slate-600 tabular-nums">
                {units.length || 20} active units (A–Z)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3">
              {units.map((unit) => (
                <div
                  key={unit.id}
                  className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-sm font-medium text-slate-800"
                >
                  {unit.name}
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
