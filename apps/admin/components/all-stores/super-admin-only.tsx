"use client";

import type { ReactNode } from "react";
import { PageHead } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { useAdminAuth, useCan } from "@/hooks/use-admin-auth";
import { ConsoleLangProvider, useMerchantsLang } from "@/lib/console-lang";
import { LoadFailure } from "@/lib/load-failure";

/**
 * The All stores pages open for super admins only (view_all_stores): every
 * shop's customers are on them. Another login gets the same words as on every
 * page it may not open, under the page's name, and no request is made; the
 * routes refuse it as well.
 */
export function SuperAdminOnly({ title, children }: { title: { en: string; ar: string }; children: ReactNode }) {
  const can = useCan();
  const { role } = useAdminAuth();
  const [lang] = useMerchantsLang();
  // The role is read after the page: say nothing until it is known.
  if (role === null) return null;
  if (!can("view_all_stores")) {
    const what = lang === "ar" ? "هاي الصفحة" : "this page";
    return (
      <ConsoleLangProvider lang={lang}>
        <div lang={lang} className="space-y-5 p-4 md:p-6">
          <PageHead title={title[lang]} />
          <LoadError what={what} error={new LoadFailure(403, what)} onRetry={() => undefined} />
        </div>
      </ConsoleLangProvider>
    );
  }
  return <>{children}</>;
}
