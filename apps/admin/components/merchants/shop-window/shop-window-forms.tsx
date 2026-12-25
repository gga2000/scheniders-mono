"use client";

import { X } from "lucide-react";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { RequestIds } from "@/lib/request-ids";
import { reactivateComeback, type FreeDaysKind, type MoreAction, type ShopForm } from "@/lib/shop-actions";
import { trialPayment } from "@/lib/shop-status-choice";
import { AddMoneyForm } from "@/components/merchants/detail/add-money-form";
import { FreeDaysForm } from "@/components/merchants/detail/free-days-form";
import { PlanForm } from "@/components/merchants/detail/plan-form";
import { PauseForm } from "@/components/merchants/detail/pause-form";
import { HoldForm } from "@/components/merchants/detail/hold-form";
import { ConvertTrialForm } from "@/components/merchants/detail/convert-trial-form";
import { SubscriptionCard } from "@/components/merchants/detail/subscription-card";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/console-lang";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { shortFor } from "./shop-verdict";
import { LogCallForm, type CallRoundSteps } from "./log-call-form";
import { LoginLinkForm, OwnerContactForm } from "./owner-forms";
import { SW_CARD } from "./ui";

/**
 * A form the window's side can hold: the two main ones, the More menu's, the
 * Renewal switch, and package 3's: a call, and the owner's login steps.
 */
export type RailForm =
  | ShopForm
  | Extract<MoreAction, "plan" | "pause" | "hold" | "reactivate" | "convert">
  | "renewal"
  | "call"
  | "login-link"
  | "owner-phone"
  | "owner-email";

export interface FormRequestIds {
  money: RequestIds;
  days: RequestIds;
  convert: RequestIds;
}

interface ShopWindowFormProps {
  form: RailForm;
  data: MerchantDetail;
  daysKind: FreeDaysKind | null;
  requestIds: FormRequestIds;
  /** A write on this shop runs: the form stays until its answer is in. */
  writing: boolean;
  /** The four facts' read: the owner's login, a call still changeable, a promised call. */
  facts: WindowFacts | null;
  now: Date;
  /** Call after call: the round the call form stands in, and what it tells the window. */
  call: { round: CallRoundSteps | null; onTouched: (touched: boolean) => void; onSaved: (next: boolean) => void };
  onDone: () => void;
  onClose: () => void;
}

/**
 * The open form, in the window's side instead of a popup: staff keep the
 * shop's numbers in view while they type, and nothing covers the band that
 * says why. The forms are the shop page's own, so both places ask the same
 * questions and write through the same routes.
 */
export function ShopWindowForm({ form, data, daysKind, requestIds, writing, facts, now, call, onDone, onClose }: ShopWindowFormProps) {
  const { tenant, subscription, wallet, billingLock } = data;
  const shop = { shopId: tenant.id, shopName: tenant.business_name };
  const balance = wallet?.balance_iqd ?? 0;
  const renewalOff = subscription?.auto_renew === false;
  const locked = !!billingLock?.locked;
  const comeback = reactivateComeback(
    trialPayment(subscription, tenant.trial_ends_at) === "never_paid",
    subscription?.status,
    tenant.plan,
    renewalOff && !tenant.is_demo,
  );
  const charged = tenant.plan !== "internal" && !tenant.is_demo && tenant.status !== "suspended" && tenant.status !== "cancelled";
  const short = charged ? shortFor(balance, billingLock?.price_iqd ?? 0) : 0;
  const t = useT();

  return (
    <section
      aria-label={t("Open form", "الاستمارة المفتوحة")}
      data-testid="shop-window-form"
      data-form={form}
      className={cn(SW_CARD, "relative border-emerald-600/50 px-[18px] py-4 ring-4 ring-emerald-600/10")}
    >
      <button
        type="button"
        onClick={onClose}
        disabled={writing}
        aria-label={t("Close this form", "سدّ هذي الاستمارة")}
        title={t("Close this form", "سدّ هذي الاستمارة")}
        className="absolute right-3 top-3 inline-flex h-7 w-7 items-center justify-center rounded-lg text-foreground/70 hover:bg-foreground/[0.06] hover:text-foreground disabled:cursor-wait disabled:opacity-50"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
      {/* The forms' own titles keep clear of the close button. */}
      <div className={form === "renewal" ? undefined : "[&>fieldset>div:first-child]:pr-9"}>
        {form === "money" && (
          <AddMoneyForm
            {...shop}
            balance={balance}
            requestIds={requestIds.money}
            onDone={onDone}
            namesShop
            suggest={
              short > 0
                ? {
                    amount: short,
                    label: locked ? t("pays what it owes", "يسدّ اللي عليه") : t("covers the next charge", "تكفي للسحب الجاي"),
                  }
                : null
            }
          />
        )}
        {form === "days" && daysKind && (
          <FreeDaysForm
            {...shop}
            kind={daysKind}
            endsAt={tenant.status === "trial" ? tenant.trial_ends_at : (subscription?.current_period_end ?? null)}
            locked={locked}
            renewalOff={renewalOff}
            requestIds={requestIds.days}
            onDone={onDone}
          />
        )}
        {form === "plan" && <PlanForm {...shop} plan={tenant.plan} onDone={onDone} />}
        {form === "pause" && <PauseForm {...shop} onDone={onDone} />}
        {(form === "hold" || form === "reactivate") && (
          <HoldForm {...shop} mode={form} comeback={comeback} trialEndsAt={tenant.trial_ends_at} onDone={onDone} />
        )}
        {form === "convert" && (
          <ConvertTrialForm {...shop} requestIds={requestIds.convert} locked={locked} renewalOff={renewalOff} onDone={onDone} />
        )}
        {form === "call" && (
          <LogCallForm
            {...shop}
            recent={facts?.my_recent_call ?? null}
            promised={facts?.call_back?.due_at ?? null}
            renewalTopic={facts?.renewal_call?.topic ?? null}
            now={now}
            round={call.round}
            onTouched={call.onTouched}
            onDone={call.onSaved}
          />
        )}
        {form === "login-link" && <LoginLinkForm shopId={tenant.id} ownerEmail={facts?.owner.email ?? null} onDone={onDone} />}
        {form === "owner-phone" && <OwnerContactForm shopId={tenant.id} field="phone" current={tenant.contact_phone} onDone={onDone} />}
        {form === "owner-email" && (
          <OwnerContactForm shopId={tenant.id} field="email" current={facts?.owner.email ?? tenant.contact_email} onDone={onDone} />
        )}
        {form === "renewal" && (
          <div className="[&_dl]:grid-cols-1 [&_dl]:gap-y-2.5">
            <p className="mb-3 pr-9 text-[15px] font-semibold text-foreground">{t("Trial, month and renewal", "التجربة والشهر والتجديد التلقائي")}</p>
            <SubscriptionCard
              merchantId={tenant.id}
              tenant={tenant}
              subscription={subscription}
              billingLock={billingLock}
              walletIqd={balance}
              bare
            />
          </div>
        )}
      </div>
    </section>
  );
}
