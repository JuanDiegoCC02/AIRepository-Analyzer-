export default function EmptyState({ title, children, action }) {
  return (
    <div className="empty">
      <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden="true">
        <rect x="6" y="10" width="44" height="36" rx="8" fill="none" stroke="currentColor" strokeWidth="2" opacity=".35" />
        <path d="M16 24h24M16 32h14" stroke="currentColor" strokeWidth="2" strokeLinecap="round" opacity=".35" />
      </svg>
      <h3>{title}</h3>
      {children && <p className="muted">{children}</p>}
      {action}
    </div>
  );
}
