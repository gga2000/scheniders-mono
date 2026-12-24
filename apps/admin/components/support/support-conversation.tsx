"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Package,
  Pencil,
  RotateCcw,
  Send,
  StickyNote,
  UserCheck,
  UserRoundCog,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { useSupportCaseAction, useSupportMarkSeen, useSupportTeam } from "@/hooks/use-support-cases";
import { useSavedReplies } from "@/hooks/use-saved-replies";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import { SavedRepliesDialog } from "@/components/support/saved-replies-dialog";
import {
  NOTE_MAX_LENGTH,
  SUPPORT_NO_REASON_LABELS,
  SUPPORT_NO_REASON_LABELS_AR,
  SUPPORT_REASONS,
  SUPPORT_REASON_LABELS,
  SUPPORT_REASON_LABELS_AR,
  SUPPORT_STATUS_LABELS,
  SUPPORT_STATUS_LABELS_AR,
  fillSavedReply,
  latestOrderNumber,
  supportTimeline,
  type SupportCaseNote,
  type SupportCaseRow,
  type SupportMessageRow,
  type SupportReason,
} from "@/lib/support";
import { countAr, formatDayTime, type ArabicCount } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";

const TIMES_AR: ArabicCount = { one: "مرة", two: "مرتين", few: "مرات" };

/** What the merchant was looking at, shown under their message. */
function ContextChips({ message }: { message: SupportMessageRow }) {
  const t = useT();
  const { kind, path, orderNumber, errorCode, errorMessage, sentryEventId } = message.context;
  if (!kind && !path && !orderNumber && !errorCode && !errorMessage) return null;
  const chip = "inline-flex max-w-full items-center gap-1 rounded-full bg-foreground/5 px-2 py-0.5 text-xs font-medium text-foreground/70";
  return (
    <div className="mt-1.5 flex flex-wrap gap-1.5">
      {kind === "change_request" && (
        <span className={cn(chip, "bg-amber-500/15 text-[var(--ink-amber)]")} title={t("Sent from Need a change? (promised within 24 hours)", "انرسل من تحتاج تغيير؟ (وعدنا خلال 24 ساعة)")}>
          <Lightbulb className="h-3 w-3 shrink-0" />
          {t("Change request", "طلب تغيير")}
        </span>
      )}
      {path && (
        <span className={chip} title={t("Page the merchant was on", "الصفحة اللي كان بيها التاجر")}>
          <FileText className="h-3 w-3 shrink-0" />
          <span className="truncate">{path}</span>
        </span>
      )}
      {orderNumber && (
        <span className={chip} title={t("Order open on their screen", "الطلب المفتوح على شاشته")}>
          <Package className="h-3 w-3 shrink-0" />
          <span className="truncate">#{orderNumber}</span>
        </span>
      )}
      {(errorCode || errorMessage) && (
        <span
          className={cn(chip, "bg-red-500/15 text-[var(--ink-red)]")}
          title={sentryEventId ? `Sentry event ${sentryEventId}` : t("Error they saw", "الخطأ اللي شافه")}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          <span className="name-dir truncate">
            {errorMessage ?? errorCode}
          </span>
        </span>
      )}
    </div>
  );
}

/**
 * The page refetches every 5 seconds and each answer signs a fresh link to the
 * same file. Keep the first one, so the browser does not download a picture
 * again on every refetch and a voice note that is playing does not restart;
 * take the newest only when the kept one stops working (it lasts 15 minutes).
 */
function useKeptLink(url: string): [string, () => void] {
  const [src, setSrc] = useState(url);
  return [src, () => setSrc(url)];
}

function ScreenPicture({ url }: { url: string }) {
  const t = useT();
  const [src, takeNewest] = useKeptLink(url);
  return (
    <a href={url} target="_blank" rel="noreferrer" className="mb-2 block" title={t("Open the picture full size", "افتح الصورة بالحجم الكامل")}>
      {/* eslint-disable-next-line @next/next/no-img-element -- signed storage URL, not a static asset */}
      <img
        src={src}
        onError={takeNewest}
        alt={t("Picture of the merchant's screen", "صورة شاشة التاجر")}
        className="max-h-64 min-h-40 w-full rounded-lg border border-[var(--card-border)] object-cover object-top"
      />
    </a>
  );
}

function VoiceNote({ url }: { url: string }) {
  const t = useT();
  const [src, takeNewest] = useKeptLink(url);
  return (
    <audio
      controls
      preload="none"
      src={src}
      onError={takeNewest}
      aria-label={t("Voice note from the merchant", "فويس من التاجر")}
      className="mb-2 h-9 w-64 max-w-full"
    />
  );
}

/** A pasted Arabic link arrives as eight lines of %D8%B9: said in its letters. A broken one stays as sent. */
function readableLinks(body: string): string {
  return body.replace(/https?:\/\/\S+/g, (url) => {
    try {
      return decodeURI(url);
    } catch {
      return url;
    }
  });
}

function MessageLine({ message }: { message: SupportMessageRow }) {
  const t = useT();
  const lang = useConsoleLang();
  const at = formatDayTime(message.created_at, new Date(), lang);
  if (message.sender_kind === "system") {
    const solved = message.body === "solved";
    return (
      <div className="flex items-center justify-center gap-1.5 py-1 text-xs font-medium text-foreground/70">
        {solved ? <CheckCircle2 className="h-3.5 w-3.5" /> : <RotateCcw className="h-3.5 w-3.5" />}
        <span className="name-dir">{solved
          ? t(
              `Marked solved${message.sender_name ? ` by ${message.sender_name}` : ""}`,
              `انعلّمت انحلت${message.sender_name ? ` من ${message.sender_name}` : ""}`,
            )
          : t("Merchant said it is not solved. Reopened.", "التاجر كال ما انحلت. انفتحت مرة ثانية.")}</span>
        <span className="name-dir font-normal">{at}</span>
      </div>
    );
  }

  const fromStaff = message.sender_kind === "staff";
  return (
    <div className={cn("flex flex-col", fromStaff ? "items-end" : "items-start")}>
      <div
        className={cn(
          "max-w-[78%] rounded-2xl px-3.5 py-2.5",
          fromStaff ? "bg-foreground text-background" : "border border-[var(--card-border)] bg-[var(--card-bg)] text-foreground",
        )}
      >
        {message.screenshot_url && <ScreenPicture url={message.screenshot_url} />}
        {message.context.screenshot && !message.screenshot_url && (
          <p className="mb-1 text-xs text-foreground/70">{t("The picture of the screen is no longer stored.", "صورة الشاشة ما بقت محفوظة.")}</p>
        )}
        {message.voice_url && <VoiceNote url={message.voice_url} />}
        {message.context.voice && !message.voice_url && (
          <p className="mb-1 text-xs text-foreground/70">{t("The voice note is no longer stored.", "الفويس ما بقى محفوظ.")}</p>
        )}
        <p className="name-dir whitespace-pre-wrap break-words text-sm leading-relaxed">
          {readableLinks(message.body)}
        </p>
      </div>
      {!fromStaff && <ContextChips message={message} />}
      <span className="mt-1 flex flex-wrap items-baseline gap-x-2 text-xs text-foreground/70">
        {message.sender_name && <span className="name-dir font-medium">{message.sender_name}</span>}
        <span className="name-dir">{at}</span>
      </span>
    </div>
  );
}

/** A line only staff see: a note, or a hand-over to a teammate. */
function NoteLine({ note }: { note: SupportCaseNote }) {
  const t = useT();
  const lang = useConsoleLang();
  const at = formatDayTime(note.created_at, new Date(), lang);
  if (note.kind === "handover") {
    return (
      <div className="flex flex-col items-center gap-1 py-1">
        <div className="flex flex-wrap items-center justify-center gap-x-1.5 text-xs font-medium text-foreground/70">
          <UserRoundCog className="h-3.5 w-3.5" />
          <span className="name-dir">
            <bdi>{note.admin_name}</bdi> {t("handed this to", "حوّلها لـ")} <bdi>{note.to_name}</bdi>
          </span>
          <span className="name-dir font-normal">{at}</span>
        </div>
        {note.body && (
          <p
            className="name-dir max-w-[78%] whitespace-pre-wrap break-words rounded-xl border border-dashed border-amber-400/70 bg-amber-500/5 px-3 py-2 text-sm text-foreground dark:border-amber-500/40 dark:bg-amber-500/10"
          >
            {note.body}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-dashed border-amber-400/70 bg-amber-500/5 px-3.5 py-2.5 dark:border-amber-500/40 dark:bg-amber-500/10">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-amber)]">
        <StickyNote className="h-3.5 w-3.5" />
        <span className="name-dir">{t("Staff note · the merchant does not see this", "ملاحظة موظفين · التاجر ما يشوفها")}</span>
      </p>
      <p className="name-dir whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">
        {note.body}
      </p>
      <p className="mt-1 flex items-baseline gap-2 text-xs text-foreground/70">
        <span className="name-dir font-medium">{note.admin_name}</span>
        <span className="name-dir">{at}</span>
      </p>
    </div>
  );
}

/** Pick a teammate, add an optional note, hand the conversation over. */
function HandOverPanel({
  supportCase,
  onDone,
}: {
  supportCase: SupportCaseRow;
  onDone: () => void;
}) {
  const t = useT();
  const team = useSupportTeam();
  const action = useSupportCaseAction(supportCase.id);
  const [toAdminId, setToAdminId] = useState("");
  const [note, setNote] = useState("");
  const choices = (team.data ?? []).filter((mate) => mate.id !== supportCase.owner_admin_id);

  const handOver = () => {
    if (!toAdminId || action.isPending) return;
    const text = note.trim();
    action.mutate(
      { action: "hand_over", toAdminId, ...(text ? { note: text } : {}) },
      {
        onSuccess: () => {
          const mate = choices.find((m) => m.id === toAdminId);
          toast.success(t(`Handed to ${mate?.name ?? "your teammate"}`, `انحوّلت لـ ${mate?.name ?? "زميلك"}`));
          onDone();
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  return (
    <div className="space-y-2 border-b border-[var(--card-border)] bg-foreground/[0.03] px-4 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="support-hand-to" className="text-xs font-semibold text-foreground">
          {t("Hand to", "حوّلها لـ")}
        </label>
        <select
          id="support-hand-to"
          value={toAdminId}
          onChange={(event) => setToAdminId(event.target.value)}
          disabled={team.isLoading}
          className="rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1.5 text-sm text-foreground"
        >
          <option value="">{team.isLoading ? t("Loading the team", "دا نحمّل الفريق") : t("Pick a teammate", "اختار زميل")}</option>
          {choices.map((mate) => (
            <option key={mate.id} value={mate.id}>
              {mate.isMe ? `${mate.name} ${t("(me)", "(آني)")}` : mate.name}
            </option>
          ))}
        </select>
        {team.isError && <span className="text-xs text-[var(--ink-red)]">{team.error.message}</span>}
      </div>
      <textarea
        rows={2}
        value={note}
        maxLength={NOTE_MAX_LENGTH}
        onChange={(event) => setNote(event.target.value)}
        placeholder={t("What should they know? (only staff see this, optional)", "شنو لازم يعرف؟ (بس الموظفين يشوفوه، اختياري)")}
        aria-label={t("Note for your teammate", "ملاحظة لزميلك")}
        className="name-dir w-full resize-none rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-foreground/20"
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handOver}
          disabled={!toAdminId || action.isPending}
          className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-3.5 py-1.5 text-xs font-semibold text-[var(--primary-fg)] transition-colors disabled:cursor-not-allowed disabled:bg-[#e4e1db] disabled:text-[#5f5b55] dark:disabled:bg-[#3a3a3a] dark:disabled:text-[#b5b5b5]"
        >
          {action.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserRoundCog className="h-3.5 w-3.5" />}
          {t("Hand over", "حوّلها")}
        </button>
        <button
          type="button"
          onClick={onDone}
          className="rounded-full px-3 py-1.5 text-xs font-medium text-foreground-muted hover:text-foreground"
        >
          {t("Cancel", "إلغاء")}
        </button>
        <span className="name-dir text-xs text-foreground/70">
          {t("They become the owner. The merchant is not told.", "هو يصير المسؤول. التاجر ما ينكاله.")}
        </span>
      </div>
    </div>
  );
}

interface SupportConversationProps {
  supportCase: SupportCaseRow;
  messages: SupportMessageRow[];
  notes: SupportCaseNote[];
}

export function SupportConversation({ supportCase, messages, notes }: SupportConversationProps) {
  const t = useT();
  const ar = useConsoleLang() === "ar";
  const [draft, setDraft] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  // An unsent reply or note survives a sign-in that ends mid-sentence: leaving asks first.
  useLeaveGuard(draft.trim() !== "" || noteDraft.trim() !== "");
  const [mode, setMode] = useState<"reply" | "note">("reply");
  const [solving, setSolving] = useState(false);
  const [handingOver, setHandingOver] = useState(false);
  const [reason, setReason] = useState<SupportReason | "">("");
  const [editingReplies, setEditingReplies] = useState(false);
  const action = useSupportCaseAction(supportCase.id);
  const savedReplies = useSavedReplies();
  const endRef = useRef<HTMLDivElement>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  const talkRef = useRef<HTMLDivElement>(null);
  const isSolved = supportCase.status === "solved";
  const timeline = supportTimeline(messages, notes);
  const lastItemKey = timeline.length > 0 ? `${timeline.length}:${timeline[timeline.length - 1].at}` : "";

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [lastItemKey]);

  // The saved replies and a slow picture land after the first scroll and pushed
  // the newest message out of sight. A reader at the end stays at the end; one
  // who scrolled up to read is left where they are.
  useEffect(() => {
    const pane = paneRef.current;
    const talk = talkRef.current;
    if (!pane || !talk || typeof ResizeObserver === "undefined") return;
    let atEnd = true;
    const look = () => {
      atEnd = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 48;
    };
    const watch = new ResizeObserver(() => {
      if (atEnd) pane.scrollTop = pane.scrollHeight;
    });
    pane.addEventListener("scroll", look, { passive: true });
    watch.observe(pane);
    watch.observe(talk);
    return () => {
      pane.removeEventListener("scroll", look);
      watch.disconnect();
    };
  }, []);

  /** A saved reply never wipes what was already typed: it lands on a new line. */
  const addReply = (body: string) => {
    const filled = fillSavedReply(body, {
      name: supportCase.opened_by_name,
      shop: supportCase.tenants?.business_name,
      order: latestOrderNumber(messages),
    });
    setDraft((typed) => (typed.trim() === "" ? filled : `${typed.trimEnd()}\n${filled}`));
  };

  // "Seen by Noor" for the merchant: only once this conversation is on a
  // screen someone is looking at, not from a console left in a hidden tab.
  const { mutate: sendSeen } = useSupportMarkSeen(supportCase.id);
  const lastMerchantId = messages.findLast((m) => m.sender_kind === "merchant")?.id;
  useEffect(() => {
    if (!lastMerchantId) return;
    let sent = false;
    const mark = () => {
      if (sent || document.visibilityState !== "visible") return;
      sent = true;
      sendSeen();
    };
    mark();
    document.addEventListener("visibilitychange", mark);
    return () => document.removeEventListener("visibilitychange", mark);
  }, [lastMerchantId, sendSeen]);

  const saveNote = () => {
    const body = noteDraft.trim();
    if (!body || action.isPending) return;
    action.mutate(
      { action: "note", body },
      {
        onSuccess: () => {
          setNoteDraft("");
          if (!isSolved) setMode("reply");
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const send = () => {
    const body = draft.trim();
    if (!body || action.isPending) return;
    action.mutate(
      { action: "reply", body },
      {
        onSuccess: () => setDraft(""),
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const solve = () => {
    if (!reason || action.isPending) return;
    action.mutate(
      { action: "solve", reason },
      {
        onSuccess: () => {
          setSolving(false);
          setReason("");
        },
        onError: (error) => toast.error(error.message),
      },
    );
  };

  const take = () =>
    action.mutate({ action: "assign" }, { onError: (error) => toast.error(error.message) });

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--card-border)] px-4 py-3">
        <div className="min-w-0">
          <div className="flex min-w-0 items-baseline gap-2 text-sm">
            <span className="name-dir shrink-0 font-bold text-foreground">{supportCase.opened_by_name}</span>
            {supportCase.tenants && (
              <span className="name-dir min-w-0 truncate text-foreground/70" title={supportCase.tenants.business_name}>
                {supportCase.tenants.business_name}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 text-xs text-foreground/70">
            <span className="name-dir font-medium">{(ar ? SUPPORT_STATUS_LABELS_AR : SUPPORT_STATUS_LABELS)[supportCase.status]}</span>
            <span className="name-dir">
              {supportCase.owner_name ? t(`Owner: ${supportCase.owner_name}`, `المسؤول: ${supportCase.owner_name}`) : t("No owner yet", "ماله مسؤول بعد")}
            </span>
            {supportCase.reopened_count > 0 && (
              <span className="name-dir">
                {t(
                  supportCase.reopened_count === 1 ? "Reopened once" : `Reopened ${supportCase.reopened_count} times`,
                  supportCase.reopened_count === 1 ? "انفتحت مرة ثانية" : `رجعت انفتحت ${countAr(supportCase.reopened_count, TIMES_AR)}`,
                )}
              </span>
            )}
            {supportCase.rating === "no" && supportCase.no_reason ? (
              <span className="name-dir text-[var(--ink-red)]">
                {t("Said not solved:", "كال ما انحلت:")} {(ar ? SUPPORT_NO_REASON_LABELS_AR : SUPPORT_NO_REASON_LABELS)[supportCase.no_reason]}
              </span>
            ) : null}
          </div>
        </div>
        {!isSolved && (
          <div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
            <button
              type="button"
              onClick={take}
              disabled={action.isPending}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5 disabled:opacity-50"
            >
              <UserCheck className="h-3.5 w-3.5" />
              {t("Take it", "خذها")}
            </button>
            <button
              type="button"
              onClick={() => {
                setHandingOver((v) => !v);
                setSolving(false);
              }}
              aria-expanded={handingOver}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--card-border)] px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-foreground/5"
            >
              <UserRoundCog className="h-3.5 w-3.5" />
              {t("Hand over", "حوّلها")}
            </button>
            <button
              type="button"
              onClick={() => {
                setSolving((v) => !v);
                setHandingOver(false);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-green-600/40 px-3 py-1.5 text-xs font-semibold text-[var(--ink-green)] transition-colors hover:bg-emerald-600/10"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t("Mark solved", "علّمها انحلت")}
            </button>
          </div>
        )}
      </div>

      {handingOver && !isSolved && (
        <HandOverPanel supportCase={supportCase} onDone={() => setHandingOver(false)} />
      )}

      {solving && !isSolved && (
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--card-border)] bg-foreground/[0.03] px-4 py-3">
          <label htmlFor="support-reason" className="text-xs font-semibold text-foreground">
            {t("What was it about?", "شنو كان الموضوع؟")}
          </label>
          <select
            id="support-reason"
            value={reason}
            onChange={(event) => {
              const next = SUPPORT_REASONS.find((r) => r === event.target.value);
              setReason(next ?? "");
            }}
            className="rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2.5 py-1.5 text-sm text-foreground"
          >
            <option value="">{t("Pick a reason", "اختار سبب")}</option>
            {SUPPORT_REASONS.map((r) => (
              <option key={r} value={r}>
                {(ar ? SUPPORT_REASON_LABELS_AR : SUPPORT_REASON_LABELS)[r]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={solve}
            disabled={!reason || action.isPending}
            className="rounded-full bg-emerald-700 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-[#e4e1db] disabled:text-[#5f5b55] dark:disabled:bg-[#3a3a3a] dark:disabled:text-[#b5b5b5]"
          >
            {t("Confirm solved", "أكّد انحلت")}
          </button>
          <span className="name-dir text-xs text-foreground/70">
            {t("The merchant is asked if it really is solved.", "التاجر ينسأل إذا صدك انحلت.")}
          </span>
        </div>
      )}

      <div ref={paneRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        <div ref={talkRef} className="space-y-3">
        {timeline.map((item) =>
          item.type === "message" ? (
            <MessageLine key={item.message.id} message={item.message} />
          ) : (
            <NoteLine key={item.note.id} note={item.note} />
          ),
        )}
        {isSolved && supportCase.rating && (
          <p className="py-1 text-center text-xs font-medium text-foreground/70">
            {supportCase.rating === "yes"
              ? t("Merchant confirmed: solved.", "التاجر أكّد: انحلت.")
              : t("Merchant said: not solved.", "التاجر كال: ما انحلت.")}
          </p>
        )}
        <div ref={endRef} />
        </div>
      </div>

      {isSolved && mode === "reply" ? (
        <div className="flex items-center gap-2 border-t border-[var(--card-border)] px-4 py-3 text-xs text-foreground-muted">
          <MessageSquareText className="h-4 w-4" />
          <span className="name-dir">
            {t(
              "Solved. If the merchant writes again, a new conversation opens in the inbox.",
              "انحلت. إذا التاجر كتب مرة ثانية، تنفتح محادثة جديدة بالوارد.",
            )}
          </span>
          <button
            type="button"
            onClick={() => setMode("note")}
            className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--card-border)] px-2.5 py-1 font-semibold text-foreground hover:bg-foreground/5"
          >
            <StickyNote className="h-3.5 w-3.5" />
            {t("Add a staff note", "ضيف ملاحظة موظفين")}
          </button>
        </div>
      ) : mode === "note" ? (
        <div className="border-t border-[var(--card-border)] p-3">
          <div className="mb-2 flex items-center gap-1.5">
            <ComposerTabs mode={mode} onChange={setMode} solved={isSolved} />
          </div>
          <div className="flex items-end gap-2">
            <textarea
              value={noteDraft}
              onChange={(event) => setNoteDraft(event.target.value)}
              rows={2}
              maxLength={NOTE_MAX_LENGTH}
              placeholder={t(
                "Only staff see this. What did you check, what are you waiting on?",
                "بس الموظفين يشوفوها. شنو شفت، وشنو تنتظر؟",
              )}
              aria-label={t("Staff note", "ملاحظة موظفين")}
              className="name-dir max-h-48 min-h-[52px] flex-1 resize-none [field-sizing:content] rounded-xl border border-dashed border-amber-400/70 bg-amber-500/5 px-3 py-2.5 text-sm text-foreground placeholder:text-foreground/50 focus:outline-none focus:ring-2 focus:ring-amber-500/30 dark:border-amber-500/40 dark:bg-amber-500/10"
            />
            <button
              type="button"
              onClick={saveNote}
              disabled={noteDraft.trim().length === 0 || action.isPending}
              className="inline-flex h-[52px] items-center gap-2 rounded-xl border border-amber-500/50 px-4 text-sm font-semibold text-[var(--ink-amber)] transition-opacity hover:bg-amber-500/10 disabled:opacity-40"
            >
              {action.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <StickyNote className="h-4 w-4" />}
              {t("Save note", "احفظ الملاحظة")}
            </button>
          </div>
        </div>
      ) : (
        <div className="border-t border-[var(--card-border)] p-3">
          <div className="mb-2 flex items-center gap-1.5">
            <ComposerTabs mode={mode} onChange={setMode} solved={isSolved} />
            <button
              type="button"
              onClick={() => setEditingReplies(true)}
              className="ml-auto inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-xs font-medium text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
            >
              <Pencil className="h-3 w-3" />
              {t("Edit replies", "عدّل الردود")}
            </button>
          </div>
          {/* One line that scrolls sideways: four rows of replies left no room for the messages. */}
          {(savedReplies.data ?? []).length > 0 && (
            <div className="mb-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {(savedReplies.data ?? []).map((saved) => (
              <button
                key={saved.id}
                type="button"
                title={saved.body}
                onClick={() => addReply(saved.body)}
                className="shrink-0 whitespace-nowrap rounded-full border border-[var(--card-border)] px-2.5 py-1 text-xs font-medium text-foreground/70 transition-colors hover:bg-foreground/5"
              >
                {saved.title}
              </button>
            ))}
            </div>
          )}
          <SavedRepliesDialog open={editingReplies} onOpenChange={setEditingReplies} />
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              rows={2}
              maxLength={4000}
              placeholder={t("Write a reply to the merchant", "اكتب رد للتاجر")}
              aria-label={t("Reply to the merchant", "رد للتاجر")}
              className="name-dir max-h-48 min-h-[52px] flex-1 resize-none [field-sizing:content] rounded-xl border border-[var(--card-border)] bg-[var(--card-bg)] px-3 py-2.5 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none focus:ring-2 focus:ring-foreground/20"
            />
            <button
              type="button"
              onClick={send}
              disabled={draft.trim().length === 0 || action.isPending}
              className="inline-flex h-[52px] items-center gap-2 rounded-xl bg-[var(--primary)] px-4 text-sm font-semibold text-[var(--primary-fg)] transition-colors disabled:cursor-not-allowed disabled:bg-[#e4e1db] disabled:text-[#5f5b55] dark:disabled:bg-[#3a3a3a] dark:disabled:text-[#b5b5b5]"
            >
              {action.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {t("Send", "دز")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Switch the box under the conversation between a reply and a staff note. */
function ComposerTabs({
  mode,
  onChange,
  solved,
}: {
  mode: "reply" | "note";
  onChange: (mode: "reply" | "note") => void;
  solved: boolean;
}) {
  const t = useT();
  const tab = (active: boolean) =>
    cn(
      "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
      active ? "bg-foreground text-background" : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
    );
  return (
    <div className="inline-flex shrink-0 items-center gap-1" role="group" aria-label={t("Write a reply or a staff note", "اكتب رد أو ملاحظة موظفين")}>
      <button type="button" aria-pressed={mode === "reply"} onClick={() => onChange("reply")} className={tab(mode === "reply")}>
        <Send className="h-3 w-3" />
        {solved ? t("Back", "رجوع") : t("Reply", "رد")}
      </button>
      <button type="button" aria-pressed={mode === "note"} onClick={() => onChange("note")} className={tab(mode === "note")}>
        <StickyNote className="h-3 w-3" />
        {t("Staff note", "ملاحظة موظفين")}
      </button>
    </div>
  );
}
