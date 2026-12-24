"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Flag, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { ErrorLine } from "@/components/merchants/detail/action-ui";
import { MY_WORK_KEY } from "@/hooks/use-my-work";
import { useT } from "@/lib/console-lang";
import { formatDayTime } from "@/lib/format";
import { sendStep } from "@/lib/send-json";
import { baghdadInputToIso, callBackPicks, isoToBaghdadInput } from "@/lib/shop-window-facts";
import { TASK_NOTE_MAX, TASK_TITLE_MAX, type GiveTask } from "@/lib/staff-tasks";
import { cn } from "@/lib/utils";

type When = "none" | "hour" | "tomorrow" | "own";

const WHEN: ReadonlyArray<{ value: Exclude<When, "own">; en: string; ar: string }> = [
  { value: "none", en: "No time", ar: "بلا وقت" },
  { value: "hour", en: "In an hour", ar: "بعد ساعة" },
  { value: "tomorrow", en: "Tomorrow 10:00", ar: "باچر 10:00" },
];

export interface GiveTaskPerson {
  id: string;
  name: string;
}

interface GiveTaskDialogProps {
  /** Who it is for; the dialog lets Ali change it. Null closes the dialog. */
  personId: string | null;
  people: GiveTaskPerson[];
  onClose: () => void;
}

/**
 * Give someone a task (My work round 2, Ali 16 Dec 2026): who, what, a note
 * and an optional time. It goes on top of their My work in gold, marked
 * "from Ali", and their phone rings when it has the alerts on.
 */
export function GiveTaskDialog({ personId, people, onClose }: GiveTaskDialogProps) {
  const t = useT();
  return (
    <Dialog open={personId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-[480px] md:max-w-[480px]">
        <DialogTitle className="flex items-center gap-2 text-[17px]">
          <Flag className="h-4 w-4 text-amber-600" aria-hidden="true" />
          {t("Give a task", "انطي شغلة")}
        </DialogTitle>
        <DialogDescription className="text-[13px] text-foreground/70">
          {t("It shows on top of their list, marked from you, until they tick it off.", "تطلع فوق قائمته، مكتوب عليها منك، لحد ما يشطبها.")}
        </DialogDescription>
        {personId !== null && <GiveTaskForm key={personId} firstPerson={personId} people={people} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function GiveTaskForm({ firstPerson, people, onDone }: { firstPerson: string; people: GiveTaskPerson[]; onDone: () => void }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [to, setTo] = useState(firstPerson);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [when, setWhen] = useState<When>("none");
  const [own, setOwn] = useState("");
  const [now] = useState(() => new Date());
  const picks = callBackPicks(now);
  const dueAt =
    when === "hour" ? picks.hour.toISOString() : when === "tomorrow" ? picks.tomorrow.toISOString() : when === "own" ? baghdadInputToIso(own) : null;
  const ready = title.trim().length > 0 && (when !== "own" || dueAt !== null);
  const name = people.find((p) => p.id === to)?.name ?? "";

  const give = useMutation({
    mutationFn: (body: GiveTask) => sendStep("/api/staff-tasks", body, "POST", undefined, t("The task was not saved.", "الشغلة ما انحفظت.")),
    onSuccess: () => {
      toast.success(t(`Task given to ${name}`, `انطيت الشغلة لـ ${name}`));
      void queryClient.invalidateQueries({ queryKey: MY_WORK_KEY });
      onDone();
    },
  });

  const field =
    "w-full rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[14px] text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40";

  return (
    <form
      className="mt-2 grid gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready || give.isPending) return;
        give.mutate({ to, title: title.trim(), note: note.trim() || null, due_at: dueAt });
      }}
    >
      <fieldset disabled={give.isPending} className="grid min-w-0 gap-3">
        <label className="grid gap-1 text-[13px] font-semibold text-foreground/80">
          {t("For", "لمنو")}
          <select value={to} onChange={(e) => setTo(e.target.value)} className={field}>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[13px] font-semibold text-foreground/80">
          {t("The task", "الشغلة")}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={TASK_TITLE_MAX}
            placeholder={t("Call Lamsa about renewing", "اتصل بلمسة عن التجديد")}
            className={field}
            autoFocus
          />
        </label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={TASK_NOTE_MAX}
          rows={2}
          placeholder={t("More words (optional)", "تفاصيل (اختياري)")}
          aria-label={t("Note", "ملاحظة")}
          className={cn(field, "resize-none text-[13px]")}
        />
        <div className="grid gap-1.5">
          <span className="text-[13px] font-semibold text-foreground/80">{t("By when", "لحد شوكت")}</span>
          <div className="flex flex-wrap gap-1.5">
            {WHEN.map((w) => (
              <button
                key={w.value}
                type="button"
                aria-pressed={when === w.value}
                onClick={() => setWhen(w.value)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
                  when === w.value ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
                )}
              >
                {t(w.en, w.ar)}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={when === "own"}
              onClick={() => {
                setWhen("own");
                if (!own) setOwn(isoToBaghdadInput(picks.tomorrow));
              }}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
                when === "own" ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
              )}
            >
              {t("Pick a time", "اختار وكت")}
            </button>
          </div>
          {when === "own" && (
            <input
              type="datetime-local"
              value={own}
              min={isoToBaghdadInput(now)}
              onChange={(e) => setOwn(e.target.value)}
              aria-label={t("By, Baghdad time", "لحد، بتوقيت بغداد")}
              className={cn(field, "text-[13px] tabular-nums")}
            />
          )}
          {dueAt && (
            <p className="text-[13px] text-foreground/70">
              {t(`By ${formatDayTime(dueAt, now)}`, `لحد ${formatDayTime(dueAt, now, "ar")}`)}
            </p>
          )}
        </div>
      </fieldset>
      <ErrorLine error={give.error} />
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onDone} disabled={give.isPending} className="h-10 rounded-xl px-4 text-[14px] font-semibold text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground">
          {t("Cancel", "إلغاء")}
        </button>
        <button
          type="submit"
          disabled={!ready || give.isPending}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[#1E1E1E] px-4 text-[14px] font-semibold text-white transition-colors hover:bg-[#2D2D2D] disabled:bg-foreground/10 disabled:text-foreground/60 dark:bg-white dark:text-[#1E1E1E] dark:disabled:bg-foreground/10 dark:disabled:text-foreground/60"
        >
          {give.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {name ? t(`Give it to ${name}`, `انطيها لـ ${name}`) : t("Give it", "انطيها")}
        </button>
      </div>
    </form>
  );
}
