"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatCount, formatIQD } from "@/lib/format";
import { onboardingDone, type OnboardingFacts } from "@/lib/onboarding-steps";
import { useT } from "@/lib/console-lang";

interface OnboardingChecklistProps {
  facts: OnboardingFacts;
  /** What is in the wallet now, for the wallet line. */
  walletBalance: number;
}

/** Iraqi counting: "طلب واحد"، "طلبين"، "3 طلبات"، "12 طلب". */
function countAr(n: number, one: string, two: string, few: string): string {
  if (n === 1) return `${one} واحد`;
  if (n === 2) return two;
  if (n >= 3 && n <= 10) return `${formatCount(n)} ${few}`;
  return `${formatCount(n)} ${one}`;
}

/**
 * How far the shop is in setting itself up, in plain words, so staff know what
 * to help with on a call. The steps are the merchant's to do in their own app;
 * the console only shows them. Ticked by the same rule as Home's onboarding
 * widget (onboardingDone), so both show the same progress.
 */
export function OnboardingChecklist({ facts, walletBalance }: OnboardingChecklistProps) {
  const t = useT();
  const done = onboardingDone(facts);
  const steps = [
    {
      key: "has_orders",
      title: t("First order", "أول طلب"),
      done: done.has_orders,
      line: done.has_orders
        ? t(`${formatCount(facts.orders)} orders so far`, `${countAr(facts.orders, "طلب", "طلبين", "طلبات")} لحد هسه`)
        : t("No order yet", "ماكو طلب بعد"),
    },
    {
      key: "has_storefront",
      title: t("Store published", "المتجر منشور"),
      done: done.has_storefront,
      line: done.has_storefront
        ? t("The store builder is published", "باني المتجر منشور")
        : t("The store still has the starting pages", "المتجر بعده بالصفحات الأولية"),
    },
    {
      key: "has_branding",
      title: t("Logo", "الشعار"),
      done: done.has_branding,
      line: done.has_branding ? t("The shop has its own logo", "المتجر عنده شعاره الخاص") : t("No logo yet", "ماكو شعار بعد"),
    },
    {
      key: "wallet_funded",
      title: t("Money added to the wallet", "انضافت فلوس للمحفظة"),
      done: done.wallet_funded,
      line: done.wallet_funded
        ? t(
            `${formatIQD(facts.toppedUpIqd)} added so far, ${formatIQD(walletBalance)} now`,
            `انضاف ${formatIQD(facts.toppedUpIqd)} لحد هسه، وبيها هسه ${formatIQD(walletBalance)}`,
          )
        : t("No money added yet", "ما انضافت فلوس بعد"),
    },
    {
      key: "has_team",
      title: t("A second person on the team", "شخص ثاني بالفريق"),
      done: done.has_team,
      line: done.has_team
        ? t(`${formatCount(facts.activeMembers)} people on the team`, `${countAr(facts.activeMembers, "شخص", "شخصين", "أشخاص")} بالفريق`)
        : t("The owner works alone", "صاحب المتجر يشتغل وحده"),
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;

  return (
    <section className="pastel-card p-5" aria-label={t("Setting up", "التجهيز")}>
      <p className="text-[13px] text-foreground/70">{t("Setting up", "التجهيز")}</p>
      <p className="mt-1 text-[22px] font-semibold tabular-nums text-foreground">
        {t(`${doneCount} of ${steps.length} steps done`, `${doneCount} من ${steps.length} خطوات خلصت`)}
      </p>
      <div className="mt-3 h-1.5 rounded-full bg-foreground/[0.08]" aria-hidden>
        <div className="h-1.5 rounded-full bg-emerald-700" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      <ul className="mt-4 divide-y divide-[var(--card-border)]">
        {steps.map((step) => (
          <li key={step.key} className="flex items-center gap-3 py-3">
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                step.done ? "bg-emerald-700 text-white" : "border border-foreground/25",
              )}
            >
              {step.done && <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />}
            </span>
            <div className="min-w-0">
              <p className={cn("text-[15px] font-semibold", step.done ? "text-foreground" : "text-foreground/80")}>
                {step.title}
                <span className="sr-only">{step.done ? t(", done", "، خلصت") : t(", not done", "، ما خلصت")}</span>
              </p>
              <p className="text-[13px] text-foreground/70">{step.line}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
