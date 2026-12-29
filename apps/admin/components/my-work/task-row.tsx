"use client";

import { Flag, Phone } from "lucide-react";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatDueTime } from "@/lib/format";
import type { MyWorkCall } from "@/lib/my-work";
import { ownerDialLink } from "@/lib/owner-whatsapp";
import type { StaffTask } from "@/lib/staff-tasks";
import { lateWords } from "./late-words";
import { OpenShopButton } from "./open-shop-button";
import { ROW_MAIN } from "./row-buttons";
import { TickBox } from "./tick-box";
import { DOT, LateLabel, ShopNumber, SideWords, TodoLine } from "./todo-line";

/** An open task from a super admin: a tick box, the gold "From Ali" mark, the words, the shop and the time. */
export function TaskRow({
  task,
  call,
  now,
  onOpenShop,
  onTickTask,
  ticking,
}: {
  task: StaffTask;
  /** The same shop's call, when it is on the list too: then the call starts here as well. */
  call: MyWorkCall | null;
  now: Date;
  onOpenShop?: (id: string) => void;
  onTickTask?: (taskId: string, done: boolean) => void;
  ticking: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const { business_name: shop, note } = task;
  // A new shop's call starts at its set-up desk, from its own row.
  const dial = call && call.kind !== "welcome_call" ? ownerDialLink(call.phone) : null;
  return (
    <TodoLine
      highlight
      mark={<TickBox done={false} busy={ticking} onTick={onTickTask && (() => onTickTask(task.id, true))} />}
      title={
        // The mark over the words, so they and the line under them start on one edge.
        <span className="grid min-w-0 justify-items-start gap-1">
          <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-amber-400 px-2 text-xs font-bold text-amber-950">
            <Flag className="h-3 w-3" aria-hidden="true" />
            <span className="name-dir">{t(`From ${task.from_name}`, `من ${task.from_name}`)}</span>
          </span>
          <span className="name-dir line-clamp-2 min-w-0 whitespace-normal max-sm:line-clamp-3" title={task.title}>
            {task.title}
          </span>
        </span>
      }
      titleText={task.title}
      line={
        shop || note ? (
          // The shop first: it is what the button beside it opens. Each keeps its own direction.
          <>
            {shop && (
              <>
                <bdi className="font-semibold text-foreground/80">{shop}</bdi>
                {task.display_id !== null && (
                  <>
                    {" "}
                    <ShopNumber number={task.display_id} />
                  </>
                )}
              </>
            )}
            {shop && note && DOT}
            {note && <bdi>{note}</bdi>}
          </>
        ) : undefined
      }
      lineText={[shop, note].filter(Boolean).join(DOT)}
      hint={call ? t("Also on the call list: one call covers both.", "هالمتجر هم بقائمة الاتصالات: اتصال واحد يكفي للشغلتين.") : undefined}
      side={
        task.late && task.due_at ? (
          <LateLabel>{lateWords(task.due_at, now, lang)}</LateLabel>
        ) : task.due_at ? (
          <SideWords>{t(`Due ${formatDueTime(task.due_at, now, lang)}`, `لحد ${formatDueTime(task.due_at, now, lang)}`)}</SideWords>
        ) : null
      }
      action={
        task.tenant_id ? (
          <>
            <OpenShopButton shopId={task.tenant_id} onOpenShop={onOpenShop} />
            {dial && (
              <a href={dial} className={ROW_MAIN}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                {t("Call", "اتصل")}
              </a>
            )}
          </>
        ) : undefined
      }
    />
  );
}
