"use client";

import Link from "next/link";
import { useLanguage } from "@/hooks/use-language";

/** Any address the app has no page for. Same look as app/error.tsx. */
export default function NotFound() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="text-center max-w-md">
        <h1 dir="auto" className="text-3xl font-bold text-foreground mb-2">{t("app.notFound.title")}</h1>
        <p dir="auto" className="text-muted-foreground mb-6">{t("app.notFound.body")}</p>
        <Link
          href="/orders"
          className="inline-flex items-center gap-2 px-6 py-2 rounded-xl bg-primary text-primary-foreground font-medium hover:bg-primary/90 transition"
        >
          {t("app.notFound.home")}
        </Link>
      </div>
    </div>
  );
}
