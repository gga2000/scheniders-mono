"use client";

import Link from "next/link";
import { ExternalLink, Loader2, Phone, Pin, UserRound } from "lucide-react";
import { toast } from "sonner";
import { planLabel, statusLabel } from "@/types/admin";
import { SupportShopCheck } from "@/components/support/support-shop-check";
import { SupportCallList } from "@/components/support/support-call-list";
import { SupportViewButton } from "@/components/support/support-view-button";
import { useLiveTick } from "@/hooks/use-live-tick";
import { useSupportTakeShop } from "@/hooks/use-support-cases";
import {
  SUPPORT_REASON_LABELS,
  SUPPORT_REASON_LABELS_AR,
  SUPPORT_STATUS_LABELS,
  SUPPORT_STATUS_LABELS_AR,
  type SupportShopCard as ShopCard,
} from "@/lib/support";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { planText, STATUS_LABELS_AR } from "@/components/merchants/virtualized-merchant-table";
import { effectiveStatus } from "@/lib/effective-status";
import { formatDay, formatIQD } from "@/lib/format";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-xs text-foreground-muted">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}

const RUNNING = new Set(["trialing", "active"]);
const SHOP_OPEN = new Set(["trial", "active"]);

/**
 * When the shop's month ends, and "Renews" only when it will (round 21, data
 * new 2). The row said "Renews" for any end: an unpaid ended trial, the
 * internal plan, a shop with renewal off (which locks instead). The renewal
 * charges a trialing or active month with renewal on, on an open shop. A
 * paused, held or cancelled shop is not charged while it is stopped
 * (renew_subscription_core answers on_hold), so its end is only a date until
 * it has passed. The internal plan never renews, and a subscription that
 * ended has no month.
 */
function MonthEndRow({ shop, now }: { shop: ShopCard; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const day = (at: string) => formatDay(at, new Date(now), lang);
  const sub = shop.subscription;
  const end = sub?.current_period_end;
  if (!sub || !end || sub.plan === "internal" || shop.tenant.plan === "internal") return null;
  const running = RUNNING.has(sub.status);
  if (!running && sub.status !== "past_due") return null;
  // The demo store renews each month at no charge, whatever the switch says (B13).
  if (running && shop.tenant.is_demo) {
    return (
      <Row
        label={t("Renews", "يتجدد")}
        value={t(`${day(end)}, never charged (demo store)`, `${day(end)}، ما تنسحب فلوس أبد (متجر ديمو)`)}
      />
    );
  }
  const ended = Date.parse(end) <= now;
  const stopped = !SHOP_OPEN.has(shop.tenant.status);
  if (running && sub.auto_renew && !stopped) return <Row label={t("Renews", "يتجدد")} value={day(end)} />;
  if (running && sub.auto_renew && !ended) return <Row label={t("Ends", "ينتهي")} value={day(end)} />;
  const status = shop.tenant.status;
  const why =
    sub.status === "past_due"
      ? t("unpaid", "ما مدفوع")
      : !sub.auto_renew
        ? t("not renewed (renewal off)", "ما تجدد (التجديد مطفي)")
        : t(`not charged while ${statusLabel(status).toLowerCase()}`, `ما تنسحب فلوس وهو ${STATUS_LABELS_AR[status] ?? status}`);
  return <Row label={ended ? t("Ended", "انتهى") : t("Ends", "ينتهي")} value={`${day(end)}${t(",", "،")} ${why}`} />;
}

/** Who is writing to us: the facts staff need before they answer. */
export function SupportShopCard({ shop, caseId }: { shop: ShopCard; caseId: string }) {
  const t = useT();
  const lang = useConsoleLang();
  const ar = lang === "ar";
  const heading = ar ? "tracking-normal" : "uppercase tracking-wider";
  const { tenant } = shop;
  const now = useLiveTick(60_000);
  const day = (at: string) => formatDay(at, new Date(now), lang);

  return (
    <div className="flex h-full flex-col overflow-y-auto">
      <div className="border-b border-[var(--card-border)] p-4">
        <p dir="auto" className="text-base font-bold text-foreground">
          {tenant.business_name}
        </p>
        <p className="mt-0.5 text-xs text-foreground-muted">
          {tenant.display_id ? t(`Shop #${tenant.display_id}`, `متجر #${tenant.display_id}`) : t("Shop", "متجر")}
          {tenant.city ? ` · ${tenant.city}` : ""}
        </p>
        <Link
          href={`/merchants/${tenant.id}`}
          className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          {t("Open merchant page", "افتح صفحة التاجر")}
        </Link>
        <div className="mt-2">
          <SupportViewButton tenantId={tenant.id} />
        </div>
      </div>

      <ShopOwner tenantId={tenant.id} owner={shop.owner} />

      <div className="border-b border-[var(--card-border)] p-4">
        <SupportShopCheck key={caseId} caseId={caseId} />
      </div>

      <dl className="divide-y divide-[var(--card-border)] px-4">
        <Row label={t("Plan", "الخطة")} value={ar ? planText(tenant.plan, lang) : planLabel(tenant.plan)} />
        {/* The Merchants page's word for each status: "Paused" for a pause. */}
        <Row label={t("Status", "الحالة")} value={ar ? (STATUS_LABELS_AR[tenant.status] ?? tenant.status) : statusLabel(tenant.status)} />
        {/* A paused trial still ends, and "Needs us" lists it as "Trial ends soon". */}
        {effectiveStatus(tenant.status, tenant.restrictions) === "trial" && tenant.trial_ends_at && (
          <Row label={t("Trial ends", "تنتهي التجربة")} value={day(tenant.trial_ends_at)} />
        )}
        <MonthEndRow shop={shop} now={now} />
        <Row
          label={t("Wallet", "المحفظة")}
          value={shop.walletBalanceIqd === null ? t("No wallet", "ماكو محفظة") : formatIQD(shop.walletBalanceIqd)}
        />
        <Row label={t("Orders, last 7 days", "الطلبات، آخر 7 أيام")} value={shop.ordersLast7Days.toLocaleString("en-US")} />
        <Row label={t("Orders, all time", "الطلبات، كل الوقت")} value={shop.ordersTotal.toLocaleString("en-US")} />
        <Row label={t("Team", "الفريق")} value={shop.teamSize.toLocaleString("en-US")} />
        <Row label={t("Joined", "انضم")} value={day(tenant.created_at)} />
        {tenant.contact_phone && <Row label={t("Phone", "الموبايل")} value={<span dir="ltr">{tenant.contact_phone}</span>} />}
      </dl>

      {shop.pinnedNotes.length > 0 && (
        <div className="border-t border-[var(--card-border)] p-4">
          <p className={`mb-2 flex items-center gap-1.5 text-xs font-semibold ${heading} text-foreground/70`}>
            <Pin className="h-3.5 w-3.5" />
            {t("Pinned notes", "ملاحظات مثبّتة")}
          </p>
          <ul className="space-y-2">
            {shop.pinnedNotes.map((note) => (
              <li key={note.id} dir="auto" className="rounded-lg bg-amber-500/5 p-2.5 text-[13px] text-foreground">
                {note.content}
              </li>
            ))}
          </ul>
        </div>
      )}

      {shop.calls.length > 0 && (
        <div className="border-t border-[var(--card-border)] p-4">
          <p className={`mb-2 flex items-center gap-1.5 text-xs font-semibold ${heading} text-foreground/70`}>
            <Phone className="h-3.5 w-3.5" />
            {t("Last calls", "آخر الاتصالات")}
          </p>
          <SupportCallList calls={shop.calls} now={now} />
        </div>
      )}

      <div className="border-t border-[var(--card-border)] p-4">
        <p className={`mb-2 text-xs font-semibold ${heading} text-foreground/70`}>
          {t("Earlier conversations", "محادثات قبل")}
        </p>
        {shop.earlierCases.length === 0 ? (
          <p className="text-[13px] text-foreground-muted">{t("First time this shop writes to us.", "أول مرة هذا المتجر يكتبلنا.")}</p>
        ) : (
          <ul className="space-y-1.5">
            {shop.earlierCases.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-2 text-[13px]">
                <span className="text-foreground">
                  {c.reason
                    ? (ar ? SUPPORT_REASON_LABELS_AR : SUPPORT_REASON_LABELS)[c.reason]
                    : (ar ? SUPPORT_STATUS_LABELS_AR : SUPPORT_STATUS_LABELS)[c.status]}
                </span>
                <span className="text-xs text-foreground-muted">{day(c.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The shop's named support person, the one its Help chat shows. */
function ShopOwner({ tenantId, owner }: { tenantId: string; owner: ShopCard["owner"] }) {
  const t = useT();
  const take = useSupportTakeShop();

  return (
    <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-4 py-3">
      <div className="min-w-0">
        <p className="text-xs text-foreground-muted">{t("Support person", "مسؤول الدعم")}</p>
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-foreground">
          <UserRound className="h-3.5 w-3.5 shrink-0" />
          {owner === null ? t("Nobody yet", "محد بعد") : owner.isMe ? t("You", "إنت") : <span dir="auto">{owner.name}</span>}
        </p>
      </div>
      {!owner?.isMe && (
        <button
          type="button"
          disabled={take.isPending}
          onClick={() =>
            take.mutate(tenantId, {
              onSuccess: () =>
                toast.success(t("This shop is yours now. Its Help chat shows your name.", "هذا المتجر صار إلك. محادثة المساعدة مالته تطلّع اسمك.")),
              onError: (error) => toast.error(error.message),
            })
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
        >
          {take.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {t("Take this shop", "خذ هذا المتجر")}
        </button>
      )}
    </div>
  );
}
