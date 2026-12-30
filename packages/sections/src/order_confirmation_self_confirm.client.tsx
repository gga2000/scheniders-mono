"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { I18nString, LocaleCode } from "@scheniders/shared";
import { shopperAddressLine } from "@scheniders/shared/order-page";
import { formatPrice } from "./helpers/format";
import { MaterialIcon } from "./helpers/primitives";
import { readingRowClass, readingTextClass, readsRtl } from "./helpers/reading";
import { PriceParts, SOFT_PRIMARY, SoftPrimaryBody } from "./helpers/soft-commerce";
import { StoreLink } from "./helpers/store-context";
import { cn } from "./helpers/utils";
import { useSay } from "./helpers/voice";

/* The thank-you page's one step: read your number and address, then confirm
   them yourself. It tells the shop the details were checked; the shop still
   decides whether to call (the order's status does not move). */

const STRINGS = {
  title: { ar: "وصلنا طلبك، بعد خطوة", en: "We got your order, one step left", ku: "داواکارییەکەت گەیشت، یەک هەنگاو ماوە" },
  left: { ar: "، بعد خطوة", en: ", one step left", ku: "، یەک هەنگاو ماوە" },
  phone: { ar: "رقمك", en: "Your number", ku: "ژمارەکەت" },
  address: { ar: "عنوانك", en: "Your address", ku: "ناونیشانەکەت" },
  pay: { ar: "تدفع عند الباب", en: "You pay at the door", ku: "لەبەر دەرگا پارە دەدەیت" },
  total: { ar: "المجموع", en: "Total", ku: "کۆی گشتی" },
  confirm: { ar: "معلوماتي صحيحة، أكّد", en: "My details are right, confirm", ku: "زانیارییەکانم ڕاستن، دڵنیای دەکەمەوە" },
  edit: { ar: "أعدّل معلوماتي", en: "Change my details", ku: "زانیارییەکانم دەگۆڕم" },
  mayCall: { ar: "إذا احتجنا شي، نتصل بيك.", en: "If we need anything, we call you.", ku: "ئەگەر پێویستمان بە شتێک بوو، پەیوەندیت پێوە دەکەین." },
  done: { ar: "أكّدت معلوماتك", en: "You confirmed your details", ku: "زانیارییەکانت دڵنیا کردەوە" },
  open: { ar: "افتح صفحة طلبك", en: "Open your order", ku: "پەڕەی داواکارییەکەت بکەرەوە" },
  openNote: { ar: "عدّل، ضيف قطعة أو ألغي قبل ما ينجهز", en: "Change it, add a piece or cancel before it is packed", ku: "پێش ئامادەکردن بیگۆڕە، پارچە زیاد بکە یان هەڵیبوەشێنەوە" },
  failed: { ar: "ما كدرنا نتصل. جرّب مرة ثانية.", en: "We could not connect. Try again.", ku: "نەتوانرا پەیوەندی بکرێت. دووبارە هەوڵ بدەرەوە." },
} satisfies Record<string, I18nString>;

interface OwnOrder {
  id: string;
  phone: string;
  address: { governorate: string; city: string; details: string } | null;
  is_gift: boolean;
  money: { total: number; collect: number } | null;
  self_confirmed_at: string | null;
  can: { confirm: boolean; edit: boolean };
}

/** The order in the page's answer, or null when this browser does not hold it. */
async function ownOrder(res: Response, orderId: string): Promise<OwnOrder | null> {
  if (!res.ok) return null;
  const body = (await res.json()) as { orders?: OwnOrder[] };
  return body.orders?.find((o) => o.id === orderId) ?? null;
}

export function SelfConfirmStep({
  tenantId,
  orderId,
  locale,
  opening,
}: {
  tenantId: string;
  orderId: string;
  locale: LocaleCode;
  /** In a look's dress this step opens the page's text: it begins with the
   *  merchant's words that the order arrived, and its place is kept while
   *  the answer is on its way. */
  opening?: string;
}) {
  const t = useSay(locale);
  // Undefined until the store has answered.
  const [order, setOrder] = useState<OwnOrder | null>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`/api/my-order?tenant_id=${tenantId}`)
      .then((r) => ownOrder(r, orderId))
      .then((o) => {
        if (active) setOrder(o);
      })
      .catch(() => {
        // The thank-you page stands on its own; the step just does not show.
        if (active) setOrder(null);
      });
    return () => {
      active = false;
    };
  }, [tenantId, orderId]);
  const dressed = opening !== undefined;
  if (order === undefined && dressed) {
    return (
      <div data-self-confirm="waiting" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
    );
  }
  if (!order) return null;

  const row = readingRowClass(locale);
  const side = readingTextClass(locale);
  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/my-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenant_id: tenantId, order_id: orderId, action: "confirm" }),
      });
      const next = await ownOrder(res, orderId);
      if (next) setOrder(next);
      else setFailed(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  };

  if (!order.can.confirm) {
    return (
      <StoreLink
        href="/my-order"
        data-self-confirm="done"
        className={cn(
          "mt-bk-md flex min-h-[64px] items-center gap-3 rounded-bk-card border-bk border-bk-divider bg-bk-surface px-4 py-3 text-bk-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus",
          row,
        )}
      >
        <MaterialIcon name={order.self_confirmed_at ? "check_circle" : "receipt_long"} className="shrink-0 text-2xl" />
        <span className={cn("min-w-0 flex-1 font-body", side)}>
          <span role="status" className="block text-[15px] font-bold">{t(order.self_confirmed_at ? STRINGS.done : STRINGS.open)}</span>
          {order.can.edit ? <span className="block text-[13px] text-bk-ink-soft">{t(STRINGS.openNote)}</span> : null}
        </span>
        <MaterialIcon name={readsRtl(locale) ? "chevron_left" : "chevron_right"} className="shrink-0 text-xl text-bk-ink-faint" />
      </StoreLink>
    );
  }

  const address = order.address ? shopperAddressLine(order.address, locale) : "";
  // A gift is paid by its sender's transfer or by the one receiving it.
  const pays = order.money !== null && order.money.collect > 0 && !order.is_gift;
  const amount = order.money ? (pays ? order.money.collect : order.money.total) : 0;
  // What is left to do has a line of its own where the two do not fit on one.
  const left = t(STRINGS.left);
  const cut = left.indexOf(" ") + 1;
  const arrived = dressed ? `${opening.replace(/[\s.,،!]+$/, "")}${left.slice(0, cut)}` : "";
  return (
    <section data-self-confirm="open" className="mt-bk-md rounded-bk-card border-bk border-bk-ink bg-bk-surface p-4 text-bk-ink">
      <h2 className={cn("text-balance font-display text-xl font-black", side)} style={dressed ? ({ "--letters": arrived.length + left.length - cut } as CSSProperties) : undefined}>
        {dressed ? <span>{arrived}<span className="inline-block">{left.slice(cut)}</span></span> : t(STRINGS.title)}
      </h2>
      <dl className="mt-2 divide-y divide-bk-divider">
        <div className={cn("py-3", side)}>
          <dt className="font-body text-[13px] text-bk-ink-soft">{t(STRINGS.phone)}</dt>
          <dd className="font-body text-lg font-bold tabular-nums"><bdi dir="ltr">{order.phone}</bdi></dd>
        </div>
        <div className={cn("py-3", side)}>
          <dt className="font-body text-[13px] text-bk-ink-soft">{t(STRINGS.address)}</dt>
          <dd className="font-body text-base font-bold">{address}</dd>
        </div>
        <div className={cn("flex items-baseline justify-between gap-3 py-3", row)}>
          <dt className="font-body text-[13px] text-bk-ink-soft">{t(pays ? STRINGS.pay : STRINGS.total)}</dt>
          <dd className="font-display text-xl font-black tabular-nums">{dressed ? <PriceParts amount={amount} locale={locale} /> : <bdi>{formatPrice(amount, locale)}</bdi>}</dd>
        </div>
      </dl>
      <button type="button" onClick={() => void confirm()} disabled={busy} aria-busy={busy || undefined} className={cn(SOFT_PRIMARY, "mt-3")}>
        <SoftPrimaryBody label={t(STRINGS.confirm)} rtl={readsRtl(locale)} busy={busy} />
      </button>
      {failed ? <p role="alert" className="mt-2 text-center font-body text-sm font-bold text-bk-danger">{t(STRINGS.failed)}</p> : null}
      <StoreLink
        href="/my-order"
        className="mt-1 flex min-h-12 items-center justify-center font-body text-[15px] font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-bk-focus"
      >
        {t(STRINGS.edit)}
      </StoreLink>
      <p className="text-center font-body text-[13px] text-bk-ink-soft">{t(STRINGS.mayCall)}</p>
    </section>
  );
}
