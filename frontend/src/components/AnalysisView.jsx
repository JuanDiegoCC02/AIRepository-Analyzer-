import { DIMENSIONS, formatNumber, levelLabel, text, toList, trendLabel } from "../lib/format.js";
import { isSafeGithubUrl } from "../lib/validation.js";
import ScoreBar from "./ScoreBar.jsx";

function List({ title, items }) {
  if (!items.length) return null;

  return (
    <section className="card">
      <h3>{title}</h3>
      <ul>
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

// Shows the result of POST /analyze/. Every API text is rendered as plain text.
export default function AnalysisView({ result }) {
  if (!result || typeof result !== "object") return null;

  const repo = result.repository ?? {};
  const analysis = result.analysis ?? {};
  const health = result.health ?? {};
  const evaluation = result.evaluation ?? {};
  const quality = result.data_quality ?? {};
  const summary = text(analysis.ai_summary);
  const link = isSafeGithubUrl(repo.html_url) ? repo.html_url : null;
  const missing = Array.isArray(quality.missing) ? quality.missing.map(String) : [];

  return (
    <div className="stack">
      <section className="card">
        <h2>
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer">{text(repo.full_name)}</a>
          ) : (
            text(repo.full_name)
          )}
        </h2>
        {text(repo.description) && <p>{text(repo.description)}</p>}
        <p className="muted">
          {text(repo.language) && <>Lenguaje: {text(repo.language)} · </>}
          ★ {formatNumber(repo.stars)} · Forks: {formatNumber(repo.forks)} · Issues abiertos: {formatNumber(repo.open_issues)}
        </p>
        <p>
          <span className="badge">Puntaje general: {analysis.overall_score ?? "—"}</span>{" "}
          {levelLabel(health.status) && <span className="badge">{levelLabel(health.status)}</span>}{" "}
          {analysis.is_partial && <span className="badge badge-warn">Análisis parcial</span>}{" "}
          {evaluation.available && trendLabel(evaluation.overall_trend) && (
            <span className="badge">
              Tendencia: {trendLabel(evaluation.overall_trend)} ({evaluation.overall_difference > 0 ? "+" : ""}
              {evaluation.overall_difference})
            </span>
          )}
        </p>
      </section>

      {(analysis.is_partial || missing.length > 0) && (
        <div className="alert alert-warn" role="status">
          GitHub no entregó todos los datos{missing.length ? ` (${missing.join(", ")})` : ""}. Esas señales se dejaron fuera de los puntajes.
        </div>
      )}

      <section className="card">
        <h3>Puntajes</h3>
        <div className="grid">
          {DIMENSIONS.map(({ key, label }) => (
            <ScoreBar key={key} label={label} value={analysis[`${key}_score`]} />
          ))}
        </div>
      </section>

      {summary && (
        <section className="card">
          <h3>Resumen {result.summary_source === "ai" ? "(generado con IA)" : ""}</h3>
          <p className="prewrap">{summary}</p>
        </section>
      )}

      <div className="grid">
        <List title="Fortalezas" items={toList(health.strengths)} />
        <List title="Debilidades" items={toList(health.weaknesses)} />
      </div>
      <List title="Recomendaciones" items={toList(result.recommendations)} />
    </div>
  );
}
