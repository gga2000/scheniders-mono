"use client";

import { Check } from "lucide-react";
import { EmptyState, SkeletonRows } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { BellList } from "./bell-list";
import type { BellWaiting } from "./use-bell-waiting";

/** The bell's first tab: what this login has to do, each with the way to it. */
export function WaitingTab({ waiting, onLeave }: { waiting: BellWaiting; onLeave: () => void }) {
  const t = useT();
  const rows = waiting.rows.filter((row) => row.mine);
  const failures = waiting.failures.filter((failure) => failure.mine);
  return (
    <>
      <BellList rows={rows} failures={failures} onLeave={onLeave} />
      {waiting.pending ? (
        <div className="p-4">
          <p className="sr-only">{t("Loading...", "دا نحمّل…")}</p>
          <SkeletonRows count={rows.length + failures.length > 0 ? 1 : 3} row="h-12" />
        </div>
      ) : (
        rows.length + failures.length === 0 && (
          <EmptyState icon={Check} title={t("Nothing waits for you", "ماكو شي ينتظرك")}>
            {t("Receipts, chats, late calls and tasks show here when they come.", "الوصولات والمحادثات والاتصالات المتأخرة والشغلات تطلع هنا من تجي.")}
          </EmptyState>
        )
      )}
    </>
  );
}
