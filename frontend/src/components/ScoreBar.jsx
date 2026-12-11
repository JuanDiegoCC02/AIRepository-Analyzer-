import { cleanScore, scoreTone } from "../lib/format.js";

export default function ScoreBar({ label, value }) {
  const score = cleanScore(value);
  const tone = scoreTone(score);

  return (
    <div className="scorebar">
      <div className="scorebar-head">
        <span>{label}</span>
        <strong>{score === null ? "—" : score}</strong>
      </div>
      <div
        className="scorebar-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={score ?? undefined}
      >
        <div className={`scorebar-fill tone-${tone}`} style={{ width: `${score ?? 0}%` }} />
      </div>
    </div>
  );
}
