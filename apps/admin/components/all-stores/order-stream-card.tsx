"use client";

import { Eye, Loader2, Package, Phone, RotateCcw, Repeat2, UserRound } from "lucide-react";
import { StripCard, ToneChip, useReducedMotion } from "@/components/shared/kit";
import { useConsoleLang, useT } from "@/lib/console-lang";
import { governorateName, groupTone, statusWords, type StreamOrder } from "@/lib/all-stores";
import { formatCount, formatDayTime, formatIQD, formatWhen } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ItemNames, PersonTile, ShopBadge } from "./parts";

/**
 * One order in the All orders stream, shaped like the merchant app's order
 * card: a strip in the status colour, who ordered on the left, the shop and
 * what they bought in the middle, status, price and age on the right. The
 * phone is half hidden; "Show number" asks the database, which logs it.
 */
export function OrderStreamCard({
  order,
  now,
  arrived,
  revealed,
  revealing,
  onReveal,
  onOpenPerson,
}: {
  order: StreamOrder;
  now: Date;
  /** Just taken in from "new since you looked": slides in once. */
  arrived: boolean;
  revealed: readonly string[] | undefined;
  revealing: boolean;
  onReveal: () => void;
  onOpenPerson: (key: string) => void;
}) {
  const t = useT();
  const lang = useConsoleLang();
  const reduce = useReducedMotion();
  const tone = order.is_return ? "grey" : groupTone(order.group ?? "");
  const place = [order.city, order.gov ? governorateName(order.gov, lang) : null].filter(Boolean);
  const placeLine = place.length === 2 && place[0] === place[1] ? place[0] : place.join(" · ");
  const more = order.item_lines - order.items.length;

  return (
    <StripCard
      as="li"
      tone={tone}
      className={cn(arrived && !reduce && "stream-in")}
      innerClassName="gap-5"
    >
      {/* Who */}
      <div className="flex w-[230px] shrink-0 items-center gap-3">
        <PersonTile name={order.name} />
        <div className="min-w-0">
          {order.person ? (
            <button
              type="button"
              onClick={() => order.person && onOpenPerson(order.person)}
              className="block max-w-full name-dir truncate text-left text-[15px] font-semibold text-foreground hover:underline"
              title={t("Open this customer across every shop", "افتح هذا الزبون بكل المتاجر")}
            >
              {order.name ?? t("No name", "بدون اسم")}
            </button>
          ) : (
            <p className="name-dir truncate text-[15px] font-semibold text-foreground" title={order.name ?? undefined}>{order.name ?? t("No name", "بدون اسم")}</p>
          )}
          <div className={cn("mt-0.5 flex gap-1.5 text-[13px] text-foreground/70", revealed ? "items-start" : "items-center")}>
            <Phone className={cn("h-3.5 w-3.5 shrink-0", revealed && "mt-[3px]")} aria-hidden="true" />
            {revealed ? (
              <span className="font-semibold tabular-nums text-foreground" lang="en">
                {revealed.map((number) => (
                  <span key={number} className="block whitespace-nowrap">
                    {number}
                  </span>
                ))}
              </span>
            ) : (
              <>
                <span className="tabular-nums" lang="en">
                  {order.phone ?? "—"}
                </span>
                {order.phone && (
                  <button
                    type="button"
                    onClick={onReveal}
                    disabled={revealing}
                    className="rounded-md p-0.5 text-foreground/60 hover:bg-foreground/5 hover:text-foreground disabled:opacity-50"
                    aria-label={t("Show number (logged)", "اظهر الرقم (ينسجل)")}
                    title={t("Show number. It is written in the staff log.", "اظهر الرقم. ينكتب بسجل الموظفين.")}
                  >
                    {revealing ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                  </button>
                )}
              </>
            )}
          </div>
          {order.second_phone && !revealed && (
            <p className="mt-0.5 flex items-center gap-1 text-xs text-foreground/60">
              <UserRound className="h-3 w-3" aria-hidden="true" />
              {t("+ a second number", "+ رقم ثاني")}
            </p>
          )}
        </div>
      </div>

      {/* The shop and what was bought */}
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <ShopBadge shop={order.shop} />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex shrink-0 -space-x-2">
            {order.items.map((item, i) =>
              item.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- product photos live on each shop's storage; next/image needs every host listed.
                <img
                  key={i}
                  src={item.image}
                  alt=""
                  loading="lazy"
                  className="h-8 w-8 rounded-lg border-2 border-[var(--card-bg)] bg-foreground/5 object-cover"
                />
              ) : (
                <span
                  key={i}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-[var(--card-bg)] bg-foreground/[0.06] text-foreground/40"
                  aria-hidden="true"
                >
                  <Package className="h-3.5 w-3.5" />
                </span>
              ),
            )}
          </div>
          <p
            className="name-dir min-w-0 truncate text-[13px] text-foreground/80"
            title={order.items.map((i) => `${i.qty > 1 ? `${formatCount(i.qty)} × ` : ""}${i.name ?? ""}${i.variant ? ` (${i.variant})` : ""}`).join("، ")}
          >
            <ItemNames items={order.items} />
          </p>
          {more > 0 && <span className="name-dir shrink-0 text-[13px] text-foreground/60">{t(`+${more} more`, `و${more} غيرها`)}</span>}
        </div>
        {placeLine && <p className="truncate text-xs text-foreground/60" title={placeLine}>{placeLine}</p>}
      </div>

      {/* Where it stands */}
      <div className="flex w-[150px] shrink-0 flex-col items-end gap-1.5 text-right">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {order.is_return && (
            <ToneChip tone="grey" icon={RotateCcw}>
              {t("Return", "استرجاع")}
            </ToneChip>
          )}
          {order.is_replacement && (
            <ToneChip tone="grey" icon={Repeat2}>
              {t("Swap", "تبديل")}
            </ToneChip>
          )}
          <ToneChip tone={tone}>{statusWords(order.status, lang)}</ToneChip>
        </div>
        <p className="text-[15px] font-semibold tabular-nums text-foreground">{formatIQD(order.price)}</p>
        <div className="whitespace-nowrap text-xs leading-snug text-foreground/60">
          <p title={formatDayTime(order.at, now, lang)}>{formatWhen(order.at, now, lang)}</p>
          {order.code && (
            <p className="tabular-nums" lang="en">
              {order.code}
            </p>
          )}
        </div>
      </div>
    </StripCard>
  );
}
