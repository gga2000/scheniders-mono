"use client";

import Link from "next/link";
import { ArrowUpRight, MessageCircle, Phone, PhoneCall, TriangleAlert } from "lucide-react";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { askState, reminderLink, type DeskShop } from "@/lib/subscription-desk";
import { cn } from "@/lib/utils";
import { useConsoleLang, type ConsoleLang } from "@/lib/console-lang";
import { useStaffTexts } from "@/hooks/use-staff-texts";
import type { StaffTextOverrides } from "@/lib/staff-texts";
import { useShopLink } from "@/components/merchants/shop-window/use-shop-link";

/** What staff ask the owner for in this state: the word on the WhatsApp button. */
export const ASK: Partial<Record<DeskShop["state"], string>> = {
  unpaid_locked: "Ask for payment",
  trial_unpaid: "Ask to subscribe",
  renew_short: "Remind to top up",
  trial_ending: "Check in",
  renewal_off: "Ask about renewal",
};

export const ASK_AR: Partial<Record<DeskShop["state"], string>> = {
  unpaid_locked: "اطلب الدفع",
  trial_unpaid: "اطلب يشترك",
  renew_short: "ذكّره يشحن",
  trial_ending: "اسأل عليه",
  renewal_off: "اسأله عن التجديد",
};

/**
 * The owner on WhatsApp (from the staff member's own WhatsApp, the message
 * ready) and by phone. A number that is not an Iraqi mobile gives neither,
 * instead of a dead link.
 */
function ownerLinks(shop: DeskShop, lang: ConsoleLang, overrides: StaffTextOverrides) {
  return { whatsapp: reminderLink(shop, overrides), number: ownerWhatsAppNumber(shop.phone), ask: (lang === "ar" ? ASK_AR : ASK)[askState(shop)] };
}

/** The sheet row's one button: the state's WhatsApp message. */
export function ShopActions({ shop }: { shop: DeskShop }) {
  const lang = useConsoleLang();
  const { overrides } = useStaffTexts();
  const { whatsapp, ask } = ownerLinks(shop, lang, overrides);
  if (!whatsapp) return null;
  const label = lang === "ar" ? `${ask ?? "راسله"} بالواتساب` : `${ask ?? "Message"} on WhatsApp`;
  return (
    <a
      href={whatsapp}
      target="_blank"
      rel="noopener noreferrer"
      title={label}
      aria-label={label}
      className={cn(
        "inline-flex items-center rounded-lg px-2.5 py-1.5 transition-colors",
        ask
          ? "bg-foreground text-background hover:bg-foreground/85"
          : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300",
      )}
    >
      <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
    </a>
  );
}

const SQUARE = "flex h-10 w-9 shrink-0 items-center justify-center rounded-xl transition-colors";

/**
 * The card's button tray, shaped like the order card's in the merchant app:
 * small square buttons, the state's next step as the wide one, and one line
 * under them saying where the calls stand.
 */
export function ShopTray({ shop, callLine }: { shop: DeskShop; callLine: string }) {
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const { overrides } = useStaffTexts();
  const { whatsapp, number, ask } = ownerLinks(shop, lang, overrides);
  const shopLink = useShopLink();
  // A shop that owes or is about to, and nobody rang: the line is a warning, not a note.
  const unrung = !shop.last_call && ask !== undefined;
  return (
    <div className="w-full rounded-2xl border border-[var(--card-border)] bg-[var(--background)] p-1.5">
      <div className="flex items-center gap-1.5">
        <Link
          href={`/merchants/${shop.id}`}
          onClick={shopLink(shop.id)}
          title={ar ? "افتح المتجر" : "Open shop"}
          aria-label={ar ? `افتح ${shop.name ?? shop.code}` : `Open ${shop.name ?? shop.code}`}
          className={cn(SQUARE, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5")}
        >
          <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
        </Link>
        {number && (
          <a
            href={`tel:+${number}`}
            title={ar ? `اتصل بـ +${number}` : `Call +${number}`}
            aria-label={ar ? `اتصل بـ ${shop.name ?? shop.code}` : `Call ${shop.name ?? shop.code}`}
            className={cn(SQUARE, "bg-sky-100 text-sky-800 hover:bg-sky-200 dark:bg-sky-400/15 dark:text-sky-300")}
          >
            <Phone className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
        {whatsapp ? (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            title={ar ? "يفتح الواتساب والرسالة مكتوبة" : "Opens WhatsApp with the message written"}
            className={cn(
              "flex h-10 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-colors",
              ask
                ? "bg-foreground text-background hover:bg-foreground/85"
                : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300",
            )}
          >
            <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate" title={ask ?? (ar ? "واتساب" : "WhatsApp")}>{ask ?? (ar ? "واتساب" : "WhatsApp")}</span>
          </a>
        ) : (
          <p className="flex h-10 flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--card-border)] px-3 text-xs text-foreground/70">
            {ar ? "ماكو رقم موبايل" : "No mobile number"}
          </p>
        )}
      </div>
      <p
        className={cn(
          "mt-1.5 flex items-center gap-1.5 pb-0.5 pl-[11px] pr-1.5 text-xs",
          unrung ? "font-semibold text-amber-700 dark:text-amber-400" : "text-foreground/70",
        )}
      >
        {unrung ? <TriangleAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" /> : <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
        <span className="truncate" title={callLine}>{callLine}</span>
      </p>
    </div>
  );
}
