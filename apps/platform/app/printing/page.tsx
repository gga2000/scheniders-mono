"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { RotateCw } from "lucide-react";
import { useOrdersContext } from "@/components/providers/orders-provider";
import { usePrinting } from "@/hooks/use-printing";
import { useDispatchQueue, DISPATCH_QUEUE_KEY } from "@/hooks/use-dispatch-queue";
import { useDispatchRun } from "@/hooks/use-dispatch-run";
import { usePrimeLink } from "@/hooks/use-prime-link";
import { shipsWithPrime, useDispatchCourier, type DispatchCourier } from "@/hooks/use-dispatch-courier";
import { useLabelBrand } from "@/hooks/use-label-brand";
import { usePrimeDeskPreview } from "@/hooks/use-prime-desk";
import { useDispatchTwins } from "@/hooks/use-dispatch-twins";
import { useLanguage } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { getQueueFlags, groupForPacking, hasBlockingFlag, tickedOnDesk, type PackGroup } from "@/lib/dispatch-queue";
import { mergeOrderItems } from "@/lib/merge-order-items";
import { totalPieces } from "@/lib/orders/fold-lines";
import { doorCash } from "@/lib/dispatch-label";
import { primeDeskCounts, primeDeskState, primeRunMoney } from "@/lib/prime/desk-state";
import { ordersOfRun } from "@/lib/print-runs";
import type { Order, PrintBatch } from "@/lib/supabase";
import { OrderCard } from "@/components/printing/order-card";
import { DeskToolbar, type DeskIssue } from "@/components/printing/desk-toolbar";
import { LabelPreviewRail } from "@/components/printing/label-preview-rail";
import { DispatchActionBar } from "@/components/printing/dispatch-action-bar";
import { RunHistory } from "@/components/printing/run-history";
import { PackGroupHeader } from "@/components/printing/pack-group-header";
import { ReprintWarningModal } from "@/components/printing/reprint-warning-modal";
import { DeskSkeleton } from "@/components/printing/desk-skeleton";
import { ShipRunDialog } from "@/components/printing/ship-run-dialog";
import { PrimeDeskStrip } from "@/components/printing/prime-desk-strip";
import { PrimeConnectedPill } from "@/components/printing/prime-connected-pill";
import { useGuideSetup } from "@/components/merchant-guide/guide-setup-store";
import { useOrderPacks } from "@/hooks/use-order-packs";
import type { OrderPack } from "@/lib/packing/order-packs";
import { PullListDialog } from "@/components/printing/packing/pull-list-dialog";
import { SendOff } from "@/components/printing/send-off/send-off";
import { PackingStation } from "@/components/printing/packing/packing-station";

type View = "today" | "history";

const ISSUE_TEST: Record<DeskIssue, (o: Order) => boolean> = {
    blocked: (o) => hasBlockingFlag(getQueueFlags(o)),
    printed: (o) => (o.print_count ?? 0) > 0,
};

const GROUP_LABEL_KEY = {
    single: "printing.groupSingle",
    multi: "printing.groupMulti",
    big: "printing.groupBig",
    replacement: "printing.groupReplacement",
    refund: "printing.groupRefund",
} as const;

const canPrint = (o: Order) => !hasBlockingFlag(getQueueFlags(o));

/** Up to this many orders a group is small enough to share its row on the desk with its neighbours. */
const SHARED_ROW_ORDERS = 3;

export default function PrintingPage() {
    const { bulkUpdateStatus } = useOrdersContext();
    const queue = useDispatchQueue();
    const failureHint = useLoadFailureHint();
    const printing = usePrinting();
    const queryClient = useQueryClient();
    const { t, language } = useLanguage();

    const [view, setView] = useState<View>("today");
    const [query, setQuery] = useState("");
    const [group, setGroup] = useState<string | null>(null);
    const [issue, setIssue] = useState<DeskIssue | null>(null);
    // Ticks the user changed by hand; every other order follows tickedOnDesk.
    const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
    const [focusId, setFocusId] = useState<string | null>(null);
    const [reprintOpen, setReprintOpen] = useState(false);
    const [shipOpen, setShipOpen] = useState(false);
    // Counts the opens: each one is a fresh window, its switches at their defaults.
    const [shipVisit, setShipVisit] = useState(0);
    const openShip = () => {
        setShipVisit((visits) => visits + 1);
        setShipOpen(true);
    };
    const [busyRunId, setBusyRunId] = useState<string | null>(null);
    const [pullOpen, setPullOpen] = useState(false);
    const [packOpen, setPackOpen] = useState(false);

    // The queue in packing order: each group's labels come off the printer together.
    const groups = useMemo(() => groupForPacking(queue.data ?? []), [queue.data]);
    const orders = useMemo(() => groups.flatMap((g) => g.orders), [groups]);
    // While the setup guide practises here, only its practice orders start ticked.
    const practiceDesk = useGuideSetup((s) => s.practiceDesk);
    const isTicked = (o: Order) => canPrint(o) && (ticks.get(o.id) ?? tickedOnDesk(o, practiceDesk));
    const selected = orders.filter(isTicked);

    // The packing station's results for the desk's orders. Nothing below changes
    // for a shop that never opens the station: with no row, no chip or count shows.
    const orderIds = useMemo(() => orders.map((o) => o.id), [orders]);
    const packsQuery = useOrderPacks(orderIds, { live: packOpen });
    const packs = useMemo<ReadonlyMap<string, OrderPack>>(() => packsQuery.data ?? new Map(), [packsQuery.data]);
    const packedIds = useMemo(() => new Set([...packs.values()].filter((p) => p.state === "packed").map((p) => p.orderId)), [packs]);
    const packingUsed = packs.size > 0;
    const packedSelected = selected.filter((o) => packedIds.has(o.id));
    // «إرسال المغلّفة»: only the checked parcels stay ticked, then the usual ship window.
    const shipPacked = () => {
        setTick(selected.filter((o) => !packedIds.has(o.id)).map((o) => o.id), false);
        setPackOpen(false);
        openShip();
    };

    const groupLabel = (g: PackGroup<Order>) =>
        g.kind === "item" || g.kind === "bundle" ? (g.item ?? "") : t(GROUP_LABEL_KEY[g.kind]);

    // Groups after the search, group and problem filters; empty groups drop out.
    const visibleGroups = useMemo(() => {
        const q = query.trim().toLowerCase();
        const keep = (o: Order) =>
            (!issue || ISSUE_TEST[issue](o)) &&
            (!q || o.customer_name.toLowerCase().includes(q) || o.phone.includes(q) || o.order_id.toLowerCase().includes(q));
        return groups
            .filter((g) => !group || g.key === group)
            .map((g) => ({ ...g, orders: g.orders.filter(keep) }))
            .filter((g) => g.orders.length > 0);
    }, [groups, group, query, issue]);
    const visible = visibleGroups.flatMap((g) => g.orders);

    const issueCounts = useMemo(
        () => ({
            blocked: orders.filter(ISSUE_TEST.blocked).length,
            printed: orders.filter(ISSUE_TEST.printed).length,
        }),
        [orders]
    );
    const groupChips = groups.map((g) => ({ key: g.key, label: groupLabel(g), count: g.orders.length }));

    const selectable = visible.filter(canPrint);
    const allSelected = selectable.length > 0 && selectable.every(isTicked);
    // Until the merchant steps through, the preview shows the first label the
    // run will print (new-merchant test, 29 Nov: with only the practice order
    // ticked, it opened on an unticked real order).
    const focused = visible.find((o) => o.id === focusId) ?? visible.find(isTicked) ?? visible[0] ?? null;
    const focusIndex = focused ? visible.indexOf(focused) : -1;

    const setTick = (ids: readonly string[], value: boolean) =>
        setTicks((prev) => {
            const next = new Map(prev);
            for (const id of ids) next.set(id, value);
            return next;
        });

    const refreshQueue = () => queryClient.invalidateQueries({ queryKey: DISPATCH_QUEUE_KEY });

    const prime = usePrimeLink();
    const dispatchCourier = useDispatchCourier();
    // Only a shop known to be unlinked and on another delivery company gets the labels PDF alone.
    const withPrime = shipsWithPrime(prime, dispatchCourier.courier);
    const chooseCourier = async (courier: DispatchCourier) => {
        const saved = await dispatchCourier.setCourier(courier);
        if (!saved.success) toast.error(t("printing.courierSaveFailed"));
    };
    const labelBrand = useLabelBrand();
    const run = useDispatchRun({ printing, bulkUpdateStatus, prime, labelBrand, withPrime });

    // With the Prime link: each order's fee and readiness before the run, and its case number as the run goes.
    // Test orders (the guide's practice orders) are printed only and never shown as going to Prime.
    const courierOrders = useMemo(() => orders.filter((o) => !o.is_test), [orders]);
    const primeDesk = usePrimeDeskPreview(courierOrders, prime.connected);
    const primeOf = (order: Order) => {
        if (!prime.connected || order.is_test) return undefined;
        const row = primeDesk.rows.get(order.id);
        return {
            state: primeDeskState(order.id, row, run.primeProgress),
            fee: row?.kind === "ready" ? row.fee : undefined,
            onSaved: () => void refreshQueue(),
        };
    };
    const primeCounts = useMemo(
        () => primeDeskCounts(courierOrders.map((o) => o.id), primeDesk.rows, run.primeProgress),
        [courierOrders, primeDesk.rows, run.primeProgress],
    );

    // The 48h double-dispatch check: the queue plus the orders already out.
    const getDispatchTwin = useDispatchTwins(orders);

    const reprints = selected.filter(ISSUE_TEST.printed);

    // Straight to the printer; nothing ships. Orders printed before get a warning first.
    const printLabels = async (list: Order[]) => {
        await run.printLabels(list);
        // Printing bumps print counts; reload so the "printed" chips are current.
        await refreshQueue();
    };
    const startPrint = () => {
        if (reprints.length > 0) setReprintOpen(true);
        else void printLabels(selected);
    };

    // Orders that left the desk during this visit. When a run empties it, the desk shows them leaving.
    const [sentOut, setSentOut] = useState<ReadonlySet<string>>(new Set());
    const shipRun = async (list: Order[], options: { moveToTransit: boolean }) => {
        const shipped = await run.ship(list, { ...options, onMoved: (ids) => setSentOut((sent) => new Set([...sent, ...ids])) });
        if (shipped) void refreshQueue();
        return shipped;
    };
    const closeShipped = () => {
        setShipOpen(false);
        setTicks(new Map());
    };

    // The ship dialog's breakdown: the packing groups of the ticked orders only.
    const selectedGroups = groups
        .map((g) => ({ key: g.key, label: groupLabel(g), count: g.orders.filter(isTicked).length }))
        .filter((g) => g.count > 0);

    const fromRun = async (batch: PrintBatch, act: (runOrders: Order[]) => Promise<void>) => {
        setBusyRunId(batch.id);
        try {
            const runOrders = await ordersOfRun(batch, orders);
            if (runOrders.length === 0) {
                toast.warning(t("printing.historyGone"));
                return;
            }
            await act(runOrders);
        } catch (err) {
            toast.error(t("printing.historyLoadFailed"), err instanceof Error ? err.message : undefined);
        } finally {
            setBusyRunId(null);
        }
    };

    const today = new Intl.DateTimeFormat(language === "ar" ? "ar-IQ-u-nu-latn" : "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        timeZone: "Asia/Baghdad",
    }).format(new Date());

    return (
        <div className="bidi-text min-h-screen p-6 md:p-8">
            <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
                <header className="flex flex-wrap items-end justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("printing.title")}</h1>
                        <p className="mt-1 text-muted">
                            {view === "today" ? t("printing.subtitle", { date: today }) : t(withPrime ? "printing.historySubtitle" : "printing.historySubtitlePdf")}
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                    {prime.connected && <PrimeConnectedPill branchName={prime.branchName} />}
                    <div role="tablist" className="flex rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] p-1">
                        {(["today", "history"] as const).map((tab) => (
                            <button
                                key={tab}
                                role="tab"
                                aria-selected={view === tab}
                                onClick={() => setView(tab)}
                                className={cn(
                                    "rounded-lg px-4 py-1.5 text-sm font-medium transition-colors",
                                    view === tab ? "bg-[var(--ink)] text-white" : "text-muted hover:text-foreground"
                                )}
                            >
                                {tab === "today" ? t("printing.view_queue") : t("printing.view_history")}
                            </button>
                        ))}
                    </div>
                    </div>
                </header>

                {view === "history" ? (
                    <RunHistory
                        batches={printing.batches.data ?? []}
                        busyId={busyRunId}
                        onPdf={(batch) => void fromRun(batch, run.downloadLabels)}
                        onPrimeFile={withPrime ? (batch) => void fromRun(batch, run.primeFileAgain) : undefined}
                    />
                ) : queue.isPending ? (
                    <DeskSkeleton label={t("printing.loading")} />
                ) : queue.isError ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center dark:border-rose-900 dark:bg-rose-950/40">
                        <p className="font-semibold text-rose-900 dark:text-rose-200">{t("printing.errorTitle")}</p>
                        <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">{failureHint(queue.error).hint}</p>
                        <button
                            type="button"
                            onClick={() => void queue.refetch()}
                            className="mt-4 inline-flex items-center gap-2 rounded-xl border border-rose-200 px-4 py-2 text-sm font-semibold text-rose-900 hover:bg-rose-100 dark:border-rose-900 dark:text-rose-200 dark:hover:bg-rose-900/40"
                        >
                            <RotateCw className="h-4 w-4" aria-hidden /> {t("orders.ui.tryAgain")}
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[minmax(0,1fr)_320px]">
                        {/* Phones get one column: the queue (the label preview hides itself there). */}
                        <div className="flex min-w-0 flex-col gap-3">
                            {prime.connected && orders.length > 0 && <PrimeDeskStrip counts={primeCounts} failed={primeDesk.failed} onRetry={primeDesk.retry} />}
                            <section className="overflow-clip rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)]">
                                <DeskToolbar
                                    selectedCount={selected.length}
                                    query={query}
                                    onQuery={setQuery}
                                    groups={groupChips}
                                    group={group}
                                    onGroup={setGroup}
                                    issueCounts={issueCounts}
                                    issue={issue}
                                    onIssue={setIssue}
                                    selectableCount={selectable.length}
                                    allSelected={allSelected}
                                    onSelectAll={() => setTick(selectable.map((o) => o.id), !allSelected)}
                                />
                                {orders.length === 0 && sentOut.size > 0 ? (
                                    <SendOff count={sentOut.size} waiting={shipOpen} />
                                ) : visible.length === 0 ? (
                                    <div className="p-12 text-center">
                                        <p className="font-medium text-foreground">
                                            {t(orders.length === 0 ? "printing.noOrders" : "printing.noMatches")}
                                        </p>
                                        {orders.length === 0 && <p className="mt-1 text-sm text-muted">{t("printing.noOrdersDesc")}</p>}
                                    </div>
                                ) : (
                                    <div className="flex flex-wrap gap-x-px bg-[var(--card-border)]">
                                        {visibleGroups.map((g) => {
                                            const printable = g.orders.filter(canPrint);
                                            const allTicked = printable.length > 0 && printable.every(isTicked);
                                            return (
                                                <div
                                                    key={g.key}
                                                    className="min-w-0 bg-[var(--card-bg)]"
                                                    // A big group has its own row; small ones that follow each other share one: room for their
                                                    // cards side by side (218 = the narrowest card and its gap, 24 = the padding), then a fair
                                                    // share of what is left. The order never changes: it is the order the labels print in.
                                                    style={{ flex: g.orders.length > SHARED_ROW_ORDERS ? "1 0 100%" : `${g.orders.length} 1 ${g.orders.length * 218 + 24}px` }}
                                                >
                                                    <PackGroupHeader
                                                        kind={g.kind}
                                                        label={groupLabel(g)}
                                                        orderCount={g.orders.length}
                                                        pieces={
                                                            g.kind === "item" || g.kind === "bundle"
                                                                ? g.orders.reduce((sum, o) => sum + totalPieces(mergeOrderItems(o.items)), 0)
                                                                : null
                                                        }
                                                        allTicked={allTicked}
                                                        canTick={printable.length > 0}
                                                        onToggle={() => setTick(printable.map((o) => o.id), !allTicked)}
                                                        imageUrl={g.kind === "item" ? g.orders[0]?.items?.[0]?.image_url : null}
                                                        packed={packingUsed ? g.orders.filter((o) => packedIds.has(o.id)).length : null}
                                                    />
                                                    <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2 p-3">
                                                        {g.orders.map((order) => (
                                                            <OrderCard
                                                                key={order.id}
                                                                order={order}
                                                                selected={isTicked(order)}
                                                                focused={focused?.id === order.id}
                                                                showItems={g.kind !== "item"}
                                                                onToggle={() => setTick([order.id], !isTicked(order))}
                                                                onFocus={() => setFocusId(order.id)}
                                                                prime={primeOf(order)}
                                                                pack={packs.get(order.id)}
                                                                onBoxesSaved={() => void refreshQueue()}
                                                            />
                                                        ))}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>
                            <DispatchActionBar
                                selectedCount={selected.length}
                                shipping={run.shipping}
                                primeLinked={prime.connected}
                                withPrime={withPrime}
                                onShip={openShip}
                                onPrint={startPrint}
                                primeMoney={prime.connected ? primeRunMoney(selected.filter((o) => !o.is_test).map((o) => ({ id: o.id, cash: doorCash(o) })), primeDesk.rows) : undefined}
                                primeProgress={run.primeProgress}
                                onPullList={() => setPullOpen(true)}
                                onPack={() => setPackOpen(true)}
                                packedCount={packedSelected.length}
                                onShipPacked={shipPacked}
                            />
                        </div>
                        <LabelPreviewRail
                            order={focused}
                            brand={labelBrand}
                            position={focusIndex + 1}
                            total={visible.length}
                            onStep={(delta) => {
                                if (visible.length === 0) return;
                                setFocusId(visible[(focusIndex + delta + visible.length) % visible.length].id);
                            }}
                        />
                    </div>
                )}
            </div>

            <ShipRunDialog
                key={shipVisit}
                open={shipOpen}
                onOpenChange={setShipOpen}
                orders={selected}
                groups={selectedGroups}
                heldBackCount={issueCounts.blocked}
                getDispatchTwin={getDispatchTwin}
                onRemove={(ids) => setTick(ids, false)}
                packedIds={packingUsed ? packedIds : undefined}
                shipping={run.shipping}
                labelsFile={run.labelsFile}
                primeLinked={prime.connected}
                withPrime={withPrime}
                courierChoice={
                    prime.checked && !prime.connected && dispatchCourier.canChange
                        ? { courier: dispatchCourier.courier, onChange: (courier) => void chooseCourier(courier) }
                        : undefined
                }
                primeProgress={run.primeProgress}
                onShip={shipRun}
                onShipped={closeShipped}
            />

            <PullListDialog
                open={pullOpen}
                onOpenChange={setPullOpen}
                orders={selected}
                onStartPacking={() => {
                    setPullOpen(false);
                    setPackOpen(true);
                }}
            />
            <PackingStation
                open={packOpen}
                onOpenChange={setPackOpen}
                run={selected}
                orders={orders}
                packs={packs}
                onDeskChanged={() => void refreshQueue()}
                onShipPacked={shipPacked}
            />

            <ReprintWarningModal
                isOpen={reprintOpen}
                onClose={() => setReprintOpen(false)}
                reprintOrders={reprints}
                onConfirm={() => {
                    void printLabels(selected);
                    setReprintOpen(false);
                }}
                onPrintNewOnly={() => {
                    const fresh = selected.filter((o) => !ISSUE_TEST.printed(o));
                    if (fresh.length > 0) void printLabels(fresh);
                    setReprintOpen(false);
                }}
            />
        </div>
    );
}
