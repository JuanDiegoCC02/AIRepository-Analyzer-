import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import PublicShell from "../components/PublicShell.jsx";
import Field from "../components/ui/Field.jsx";
import { useAuth } from "../context/useAuth.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { ROUTES } from "../lib/routes.js";

export default function LoginPage() {
  useDocumentTitle("Iniciar sesión");

  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (status === "loading") return <Loading label="Verificando sesión…" />;
  if (status === "authenticated") return <Navigate to={ROUTES.dashboard} replace />;

  // Only internal paths are accepted as a destination after the login.
  const from = location.state?.from;
  const target = typeof from === "string" && from.startsWith("/") && !from.startsWith("//") ? from : ROUTES.dashboard;

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setBusy(true);

    try {
      await login(username.trim(), password);
      navigate(target, { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <PublicShell>
      <div className="auth">
        <form className="card stack" onSubmit={handleSubmit} noValidate>
          <h1>Iniciar sesión</h1>
          <ErrorBanner error={error} />
          <Field label="Usuario" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" maxLength={150} required />
          <Field label="Contraseña" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          <button className="btn btn-primary" disabled={busy || !username.trim() || !password}>
            {busy ? "Entrando…" : "Entrar"}
          </button>
          <p className="muted">¿No tienes cuenta? <Link to={ROUTES.register}>Regístrate</Link></p>
        </form>
      </div>
    </PublicShell>
  );
}
