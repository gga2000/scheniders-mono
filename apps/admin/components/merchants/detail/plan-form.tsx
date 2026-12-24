"use client";

import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { PLAN_LABELS, PLAN_TIERS, planLabel, type PlanTier } from "@/types/admin";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { shopActionKey } from "@/lib/shop-actions";
import { useT } from "@/lib/console-lang";
import { Choice, ConfirmButton, ErrorLine, PanelFields, PanelTitle, ReasonFirst, useWriteFailed, WillHappen } from "./action-ui";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { planBoardSchema } from "@/lib/plan-control";
import { formatCount } from "@/lib/format";
import { postJson } from "@/lib/send-json";

/** Each plan's price a month, from the Plans page's own read (super admins, as this form is); empty until it answers. */
function usePlanPrices(): Readonly<Record<string, number>> {
  const board = useQuery({
    queryKey: ["admin", "plans-board"],
    queryFn: async () => planBoardSchema.parse(await okOrLoadFailure(await adminFetch("/api/plans"), "the plans").json()),
    staleTime: 60_000,
  });
  return { ...Object.fromEntries((board.data?.plans ?? []).map((row) => [row.plan, row.base_price_iqd])), internal: 0 };
}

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
  const prices = usePlanPrices();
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
            {tier === "internal" ? "Internal" : PLAN_LABELS[tier]}
            {tier in prices && (
              <span className="font-medium">
                {" · "}
                {prices[tier] === 0 ? t("no charge", "بلا رسوم") : t(`${formatCount(prices[tier])} IQD a month`, `${formatCount(prices[tier])} IQD بالشهر`)}
              </span>
            )}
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
          {plan in prices &&
            next in prices &&
            ` ${t(
              `The price goes from ${formatCount(prices[plan])} to ${formatCount(prices[next])} IQD a month, from the next charge.`,
              `السعر يصير ${formatCount(prices[next])} IQD بالشهر بدل ${formatCount(prices[plan])}، من السحب الجاي.`,
            )}`}
        </WillHappen>
      )}
      <ErrorLine error={change.error} />
      {next && <ReasonFirst reason={why} />}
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
