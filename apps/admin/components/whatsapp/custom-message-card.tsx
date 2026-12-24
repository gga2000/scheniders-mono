"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { CopyableText } from "@/components/shared/copyable-text";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import { answerLostWords } from "@/lib/answer-lost";
import { isStaffReason } from "@/lib/billing-lock-tools";
import {
  CUSTOM_WA_QUEUE_KEY,
  customWaTakenDown,
  interaktFields,
  type CustomWaItem,
  type CustomWaStep,
} from "@/lib/custom-whatsapp-queue";
import { formatIQD, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { INTERAKT_COST_IQD } from "@/lib/whatsapp-report";
import { customTemplateSubmitCategory } from "@scheniders/shared/whatsapp-custom-templates";
import { sendStep } from "@/lib/send-json";

const PURPOSE_LABEL: Record<CustomWaItem["purpose"], string> = {
  confirmation: "Order confirmation",
  reminder: "Order reminder",
  discount: "Discount offer",
};

const STATUS_LABEL: Record<CustomWaItem["status"], { text: string; tone: string }> = {
  review: { text: "To submit", tone: "bg-sky-500/15 text-[var(--ink-blue)]" },
  at_meta: { text: "Waiting on Meta", tone: "bg-amber-500/15 text-[var(--ink-amber)]" },
  live: { text: "Live", tone: "bg-green-500/15 text-[var(--ink-green)]" },
  rejected: { text: "Rejected by Meta, refunded", tone: "bg-rose-500/15 text-[var(--ink-red)]" },
  declined: { text: "Refused by us, refunded", tone: "bg-rose-500/15 text-[var(--ink-red)]" },
  withdrawn: { text: "Withdrawn by the shop, refunded", tone: "bg-foreground/10 text-foreground/70" },
  replaced: { text: "Replaced by a newer one", tone: "bg-foreground/10 text-foreground/70" },
};

function statusLabel(item: CustomWaItem): { text: string; tone: string } {
  const takenDown = customWaTakenDown(item);
  if (takenDown === null) return STATUS_LABEL[item.status];
  return {
    text: takenDown === "refunded" ? "Taken down by us, refunded" : "Taken down by us, not refunded",
    tone: "bg-rose-500/15 text-[var(--ink-red)]",
  };
}

const buttonClass =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50";

/**
 * One shop's paid custom message: what to type into Interakt, field by field,
 * and the step it is at. Steps follow Interakt: submit it there, then come
 * back for Meta's answer. A refusal's reason is what the shop reads. A live
 * message can be taken down (Meta paused it, or it breaks a rule found
 * later); staff choose whether the shop gets its money back, and that choice
 * is final. Only a login that may top up wallets (super admins) is offered
 * the refund: money back here is staff's own choice, not a rule (N4).
 */
export function CustomMessageCard({
  item,
  headerImageUrl,
  canReview,
  canRefundTakeDown,
}: {
  item: CustomWaItem;
  headerImageUrl: string | null;
  canReview: boolean;
  canRefundTakeDown: boolean;
}) {
  const queryClient = useQueryClient();
  const [refusing, setRefusing] = useState(false);
  const [takingDown, setTakingDown] = useState(false);
  // Each form keeps its own reason, so a refusal typed before the message
  // went live never fills the take-down form.
  const [refuseReason, setRefuseReason] = useState("");
  const [takeDownReason, setTakeDownReason] = useState("");
  const step = useMutation({
    mutationFn: (body: CustomWaStep) =>
      sendStep<unknown>(
        `/api/whatsapp/custom-templates/${item.id}`,
        body,
        "POST",
        answerLostWords("the request's status"),
        "The message was not moved.",
      ),
    onSuccess: () => {
      setRefusing(false);
      setTakingDown(false);
      setRefuseReason("");
      setTakeDownReason("");
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: CUSTOM_WA_QUEUE_KEY });
      void queryClient.invalidateQueries({ queryKey: ["admin", "whatsapp-health"] });
    },
  });
  const open = item.status === "review" || item.status === "at_meta";
  const status = statusLabel(item);
  const askedCategory = customTemplateSubmitCategory(item.purpose);
  // Waiting on us: refuse. Waiting on Meta: Meta's rejection.
  const refusal = item.status === "review" ? "declined" : "rejected";

  return (
    <div className="rounded-2xl border border-[var(--card-border)] p-4 space-y-3" data-testid="custom-wa-request">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <ShopNameLink id={item.tenant_id} name={item.tenant?.business_name ?? null} displayId={item.tenant?.display_id ?? null} />
          <p className="text-xs text-foreground/70">
            {PURPOSE_LABEL[item.purpose]} · paid {formatIQD(item.price_iqd)} · {formatWhen(item.created_at)}
          </p>
        </div>
        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${status.tone}`}>
          {status.text}
          {item.status === "live" && item.category ? ` · ${item.category}` : ""}
        </span>
      </div>

      {open && (
        <dl className="grid gap-2 rounded-xl bg-foreground/[0.03] p-3 text-xs md:grid-cols-[10rem_1fr]">
          {interaktFields(item).map((field) => (
            <div key={field.label} className="contents">
              <dt className="font-semibold text-foreground/70">{field.label}</dt>
              <dd className="min-w-0">
                <CopyableText
                  wrap
                  value={field.value}
                  className="items-start [&>span:first-child]:name-dir [&>span:first-child]:min-w-0 [&>span:first-child]:whitespace-pre-wrap"
                  iconClassName="mt-0.5 opacity-100"
                />
              </dd>
            </div>
          ))}
          <dt className="font-semibold text-foreground/70">Header sample</dt>
          <dd className="min-w-0">
            {headerImageUrl ? (
              <a href={headerImageUrl} target="_blank" rel="noreferrer" className="text-[var(--ink-blue)] hover:underline">
                Download the picture
              </a>
            ) : (
              <span className="text-foreground/70">The shop app&apos;s picture for this message (PLATFORM_URL is not set here)</span>
            )}
          </dd>
        </dl>
      )}

      {!open && (
        <p className="name-dir whitespace-pre-wrap break-words text-xs text-foreground/80 line-clamp-3">
          {item.body}
        </p>
      )}
      {item.reason && <p className="text-xs text-foreground/70">Reason the shop read: <bdi>{item.reason}</bdi></p>}

      {open && canReview && (
        <div className="flex flex-wrap items-center gap-2">
          {item.status === "review" && !refusing && (
            <button
              type="button"
              onClick={() => step.mutate({ step: "at_meta" })}
              disabled={step.isPending}
              className={`${buttonClass} bg-foreground text-background`}
            >
              {step.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
              Submitted in Interakt
            </button>
          )}
          {item.status === "at_meta" && !refusing && (
            <>
              <span className="text-xs text-foreground/70">Meta approved it as</span>
              {(["utility", "marketing"] as const).map((category) => (
                <button
                  key={category}
                  type="button"
                  onClick={() => step.mutate({ step: "live", category })}
                  disabled={step.isPending}
                  className={cn(
                    buttonClass,
                    category === askedCategory
                      ? "bg-foreground text-background"
                      : "border border-[var(--card-border)] text-foreground hover:bg-foreground/5",
                  )}
                >
                  {category === "utility" ? "Utility" : "Marketing"}
                </button>
              ))}
            </>
          )}
          {refusing ? (
            <>
              <StaffReasonInput
                value={refuseReason}
                onChange={setRefuseReason}
                placeholder="Why, in words the shop reads (Arabic is fine)"
                rows={3}
                className="w-full max-w-xl"
              />
              <button
                type="button"
                onClick={() => step.mutate({ step: refusal, reason: refuseReason.trim() })}
                disabled={step.isPending || !isStaffReason(refuseReason)}
                className={`${buttonClass} bg-rose-700 text-white hover:bg-rose-800`}
              >
                {step.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                {refusal === "declined" ? "Refuse and refund" : "Rejected by Meta, refund"}
              </button>
              <button
                type="button"
                onClick={() => setRefusing(false)}
                className={`${buttonClass} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`}
              >
                Back
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setRefusing(true)}
              disabled={step.isPending}
              className={`${buttonClass} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`}
            >
              {refusal === "declined" ? "Refuse" : "Meta rejected it"}
            </button>
          )}
          {item.status === "at_meta" && !refusing && (
            <p className="w-full text-xs text-foreground/70">
              We asked for {askedCategory}. Pick what Meta answered: a {askedCategory === "utility" ? "marketing" : "utility"} message
              costs another price (about {INTERAKT_COST_IQD.utility} IQD utility, {INTERAKT_COST_IQD.marketing} IQD marketing).
            </p>
          )}
          {step.isError && <span className="text-xs text-[var(--ink-red)]">{step.error.message}</span>}
        </div>
      )}

      {item.status === "live" && canReview && (
        <div className="flex flex-wrap items-center gap-2">
          {takingDown ? (
            <>
              <StaffReasonInput
                value={takeDownReason}
                onChange={setTakeDownReason}
                placeholder="Why it is taken down, in words the shop reads (Arabic is fine)"
                rows={3}
                className="w-full max-w-xl"
              />
              {canRefundTakeDown && (
                <button
                  type="button"
                  onClick={() => step.mutate({ step: "withdrawn", reason: takeDownReason.trim(), refund: true })}
                  disabled={step.isPending || !isStaffReason(takeDownReason)}
                  className={`${buttonClass} bg-rose-700 text-white hover:bg-rose-800`}
                >
                  {step.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
                  Take down, refund {formatIQD(item.price_iqd)}
                </button>
              )}
              <button
                type="button"
                onClick={() => step.mutate({ step: "withdrawn", reason: takeDownReason.trim(), refund: false })}
                disabled={step.isPending || !isStaffReason(takeDownReason)}
                className={`${buttonClass} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`}
              >
                Take down, no refund
              </button>
              <button
                type="button"
                onClick={() => setTakingDown(false)}
                className={`${buttonClass} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`}
              >
                Back
              </button>
              <p className="w-full text-xs text-foreground/70">
                The shop&apos;s sends go back to Fermi&apos;s message, and the shop reads this reason. The refund
                choice is final: it cannot be changed after the take-down.
                {!canRefundTakeDown && " Only a super admin can refund it: ask one if the shop should get its money back."}
              </p>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setTakingDown(true)}
              disabled={step.isPending}
              className={`${buttonClass} border border-[var(--card-border)] text-foreground hover:bg-foreground/5`}
            >
              Take down
            </button>
          )}
          {step.isError && <span className="text-xs text-[var(--ink-red)]">{step.error.message}</span>}
        </div>
      )}
    </div>
  );
}
