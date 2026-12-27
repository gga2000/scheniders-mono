"use client";

import { Fragment, useMemo, useState, type ReactNode } from "react";
import {
  ArrowUpDown,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Hourglass,
  Lightbulb,
  MapPin,
  MessageCircle,
  PackageCheck,
  PackageOpen,
  PhoneCall,
  Search,
  Timer,
  TriangleAlert,
  Undo2,
  X,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Dialog,
  DialogClose,
  DialogTitle,
  SheetContent,
} from "@scheniders/ui/dialog";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@scheniders/ui/popover";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { PrimeBoardData } from "@/hooks/use-prime-board";
import { usePrimeFailedNotice } from "@/hooks/use-prime-failed-notice";
import { usePrimeProblemMark } from "@/hooks/use-prime-shipments";
import type { PrimeTicketView } from "@/hooks/use-prime-tickets";
import { toast } from "@/hooks/use-toast";
import { primeAnswerFresh, type PrimeAddressAnswer } from "@/lib/prime/address-answer";
import { primeAmountAgrees } from "@/lib/prime/delivered-amount";
import { baghdadDayKey } from "@/lib/order-window";
import { primeChipState } from "@/lib/prime/chip-state";
import {
  primeFailedTwice,
  primeNextStep,
  primePostponedDay,
} from "@/lib/prime/next-step";
import type { PrimeTicketDraft } from "@/lib/prime/ticket-drafts";
import {
  PRIME_WORK_KINDS,
  primeWork,
  type PrimeAreaNorm,
  type PrimeWorkItem,
  type PrimeWorkKind,
} from "@/lib/prime/work";
import { postponedByDay, primeCalls } from "@/lib/prime/calls";
import { primeReasonNote, primeTrack } from "@/lib/prime/track";
import { formatPrimeDay, primeDayLabel, primeWhen } from "@/lib/prime/when";
import { orderListTotal } from "@/lib/order-money";
import { formatTime } from "@/lib/order-format-utils";
import { cn, formatCount } from "@/lib/utils";
import {
  PrimeParcelPanel,
  type PrimePanelFocus,
} from "@/components/orders/card/prime-parcel-panel";
import { PRIME_PROBLEM_CHIP } from "./prime-problem-actions";
import { PrimeFailedNoticeSwitch } from "./prime-failed-notice-switch";
import { PrimeCallList } from "./prime-call-list";
import { PrimeNewAddress } from "./prime-new-address";
import { PrimeParcelMore } from "./prime-parcel-more";
import { PrimeTwiceNote } from "./prime-twice-note";
import { PrimeReasonTag } from "./prime-reason-tag";
import { PrimeRowActions } from "./prime-row-actions";

/** The order id of the parcel a typed number names: Prime's case number, our order number, or the end of the customer's phone; null when none or many match a phone. */
export function findPrimeParcel(
  data: PrimeBoardData,
  typed: string,
): string | null {
  const text = typed.trim();
  const digits = text.replace(/\D/g, "");
  if (!digits) return null;
  for (const [orderId, view] of data.views)
    if (String(view.caseId) === digits) return orderId;
  for (const [orderId, order] of data.orders)
    if (order.order_id === text || order.order_id === digits) return orderId;
  if (digits.length >= 7) {
    const phones = [...data.orders].filter(([, order]) =>
      order.phone.replace(/\D/g, "").endsWith(digits.slice(-10)),
    );
    if (phones.length === 1) return phones[0][0];
  }
  return null;
}

type Filter = PrimeWorkKind | "all";

/** How the work list is ordered: Prime's urgency (the Orders page's order), the biggest amount first, or the longest wait first. */
export const PRIME_WORK_SORTS = ["urgent", "money", "oldest"] as const;
export type PrimeWorkSort = (typeof PRIME_WORK_SORTS)[number];

const DAY_MS = 86_400_000;
const NO_ANSWERS: ReadonlyMap<string, PrimeAddressAnswer> = new Map();
const NO_NORMS: ReadonlyMap<string, PrimeAreaNorm> = new Map();

/** The list in the picked order. Handled parcels always stay at the bottom. */
export function sortPrimeWork(
  problems: readonly PrimeWorkItem[],
  sort: PrimeWorkSort,
  cash: ReadonlyMap<string, number>,
): PrimeWorkItem[] {
  const list = [...problems];
  if (sort === "urgent") return list;
  return list.sort((a, b) => {
    if (a.handled !== b.handled) return Number(a.handled) - Number(b.handled);
    if (sort === "money")
      return (cash.get(b.orderId) ?? 0) - (cash.get(a.orderId) ?? 0);
    return Date.parse(a.since) - Date.parse(b.since);
  });
}

const pill = (on: boolean) =>
  cn(
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-semibold transition-colors max-md:h-10 max-md:text-[14px]",
    on
      ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-white dark:bg-white dark:text-[var(--ink)]"
      : "border-[#E7E5E4] bg-white text-foreground hover:bg-[#F5F3EF] dark:border-white/10 dark:bg-transparent dark:hover:bg-white/10",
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
  norms = NO_NORMS,
  tickets,
  answers = NO_ANSWERS,
  calm,
  viewSwitch,
}: {
  data: PrimeBoardData;
  onAskPrime: (orderId: string, draft?: PrimeTicketDraft) => void;
  /** How long delivery usually takes, by governorate code: what makes a parcel «متأخر». */
  norms?: ReadonlyMap<string, PrimeAreaNorm>;
  /** The store's tickets with Prime; an open one shows on its parcel's row. */
  tickets?: readonly PrimeTicketView[];
  /** Addresses customers sent through their links, by order id. */
  answers?: ReadonlyMap<string, PrimeAddressAnswer>;
  /** What the quiet state says when nothing needs anyone: the oldest parcel still on the road and when Prime was last read. */
  calm?: {
    oldest: { orderNumber: string; days: number } | null;
    checkedMinutesAgo: number | null;
  };
  /** The list / day batches switch, placed at the end of the title row. */
  viewSwitch?: ReactNode;
}) {
  const { t, language } = useLanguage();
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<PrimeWorkSort>("urgent");
  const [sortOpen, setSortOpen] = useState(false);
  const [open, setOpen] = useState<{
    orderId: string;
    focus: PrimePanelFocus;
  } | null>(null);
  // The customer's new address, until the parcel moves or goes out again with it.
  const answerOf = (orderId: string): PrimeAddressAnswer | null => {
    const answer = answers.get(orderId);
    const view = data.views.get(orderId);
    return answer && view && primeAnswerFresh(answer, view) ? answer : null;
  };
  // The Orders page's «معالجة» queue, plus the late and the never collected. A parcel coming back has its own list, «راجع إلك», where it can be resent.
  const problems = useMemo(() => primeWork(data, norms), [data, norms]);
  const today = baghdadDayKey(data.readAt);
  const calls = useMemo(() => primeCalls(problems, data), [problems, data]);
  const [calling, setCalling] = useState(false);
  const counts = new Map<PrimeWorkKind, number>();
  for (const p of problems)
    if (!p.handled) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  const waiting = problems.filter((p) => !p.handled).length;
  const shown = sortPrimeWork(
    problems.filter((p) => filter === "all" || p.kind === filter),
    sort,
    data.cash,
  );
  const toggle = (orderId: string, focus: PrimePanelFocus) =>
    setOpen((now) =>
      now?.orderId === orderId && now.focus === focus
        ? null
        : { orderId, focus },
    );
  const openTicketOf = useMemo(
    () =>
      new Map((tickets ?? []).filter((x) => x.open).map((x) => [x.orderId, x])),
    [tickets],
  );
  // Parcels someone marked handled today (Baghdad day): the team sees work done.
  const handledToday = useMemo(() => {
    let count = 0;
    for (const view of data.views.values())
      if (
        view.problemCheckedAt &&
        baghdadDayKey(Date.parse(view.problemCheckedAt)) === today
      )
        count += 1;
    return count;
  }, [data, today]);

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
      const results = await Promise.allSettled(
        chosen.map((orderId) => mark({ action: "handled", orderId, note })),
      );
      const failed = results.filter(
        (r) => r.status === "rejected" || !r.value,
      ).length;
      if (failed > 0)
        toast.error(t("prime.problems.bulkSaveFailed", { count: failed }));
      setPicked(new Set());
      setBulkNote("");
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-3 rounded-[22px] bg-[var(--card-bg)] px-5 py-4 shadow-[var(--card-shadow)]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="flex items-center gap-2 text-[19px] font-bold tracking-tight text-foreground">
              {t("prime.page.workTitle")}
              <span
                className={cn(
                  "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-2 text-[13px] tabular-nums",
                  waiting > 0
                    ? "bg-[#B42318] text-white"
                    : "bg-black/[0.06] text-foreground dark:bg-white/10",
                )}
              >
                {waiting}
              </span>
            </h2>
            {handledToday > 0 && (
              <b
                data-handled-today
                className="text-xs font-semibold text-[#165C39] dark:text-emerald-300"
              >
                {t("prime.problems.handledToday", { count: handledToday })}
              </b>
            )}
          </div>
          <div className="flex items-center gap-2 max-md:w-full max-md:flex-wrap">
            {calls.length > 0 && (
              <button
                type="button"
                data-prime-calls={calls.length}
                onClick={() => setCalling(true)}
                className={pill(false)}
              >
                <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                {t("prime.calls.button")}
                <span className="tabular-nums opacity-70 dark:opacity-100">{calls.length}</span>
              </button>
            )}
            <WhatsAppChip />
            <Popover open={sortOpen} onOpenChange={setSortOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  data-prime-sort={sort}
                  className={pill(false)}
                >
                  <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(`prime.sort.${sort}`)}
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="end"
                sideOffset={8}
                collisionPadding={16}
                className="z-[9999] w-[220px] rounded-xl border-(--card-border) bg-[var(--card)] p-1.5 shadow-xl dark:bg-gray-900"
              >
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
                      {sort === id && (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  ))}
                </div>
              </PopoverContent>
            </Popover>
            {viewSwitch}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {problems.length > 0 && (
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={t("prime.page.workTitle")}
            >
              {(["all", ...PRIME_WORK_KINDS] as const).map((kind) => {
                const count = kind === "all" ? null : (counts.get(kind) ?? 0);
                if (count === 0 && filter !== kind) return null;
                return (
                  <button
                    key={kind}
                    type="button"
                    data-problem-filter={kind}
                    aria-pressed={filter === kind}
                    onClick={() => setFilter(kind)}
                    className={pill(filter === kind)}
                  >
                    {t(`prime.problems.kind.${kind}`)}
                    {count !== null && (
                      <span className="tabular-nums opacity-70 dark:opacity-100">{count}</span>
                    )}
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
            className="relative flex items-center max-md:w-full"
          >
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 h-3.5 w-3.5 text-muted"
            />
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
              className="h-8 w-[250px] rounded-full border border-[#E7E5E4] bg-white ps-8 pe-3 text-[13px] max-md:h-11 max-md:w-full max-md:px-9 max-md:text-page-side text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] dark:border-white/10 dark:bg-transparent"
            />
          </form>
        </div>
        {notFound && (
          <span
            role="status"
            className="text-xs font-semibold text-[#B42318] dark:text-rose-300"
          >
            {t("prime.problems.searchNone")}
          </span>
        )}
      </div>

      {chosen.length > 0 && (
        <div
          data-bulk-bar
          className="sticky top-[84px] z-20 flex flex-wrap items-center gap-3 rounded-2xl bg-[var(--ink)] px-4 py-3 text-white shadow-[var(--card-shadow-hover)] dark:bg-white dark:text-[var(--ink)]"
        >
          <b className="text-sm">
            {t("prime.problems.selected", { count: chosen.length })}
          </b>
          <input
            dir="auto"
            value={bulkNote}
            maxLength={300}
            onChange={(e) => setBulkNote(e.target.value)}
            placeholder={t("prime.problems.notePlaceholder")}
            aria-label={t("prime.problems.noteLabel")}
            className="h-9 min-w-[220px] flex-1 rounded-lg border border-[var(--card-border)] bg-[var(--background)] px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)]"
          />
          <button
            type="button"
            disabled={bulkBusy}
            onClick={() => void markChosen()}
            className="inline-flex h-9 items-center rounded-full bg-[#EFFF00] max-md:bg-[#ffd29a] px-4 text-[13px] font-bold text-[#1E1E1E] disabled:opacity-60"
          >
            {t("prime.problems.markSelected", { count: chosen.length })}
          </button>
          <button
            type="button"
            onClick={() => setPicked(new Set())}
            className="text-[13px] font-semibold opacity-70 hover:opacity-100"
          >
            {t("prime.problems.clearSelection")}
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <div
          data-prime-calm
          className="flex flex-col items-center gap-1 rounded-[22px] bg-[var(--card-bg)] py-12 text-center shadow-[var(--card-shadow)]"
        >
          <CheckCircle2
            aria-hidden="true"
            className="h-7 w-7 text-[#1F7A4D] dark:text-emerald-300"
          />
          <b className="text-base text-foreground">
            {t("prime.page.calmTitle")}
          </b>
          <p className="text-sm text-muted">
            {calm?.checkedMinutesAgo != null &&
              t("prime.page.calmChecked", { count: calm.checkedMinutesAgo })}
            {calm?.oldest && (
              <>
                {" "}
                ·{" "}
                {t("prime.page.calmOldest", {
                  order: calm.oldest.orderNumber,
                  count: calm.oldest.days,
                })}
              </>
            )}
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-2.5">
          {(filter === "postponed" ? postponedByDay(shown, data) : [{ day: undefined, items: shown }]).map(({ day, items }) => (
            <Fragment key={day ?? "none"}>
              {day !== undefined && (
                <li
                  data-postponed-day={day ?? "none"}
                  className="flex items-center gap-2 px-1 pt-2 text-[13px] font-bold text-foreground"
                >
                  {day === null
                    ? t("prime.day.unknown")
                    : day < today
                      ? t("prime.day.passed", { day: formatPrimeDay(day, language, data.readAt) })
                      : primeDayLabel(day, t, language, data.readAt)}
                  <span className="font-semibold tabular-nums text-muted">
                    {items.length}
                  </span>
                </li>
              )}
              {/* Keyed by the filter and order, so switching them is instant and only a changed parcel moves. */}
              <AnimatePresence key={`${filter}-${sort}`} initial={false}>
              {items.map((problem) => (
                <ProblemRow
                  key={problem.orderId}
                  problem={problem}
                  data={data}
                  norm={norms.get(data.orders.get(problem.orderId)?.governorate_code ?? "")}
                  onToggle={(focus) => toggle(problem.orderId, focus)}
                  picked={picked.has(problem.orderId)}
                  onPick={problem.handled ? null : () => pick(problem.orderId)}
                  ticket={openTicketOf.get(problem.orderId) ?? null}
                  answer={answerOf(problem.orderId)}
                  onAskPrime={(draft) => onAskPrime(problem.orderId, draft)}
                />
              ))}
              </AnimatePresence>
            </Fragment>
          ))}
        </ol>
      )}
      <ParcelDrawer
        data={data}
        open={open}
        tickets={tickets}
        answer={open ? answerOf(open.orderId) : null}
        onAskPrime={onAskPrime}
        onClose={() => setOpen(null)}
      />
      {calling && (
        <PrimeCallList
          calls={calls}
          data={data}
          onClose={() => setCalling(false)}
        />
      )}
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
            "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-[13px] font-semibold transition-colors max-md:h-10 max-md:text-[14px]",
            on
              ? "border-[#CFE6D8] bg-[#E3F2E9] text-[#165C39] dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
              : "border-[#E7E5E4] bg-white text-muted hover:text-foreground dark:border-white/10 dark:bg-transparent",
          )}
        >
          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
          {t(on ? "prime.waChip.on" : "prime.waChip.off")}
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        collisionPadding={16}
        className="z-[9999] w-[380px] rounded-xl border-(--card-border) bg-[var(--card)] p-2 shadow-xl dark:bg-gray-900"
      >
        <PrimeFailedNoticeSwitch />
      </PopoverContent>
    </Popover>
  );
}

/** The parcel's journey, money and resend form in a side drawer, so the list stays where it was. */
function ParcelDrawer({
  data,
  open,
  tickets,
  answer,
  onAskPrime,
  onClose,
}: {
  data: PrimeBoardData;
  open: { orderId: string; focus: PrimePanelFocus } | null;
  tickets?: readonly PrimeTicketView[];
  answer: PrimeAddressAnswer | null;
  onAskPrime: (orderId: string, draft?: PrimeTicketDraft) => void;
  onClose: () => void;
}) {
  const { t } = useLanguage();
  const view = open ? data.views.get(open.orderId) : undefined;
  const order = open ? data.orders.get(open.orderId) : undefined;
  const shown = open && view && order ? { open, view, order } : null;
  return (
    <Dialog
      open={shown !== null}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <AnimatePresence>
        {shown && (
          <SheetContent
            key={shown.open.orderId}
            aria-describedby={undefined}
            data-prime-drawer
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--card-border)] px-5 py-4">
              <DialogTitle className="text-base font-bold text-foreground">
                {t("prime.problems.parcelDrawer", {
                  order: shown.order.order_id,
                })}
              </DialogTitle>
              <DialogClose
                aria-label={t("prime.problems.closeDrawer")}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </DialogClose>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {answer && <PrimeNewAddress answer={answer} className="mx-6 my-5" />}
              <PrimeTwiceNote
                order={shown.order}
                view={shown.view}
                readAt={data.readAt}
              />
              <PrimeParcelPanel
                order={shown.order}
                view={shown.view}
                focus={shown.open.focus}
                returning={primeTrack(shown.view).state === "returning"}
                canResend={
                  primeChipState(shown.view, shown.order.status).canResend
                }
                newAddress={answer?.address}
              />
              <PrimeParcelMore
                order={shown.order}
                view={shown.view}
                paymentId={data.paidBy.get(shown.open.orderId) ?? null}
                tickets={(tickets ?? []).filter(
                  (x) => x.orderId === shown.open.orderId,
                )}
                cash={data.cash.get(shown.open.orderId) ?? 0}
                readAt={data.readAt}
                onAskPrime={(draft) => onAskPrime(shown.open.orderId, draft)}
              />
            </div>
          </SheetContent>
        )}
      </AnimatePresence>
    </Dialog>
  );
}

/** The card's left edge and its status chip: red when the parcel may be lost, amber while it waits, grey for the rest. */
const KIND_LOOK: Record<PrimeWorkKind, { edge: string; icon: LucideIcon }> =
  {
    failed: { edge: "bg-[#E5484D]", icon: TriangleAlert },
    returning: { edge: "bg-[#E5484D]", icon: Undo2 },
    confirm: { edge: "bg-[#F5A524]", icon: CircleHelp },
    postponed: { edge: "bg-[#F5A524]", icon: CalendarClock },
    stuck: { edge: "bg-[#F5A524]", icon: Hourglass },
    late: { edge: "bg-[#F5A524]", icon: Timer },
    not_picked: { edge: "bg-[#F5A524]", icon: PackageOpen },
    settle: { edge: "bg-[#A8A29E]", icon: PackageCheck },
    cancelled_by_prime: { edge: "bg-[#A8A29E]", icon: Ban },
  };

// Full height between the card's columns, like the Orders page card.
const DIVIDER =
  "w-px shrink-0 self-stretch bg-[var(--card-border)] dark:bg-white/5 max-md:hidden";

/**
 * One parcel as a card in the Orders page's style: a coloured status edge,
 * then columns split by full-height lines. Who (name, order and case number,
 * status), what Prime said (reason with its icon, step, when, the warning
 * sent, an open ticket, who handled it), where (city and address), the money
 * and how long it has waited, and the actions.
 */
function ProblemRow({
  problem,
  data,
  onToggle,
  norm,
  onAskPrime,
  picked,
  onPick,
  ticket,
  answer,
}: {
  problem: PrimeWorkItem;
  data: PrimeBoardData;
  onToggle: (focus: PrimePanelFocus) => void;
  /** How long delivery usually takes in the parcel's governorate. */
  norm: PrimeAreaNorm | undefined;
  onAskPrime: (draft?: PrimeTicketDraft) => void;
  picked: boolean;
  /** Null on a handled row: only unhandled ones can be picked. */
  onPick: (() => void) | null;
  ticket: PrimeTicketView | null;
  /** The address the customer just sent, not used yet. */
  answer: PrimeAddressAnswer | null;
}) {
  const still = useReducedMotion();
  const { t, language } = useLanguage();
  const dir = useTextDir();
  const view = data.views.get(problem.orderId);
  const order = data.orders.get(problem.orderId);
  if (!view || !order) return null;
  const chip = primeChipState(view, order.status);
  const until = primeReasonNote(view)?.until ?? null;
  const when = primeWhen(problem.since, t, language);
  const step =
    view.pushError !== null
      ? t("orders.prime.band.editRefused")
      : view.cancelRefusedAt !== null
        ? t("orders.prime.cancelRefused")
        : (view.stepName ?? t("orders.prime.band.sentTitle"));
  // Prime's step name often repeats the kind tag («مؤجل» twice): say it once.
  const what = step === t(`prime.problems.kind.${problem.kind}`) ? null : step;
  const cash = data.cash.get(problem.orderId);
  const days = Math.max(
    0,
    Math.floor((data.readAt - Date.parse(problem.since)) / DAY_MS),
  );
  const next = primeNextStep(problem.kind, view, {
    canResend: chip.canResend,
    hasPhone: order.phone !== "",
    today: baghdadDayKey(data.readAt),
    newAddress: answer !== null,
    amountAgrees: primeAmountAgrees(view.receiptAmountIqd, order),
  });
  const day = primePostponedDay(view);
  const twice = primeFailedTwice(view, problem.kind);
  const look = KIND_LOOK[problem.kind];
  const KindIcon = look.icon;
  const ageTone = problem.handled
    ? "bg-black/[0.05] text-muted dark:bg-white/10"
    : days >= 6
      ? "bg-[#FBEAE8] text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200"
      : days >= 3
        ? "bg-[#FEF3E2] text-[#8A4B00] dark:bg-amber-400/15 dark:text-amber-200"
        : "bg-black/[0.05] text-foreground/70 dark:bg-white/10";

  return (
    // A handled row slides down to the handled ones; one that is done with folds away, and the rest close the gap.
    <motion.li
      layout={still ? false : "position"}
      exit={still ? undefined : { opacity: 0, x: 24 }}
      transition={{ duration: 0.22, ease: "easeOut" }}
      data-prime-problem={problem.orderId}
      data-problem-kind={problem.kind}
      className={cn(
        "group relative flex overflow-hidden rounded-[20px] bg-[var(--card-bg)] @container/prime-card shadow-[var(--card-shadow)] transition-shadow hover:shadow-[var(--card-shadow-hover)]",
        picked && "ring-2 ring-[var(--ink)] dark:ring-white",
        problem.handled && "opacity-75",
      )}
    >
      <span
        aria-hidden="true"
        data-prime-edge
        className={cn(
          "w-2 shrink-0",
          problem.handled ? "bg-[#1F8A50]" : look.edge,
        )}
      />
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-3 py-4 ps-3 pe-4">
        {onPick ? (
          <input
            type="checkbox"
            checked={picked}
            onChange={onPick}
            aria-label={t("prime.problems.select", {
              name: order.customer_name || order.order_id,
            })}
            className="h-4 w-4 shrink-0 cursor-pointer rounded accent-[#1E1E1E]"
          />
        ) : (
          <span aria-hidden="true" className="h-4 w-4 shrink-0" />
        )}

        {/* Who: name, order and case number, status */}
        <div
          data-card-area="customer"
          className="flex w-[210px] shrink-0 flex-col items-start gap-1.5 max-md:w-[calc(100%-2rem)]"
        >
          <button
            type="button"
            onClick={() => onToggle("journey")}
            aria-haspopup="dialog"
            title={order.customer_name || order.order_id}
            className="-ms-1 flex max-w-full items-center gap-1 rounded px-1 text-left transition-colors hover:bg-black/5 dark:hover:bg-white/5"
          >
            <b
              data-prime-name
              dir={dir}
              className="truncate text-[17px] font-bold tracking-tight text-foreground"
            >
              {order.customer_name || order.order_id}
            </b>
            <ChevronRight
              aria-hidden="true"
              className="h-4 w-4 shrink-0 rtl:-scale-x-100 text-[#A8A29E] transition-transform group-hover:translate-x-0.5"
            />
          </button>
          <span className="flex items-center gap-1.5 font-mono text-xs text-muted">
            <bdi>#{order.order_id}</bdi>
            {view.caseId > 0 && (
              <span className="text-[11px] opacity-70 dark:opacity-100">
                · {t("prime.row.case", { id: view.caseId })}
              </span>
            )}
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className={cn(
                "inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11.5px] font-bold",
                PRIME_PROBLEM_CHIP[problem.kind],
              )}
            >
              <KindIcon aria-hidden="true" className="h-3 w-3" />
              {t(`prime.problems.kind.${problem.kind}`)}
            </span>
            {order.city && (
              <span className="truncate text-xs font-semibold text-foreground/70 @min-[1080px]/prime-card:hidden">
                {order.city}
              </span>
            )}
          </span>
        </div>
        <div className={cn(DIVIDER, "@max-[760px]/prime-card:hidden")} />

        {/* What Prime said (its own line under the card's top on a narrow card) */}
        <button
          type="button"
          onClick={() => onToggle("journey")}
          aria-haspopup="dialog"
          className="flex min-w-0 flex-1 flex-col items-start gap-1.5 text-left @max-[760px]/prime-card:order-last @max-[760px]/prime-card:basis-full @max-[760px]/prime-card:border-t @max-[760px]/prime-card:border-black/[0.06] @max-[760px]/prime-card:pt-3 @max-[760px]/prime-card:ps-8 dark:@max-[760px]/prime-card:border-white/10"
        >
          <span className="flex max-w-full flex-wrap items-center gap-1.5">
            <PrimeReasonTag view={view} />
            {twice && (
              <span
                data-prime-twice
                className="inline-flex h-[22px] items-center gap-1 rounded-full bg-[#FBEAE8] px-2 text-[11px] font-semibold text-[#8F1D13] dark:bg-rose-500/15 dark:text-rose-200"
              >
                <Undo2 aria-hidden="true" className="h-3 w-3" />
                {t("prime.twice.tag")}
              </span>
            )}
          </span>
          <span
            dir={dir}
            className="w-full truncate text-left text-[13px] text-[#4A4A4A] dark:text-white/70"
          >
            {what && <b className="font-semibold text-foreground">{what}</b>}
            {until && (
              <>
                {what && " · "}
                {t("orders.prime.postponedUntil", {
                  date: day ? primeDayLabel(day, t, language, data.readAt) : until,
                })}
              </>
            )}
            {when && (
              <>
                {(what || until) && " · "}
                {when}
              </>
            )}
          </span>
          {!problem.handled && (
            <span
              data-prime-next={next.why}
              dir={dir}
              className="flex max-w-full items-start gap-1 text-left text-xs font-semibold leading-snug text-foreground"
            >
              <Lightbulb
                aria-hidden="true"
                className="mt-0.5 h-3 w-3 shrink-0 text-[#B45309] dark:text-amber-300"
              />
              <span className="line-clamp-2">
                {next.why === "late" && norm?.days && order.city
                  ? t(
                      norm.days <= 1
                        ? "prime.next.lateUsualDay"
                        : "prime.next.lateUsual",
                      { area: order.city, count: Math.ceil(norm.days) },
                    )
                  : t(`prime.next.${next.why}`, {
                      prime: formatCount(view.receiptAmountIqd ?? 0),
                      ours: formatCount(orderListTotal(order)),
                      day: day ? formatPrimeDay(day, language, data.readAt) : "",
                    })}
              </span>
            </span>
          )}
          {answer && !problem.handled && (
            <span data-prime-answered dir={dir} className="line-clamp-2 text-left text-xs font-semibold text-[#165C39] dark:text-emerald-300">
              <bdi>{answer.address}</bdi>
            </span>
          )}
          {view.warnedAt && (
            <span
              data-prime-warned
              dir={dir}
              className="inline-flex max-w-full items-center gap-1 truncate text-xs font-semibold text-[#165C39] dark:text-emerald-300"
            >
              <MessageCircle aria-hidden="true" className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {t("prime.warning.sent", {
                  time: formatTime(view.warnedAt, language),
                  name: view.warnedBy ?? t("prime.warning.auto"),
                })}
              </span>
            </span>
          )}
          {ticket && (
            <span
              data-problem-ticket
              dir={dir}
              className="block max-w-full truncate text-xs font-semibold text-[#315EA8] dark:text-sky-300"
            >
              {t("prime.problems.openTicket")}
              {ticket.latestMessage && (
                <span className="font-normal text-[#4A4A4A] dark:text-white/70">
                  {" "}
                  · {ticket.latestMessage}
                </span>
              )}
            </span>
          )}
          {problem.handled && view.problemCheckedAt && (
            <span
              data-problem-handled
              dir={dir}
              className="flex max-w-full min-w-0 items-center gap-1 text-xs font-semibold text-[#165C39] dark:text-emerald-300"
            >
              <Check aria-hidden="true" className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {t("prime.problems.handledBy", {
                  name: view.problemCheckedBy ?? t("prime.problems.someone"),
                  time: formatTime(view.problemCheckedAt, language),
                })}
                {view.problemNote && <> · {view.problemNote}</>}
              </span>
            </span>
          )}
        </button>

        {/* Where: city bold, the address under it, on a card with room (else the city sits under the status) */}
        <div className={cn(DIVIDER, "hidden @min-[1080px]/prime-card:block")} />
        <div
          data-card-area="address"
          dir={dir}
          className="hidden w-[170px] shrink-0 flex-col items-start gap-0.5 text-left @min-[1080px]/prime-card:flex"
        >
          <span className="flex max-w-full items-center gap-1.5 text-[15px] font-bold text-foreground">
            <MapPin
              aria-hidden="true"
              className="h-3.5 w-3.5 shrink-0 text-[#A8A29E]"
            />
            <span className="truncate">{order.city || "—"}</span>
          </span>
          {order.address_details && (
            <span className="line-clamp-2 text-xs leading-snug text-muted">
              {order.address_details}
            </span>
          )}
        </div>
        <div className={DIVIDER} />

        {/* Money and wait */}
        <span
          data-prime-row-money
          className="flex w-[112px] shrink-0 flex-col items-end gap-1.5 text-right max-md:w-auto max-md:items-start max-md:ps-8"
        >
          {cash !== undefined && (
            <b className="whitespace-nowrap text-[19px] font-bold leading-none tracking-tight tabular-nums text-foreground">
              {formatCount(Math.round(cash))}
              <span className="ms-1 text-[11px] font-semibold text-muted">
                {t("common.iqd")}
              </span>
            </b>
          )}
          <span
            className={cn(
              "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full px-2 text-[11.5px] font-semibold",
              ageTone,
            )}
          >
            <Clock3 aria-hidden="true" className="h-3 w-3" />
            {t("prime.row.age", { count: days })}
          </span>
        </span>
        <div className={DIVIDER} />
        <div className="flex w-[176px] shrink-0 justify-end @max-[760px]/prime-card:ms-auto @max-[760px]/prime-card:w-auto">
          <PrimeRowActions
            problem={problem}
            next={next}
            days={days}
            view={view}
            order={order}
            canResend={chip.canResend}
            answer={answer}
            onResend={() => onToggle("resend")}
            onAskPrime={onAskPrime}
          />
        </div>
      </div>
    </motion.li>
  );
}
