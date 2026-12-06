/** The name with a car's fuel gauge, upright (full at the top, empty at the bottom): the icon in public/icon.svg, pared down for small sizes. */
export function Wordmark() {
  return (
    <span className="wordmark" aria-label="Jauge">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" strokeLinecap="round" aria-hidden>
        <path d="M11.41 20.29A10 10 0 0 1 11.41 3.71" stroke="currentColor" strokeWidth="2.4" />
        <path d="M17 12L11.94 7.76" stroke="var(--accent)" strokeWidth="2.4" />
        <circle cx="17" cy="12" r="1.8" fill="currentColor" />
      </svg>
      Jauge
    </span>
  )
}
