"use client";

import { useStaffTexts } from "@/hooks/use-staff-texts";
import { AlertTriangle, CheckCircle2, CircleSlash, Lock, MessageCircle, Phone, Wallet } from "lucide-react";
import type { ShopStatusLine } from "@/lib/shop-status";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { askState, reminderLink, type DeskShop } from "@/lib/subscription-desk";
import { ASK, ASK_AR } from "@/components/merchants/subscriptions/shop-actions";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SW_BTN, SW_PRIMARY } from "./ui";
import { VERDICT_BAND, type VerdictTone } from "./shop-verdict";

const ICON = { red: Lock, amber: AlertTriangle, green: CheckCircle2, grey: CircleSlash } as const;

interface ShopWindowVerdictProps {
  line: ShopStatusLine;
  tone: VerdictTone;
  /** The desk's row: the WhatsApp message is written for its state. */
  desk: DeskShop | null;
  phone: string | null;
  shopName: string;
  canAddMoney: boolean;
  moneyOpen: boolean;
  waiting: boolean;
  onAddMoney: () => void;
}

/**
 * The band under the header: where the shop stands, what happens next, and the
 * step that answers it. Staff working through a list read this one line and
 * act; the cards below are for when the line is not enough.
 */
export function ShopWindowVerdict({ line, tone, desk, phone, shopName, canAddMoney, moneyOpen, waiting, onAddMoney }: ShopWindowVerdictProps) {
  const look = VERDICT_BAND[tone];
  const Icon = ICON[tone];
  const number = ownerWhatsAppNumber(phone);
  const t = useT();
  const lang = useConsoleLang();
  const ask = desk ? (lang === "ar" ? ASK_AR : ASK)[askState(desk)] : undefined;
  const { overrides } = useStaffTexts();
  const whatsapp = desk ? reminderLink(desk, overrides) : number ? `https://wa.me/${number}` : null;
  // The headline is what happens next when something is due; else what the shop is.
  const headline = line.next ?? line.sentence;
  const under = line.next ? line.sentence : null;
  return (
    <section
      aria-label={t("Where this shop stands", "وين واصل هذا المتجر")}
      data-testid="shop-window-verdict"
      data-tone={tone}
      className={cn("flex items-center gap-4 border-y px-6 py-3", look.band)}
    >
      <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", look.tile)}>
        <Icon className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn("text-[15px] font-semibold leading-snug", look.ink)}>{headline}</p>
        {under && <p className="mt-0.5 text-[13px] leading-snug text-foreground/75">{under}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {whatsapp && (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={t(
              `${ask ?? "WhatsApp"}: message the owner of ${shopName} on WhatsApp`,
              `${ask ?? "واتساب"}: راسل صاحب ${shopName} بالواتساب`,
            )}
            className={ask ? SW_PRIMARY : SW_BTN}
          >
            <MessageCircle className="h-4 w-4" aria-hidden />
            {ask ?? t("WhatsApp", "واتساب")}
          </a>
        )}
        {canAddMoney && (
          <button
            type="button"
            onClick={onAddMoney}
            disabled={waiting}
            aria-pressed={moneyOpen}
            className={cn(SW_BTN, moneyOpen && "border-foreground ring-1 ring-foreground")}
          >
            <Wallet className="h-4 w-4" aria-hidden />
            {t("Add money", "ضيف فلوس")}
          </button>
        )}
        {number && (
          <a href={`tel:+${number}`} className={SW_BTN}>
            <Phone className="h-4 w-4" aria-hidden />
            {t("Call", "اتصل")}
          </a>
        )}
      </div>
    </section>
  );
}
