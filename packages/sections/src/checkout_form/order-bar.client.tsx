"use client";

// =====================================================================
// OrderBar — the order button, always in reach on a phone
// =====================================================================
// The checkout's own button sits under the whole form, below the first
// screen. This bar keeps what is being bought, what it costs and the same
// button at the bottom of the screen, and fills a thin line as the needed
// fields are done. It is a second door to the same form (`form={formId}`),
// so a tap runs the form's own checks and takes the shopper to the first
// field still missing.
//
// It steps aside while the phone's keyboard is up and while the form's own
// button is on screen, so there is never a covered field or two buttons.
// =====================================================================

import { useEffect, useRef, useState, type RefObject } from "react";
import Image from "next/image";
import { resolveI18n } from "@scheniders/shared";
import type { CartItem, LocaleCode } from "@scheniders/shared";
import { formatCount, formatPrice } from "../helpers/format";
import { isOptimizableImageHost } from "../helpers/image";
import { MaterialIcon } from "../helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "../helpers/reading";
import { useReserveBottom } from "../helpers/reserve-bottom";
import { cn } from "../helpers/utils";

const PHOTOS = 2;
/** A visible area this much shorter than the page's tallest is a keyboard. */
const KEYBOARD_SHARE = 0.8;

const STRINGS = {
  withDelivery: { en: "Delivery included", ar: "ويا التوصيل", ku: "لەگەڵ گەیاندن" },
  freeDelivery: { en: "Free delivery", ar: "التوصيل مجاني", ku: "گەیاندنی بێبەرامبەر" },
  plusDelivery: { en: "Plus delivery", ar: "وفوكاه التوصيل", ku: "گەیاندنی لەسەرە" },
  region: { en: "Your order", ar: "طلبك", ku: "داواکارییەکەت" },
} as const;

function fieldsLeft(count: number, locale: LocaleCode): string {
  return formatCount(
    count,
    locale,
    locale === "en"
      ? { one: "1 field left", other: "{count} fields left" }
      : locale === "ku"
        ? { one: "یەک خانە ماوە", other: "{count} خانە ماوە" }
        : { one: "باقي خانة وحدة", two: "باقي خانتين", few: "باقي {count} خانات", many: "باقي {count} خانة", other: "باقي {count} خانة" },
  );
}

type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export function OrderBar({
  formId,
  formRef,
  ownButtonRef,
  items,
  total,
  delivery,
  label,
  busyLabel,
  busy,
  locale,
}: {
  formId: string;
  formRef: RefObject<HTMLFormElement | null>;
  /** The form's own order button: the bar hides while it is on screen. */
  ownButtonRef: RefObject<HTMLElement | null>;
  items: readonly CartItem[];
  total: number;
  delivery: "free" | "included" | "unknown";
  label: string;
  busyLabel: string;
  busy: boolean;
  locale: LocaleCode;
}) {
  const rtl = readsRtl(locale);
  const barRef = useRef<HTMLDivElement>(null);
  const [ownButtonSeen, setOwnButtonSeen] = useState(true);
  const [keyboard, setKeyboard] = useState(false);
  const [fields, setFields] = useState({ needed: 0, left: 0 });
  useReserveBottom(barRef, true);

  // Read from the form itself, after every render of it: which fields are
  // needed depends on the store, and some fill themselves in.
  useEffect(() => {
    const needed = Array.from(formRef.current?.querySelectorAll<Field>("[required]") ?? []);
    const left = needed.filter((f) => f.value.trim() === "").length;
    setFields((was) => (was.needed === needed.length && was.left === left ? was : { needed: needed.length, left }));
  });

  useEffect(() => {
    const own = ownButtonRef.current;
    // Without an observer the bar stays away and the form's button serves.
    if (!own || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setOwnButtonSeen(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(own);
    return () => observer.disconnect();
  }, [ownButtonRef]);

  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    let tallest = view.height;
    const measure = () => {
      // A pinch zoom shrinks the visible area too, and is no keyboard.
      const height = view.height * view.scale;
      tallest = Math.max(tallest, height);
      setKeyboard(height < tallest * KEYBOARD_SHARE);
    };
    view.addEventListener("resize", measure);
    return () => view.removeEventListener("resize", measure);
  }, []);

  const shown = !ownButtonSeen && !keyboard;
  const done = fields.needed === 0 ? 1 : (fields.needed - fields.left) / fields.needed;
  const photos = items.slice(0, PHOTOS);
  const pieces = items.reduce((n, i) => n + i.quantity, 0);

  return (
    <div
      ref={barRef}
      role="region"
      aria-label={resolveI18n(STRINGS.region, locale)}
      data-order-bar={shown ? "shown" : "hidden"}
      inert={!shown}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 bg-bk-surface pb-[env(safe-area-inset-bottom,0px)] text-bk-ink shadow-[0_-10px_30px_-12px_color-mix(in_srgb,var(--bk-ink)_25%,transparent)] transition-transform duration-bk-base ease-out motion-reduce:transition-none lg:hidden",
        !shown && "translate-y-[calc(100%+2rem)]",
      )}
    >
      <div aria-hidden="true" className="h-1 bg-bk-ink/10">
        <div
          data-order-bar-progress=""
          className={cn(
            "h-full bg-bk-ink transition-transform duration-bk-base ease-out motion-reduce:transition-none",
            rtl ? "origin-right" : "origin-left",
          )}
          style={{ transform: `scaleX(${done})` }}
        />
      </div>
      <div className={cn("mx-auto flex max-w-2xl items-center gap-3 px-4 py-2.5", readingRowClass(locale))}>
        <span aria-hidden="true" className={cn("relative flex shrink-0", readingRowClass(locale))}>
          {photos.map((item, i) => (
            <span
              key={`${item.product_id}:${item.variant_id ?? ""}`}
              className={cn(
                "relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-bk-input border-2 border-bk-surface bg-bk-surface-alt text-bk-ink-faint",
                i > 0 && (rtl ? "-mr-7" : "-ml-7"),
              )}
              style={{ zIndex: PHOTOS - i }}
            >
              {item.image_url ? (
                <Image
                  src={item.image_url}
                  alt=""
                  fill
                  sizes="48px"
                  unoptimized={!isOptimizableImageHost(item.image_url)}
                  className="object-cover"
                />
              ) : (
                <MaterialIcon name="shopping_bag" className="text-xl" />
              )}
            </span>
          ))}
          {pieces > 1 && (
            <span
              className={cn(
                "absolute -top-1 z-10 flex h-5 min-w-5 items-center justify-center rounded-bk-pill bg-bk-ink px-1 font-bk-body text-[11px] font-bold tabular-nums text-bk-surface",
                rtl ? "-right-1" : "-left-1",
              )}
            >
              {pieces}
            </span>
          )}
        </span>

        <span className={cn("flex min-w-0 flex-col leading-tight", readingTextClass(locale))}>
          <bdi className="whitespace-nowrap font-bk-display text-lg font-black tabular-nums">{formatPrice(total, locale)}</bdi>
          <span className="font-bk-body text-xs text-bk-ink-soft">
            {resolveI18n(
              delivery === "free" ? STRINGS.freeDelivery : delivery === "included" ? STRINGS.withDelivery : STRINGS.plusDelivery,
              locale,
            )}
          </span>
        </span>

        <button
          type="submit"
          form={formId}
          aria-busy={busy || undefined}
          aria-disabled={busy || undefined}
          className={cn(
            "flex min-h-[54px] min-w-0 flex-1 items-center justify-center gap-2 rounded-bk-input bg-bk-primary px-3 text-bk-on-primary transition-transform duration-bk-fast active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus focus-visible:ring-offset-2 focus-visible:ring-offset-bk-surface motion-reduce:transition-none",
            readingRowClass(locale),
          )}
        >
          <span className="flex min-w-0 flex-col items-center leading-tight">
            <span className="line-clamp-2 text-center font-bk-display text-base font-black">{busy ? busyLabel : label}</span>
            {!busy && fields.left > 0 && (
              <span className="font-bk-body text-xs font-bold tabular-nums">{fieldsLeft(fields.left, locale)}</span>
            )}
          </span>
          {busy && <MaterialIcon name="progress_activity" className="animate-spin text-xl motion-reduce:animate-none" />}
        </button>
      </div>
    </div>
  );
}
