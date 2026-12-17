import { gridPoints, polarPoint, radarPoints } from "../../lib/charts.js";

const SIZE = 300;
const CENTER = SIZE / 2;
const RADIUS = 96;
const LEVELS = [20, 40, 60, 80, 100];

/*
   Radar chart. `series` = [{ name, values: [n, ...] }] (up to 4), one value
   per label. A text table is rendered too, hidden visually, for screen readers.
 */
export default function RadarChart({ labels, series, title = "Perfil por dimensión" }) {
  const total = labels.length;

  return (
    <figure className="radar">
      <svg viewBox={`-50 -10 ${SIZE + 100} ${SIZE + 20}`} role="img" aria-label={title}>
        {LEVELS.map((level) => (
          <polygon key={level} points={gridPoints(level, total, CENTER, RADIUS)} className="radar-grid" />
        ))}
        {labels.map((label, index) => {
          const edge = polarPoint(CENTER, RADIUS, index, total);
          const text = polarPoint(CENTER, RADIUS + 24, index, total);
          const anchor = text.x < CENTER - 4 ? "end" : text.x > CENTER + 4 ? "start" : "middle";

          return (
            <g key={label}>
              <line x1={CENTER} y1={CENTER} x2={edge.x} y2={edge.y} className="radar-axis" />
              <text x={text.x} y={text.y} textAnchor={anchor} dominantBaseline="middle" className="radar-label">
                {label}
              </text>
            </g>
          );
        })}
        {series.map((item, index) => (
          <polygon key={item.name} points={radarPoints(item.values, CENTER, RADIUS)} className={`radar-shape radar-s${index}`} />
        ))}
      </svg>
      {series.length > 1 && (
        <figcaption className="legend">
          {series.map((item, index) => (
            <span key={item.name} className="legend-item">
              <i className={`swatch radar-s${index}`} />
              {item.name}
            </span>
          ))}
        </figcaption>
      )}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th>Dimensión</th>
            {series.map((item) => (
              <th key={item.name}>{item.name}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, index) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              {series.map((item) => (
                <td key={item.name}>{item.values[index] ?? "sin dato"}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
