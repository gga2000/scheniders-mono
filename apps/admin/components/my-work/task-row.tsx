"use client";

import { Flag } from "lucide-react";
import { ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDueTime } from "@/lib/format";
import type { StaffTask } from "@/lib/staff-tasks";
import { lateWords } from "./late-words";
import { OpenShopButton } from "./open-shop-button";
import { TickBox } from "./tick-box";
import { DOT, ShopNumber, TodoLine } from "./todo-line";

/** An open task from a super admin: a tick box, the gold "From Ali" mark, the words, the shop and the time. */
export function TaskRow({
  task,
  now,
  onOpenShop,
  onTickTask,
  ticking,
}: {
  task: StaffTask;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  ticking: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const { business_name: shop, note } = task;
  return (
    <TodoLine
      highlight
      mark={<TickBox done={false} busy={ticking} onTick={onTickTask && (() => onTickTask(task.id, true))} />}
      title={
        <span className="flex min-w-0 items-center gap-x-2 gap-y-1 max-sm:flex-wrap">
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[13px] font-bold text-amber-950">
            <Flag className="h-3 w-3" aria-hidden="true" />
            <span className="name-dir">{t(`From ${task.from_name}`, `من ${task.from_name}`)}</span>
          </span>
          <span className="name-dir min-w-0 max-sm:line-clamp-3 max-sm:basis-full max-sm:whitespace-normal sm:truncate" title={task.title}>
            {task.title}
          </span>
        </span>
      }
      titleText={task.title}
      line={
        shop || note ? (
          // The shop first and whole: it is what the button beside it opens. A long note is what gets cut.
          <span className="min-w-0 items-baseline gap-1.5 sm:flex">
            {shop && (
              <span className="inline-flex max-w-full shrink-0 items-baseline gap-1.5">
                <span className="name-dir min-w-0 truncate font-semibold text-foreground/80" title={shop}>
                  {shop}
                </span>
                {task.display_id !== null && <ShopNumber number={task.display_id} />}
              </span>
            )}
            {shop && note && <span aria-hidden="true" className="shrink-0">{DOT}</span>}
            {note && (
              <span className="name-dir min-w-0 sm:truncate" title={note}>
                {note}
              </span>
            )}
          </span>
        ) : undefined
      }
      lineText={[shop, note].filter(Boolean).join(DOT)}
      side={
        task.late && task.due_at ? (
          <ToneChip tone="red">{lateWords(task.due_at, now, lang)}</ToneChip>
        ) : task.due_at ? (
          <ToneChip tone="amber">{t(`Due ${formatDueTime(task.due_at, now, lang)}`, `لحد ${formatDueTime(task.due_at, now, lang)}`)}</ToneChip>
        ) : null
      }
      action={task.tenant_id ? <OpenShopButton shopId={task.tenant_id} onOpenShop={onOpenShop} /> : undefined}
    />
  );
}
