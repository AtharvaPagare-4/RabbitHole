import React from 'react';
import { AlertTriangle, RotateCcw, ArrowLeft } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
  onResetToBoard?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentionally suppress raw stack traces in production UI
  }

  private handleRetry = () => {
    this.setState({ hasError: false });
  };

  private handleReturn = () => {
    this.setState({ hasError: false });
    this.props.onResetToBoard?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="min-h-[320px] w-full flex items-center justify-center p-6 bg-[#0D0F12] text-[#F4F1EA]"
        >
          <div className="max-w-md w-full rounded-xl border border-white/10 bg-[#15181E] p-6 shadow-xl">
            <div className="flex items-center gap-3 mb-3 text-[#E58E84]">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#F4F1EA]">
                Something went wrong in this view
              </h2>
            </div>
            <p className="text-sm text-[#A6A29A] leading-relaxed mb-5">
              Your investigation data is safe. You can try reloading this view or return to the main board.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#D99B26] text-[#0D0F12] text-sm font-semibold hover:bg-[#E4AC3E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                Try again
              </button>
              {this.props.onResetToBoard && (
                <button
                  type="button"
                  onClick={this.handleReturn}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/15 bg-white/5 text-[#F4F1EA] text-sm font-medium hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                  Return to board
                </button>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
