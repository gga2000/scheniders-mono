"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  /** Re-fetches the page from the server, then re-renders it. `reset` only
   *  re-renders what the browser already has, so after a server-side failure
   *  (a store lookup that timed out) the button did nothing. */
  retry: () => void;
}) {
  useEffect(() => {
    // Imported here, not at the top: a static import would put the whole SDK
    // in every page's bundle. Same module instance instrumentation-client inits.
    void import("@/lib/sentry-browser").then((Sentry) =>
      Sentry.captureException(error, { tags: { boundary: "app-error" } }),
    );
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-zinc-50 px-4">
      <div className="text-center max-w-md">
        <h1 className="text-4xl font-bold text-zinc-900 mb-2">صار خطأ</h1>
        <p className="text-zinc-600 mb-6">ما كدرنا نفتح هاي الصفحة. جرّب مرة ثانية.</p>
        <button
          onClick={retry}
          className="inline-block bg-brand-primary text-white px-6 py-2 rounded-lg font-medium hover:opacity-90"
        >
          جرّب مرة ثانية
        </button>
      </div>
    </main>
  );
}
