import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import RadarChart from "../components/charts/RadarChart.jsx";
import AnalysisProgress from "../components/AnalysisProgress.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import Badge from "../components/ui/Badge.jsx";
import Card from "../components/ui/Card.jsx";
import Field from "../components/ui/Field.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { useToast } from "../context/useToast.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { compareRepositories } from "../lib/endpoints.js";
import { DIMENSIONS, levelLabel, text } from "../lib/format.js";
import { MAX_COMPARE, MIN_COMPARE, isSafeGithubUrl, validateComparisonUrls } from "../lib/validation.js";

const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

function initialInputs(state) {
  const urls = Array.isArray(state?.urls) ? state.urls.filter((u) => typeof u === "string").slice(0, MAX_COMPARE) : [];

  while (urls.length < MIN_COMPARE) urls.push("");

  return urls;
}

function ComparisonResult({ result }) {
  const repositories = (Array.isArray(result.repositories) ? result.repositories : []).slice(0, MAX_COMPARE);
  const dimensions = obj(result.dimensions);
  const rows = [...DIMENSIONS.map((d) => ({ ...d, data: obj(dimensions[d.key]) })), { key: "overall", label: "General", data: obj(result.overall) }];
  const highlights = Array.isArray(result.highlights) ? result.highlights : [];
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];
  const best = text(obj(result.summary).best_overall);

  return (
    <div className="stack">
      {warnings.length > 0 && (
        <div className="alert alert-warn" role="status">
          <ul>{warnings.map((w, i) => <li key={i}>{text(w)}</li>)}</ul>
        </div>
      )}

      <div className="grid-2">
        <Card title="Perfiles superpuestos">
          <RadarChart
            labels={DIMENSIONS.map((d) => d.label)}
            series={repositories.map((repo) => ({
              name: text(repo.full_name) || "Repositorio",
              values: DIMENSIONS.map((d) => obj(repo.scores)[d.key]),
            }))}
            title="Comparación de perfiles por dimensión"
          />
        </Card>
        <Card title="Resultado" subtitle={best ? `Mejor puntaje general: ${best}` : "Sin ganador general claro."}>
          <ul className="stack-sm plain">
            {repositories.map((repo) => {
              const link = isSafeGithubUrl(repo.html_url) ? repo.html_url : null;

              return (
                <li key={repo.repository_id ?? repo.full_name} className="list-item">
                  {link ? <a href={link} target="_blank" rel="noopener noreferrer"><strong>{text(repo.full_name)}</strong></a> : <strong>{text(repo.full_name)}</strong>}
                  <span>{obj(repo.scores).overall ?? "—"}</span>
                  {levelLabel(repo.level) && <Badge>{levelLabel(repo.level)}</Badge>}
                  {repo.data_complete === false && <Badge tone="warn">Datos incompletos</Badge>}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <Card title="Detalle por dimensión" subtitle="★ marca el mejor puntaje. En caso de empate no hay ganador.">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dimensión</th>
                {repositories.map((repo) => <th key={repo.repository_id ?? repo.full_name}>{text(repo.full_name)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, data }) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {(Array.isArray(data.scores) ? data.scores : []).map((item) => {
                    const winner = data.winner && item.repository === data.winner;

                    return <td key={item.repository} className={winner ? "winner" : undefined}>{item.score ?? "—"}{winner ? " ★" : ""}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {highlights.length > 0 && (
        <Card title="Diferencias destacadas">
          <ul>{highlights.map((h, i) => <li key={i}>{text(h)}</li>)}</ul>
        </Card>
      )}
    </div>
  );
}

export default function ComparePage() {
  useDocumentTitle("Comparar");

  const location = useLocation();
  const { push } = useToast();
  const [inputs, setInputs] = useState(() => initialInputs(location.state));
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [localError, setLocalError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  const setInput = (index, value) => setInputs((current) => current.map((item, i) => (i === index ? value : item)));

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    const { urls, error: problem } = validateComparisonUrls(inputs);

    setLocalError(problem ?? "");
    if (problem) return;

    controller.current?.abort();
    controller.current = new AbortController();

    const { signal } = controller.current;

    setBusy(true);
    setResult(null);

    try {
      const data = await compareRepositories(urls, signal);

      if (!signal.aborted) {
        setResult(data);
        push("Comparación lista. Los análisis se guardaron en tu historial.", "success");
      }
    } catch (err) {
      if (err?.code !== "aborted") setError(err);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader title="Comparar repositorios" description={`De ${MIN_COMPARE} a ${MAX_COMPARE} repositorios públicos de GitHub.`} />
      <Card>
        <form className="stack-sm" onSubmit={handleSubmit} noValidate>
          {inputs.map((value, index) => (
            <div key={index} className="row row-end">
              <div className="grow">
                <Field label={`Repositorio ${index + 1}`} value={value} onChange={(e) => setInput(index, e.target.value)} placeholder="https://github.com/propietario/repositorio" inputMode="url" maxLength={200} />
              </div>
              {inputs.length > MIN_COMPARE && (
                <button type="button" className="btn" onClick={() => setInputs(inputs.filter((_, i) => i !== index))} aria-label={`Quitar repositorio ${index + 1}`}>Quitar</button>
              )}
            </div>
          ))}
          {localError && <p className="field-error" role="alert">{localError}</p>}
          <div className="row">
            <button type="button" className="btn" disabled={inputs.length >= MAX_COMPARE} onClick={() => setInputs([...inputs, ""])}>Añadir repositorio</button>
            <button className="btn btn-primary" disabled={busy}>{busy ? "Comparando…" : "Comparar"}</button>
          </div>
        </form>
      </Card>

      {busy && <AnalysisProgress title="Analizando y comparando…" note="Puede tardar varios minutos si son varios repositorios." />}
      <ErrorBanner error={error} />
      {result && <ComparisonResult result={result} />}
    </div>
  );
}
