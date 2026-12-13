import React from 'react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#E7DCCB] p-6">
          <div className="w-full max-w-md rounded-xl border border-[#C9B8A0] bg-[#F1E8DA] p-6">
            <h1 className="text-lg font-semibold text-[#231B14]">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-[#4E4034]">
              TaxCalc encountered an error while syncing or rendering your data.
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-4 rounded-lg bg-[#0F5C52] px-4 py-2 text-sm font-medium text-[#F5EFE6] hover:bg-[#0B463E]"
            >
              Try Again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
