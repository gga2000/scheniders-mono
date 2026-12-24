"use client";

import { CheckCircle2, Clock, Inbox, Lightbulb, ThumbsDown, ThumbsUp } from "lucide-react";
import { supportWaitMinutes } from "@scheniders/shared/support-hours";
import { cn } from "@/lib/utils";
import { useLiveTick } from "@/hooks/use-live-tick";
import { formatDayTime } from "@/lib/format";
import { waitTone } from "@/lib/wait-tone";
import {
  changeRequestClock,
  changeRequestDueAt,
  formatWait,
  SUPPORT_REASON_LABELS,
  SUPPORT_REASON_LABELS_AR,
  type SupportInboxRow,
} from "@/lib/support";
import { useConsoleLang, useT } from "@/lib/console-lang";

interface SupportCaseListProps {
  cases: SupportInboxRow[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isLoading: boolean;
  emptyLabel: string;
}

/**
 * The change request tag. Until the conversation is solved it counts down the
 * 24-hour promise ("Change · 23 h", then red "Change · 2 h late"), whoever
 * wrote last. It sits on the message line, not beside the name: in the 320 px
 * column the name, the tag and the wait chip did not fit on one line, and the
 * tag ran into the chip (round 24).
 */
function ChangeRequestTag({ requestedAt, solved, now }: { requestedAt: string; solved: boolean; now: number }) {
  const t = useT();
  const lang = useConsoleLang();
  const clock = changeRequestClock(requestedAt, now, lang);
  const late = !solved && clock.late;
  const due = formatDayTime(changeRequestDueAt(requestedAt), new Date(now), lang);
  return (
    <span
      title={t(`Change request: we promised it by ${due}`, `طلب تغيير: وعدناه يخلص قبل ${due}`)}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
        late ? "bg-red-500/15 text-[var(--ink-red)]" : "bg-amber-500/15 text-[var(--ink-amber)]",
      )}
    >
      <Lightbulb className="h-3 w-3" />
      <span className="name-dir">{solved ? t("Change", "تغيير") : `${t("Change", "تغيير")} · ${clock.label}`}</span>
    </span>
  );
}

export function SupportCaseList({ cases, selectedId, onSelect, isLoading, emptyLabel }: SupportCaseListProps) {
  const t = useT();
  const lang = useConsoleLang();
  const now = useLiveTick(30_000);

  if (isLoading) {
    return (
      <div className="space-y-2 p-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-xl bg-foreground/5" />
        ))}
      </div>
    );
  }

  if (cases.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-foreground/70">
        <Inbox className="h-8 w-8" />
        <p className="text-sm font-medium">{emptyLabel}</p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-[var(--card-border)]">
      {cases.map((c) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => onSelect(c.id)}
            className={cn(
              "flex w-full flex-col gap-1.5 px-4 py-3 text-left transition-colors",
              c.id === selectedId ? "bg-foreground/[0.06]" : "hover:bg-foreground/[0.03]",
            )}
          >
            <div data-row="name" className="flex items-center justify-between gap-2">
              <span className="name-dir min-w-0 truncate text-sm font-semibold text-foreground">
                {c.tenants?.business_name ?? t("Unknown shop", "متجر مو معروف")}
              </span>
              {c.status === "waiting_us" && c.waiting_since ? (
                <span
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                    waitTone(supportWaitMinutes(Date.parse(c.waiting_since), now)),
                  )}
                >
                  <Clock className="h-3 w-3" />
                  <span className="name-dir">{formatWait(c.waiting_since, now, lang)}</span>
                </span>
              ) : c.status === "solved" ? (
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-foreground/70">
                  {c.rating === "yes" && <ThumbsUp className="h-3 w-3 text-[var(--ink-green)]" />}
                  {c.rating === "no" && <ThumbsDown className="h-3 w-3 text-[var(--ink-red)]" />}
                  <CheckCircle2 className="h-3 w-3" />
                  {c.reason ? (lang === "ar" ? SUPPORT_REASON_LABELS_AR : SUPPORT_REASON_LABELS)[c.reason] : t("Solved", "انحلت")}
                </span>
              ) : (
                <span className="shrink-0 text-xs font-medium text-foreground/70">{t("Replied", "رديناله")}</span>
              )}
            </div>
            <div data-row="message" className="flex min-w-0 items-center gap-1.5">
              {c.change_requested_at && (
                <ChangeRequestTag requestedAt={c.change_requested_at} solved={c.status === "solved"} now={now} />
              )}
              {c.last_sender_kind === "staff" && (
                <span className="shrink-0 text-[13px] text-foreground/70">{t("Team:", "الفريق:")}</span>
              )}
              <p className="name-dir min-w-0 truncate text-[13px] text-foreground-muted" title={c.last_message_preview ?? undefined}>
                {c.last_message_preview}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-foreground/70">
              <span className="flex min-w-0 items-baseline gap-1.5">
                <span className="name-dir min-w-0 truncate" title={c.opened_by_name}>
                  {c.opened_by_name}
                </span>
                {c.tenants?.display_id ? <span className="shrink-0 tabular-nums">#{c.tenants.display_id}</span> : null}
              </span>
              <span className="flex shrink-0 items-baseline gap-2">
                {c.started_by === "staff" && <span>{t("We wrote first", "احنا كتبنا أول")}</span>}
                <span className="name-dir font-medium">{c.owner_name ?? t("No owner", "ماله مسؤول")}</span>
              </span>
            </div>
          </button>
        </li>
      ))}
    </ul>
  );
}
