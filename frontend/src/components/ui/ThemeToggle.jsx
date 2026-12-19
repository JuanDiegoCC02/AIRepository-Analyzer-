import { useTheme } from "../../hooks/useTheme.js";

export default function ThemeToggle() {
  const { toggle } = useTheme();

  return (
    <button type="button" className="icon-btn" onClick={toggle} aria-label="Cambiar entre tema claro y oscuro" title="Cambiar tema">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    </button>
  );
}
