import { Link } from "react-router-dom";

import { ROUTES } from "../lib/routes.js";
import Footer from "./Footer.jsx";
import Logo from "./ui/Logo.jsx";
import ThemeToggle from "./ui/ThemeToggle.jsx";

/** Frame of the pages that do not need a session (home, login, register, 404). */
export default function PublicShell({ children }) {
  return (
    <div className="shell">
      <a className="skip-link" href="#content">Saltar al contenido</a>
      <header className="topbar">
        <Link to={ROUTES.home} className="brand" aria-label="Inicio">
          <Logo />
        </Link>
        <div className="topbar-spacer" />
        <nav className="topbar-actions" aria-label="Cuenta">
          <ThemeToggle />
          <Link className="btn" to={ROUTES.login}>Iniciar sesión</Link>
          <Link className="btn btn-primary" to={ROUTES.register}>Crear cuenta</Link>
        </nav>
      </header>
      <main id="content">{children}</main>
      <Footer />
    </div>
  );
}
