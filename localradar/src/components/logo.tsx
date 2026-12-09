export function Logo() {
  return (
    <div className="flex shrink-0 items-center gap-2" aria-label="LOCALRADAR">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="8" fill="var(--bg-2)" stroke="var(--border)" />
        <circle cx="16" cy="16" r="10" fill="none" stroke="var(--radar)" strokeOpacity=".35" />
        <circle cx="16" cy="16" r="5.5" fill="none" stroke="var(--radar)" strokeOpacity=".6" />
        <g style={{ transformOrigin: "16px 16px", animation: "radar-spin 4s linear infinite" }}>
          <path d="M16 16 L16 6 A10 10 0 0 1 24.6 11 Z" fill="var(--radar)" fillOpacity=".35" />
          <line x1="16" y1="16" x2="16" y2="6" stroke="var(--radar)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <circle cx="16" cy="16" r="1.8" fill="var(--radar)" />
      </svg>
      <span className="hidden text-[13px] font-semibold tracking-[0.18em] sm:inline">
        LOCAL<span className="text-radar">RADAR</span>
      </span>
    </div>
  );
}
