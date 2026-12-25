"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AlertTriangle, CircleCheck, FileText, Flag, MessageSquare, Phone, type LucideIcon } from "lucide-react";
import { EmptyState, ScrollBox } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { CALLS_AR, countAr } from "@/lib/format";
import type { MyWork } from "@/lib/my-work";
import { isRed, todoEntries, todoGroups, type TodoEntry, type TodoGroupKey } from "@/lib/my-work-list";
import { cn } from "@/lib/utils";
import { EntryRow } from "./entry-row";

const GROUPS: Record<TodoGroupKey, { en: string; ar: string }> = {
  task: { en: "Tasks for you", ar: "شغلات إلك" },
  late: { en: "Late calls", ar: "اتصالات متأخرة" },
  chat: { en: "Chats waiting", ar: "محادثات تنتظر" },
  receipt: { en: "Receipts to check", ar: "وصولات للفحص" },
  call: { en: "Calls today", ar: "اتصالات اليوم" },
  shop: { en: "Shops in trouble", ar: "متاجر بيها مشكلة" },
};

/**
 * Everything that waits on one person, most urgent first. Red means late, or
 * a shop that cannot sell, and nothing else is red (isRed): on a row, and as
 * the dot of the count its row belongs to. Headings and counts stay grey.
 * Beside the team the card grows with its list up to the height its place on
 * the page gives it and scrolls from there; on a phone the page itself scrolls.
 */
export function TodoList({
  work,
  now,
  onOpenShop,
  onTickTask,
  tickingTaskId,
}: {
  work: MyWork;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  tickingTaskId: string | null;
}) {
  const t = useT();
  const { calls, chats, receipts, shops, tasks } = work;
  const entries = todoEntries(work);
  const groups = todoGroups(entries);
  const red = (kind: TodoEntry["kind"]) => entries.some((entry) => entry.kind === kind && isRed(entry, now.getTime()));
  // Calls of shops nobody looks after stand right under the person's own.
  const lastCalls = groups.findLastIndex((group) => group.key === "late" || group.key === "call");
  const unowned = calls.unowned > 0 && (
    <p className="name-dir rounded-xl bg-foreground/[0.04] px-3 py-2 text-[13px] text-foreground/70">
      {t(
        `${calls.unowned === 1 ? "1 more call is for a shop" : `${calls.unowned} more calls are for shops`} nobody looks after. `,
        `اكو ${countAr(calls.unowned, CALLS_AR)} بعد لمتاجر ما عدها مسؤول. `,
      )}
      <Link href="/merchants" className="font-semibold text-foreground underline underline-offset-2">
        {t("Choose someone on Merchants", "اختارلها مسؤول من صفحة المتاجر")}
      </Link>
    </p>
  );
  const hidden =
    calls.count - calls.items.length + (chats.count - chats.items.length) + (receipts.count - receipts.items.length) + (shops.count - shops.items.length);

  return (
    <section aria-label={t("My list today", "شغلي اليوم")} className="pastel-card flex min-h-0 min-w-0 flex-col overflow-hidden p-0">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--card-border)] px-3 py-3.5 sm:px-4">
        <h2 className="text-[15px] font-semibold text-foreground">{t("My list today", "شغلي اليوم")}</h2>
        <div className="flex gap-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-5 sm:ms-auto">
          <CountChip icon={Flag} count={tasks.open.length} red={red("task")} label={t("Tasks", "شغلات")} />
          <CountLink href="/support?view=today" icon={Phone} count={calls.count} red={red("call")} label={t("Calls", "اتصالات")} />
          <CountLink href="/support" icon={MessageSquare} count={chats.count} red={red("chat")} label={t("Chats", "محادثات")} />
          <CountLink href="/payments?tab=receipts" icon={FileText} count={receipts.count} red={red("receipt")} label={t("Receipts", "وصولات")} />
          <CountLink href="/support?view=needs" icon={AlertTriangle} count={shops.count} red={red("shop")} label={t("Shops in trouble", "متاجر بيها مشكلة")} />
        </div>
      </header>

      <ScrollBox className="min-h-[240px]">
        {entries.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("Nothing waiting on you", "ماكو شي ينتظرك")}>
            {t(
              "Tasks given to you, your calls, chats, receipts and shops in trouble line up here, most urgent first.",
              "الشغلات اللي انطوك ياها، اتصالاتك، المحادثات، الوصولات والمتاجر اللي بيها مشكلة تتصف هنا، الأهم أول.",
            )}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-3 sm:p-4">
            {groups.map((group, i) => (
              <Fragment key={group.key}>
                <section aria-label={t(GROUPS[group.key].en, GROUPS[group.key].ar)}>
                  <GroupHead count={group.entries.length}>{t(GROUPS[group.key].en, GROUPS[group.key].ar)}</GroupHead>
                  <ul className="grid grid-cols-1 gap-2">
                    {group.entries.map((entry) => (
                      <EntryRow
                        key={entry.key}
                        entry={entry}
                        now={now}
                        onOpenShop={onOpenShop}
                        onTickTask={onTickTask}
                        ticking={entry.kind === "task" && entry.task.id === tickingTaskId}
                      />
                    ))}
                  </ul>
                </section>
                {i === lastCalls && unowned}
              </Fragment>
            ))}
          </div>
        )}
        {lastCalls === -1 && unowned && <div className="px-3 pb-3 sm:px-4 sm:pb-4">{unowned}</div>}
        {hidden > 0 && (
          <p className="px-3 pb-3 text-[13px] text-foreground/70 sm:px-4 sm:pb-4">
            {t(`${hidden} more on their pages: use the counts above.`, `اكو ${hidden} بعد بصفحاتها: اضغط على الأرقام فوق.`)}
          </p>
        )}
      </ScrollBox>
    </section>
  );
}

/** A kind's heading: the words and how many, on the same edge as the card's title and the rows. */
function GroupHead({ count, children }: { count: number; children: ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-foreground/70">
      {children}
      <span className="tabular-nums">{count}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--card-border)]" />
    </h3>
  );
}

interface CountProps {
  icon: LucideIcon;
  count: number;
  /** A red row stands among them: the icon carries a red dot. */
  red: boolean;
  label: string;
}

/** How many of one kind are on the list. On a phone the icon speaks for the word, as on the team's card, so all five stand on one line. */
function CountChip({ icon: Icon, count, red, label }: CountProps) {
  const t = useT();
  return (
    <span
      title={label}
      className={cn(
        "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-foreground/5 px-2.5 text-xs max-sm:h-9 max-sm:w-full",
        count === 0 ? "text-foreground/70" : "font-semibold text-foreground",
      )}
    >
      <span className="relative">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {red && (
          <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500 dark:bg-red-400">
            <span className="sr-only">{t("some need you first", "بيها مستعجل")}</span>
          </span>
        )}
      </span>
      <span className="max-sm:sr-only">{label}</span>
      <span className="tabular-nums">{count}</span>
    </span>
  );
}

/** The same chip, for a kind that has a page of its own to open. */
function CountLink({ href, ...chip }: CountProps & { href: string }) {
  return (
    <Link href={href} className="rounded-full transition-opacity hover:opacity-80">
      <CountChip {...chip} />
    </Link>
  );
}
