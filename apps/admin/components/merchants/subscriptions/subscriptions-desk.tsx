"use client";

import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, CreditCard, SearchX, Store } from "lucide-react";
import { BulkActionDialog } from "@/components/merchants/bulk-action-dialog";
import { MerchantBulkBar } from "@/components/merchants/merchant-bulk-bar";
import { FilterDropdown, planOptions } from "@/components/merchants/merchant-filter-bar-v2";
import { MerchantsThinBar } from "@/components/merchants/merchants-thin-bar";
import { ScrollingToolbar } from "@/components/merchants/scrolling-toolbar";
import { IconTile } from "@/components/shared/kit";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { useSubscriptionDesk } from "@/hooks/use-subscription-desk";
import { downloadSelectedShops } from "@/lib/download-export";
import { formatCount } from "@/lib/format";
import {
  DESK_PAGE_SIZE,
  MAIN_STATES,
  SUBSCRIPTION_STATES,
  stateFacts,
  type DeskAnswer,
  type SubscriptionState,
} from "@/lib/subscription-desk";
import { useAdminStore } from "@/store/use-admin-store";
import { useShopWindow } from "@/store/use-shop-window";
import { cn } from "@/lib/utils";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { shopsWordAr } from "@/lib/support-owners";
import { TONE } from "./state-pill";
import { SubscriptionCard } from "./subscription-card";
import { SubscriptionSheet } from "./subscription-sheet";
import { SubscriptionCardsSkeleton, SubscriptionSheetSkeleton } from "./subscriptions-skeleton";
import { SubscriptionsSearch } from "./subscriptions-search";
import { SubscriptionsToolbar } from "./subscriptions-toolbar";

/** The search box waits this long after the last key before it asks the server. */
const SEARCH_WAIT_MS = 300;

function NumbersBar({ bar }: { bar: DeskAnswer["bar"] | undefined }) {
  const t = useT();
  // No numbers until they are read: a zero here would pass for a real total.
  const n = (value: number | undefined) => (value === undefined ? "—" : formatCount(value));
  const tiles: Array<{ label: string; value: string; note?: string; alert?: "note" | "value" }> = [
    {
      label: t("Paying shops", "متاجر تدفع"),
      value: n(bar?.paying),
      note: bar ? t(`${formatCount(bar.new_paying_30d)} first paid in 30 days`, `أول دفعة خلال 30 يوم: ${formatCount(bar.new_paying_30d)}`) : undefined,
    },
    { label: t("Plan prices a month", "أسعار الباقات بالشهر"), value: n(bar?.plan_prices_iqd), note: t("IQD, paying shops, with add-ons", "IQD، المتاجر اللي تدفع، ويا الإضافات") },
    { label: t("Our fees, 30 days", "رسومنا، 30 يوم"), value: n(bar?.fees_30d_iqd), note: "IQD" },
    {
      label: t("Renew in 7 days", "تتجدد خلال 7 أيام"),
      value: n(bar?.renews_7d),
      note: bar ? t(`${formatCount(bar.renews_7d_short)} cannot cover it`, `${formatCount(bar.renews_7d_short)} ما تكفي محفظتهم`) : undefined,
      alert: (bar?.renews_7d_short ?? 0) > 0 ? "note" : undefined,
    },
    { label: t("Locked, not paid", "مقفولة، ما دافعة"), value: n(bar?.locked), alert: (bar?.locked ?? 0) > 0 ? "value" : undefined },
    {
      label: t("On trial", "بالتجربة"),
      value: n(bar?.trials),
      note: bar ? t(`${formatCount(bar.trials_ending)} end within 3 days`, `${formatCount(bar.trials_ending)} تخلص خلال 3 أيام`) : undefined,
    },
  ];
  return (
    <div className="grid grid-cols-6 rounded-2xl bg-[#1c1b19] text-white py-4 dark:ring-1 dark:ring-white/10">
      {tiles.map((tile) => (
        <div key={tile.label} className="px-5 border-r border-white/10 last:border-r-0">
          <p className="text-xs text-white/60">{tile.label}</p>
          <p className={cn("mt-1 text-2xl font-bold tabular-nums", tile.alert === "value" && "text-red-300")}>{tile.value}</p>
          {tile.note && <p className={cn("mt-0.5 text-xs", tile.alert === "note" ? "text-red-300 font-semibold" : "text-white/60")}>{tile.note}</p>}
        </div>
      ))}
    </div>
  );
}

function StateChip({
  label,
  count,
  tone,
  picked,
  onPick,
  hint,
}: {
  label: string;
  count: number | undefined;
  tone: keyof typeof TONE;
  picked: boolean;
  onPick: () => void;
  hint?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={picked}
      onClick={onPick}
      title={hint}
      className={cn(
        "inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold transition-shadow",
        TONE[tone].soft,
        picked && cn("ring-2", TONE[tone].ring),
      )}
    >
      {label}
      <span className="rounded-full bg-white/70 dark:bg-black/30 px-2 text-xs tabular-nums">{count === undefined ? "—" : formatCount(count)}</span>
    </button>
  );
}

/**
 * Merchants > Subscriptions. Every customer shop sits in exactly one money
 * state, the chips count them and add up to All, and the list comes most
 * urgent first, so its top is the day's call list. Cards or one line a shop, picked with the two Subscription buttons in the view switch.
 */
export function SubscriptionsDesk({ langSwitch }: { langSwitch?: ReactNode }) {
  const t = useT();
  const lang = useConsoleLang();
  const [state, setState] = useState<SubscriptionState | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showMore, setShowMore] = useState(false);
  const [bulkAction, setBulkAction] = useState<string | null>(null);

  const look = useAdminStore((s) => s.subscriptionsLook);
  const selected = useAdminStore((s) => s.selectedMerchants);
  const toggle = useAdminStore((s) => s.toggleMerchantSelection);
  const clearSelection = useAdminStore((s) => s.clearSelection);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(typed);
      setPage(1);
    }, SEARCH_WAIT_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  // Ticks made in another view belong to its list: this view starts with none, and leaves none behind.
  useEffect(() => {
    clearSelection();
    return () => clearSelection();
  }, [clearSelection]);

  // A tick stays with the page it was made on: the bulk window names plans from the shops on screen.
  useEffect(() => {
    clearSelection();
  }, [state, plan, search, page, clearSelection]);

  const read = useSubscriptionDesk({ state, plan, search, page });
  const { data, isLoading, isError, error, isFetching, refetch } = read;

  function pick(next: SubscriptionState | null) {
    setState(next);
    setPage(1);
  }

  function pickPlan(next: string | null) {
    setPlan(next);
    setPage(1);
  }

  function handleBulkAction(action: string) {
    if (action === "export") {
      downloadSelectedShops([...selected]).catch(() => toast.error(t("The export failed. Try again.", "ما كدرنا نصدّر. جرّب مرة ثانية.")));
      return;
    }
    setBulkAction(action);
  }

  const counts = data?.counts;
  // A state under "More" comes out on its own once it is picked or has shops in it.
  const moreStates = SUBSCRIPTION_STATES.filter((s) => !MAIN_STATES.includes(s));
  const moreCount = counts ? moreStates.reduce((sum, s) => sum + (counts[s] ?? 0), 0) : undefined;
  const pages = data ? Math.max(1, Math.ceil(data.total / DESK_PAGE_SIZE)) : 1;
  const shops = data?.shops ?? [];
  // The shop window pages through this page of shops, in its order.
  const setShopQueue = useShopWindow((s) => s.setQueue);
  const queueKey = shops.map((shop) => shop.id).join(",");
  useEffect(() => {
    setShopQueue(queueKey ? queueKey.split(",") : []);
  }, [queueKey, setShopQueue]);

  const stateChips = (
    <div className="flex flex-wrap items-center gap-2">
      <StateChip label={t("All", "الكل")} count={data?.all} tone="grey" picked={state === null} onPick={() => pick(null)} />
      {SUBSCRIPTION_STATES.filter((s) => MAIN_STATES.includes(s) || showMore || state === s)
        .sort((a, b) => Number(MAIN_STATES.includes(b)) - Number(MAIN_STATES.includes(a)))
        .map((s) => (
          <StateChip
            key={s}
            label={stateFacts(s, lang).label}
            hint={stateFacts(s, lang).hint}
            count={counts ? (counts[s] ?? 0) : undefined}
            tone={stateFacts(s).tone}
            picked={state === s}
            onPick={() => pick(s)}
          />
        ))}
      <button
        type="button"
        aria-expanded={showMore}
        onClick={() => setShowMore((v) => !v)}
        className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm font-semibold text-foreground/70 hover:text-foreground border border-[var(--card-border)]"
      >
        {showMore ? t("Less", "أقل") : t("More", "المزيد")}
        {!showMore && moreCount !== undefined && (
          <span className="rounded-full bg-foreground/5 px-2 text-xs tabular-nums">{formatCount(moreCount)}</span>
        )}
      </button>
    </div>
  );

  return (
    <div className="p-4 md:p-6 space-y-4 merchants-page">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold text-foreground">{t("Subscriptions", "الاشتراكات")}</h1>
          <p className="text-sm text-foreground/60">
            {t(
              "Every shop in one money state, most urgent first. The demo store and prospect stores are not counted.",
              "كل متجر بحالة فلوس وحدة، الأكثر استعجال أول. متجر العرض والمتاجر المحتملة ما تنحسب.",
            )}
          </p>
        </div>
        {langSwitch}
      </div>

      <NumbersBar bar={data?.bar} />

      <ScrollingToolbar
        listKey={JSON.stringify([state, plan, search])}
        full={(onThin) => (
          <div className={cn("rounded-3xl bg-[var(--card-bg)] border border-[var(--card-border)] p-5 space-y-4", onThin && "shadow-xl shadow-black/10")}>
            <SubscriptionsToolbar
              typed={typed}
              onTyped={setTyped}
              plan={plan}
              onPlan={pickPlan}
              shownIds={shops.map((shop) => shop.id)}
              total={data?.total}
              isFetching={isFetching}
              onRefresh={() => refetch()}
              onThin={onThin}
            />
            {stateChips}
          </div>
        )}
        thin={(onFull) => (
          <MerchantsThinBar
            count={data?.total}
            search={<SubscriptionsSearch typed={typed} onTyped={setTyped} hint={t("Name, number, phone", "اسم، رقم، موبايل")} />}
            filters={
              <div className="space-y-3">
                {stateChips}
                <FilterDropdown icon={CreditCard} label={t("Plan", "الباقة")} value={plan} options={planOptions(t)} onChange={pickPlan} />
              </div>
            }
            filtersOn={Number(state !== null) + Number(plan !== null)}
            selectedCount={selected.size}
            onClearSelection={clearSelection}
            onFull={onFull}
          />
        )}
      />

      <StaleLine read={read} what={t("the subscriptions", "الاشتراكات")} kept="list" />

      {isLoading ? (
        <div className="space-y-3" aria-busy="true" aria-label={t("Loading the subscriptions", "دا نحمّل الاشتراكات")}>
          {look === "cards" ? <SubscriptionCardsSkeleton /> : <SubscriptionSheetSkeleton />}
        </div>
      ) : isError && !data ? (
        <LoadError what={t("the subscriptions", "الاشتراكات")} shows="list" error={error} onRetry={() => refetch()} retrying={isFetching} />
      ) : shops.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--card-border)] p-10 text-center">
          <div className="mb-3 flex justify-center">
            <IconTile icon={state || search.trim() || plan ? SearchX : Store} tone="grey" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {lang === "ar"
              ? search.trim()
                ? `ماكو متجر يطابق "${search.trim()}"${state ? " بهاي الحالة" : ""}.`
                : state
                  ? `ماكو متجر "${stateFacts(state, lang).label}" هسه.`
                  : "ماكو متاجر بعد."
              : search.trim()
                ? `No shop matches "${search.trim()}"${state ? " in this state" : ""}.`
                : state
                  ? `No shop is "${stateFacts(state).label}" right now.`
                  : "No shops yet."}
          </p>
          {!state && !search.trim() && !plan && (
            <p className="mt-1 text-xs text-foreground/70">
              {t("Shops show up here as soon as they sign up.", "المتاجر تطلع هنا أول ما تسجّل.")}
            </p>
          )}
          {(state || search.trim() || plan) && (
            <button
              type="button"
              onClick={() => {
                pick(null);
                setPlan(null);
                setTyped("");
              }}
              className="mt-3 text-sm font-semibold underline text-foreground/80 hover:text-foreground"
            >
              {t("Show every shop", "طلّع كل المتاجر")}
            </button>
          )}
        </div>
      ) : look === "cards" ? (
        <div className="space-y-3">
          {shops.map((shop) => (
            <SubscriptionCard key={shop.id} shop={shop} selected={selected.has(shop.id)} onToggle={toggle} />
          ))}
        </div>
      ) : (
        <SubscriptionSheet shops={shops} selected={selected} onToggle={toggle} />
      )}

      {data && pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            {t("Previous", "السابقة")}
          </button>
          <span className="text-foreground/70 tabular-nums">
            {lang === "ar"
              ? `صفحة ${page} من ${pages} · ${shopsWordAr(data.total)}`
              : `Page ${page} of ${pages} · ${formatCount(data.total)} shops`}
          </span>
          <button
            type="button"
            disabled={page >= pages}
            onClick={() => setPage((p) => p + 1)}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--card-border)] px-3 py-1.5 font-semibold disabled:opacity-40"
          >
            {t("Next", "الجاية")}
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <MerchantBulkBar selectedCount={selected.size} onClearSelection={clearSelection} onBulkAction={handleBulkAction} compare={false} />
      <BulkActionDialog
        action={bulkAction}
        selectedCount={selected.size}
        selectedIds={[...selected]}
        planOf={bulkAction === "change-plan" ? new Map(shops.map((s) => [s.id, s.plan])) : undefined}
        onClose={() => setBulkAction(null)}
        onSuccess={() => {
          clearSelection();
          refetch();
        }}
      />
    </div>
  );
}
