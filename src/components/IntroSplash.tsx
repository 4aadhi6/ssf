import { useEffect, useState } from 'react';

const INTRO_STORAGE_KEY = 'ssf_mannancherry_intro_seen_v1';

type SplashPhase = 'visible' | 'exiting' | 'gone';

export function IntroSplash() {
  const [phase, setPhase] = useState<SplashPhase>(() => {
    try {
      return sessionStorage.getItem(INTRO_STORAGE_KEY) === '1' ? 'gone' : 'visible';
    } catch {
      return 'visible';
    }
  });

  useEffect(() => {
    if (phase === 'gone') return;

    try {
      sessionStorage.setItem(INTRO_STORAGE_KEY, '1');
    } catch {
      // Ignore storage restriction errors
    }

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const fadeDelay = prefersReduced ? 200 : 3600;
    const unmountDelay = prefersReduced ? 300 : 4250;

    const fadeTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, fadeDelay);

    const doneTimer = window.setTimeout(() => {
      setPhase('gone');
    }, unmountDelay);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
    // Run once on initial mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') {
    return null;
  }

  return (
    <div
      className={`fixed inset-0 z-[100] bg-white flex flex-col items-center justify-center px-6 select-none transition-opacity duration-[650ms] ease-[cubic-bezier(0.22,1,0.36,1)] ${
        phase === 'exiting' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="Loading SSF Mannancherry Student Conference"
    >
      {/* Subtle ambient radial glow matching SSF emerald & cerulean palette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(22,163,74,0.08)_0%,rgba(2,132,199,0.04)_38%,transparent_70%)]"
      />

      <div className="relative flex flex-col items-center text-center max-w-md w-full">
        {/* Logo Loading Animation */}
        <div className="animate-ssf-logo-enter relative flex items-center justify-center w-24 h-24 rounded-3xl bg-white border border-slate-200/90 shadow-lg shadow-emerald-950/5 p-3.5">
          {/* Soft breathing ring */}
          <span
            aria-hidden="true"
            className="animate-ssf-ring-pulse absolute inset-0 rounded-3xl border-2 border-emerald-500/40"
          />

          <svg
            viewBox="0 0 64 64"
            className="w-full h-full relative z-10"
            role="img"
            aria-label="SSF Mannancherry Logo"
          >
            <path
              className="animate-ssf-stroke-up"
              d="M33 8 C47 16, 54 31, 46 47 C41 55, 34 57, 29 53 C26 50, 27 45, 31 41 C37 35, 38 25, 31 18 C27 14, 27 10, 33 8 Z"
              fill="#16A34A"
            />
            <path
              className="animate-ssf-stroke-left-1"
              d="M21 19 C26 22, 31 28, 30 33 C29 36, 26 36, 23 33 C19 29, 17 24, 21 19 Z"
              fill="#0284C7"
            />
            <path
              className="animate-ssf-stroke-left-2"
              d="M16 30 C21 33, 25 38, 24 42 C23 45, 20 44, 18 42 C14 38, 13 33, 16 30 Z"
              fill="#38BDF8"
            />
            <path
              className="animate-ssf-stroke-left-3"
              d="M14 42 C17 44, 20 47, 19 50 C18 51, 16 51, 15 49 C13 47, 12 44, 14 42 Z"
              fill="#7DD3FC"
            />
          </svg>
        </div>

        {/* Minimal loader progress bar right under logo */}
        <div className="mt-5 w-32 h-1 rounded-full bg-slate-100 overflow-hidden">
          <div className="animate-ssf-loader-bar h-full w-full rounded-full bg-gradient-to-r from-emerald-600 via-sky-500 to-emerald-500" />
        </div>

        {/* Cinematic Slide Animation right below the logo */}
        <div className="mt-6 overflow-hidden">
          <div className="animate-ssf-cinematic-slide-up flex flex-col items-center">
            <span className="text-[10px] font-semibold uppercase tracking-[0.28em] text-slate-400">
              powered by
            </span>
            <div className="animate-ssf-title-sweep mt-1 font-display text-sm sm:text-base font-extrabold text-slate-800 uppercase">
              TECHTRIO DIGITAL SOLUTIONS
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
