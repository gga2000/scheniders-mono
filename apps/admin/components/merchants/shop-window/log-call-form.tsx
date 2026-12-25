"use client";

import { useEffect, useId, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowRight, CalendarClock, CalendarX, Pencil, PhoneCall, PhoneMissed, PhoneOff } from "lucide-react";
import { formatDueTime, formatWhen, minutesAr } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { postJson } from "@/lib/send-json";
import { shopActionKey } from "@/lib/shop-actions";
import {
  baghdadInputToIso,
  CALL_EDIT_MINUTES,
  callBackPicks,
  isoToBaghdadInput,
  minutesLeft,
  type CallBackPick,
  type MyRecentCall,
} from "@/lib/shop-window-facts";
import { CALL_OUTCOME_LABELS, CALL_OUTCOME_LABELS_AR, renewalOffWords, type CallOutcome } from "@/lib/support";
import { cn } from "@/lib/utils";
import { ConfirmButton, ErrorLine, PanelFields, PanelTitle, useStillDrawn, useWriteFailed } from "@/components/merchants/detail/action-ui";

const OUTCOMES: ReadonlyArray<{ value: CallOutcome; icon: typeof PhoneCall }> = [
  { value: "done", icon: PhoneCall },
  { value: "no_answer", icon: PhoneMissed },
  { value: "later", icon: CalendarClock },
];

const PICKS: ReadonlyArray<{ value: CallBackPick; en: string; ar: string }> = [
  { value: "hour", en: "In an hour", ar: "بعد ساعة" },
  { value: "tomorrow", en: "Tomorrow 10:00", ar: "باجر 10:00" },
  { value: "two_days", en: "In 2 days", ar: "بعد يومين" },
];

/** What saving does to the open call about a renewal the shop turned off (support_call_answer). */
const RENEWAL_CALL_AFTER: Record<CallOutcome, { en: string; ar: string }> = {
  done: { en: "This also closes the call about their renewal.", ar: "وهذا هم يسد اتصال التجديد." },
  no_answer: { en: "The call about their renewal comes back in 3 hours.", ar: "اتصال التجديد يرجع بعد 3 ساعات." },
  later: { en: "The call about their renewal moves to that time.", ar: "اتصال التجديد يصير بهذا الوكت." },
};

/** Call after call: the form stands in a round, so saving can open the next shop. */
export interface CallRoundSteps {
  /** No shop comes after this one: saving finishes the round. */
  last: boolean;
  /** The shop has no mobile number to call. */
  noPhone: boolean;
  /** Leaves this shop without a call. */
  onSkip: () => void;
}

const QUIET =
  "flex-1 rounded-lg border border-[var(--card-border)] px-3 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/[0.05] disabled:cursor-not-allowed disabled:opacity-50";

interface LogCallFormProps {
  shopId: string;
  shopName: string;
  /** The reader's own call on this shop in the last 10 minutes, still the latest: it may be changed. */
  recent: MyRecentCall | null;
  /** A call back already promised on this shop: a new "call later" moves it. */
  promised: string | null;
  /** Why the shop turned its renewal off, while nobody has talked to it: this call answers that one too. */
  renewalTopic: string | null;
  now: Date;
  /** The round this form stands in; absent, the form saves and closes. */
  round?: CallRoundSteps | null;
  /** Something was picked or typed that a move to another shop would lose. */
  onTouched?: (touched: boolean) => void;
  /** The call was saved; `next` when staff asked for the next shop with it. */
  onDone: (next: boolean) => void;
}

/**
 * Log a call (package 3, idea 9): how it went, a note, and for "call later"
 * when. A call back goes to the caller's "My calls due" and Support's Today
 * list, and the line lands on the shop's timeline with the note. The caller
 * may change their own call for 10 minutes, while nobody logged a newer one.
 */
export function LogCallForm({ shopId, shopName, recent, promised, renewalTopic, now, round = null, onTouched, onDone }: LogCallFormProps) {
  const t = useT();
  const lang = useConsoleLang();
  const editLeft = recent ? minutesLeft(recent.created_at, CALL_EDIT_MINUTES, now) : 0;
  const [editing, setEditing] = useState(false);
  const [outcome, setOutcome] = useState<CallOutcome | null>(null);
  const [note, setNote] = useState("");
  const [pick, setPick] = useState<CallBackPick | "own" | null>(null);
  const [own, setOwn] = useState("");
  // One id per call: a retry after a lost answer logs it once.
  const [requestId] = useState(() => crypto.randomUUID());
  const askId = useId();

  const picks = callBackPicks(now);
  const callBackAt =
    outcome !== "later" ? null : pick === "own" ? baghdadInputToIso(own) : pick ? picks[pick].toISOString() : null;
  // What is still to pick; the save button says it while it waits.
  const missing =
    outcome === null
      ? t("Pick what happened first", "اختار شنو صار أول")
      : outcome === "later" && callBackAt === null
        ? t("Pick when to call back", "اختار شوكت نرجع نتصل")
        : null;
  const ready = missing === null;

  const touched = outcome !== null || note.trim() !== "";
  useEffect(() => {
    onTouched?.(touched);
    return () => onTouched?.(false);
  }, [touched, onTouched]);

  const stillDrawn = useStillDrawn();
  const failed = useWriteFailed(shopId, editing ? t("The call was not changed.", "ما تغيّر الاتصال.") : t("The call was not logged.", "ما انسجل الاتصال."));
  const save = useMutation<unknown, Error, boolean>({
    mutationKey: shopActionKey(shopId),
    mutationFn: () =>
      editing && recent
        ? postJson(`/api/merchants/${shopId}/window/calls/${recent.id}`, { outcome, note: note.trim(), call_back_at: callBackAt }, "PATCH")
        : postJson(`/api/merchants/${shopId}/window/calls`, { outcome, note: note.trim(), call_back_at: callBackAt, request_id: requestId }),
    onSuccess: (_answer, next) => {
      // On the way to the next shop the round's count says it; a toast would cover that shop's header on every call.
      if (callBackAt || !next || !stillDrawn()) {
        toast.success(
          callBackAt
            ? t(`Saved. The call back ${formatDueTime(callBackAt)} is in your calls due.`, `انحفظ. الاتصال ${formatDueTime(callBackAt, new Date(), "ar")} صار باتصالاتك.`)
            : editing
              ? t("Call changed.", "تغيّر الاتصال.")
              : t(`Call to ${shopName} logged.`, `انسجل الاتصال ويا ${shopName}.`),
        );
      }
      // The window was closed while the save ran: nothing opens on its own.
      onDone(next && stillDrawn());
    },
    onError: failed,
  });

  const startEdit = () => {
    if (!recent) return;
    setEditing(true);
    setOutcome(recent.outcome);
    setNote(recent.note);
    if (recent.call_back_at) {
      setPick("own");
      setOwn(isoToBaghdadInput(new Date(recent.call_back_at)));
    } else setPick(null);
  };

  return (
    <PanelFields busy={save.isPending}>
      <PanelTitle>{editing ? t("Change your call", "عدّل اتصالك") : t("Log a call", "سجّل اتصال")}</PanelTitle>

      {recent && editLeft > 0 && !editing && (
        <div className="mb-3 flex items-center gap-2 rounded-xl bg-foreground/[0.04] px-3 py-2">
          <p className="min-w-0 flex-1 text-[13px] text-foreground/75">
            {t(
              `You logged "${CALL_OUTCOME_LABELS[recent.outcome]}" ${formatWhen(recent.created_at, now)}.`,
              `سجّلت «${CALL_OUTCOME_LABELS_AR[recent.outcome]}» ${formatWhen(recent.created_at, now, lang)}.`,
            )}{" "}
            <span className="text-foreground/60">{t(`${editLeft} min left to change it.`, `باقي ${minutesAr(editLeft)} تكدر تعدّله.`)}</span>
          </p>
          <button
            type="button"
            onClick={startEdit}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2.5 text-[13px] font-semibold text-foreground hover:bg-foreground/[0.07]"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden />
            {t("Change it", "عدّله")}
          </button>
        </div>
      )}

      {round?.noPhone && !editing && (
        <p className="mb-3 flex items-center gap-2 rounded-xl bg-amber-100 px-3 py-2 text-[13px] font-medium text-amber-900 dark:bg-amber-400/15 dark:text-amber-200">
          <PhoneOff className="h-4 w-4 shrink-0" aria-hidden />
          <span className="name-dir min-w-0">{t("No mobile number for this shop. You can skip it.", "ماكو رقم موبايل لهذا المتجر. تكدر تعبره.")}</span>
        </p>
      )}

      {renewalTopic && !editing && (
        <p className="mb-3 flex items-start gap-2 rounded-xl bg-amber-100 px-3 py-2 text-[13px] text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" data-testid="call-renewal">
          <CalendarX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="name-dir block font-semibold">{renewalOffWords(renewalTopic, lang)}</span>
            <span className="name-dir block">{t("Ask what would make them stay.", "اسأله شنو يخليه يبقى.")}</span>
          </span>
        </p>
      )}

      <p id={askId} className="mb-1.5 text-[13px] font-semibold text-foreground/80">{t("What happened?", "شنو صار؟")}</p>
      <div className="mb-2.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-labelledby={askId}>
        {OUTCOMES.map(({ value, icon: Icon }) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={outcome === value}
            onClick={() => setOutcome(value)}
            className={cn(
              "flex h-16 flex-col items-center justify-center gap-1 rounded-xl border text-[13px] font-semibold transition-colors",
              outcome === value
                ? "border-foreground bg-foreground text-background"
                : "border-[var(--card-border)] bg-transparent text-foreground hover:bg-foreground/[0.05]",
            )}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {t(CALL_OUTCOME_LABELS[value], CALL_OUTCOME_LABELS_AR[value])}
          </button>
        ))}
      </div>

      {outcome === "later" && (
        <div className="mb-2.5 rounded-xl border border-[var(--card-border)] p-2.5">
          <p className="mb-2 text-[13px] font-semibold text-foreground/80">{t("When do we call back?", "شوكت نرجع نتصل؟")}</p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {PICKS.map(({ value, en, ar }) => (
              <button
                key={value}
                type="button"
                aria-pressed={pick === value}
                onClick={() => setPick(value)}
                className={cn(
                  "rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
                  pick === value ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
                )}
              >
                {t(en, ar)}
              </button>
            ))}
            <button
              type="button"
              aria-pressed={pick === "own"}
              onClick={() => {
                setPick("own");
                if (!own) setOwn(isoToBaghdadInput(picks.tomorrow));
              }}
              className={cn(
                "rounded-lg px-2.5 py-1.5 text-[13px] font-semibold transition-colors",
                pick === "own" ? "bg-foreground text-background" : "bg-foreground/[0.05] text-foreground hover:bg-foreground/10",
              )}
            >
              {t("Pick a time", "اختار وكت")}
            </button>
          </div>
          {pick === "own" && (
            <input
              type="datetime-local"
              value={own}
              min={isoToBaghdadInput(now)}
              onChange={(e) => setOwn(e.target.value)}
              aria-label={t("Call back on, Baghdad time", "نتصل بـ، بتوقيت بغداد")}
              className="mb-2 w-full rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] tabular-nums text-foreground outline-none focus:border-foreground/40"
            />
          )}
          {callBackAt ? (
            <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[var(--ink-blue)]">
              <CalendarClock className="h-4 w-4" aria-hidden />
              {t(`Next call: ${formatDueTime(callBackAt)}`, `الاتصال الجاي: ${formatDueTime(callBackAt, new Date(), "ar")}`)}
            </p>
          ) : (
            <p className="text-[13px] text-foreground/70">{t("It goes on your list for that time.", "ينزل بقائمتك بهذا الوكت.")}</p>
          )}
          {promised && !editing && (
            <p className="mt-1 text-[13px] text-foreground/70">
              {t(`Replaces the call back set for ${formatDueTime(promised)}.`, `يبدّل الاتصال المحدد ${formatDueTime(promised, new Date(), "ar")}.`)}
            </p>
          )}
        </div>
      )}

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={round ? 2 : 3}
        placeholder={t("What did they say? (optional)", "شنو كال؟ (اختياري)")}
        aria-label={t("Call note", "ملاحظة الاتصال")}
        className="mb-3 w-full resize-none rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-foreground/60 focus:border-foreground/40"
      />
      {promised && !editing && outcome !== "later" && outcome !== null && (
        <p className="mb-2 text-[13px] text-foreground/70">
          {t(`This also closes the call back set for ${formatDueTime(promised)}.`, `وهذا هم يسد الاتصال المحدد ${formatDueTime(promised, new Date(), "ar")}.`)}
        </p>
      )}
      {renewalTopic && !editing && outcome !== null && (
        <p className="mb-2 text-[13px] text-foreground/70">{t(RENEWAL_CALL_AFTER[outcome].en, RENEWAL_CALL_AFTER[outcome].ar)}</p>
      )}
      <ErrorLine error={save.error} />
      {round && !editing ? (
        <>
          <ConfirmButton
            disabled={!ready || save.isPending}
            onClick={() => save.mutate(true)}
            className="inline-flex items-center justify-center gap-1.5"
            data-testid="call-save-next"
          >
            {save.isPending ? (
              t("Saving...", "دا نحفظ…")
            ) : missing ? (
              missing
            ) : round.last ? (
              t("Save, finish the round", "احفظ وخلّص الجولة")
            ) : (
              <>
                {t("Save, next shop", "احفظ، المتجر اللي بعده")}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </>
            )}
          </ConfirmButton>
          <div className="mt-2 flex gap-2">
            {!round.last && (
              <button type="button" disabled={!ready || save.isPending} onClick={() => save.mutate(false)} className={QUIET}>
                {t("Save, stay here", "احفظ وابقى هنا")}
              </button>
            )}
            <button
              type="button"
              disabled={note.trim() !== "" || save.isPending}
              title={note.trim() !== "" ? t("You typed a note: save it or clear it first.", "كتبت ملاحظة: احفظها أو امسحها أول.") : undefined}
              onClick={round.onSkip}
              className={QUIET}
            >
              {round.last ? t("Finish without a call", "خلّص بلا اتصال") : t("Skip this shop", "اعبر هذا المتجر")}
            </button>
          </div>
        </>
      ) : (
        <ConfirmButton disabled={!ready || save.isPending} onClick={() => save.mutate(false)}>
          {save.isPending ? t("Saving...", "دا نحفظ…") : (missing ?? (editing ? t("Save the change", "احفظ التعديل") : t("Save the call", "احفظ الاتصال")))}
        </ConfirmButton>
      )}
      {editing && (
        <button
          type="button"
          onClick={() => setEditing(false)}
          className="mt-2 w-full rounded-lg py-2 text-[13px] font-semibold text-foreground/75 hover:bg-foreground/[0.05]"
        >
          {t("Log a new call instead", "سجّل اتصال جديد بدالها")}
        </button>
      )}
    </PanelFields>
  );
}
