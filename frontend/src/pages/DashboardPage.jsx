import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Badge from "../components/ui/Badge.jsx";
import Card from "../components/ui/Card.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Field from "../components/ui/Field.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { SkeletonList } from "../components/ui/Skeleton.jsx";
import { useAuth } from "../context/useAuth.js";
import { useAsync } from "../hooks/useAsync.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { listRepositories } from "../lib/endpoints.js";
import { formatDate, formatNumber, text } from "../lib/format.js";
import { ROUTES } from "../lib/routes.js";
import { validateRepositoryUrl } from "../lib/validation.js";

export default function DashboardPage() {
  useDocumentTitle("Panel");

  const { user } = useAuth();
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [problem, setProblem] = useState("");
  const { data, error, loading } = useAsync((signal) => listRepositories({ limit: 5, offset: 0 }, signal), []);

  const recent = Array.isArray(data?.repositories) ? data.repositories : [];

  function handleSubmit(event) {
    event.preventDefault();

    const message = validateRepositoryUrl(url);

    setProblem(message ?? "");

    if (!message) navigate(ROUTES.analyze, { state: { url: url.trim() } });
  }

  return (
    <div className="stack">
      <PageHeader title={`Hola, ${text(user?.username) || "bienvenido"}`} description="Analiza un repositorio nuevo o revisa tu historial." />

      <div className="grid-2">
        <Card title="Analizar un repositorio" subtitle="Pega la URL de un repositorio público de GitHub.">
          <form className="stack-sm" onSubmit={handleSubmit} noValidate>
            <Field label="URL del repositorio" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/propietario/repositorio" inputMode="url" maxLength={200} error={problem} />
            <button className="btn btn-primary">Continuar</button>
          </form>
        </Card>
        <Card title="Tu actividad">
          {loading ? (
            <p className="muted">Cargando…</p>
          ) : (
            <div className="stats">
              <div className="stat"><strong>{formatNumber(data?.count ?? 0)}</strong><span>Repositorios analizados</span></div>
            </div>
          )}
          <p className="row"><Link className="btn" to={ROUTES.compare}>Comparar repositorios</Link></p>
        </Card>
      </div>

      <Card title="Últimos repositorios" actions={<Link to={ROUTES.repositories}>Ver todos</Link>}>
        <ErrorBanner error={error} />
        {loading && <SkeletonList rows={2} />}
        {!loading && !error && recent.length === 0 && (
          <EmptyState title="Aún no hay análisis" action={<Link className="btn btn-primary" to={ROUTES.analyze}>Analizar el primero</Link>}>
            Cuando analices un repositorio aparecerá aquí.
          </EmptyState>
        )}
        <ul className="list">
          {recent.map((repo) => (
            <li key={repo.id} className="list-item">
              <Link to={ROUTES.repository(repo.id)}><strong>{text(repo.full_name)}</strong></Link>
              <span className="muted">{formatDate(repo.updated_at)}</span>
              {text(repo.language) && <Badge>{text(repo.language)}</Badge>}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
