"use client";

import { useMemo, useState } from "react";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Pencil, PhoneCall, PhoneMissed, StickyNote, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { MentionTextarea } from "@/components/shared/mention-textarea";
import { useAdminAuth } from "@/hooks/use-admin-auth";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { hasPermission } from "@/lib/admin-permissions";
import { formatCount, formatDay, formatTime } from "@/lib/format";
import { dayOf } from "@/lib/baghdad-day";
import { entryWords, groupOrderFees, type TimelineEntry, type TimelineKind } from "@/lib/shop-timeline";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { Choice, ErrorLine } from "./action-ui";
import { SAVED_ONCE_UNSURE } from "@/lib/answer-lost";
import { useSaveOnce } from "@/hooks/use-ask-ids";
import { adminFetch } from "@/lib/admin-fetch";
import { okOrLoadFailure } from "@/lib/load-failure";
import { oldestRead, stampRead, type ReadAt } from "@/lib/page-read-at";
import { LoadFailedLine } from "@/components/shared/load-failed-line";
import { StaleLine } from "@/components/shared/stale-line";
import { TakeBackStrip } from "@/components/merchants/shop-window/take-back";
import { useNow } from "@/components/merchants/shop-window/shop-window-facts";

interface TimelinePage extends ReadAt {
  entries: TimelineEntry[];
  nextBefore: string | null;
}

const FILTERS: Array<{ value: TimelineKind | "all"; label: string; ar: string }> = [
  { value: "all", label: "All", ar: "الكل" },
  { value: "money", label: "Money", ar: "الفلوس" },
  { value: "change", label: "Changes", ar: "التغييرات" },
  { value: "note", label: "Notes", ar: "الملاحظات" },
];

const KIND_ICON: Record<TimelineKind, typeof Wallet> = { money: Wallet, change: Pencil, note: StickyNote };

/**
 * Board m5: one dated list for the shop, newest first, with a note box on
 * top. Money shows the amount and the wallet after; every row says who did it.
 */
export function TimelineTab({
  merchantId,
  focusNote = false,
  bare = false,
}: {
  merchantId: string;
  focusNote?: boolean;
  /** Inside a card already: no card of its own. */
  bare?: boolean;
}) {
  const queryClient = useQueryClient();
  const lang = useConsoleLang();
  const t = useT();
  // A note carries its ask's id: Save pressed again after a lost answer saves it once.
  const saveOnce = useSaveOnce();
  const { role } = useAdminAuth();
  const canTakeBack = role ? hasPermission(role, "take_back_money") : false;
  const [filter, setFilter] = useState<TimelineKind | "all">("all");
  const [note, setNote] = useState("");

  const timeline = useInfiniteQuery<TimelinePage>({
    queryKey: ["admin", "merchant", merchantId, "timeline"],
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) => {
      const query = typeof pageParam === "string" ? `?before=${encodeURIComponent(pageParam)}` : "";
      const res = okOrLoadFailure(await adminFetch(`/api/merchants/${merchantId}/timeline${query}`), "the timeline");
      return stampRead((await res.json()) as Omit<TimelinePage, "readAt">);
    },
    getNextPageParam: (last) => last.nextBefore,
  });
  // A failed re-read (after every step on this shop) or "Show older" keeps the
  // entries on screen; only a timeline never read shows the error, and the
  // timeline is as old as its oldest page (round 24 structure new 2).
  const timelineRead = { ...timeline, dataUpdatedAt: oldestRead(timeline.data?.pages, timeline.dataUpdatedAt) };

  const addNote = useMutation({
    mutationFn: (content: string) =>
      saveOnce(`/api/merchants/${merchantId}/notes`, { content }, SAVED_ONCE_UNSURE, t("Could not save the note.", "ما كدرنا نحفظ الملاحظة، جرّب مرة ثانية.")),
    onSuccess: () => {
      setNote("");
      queryClient.invalidateQueries({ queryKey: ["admin", "merchant", merchantId] });
    },
  });
  const canNote = role ? hasPermission(role, "add_note") : false;
  // A note being written survives an ended sign-in's reload: leaving asks first.
  useLeaveGuard(canNote && note.trim() !== "");
  const submit = () => {
    const content = note.trim();
    if (content && !addNote.isPending) addNote.mutate(content);
  };

  const days = useMemo(() => {
    const all = groupOrderFees(timeline.data?.pages.flatMap((page) => page.entries) ?? []);
    const shown = filter === "all" ? all : all.filter((entry) => entry.kind === filter);
    const byDay = new Map<string, TimelineEntry[]>();
    for (const entry of shown) {
      const key = dayOf(entry.at);
      const list = byDay.get(key);
      if (list) list.push(entry);
      else byDay.set(key, [entry]);
    }
    return Array.from(byDay.values());
  }, [timeline.data, filter]);

  return (
    <section className={bare ? undefined : "pastel-card p-5"} aria-label={t("Timeline", "السجل")}>
      {canNote && (
        <div className="mb-5 border-b border-[var(--card-border)] pb-5">
          <label htmlFor="shop-note" className="text-[13px] font-semibold text-foreground">
            {t("Add a note", "ضيف ملاحظة")}
          </label>
          <div className="mt-2">
            <MentionTextarea
              value={note}
              onChange={setNote}
              onSubmit={submit}
              autoFocus={focusNote}
              rows={2}
              placeholder={t(
                "What should colleagues know before they call? Use @ to name someone.",
                "شنو لازم يعرفون زملائك قبل ما يتصلون؟ اكتب @ حتى تذكر أحد.",
              )}
              className="name-dir bg-transparent px-3 py-2.5 text-[15px] placeholder:text-foreground/60 focus:border-foreground/40 focus:ring-0"
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-3">
            <p className="text-[13px] text-foreground/70">
              {t(
                "Staff only. Enter adds it; Shift and Enter start a new line.",
                "للموظفين بس. Enter يضيفها، وShift ويا Enter يبدي سطر جديد.",
              )}
            </p>
            <button
              type="button"
              onClick={submit}
              disabled={!note.trim() || addNote.isPending}
              className="shrink-0 rounded-lg bg-emerald-700 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-emerald-800 disabled:opacity-50"
            >
              {addNote.isPending ? t("Adding...", "دا نضيف…") : t("Add note", "ضيف الملاحظة")}
            </button>
          </div>
          <ErrorLine error={addNote.error} />
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-1.5" role="group" aria-label={t("Show", "اعرض")}>
        {FILTERS.map((option) => (
          <Choice key={option.value} selected={filter === option.value} onClick={() => setFilter(option.value)}>
            {t(option.label, option.ar)}
          </Choice>
        ))}
      </div>

      <StaleLine read={timelineRead} what={t("the timeline", "السجل")} kept="list" className="mb-3" />

      {timeline.isLoading ? (
        <p className="flex items-center gap-2 py-6 text-[13px] text-foreground/70">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          {t("Loading the timeline...", "دا نحمّل السجل…")}
        </p>
      ) : timeline.isError && !timeline.data ? (
        <LoadFailedLine
          className="py-6"
          what={t("the timeline", "السجل")}
          error={timeline.error}
          onRetry={() => void timeline.refetch()}
          retrying={timeline.isFetching}
        />
      ) : days.length === 0 ? (
        <p className="py-6 text-[13px] text-foreground/70">
          {filter === "all"
            ? t(
                "Nothing yet. Money, changes and notes show here as they happen.",
                "ماكو شي بعد. الفلوس والتغييرات والملاحظات تطلع هنا أول ما تصير.",
              )
            : t(
                "Nothing of this kind in the loaded part of the timeline.",
                "ماكو شي من هالنوع بالجزء اللي انحمّل من السجل.",
              )}
        </p>
      ) : (
        <ol className="space-y-5">
          {days.map((entries) => (
            <li key={dayOf(entries[0].at)}>
              <h3 className="mb-1 text-[13px] font-semibold text-foreground/70">{formatDay(entries[0].at, new Date(), lang)}</h3>
              <ul className="divide-y divide-[var(--card-border)]">
                {entries.map((entry) => (
                  <Row key={entry.id} entry={entry} merchantId={merchantId} canTakeBack={canTakeBack} />
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {timeline.isFetchNextPageError && (
        <LoadFailedLine
          className="mt-4"
          what={t("older entries", "السجلات الأقدم")}
          onRetry={() => void timeline.fetchNextPage()}
          retrying={timeline.isFetchingNextPage}
        />
      )}
      {timeline.hasNextPage && !timeline.isFetchNextPageError && (
        <button
          type="button"
          onClick={() => timeline.fetchNextPage()}
          disabled={timeline.isFetchingNextPage}
          className="mt-4 rounded-lg border border-[var(--card-border)] px-3.5 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-foreground/[0.05] disabled:opacity-50"
        >
          {timeline.isFetchingNextPage ? t("Loading...", "دا نحمّل…") : t("Show older", "اعرض الأقدم")}
        </button>
      )}
    </section>
  );
}

function Row({ entry, merchantId, canTakeBack }: { entry: TimelineEntry; merchantId: string; canTakeBack: boolean }) {
  const Icon = entry.call ? (entry.call === "no_answer" ? PhoneMissed : PhoneCall) : KIND_ICON[entry.kind];
  const lang = useConsoleLang();
  const t = useT();
  const { title, detail, who } = entryWords(entry, lang);
  return (
    <li className="grid grid-cols-[3rem_1.25rem_1fr_auto] items-start gap-x-3 py-3">
      <span className="pt-0.5 text-[13px] tabular-nums text-foreground/70">{formatTime(entry.at)}</span>
      <Icon className="mt-1 h-4 w-4 text-foreground/70" aria-hidden />
      <div className="min-w-0">
        <p className="text-[15px] text-foreground">
          <span className="font-semibold">{title}</span>
          <span className="text-[13px] text-foreground/70"> · {who}</span>
        </p>
        {detail && (
          <p
            className={cn(
              "name-dir mt-0.5 break-words text-[13px] text-foreground/70",
              entry.kind === "note" && "whitespace-pre-wrap text-[15px] text-foreground/85",
            )}
          >
            {detail}
          </p>
        )}
      </div>
      {entry.amount === 0 ? (
        <p className="text-right text-[13px] text-foreground/70">{t("No fee", "بلا رسم")}</p>
      ) : entry.amount !== null ? (
        <div className="text-right">
          <p
            className={cn(
              "text-[15px] font-semibold tabular-nums",
              entry.amount > 0 ? "text-[var(--ink-green)]" : "text-foreground",
            )}
          >
            {entry.amount > 0 ? "+" : entry.amount < 0 ? "−" : ""}
            {formatCount(Math.abs(entry.amount))} IQD
          </p>
          {entry.walletAfter !== null && (
            <p className="text-[13px] tabular-nums text-foreground/70">
              {t("wallet", "المحفظة")} {formatCount(entry.walletAfter)}
            </p>
          )}
        </div>
      ) : (
        <span />
      )}
      {entry.takeBack && entry.amount !== null && (
        <div className="col-span-full mt-2">
          <TakeBackLater merchantId={merchantId} entry={entry} takeBack={entry.takeBack} canTakeBack={canTakeBack} />
        </div>
      )}
    </li>
  );
}

/** Money added by hand in the last half hour: the ring and "Take it back" (package 3, idea 7). */
function TakeBackLater({
  merchantId,
  entry,
  takeBack,
  canTakeBack,
}: {
  merchantId: string;
  entry: TimelineEntry;
  takeBack: NonNullable<TimelineEntry["takeBack"]>;
  canTakeBack: boolean;
}) {
  const now = useNow(15_000);
  return (
    <TakeBackStrip
      compact
      shopId={merchantId}
      now={now}
      canTakeBack={canTakeBack}
      line={{ txId: takeBack.txId, amount: entry.amount ?? 0, at: entry.at, by: entry.who }}
    />
  );
}
