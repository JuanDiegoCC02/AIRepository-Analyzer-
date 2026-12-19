/** Brand mark: a repository graph (three connected nodes) inside a rounded square. */
export function LogoMark({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="AI Repository Analyzer" className="logo-mark">
      <defs>
        <linearGradient id="logo-gradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#6d5efc" />
          <stop offset="1" stopColor="#14b8a6" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-gradient)" />
      <path d="M11 9.5v13M11 15c0-3 2-4.5 5.5-4.5H21" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <circle cx="11" cy="9" r="2.6" fill="#fff" />
      <circle cx="11" cy="23" r="2.6" fill="#fff" />
      <circle cx="22" cy="10.5" r="2.6" fill="#fff" />
    </svg>
  );
}

export default function Logo() {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-text">
        AI Repository <strong>Analyzer</strong>
      </span>
    </span>
  );
}
