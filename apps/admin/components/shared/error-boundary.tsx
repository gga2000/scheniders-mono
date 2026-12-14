"use client";

import { Component, type ReactNode, type ErrorInfo } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import type { ConsoleLang } from "@/lib/console-lang";
import { reportError } from "@/lib/report-error";

interface ErrorBoundaryProps {
  children: ReactNode;
  /** Optional fallback component name for the error message */
  name?: string;
  /** Words of the fallback: English unless the page offers Arabic. Only the screen words; the report keeps `name`. */
  lang?: ConsoleLang;
  /** The part's name in Arabic, for the fallback line. */
  nameAr?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportError(error, this.props.name ?? "section", { componentStack: info.componentStack });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.children !== this.props.children && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="pastel-card p-6 flex flex-col items-center justify-center text-center min-h-[120px]">
          <AlertTriangle className="w-6 h-6 text-[var(--ink-amber)] mb-2" />
          <p className="text-sm font-semibold text-foreground/70">
            {this.props.lang === "ar"
              ? this.props.nameAr
                ? `ما كدرنا نحمّل ${this.props.nameAr}`
                : "صار خلل"
              : this.props.name
                ? `${this.props.name} failed to load`
                : "Something went wrong"}
          </p>
          <p className="text-xs text-foreground/70 mt-1 max-w-xs">
            {this.props.lang === "ar" ? "الخلل انبلّغ عنه." : "The error was reported."}
          </p>
          <button
            onClick={this.handleRetry}
            className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold text-foreground/70 hover:text-foreground border border-[var(--card-border)] hover:border-foreground/30 transition-all flex items-center gap-1"
          >
            <RefreshCw className="w-3 h-3" />
            {this.props.lang === "ar" ? "جرّب مرة ثانية" : "Retry"}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
