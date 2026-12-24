"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { daysAr, formatDayTime } from "@/lib/format";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { endAfterDays, shopActionKey, type FreeDaysKind } from "@/lib/shop-actions";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { RENEWAL_OFF_THEN_LOCKS, RENEWAL_OFF_THEN_LOCKS_AR } from "@/lib/billing-lock-label";
import { requestKey, shopKey, type RequestIds } from "@/lib/request-ids";
import { MAX_TRIAL_EXTENSION_DAYS } from "@/lib/trial-extension";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { Choice, ConfirmButton, ErrorLine, FieldInput, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { postJson } from "@/lib/send-json";

const PRESETS: Record<FreeDaysKind, number[]> = { trial: [3, 7, 14], month: [7, 30] };
const MAX_DAYS: Record<FreeDaysKind, number> = { trial: MAX_TRIAL_EXTENSION_DAYS, month: 365 };

interface FreeDaysFormProps {
  shopId: string;
  shopName: string;
  kind: FreeDaysKind;
  /** When the trial or the month ends today. */
  endsAt: string | null;
  locked: boolean;
  /** Staff turned monthly renewal off: free days this month end in a lock, not a charge. */
  renewalOff: boolean;
  /** Held by the page: one id per ask, so a retry after a lost answer, even from a reopened form, gives the days once. */
  requestIds: RequestIds;
  onDone: () => void;
}

/**
 * Days with no charge: a longer trial for a shop on trial, a longer month for
 * a paying shop. The line above the button gives the new end, counted the way
 * the database counts it (from the end, or from now when the end has passed).
 */
export function FreeDaysForm({ shopId, shopName, kind, endsAt, locked, renewalOff, requestIds, onDone }: FreeDaysFormProps) {
  const t = useT();
  const lang = useConsoleLang();
  const [preset, setPreset] = useState<number | null>(PRESETS[kind][1] ?? null);
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState("");

  const typedDays = /^\d+$/.test(typed.trim()) ? Number(typed.trim()) : null;
  const days = preset ?? typedDays;
  const daysOk = days !== null && days >= 1 && days <= MAX_DAYS[kind];
  // Both kinds ask why: it goes on the staff log row and the timeline (round 20).
  const ready = daysOk && isStaffReason(why);

  const failed = useWriteFailed(shopId, t(`${shopName} was not given free days.`, `ما انطت أيام مجانية لـ ${shopName}.`));

  const give = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: (value: number) => {
      // Keyed by what is given, not the words: a reopened panel with the reason
      // typed anew sends the same ask with the same id, so the days come once.
      const request_id = requestIds.idFor(requestKey(shopKey(shopId), kind, value));
      const url = kind === "trial" ? "extend-trial" : "extend-subscription";
      return postJson(`/api/merchants/${shopId}/${url}`, { days: value, reason: why.trim(), request_id });
    },
    onSuccess: () => {
      requestIds.done();
      onDone();
    },
    onError: failed,
  });

  const what = kind === "trial" ? "The trial" : "This month";
  const endsWords = (end: Date) =>
    t(
      `${what} then ends ${formatDayTime(end)}.`,
      kind === "trial" ? `التجربة بعدها تخلص ${formatDayTime(end, undefined, "ar")}.` : `هذا الشهر بعدها يخلص ${formatDayTime(end, undefined, "ar")}.`,
    );

  return (
    <PanelFields busy={give.isPending}>
      <PanelTitle aside={endsAt ? t(`ends ${formatDayTime(endsAt)}`, `يخلص ${formatDayTime(endsAt, undefined, "ar")}`) : undefined}>
        {kind === "trial" ? t("Give free trial days", "انطي أيام تجربة مجانية") : t("Give free days this month", "انطي أيام مجانية لهذا الشهر")}
      </PanelTitle>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {PRESETS[kind].map((value) => (
          <Choice
            key={value}
            selected={preset === value}
            onClick={() => {
              setPreset(value);
              setTyped("");
            }}
          >
            {t(`${value} days`, daysAr(value))}
          </Choice>
        ))}
        <FieldInput
          inputMode="numeric"
          aria-label={t("Other number of days", "عدد أيام ثاني")}
          placeholder={t("Other", "غيره")}
          value={typed}
          onChange={(e) => {
            setTyped(e.target.value);
            setPreset(null);
          }}
          className="w-24 tabular-nums"
        />
      </div>
      <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (saved in the log)", "ليش؟ (ينحفظ بالسجل)")} className="mb-3" />
      {days !== null && !daysOk && (
        <p className="mb-2 text-[13px] text-[var(--ink-red)]">
          {t(`From 1 to ${MAX_DAYS[kind]} days.`, `من 1 لـ ${MAX_DAYS[kind]} يوم.`)}
        </p>
      )}
      {daysOk && (
        <WillHappen>
          {endsWords(endAfterDays(endsAt, days))}{" "}
          {kind === "trial"
            ? locked
              ? t("The shop opens again and stays on trial.", "المتجر ينفتح مرة ثانية ويبقى بالتجربة.")
              : t("The shop stays on trial.", "المتجر يبقى بالتجربة.")
            : monthWords(locked, renewalOff, lang)}
        </WillHappen>
      )}
      <ErrorLine error={give.error} />
      {daysOk && <ReasonFirst reason={why} />}
      <ConfirmButton disabled={!ready || give.isPending} onClick={() => daysOk && give.mutate(days)}>
        {give.isPending
          ? t("Giving...", "دا نعطي…")
          : daysOk
            ? t(`Give ${days} free days`, `انطي أيام مجانية: ${daysAr(days)}`)
            : t("Give free days", "انطي أيام مجانية")}
      </ConfirmButton>
    </PanelFields>
  );
}

/**
 * What free days this month do to the charge. admin_extend_subscription makes
 * an unpaid month active again, so a locked shop opens now, with no charge.
 * With renewal off no charge comes at the new end: the daily renewal after it
 * locks the shop again (round 21, data new 1).
 */
function monthWords(locked: boolean, renewalOff: boolean, lang: ConsoleLang = "en"): string {
  if (lang === "ar") {
    const nowAr = locked ? "المتجر ينفتح هسه، بلا فلوس" : "ما تنسحب فلوس";
    return renewalOff ? `${nowAr}. ${RENEWAL_OFF_THEN_LOCKS_AR}` : `${nowAr}؛ السحب الجاي ينتقل لذاك اليوم.`;
  }
  const now = locked ? "The shop opens again now, with no charge" : "Nothing is charged";
  return renewalOff ? `${now}. ${RENEWAL_OFF_THEN_LOCKS}` : `${now}; the next charge moves to that day.`;
}
