"use client";

import { useState, useEffect, useMemo } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { GoalHeaderButton } from "@/components/goals/goal-header-button";
import { GoalSlot } from "@/components/goals/goal-slot";
import { RecordsHeaderButton } from "@/components/goals/records-header-button";
import { ShopRoadHost } from "@/components/road/shop-road-host";
import { StatsGrid } from "@/components/dashboard/stats-grid";
import { LazyPart } from "@/components/layout/lazy-part";
import { WindowLoading } from "@/components/layout/window-loading";
import { useWarmWhenQuiet } from "@/hooks/use-warm-when-quiet";
import { Activity, AlertTriangle, ArrowLeftRight, CalendarDays, CalendarRange, ChartColumn, Clock, Download, Flame, MapPin, Megaphone, Package, PackageCheck, Plus, Store, Timer, TrendingUp, Trophy } from "lucide-react";
import { DayBriefButton } from "@/components/day-brief/day-brief-button";
import { greetingKey } from "@/lib/greeting";
import { baghdadHour, ordersDrillQuery, type DateRangeKey } from "@/lib/analytics/dashboard-calculations";
import { workQueueFromPipeline } from "@/lib/analytics/dashboard-work-queue";
import { useGeoFacts, useTrendFacts } from "@/hooks/use-dashboard-order-facts";
import { useDashboardMonthlySales } from "@/hooks/use-dashboard-monthly-sales";
import { REJECTION_MIN_ORDERS, quietForecast, quietHeatmap, quietMonths, quietStageTimes, quietWeeks, rejectionRows } from "@/lib/analytics/dashboard-quiet";
import { QuietCard, WidgetRow, type QuietLine } from "@/components/dashboard/widget-row";
import { WidgetLoadError, WidgetPending } from "@/components/dashboard/widget-query-state";
import { useAuth } from "@/hooks/use-auth";
import { useFinancialVisibility } from "@/components/providers/financial-visibility-provider";
import { RevealToggle } from "@/components/ui/reveal-toggle";
import { FIRST_CUSTOMER_ID, FIRST_DAYS_ORDERS, inFirstDays, realOrders } from "@/lib/first-days";
import { useStorePresence } from "@/hooks/use-store-presence";
import { useTenant } from "@/hooks/use-tenant";
import { useHomeView } from "@/components/dashboard/first-days/home-view-store";
import { useViewport } from "@/hooks/use-viewport";
import { DateRangeFilter, OLDER_RANGES } from "@/components/dashboard/widgets/date-range-filter";
import { PlanLockedTile } from "@/components/plans/plan-gate";
import { usePlanFeature, usePlanFeatureKnown } from "@/hooks/use-plan-feature";
import { WidgetBoundary } from "@/components/dashboard/widget-boundary";
import { StoreOverviewRow } from "@/components/dashboard/bento/store-overview-row";
import { useDashboardRange } from "@/hooks/use-dashboard-range";
import { BENTO_FACT_DAYS, type RevenueWindowPick } from "@/lib/analytics/dashboard-bento";
import { FermiCaught } from "@/components/dashboard/widgets/fermi-caught";
import { TodayStrip } from "@/components/dashboard/widgets/today-strip";
import { BuildStoreBanner } from "@/components/dashboard/build-store-banner";
import { TrialReportSlot } from "@/components/billing/trial-report-slot";
import { OrderPipeline } from "@/components/dashboard/widgets/order-pipeline";
import { PrimeHomeRow } from "@/components/dashboard/prime/prime-home-row";
import { ShieldHomeRow } from "@/components/dashboard/shield/shield-home-row";
import { ShopsLiveRow } from "@/components/dashboard/shops/shops-live-row";
import { HomeLoading } from "@/components/dashboard/home-loading";
import { useDropFirstText } from "@/hooks/use-first-text";
import { useLanguage } from "@/hooks/use-language";
import { useAnnouncements } from "@/hooks/use-announcements";
import { perfTrace } from "@/lib/perf-trace";
import { useDashboardMetricsQuery, useDashboardRefresh } from "@/hooks/use-dashboard-metrics-query";
import { DASHBOARD_EVENTS, useTrackEvent } from "@/lib/analytics/track-event";
import { buildDashboardCsv } from "@/lib/analytics/dashboard-export";
import { baghdadDayKey } from "@/lib/order-window";

/** The bottom row: as tall as its longest list, which scrolls inside past this height. */
const LIST_CARD = "flex max-h-[440px] flex-col [&>*]:min-h-0";

// Only phones render it, so desktop never downloads the mobile dashboard.
const MobileDashboardPage = dynamic(() => import("@/components/mobile/dashboard/MobileDashboardPage").then(mod => ({ default: mod.MobileDashboardPage })));
// Only a shop in its first days renders it.
const FirstDaysHome = dynamic(() => import("@/components/dashboard/first-days/first-days-home").then(mod => ({ default: mod.FirstDaysHome })), { ssr: false, loading: () => <div className="h-[560px] rounded-[32px] bg-[var(--card-bg)]" /> });
// Dynamic imports — all chart + operational widgets
const MapPending = () => <div className="h-full rounded-3xl bg-[#1d1715]" aria-busy="true" />;
const HomeMap = dynamic(() => import("@/components/dashboard/live-map/home-map").then(mod => ({ default: mod.HomeMap })), { ssr: false, loading: MapPending });
const DeliverySuccessRate = dynamic(() => import("@/components/dashboard/widgets/delivery-success-rate").then(mod => ({ default: mod.DeliverySuccessRate })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const PeakHoursHeatmap = dynamic(() => import("@/components/dashboard/widgets/peak-hours-heatmap").then(mod => ({ default: mod.PeakHoursHeatmap })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const AvgTimePerStage = dynamic(() => import("@/components/dashboard/widgets/avg-time-per-stage").then(mod => ({ default: mod.AvgTimePerStage })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const WeekOverWeek = dynamic(() => import("@/components/dashboard/widgets/week-over-week").then(mod => ({ default: mod.WeekOverWeek })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const MonthForecast = dynamic(() => import("@/components/dashboard/widgets/month-forecast").then(mod => ({ default: mod.MonthForecast })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const RejectionBreakdown = dynamic(() => import("@/components/dashboard/widgets/rejection-breakdown").then(mod => ({ default: mod.RejectionBreakdown })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const ProductLeaderboard = dynamic(() => import("@/components/dashboard/widgets/product-leaderboard").then(mod => ({ default: mod.ProductLeaderboard })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const RecentOrdersFeed = dynamic(() => import("@/components/dashboard/widgets/recent-orders-feed").then(mod => ({ default: mod.RecentOrdersFeed })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const StaffLeaderboard = dynamic(() => import("@/components/dashboard/widgets/staff-leaderboard").then(mod => ({ default: mod.StaffLeaderboard })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const RevenueCard = dynamic(() => import("@/components/dashboard/bento/revenue-card").then(mod => ({ default: mod.RevenueCard })), { ssr: false, loading: () => <div className="h-full bg-[#d91f36] rounded-3xl animate-pulse" /> });
const OrderWavesCard = dynamic(() => import("@/components/dashboard/bento/order-waves-card").then(mod => ({ default: mod.OrderWavesCard })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const GovernorateCard = dynamic(() => import("@/components/dashboard/bento/governorate-card").then(mod => ({ default: mod.GovernorateCard })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const SeasonalityCard = dynamic(() => import("@/components/dashboard/bento/seasonality-card").then(mod => ({ default: mod.SeasonalityCard })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });
const TeamAnnouncements = dynamic(() => import("@/components/dashboard/widgets/team-announcements").then(mod => ({ default: mod.TeamAnnouncements })), { ssr: false, loading: () => <div className="h-full bg-[var(--card-bg)] rounded-3xl animate-pulse" /> });

/** A quiet button of the header, beside «طلب جديد». */
const HEADER_BUTTON = "inline-flex h-12 items-center gap-2 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-5 font-semibold text-foreground shadow-sm hover:bg-[var(--background)]";
const loadNewOrder = () => import("@/components/dashboard/new-order-window").then((m) => m.NewOrderWindow);

export default function Home() {
  useWarmWhenQuiet(loadNewOrder);
  // ORD-2: every number on this page comes from the server. The orders list is a
  // window of the book (and loads on its own schedule), so nothing here reads it:
  // first paint waits for get_dashboard_metrics alone, behind a skeleton, and a
  // failed load says so instead of falling back to window-sized numbers that
  // jump when the RPC lands.
  const metricsQuery = useDashboardMetricsQuery('all');
  const dashboardMetrics = metricsQuery.data;
  useDashboardRefresh();
  const { t } = useLanguage();
  const { profile, role } = useAuth();
  const { isMobile } = useViewport();
  const router = useRouter();

  // Sourced from FinancialVisibilityProvider so the RevealToggle can flip
  // every financial widget at once. canReveal is the static permission gate;
  // showFinancials is the dynamic per-user state behind the eye icon.
  const { revealed: showFinancials, canReveal } = useFinancialVisibility();
  const isAdmin = role === 'admin';

  const { announcements, loading: announcementsLoading, error: announcementsError, createAnnouncement, togglePin, deleteAnnouncement } = useAnnouncements();
  const track = useTrackEvent();

  const [pickedRange, setDateRange] = useDashboardRange();
  // Start sees the last 7 days (analytics.history): an older period from a link
  // or a plan that moved down opens on 7 days.
  const history = usePlanFeature("analytics.history");
  const seasonality = usePlanFeature("analytics.pro");
  // The server refuses the year's figures to a plan without them, so they are asked for only on a known yes.
  const seasonalityOpen = usePlanFeatureKnown("analytics.pro") === true;
  const dateRange: DateRangeKey = !history.allowed && OLDER_RANGES.includes(pickedRange) ? "7d" : pickedRange;
  // The revenue card's own window, held here so a tab switch does not drop it.
  const [revenuePick, setRevenuePick] = useState<RevenueWindowPick>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  // The page is opened many times a day: which day of the shop it is needs no clock.
  const [openedAt] = useState(() => Date.now());
  const { data: tenant, isPending: tenantPending } = useTenant();
  const { allNumbers, setAllNumbers } = useHomeView();
  const hardlyAnyOrders = isAdmin && !!dashboardMetrics && realOrders(dashboardMetrics) < FIRST_DAYS_ORDERS;
  const newShop = hardlyAnyOrders && !!tenant && inFirstDays(tenant, realOrders(dashboardMetrics), openedAt);
  const presence = useStorePresence(newShop);
  // A new shop's Home was a wall of zeros: until its first few real orders it
  // shows the shop and one step instead (lib/first-days.ts, Ali's vote 24 Dec).
  const canStartSmall = newShop && !!presence.data?.published;
  const firstDays = canStartSmall && !allNumbers;
  // Until it is known which Home a new shop gets, neither: the usual one would show and then jump away.
  const homeUnknown = hardlyAnyOrders && (tenantPending || (newShop && presence.isPending));

  useEffect(() => {
    setIsMounted(true); // eslint-disable-line react-hooks/set-state-in-effect -- hydration guard
  }, []);

  useDropFirstText(isMounted && !homeUnknown && !!dashboardMetrics);

  // Mark the moment the dashboard's first real (non-skeleton) render commits.
  // perfTrace.mark is first-wins, so this records only the initial paint and
  // auto-emits the critical-path summary to the console.
  useEffect(() => {
    if (isMounted && dashboardMetrics) {
      perfTrace.mark('dashboard:first-paint');
      track(DASHBOARD_EVENTS.opened, { is_mobile: isMobile });
    }
  }, [isMounted, dashboardMetrics]);   // eslint-disable-line react-hooks/exhaustive-deps -- first paint only

  // OBS-D1: a metrics failure a merchant sees is recorded, once per failure.
  const metricsFailedAt = metricsQuery.errorUpdatedAt;
  useEffect(() => {
    if (metricsFailedAt) track(DASHBOARD_EVENTS.metricsFailed, { is_mobile: isMobile });
  }, [metricsFailedAt]);   // eslint-disable-line react-hooks/exhaustive-deps -- once per failure

  // DV-D1: the header's Today/7d/30d control re-scopes every widget whose question
  // is range-dependent. Widgets with an inherent window — today's strip, the
  // hourly bars, the 7-day delivery rate, week-over-week, the month forecast, the
  // live feed — read the unranged query, and the work-queue counters stay
  // current-state by design. Until the ranged figures arrive, ranged widgets show
  // a placeholder: the previous range's numbers under the new label would be false.
  const rangeQuery = useDashboardMetricsQuery(dateRange);
  // A shop with no orders has the same empty figures in every period: its cards
  // are thin lines from the first paint, not each one when its own read is back.
  const noOrdersYet = dashboardMetrics?.recentOrders.length === 0;
  const rangeScoped = rangeQuery.data ?? (noOrdersYet ? dashboardMetrics : undefined);
  const geoFacts = useGeoFacts(dateRange);
  // The same reads the charts below share; here only to know whether they have anything to draw.
  const drawsCharts = isMounted && !isMobile && !!dashboardMetrics && !homeUnknown && !firstDays;
  const trendFacts = useTrendFacts(BENTO_FACT_DAYS, drawsCharts).data;
  const monthlySales = useDashboardMonthlySales(drawsCharts && seasonalityOpen).data;
  const noOrdersLately = trendFacts ? trendFacts.length === 0 : noOrdersYet;
  const noOrdersInPeriod = geoFacts.data ? geoFacts.data.length === 0 : noOrdersYet;
  const [writingAnnouncement, setWritingAnnouncement] = useState(false);

  // Every date, and never a practice or test order: the same counts the rest of Home reads.
  const workQueue = useMemo(
    () => dashboardMetrics ? workQueueFromPipeline(dashboardMetrics.pipeline) : undefined,
    [dashboardMetrics],
  );
  // Refused at the door in the header's period: the same orders the Orders list
  // opens on «مرفوض» for those days (geo facts carry every order of the period).
  const rejectedInPeriod = useMemo(
    () => geoFacts.data ? geoFacts.data.filter((o) => o.status === 'rejected').length : geoFacts.isError ? "failed" : null,
    [geoFacts.data, geoFacts.isError],
  );

  if (isMounted && isMobile) {
    return <MobileDashboardPage />;
  }

  if (!isMounted || homeUnknown || (!dashboardMetrics && !metricsQuery.isError)) {
    return <HomeLoading />;
  }

  if (!dashboardMetrics) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="pastel-card pastel-card-pink p-8 max-w-md text-center space-y-3" role="alert">
          <h2 className="text-xl font-bold text-rose-900">{t("dashboard.errorTitle")}</h2>
          <p className="text-rose-700">{t("dashboard.loadError.detail")}</p>
          <button
            type="button"
            onClick={() => void metricsQuery.refetch()}
            disabled={metricsQuery.isFetching}
            className="px-5 py-2 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] font-semibold text-foreground disabled:opacity-60"
          >
            {t("dashboard.retry")}
          </button>
        </div>
      </div>
    );
  }

  // The greeting follows Baghdad's clock, like every other boundary on the page.
  const getGreeting = () => t(greetingKey(baghdadHour(new Date())));

  const rangePlaceholder = rangeQuery.isError
    ? <WidgetLoadError onRetry={() => void rangeQuery.refetch()} />
    : <WidgetPending />;

  // The two work queues count every date, so they open Orders on every date; the
  // rejected card counts the header's period and opens those days. Without the
  // days, Orders kept its own date filter and listed other numbers.
  const handleStatCardClick = (status: 'new' | 'confirmed' | 'rejected') => {
    track(DASHBOARD_EVENTS.drilldownClicked, { source_widget: 'stats-grid', status });
    router.push(`/orders?${ordersDrillQuery(status, status === 'rejected' ? dateRange : 'all')}`);
  };
  const periodLabel = t(`dashboard.pipeline.period.${dateRange}`);

  const handlePipelineStageClick = (status: string) => {
    track(DASHBOARD_EVENTS.drilldownClicked, { source_widget: 'order-pipeline', status });
    router.push(`/orders?${ordersDrillQuery(status, dateRange)}`);
  };

  // DV-D2: every widget that shows a problem should be able to show the orders
  // behind it. The orders page reads these params on mount.
  // COM-D1: a merchant could read these numbers but never get them out.
  const handleExport = () => {
    if (!rangeScoped) return;
    const csv = buildDashboardCsv(rangeScoped, { range: dateRange, includeFinancials: canReveal });
    // \ufeff = BOM, so Excel opens the Arabic city and product names as UTF-8
    // instead of mojibake.
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dashboard-${dateRange}-${baghdadDayKey()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    track(DASHBOARD_EVENTS.drilldownClicked, { source_widget: 'export', filters: dateRange });
  };

  const goToOrders = (params: Record<string, string>, sourceWidget: string) => {
    // Record WHICH widget drove the click, not the customer or city itself — a city
    // name is business data, and events stay free of record content (OBS-D1).
    track(DASHBOARD_EVENTS.drilldownClicked, { source_widget: sourceWidget, filters: Object.keys(params).join('+') });
    // The city and product rows count the header's period, so Orders opens on
    // those days too, not on whatever date filter it last had.
    const query = new URLSearchParams(ordersDrillQuery(params.status ?? 'all', dateRange));
    for (const [key, value] of Object.entries(params)) query.set(key, value);
    router.push(`/orders?${query.toString()}`);
  };

  const greeting = (
    <div className="flex items-center gap-2">
      <h1 className="text-3xl md:text-4xl font-bold text-foreground tracking-tight">
        {/* «صباح الخير، علي»: the language's own comma, and the name after the greeting in Arabic order. */}
        <bdi>
          {profile?.display_name
            ? t("dashboard.greeting.withName", { greeting: getGreeting(), name: profile.display_name })
            : getGreeting()}
        </bdi>
      </h1>
      <DayBriefButton />
    </div>
  );
  const newOrderButton = (
    <button
      onClick={() => setIsCreateModalOpen(true)}
      className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-[var(--button-success)] text-white shadow-lg shadow-green-500/20 hover:bg-[var(--button-success-hover)] hover:shadow-green-500/30 hover:scale-[1.02] transition-all font-semibold"
    >
      <Plus className="h-5 w-5" />
      <span>{t("dashboard.newOrder")}</span>
    </button>
  );
  const newOrderWindow = (
    <LazyPart
      load={loadNewOrder}
      when={isCreateModalOpen}
      props={{ open: isCreateModalOpen, onClose: () => setIsCreateModalOpen(false) }}
      onFail={() => setIsCreateModalOpen(false)}
      fallback={<WindowLoading />}
    />
  );

  if (firstDays) {
    return (
      <div className="bidi-text min-h-screen p-6 md:p-8 bg-[var(--background)]">
        <div className="max-w-[1500px] mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="@container/head flex min-w-0 flex-1 items-center gap-2">
              {greeting}
              <ShopRoadHost />
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setAllNumbers(true)} data-testid="home-all-numbers" className={HEADER_BUTTON}>
                <ChartColumn className="h-5 w-5" aria-hidden="true" />
                <span>{t("firstDays.allNumbers")}</span>
              </button>
              {newOrderButton}
            </div>
          </div>
          <WidgetBoundary label="trial-report"><TrialReportSlot place="home" firstOrderHref={`#${FIRST_CUSTOMER_ID}`} /></WidgetBoundary>
          <FirstDaysHome
            tenant={tenant}
            orders={realOrders(dashboardMetrics)}
            recentOrders={dashboardMetrics.recentOrders}
            updatedAt={metricsQuery.dataUpdatedAt}
            now={openedAt}
            onOrder={(order) => router.push(`/orders?order=${order.id}`)}
          />
          {newOrderWindow}
        </div>
      </div>
    );
  }

  // Two cards share one column of the timing row, so each says for itself whether it is quiet.
  const quietRate: QuietLine | false = dashboardMetrics.deliveryRate.currentRate === null && { icon: PackageCheck, title: t("dashboard.deliveryRate.title"), why: t("dashboard.deliveryRate.noData") };
  const quietTimes: QuietLine | false = !!rangeScoped && quietStageTimes(rangeScoped.avgTimePerStage) && { icon: Timer, title: t("dashboard.avgTime.title"), why: t("dashboard.quiet.stageTimes") };

  return (
    <div className="bidi-text min-h-screen p-6 md:p-8 bg-[var(--background)]">
      <div className="max-w-[1920px] mx-auto space-y-6">

        {/* Header */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div className="@container/head w-full lg:w-auto lg:min-w-[380px] lg:flex-1">
            {/* The shop's stage stands beside the greeting. Where both do not fit, it goes beside the line under it: the greeting keeps its one line. */}
            <div className="grid grid-cols-[auto_minmax(52px,1fr)] items-center gap-x-3">
              <div className="col-span-2 @min-[600px]/head:col-span-1">{greeting}</div>
              <div className="col-start-2 row-start-2 -mb-1 mt-1 @min-[600px]/head:row-start-1 @min-[600px]/head:-mt-1">
                <ShopRoadHost />
              </div>
              <p className="text-muted col-start-1 row-start-2 mt-2 text-lg @min-[600px]/head:col-span-2">
                {t("dashboard.subtitle")}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {canReveal && (
              <div className="inline-flex items-center gap-1.5 px-3 h-12 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] shadow-sm" title={showFinancials ? t("dashboard.financials.hideTitle") : t("dashboard.financials.showTitle")}>
                <RevealToggle size={18} />
                <span className="text-xs font-semibold text-muted-foreground select-none">
                  {showFinancials ? t("dashboard.financials.hide") : t("dashboard.financials.show")}
                </span>
              </div>
            )}
            <DateRangeFilter
              value={dateRange}
              onChange={(next) => {
                track(DASHBOARD_EVENTS.rangeChanged, { from: dateRange, to: next });
                setDateRange(next);
              }}
            />

            {/* DV-D2: the Search and Bell buttons that used to sit here had no
                onClick at all — dead controls in the page's prime real estate,
                duplicating the working GlobalSearch and NotificationsDropdown in
                the app shell's top bar. Removed rather than wired, so there is one
                search and one bell in the product, not two. */}

            <GoalHeaderButton />
            <RecordsHeaderButton />

            <button
              onClick={handleExport}
              disabled={!rangeScoped}
              title={t("dashboard.export.title")}
              aria-label={t("dashboard.export.title")}
              className="w-12 h-12 rounded-2xl bg-[var(--card-bg)] border border-[var(--card-border)] flex items-center justify-center text-foreground hover:bg-[var(--background)] transition-all shadow-sm disabled:opacity-50"
            >
              <Download className="w-5 h-5" />
            </button>

            {canStartSmall && (
              <button type="button" onClick={() => setAllNumbers(false)} data-testid="home-first-days" className={HEADER_BUTTON}>
                <Store className="h-5 w-5" aria-hidden="true" />
                <span>{t("firstDays.back")}</span>
              </button>
            )}

            {newOrderButton}
          </div>
        </div>

        {/* Today's work first: the two work queues now, refused at the door in the period */}
        <WidgetBoundary label="stats-grid">
          {workQueue && <StatsGrid stats={workQueue} rejectedInPeriod={rejectedInPeriod} periodLabel={periodLabel} onCardClick={handleStatCardClick} />}
        </WidgetBoundary>

        {/* Today's goal: the ring, what is left and the curve of the day */}
        <WidgetBoundary label="goal"><GoalSlot /></WidgetBoundary>

        {/* Trial report: the shop's own trial numbers from day 5 until it pays (Fermi B12 item 2) */}
        <WidgetBoundary label="trial-report"><TrialReportSlot place="home" /></WidgetBoundary>

        {/* Store overview: the header's period from the first-party storefront log */}
        <WidgetBoundary label="store-overview"><StoreOverviewRow range={dateRange} /></WidgetBoundary>

        {/* S3-02c: store-less tenants get one visible route to the builder */}
        <BuildStoreBanner />

        {/* Today at a Glance */}
        <WidgetBoundary label="today-strip"><TodayStrip metrics={dashboardMetrics.todayStrip} /></WidgetBoundary>

        {/* What Fermi did by itself this week: one quiet line, nothing on a quiet week */}
        <WidgetBoundary label="fermi-caught"><FermiCaught /></WidgetBoundary>

        {/* Prime: what Prime holds, its delivery rate, where the parcels are (stores with the Prime link only) */}
        <WidgetBoundary label="prime-home"><PrimeHomeRow /></WidgetBoundary>

        {/* Shops now: today's sales, cash taken and who is on the till in each shop (managers, stores with a shop) */}
        <WidgetBoundary label="shops-live"><ShopsLiveRow /></WidgetBoundary>

        {/* Shield: open orders to call first, and what Shield stopped in the last 30 days */}
        <WidgetBoundary label="shield-home"><ShieldHomeRow /></WidgetBoundary>

        {/* Order Pipeline */}
        <WidgetBoundary label="order-pipeline">
          {rangeScoped ? (
            <OrderPipeline stages={rangeScoped.pipeline} period={dateRange} onStageClick={handlePipelineStageClick} />
          ) : rangePlaceholder}
        </WidgetBoundary>

        {/* From here down a card with no data yet is one thin line (lib/analytics/dashboard-quiet). */}

        {/* Bento Row: how much (revenue / orders over time) | when (orders by hour).
            Both cards carry their own window and read one shared 60-day facts query. */}
        <WidgetRow cards={[
          {
            key: "revenue", span: 5, className: "min-h-[400px]",
            quiet: noOrdersLately && { icon: TrendingUp, title: t(showFinancials && canReveal ? "dashboard.bento.revenue" : "dashboard.bento.orders"), why: t("dashboard.quiet.nextOrder") },
            children: <WidgetBoundary label="bento-revenue"><RevenueCard range={dateRange} pick={revenuePick} onPick={setRevenuePick} /></WidgetBoundary>,
          },
          {
            key: "order-waves", span: 7, className: "min-h-[400px]",
            quiet: history.allowed && noOrdersLately && { icon: Clock, title: t("dashboard.bento.hourlyTitle"), why: t("dashboard.quiet.nextOrder") },
            children: <WidgetBoundary label="bento-order-waves">{history.allowed ? <OrderWavesCard /> : <PlanLockedTile feature="analytics.history" title={t("dashboard.bento.hourlyTitle")} />}</WidgetBoundary>,
          },
        ]} />

        {/* Timing Row: Peak Hours (8col) | Delivery Rate over Avg Time Per Stage (4col) */}
        <WidgetRow cards={[
          {
            key: "peak-heatmap", span: 8, className: "min-h-[280px]",
            quiet: !!rangeScoped && quietHeatmap(rangeScoped.peakHeatmap) && { icon: Flame, title: t("dashboard.heatmap.title"), why: t("dashboard.bento.noOrdersPeriod") },
            children: <WidgetBoundary label="peak-heatmap">{rangeScoped ? <PeakHoursHeatmap data={rangeScoped.peakHeatmap} periodLabel={periodLabel} /> : rangePlaceholder}</WidgetBoundary>,
          },
          {
            key: "delivery", span: 4, className: "flex flex-col gap-6",
            quiet: quietRate && quietTimes && [quietRate, quietTimes],
            children: <>
              {quietRate ? <QuietCard {...quietRate} /> : <WidgetBoundary label="delivery-rate"><DeliverySuccessRate metrics={dashboardMetrics.deliveryRate} /></WidgetBoundary>}
              {quietTimes ? <QuietCard {...quietTimes} /> : (
                <div className="flex-1 min-h-[280px]">
                  <WidgetBoundary label="avg-time-per-stage">{rangeScoped ? <AvgTimePerStage metrics={rangeScoped.avgTimePerStage} periodLabel={periodLabel} /> : rangePlaceholder}</WidgetBoundary>
                </div>
              )}
            </>,
          },
        ]} />

        {/* Intelligence Row: WoW | Forecast | Rejection */}
        <WidgetRow from="md" cards={[
          {
            key: "week-over-week", span: 4, className: "min-h-[240px]",
            quiet: quietWeeks(dashboardMetrics.weekOverWeek) && { icon: ArrowLeftRight, title: t("dashboard.wow.title"), why: t("dashboard.quiet.nextOrder") },
            children: <WidgetBoundary label="week-over-week"><WeekOverWeek metrics={dashboardMetrics.weekOverWeek} /></WidgetBoundary>,
          },
          {
            key: "month-forecast", span: 4, className: "min-h-[240px]",
            quiet: history.allowed && quietForecast(dashboardMetrics.monthForecast) && { icon: CalendarDays, title: t("dashboard.forecast.title"), why: t("dashboard.quiet.month") },
            children: <WidgetBoundary label="month-forecast">{history.allowed ? <MonthForecast forecast={dashboardMetrics.monthForecast} /> : <PlanLockedTile feature="analytics.history" title={t("dashboard.forecast.title")} />}</WidgetBoundary>,
          },
          {
            key: "rejection-breakdown", span: 4, className: "min-h-[240px]",
            quiet: !!rangeScoped && rejectionRows(rangeScoped.urgency.cityRejectionStats).length === 0 && { icon: AlertTriangle, title: t("dashboard.rejection.title"), why: t("dashboard.quiet.rejection", { count: REJECTION_MIN_ORDERS }) },
            children: <WidgetBoundary label="rejection-breakdown">{rangeScoped ? (
              <RejectionBreakdown
                cityRejectionStats={rangeScoped.urgency.cityRejectionStats}
                periodLabel={periodLabel}
                onCityClick={(city) => goToOrders({ status: 'rejected', city }, 'rejection-breakdown')}
              />
            ) : rangePlaceholder}</WidgetBoundary>,
          },
        ]} />

        {/* Bento Row: where orders come from (governorates) | the shape of the year */}
        <WidgetRow cards={[
          {
            key: "governorates", span: 7,
            quiet: history.allowed && noOrdersLately && { icon: MapPin, title: t("dashboard.bento.govTitle"), why: t("dashboard.quiet.nextOrder") },
            children: <WidgetBoundary label="bento-governorates">{history.allowed ? <GovernorateCard range={dateRange} /> : <PlanLockedTile feature="analytics.history" title={t("dashboard.bento.govTitle")} />}</WidgetBoundary>,
          },
          {
            key: "seasonality", span: 5,
            quiet: seasonality.allowed && (monthlySales ? quietMonths(monthlySales) : noOrdersYet) && { icon: CalendarRange, title: t("dashboard.bento.seasonTitle"), why: t("dashboard.quiet.months") },
            children: <WidgetBoundary label="bento-seasonality">{seasonality.allowed ? <SeasonalityCard /> : <PlanLockedTile feature="analytics.pro" title={t("dashboard.bento.seasonTitle")} />}</WidgetBoundary>,
          },
        ]} />

        {/* Map (header range) | Top Products */}
        <WidgetRow cards={[
          {
            key: "iraq-map", span: 7, className: "h-[400px] xl:h-[460px]",
            quiet: noOrdersInPeriod && { icon: MapPin, title: t("map.title"), why: t("dashboard.bento.noOrdersPeriod") },
            children: <WidgetBoundary label="iraq-map">{geoFacts.data ? (
              <HomeMap range={dateRange} orders={geoFacts.data} />
            ) : geoFacts.isError ? (
              <WidgetLoadError onRetry={() => void geoFacts.refetch()} />
            ) : (
              <MapPending />
            )}</WidgetBoundary>,
          },
          {
            key: "product-leaderboard", span: 5, className: "xl:h-[460px]",
            quiet: rangeScoped?.enhancedLeaderboard.topProductsEnhanced.length === 0 && { icon: Package, title: t("dashboard.products.title"), why: t("dashboard.quiet.products", { status: t("orders.status.delivered") }) },
            children: <WidgetBoundary label="product-leaderboard">{rangeScoped ? (
              <ProductLeaderboard
                products={rangeScoped.enhancedLeaderboard.topProductsEnhanced}
                periodLabel={periodLabel}
                onProductClick={(product) => goToOrders({ product }, 'product-leaderboard')}
              />
            ) : rangePlaceholder}</WidgetBoundary>,
          },
        ]} />

        {/* Operational Row: Recent Orders | Staff Leaderboard (admin) | Announcements (wider for non-admins) */}
        <WidgetRow cards={[
          {
            key: "recent-orders", span: 5, className: LIST_CARD,
            quiet: dashboardMetrics.recentOrders.length === 0 && { icon: Activity, title: t("dashboard.recent.title"), why: t("dashboard.recent.noOrders") },
            children: <WidgetBoundary label="recent-orders-feed">
              <RecentOrdersFeed
                orders={dashboardMetrics.recentOrders}
                updatedAt={metricsQuery.dataUpdatedAt}
              />
            </WidgetBoundary>,
          },
          ...(isAdmin ? [{
            key: "staff", span: 4 as const, className: LIST_CARD,
            quiet: dashboardMetrics.staffLeaderboard.length === 0 && { icon: Trophy, title: t("dashboard.staff.title"), why: t("dashboard.staff.noActivityDesc") },
            children: <WidgetBoundary label="staff-leaderboard"><StaffLeaderboard staff={dashboardMetrics.staffLeaderboard} /></WidgetBoundary>,
          }] : []),
          {
            key: "announcements", span: isAdmin ? 3 : 7, className: LIST_CARD,
            quiet: !announcementsLoading && !announcementsError && announcements.length === 0 && !writingAnnouncement && {
              icon: Megaphone, title: t("dashboard.announcements.title"), why: t("dashboard.announcements.noAnnouncements"),
              action: isAdmin ? { label: t("dashboard.announcements.add"), onClick: () => setWritingAnnouncement(true) } : undefined,
            },
            children: <WidgetBoundary label="team-announcements">
              <TeamAnnouncements
                announcements={announcements}
                isAdmin={isAdmin}
                loading={announcementsLoading}
                error={announcementsError}
                onCreate={createAnnouncement}
                onTogglePin={togglePin}
                onDelete={deleteAnnouncement}
                composing={writingAnnouncement}
                onComposing={setWritingAnnouncement}
              />
            </WidgetBoundary>,
          },
        ]} />

        {newOrderWindow}
      </div>
    </div>
  );
}
