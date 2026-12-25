"use client";

import { CalendarClock, CalendarX, Info, KeyRound, Lock, MessageCircle, Phone, Pin, User } from "lucide-react";
import type { MerchantDetail } from "@/hooks/use-merchant-detail";
import type { DeskShop } from "@/lib/subscription-desk";
import { CopyableText } from "@/components/shared/copyable-text";
import { outcomeWords } from "@/components/merchants/subscriptions/shop-facts";
import { cityName } from "@/lib/shop-city";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { formatCount, formatDay, formatDayTime, formatWhen } from "@/lib/format";
import type { WindowFacts } from "@/lib/shop-window-facts";
import { renewalOffWords } from "@/lib/support";
import { useShopWindow } from "@/store/use-shop-window";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { SectionTitle } from "./section-title";
import type { RailForm } from "./shop-window-forms";
import { SW_CARD, SW_ICON_BTN, SW_LABEL, SW_ROW, SW_VALUE } from "./ui";

const CARD = cn(SW_CARD, "px-[18px] py-3.5");

/** "شخص واحد", "شخصين", "3 أشخاص", "12 شخص": a team's size in Arabic. */
function peopleAr(n: number): string {
  if (n === 1) return "شخص واحد";
  if (n === 2) return "شخصين";
  return `${formatCount(n)} ${n >= 3 && n <= 10 ? "أشخاص" : "شخص"}`;
}

/** The owner's login steps the card offers, by who may take them (package 3, idea 26). */
export interface OwnerSteps {
  /** Every staff member who handles support: a login link to the owner's own email. */
  canSendLink: boolean;
  /** Ali only: the phone and the login email. */
  canChangeLogin: boolean;
  open: RailForm | null;
  waiting: boolean;
  onOpen: (form: RailForm) => void;
}

const STEP_BTN =
  "inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-lg border border-[var(--card-border)] px-1.5 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/[0.05] disabled:cursor-wait disabled:opacity-60 aria-pressed:border-foreground aria-pressed:ring-1 aria-pressed:ring-foreground";

/** Who to call: the shop's number and email, our own staff member on the account, and the last call. */
export function OwnerCard({
  tenant,
  desk,
  facts = null,
  steps,
}: {
  tenant: Pick<MerchantDetail["tenant"], "contact_phone" | "contact_email">;
  desk: DeskShop | null;
  /** The window's facts: the owner's login email, other shops it opens, a promised call. */
  facts?: WindowFacts | null;
  steps?: OwnerSteps;
}) {
  const goTo = useShopWindow((s) => s.open);
  const number = ownerWhatsAppNumber(tenant.contact_phone);
  const t = useT();
  const lang = useConsoleLang();
  const onlyAli = t("Only Ali can change the phone or the login email.", "بس علي يكدر يغيّر الرقم أو إيميل الدخول.");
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
      {facts?.owner.email && facts.owner.email !== tenant.contact_email && (
        <p className="mt-1.5 flex min-w-0 items-center gap-1.5 text-[13px] text-foreground/70">
          <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {t("Signs in as", "يدخل بـ")}{" "}
          <bdi className="min-w-0 truncate font-semibold text-foreground" title={facts.owner.email}>
            {facts.owner.email}
          </bdi>
        </p>
      )}
      {facts && facts.owner.other_shops.length > 0 && (
        <div className="mt-1.5 text-[13px] text-foreground/70">
          {t("This login also opens:", "هذا الحساب يفتح هم:")}{" "}
          {facts.owner.other_shops.map((shop, i) => (
            <span key={shop.id}>
              {i > 0 && "، "}
              <button
                type="button"
                onClick={() => goTo(shop.id)}
                title={shop.name}
                className="font-semibold text-foreground underline decoration-foreground/25 underline-offset-2 hover:decoration-foreground"
              >
                <bdi>{shop.name}</bdi> <span className="tabular-nums">#{shop.code}</span>
              </button>
            </span>
          ))}
        </div>
      )}
      {steps && (steps.canSendLink || steps.canChangeLogin) && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1" data-testid="owner-steps">
          {steps.canSendLink && (
            <button
              type="button"
              disabled={steps.waiting}
              aria-pressed={steps.open === "login-link"}
              onClick={() => steps.onOpen("login-link")}
              className={STEP_BTN}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden />
              {t("Send login link", "دز رابط دخول")}
            </button>
          )}
          {steps.canChangeLogin && (
            <>
              <button
                type="button"
                disabled={steps.waiting}
                aria-pressed={steps.open === "owner-phone"}
                onClick={() => steps.onOpen("owner-phone")}
                title={onlyAli}
                className={STEP_BTN}
              >
                <Lock className="h-3 w-3 text-foreground/60" aria-hidden />
                {t("Change phone", "غيّر الرقم")}
              </button>
              <button
                type="button"
                disabled={steps.waiting}
                aria-pressed={steps.open === "owner-email"}
                onClick={() => steps.onOpen("owner-email")}
                title={onlyAli}
                className={STEP_BTN}
              >
                <Lock className="h-3 w-3 text-foreground/60" aria-hidden />
                {t("Change email", "غيّر الإيميل")}
              </button>
            </>
          )}
        </div>
      )}
      {/* The open call form says it itself. */}
      {facts?.renewal_call && steps?.open !== "call" && (
        <div className="mt-2.5 flex items-start gap-1.5 rounded-lg bg-amber-100 px-2.5 py-1.5 text-[13px] text-amber-900 dark:bg-amber-400/15 dark:text-amber-200" data-testid="renewal-call">
          <CalendarX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <p className="min-w-0">
            <span className="block font-semibold">{renewalOffWords(facts.renewal_call.topic, lang)}</span>
            <span className="block">
              {t(`Call them ${formatDayTime(facts.renewal_call.due_at)}`, `اتصل بيه ${formatDayTime(facts.renewal_call.due_at, new Date(), "ar")}`)}
            </span>
          </p>
        </div>
      )}
      {facts?.call_back && (
        <p className="mt-2.5 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[13px] font-semibold text-[var(--ink-blue)] dark:bg-indigo-400/10">
          <CalendarClock className="h-4 w-4 shrink-0" aria-hidden />
          {t(`Call back promised: ${formatDayTime(facts.call_back.due_at)}`, `وعدناه نتصل: ${formatDayTime(facts.call_back.due_at, new Date(), "ar")}`)}
        </p>
      )}
      {desk && (
        <p className="mt-2.5 border-t border-[var(--card-border)] pt-2.5 text-[13px] text-foreground/75">
          {desk.last_call ? (
            <>
              {t("Last call", "آخر اتصال")}{" "}
              <span className="font-semibold text-foreground">{formatWhen(desk.last_call.at, new Date(), lang)}</span>
              {t(", by ", "، من ")}
              {desk.last_call.by}
              {desk.last_call.outcome && <>: {outcomeWords(desk.last_call.outcome, lang)}</>}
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
    { key: "city", label: t("City", "المدينة"), value: tenant.city ? cityName(tenant.city, lang) : t("None", "ماكو") },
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
