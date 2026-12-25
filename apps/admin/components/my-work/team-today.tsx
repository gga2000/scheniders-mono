"use client";

import { AlertTriangle, BellOff, CheckCircle2, FileText, Flag, Inbox, MessageSquare, Phone, Plus, Users, type LucideIcon } from "lucide-react";
import { TONE } from "@/components/shared/kit";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { CALLS_AR, SHOPS_AR, countAr, type ArabicCount } from "@/lib/format";
import type { MyWork, MyWorkTeamMember } from "@/lib/my-work";
import { freeToTake } from "@/lib/my-work-list";
import { cn } from "@/lib/utils";
import { ROW_QUIET } from "./row-buttons";

const TASKS_AR: ArabicCount = { one: "شغلة", two: "شغلتين", few: "شغلات" };
const CHATS_AR: ArabicCount = { one: "محادثة", two: "محادثتين", few: "محادثات" };
const RECEIPTS_AR: ArabicCount = { one: "وصل", two: "وصلين", few: "وصولات" };

/** What waits, each kind as its icon and count; the words are on the pointer. */
interface WaitPart {
  icon: LucideIcon;
  count: number;
  words: string;
}

function waitParts(waits: { tasks?: number; calls?: number; chats: number; shops?: number; receipts: number }, lang: ConsoleLang): WaitPart[] {
  const { tasks = 0, calls = 0, chats, shops = 0, receipts } = waits;
  const words = (n: number, ar: ArabicCount, one: string, many: string) => (lang === "ar" ? countAr(n, ar) : `${n} ${n === 1 ? one : many}`);
  return [
    { icon: Flag, count: tasks, words: words(tasks, TASKS_AR, "task", "tasks") },
    { icon: Phone, count: calls, words: words(calls, CALLS_AR, "call", "calls") },
    { icon: MessageSquare, count: chats, words: words(chats, CHATS_AR, "chat", "chats") },
    { icon: AlertTriangle, count: shops, words: `${words(shops, SHOPS_AR, "shop in trouble", "shops in trouble")}${lang === "ar" ? " بيها مشكلة" : ""}` },
    { icon: FileText, count: receipts, words: words(receipts, RECEIPTS_AR, "receipt", "receipts") },
  ].filter((part) => part.count > 0);
}

/**
 * Who has what today: the open work of each person, what they finished, and
 * the chats and receipts nobody took, which stand on everyone's list. A super
 * admin opens a person's page from here and gives them a task.
 */
export function TeamToday({
  work,
  personId,
  onPickPerson,
  onGiveTask,
}: {
  work: MyWork;
  personId: string;
  onPickPerson?: (id: string) => void;
  onGiveTask?: (id: string) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const free = waitParts(freeToTake(work), lang);
  return (
    <section aria-label={t("Team today", "الفريق اليوم")} className="pastel-card p-5">
      <div className="mb-3 flex items-center gap-2">
        <Users className="h-4 w-4 text-foreground/70" aria-hidden="true" />
        <h2 className="text-[15px] font-semibold text-foreground">{t("Team today", "الفريق اليوم")}</h2>
      </div>
      <ul className="grid grid-cols-1 gap-1">
        {work.team.map((person) => (
          <TeamRow
            key={person.id}
            person={person}
            me={person.id === personId}
            parts={waitParts({ ...person, tasks: work.tasks.team[person.id] }, lang)}
            alertsOn={work.alerts_on.includes(person.id)}
            onPick={onPickPerson && (() => onPickPerson(person.id))}
            onGiveTask={onGiveTask && (() => onGiveTask(person.id))}
          />
        ))}
        {free.length > 0 && (
          <li className="flex items-center gap-3 px-2 py-2">
            <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-dashed border-foreground/30 text-foreground/70">
              <Inbox className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="name-dir text-[13px] font-semibold text-foreground">{t("Free to take", "محد أخذها")}</p>
              <WaitCounts parts={free} />
            </div>
          </li>
        )}
      </ul>
    </section>
  );
}

function TeamRow({
  person,
  me,
  parts,
  alertsOn,
  onPick,
  onGiveTask,
}: {
  person: MyWorkTeamMember;
  me: boolean;
  parts: WaitPart[];
  alertsOn: boolean;
  onPick?: () => void;
  onGiveTask?: () => void;
}) {
  const t = useT();
  const look = cn("flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2", me && "bg-foreground/[0.04]");
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold",
          me ? "bg-[#1E1E1E] text-white dark:bg-white dark:text-[#1E1E1E]" : TONE.grey.soft,
        )}
      >
        {(Array.from(person.name.trim())[0] ?? "?").toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 text-start text-[13px]">
        <span className="flex items-center gap-2">
          <span className="name-dir min-w-0 flex-1 truncate font-semibold text-foreground" title={person.name}>
            {person.name}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 tabular-nums text-foreground/70" title={t("Done today", "خلصت اليوم")}>
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="name-dir">{t(`${person.done} done`, `خلّص ${person.done}`)}</span>
          </span>
        </span>
        {parts.length === 0 ? <span className="name-dir block text-foreground/70">{t("Nothing waiting", "ماكو شي ينتظر")}</span> : <WaitCounts parts={parts} />}
        {!alertsOn && (
          <span className="mt-0.5 flex items-center gap-1 text-[var(--ink-amber)]" title={t("No alerts on any device", "ماكو تنبيهات على أي جهاز")}>
            <BellOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="name-dir">{t("Alerts off", "التنبيهات مطفية")}</span>
          </span>
        )}
      </span>
    </>
  );
  return (
    <li className="flex items-center gap-1.5">
      {onPick ? (
        <button type="button" onClick={onPick} aria-current={me ? "true" : undefined} className={cn(look, "transition-colors hover:bg-foreground/5")}>
          {body}
        </button>
      ) : (
        <div className={look}>{body}</div>
      )}
      {onGiveTask && (
        <button
          type="button"
          onClick={onGiveTask}
          title={t(`Give ${person.name} a task`, `انطي ${person.name} شغلة`)}
          aria-label={t(`Give ${person.name} a task`, `انطي ${person.name} شغلة`)}
          className={cn(ROW_QUIET, "shrink-0 gap-1 px-2 max-sm:px-2.5")}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Task", "شغلة")}
        </button>
      )}
    </li>
  );
}

function WaitCounts({ parts }: { parts: WaitPart[] }) {
  return (
    <span className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] tabular-nums text-foreground/70">
      {parts.map(({ icon: Icon, count, words }) => (
        <span key={words} title={words} className="inline-flex items-center gap-1">
          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{words}</span>
        </span>
      ))}
    </span>
  );
}
