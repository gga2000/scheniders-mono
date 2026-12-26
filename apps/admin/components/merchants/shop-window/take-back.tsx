"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Undo2 } from "lucide-react";
import { formatIQD, formatWhen, minutesAr } from "@/lib/format";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { postJson } from "@/lib/send-json";
import { shopActionKey } from "@/lib/shop-actions";
import { minutesLeft, TAKE_BACK_MINUTES } from "@/lib/shop-window-facts";
import { cn } from "@/lib/utils";
import { ConfirmButton, ErrorLine, FieldInput, useRereadShop, useWriteFailed } from "@/components/merchants/detail/action-ui";

/**
 * The time left to take money back, as a ring that empties: full at 30
 * minutes, gone at 0. It only redraws when the minute changes, so it never
 * moves on its own between two reads.
 */
export function TakeBackRing({ left, total = TAKE_BACK_MINUTES, size = 40 }: { left: number; total?: number; size?: number }) {
  const t = useT();
  const stroke = 4;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const share = Math.max(0, Math.min(1, left / total));
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-foreground/10" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - share)}
          className={left <= 5 ? "stroke-red-500" : "stroke-amber-500"}
        />
      </svg>
      <span className="absolute text-[13px] font-bold tabular-nums text-foreground" aria-label={t(`${left} minutes left`, `باقي ${minutesAr(left)}`)}>
        {left}
      </span>
    </span>
  );
}

export interface TakeBackLine {
  txId: string;
  amount: number;
  at: string;
  by: string | null;
}

/**
 * Money added by hand in the last half hour (package 3, idea 7), with the
 * ring and, for super admins, "Take it back"; everyone else reads whom to
 * tell. Pressing it asks why; the button then names the amount. The first line
 * stays on the wallet; a minus line of the same amount is written beside it.
 * The database refuses when the half hour is over, it was taken back already,
 * or the shop spent it.
 */
export function TakeBackStrip({
  shopId,
  line,
  now,
  canTakeBack,
  compact = false,
}: {
  shopId: string;
  line: TakeBackLine;
  now: Date;
  canTakeBack: boolean;
  /** Inside a timeline row: no card of its own. */
  compact?: boolean;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const left = minutesLeft(line.at, TAKE_BACK_MINUTES, now);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const reread = useRereadShop(shopId);
  const failed = useWriteFailed(shopId, t("No money was taken back.", "ما انسحبت فلوس."));
  const take = useMutation({
    mutationKey: shopActionKey(shopId),
    mutationFn: () => postJson(`/api/merchants/${shopId}/window/take-back`, { tx_id: line.txId, reason: reason.trim() }),
    onSuccess: () => {
      toast.success(t(`${formatIQD(line.amount)} taken back.`, `انسحبت ${formatIQD(line.amount)}.`));
      setAsking(false);
      reread();
    },
    onError: failed,
  });
  if (left <= 0) return null;

  const ready = reason.trim().length >= 3;
  const when = formatWhen(line.at, now, lang);
  // Its own direction: in an Arabic line the plain words would swap the number and IQD.
  const amount = <bdi className="tabular-nums text-[var(--ink-green)]">{formatIQD(line.amount)}</bdi>;
  return (
    <section
      aria-label={t("Money added by hand that can still be taken back", "فلوس انضافت باليد ولهسه تنسحب")}
      data-testid="take-back"
      className={cn(
        compact ? "rounded-xl bg-amber-50 px-3 py-2.5 dark:bg-amber-400/10" : "rounded-[18px] border border-amber-200 bg-amber-50/70 px-4 py-3 dark:border-amber-400/25 dark:bg-amber-400/10",
      )}
    >
      <div className={cn("flex items-center gap-3", compact && "flex-wrap")}>
        <TakeBackRing left={left} size={compact ? 34 : 40} />
        <div className={cn("min-w-0", compact ? "grow basis-48" : "flex-1")}>
          {/* In a timeline row the row itself says the amount and who. */}
          {!compact && (
            <p
              className="truncate text-[13px] font-semibold text-foreground"
              title={line.by ? t(`${line.by} added ${formatIQD(line.amount)}, ${when}`, `${line.by} ضاف ${formatIQD(line.amount)}، ${when}`) : undefined}
            >
              {line.by ? (
                <>
                  <bdi>{line.by}</bdi> {t("added", "ضاف")} {amount}
                </>
              ) : (
                <>
                  {t("Added:", "انضافت:")} {amount}
                </>
              )}
              <span className="font-normal text-foreground/70">{t(`, ${when}`, `، ${when}`)}</span>
            </p>
          )}
          <p className="text-[13px] text-foreground/70">
            {canTakeBack
              ? t(`${left} min left to take it back if it was a mistake`, `باقي ${minutesAr(left)} تكدر تسحبها إذا انضافت بالغلط`)
              : t(`${left} min left. If it was a mistake, tell Ali to take it back.`, `باقي ${minutesAr(left)}. إذا انضافت بالغلط، كول لـ Ali يسحبها.`)}
          </p>
        </div>
        {canTakeBack && !asking && (
          <button
            type="button"
            onClick={() => setAsking(true)}
            className="ml-auto inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-rose-200 bg-[var(--card-bg)] px-3 text-[13px] font-semibold text-rose-800 transition-colors hover:bg-rose-50 dark:border-rose-400/30 dark:text-rose-300 dark:hover:bg-rose-400/10"
          >
            <Undo2 className="h-4 w-4" aria-hidden />
            {t("Take it back", "اسحبها")}
          </button>
        )}
      </div>
      {canTakeBack && asking && (
        <fieldset disabled={take.isPending} className="mt-3 min-w-0 border-t border-amber-200/80 pt-3 dark:border-amber-400/20">
          <FieldInput
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("Why? e.g. added to the wrong shop", "ليش؟ مثلاً انضافت لمتجر غلط")}
            aria-label={t("Why the money is taken back", "ليش تنسحب الفلوس")}
            maxLength={300}
            className="mb-2 bg-[var(--card-bg)]"
          />
          <ErrorLine error={take.error} />
          <div className="flex items-center gap-2">
            <ConfirmButton tone="stop" className="w-auto flex-1" disabled={!ready || take.isPending} onClick={() => take.mutate()}>
              {take.isPending
                ? t("Taking back...", "دا نسحب…")
                : ready
                  ? t(`Take back ${formatIQD(line.amount)}`, `اسحب ${formatIQD(line.amount)}`)
                  : t("Write why first", "اكتب ليش أول")}
            </ConfirmButton>
            <button
              type="button"
              onClick={() => setAsking(false)}
              className="shrink-0 rounded-xl px-3 py-2.5 text-[13px] font-semibold text-foreground/75 hover:bg-foreground/[0.06]"
            >
              {t("Keep it", "خليها")}
            </button>
          </div>
        </fieldset>
      )}
    </section>
  );
}
