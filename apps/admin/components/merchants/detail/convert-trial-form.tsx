"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { daysAr, formatDay } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { convertAction, endAfterDays, shopActionKey } from "@/lib/shop-actions";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { requestKey, shopKey, type RequestIds } from "@/lib/request-ids";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { Choice, ConfirmButton, ErrorLine, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { postJson } from "@/lib/send-json";

const PERIODS = [
  { label: "30 days", labelAr: "30 يوم", days: 30 },
  { label: "90 days", labelAr: "90 يوم", days: 90 },
  { label: "1 year", labelAr: "سنة", days: 365 },
];

interface ConvertTrialFormProps {
  shopId: string;
  shopName: string;
  /** Held by the page: one id per ask, so a retry, even from a reopened form, starts the free time once. */
  requestIds: RequestIds;
  /** A locked trial opens again with the free time: the sentence says so. */
  locked: boolean;
  /** Staff turned monthly renewal off: free time turns it back on, and the sentence says so (audit round 21). */
  renewalOff: boolean;
  onDone: () => void;
}

/**
 * End a trial and start free time with no charge, for a shop that paid us
 * some other way (a sales call, cash for a year). The first charge falls on
 * the day the free time ends. One name, "free time", from this form to the
 * status line and the timeline (round 19: it had four).
 */
export function ConvertTrialForm({ shopId, shopName, requestIds, locked, renewalOff, onDone }: ConvertTrialFormProps) {
  const t = useT();
  const lang = useConsoleLang();
  const [days, setDays] = useState(30);
  const [why, setWhy] = useState("");
  const ready = isStaffReason(why);

  const failed = useWriteFailed(shopId, t(`Free time was not started for ${shopName}.`, `ما بدأ وقت مجاني لـ ${shopName}.`));

  const convert = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () => {
      const reason = why.trim();
      // Keyed by what is given, not the words, as the other panels are.
      const request_id = requestIds.idFor(requestKey(shopKey(shopId), days));
      return postJson(`/api/merchants/${shopId}/convert-trial`, { period_days: days, reason, request_id });
    },
    onSuccess: () => {
      requestIds.done();
      onDone();
    },
    onError: failed,
  });

  return (
    <PanelFields busy={convert.isPending}>
      <PanelTitle>{convertAction(lang)}</PanelTitle>
      <div className="mb-3 grid grid-cols-3 gap-1.5">
        {PERIODS.map((p) => (
          <Choice key={p.days} selected={days === p.days} onClick={() => setDays(p.days)}>
            {t(p.label, p.labelAr)}
          </Choice>
        ))}
      </div>
      <WillHappen>
        {lang === "ar" ? (
          <>
            التجربة تخلص هسه والوقت المجاني يستمر لحد {formatDay(endAfterDays(null, days), undefined, "ar")}.
            {locked && " المتجر ينفتح مرة ثانية هسه."} ما تنسحب فلوس اليوم؛ أول سحب يكون بذاك اليوم.
            {renewalOff && " التجديد التلقائي مطفي هسه: هذا يرجّع يشغّله، فالمتجر تنسحب فلوسه كل شهر بعد الوقت المجاني."}
          </>
        ) : (
          <>
            The trial ends now and free time runs to {formatDay(endAfterDays(null, days))}.
            {locked && " The store opens again now."} Nothing is charged today; the first charge is on that day.
            {renewalOff && " Monthly renewal is off now: this turns it back on, so the shop is charged every month after the free time."}
          </>
        )}
      </WillHappen>
      <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? Paid in cash for a year...", "ليش؟ دفع كاش لسنة...")} className="mb-3" />
      <ErrorLine error={convert.error} />
      <ReasonFirst reason={why} />
      <ConfirmButton disabled={!ready || convert.isPending} onClick={() => convert.mutate()}>
        {convert.isPending
          ? t("Starting...", "دا نبدأ…")
          : t(
              `Start ${PERIODS.find((p) => p.days === days)?.label ?? `${days} days`} free`,
              `ابدأ ${PERIODS.find((p) => p.days === days)?.labelAr ?? daysAr(days)} مجاني`,
            )}
      </ConfirmButton>
    </PanelFields>
  );
}
