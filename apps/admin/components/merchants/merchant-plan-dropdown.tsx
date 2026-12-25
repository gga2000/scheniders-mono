"use client";

import { patchMerchantInCache } from "@/hooks/use-infinite-merchants";
import { useEffect, useRef, useState, memo } from "react";
import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Check } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useCan } from "@/hooks/use-admin-auth";
import { PLAN_LABELS, PLAN_TIERS, planLabel, type PlanTier } from "@/types/admin";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { postJson } from "@/lib/send-json";
import { ConfirmButton, ErrorLine, WillHappen } from "./detail/action-ui";
import { useConsoleLang, useT } from "@/lib/console-lang";

/** A menu row's plan pill: our own shops in slate, every paid plan in sky, as on the chip. */
const planPillStyle = (plan: PlanTier) =>
  plan === "internal"
    ? "bg-gradient-to-r from-slate-400 to-slate-500 text-white"
    : "bg-gradient-to-r from-sky-400 to-cyan-400 text-white";

/** Our own shops in slate; every plan a shop pays for (Start, Team, Business, Custom) in sky. */
const planBadgeStyle = (plan: string) =>
  plan === "internal"
    ? "bg-gradient-to-br from-slate-400 to-slate-500 text-white shadow-sm shadow-slate-500/30 ring-1 ring-white/20"
    : "bg-gradient-to-br from-sky-400 to-cyan-500 text-white shadow-sm shadow-sky-500/30 ring-1 ring-white/20";

/** Every card's plan move: while one runs, no other card's chip opens. */
const PLAN_MOVE = ["merchant-plan-move"] as const;

/** What a move sends: the shop rides along, so a card can tell its own move from another's. */
interface PlanMove {
  shopId: string;
  plan: PlanTier;
}

const isPlanMove = (v: unknown): v is PlanMove =>
  typeof v === "object" && v !== null && "shopId" in v && typeof v.shopId === "string";

interface MerchantPlanDropdownProps {
  merchantId: string;
  /** The stored plan key: any plan the product sells, not only those staff move shops to. */
  plan: string;
  /** Named in the confirm, so a slip on the wrong card is seen before the press. */
  shopName?: string;
}

/**
 * The plan chip on a Merchants card. A pick used to move the shop at once,
 * with the card changed before the server answered (staff console audit
 * W-04). A pick now opens a confirm in the menu, worded as the shop page's
 * plan form: the move named, a reason for the staff log, and the server's
 * refusal said in the menu. The menu is a popover drawn over the page: the
 * card clips what sticks out of it, and the confirm is wider than the card.
 */
export const MerchantPlanDropdown = memo(function MerchantPlanDropdown({
  merchantId,
  plan,
  shopName,
}: MerchantPlanDropdownProps) {
  const [open, setOpen] = useState(false);
  const [next, setNext] = useState<PlanTier | null>(null);
  const [why, setWhy] = useState("");
  const queryClient = useQueryClient();
  const can = useCan();
  const t = useT();
  const lang = useConsoleLang();
  // The menu says a refusal while it is drawn. Once the card is gone (staff
  // left the page during "Moving..."), a toast says it instead: the refusal
  // was said nowhere, while a success still showed its toast (round 18).
  const drawn = useRef(true);
  useEffect(() => {
    drawn.current = true;
    return () => {
      drawn.current = false;
    };
  }, []);

  const close = () => {
    setOpen(false);
    setNext(null);
    setWhy("");
  };

  // The card shows the new plan only once the server took it.
  const mutation = useMutation({
    mutationKey: PLAN_MOVE,
    mutationFn: ({ shopId, plan: newPlan }: PlanMove) =>
      postJson(`/api/merchants/${shopId}`, { plan: newPlan, reason: why.trim() }, "PATCH"),
    onSuccess: (_data, { plan: newPlan }) => {
      patchMerchantInCache(queryClient, merchantId, { plan: newPlan });
      toast.success(
        t(
          `${shopName ?? "The shop"} moved to ${PLAN_LABELS[newPlan]}.`,
          `${shopName ?? "المتجر"} انتقل إلى ${PLAN_LABELS[newPlan]}.`,
        ),
      );
      close();
      queryClient.invalidateQueries({ queryKey: ["admin", "merchants"] });
      queryClient.invalidateQueries({ queryKey: ["admin", "merchant", merchantId] });
    },
    onError: (error, { plan: newPlan }) => {
      if (!drawn.current) {
        toast.error(
          t(
            `${shopName ?? "The shop"} was not moved to ${PLAN_LABELS[newPlan]}. ${error.message}`,
            `ما كدرنا ننقل ${shopName ?? "المتجر"} إلى ${PLAN_LABELS[newPlan]}. ${error.message}`,
          ),
        );
      }
    },
  });
  // The shops whose move runs now. A card drawn again while its own move runs
  // (staff left Merchants and came back) has a new mutation, so the move is
  // known by its shop, not by this card's mutation (round 19: the chip called
  // its own move "another shop's").
  const moving = useMutationState({
    filters: { mutationKey: PLAN_MOVE, status: "pending" },
    select: (m) => (isPlanMove(m.state.variables) ? m.state.variables.shopId : null),
  });
  const ownMoveRuns = !mutation.isPending && moving.includes(merchantId);
  // Another card's move is running: this chip waits, so two menus are never open at once.
  const anotherMoveRuns = moving.some((shopId) => shopId !== merchantId);
  const waitTitle = ownMoveRuns
    ? t("This shop's plan move is running", "دا ننقل باقة هذا المتجر")
    : anotherMoveRuns
      ? t("Another shop's plan move is running", "دا ننقل باقة متجر ثاني")
      : undefined;

  const handleSelect = (newPlan: PlanTier) => {
    if (newPlan === plan) {
      close();
      return;
    }
    mutation.reset();
    setNext(newPlan);
  };

  // Without change_plan the server refuses every choice, so the plan is shown, not offered.
  if (!can("change_plan")) {
    return (
      <span className={cn("px-3 py-1 rounded-full text-xs font-black", planBadgeStyle(plan))}>
        {planLabel(plan)}
      </span>
    );
  }

  // While a move runs the menu stays open, so its answer is always seen: a
  // refusal that came back to a closed menu was never said (round 17).
  return (
    <Popover
      open={open}
      onOpenChange={(isOpen) => {
        if (isOpen) setOpen(true);
        else if (!mutation.isPending) close();
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          onClick={(e) => e.stopPropagation()}
          disabled={waitTitle !== undefined}
          title={waitTitle}
          className={cn(
            "px-3 max-[1360px]:px-2 py-1 rounded-full text-xs font-black flex items-center gap-1 transition-all cursor-pointer hover:scale-105 active:scale-95 disabled:cursor-wait disabled:opacity-60 disabled:hover:scale-100",
            planBadgeStyle(plan)
          )}
        >
          {planLabel(plan)}
          <ChevronDown
            className={cn(
              "w-3 h-3 transition-transform opacity-80",
              open && "rotate-180"
            )}
          />
        </button>
      </PopoverTrigger>

      <PopoverContent
        lang={lang}
        align="end"
        aria-label={next ? t(`Move to ${PLAN_LABELS[next]}`, `انقل إلى ${PLAN_LABELS[next]}`) : t("Plan", "الباقة")}
        onClick={(e) => e.stopPropagation()}
        className={cn(
          "rounded-xl border-[var(--card-border)] bg-[var(--card-bg)] shadow-xl",
          next ? "w-72 p-3" : "w-56 py-1"
        )}
      >
        {next ? (
          <>
            <WillHappen>
              {t(
                `${shopName ?? "This shop"} moves from ${planLabel(plan)} to ${PLAN_LABELS[next]} now. Nothing is charged and nothing is refunded.`,
                `${shopName ?? "هذا المتجر"} ينتقل من ${planLabel(plan)} إلى ${PLAN_LABELS[next]} هسه. ما ننطي فلوس وما نرجّع فلوس.`,
              )}
              {next !== "internal" && ` ${t("The new plan's price starts with the next charge.", "سعر الباقة الجديدة يبدي من السحب الجاي.")}`}
            </WillHappen>
            <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (the shop's timeline shows it)", "ليش؟ (يطلع بسجل المتجر)")} className="mb-3" />
            <ErrorLine error={mutation.error} />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={close}
                disabled={mutation.isPending}
                className="rounded-lg px-3 py-2.5 text-[13px] font-semibold text-foreground/70 hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("Cancel", "إلغاء")}
              </button>
              <ConfirmButton
                className="flex-1"
                disabled={!isStaffReason(why) || mutation.isPending}
                onClick={() => mutation.mutate({ shopId: merchantId, plan: next })}
              >
                {mutation.isPending
                  ? t("Moving...", "دا ننقل…")
                  : t(`Move to ${PLAN_LABELS[next]}`, `انقل إلى ${PLAN_LABELS[next]}`)}
              </ConfirmButton>
            </div>
          </>
        ) : (
          PLAN_TIERS.map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => handleSelect(tier)}
              className={cn(
                "w-full px-3 py-1.5 text-xs font-medium flex items-center gap-2 transition-colors",
                tier === plan
                  ? "bg-foreground/[0.04] font-bold"
                  : "hover:bg-foreground/[0.04]"
              )}
            >
              <span className={cn("px-1.5 py-0.5 rounded text-xs font-bold whitespace-nowrap", planPillStyle(tier))}>
                {PLAN_LABELS[tier]}
              </span>
              <span className="flex-1" />
              {tier === plan && <Check className="w-3 h-3 text-foreground/50" />}
            </button>
          ))
        )}
      </PopoverContent>
    </Popover>
  );
});
