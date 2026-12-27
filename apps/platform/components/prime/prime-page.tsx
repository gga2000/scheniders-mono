"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { PrimeConnect } from "./prime-connect";
import { usePrimeConnection } from "@/hooks/use-prime-link";
import { usePrimeBoard, type PrimeBoardData } from "@/hooks/use-prime-board";
import { usePrimeTicketTurns, usePrimeTickets, type PrimeTicketView } from "@/hooks/use-prime-tickets";
import { usePrimeAreaNorms } from "@/hooks/use-prime-returns";
import { usePrimeAddressAnswers } from "@/hooks/use-prime-address";
import { usePrimeRefresh } from "@/hooks/use-prime-refresh";
import { isAdminRole } from "@/lib/permissions";
import { primeLastChecked } from "@/lib/prime/track";
import { primeWaitUnit } from "@/lib/prime/sync-health";
import { usePrimeStatements } from "@/hooks/use-prime-statements";
import { primeOldestAgeDays, readPrimeBoardList, type PrimeBoardList } from "@/lib/prime/board";
import { primeNotBack } from "@/lib/prime/not-back";
import { primeDayClose } from "@/lib/prime/day-close";
import { primeWaitingPickup } from "@/lib/prime/pickup";
import { primeWork } from "@/lib/prime/work";
import type { PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import { cn } from "@/lib/utils";
import { PrimeArrivingCard } from "./prime-arriving-card";
import { PrimeDayBatches } from "./prime-day-batches";
import { PrimeMoneyStrip } from "./prime-money-strip";
import { PrimePipeline } from "./prime-pipeline";
import { PrimeNoRecordCard } from "./prime-no-record-card";
import { PrimeNotBackCard } from "./prime-not-back-card";
import { PrimeNotBackList } from "./prime-not-back-list";
import { PrimeParcelList } from "./prime-parcel-list";
import { PrimeProblemsTab } from "./prime-problems-tab";
import { PrimeReturnsView } from "./prime-returns-view";
import { PrimePickupCard } from "./prime-pickup-card";
import { PrimeDayCloseCard } from "./prime-day-close-card";
import { PrimeReviewDialog } from "./prime-review-dialog";
import { PrimeSavedLogin } from "./prime-saved-login";
import { PrimeStatementCard } from "./prime-statement-card";
import { PrimeStatementsTab } from "./prime-statements-tab";
import { PrimeTicketsCard } from "./prime-tickets-card";
import { PrimeTicketsTab } from "./prime-tickets-tab";

const NO_TICKETS: readonly PrimeTicketView[] = [];
const PRIME_TABS = ["now", "statements", "returns", "tickets"] as const;
export type PrimeTab = (typeof PRIME_TABS)[number];

/** The order number of the longest-waiting parcel on a list (the list is sorted by the board, oldest move first only for needs, so look it up). */
function oldestOrderNumber(data: PrimeBoardData, list: PrimeBoardList): string {
    let best: { at: number; orderNumber: string } | null = null;
    for (const id of data.board.lists[list]) {
        const view = data.views.get(id);
        const order = data.orders.get(id);
        if (!view || !order) continue;
        const at = Date.parse(view.statusChangedAt ?? view.sentAt);
        if (Number.isFinite(at) && (best === null || at < best.at)) best = { at, orderNumber: order.order_id };
    }
    return best?.orderNumber ?? "";
}

/**
 * The one small Prime page: the work to do now (parcels that need someone),
 * where the parcels are along the way, the cash they hold, what Prime paid
 * (administrators), why parcels come back, and the tickets with Prime. Everything else about Prime lives on the orders page
 * and the dispatch desk. Hidden for a tenant without a switched-on link.
 */
export function PrimePage() {
    const { t } = useLanguage();
    const { role } = useAuth();
    const admin = isAdminRole(role);
    const connection = usePrimeConnection();
    const { data, isPending, isError } = usePrimeBoard(connection.connected);
    const tickets = usePrimeTickets(connection.connected);
    const turns = usePrimeTicketTurns(tickets.data?.connected ? tickets.data.tickets : NO_TICKETS);
    // The home page's Prime cards and the Prime notifications link straight to a list or a tab.
    const params = useSearchParams();
    // The old «المشاكل» tab is the work list on the Now tab now; a link to it lands there.
    const linkedList = readPrimeBoardList(params.get("list")) ?? (params.get("tab") === "problems" ? "needs" : null);
    const linkedTicket = Number(params.get("ticket")) || null;
    const linkedTab = PRIME_TABS.find((id) => id === params.get("tab") && (id !== "statements" || admin)) ?? "now";
    const [tab, setTab] = useState<PrimeTab>(linkedTab);
    // A notice clicked while the page is open (a reply from Prime, say) moves it to the linked tab.
    const [seenLink, setSeenLink] = useState(params.toString());
    if (seenLink !== params.toString()) {
        setSeenLink(params.toString());
        setTab(linkedTab);
    }
    const [list, setList] = useState<PrimeBoardList>(linkedList ?? "needs");
    // The returned parcels that never arrived, opened from their card.
    const [notBackOpen, setNotBackOpen] = useState(false);
    const norms = usePrimeAreaNorms(connection.connected && tab === "now");
    const day = useMemo(() => (data ? primeDayClose(data, primeWork(data, norms).filter((p) => !p.handled).length) : null), [data, norms]);
    const waitingPickup = useMemo(() => (data ? primeWaitingPickup(data) : { parcels: 0, cash: 0 }), [data]);
    const notBack = useMemo(() => (data ? primeNotBack(data) : []), [data]);
    // The list of parcels, or the last days as batches with what became of each.
    const [view, setView] = useState<"list" | "batches">("list");
    const [statementId, setStatementId] = useState<number | null>(null);
    // «اسأل برايم» on an orders-page card links here with the order to ask about.
    const linkedAsk = params.get("ask");
    const [ticketFor, setTicketFor] = useState<{ orderId: string; draft?: PrimeTicketDraft; label?: string } | null>(linkedAsk ? { orderId: linkedAsk } : null);
    const answers = usePrimeAddressAnswers(connection.connected);
    const refreshPrime = usePrimeRefresh();
    const [refresh, setRefresh] = useState<"idle" | "busy" | "failed">("idle");
    const statements = usePrimeStatements(admin);
    const payments = statements.data?.connected ? statements.data.statements : [];
    const waiting = payments.filter((x) => x.approval === null);
    const [reviewing, setReviewing] = useState(false);

    // Days the longest-waiting parcel of each stage has gone without a move at Prime.
    const ages = useMemo(() => {
        if (!data) return {};
        const ageOf = (list: PrimeBoardList) =>
            primeOldestAgeDays(
                data.board.lists[list].flatMap((id) => data.views.get(id) ?? []),
                data.readAt,
            );
        return { at_branch: ageOf("at_branch"), on_road: ageOf("on_road"), postponed: ageOf("postponed"), returning: ageOf("returning") };
    }, [data]);

    if (!connection.checked) return <div className="min-h-screen p-8" aria-busy="true" />;
    if (!connection.connected) {
        return (
            <div className="flex min-h-screen items-center justify-center p-8">
                <div className="max-w-md rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] p-8 text-center">
                    <h1 className="text-xl font-bold text-foreground">{t("prime.page.title")}</h1>
                    <p className="mt-2 text-sm text-muted">{t(admin ? "prime.link.intro" : "prime.page.notConnected")}</p>
                    {admin && <PrimeConnect />}
                </div>
            </div>
        );
    }

    const lastRead = data ? primeLastChecked(data.views.values()) : null;
    // Prime has refused or ignored our reads for a while: say so instead of «متصل».
    const late = connection.syncLateMinutes === null ? null : primeWaitUnit(connection.syncLateMinutes);
    const minutesAgo = data && lastRead !== null ? Math.max(0, Math.round((data.readAt - lastRead) / 60_000)) : null;
    const openTickets = tickets.data?.connected ? tickets.data.tickets.filter((x) => x.open).length : 0;
    // Only the tickets where Prime answered and the shop has not: the ones waiting on Prime need nobody here.
    const ticketsOnUs = [...turns.values()].filter((turn) => turn.waitsOn === "shop").length;
    const tabs: { id: PrimeTab; label: string; count?: number }[] = [
        // The work count shows once, on the work list's title, not on the tab as well.
        { id: "now", label: t("prime.page.tabNow") },
        ...(admin ? [{ id: "statements" as const, label: t("prime.page.tabStatements"), count: waiting.length }] : []),
        { id: "returns", label: t("prime.returns.tab"), count: data?.board.lists.returning.length ?? 0 },
        { id: "tickets", label: t("prime.page.tabTickets"), count: ticketsOnUs },
    ];
    const refreshNow = async () => {
        setRefresh("busy");
        try {
            setRefresh((await refreshPrime()) ? "idle" : "failed");
        } catch {
            setRefresh("failed");
        }
    };
    const openStatement = (id: number) => {
        setReviewing(false);
        setStatementId(id);
        setTab("statements");
    };
    const openList = (next: PrimeBoardList) => {
        setNotBackOpen(false);
        setView("list");
        setList(next);
    };
    const askPrime = (orderId: string, draft?: PrimeTicketDraft, label?: string) => {
        setTicketFor({ orderId, draft, label });
        setTab("tickets");
    };

    // The list of parcels, or the last days as batches: a small switch at the end of the work list's filter row.
    const viewSwitch = (
        <div role="group" aria-label={t("prime.batches.view")} className="flex w-fit shrink-0 rounded-full border border-[#E7E5E4] bg-white p-0.5 dark:border-white/10 dark:bg-transparent">
            {(["list", "batches"] as const).map((id) => (
                <button
                    key={id}
                    type="button"
                    data-prime-view={id}
                    aria-pressed={view === id}
                    onClick={() => setView(id)}
                    className={cn(
                        "inline-flex h-7 items-center rounded-full px-3 text-[12.5px] font-semibold transition-colors max-md:h-9 max-md:text-[14px]",
                        view === id ? "bg-[var(--ink)] text-white dark:bg-white dark:text-[var(--ink)]" : "text-muted hover:text-foreground",
                    )}
                >
                    {t(id === "list" ? "prime.batches.viewList" : "prime.batches.viewBatches")}
                </button>
            ))}
        </div>
    );

    return (
        <div className="min-h-screen p-6 max-md:px-4 max-md:pt-1 md:p-8">
            <div className="mx-auto flex max-w-[1400px] flex-col gap-5">
                <header className="sticky top-0 z-30 -mx-6 max-md:-mx-4 max-md:px-4 flex flex-wrap items-center justify-between gap-4 bg-background/95 px-6 py-3 backdrop-blur md:-mx-8 md:px-8">
                    <div className="flex items-center gap-3.5">
                        <span aria-hidden="true" className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-[#315EA8]">
                            <span className="h-3.5 w-[46px] bg-white [mask:url(/assets/prime-mark.svg)_center/contain_no-repeat]" />
                        </span>
                        <div>
                            <h1 className="text-3xl font-bold tracking-tight text-foreground max-md:hidden">{t("prime.page.title")}</h1>
                            <p className="mt-0.5 text-sm text-muted">
                                {connection.branchName ?? t("orders.prime.stop.branch")} ·{" "}
                                {late ? (
                                    // Its own bidi run, so the sentence's closing full stop stays with it, not by the branch name.
                                    <bdi role="status" data-prime-sync-late className="font-semibold text-[#8A4B00] dark:text-amber-200">
                                        {t("prime.page.syncLate", { time: t(late.key, { count: late.count }) })}
                                    </bdi>
                                ) : (
                                    <>
                                        {t("prime.page.connected")}
                                        {minutesAgo !== null && <> · {t("orders.prime.row.checked", { count: minutesAgo })}</>}
                                    </>
                                )}
                                <> · </>
                                <button
                                    type="button"
                                    onClick={refreshNow}
                                    disabled={refresh === "busy"}
                                    data-prime-refresh={refresh}
                                    className="font-semibold text-[#315EA8] dark:text-sky-300 hover:underline disabled:opacity-60"
                                >
                                    {refresh === "busy" ? t("prime.page.refreshing") : t("prime.page.refresh")}
                                </button>
                                {refresh === "failed" && <span role="alert" className="ms-2 text-[#B42318] dark:text-red-400">{t("prime.page.refreshFailed")}</span>}
                            </p>
                        </div>
                    </div>
                    <div role="tablist" className="flex max-w-full rounded-full max-md:overflow-x-auto max-md:[scrollbar-width:none] border border-[var(--card-border)] bg-[var(--card-bg)] p-1">
                        {tabs.map((item) => (
                            <button
                                key={item.id}
                                type="button"
                                role="tab"
                                aria-selected={tab === item.id}
                                onClick={() => setTab(item.id)}
                                className={cn(
                                    "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-[18px] max-md:px-3 text-sm font-semibold transition-colors",
                                    tab === item.id ? "bg-[var(--ink)] text-white dark:bg-white dark:text-[var(--ink)]" : "text-muted hover:text-foreground",
                                )}
                            >
                                {item.label}
                                {!!item.count && (
                                    <span
                                        className={cn(
                                            "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full px-1.5 text-xs font-bold tabular-nums",
                                            tab === item.id ? "bg-white/20 text-white dark:bg-black/10 dark:text-[var(--ink)]" : "bg-black/[0.06] text-foreground dark:bg-white/10",
                                        )}
                                    >
                                        {item.count}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>
                </header>

                {/* A store we opened a Prime account for keeps its Prime app sign-in here; nothing shows for others. */}
                {admin && <PrimeSavedLogin />}

                {tab === "now" &&
                    (isError ? (
                        <p className="rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] p-6 text-sm text-muted">{t("prime.page.loadFailed")}</p>
                    ) : isPending || !data ? (
                        <div className="h-64 animate-pulse rounded-[22px] bg-[var(--card-bg)]" aria-busy="true" />
                    ) : (
                        <>
                            <PrimeMoneyStrip onRoad={data.board.cash.on_road} admin={admin} onReview={() => setReviewing(true)} onOpenStatement={openStatement} />
                            <PrimePipeline board={data.board} branchName={connection.branchName} selected={list} onSelect={openList} ages={ages} />
                            <div className="flex items-start gap-[18px] max-xl:flex-col max-xl:items-stretch">
                                <div className="flex min-w-0 flex-1 flex-col gap-3">
                                    {notBackOpen ? (
                                        <PrimeNotBackList parcels={notBack} data={data} onBack={() => setNotBackOpen(false)} onAskPrime={askPrime} />
                                    ) : view === "list" && list === "needs" ? (
                                        <PrimeProblemsTab
                                            data={data}
                                            norms={norms}
                                            onAskPrime={askPrime}
                                            tickets={tickets.data?.connected ? tickets.data.tickets : undefined}
                                            answers={answers}
                                            calm={{
                                                checkedMinutesAgo: minutesAgo,
                                                oldest: !ages.on_road ? null : { orderNumber: oldestOrderNumber(data, "on_road"), days: ages.on_road },
                                            }}
                                            viewSwitch={viewSwitch}
                                        />
                                    ) : (
                                        <>
                                            <div className="flex justify-end">{viewSwitch}</div>
                                            {view === "batches" ? (
                                                <PrimeDayBatches />
                                            ) : (
                                                <PrimeParcelList data={data} list={list} onShowNeeds={() => setList("needs")} onAskPrime={askPrime} />
                                            )}
                                        </>
                                    )}
                                </div>
                                <div className="flex w-[360px] shrink-0 flex-col gap-[18px] empty:hidden max-xl:w-full">
                                    {admin && (
                                        <PrimeStatementCard
                                            onOpen={openStatement}
                                        />
                                    )}
                                    <PrimeArrivingCard data={data} onOpen={() => openList("arriving_today")} />
                                    <PrimeNotBackCard
                                        parcels={notBack}
                                        goods={notBack.reduce((sum, p) => sum + (data.orders.get(p.orderId)?.price ?? 0), 0)}
                                        onOpen={() => setNotBackOpen(true)}
                                    />
                                    <PrimeNoRecordCard />
                                    {openTickets > 0 && <PrimeTicketsCard tickets={tickets.data?.connected ? tickets.data.tickets : null} onOpen={() => setTab("tickets")} />}
                                    <PrimePickupCard waiting={waitingPickup} admin={admin} />
                                    {day && <PrimeDayCloseCard day={day} readAt={data.readAt} />}
                                </div>
                            </div>
                        </>
                    ))}
                {tab === "statements" && admin && <PrimeStatementsTab selected={statementId} onSelect={setStatementId} onReview={() => setReviewing(true)} onAskPrime={askPrime} />}
                {tab === "returns" && <PrimeReturnsView />}
                {tab === "tickets" && (
                    <PrimeTicketsTab
                        key={linkedTicket ?? "tickets"}
                        tickets={tickets}
                        turns={turns}
                        board={data}
                        linkedTicket={linkedTicket}
                        newFor={ticketFor ? { ...ticketFor, order: data?.orders.get(ticketFor.orderId) ?? null } : null}
                        onNew={(orderId, label) => setTicketFor({ orderId, label })}
                        onNewDone={() => setTicketFor(null)}
                    />
                )}
                {reviewing && <PrimeReviewDialog statements={waiting} current={payments} onClose={() => setReviewing(false)} onOpenDetails={openStatement} />}
            </div>
        </div>
    );
}
