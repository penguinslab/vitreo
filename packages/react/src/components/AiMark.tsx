/** A small "AI" badge for AI-derived values (summaries, auto tags, extracted text). */
export function AiMark({ className = "", label = "AI" }: { className?: string; label?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded px-1 py-px text-micro font-bold tracking-wide text-aimark-on-tint bg-aimark/15 align-middle ${className}`}
    >
      <svg viewBox="0 0 24 24" width="8" height="8" fill="currentColor" aria-hidden>
        <path d="M12 2l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" />
      </svg>
      {label}
    </span>
  );
}
