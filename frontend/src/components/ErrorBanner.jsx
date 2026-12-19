import { ApiError } from "../lib/apiClient.js";

/** Shows an error as plain text (never as HTML). */
export default function ErrorBanner({ error }) {
  if (!error) return null;

  const isApi = error instanceof ApiError;
  const message = isApi ? error.message : "Ocurrió un error inesperado.";
  const fields = isApi && error.fields ? Object.entries(error.fields) : [];

  return (
    <div className="alert alert-error" role="alert">
      <p>{message}</p>
      {isApi && error.retryAfter ? (
        <p className="muted">Vuelve a intentarlo en aproximadamente {error.retryAfter} segundos.</p>
      ) : null}
      {fields.length > 0 && (
        <ul>
          {fields.map(([name, messages]) =>
            (Array.isArray(messages) ? messages : [messages]).map((item, index) => (
              <li key={`${name}-${index}`}>
                {name === "non_field_errors" ? "" : `${name}: `}
                {String(item)}
              </li>
            )),
          )}
        </ul>
      )}
    </div>
  );
}
