import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";
import { useToast } from "../context/useToast.js";
import { ROUTES } from "../lib/routes.js";
import Footer from "./Footer.jsx";
import Logo from "./ui/Logo.jsx";
import ThemeToggle from "./ui/ThemeToggle.jsx";

const LINKS = [
  { to: ROUTES.dashboard, label: "Panel" },
  { to: ROUTES.analyze, label: "Analizar" },
  { to: ROUTES.repositories, label: "Mis repositorios" },
  { to: ROUTES.compare, label: "Comparar" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { push } = useToast();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // The mobile menu closes when the page changes.
  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  async function handleLogout() {
    setLeaving(true);
    await logout();
    push("Cerraste sesión.", "info");
  }

  return (
    <div className="shell">
      <a className="skip-link" href="#content">Saltar al contenido</a>
      <header className="topbar">
        <Link to={ROUTES.dashboard} className="brand" aria-label="Panel">
          <Logo />
        </Link>
        <button
          type="button"
          className="icon-btn menu-btn"
          aria-expanded={open}
          aria-controls="main-nav"
          onClick={() => setOpen((value) => !value)}
          aria-label={open ? "Cerrar menú" : "Abrir menú"}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
        <div id="main-nav" className={`topbar-menu${open ? " is-open" : ""}`}>
          <nav className="topbar-nav" aria-label="Principal">
            {LINKS.map((link) => (
              <NavLink key={link.to} to={link.to}>{link.label}</NavLink>
            ))}
          </nav>
          <div className="topbar-actions">
            <ThemeToggle />
            <span className="username" title="Usuario actual">{user?.username}</span>
            <button type="button" className="btn" onClick={handleLogout} disabled={leaving}>
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>
      <main id="content" className="container">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
