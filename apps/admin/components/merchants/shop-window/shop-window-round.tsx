"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useT } from "@/lib/console-lang";
import { queuePlace, roundCount, useShopWindow, type CallRound } from "@/store/use-shop-window";
import { shopInLists } from "./shop-window-skeleton";

/**
 * Call after call: where this round stands, on top of the call form. How many
 * shops were called, how many come after this one, and which shop is next.
 * Stop ends the round and leaves the shop, and anything typed, as it is.
 */
export function ShopWindowRound({ round, shopId }: { round: CallRound; shopId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const endRound = useShopWindow((s) => s.endRound);
  const { called, left, share } = roundCount(round, shopId);
  const missed = round.order.length - round.start - called;
  const next = queuePlace(round.order, shopId)?.next ?? null;
  const nextName = next ? shopInLists(queryClient, next)?.name : undefined;

  const headline = round.finished
    ? missed > 0
      ? t(`Round finished: ${called} called, ${missed} not called`, `خلصت الجولة: اتصلت بـ ${called}، وبقى ${missed} بلا اتصال`)
      : t(`Round finished: ${called} called`, `خلصت الجولة: اتصلت بـ ${called}`)
    : t(`${called} called, ${left} left`, `اتصلت بـ ${called}، باقي ${left}`);

  return (
    <section
      aria-label={t("This round of calls", "جولة الاتصالات")}
      data-testid="shop-window-round"
      className="shrink-0 rounded-[18px] bg-[#1c1b19] px-[18px] py-3 text-white dark:ring-1 dark:ring-white/10"
    >
      <div className="flex items-center gap-3">
        <p role="status" className="min-w-0 flex-1 text-[14px] font-semibold tabular-nums">
          {headline}
        </p>
        <button
          type="button"
          onClick={endRound}
          title={round.finished ? undefined : t("Stop the round. This shop stays open.", "وكّف الجولة. هذا المتجر يبقى مفتوح.")}
          className="-mr-2 shrink-0 rounded-lg px-2.5 py-1 text-[13px] font-semibold text-white/80 transition-colors hover:bg-white/10 hover:text-white"
        >
          {round.finished ? t("Close", "سدّ") : t("Stop", "وكّف")}
        </button>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15" aria-hidden>
        <div className="h-full rounded-full bg-[#7fe0a6]" style={{ width: `${Math.round(share * 100)}%` }} />
      </div>
      {!round.finished && (
        <p className="mt-2 flex min-w-0 gap-1 text-[13px] text-white/65">
          {next === null ? (
            t("This is the last shop.", "هذا آخر متجر.")
          ) : nextName ? (
            <>
              <span className="shrink-0">{t("Next:", "اللي بعده:")}</span>
              <bdi className="min-w-0 truncate font-semibold text-white/85" title={nextName}>
                {nextName}
              </bdi>
            </>
          ) : (
            t("Saving opens the next shop by itself.", "الحفظ يفتح المتجر اللي بعده وحده.")
          )}
        </p>
      )}
    </section>
  );
}
