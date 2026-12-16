"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Pencil, PhoneCall, PhoneMissed, PhoneOff } from "lucide-react";
import { formatDayTime, formatWhen, minutesAr } from "@/lib/format";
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
import type { CallOutcome } from "@/lib/support";
import { cn } from "@/lib/utils";
import { ConfirmButton, ErrorLine, PanelFields, PanelTitle, useWriteFailed } from "@/components/merchants/detail/action-ui";

const OUTCOMES: ReadonlyArray<{ value: CallOutcome; en: string; ar: string; icon: typeof PhoneCall }> = [
  { value: "done", en: "Answered", ar: "رد", icon: PhoneCall },
  { value: "no_answer", en: "No answer", ar: "ما رد", icon: PhoneMissed },
  { value: "later", en: "Call later", ar: "نتصل بعدين", icon: PhoneOff },
];

const PICKS: ReadonlyArray<{ value: CallBackPick; en: string; ar: string }> = [
  { value: "hour", en: "In an hour", ar: "بعد ساعة" },
  { value: "tomorrow", en: "Tomorrow 10:00", ar: "باجر 10:00" },
  { value: "two_days", en: "In 2 days", ar: "بعد يومين" },
];

interface LogCallFormProps {
  shopId: string;
  shopName: string;
  /** The reader's own call on this shop in the last 10 minutes, still the latest: it may be changed. */
  recent: MyRecentCall | null;
  /** A call back already promised on this shop: a new "call later" moves it. */
  promised: string | null;
  now: Date;
  onDone: () => void;
}

/**
 * Log a call (package 3, idea 9): how it went, a note, and for "call later"
 * when. A call back goes to the caller's "My calls due" and Support's Today
 * list, and the line lands on the shop's timeline with the note. The caller
 * may change their own call for 10 minutes, while nobody logged a newer one.
 */
export function LogCallForm({ shopId, shopName, recent, promised, now, onDone }: LogCallFormProps) {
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

  const picks = callBackPicks(now);
  const callBackAt =
    outcome !== "later" ? null : pick === "own" ? baghdadInputToIso(own) : pick ? picks[pick].toISOString() : null;
  const ready = outcome !== null && (outcome !== "later" || callBackAt !== null);

  const failed = useWriteFailed(shopId, editing ? t("The call was not changed.", "ما تغيّر الاتصال.") : t("The call was not logged.", "ما انسجل الاتصال."));
  const save = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () =>
      editing && recent
        ? postJson(`/api/merchants/${shopId}/window/calls/${recent.id}`, { outcome, note: note.trim(), call_back_at: callBackAt }, "PATCH")
        : postJson(`/api/merchants/${shopId}/window/calls`, { outcome, note: note.trim(), call_back_at: callBackAt, request_id: requestId }),
    onSuccess: () => {
      toast.success(
        callBackAt
          ? t(`Saved. Call back ${formatDayTime(callBackAt)} is in your calls due.`, `انحفظ. الاتصال ${formatDayTime(callBackAt, new Date(), "ar")} صار بمكالماتك.`)
          : editing
            ? t("Call changed.", "تغيّر الاتصال.")
            : t(`Call to ${shopName} logged.`, `انسجل الاتصال ويا ${shopName}.`),
      );
      onDone();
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
              `You logged "${OUTCOMES.find((o) => o.value === recent.outcome)?.en}" ${formatWhen(recent.created_at, now)}.`,
              `سجّلت «${OUTCOMES.find((o) => o.value === recent.outcome)?.ar}» ${formatWhen(recent.created_at, now, lang)}.`,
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

      <div className="mb-2.5 grid grid-cols-3 gap-1.5" role="radiogroup" aria-label={t("How the call went", "شلون صار الاتصال")}>
        {OUTCOMES.map(({ value, en, ar, icon: Icon }) => (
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
            {t(en, ar)}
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
              {t(`Next call: ${formatDayTime(callBackAt)}`, `الاتصال الجاي: ${formatDayTime(callBackAt, new Date(), "ar")}`)}
            </p>
          ) : (
            <p className="text-[13px] text-foreground/70">{t("Pick when; it goes in your calls due.", "اختار شوكت؛ يروح لمكالماتك.")}</p>
          )}
          {promised && !editing && (
            <p className="mt-1 text-[13px] text-foreground/70">
              {t(`Replaces the call back on ${formatDayTime(promised)}.`, `يبدّل الاتصال المحدد ${formatDayTime(promised, new Date(), "ar")}.`)}
            </p>
          )}
        </div>
      )}

      <textarea
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={500}
        rows={3}
        placeholder={t("What did they say? (optional)", "شنو كال؟ (اختياري)")}
        aria-label={t("Call note", "ملاحظة الاتصال")}
        className="mb-3 w-full resize-none rounded-lg border border-[var(--card-border)] bg-transparent px-3 py-2 text-[13px] text-foreground outline-none placeholder:text-foreground/45 focus:border-foreground/40"
      />
      {promised && !editing && outcome !== "later" && outcome !== null && (
        <p className="mb-2 text-[13px] text-foreground/70">
          {t(`This also closes the call back on ${formatDayTime(promised)}.`, `وهذا يسكّر الاتصال المحدد ${formatDayTime(promised, new Date(), "ar")}.`)}
        </p>
      )}
      <ErrorLine error={save.error} />
      <ConfirmButton disabled={!ready || save.isPending} onClick={() => save.mutate()}>
        {save.isPending ? t("Saving...", "دا نحفظ…") : editing ? t("Save the change", "احفظ التعديل") : t("Save the call", "احفظ الاتصال")}
      </ConfirmButton>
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
