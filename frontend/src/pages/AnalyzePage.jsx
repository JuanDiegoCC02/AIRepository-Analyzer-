import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

import AnalysisProgress from "../components/AnalysisProgress.jsx";
import AnalysisView from "../components/analysis/AnalysisView.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import Card from "../components/ui/Card.jsx";
import Field from "../components/ui/Field.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { useToast } from "../context/useToast.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { useJobRunner } from "../hooks/useJobRunner.js";
import { startAnalyzeJob } from "../lib/endpoints.js";
import { normalizeRepositoryUrl, validateRepositoryUrl } from "../lib/validation.js";

export default function AnalyzePage() {
  useDocumentTitle("Analizar");

  const location = useLocation();
  const { push } = useToast();
  const [url, setUrl] = useState(typeof location.state?.url === "string" ? location.state.url : "");
  const [fieldError, setFieldError] = useState("");
  const { state, busy, start, reset } = useJobRunner("analyze");
  const finished = state.phase === "done";

  useEffect(() => {
    if (finished) push("Análisis guardado en tu historial.", "success");
  }, [finished]);

  function handleSubmit(event) {
    event.preventDefault();

    const problem = validateRepositoryUrl(url);

    setFieldError(problem ?? "");
    if (problem) return;

    start((signal) => startAnalyzeJob(normalizeRepositoryUrl(url), signal));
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
          <div><button className="btn btn-primary" disabled={busy}>{busy ? "En proceso…" : "Analizar"}</button></div>
        </form>
      </Card>

      {busy && state.phase !== "starting" && (
        <AnalysisProgress phase={state.phase} queuePosition={state.job?.queuePosition} onCancel={reset} />
      )}
      <ErrorBanner error={state.phase === "error" ? state.error : null} />
      <AnalysisView result={finished ? state.result : null} />
    </div>
  );
}
