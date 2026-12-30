"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { resolveI18n, type LocaleCode } from "@scheniders/shared";
import { speaker, type Voice } from "@scheniders/shared/voice";
import { formatPrice } from "@scheniders/sections/helpers/format";
import { MaterialIcon } from "@scheniders/sections/helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "@scheniders/sections/helpers/reading";
import { StoreLink } from "@scheniders/sections/helpers/store-context";
import { cn } from "@scheniders/sections/helpers/utils";
import { S } from "./strings";

/** `collect` is null when this shopper pays nothing at the door. */
interface RoadOrder {
  number: string;
  collect: number | null;
}

/** Pages where the bar would repeat what is on screen or stand between a
 *  shopper and an order they are placing. */
const QUIET = /\/(my-order|checkout|cart|track)(\/|$)/;

/**
 * «طلبك بالطريق» along the top of the store while an order is on the road.
 * The layout mounts it only for a browser that holds an order here, so every
 * other shopper loads and pays nothing for it. It asks once per visit to a
 * page set; a failed ask shows no bar. It stands above the page, so the shop's
 * `voice` comes with it.
 */
export function OrderBar({ tenantId, locale, voice }: { tenantId: string; locale: LocaleCode; voice?: Voice }) {
  const quiet = QUIET.test(usePathname() ?? "");
  const [order, setOrder] = useState<RoadOrder | null>(null);
  useEffect(() => {
    const stop = new AbortController();
    fetch(`/api/my-order?tenant_id=${tenantId}&part=bar`, { signal: stop.signal })
      .then((r) => (r.ok ? (r.json() as Promise<{ order: RoadOrder | null }>) : null))
      .then((body) => setOrder(body?.order ?? null))
      .catch(() => setOrder(null));
    return () => stop.abort();
  }, [tenantId]);
  if (!order || quiet) return null;
  return (
    <StoreLink
      href="/my-order"
      data-order-bar=""
      className={cn(
        "flex min-h-12 items-center gap-3 bg-bk-ink px-4 py-2 text-bk-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-bk-focus",
        readingRowClass(locale),
      )}
    >
      <MaterialIcon name="local_shipping" className="shrink-0 text-xl" />
      <span className={cn("min-w-0 flex-1", readingTextClass(locale))}>
        <span className="block font-bk-body text-sm font-bold leading-tight">{speaker(voice)(resolveI18n(S.onTheWay, locale))}</span>
        <span aria-hidden="true" className={cn("mt-1.5 flex gap-1", readingRowClass(locale))}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className={cn("h-1 flex-1 rounded-bk-pill bg-current", i > 2 && "opacity-25")} />
          ))}
        </span>
      </span>
      {order.collect !== null ? (
        <span className="shrink-0 font-bk-body text-sm font-bold tabular-nums">
          <bdi>{formatPrice(order.collect, locale)}</bdi>
        </span>
      ) : null}
      <MaterialIcon name={readsRtl(locale) ? "chevron_left" : "chevron_right"} className="shrink-0 text-xl opacity-70" />
    </StoreLink>
  );
}
