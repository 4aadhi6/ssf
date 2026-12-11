import { Menu, Phone, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import { EVENT_INFO } from '../shared/constants';
import { navigate, useLocationPath } from '../lib/router';
import { BrandMark } from './BrandMark';

export function PublicHeader() {
  const { pathname } = useLocationPath();
  const [menuOpen, setMenuOpen] = useState(false);

  const navLinkClass = (active: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 px-3 py-2 rounded-lg transition-colors ${
      active
        ? 'text-emerald-700 bg-emerald-50 font-semibold'
        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Left: Brand */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            navigate('/');
            setMenuOpen(false);
          }}
          className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-xl"
        >
          <BrandMark subtitle={EVENT_INFO.officialTitleMl} />
        </a>

        {/* Center: Desktop nav links */}
        <nav className="hidden md:flex items-center gap-1" aria-label="Main navigation">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
            }}
            className={navLinkClass(pathname === '/')}
          >
            Overview
          </a>
          <a
            href="/#categories"
            onClick={(e) => {
              e.preventDefault();
              if (pathname !== '/') {
                navigate('/');
                setTimeout(() => {
                  document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              } else {
                document.getElementById('categories')?.scrollIntoView({ behavior: 'smooth' });
              }
            }}
            className={navLinkClass(false)}
          >
            Categories
          </a>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
            }}
            className={navLinkClass(pathname.startsWith('/register'))}
          >
            Register
          </a>
        </nav>

        {/* Right: Single-line action controls */}
        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          <a
            href={`tel:${EVENT_INFO.contactPhone}`}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 px-3 py-2 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 tabular-nums"
          >
            <Phone className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{EVENT_INFO.contactPhone}</span>
          </a>
          <a
            href="/admin/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin/login');
            }}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-slate-900 border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 rounded-xl whitespace-nowrap shrink-0 transition-colors"
          >
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <span>Admin Desk</span>
          </a>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
            }}
            className="inline-flex items-center justify-center text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-xl whitespace-nowrap shrink-0 transition-colors shadow-xs"
          >
            Register Now
          </a>
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100"
        >
          {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate('/');
              setMenuOpen(false);
            }}
            className="block w-full text-left px-3.5 py-3 rounded-xl text-sm font-medium text-slate-800 hover:bg-slate-100"
          >
            Event Overview
          </a>
          <a
            href="/register"
            onClick={(e) => {
              e.preventDefault();
              navigate('/register');
              setMenuOpen(false);
            }}
            className="block w-full text-center px-4 py-3 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
          >
            Register Student
          </a>
          <a
            href="/admin/login"
            onClick={(e) => {
              e.preventDefault();
              navigate('/admin/login');
              setMenuOpen(false);
            }}
            className="block w-full text-center px-4 py-3 rounded-xl text-sm font-semibold border border-slate-200 text-slate-800 hover:bg-slate-50"
          >
            Admin & Check-in Desk
          </a>
          <a
            href={`tel:${EVENT_INFO.contactPhone}`}
            className="flex items-center justify-center gap-2 w-full px-4 py-3 rounded-xl text-sm font-medium text-emerald-700 bg-emerald-50 tabular-nums"
          >
            <Phone className="w-4 h-4" />
            <span>Helpdesk: {EVENT_INFO.contactPhone}</span>
          </a>
        </div>
      )}
    </header>
  );
}
