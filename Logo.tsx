export function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="RJ STUDIO logo">
      <defs>
        <linearGradient id="rjgold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#F7E08A" />
          <stop offset="55%" stopColor="#E8B93B" />
          <stop offset="100%" stopColor="#A87A14" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" stroke="url(#rjgold)" strokeWidth="3" fill="#0B0B0C" />
      <path
        d="M20 44V20h9c4.5 0 7.5 2.6 7.5 6.8 0 3.2-1.8 5.5-4.7 6.4L37 44h-5.6l-4.4-9.6H24.8V44H20Zm4.8-13.5h4c2.3 0 3.7-1.3 3.7-3.4s-1.4-3.3-3.7-3.3h-4v6.7Z"
        fill="url(#rjgold)"
      />
      <circle cx="44" cy="24" r="3.2" fill="url(#rjgold)" />
      <path d="M40 40c1.2 2.2 3.2 3.4 5.5 3.4s4.3-1.2 5.5-3.4" stroke="url(#rjgold)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ compact = false }: { compact?: boolean }) {
  return (
    <div className="leading-none">
      <span className="gold-text font-display text-xl font-bold tracking-wide">RJ STUDIO</span>
      {!compact && (
        <span className="mt-1 block text-[10px] font-medium uppercase tracking-[0.3em] text-zinc-500">
          Pro Video Suite
        </span>
      )}
    </div>
  );
}
