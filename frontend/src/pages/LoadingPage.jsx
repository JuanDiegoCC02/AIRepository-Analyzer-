import { Link } from "react-router-dom";

import RadarChart from "../components/charts/RadarChart.jsx";
import PublicShell from "../components/PublicShell.jsx";
import { useDocumentTitle } from "../hooks/useDocumentTitle.js";
import { DIMENSIONS } from "../lib/format.js";
import { ROUTES } from "../lib/routes.js";

const FEATURES = [
  {
    title: "Seis dimensiones",
    text: "Popularidad, actividad, documentación, mantenibilidad, calidad de código y comunidad, cada una con las señales que explican su puntaje.",
  },
  {
    title: "Resumen con IA",
    text: "Un resumen en español con fortalezas, debilidades y recomendaciones. Si la IA no responde, recibes un resumen automático.",
  },
  {
    title: "Comparación y evolución",
    text: "Compara de 2 a 4 repositorios lado a lado y mira cómo cambia un mismo proyecto entre análisis.",
  },
];

const STEPS = ["Crea tu cuenta gratis.", "Pega la URL de un repositorio público de GitHub.", "Revisa puntajes, señales y recomendaciones."];

export default function LandingPage() {
  useDocumentTitle("");

  return (
    <PublicShell>
      <section className="hero">
        <div className="container hero-inner">
          <div className="stack">
            <p className="eyebrow">Análisis de repositorios de GitHub</p>
            <h1 className="hero-title">Entiende la salud de cualquier repositorio en minutos</h1>
            <p className="lead">
              Mide actividad, documentación, calidad y comunidad con datos reales de GitHub, y recibe recomendaciones claras para mejorar.
            </p>
            <div className="row">
              <Link className="btn btn-primary btn-lg" to={ROUTES.register}>Empezar ahora</Link>
              <Link className="btn btn-lg" to={ROUTES.login}>Ya tengo cuenta</Link>
            </div>
          </div>
          <div className="card hero-sample">
            <RadarChart
              labels={DIMENSIONS.map((d) => d.label)}
              series={[{ name: "Ejemplo", values: [82, 74, 90, 68, 77, 61] }]}
              title="Ejemplo ilustrativo de perfil por dimensión"
            />
            <p className="muted center">Ejemplo ilustrativo, no es un repositorio real.</p>
          </div>
        </div>
      </section>

      <section className="container section">
        <h2 className="section-title">Qué obtienes</h2>
        <div className="grid-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card stack-sm">
              <h3>{feature.title}</h3>
              <p className="muted">{feature.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="container section">
        <h2 className="section-title">Cómo funciona</h2>
        <ol className="how">
          {STEPS.map((step, index) => (
            <li key={step}>
              <span className="how-num" aria-hidden="true">{index + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </section>
    </PublicShell>
  );
}
