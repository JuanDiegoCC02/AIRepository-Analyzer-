import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import { useAuth } from "../context/useAuth.js";

export default function LoginPage() {
  const { status, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (status === "loading") return <Loading label="Verificando sesión…" />;
  if (status === "authenticated") return <Navigate to="/" replace />;

  const target = typeof location.state?.from === "string" && location.state.from.startsWith("/") ? location.state.from : "/";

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
    <main className="auth">
      <form className="card stack" onSubmit={handleSubmit} noValidate>
        <h1>Iniciar sesión</h1>
        <ErrorBanner error={error} />
        <label>
          Usuario
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required maxLength={150} />
        </label>
        <label>
          Contraseña
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </label>
        <button className="btn btn-primary" disabled={busy || !username.trim() || !password}>
          {busy ? "Entrando…" : "Entrar"}
        </button>
        <p className="muted">¿No tienes cuenta? <Link to="/register">Regístrate</Link></p>
      </form>
    </main>
  );
}
