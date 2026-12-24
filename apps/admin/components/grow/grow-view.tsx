"use client";

import { useState, type ReactNode } from "react";
import { Lock, MailOpen, Send } from "lucide-react";
import { EmptyState, PageHead, Panel, ToneChip } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { formatCount, formatWhen } from "@/lib/format";
import { suggestGoal, type Goal, type GroupKey, type GrowBoard, type SentMessage } from "@/lib/grow";
import { DoorsCard } from "./doors-card";
import { GoalBar, NoGoal } from "./goal-bar";
import { MessageComposer, type MessageTools } from "./message-composer";

export interface GrowActions extends MessageTools {
  saveGoal: (goal: Goal) => Promise<string | null>;
}

/**
 * «Grow» (build plan package 6, screen 8): the paying-shops goal on top, the
 * group message composer, where shops come from, and the last messages.
 * Only Ali sees and writes it.
 */
export function GrowView({
  board,
  nowMs,
  actions,
  langSwitch,
  start,
}: {
  board: GrowBoard;
  nowMs: number;
  actions: GrowActions;
  langSwitch?: ReactNode;
  start?: Parameters<typeof MessageComposer>[0]["start"] & { group?: GroupKey };
}) {
  const t = useT();
  const [settingGoal, setSettingGoal] = useState(false);

  return (
    <div className="space-y-5">
      <PageHead title={t("Grow", "النمو")} note={t("The goal, a word to the shops, and where they come from.", "الهدف، كلمة للمتاجر، ومنين يجون.")}>
        <ToneChip tone="violet" icon={Lock}>
          {t("Only Ali", "بس علي")}
        </ToneChip>
        {langSwitch}
      </PageHead>

      {board.goal ? (
        <GoalBar goal={board.goal} payingNow={board.paying_now} paying4wAgo={board.paying_4w_ago} nowMs={nowMs} onSave={actions.saveGoal} />
      ) : settingGoal ? (
        <GoalBar
          goal={suggestGoal(board.paying_now, nowMs)}
          payingNow={board.paying_now}
          paying4wAgo={board.paying_4w_ago}
          nowMs={nowMs}
          onSave={actions.saveGoal}
          startEditing
          onCancelEdit={() => setSettingGoal(false)}
        />
      ) : (
        <NoGoal onSet={() => setSettingGoal(true)} />
      )}

      <MessageComposer shops={board.shops} nowMs={nowMs} nextSendAt={board.next_send_at} tools={actions} start={start} />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <DoorsCard doors={board.doors} />
        <LastMessages messages={board.messages} nowMs={nowMs} />
      </div>
    </div>
  );
}

function LastMessages({ messages, nowMs }: { messages: readonly SentMessage[]; nowMs: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const sent = messages.filter((m) => m.sent_at !== null);

  return (
    <Panel title={t("Last messages", "آخر الرسائل")} aside={<Send className="h-4 w-4 text-foreground/50" aria-hidden />}>
      {sent.length === 0 ? (
        <EmptyState icon={Send} title={t("Nothing sent yet", "بعد ما طلع شي")}>
          {t("Messages you send show here with how many opened them.", "الرسائل اللي تدزها تطلع هنا ويا كم واحد فتحها.")}
        </EmptyState>
      ) : (
        <ul className="divide-y divide-[var(--card-border)]">
          {sent.slice(0, 6).map((m) => {
            const reached = m.reached ?? 0;
            const share = reached ? m.opened / reached : 0;
            return (
              <li key={m.id} className="py-3 first:pt-0 last:pb-0">
                <p className="name-dir line-clamp-2 text-[14px] text-foreground">
                  {m.body}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-foreground/60">
                  <span className="name-dir">{m.group_label}</span>
                  <span>{m.sent_at && formatWhen(m.sent_at, new Date(nowMs), lang)}</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 font-semibold text-foreground/80">
                    <MailOpen className="h-3.5 w-3.5" aria-hidden />
                    <span className="name-dir">
                      {t(`${formatCount(m.opened)} of ${formatCount(reached)} opened`, `${formatCount(m.opened)} من ${formatCount(reached)} فتحوها`)}
                    </span>
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-foreground/[0.06]" aria-hidden>
                  <div className="h-full rounded-full bg-[#1E1E1E] dark:bg-white" style={{ width: `${share * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
