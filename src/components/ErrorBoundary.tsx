import { Component, type ReactNode } from 'react';
import { reportError } from '../lib/errorReport';

/** Evita la pantalla en blanco: si algo falla al mostrar una pantalla, lo reporta y ofrece recargar. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    reportError(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="error-screen" role="alert">
        <div className="card stack-sm" style={{ textAlign: 'center', maxWidth: 340 }}>
          <h1 className="h2" style={{ margin: 0 }}>Algo salió mal</h1>
          <p className="subtext" style={{ margin: 0 }}>El error quedó registrado. Recarga la página para continuar.</p>
          <button type="button" className="btn btn-primary btn-full" onClick={() => location.reload()}>Recargar</button>
        </div>
      </div>
    );
  }
}
