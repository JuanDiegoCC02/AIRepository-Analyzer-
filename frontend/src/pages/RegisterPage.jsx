import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";

import ErrorBanner from "../components/ErrorBanner.jsx";
import Loading from "../components/Loading.jsx";
import PublicShell from "../components/PublicShell.jsx";
import Field from "../components/ui/Field.jsx";
import { useAuth } from "../context/useAuth.js";
import { useToast } from "../context/useToast.js";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { passwordStrength } from "../lib/password.js";
import { ROUTES } from "../lib/routes.js";

const USERNAME = /^[A-Za-z0-9._-]{3,30}$/;

export default function RegisterPage() {
  useDocumentTitle("Crear cuenta");

  const { status, register } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: "", email: "", password: "", confirm: "" });
  const [touched, setTouched] = useState({});
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (status === "loading") return <Loading label="Verificando sesión…" />;
  if (status === "authenticated") return <Navigate to={ROUTES.dashboard} replace />;

  const set = (name) => (event) => setForm((current) => ({ ...current, [name]: event.target.value }));
  const blur = (name) => () => setTouched((current) => ({ ...current, [name]: true }));
  const strength = passwordStrength(form.password);

  const problems = {
    username: !USERNAME.test(form.username.trim()) ? "Usa de 3 a 30 letras, números, punto, guion o guion bajo." : "",
    confirm: form.confirm !== form.password ? "Las contraseñas no coinciden." : "",
  };
  const show = (name) => (touched[name] ? problems[name] : "");
  const ready = !problems.username && !problems.confirm && form.password.length > 0;

  async function handleSubmit(event) {
    event.preventDefault();
    setTouched({ username: true, confirm: true });
    setError(null);

    if (!ready) return;

    setBusy(true);

    try {
      await register(form.username.trim(), form.email.trim(), form.password);
      push("Cuenta creada. ¡Bienvenido!", "success");
      navigate(ROUTES.dashboard, { replace: true });
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <PublicShell>
      <div className="auth">
        <form className="card stack" onSubmit={handleSubmit} noValidate>
          <h1>Crear cuenta</h1>
          <ErrorBanner error={error} />
          <Field label="Usuario" value={form.username} onChange={set("username")} onBlur={blur("username")} error={show("username")} autoComplete="username" maxLength={30} required />
          <Field label="Correo (opcional)" type="email" value={form.email} onChange={set("email")} autoComplete="email" maxLength={254} />
          <Field label="Contraseña" type="password" value={form.password} onChange={set("password")} autoComplete="new-password" required>
            {strength.label && (
              <div className="strength" aria-live="polite">
                <div className="meter"><div className={`meter-fill strength-${strength.score}`} style={{ width: `${(strength.score + 1) * 20}%` }} /></div>
                <span className="muted">Seguridad: {strength.label} (orientativo)</span>
              </div>
            )}
          </Field>
          <Field label="Repite la contraseña" type="password" value={form.confirm} onChange={set("confirm")} onBlur={blur("confirm")} error={show("confirm")} autoComplete="new-password" required />
          <button className="btn btn-primary" disabled={busy}>{busy ? "Creando…" : "Crear cuenta"}</button>
          <p className="muted">¿Ya tienes cuenta? <Link to={ROUTES.login}>Inicia sesión</Link></p>
        </form>
      </div>
    </PublicShell>
  );
}
