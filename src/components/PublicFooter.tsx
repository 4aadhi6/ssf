import { Calendar, Clock, MapPin, Phone } from 'lucide-react';
import { EVENT_INFO } from '../shared/constants';
import { navigate } from '../lib/router';
import { BrandMark } from './BrandMark';

export function PublicFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="space-y-3">
            <BrandMark subtitle={`${EVENT_INFO.officialTitleMl} · ${EVENT_INFO.officialTitleEn}`} />
            <p className="text-sm text-slate-600 max-w-sm leading-relaxed">
              Official student registration, digital entry pass, and event-day attendance system for SSF Mannancherry Sector.
            </p>
          </div>

          <div className="space-y-2.5 text-sm text-slate-700">
            <div className="font-semibold text-slate-900">Conference Schedule & Venue</div>
            <div className="flex items-center gap-2 text-slate-600">
              <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{EVENT_INFO.eventDateDisplay}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <Clock className="w-4 h-4 text-sky-600 shrink-0" />
              <span>{EVENT_INFO.startTimeDisplay}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600">
              <MapPin className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{EVENT_INFO.venue}</span>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="font-semibold text-slate-900">Quick Links & Support</div>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              <a
                href="/register"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/register');
                }}
                className="text-emerald-700 hover:text-emerald-800 font-medium"
              >
                Student Registration
              </a>
              <a
                href="/admin/login"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/admin/login');
                }}
                className="text-slate-600 hover:text-slate-900 font-medium"
              >
                Admin & Desk Login
              </a>
            </div>
            <a
              href={`tel:${EVENT_INFO.contactPhone}`}
              className="inline-flex items-center gap-2 text-slate-700 hover:text-emerald-700 font-medium pt-1 tabular-nums"
            >
              <Phone className="w-4 h-4 text-emerald-600" />
              <span>Organizing Helpline: {EVENT_INFO.contactPhone}</span>
            </a>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>© 2026 {EVENT_INFO.organizer} · {EVENT_INFO.officialTitleMl}</span>
          <span>20 Units · {EVENT_INFO.venue}</span>
        </div>

        <div className="mt-3 pt-3 border-t border-slate-100/80 text-center text-[10px] text-slate-400">
          Developed and maintained by{' '}
          <a
            href="https://www.instagram.com/_4aadhi_6?jplx=MW10Y2t0OWNjajIzMw=="
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-slate-500 hover:text-emerald-700 underline decoration-slate-300 underline-offset-2 transition-colors"
          >
            ADITHYAN R (_4AADHI_6)
          </a>
        </div>
      </div>
    </footer>
  );
}
