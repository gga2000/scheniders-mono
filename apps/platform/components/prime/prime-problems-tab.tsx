"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowUpDown, Check, CheckCircle2, ChevronRight, MessageCircle, Search, X } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { Dialog, DialogClose, DialogTitle, SheetContent } from "@scheniders/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { usePrimeFailedNotice } from "@/hooks/use-prime-failed-notice";
import { usePrimeProblemMark } from "@/hooks/use-prime-shipments";
import type { PrimeTicketView } from "@/hooks/use-prime-tickets";
import { toast } from "@/hooks/use-toast";
import { baghdadDayKey } from "@/lib/order-window";
import { primeChipState } from "@/lib/prime/chip-state";
import { PRIME_PROBLEM_KINDS, primeProblemsFrom, type PrimeProblem, type PrimeProblemKind } from "@/lib/prime/problems";
import { primeQueues } from "@/lib/prime/queues";
import { primeReasonNote, primeTrack } from "@/lib/prime/track";
import { primeWhen } from "@/lib/prime/when";
import { formatTime } from "@/lib/order-format-utils";
import { cn, formatCount } from "@/lib/utils";
import { PrimeParcelPanel, type PrimePanelFocus } from "@/components/orders/card/prime-parcel-panel";
import { PRIME_PROBLEM_CHIP } from "./prime-problem-actions";
import { PrimeFailedNoticeSwitch } from "./prime-failed-notice-switch";
import { PrimeReasonTag } from "./prime-reason-tag";
import { PrimeRowActions } from "./prime-row-actions";


/** The order id of the parcel a typed number names: Prime's case number, our order number, or the end of the customer's phone; null when none or many match a phone. */
export function findPrimeParcel(data: PrimeBoardData, typed: string): string | null {
    const text = typed.trim();
    const digits = text.replace(/\D/g, "");
    if (!digits) return null;
    for (const [orderId, view] of data.views) if (String(view.caseId) === digits) return orderId;
    for (const [orderId, order] of data.orders) if (order.order_id === text || order.order_id === digits) return orderId;
    if (digits.length >= 7) {
        const phones = [...data.orders].filter(([, order]) => order.phone.replace(/\D/g, "").endsWith(digits.slice(-10)));
        if (phones.length === 1) return phones[0][0];
    }
    return null;
}

type Filter = PrimeProblemKind | "all";

/** How the work list is ordered: Prime's urgency (the Orders page's order), the biggest amount first, or the longest wait first. */
export const PRIME_WORK_SORTS = ["urgent", "money", "oldest"] as const;
export type PrimeWorkSort = (typeof PRIME_WORK_SORTS)[number];

const DAY_MS = 86_400_000;

/** The list in the picked order. Handled parcels always stay at the bottom. */
export function sortPrimeWork(problems: readonly PrimeProblem[], sort: PrimeWorkSort, cash: ReadonlyMap<string, number>): PrimeProblem[] {
    const list = [...problems];
    if (sort === "urgent") return list;
    return list.sort((a, b) => {
        if (a.handled !== b.handled) return Number(a.handled) - Number(b.handled);
        if (sort === "money") return (cash.get(b.orderId) ?? 0) - (cash.get(a.orderId) ?? 0);
        return Date.parse(a.since) - Date.parse(b.since);
    });
}

const pill = (on: boolean) =>
    cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors",
        on ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-white dark:bg-white dark:text-[var(--ink)]" : "border-[#E7E5E4] bg-white text-foreground hover:bg-[#F5F3EF] dark:border-white/10 dark:bg-transparent dark:hover:bg-white/10",
    );

/**
 * «شغلك هسه»: every Prime parcel that needs someone before it is lost —
 * delivery failed (the customer did not answer, say), Prime waits on a
 * confirmation, Prime cancelled it, it was put off, or it has not moved in
 * 3 days. Each row says what Prime said (in Arabic, with its icon), the
 * amount and how long it has waited, one main button for its problem, and
 * «…» with every other step. The count shows once, on the title.
 */
export function PrimeProblemsTab({
    data,
    onAskPrime,
    tickets,
    calm,
    viewSwitch,
}: {
    data: PrimeBoardData;
    onAskPrime: (orderId: string) => void;
    /** The store's tickets with Prime; an open one shows on its parcel's row. */
    tickets?: readonly PrimeTicketView[];
    /** What the quiet state says when nothing needs anyone: the oldest parcel still on the road and when Prime was last read. */
    calm?: { oldest: { orderNumber: string; days: number } | null; checkedMinutesAgo: number | null };
    /** The list / day batches switch, placed at the end of the filter row. */
    viewSwitch?: ReactNode;
}) {
    const { t } = useLanguage();
    const [filter, setFilter] = useState<Filter>("all");
    const [sort, setSort] = useState<PrimeWorkSort>("urgent");
    const [sortOpen, setSortOpen] = useState(false);
    const [open, setOpen] = useState<{ orderId: string; focus: PrimePanelFocus } | null>(null);
    // The Orders page's «معالجة» queue. A parcel coming back has its own list, «راجع إلك», where it can be resent.
    const problems = useMemo(() => primeQueues(primeProblemsFrom(data.views, data.orders, data.readAt)).fix.problems, [data]);
    const counts = new Map<PrimeProblemKind, number>();
    for (const p of problems) if (!p.handled) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
    const waiting = problems.filter((p) => !p.handled).length;
    const shown = sortPrimeWork(
        problems.filter((p) => filter === "all" || p.kind === filter),
        sort,
        data.cash,
    );
    const toggle = (orderId: string, focus: PrimePanelFocus) => setOpen((now) => (now?.orderId === orderId && now.focus === focus ? null : { orderId, focus }));
    const openTicketOf = useMemo(() => new Map((tickets ?? []).filter((x) => x.open).map((x) => [x.orderId, x])), [tickets]);
    // Parcels someone marked handled today (Baghdad day): the team sees work done.
    const handledToday = useMemo(() => {
        const today = baghdadDayKey(data.readAt);
        let count = 0;
        for (const view of data.views.values()) if (view.problemCheckedAt && baghdadDayKey(Date.parse(view.problemCheckedAt)) === today) count += 1;
        return count;
    }, [data]);

    // Find a parcel by Prime's case number, the customer's phone or our order number, and open its journey.
    const [query, setQuery] = useState("");
    const [notFound, setNotFound] = useState(false);
    const find = () => {
        const orderId = findPrimeParcel(data, query);
        setNotFound(orderId === null && query.trim() !== "");
        if (orderId) {
            setOpen({ orderId, focus: "journey" });
            setQuery("");
        }
    };

    // Several rows picked to be marked handled in one go, with one note.
    const mark = usePrimeProblemMark();
    const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
    const [bulkNote, setBulkNote] = useState("");
    const [bulkBusy, setBulkBusy] = useState(false);
    const pickable = problems.filter((p) => !p.handled).map((p) => p.orderId);
    const chosen = pickable.filter((id) => picked.has(id));
    const pick = (orderId: string) =>
        setPicked((now) => {
            const next = new Set(now);
            if (!next.delete(orderId)) next.add(orderId);
            return next;
        });
    const markChosen = async () => {
        setBulkBusy(true);
        try {
            const note = bulkNote.trim() || undefined;
            const results = await Promise.allSettled(chosen.map((orderId) => mark({ action: "handled", orderId, note })));
            const failed = results.filter((r) => r.status === "rejected" || !r.value).length;
            if (failed > 0) toast.error(t("prime.problems.bulkSaveFailed", { count: failed }));
            setPicked(new Set());
            setBulkNote("");
        } finally {
            setBulkBusy(false);
        }
    };

    return (
        <section className="flex min-w-0 flex-col gap-3.5 rounded-[22px] border border-[var(--card-border)] bg-[var(--card-bg)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h2 className="text-[17px] font-bold text-foreground">
                        {t("prime.page.workTitle")} <span className="text-muted tabular-nums">· {waiting}</span>
                    </h2>
                    {handledToday > 0 && (
                        <b data-handled-today className="text-xs font-semibold text-[#165C39] dark:text-emerald-300">
                            {t("prime.problems.handledToday", { count: handledToday })}
                        </b>
                    )}
                </div>
                <div className="flex items-center gap-2">
                    <WhatsAppChip />
                    <Popover open={sortOpen} onOpenChange={setSortOpen}>
                        <PopoverTrigger asChild>
                            <button type="button" data-prime-sort={sort} className={pill(false)}>
                                <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                                {t(`prime.sort.${sort}`)}
                            </button>
                        </PopoverTrigger>
                        <PopoverContent align="end" sideOffset={8} collisionPadding={16} className="z-[9999] w-[220px] rounded-xl border-(--card-border) bg-[var(--card)] p-1.5 shadow-xl dark:bg-gray-900">
                            <div role="menu" className="flex flex-col">
                                {PRIME_WORK_SORTS.map((id) => (
                                    <button
                                        key={id}
                                        type="button"
                                        role="menuitemradio"
                                        aria-checked={sort === id}
                                        data-prime-sort-option={id}
                                        onClick={() => {
                                            setSort(id);
                                            setSortOpen(false);
                                        }}
                                        className="flex h-9 items-center justify-between gap-2 rounded-lg px-2.5 text-left text-[13px] font-semibold text-foreground hover:bg-black/[0.05] dark:hover:bg-white/10"
                                    >
                                        {t(`prime.sort.${id}`)}
                                        {sort === id && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
                                    </button>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
                {problems.length > 0 && (
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("prime.page.workTitle")}>
                        {(["all", ...PRIME_PROBLEM_KINDS] as const).map((kind) => {
                            const count = kind === "all" ? null : (counts.get(kind) ?? 0);
                            if (count === 0 && filter !== kind) return null;
                            return (
                                <button key={kind} type="button" data-problem-filter={kind} aria-pressed={filter === kind} onClick={() => setFilter(kind)} className={pill(filter === kind)}>
                                    {t(`prime.problems.kind.${kind}`)}
                                    {count !== null && <span className="tabular-nums opacity-70">{count}</span>}
                                </button>
                            );
                        })}
                    </div>
                )}
                <span className="flex-1" />
                <form
                    role="search"
                    onSubmit={(e) => {
                        e.preventDefault();
                        find();
                    }}
                    className="relative flex items-center"
                >
                    <Search aria-hidden="true" className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-muted" />
                    <input
                        dir="auto"
                        inputMode="search"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setNotFound(false);
                        }}
                        placeholder={t("prime.problems.search")}
                        aria-label={t("prime.problems.search")}
                        className="h-8 w-[250px] rounded-full border border-[#E7E5E4] bg-white pl-8 pr-3 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] dark:border-white/10 dark:bg-transparent"
                    />
                </form>
                {viewSwitch}
            </div>
            {notFound && (
                <span role="status" className="text-xs font-semibold text-[#B42318] dark:text-rose-300">
                    {t("prime.problems.searchNone")}
                </span>
            )}

            {chosen.length > 0 && (
                <div data-bulk-bar className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#F5F3EF] px-4 py-3 dark:bg-white/[0.06]">
                    <b className="text-sm text-foreground">{t("prime.problems.selected", { count: chosen.length })}</b>
                    <input
                        dir="auto"
                        value={bulkNote}
                        maxLength={300}
                        onChange={(e) => setBulkNote(e.target.value)}
                        placeholder={t("prime.problems.notePlaceholder")}
                        aria-label={t("prime.problems.noteLabel")}
                        className="h-9 min-w-[220px] flex-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
                    />
                    <button type="button" disabled={bulkBusy} onClick={() => void markChosen()} className="inline-flex h-9 items-center rounded-full bg-[var(--ink)] px-4 text-[13px] font-bold text-white disabled:opacity-60 dark:bg-white dark:text-[var(--ink)]">
                        {t("prime.problems.markSelected", { count: chosen.length })}
                    </button>
                    <button type="button" onClick={() => setPicked(new Set())} className="text-[13px] font-semibold text-muted hover:text-foreground">
                        {t("prime.problems.clearSelection")}
                    </button>
                </div>
            )}

            {shown.length === 0 ? (
                <div data-prime-calm className="flex flex-col items-center gap-1 py-10 text-center">
                    <CheckCircle2 aria-hidden="true" className="h-7 w-7 text-[#1F7A4D] dark:text-emerald-300" />
                    <b className="text-base text-foreground">{t("prime.page.calmTitle")}</b>
                    <p className="text-sm text-muted">
                        {calm?.checkedMinutesAgo != null && t("prime.page.calmChecked", { count: calm.checkedMinutesAgo })}
                        {calm?.oldest && <> · {t("prime.page.calmOldest", { order: calm.oldest.orderNumber, count: calm.oldest.days })}</>}
                    </p>
                </div>
            ) : (
                <ol className="flex flex-col">
                    {shown.map((problem) => (
                        <ProblemRow
                            key={problem.orderId}
                            problem={problem}
                            data={data}
                            onToggle={(focus) => toggle(problem.orderId, focus)}
                            picked={picked.has(problem.orderId)}
                            onPick={problem.handled ? null : () => pick(problem.orderId)}
                            ticket={openTicketOf.get(problem.orderId) ?? null}
                            onAskPrime={() => onAskPrime(problem.orderId)}
                        />
                    ))}
                </ol>
            )}
            <ParcelDrawer data={data} open={open} onClose={() => setOpen(null)} />
        </section>
    );
}

/** The automatic failed-delivery WhatsApp as a small chip that says on or off; the switch and its hours open from it. */
function WhatsAppChip() {
    const { t } = useLanguage();
    const notice = usePrimeFailedNotice();
    const on = notice.loaded && notice.enabled;
    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    data-prime-wa-chip={notice.loaded ? (on ? "on" : "off") : "loading"}
                    className={cn(
                        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-semibold transition-colors",
                        on ? "border-[#CFE6D8] bg-[#E3F2E9] text-[#165C39] dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300" : "border-[#E7E5E4] bg-white text-muted hover:text-foreground dark:border-white/10 dark:bg-transparent",
                    )}
                >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    {t(on ? "prime.waChip.on" : "prime.waChip.off")}
                </button>
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={8} collisionPadding={16} className="z-[9999] w-[380px] rounded-xl border-(--card-border) bg-[var(--card)] p-2 shadow-xl dark:bg-gray-900">
                <PrimeFailedNoticeSwitch />
            </PopoverContent>
        </Popover>
    );
}

/** The parcel's journey, money and resend form in a side drawer, so the list stays where it was. */
function ParcelDrawer({ data, open, onClose }: { data: PrimeBoardData; open: { orderId: string; focus: PrimePanelFocus } | null; onClose: () => void }) {
    const { t } = useLanguage();
    const view = open ? data.views.get(open.orderId) : undefined;
    const order = open ? data.orders.get(open.orderId) : undefined;
    const shown = open && view && order ? { open, view, order } : null;
    return (
        <Dialog open={shown !== null} onOpenChange={(next) => { if (!next) onClose(); }}>
            <AnimatePresence>
                {shown && (
                    <SheetContent key={shown.open.orderId} aria-describedby={undefined} data-prime-drawer>
                        <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-5 py-4">
                            <DialogTitle className="text-base font-bold text-foreground">{t("prime.problems.parcelDrawer", { order: shown.order.order_id })}</DialogTitle>
                            <DialogClose aria-label={t("prime.problems.closeDrawer")} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10">
                                <X className="h-4 w-4" aria-hidden="true" />
                            </DialogClose>
                        </div>
                        <div className="min-h-0 flex-1 overflow-y-auto">
                            <PrimeParcelPanel
                                order={shown.order}
                                view={shown.view}
                                focus={shown.open.focus}
                                returning={primeTrack(shown.view).state === "returning"}
                                canResend={primeChipState(shown.view, shown.order.status).canResend}
                            />
                        </div>
                    </SheetContent>
                )}
            </AnimatePresence>
        </Dialog>
    );
}

function ProblemRow({
    problem,
    data,
    onToggle,
    onAskPrime,
    picked,
    onPick,
    ticket,
}: {
    problem: PrimeProblem;
    data: PrimeBoardData;
    onToggle: (focus: PrimePanelFocus) => void;
    onAskPrime: () => void;
    picked: boolean;
    /** Null on a handled row: only unhandled ones can be picked. */
    onPick: (() => void) | null;
    ticket: PrimeTicketView | null;
}) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const view = data.views.get(problem.orderId);
    const order = data.orders.get(problem.orderId);
    if (!view || !order) return null;
    const chip = primeChipState(view, order.status);
    const until = primeReasonNote(view)?.until ?? null;
    const when = primeWhen(problem.since, t, language);
    const step = view.pushError !== null ? t("orders.prime.band.editRefused") : view.cancelRefusedAt !== null ? t("orders.prime.cancelRefused") : (view.stepName ?? view.status);
    // Prime's step name often repeats the kind tag («مؤجل» twice): say it once.
    const what = step === t(`prime.problems.kind.${problem.kind}`) ? null : step;
    const cash = data.cash.get(problem.orderId);
    const days = Math.max(0, Math.floor((data.readAt - Date.parse(problem.since)) / DAY_MS));

    return (
        <li data-prime-problem={problem.orderId} data-problem-kind={problem.kind} className={cn("border-t border-[#F0EDE7] first:border-t-0 dark:border-white/10", problem.handled && "opacity-70")}>
            <div className="grid min-h-[64px] grid-cols-[auto_minmax(0,1fr)_96px_auto] items-center gap-x-3 py-2.5">
                {onPick ? (
                    <input
                        type="checkbox"
                        checked={picked}
                        onChange={onPick}
                        aria-label={t("prime.problems.select", { name: order.customer_name || order.order_id })}
                        className="h-4 w-4 shrink-0 accent-[#1E1E1E]"
                    />
                ) : (
                    <span aria-hidden="true" className="h-4 w-4 shrink-0" />
                )}
                <button type="button" onClick={() => onToggle("journey")} aria-haspopup="dialog" className="flex min-w-0 items-center gap-2 text-left">
                    <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-[#8A8A8A]" />
                    <span dir={dir} className="min-w-0 flex-1 text-left">
                        <span className="flex min-w-0 items-center gap-2">
                            <span className={cn("inline-flex h-[22px] shrink-0 items-center whitespace-nowrap rounded-full px-2 text-[11px] font-bold", PRIME_PROBLEM_CHIP[problem.kind])}>
                                {t(`prime.problems.kind.${problem.kind}`)}
                            </span>
                            <b data-prime-name className="max-w-[60%] shrink-0 truncate text-sm font-semibold text-foreground">
                                {order.customer_name || order.order_id}
                            </b>
                            <span className="min-w-0 truncate text-xs text-muted">
                                <bdi>#{order.order_id}</bdi>
                                {order.city && <> · {order.city}</>}
                            </span>
                        </span>
                        <span className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-[#4A4A4A] dark:text-white/70">
                            <PrimeReasonTag view={view} />
                            <span className="min-w-0 truncate">
                                {what && <b className="font-semibold">{what}</b>}
                                {until && <> · {t("orders.prime.postponedUntil", { date: until })}</>}
                                {when && <> · {when}</>}
                                {view.warnedAt && (
                                    <span data-prime-warned className="font-semibold text-[#165C39] dark:text-emerald-300">
                                        {" · "}
                                        {t("prime.warning.sent", { time: formatTime(view.warnedAt, language), name: view.warnedBy ?? t("prime.warning.auto") })}
                                    </span>
                                )}
                            </span>
                        </span>
                        {ticket && (
                            <span data-problem-ticket className="mt-0.5 block truncate text-xs font-semibold text-[#315EA8] dark:text-sky-300">
                                {t("prime.problems.openTicket")}
                                {ticket.latestMessage && <span className="font-normal text-[#4A4A4A] dark:text-white/70"> · {ticket.latestMessage}</span>}
                            </span>
                        )}
                        {problem.handled && view.problemCheckedAt && (
                            <span data-problem-handled className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-xs font-semibold text-[#165C39] dark:text-emerald-300">
                                <Check aria-hidden="true" className="h-3 w-3 shrink-0" />
                                <span className="truncate">
                                    {t("prime.problems.handledBy", { name: view.problemCheckedBy ?? t("prime.problems.someone"), time: formatTime(view.problemCheckedAt, language) })}
                                    {view.problemNote && <> · {view.problemNote}</>}
                                </span>
                            </span>
                        )}
                    </span>
                </button>
                <span data-prime-row-money className="flex flex-col items-end text-right leading-tight">
                    {cash !== undefined && (
                        <b className="whitespace-nowrap text-sm tabular-nums text-foreground">
                            {formatCount(Math.round(cash))}
                            <span className="ms-1 text-[11px] font-semibold text-muted">{t("common.iqd")}</span>
                        </b>
                    )}
                    <span className={cn("whitespace-nowrap text-[11px] text-muted", days >= 3 && !problem.handled && "font-semibold text-[#8A4B00] dark:text-amber-300")}>{t("prime.row.age", { count: days })}</span>
                </span>
                <PrimeRowActions
                    problem={problem}
                    view={view}
                    order={order}
                    canResend={chip.canResend}
                    onResend={() => onToggle("resend")}
                    onAskPrime={onAskPrime}
                />
            </div>
        </li>
    );
}
