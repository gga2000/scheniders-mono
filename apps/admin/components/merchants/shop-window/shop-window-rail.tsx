"use client";

import { Info, MessageCircle, Phone, Pin, User } from "lucide-react";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { DeskShop } from "@/lib/subscription-desk";
import { CopyableText } from "@/components/shared/copyable-text";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { formatCount, formatDay, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SectionTitle } from "./section-title";
import { SW_CARD, SW_ICON_BTN, SW_LABEL, SW_ROW, SW_VALUE } from "./ui";

const CARD = cn(SW_CARD, "px-[18px] py-3.5");

/** "شخص واحد", "شخصين", "3 أشخاص", "12 شخص": a team's size in Arabic. */
function peopleAr(n: number): string {
  if (n === 1) return "شخص واحد";
  if (n === 2) return "شخصين";
  return `${formatCount(n)} ${n >= 3 && n <= 10 ? "أشخاص" : "شخص"}`;
}

/** Who to call: the shop's number and email, our own staff member on the account, and the last call. */
export function OwnerCard({ tenant, desk }: { tenant: MerchantDetail["tenant"]; desk: DeskShop | null }) {
  const number = ownerWhatsAppNumber(tenant.contact_phone);
  const t = useT();
  const lang = useConsoleLang();
  return (
    <section className={CARD} aria-label={t("Owner", "صاحب المتجر")} data-testid="shop-window-owner">
      <SectionTitle
        icon={User}
        tint="owner"
        aside={
          desk
            ? t(`Account with ${desk.owner_name ?? "nobody yet"}`, `الحساب ويا ${desk.owner_name ?? "محد بعد"}`)
            : undefined
        }
      >
        {t("Owner", "صاحب المتجر")}
      </SectionTitle>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          {tenant.contact_phone ? (
            <CopyableText value={tenant.contact_phone} className="text-[15px] font-semibold tabular-nums text-foreground" />
          ) : (
            <p className="text-[15px] font-semibold text-foreground">{t("No phone number", "ماكو رقم هاتف")}</p>
          )}
          {tenant.contact_email && (
            <div className="mt-0.5">
              <CopyableText value={tenant.contact_email} className="text-[13px] text-foreground/70" />
            </div>
          )}
        </div>
        {number && (
          <div className="flex shrink-0 items-center gap-1.5">
            <a href={`tel:+${number}`} aria-label={t("Call the owner", "اتصل بصاحب المتجر")}
              title={t("Call the owner", "اتصل بصاحب المتجر")}
              className={SW_ICON_BTN}>
              <Phone className="h-4 w-4" aria-hidden />
            </a>
            <a
              href={`https://wa.me/${number}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t("WhatsApp the owner", "راسل صاحب المتجر بالواتساب")}
              title={t("WhatsApp the owner", "راسل صاحب المتجر بالواتساب")}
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
              {t("Last call", "آخر اتصال")}{" "}
              <span className="font-semibold text-foreground">{formatWhen(desk.last_call.at, new Date(), lang)}</span>
              {t(", by ", "، من ")}
              {desk.last_call.by}
              {desk.last_call.outcome && <>: {desk.last_call.outcome}</>}
            </>
          ) : (
            t("Nobody has called this shop yet.", "محد اتصل بهذا المتجر بعد.")
          )}
        </p>
      )}
    </section>
  );
}

/** The newest pinned note, in the order window's soft yellow: what a colleague must know before calling. */
export function PinnedNoteCard({ notes, onOpen }: { notes: MerchantDetail["notes"]; onOpen: () => void }) {
  const t = useT();
  const lang = useConsoleLang();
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
          {t("Pinned note", "ملاحظة مثبّتة")}
          {extra > 0 && t(` · ${extra} more`, ` · بعد ${extra}`)}
        </span>
        <bdi className="mt-0.5 line-clamp-3 block text-[13px] leading-snug text-foreground">{top.content}</bdi>
        <span className="mt-1 block text-[13px] text-foreground/70">{formatWhen(top.updated_at, new Date(), lang)}</span>
      </span>
    </button>
  );
}

/** The shop's plain facts, for the call: where it is, since when, how many people. */
export function ShopFactsCard({ data }: { data: MerchantDetail }) {
  const { tenant, team } = data;
  const people = team.filter((member) => member.status === "active").length;
  const t = useT();
  const lang = useConsoleLang();
  const rows: Array<{ key: string; label: string; value: string }> = [
    { key: "city", label: t("City", "المدينة"), value: tenant.city || t("None", "ماكو") },
    { key: "opened", label: t("Opened", "انفتح"), value: formatDay(tenant.created_at, new Date(), lang) },
    { key: "address", label: t("Store address", "عنوان المتجر"), value: tenant.slug },
    {
      key: "team",
      label: t("Team now", "الفريق هسه"),
      value: t(`${formatCount(people)} ${people === 1 ? "person" : "people"}`, peopleAr(people)),
    },
    {
      key: "charges",
      label: t("Wallet charges, all time", "سحوبات المحفظة، من البداية"),
      value: `${formatCount(Math.round(data.wallet?.total_charged_iqd ?? 0))} IQD`,
    },
  ];
  return (
    <section className={CARD} aria-label={t("Shop details", "تفاصيل المتجر")} data-testid="shop-window-facts">
      <SectionTitle icon={Info} tint="details">{t("Shop details", "تفاصيل المتجر")}</SectionTitle>
      {rows.map((row) => (
        <div key={row.key} className={SW_ROW}>
          <span className={SW_LABEL}>{row.label}</span>
          <bdi className={SW_VALUE}>{row.value}</bdi>
        </div>
      ))}
    </section>
  );
}
