import { DIMENSIONS, formatNumber, levelLabel, text, toList } from "../../lib/format.js";
import { translateBackendText } from "../../lib/translate.js";
import { isSafeGithubUrl } from "../../lib/validation.js";
import LanguageBar from "../charts/LanguageBar.jsx";
import RadarChart from "../charts/RadarChart.jsx";
import ScoreRing from "../charts/ScoreRing.jsx";
import TrendBadge from "../charts/TrendBadge.jsx";
import ScoreBar from "../ScoreBar.jsx";
import Badge from "../ui/Badge.jsx";
import Card from "../ui/Card.jsx";
import { ActivityCard, MaturityCard, TeamCard } from "./ActivityPanels.jsx";
import SignalsPanel from "./SignalsPanel.jsx";

const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

const STATUS_TONE = { Excellent: "good", Good: "good", Fair: "warn", Average: "warn", Poor: "poor", "Needs Improvement": "poor" };

function Stat({ label, value }) {
  return (
    <div className="stat">
      <strong>{value}</strong>
      <span>{label}</span>
    </div>
  );
}

function ChangesTable({ evaluation }) {
  const comparison = obj(evaluation.comparison);
  const rows = [...DIMENSIONS.map((d) => ({ ...d, data: obj(comparison[`${d.key}_score`]) })), { key: "overall", label: "General", data: obj(comparison.overall) }].filter(
    (row) => typeof row.data.difference === "number",
  );

  if (!evaluation.available || !rows.length) return null;

  return (
    <Card title="Cambios frente al análisis anterior" subtitle="Solo se compara con análisis de la misma versión de puntaje y completitud.">
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Dimensión</th><th>Cambio</th><th>Tendencia</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row">{row.label}</th>
                <td>{row.data.difference > 0 ? "+" : ""}{row.data.difference}</td>
                <td><TrendBadge trend={row.data.trend} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// Result of POST /analyze/. Every API text is rendered as plain text.
export default function AnalysisView({ result }) {
  if (!result || typeof result !== "object") return null;

  const repo = obj(result.repository);
  const analysis = obj(result.analysis);
  const health = obj(result.health);
  const evaluation = obj(result.evaluation);
  const quality = obj(result.data_quality);
  const classification = obj(result.classification);
  const technologies = obj(result.technologies);
  const statistics = obj(result.statistics);
  const summary = text(analysis.ai_summary);
  const link = isSafeGithubUrl(repo.html_url) ? repo.html_url : null;
  const missing = Array.isArray(quality.missing) ? quality.missing.map(String) : [];
  const topics = (Array.isArray(repo.topics) ? repo.topics : []).filter((t) => typeof t === "string").slice(0, 8);
  const values = DIMENSIONS.map(({ key }) => analysis[`${key}_score`]);
  const strengths = toList(health.strengths).map(translateBackendText);
  const weaknesses = toList(health.weaknesses).map(translateBackendText);
  const recommendations = toList(result.recommendations).map(translateBackendText);

  return (
    <div className="stack">
      <Card className="hero-card">
        <div className="hero-grid">
          <ScoreRing value={analysis.overall_score} />
          <div className="stack-sm">
            <h2 className="repo-name">
              {link ? <a href={link} target="_blank" rel="noopener noreferrer">{text(repo.full_name)}</a> : text(repo.full_name)}
            </h2>
            {text(repo.description) && <p>{text(repo.description)}</p>}
            <div className="badges">
              {levelLabel(health.status) && <Badge tone={STATUS_TONE[health.status] ?? "neutral"}>{levelLabel(health.status)}</Badge>}
              {evaluation.available && <TrendBadge trend={evaluation.overall_trend} difference={evaluation.overall_difference} />}
              {analysis.is_partial && <Badge tone="warn" title="GitHub no entregó todos los datos">Análisis parcial</Badge>}
              {text(classification.project_type) && <Badge>{text(classification.project_type)}</Badge>}
              {text(repo.language) && <Badge>{text(repo.language)}</Badge>}
              {text(repo.license_name) && <Badge>{text(repo.license_name)}</Badge>}
              {statistics.archived === true && <Badge tone="warn">Archivado</Badge>}
            </div>
            {topics.length > 0 && <div className="badges">{topics.map((topic) => <Badge key={topic} tone="soft">{topic}</Badge>)}</div>}
          </div>
        </div>
        <div className="stats">
          <Stat label="Estrellas" value={formatNumber(repo.stars)} />
          <Stat label="Forks" value={formatNumber(repo.forks)} />
          <Stat label="Issues abiertos" value={formatNumber(repo.open_issues)} />
          <Stat label="Seguidores" value={formatNumber(repo.watchers)} />
        </div>
      </Card>

      {(analysis.is_partial || missing.length > 0) && (
        <div className="alert alert-warn" role="status">
          GitHub no entregó todos los datos{missing.length ? ` (${missing.join(", ")})` : ""}. Esas señales se dejaron fuera de los puntajes, así que léelos con cuidado.
        </div>
      )}

      <div className="grid-2">
        <Card title="Perfil por dimensión">
          <RadarChart labels={DIMENSIONS.map((d) => d.label)} series={[{ name: text(repo.full_name) || "Repositorio", values }]} />
        </Card>
        <Card title="Puntajes" subtitle="De 0 a 100. Verde desde 80, ámbar desde 60.">
          <div className="stack-sm">
            {DIMENSIONS.map(({ key, label }) => (
              <ScoreBar key={key} label={label} value={analysis[`${key}_score`]} />
            ))}
          </div>
        </Card>
      </div>

      {summary && (
        <Card title="Resumen" actions={<Badge tone={result.summary_source === "ai" ? "accent" : "neutral"}>{result.summary_source === "ai" ? "Generado con IA" : "Resumen automático"}</Badge>}>
          <p className="prewrap summary">{summary}</p>
        </Card>
      )}

      <div className="grid-2">
        <Card title="Fortalezas">
          {strengths.length ? <ul className="check-list good">{strengths.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="muted">Ninguna dimensión alcanza 80 puntos todavía.</p>}
        </Card>
        <Card title="Debilidades">
          {weaknesses.length ? <ul className="check-list poor">{weaknesses.map((item, i) => <li key={i}>{item}</li>)}</ul> : <p className="muted">Ninguna dimensión está por debajo de 60 puntos.</p>}
        </Card>
      </div>

      {recommendations.length > 0 && (
        <Card title="Recomendaciones">
          <ol className="steps">{recommendations.map((item, i) => <li key={i}>{item}</li>)}</ol>
        </Card>
      )}

      <div className="grid-2">
        <Card title="Lenguajes" subtitle={text(technologies.primary_language) ? `Principal: ${text(technologies.primary_language)}` : undefined}>
          <LanguageBar languages={technologies.languages} />
        </Card>
        <MaturityCard maturity={result.maturity} />
      </div>

      <div className="grid-2">
        <ActivityCard commits={result.commits} releases={result.releases} readme={result.readme} />
        <TeamCard contributors={result.contributors} />
      </div>

      <ChangesTable evaluation={evaluation} />

      <Card title="Por qué estos puntajes" subtitle="Qué señales sumaron en cada dimensión. La evidencia se muestra como la entrega el análisis.">
        <div className="signals-grid">
          <SignalsPanel title="Calidad de código" description="Pruebas, CI, linter, dependencias y documentos." signals={result.code_quality_signals} />
          <SignalsPanel title="Mantenibilidad" description="Reparto del trabajo y pendientes." signals={result.maintainability_signals} />
          <SignalsPanel title="Comunidad" description="Cómo se usa el seguimiento de issues y PRs." signals={result.community_signals} />
        </div>
      </Card>
    </div>
  );
}
