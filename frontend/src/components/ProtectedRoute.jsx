import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../context/useAuth.js";
import { ROUTES } from "../lib/routes.js";
import Loading from "./Loading.jsx";

export default function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === "loading") return <Loading label="Verificando sesión…" />;

  if (status !== "authenticated") {
    return <Navigate to={ROUTES.login} replace state={{ from: location.pathname }} />;
  }

  return <Outlet />;
}
