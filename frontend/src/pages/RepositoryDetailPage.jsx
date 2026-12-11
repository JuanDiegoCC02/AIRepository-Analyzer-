import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import Pagination from "../components/Pagination.jsx";
import Sparkline from "../components/Sparkline.jsx";
import { analyzeRepository, getHistory } from "../lib/endpoints.js";
import { formatDate, text } from "../lib/format.js";
import { isSafeGithubUrl } from "../lib/validation.js";

const LIMIT = 10;

export default function RepositoryDetailPage() {
  const { id } = useParams();
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [reanalyzing, setReanalyzing] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    getHistory(id, { limit: LIMIT, offset }, controller.signal)
      .then((body) => {
        setData(body);
        setError(null);
      })
      .catch((err) => {
        if (err?.code !== "aborted") setError(err);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [id, offset, reload]);

  const repository = data?.repository ?? null;
  const history = Array.isArray(data?.history) ? data.history : [];

  // Only analyses of the same score version and completeness are comparable.
  const latest = history[0];
  const comparable = latest
    ? history.filter((item) => item.score_version === latest.score_version && item.is_partial === latest.is_partial)
    : [];
  const series = [...comparable].reverse().map((item) => item.overall_score);

  async function handleReanalyze() {
    if (!isSafeGithubUrl(repository?.html_url)) return;

    setReanalyzing(true);
    setError(null);

    try {
      await analyzeRepository(repository.html_url);
      setLoading(true);
      setOffset(0);
      setReload((n) => n + 1);
    } catch (err) {
      setError(err);
    } finally {
      setReanalyzing(false);
    }
  }

  return (
    <div className="stack">
      <p><Link to="/repositories">← Volver</Link></p>
      <ErrorBanner error={error} />
      {loading && <Loading />}
      {repository && (
        <>
          <h1>{text(repository.full_name)}</h1>
          <button type="button" className="btn btn-primary" onClick={handleReanalyze} disabled={reanalyzing}>
            {reanalyzing ? "Analizando…" : "Analizar de nuevo"}
          </button>

          <section className="card">
            <h2>Evolución del puntaje general</h2>
            <Sparkline values={series} />
            {latest && <p className="muted">Solo se comparan análisis de la versión de puntaje {latest.score_version} y con el mismo estado de completitud.</p>}
          </section>

          <section className="card">
            <h2>Historial</h2>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th><th>General</th><th>Popularidad</th><th>Actividad</th><th>Docs</th>
                    <th>Mantenib.</th><th>Calidad</th><th>Comunidad</th><th>Versión</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((item) => (
                    <tr key={item.id}>
                      <td>{formatDate(item.created_at)}</td>
                      <td><strong>{item.overall_score ?? "—"}</strong></td>
                      <td>{item.popularity_score ?? "—"}</td>
                      <td>{item.activity_score ?? "—"}</td>
                      <td>{item.documentation_score ?? "—"}</td>
                      <td>{item.maintainability_score ?? "—"}</td>
                      <td>{item.code_quality_score ?? "—"}</td>
                      <td>{item.community_score ?? "—"}</td>
                      <td>v{item.score_version}{item.is_partial ? " (parcial)" : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination count={data?.count} limit={LIMIT} offset={offset} onChange={(n) => { setLoading(true); setOffset(n); }} disabled={loading} />
          </section>
        </>
      )}
    </div>
  );
}
