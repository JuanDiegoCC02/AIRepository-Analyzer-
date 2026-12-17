import { signalLabel } from "../../lib/translate.js";
import { scoreTone } from "../../lib/format.js";

function SignalRow({ name, signal }) {
  const points = typeof signal?.points === "number" ? signal.points : null;
  const max = typeof signal?.max === "number" && signal.max > 0 ? signal.max : null;
  const percent = points !== null && max !== null ? (points / max) * 100 : null;
  const evidence = Array.isArray(signal?.evidence) ? signal.evidence.filter((item) => typeof item === "string").slice(0, 3) : [];

  return (
    <li className="signal">
      <div className="signal-head">
        <span>{signalLabel(name)}</span>
        <strong>{points === null ? "Sin datos" : `${points} / ${max ?? "?"}`}</strong>
      </div>
      <div className="meter">
        <div className={`meter-fill tone-${scoreTone(percent)}`} style={{ width: `${percent ?? 0}%` }} />
      </div>
      {evidence.length > 0 && <p className="signal-evidence">{evidence.join(" · ")}</p>}
    </li>
  );
}

export default function SignalsPanel({ title, description, signals }) {
  const entries = signals && typeof signals === "object" ? Object.entries(signals) : [];

  if (!entries.length) return null;

  return (
    <div className="signal-group">
      <h3>{title}</h3>
      <p className="muted">{description}</p>
      <ul className="signal-list">
        {entries.map(([name, signal]) => (
          <SignalRow key={name} name={name} signal={signal} />
        ))}
      </ul>
    </div>
  );
}
