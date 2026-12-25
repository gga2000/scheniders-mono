"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { AlertTriangle, CircleCheck, FileText, Flag, MessageSquare, Phone, type LucideIcon } from "lucide-react";
import { EmptyState, ScrollBox, TONE, type Tone } from "@/components/shared/kit";
import { useT } from "@/lib/console-lang";
import { CALLS_AR, countAr } from "@/lib/format";
import type { MyWork } from "@/lib/my-work";
import { isShopStopped, todoEntries, todoGroups, type TodoEntry, type TodoGroupKey } from "@/lib/my-work-list";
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
 * Colour says how soon, never which kind (kit look rules): red is late or
 * stopped, amber is for today, the rest is grey. Receipts to check were green,
 * the colour of what is done.
 */
function groupTone(key: TodoGroupKey, entries: TodoEntry[]): Tone {
  if (key === "late") return "red";
  if (key === "task" || key === "call") return "amber";
  if (key === "shop") return entries.every((entry) => entry.kind === "shop" && isShopStopped(entry.shop)) ? "red" : "amber";
  return "grey";
}

/**
 * Everything that waits on one person, most urgent first. Beside the team the
 * card grows with its list up to the height its place on the page gives it and
 * scrolls from there; on a phone the page itself scrolls.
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
  const entries = todoEntries(work);
  const { calls, chats, receipts, shops, tasks } = work;
  const hidden =
    calls.count - calls.items.length + (chats.count - chats.items.length) + (receipts.count - receipts.items.length) + (shops.count - shops.items.length);

  return (
    <section aria-label={t("My list today", "شغلي اليوم")} className="pastel-card flex min-h-0 min-w-0 flex-col overflow-hidden p-0">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--card-border)] px-5 py-3.5">
        <h2 className="text-[15px] font-semibold text-foreground">{t("My list today", "شغلي اليوم")}</h2>
        <div className="ms-auto flex flex-wrap gap-1.5">
          <CountChip icon={Flag} count={tasks.open.length} tone="amber" label={t("Tasks", "شغلات")} />
          <CountLink href="/support?view=today" icon={Phone} count={calls.count} tone={calls.late === calls.count ? "red" : "amber"} label={t("Calls", "اتصالات")} />
          <CountLink href="/support" icon={MessageSquare} count={chats.count} tone="grey" label={t("Chats", "محادثات")} />
          <CountLink href="/payments?tab=receipts" icon={FileText} count={receipts.count} tone="grey" label={t("Receipts", "وصولات")} />
          <CountLink
            href="/support?view=needs"
            icon={AlertTriangle}
            count={shops.count}
            tone={shops.items.every(isShopStopped) ? "red" : "amber"}
            label={t("Shops in trouble", "متاجر بيها مشكلة")}
          />
        </div>
      </header>

      <ScrollBox className="min-h-[240px]">
        {calls.unowned > 0 && (
          <p className="name-dir mx-3 mt-3 rounded-xl bg-foreground/[0.04] px-3 py-2 text-[13px] text-foreground/70">
            {t(
              `${calls.unowned === 1 ? "1 more call is for a shop" : `${calls.unowned} more calls are for shops`} nobody looks after. `,
              `اكو ${countAr(calls.unowned, CALLS_AR)} بعد لمتاجر ما عدها مسؤول. `,
            )}
            <Link href="/merchants" className="font-semibold text-foreground underline underline-offset-2">
              {t("Choose someone on Merchants", "اختارلها مسؤول من صفحة المتاجر")}
            </Link>
          </p>
        )}
        {entries.length === 0 ? (
          <EmptyState icon={CircleCheck} title={t("Nothing waiting on you", "ماكو شي ينتظرك")}>
            {t(
              "Tasks given to you, your calls, chats, receipts and shops in trouble line up here, most urgent first.",
              "الشغلات اللي انطوك ياها، اتصالاتك، المحادثات، الوصولات والمتاجر اللي بيها مشكلة تتصف هنا، الأهم أول.",
            )}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 p-3">
            {todoGroups(entries).map((group) => (
              <section key={group.key} aria-label={t(GROUPS[group.key].en, GROUPS[group.key].ar)}>
                <GroupHead tone={groupTone(group.key, group.entries)} count={group.entries.length}>
                  {t(GROUPS[group.key].en, GROUPS[group.key].ar)}
                </GroupHead>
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
            ))}
          </div>
        )}
        {hidden > 0 && (
          <p className="px-5 pb-3 text-[13px] text-foreground/70">
            {t(`${hidden} more on their pages: use the counts above.`, `اكو ${hidden} بعد بصفحاتها: اضغط على الأرقام فوق.`)}
          </p>
        )}
      </ScrollBox>
    </section>
  );
}

/** A kind's heading: a bar coloured by how soon, the words and how many. */
function GroupHead({ tone, count, children }: { tone: Tone; count: number; children: ReactNode }) {
  return (
    <h3 className="mb-2 flex items-center gap-2 px-1 text-[13px] font-semibold text-foreground/70">
      <span aria-hidden="true" className={cn("h-3.5 w-1 rounded-full", tone === "grey" ? "bg-foreground/30" : TONE[tone].solid)} />
      {children}
      <span className="tabular-nums">{count}</span>
      <span aria-hidden="true" className="h-px flex-1 bg-[var(--card-border)]" />
    </h3>
  );
}

interface CountProps {
  icon: LucideIcon;
  count: number;
  /** The colour of all of them: red only when every one is late or stopped. None are quiet whatever the kind. */
  tone: Tone;
  label: string;
}

/** How many of one kind are on the list. */
function CountChip({ icon: Icon, count, tone, label }: CountProps) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold max-sm:h-9 max-sm:px-3",
        count === 0 ? "bg-foreground/5 font-normal text-foreground/70" : tone === "grey" ? "bg-foreground/10 text-foreground" : TONE[tone].soft,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{label}</span>
      <span className="tabular-nums">{count}</span>
    </span>
  );
}

/** The same chip, for a kind that has a page of its own to open. */
function CountLink({ href, ...chip }: CountProps & { href: string }) {
  return (
    <Link href={href} title={chip.label} className="rounded-full transition-opacity hover:opacity-80">
      <CountChip {...chip} />
    </Link>
  );
}
