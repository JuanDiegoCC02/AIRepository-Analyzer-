import { Link } from "react-router-dom";

import PublicShell from "../components/PublicShell.jsx";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { ROUTES } from "../lib/routes.js";

export default function NotFoundPage() {
  useDocumentTitle("Página no encontrada");

  return (
    <PublicShell>
      <div className="container narrow center">
        <p className="big-code" aria-hidden="true">404</p>
        <h1>No encontramos esta página</h1>
        <p className="muted">La dirección no existe o fue movida.</p>
        <p><Link className="btn btn-primary" to={ROUTES.home}>Ir al inicio</Link></p>
      </div>
    </PublicShell>
  );
}
