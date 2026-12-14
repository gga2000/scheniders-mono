"use client";

import Link from "next/link";
import { MessageCircle, Phone, ArrowUpRight } from "lucide-react";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { reminderLink, type DeskShop } from "@/lib/subscription-desk";
import { cn } from "@/lib/utils";
import { useShopLink } from "@/components/merchants/shop-window/use-shop-link";

const BTN = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors";

/** What staff ask the owner for in this state: the word on the WhatsApp button. */
export const ASK: Partial<Record<DeskShop["state"], string>> = {
  unpaid_locked: "Ask for payment",
  trial_unpaid: "Ask to subscribe",
  renew_short: "Remind to top up",
  trial_ending: "Check in",
  renewal_off: "Ask about renewal",
};

/**
 * The row's and the card's buttons: the shop page, and the owner on WhatsApp
 * (from the staff member's own WhatsApp, the message ready) or by phone. A
 * number that is not an Iraqi mobile shows neither, instead of a dead link.
 */
export function ShopActions({ shop, compact = false }: { shop: DeskShop; compact?: boolean }) {
  const shopLink = useShopLink();
  const whatsapp = reminderLink(shop);
  const number = ownerWhatsAppNumber(shop.phone);
  const ask = ASK[shop.state];
  return (
    <div className={cn("flex items-center gap-1.5", !compact && "flex-wrap")}>
      {whatsapp && (
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          title={compact ? `${ask ?? "WhatsApp"} on WhatsApp` : undefined}
          aria-label={compact ? `${ask ?? "Message"} on WhatsApp` : undefined}
          className={cn(
            BTN,
            ask
              ? "bg-foreground text-background hover:bg-foreground/85"
              : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-400/15 dark:text-emerald-300",
          )}
        >
          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
          {!compact && (ask ?? "WhatsApp")}
        </a>
      )}
      {number && !compact && (
        <a href={`tel:+${number}`} className={cn(BTN, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5")}>
          <Phone className="w-3.5 h-3.5" aria-hidden="true" />
          Call
        </a>
      )}
      {!compact && <Link
        href={`/merchants/${shop.id}`}
        onClick={shopLink(shop.id)}
        className={cn(BTN, "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground hover:bg-foreground/5")}
      >
        Open shop
        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
      </Link>}
    </div>
  );
}
