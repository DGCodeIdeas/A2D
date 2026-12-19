"use client";

import React from "react";
import { RotateCcw } from "lucide-react";

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class StudioErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || "An unexpected workspace error occurred.",
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-screen bg-[var(--md-surface)] text-[var(--md-on-surface)] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[var(--md-surface-container)] border border-[var(--md-outline-variant)] rounded-[28px] p-6 space-y-4 shadow-lg">
            <h2 className="text-base font-display font-semibold text-[var(--md-on-surface)]">
              Workspace Recovery
            </h2>
            <p className="text-sm text-[var(--md-on-surface-variant)] break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: "" });
                window.location.reload();
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-5 rounded-full bg-[var(--md-primary)] text-[var(--md-on-primary)] text-xs font-semibold hover:opacity-95 transition-opacity cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reload Aether2D Studio</span>
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
