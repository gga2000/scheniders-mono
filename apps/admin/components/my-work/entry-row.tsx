"use client";

import Link from "next/link";
import { AlertTriangle, MessageSquare, Phone, PhoneCall, ReceiptText, ScanText } from "lucide-react";
import { ReceiptWaitChip } from "@/components/payments/receipt-wait-chip";
import { ChatWaitChip } from "@/components/support/chat-wait-chip";
import { useConsoleLang, useT, type ConsoleLang } from "@/lib/console-lang";
import { formatDueTime, formatIQD, formatTime, formatWhen } from "@/lib/format";
import type { MyWorkCall, MyWorkChat, MyWorkReceipt, MyWorkShop } from "@/lib/my-work";
import { isRed, type TodoEntry } from "@/lib/my-work-list";
import { ownerDialLink } from "@/lib/owner-whatsapp";
import type { StaffTask } from "@/lib/staff-tasks";
import {
  CALL_OUTCOME_LABELS,
  CALL_OUTCOME_LABELS_AR,
  CALL_OUTCOMES,
  SHOP_PROBLEM_LABELS,
  SHOP_PROBLEM_LABELS_AR,
  SHOP_PROBLEMS,
  SUPPORT_TASK_KINDS,
  renewalReason,
  taskLabel,
} from "@/lib/support";
import { daysAgo, daysAgoAr } from "@/lib/support-shop-check";
import { METHOD_NAME } from "@/lib/topup-queue";
import { lateWords } from "./late-words";
import { OpenShopButton } from "./open-shop-button";
import { ROW_MAIN } from "./row-buttons";
import { TaskRow } from "./task-row";
import { DOT, KindMark, LateLabel, ShopName, SideWords, TodoLine } from "./todo-line";

interface RowProps {
  now: Date;
  /** Late, or a shop that cannot sell: the row's mark is red. */
  red: boolean;
  onOpenShop?: (id: string) => void;
}

/** One line of the to-do list, by what kind of work it is. */
export function EntryRow({
  entry,
  now,
  onOpenShop,
  onTickTask,
  ticking,
}: Omit<RowProps, "red"> & { entry: TodoEntry; onTickTask?: (taskId: string, done: boolean) => void; ticking: boolean }) {
  const red = isRed(entry, now.getTime());
  switch (entry.kind) {
    case "task":
      return <TaskRow task={entry.task} call={entry.call} now={now} onOpenShop={onOpenShop} onTickTask={onTickTask} ticking={ticking} />;
    case "call":
      return <CallRow call={entry.call} task={entry.task} now={now} red={red} onOpenShop={onOpenShop} />;
    case "chat":
      return <ChatRow chat={entry.chat} now={now} red={red} />;
    case "receipt":
      return <ReceiptRow receipt={entry.receipt} now={now} red={red} />;
    case "shop":
      return <ShopRow shop={entry.shop} red={red} onOpenShop={onOpenShop} />;
  }
}

function taskTitle({ kind, topic }: Pick<MyWorkCall, "kind" | "topic">, lang: ConsoleLang): string {
  const known = SUPPORT_TASK_KINDS.find((k) => k === kind);
  return known ? taskLabel({ kind: known, topic }, lang).title : kind.replace(/_/g, " ");
}

/** The last call's outcome in Support's words; one it does not know is shown as stored. */
function outcomeWords(outcome: string, lang: ConsoleLang): string {
  const known = CALL_OUTCOMES.find((o) => o === outcome);
  if (!known) return outcome.replace(/_/g, " ");
  return lang === "ar" ? CALL_OUTCOME_LABELS_AR[known] : CALL_OUTCOME_LABELS[known].toLowerCase();
}

/** "3 h ago" within a day, then "yesterday", "9 days ago": what a caller needs, in fewer letters than a date. */
function agoWords(at: string, now: Date, lang: ConsoleLang): string {
  if (now.getTime() - Date.parse(at) < 86_400_000) return formatWhen(at, now, lang);
  return lang === "ar" ? daysAgoAr(at, now.getTime()) : daysAgo(at, now.getTime());
}

function callLine(call: MyWorkCall, now: Date, lang: ConsoleLang): string {
  const ar = lang === "ar";
  const parts: string[] = [];
  // A call for the trial's end says when that is; the kind's own words would say the same thing twice.
  const trialEnd = call.shop_status === "trial" ? call.trial_ends_at : null;
  if (call.kind !== "trial_end" || trialEnd === null) parts.push(taskTitle(call, lang));
  const why = renewalReason(call.topic, lang);
  if (why) parts.push(why);
  if (trialEnd !== null) {
    const over = Date.parse(trialEnd) <= now.getTime();
    const at = formatDueTime(trialEnd, now, lang);
    parts.push(ar ? `التجربة ${over ? "خلصت" : "تخلص"} ${at}` : `${parts.length === 0 ? "Trial" : "trial"} ${over ? "ended" : "ends"} ${at}`);
  }
  if (call.last_call) {
    // How it went before when it was: a narrow window cuts the end of the line.
    const outcome = outcomeWords(call.last_call.outcome, lang);
    const at = agoWords(call.last_call.created_at, now, lang);
    parts.push(ar ? `آخر اتصال: ${outcome}، ${at}` : `last call: ${outcome}, ${at}`);
  }
  return parts.join(DOT);
}

/** A call starts with "Call" on every row; the shop is one press away, and a new shop's call has its own desk. */
function CallRow({ call, task, now, red, onOpenShop }: RowProps & { call: MyWorkCall; /** A task about the same shop. */ task: StaffTask | null }) {
  const t = useT();
  const lang = useConsoleLang();
  const words = callLine(call, now, lang);
  const dial = ownerDialLink(call.phone);
  return (
    <TodoLine
      mark={<KindMark icon={Phone} tone={red ? "red" : "grey"} />}
      title={<ShopName name={call.business_name} number={call.display_id} />}
      titleText={call.business_name}
      line={words}
      lineText={words}
      hint={
        task
          ? t(
              `One call also covers the task from ${task.from_name}.`,
              `اكو شغلة من ${task.from_name} لهالمتجر هم: اتصال واحد يكفي للشغلتين.`,
            )
          : undefined
      }
      side={call.late ? <LateLabel>{lateWords(call.due_at, now, lang)}</LateLabel> : <SideWords>{formatTime(call.due_at)}</SideWords>}
      action={
        call.kind === "welcome_call" ? (
          <Link href={`/setup?shop=${call.tenant_id}`} className={ROW_MAIN}>
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            {t("Call and set up", "اتصل وجهّزه")}
          </Link>
        ) : (
          <>
            <OpenShopButton shopId={call.tenant_id} onOpenShop={onOpenShop} />
            {dial && (
              <a href={dial} className={ROW_MAIN}>
                <Phone className="h-4 w-4" aria-hidden="true" />
                {t("Call", "اتصل")}
              </a>
            )}
          </>
        )
      }
    />
  );
}

/** Beside a name: nobody has taken this chat or receipt yet. A row without it is the person's own. */
function FreeToTake({ children }: { children: string }) {
  return <span className="name-dir shrink-0 text-[13px] font-normal text-foreground/70">{children}</span>;
}

function ChatRow({ chat, now, red }: { chat: MyWorkChat; now: Date; red: boolean }) {
  const t = useT();
  const preview = chat.preview || t("(no text)", "(بلا نص)");
  return (
    <TodoLine
      mark={<KindMark icon={MessageSquare} tone={red ? "red" : "grey"} />}
      title={
        <>
          <ShopName name={chat.business_name} number={chat.display_id} />
          {chat.free && <FreeToTake>{t("Free to take", "محد أخذها")}</FreeToTake>}
        </>
      }
      titleText={chat.business_name}
      line={`“${preview}”`}
      lineText={preview}
      side={<ChatWaitChip since={chat.waiting_since} now={now.getTime()} lateOnly />}
      action={
        <Link href={`/support?case=${chat.id}`} className={ROW_MAIN}>
          <MessageSquare className="h-4 w-4" aria-hidden="true" />
          {t("Reply", "رد")}
        </Link>
      }
    />
  );
}

/** Where the receipt says the money was sent, by its app's name. */
const APP_NAME: Readonly<Record<string, string | undefined>> = METHOD_NAME;

function ReceiptRow({ receipt, now, red }: { receipt: MyWorkReceipt; now: Date; red: boolean }) {
  const t = useT();
  const amount = formatIQD(receipt.amount_iqd);
  const app = APP_NAME[receipt.method];
  return (
    <TodoLine
      mark={<KindMark icon={receipt.second_look ? ScanText : ReceiptText} tone={red ? "red" : "grey"} />}
      title={
        <>
          <ShopName name={receipt.business_name} number={receipt.display_id} />
          {!receipt.mine && <FreeToTake>{t("Free to take", "محد أخذه")}</FreeToTake>}
        </>
      }
      titleText={receipt.business_name}
      line={
        <span lang="en" className="inline-block tabular-nums">
          <span className="font-semibold text-foreground">{amount}</span>
          {app && `${DOT}${app}`}
        </span>
      }
      lineText={app ? `${amount} · ${app}` : amount}
      side={
        // The money is in: nobody waits, a second person only looks at the photo.
        receipt.second_look ? (
          <SideWords>{t("Added automatically", "انضاف وحده")}</SideWords>
        ) : (
          <ReceiptWaitChip createdAt={receipt.created_at} now={now.getTime()} lateOnly />
        )
      }
      action={
        <Link href="/payments?tab=receipts" className={ROW_MAIN}>
          {/* Not a tick: on Payments a tick says yes to the money, this only opens the receipt. */}
          <ReceiptText className="h-4 w-4" aria-hidden="true" />
          {t("Check", "افحص")}
        </Link>
      }
    />
  );
}

function problemWord(code: string, lang: ConsoleLang): string {
  const known = SHOP_PROBLEMS.find((p) => p === code);
  if (!known) return code.replace(/_/g, " ");
  return (lang === "ar" ? SHOP_PROBLEM_LABELS_AR : SHOP_PROBLEM_LABELS)[known];
}

function ShopRow({ shop, red, onOpenShop }: { shop: MyWorkShop; red: boolean; onOpenShop?: (id: string) => void }) {
  const lang = useConsoleLang();
  const words = shop.problems.map((p) => problemWord(p.code, lang)).join(DOT);
  return (
    <TodoLine
      mark={<KindMark icon={AlertTriangle} tone={red ? "red" : "amber"} />}
      title={<ShopName name={shop.business_name} number={shop.display_id} />}
      titleText={shop.business_name}
      line={words}
      lineText={words}
      action={<OpenShopButton shopId={shop.tenant_id} onOpenShop={onOpenShop} />}
    />
  );
}
