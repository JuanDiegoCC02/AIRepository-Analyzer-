import { useEffect, useState } from "react";

const INCLUDES = [
  "Datos del repositorio, lenguajes y README",
  "Commits recientes, releases y colaboradores",
  "Estructura de archivos (pruebas, CI, linter)",
  "Actividad de issues y pull requests",
  "Puntajes por dimensión y resumen",
];

/** Honest waiting screen: elapsed time and what the analysis covers (no fake percentages). */
export default function AnalysisProgress({ title = "Analizando repositorio…", note = "Puede tardar hasta un minuto." }) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="card progress" role="status" aria-live="polite">
      <div className="progress-head">
        <span className="spinner" aria-hidden="true" />
        <div>
          <strong>{title}</strong>
          <p className="muted">{note} Tiempo transcurrido: {seconds} s.</p>
        </div>
      </div>
      <ul className="progress-list">
        {INCLUDES.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
