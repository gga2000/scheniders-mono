"use client";

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import { AlertTriangle, CircleCheck, Flag, MessageSquare, Phone, ReceiptText, type LucideIcon } from "lucide-react";
import { EmptyState } from "@/components/shared/kit";
import { ScrollBox } from "@/components/shared/kit/scroll-box";
import { useT } from "@/lib/console-lang";
import { CALLS_AR, countAr } from "@/lib/format";
import type { MyWork } from "@/lib/my-work";
import { todoEntries, todoGroups, type TodoGroupKey } from "@/lib/my-work-list";
import { cn } from "@/lib/utils";
import { EntryRow } from "./entry-row";

const GROUPS: Record<TodoGroupKey, { en: string; ar: string }> = {
  task: { en: "Tasks for you", ar: "شغلات إلك" },
  late: { en: "Late", ar: "متأخرات" },
  chat: { en: "Chats waiting", ar: "محادثات تنتظر" },
  receipt: { en: "Receipts to check", ar: "وصولات للفحص" },
  call: { en: "Calls today", ar: "اتصالات اليوم" },
  shop: { en: "Shops in trouble", ar: "متاجر بيها مشكلة" },
};

/**
 * Everything that waits on one person, most urgent first: what is late stands
 * together under one heading, right after the tasks. Red means late, or a shop
 * that cannot sell, and nothing else is red (isRed); headings and counts stay
 * grey. Beside the team the card grows with its list up to the height its
 * place on the page gives it and scrolls from there; on a phone the page
 * itself scrolls.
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
  const entries = todoEntries(work, now.getTime());
  const groups = todoGroups(entries, now.getTime());
  // Calls of shops nobody looks after stand right under the person's own.
  const lastCalls = groups.findLastIndex((group) => group.entries.some((entry) => entry.kind === "call"));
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
        <div className="flex gap-1.5 max-sm:grid max-sm:w-full max-sm:grid-cols-5 max-sm:gap-1 sm:ms-auto">
          <CountChip icon={Flag} count={tasks.open.length} label={t("Tasks", "شغلات")} />
          <CountLink href="/support?view=today" icon={Phone} count={calls.count} label={t("Calls", "اتصالات")} />
          <CountLink href="/support" icon={MessageSquare} count={chats.count} label={t("Chats", "محادثات")} />
          <CountLink href="/payments?tab=receipts" icon={ReceiptText} count={receipts.count} label={t("Receipts", "وصولات")} />
          <CountLink href="/support?view=needs" icon={AlertTriangle} count={shops.count} label={t("Shops in trouble", "متاجر بيها مشكلة")} short={t("Shops", "متاجر")} />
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
  label: string;
  /** The word a phone's narrow tile has room for. */
  short?: string;
}

/** How many of one kind are on the list: a chip, and on a phone a small tile, the word under its count, so all five stand on one line. */
function CountChip({ icon: Icon, count, label, short = label }: CountProps) {
  return (
    <span
      title={label}
      className={cn(
        "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-foreground/5 px-2.5 text-xs",
        "max-sm:grid max-sm:h-12 max-sm:w-full max-sm:grid-cols-[auto_auto] max-sm:content-center max-sm:gap-x-1.5 max-sm:gap-y-0.5 max-sm:rounded-xl max-sm:px-0",
        count === 0 ? "text-foreground/70" : "font-semibold text-foreground",
      )}
    >
      <Icon className="h-3.5 w-3.5 max-sm:self-center max-sm:justify-self-end" aria-hidden="true" />
      <span className="max-sm:hidden">{label}</span>
      <span className="tabular-nums max-sm:justify-self-start">{count}</span>
      <span className="col-span-2 text-center font-normal text-foreground/70 sm:hidden">{short}</span>
    </span>
  );
}

/** The same chip, for a kind that has a page of its own to open. */
function CountLink({ href, ...chip }: CountProps & { href: string }) {
  return (
    <Link href={href} className="rounded-full transition-opacity hover:opacity-80 max-sm:rounded-xl">
      <CountChip {...chip} />
    </Link>
  );
}
