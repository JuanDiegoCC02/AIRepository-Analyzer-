import { languageSegments } from "../../lib/charts.js";

export default function LanguageBar({ languages }) {
  const segments = languageSegments(languages);

  if (!segments.length) return <p className="muted">GitHub no informó lenguajes para este repositorio.</p>;

  return (
    <div>
      <div className="langbar" role="img" aria-label={segments.map((s) => `${s.name} ${s.percent}%`).join(", ")}>
        {segments.map((segment, index) => (
          <span key={segment.name} className={`lang-${index}`} style={{ width: `${segment.percent}%` }} />
        ))}
      </div>
      <ul className="legend legend-list">
        {segments.map((segment, index) => (
          <li key={segment.name} className="legend-item">
            <i className={`swatch lang-${index}`} />
            {segment.name} <span className="muted">{segment.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
