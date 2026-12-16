import { Suspense, lazy } from "react";
import { Navigate, Route, Routes } from "react-router-dom";

import ErrorBoundary from "./components/ErrorBoundary.jsx";
import Layout from "./components/Layout.jsx";
import Loading from "./components/Loading.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { useAuth } from "./context/useAuth.js";
import { ROUTES } from "./lib/routes.js";

// Each page is its own file of JavaScript, downloaded only when it is opened.
const LandingPage = lazy(() => import("./pages/LandingPage.jsx"));
const LoginPage = lazy(() => import("./pages/LoginPage.jsx"));
const RegisterPage = lazy(() => import("./pages/RegisterPage.jsx"));
const DashboardPage = lazy(() => import("./pages/DashboardPage.jsx"));
const AnalyzePage = lazy(() => import("./pages/AnalyzePage.jsx"));
const RepositoriesPage = lazy(() => import("./pages/RepositoriesPage.jsx"));
const RepositoryDetailPage = lazy(() => import("./pages/RepositoryDetailPage.jsx"));
const ComparePage = lazy(() => import("./pages/ComparePage.jsx"));
const NotFoundPage = lazy(() => import("./pages/NotFoundPage.jsx"));

function Home() {
  const { status } = useAuth();

  if (status === "loading") return <Loading label="Verificando sesión…" />;
  if (status === "authenticated") return <Navigate to={ROUTES.dashboard} replace />;

  return <LandingPage />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path={ROUTES.home} element={<Home />} />
          <Route path={ROUTES.login} element={<LoginPage />} />
          <Route path={ROUTES.register} element={<RegisterPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path={ROUTES.dashboard} element={<DashboardPage />} />
              <Route path={ROUTES.analyze} element={<AnalyzePage />} />
              <Route path={ROUTES.repositories} element={<RepositoriesPage />} />
              <Route path="/repositories/:id" element={<RepositoryDetailPage />} />
              <Route path={ROUTES.compare} element={<ComparePage />} />
            </Route>
          </Route>

          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
