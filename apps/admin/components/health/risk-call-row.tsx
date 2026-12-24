"use client";

import Link from "next/link";
import { ArrowUpRight, Check, MessageCircle, Phone, PhoneCall, PhoneMissed, type LucideIcon } from "lucide-react";
import { StripCard, TONE, ToneChip, type Tone } from "@/components/shared/kit";
import { ShopNameLink } from "@/components/shared/shop-name-link";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatIQD, formatTime } from "@/lib/format";
import { RISK_RED_FROM, riskContact, riskMessage, riskReasonWords, type CallToday, type RiskReason, type ShopAtRisk } from "@/lib/shops-at-risk";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import { CALL_OUTCOME_LABELS, CALL_OUTCOME_LABELS_AR, type CallOutcome } from "@/lib/support";
import { cn } from "@/lib/utils";
import { planLabel } from "@/types/admin";
import { RiskCallPanel } from "./risk-call-panel";

const OUTCOME_LOOK: Record<CallOutcome, { tone: Tone; icon: LucideIcon }> = {
  done: { tone: "green", icon: Check },
  no_answer: { tone: "amber", icon: PhoneMissed },
  later: { tone: "blue", icon: PhoneCall },
};

/** Red where the shop cannot go on: a lock, or a wallet with nothing in it. */
function reasonTone(reason: RiskReason, balanceIqd: number): Tone {
  if (reason === "locked_trial" || reason === "locked_unpaid") return "red";
  return reason === "wallet_low" && balanceIqd <= 0 ? "red" : "amber";
}

/** "Noor · 14:05 · No answer": who rang today and how it went. A long name is cut, never the answer. */
function CalledTodayChip({ call }: { call: CallToday }) {
  const t = useT();
  const look = OUTCOME_LOOK[call.outcome];
  const words = t(
    `Called today: ${call.by} ${formatTime(call.at)} · ${CALL_OUTCOME_LABELS[call.outcome]}`,
    `اتصال اليوم: ${call.by} ${formatTime(call.at)} · ${CALL_OUTCOME_LABELS_AR[call.outcome]}`,
  );
  return (
    <ToneChip tone={look.tone} icon={look.icon} className="max-w-full">
      <span className="sr-only">{t("Called today:", "اتصال اليوم:")}</span>
      <span className="name-dir min-w-0 truncate" title={words}>{call.by}</span>
      <span className="shrink-0 tabular-nums">{formatTime(call.at)}</span>
      <span className="shrink-0">{t(CALL_OUTCOME_LABELS[call.outcome], CALL_OUTCOME_LABELS_AR[call.outcome])}</span>
    </ToneChip>
  );
}

const BUTTON = "inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-[13px] font-semibold transition-colors";
const OUTLINE = "border border-[var(--card-border)] text-foreground hover:bg-foreground/5";

interface RiskCallRowProps {
  shop: ShopAtRisk;
  overrides: StaffTextOverrides;
  /** This login may log a call (handle_support): Call also opens the form. */
  canLog: boolean;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

/**
 * One shop at risk: who it is, how risky and why, its wallet, and the two
 * ways to reach the owner. Call dials and opens the call form under the row in
 * one press; WhatsApp opens with the message for the reason already written.
 */
export function RiskCallRow({ shop, overrides, canLog, open, onOpen, onClose }: RiskCallRowProps) {
  const t = useT();
  const lang = useConsoleLang();
  const contact = riskContact(shop, overrides);
  const tone: Tone = shop.risk_score >= RISK_RED_FROM ? "red" : "amber";

  return (
    <StripCard tone={tone} as="li" innerClassName="flex-col items-stretch gap-0">
      <div className="flex items-center gap-4">
        <div className="w-[190px] shrink-0 @min-[1060px]:w-[240px]">
          <ShopNameLink id={shop.tenant_id} name={shop.business_name} displayId={null} />
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-foreground/70">
            {shop.display_id !== null && <span className="tabular-nums">#{shop.display_id}</span>}
            <span className="truncate" title={planLabel(shop.plan)}>{planLabel(shop.plan)}</span>
          </p>
        </div>

        <div className="w-[104px] shrink-0">
          <p className="name-dir text-left text-[13px] font-semibold tabular-nums text-foreground/80">
            {t(`Risk ${shop.risk_score} of 10`, `الخطر ${shop.risk_score} من 10`)}
          </p>
          <div className={cn("mt-1.5 h-2 overflow-hidden rounded-full", tone === "red" ? "bg-red-500/15" : "bg-amber-500/15")}>
            <div className={cn("h-full rounded-full", TONE[tone].solid)} style={{ width: `${Math.min(100, shop.risk_score * 10)}%` }} />
          </div>
        </div>

        <div className="flex min-w-0 flex-1 flex-wrap gap-1.5">
          {shop.reasons.map((reason) => (
            <ToneChip key={reason} tone={reasonTone(reason, shop.balance_iqd)}>
              <span className="name-dir">{riskReasonWords(reason, shop.threshold_iqd, lang)}</span>
            </ToneChip>
          ))}
        </div>

        <div className="w-[96px] shrink-0 text-right">
          <p className="text-[13px] text-foreground/70">{t("Wallet", "المحفظة")}</p>
          <p className="text-sm font-medium tabular-nums text-foreground">{formatIQD(shop.balance_iqd)}</p>
        </div>

        <div className="flex w-[232px] shrink-0 flex-col items-stretch gap-1.5">
          {shop.called_today && (
            <div className="flex min-w-0">
              <CalledTodayChip call={shop.called_today} />
            </div>
          )}
          {contact.tel ? (
            <div className="flex items-center gap-1.5">
              <a
                href={contact.tel}
                title={t(`Call ${shop.owner_phone}`, `اتصل بـ ${shop.owner_phone}`)}
                onClick={canLog ? onOpen : undefined}
                className={cn(BUTTON, open ? "bg-foreground text-background" : OUTLINE)}
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                {shop.called_today ? t("Call again", "اتصل مرة ثانية") : t("Call", "اتصل")}
              </a>
              {contact.whatsapp ? (
                <a
                  href={contact.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={riskMessage(shop, overrides)}
                  className={cn(BUTTON, "bg-emerald-700 text-white hover:bg-emerald-800")}
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  {t("WhatsApp", "واتساب")}
                </a>
              ) : (
                <span className="flex-1 text-center text-[13px] text-foreground/70">{t("No WhatsApp", "ماكو واتساب")}</span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1.5">
              <span className="flex-1 text-center text-[13px] text-foreground/70">{t("No phone", "ماكو رقم")}</span>
              <Link href={`/merchants/${shop.tenant_id}`} className={cn(BUTTON, OUTLINE)}>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                {t("Open shop", "افتح المتجر")}
              </Link>
            </div>
          )}
        </div>
      </div>

      {open && <RiskCallPanel shop={shop} message={riskMessage(shop, overrides)} onClose={onClose} />}
    </StripCard>
  );
}
