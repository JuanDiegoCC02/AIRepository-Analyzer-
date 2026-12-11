import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import { useAuth } from "../context/useAuth.js";

export default function RegisterPage() {
  const { status, register } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState(null);
  const [localError, setLocalError] = useState("");
  const [busy, setBusy] = useState(false);

  if (status === "loading") return <Loading label="Verificando sesión…" />;
  if (status === "authenticated") return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError(null);
    setLocalError("");

    if (password !== confirm) {
      setLocalError("Las contraseñas no coinciden.");
      return;
    }

    setBusy(true);

    try {
      await register(username.trim(), email.trim(), password);
      navigate("/", { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <main className="auth">
      <form className="card stack" onSubmit={handleSubmit} noValidate>
        <h1>Crear cuenta</h1>
        <ErrorBanner error={error} />
        {localError && <div className="alert alert-error" role="alert">{localError}</div>}
        <label>
          Usuario (3 a 30 caracteres: letras, números, . - _)
          <input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required maxLength={30} />
        </label>
        <label>
          Correo (opcional)
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" maxLength={254} />
        </label>
        <label>
          Contraseña
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required />
        </label>
        <label>
          Repite la contraseña
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" required />
        </label>
        <button className="btn btn-primary" disabled={busy || !username.trim() || !password}>
          {busy ? "Creando…" : "Crear cuenta"}
        </button>
        <p className="muted">¿Ya tienes cuenta? <Link to="/login">Inicia sesión</Link></p>
      </form>
    </main>
  );
}
