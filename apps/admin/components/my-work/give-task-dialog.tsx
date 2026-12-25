"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Flag, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@scheniders/ui/dialog";
import { FilterSelect } from "@/components/all-stores/parts";
import { ErrorLine } from "@/components/merchants/detail/action-ui";
import { MAIN_BUTTON } from "@/components/shared/kit";
import { ShopPicker, type PickedShop } from "@/components/shared/shop-picker";
import { MY_WORK_KEY } from "@/hooks/use-my-work";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDueTime } from "@/lib/format";
import { sendStep } from "@/lib/send-json";
import { baghdadInputToIso, callBackPicks, isoToBaghdadInput } from "@/lib/shop-window-facts";
import { repeatWords, WEEK_ORDER, WEEKDAYS, type AddRepeat, type RepeatEvery } from "@/lib/staff-repeats";
import { TASK_NOTE_MAX, TASK_TITLE_MAX, type GiveTask } from "@/lib/staff-tasks";
import { cn } from "@/lib/utils";
import { PickChip, PickRow } from "./pick-chip";

type When = "none" | "hour" | "tomorrow" | "own";

const WHEN: ReadonlyArray<{ value: Exclude<When, "own">; en: string; ar: string }> = [
  { value: "none", en: "No time", ar: "بلا وكت" },
  { value: "hour", en: "In an hour", ar: "بعد ساعة" },
  { value: "tomorrow", en: "Tomorrow 10:00", ar: "باجر 10:00" },
];

const EVERY: ReadonlyArray<{ value: RepeatEvery | "once"; en: string; ar: string }> = [
  { value: "once", en: "Once", ar: "مرة وحدة" },
  { value: "day", en: "Every day", ar: "كل يوم" },
  { value: "week", en: "Every week", ar: "كل أسبوع" },
  { value: "month", en: "Every month", ar: "كل شهر" },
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
 * and an optional time, or the days it comes back on (24 Dec). It goes on top
 * of their My work in gold, marked "from Ali", and their phone rings when it
 * has the alerts on.
 */
export function GiveTaskDialog({ personId, people, onClose }: GiveTaskDialogProps) {
  const t = useT();
  const lang = useConsoleLang();
  return (
    <Dialog open={personId !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent lang={lang} className="max-w-[500px] md:max-w-[500px]">
        <DialogTitle className="flex min-h-9 items-center gap-2 text-[17px]">
          <Flag className="h-4 w-4 text-amber-600" aria-hidden="true" />
          {t("Give a task", "انطي شغلة")}
        </DialogTitle>
        <DialogDescription className="text-[13px] text-foreground/70">
          {t("It shows on top of their list, marked from you, until they tick it off.", "تطلع فوق قائمته، مكتوب عليها منك، لحد ما يأشرها خلصت.")}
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
  const [every, setEvery] = useState<RepeatEvery | "once">("once");
  const [shop, setShop] = useState<PickedShop | null>(null);
  const [weekday, setWeekday] = useState(0);
  const [monthday, setMonthday] = useState(1);
  const [at, setAt] = useState("10:00");
  const lang = useConsoleLang();
  const [now] = useState(() => new Date());
  const picks = callBackPicks(now);
  const dueAt =
    when === "hour" ? picks.hour.toISOString() : when === "tomorrow" ? picks.tomorrow.toISOString() : when === "own" ? baghdadInputToIso(own) : null;
  const repeat =
    every === "once" ? null : { every, weekday: every === "week" ? weekday : null, monthday: every === "month" ? monthday : null, at };
  const name = people.find((p) => p.id === to)?.name ?? "";
  // What is still to fill in; the button says it while it waits.
  const missing =
    title.trim() === ""
      ? t("Write the task first", "اكتب الشغلة أول")
      : (repeat ? at === "" : when === "own" && dueAt === null)
        ? t("Pick the time first", "اختار الوكت أول")
        : null;

  const give = useMutation({
    mutationFn: (send: { url: "/api/staff-tasks"; body: GiveTask } | { url: "/api/staff-repeats"; body: AddRepeat }) =>
      sendStep(send.url, send.body, "POST", undefined, t("The task was not saved.", "الشغلة ما انحفظت.")),
    onSuccess: () => {
      toast.success(t(`Task given to ${name}`, `انطيت الشغلة لـ ${name}`));
      void queryClient.invalidateQueries({ queryKey: MY_WORK_KEY });
      onDone();
    },
  });

  const field =
    "w-full rounded-xl border border-[var(--card-border)] bg-transparent px-3 py-2.5 text-[14px] font-normal text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40";

  return (
    <form
      className="mt-4 grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (missing || give.isPending) return;
        const words = { to, title: title.trim(), note: note.trim() || null };
        give.mutate(repeat ? { url: "/api/staff-repeats", body: { ...words, ...repeat } } : { url: "/api/staff-tasks", body: { ...words, tenant_id: shop?.id ?? null, due_at: dueAt } });
      }}
    >
      <fieldset disabled={give.isPending} className="grid min-w-0 gap-4">
        <PickRow label={t("For", "لمنو")}>
          {people.map((p) => (
            <PickChip key={p.id} on={to === p.id} onClick={() => setTo(p.id)}>
              {p.name}
            </PickChip>
          ))}
        </PickRow>
        <div className="grid gap-2">
          <label className="grid gap-1.5 text-[13px] font-semibold text-foreground/80">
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
            placeholder={t("Details (optional)", "تفاصيل (اختياري)")}
            aria-label={t("Note", "ملاحظة")}
            className={cn(field, "resize-none")}
          />
        </div>
        <PickRow label={t("How often", "كل شكد")}>
          {EVERY.map((e) => (
            <PickChip key={e.value} on={every === e.value} onClick={() => setEvery(e.value)}>
              {t(e.en, e.ar)}
            </PickChip>
          ))}
        </PickRow>
        {repeat ? (
          <div className="grid gap-2">
            <PickRow label={every === "day" ? t("At what time", "الساعة بيش") : t("On which day, at what time", "يا يوم والساعة بيش")}>
              {every === "week" &&
                WEEK_ORDER.map((d) => (
                  <PickChip key={d} on={weekday === d} onClick={() => setWeekday(d)}>
                    {t(WEEKDAYS[d].en, WEEKDAYS[d].ar)}
                  </PickChip>
                ))}
              {every === "month" && (
                <FilterSelect label={t("Day of the month", "يوم بالشهر")} value={String(monthday)} onChange={(day) => setMonthday(Number(day))}>
                  {Array.from({ length: 31 }, (_, d) => d + 1).map((d) => (
                    <option key={d} value={d}>{d === 31 ? t("Last day", "آخر يوم") : t(`Day ${d}`, `يوم ${d}`)}</option>
                  ))}
                </FilterSelect>
              )}
              <input type="time" value={at} onChange={(e) => setAt(e.target.value)} aria-label={t("Time, Baghdad", "الوكت، بتوقيت بغداد")} className={cn(field, "h-9 w-auto rounded-lg py-0 text-xs font-semibold tabular-nums")} />
            </PickRow>
            {at !== "" && <p className="text-[13px] text-foreground/70">{t(`${repeatWords(repeat, lang)}, until you stop it.`, `${repeatWords(repeat, lang)}، لحد ما توكفها.`)}</p>}
          </div>
        ) : (
          <div className="grid gap-4">
            {/* A task that comes back has no shop: it is about the work, not one merchant. */}
            <div className="grid gap-1.5">
              <span className="text-[13px] font-semibold text-foreground/80">{t("Shop (optional)", "المتجر (اختياري)")}</span>
              <ShopPicker look="field" clearLabel={t("No shop", "بلا متجر")} picked={shop} onPick={setShop} onClear={() => setShop(null)} />
            </div>
            <div className="grid gap-2">
              <PickRow label={t("By when", "لحد شوكت")}>
                {WHEN.map((w) => (
                  <PickChip key={w.value} on={when === w.value} onClick={() => setWhen(w.value)}>
                    {t(w.en, w.ar)}
                  </PickChip>
                ))}
                <PickChip
                  on={when === "own"}
                  onClick={() => {
                    setWhen("own");
                    if (!own) setOwn(isoToBaghdadInput(picks.tomorrow));
                  }}
                >
                  {t("Pick a time", "اختار وكت")}
                </PickChip>
              </PickRow>
              {when === "own" && (
                <input
                  type="datetime-local"
                  value={own}
                  min={isoToBaghdadInput(now)}
                  onChange={(e) => setOwn(e.target.value)}
                  aria-label={t("By, Baghdad time", "لحد، بتوقيت بغداد")}
                  className={cn(field, "tabular-nums")}
                />
              )}
              {dueAt && (
                <p className="text-[13px] text-foreground/70">
                  {t(`Due ${formatDueTime(dueAt, now)}`, `لحد ${formatDueTime(dueAt, now, "ar")}`)}
                </p>
              )}
            </div>
          </div>
        )}
      </fieldset>
      <ErrorLine error={give.error} />
      <div className="flex justify-end gap-2 pt-1">
        <button type="button" onClick={onDone} disabled={give.isPending} className="h-10 rounded-xl px-4 text-[14px] font-semibold text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground">
          {t("Cancel", "إلغاء")}
        </button>
        <button
          type="submit"
          disabled={missing !== null || give.isPending}
          aria-busy={give.isPending}
          className={MAIN_BUTTON}
        >
          {give.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          <span className="name-dir">{missing ?? (name ? t(`Give it to ${name}`, `انطيها لـ ${name}`) : t("Give it", "انطيها"))}</span>
        </button>
      </div>
    </form>
  );
}
