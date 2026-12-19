import { Component } from "react";

/** A crash in one screen must not leave the whole app blank. */
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // The details only go to the console; the user sees a generic message.
    console.error("UI error:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <main className="container narrow">
        <div className="card stack-sm" role="alert">
          <h1>Algo salió mal</h1>
          <p className="muted">Ocurrió un error inesperado al mostrar esta pantalla. Tus datos no se perdieron.</p>
          <p>
            <a className="btn btn-primary" href="/">Volver al inicio</a>
          </p>
        </div>
      </main>
    );
  }
}
