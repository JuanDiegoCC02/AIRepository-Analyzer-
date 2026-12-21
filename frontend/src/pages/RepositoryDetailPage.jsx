import { useState } from "react";
import { Link, useParams } from "react-router-dom";

import ScoreRing from "../components/charts/ScoreRing.jsx";
import ErrorBanner from "../components/ErrorBanner.jsx";
import Pagination from "../components/Pagination.jsx";
import Sparkline from "../components/Sparkline.jsx";
import Badge from "../components/ui/Badge.jsx";
import Card from "../components/ui/Card.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { SkeletonList } from "../components/ui/Skeleton.jsx";
import { useToast } from "../context/useToast.js";
import { useAsync } from "../hooks/useAsync.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { analyzeRepository, getHistory } from "../lib/endpoints.js";
import { formatDate, text } from "../lib/format.js";
import { ROUTES } from "../lib/routes.js";
import { isSafeGithubUrl } from "../lib/validation.js";

const LIMIT = 10;

export default function RepositoryDetailPage() {
  const { id } = useParams();
  const { push } = useToast();
  const [offset, setOffset] = useState(0);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [actionError, setActionError] = useState(null);
  const { data, error, loading, reload } = useAsync((signal) => getHistory(id, { limit: LIMIT, offset }, signal), [id, offset]);

  const repository = data?.repository ?? null;
  const history = Array.isArray(data?.history) ? data.history : [];

  useDocumentTitle(repository ? text(repository.full_name) : "Repositorio");

  // Only analyses of the same score version and completeness are comparable.
  const latest = history[0];
  const comparable = latest ? history.filter((item) => item.score_version === latest.score_version && item.is_partial === latest.is_partial) : [];
  const series = [...comparable].reverse().map((item) => item.overall_score);
  const link = isSafeGithubUrl(repository?.html_url) ? repository.html_url : null;

  async function handleReanalyze() {
    if (!link) return;

    setReanalyzing(true);
    setActionError(null);

    try {
      await analyzeRepository(link);
      push("Nuevo análisis guardado.", "success");
      setOffset(0);
      reload();
    } catch (err) {
      setActionError(err);
    } finally {
      setReanalyzing(false);
    }
  }

  return (
    <div className="stack">
      <p><Link to={ROUTES.repositories}>← Mis repositorios</Link></p>
      <ErrorBanner error={error} />
      <ErrorBanner error={actionError} />
      {loading && !repository && <SkeletonList rows={2} />}

      {repository && (
        <>
          <PageHeader
            title={text(repository.full_name)}
            description={text(repository.description) || undefined}
            actions={
              <>
                {link && <a className="btn" href={link} target="_blank" rel="noopener noreferrer">Ver en GitHub</a>}
                <button type="button" className="btn btn-primary" onClick={handleReanalyze} disabled={reanalyzing || !link}>
                  {reanalyzing ? "Analizando…" : "Analizar de nuevo"}
                </button>
              </>
            }
          />
          {reanalyzing && <p className="muted" role="status">Analizando de nuevo. Puede tardar hasta un minuto…</p>}

          <div className="grid-2">
            <Card title="Último puntaje general">
              <div className="center"><ScoreRing value={latest?.overall_score} /></div>
              {latest && <p className="muted center">{formatDate(latest.created_at)}</p>}
            </Card>
            <Card title="Evolución" subtitle={latest ? `Solo análisis de la versión de puntaje ${latest.score_version} y con el mismo estado de completitud.` : undefined}>
              <Sparkline values={series} />
            </Card>
          </div>

          <Card title="Historial">
            <div className="table-wrap">
              <table>
                <caption className="sr-only">Historial de análisis</caption>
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
                      <td>v{item.score_version}{item.is_partial ? <> <Badge tone="warn">parcial</Badge></> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination count={data?.count} limit={LIMIT} offset={offset} onChange={setOffset} disabled={loading} />
          </Card>
        </>
      )}
    </div>
  );
}
