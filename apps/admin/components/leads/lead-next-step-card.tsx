"use client";

import { useState } from "react";
import { toast } from "sonner";
import { AlarmClock, CalendarPlus, Check, Clock } from "lucide-react";
import { IconTile, Panel } from "@/components/shared/kit";
import { dayTimeWords, nextFollowUp } from "@/components/leads/lead-next-step";
import { LeadNextStepForm } from "@/components/leads/lead-next-step-form";
import { useCompleteFollowUp } from "@/hooks/use-lead-follow-ups";
import { cn } from "@/lib/utils";
import type { LeadFollowUp } from "@/types/leads";

const MAIN =
  "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#1E1E1E] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] disabled:cursor-wait disabled:opacity-60 dark:bg-white dark:text-[#1E1E1E]";

interface LeadNextStepCardProps {
  leadId: string;
  followUps: readonly LeadFollowUp[];
  /** Opens the tab that holds every follow-up. */
  onSeeAll: () => void;
}

/**
 * The lead's next step: the open follow-up that comes first, red once its time
 * has passed, or a prompt to set one. "Done, set the next" marks it done and
 * asks for the one after it; a refusal changes nothing.
 */
export function LeadNextStepCard({ leadId, followUps, onSeeAll }: LeadNextStepCardProps) {
  const complete = useCompleteFollowUp();
  const [form, setForm] = useState<"closed" | "new" | "after-done">("closed");
  // Marked done here: the page's next read says the same a moment later.
  const [doneId, setDoneId] = useState<string | null>(null);
  const { next, more } = nextFollowUp(followUps.filter((step) => step.id !== doneId));
  const now = new Date();
  const overdue = next !== null && Date.parse(next.scheduled_at) < now.getTime();

  const markDone = (step: LeadFollowUp) =>
    complete.mutate(
      { leadId, followUpId: step.id },
      {
        onSuccess: () => {
          setDoneId(step.id);
          setForm("after-done");
        },
        onError: (error) => toast.error(error.message),
      },
    );

  const seeAll = followUps.length > 0 && (
    <button type="button" onClick={onSeeAll} className="text-[13px] font-semibold text-foreground/70 underline-offset-2 hover:text-foreground hover:underline">
      {form === "closed" && more > 0 ? `${more} more planned` : "All follow-ups"}
    </button>
  );

  if (form !== "closed") {
    return (
      <Panel title={form === "after-done" ? "Done. What is next?" : "Set the next step"} aside={seeAll} className="flex flex-col">
        {next && (
          <p className="name-dir -mt-1 mb-2 truncate text-[13px] text-foreground/70" title={next.title}>
            Already planned: {next.title}, {dayTimeWords(next.scheduled_at, now)}
          </p>
        )}
        <LeadNextStepForm leadId={leadId} onClose={() => setForm("closed")} />
      </Panel>
    );
  }

  return (
    <Panel title="Next step" aside={seeAll} className="flex flex-col">
      {next ? (
        <>
          <div className="mb-4 flex items-start gap-3">
            <IconTile icon={overdue ? AlarmClock : Clock} tone={overdue ? "red" : "amber"} />
            <div className="min-w-0 flex-1">
              <p className="name-dir truncate text-[15px] font-semibold text-foreground" title={next.title}>
                {next.title}
              </p>
              <p className={cn("text-[13px] font-semibold tabular-nums", overdue ? "text-[var(--ink-red)]" : "text-foreground/80")}>
                {overdue ? "Overdue: " : ""}
                {dayTimeWords(next.scheduled_at, now)}
                {next.assigned_user && (
                  <span className="font-normal text-foreground/70"> · {next.assigned_user.display_name ?? next.assigned_user.email}</span>
                )}
              </p>
              {next.description && (
                <p className="name-dir mt-1 line-clamp-2 text-[13px] text-foreground/70" title={next.description}>
                  {next.description}
                </p>
              )}
            </div>
          </div>
          <button type="button" onClick={() => markDone(next)} disabled={complete.isPending} className={cn(MAIN, "mt-auto w-full")}>
            <Check className="h-4 w-4" aria-hidden />
            {complete.isPending ? "Saving..." : "Done, set the next"}
          </button>
        </>
      ) : (
        <>
          <div className="mb-4 flex items-start gap-3">
            <IconTile icon={CalendarPlus} tone="amber" />
            <div className="min-w-0">
              <p className="text-[15px] font-semibold text-foreground">No next step</p>
              <p className="text-[13px] text-foreground/70">Nobody is due to contact this lead. Set a day so it is not forgotten.</p>
            </div>
          </div>
          <button type="button" onClick={() => setForm("new")} className={cn(MAIN, "mt-auto w-full")}>
            <CalendarPlus className="h-4 w-4" aria-hidden />
            Set the next step
          </button>
        </>
      )}
    </Panel>
  );
}
