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
          // A script the connection dropped is only fetched again by a real
          // reload; re-rendering would ask for the same failed module.
          onClick={() => (error.name === "ChunkLoadError" ? window.location.reload() : retry())}
          className="inline-flex min-h-12 items-center rounded-lg bg-zinc-900 px-8 font-medium text-white hover:bg-zinc-800"
        >
          جرّب مرة ثانية
        </button>
      </div>
    </main>
  );
}
