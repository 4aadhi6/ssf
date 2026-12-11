interface BrandMarkProps {
  compact?: boolean;
  subtitle?: string;
}

export function BrandMark({ compact = false, subtitle = 'Mannancherry Sector' }: BrandMarkProps) {
  return (
    <div className="flex items-center gap-3 min-w-0">
      <div className="shrink-0 w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center p-1 shadow-xs">
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full"
          role="img"
          aria-label="SSF Mannancherry Logo"
        >
          {/* Leaf green right ascending wing matching official SSF mark */}
          <path
            d="M33 8 C47 16, 54 31, 46 47 C41 55, 34 57, 29 53 C26 50, 27 45, 31 41 C37 35, 38 25, 31 18 C27 14, 27 10, 33 8 Z"
            fill="#16A34A"
          />
          {/* Top cerulean blue ascending stroke */}
          <path
            d="M21 19 C26 22, 31 28, 30 33 C29 36, 26 36, 23 33 C19 29, 17 24, 21 19 Z"
            fill="#0284C7"
          />
          {/* Middle light blue stroke */}
          <path
            d="M16 30 C21 33, 25 38, 24 42 C23 45, 20 44, 18 42 C14 38, 13 33, 16 30 Z"
            fill="#38BDF8"
          />
          {/* Lower sky accent stroke */}
          <path
            d="M14 42 C17 44, 20 47, 19 50 C18 51, 16 51, 15 49 C13 47, 12 44, 14 42 Z"
            fill="#7DD3FC"
          />
        </svg>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="flex items-center gap-1.5">
          <span className="font-display font-extrabold tracking-tight text-slate-900 text-base whitespace-nowrap">
            SSF
          </span>
          <span className="font-display font-bold text-emerald-700 text-base whitespace-nowrap">
            Mannancherry
          </span>
        </div>
        {!compact && (
          <div className="text-[11px] font-medium text-slate-500 truncate">{subtitle}</div>
        )}
      </div>
    </div>
  );
}
