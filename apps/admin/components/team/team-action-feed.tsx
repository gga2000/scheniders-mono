"use client";

import { useMemo } from "react";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StaffAction } from "@/types/leads";
import { EmptyState, TONE } from "@/components/shared/kit";
import { stepTone } from "@/lib/activity-kinds";
import { dayOf } from "@/lib/baghdad-day";
import { formatDay, formatTime } from "@/lib/format";

/** The steps under their Baghdad day, in the order they came (newest first). */
function byDay(actions: StaffAction[]): { day: string; steps: StaffAction[] }[] {
  const days: { day: string; steps: StaffAction[] }[] = [];
  for (const step of actions) {
    const day = dayOf(step.created_at);
    const last = days.at(-1);
    if (last?.day === day) last.steps.push(step);
    else days.push({ day, steps: [step] });
  }
  return days;
}

/** What one team member did, day by day. */
export function TeamActionFeed({ actions }: { actions: StaffAction[] }) {
  const days = useMemo(() => byDay(actions), [actions]);

  if (days.length === 0) {
    return (
      <section className="pastel-card">
        <EmptyState icon={Inbox} title="No steps yet">
          What this person does in the console shows here.
        </EmptyState>
      </section>
    );
  }

  return (
    <div className="pastel-card overflow-hidden">
      {days.map(({ day, steps }) => (
        <section key={day} aria-label={formatDay(steps[0].created_at)}>
          <h2 className="border-b border-[var(--card-border)] bg-foreground/[0.03] px-5 py-2 text-[13px] font-semibold text-foreground/80">
            {formatDay(steps[0].created_at)}
          </h2>
          <ul>
            {steps.map((step) => (
              <li key={step.id} className="grid grid-cols-[2.75rem_auto_minmax(0,1.6fr)_minmax(0,1fr)] items-baseline gap-3 border-b border-[var(--card-border)] px-5 py-2.5">
                <span className="w-11 shrink-0 text-[13px] tabular-nums text-foreground/70">{formatTime(step.created_at)}</span>
                <span className={cn("h-2 w-2 shrink-0 self-center rounded-full", TONE[stepTone(step.action, null)].solid)} aria-hidden="true" />
                <p className="name-dir min-w-0 text-sm text-foreground">{step.text}</p>
                <StepShop step={step} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** The shop a step was about, as a link. A deleted shop has no page, and "Deleted shop #100171" already says which. */
function StepShop({ step }: { step: StaffAction }) {
  if (!step.shop) return null;
  if (step.shop.name === null) {
    return step.action === "delete_shop" ? null : <span className="shrink-0 text-[13px] text-foreground/70">Deleted shop</span>;
  }
  return (
    <Link
      href={`/merchants/${step.shop.id}`}
      title={step.shop.name}
      className="name-dir block min-w-0 truncate text-[13px] font-semibold text-foreground underline-offset-2 hover:underline"
    >
      {step.shop.name}
    </Link>
  );
}
