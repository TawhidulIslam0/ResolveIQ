import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('ResolveIQ interface render failed', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <main className="not-found" role="alert">
          <div className="eyebrow">VIEW ERROR</div>
          <h1>This view could not be displayed.</h1>
          <p>Reload the page to retry. Your in-memory session will need to sign in again.</p>
          <button className="button button-primary" onClick={() => window.location.reload()} type="button">Reload ResolveIQ</button>
        </main>
      );
    }
    return this.props.children;
  }
}
