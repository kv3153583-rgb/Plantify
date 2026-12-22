import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('PLANTIFY ErrorBoundary caught:', error, errorInfo);
  }

  handleReload = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      let friendly = this.state.errorMessage;
      try {
        const parsed = JSON.parse(this.state.errorMessage);
        if (parsed && parsed.error) {
          friendly = `Database access issue: ${parsed.error}`;
        }
      } catch {
        // leave as plain message
      }

      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F2F7F1] dark:bg-[#0F1411] p-6">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#161E19] border border-[#D9E5D6] dark:border-[#2B3830] p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display text-2xl font-semibold text-[#242824] dark:text-[#EDF3EE]">
              Something interrupted your session
            </h1>
            <p className="mt-2 text-sm text-[#556055] dark:text-[#A3B3A7] break-words">
              {friendly}
            </p>
            <button
              onClick={this.handleReload}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#174E38] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#113C2B] transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              Reload Plantify
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
