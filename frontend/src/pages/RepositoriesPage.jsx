import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import Pagination from "../components/Pagination.jsx";
import { listRepositories } from "../lib/endpoints.js";
import { formatDate, formatNumber, text } from "../lib/format.js";

const LIMIT = 10;

export default function RepositoriesPage() {
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();

    listRepositories({ limit: LIMIT, offset }, controller.signal)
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
  }, [offset]);

  function changePage(next) {
    setLoading(true);
    setOffset(next);
  }

  const repositories = Array.isArray(data?.repositories) ? data.repositories : [];

  return (
    <div className="stack">
      <h1>Mis repositorios</h1>
      <ErrorBanner error={error} />
      {loading && <Loading />}
      {!loading && !error && repositories.length === 0 && (
        <p className="muted">Aún no has analizado ningún repositorio. <Link to="/">Analiza el primero</Link>.</p>
      )}
      <ul className="list">
        {repositories.map((repo) => (
          <li key={repo.id} className="card">
            <Link to={`/repositories/${encodeURIComponent(repo.id)}`}><strong>{text(repo.full_name)}</strong></Link>
            {text(repo.description) && <p>{text(repo.description)}</p>}
            <p className="muted">
              {text(repo.language) && <>{text(repo.language)} · </>}★ {formatNumber(repo.stars)} · Actualizado: {formatDate(repo.updated_at)}
            </p>
          </li>
        ))}
      </ul>
      <Pagination count={data?.count} limit={LIMIT} offset={offset} onChange={changePage} disabled={loading} />
    </div>
  );
}
