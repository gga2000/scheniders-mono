"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import dynamic from "next/dynamic";
import { ArrowLeftRight, ExternalLink, Loader2, PackageCheck, PackageOpen, RotateCcw, ScanLine, Smartphone, Truck, Undo2, X, Zap } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { Switch } from "@scheniders/ui/switch";
import { useAuth } from "@/components/auth/auth-provider";
import { PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useIsMobile } from "@/hooks/use-mobile";
import { toast } from "@/hooks/use-toast";
import { useReturnsSession, type ScannedReturn } from "@/hooks/use-returns-session";
import { useProcessReturn, useUndoReturn } from "@/hooks/use-process-return";
import { useBulkTakeIn, type TakeInResult } from "@/hooks/use-bulk-take-in";
import { usePrimeQueues } from "@/hooks/use-prime-queues";
import { usePrimeOpenReturns } from "@/hooks/use-prime-open-returns";
import { useReturnsToday } from "@/hooks/use-returns-today";
import { useUnpackedReturns } from "@/hooks/use-unpacked-returns";
import { useOrderReasons } from "@/hooks/use-order-reasons";
import { usePlanFeature } from "@/hooks/use-plan-feature";
import { orderRepository } from "@/lib/repositories/order-repository";
import { primeOnFirstGesture } from "@/lib/returns/sounds";
import { courierReturnReason } from "@/lib/returns/courier-reason";
import { returnLanes, ageTone } from "@/lib/returns/lanes";
import { takeInTargets } from "@/lib/returns/take-in-targets";
import type { TodayReturn } from "@/lib/returns/today";
import type { UnpackedParcel } from "@/lib/returns/unpacked";
import { isAfterSaleRefusal, type ReturnDestination, type ReturnItemDestination } from "@/lib/returns/process-return";
import { primeTrack } from "@/lib/prime/track";
import { extractScannedOrderId } from "@/lib/scan-utils";
import { formatIQD, cn } from "@/lib/utils";
import type { Order } from "@/types/order";
import { ReturnDetailPanel } from "@/components/returns/return-detail-panel";
import { AfterSaleIntakePanel } from "@/components/returns/after-sale-intake-panel";
import { AfterSaleScanPanel } from "@/components/returns/after-sale-scan-panel";
import { useAfterSaleIntake } from "@/hooks/use-after-sale-intake";
import { ReturnReasonPicker } from "@/components/returns/return-reason-picker";
import { ReturnsLane } from "./returns-lane";
import { ReturnsTodayLane } from "./returns-today-lane";
import { ReturnUnpack } from "./unpack/return-unpack";

const ReturnsCamera = dynamic(() => import("@/components/mobile/returns/returns-camera").then((m) => ({ default: m.ReturnsCamera })), { ssr: false });

/** The desk's small print and buttons at a finger's size. */
const PHONE_SIZES = "[&_button:not([role=switch])]:min-h-11 [&_input[type=checkbox]]:size-6 [&_.text-xs]:text-[14px] [&_.text-sm]:text-[16px]";

const LANES = ["onTheWay", "ready", "today"] as const;
type Lane = (typeof LANES)[number];

const FAST_KEY = "returns:fastIntake";
/** How long the fast intake's undo strip stays after a scan (board idea b3). */
const FAST_UNDO_MS = 10_000;

interface FastDone {
    orderId: string;
    orderNumber: string;
}

const unpackedParcel = (order: Order, destinations: ReturnItemDestination[]): UnpackedParcel =>
    ({ orderId: order.id, orderNumber: order.order_id, items: order.items ?? [], destinations });

/**
 * The returns page (board layout A, Ali 19 Dec): three lanes, «بالطريق»,
 * «عند برايم، جاهزة تستلمها» and «استلمتها اليوم», with the scan box always
 * on top. A scan anywhere on the page takes the parcel off the Prime lanes;
 * with «استلام سريع» on it goes straight back on the shelf. The desk window
 * on the Orders page stays as it is. A phone scans with its own camera and
 * shows one lane at a time.
 */
export function ReturnsPage({ initialOrder = "", scanning = false }: {
    /** An order number to start with in the scan box. */
    initialOrder?: string;
    /** Opens with the phone's camera on. */
    scanning?: boolean;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { profile, user, tenantId } = useAuth();
    const changedBy = useMemo(() => ({
        name: profile?.display_name || user?.email || "System",
        avatar: (profile as { avatar_url?: string | null } | null)?.avatar_url ?? null,
    }), [profile, user]);

    const session = useReturnsSession(true);
    const prime = usePrimeQueues();
    const stillOpen = usePrimeOpenReturns(prime.connected).data ?? [];
    const todayQuery = useReturnsToday(true);
    const today = useMemo(() => todayQuery.data ?? [], [todayQuery.data]);
    const processReturn = useProcessReturn();
    const undoReturn = useUndoReturn();
    const bulk = useBulkTakeIn();
    const unpacked = useUnpackedReturns();
    const { add: unpack } = unpacked;
    const { reasons } = useOrderReasons("reject", { enabledOnly: true });
    const reasonOptions = useMemo(() => reasons.map((r) => r.label_ar), [reasons]);
    const dayCardAllowed = usePlanFeature("orders.pro").allowed;

    const [manual, setManual] = useState(initialOrder);
    // Prime says why its parcels came back. The merchant is asked only for the rest,
    // beside the button that files them, and each time again.
    const [tickedReason, setTickedReason] = useState("");
    const [handedReason, setHandedReason] = useState("");
    /** A shop with no Prime gives one reason for a whole round of fast scans. */
    const [scanReason, setScanReason] = useState("");
    const [takingIn, setTakingIn] = useState(false);
    const [fast, setFast] = useState(() => typeof window !== "undefined" && window.localStorage.getItem(FAST_KEY) === "true");
    const [fastDone, setFastDone] = useState<FastDone | null>(null);
    const [lookKey, setLookKey] = useState<string | null>(null);
    const [ticked, setTicked] = useState<Set<string>>(() => new Set());
    const [showPair, setShowPair] = useState(false);
    const [showAfterSale, setShowAfterSale] = useState(false);
    const afterSale = useAfterSaleIntake(true).data;
    const afterSaleWaiting = afterSale?.items.length ?? 0;
    const [qr, setQr] = useState("");
    const [undoingId, setUndoingId] = useState<string | null>(null);
    const inputRef = useRef<HTMLInputElement>(null);
    const isMobile = useIsMobile();
    const [camera, setCamera] = useState(scanning);
    const [cameraSays, setCameraSays] = useState<string | null>(null);
    const [lastLabel, setLastLabel] = useState<string | null>(null);
    const [pickedLane, setPickedLane] = useState<Lane | null>(null);
    const [ticking, setTicking] = useState(false);

    useEffect(() => { primeOnFirstGesture(); }, []);
    useEffect(() => {
        if (!session.pairingUrl) return;
        QRCode.toDataURL(session.pairingUrl, { width: 200, margin: 1 }).then(setQr, () => setQr(""));
    }, [session.pairingUrl]);

    const viewOf = useCallback((orderId: string) => prime.data?.views.get(orderId), [prime.data]);
    const noPrime = prime.checked && !prime.connected;
    const everyScan = fast && noPrime ? scanReason : "";
    const reasonFor = useCallback((orderId: string) => courierReturnReason(viewOf(orderId)) ?? everyScan, [viewOf, everyScan]);

    // ── Lanes ──
    const pendingScans = session.items.filter((i) => i.result !== "done");
    const scannedIds = new Set(pendingScans.map((i) => i.order?.id).filter((id): id is string => !!id));
    const lanes = useMemo(
        () => (prime.data && prime.queues
            ? returnLanes(prime.queues.back.problems, prime.data.views, prime.data.orders, prime.data.readAt)
            : null),
        [prime.data, prime.queues],
    );
    const notScanned = <T extends { orderId: string }>(list: readonly T[]) => list.filter((p) => !scannedIds.has(p.orderId));
    const onTheWay = notScanned(lanes?.onTheWay ?? []);
    const ready = notScanned(lanes?.ready ?? []);
    const handedBack = notScanned(lanes?.handedBack ?? []);

    // ── Scans: fast intake, else a look ──
    // Scans already on the list when the page opened are not taken in by themselves.
    // Each new scan is sorted once, while rendering: fast intake, else a look.
    const [known, setKnown] = useState<ReadonlySet<string>>(() => new Set(session.items.map((i) => i.key)));
    const [fastQueue, setFastQueue] = useState<readonly string[]>([]);
    const fresh = session.items.filter((i) => !known.has(i.key));
    if (fresh.length > 0) {
        setKnown(new Set([...known, ...fresh.map((i) => i.key)]));
        for (const item of fresh) {
            if (item.result === "done") continue;
            const eligible = fast && !item.shared && item.order && item.result === "needs_action" && reasonFor(item.order.id);
            if (eligible) setFastQueue((q) => [...q, item.key]);
            else setLookKey(item.key);
        }
    }

    const fastChain = useRef<Promise<void>>(Promise.resolve());
    const fastStarted = useRef<Set<string>>(new Set());
    const { markProcessed } = session;

    useEffect(() => {
        for (const key of fastQueue) {
            if (fastStarted.current.has(key)) continue;
            fastStarted.current.add(key);
            const item = session.items.find((i) => i.key === key);
            const order = item?.order;
            const reasonLabel = order ? reasonFor(order.id) : "";
            if (!item || !order || !reasonLabel) continue;
            fastChain.current = fastChain.current.then(async () => {
                const result = await bulk.run([{ order, reasonLabel }], changedBy);
                if (result.done.length > 0) {
                    unpack(result.done.map((d) => unpackedParcel(d.order, d.destinations)));
                    markProcessed(item.orderId);
                    setFastDone({ orderId: order.id, orderNumber: order.order_id });
                } else {
                    if (result.afterSale.length > 0) toast.warning(t("intake.toast.afterSaleSkipped", { numbers: `#${order.order_id}` }));
                    else toast.error(t("returnsPage.fastFailed", { order: order.order_id }));
                    setLookKey(item.key);
                }
            });
        }
    }, [fastQueue, session.items, reasonFor, bulk, changedBy, markProcessed, unpack, t]);

    useEffect(() => {
        if (!fastDone) return;
        const timer = window.setTimeout(() => setFastDone(null), FAST_UNDO_MS);
        return () => window.clearTimeout(timer);
    }, [fastDone]);

    const look = session.items.find((i) => i.key === lookKey && i.result !== "done") ?? null;

    /** One parcel is done: on to the next that needs a look, or back to the scan box. */
    const finishLook = (current: ScannedReturn) => {
        session.markProcessed(current.orderId);
        const next = session.items.find((i) => i.key !== current.key && (i.result === "needs_action" || i.result === "never_shipped" || i.result === "after_sale"));
        setLookKey(next?.key ?? null);
        inputRef.current?.focus();
    };

    const confirmLook = (reasonLabel: string, destinations: ReturnItemDestination[]) => {
        if (!look?.order) return;
        const current = look;
        processReturn.mutate(
            { orderId: current.order!.id, tenantId, reasonLabel, changedByName: changedBy.name, changedByAvatar: changedBy.avatar, destinations },
            {
                onSuccess: () => {
                    unpack([unpackedParcel(current.order!, destinations)]);
                    toast.success(t("intake.toast.processed", { order: current.order!.order_id }));
                    finishLook(current);
                },
                onError: (error) => {
                    if (!isAfterSaleRefusal(error)) { toast.error(t("intake.toast.processFailed")); return; }
                    toast.error(t("intake.toast.afterSaleSkipped", { numbers: `#${current.order!.order_id}` }));
                    void session.refreshItem(current.key);
                },
            },
        );
    };

    /** The parcel panel: what came back, why, and where each piece goes. */
    const parcelPanel = (item: ScannedReturn, order: Order) => (
        <ReturnDetailPanel
            key={order.id}
            order={order}
            isAnomaly={item.result === "anomaly" || item.result === "never_shipped"}
            isProcessing={processReturn.isPending}
            defaultReasonLabel={everyScan}
            courierReason={courierReturnReason(viewOf(order.id))}
            primeReturning={(() => { const v = viewOf(order.id); return !!v && primeTrack(v).state === "returning"; })()}
            onConfirm={confirmLook}
            onSkip={() => { session.removeItem(item.key); setLookKey(null); }}
        />
    );

    const undo = (orderId: string, orderNumber: string, onDone?: () => void) => {
        setUndoingId(orderId);
        undoReturn.mutate(orderId, {
            onSuccess: () => {
                unpacked.remove(orderId);
                toast.success(t("returnsPage.undone", { order: orderNumber }));
                const scanned = session.items.find((i) => i.order?.id === orderId);
                if (scanned) session.removeItem(scanned.key);
                onDone?.();
            },
            onError: () => toast.error(t("intake.toast.undoFailed")),
            onSettled: () => setUndoingId(null),
        });
    };

    // ── Tick many, one decision (idea b2) ──
    const toggleTick = (orderId: string) => setTicked((prev) => {
        const next = new Set(prev);
        if (next.has(orderId)) next.delete(orderId); else next.add(orderId);
        return next;
    });

    const report = (result: TakeInResult, skipped: readonly Order[]) => {
        if (result.done.length > 0) toast.success(t("returnsPage.bulk.done", { count: result.done.length }));
        const numbers = (orders: readonly Order[]) => orders.map((o) => `#${o.order_id}`).join("، ");
        if (result.failed.length > 0) toast.error(t("intake.toast.bulkFailed", { numbers: numbers(result.failed) }));
        if (skipped.length > 0) toast.error(t("returnsPage.bulkNoReason", { numbers: numbers(skipped) }));
        if (result.afterSale.length > 0) toast.warning(t("intake.toast.afterSaleSkipped", { numbers: numbers(result.afterSale) }));
    };

    /** Files the parcels; `asked` is for the ones Prime gave no reason for. */
    const takeIn = async (orderIds: readonly string[], dest: ReturnDestination, asked: string) => {
        if (takingIn || bulk.running || !tenantId || orderIds.length === 0) return;
        // From the first press: the orders are read before the filing starts, and a second press would file them twice.
        setTakingIn(true);
        try {
            const orders = await orderRepository.findByIds(tenantId, [...orderIds]);
            const { targets, noReason } = takeInTargets(orders, reasonFor, asked, dest);
            const result = targets.length > 0 ? await bulk.run(targets, changedBy) : { done: [], failed: [], afterSale: [] };
            const done = new Set(result.done.map(({ order }) => order.id));
            setTicked((prev) => new Set([...prev].filter((id) => !done.has(id))));
            // The next lot is asked again: this reason was about these parcels.
            setTickedReason("");
            setHandedReason("");
            unpack(result.done.map((d) => unpackedParcel(d.order, d.destinations)));
            report(result, noReason);
        } catch {
            toast.error(t("intake.toast.processFailed"));
        } finally {
            setTakingIn(false);
        }
    };

    // A tick on a parcel that has since left the lanes does not count.
    const laneIds = new Set([...onTheWay, ...ready, ...handedBack].map((p) => p.orderId));
    const tickedIds = [...ticked].filter((id) => laneIds.has(id));

    const tickedNoReason = tickedIds.filter((id) => !reasonFor(id)).length;
    const handedNoReason = handedBack.filter((p) => !reasonFor(p.orderId)).length;
    const filing = takingIn || bulk.running;

    const flipFast = (on: boolean) => { setFast(on); window.localStorage.setItem(FAST_KEY, on ? "true" : "false"); };

    const hasAfterSale = afterSaleWaiting > 0 || (afterSale?.takenIn.length ?? 0) > 0;

    // ── On a phone ──
    const laneCounts: Record<Lane, number> = { onTheWay: onTheWay.length, ready: ready.length + handedBack.length, today: today.length };
    // The parcels that can be fetched now, else the ones coming, else what is done. Without Prime the first two stay empty.
    const lane: Lane = pickedLane ?? (laneCounts.ready > 0 ? "ready" : laneCounts.onTheWay > 0 ? "onTheWay" : "today");
    const pickLane = (id: Lane) => {
        setPickedLane(id);
        // Nothing is ticked among the ones already taken in.
        if (id === "today") { setTicking(false); setTicked(new Set()); }
    };
    const inLane = (id: Lane) => cn("contents", lane !== id && "max-md:hidden", prime.connected && "max-md:[&>section>header]:hidden");
    /** The camera waits while a parcel is being looked at, and is back for the next one. */
    const scanLabel = (orderNumber: string) => {
        setLastLabel(orderNumber);
        const before = session.items.find((item) => item.orderId === orderNumber || item.order?.order_id === orderNumber);
        if (before && before.result !== "done") { setLookKey(before.key); return; }
        setCameraSays(before ? t("phone.returns.already", { order: orderNumber }) : t("phone.returns.read", { order: orderNumber }));
        void session.addByOrderId(orderNumber);
    };

    const atPrime = lanes?.atPrime;
    // «ماكو شي هنا» is only said once Prime's board has been read.
    const laneState = prime.failed ? "failed" : (prime.connected || !prime.checked) && !lanes ? "loading" : "ready";

    return (
        <div className={cn("bidi-text flex h-full min-h-0 flex-col gap-4 p-6 max-md:px-4 max-md:pb-8 max-md:pt-1 md:p-8", isMobile && PHONE_SIZES)}>
            {isMobile && (
                <button
                    type="button"
                    dir={dir}
                    onClick={() => { setCameraSays(null); setLastLabel(null); setCamera(true); }}
                    className="flex h-[84px] shrink-0 items-center gap-4 rounded-[28px] px-5 text-start text-[21px] font-extrabold text-white active:scale-[0.99]"
                    style={{ background: PHONE_LOOK.red }}
                >
                    <span aria-hidden="true" className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white text-[#d91f36]"><ScanLine className="h-6 w-6" /></span>
                    {t("phone.returns.scan")}
                </button>
            )}
            <header dir={isMobile ? dir : undefined} className={cn("flex flex-wrap items-center gap-3", !hasAfterSale && !fast && "max-md:hidden")}>
                <div className="min-w-0 flex-1 max-md:hidden">
                    <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("returnsPage.title")}</h1>
                    <p className="mt-1 text-sm text-muted">{t("returnsPage.sub")}</p>
                </div>
                {hasAfterSale && (
                    <button
                        type="button"
                        data-after-sale-waiting
                        onClick={() => setShowAfterSale(true)}
                        title={t("intake.emptyHint")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-(--card-border) px-3 text-xs font-semibold text-foreground hover:bg-black/5"
                    >
                        <ArrowLeftRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                        {t("intake.tab.afterSale")}
                        {afterSaleWaiting > 0 && <span className="rounded-full bg-foreground/10 px-1.5 text-[11px] font-semibold tabular-nums">{afterSaleWaiting}</span>}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => setShowPair((s) => !s)}
                    title={t("intake.cockpit.pairTip")}
                    className={cn(
                        "inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold max-md:hidden",
                        session.phoneConnected ? "bg-[var(--pastel-green)] text-green-700" : "bg-[var(--pastel-yellow)] text-amber-700",
                    )}
                >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    {session.phoneConnected ? t("intake.cockpit.phoneConnected") : t("intake.cockpit.tapToPair")}
                </button>
                {/* Before the switch, so the switch stays under the mouse when it opens this. */}
                {fast && noPrime && <ReturnReasonPicker value={scanReason} onChange={setScanReason} options={reasonOptions} className="h-9" />}
                <label title={t(noPrime ? "returnsPage.fastTipNoPrime" : "returnsPage.fastTip")} className={cn("inline-flex h-9 cursor-pointer items-center gap-2 rounded-full border border-(--card-border) px-3 text-xs font-semibold text-foreground", !fast && "max-md:hidden")}>
                    <Zap className={cn("h-3.5 w-3.5", fast ? "text-amber-500" : "text-muted")} aria-hidden="true" />
                    {t("returnsPage.fast")}
                    <Switch
                        checked={fast}
                        onCheckedChange={flipFast}
                        aria-label={t("returnsPage.fast")}
                    />
                </label>
            </header>

            {showPair && (
                <div className="flex items-center gap-4 rounded-2xl border border-(--card-border) bg-white p-4 dark:bg-white/[0.03]">
                    {qr
                        ? <Image src={qr} alt={t("intake.cockpit.pairingQr")} width={140} height={140} unoptimized />
                        : <div className="h-[140px] w-[140px] rounded-xl bg-(--background)" />}
                    <p dir={dir} className="flex-1 text-start text-sm text-muted">
                        {session.phoneConnected ? t("intake.cockpit.rescanToPair") : t("intake.cockpit.scanToStart")}
                    </p>
                    <button type="button" onClick={() => setShowPair(false)} aria-label={t("common.close")} className="rounded-md p-1 hover:bg-black/5">
                        <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                </div>
            )}

            {prime.connected && (
                <div data-returns-stats dir={dir} className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl bg-[var(--ink)] px-5 py-3 text-white max-md:gap-x-3 max-md:gap-y-1 dark:bg-white/[0.06]">
                    {prime.failed ? (
                        <>
                            <span role="alert" className="text-sm font-semibold">{t("returnsPage.primeFailed")}</span>
                            <button type="button" onClick={prime.retry} className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25">
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                {t("orders.ui.tryAgain")}
                            </button>
                        </>
                    ) : !lanes ? (
                        <span aria-busy="true" className="my-1 h-5 w-56 animate-pulse rounded-lg bg-white/15" />
                    ) : atPrime && atPrime.count > 0 ? (
                        <>
                            <span className="text-sm"><b className="text-xl font-extrabold tabular-nums">{atPrime.count}</b> {t("returnsPage.atPrime", { count: atPrime.count })}</span>
                            <span className="text-sm"><b className="text-xl font-extrabold tabular-nums">{formatIQD(atPrime.value, language)}</b> <span className="text-white/70">{t("returnsPage.value")}</span></span>
                            <span className={cn(
                                "rounded-full px-2.5 py-0.5 text-xs font-bold",
                                ageTone(atPrime.oldestDays) === "late" ? "bg-rose-500 text-white" : ageTone(atPrime.oldestDays) === "slow" ? "bg-amber-400 text-black" : "bg-white/15 text-white",
                            )}>
                                {t("returnsPage.oldest", { count: atPrime.oldestDays })}
                            </span>
                        </>
                    ) : (
                        <span className="text-sm text-white/80">{t("returnsPage.nothingAtPrime")}</span>
                    )}
                </div>
            )}

            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    const ref = extractScannedOrderId(manual);
                    if (ref) { void session.addByOrderId(ref); setManual(""); }
                }}
                dir={isMobile ? dir : undefined}
                className="flex items-center gap-2"
            >
                <input
                    ref={inputRef}
                    // On a phone the keyboard would cover the page before anything is read.
                    autoFocus={!isMobile}
                    value={manual}
                    onChange={(e) => setManual(e.target.value)}
                    placeholder={t("intake.cockpit.manualPlaceholder")}
                    className="h-11 min-w-0 flex-1 rounded-xl border border-(--card-border) bg-white px-4 text-sm dark:bg-white/5"
                />
                <button type="submit" className="h-11 rounded-xl bg-[var(--ink)] px-5 text-sm font-semibold text-white">{t("intake.cockpit.add")}</button>
            </form>

            {fastDone && (
                <div role="status" data-fast-strip className="flex items-center gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 dark:border-emerald-500/40 dark:bg-emerald-500/10">
                    <PackageCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    <span className="flex-1 text-sm font-semibold text-emerald-900 dark:text-emerald-200">{t("returnsPage.fastDone", { order: fastDone.orderNumber })}</span>
                    <button
                        type="button"
                        disabled={undoingId !== null}
                        onClick={() => undo(fastDone.orderId, fastDone.orderNumber, () => setFastDone(null))}
                        className="inline-flex h-8 items-center gap-1 rounded-full border border-emerald-400 bg-white px-3 text-xs font-bold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:bg-transparent"
                    >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("returnsPage.undo")}
                    </button>
                </div>
            )}

            {/* Lanes read in the page's language: right to left in Arabic, parcels moving toward «استلمتها اليوم».
                A phone shows the one picked over them. */}
            {isMobile && prime.connected && (
                <PhonePills
                    className="-mx-4 shrink-0"
                    data-testid="phone-returns-lanes"
                    pills={LANES.map((id) => ({ id, label: t(`returnsPage.lane.${id}`), count: laneCounts[id], on: lane === id, pick: () => pickLane(id) }))}
                />
            )}
            {isMobile && lane !== "today" && laneCounts[lane] > 1 && (
                <button type="button" dir={dir} onClick={() => { setTicking((on) => !on); setTicked(new Set()); }} className="-my-2 self-end px-2 text-[15px] font-bold text-foreground underline underline-offset-4">
                    {t(ticking ? "phone.number.done" : "phone.returns.several")}
                </button>
            )}
            <div dir={dir} className="grid grid-cols-1 gap-4 md:h-[calc(100vh-21rem)] md:min-h-[480px] md:grid-cols-3">
                <div className={inLane("onTheWay")}>
                    <ReturnsLane
                        title={t("returnsPage.lane.onTheWay")}
                        hint={prime.connected ? t("returnsPage.lane.onTheWayHint") : undefined}
                        icon={<Truck className="h-4 w-4 text-sky-600" aria-hidden="true" />}
                        parcels={onTheWay}
                        ticked={ticked}
                        onTick={toggleTick}
                        ticking={ticking}
                        onArrived={(n) => void session.addByOrderId(n, { exact: true })}
                        state={laneState}
                        empty={prime.connected ? t("returnsPage.lane.empty") : t("returnsPage.lane.noPrime")}
                    />
                </div>
                <div className={inLane("ready")}>
                    <ReturnsLane
                        title={t("returnsPage.lane.ready")}
                        hint={prime.connected ? t("returnsPage.lane.readyHint") : undefined}
                        icon={<PackageOpen className="h-4 w-4 text-orange-600" aria-hidden="true" />}
                        parcels={ready}
                        count={ready.length + handedBack.length}
                        ticked={ticked}
                        onTick={toggleTick}
                        ticking={ticking}
                        onArrived={(n) => void session.addByOrderId(n, { exact: true })}
                        state={laneState}
                        empty={prime.connected ? t("returnsPage.lane.empty") : t("returnsPage.lane.noPrime")}
                        top={handedBack.length > 0 ? (
                            <div data-lane-group="handed-back" className="flex flex-col gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/60 p-2.5 dark:border-emerald-500/30 dark:bg-emerald-500/5">
                                <div className="flex items-center gap-2">
                                    <b dir={dir} className="min-w-0 flex-1 truncate text-start text-xs text-emerald-900 dark:text-emerald-200">
                                        {t("intake.primeBack.handedBack")} · {handedBack.length}
                                    </b>
                                    <button
                                        type="button"
                                        onClick={() => void takeIn(handedBack.map((p) => p.orderId), "restock", handedReason)}
                                        disabled={filing}
                                        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-emerald-600 px-3 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                                    >
                                        <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t("intake.primeBack.takeAllIn")}
                                    </button>
                                </div>
                                {handedNoReason > 0 && (
                                    <div data-handed-reason className="flex flex-col gap-1">
                                        <span className="text-start text-xs text-emerald-900/80 dark:text-emerald-200/80">{t("returnsPage.bulk.noReason", { count: handedNoReason })}</span>
                                        <ReturnReasonPicker value={handedReason} onChange={setHandedReason} options={reasonOptions} className="h-9 w-full min-w-0 max-w-none" />
                                    </div>
                                )}
                                {handedBack.map((p) => (
                                    <div key={p.orderId} dir={dir} className="truncate text-start text-xs text-emerald-900/80 dark:text-emerald-200/80">
                                        #{p.order.order_id} · {p.order.customer_name}
                                    </div>
                                ))}
                            </div>
                        ) : undefined}
                    />
                </div>
                <div className={inLane("today")}>
                    <ReturnsTodayLane
                        look={pendingScans}
                        onLook={setLookKey}
                        today={today}
                        todayLoading={todayQuery.isPending}
                        todayFailed={todayQuery.isError && !todayQuery.data}
                        onRetryToday={() => void todayQuery.refetch()}
                        onUndo={(entry: TodayReturn) => undo(entry.orderId, entry.orderNumber)}
                        undoingId={undoingId}
                        showDayCard={dayCardAllowed}
                        stillOpen={stillOpen}
                        unpacking={unpacked.batch && (
                            <ReturnUnpack
                                key={unpacked.batch.id}
                                parcels={unpacked.batch.parcels}
                                totals={unpacked.totals}
                                waiting={look !== null}
                                onStart={unpacked.started}
                                onDone={unpacked.done}
                            />
                        )}
                    />
                </div>
            </div>

            {(tickedIds.length > 0 || filing) && (
                <div data-bulk-bar dir={dir} className="sticky bottom-4 max-md:bottom-[calc(var(--mobile-nav-height)+20px)] z-10 mx-auto flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl bg-[var(--ink)] px-4 py-2.5 text-white shadow-xl dark:border dark:border-white/15 dark:bg-[#2d2c29]">
                    {filing ? (
                        <span className="inline-flex items-center gap-2 text-sm font-semibold">
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            {bulk.progress
                                ? t("intake.primeBack.takingIn", { done: bulk.progress.done, total: bulk.progress.total })
                                : t("common.loading")}
                        </span>
                    ) : (
                        <>
                            <b className="me-2 text-sm tabular-nums">{t("returnsPage.ticked", { count: tickedIds.length })}</b>
                            {tickedNoReason > 0 && (
                                <span data-bulk-reason className="me-2 flex flex-wrap items-center gap-2 max-md:w-full">
                                    <span className="whitespace-nowrap text-xs text-white/70">{t("returnsPage.bulk.noReason", { count: tickedNoReason })}</span>
                                    <ReturnReasonPicker value={tickedReason} onChange={setTickedReason} options={reasonOptions} />
                                </span>
                            )}
                            <button type="button" onClick={() => void takeIn(tickedIds, "restock", tickedReason)} className="h-8 rounded-full bg-emerald-500 px-3 text-xs font-bold text-white hover:bg-emerald-600">{t("returnsPage.bulk.shelf")}</button>
                            <button type="button" onClick={() => void takeIn(tickedIds, "open_box", tickedReason)} className="h-8 rounded-full bg-sky-500 px-3 text-xs font-bold text-white hover:bg-sky-600">{t("returnsPage.bulk.openBox")}</button>
                            <button type="button" onClick={() => void takeIn(tickedIds, "write_off", tickedReason)} className="h-8 rounded-full bg-rose-500 px-3 text-xs font-bold text-white hover:bg-rose-600">{t("returnsPage.bulk.damaged")}</button>
                            <button type="button" onClick={() => { setTicked(new Set()); setTickedReason(""); }} className="h-8 rounded-full px-3 text-xs font-semibold text-white/70 hover:text-white">{t("returnsPage.bulk.clear")}</button>
                        </>
                    )}
                </div>
            )}

            {isMobile && camera && !look && <ReturnsCamera onScan={scanLabel} onClose={() => setCamera(false)} says={cameraSays} seen={lastLabel} fast={fast} onFast={flipFast} />}

            <Dialog open={showAfterSale} onOpenChange={setShowAfterSale}>
                <DialogContent dir={isMobile ? dir : undefined} className={cn("md:max-w-4xl", isMobile && PHONE_SIZES)}>
                    <DialogHeader>
                        <DialogTitle>{t("intake.tab.afterSale")}</DialogTitle>
                    </DialogHeader>
                    <AfterSaleIntakePanel onOpenOrder={(id) => window.open(`/orders?order=${id}`, "_blank", "noreferrer")} />
                </DialogContent>
            </Dialog>

            <Dialog open={look !== null} onOpenChange={(o) => { if (!o) { setLookKey(null); inputRef.current?.focus(); } }}>
                <DialogContent onOpenAutoFocus={isMobile ? (e) => e.preventDefault() : undefined} dir={isMobile ? dir : undefined} className={cn("md:max-w-4xl", isMobile && PHONE_SIZES, "max-md:[&>.overflow-y-auto]:flex max-md:[&>.overflow-y-auto]:flex-col max-md:[&>.overflow-y-auto]:gap-4")}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-3 max-md:pr-10">
                            {t("returnsPage.lookTitle")}
                            {look?.order && (
                                <a
                                    href={`/orders?order=${look.order.id}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="me-10 max-md:me-2 whitespace-nowrap ms-auto inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-foreground"
                                >
                                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                    {t("returnsPage.openOrder")}
                                </a>
                            )}
                        </DialogTitle>
                    </DialogHeader>
                    {look?.order && look.result === "after_sale" ? (
                        <AfterSaleScanPanel
                            key={look.key}
                            order={look.order}
                            shared={look.shared}
                            refused={parcelPanel(look, look.order)}
                            onAllReceived={() => finishLook(look)}
                            onSkip={() => { session.removeItem(look.key); setLookKey(null); }}
                        />
                    ) : look?.order ? parcelPanel(look, look.order)
                    : look ? (
                        <div className="flex items-center gap-3 text-sm text-rose-600">
                            {t("intake.cockpit.orderNotFound", { id: look.orderId })}
                            <button type="button" onClick={() => { session.removeItem(look.key); setLookKey(null); }} className="ms-auto rounded-lg border border-(--card-border) px-3 py-1 text-xs text-foreground">
                                {t("intake.cockpit.remove")}
                            </button>
                        </div>
                    ) : null}
                </DialogContent>
            </Dialog>
        </div>
    );
}
