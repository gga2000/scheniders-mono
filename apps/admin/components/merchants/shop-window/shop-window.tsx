"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { History, X } from "lucide-react";
import { getMerchantCode } from "@scheniders/shared";
import { Dialog, DialogDescription, DialogTitle, DialogWindowContent } from "@scheniders/ui/dialog";
import { useMerchantDetail, type MerchantDetail } from "@/hooks/use-merchant-detail";
import { useDeskShop } from "@/hooks/use-desk-shop";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { hasPermission } from "@/lib/admin-permissions";
import { ownerWhatsAppNumber } from "@/lib/owner-whatsapp";
import { keptRequestIds } from "@/lib/request-ids";
import { freeDaysKind, isSubscriptionRunning, moreActions, shopActionKey, type MoreAction, type ShopFacts } from "@/lib/shop-actions";
import { askState } from "@/lib/subscription-desk";
import { shopStatusLine } from "@/lib/shop-status";
import { loadFailureKind } from "@/lib/load-failure";
import type { AdminAction, TenantRestrictions } from "@/types/admin";
import { queuePlace, useShopWindow } from "@/store/use-shop-window";
import { LoadError } from "@/components/shared/load-error";
import { StaleLine } from "@/components/shared/stale-line";
import { BillingLockCard } from "@/components/merchants/detail/billing-lock-card";
import { LimitedBanner } from "@/components/merchants/detail/limited-banner";
import { RecentOrdersSection } from "@/components/merchants/detail/recent-orders-section";
import { TimelineTab } from "@/components/merchants/detail/timeline-tab";
import { UsageTab } from "@/components/merchants/detail/usage-tab";
import { TeamTab } from "@/components/merchants/detail/team-tab";
import { DeleteShopDialog } from "@/components/merchants/detail/delete-shop-dialog";
import { useRereadShop } from "@/components/merchants/detail/action-ui";
import { OnboardingChecklist } from "@/components/merchants/onboarding-checklist";
import { cn } from "@/lib/utils";
import { ConsoleLangProvider, useConsoleLang, useMerchantsLang, useT } from "@/lib/console-lang";
import { ShopWindowHeader } from "./shop-window-header";
import { ShopWindowVerdict } from "./shop-window-verdict";
import { nextShortCharge, ShopWindowOverview, windowStop } from "./shop-window-overview";
import { shopInLists, ShopWindowSkeleton } from "./shop-window-skeleton";
import { OwnerCard, PinnedNoteCard, ShopFactsCard } from "./shop-window-rail";
import { ShopWindowForm, type RailForm } from "./shop-window-forms";
import { ShopWindowRound } from "./shop-window-round";
import { ShopWindowFooter } from "./shop-window-footer";
import { SectionTitle } from "./section-title";
import { verdictTone } from "./shop-verdict";
import { ShopWindowFacts, useNow, type FactsRead } from "./shop-window-facts";
import { TakeBackStrip } from "./take-back";
import { useWindowFacts } from "@/hooks/use-window-facts";
import { SW_BTN, SW_CARD } from "./ui";

const TABS = ["Overview", "Orders", "Timeline", "Usage", "Team", "Setup"] as const;
type Tab = (typeof TABS)[number];
const TAB_AR: Readonly<Record<Tab, string>> = {
  Overview: "نظرة عامة",
  Orders: "الطلبات",
  Timeline: "السجل",
  Usage: "الاستخدام",
  Team: "الفريق",
  Setup: "التجهيز",
};

/** Full screen gives the timeline its own column from this width; below it, the timeline stays a tab. */
const COLUMN_WIDTH = "(min-width: 1500px)";

function useRoomForColumn(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia(COLUMN_WIDTH);
      query.addEventListener("change", changed);
      return () => query.removeEventListener("change", changed);
    },
    () => window.matchMedia(COLUMN_WIDTH).matches,
    () => false,
  );
}

/** The window hangs from the top and never moves when a tab changes; full screen fills the page. */
const FRAME =
  "outline-none inset-x-0 top-[clamp(12px,4.4dvh,40px)] mx-auto h-[min(880px,calc(100dvh-clamp(12px,4.4dvh,40px)-16px))] w-[min(1180px,calc(100vw-32px))] rounded-[24px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]";
const FRAME_FULL = "outline-none inset-3 rounded-[20px] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.5)]";
const OVERLAY = "bg-[rgba(24,22,18,0.46)] backdrop-blur-none md:backdrop-blur-none";

/**
 * The shop window: one shop over the Merchants list, built for going through
 * many shops in a row. Top to bottom: who the shop is and its place in the
 * list, one band that says where it stands with the step that answers it,
 * the shop's cards under tabs, and on the side the open form, the owner and
 * the pinned note. Forms open in the side, never as a popup. The shop page
 * (/merchants/[id]) stays as it is; this window reads the same record and
 * writes through the same forms.
 */
export function ShopWindowHost() {
  const shopId = useShopWindow((s) => s.shopId);
  const close = useShopWindow((s) => s.close);
  const [full, setFull] = useState(false);
  // The Merchants page's own language (Arabic by default): the window opens in a portal, outside the page's wrapper.
  const [lang] = useMerchantsLang();
  // A form with typed words, or a write on its way: a click outside does not close the window.
  const [busy, setBusy] = useState(false);
  // Leaving Merchants closes the window with it.
  useEffect(() => close, [close]);

  return (
    <ConsoleLangProvider lang={lang}>
    <Dialog
      open={shopId !== null}
      onOpenChange={(next) => {
        if (!next && !busy) close();
      }}
    >
      {shopId !== null && (
        <DialogWindowContent
          overlayClassName={OVERLAY}
          className={full ? FRAME_FULL : FRAME}
          data-testid="shop-window"
          data-full={full}
          lang={lang}
          onInteractOutside={(event) => busy && event.preventDefault()}
          onEscapeKeyDown={(event) => busy && event.preventDefault()}
        >
          {/* A new shop starts clean: no tab, form or request id is carried over. */}
          <ShopWindowBody key={shopId} shopId={shopId} full={full} onToggleFull={() => setFull((v) => !v)} onBusy={setBusy} />
        </DialogWindowContent>
      )}
    </Dialog>
    </ConsoleLangProvider>
  );
}

function ShopWindowBody({
  shopId,
  full,
  onToggleFull,
  onBusy,
}: {
  shopId: string;
  full: boolean;
  onToggleFull: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const read = useMerchantDetail(shopId);
  const { data, isLoading, isError, error, refetch, isFetching } = read;
  const close = useShopWindow((s) => s.close);
  const round = useShopWindow((s) => s.round);
  const nextInRound = useShopWindow((s) => s.nextInRound);
  const t = useT();
  const queryClient = useQueryClient();

  if (isLoading || (!data && !isError)) return <ShopWindowSkeleton shop={shopInLists(queryClient, shopId)} onClose={close} />;
  if (!data) {
    return (
      <WindowMessage onClose={close} title={t("This shop", "هذا المتجر")}>
        {round && <div className="w-full max-w-[420px]"><ShopWindowRound round={round} shopId={shopId} /></div>}
        {loadFailureKind(error) === "missing" ? (
          <p className="text-[15px] font-semibold text-foreground">{t("Merchant not found", "ما لكينا هذا المتجر")}</p>
        ) : (
          <LoadError what={t("this shop", "هذا المتجر")} shows="page" error={error} onRetry={() => refetch()} retrying={isFetching} />
        )}
        {/* A shop that cannot be read does not hold up the round. */}
        {round && !round.finished && (
          <button type="button" onClick={() => nextInRound(shopId)} className={cn(SW_BTN, "h-[42px] px-4")}>
            {t("Skip this shop", "اعبر هذا المتجر")}
          </button>
        )}
      </WindowMessage>
    );
  }
  return <ShopWindowLoaded data={data} read={read} full={full} onToggleFull={onToggleFull} onBusy={onBusy} />;
}

function WindowMessage({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const t = useT();
  return (
    <div className="flex h-full min-h-[320px] flex-col">
      <div className="flex items-center justify-between px-6 py-4">
        <DialogTitle className="text-[15px] font-semibold text-foreground">{title}</DialogTitle>
        <DialogDescription className="sr-only">{t("One shop, over the Merchants list.", "متجر واحد، فوق قائمة التجار.")}</DialogDescription>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("Close", "سدّ")}
          title={t("Close", "سدّ")}
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--background)] text-foreground hover:bg-foreground/10"
        >
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 pb-10">{children}</div>
    </div>
  );
}

function ShopWindowLoaded({
  data,
  read,
  full,
  onToggleFull,
  onBusy,
}: {
  data: MerchantDetail;
  read: ReturnType<typeof useMerchantDetail>;
  full: boolean;
  onToggleFull: () => void;
  onBusy: (busy: boolean) => void;
}) {
  const { tenant, wallet, subscription, usage, team, notes, orderCount } = data;
  const shopId = tenant.id;
  const { role } = useAdminAuth();
  const can = (action: AdminAction) => (role ? hasPermission(role, action) : false);
  const queue = useShopWindow((s) => s.queue);
  const startForm = useShopWindow((s) => s.startForm);
  const open = useShopWindow((s) => s.open);
  const close = useShopWindow((s) => s.close);
  const round = useShopWindow((s) => s.round);
  const { startRound, countCall, nextInRound, endRound } = useShopWindow.getState();
  const rereadShop = useRereadShop(shopId);
  const desk = useDeskShop(shopId, getMerchantCode(tenant)).data ?? null;
  const factsQuery = useWindowFacts(shopId);
  const windowFacts = factsQuery.data ?? null;
  const now = useNow(30_000);
  // A failed re-read keeps the facts already shown; only a first read that failed says so.
  const factsRead: FactsRead =
    factsQuery.isError && !windowFacts
      ? { state: "failed", onRetry: () => void factsQuery.refetch(), retrying: factsQuery.isFetching }
      : windowFacts
        ? { state: "ready", facts: windowFacts }
        : { state: "loading" };
  const t = useT();
  const lang = useConsoleLang();
  const timelineColumn = useRoomForColumn() && full;

  const [tab, setTab] = useState<Tab>("Overview");
  const [focusNote, setFocusNote] = useState(false);
  const [form, setForm] = useState<RailForm | null>(startForm);
  // The call form holds a pick or words: moving on would lose them.
  const [callTouched, setCallTouched] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Above the forms, so a form closed after a lost answer and opened again sends the same ask with the same id.
  const [requestIds] = useState(() => ({
    money: keptRequestIds("topup"),
    days: keptRequestIds("free-days"),
    convert: keptRequestIds("convert"),
  }));
  const writing = useIsMutating({ mutationKey: shopActionKey(shopId) }) > 0;
  const busy = writing || form !== null;
  useEffect(() => {
    onBusy(busy);
    return () => onBusy(false);
  }, [busy, onBusy]);

  // In a round the call form opens by itself on every shop, so an untouched one does not hold the pager.
  const pagerWaits = busy && !(form === "call" && round !== null && !callTouched && !writing);

  const facts: ShopFacts = {
    status: tenant.status,
    locked: !!data.billingLock?.locked,
    ordersNeedAdmin: data.billingLock?.reason === "unpaid" && !data.canForceUnlock,
    subscriptionRunning: isSubscriptionRunning(subscription?.status),
    demo: tenant.is_demo,
    prospect: tenant.is_prospect === true,
    deletable: data.canDeleteShop,
  };
  const daysKind = freeDaysKind(facts, can);
  const more = moreActions(facts, can);
  // One day the shop stops: the band, the first tile, the money card and the message all say this one.
  const stop = windowStop(data, desk, now);
  const line = shopStatusLine(data, new Date(), lang, stop);
  const pager = queuePlace(round?.order ?? queue, shopId);
  const activeTeam = team.filter((member) => member.status === "active").length;

  const showNotes = (typing: boolean) => {
    setFocusNote(typing);
    setTab("Timeline");
  };
  const showForm = (next: RailForm | null) => {
    if (writing) return;
    if (next === "call") startRound();
    // A round nobody was called in yet, and whose form is put away, never was one.
    else if (round?.called.length === 0 && round.order[round.start] === shopId) endRound();
    setForm(next);
  };
  const openForm = (next: RailForm) => showForm(form === next ? null : next);
  const done = () => {
    rereadShop();
    setForm(null);
  };
  const callSaved = (next: boolean) => {
    countCall(shopId);
    done();
    if (next) nextInRound(shopId);
  };
  const skip = () => {
    setForm(null);
    nextInRound(shopId);
  };
  const pick = (action: MoreAction) => {
    if (action === "delete") return setDeleting(true);
    if (action === "note") return showNotes(true);
    if (action === "orders") {
      setTab("Overview");
      // The tab has rendered by the next frame, so the lock card is there.
      requestAnimationFrame(() =>
        document.querySelector('[data-testid="billing-lock-card"]')?.scrollIntoView({ behavior: "smooth", block: "center" }),
      );
      return;
    }
    openForm(action);
  };

  // With its own column the timeline needs no tab.
  const tabs = timelineColumn ? TABS.filter((name) => name !== "Timeline") : TABS;
  const shown: Tab = timelineColumn && tab === "Timeline" ? "Overview" : tab;
  const count: Partial<Record<Tab, string>> = {
    Orders: orderCount.toLocaleString("en-US"),
    Team: String(activeTeam),
  };

  return (
    <>
      <DialogDescription className="sr-only">
        {tenant.business_name}
        {t(
          ": where the shop stands, its money, orders and team, and the steps staff can take.",
          ": وين واصل المتجر، فلوسه وطلباته وفريقه، والخطوات اللي يكدر ياخذها الموظفين.",
        )}
      </DialogDescription>
      <ShopWindowHeader
        tenant={tenant}
        line={line}
        state={desk?.state ?? null}
        pager={pager}
        pagerWaits={pagerWaits}
        onGo={(id) => open(id)}
        canViewAsMerchant={can("handle_support")}
        full={full}
        onToggleFull={onToggleFull}
        onClose={close}
      />
      <ShopWindowVerdict
        line={line}
        tone={verdictTone(line, desk ? askState(desk, now) : null)}
        desk={desk}
        phone={tenant.contact_phone}
        shopName={tenant.business_name}
        canAddMoney={can("top_up_wallet")}
        moneyOpen={form === "money"}
        waiting={writing}
        onAddMoney={() => openForm("money")}
      />

      <div
        className={cn(
          "grid min-h-0 flex-1 grid-cols-1 gap-[18px] overflow-y-auto bg-[#F7F4EF] px-6 py-3.5 dark:bg-[#131211] min-[1140px]:grid-rows-[auto_minmax(0,1fr)] min-[1140px]:overflow-hidden",
          full ? "min-[1140px]:grid-cols-[minmax(0,1fr)_400px] min-[1500px]:grid-cols-[minmax(0,1fr)_400px_minmax(380px,460px)]" : "min-[1140px]:grid-cols-[minmax(0,1fr)_420px]",
        )}
      >
        {/* The four facts, across the window under the band: they stay in view while the tabs scroll. */}
        <section className="col-span-full" aria-label={t("Four facts", "أربع معلومات")}>
          <ShopWindowFacts read={factsRead} now={now} stop={stop} shortCharge={nextShortCharge(data, now)} />
        </section>

        {/* Left: the shop's cards, under tabs. */}
        <div className="flex min-h-0 flex-col gap-3 min-[1140px]:overflow-y-auto min-[1140px]:pr-1" data-testid="shop-window-main">
          <StaleLine
            read={read}
            what={t("this shop", "هذا المتجر")}
            kept="page"
            gone={t("This shop is no longer there.", "هذا المتجر ما بقى موجود.")}
          />
          <div data-slide-pick="" className="flex w-fit max-w-full gap-1 rounded-[14px] bg-foreground/[0.05] p-1 [--pick-bg:var(--card-bg)] [--pick-radius:10px] [--pick-shadow:var(--pick-soft)]" role="tablist" aria-label={t("Shop sections", "أقسام المتجر")}>
            {tabs.map((name) => (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={shown === name}
                onClick={() => {
                  setFocusNote(false);
                  setTab(name);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3.5 text-[13px] font-semibold transition-colors",
                  shown === name ? "bg-[var(--card-bg)] text-foreground shadow-sm" : "text-foreground/70 hover:text-foreground",
                )}
              >
                {t(name, TAB_AR[name])}
                {count[name] && <span className="font-medium tabular-nums text-foreground/70">{count[name]}</span>}
              </button>
            ))}
          </div>

          {shown === "Overview" && (
            <>
              {tenant.status === "limited" && (
                <LimitedBanner merchantId={shopId} restrictions={(tenant.restrictions ?? null) as TenantRestrictions | null} />
              )}
              {data.billingLock?.locked && (
                <BillingLockCard
                  merchantId={shopId}
                  lock={data.billingLock}
                  canForceUnlock={data.canForceUnlock}
                  shopPaused={tenant.status === "limited"}
                />
              )}
              {windowFacts?.take_back && (
                <TakeBackStrip
                  shopId={shopId}
                  now={now}
                  canTakeBack={can("take_back_money")}
                  line={{
                    txId: windowFacts.take_back.tx_id,
                    amount: windowFacts.take_back.amount_iqd,
                    at: windowFacts.take_back.at,
                    by: windowFacts.take_back.by,
                  }}
                />
              )}
              <ShopWindowOverview
                data={data}
                desk={desk}
                stop={stop}
                feesOnlyDays={windowFacts?.wallet.days_left ?? null}
                onRenewal={() => openForm("renewal")} waiting={writing} />
              <RecentOrdersSection merchantId={shopId} limit={3} />
            </>
          )}
          {shown === "Orders" && <RecentOrdersSection merchantId={shopId} limit={20} />}
          {shown === "Timeline" && <TimelineTab merchantId={shopId} focusNote={focusNote} />}
          {shown === "Usage" && <UsageTab usage={usage} planLimits={data.planLimits} inWindow />}
          {shown === "Team" && <TeamTab team={team} />}
          {shown === "Setup" && (
            <OnboardingChecklist
              facts={{
                orders: orderCount,
                activeMembers: activeTeam,
                branding: tenant.branding,
                storePublishes: tenant.store_config_rev,
                toppedUpIqd: wallet?.total_topped_up_iqd ?? 0,
              }}
              walletBalance={wallet?.balance_iqd ?? 0}
            />
          )}
        </div>

        {/* Side: the open form first, then who to call and what to know. */}
        <aside className="-m-1 flex min-h-0 flex-col gap-3 p-1 min-[1140px]:overflow-y-auto" data-testid="shop-window-rail">
          {round && (round.finished || form === "call" || round.called.length > 0) && <ShopWindowRound round={round} shopId={shopId} />}
          {form && (form !== "money" || can("top_up_wallet")) && (
            <ShopWindowForm
              form={form}
              data={data}
              daysKind={daysKind}
              requestIds={requestIds}
              writing={writing}
              facts={windowFacts}
              now={now}
              call={{
                round:
                  round && !round.finished && pager
                    ? { last: pager.next === null, noPhone: ownerWhatsAppNumber(tenant.contact_phone) === null, onSkip: skip }
                    : null,
                onTouched: setCallTouched,
                onSaved: callSaved,
              }}
              onDone={done}
              onClose={() => showForm(null)}
            />
          )}
          <OwnerCard
            tenant={tenant}
            desk={desk}
            facts={windowFacts}
            steps={{
              canSendLink: can("handle_support"),
              canChangeLogin: can("change_owner_login"),
              open: form,
              waiting: writing,
              onOpen: openForm,
            }}
            now={now}
          />
          <PinnedNoteCard notes={notes} onOpen={() => showNotes(false)} />
          <ShopFactsCard data={data} />
        </aside>

        {/* Full screen, wide: the whole timeline beside the facts, to read while on a call. */}
        {timelineColumn && (
          <section
            aria-label={t("Timeline", "السجل")}
            data-testid="shop-window-timeline"
            className={cn(SW_CARD, "flex min-h-0 flex-col overflow-y-auto px-[18px] py-3.5")}
          >
            <SectionTitle icon={History} tint="timeline">{t("Timeline", "السجل")}</SectionTitle>
            <TimelineTab merchantId={shopId} focusNote={focusNote} bare />
          </section>
        )}
      </div>

      <ShopWindowFooter
        shopId={shopId}
        more={more}
        canGiveDays={daysKind !== null}
        canAddNote={can("add_note")}
        canImportProducts={can("import_products")}
        canLogCall={can("handle_support")}
        callOpen={form === "call"}
        onLogCall={() => openForm("call")}
        waiting={writing}
        onPick={pick}
        onGiveDays={() => openForm("days")}
        onAddNote={() => showNotes(true)}
        pager={pager}
        pagerWaits={pagerWaits}
        onGo={(id) => open(id)}
      />

      {/* Drawn only while open, so each opening reads what goes afresh. */}
      {more.includes("delete") && deleting && (
        <DeleteShopDialog shopId={shopId} shopName={tenant.business_name} open onClose={() => setDeleting(false)} />
      )}
    </>
  );
}
