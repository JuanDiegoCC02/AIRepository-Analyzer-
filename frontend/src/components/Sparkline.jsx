import { cleanScore } from "../lib/format.js";

/** Minimal SVG line chart of scores (0-100), oldest first. */
export default function Sparkline({ values, label = "Evolución del puntaje" }) {
  const points = (Array.isArray(values) ? values : []).map(cleanScore).filter((v) => v !== null);

  if (points.length < 2) return <p className="muted">Se necesitan al menos 2 análisis comparables para ver la evolución.</p>;

  const width = 320;
  const height = 80;
  const pad = 6;
  const step = (width - pad * 2) / (points.length - 1);
  const coords = points.map((v, i) => [pad + i * step, pad + (1 - v / 100) * (height - pad * 2)]);
  const path = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}: ${points.join(", ")}`}>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" />
      {coords.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3" fill="currentColor" />
      ))}
    </svg>
  );
}
