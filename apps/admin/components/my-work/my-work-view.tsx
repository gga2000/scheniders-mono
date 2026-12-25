"use client";

import type { ReactNode } from "react";
import { useT } from "@/lib/console-lang";
import type { GoalAnswer } from "@/lib/grow";
import type { MyWork } from "@/lib/my-work";
import { DayBand } from "./day-band";
import { DoneToday } from "./done-today";
import { TeamToday } from "./team-today";
import { TodoList } from "./todo-list";

export interface MyWorkViewProps {
  work: MyWork;
  /** The moment the page counts "late" and "ago" from. */
  now: Date;
  /** The page is the reader's own; false when a super admin looks at a colleague's. */
  own: boolean;
  /** The paying-shops goal for the band on top; absent while it loads or when none is set. */
  goal?: GoalAnswer | null;
  /** Opens a shop in the shop window (a plain link when absent). */
  onOpenShop?: (shopId: string) => void;
  /** A super admin may look at anyone's page: picking a name on the team switches to them. */
  onPickPerson?: (personId: string) => void;
  /** The person whose page is open: marked on the team. */
  personId: string;
  /** A super admin gives tasks: the team shows a "+ Task" button per person. */
  onGiveTask?: (personId: string) => void;
  /** Ticks a task off (done true) or back on. Absent on the preview page. */
  onTickTask?: (taskId: string, done: boolean) => void;
  /** The task whose tick is being saved. */
  tickingTaskId?: string | null;
  /** The tasks that repeat, for a super admin: under the team. */
  repeats?: ReactNode;
}

/**
 * My work (admin app package 4, idea 10): what is the person's today, drawn
 * from props so the preview page can show it with sample data.
 *
 * Round 2 (Ali, 16 Dec 2026, option A): one to-do list instead of four tall
 * cards. On top a dark band with the day (done against open) and the
 * paying-shops goal; under it one list sorted by what matters, tasks from Ali
 * first in gold, then late calls, chats, receipts, calls on time and shops in
 * trouble; beside it the team, the tasks that repeat and what is done.
 */
export function MyWorkView({ work, now, own, goal, onOpenShop, onPickPerson, personId, onGiveTask, onTickTask, tickingTaskId = null, repeats }: MyWorkViewProps) {
  const t = useT();
  return (
    <div className="grid grid-cols-1 gap-4">
      <DayBand work={work} now={now} goal={goal ?? null} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {/* As tall as the screen, or as the cards beside it when those are taller: the list ends where they end, never above an empty stretch. */}
        <div className="min-w-0 xl:relative xl:min-h-[calc(100dvh-244px)]">
          <div className="flex flex-col xl:absolute xl:inset-0">
            <TodoList work={work} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} tickingTaskId={tickingTaskId} />
          </div>
        </div>
        <aside className="grid min-w-0 grid-cols-1 content-start gap-4" aria-label={t("Your day", "يومك")}>
          <TeamToday work={work} personId={personId} onPickPerson={onPickPerson} onGiveTask={onGiveTask} />
          {repeats}
          <DoneToday work={work} now={now} own={own} onTickTask={onTickTask} tickingTaskId={tickingTaskId} />
        </aside>
      </div>
    </div>
  );
}
