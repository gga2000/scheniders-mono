"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { PLAN_LABELS, PLAN_TIERS, planLabel, type PlanTier } from "@/types/admin";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { shopActionKey } from "@/lib/shop-actions";
import { useT } from "@/lib/console-lang";
import { Choice, ConfirmButton, ErrorLine, PanelFields, PanelTitle, useWriteFailed, WillHappen } from "./action-ui";
import { postJson } from "@/lib/send-json";

/**
 * Move a shop to another plan. The button names the move; nothing is charged
 * or refunded. It waits for a reason, as a hold does: a plan decides what the
 * shop pays each month, so the staff log keeps why it moved.
 */
export function PlanForm({
  shopId,
  shopName,
  plan,
  onDone,
}: {
  shopId: string;
  shopName: string;
  plan: string;
  onDone: () => void;
}) {
  const t = useT();
  const [next, setNext] = useState<PlanTier | null>(null);
  const [why, setWhy] = useState("");

  const failed = useWriteFailed(shopId, t(`${shopName}'s plan was not changed.`, `باقة ${shopName} ما تغيّرت.`));
  const change = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: (to: PlanTier) => postJson(`/api/merchants/${shopId}`, { plan: to, reason: why.trim() }, "PATCH"),
    onSuccess: onDone,
    onError: failed,
  });

  return (
    <PanelFields busy={change.isPending}>
      <PanelTitle aside={t(`Now ${planLabel(plan)}`, `هسه ${planLabel(plan)}`)}>{t("Change plan", "غيّر الباقة")}</PanelTitle>
      <div className="mb-3 flex flex-col gap-1.5">
        {PLAN_TIERS.filter((tier) => tier !== plan).map((tier) => (
          <Choice key={tier} selected={next === tier} onClick={() => setNext(tier)} className="text-left">
            {PLAN_LABELS[tier]}
          </Choice>
        ))}
      </div>
      <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (the shop's timeline shows it)", "ليش؟ (يطلع بسجل المتجر)")} className="mb-3" />
      {next && (
        <WillHappen>
          {t(
            `The shop and its subscription move to ${PLAN_LABELS[next]} now. Nothing is charged and nothing is refunded.`,
            `المتجر واشتراكه ينتقلون لـ ${PLAN_LABELS[next]} هسه. ما تنسحب فلوس وما ترجع فلوس.`,
          )}
        </WillHappen>
      )}
      <ErrorLine error={change.error} />
      <ConfirmButton disabled={!next || !isStaffReason(why) || change.isPending} onClick={() => next && change.mutate(next)}>
        {change.isPending
          ? t("Changing...", "دا نغيّر…")
          : next
            ? t(`Move to ${PLAN_LABELS[next]}`, `انقله لـ ${PLAN_LABELS[next]}`)
            : t("Change plan", "غيّر الباقة")}
      </ConfirmButton>
    </PanelFields>
  );
}
