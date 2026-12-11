import { useEffect, useRef, useState } from "react";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import { compareRepositories } from "../lib/endpoints.js";
import { DIMENSIONS, levelLabel, text } from "../lib/format.js";
import { MAX_COMPARE, MIN_COMPARE, validateComparisonUrls } from "../lib/validation.js";

function ScoreCell({ item, winner }) {
  const isWinner = winner && item.repository === winner;

  return (
    <td className={isWinner ? "winner" : undefined}>
      {item.score ?? "—"}{isWinner ? " ★" : ""}
    </td>
  );
}

function ComparisonTable({ result }) {
  const repositories = Array.isArray(result.repositories) ? result.repositories : [];
  const dimensions = result.dimensions ?? {};
  const rows = [...DIMENSIONS.map((d) => ({ ...d, data: dimensions[d.key] })), { key: "overall", label: "General", data: result.overall }];
  const highlights = Array.isArray(result.highlights) ? result.highlights : [];
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];

  return (
    <div className="stack">
      {warnings.length > 0 && (
        <div className="alert alert-warn" role="status">
          <ul>{warnings.map((w, i) => <li key={i}>{text(w)}</li>)}</ul>
        </div>
      )}
      <section className="card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Dimensión</th>
                {repositories.map((r) => (
                  <th key={r.repository_id ?? r.full_name}>
                    {text(r.full_name)}
                    {levelLabel(r.level) && <div className="muted">{levelLabel(r.level)}</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, label, data }) => (
                <tr key={key}>
                  <th scope="row">{label}</th>
                  {(Array.isArray(data?.scores) ? data.scores : []).map((item) => (
                    <ScoreCell key={item.repository} item={item} winner={data.winner} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="muted">★ = mejor puntaje de la dimensión. En caso de empate no hay ganador.</p>
      </section>
      {highlights.length > 0 && (
        <section className="card">
          <h3>Diferencias destacadas</h3>
          <ul>{highlights.map((h, i) => <li key={i}>{text(h)}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

export default function ComparePage() {
  const [inputs, setInputs] = useState(["", ""]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [localError, setLocalError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  function setInput(index, value) {
    setInputs((current) => current.map((item, i) => (i === index ? value : item)));
  }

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
      if (!signal.aborted) setResult(data);
    } catch (err) {
      if (err?.code !== "aborted") setError(err);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Comparar repositorios</h1>
      <form className="card stack" onSubmit={handleSubmit} noValidate>
        {inputs.map((value, index) => (
          <div key={index} className="row">
            <label className="grow">
              Repositorio {index + 1}
              <input
                value={value}
                onChange={(e) => setInput(index, e.target.value)}
                placeholder="https://github.com/propietario/repositorio"
                inputMode="url"
                maxLength={200}
              />
            </label>
            {inputs.length > MIN_COMPARE && (
              <button type="button" className="btn" onClick={() => setInputs(inputs.filter((_, i) => i !== index))} aria-label={`Quitar repositorio ${index + 1}`}>
                Quitar
              </button>
            )}
          </div>
        ))}
        {localError && <p className="field-error">{localError}</p>}
        <div className="row">
          <button type="button" className="btn" disabled={inputs.length >= MAX_COMPARE} onClick={() => setInputs([...inputs, ""])}>
            Añadir repositorio
          </button>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Comparando…" : "Comparar"}</button>
        </div>
      </form>

      {busy && <Loading label="Analizando y comparando. Puede tardar varios minutos…" />}
      <ErrorBanner error={error} />
      {result && <ComparisonTable result={result} />}
    </div>
  );
}
