import { useEffect, useState } from "react";

const INCLUDES = [
  "Datos del repositorio, lenguajes y README",
  "Commits recientes, releases y colaboradores",
  "Estructura de archivos (pruebas, CI, linter)",
  "Actividad de issues y pull requests",
  "Puntajes por dimensión y resumen",
];

const STEPS = [
  { key: "starting", label: "Enviado" },
  { key: "queued", label: "En cola" },
  { key: "running", label: "Analizando" },
  { key: "done", label: "Listo" },
];


export default function AnalysisProgress({
  phase = "running",
  queuePosition = null,
  title = "Analizando repositorio…",
  note = "Puede tardar hasta un minuto.",
  onCancel,
}) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);

    return () => clearInterval(timer);
  }, []);

  const current = Math.max(0, STEPS.findIndex((step) => step.key === phase));
  const waiting = phase === "queued";
  const headline = waiting ? "Esperando turno…" : title;
  const ahead = Number.isInteger(queuePosition) ? queuePosition - 1 : null;
  const detail = waiting
    ? ahead === null
      ? "Consultando el estado…"
      : ahead > 0
        ? `Hay ${ahead} por delante.`
        : "Eres el siguiente."
    : note;

  return (
    <div className="card progress" role="status" aria-live="polite">
      <ol className="stepper" aria-label="Estado del análisis">
        {STEPS.map((step, index) => (
          <li
            key={step.key}
            className={index < current ? "step is-done" : index === current ? "step is-current" : "step"}
            aria-current={index === current ? "step" : undefined}
          >
            <span className="step-dot" aria-hidden="true">{index < current ? "✓" : index + 1}</span>
            <span className="step-label">{step.label}</span>
          </li>
        ))}
      </ol>

      <div className="progress-head">
        <span className="spinner" aria-hidden="true" />
        <div>
          <strong>{headline}</strong>
          <p className="muted">{detail} Tiempo transcurrido: {seconds} s.</p>
        </div>
        {onCancel && (
          <button type="button" className="btn btn-sm progress-cancel" onClick={onCancel}>Dejar de esperar</button>
        )}
      </div>

      <p className="muted progress-hint">Puedes cambiar de pestaña: el análisis sigue en el servidor.</p>

      <ul className="progress-list">
        {INCLUDES.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
