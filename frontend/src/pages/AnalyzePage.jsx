import { useEffect, useRef, useState } from "react";

import AnalysisView from "../components/AnalysisView.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import { analyzeRepository } from "../lib/endpoints.js";
import { normalizeRepositoryUrl, validateRepositoryUrl } from "../lib/validation.js";

export default function AnalyzePage() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);

    const problem = validateRepositoryUrl(url);
    setFieldError(problem ?? "");
    if (problem) return;

    controller.current?.abort();
    controller.current = new AbortController();
    const { signal } = controller.current;

    setBusy(true);
    setResult(null);

    try {
      const data = await analyzeRepository(normalizeRepositoryUrl(url), signal);
      if (!signal.aborted) setResult(data);
    } catch (err) {
      if (err?.code !== "aborted") setError(err);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="stack">
      <h1>Analizar un repositorio</h1>
      <form className="card stack" onSubmit={handleSubmit} noValidate>
        <label>
          URL del repositorio de GitHub
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/propietario/repositorio"
            inputMode="url"
            maxLength={200}
            aria-invalid={Boolean(fieldError)}
          />
        </label>
        {fieldError && <p className="field-error">{fieldError}</p>}
        <button className="btn btn-primary" disabled={busy}>{busy ? "Analizando…" : "Analizar"}</button>
      </form>

      {busy && <Loading label="Analizando repositorio. Puede tardar hasta un minuto…" />}
      <ErrorBanner error={error} />
      <AnalysisView result={result} />
    </div>
  );
}
