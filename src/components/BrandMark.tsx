/** The K-connect mark: a white "K" with a Rwanda-yellow dot, on a sky-blue tile. */
export default function BrandMark({ size = 44, className = "" }: { size?: number; className?: string }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-2xl bg-brand text-brand-ink ${className}`}
      style={{ width: size, height: size, borderRadius: size * 0.3 }}
    >
      <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 32 32" aria-hidden>
        <path d="M8 6v20M8 16l9-10M8 16l9 10" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <circle cx="24" cy="16" r="3.6" fill="var(--sun)" />
      </svg>
    </span>
  );
}
