export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="16" cy="16" r="3.2" fill="#e08a4f" />
      <circle cx="24.2" cy="10.2" r="1.5" fill="currentColor" />
    </svg>
  )
}
