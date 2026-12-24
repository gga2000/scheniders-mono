"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";
import { reportError } from "@/lib/report-error";

export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  /** Fetches the page from the server again. `reset` only redraws what the
   *  browser already has, so after a server failure it did nothing. */
  retry: () => void;
}) {
  useEffect(() => {
    reportError(error, "dashboard-error");
  }, [error]);

  return (
    <div role="alert" className="p-4 md:p-6 flex items-center justify-center min-h-[60vh]">
      <div className="text-center space-y-4 max-w-md">
        <div className="w-16 h-16 rounded-2xl bg-red-500/5 border border-red-200 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-8 h-8 text-[var(--ink-red)]" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-foreground">This page stopped working</h2>
          <p className="text-sm text-foreground-muted mt-2">
            The error was reported. Try again.
          </p>
        </div>
        <button
          type="button"
          onClick={retry}
          className="px-4 py-2 rounded-xl bg-[#1E1E1E] text-white text-sm font-semibold hover:bg-[#2D2D2D] dark:bg-white dark:text-[#1E1E1E] dark:hover:bg-white/90 transition-all"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
