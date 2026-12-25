"use client";

import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { dayTimeWords, dayWords, nextStepPicks } from "@/components/leads/lead-next-step";
import { useCreateFollowUp } from "@/hooks/use-lead-follow-ups";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { baghdadWallTime } from "@/lib/baghdad-day";
import { cn } from "@/lib/utils";

const FIELD =
  "w-full rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40 disabled:cursor-wait disabled:opacity-60";
/** The step most leads need next; staff type over it. */
const USUAL_STEP = "Call back";

/**
 * The next step for a lead: what, and when. It opens filled with the usual
 * step on the next working morning, so one press saves it. It closes once the
 * page shows the new step, never on the old one.
 */
export function LeadNextStepForm({ leadId, onClose }: { leadId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const create = useCreateFollowUp();
  const [now] = useState(() => new Date());
  const picks = nextStepPicks(now);
  const [title, setTitle] = useState(USUAL_STEP);
  const [note, setNote] = useState("");
  const [when, setWhen] = useState(picks[0]);
  const [saving, setSaving] = useState(false);
  useLeaveGuard(title.trim() !== USUAL_STEP || note.trim() !== "" || when !== picks[0]);

  const at = baghdadWallTime(when);
  const past = at !== null && Date.parse(at) < now.getTime();
  const ready = title.trim() !== "" && at !== null && !past;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!ready || at === null || saving) return;
    setSaving(true);
    try {
      await create.mutateAsync({ leadId, title: title.trim(), description: note.trim() || undefined, scheduled_at: at });
      await queryClient.invalidateQueries({ queryKey: ["lead", leadId] });
      toast.success(`Next step set: ${dayTimeWords(at, now)}.`);
      onClose();
    } catch (error) {
      // What was typed stays in the form; the line under it says why.
      setSaving(false);
      if (!(error instanceof Error)) throw error;
    }
  }

  return (
    <form onSubmit={save} aria-label="Set the next step">
      <fieldset disabled={saving} className="grid min-w-0 gap-2">
        <input
          type="text"
          aria-label="Next step"
          placeholder="What is next?"
          value={title}
          maxLength={200}
          autoFocus
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => setTitle(event.target.value)}
          className={cn(FIELD, "name-dir font-semibold")}
        />
        <div className="flex flex-wrap items-center gap-1.5">
          {picks.map((pick) => {
            const instant = baghdadWallTime(pick);
            return (
              instant && (
                <button
                  key={pick}
                  type="button"
                  aria-pressed={when === pick}
                  onClick={() => setWhen(pick)}
                  className={cn(
                    "h-9 rounded-lg px-2.5 text-[13px] font-semibold transition-colors",
                    when === pick ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
                  )}
                >
                  {dayWords(instant, now)}
                </button>
              )
            );
          })}
          <input
            type="datetime-local"
            aria-label="When, in Baghdad time"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            className={cn(FIELD, "h-9 w-auto min-w-0 flex-1 basis-[190px] py-1.5 tabular-nums")}
          />
        </div>
        <input
          type="text"
          aria-label="Note for the next step"
          placeholder="Note (optional)"
          value={note}
          maxLength={2000}
          onChange={(event) => setNote(event.target.value)}
          className={cn(FIELD, "name-dir")}
        />
        {past && <p className="text-[13px] text-[var(--ink-red)]">That time has passed. Pick a later one.</p>}
        {create.error && !saving && (
          <p role="alert" className="text-[13px] font-medium text-[var(--ink-red)]">
            {create.error.message}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={!ready}
            className="h-10 flex-1 rounded-xl bg-[#1E1E1E] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-[#1E1E1E]"
          >
            {saving ? "Saving..." : "Save the next step"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-xl border border-[var(--card-border)] px-4 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/5"
          >
            Not now
          </button>
        </div>
      </fieldset>
    </form>
  );
}
