import { cleanScore, scoreTone } from "../../lib/format.js";
import { ringDash } from "../../lib/charts.js";

export default function ScoreRing({ value, size = 140, label = "Puntaje general" }) {
  const score = cleanScore(value);
  const radius = 54;

  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 140 140" role="img" aria-label={`${label}: ${score ?? "sin dato"} de 100`}>
        <circle cx="70" cy="70" r={radius} className="ring-track" />
        {score !== null && (
          <circle
            cx="70"
            cy="70"
            r={radius}
            className={`ring-value tone-stroke-${scoreTone(score)}`}
            strokeDasharray={ringDash(score, radius)}
            transform="rotate(-90 70 70)"
          />
        )}
      </svg>
      <div className="ring-center">
        <strong>{score ?? "—"}</strong>
        <span>de 100</span>
      </div>
    </div>
  );
}
