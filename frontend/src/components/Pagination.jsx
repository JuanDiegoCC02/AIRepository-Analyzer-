export default function Pagination({ count, limit, offset, onChange, disabled }) {
  if (!Number.isFinite(count) || count <= limit) return null;

  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(count / limit);

  return (
    <nav className="pagination" aria-label="Paginación">
      <button type="button" className="btn" disabled={disabled || offset <= 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        Anterior
      </button>
      <span>Página {page} de {pages}</span>
      <button type="button" className="btn" disabled={disabled || offset + limit >= count} onClick={() => onChange(offset + limit)}>
        Siguiente
      </button>
    </nav>
  );
}
