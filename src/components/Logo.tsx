/** Логотип PrimeMove: хід коня (2 + 1) зі стрілкою, у кольорах інтерфейсу. Та сама графіка, що й у public/favicon.svg. */
export function Logo({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="8" fill="#059669" />
      <path
        d="M10.5 23.5V10h9"
        fill="none"
        stroke="#fff"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M17 6.5 21 10l-4 3.5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="10.5" cy="23.5" r="2.6" fill="#a7f3d0" />
    </svg>
  );
}
