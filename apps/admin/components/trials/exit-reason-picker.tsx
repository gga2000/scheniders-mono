"use client";

import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DoorOpen, Loader2 } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { failureOf, sendJson } from "@/lib/send-json";
import {
  EXIT_REASONS,
  EXIT_REASON_LABEL,
  type ExitReason,
} from "@/lib/trial-numbers";
import { cn } from "@/lib/utils";

/** The queries a saved reason changes: the tracks (the row's line) and the numbers (the chart). */
export const TRIAL_TOOLS_KEY = ["admin", "trial-tools"] as const;

/**
 * "Why did it leave?" (idea 3): one reason from the short list and a note,
 * picked after the call. Picking again changes it. "Other" asks what it was.
 */
export function ExitReasonPicker({
  tenantId,
  shopName,
  current,
  compact = false,
}: {
  tenantId: string;
  shopName: string;
  current: ExitReason | null;
  compact?: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ExitReason | null>(current);
  const [note, setNote] = useState("");
  const queryClient = useQueryClient();

  const save = useMutation({
    mutationFn: async () => {
      const answer = await sendJson("/api/trials/exit-reason", {
        tenant_id: tenantId,
        reason,
        note: note.trim(),
      });
      if (!answer.ok)
        throw failureOf(
          answer.status,
          answer.data,
          t("Failed to save the reason", "السبب ما انحفظ"),
        );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TRIAL_TOOLS_KEY });
      setOpen(false);
    },
  });

  const needsNote = reason === "other" && note.trim().length === 0;

  return (
    // In a portal: the cards it sits on clip what spills out of them.
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
            current
              ? "border-[var(--card-border)] text-foreground/70 hover:bg-foreground/5"
              : "border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:border-amber-400/40 dark:bg-amber-400/10 dark:text-amber-200",
          )}
        >
          <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {compact
            ? t("Reason", "السبب")
            : current
              ? t("Change reason", "غيّر السبب")
              : t("Why did it leave?", "ليش طلع؟")}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          lang={lang}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label={t(`Why ${shopName} left`, `ليش ${shopName} طلع`)}
          className="z-50 w-[320px] rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] p-4 shadow-xl"
        >
          <p className="text-[13px] font-semibold text-foreground">
            {t(
              "Why did it leave? Ask on the call.",
              "ليش طلع؟ اسأله بالمكالمة.",
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup">
            {EXIT_REASONS.map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={reason === r}
                onClick={() => setReason(r)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors",
                  reason === r
                    ? "border-transparent bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]"
                    : "border-[var(--card-border)] text-foreground/75 hover:bg-foreground/5",
                )}
              >
                {EXIT_REASON_LABEL[r][lang]}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            rows={2}
            dir="auto"
            placeholder={
              reason === "other"
                ? t("What was it? (needed)", "شنو كان السبب؟ (لازم)")
                : t("A note (optional)", "ملاحظة (مو لازم)")
            }
            className="mt-3 w-full resize-none rounded-xl border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground placeholder:text-foreground/50 focus:outline-none focus:ring-2 focus:ring-foreground/20"
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            {save.isError && (
              <p className="text-[13px] text-[var(--ink-red)]">
                {save.error.message}
              </p>
            )}
            {!save.isError && (
              <p className="text-[13px] text-foreground/60">
                {t("Saved in the activity log", "ينحفظ بسجل النشاطات")}
              </p>
            )}
            <button
              type="button"
              disabled={!reason || needsNote || save.isPending}
              onClick={() => save.mutate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1E1E1E] px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white dark:text-[#1E1E1E]"
            >
              {save.isPending && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              )}
              {t("Save", "احفظ")}
            </button>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
