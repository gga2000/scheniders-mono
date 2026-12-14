"use client";

import { Info, MessageCircle, Phone, Pin, User } from "lucide-react";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { DeskShop } from "@/lib/subscription-desk";
import { CopyableText } from "@/components/shared/copyable-text";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { formatCount, formatDay, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { SectionTitle } from "./section-title";
import { SW_CARD, SW_ICON_BTN, SW_LABEL, SW_ROW, SW_VALUE } from "./ui";

const CARD = cn(SW_CARD, "px-[18px] py-3.5");

/** Who to call: the shop's number and email, our own staff member on the account, and the last call. */
export function OwnerCard({ tenant, desk }: { tenant: MerchantDetail["tenant"]; desk: DeskShop | null }) {
  const number = ownerWhatsAppNumber(tenant.contact_phone);
  return (
    <section className={CARD} aria-label="Owner" data-testid="shop-window-owner">
      <SectionTitle icon={User} tint="owner" aside={desk ? `Account with ${desk.owner_name ?? "nobody yet"}` : undefined}>
        Owner
      </SectionTitle>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {tenant.contact_phone ? (
            <CopyableText value={tenant.contact_phone} className="text-[15px] font-semibold tabular-nums text-foreground" />
          ) : (
            <p className="text-[15px] font-semibold text-foreground">No phone number</p>
          )}
          {tenant.contact_email && (
            <div className="mt-0.5">
              <CopyableText value={tenant.contact_email} className="text-[13px] text-foreground/70" />
            </div>
          )}
        </div>
        {number && (
          <div className="flex shrink-0 items-center gap-1.5">
            <a href={`tel:+${number}`} aria-label="Call the owner" title="Call the owner" className={SW_ICON_BTN}>
              <Phone className="h-4 w-4" aria-hidden />
            </a>
            <a
              href={`https://wa.me/${number}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="WhatsApp the owner"
              title="WhatsApp the owner"
              className={cn(SW_ICON_BTN, "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-400/25 dark:bg-emerald-400/10 dark:text-emerald-300")}
            >
              <MessageCircle className="h-4 w-4" aria-hidden />
            </a>
          </div>
        )}
      </div>
      {desk && (
        <p className="mt-2.5 border-t border-[var(--card-border)] pt-2.5 text-[13px] text-foreground/75">
          {desk.last_call ? (
            <>
              Last call <span className="font-semibold text-foreground">{formatWhen(desk.last_call.at)}</span>, by {desk.last_call.by}
              {desk.last_call.outcome && <>: {desk.last_call.outcome}</>}
            </>
          ) : (
            "Nobody has called this shop yet."
          )}
        </p>
      )}
    </section>
  );
}

/** The newest pinned note, in the order window's soft yellow: what a colleague must know before calling. */
export function PinnedNoteCard({ notes, onOpen }: { notes: MerchantDetail["notes"]; onOpen: () => void }) {
  const pinned = notes
    .filter((note) => note.is_pinned)
    .sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
  const [top] = pinned;
  if (!top) return null;
  const extra = pinned.length - 1;
  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="shop-window-pinned"
      className="flex w-full items-start gap-2.5 rounded-[18px] border border-amber-200 bg-amber-50 px-[18px] py-3.5 text-left transition-colors hover:bg-amber-100/70 dark:border-amber-400/25 dark:bg-amber-400/10"
    >
      <Pin className="mt-0.5 h-4 w-4 shrink-0 -rotate-45 text-[var(--ink-amber)]" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-bold text-[var(--ink-amber)]">
          Pinned note{extra > 0 && ` · ${extra} more`}
        </span>
        <bdi className="mt-0.5 line-clamp-3 block text-[13px] leading-snug text-foreground">{top.content}</bdi>
        <span className="mt-1 block text-[13px] text-foreground/70">{formatWhen(top.updated_at)}</span>
      </span>
    </button>
  );
}

/** The shop's plain facts, for the call: where it is, since when, how many people. */
export function ShopFactsCard({ data }: { data: MerchantDetail }) {
  const { tenant, team } = data;
  const people = team.filter((member) => member.status === "active").length;
  const rows: Array<{ label: string; value: string }> = [
    { label: "City", value: tenant.city || "None" },
    { label: "Opened", value: formatDay(tenant.created_at) },
    { label: "Store address", value: tenant.slug },
    { label: "Team now", value: `${formatCount(people)} ${people === 1 ? "person" : "people"}` },
    { label: "Wallet charges, all time", value: `${formatCount(Math.round(data.wallet?.total_charged_iqd ?? 0))} IQD` },
  ];
  return (
    <section className={CARD} aria-label="Shop details" data-testid="shop-window-facts">
      <SectionTitle icon={Info} tint="details">Shop details</SectionTitle>
      {rows.map((row) => (
        <div key={row.label} className={SW_ROW}>
          <span className={SW_LABEL}>{row.label}</span>
          <bdi className={SW_VALUE}>{row.value}</bdi>
        </div>
      ))}
    </section>
  );
}
