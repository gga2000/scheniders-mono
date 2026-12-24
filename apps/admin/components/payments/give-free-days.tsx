"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";
import { daysAr, formatDay, formatIQD } from "@/lib/format";
import { isStaffReason } from "@/lib/billing-lock-tools";
import { RENEWAL_OFF_THEN_LOCKS, RENEWAL_OFF_THEN_LOCKS_AR } from "@/lib/billing-lock-label";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { keptRequestIds, requestKey, shopKey } from "@/lib/request-ids";
import { shopActionKey } from "@/lib/shop-actions";
import { postJson } from "@/lib/send-json";
import { GIVE_STEPS, giftUntil, giftWorth, type GiftShop, type GiveStep } from "@/lib/gift-desk";
import { giftShopLine } from "@/lib/gift-words";
import { StaffReasonInput } from "@/components/shared/staff-reason-input";
import {
  Choice,
  ConfirmButton,
  ErrorLine,
  FieldInput,
  PanelFields,
  PanelTitle,
  useWriteFailed,
  WillHappen,
} from "@/components/merchants/detail/action-ui";

const PRESETS = [3, 7, 14, 30];

/** A free-days route's answer: `repeat` when this ask was done before and nothing changed now. */
const answerSchema = z.object({ repeat: z.boolean().optional() });

interface GiveFreeDaysProps {
  shop: GiftShop;
  step: GiveStep;
  /** The login holds the step's permission (extend_trial, or manage_subscription for a super admin). */
  allowed: boolean;
  /** After a write, done or refused: the tab reads the shop and its gifts again. */
  reread: () => void;
}

/** What else the days do, by the step and the shop's state. */
function whatElse(step: GiveStep, shop: GiftShop, lang: ConsoleLang): string {
  const renewalOff = shop.auto_renew === false;
  if (lang === "ar") {
    if (step === "trial") return shop.lock_reason ? "المتجر ينفتح مرة ثانية ويبقى تجربة." : "المتجر يبقى تجربة.";
    if (step === "unlock") {
      return `المتجر ينفتح هسه، بلا فلوس. ${renewalOff ? RENEWAL_OFF_THEN_LOCKS_AR : "الدفعة الجاية بذاك اليوم."}`;
    }
    return renewalOff ? `ما تنسحب فلوس. ${RENEWAL_OFF_THEN_LOCKS_AR}` : "ما تنسحب فلوس؛ الدفعة الجاية تتأجل لذاك اليوم.";
  }
  if (step === "trial") return shop.lock_reason ? "The shop opens again and stays on trial." : "The shop stays on trial.";
  if (step === "unlock") {
    return `The shop opens now, with no charge. ${renewalOff ? RENEWAL_OFF_THEN_LOCKS : "Its next charge comes that day."}`;
  }
  return renewalOff ? `Nothing is charged. ${RENEWAL_OFF_THEN_LOCKS}` : "Nothing is charged; the next charge moves to that day.";
}

/**
 * Free days for one shop from the Give tab (money desk g3, g4, k4), through
 * the shop page's own routes: a longer trial, a free unlock, or free days on
 * this month, picked by the shop's state. A reason is required (3 letters
 * at least) and stays in the staff log; the shop reads only the gift line
 * shown above the button. The request id is keyed as the shop page keys it,
 * so a retry from either screen gives the days once.
 */
export function GiveFreeDays({ shop, step, allowed, reread }: GiveFreeDaysProps) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const rule = GIVE_STEPS[step];
  const shopName = shop.business_name ?? `#${shop.display_id ?? ""}`;
  const [preset, setPreset] = useState<number | null>(7);
  const [typed, setTyped] = useState("");
  const [why, setWhy] = useState("");
  const [given, setGiven] = useState<string | null>(null);
  // The shop page's kinds: free trial days and free days this month are "free-days", a free unlock is "lock".
  const [requestIds] = useState(() => ({ "free-days": keptRequestIds("free-days"), lock: keptRequestIds("lock") }));
  const ids = step === "unlock" ? requestIds.lock : requestIds["free-days"];

  const typedDays = /^\d+$/.test(typed.trim()) ? Number(typed.trim()) : null;
  const days = preset ?? typedDays;
  const daysOk = days !== null && days >= 1 && days <= rule.maxDays;
  const ready = allowed && daysOk && isStaffReason(why);
  const failed = useWriteFailed(shop.tenant_id, t(`${shopName} was not given free days.`, `${shopName} ما انطى أيام مجانية.`));

  const give = useMutation({
    mutationKey: shopActionKey(shop.tenant_id),
    mutationFn: async (value: number) => {
      const request_id = ids.idFor(requestKey(shopKey(shop.tenant_id), step, value));
      const answer = await postJson(`/api/merchants/${shop.tenant_id}/${rule.route}`, {
        days: value,
        reason: why.trim(),
        request_id,
      });
      return { value, repeat: answerSchema.safeParse(answer).data?.repeat === true };
    },
    onSuccess: ({ value, repeat }) => {
      ids.done();
      setWhy("");
      setGiven(
        repeat
          ? t(
              `These ${value} days were already given to ${shopName}, so they were not given again.`,
              `هاي الـ ${value} أيام انطت لـ ${shopName} من قبل، فما انطت مرة ثانية.`,
            )
          : t(`Gave ${shopName} ${value} free ${value === 1 ? "day" : "days"}.`, `انطينا ${shopName} ${daysAr(value)} مجانية.`),
      );
      reread();
    },
    onError: (error: Error) => {
      failed(error);
      reread();
    },
  });

  const price = shop.price_by_kind[rule.kind];
  const until = daysOk ? giftUntil(shop, step, days) : null;
  const worth = daysOk ? giftWorth(shop, step, days) : 0;

  /** What the grey button still waits for, in words; nothing while another line already says it. */
  const missing =
    !allowed || give.isPending || ready || (days !== null && !daysOk)
      ? null
      : daysOk
        ? t("Write why first.", "اكتب ليش أول.")
        : isStaffReason(why)
          ? t("Pick the days first.", "اختار الأيام أول.")
          : t("Pick the days and write why.", "اختار الأيام واكتب ليش.");

  return (
    <section className="pastel-card p-4 [&>fieldset]:max-w-xl" aria-label={t("Free days", "أيام مجانية")} data-testid="give-free-days">
      <PanelFields busy={give.isPending || !allowed}>
        <PanelTitle>{ar ? rule.titleAr : rule.title}</PanelTitle>
        <div className="mb-2 flex flex-wrap gap-1.5">
          {PRESETS.filter((value) => value <= rule.maxDays).map((value) => (
            <Choice
              key={value}
              selected={preset === value}
              onClick={() => {
                setPreset(value);
                setTyped("");
                setGiven(null);
              }}
            >
              {ar ? daysAr(value) : `${value} days`}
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
              setGiven(null);
            }}
            className="w-24 tabular-nums"
          />
        </div>
        <StaffReasonInput value={why} onChange={setWhy} placeholder={t("Why? (saved in the log, never shown to the shop)", "ليش؟ (ينحفظ بالسجل، المتجر ما يشوفه أبد)")} className="mb-3" />
        {days !== null && !daysOk && (
          <p className="mb-2 text-[13px] text-[var(--ink-red)]">{t(`From 1 to ${rule.maxDays} days.`, `من 1 لـ ${rule.maxDays} يوم.`)}</p>
        )}
        {daysOk && until && (
          <div data-testid="give-free-days-preview">
            <WillHappen>
              {t(
                `Worth about ${formatIQD(worth)}: ${days} ${days === 1 ? "day" : "days"} of a ${formatIQD(price)} month. Ends ${formatDay(until)}.`,
                `تسوى تقريباً ${formatIQD(worth)}: ${daysAr(days)} من شهر بـ ${formatIQD(price)}. تخلص ${formatDay(until, new Date(), "ar")}.`,
              )}{" "}
              {whatElse(step, shop, lang)}
            </WillHappen>
            <p className="mb-3 text-[13px] text-foreground/75">
              {t("The shop will read:", "المتجر راح يقرا:")}{" "}
              <span lang="ar" className="name-dir block font-medium text-foreground">
                {giftShopLine(days, until, worth)}
              </span>
            </p>
          </div>
        )}
        {!allowed && (
          <p className="mb-3 text-[13px] text-foreground/70" data-testid="give-needs-super-admin">
            {t(
              "Needs a super admin. Your login can see this shop's gifts but cannot give these days.",
              "يحتاج سوبر أدمن. حسابك يشوف هدايا هذا المتجر بس ما يكدر ينطي هاي الأيام.",
            )}
          </p>
        )}
        <ErrorLine error={give.error} />
        {given && (
          <p className="mb-2 text-[13px] font-medium text-[var(--ink-green)]" role="status">
            {given}
          </p>
        )}
        <ConfirmButton disabled={!ready || give.isPending} onClick={() => daysOk && give.mutate(days)}>
          {give.isPending
            ? t("Giving...", "دا ننطي...")
            : !daysOk
              ? t("Give free days", "انطي أيام مجانية")
              : step === "unlock"
                ? t(`Unlock free for ${days} ${days === 1 ? "day" : "days"}`, `افتح ببلاش لمدة ${daysAr(days)}`)
                : t(`Give ${days} free ${days === 1 ? "day" : "days"}`, `انطي ${daysAr(days)} مجانية`)}
        </ConfirmButton>
        {missing && <p className="mt-1.5 text-[13px] text-foreground/70">{missing}</p>}
      </PanelFields>
    </section>
  );
}
