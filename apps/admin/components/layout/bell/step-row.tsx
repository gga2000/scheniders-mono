"use client";

import Link from "next/link";
import { AlertTriangle, Bell, Building2, Check, Clock, Wallet, type LucideIcon } from "lucide-react";
import type { RecentStep } from "@/hooks/use-recent-steps";
import { activityKind } from "@/lib/activity-kinds";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatWhen } from "@/lib/format";
import { whoWords } from "@/lib/shop-timeline";
import { staffActionText } from "@/lib/staff-actions";
import { staffStepTextAr } from "@/lib/staff-step-words-ar";
import { cn } from "@/lib/utils";

// Icon and tint per kind of step (lib/activity-kinds), keyed on the names the
// console writes; the words come from staffActionText, as on the Team page.
const FREE_TIME = new Set(["extend_trial", "extend_subscription", "convert_trial"]);
const STOPPED = new Set(["suspended", "cancelled", "limited"]);

function stepMark({ action, details }: RecentStep): { icon: LucideIcon; ink: string } {
  if (action === "status_change") {
    if (typeof details?.status === "string" && STOPPED.has(details.status)) return { icon: AlertTriangle, ink: "text-[var(--ink-red)]" };
    if (details?.status === "active") return { icon: Check, ink: "text-[var(--ink-green)]" };
  }
  if (FREE_TIME.has(action)) return { icon: Clock, ink: "text-[var(--ink-amber)]" };
  switch (activityKind(action)) {
    case "money":
      return { icon: Wallet, ink: "text-[var(--ink-green)]" };
    case "shop":
      return { icon: Building2, ink: "text-[var(--ink-blue)]" };
    case "notes":
      return { icon: Building2, ink: "text-foreground/70" };
    default:
      return { icon: Bell, ink: "text-foreground/70" };
  }
}

/** One step a staff member took: who, what, which shop and when, with a dot while it is new to the reader. */
export function StepRow({ step, isNew, onLeave }: { step: RecentStep; isNew: boolean; onLeave: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
  const { icon: Icon, ink } = stepMark(step);
  const row = (
    <>
      <Icon className={cn("mt-[3px] h-4 w-4 shrink-0", ink)} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-foreground">
          {step.actor && <span className="font-semibold">{whoWords(step.actor, lang)} · </span>}
          {lang === "ar" ? staffStepTextAr(step.action, step.details) : staffActionText(step.action, step.details)}
        </p>
        <div className="mt-0.5 flex min-w-0 items-baseline gap-1.5 text-[13px] text-foreground/70">
          {/* The shop by name: the raw detail values read as ids and "[object Object]". */}
          {step.business_name && (
            <>
              <span className="name-dir min-w-0 truncate" title={step.business_name}>{step.business_name}</span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="name-dir shrink-0 tabular-nums">{formatWhen(step.created_at, new Date(), lang)}</span>
        </div>
      </div>
      {isNew && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" aria-label={t("New", "جديد")} role="img" />}
    </>
  );
  const rowClass = cn("flex items-start gap-3 px-4 py-2.5", isNew && "bg-foreground/[0.02]");

  // A deleted shop has no name and no page to open.
  return step.tenant_id && step.business_name ? (
    <Link href={`/merchants/${step.tenant_id}`} onClick={onLeave} className={cn(rowClass, "transition-colors hover:bg-foreground/[0.05]")}>
      {row}
    </Link>
  ) : (
    <div className={rowClass}>{row}</div>
  );
}
