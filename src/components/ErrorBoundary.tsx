import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

/**
 * Catches unexpected render errors and shows a calm recovery screen instead of
 * a blank page. Saved progress stays in localStorage and is not touched.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Unknown error',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep a short trace in the console for support. No data is sent anywhere.
    console.error('En Passant recovered from a render error:', error, info.componentStack);
  }

  private reload = (): void => {
    window.location.reload();
  };

  private goHome = (): void => {
    window.location.hash = '#/dashboard';
    this.setState({ hasError: false, message: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="error-screen" role="alert">
        <div className="error-screen__card">
          <span className="error-screen__icon" aria-hidden="true">
            <AlertTriangle size={26} />
          </span>
          <span className="eyebrow">Something went wrong</span>
          <h1>This page hit a snag.</h1>
          <p>
            Your saved games and progress are safe on this device. Reload the page, or return to the
            dashboard and try again.
          </p>
          {this.state.message && <code className="error-screen__detail">{this.state.message}</code>}
          <div className="error-screen__actions">
            <button type="button" className="btn btn--lime" onClick={this.reload}>
              <RefreshCw size={16} /> Reload app
            </button>
            <button type="button" className="btn btn--ghost" onClick={this.goHome}>
              Go to dashboard
            </button>
          </div>
        </div>
      </main>
    );
  }
}
