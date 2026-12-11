import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";

export default function Layout() {
  const { user, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);

  async function handleLogout() {
    setLeaving(true);
    await logout();
  }

  return (
    <>
      <header className="topbar">
        <strong className="brand">AI Repository Analyzer</strong>
        <nav aria-label="Principal">
          <NavLink to="/" end>Analizar</NavLink>
          <NavLink to="/repositories">Mis repositorios</NavLink>
          <NavLink to="/compare">Comparar</NavLink>
        </nav>
        <div className="userbox">
          <span title="Usuario actual">{user?.username}</span>
          <button type="button" className="btn btn-ghost" onClick={handleLogout} disabled={leaving}>
            Cerrar sesión
          </button>
        </div>
      </header>
      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
