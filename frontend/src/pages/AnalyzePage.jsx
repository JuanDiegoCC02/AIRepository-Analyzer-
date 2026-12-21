import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import AnalysisProgress from "../components/AnalysisProgress.jsx";
import AnalysisView from "../components/analysis/AnalysisView.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import Card from "../components/ui/Card.jsx";
import Field from "../components/ui/Field.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { useToast } from "../context/useToast.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { analyzeRepository } from "../lib/endpoints.js";
import { normalizeRepositoryUrl, validateRepositoryUrl } from "../lib/validation.js";

export default function AnalyzePage() {
  useDocumentTitle("Analizar");

  const location = useLocation();
  const { push } = useToast();
  const [url, setUrl] = useState(typeof location.state?.url === "string" ? location.state.url : "");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [fieldError, setFieldError] = useState("");
  const [busy, setBusy] = useState(false);
  const controller = useRef(null);

  // Cancel the request in flight when leaving the page.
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

      if (!signal.aborted) {
        setResult(data);
        push("Análisis guardado en tu historial.", "success");
      }
    } catch (err) {
      if (err?.code !== "aborted") setError(err);
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }

  return (
    <div className="stack">
      <PageHeader title="Analizar un repositorio" description="Funciona con repositorios públicos de GitHub." />
      <Card>
        <form className="stack-sm" onSubmit={handleSubmit} noValidate>
          <Field
            label="URL del repositorio de GitHub"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://github.com/propietario/repositorio"
            inputMode="url"
            maxLength={200}
            error={fieldError}
          />
          <div><button className="btn btn-primary" disabled={busy}>{busy ? "Analizando…" : "Analizar"}</button></div>
        </form>
      </Card>

      {busy && <AnalysisProgress />}
      <ErrorBanner error={error} />
      <AnalysisView result={result} />
    </div>
  );
}
