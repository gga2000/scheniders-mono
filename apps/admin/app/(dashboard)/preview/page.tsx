"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { FlaskConical } from "lucide-react";
import { EmptyState, PageHead, ToneChip } from "@/components/shared/kit";
import { PREVIEW_SCREENS } from "@/components/preview/screens";
import { useAdminAuth, useCan } from "@/hooks/use-admin-auth";
import { cn } from "@/lib/utils";

/**
 * «Previews» (build plan base, 16 Dec): every new screen drawn by its real
 * view with invented data, before it goes live. Super admins only, like
 * the settings they judge. Reached from Settings and by the link a build
 * thread sends.
 */
export default function PreviewPage() {
  return (
    <Suspense>
      <Previews />
    </Suspense>
  );
}

function Previews() {
  const can = useCan();
  const { role } = useAdminAuth();
  const asked = useSearchParams().get("screen");
  const screen = PREVIEW_SCREENS.find((s) => s.key === asked) ?? PREVIEW_SCREENS[0];

  // The role is read after the page: say nothing until it is known.
  if (role === null) return null;
  if (!can("update_settings")) {
    return (
      <div className="p-4 md:p-6">
        <EmptyState icon={FlaskConical} title="Previews are for super admins">
          New screens are shown here with invented numbers before they go live.
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-5 p-4 md:p-6">
      <PageHead title="Previews" note="Screens drawn with invented numbers. Nothing here is real.">
        <ToneChip tone="amber">Sample data</ToneChip>
      </PageHead>
      <nav aria-label="Screens" className="flex flex-wrap gap-2">
        {PREVIEW_SCREENS.map((s) => (
          <Link
            key={s.key}
            href={`/preview?screen=${s.key}`}
            className={cn(
              "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
              s.key === screen?.key
                ? "border-[#1E1E1E] bg-[#1E1E1E] text-white dark:border-white dark:bg-white dark:text-[#1E1E1E]"
                : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground/80 hover:text-foreground",
            )}
          >
            {s.title}
          </Link>
        ))}
      </nav>
      {screen && (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <ToneChip tone={screen.page ? "grey" : "blue"}>{screen.page ? "Live" : "Only here"}</ToneChip>
            <p className="text-[13px] text-foreground/70">
              {screen.note}
              {screen.page && (
                <>
                  {" "}
                  <Link href={screen.page} className="font-semibold text-foreground underline underline-offset-2">
                    Open the real page
                  </Link>
                </>
              )}
            </p>
          </div>
          <div className="rounded-[32px] border border-dashed border-[var(--card-border)] p-4 md:p-5">{screen.render()}</div>
        </>
      )}
    </div>
  );
}
