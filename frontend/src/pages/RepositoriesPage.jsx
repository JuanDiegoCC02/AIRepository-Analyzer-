import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Pagination from "../components/Pagination.jsx";
import Badge from "../components/ui/Badge.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import { SkeletonList } from "../components/ui/Skeleton.jsx";
import { useAsync } from "../hooks/useAsync.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { listRepositories } from "../lib/endpoints.js";
import { formatDate, formatNumber, text } from "../lib/format.js";
import { ROUTES } from "../lib/routes.js";
import { MAX_COMPARE, MIN_COMPARE, isSafeGithubUrl } from "../lib/validation.js";

const LIMIT = 10;

export default function RepositoriesPage() {
  useDocumentTitle("Mis repositorios");

  const navigate = useNavigate();
  const [offset, setOffset] = useState(0);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState({}); // id -> html_url
  const { data, error, loading } = useAsync((signal) => listRepositories({ limit: LIMIT, offset }, signal), [offset]);

  const repositories = useMemo(() => (Array.isArray(data?.repositories) ? data.repositories : []), [data]);
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();

    return term ? repositories.filter((repo) => `${text(repo.full_name)} ${text(repo.description)} ${text(repo.language)}`.toLowerCase().includes(term)) : repositories;
  }, [repositories, query]);
  const chosen = Object.values(selected);

  function toggle(repo) {
    setSelected((current) => {
      const next = { ...current };

      if (next[repo.id]) delete next[repo.id];
      else if (Object.keys(next).length < MAX_COMPARE && isSafeGithubUrl(repo.html_url)) next[repo.id] = repo.html_url;

      return next;
    });
  }

  return (
    <div className="stack">
      <PageHeader
        title="Mis repositorios"
        description="Los repositorios que has analizado, del más reciente al más antiguo."
        actions={
          <button type="button" className="btn btn-primary" disabled={chosen.length < MIN_COMPARE} onClick={() => navigate(ROUTES.compare, { state: { urls: chosen } })}>
            Comparar seleccionados ({chosen.length})
          </button>
        }
      />
      <div className="field">
        <label htmlFor="search">Buscar en esta página</label>
        <input id="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nombre, descripción o lenguaje" maxLength={100} />
      </div>
      <p className="hint">Marca de {MIN_COMPARE} a {MAX_COMPARE} repositorios para compararlos.</p>

      <ErrorBanner error={error} />
      {loading && <SkeletonList />}
      {!loading && !error && repositories.length === 0 && (
        <EmptyState title="Aún no has analizado repositorios" action={<Link className="btn btn-primary" to={ROUTES.analyze}>Analizar uno</Link>} />
      )}
      {!loading && repositories.length > 0 && visible.length === 0 && <p className="muted">Ningún repositorio de esta página coincide con la búsqueda.</p>}

      <ul className="list">
        {visible.map((repo) => (
          <li key={repo.id} className="card repo-row">
            <label className="check">
              <input type="checkbox" checked={Boolean(selected[repo.id])} onChange={() => toggle(repo)} aria-label={`Seleccionar ${text(repo.full_name)} para comparar`} />
            </label>
            <div className="repo-main">
              <Link to={ROUTES.repository(repo.id)}><strong>{text(repo.full_name)}</strong></Link>
              {text(repo.description) && <p className="clamp">{text(repo.description)}</p>}
              <p className="muted">★ {formatNumber(repo.stars)} · Actualizado: {formatDate(repo.updated_at)}</p>
            </div>
            {text(repo.language) && <Badge>{text(repo.language)}</Badge>}
          </li>
        ))}
      </ul>
      <Pagination count={data?.count} limit={LIMIT} offset={offset} onChange={setOffset} disabled={loading} />
    </div>
  );
}
